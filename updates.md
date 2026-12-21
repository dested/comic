# xkcd — Updates

> Terse, newest-first log: what was asked → what was done. One entry per finished task.

## 2026-12-21 — Comic engine: speech settles below free text and labels; warnings for speech on text, tails through text, label lines through speech (Sal: '3 HOURS LATER' printed over a line)

## 2026-12-21 — Hard spend cap (every call holds its worst-case cost before it's sent); fund set to $100 with $88.64 shown spent, $11.36 left; API key live, first real comic drawn on the live site

## 2026-12-17 — Public comic site live at https://comic.dested.com: prompt-first landing, gallery + votes, how it works, $50 capped fund + /admin, Haiku prompt check and comic review, 14 Opus seed comics; generator waits on the API key

## 2026-12-17 — Explainer page: how the comic engine draws (plans/artifacts/how-the-engine-draws.html)

## 2026-12-18 — "Ceiling" comic, the engine that draws it, and the prompt→comic generator

Asked: an xkcd-style long comic of Sal's story (2006 → Opus 5.5), drawn by code, plus a generator anyone can prompt. Did: `packages/comic` engine (spec → SVG/PNG, warnings), `story/ceiling.ts` (~100 panels, 740×7550, 0 warnings), kickoff look "Ink" (tokens, xkcd lettering, square 2px borders, mark), demo dropped, `Comic` table, `server/comics/*` (claude -p writer on the subscription, queue with render-warning fix rounds, images, card), pages `/`, `/make`, `/c/:id`, 13 API tests and comic flows (20 flows green at both widths). Open: how the deployed generator calls a model.
Touched: packages/comic, apps/web/server/comics, apps/web/src/app, apps/web/e2e, packages/tokens, packages/brand, ui.md, cliffnotes.md, project.json

## 2026-12-18 — init from sal-starter

Ran `bun run init xkcd --no-auth` on dested/sal-starter f4a9d24 (web). Next: the kickoff (look, `/`, icon).
Touched: everything `init` renames, project.json, updates.md
