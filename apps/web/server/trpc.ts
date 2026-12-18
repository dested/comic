import { initTRPC, TRPCError } from '@trpc/server'
import type { CreateExpressContextOptions } from '@trpc/server/adapters/express'
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import type { IncomingHttpHeaders } from 'node:http'
import superjson from 'superjson'
import { addressKey } from './comics/rules'
import { env } from './env'
import type { Access } from './procedure-access'

// No accounts in this project (init --no-auth). A caller is an address (hashed, IPv6 by /64) for abuse limits, an
// anonymous visitor cookie for votes, and an admin flag from the x-admin-token header.
export type Context = { ip: string; ipHash: string; voter: string; isAdmin: boolean }

export const VISITOR_COOKIE = 'v'

const sha = (s: string): string => createHash('sha256').update(s).digest('base64url').slice(0, 22)
export const hashAddress = (ip: string): string => sha(`${env.IP_SALT ?? 'dev-salt'}|${addressKey(ip)}`)

function tokenMatches(given: string | undefined): boolean {
  const want = env.ADMIN_TOKEN
  if (!want || !given) return false
  const a = Buffer.from(given)
  const b = Buffer.from(want)
  return a.length === b.length && timingSafeEqual(a, b)
}

/** The context for every caller (HTTP here, the SSR proxy in entry-server, tests). */
export function contextFor(opts: { ip?: string; visitor?: string; adminToken?: string } = {}): Context {
  const ip = opts.ip ?? 'local'
  return { ip, ipHash: hashAddress(ip), voter: sha(`voter|${opts.visitor ?? `ip:${ip}`}`), isAdmin: tokenMatches(opts.adminToken) }
}

/** Node's header object as a Fetch `Headers`. */
export function toHeaders(raw: IncomingHttpHeaders): Headers {
  const headers = new Headers()
  for (const [key, value] of Object.entries(raw)) {
    if (value === undefined) continue
    if (Array.isArray(value)) {
      for (const v of value) headers.append(key, v)
    } else {
      headers.set(key, value)
    }
  }
  return headers
}

export function cookieValue(header: string | null | undefined, name: string): string | undefined {
  for (const part of (header ?? '').split(';')) {
    const [k, ...v] = part.trim().split('=')
    if (k === name) return decodeURIComponent(v.join('='))
  }
  return undefined
}

/** The context for a request's headers: any adapter (Express here, a WebSocket upgrade) ends up here. */
export async function contextFromHeaders(headers: Headers, ip?: string): Promise<Context> {
  return contextFor({ ip, visitor: cookieValue(headers.get('cookie'), VISITOR_COOKIE), adminToken: headers.get('x-admin-token') ?? undefined })
}

export function createContext({ req, res }: CreateExpressContextOptions): Promise<Context> {
  // `trust proxy` is 1 (server.ts): req.ip is the address Drydock's Caddy saw, which a client can't forge.
  const headers = toHeaders(req.headers)
  if (!cookieValue(headers.get('cookie'), VISITOR_COOKIE)) {
    const visitor = randomBytes(16).toString('base64url')
    res.cookie(VISITOR_COOKIE, visitor, { httpOnly: true, sameSite: 'lax', secure: req.secure, maxAge: 365 * 24 * 3600 * 1000, path: '/' })
    headers.set('cookie', `${headers.get('cookie') ?? ''}; ${VISITOR_COOKIE}=${visitor}`)
  }
  return contextFromHeaders(headers, req.ip ?? req.socket.remoteAddress)
}

// Every builder tags its procedures with who may call them (procedure-access.ts
// ACCESS): `bun run access:table` writes server/router.access.md from the tags.
export type Meta = { access: Access }

// superjson on the wire: procedures return real Dates/Maps/BigInts and the
// client gets them back as such. Every client link must use it too.
const t = initTRPC.context<Context>().meta<Meta>().create({ transformer: superjson })

export const router = t.router
export const publicProcedure = t.procedure.meta({ access: 'public' })
export const adminProcedure = t.procedure.meta({ access: 'admin' }).use(({ ctx, next }) => {
  if (!ctx.isAdmin) throw new TRPCError({ code: 'FORBIDDEN', message: 'Admin token required.' })
  return next({ ctx })
})
