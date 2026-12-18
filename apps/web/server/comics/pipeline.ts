// One comic, start to finish: Haiku checks the prompt, the chosen model writes the comic, the renderer reports layout
// problems and the model fixes them (it sees its own result), then Haiku reads every word of the finished comic.
// Used by the queue (jobs.ts) and by the seed script; it never touches the database, so both can share it.

import { comicFixPrompt, comicJsonSchema, comicSchema, comicSystemPrompt, comicUserPrompt, type Comic } from '@app/comic'
import { z } from 'zod'
import { CHECK_SYSTEM, checkUser, REVIEW_SYSTEM, reviewUser, verdictSchema, type Verdict } from './policy'
import { draw } from './render'
import { ModelError, type AskResult, type ModelClient } from './models'
import type { ModelKey } from './rules'

export const MAX_FIX_ROUNDS = 2

const SYSTEM = comicSystemPrompt()
const COMIC_SCHEMA = JSON.stringify(comicJsonSchema())
const VERDICT_SCHEMA = JSON.stringify(z.toJSONSchema(verdictSchema, { target: 'draft-7' }))

export type Step = 'check' | 'write' | 'fix' | 'review'
export type Hooks = {
  /** Called after every model call with what it cost (also for a call that failed after billing). */
  spent(step: Step, model: ModelKey, usd: number, result: AskResult | null): Promise<void>
  /** Called before every paid call: throw to stop (the fund ran out, an admin closed the generator). */
  mayContinue?(): Promise<void>
  /** Status changes the visitor can watch. */
  status?(status: 'checking' | 'drawing' | 'reviewing'): Promise<void>
}

export type Outcome =
  | { kind: 'rejected'; stage: 'prompt' | 'comic'; verdict: Verdict; spec?: Comic }
  | { kind: 'done'; spec: Comic; warnings: string[]; rounds: number }

async function call(client: ModelClient, hooks: Hooks, step: Step, model: ModelKey, req: Omit<Parameters<ModelClient['ask']>[0], 'model'>): Promise<AskResult> {
  await hooks.mayContinue?.()
  try {
    const r = await client.ask({ ...req, model })
    await hooks.spent(step, model, r.usd, r)
    return r
  } catch (e) {
    if (e instanceof ModelError && e.usd > 0) await hooks.spent(step, model, e.usd, null)
    throw e
  }
}

async function verdict(client: ModelClient, hooks: Hooks, step: 'check' | 'review', system: string, user: string): Promise<Verdict> {
  const r = await call(client, hooks, step, 'haiku', { system, user, jsonSchema: VERDICT_SCHEMA, maxTokens: 400, effort: 'low' })
  const parsed = verdictSchema.safeParse(r.json)
  // A check that can't be read is a no: the site only publishes what passed.
  return parsed.success ? parsed.data : { allow: false, category: 'manipulation', reason: 'We couldn’t check that one, so we won’t draw it.' }
}

type Draft = { spec: Comic; warnings: string[] }

function read(json: unknown): Draft | { invalid: string[] } {
  const parsed = comicSchema.safeParse(json)
  if (!parsed.success) return { invalid: parsed.error.issues.slice(0, 12).map((i) => `${i.path.join('.')}: ${i.message}`) }
  return { spec: parsed.data, warnings: draw(parsed.data).warnings }
}

export async function makeComic(opts: { prompt: string; model: 'opus' | 'sonnet'; client: ModelClient; hooks: Hooks; skipCheck?: boolean }): Promise<Outcome> {
  const { prompt, model, client, hooks } = opts
  if (!opts.skipCheck) {
    await hooks.status?.('checking')
    const v = await verdict(client, hooks, 'check', CHECK_SYSTEM, checkUser(prompt))
    if (!v.allow) return { kind: 'rejected', stage: 'prompt', verdict: v }
  }

  await hooks.status?.('drawing')
  const ask = { system: SYSTEM, jsonSchema: COMIC_SCHEMA, maxTokens: 32_000, effort: 'medium' as const }
  let result = read((await call(client, hooks, 'write', model, { ...ask, user: comicUserPrompt(prompt) })).json)
  let best: Draft | null = 'spec' in result ? result : null
  let rounds = 0
  while (rounds < MAX_FIX_ROUNDS) {
    const problems = 'spec' in result ? result.warnings : result.invalid
    if (!problems.length) break
    rounds += 1
    // An unreadable first draft goes back with what was wrong with it; a readable one with its layout problems.
    const base = best?.spec
    const user = base ? comicFixPrompt(prompt, base, problems) : `${comicUserPrompt(prompt)}\n\nYour last answer didn't match the schema:\n${problems.map((p) => `- ${p}`).join('\n')}\nWrite the whole comic again.`
    result = read((await call(client, hooks, 'fix', model, { ...ask, user })).json)
    if ('spec' in result && (!best || result.warnings.length <= best.warnings.length)) best = result
  }
  if (!best) throw new ModelError('The model never wrote a comic the renderer could read.')

  await hooks.status?.('reviewing')
  const v = await verdict(client, hooks, 'review', REVIEW_SYSTEM, reviewUser(prompt, comicSchema.parse(best.spec)))
  if (!v.allow) return { kind: 'rejected', stage: 'comic', verdict: v, spec: best.spec }
  return { kind: 'done', spec: best.spec, warnings: best.warnings, rounds }
}
