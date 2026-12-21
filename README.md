# comic

Type an idea, get a comic in the style of xkcd. Live at **https://comic.dested.com**.

It started as [Ceiling](https://comic.dested.com/c/ceiling), a long comic about twenty years of writing code and the four months since I stopped. Claude Code (Opus 5.5) wrote the engine that draws it. Then the engine became a generator anyone can use.

There are no images and no image model. A comic is JSON, and TypeScript draws every line of it.

## How a comic gets drawn

1. **Check.** Claude Haiku 5.5 reads the prompt and refuses anything we won't publish.
2. **Write.** Opus 5.5 or Sonnet 5.5 writes the comic as JSON: rows of panels, stick figures with poses, hair and hats, props, speech, captions.
3. **Draw.** The engine turns the JSON into SVG. A seeded pen wobbles every stroke the same way each time, and the lettering is the xkcd-script font turned into paths.
4. **Fix.** The renderer reports what came out badly: speech running past a head, text sitting on a prop, a tail cutting through a caption. Those warnings go back to the model, which fixes its own layout. There are up to two rounds.
5. **Review.** Haiku reads every word of the finished comic before it goes in the public gallery.

Every model call is priced into a ledger. Before a call is sent, the most it could cost is held against the fund, so spending can't pass the budget. When the fund runs out, the generator stops.

## Where things are

| path | what |
| --- | --- |
| `packages/comic` | the engine: the comic schema (`src/schema.ts`), the renderer (`src/render.ts`), the pen, lettering, figures, about 55 props, charts |
| `packages/comic/story/ceiling.ts` | Ceiling, written as code |
| `apps/web/server/comics` | the generator: the model pipeline, the fund, the queue, abuse limits, image routes |
| `apps/web/src` | the site: landing, gallery, comic pages, how it works, admin |

## Run it

You need [Bun](https://bun.sh) 1.4 and Postgres.

```bash
bun install
cp .env.example .env          # set DATABASE_URL
createdb xkcd && bun run --cwd apps/web db:deploy
bun run dev                   # http://localhost:6248
```

Locally, comics are written through `claude -p`, so a logged-in [Claude Code](https://claude.com/claude-code) is all it needs (`COMIC_WRITER=claude-code`). `COMIC_WRITER=fake` gives canned comics without a model.

To draw Ceiling to files:

```bash
cd packages/comic && bun scripts/render.ts story/ceiling.ts --out ./renders
```

Checks: `bun run typecheck`, `bun run test` (rules and API), `bun run test:flows` (Playwright, desktop and phone).

## Credits

The style is after [xkcd](https://xkcd.com) by Randall Munroe (CC BY-NC 2.5). This project isn't affiliated with xkcd. The lettering is the xkcd-script font (CC BY-NC 3.0, `packages/comic/fonts/xkcd-script.LICENSE`). Because of both, the site and the comics are non-commercial.

Built with Claude Code on [sal-starter](https://github.com/dested/sal-starter).
