# Upgrading an existing xkcd clone

This repo (a project cloned from **xkcd**) predates a round of bug fixes and
hardening in the template. This doc brings it up to date.

Some of these are **correctness bugs that break the app** (auth returns 404, the
Prisma CLI can't read `.env`, `prettier` crashes) — apply the Critical/High
sections to _every_ clone. The Recommended section is opt-in polish.

**Already a workspace fork** (`apps/web/`, `project.json`, `bun run sync` works)? Sync instead, then read §22 for what the 2026-10-25 overhaul needs from the fork's own code.

## How to run this

**Option A — hand it to Claude Code** (recommended). From the repo root:

> Read `MIGRATION.md` and apply it to this repository. Work top-to-bottom.
> This project may have been renamed and modified, so detect each issue with the
> given command before fixing, adapt edits to the local code instead of pasting
> blindly, and run every Verify step. Stop and ask if a file has diverged enough
> that the fix is ambiguous.

**Option B — do it yourself.** Follow each section: run the **Detect** command; if
it matches, apply the **Fix**; then run **Verify**. Do them in order.

> ⚠️ Your project was likely renamed (via `bun run init` or by hand). The Detect
> commands below are name-agnostic. The new _files_ you copy from upstream still
> say `xkcd`/`xkcd`/`Xkcd` — search-and-replace those to your
> project's name after copying (the same three tokens `bun run init` rewrites).

**Upstream** = a fresh clone of the latest xkcd. Keep one handy to copy new
files from (`git clone <xkcd-url> /tmp/xkcd-upstream`).

---

## TL;DR order of operations

```bash
bun add express@^5          # 1  fixes auth (Critical)
# edit prisma.config.ts     # 2  fixes db:* + postinstall (Critical)
# edit prettier.config.js   # 3  fixes `bun run prettier` (High)
# edit src/app/layout.tsx   # 4  fixes sign-out (High)
# edit server.ts + index.html + add public/  # 5,6  favicon / real 404 (Medium)
# edit index.html + App.tsx + server.ts      # 7    unstyled flash, HMR collision (Medium)
bun install && bun run typecheck && bun run build   # verify
```

---

## 1. Critical — auth is broken on Express 4

The routing/SSR code uses **Express 5** named-wildcard routes (`/api/auth/*splat`),
and `@types/express` is v5 — but early clones pinned **Express 4**, where `*splat`
doesn't match. Result: **every `/api/auth/*` request 404s and auth is completely
dead** (sign-in/up/out all fail silently).

**Detect**

```bash
grep '"express"' package.json     # if it shows ^4.x, you're affected
```

**Fix**

```bash
bun add express@^5
```

`@types/express` should already be `^5`; if not, `bun add -d @types/express@^5`.

**Verify**

```bash
# with the app running (bun run dev), in another shell:
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3000/api/auth/get-session
# expect 200 (was 404)
```

---

## 2. Critical — the Prisma CLI can't read `.env`

Bun loads `.env` into its own runtime but **not** into the Prisma CLI (a Node
subprocess), and Prisma 7 dropped automatic `.env` loading. So `db:push`,
`db:migrate`, `db:studio`, `db:generate`, and the `postinstall` all throw
`PrismaConfigEnvError: Cannot resolve environment variable: DATABASE_URL` on a
fresh clone. The old `prisma.config.ts` even claims (wrongly) that "Bun loads
`.env` automatically."

**Detect**

```bash
grep -q "readFileSync" prisma.config.ts || echo "AFFECTED: prisma.config.ts does not load .env itself"
```

**Fix** — replace `prisma.config.ts` with:

```ts
// Prisma 7 moved the connection URL out of `schema.prisma` — the CLI tooling
// (db push, migrate, studio) reads it from here. The runtime `PrismaClient`
// gets it via the pg driver adapter in `server/prisma.ts`.
//
// Prisma 7 no longer auto-loads `.env`, and Bun only injects `.env` into its
// OWN runtime — NOT into the Node subprocess that runs the Prisma CLI. So we
// load `.env` ourselves here. This is a no-op when the var is already set
// (CI, Render, or an exported shell var), and tolerates a missing `.env` so a
// fresh `bun install` (postinstall → `prisma generate`) succeeds before you've
// created one.
import { readFileSync } from 'node:fs'
import { defineConfig } from 'prisma/config'

if (!process.env.DATABASE_URL) {
  try {
    for (const line of readFileSync(new URL('.env', import.meta.url), 'utf8').split('\n')) {
      const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)\s*$/)
      if (match && process.env[match[1]] === undefined) {
        process.env[match[1]] = match[2].replace(/^["']|["']$/g, '')
      }
    }
  } catch {
    // no .env yet — fine for `prisma generate`, which doesn't connect.
  }
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  datasource: {
    url: process.env.DATABASE_URL ?? '',
  },
})
```

**Verify**

```bash
mv .env .env.bak 2>/dev/null; bun run db:generate && echo "generate OK without .env"; mv .env.bak .env 2>/dev/null
bun run db:push   # with .env present → syncs schema
```

---

## 3. High — `bun run prettier` crashes on its own config

`prettier.config.js` uses CommonJS (`module.exports` / `require`) while
`package.json` is `"type": "module"`, so Prettier errors: _"module is not defined
in ES module scope."_ It also omits `semi: false`, so Prettier's default would
**add semicolons across a codebase that is written semicolon-free.**

**Detect**

```bash
grep -q "module.exports" prettier.config.js && echo "AFFECTED: CommonJS prettier config in an ESM package"
```

**Fix** — replace `prettier.config.js` with:

```js
export default {
  printWidth: 100,
  tabWidth: 2,
  semi: false,
  singleQuote: true,
  bracketSameLine: true,
  trailingComma: 'es5',

  plugins: ['prettier-plugin-tailwindcss'],
  tailwindAttributes: ['className'],
}
```

> If your team deliberately adopted semicolons, drop the `semi: false` line and run
> `bunx prettier --write .` once to normalize.

Also add a `.prettierignore` so Prettier skips build output and binaries:

```
node_modules
dist
bun.lock
e2e/__screenshots__
playwright-report
test-results
```

**Verify**

```bash
bunx prettier --check .   # should run without a config error
```

---

## 4. High — sign-out doesn't clear the session in the UI

The sign-in/up flows call `revalidator.revalidate()` so the nav reflects the new
session, but **sign-out doesn't** — it navigates home while the root loader keeps
serving the stale (signed-in) session, so the nav still shows the user's email and
"Sign out" after they've signed out.

**Detect**

```bash
grep -A4 "async function signOut" src/app/layout.tsx | grep -q "revalidat" || echo "AFFECTED: signOut never revalidates"
```

**Fix** — in `src/app/layout.tsx`, add `useRevalidator` to the `react-router-dom`
import, grab it in the component (`const revalidator = useRevalidator()`), and make
`signOut` revalidate after navigating:

```ts
async function signOut() {
  await authClient.signOut()
  navigate('/', { replace: true })
  revalidator.revalidate()
}
```

**Verify** — sign in, then sign out: the nav should immediately show "Sign in /
Sign up". (Covered by the e2e suite in §11.)

---

## 5. Medium — favicon 404, SPA-as-asset, and no real 404 status

Early clones have no favicon, and the SSR catch-all renders the full HTML app for
_any_ unmatched path — so `/favicon.ico` and stray asset requests return a 200 with
a full HTML document as the "file", unknown `/api/*` returns HTML instead of JSON,
and unknown pages return **200 instead of 404**.

**Detect**

```bash
grep -q "LOOKS_LIKE_FILE\|startsWith('/api/')" server.ts || echo "AFFECTED: catch-all renders SPA for asset/api/unknown paths"
test -f public/favicon.svg || echo "AFFECTED: no favicon"
```

**Fix**

a) Add static assets. Create `public/favicon.svg` and `public/robots.txt` (copy
from upstream). Vite serves `public/` in dev; `vite build` copies it into
`dist/client` for prod.

b) Guard the SSR catch-all in `server.ts`. Add this constant near the top:

```ts
// Requests with a file extension that reach the SSR catch-all are misses
// (favicon.ico, source maps, stray .png). Render the SPA only for extension-less
// paths so these 404 fast instead of returning a full HTML doc with status 200.
const LOOKS_LIKE_FILE = /\.[a-zA-Z0-9]+$/
```

and make the final `app.use(async (req, res) => { ... })` handler start with:

```ts
  app.use(async (req, res) => {
    // Unmatched API routes return JSON, never the HTML SPA.
    if (req.path.startsWith('/api/')) {
      res.status(404).json({ error: 'Not found' })
      return
    }
    // Only GET requests for extension-less paths are SSR navigations.
    if (req.method !== 'GET' || LOOKS_LIKE_FILE.test(req.path)) {
      res.status(404).type('txt').end('Not found')
      return
    }
    // ...existing SSR render...
```

c) Return the real status from SSR. In `src/entry-server.tsx`, have `render()`
return `status: routerContext.statusCode` alongside `html`/`dehydratedState`, and
in `server.ts` use it: `res.status(status).set(...)` instead of a hardcoded
`res.status(200)`. Pair this with the root `ErrorBoundary` from §9 so unmatched
routes render a real 404 page. (If you skip §9, at minimum the status will be
correct.)

**Verify**

```bash
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3000/favicon.svg        # 200
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3000/favicon.ico        # 404 (fast, not HTML)
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3000/does-not-exist     # 404
```

---

## 6. Medium — `<head>` polish

`index.html` has no favicon link, description, or theme color. Add to `<head>`:

```html
<meta name="color-scheme" content="light dark" />
<meta name="theme-color" content="#0a0a0a" />
<link rel="icon" href="/favicon.svg" type="image/svg+xml" />
<meta name="description" content="..." />
<meta property="og:title" content="..." />
<meta property="og:description" content="..." />
<meta property="og:type" content="website" />
```

---

## 7. Medium — unstyled flash on every dev load, HMR port collision

Early clones `import '~/styles/app.css'` from `src/App.tsx`. In dev Vite injects
that CSS from JS only after the client module graph loads, so **every page load
paints the SSR HTML unstyled first** (prod is fine — `vite build` extracts it).
They also pin Vite's HMR websocket to port `24678`; **two clones running at once
fight over it and HMR silently dies** in one of them.

**Detect**

```bash
grep -q "app.css" src/App.tsx && echo "AFFECTED: CSS imported from JS (FOUC in dev)"
grep -q "hmr: { port" server.ts && echo "AFFECTED: fixed HMR port"
```

**Fix**

a) Move the stylesheet to `index.html` `<head>` and delete the import from `src/App.tsx`:

```html
<link rel="stylesheet" href="/src/styles/app.css" />
```

b) Share the Express server with Vite's HMR in `server.ts`:

```ts
import * as http from 'node:http'
// ...
const app = express()
const httpServer = http.createServer(app)
// ...
vite = await createServer({
  root: __dirname,
  server: { middlewareMode: true, hmr: { server: httpServer } },
  appType: 'custom',
})
// ...
httpServer.listen(PORT, () => {
  /* banner */
}) // was app.listen
```

**Verify**

```bash
curl -s -H "Accept: text/css" http://localhost:3000/src/styles/app.css | head -c 200   # compiled CSS, not JS
curl -s http://localhost:3000/@vite/client | grep "hmrPort = null"                     # HMR uses the page's port
```

Hard-reload `/` in the browser — no unstyled flash.

---

## Recommended upgrades (opt-in — copy from upstream)

These aren't bug fixes, but they're why the template got better. Each is
self-contained; copy the file(s) from a fresh upstream clone and rename tokens.

| Upgrade | Files to copy | Wiring |
| -------------------------------------------- | ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| **8. Logging + `/healthz` + startup banner** | `server/logger.ts` | In `server.ts`: `app.use(requestLogger(isProd))` first; add the `/healthz` route; replace the plain listen `console.log` with `startupBanner(...)`; use `log.*`/`formatError` for errors. |
| **9. 404 / error boundary** | `src/app/error-boundary.tsx` | In `routes.tsx`: `import { RouteErrorBoundary }` and add `ErrorBoundary: RouteErrorBoundary` to the root route. Requires the SSR `status` change from §5c for correct 404 codes. |
| **10. Clone→rename init script** | `scripts/init.ts` | Add `"init": "bun scripts/init.ts"` to `package.json` scripts. |
| **11. E2E + screenshot tracking** | `playwright.config.ts`, `e2e/` | `bun add -d @playwright/test && bunx playwright install chromium`. Add `test:e2e*` scripts. Create the test DB: `createdb <name>_test` (global-setup runs `prisma migrate deploy` on it — see §19). Generate baselines: `bun run test:e2e:update`. Gitignore `test-results`/`playwright-report`; **commit** `e2e/__screenshots__`. |
| **12. Project docs** | `cliffnotes.md`, `ui.md` |
| **13. Flash-free dark mode + toggle** | `src/lib/theme.ts`, `src/components/theme-toggle.tsx` | Copy the inline theme `<script>` from upstream `index.html` (before the stylesheet link), add `color-scheme: light` / `color-scheme: dark` to `:root` / `.dark` in `app.css`, render `<ThemeToggle />` in the nav, call `followSystemTheme()` once in `src/index.tsx`. |
| **14. Zero-flicker client navigation** | `src/lib/trpc.tsx` | `index.tsx` takes `queryClient`/`trpcClient` from `getBrowserClients()`; client branches of data loaders `await queryClient.prefetchQuery(trpc.<proc>.queryOptions())`. Add `<ScrollRestoration />` after `<main>` in `layout.tsx`. |
| **15. Immutable asset caching (prod)** | — | In `server.ts` pass `setHeaders` to `express.static` and send `Cache-Control: public, max-age=31536000, immutable` for paths under `/assets/`. | Refresh for your project (the cliffnotes plugin reads them). |

### 2026-09-29 hardening (16–20)

Apply in order; run `bun run typecheck` after each.

| Upgrade                            | Files                                                                                                                             | Wiring                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **16. Dev port off 3000**          | `server/env.ts`, `server.ts`, `src/entry-server.tsx`, `.env.example`, `scripts/init.ts`                                           | Add `PORT: z.coerce.number().int().min(1).max(65535).default(<port>)` to the env schema and default `BETTER_AUTH_URL` to `http://localhost:${PORT}`; `server.ts` listens on `env.PORT`; the SSR loopback link uses `env.PORT`. Pick a distinct uncommon port for this project (never 3000/3001/5173/5174/8000/8080/4200/5000), put `PORT=<port>` in `.env`, record it in `cliffnotes.md`.                                                                                                                                                                                                                    |
| **17. `noUncheckedIndexedAccess`** | `tsconfig.json`                                                                                                                   | Add `"noUncheckedIndexedAccess": true` next to `strict`; add `e2e/**/*.ts`, `scripts/**/*.ts`, `playwright.config.ts`, `prisma.config.ts` to `include`. Fix fallout by narrowing (destructure + `undefined` checks, `?? []`), never `!` or `as`. `prisma.config.ts`'s `.env` loop is the one known hit — copy upstream's.                                                                                                                                                                                                                                                                                    |
| **18. superjson**                  | `src/lib/ssr-state.ts` (+ `.test.ts`), `server/trpc.ts`, `src/lib/trpc.tsx`, `src/entry-server.tsx`, `src/index.tsx`, `server.ts` | `bun add superjson`. `initTRPC.context<Context>().create({ transformer: superjson })`; `transformer: superjson` on every `httpBatchLink` (browser + SSR loopback). `render()` returns `ssrState: serializeSsrState({ dehydratedState: dehydrate(queryClient) })`; `server.ts` inlines `window.__SSR_STATE__ = ${ssrState}` (drop `jsonForScript`); `index.tsx` uses `deserializeSsrState(window.__SSR_STATE__)`. Then procedures can return `Date`s — **update every consumer** that treated them as ISO strings (`.slice`, `new Date(x)`), and format deterministically.                                    |
| **19. `prisma migrate`**           | `package.json`, `render.yaml`, `e2e/global-setup.ts`, `e2e/db.ts`                                                                 | Baseline an existing DB: `mkdir -p prisma/migrations/0_init && bunx prisma migrate diff --from-empty --to-schema prisma/schema.prisma --script > prisma/migrations/0_init/migration.sql`, then `bunx prisma migrate resolve --applied 0_init` against **each** existing database (dev, prod). Scripts: `db:migrate` = `prisma migrate dev`, `postdb:migrate` = `prisma generate`, `db:migrate:create` = `prisma migrate dev --create-only`, `db:deploy` = `prisma migrate deploy`; delete `db:push`. Render `preDeployCommand: bunx prisma migrate deploy`. Copy upstream's `global-setup.ts` + `e2e/db.ts`. |
| **20. zod 4**                      | `package.json`, zod call sites                                                                                                    | `bun add zod@^4.3.6`. `z.string().url()` → `z.url()` (same for `email`, `uuid`); `{ message }` → `{ error }` (message still works, deprecated); `.errors` → `.issues`; `z.record(v)` needs a key schema.                                                                                                                                                                                                                                                                                                                                                                                                     |

Also worth syncing from upstream: the updated `CLAUDE.md`, `README.md`,
`cliffnotes.md`, `decisions.md` and `.gitignore` (adds the Playwright artifact
ignores).

---

## 21. Moving a single-package clone to the monorepo layout (v2)

xkcd is now a Bun workspace: the app lives in `apps/web/`, identity in
`project.json`, an optional Expo app in `apps/mobile/`. The last single-package
version is tagged **`v1-single`** upstream. Two choices:

**Stay on v1.** Nothing forces the move. Keep applying §1–20 by hand from
`v1-single`; you just won't get `bun run sync`, `add:mobile` or the mobile app.

**Move to v2.** Do it on a branch, with a clean tree:

```bash
git remote add upstream https://github.com/dested/sal-starter.git   # if missing
git fetch upstream
git checkout -b monorepo
git merge upstream/main --allow-unrelated-histories --no-commit     # unrelated if you used --fresh-git
```

Then:

1. **Move your app into `apps/web/`.** Everything that was yours at the root
   (`server.ts`, `server/`, `src/`, `prisma/`, `e2e/`, `public/`, `index.html`,
   `vite.config.ts`, `playwright.config.ts`, `prisma.config.ts`, `components.json`)
   belongs under `apps/web/`. Git usually follows upstream's renames; anything you
   added at the root after cloning (new routes, migrations, server modules) must be
   moved by hand with `git mv`. `prisma/migrations/` must keep every migration you
   already applied, byte for byte.
2. **Write `project.json`** from upstream's, with your name, scheme, bundle id,
   `apiPort` (your current `PORT`), `metroPort` (apiPort + 1) and db name. Run
   `git config merge.ours.driver true` so `.gitattributes` keeps it yours later.
3. **Move `.env` to the root** if it isn't there; `apps/web` reads `../../.env`.
4. **Prisma client import.** v2 uses the `prisma-client` generator: every
   `from '@prisma/client'` in your server code becomes
   `from './generated/prisma/client'` (relative to `apps/web/server/`).
5. **Package versions** move to the root `catalog`. Your extra dependencies go in
   `apps/web/package.json`; keep shared ones as `"catalog:"`.
6. **Deploy.** `render.yaml` is gone; `drydock.yaml` replaces it. If you still
   deploy on Render, keep your `render.yaml` and add `rootDir: apps/web`.
7. **Web only?** `git rm -r apps/mobile packages/native-example`, delete
   `bun.lock`, `bun install`, and commit that as its own commit.

Verify with the checklist below, plus `bun run sync --from upstream/main` on a
clean tree reporting nothing to merge. `bun run add:mobile` then works as in a
fresh fork.

---

## 22. Syncing a workspace fork past the 2026-10-25 overhaul

A fork already on the monorepo layout gets the overhaul (one theme, the kickoff, Expo SDK 58 + Uniwind, React Router 8, Vite 8, Base UI, the brand pipeline, the Post demo gate) through `bun run sync`. Do it on a branch. These are the places a fork's own code meets the new template; each was read off the template's code, not from a recorded sync of a real fork, so run every Verify.

**The Post demo gate.** Upstream adds `apps/web/server/demo.ts` and its test. A fork's `project.json` has no `template: true`, so `bun run build` and `bun run test` fail while that file exists.

- **Fix:** `bun run demo:drop`, then `bun run db:deploy`. A fork that already dropped its `post` table gets a harmless `DROP TABLE IF EXISTS`. A fork that built a real feature on the demo's `Post` runs `bun run demo:drop --dry-run` first and moves what it keeps out of the demo files and marked lines.

**React Router 8.** `react-router-dom` is gone and loaders read a typed context.

- **Detect:** `grep -rn "react-router-dom\|isSsrContext\|typeof window" apps/web/src`
- **Fix:** import from `react-router` (`RouterProvider` from `react-router/dom`); a loader reads `context.get(clientsContext)` / `await context.get(sessionContext)()` or calls `requireSession(args)` (CLAUDE.md rule 4). Anywhere that calls `navigate()` and then `revalidate()`, await the navigation first.

**Base UI primitives.** `Button` now renders Base UI's button, which defaults to `type="button"`.

- **Detect:** every `<form>` in `apps/web/src` (and the desktop renderer) whose submit control is a `<Button>`.
- **Fix:** pass `type="submit"` on it, or the form stops submitting. `asChild` is gone: use the `render` prop or `buttonVariants()`.

**`cn` replaces clsx + tailwind-merge** on web and desktop (`~/lib/utils` still exports `cn`).

- **Detect:** `grep -rn "from 'clsx'\|from 'tailwind-merge'" apps/web/src apps/desktop/src`
- **Fix:** import `cn` from `~/lib/utils`, or add the package back to that app.

**The brand.** Icons, splash, favicon and manifest are generated outputs now, and `merge=ours` keeps a fork's own copies of the ones it changed.

- **Detect:** `bun run test` fails in `packages/brand` ("every output exists and is the one `bun run brand` wrote").
- **Fix:** draw the fork's glyph into `packages/brand/mark.svg`, set `brand.json`, then `bun run brand` (it overwrites every output). Running `bun run brand` before redrawing the mark replaces the fork's icon with the template's.

**Vite 8.** Rollup options are `rolldownOptions`; plugins the fork added must support Vite 8.

- **Detect:** `grep -rn "rollupOptions" apps/*/vite.config.ts apps/desktop/electron.vite.config.ts`

**Mobile.** `apps/mobile` moved to SDK 58, Uniwind (from NativeWind) and the `Screen` scaffold; the fork needs a new dev-client build. `project.json` gains `easOwner` (sync writes the default). A fork that never used `packages/native-example` can delete it; `sync` then keeps it deleted.

**Verify**

```bash
bun install && bun run typecheck && bun run test && bun run build
bun run test:e2e        # then review and commit any new baselines (test:e2e:update)
```

## 23. Syncing a fork past the testing standard (2026-11-20)

`bun run sync` brings the five checks, the three test names, the API harness, the access table and `gate.json` in report mode (`gate` runs the four checks on a clean copy and reports; it never blocks a push). Do it on a branch.

**gate.json from an older sync.** A fork whose `sync.ts` predates this runs its old copy for this one merge, so its `gate.json` may stay `"mode": "block"` (forks made 2026-11-20) or keep web's database and flows entries in a desktop-only fork.

- **Detect:** `grep '"mode"' gate.json`, or `gate` failing `flows` in a desktop-only fork.
- **Fix:** `bun scripts/gate.ts --fit` (report mode, fitted to the fork's surfaces), then commit `gate.json` with the merge. The root `postinstall` that used to do this is gone.

**Test names.** `bun run test:rules` starts with the names check and fails on any other test file name.

- **Detect:** `bun run test:rules` lists each file with the name to use.
- **Fix:** pure logic → `*.rule.test.ts` (no `process.env`, no server import); the router, Postgres or IPC → `*.api.test.ts`; Playwright → `apps/web/e2e/<feature>.flow.spec.ts` importing `{ test, expect }` from `./flow`. Delete `apps/web/e2e/db.ts` if the merge kept it.

**`access.ts` takes its lists.** `isAdminEmail(email, admins)` and `signUpAllowed(email, { allowlist, admins })` no longer read env.

- **Detect:** `bun run typecheck` errors on a one-argument call.
- **Fix:** pass `env.ADMIN_EMAILS`, or `{ allowlist: env.SIGNUP_ALLOWLIST, admins: env.ADMIN_EMAILS }`, as `server/trpc.ts` and `server/auth.ts` do.

**Tagged procedures.** Every procedure comes from `publicProcedure`, `protectedProcedure` or `adminProcedure` (rule 29).

- **Detect:** `bun run test:api` names any procedure without an API test, and fails while `server/router.access.md` is stale.
- **Fix:** build a fork-made builder from one of the three (or tag it in `server/procedure-access.ts`), write a `describe('<path>', …)` per procedure with `test/callers.ts`, then `bun run access:table` and commit the table.

**Flows.** Every route needs a flow that lands on it at both widths (rule 31).

- **Detect:** `bun run test:flows` ends with `coverage: N screen(s) no flow landed on: /x in desktop …`, or a flow fails on a `console.error`, a 5xx or sideways overflow it never noticed before.
- **Fix:** add the flow (CLAUDE.md → Testing → Add a flow), fix the page, or allow one provoked problem in that flow with `problems.allow(kind, /pattern/)`. Then `bun run test:flows:update` and review `apps/web/e2e/__screenshots__/{desktop,phone}/`.

**Verify**

```bash
bun install && bun run typecheck && bun run test:rules && bun run test:api && bun run test:flows
gate --dirty            # the same four on a copy, reported; `gate` before a push (rule 30)
```

## Final verification checklist

```bash
bun install
bun run typecheck          # clean
bun run build              # dist/client + dist/server
bun run test               # if you adopted §18
bun run dev                # banner prints; visit /, /dashboard, a bad URL
# in another shell (PORT = your dev port; 3000 on clones that predate §16):
curl -s http://localhost:$PORT/healthz                                   # {"status":"ok",...}
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:$PORT/api/auth/get-session   # 200
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:$PORT/favicon.ico            # 404
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:$PORT/nope                   # 404
bun run test:e2e           # if you adopted §11
```

Manual: sign up → land on dashboard → create a post → sign out → nav shows "Sign in".
If all of that holds, the clone is current.
