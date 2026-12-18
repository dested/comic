// How the comic engine draws. Renders come from the engine itself: bun plans/artifacts/how-the-engine-draws.renders.ts
// Build: better-artifact build plans/artifacts/how-the-engine-draws.tsx
import { Callout, Details, Doc, DocCode, DocDefs, DocFigure, DocSection, DocSubsection, DocTable } from "better-artifact";
import { CRAMPED_WARNINGS, CUSTOM_JSON, EXAMPLE_JSON, R } from "/w/code/xkcd/plans/artifacts/how-the-engine-draws.data";

function Svg({ svg, className = "" }: { svg: string; className?: string }) {
  return <div className={`[&>svg]:block [&>svg]:h-auto [&>svg]:max-w-full ${className}`} dangerouslySetInnerHTML={{ __html: svg }} />;
}

function Sheet({ items, cols }: { items: readonly { name: string; svg: string }[]; cols: string }) {
  return (
    <div className={`grid ${cols} gap-x-2 gap-y-4`}>
      {items.map((it) => (
        <div key={it.name} className="flex flex-col items-center">
          <Svg svg={it.svg} className="[&>svg]:w-full" />
          <span className="mt-1 font-mono text-[11px] text-zinc-500">{it.name}</span>
        </div>
      ))}
    </div>
  );
}

const W = (p: string) => `W:\\code\\xkcd\\${p.replace(/\//g, "\\")}`;

export default function Page() {
  return (
    <Doc
      title="A comic is a JSON script, and TypeScript draws every line of it"
      date="December 17, 2026"
      authors={["Claude (Opus 5.5)"]}
      lead={
        <p>
          Yes, it's a DSL. A comic is a typed JSON document: rows of panels, each panel a list of elements like "a figure here, in this pose" or "this
          person says this". Nothing is an image. About 3,500 lines of TypeScript in <code>packages/comic</code> turn that JSON into SVG: a skeleton for
          every stick figure, a pen that wobbles every line, the xkcd font cut into shapes letter by letter, and a layout pass for the speech. It's all
          seeded, so the same JSON draws the same picture every time. Custom drawing works at three levels: bend a figure's joints, compose lines and
          shapes, or teach the engine a new thing in code.
        </p>
      }
      facts={[
        { value: "9", label: "Element types" },
        { value: "35", label: "Poses" },
        { value: "54", label: "Props" },
        { value: "430", label: "Elements in Ceiling" },
      ]}
      sources={[W("packages/comic/src"), W("packages/comic/story/ceiling.ts"), W("plans/artifacts/how-the-engine-draws.renders.ts")]}
    >
      <DocSection id="dsl" title="The DSL is rows, panels and nine kinds of element" toc="The DSL">
        <p>
          The whole language is one zod schema (<code>src/schema.ts</code>). The comic is 740px wide; each row has a height and one to five panels; each
          panel has a relative width, a background and a list of elements. Positions are fractions of the panel (0 to 1), so nobody does pixel math. The same
          schema does three jobs: it types the comics I write by hand, it validates what a model sends back, and it becomes the JSON Schema that{" "}
          <code>claude -p --json-schema</code> holds the model to.
        </p>
        <DocTable
          firstCol="id"
          columns={["Element", "What it draws"]}
          rows={[
            ["figure", "A stick figure: pose, facing, scale, hair, hat, beard, glasses, something held, a desk and chair, joint overrides"],
            ["say", "Speech by someone: speech, thought, shout, electronic or whisper; placed automatically with a tail to the speaker"],
            ["text", "Free lettering anywhere: narration, sounds, signs"],
            ["label", "A word with a line pointing at something"],
            ["prop", "One of 54 drawn things: desks, screens, a ladder, a ceiling, a pony, the magic box"],
            ["line", "Any polyline or smooth curve, dashed or with an arrow: strings, leashes, motion lines, outlines"],
            ["shape", "A rect, circle or hand-drawn blob, filled or not"],
            ["chart", "Line or bar charts with log scales, ticks and arrow notes, in the xkcd style"],
            ["crowd", "Dozens or hundreds of small people, posed at random, drawn back to front"],
          ]}
        />
        <p>Here is a two-panel comic, the whole of it, and what the engine draws from it:</p>
        <DocFigure>
          <Svg svg={R.example.svg} className="[&>svg]:w-full" />
        </DocFigure>
        <Details title="The JSON for that comic">
          <DocCode title="merge.json">{EXAMPLE_JSON}</DocCode>
        </Details>
        <p>
          Notice what isn't in it: no coordinates for the words, no tail angles, no line widths. <code>who: "opus"</code> points at the magic box's id, and the
          layout pass works out where the words go. <code>who: "me.computer"</code> means the monitor at that figure's desk.
        </p>
      </DocSection>

      <DocSection id="figures" title="A stick figure is twelve joints solved from five pairs of angles" toc="Figures">
        <p>
          A pose is a lean plus two angles for each limb: the upper segment and the lower one, both measured from straight down, positive toward the way the
          figure faces. The solver walks out from the hip: torso up to the shoulder and neck, head on top, then each arm from the shoulder and each leg from the
          hip. Facing left just mirrors x. Rotation and lift apply last, around the hip, which is how <code>lie</code>, <code>fall</code> and{" "}
          <code>jump</code> work.
        </p>
        <DocFigure>
          <Svg svg={R.skeleton} className="[&>svg]:w-full" />
        </DocFigure>
        <p>
          The one clever bit is the hip. Its height isn't fixed; it's however far the legs reach down. A standing figure's legs point down, so the hip sits
          about 30px up. A seated figure's thighs point forward at 88°, so the same solve drops the hip to chair height and the feet still land on the floor.
          That's why sitting, kneeling and typing all come out of the same code with no special cases.
        </p>
        <DocCode title="figure.ts (trimmed)">{`const DIM = { R: 9.5, gap: 1.2, torso: 25, AU: 12.5, AL: 12, LU: 15.5, LL: 15 };

const STAND = { lean: 0, armF: [21, 13], armB: [-19, -11], legF: [9, 5], legB: [-9, -5] };
const P = {
  wave:  { ...STAND, armF: [118, 166] },
  shrug: { ...STAND, armF: [22, 105], armB: [-22, -105] },
  sit:   { lean: 0, armF: [18, 70], armB: [10, 62], legF: [88, 2], legB: [84, -4] },
  // … 35 in all
};

// hip height = the lowest foot: how far the legs reach down
const hip = pt(0, -Math.max(reach(pose.legF), reach(pose.legB), 4));`}</DocCode>
        <p>
          The lines are drawn with the pen (next section): the torso as one wandering line, each arm as a smooth curve through shoulder, elbow and hand, each leg
          as two straight-ish segments so knees stay crisp. The head is a slightly uneven circle. A raised arm's upper angle has to stay under about 130°, or
          it passes through the head: that limit came from looking at renders.
        </p>

        <DocSubsection id="poses" title="Thirty-five poses are just rows in a table" toc="Poses">
          <p>
            Adding a pose is one line of angles. When a comic needs something the table doesn't have, a figure takes <code>tweak</code>: the same angles,
            overriding the pose for that one figure.
          </p>
          <Sheet items={R.poses} cols="grid-cols-4 sm:grid-cols-7" />
        </DocSubsection>

        <DocSubsection id="looks" title="Hair, hats and held things hang off the joints" toc="Looks">
          <p>
            Hair and hats are drawn relative to the head's centre, radius and tilt; held things relative to the front hand. Each is drawn black on white into a
            scratch layer, then recoloured, so the same hat comes out white on black in a night panel.
          </p>
          <Sheet items={R.hair} cols="grid-cols-5 sm:grid-cols-10" />
          <Sheet items={R.hats} cols="grid-cols-6 sm:grid-cols-12" />
          <Sheet items={R.held} cols="grid-cols-5 sm:grid-cols-10" />
        </DocSubsection>
      </DocSection>

      <DocSection id="pen" title="The pen makes every line wander, the same way every time" toc="The pen">
        <p>
          xkcd lines aren't sketchy; they're one clean stroke that drifts a little. The pen does exactly that. A straight segment from A to B is split every
          12px or so. Each point is pushed sideways by a slow bump (half a sine wave, zero at both ends, so lines still meet), plus a faint second harmonic and
          a whisper of noise. Then one smooth curve goes through the points. Longer lines wander more, up to a cap.
        </p>
        <DocFigure>
          <Svg svg={R.penBuild} className="[&>svg]:w-full" />
        </DocFigure>
        <p>
          The dots above are the points with the wander turned up six times so you can see it. The <code>wobble</code> setting scales the whole effect: 0 is a
          ruler, 1 is xkcd, 2 is shaky.
        </p>
        <DocFigure>
          <Svg svg={R.penWobble} className="[&>svg]:w-full" />
        </DocFigure>
        <p>
          Every random number comes from a seeded generator, and each panel's seed is the comic's seed plus its row and panel number. So the same JSON gives
          the same drawing, byte for byte, and editing one panel doesn't redraw the wobble in the others. That's how I could change the engine and prove
          Ceiling didn't move: the PNG was identical.
        </p>
      </DocSection>

      <DocSection id="lettering" title="Lettering is the xkcd font cut into shapes, one letter at a time" toc="Lettering">
        <p>
          The handwriting is the xkcd-script font (from the ipython/xkcd-font project). The engine reads the TTF, and for every letter it pulls the outline
          out as a path and nudges it: a random tilt of about a degree, a quarter-pixel bounce, a one-and-a-half percent size wobble. Emphasis (
          <code>*really good*</code>) is 6% wider and slanted. Because the words end up as shapes, not text, the SVG needs no font to view and looks the same
          everywhere.
        </p>
        <DocFigure>
          <Svg svg={R.letters} className="[&>svg]:w-full" />
        </DocFigure>
        <p>
          The cost is size: Ceiling's SVG is 9.9 MB because every letter is geometry. The PNGs come out of resvg and my own encoder, which writes grayscale
          when the comic is black and white: 638 KB for the whole thing.
        </p>
      </DocSection>

      <DocSection id="speech" title="Speech places itself, and says when it can't" toc="Speech">
        <p>
          xkcd has no balloons: words float above the speaker with a thin line down to the head. The layout pass does what an artist does by eye:
        </p>
        <ul>
          <li>Wrap each speech to a width that fits the panel (55% of it, between 88 and 172px), leaning toward the middle so it doesn't hug the border.</li>
          <li>Stack speeches top to bottom in the order listed, so the panel reads in order; a later line from someone on the left must start below the earlier lines.</li>
          <li>The same speaker twice in a row gets a short tick instead of a second long tail.</li>
          <li>Tails steer around other words, and words step sideways off screens and whiteboards.</li>
        </ul>
        <p>When it can't make it fit, it doesn't fail quietly. It writes down what went wrong, in words a model can act on:</p>
        <DocFigure>
          <div className="grid gap-4 sm:grid-cols-2">
            <Svg svg={R.cramped.svg} className="[&>svg]:w-full" />
            <Svg svg={R.fixed.svg} className="[&>svg]:w-full" />
          </div>
        </DocFigure>
        <DocCode title="warnings from the left panel">{CRAMPED_WARNINGS.join("\n")}</DocCode>
        <p>
          The generator hands these straight back to the model with its own draft and asks for a fix, up to twice, then keeps whichever version had the fewest
          problems. That's "so long as Claude can see the results" built into the product. Ceiling has zero.
        </p>
      </DocSection>

      <DocSection id="props" title="Props are 54 small TypeScript functions" toc="Props">
        <p>
          Every prop is a function that gets the panel, a position, a scale and the pen, and draws with the same wobbly lines as everything else. They live in
          one table typed as <code>Record&lt;PropKind, …&gt;</code>, so adding a name to the schema without drawing it is a type error.
        </p>
        <Sheet items={R.props.map((p) => ({ name: p.kind, svg: p.svg }))} cols="grid-cols-3 sm:grid-cols-6" />
        <p>This is the one that plays Opus in Ceiling, the whole of it:</p>
        <DocCode title="props.ts: magicBox">{`function magicBox(p: P): Anchor {
  // A plain cardboard-ish cube with light spilling out of the top.
  const { x, y, s } = p;
  const w = 24 * s, h = 20 * s, dx = 8 * s, dy = 6 * s;
  const glow = p.el.value ?? 1;
  const x0 = x - w / 2 - dx / 2;
  const front = [pt(x0, y), pt(x0, y - h), pt(x0 + w, y - h), pt(x0 + w, y)];
  const topFace = [pt(x0, y - h), pt(x0 + dx, y - h - dy), pt(x0 + w + dx, y - h - dy), pt(x0 + w, y - h)];
  const side = [pt(x0 + w, y), pt(x0 + w, y - h), pt(x0 + w + dx, y - h - dy), pt(x0 + w + dx, y - dy)];
  if (glow > 0) {
    const cx = x0 + w / 2 + dx / 2, cy = y - h - dy / 2;
    const n = Math.round(7 + glow * 4);
    for (let i = 0; i < n; i++) {            // rays fanning out of the top
      const a = Math.PI + (i / (n - 1)) * Math.PI;
      const r0 = (w / 2 + 3) * (0.7 + 0.1 * (i % 2));
      const r1 = r0 + (6 + glow * 8) * s * (i % 2 ? 0.7 : 1);
      line(p, pt(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0 * 0.75),
              pt(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1 * 0.75), 1.1, 0.05);
    }
  }
  poly(p, side, true, 1.8, p.paper);
  poly(p, topFace, true, 1.8, p.ctx.dark ? '#fff' : '#f2f2f2');
  poly(p, front, true, 1.9, p.paper);
  return { x: x0 + w / 2 + dx / 2, y: y - h - dy / 2, r: 6 * s };   // where speech tails aim
}`}</DocCode>
      </DocSection>

      <DocSection id="custom" title="Custom drawing has three levels, and only the last needs code" toc="Custom drawing">
        <DocDefs
          items={[
            ["1. Bend the joints", "tweak on any figure overrides the pose's angles. A kite flyer is a standing figure with armF [112, 150]."],
            ["2. Compose", "line takes any list of points, straight or curved; shape draws rects, circles and filled blobs; label points at things. Outlines of anything are fair game."],
            ["3. Teach it", "A new prop is a TypeScript function plus one name in the schema; a new pose is one row of angles. Then every comic, and the model, can use it by name."],
          ]}
        />
        <p>Levels 1 and 2 together, all JSON, no new code:</p>
        <DocFigure>
          <Svg svg={R.custom.svg} className="[&>svg]:w-full" />
        </DocFigure>
        <Details title="The elements for the kite panel">
          <DocCode title="kite.json">{CUSTOM_JSON}</DocCode>
        </Details>
        <p>
          The limit today: the model can only use levels 1 and 2. It writes JSON, never code, so if someone asks for a dragon it has to build one out of lines
          and blobs, and a long list of points is where models get sloppy. Ceiling never hit this, because I wrote a prop whenever the story needed a new
          thing (the pony, the magic box, the cracked ceiling).
        </p>
        <Callout tone="brand" title="What I'd add: a sketch element">
          A <code>sketch</code> element would take a few strokes in the panel's own coordinates (each a short list of points, open or closed, filled or not)
          and run them through the same pen. The model could draw a dragon, a rocket or a cat without a new prop, and it would still wobble like everything
          else. The render warnings would catch the obvious mistakes, like a sketch drawn on top of someone's head.
        </Callout>
      </DocSection>

      <DocSection id="files" title="Where everything lives" toc="Files">
        <DocTable
          columns={["File", "What's in it"]}
          rows={[
            [W("packages/comic/src/schema.ts"), "The DSL: every element, prop name and limit, in zod"],
            [W("packages/comic/src/render.ts"), "Rows and panels, backgrounds, captions, the speech layout, warnings"],
            [W("packages/comic/src/figure.ts"), "Poses, the skeleton solver, hair, hats, beards, held things, chairs"],
            [W("packages/comic/src/pen.ts"), "The wobbly pen and the SVG builder"],
            [W("packages/comic/src/font.ts"), "Lettering: font outlines to jittered paths"],
            [W("packages/comic/src/text.ts"), "Wrapping, word blocks, tails, thought clouds"],
            [W("packages/comic/src/props.ts"), "The 54 props"],
            [W("packages/comic/src/chart.ts"), "Charts"],
            [W("packages/comic/src/crowd.ts"), "Crowds"],
            [W("packages/comic/src/png.ts"), "PNG encoder: crop and grayscale"],
            [W("packages/comic/src/prompt.ts"), "What the model is told, built from the same lists the renderer uses"],
            [W("packages/comic/story/ceiling.ts"), "Ceiling itself: 35 rows, 113 panels"],
          ]}
        />
        <DocCode title="render any comic">{`cd /w/code/xkcd/packages/comic
bun scripts/render.ts story/ceiling.ts --out /w/junk/xkcd/renders --scale 2`}</DocCode>
      </DocSection>
    </Doc>
  );
}
