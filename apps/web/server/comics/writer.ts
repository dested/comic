// Who writes the comic JSON. Locally that's Claude Code on Sal's subscription (`claude -p`, ANTHROPIC_API_KEY
// stripped so it can never fall back to per-token billing). A deployed writer slots in behind the same interface.

import { spawn } from 'node:child_process'
import * as os from 'node:os'
import { z } from 'zod'

export const MODELS = { opus: 'claude-opus-5-5', sonnet: 'claude-sonnet-5-5' } as const
export type ModelChoice = keyof typeof MODELS
export const modelChoice = z.enum(['opus', 'sonnet'])

export type WriteRequest = { system: string; user: string; model: ModelChoice; jsonSchema: string }
export type WriteResult = { json: unknown; costUsd: number | null; ms: number }

export interface ComicWriter {
  readonly name: string
  write(req: WriteRequest): Promise<WriteResult>
}

const cliResult = z.object({
  is_error: z.boolean(),
  subtype: z.string().optional(),
  result: z.string().optional(),
  structured_output: z.unknown().optional(),
  total_cost_usd: z.number().optional(),
})

export class WriterError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'WriterError'
  }
}

export function claudeCodeWriter(opts: { timeoutMs?: number; bin?: string } = {}): ComicWriter {
  const timeoutMs = opts.timeoutMs ?? 6 * 60_000
  return {
    name: 'claude-code',
    write(req) {
      const env = { ...process.env }
      delete env.ANTHROPIC_API_KEY
      const args = [
        '-p',
        '--model',
        MODELS[req.model],
        '--system-prompt',
        req.system,
        '--tools',
        '',
        '--output-format',
        'json',
        '--json-schema',
        req.jsonSchema,
        '--no-session-persistence',
        // No user settings: no hooks, plugins or MCP servers fire for a comic.
        '--setting-sources',
        '',
        '--strict-mcp-config',
      ]
      const started = Date.now()
      return new Promise<WriteResult>((resolve, reject) => {
        const child = spawn(opts.bin ?? 'claude', args, { env, cwd: os.tmpdir(), stdio: ['pipe', 'pipe', 'pipe'] })
        let out = ''
        let err = ''
        const timer = setTimeout(() => {
          child.kill('SIGTERM')
          reject(new WriterError(`claude -p took longer than ${Math.round(timeoutMs / 1000)}s`))
        }, timeoutMs)
        child.stdout.on('data', (b: Buffer) => (out += b.toString('utf8')))
        child.stderr.on('data', (b: Buffer) => (err += b.toString('utf8')))
        child.on('error', (e) => {
          clearTimeout(timer)
          reject(new WriterError(`could not start claude: ${e.message}`))
        })
        child.on('close', (code) => {
          clearTimeout(timer)
          if (!out.trim()) return reject(new WriterError(`claude exited ${code}: ${err.trim().slice(0, 400) || 'no output'}`))
          let raw: unknown
          try {
            raw = JSON.parse(out)
          } catch {
            return reject(new WriterError(`claude printed something that isn't JSON: ${out.slice(0, 200)}`))
          }
          const parsed = cliResult.safeParse(raw)
          if (!parsed.success) return reject(new WriterError('claude returned an unexpected result shape'))
          const r = parsed.data
          if (r.is_error) return reject(new WriterError(`claude failed (${r.subtype ?? 'error'}): ${(r.result ?? '').slice(0, 300)}`))
          let json: unknown = r.structured_output
          if (json === undefined && r.result) {
            try {
              json = JSON.parse(r.result)
            } catch {
              return reject(new WriterError('the model answered without comic JSON'))
            }
          }
          resolve({ json, costUsd: r.total_cost_usd ?? null, ms: Date.now() - started })
        })
        child.stdin.end(req.user)
      })
    },
  }
}

/** Tests: a small comic built from the request, no model. A prompt containing "fail" fails. */
export function fakeWriter(): ComicWriter {
  return {
    name: 'fake',
    async write(req) {
      const asked = /Write an xkcd-style comic about this:\n\n([\s\S]*?)\n\nPick/.exec(req.user)?.[1] ?? 'something'
      if (asked.includes('fail')) throw new WriterError('The fake writer was asked to fail.')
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
                  { type: 'say', who: 'a', text: asked.slice(0, 60) },
                  { type: 'say', who: 'b', text: 'Huh.' },
                ],
              },
              { elements: [{ type: 'figure', id: 'b', x: 0.3, pose: 'type', facing: 'right', desk: 'monitor' }] },
            ],
          },
        ],
      }
      return { json, costUsd: 0, ms: 0 }
    },
  }
}
