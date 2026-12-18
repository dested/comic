import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { buttonVariants } from '~/components/ui/button'
import { useTRPC } from '~/lib/trpc'

function Demo({ name, alt, wide = false }: { name: string; alt: string; wide?: boolean }) {
  return (
    <figure className={wide ? 'overflow-x-auto border-2 border-foreground bg-white p-2' : 'border-2 border-foreground bg-white p-2'}>
      <img src={`/demo/${name}.svg`} alt={alt} loading="lazy" className={wide ? 'w-full min-w-[640px]' : 'w-full'} />
    </figure>
  )
}

function Code({ children }: { children: string }) {
  return <pre className="max-h-96 overflow-y-auto whitespace-pre-wrap break-words border-2 border-foreground bg-muted p-3 font-mono text-xs leading-relaxed">{children}</pre>
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-6 space-y-4">
      <h2 className="font-display text-3xl uppercase tracking-wide">{title}</h2>
      {children}
    </section>
  )
}

export function HowPage() {
  const trpc = useTRPC()
  const { data } = useQuery(trpc.comics.how.queryOptions())
  return (
    <article className="space-y-14 [&_p]:leading-relaxed">
      <header className="space-y-4">
        <h1 className="font-display text-4xl uppercase leading-tight tracking-wide sm:text-5xl">How the engine draws</h1>
        <p>
          No image model draws these comics. Claude writes a comic as JSON, and about four thousand lines of TypeScript draw every line of it as SVG.
          Same JSON, same picture, every time. Every drawing on this page comes out of that same engine.
        </p>
      </header>

      <Section id="json" title="A comic is a JSON file">
        <p>
          A comic is 740 pixels wide. It has rows; each row has a height and one to five panels; each panel holds a list of elements. Positions are
          fractions of the panel, so nobody does pixel math. There are ten kinds of element: figures, speech, free text, labels, 54 props, lines,
          shapes, charts, crowds, and freehand sketches. One schema types the comics written by hand, validates what the model sends back, and becomes
          the JSON Schema the model is held to.
        </p>
        <Demo name="example" alt="A two-panel comic drawn from the JSON below" />
        <details className="border-2 border-foreground">
          <summary className="cursor-pointer px-3 py-2 font-display text-lg uppercase tracking-wide">The JSON for that comic</summary>
          {data ? <Code>{data.exampleJson}</Code> : null}
        </details>
        <p>
          What isn’t in it: no coordinates for the words, no tail angles, no line widths. Speech names who says it, and the layout pass works out where
          the words go.
        </p>
      </Section>

      <Section id="figures" title="A stick figure is twelve joints">
        <p>
          A pose is a lean plus two angles per limb, measured from straight down. The solver walks out from the hip: torso, neck and head, then each arm
          and leg. The one clever bit is the hip: its height is however far the legs reach down. Standing legs point down, so the hip sits high; a
          seated figure’s thighs point forward, so the same solve drops the hip to chair height and the feet still land on the floor. Sitting, kneeling
          and typing come out of the same code with no special cases.
        </p>
        <Demo name="skeleton" alt="A stick figure's skeleton with its joints and angles marked" />
        <p>Thirty-five poses are rows in a table. When a comic needs one the table doesn’t have, a figure overrides any angle.</p>
        <Demo name="poses" alt="All 35 poses" wide />
      </Section>

      <Section id="pen" title="The pen wanders on purpose">
        <p>
          xkcd lines aren’t sketchy; they’re one clean stroke that drifts a little. The pen splits a line every twelve pixels or so, pushes each point
          sideways by a slow bump that’s zero at both ends (so lines still meet), adds a faint second wave and a whisper of noise, then draws one smooth
          curve through the points. Each panel has its own seed, so the wobble is the same every time it’s drawn.
        </p>
        <Demo name="pen-build" alt="A straight line split into points, pushed sideways, and smoothed" />
        <Demo name="pen-wobble" alt="The same line at three wobble settings" />
      </Section>

      <Section id="lettering" title="Lettering, one letter at a time">
        <p>
          The words are the xkcd font cut into shapes, not text. Each letter gets its own tiny tilt, bob and size, so no two E’s match, and an
          emphasised word is bolder and leans, the way Randall letters it.
        </p>
        <Demo name="letters" alt="Lettering with each letter slightly tilted and shifted" />
      </Section>

      <Section id="speech" title="Speech places itself, and says when it can’t">
        <p>
          Speech stacks from the top of the panel in reading order, steps around tails and screens, and draws a tail to the speaker’s head. When it
          can’t make room, it doesn’t guess: it writes a warning. Those warnings go back to the model with its own comic, and the model fixes it. Left: a
          first draft. Right: after one round of fixes.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Demo name="cramped" alt="A cramped panel where the words run into a head" />
          <Demo name="fixed" alt="The same panel after the model fixed it" />
        </div>
        {data ? <Code>{data.crampedWarnings.join('\n')}</Code> : null}
      </Section>

      <Section id="custom" title="Drawing anything else">
        <p>
          When a comic needs a pose the table doesn’t have, a figure overrides its joints. When it needs a thing no prop draws, there are lines and
          shapes, and a sketch: a handful of strokes in a box, drawn with the same pen. The kite below is a figure override plus a line plus a shape. The
          duck is a sketch the model could have written.
        </p>
        <Demo name="kite" alt="A figure flying a kite drawn from lines and shapes" />
        <Demo name="sketch" alt="A rubber duck drawn as a sketch, talking back" />
        <details className="border-2 border-foreground">
          <summary className="cursor-pointer px-3 py-2 font-display text-lg uppercase tracking-wide">The duck’s strokes</summary>
          {data ? <Code>{data.sketchJson}</Code> : null}
        </details>
      </Section>

      <Section id="library" title="What it can draw">
        <Demo name="hair" alt="Ten hairstyles" wide />
        <Demo name="hats" alt="Twelve hats" wide />
        <Demo name="held" alt="Twenty things a figure can hold" wide />
        <Demo name="props" alt="All 54 props" wide />
      </Section>

      <Section id="guards" title="Keeping it open and cheap">
        <p>
          Everything is public: your prompt goes to Claude, and the prompt and comic go in the gallery. Before anything is drawn, Claude Haiku reads the
          prompt and turns away anything aimed at a real person, anything hateful or sexual, ads, and attempts to talk the system out of drawing comics.
          After the comic is drawn, Haiku reads every word of it before it’s published. Each address gets a few comics an hour, one at a time.
        </p>
        <p>
          Every model call is priced and written to a ledger, and the meter on the front page reads that ledger. An Opus comic costs about four to
          twenty cents. When the fund runs out, the generator stops and the gallery stays.
        </p>
        <p className="text-sm text-muted-foreground">
          Comic style after xkcd by Randall Munroe (CC BY-NC 2.5). Lettering: xkcd-script by the ipython/xkcd-font project (CC BY-NC 3.0). Not
          affiliated with xkcd.
        </p>
      </Section>

      <div className="flex flex-wrap gap-3">
        <Link to="/" className={buttonVariants({ size: 'lg' })}>
          Make a comic
        </Link>
        <Link to="/c/ceiling" className={buttonVariants({ variant: 'outline', size: 'lg' })}>
          Read Ceiling
        </Link>
      </div>
    </article>
  )
}
