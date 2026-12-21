// Who answers a model call, and what it cost. Three clients behind one interface:
//   claude-code  `claude -p` on this machine's Claude Code login, ANTHROPIC_API_KEY stripped (Sal's rule: no API
//                billing from local runs). The dev default.
//   anthropic    the Anthropic API, for the deployed site only: it refuses to start outside a Drydock deploy.
//   fake         tests: canned answers, no model.

import Anthropic from '@anthropic-ai/sdk'
import { spawn } from 'node:child_process'
import * as os from 'node:os'
import { z } from 'zod'
import { env, requireEnv } from '../env'
import { extractJson, maxCostUsd, MODEL_IDS, priceOf, type ModelKey, type Usage } from './rules'

export type AskRequest = {
  model: ModelKey
  system: string
  user: string
  /** The answer's shape: a draft-07 JSON Schema for `claude -p --json-schema`; the API path validates after. */
  jsonSchema: string
  maxTokens: number
  effort: 'low' | 'medium' | 'high'
}
export type AskResult = { json: unknown; usage: Usage; usd: number; ms: number }

const JSON_ONLY = '\n\nReply with the JSON object only: no prose, no code fence.'
const bytes = (s: string): number => Buffer.byteLength(s, 'utf8')

/** The most this request can cost, counting everything any client sends (the schema too). */
export function askMaxUsd(req: AskRequest): number {
  return maxCostUsd(req.model, bytes(req.system) + bytes(JSON_ONLY) + bytes(req.user) + bytes(req.jsonSchema), req.maxTokens)
}

export interface ModelClient {
  readonly name: string
  ask(req: AskRequest): Promise<AskResult>
}

export class ModelError extends Error {
  constructor(
    message: string,
    /** What the call cost before it failed, so the fund still counts it. */
    readonly usd = 0,
  ) {
    super(message)
    this.name = 'ModelError'
  }
}

const ZERO: Usage = { inputTokens: 0, outputTokens: 0, cacheRead: 0, cacheWrite: 0 }

// ---------- claude -p ----------

const cliResult = z.object({
  is_error: z.boolean(),
  subtype: z.string().optional(),
  result: z.string().optional(),
  structured_output: z.unknown().optional(),
  total_cost_usd: z.number().optional(),
  usage: z
    .object({
      input_tokens: z.number().optional(),
      output_tokens: z.number().optional(),
      cache_read_input_tokens: z.number().optional(),
      cache_creation_input_tokens: z.number().optional(),
    })
    .optional(),
})

export function claudeCodeClient(opts: { timeoutMs?: number; bin?: string } = {}): ModelClient {
  const timeoutMs = opts.timeoutMs ?? 6 * 60_000
  return {
    name: 'claude-code',
    ask(req) {
      const childEnv = { ...process.env }
      delete childEnv.ANTHROPIC_API_KEY
      const args = [
        '-p',
        '--model',
        MODEL_IDS[req.model],
        '--system-prompt',
        req.system,
        '--tools',
        '',
        '--output-format',
        'json',
        '--json-schema',
        req.jsonSchema,
        '--effort',
        req.effort,
        '--no-session-persistence',
        // No user settings: no hooks, plugins or MCP servers fire for a comic.
        '--setting-sources',
        '',
        '--strict-mcp-config',
      ]
      const started = Date.now()
      return new Promise<AskResult>((resolve, reject) => {
        const child = spawn(opts.bin ?? 'claude', args, { env: childEnv, cwd: os.tmpdir(), stdio: ['pipe', 'pipe', 'pipe'] })
        let out = ''
        let err = ''
        const timer = setTimeout(() => {
          child.kill('SIGTERM')
          reject(new ModelError(`claude -p took longer than ${Math.round(timeoutMs / 1000)}s`))
        }, timeoutMs)
        child.stdout.on('data', (b: Buffer) => (out += b.toString('utf8')))
        child.stderr.on('data', (b: Buffer) => (err += b.toString('utf8')))
        child.on('error', (e) => {
          clearTimeout(timer)
          reject(new ModelError(`could not start claude: ${e.message}`))
        })
        child.on('close', (code) => {
          clearTimeout(timer)
          if (!out.trim()) return reject(new ModelError(`claude exited ${code}: ${err.trim().slice(0, 400) || 'no output'}`))
          let raw: unknown
          try {
            raw = JSON.parse(out)
          } catch {
            return reject(new ModelError(`claude printed something that isn't JSON: ${out.slice(0, 200)}`))
          }
          const parsed = cliResult.safeParse(raw)
          if (!parsed.success) return reject(new ModelError('claude returned an unexpected result shape'))
          const r = parsed.data
          const usd = r.total_cost_usd ?? 0
          if (r.is_error) return reject(new ModelError(`claude failed (${r.subtype ?? 'error'}): ${(r.result ?? '').slice(0, 300)}`, usd))
          let json: unknown = r.structured_output
          if (json === undefined && r.result) {
            try {
              json = extractJson(r.result)
            } catch {
              return reject(new ModelError('the model answered without JSON', usd))
            }
          }
          const u = r.usage ?? {}
          resolve({
            json,
            usd,
            ms: Date.now() - started,
            usage: {
              inputTokens: u.input_tokens ?? 0,
              outputTokens: u.output_tokens ?? 0,
              cacheRead: u.cache_read_input_tokens ?? 0,
              cacheWrite: u.cache_creation_input_tokens ?? 0,
            },
          })
        })
        child.stdin.end(req.user)
      })
    },
  }
}

// ---------- the Anthropic API (deployed only) ----------

const RETRY_STATUS = new Set([429, 500, 502, 503, 529])

export function anthropicClient(): ModelClient {
  // Sal's rule: nothing on his machines bills the API. A deploy sets DRYDOCK_COMMIT (Live check on); a laptop doesn't.
  if (!env.DRYDOCK_COMMIT) {
    throw new Error(
      'COMIC_WRITER=anthropic runs only in a Drydock deploy (DRYDOCK_COMMIT unset). Locally use COMIC_WRITER=claude-code; on Drydock turn on Project → Settings → Live check.',
    )
  }
  // Retries are ours, not the SDK's: only an HTTP error is safe to retry, because it comes back before any token is made.
  const client = new Anthropic({ apiKey: requireEnv('ANTHROPIC_API_KEY'), maxRetries: 0, timeout: 5 * 60_000 })
  const send = (req: AskRequest) =>
    // No server-side refusal fallback on purpose: if Claude declines a comic, it shouldn't be retried on another model.
    client.messages
      .stream({
        model: MODEL_IDS[req.model],
        max_tokens: req.maxTokens,
        system: [{ type: 'text', text: `${req.system}${JSON_ONLY}`, cache_control: { type: 'ephemeral' } }],
        messages: [{ role: 'user', content: req.user }],
        output_config: { effort: req.effort },
      })
      .finalMessage()
  return {
    name: 'anthropic',
    async ask(req) {
      const started = Date.now()
      let message: Anthropic.Message | null = null
      for (let attempt = 0; !message; attempt++) {
        try {
          message = await send(req)
        } catch (e) {
          if (e instanceof Anthropic.APIError && typeof e.status === 'number') {
            if (RETRY_STATUS.has(e.status) && attempt < 2) {
              await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)))
              continue
            }
            throw new ModelError(`The model service answered ${e.status}.`)
          }
          // Lost partway (a dropped connection, a timeout, an error event mid-stream): tokens may have been billed and
          // we can't see how many, so the fund counts the most this call could have cost.
          throw new ModelError('We lost the model partway through an answer.', askMaxUsd(req))
        }
      }
      const u = message.usage
      const usage: Usage = {
        inputTokens: u.input_tokens,
        outputTokens: u.output_tokens,
        cacheRead: u.cache_read_input_tokens ?? 0,
        cacheWrite: u.cache_creation_input_tokens ?? 0,
      }
      const usd = priceOf(req.model, usage)
      if (message.stop_reason === 'refusal') throw new ModelError('Claude declined to draw this one.', usd)
      if (message.stop_reason === 'max_tokens') throw new ModelError('The comic ran too long to finish.', usd)
      const text = message.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('')
      let json: unknown
      try {
        json = extractJson(text)
      } catch {
        throw new ModelError('The model answered without JSON.', usd)
      }
      return { json, usage, usd, ms: Date.now() - started }
    },
  }
}

// ---------- tests ----------

/**
 * Canned answers. The check refuses a prompt containing "reject"; the review refuses a comic whose prompt contains
 * "unpublishable"; the writer throws on "fail" and draws a two-panel comic otherwise.
 */
export function fakeClient(): ModelClient {
  const asked = (user: string): string => /<request>([\s\S]*?)<\/request>/.exec(user)?.[1] ?? /about this:\n\n([\s\S]*?)\n\nPick/.exec(user)?.[1] ?? 'something'
  return {
    name: 'fake',
    async ask(req) {
      const prompt = asked(req.user)
      const usd = req.model === 'haiku' ? 0.0002 : 0.05
      const usage = { ...ZERO, inputTokens: 1000, outputTokens: 200 }
      if (req.user.startsWith('<request>') && !req.user.includes('<comic>')) {
        const deny = prompt.includes('reject')
        return { json: { allow: !deny, category: deny ? 'spam' : 'ok', reason: deny ? 'That one looks like an ad.' : 'Fine.' }, usage, usd, ms: 1 }
      }
      if (req.user.includes('<comic>')) {
        const deny = prompt.includes('unpublishable')
        return { json: { allow: !deny, category: deny ? 'harassment' : 'ok', reason: deny ? 'The finished comic went somewhere we won’t publish.' : 'Fine.' }, usage, usd, ms: 1 }
      }
      if (prompt.includes('fail')) throw new ModelError('The fake writer was asked to fail.', usd)
      const json = {
        title: 'Test comic',
        alt: 'Drawn without a model.',
        rows: [
          {
            h: 190,
            panels: [
              {
                elements: [
                  { type: 'figure', id: 'a', x: 0.3, pose: 'talk', facing: 'right', look: { hair: 'short' } },
                  { type: 'figure', id: 'b', x: 0.72, pose: 'stand', facing: 'left' },
                  { type: 'say', who: 'a', text: prompt.slice(0, 60) },
                  { type: 'say', who: 'b', text: 'Huh.' },
                ],
              },
              { elements: [{ type: 'figure', id: 'b', x: 0.3, pose: 'type', facing: 'right', desk: 'monitor' }] },
            ],
          },
        ],
      }
      return { json, usage, usd, ms: 1 }
    },
  }
}

export function modelClient(): ModelClient {
  switch (env.COMIC_WRITER) {
    case 'fake':
      return fakeClient()
    case 'anthropic':
      return anthropicClient()
    case 'claude-code':
      return claudeCodeClient()
  }
}
