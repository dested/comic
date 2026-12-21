// Pure rules the generator lives by: what a model call costs, what counts as a usable prompt, how addresses are
// grouped for limits, how the gallery ranks, and how JSON is pulled out of a reply. No env, no database
// (rules.rule.test.ts).

export const MODEL_IDS = { opus: 'claude-opus-5-5', sonnet: 'claude-sonnet-5-5', haiku: 'claude-haiku-5-5' } as const
export type ModelKey = keyof typeof MODEL_IDS

export type Usage = { inputTokens: number; outputTokens: number; cacheRead: number; cacheWrite: number }

/** USD per million tokens (Anthropic list prices, Dec 2026). Cache writes are 1.25× input (5-minute TTL). */
export const PRICES: Record<ModelKey, { input: number; output: number; cacheRead: number; cacheWrite: number }> = {
  opus: { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
  sonnet: { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  haiku: { input: 0.1, output: 0.5, cacheRead: 0.005, cacheWrite: 0.125 },
}

export function priceOf(model: ModelKey, u: Usage): number {
  const p = PRICES[model]
  return (u.inputTokens * p.input + u.outputTokens * p.output + u.cacheRead * p.cacheRead + u.cacheWrite * p.cacheWrite) / 1_000_000
}

/** What a comic is held against the fund while it's drawing, before its real cost is known. */
// Measured on the seed comics: Opus $0.04–0.21 a comic with fix rounds, so these cover the worst case seen.
export const RESERVE_USD: Record<'opus' | 'sonnet', number> = { opus: 0.3, sonnet: 0.15 }

/** Money compares to a tenth of a cent's billionth, so 88.64 + 11.36 is exactly the budget. */
const EPSILON = 1e-9

/**
 * Whether a new comic may start. Two tests: in-flight comics at their typical cost leave room for one more, and its
 * write call could be held right now at the most it can cost (`writeMaxUsd`), so it won't stop halfway for money.
 */
export function fundAllows(opts: {
  open: boolean
  budgetUsd: number
  spentUsd: number
  reservedUsd: number
  heldUsd?: number
  writeMaxUsd?: number
  model: 'opus' | 'sonnet'
}): boolean {
  const typical = opts.spentUsd + opts.reservedUsd + RESERVE_USD[opts.model] <= opts.budgetUsd + EPSILON
  return opts.open && typical && holdAllows({ budgetUsd: opts.budgetUsd, spentUsd: opts.spentUsd, heldUsd: opts.heldUsd ?? 0, usd: opts.writeMaxUsd ?? 0 })
}

/** Tokens a request carries beyond its text (roles, framing). Generous on purpose. */
const FRAMING_TOKENS = 1000

/**
 * The most one call can cost, known before it is made: every input byte as a token (a byte-level tokenizer never
 * makes more tokens than bytes) at the dearest input rate (a cache write), plus max_tokens of output, which thinking
 * counts against too.
 */
export function maxCostUsd(model: ModelKey, inputBytes: number, maxTokens: number): number {
  const p = PRICES[model]
  return ((inputBytes + FRAMING_TOKENS) * Math.max(p.input, p.cacheWrite) + maxTokens * p.output) / 1_000_000
}

/** Whether a call that can cost up to `usd` may start: what's spent plus every call in flight stays within the budget. */
export function holdAllows(o: { budgetUsd: number; spentUsd: number; heldUsd: number; usd: number }): boolean {
  return o.spentUsd + o.heldUsd + o.usd <= o.budgetUsd + EPSILON
}

/** The fund's totals: money spent before the ledger began (FUND_SPENT_BEFORE_USD) counts like any other. */
export function fundTotals(o: { budgetUsd: number; spentBeforeUsd: number; ledgerUsd: number }): { spentUsd: number; leftUsd: number } {
  const spentUsd = o.spentBeforeUsd + o.ledgerUsd
  return { spentUsd, leftUsd: Math.max(0, o.budgetUsd - spentUsd) }
}

export const PROMPT_MIN = 3
export const PROMPT_MAX = 400

const LINK = /\b(?:https?:\/\/|www\.)\S+|\b[a-z0-9-]+\.(?:com|net|org|io|ai|dev|app|xyz|co|ru|cn|ly|gg|me)\b(?:\/\S*)?/i
// Zero-width and bidi controls, plus ASCII control characters except newline and tab.
const INVISIBLE = /[\u0000-\u0008\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/g

/** A prompt as stored and sent: invisible characters out, whitespace collapsed; or why it can't be used. */
export function cleanPrompt(raw: string): { ok: true; prompt: string } | { ok: false; error: string } {
  const prompt = raw.replace(INVISIBLE, '').replace(/\s+/g, ' ').trim()
  if (prompt.length < PROMPT_MIN) return { ok: false, error: 'Say a little more about the comic you want.' }
  if (prompt.length > PROMPT_MAX) return { ok: false, error: `Keep it under ${PROMPT_MAX} characters.` }
  if (LINK.test(prompt)) return { ok: false, error: 'Links aren’t allowed in prompts.' }
  return { ok: true, prompt }
}

/** The key an address is limited by: IPv4 as is, IPv6 by its /64 (one household or phone gets one bucket). */
export function addressKey(ip: string): string {
  const bare = ip.replace(/^::ffff:/i, '').trim().toLowerCase()
  if (!bare.includes(':')) return bare
  const [head = '', tail = ''] = bare.split('::')
  const left = head ? head.split(':') : []
  const right = tail ? tail.split(':') : []
  const missing = bare.includes('::') ? 8 - left.length - right.length : 0
  const groups = [...left, ...Array.from({ length: Math.max(0, missing) }, () => '0'), ...right]
  return `${groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, '')).join(':')}::/64`
}

/** The JSON object in a model's reply: the whole reply, a ```json fence, or the outermost {...}. */
export function extractJson(text: string): unknown {
  const t = text.trim()
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(t)?.[1]
  const candidates = [t, fenced, sliceObject(t)].filter((c): c is string => typeof c === 'string' && c.length > 0)
  for (const c of candidates) {
    try {
      return JSON.parse(c)
    } catch {
      // try the next shape
    }
  }
  throw new Error('The reply had no JSON object in it.')
}

function sliceObject(t: string): string | undefined {
  const a = t.indexOf('{')
  const b = t.lastIndexOf('}')
  return a >= 0 && b > a ? t.slice(a, b + 1) : undefined
}
