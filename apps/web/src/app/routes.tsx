import type { LoaderFunctionArgs, RouteObject } from 'react-router'
import { clientsContext } from '~/lib/router-context'
import { ComicPage } from './comic'
import { RouteErrorBoundary } from './error-boundary'
import { HomePage } from './home'
import { Layout } from './layout'
import { MakePage } from './make'

// Loaders read the typed context in ~/lib/router-context.ts, which
// entry-server.tsx (SSR) and index.tsx (browser) fill, so no loader branches
// on where it runs.

async function homeLoader({ context }: LoaderFunctionArgs): Promise<null> {
  const { queryClient, trpc } = context.get(clientsContext)
  await queryClient.prefetchQuery(trpc.comics.ceiling.queryOptions())
  return null
}

async function comicLoader({ context, params }: LoaderFunctionArgs): Promise<null> {
  const { queryClient, trpc } = context.get(clientsContext)
  await queryClient.prefetchQuery(trpc.comics.get.queryOptions({ id: params.id ?? '' }))
  return null
}

export const routes: RouteObject[] = [
  {
    id: 'root',
    path: '/',
    Component: Layout,
    ErrorBoundary: RouteErrorBoundary,
    children: [
      { index: true, Component: HomePage, loader: homeLoader },
      { path: 'make', Component: MakePage },
      { path: 'c/:id', Component: ComicPage, loader: comicLoader },
    ],
  },
]
