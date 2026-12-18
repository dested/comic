import type { LoaderFunctionArgs, RouteObject } from 'react-router'
import { clientsContext } from '~/lib/router-context'
import { AdminPage } from './admin'
import { ComicPage } from './comic'
import { RouteErrorBoundary } from './error-boundary'
import { GalleryPage, sortFrom } from './gallery'
import { HomePage, HOME_HOT } from './home'
import { HowPage } from './how'
import { Layout } from './layout'

// Loaders read the typed context in ~/lib/router-context.ts, which
// entry-server.tsx (SSR) and index.tsx (browser) fill, so no loader branches
// on where it runs.

async function homeLoader({ context }: LoaderFunctionArgs): Promise<null> {
  const { queryClient, trpc } = context.get(clientsContext)
  await Promise.all([
    queryClient.prefetchQuery(trpc.comics.fund.queryOptions()),
    queryClient.prefetchQuery(trpc.comics.list.queryOptions({ sort: 'hot', limit: HOME_HOT })),
  ])
  return null
}

async function galleryLoader({ context, request }: LoaderFunctionArgs): Promise<null> {
  const { queryClient, trpc } = context.get(clientsContext)
  const sort = sortFrom(new URL(request.url).searchParams.get('sort'))
  await queryClient.prefetchInfiniteQuery(trpc.comics.list.infiniteQueryOptions({ sort }, { getNextPageParam: (last) => last.nextCursor }))
  return null
}

async function comicLoader({ context, params }: LoaderFunctionArgs): Promise<null> {
  const { queryClient, trpc } = context.get(clientsContext)
  await queryClient.prefetchQuery(trpc.comics.get.queryOptions({ id: params.id ?? '' }))
  return null
}

async function howLoader({ context }: LoaderFunctionArgs): Promise<null> {
  const { queryClient, trpc } = context.get(clientsContext)
  await queryClient.prefetchQuery(trpc.comics.how.queryOptions())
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
      { path: 'gallery', Component: GalleryPage, loader: galleryLoader },
      { path: 'how', Component: HowPage, loader: howLoader },
      { path: 'c/:id', Component: ComicPage, loader: comicLoader },
      { path: 'admin', Component: AdminPage },
    ],
  },
]
