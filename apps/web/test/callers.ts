// Who calls the router in API tests: the real appRouter with a real context. No accounts in this project, so a
// caller is an address, a visitor cookie, and (for /admin) the admin token.

import { appRouter } from '../server/router'
import { contextFor, type Context } from '../server/trpc'
import { TEST_ADMIN_TOKEN } from './env'

export type Api = ReturnType<typeof appRouter.createCaller>

let seq = 0
/** A fresh address in 10.77.x.y, so one test's limits never touch another's. */
export const freshIp = (): string => {
  seq += 1
  return `10.77.${Math.floor(seq / 250)}.${(seq % 250) + 1}`
}

/** An anonymous visitor: its own address and cookie unless given. */
export async function asAnon(opts: { ip?: string; visitor?: string } = {}): Promise<{ api: Api; context: Context }> {
  const ip = opts.ip ?? freshIp()
  const context = contextFor({ ip, visitor: opts.visitor ?? `visitor-${ip}` })
  return { api: appRouter.createCaller(context), context }
}

/** The admin: the right x-admin-token. */
export async function asAdmin(): Promise<{ api: Api; context: Context }> {
  const ip = freshIp()
  const context = contextFor({ ip, visitor: `admin-${ip}`, adminToken: TEST_ADMIN_TOKEN })
  return { api: appRouter.createCaller(context), context }
}
