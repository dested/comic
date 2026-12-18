import { describe, expect, test } from 'bun:test'
import { addressKey, cleanPrompt, extractJson, fundAllows, priceOf } from './rules'

describe('priceOf', () => {
  test('prices each token kind at its own rate', () => {
    expect(priceOf('opus', { inputTokens: 1_000_000, outputTokens: 0, cacheRead: 0, cacheWrite: 0 })).toBeCloseTo(4)
    expect(priceOf('opus', { inputTokens: 0, outputTokens: 1_000_000, cacheRead: 0, cacheWrite: 0 })).toBeCloseTo(20)
    expect(priceOf('sonnet', { inputTokens: 2000, outputTokens: 6000, cacheRead: 0, cacheWrite: 0 })).toBeCloseTo(0.064)
    expect(priceOf('haiku', { inputTokens: 1500, outputTokens: 100, cacheRead: 0, cacheWrite: 0 })).toBeCloseTo(0.0002)
    expect(priceOf('opus', { inputTokens: 0, outputTokens: 0, cacheRead: 1_000_000, cacheWrite: 1_000_000 })).toBeCloseTo(5.2)
  })
})

describe('fundAllows', () => {
  const base = { open: true, budgetUsd: 50, spentUsd: 0, reservedUsd: 0, model: 'opus' as const }
  test('open with room', () => expect(fundAllows(base)).toBe(true))
  test('closed by the switch', () => expect(fundAllows({ ...base, open: false })).toBe(false))
  test('in-flight reserves count', () => expect(fundAllows({ ...base, spentUsd: 49.5, reservedUsd: 0.3 })).toBe(false))
  test('sonnet fits where opus does not', () => {
    expect(fundAllows({ ...base, spentUsd: 49.8 })).toBe(false)
    expect(fundAllows({ ...base, spentUsd: 49.8, model: 'sonnet' })).toBe(true)
  })
  test('exactly at the line is allowed, a cent over is not', () => {
    expect(fundAllows({ ...base, spentUsd: 49.7 })).toBe(true)
    expect(fundAllows({ ...base, spentUsd: 49.71 })).toBe(false)
  })
})

describe('cleanPrompt', () => {
  test('collapses whitespace and strips invisible characters', () => {
    expect(cleanPrompt('  a\u200b cat \n\n learns   git ')).toEqual({ ok: true, prompt: 'a cat learns git' })
    expect(cleanPrompt('tabs\u202evs spaces')).toEqual({ ok: true, prompt: 'tabsvs spaces' })
  })
  test('too short, too long', () => {
    expect(cleanPrompt(' a ').ok).toBe(false)
    expect(cleanPrompt('\u200b\u200b\u200bab').ok).toBe(false)
    expect(cleanPrompt('x'.repeat(401)).ok).toBe(false)
    expect(cleanPrompt('x'.repeat(400)).ok).toBe(true)
  })
  test('links are refused in any spelling', () => {
    for (const p of ['see https://spam.example', 'go to www.example.org now', 'buy at cheap-pills.com today', 'example.io/x']) {
      expect(cleanPrompt(p).ok).toBe(false)
    }
  })
  test('ordinary words with dots pass', () => {
    expect(cleanPrompt('node.js vs deno, round 3').ok).toBe(true)
    expect(cleanPrompt('the U.S. tax code as a monorepo').ok).toBe(true)
  })
})

describe('addressKey', () => {
  test('IPv4 and mapped IPv4 are the address', () => {
    expect(addressKey('203.0.113.7')).toBe('203.0.113.7')
    expect(addressKey('::ffff:203.0.113.7')).toBe('203.0.113.7')
  })
  test('IPv6 groups by /64, however it is written', () => {
    expect(addressKey('2001:db8:abcd:12::1')).toBe('2001:db8:abcd:12::/64')
    expect(addressKey('2001:0db8:abcd:0012:ffff:1:2:3')).toBe('2001:db8:abcd:12::/64')
    expect(addressKey('2001:DB8:ABCD:12:aaaa::9')).toBe('2001:db8:abcd:12::/64')
    expect(addressKey('2001:db8::1')).toBe('2001:db8:0:0::/64')
  })
})

describe('extractJson', () => {
  test('bare, fenced, and wrapped in words', () => {
    expect(extractJson('{"a":1}')).toEqual({ a: 1 })
    expect(extractJson('```json\n{"a":2}\n```')).toEqual({ a: 2 })
    expect(extractJson('Here you go: {"a":{"b":3}} Enjoy.')).toEqual({ a: { b: 3 } })
  })
  test('no JSON throws', () => {
    expect(() => extractJson('no comic today')).toThrow()
    expect(() => extractJson('{not json}')).toThrow()
  })
})
