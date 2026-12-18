import type * as express from 'express'
import { dehydrate, QueryClient } from '@tanstack/react-query'
import { createTRPCClient, httpBatchLink } from '@trpc/client'
import { createTRPCOptionsProxy } from '@trpc/tanstack-react-query'
import ReactDomServer from 'react-dom/server'
import superjson from 'superjson'
import {
  RouterContextProvider,
  StaticRouterProvider,
  createStaticHandler,
  createStaticRouter,
} from 'react-router'
import { env } from '../server/env'
import { appRouter } from '../server/router'
import { contextFor, cookieValue, VISITOR_COOKIE } from '../server/trpc'
import App from './App'
import { serializeSsrState } from './lib/ssr-state'
import { routes } from './app/routes'
import { clientsContext } from './lib/router-context'

export async function render(req: express.Request): Promise<{
  html: string
  status: number
  /** superjson-serialized React Query cache, ready to inline as a JS expression */
  ssrState: string
}> {
  const fetchRequest = expressToFetch(req)

  const queryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: 60_000 } },
  })

  const trpcServer = createTRPCOptionsProxy({
    router: appRouter,
    ctx: contextFor({ ip: req.ip, visitor: cookieValue(req.headers.cookie, VISITOR_COOKIE) }),
    queryClient,
  })

  const requestContext = new RouterContextProvider()
  requestContext.set(clientsContext, { queryClient, trpc: trpcServer })

  const { query, dataRoutes } = createStaticHandler(routes)
  const routerContext = await query(fetchRequest, { requestContext })

  if (routerContext instanceof Response) throw routerContext

  const router = createStaticRouter(dataRoutes, routerContext)

  // Loopback tRPC client for any non-prefetched query that runs during render.
  // Prefetched queries land in queryClient cache and won't hit this.
  const cookieHeader = req.headers.cookie
  const trpcClient = createTRPCClient<typeof appRouter>({
    links: [
      httpBatchLink({
        url: `http://localhost:${env.PORT}/api/trpc`,
        transformer: superjson,
        headers: () => (cookieHeader ? { cookie: cookieHeader } : {}),
      }),
    ],
  })

  const html = ReactDomServer.renderToString(
    <App queryClient={queryClient} trpcClient={trpcClient} dehydratedState={null}>
      <StaticRouterProvider router={router} context={routerContext} />
    </App>
  )

  // statusCode reflects loader-thrown Responses and unmatched-route 404s, so
  // the server returns the right HTTP status (not a blanket 200).
  return {
    html,
    status: routerContext.statusCode,
    ssrState: serializeSsrState({ dehydratedState: dehydrate(queryClient) }),
  }
}

function expressToFetch(req: express.Request): Request {
  const origin = `${req.protocol}://${req.get('host')}`
  const url = new URL(req.originalUrl || req.url, origin)
  const controller = new AbortController()
  req.on('close', () => controller.abort())

  const headers = new Headers()
  for (const [key, values] of Object.entries(req.headers)) {
    if (!values) continue
    if (Array.isArray(values)) {
      for (const v of values) headers.append(key, v)
    } else {
      headers.set(key, values)
    }
  }

  const init: RequestInit = {
    method: req.method,
    headers,
    signal: controller.signal,
  }
  // probe-ignore: unreachable today: server.ts sends only GET and HEAD here, neither has a body
  if (req.method !== 'GET' && req.method !== 'HEAD') init.body = req.body

  return new Request(url.href, init)
}
