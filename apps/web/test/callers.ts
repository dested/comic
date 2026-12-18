// Who calls the router in API tests: the real appRouter with a real context.
// No accounts in this project (init --no-auth), so there is one caller.

import { appRouter } from '../server/router'
import { contextFor, type Context } from '../server/trpc'

export type Api = ReturnType<typeof appRouter.createCaller>

/** The anonymous caller: no session. */
export async function asAnon(): Promise<{ api: Api; context: Context }> {
  const context = contextFor()
  return { api: appRouter.createCaller(context), context }
}
