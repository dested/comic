import { useInfiniteQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router'
import { ComicCard } from '~/components/comics/comic-card'
import { Button } from '~/components/ui/button'
import { useTRPC } from '~/lib/trpc'
import { cn } from '~/lib/utils'

export const SORTS = [
  { id: 'hot', label: 'Hot' },
  { id: 'top', label: 'Top' },
  { id: 'new', label: 'New' },
] as const
export type Sort = (typeof SORTS)[number]['id']
export const sortFrom = (s: string | null): Sort => SORTS.find((x) => x.id === s)?.id ?? 'hot'

export function GalleryPage() {
  const [params] = useSearchParams()
  const sort = sortFrom(params.get('sort'))
  const trpc = useTRPC()
  const q = useInfiniteQuery(trpc.comics.list.infiniteQueryOptions({ sort }, { getNextPageParam: (last) => last.nextCursor }))
  const items = q.data?.pages.flatMap((p) => p.items) ?? []

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-display text-4xl uppercase tracking-wide">Gallery</h1>
        <nav aria-label="Sort" className="flex border-2 border-foreground">
          {SORTS.map((s) => (
            <Link
              key={s.id}
              to={s.id === 'hot' ? '/gallery' : `/gallery?sort=${s.id}`}
              aria-current={sort === s.id ? 'page' : undefined}
              className={cn('px-4 py-1.5 font-display text-lg uppercase tracking-wide', sort === s.id ? 'bg-foreground text-background' : 'hover:bg-accent')}>
              {s.label}
            </Link>
          ))}
        </nav>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {items.map((c) => (
          <ComicCard key={c.id} comic={c} />
        ))}
      </div>
      {q.hasNextPage ? (
        <Button variant="outline" onClick={() => void q.fetchNextPage()} disabled={q.isFetchingNextPage}>
          {q.isFetchingNextPage ? 'Loading…' : 'More comics'}
        </Button>
      ) : null}
    </div>
  )
}
