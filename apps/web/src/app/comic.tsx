import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { Button, buttonVariants } from '~/components/ui/button'
import { useTRPC } from '~/lib/trpc'

const WAIT_LINES = ['Sharpening the pencil', 'Drawing stick figures', 'Lettering by hand', 'Checking that nobody talks through their own head', 'Erasing a joke that was too long']

export function ComicPage() {
  const { id = '' } = useParams()
  const trpc = useTRPC()
  const q = useQuery({
    ...trpc.comics.get.queryOptions({ id }),
    refetchInterval: (query) => {
      const s = query.state.data?.status
      return s === 'done' || s === 'failed' ? false : 2000
    },
  })
  const [copied, setCopied] = useState(false)
  const [tick, setTick] = useState(0)
  const waiting = !q.data || q.data.status === 'queued' || q.data.status === 'drawing'
  const title = q.data?.status === 'done' ? q.data.title : null
  useEffect(() => {
    if (title) document.title = `${title} · Ceiling`
  }, [title])
  useEffect(() => {
    if (!waiting) return
    const t = window.setInterval(() => setTick((n) => n + 1), 5000)
    return () => window.clearInterval(t)
  }, [waiting])

  if (q.isError || q.data === null) {
    return (
      <section className="space-y-4 text-center">
        <h1 className="font-display text-3xl uppercase">No comic here</h1>
        <Link to="/make" className={buttonVariants()}>Make one</Link>
      </section>
    )
  }
  const c = q.data
  if (!c || c.status === 'queued' || c.status === 'drawing') {
    return (
      <section className="space-y-4 py-16 text-center">
        <h1 className="font-display text-3xl uppercase">
          {c?.queuePosition ? `Number ${c.queuePosition} in line` : `${WAIT_LINES[tick % WAIT_LINES.length] ?? 'Drawing'}…`}
        </h1>
        {c ? <p className="mx-auto max-w-md text-muted-foreground">"{c.prompt}"</p> : null}
      </section>
    )
  }
  if (c.status === 'failed') {
    return (
      <section className="space-y-4 py-16 text-center">
        <h1 className="font-display text-3xl uppercase">That one didn't draw</h1>
        <p className="mx-auto max-w-md text-sm text-muted-foreground">{c.error}</p>
        <Link to="/make" className={buttonVariants()}>Try again</Link>
      </section>
    )
  }
  const copy = async () => {
    await navigator.clipboard.writeText(window.location.href)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1500)
  }
  return (
    <article className="space-y-5">
      <h1 className="text-center font-display text-4xl uppercase tracking-wide">{c.title}</h1>
      <figure className="mx-auto max-w-[740px]">
        <img src={`/c/${c.id}.png`} srcSet={`/c/${c.id}.png 1x, /c/${c.id}.png?scale=2 2x`} alt={c.title ?? 'A comic'} title={c.alt ?? undefined} className="h-auto w-full" />
        {c.alt ? <figcaption className="mt-3 text-center text-sm italic text-muted-foreground">{c.alt}</figcaption> : null}
      </figure>
      <div className="mx-auto flex max-w-[740px] flex-wrap items-center justify-center gap-3">
        <Button variant="outline" onClick={copy}>{copied ? 'Copied' : 'Copy link'}</Button>
        <a href={`/c/${c.id}.png?scale=2`} download={`${c.id}.png`} className={buttonVariants({ variant: 'outline' })}>Download PNG</a>
        <Link to="/make" className={buttonVariants()}>Make another</Link>
      </div>
      <p className="text-center text-xs text-muted-foreground">
        "{c.prompt}" · {c.model === 'opus' ? 'Opus 5.5' : 'Sonnet 5.5'}
        {c.seconds !== null ? ` · ${c.seconds}s` : ''}
        {c.rounds ? ` · fixed its own layout ${c.rounds}×` : ''}
      </p>
    </article>
  )
}
