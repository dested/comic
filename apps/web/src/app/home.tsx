import { useSuspenseQuery } from '@tanstack/react-query'
import { useTRPC } from '~/lib/trpc'
import { MakeForm } from './make-form'

export function HomePage() {
  const trpc = useTRPC()
  const { data } = useSuspenseQuery(trpc.comics.ceiling.queryOptions())
  return (
    <article className="space-y-6">
      <h1 className="text-center font-display text-4xl uppercase tracking-wide">{data.title}</h1>
      <figure className="mx-auto max-w-[740px]">
        <img
          src="/ceiling.png"
          srcSet="/ceiling.png 1x, /ceiling.png?scale=2 2x"
          width={data.width}
          height={data.height}
          alt="A long comic in stick figures: twenty years of writing code by hand, then Copilot, Cursor, Claude, Opus 4.5 and Opus 5.5, the ceiling disappearing, and a New Year's Eve sky."
          title={data.alt}
          className="h-auto w-full"
        />
        <figcaption className="mt-3 text-center text-sm italic text-muted-foreground">{data.alt}</figcaption>
      </figure>
      <section id="make" className="mx-auto max-w-[740px] space-y-4 border-t-2 border-foreground pt-8">
        <h2 className="font-display text-3xl uppercase tracking-wide">Make your own</h2>
        <MakeForm />
      </section>
    </article>
  )
}
