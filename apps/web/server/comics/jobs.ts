// The comic queue. A request becomes a row (queued), then a draft from the writer, then a render. If the renderer
// reports layout problems, the draft and the problems go back to the model to fix: it gets to see its own result.

import { comicFixPrompt, comicJsonSchema, comicSchema, comicSystemPrompt, comicUserPrompt, type Comic } from '@app/comic'
import { randomBytes } from 'node:crypto'
import { env } from '../env'
import { log } from '../logger'
import { prisma } from '../prisma'
import { draw } from './render'
import { claudeCodeWriter, fakeWriter, type ComicWriter, type ModelChoice } from './writer'

const MAX_FIX_ROUNDS = 2
const CONCURRENCY = 2

const writer: ComicWriter = env.COMIC_WRITER === 'fake' ? fakeWriter() : claudeCodeWriter()

const queue: string[] = []
let running = 0
const SYSTEM = comicSystemPrompt()
const SCHEMA = JSON.stringify(comicJsonSchema())

export const newId = (): string => randomBytes(6).toString('base64url').replace(/[-_]/g, 'x').slice(0, 8)

export async function createComic(prompt: string, model: ModelChoice): Promise<string> {
  const id = newId()
  await prisma.comic.create({ data: { id, prompt, model } })
  queue.push(id)
  pump()
  return id
}

/** Where a queued comic stands: 0 = drawing now. */
export function queuePosition(id: string): number | null {
  const i = queue.indexOf(id)
  return i < 0 ? null : i + 1
}

function pump(): void {
  while (running < CONCURRENCY && queue.length) {
    const id = queue.shift()
    if (!id) break
    running += 1
    void run(id).finally(() => {
      running -= 1
      pump()
    })
  }
}

type Draft = { spec: Comic; warnings: string[] }

function check(json: unknown): Draft | { invalid: string[] } {
  const parsed = comicSchema.safeParse(json)
  if (!parsed.success) return { invalid: parsed.error.issues.slice(0, 12).map((i) => `${i.path.join('.')}: ${i.message}`) }
  const spec: Comic = parsed.data
  return { spec, warnings: draw(spec).warnings }
}

async function run(id: string): Promise<void> {
  const row = await prisma.comic.findUnique({ where: { id } })
  if (!row) return
  const model: ModelChoice = row.model === 'opus' ? 'opus' : 'sonnet'
  const started = Date.now()
  await prisma.comic.update({ where: { id }, data: { status: 'drawing' } })
  try {
    let result = check((await writer.write({ system: SYSTEM, user: comicUserPrompt(row.prompt), model, jsonSchema: SCHEMA })).json)
    let lastGood: Draft | null = 'spec' in result ? result : null
    let rounds = 0
    while (rounds < MAX_FIX_ROUNDS) {
      const problems = 'spec' in result ? result.warnings : result.invalid
      if (!problems.length) break
      const base = lastGood?.spec
      if (!base) break
      rounds += 1
      result = check((await writer.write({ system: SYSTEM, user: comicFixPrompt(row.prompt, base, problems), model, jsonSchema: SCHEMA })).json)
      if ('spec' in result && (!lastGood || result.warnings.length <= lastGood.warnings.length)) lastGood = result
    }
    if (!lastGood) throw new Error('The model never produced a comic the renderer could read.')
    await prisma.comic.update({
      where: { id },
      data: {
        status: 'done',
        title: lastGood.spec.title,
        spec: lastGood.spec,
        warnings: lastGood.warnings,
        rounds,
        ms: Date.now() - started,
      },
    })
    log.info(`[comic] ${id} done in ${Math.round((Date.now() - started) / 1000)}s, ${rounds} fix round(s), ${lastGood.warnings.length} warning(s)`)
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    log.error(`[comic] ${id} failed: ${message}`)
    await prisma.comic.update({ where: { id }, data: { status: 'failed', error: message, ms: Date.now() - started } })
  }
}

/** On boot, anything left mid-flight by a restart goes back in the queue. */
export async function resumeQueue(): Promise<void> {
  const stuck = await prisma.comic.findMany({ where: { status: { in: ['queued', 'drawing'] } }, orderBy: { createdAt: 'asc' }, select: { id: true } })
  for (const { id } of stuck) queue.push(id)
  pump()
}
