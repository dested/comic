import { initTRPC } from '@trpc/server'
import type { CreateExpressContextOptions } from '@trpc/server/adapters/express'
import type { IncomingHttpHeaders } from 'node:http'
import superjson from 'superjson'
import type { Access } from './procedure-access'

// No accounts in this project (init --no-auth). The caller's IP is all a procedure knows (rate limits).
export type Context = { ip: string }

/** The context for every caller (HTTP here, the SSR proxy in entry-server). */
export function contextFor(ip = 'local'): Context {
  return { ip }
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

/** The context for a request's headers: any adapter (Express here, a WebSocket upgrade) ends up here. */
export async function contextFromHeaders(headers: Headers, remote?: string): Promise<Context> {
  const forwarded = headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  return contextFor(forwarded || remote || 'unknown')
}

export function createContext({ req }: CreateExpressContextOptions): Promise<Context> {
  return contextFromHeaders(toHeaders(req.headers), req.socket.remoteAddress)
}

// Every builder tags its procedures with who may call them (procedure-access.ts
// ACCESS): `bun run access:table` writes server/router.access.md from the tags.
export type Meta = { access: Access }

// superjson on the wire: procedures return real Dates/Maps/BigInts and the
// client gets them back as such. Every client link must use it too.
const t = initTRPC.context<Context>().meta<Meta>().create({ transformer: superjson })

export const router = t.router
export const publicProcedure = t.procedure.meta({ access: 'public' })
