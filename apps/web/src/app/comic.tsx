import { useMutation, useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { modelName, type ComicDetail } from '~/components/comics/types'
import { VoteButton } from '~/components/comics/vote-button'
import { Button, buttonVariants } from '~/components/ui/button'
import { useTRPC } from '~/lib/trpc'

const WAIT_LINES = ['Sharpening the pencil', 'Drawing stick figures', 'Lettering by hand', 'Checking nobody talks through their own head', 'Cutting a joke that ran long']
const WAITING = new Set<ComicDetail['status']>(['queued', 'checking', 'drawing', 'reviewing'])

function Message({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <section className="space-y-4 py-16 text-center">
      <h1 className="font-display text-3xl uppercase tracking-wide">{title}</h1>
      {children}
    </section>
  )
}

function Waiting({ c, tick }: { c: ComicDetail | undefined; tick: number }) {
  const title = !c
    ? 'Drawing…'
    : c.status === 'queued'
      ? c.queuePosition
        ? `Number ${c.queuePosition} in line`
        : 'In line'
      : c.status === 'checking'
        ? 'Reading your prompt…'
        : c.status === 'reviewing'
          ? 'Reading it over…'
          : `${WAIT_LINES[tick % WAIT_LINES.length] ?? 'Drawing'}…`
  return <Message title={title}>{c ? <p className="mx-auto max-w-md text-muted-foreground">“{c.prompt}”</p> : null}</Message>
}

function Report({ id }: { id: string }) {
  const trpc = useTRPC()
  const report = useMutation(trpc.comics.report.mutationOptions())
  if (report.isSuccess) return <span className="text-xs text-muted-foreground">Reported. Thanks.</span>
  return (
    <button
      type="button"
      onClick={() => {
        if (window.confirm('Report this comic? Enough reports take it down until someone looks.')) report.mutate({ id })
      }}
      className="text-xs text-muted-foreground underline-offset-2 hover:underline">
      Report
    </button>
  )
}

export function ComicPage() {
  const { id = '' } = useParams()
  const trpc = useTRPC()
  const q = useQuery({
    ...trpc.comics.get.queryOptions({ id }),
    refetchInterval: (query) => {
      const s = query.state.data?.status
      return s && WAITING.has(s) ? 2000 : false
    },
  })
  const [copied, setCopied] = useState(false)
  const [tick, setTick] = useState(0)
  const c = q.data
  const waiting = c === undefined || (c !== null && WAITING.has(c.status))
  const title = c?.status === 'done' ? c.title : null
  useEffect(() => {
    if (title) document.title = `${title} · Ceiling`
  }, [title])
  useEffect(() => {
    if (!waiting) return
    const t = window.setInterval(() => setTick((n) => n + 1), 5000)
    return () => window.clearInterval(t)
  }, [waiting])

  if (q.isError || c === null) {
    return (
      <Message title="No comic here">
        <Link to="/" className={buttonVariants()}>
          Make one
        </Link>
      </Message>
    )
  }
  if (!c || WAITING.has(c.status)) return <Waiting c={c} tick={tick} />
  if (c.status === 'rejected') {
    return (
      <Message title="We won’t draw that one">
        <p className="mx-auto max-w-md">{c.reason}</p>
        <Link to="/" className={buttonVariants()}>
          Try another idea
        </Link>
      </Message>
    )
  }
  if (c.status === 'removed') {
    return (
      <Message title="This comic was taken down">
        <Link to="/gallery" className={buttonVariants()}>
          See the gallery
        </Link>
      </Message>
    )
  }
  if (c.status === 'failed') {
    return (
      <Message title="That one didn’t draw">
        <p className="mx-auto max-w-md text-muted-foreground">“{c.prompt}”</p>
        <Link to="/" className={buttonVariants()}>
          Try again
        </Link>
      </Message>
    )
  }

  const copy = async () => {
    await navigator.clipboard.writeText(window.location.href)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1500)
  }
  const house = c.source === 'house'
  return (
    <article className="space-y-5">
      <h1 className="text-center font-display text-4xl uppercase tracking-wide">{c.title}</h1>
      <figure className="mx-auto max-w-[740px]">
        <img
          src={`/c/${c.id}.png`}
          srcSet={c.png2x ? `/c/${c.id}.png 1x, /c/${c.id}.png?scale=2 2x` : undefined}
          width={c.width ?? undefined}
          height={c.height ?? undefined}
          alt={c.title ?? 'A comic'}
          title={c.alt ?? undefined}
          className="h-auto w-full"
        />
        {c.alt ? <figcaption className="mt-3 text-center text-sm italic text-muted-foreground">{c.alt}</figcaption> : null}
      </figure>
      <div className="mx-auto flex max-w-[740px] flex-wrap items-center justify-center gap-3">
        <VoteButton id={c.id} votes={c.votes} voted={c.voted} size="lg" />
        <Button variant="outline" size="lg" onClick={copy}>
          {copied ? 'Copied' : 'Copy link'}
        </Button>
        <a href={c.png2x ? `/c/${c.id}.png?scale=2` : `/c/${c.id}.png`} download={`${c.id}.png`} className={buttonVariants({ variant: 'outline', size: 'lg' })}>
          Download
        </a>
        <Link to="/" className={buttonVariants({ size: 'lg' })}>
          Make one
        </Link>
      </div>
      <p className="text-center text-xs text-muted-foreground">
        {c.id === 'ceiling' ? 'By Sal, with Claude' : `“${c.prompt}” · ${modelName(c.model)}`}
        {!house && c.seconds !== null ? ` · ${c.seconds}s` : ''}
        {!house && c.rounds ? ` · fixed its own layout ${c.rounds}×` : ''}
        {house ? null : (
          <>
            {' · '}
            <Report id={c.id} />
          </>
        )}
      </p>
    </article>
  )
}
