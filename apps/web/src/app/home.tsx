import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { ComicCard } from '~/components/comics/comic-card'
import { FundMeter } from '~/components/comics/fund-meter'
import { thumbUrl } from '~/components/comics/types'
import { buttonVariants } from '~/components/ui/button'
import { useTRPC } from '~/lib/trpc'
import { MakeForm } from './make-form'

export const HOME_HOT = 4

const SNIPPET = `{ "type": "figure", "id": "me", "x": 0.3,
  "pose": "type", "desk": "monitor" },
{ "type": "figure", "id": "lead", "x": 0.75,
  "pose": "arms-crossed", "facing": "left" },
{ "type": "say", "who": "me",
  "text": "I rewrote it in *Zig*." }`

const STEPS = [
  {
    title: 'Claude writes it',
    body: 'Opus 5.5 (or Sonnet) writes the comic as JSON: rows, panels, who stands where, what they say. There is no image model anywhere.',
    show: <pre className="min-w-0 whitespace-pre-wrap break-words border-2 border-foreground bg-muted p-3 font-mono text-xs leading-relaxed">{SNIPPET}</pre>,
  },
  {
    title: 'Code draws it',
    body: 'A few thousand lines of TypeScript turn the JSON into ink: a skeleton for every stick figure, a pen that wobbles on purpose, every letter placed by hand in the xkcd font.',
    show: <img src="/demo/skeleton.svg" alt="A stick figure's skeleton with its joints marked" loading="lazy" className="w-full border-2 border-foreground bg-white p-2" />,
  },
  {
    title: 'It checks its own work',
    body: 'The renderer reports what it got wrong, like words running into a head, and the model fixes it. Left: a first draft. Right: after one fix.',
    show: (
      <div className="grid grid-cols-2 gap-2">
        <img src="/demo/cramped.svg" alt="A first draft with the words running into a head" loading="lazy" className="w-full border-2 border-foreground bg-white p-1" />
        <img src="/demo/fixed.svg" alt="The same panel after the model fixed it" loading="lazy" className="w-full border-2 border-foreground bg-white p-1" />
      </div>
    ),
  },
] as const

export function HomePage() {
  const trpc = useTRPC()
  const { data: hot } = useQuery(trpc.comics.list.queryOptions({ sort: 'hot', limit: HOME_HOT }))
  const { data: fund } = useQuery(trpc.comics.fund.queryOptions())
  const budget = fund ? `$${Math.round(fund.budgetUsd)}` : 'the fund'

  return (
    <div className="space-y-16">
      <section className="space-y-5">
        <h1 className="font-display text-4xl uppercase leading-tight tracking-wide sm:text-5xl">Type an idea, get a comic</h1>
        <MakeForm />
        <p className="text-sm text-muted-foreground">
          Everything here is public. Your prompt is sent to Claude to write the comic, then your prompt and the comic go in the gallery for
          anyone to see. Sal put in {budget}; when it runs out, the generator stops.
        </p>
        <FundMeter />
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-3xl uppercase tracking-wide">Hot right now</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {(hot?.items ?? []).map((c) => (
            <ComicCard key={c.id} comic={c} />
          ))}
        </div>
        <Link to="/gallery" className={buttonVariants({ variant: 'outline' })}>
          The whole gallery
        </Link>
      </section>

      <section className="space-y-6">
        <h2 className="font-display text-3xl uppercase tracking-wide">How it works</h2>
        <ol className="space-y-8">
          {STEPS.map((s, i) => (
            <li key={s.title} className="grid items-center gap-4 sm:grid-cols-[1fr_1.2fr] [&>*]:min-w-0">
              <div className="space-y-2">
                <h3 className="font-display text-2xl uppercase tracking-wide">
                  {i + 1}. {s.title}
                </h3>
                <p>{s.body}</p>
              </div>
              {s.show}
            </li>
          ))}
          <li className="space-y-2">
            <h3 className="font-display text-2xl uppercase tracking-wide">4. Two cheap checks</h3>
            <p>
              Claude Haiku reads your prompt before anything is drawn, and reads every word of the finished comic before it’s published. Anything
              that goes after a real person, or isn’t a comic at all, stops there.
            </p>
          </li>
        </ol>
        <Link to="/how" className={buttonVariants({ variant: 'outline' })}>
          How the engine draws, in detail
        </Link>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-3xl uppercase tracking-wide">Ceiling</h2>
        <Link to="/c/ceiling" className="block border-2 border-foreground bg-white">
          <img src={thumbUrl('ceiling')} alt="Ceiling, a comic" loading="lazy" className="w-full" />
        </Link>
        <p>Twenty years of writing code, then the year the ceiling disappeared. Sal’s own story in 113 panels, drawn by this same engine.</p>
        <Link to="/c/ceiling" className={buttonVariants()}>
          Read Ceiling
        </Link>
      </section>
    </div>
  )
}
