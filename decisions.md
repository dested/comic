# xkcd — Decisions

> Append-only log of choices with rejected alternatives. Never reverse one silently — add a superseding entry.

## 2026-12-18 — The public generator pays per call, capped, and is checked twice by Haiku

Deployed, there's no Claude Code login, so the site calls the Anthropic API (Sal OK'd it with a hard cap). Every call is priced into a `Spend` ledger; new comics are refused once spend plus in-flight reserves would pass the budget, and every call holds the most it could possibly cost before it's sent, so real spend can never pass the budget (a call lost mid-answer is charged at that most; the SDK's own retries are off, only unbilled HTTP errors are retried). Sal set it to $100 with $88.64 shown as already spent (2026-12-21), and `/admin` can pause or change the budget without a deploy. The API client refuses to start without `DRYDOCK_COMMIT`, so it can't bill from a laptop. Haiku 5.5 checks the prompt before anything is written and every word of the finished comic before it's published (about $0.0002 each); a refusal stops, with no fallback to another model. Prompts are public and say so. Limits are per salted address hash (IPv6 by /64): 4 an hour, 12 a day, 1 at a time, 3 refusals a day.

## 2026-12-18 — The comic is drawn by our own TypeScript engine, not an image model

A comic is a zod spec (rows → panels → elements) that `@app/comic` draws to SVG deterministically (seeded wobble). A model writes the spec, never pixels. Why: the story needs exact words and exact callbacks across ~100 panels, the result must be reproducible and editable, and the renderer can report its own layout problems (`warnings`) so the model can fix them ("so long as Claude can see the results"). Lettering is the xkcd-script TTF turned into paths, so an SVG needs no font at view time.

## 2026-12-18 — Locally, comics are written by `claude -p` on the subscription

`server/comics/writer.ts` spawns `claude -p --json-schema … --tools "" --setting-sources ""` with `ANTHROPIC_API_KEY` stripped (Sal's hard limit: no API key in local projects). Tests use `COMIC_WRITER=fake`. A deployed writer (Drydock has no Claude Code login) is Sal's call and isn't built: anything on the Anthropic API needs his OK in the conversation first.

## 2026-12-18 — PNGs come from our own encoder, not resvg's

resvg 2.6 panics (geom.rs unwrap) on any offset viewBox or bbox crop of the long comic, so crops render only the rows they need (`renderComic(…, { rows })`) and `src/png.ts` crops pixels and writes 8-bit grayscale when the image is grey (the full comic: 638 KB instead of 1.25 MB).

## 2026-12-18 — Non-commercial: xkcd is CC BY-NC 2.5, xkcd-script is CC BY-NC 3.0

The site credits both in the footer, says it isn't affiliated, and never uses xkcd's name or logo as branding (the product is "Ceiling"; the repo folder keeps its working name). Selling anything here needs another font first.

## 2026-11-24 — `gate` lives in the testing-standard repo

**Why:** Sal, 2026-11-24: "i need everything testing related to be here." `gate` moved out of destedtui to `W:\code\testing-standard\gate` (https://github.com/dested/testing-standard/tree/main/gate; install: clone testing-standard, `bun install && bun link` in `gate/`). Same command, flags and `gate.json`, so nothing here changed but the pointers; older entries that say destedtui mean this.
**Rejected:** none; Sal's move.

## 2026-11-24 — Sideloaded APKs learn about a new native build from appstore.dested.com

**Why:** Sal's App Store (https://appstore.dested.com) hosts his Android apps as APKs outside Google Play, and a sideloaded install has no store to tell it a new native build is out. JS-only fixes still arrive through EAS Update (same runtimeVersion); a new versionCode (a native change, rule 20) can't. `apps/mobile/modules/sideload-update` asks the store's manifest (`GET /api/android/<applicationId>.json`, the appstore repo's `AndroidManifest`, `schema: 1`) and, when the installed versionCode is behind, shows a native alert whose Update button opens the store's install page in the browser, which installs the APK. Below `minSupportedVersionCode` the alert has no Later and returns on every foreground. It runs only on a production Android install whose installer isn't Google Play (a Kotlin `installerPackageName()`; null counts as sideloaded), at most every 12 hours, with a 5 s timeout, silent on any failure. It is one self-contained folder (deps: expo-application, expo-secure-store, zod) because every fork that ships an APK copies it, so it reads the production variant from the application id itself (the same `.dev` / `.preview` rule as `src/lib/app-config.ts`) rather than importing the app's file. It's native code, so it changes the Android fingerprint once; iOS is untouched (`platforms: ["android"]`, `requireOptionalNativeModule` is null there).
**Rejected:** downloading and installing the APK in-app (needs `REQUEST_INSTALL_PACKAGES`, which Play policy and Sal's store both avoid, plus a download, hash and signature check the browser + Android installer already do), a full-screen blocking screen for required builds (a non-cancelable `Alert` is enough and needs no route), checking on every foreground (needless traffic for an optional update), prompting Play installs too (Play updates them itself), putting it in `src/lib/` (a fork would have to pick files out of the tree instead of copying one folder).

## 2026-11-23 — No absolute path in anything the fingerprint hashes, checked through the real fingerprint

**Why:** Tell Santa's first OTA-enabled store build (archived on the Mac) got runtimeVersion a5e2e73 while `eas update` on WSL computed 06bf86c: `app.config.ts` gave the `expo-font` plugin `require.resolve` paths, the resolved app config is hashed as JSON, and @expo/fingerprint relativizes only paths under `apps/mobile`, so a path into the repo-root `node_modules` stayed `/w/code/…` on one machine and `/Users/sal/code/…` on the other. The template's config had none (only `_internal`, which the fingerprint drops), but nothing stopped a fork adding one. `apps/mobile/fingerprint.rule.test.ts` runs the same `expo-updates fingerprint:generate --debug` a build runs (through `generateFingerprint` in `scripts/fingerprint.ts`) for all three variants on both platforms, in parallel (about 2 s), and fails naming any source that contains the repo root or the home folder, any absolute source path, and any absolute string anywhere in the hashed app config. Seen red with Santa's exact pattern. It is a `rule` test because mobile has no other kind; it spawns a local tool but needs no database, network or environment.
**Rejected:** evaluating `app.config.ts` in the test only (misses what config plugins add, and isn't what's hashed), `getConfig` in-process (Expo's loader can't evaluate the TS config under Bun), importing `@expo/fingerprint` directly (a transitive dependency, and not necessarily the options expo-updates passes), comparing a hash computed from a second checkout at another path (a copy of the repo per test run, and it says only that something differs, not what), a Mac-side check (the template has no archive script; the test runs everywhere `bun run test` does).

## 2026-11-23 — A store binary can never ship without EAS Update

**Why:** Tell Santa 1.0 reached the App Store from a `bun run init santa --mobile --no-eas` fork: `easProjectId` stayed null, so `app.config.ts` emitted no `updates.url`, expo-updates was off in the store binary, nothing said so, and every fix to 1.0 needs App Review. Sal: "fix sal starter so this never happens again." The refusal is a **dangerous mod** (`withUpdatesRequired`, applied in `app.config.ts`'s default export) that throws for APP_VARIANT=production when the config has no `https://u.expo.dev/` url, has `updates.enabled: false`, or has a channel header other than the variant. A mod runs only when native files are generated, so it covers every path that makes a binary (`expo prebuild` and `expo run:*` on a Mac, expo-wsl-ios, `lim xcode build` after a prebuild, EAS Build's prebuild) and nothing that only evaluates the config. That matters because APP_VARIANT defaults to production: `expo config`, `expo install` (and `upgrade:expo`), expo-doctor, `expo export` and the rule tests all evaluate production in a fork with no EAS project yet. Dangerous mods are also skipped by `expo config --type introspect`, and `mods` holds functions that the fingerprint's JSON drops, so the guard itself never changes a runtimeVersion. The `build:*`, `submit:*` and `ota:*` scripts run `scripts/eas-ready.ts <variant>` first, the same check plus "needs the EAS project", so a refusal comes before eas-cli asks to create a project it can't save into our dynamic config. The channel: EAS Build writes eas.json's `channel` into Expo.plist / AndroidManifest; a binary built anywhere else gets none unless app config sets `updates.requestHeaders['expo-channel-name']` (Expo's EAS Update docs, CNG projects), so it is set to APP_VARIANT, the same names as eas.json's channels. EAS Build's `setChannelNativelyAsync` merges its profile channel over that header, so the two never disagree. Development and preview stay allowed without an EAS project (`--no-eas` still means local-only work).
**Cost for linked forks:** `requestHeaders` is part of the hashed config, so after `bun run sync` a fork with an EAS project gets a new fingerprint (runtimeVersion) per variant: updates published from synced code don't reach binaries built before the sync. Ship the next binary from the synced tree (any native change via sync already meant that, rule 20).
**Rejected:** throwing from `app.config.ts` whenever APP_VARIANT=production and `easProjectId` is null (it breaks `expo install`, expo-doctor, `expo export`, `upgrade:expo` and the rule test in every fork before `eas:setup`, since unset APP_VARIANT is production), changing the unset default to development (a bare `expo prebuild` on a Mac would silently make a dev-variant binary, and every config consumer's contract moves), detecting the command from `process.argv` (fragile across Expo CLI and EAS internals), guarding only the package scripts (the Mac, expo-wsl-ios and Limrun paths never run them: that is how Santa shipped), refusing preview too (internal ad hoc builds are fine local-only; TestFlight is the production profile).

## 2026-11-21 — Every fork is a universal app; every page is checked for overflow at ten widths

**Why:** Tell Santa turned `supportsTablet` off and was unusable on Sal's iPad, then its site overflowed sideways at a desktop width ("I can't have this looking unprofessional"). Tablets: `app.config.rule.test.ts` reads the real config, so turning the flag off, or locking the orientation without `requireFullScreen` (ITMS-90474), fails `bun run test`. `Screen`'s wide-window column is a constant `max-w-2xl` on the content container rather than a `useWindowDimensions` branch: it follows the window as it resizes (iOS 27 resizes iPad windows even with `requireFullScreen`), never binds on a phone, costs no re-render and has no breakpoint to pick. Overflow: the automatic per-flow check only sees the page a flow ends on, at two widths; `no-overflow.flow.spec.ts` loads every page at ten widths (phones, iPad portrait and landscape, laptops, a wide desktop) and also catches text spilling out of a card or clipping box, which doesn't scroll the page. Its `PAGES` list is a second list of routes (a `:param` route needs a real path, a signed-in one needs a person), so its first test fails naming any screen of `routes.tsx` the list lacks.
**Rejected:** a `useWindowDimensions` breakpoint in `Screen` (same result, more code, a threshold to tune), `Platform.isPad` (wrong on a resized window and on a phone in landscape), deriving the overflow pages from the router alone (no real path for a param, no sign-in), widening the automatic per-flow check to ten widths (every flow pays for it, and it would measure whatever page the flow ended on).

## 2026-11-20 — Report mode everywhere: nothing is gated

**Why:** Sal, 2026-11-20: "i dont want anything gates for now." `gate.json` is `"mode": "report"` in the template and in every fork: `gate` still runs the four checks on a clean copy and records them, and never blocks a push. An agent runs it before pushing and fixes what's red because that's the job, not because anything stops the push. Report mode everywhere; don't flip a repo to block or propose it unless Sal raises it. Supersedes the "template and new forks are `block`" part of the testing-standard entry below. init and sync keep forks in report (`fitForkGate`); `--keep-mode` and the root `postinstall` that protected a fork's mode are gone.
**Rejected:** keeping block in the template with report in forks (the same gate, two behaviours, and Sal said nothing), dropping `gate.json` (the checks and the clean-copy run are still wanted).

## 2026-11-20 — Flows run the production build, one server per worker, at two widths, with automatic checks

**Why:** the planted bugs that survived every check were things a person sees (a 9-character minimum, "Loading…" that never leaves, a session error without its status). Flows catch them only if they run what ships: so `test:flows` builds, and each Playwright worker starts `NODE_ENV=production bun server.ts` on a free port against its own template clone with `test/env.ts`'s env (parallel, no shared rows, no `.env`). Every flow runs at `desktop` 1280×800 and `phone` 390×844 because the phone project found a real overflow on its first run (the signed-in email). The automatic checks (page error, `console.error`, ≥ 500, failed same-origin request, sideways overflow) turn every flow into a check on the whole page, not just its one assertion; an opt-out is a pattern for one test, visible in the report. The every-screen check reads the routes from `src/app/routes.tsx` in a Playwright reporter, so there is no second list to drift, and a `--no-auth` fork's shorter tree just works. Production servers keep better-auth's rate limiter on, so each test sends its own `x-forwarded-for` rather than turning the limiter off in tests.
**Rejected:** Playwright's `webServer` (one server for all workers on a fixed port, one shared database), the dev server (not what ships, slower, HMR noise), a hand-kept route list or a rule test comparing two lists (a second thing to forget), WebKit or Firefox projects (a second browser to install everywhere for no bug found), disabling the rate limiter under test (then the shipped config is untested), a global allow-list for console errors (it grows until it hides everything).

## 2026-11-20 — The testing standard: five checks, three test names, enforced by `gate`

**Why:** Sal builds with agents only and asked for one testing standard for every future repo, enforced by tooling (go given 2026-11-20). Evidence: of 40 one-line bugs planted in `apps/web`, 16 passed typecheck, unit tests and Playwright, among them `adminProcedure` reversed (no test called an admin procedure). So: Types, Rules (pure `*.rule.test.ts`, run with no environment), API (`*.api.test.ts`: every procedure through the real router on a real Postgres clone, callers made through better-auth, plus a builders contract matrix), Flows (Playwright), Live (later). Every procedure's builder carries a tRPC meta tag (`public` / `user` / `admin`) and `server/router.access.md` is generated from them, so a permission change is always a visible diff. `gate.json` hands the four checks to `gate` (destedtui), which runs them on a clean copy with its own databases; the template and new forks are `block`, `sync` brings it to old forks as `report`. Databases: one migrated template, `CREATE DATABASE … TEMPLATE` per process (under a second); under gate the template is gate's `DATABASE_URL`. API tests never read the root `.env`: a real key can't reach a paid service from a test. `access.ts` takes its lists as arguments and the env helpers moved to `env-schema.ts` so their rule tests need no environment.
**Rejected:** mocking the router or Prisma (the planted bugs live in exactly the code mocks replace), truncating one shared test DB (two runs collide, and the template must stay clean for cloning), deriving the builders matrix from `ACCESS` (a test that reads its expectations from the code under test can't catch it), loading `.env` into API tests with a scrub list (one missed key reaches a paid API), `bun run --filter` for the root test scripts (prefixed, interleaved output that a summary parser can't read).

## 2026-10-25 — The Post demo is template-only, gated in forks by `project.json` `template: true`

**Why:** Sal: "I've seen this screen in like 9 projects that never deleted it." The demo is kept as a reference in the template, but in its own files (`apps/web/server/demo.ts` is the marker) and marked lines (`// demo`, `demo:start` … `demo:end`), so `bun run demo:drop` (`scripts/demo.ts`) can remove it mechanically and write a `DROP TABLE IF EXISTS "post"` migration. In a fork, `noTemplateDemo` in `vite.config.ts` fails the production build (Drydock can't ship it) and `server/demo.test.ts` fails `bun run test`; a dashed bar on web and mobile says so. "Is this the template" is `project.json` `template: true` (schema `z.literal(true).optional()`), which `init` drops, because `init` renames every `xkcd` string and a name check would pass in every fork. JSX uses block markers only: a same-line `{/* demo */}` leaves a stray text node on React Native. `eas-setup` refuses on the same flag (the template has no EAS project). This replaces the plan's "init strips the demo" and phase B's "the kickoff replaces it".
**Rejected:** init stripping the demo (forks lose the reference before their first feature), a name comparison (renamed by init), a warning only (nine forks ignored the demo), deleting the demo from the template.

## 2026-10-25 — Brand assets are generated from one mark

**Why:** every fork shipped Expo's template icon and a grey-grid splash, and the splash put an icon tile on a different-colored background (a box in a box). `packages/brand` renders `mark.svg` + token roles (`brand.json`) into every surface with @resvg/resvg-js. `brand.gen.json` records input and output hashes (the input hash includes the generator source, so outputs can't drift from it), and `brand.test.ts` fails on stale or hand-dropped files. The splash is the brand color full-bleed with the bare mark, and `BrandSplash` takes over from it pixel-identically. The source and outputs are `merge=ours`. resvg writes RGBA only, so `png.ts` encodes the opaque iOS icon as RGB (Apple rejects alpha).
**Rejected:** sharp (a libvips native dependency; resvg is a prebuilt napi binary with deterministic pixels), hand-made PNGs per surface, a tiled splash image, an explicit generator version constant instead of hashing the source.

## 2026-10-25 — shadcn on Base UI (`base-nova`)

**Why:** it's shadcn 4.22's default style, so `shadcn add` output and the docs agents read match the repo. Primitives use Base UI's `render` prop instead of Radix Slot / `asChild`. Classes kept the token look, so every e2e baseline passed unchanged. Base UI's Button defaults to `type="button"`; forms pass `type="submit"`.
**Rejected:** staying on new-york + Radix (diverges from every new `shadcn add`), Radix Slot for `asChild`.

## 2026-10-25 — shadcn's `cn` replaces clsx + tailwind-merge on web and desktop

**Why:** `base-nova` components import `cn` from the `cn` package, so `shadcn add` output compiles without edits; `~/lib/utils` re-exports it. On 14 of our token class combinations it gave the same result as `twMerge(clsx())`. **Risk:** `cn` is 0.x (0.5.0, about two months old) from the shadcn-ui org. **Fallback (B):** restore clsx + tailwind-merge 3 in `utils.ts` and rewrite `from "cn"` to `from '~/lib/utils'` after each `shadcn add`. Mobile stays on tailwind-merge 3 + clsx.
**Rejected:** B now (an edit after every `shadcn add`).

## 2026-10-25 — Loaders read React Router 8's typed context (supersedes the 2026-09-29 `isSsrContext` narrowing and parts of 2026-09-11 browser singletons)

**Why:** RR8's `createContext` keys (`src/lib/router-context.ts`) give loaders one typed API on both sides: `entry-server.tsx` fills a `RouterContextProvider` per request, `createBrowserRouter`'s `getContext: browserContext` per navigation. The session is a lazy getter, memoized per request or navigation. It replaces `isSsrContext` narrowing and every `typeof window` branch. `getBrowserClients()` stays; it is what `browserContext` puts in `clientsContext`. Cost: `getContext` makes navigations start async, so `await navigate()` before `revalidate()`.
**Rejected:** middleware-built context (the static handler runs route middleware only with `generateMiddlewareResponse`), keeping the RR7 `requestContext` object (an `any` narrowed by hand).

## 2026-10-25 — React Compiler on web and desktop goes through Babel

**Why:** `@rolldown/plugin-babel` + `reactCompilerPreset()` from @vitejs/plugin-react 6 is the stable Babel compiler, the same one mobile runs through babel-preset-expo. The preset applies only to the client build (`consumer === 'client'`), so SSR output is uncompiled by design.
**Rejected:** plugin-react's Rust `compiler` option (documented as experimental), compiling the SSR bundle too.

## 2026-10-25 — Sign-up allowlist and admins are env lists, enforced in better-auth's create hook

**Why:** 5 and 4 forks rebuilt these. `SIGNUP_ALLOWLIST` (emails and `@domain` entries, blank = open; a domain matches itself, not subdomains) is checked in `databaseHooks.user.create.before`, so no client or plugin path can skip it; it answers 403 `SIGNUP_CLOSED` with a message the forms show. `ADMIN_EMAILS` is exact addresses only (an `@domain` entry never makes anyone admin) and admins may always sign up. `isAdmin` is computed once into the tRPC context by `contextFor(session)`, the only context builder (HTTP, the SSR proxy, WebSockets), and `adminProcedure` reads it.
**Rejected:** a `role` column (a migration and an admin UI for what is a deploy setting), checking in the sign-up form or a tRPC wrapper (bypassable through `/api/auth`), `@domain` admins.

## 2026-10-25 — Server slots: defaults vs `add:*` recipes (Q4)

**Why:** what every fork with accounts needs ships by default: the `?next=` return + loader helpers (`requireSession`, `redirectIfSignedIn`, `safeNext`), the allowlist + admin, and the optional-key env helper (`optionalSecret` / `requireEnv`, so a deploy never fails before a key is set). What only some forks need is a copy-in recipe: `bun run add:ai`, `add:ws`, `add:jobs` (`recipes/`). A recipe copies files, installs deps, makes anchored edits (or prints the change to make by hand), formats and typechecks, is a no-op the second time and never commits, so the fork owns the code. `init --no-auth` is a checked edit script (`scripts/no-auth.ts`) for forks with no accounts. The Anthropic SDK is ^1.1.0 because 1.2.0+ was still inside the release age.
**Rejected:** shipping AI / WebSocket / jobs in every fork (dead code and deps in most), npm packages for them (forks edit this code), a generator that rewrites files wholesale.

## 2026-10-25 — `sync` detects a no-auth fork from disk

**Why:** a fork made with `init --no-auth` deleted `NO_AUTH_PATHS`; without help every template edit to one is a modify/delete conflict. `sync` treats a fork with web but no `apps/web/server/auth.ts` as no-auth and keeps the `NO_AUTH_PATHS` that are gone at HEAD deleted, the way it treats `OPTIONAL_PATHS`. A path the fork has again (an e2e baseline `test:e2e:update` rewrote) merges normally.
**Rejected:** a `project.json` `auth: false` field (one more identity field that can disagree with the files; older no-auth forks wouldn't have it).

## 2026-10-25 — EAS setup runs eas-cli from a throwaway static `app.json`

**Why:** against our dynamic `app.config.ts`, `eas init` creates the project and then exits 1 without saving the id (eas-cli 25.3.0 `saveProjectIdToAppConfigAsync` → `modifyConfigAsync` returns `warn` for a dynamic config with no static app.json). `scripts/eas-setup.ts` runs it in a temp folder holding `{ name, slug, owner }`, writes the id into `project.json` itself, then sets `APP_VARIANT` per EAS environment and protects the production channel. `init --mobile` calls it and never fails on it (no eas-cli or no login → a printed command for later). The owner is `project.json` `easOwner` (default quickgame). The fingerprint that counts is per platform and variant (`expo-updates fingerprint:generate`, what EAS uses), not `@expo/fingerprint .` (one hash over both platforms that matches no build); `bun run fingerprint` and Home's row read that one.
**Rejected:** a committed static `app.json` (two config sources), running `eas init` in `apps/mobile` and patching `project.json` by hand, `appVersion` runtime policy.

## 2026-10-25 — `upgrade:expo` upgrades only inside the release age

**Why:** `bunx expo install --fix` asks Expo's API for the newest patch, which the 3-day `minimumReleaseAge` then blocks halfway. `scripts/upgrade-expo.ts` reads the window from `bunfig.toml` and picks the newest stable expo of the SDK whose bundled companions are all old enough, lists what's blocked and when it clears, aligns the catalog React, runs `EXPO_OFFLINE=1 bunx expo install --fix`, checks the Uniwind floor for the RN version, and diffs ios + android fingerprints to say whether the dev client needs a rebuild. Downgrades are refused. Majors go through the `upgrade-expo` skill.
**Rejected:** overriding the release age for Expo (it's policy), a manual checklist.

## 2026-10-25 — `init --mobile` drops `packages/native-example` by default

**Why:** no real fork used it at runtime; `modules/app-native` (kept or grown by 6 of 7) proves the local-module path. The template keeps it as the shared-package + config-plugin reference; `init --native-example` keeps it in a fork, and `sync` keeps it deleted otherwise (`OPTIONAL_PATHS`). init checks each edit it makes for the drop before deleting anything.
**Rejected:** deleting it from the template, keeping it in every fork.

## 2026-10-24 — SDK 58: `balanced` fingerprint preset replaces the hand list; `lru-cache` pin dropped (supersedes parts of 2026-10-24 fingerprint and 2026-10-07 lru-cache)

**Why:** SDK 58's `@expo/fingerprint` hashes autolinked native modules and node_modules config plugins by `name@version` (`balanced`, the default, named in `fingerprint.config.js`), which removes all three local-vs-EAS causes the hand-written `ignorePaths` list covered (preloaded plugin JS, Gradle output, `.bun-tag-*`). Diffing the sources with and without the list, the only difference was `expo-build-properties` hashed by version. The `lru-cache` 5.1.1 devDependency is gone: a fresh lockfile-only resolve of the SDK 58 tree without it still hoists 5.1.1 (v11 stays nested under `path-scurry`), and Metro bundles. If `_lruCache is not a constructor` ever returns, re-add the pin. The launch status bar comes from the `expo-status-bar` config plugin (style from `look.scheme`), so it's right before JS runs. React Compiler is on as in SDK 58's template.
**Rejected:** keeping the hand list on top of the preset (two mechanisms, and its `node_modules/**/*.json` ignore drops plugin versions the preset wants), keeping the pin "just in case" (it masks the next real resolve problem).

## 2026-10-24 — Uniwind over NativeWind 5 rc (supersedes 2026-10-02 NativeWind 5 rc)

**Why:** NativeWind 5 never left rc. Its `react-native-css` compiler held Tailwind at 4.1.12 and forced a root `lightningcss` 1.30.1 override, which also blocked Vite 8 and Tailwind 4.3 on web and kept the app off Expo SDK 58. Uniwind (1.13.0, pinned exactly) is stable, takes the same Tailwind classes and ships its own compiler (`@tailwindcss/node` 4.3.3 + lightningcss nested), so the override is gone. The spike showed `packages/tokens` working unchanged: the plain `:root` and the `theme.css` `var()` chain compile to the same hex as `colors.json` for all 23 roles, `shadow-card` becomes a native `boxShadow`, and `dark:` (`&:not(*)` in theme.css) compiles to nothing. Its OS-following theme is pinned with `Uniwind.setTheme(look.scheme)`, and `light:` is disabled in `global.css`. It binds `className` on react-native's own components only, so a third-party view goes through `withUniwind` (SafeAreaView in `src/components/safe-area-view.tsx`), and 1.13.0 is the first release that forwards every react-native export RN 0.88 needs.
**Rejected:** staying on NativeWind 5 rc until GA (pins SDK 57, Vite 6 and Tailwind 4.1.12 indefinitely), NativeWind 4 (Tailwind v3), Unistyles / Tamagui / plain `StyleSheet` (a second styling language, no shared tokens), Uniwind Pro (paid, and its open RN 0.88 and `setTheme` issues are in the Pro native module).

## 2026-10-24 — One theme per project, no dark mode anywhere (supersedes 2026-09-11 dark mode, 2026-10-02 native dark mode)

**Why:** Sal: "I actually don't want a toggleable dark mode in any of my projects ever. Whatever color we pick, that's the color." Two themes kept breaking on web and especially in the app (OS flips, splash and navigator in the wrong color, a second palette nobody designed). `tokens.css` is one `:root`; `color-scheme` there equals `project.json` `look.scheme`; `theme.css` redefines `dark:` as `&:not(*)` so copy-pasted shadcn `dark:` classes never switch on (Tailwind v4's default `dark:` follows the OS, which is how it kept sneaking back). The pre-paint script, `theme.ts`, `ThemeToggle`, mobile `useColorScheme`, desktop `nativeTheme` and the native dark block are gone.
**Rejected:** keeping dark mode but OS-only (still two palettes to design and test), keeping the toggle hidden (dead code that agents revive).

## 2026-10-24 — Every fork runs a kickoff before feature work; the starter's look is a placeholder

**Why:** every fork shipped the same neutral shadcn look and the same stack-showcase home page until someone redesigned it; the forks that looked good had written a direction first and used their own fonts and surfaces. `.claude/skills/kickoff` (travels with every fork) asks Sal for the look (three directions, or wing it; mock-first for a big product), then builds tokens, fonts, primitives, `/`, icon, splash, meta and `ui.md`, and sets `project.json` `look`. While `look` is `null`, dev shows a ribbon and a banner line, and `bun run test` fails. The template carries a placeholder `look` so its own checks pass, and `init` resets it to `null` (a name check in the test would be renamed by `init`). `/` is a placeholder (displayName + one action).
**Rejected:** a new "house default" look (at 10 apps a day it becomes the new sameness), a hard `init` prompt (init is non-interactive and agents run it), a ribbon only (agents ignore what doesn't fail).

## 2026-10-24 — Token hex is generated (`colors.json`), and the look is fork-owned on sync

**Why:** native splash, `theme-color`, Electron's window, placeholder text and SVG/Skia props can't read CSS variables; three forks hand-built a hex mirror that drifted. `bun run tokens` converts the oklch roles to `colors.json` (`@app/tokens` exports `colors`), and `tokens.test.ts` fails when it's stale. `theme.css` (the Tailwind mapping) merges from upstream; `tokens.css`, `colors.json`, `ui.md` and `updates.md` are `merge=ours`, so `bun run sync` never resets a fork's look or log; a role upstream adds fails the test until the fork gives it a value. `decisions.md` is `merge=union` (upstream decisions bind forks too). `init` starts a fresh `updates.md` and keeps `decisions.md`.
**Rejected:** a TS source of truth that generates CSS (agents and shadcn edit CSS), a runtime CSS-variable read on native (no DOM), truncating `decisions.md` in forks (its entries still bind them).

## 2026-10-24 — OTA promotion republishes one variant-agnostic bundle

**Why:** `eas update` never reads eas.json's build `env`, so the old `ota:*` scripts bundled against the production config on every lane (mobile-game-2 6eeb16d, sal-excersize 47b3f37). Each script now sets `APP_VARIANT`, and the app reads its variant and scheme from the installed binary's bundle id (`expo-application`), never from the JS bundle. One bundle is then valid in preview and production, so `ota:promote` (`eas update:republish --channel preview --destination-channel production`) ships exactly what was tested.
**Rejected:** re-publishing to production from the same commit (a second, untested bundle), branch promotion (Expo documents it only with a hand-set runtimeVersion, not the fingerprint policy).

## 2026-10-24 — Keep the fingerprint runtimeVersion; make it machine-independent

**Why:** all four forks that used EAS hit a local-vs-EAS fingerprint mismatch, from three causes: plugin JS that eas-cli preloads on the builder, local Gradle output, and Bun's `.bun-tag-*` names (eas.json pinned Bun 1.3.10 against a local 1.4). `apps/mobile/fingerprint.config.js` (sal-excersize's proven list plus the bun tags) and eas.json `bun` = the local Bun fix all three. Fingerprint stays because nobody has to remember to bump it; SDK 58's `balanced` preset covers most of this list.
**Rejected:** `appVersion` policy (homebase 0576812: every native change needs a manual version bump, or updates crash old binaries).

## 2026-10-24 — OTA keeps applying at once (re-affirms 2026-10-04)

**Why:** Sal chose instant reload on launch and on every resume over "apply on the next cold launch". Fixes land within one open. Cost: a reload mid-session blanks what's on screen (mobile-game-2's Skia canvases, 73be1c8); a fork with that kind of screen can opt out locally.
**Rejected:** splash-only apply with resume downloading for the next launch (recommended in plans/2026-10-24-starter-overhaul.md), next-launch only.

## 2026-10-24 — Stay on Prisma 7.10; the CLI only through `bun run db:*`

**Why:** Prisma 8 (8.0.0-rc.27, already npm `latest`) is a rewrite: no `PrismaClient`, chained queries, `DateTime` as `Temporal.Instant` (breaks the superjson `Date` contract), no `$extends`/TypedSQL, and no better-auth adapter. Prisma 7 gets fixes for 18 months after 8 goes GA. Because `latest` is the RC, anything that resolves the CLI outside the workspace (`bunx prisma`, a bare `bun add prisma`) can pull 8; scripts, e2e setup and Drydock's predeploy all use `bun run db:*`. Revisit after 8's GA plus a better-auth adapter.
**Rejected:** moving to Prisma 8 now.

## 2026-10-24 — `minimumReleaseAge` lives in the repo `bunfig.toml`

**Why:** the 3-day release gate was only in Sal's Windows `~/.bunfig.toml`, so WSL sessions, EAS and Drydock installed same-day releases. In the repo it travels with every fork and every machine.
**Rejected:** per-machine bunfig files (WSL had none).

## 2026-10-24 — E2E port = apiPort + 3, test DB = `<db>_test`, both from `project.json`

**Why:** a shared Playwright port 3100 with `reuseExistingServer` let one fork's suite test another fork's running server. `init` now reserves n … n + 3.
**Rejected:** a separate `e2ePort` field in `project.json` (one more identity field for a derived value).

## 2026-10-07 — Optional Electron desktop surface (`apps/desktop`), first fork sal-git

**Why:** desktop tools (sal-git first, later sal-agent's app) should start from the same template as everything else: same tokens, same tRPC, same scripts. Electron because its main process is Node, so the whole app stays TypeScript. electron-vite 5 (Vite 6, like web) builds main/preload/renderer; electron-builder `--dir` only (no installer, no auto-update). `project.json` `surfaces` now says what a fork has, instead of inferring it from the filesystem; `--desktop-only` forks drop web, mobile and Drydock.
**Rejected:** Tauri (Rust backend, outside the stack), a separate desktop template (two templates drift), an installer + auto-update (Sal pins the exe).

## 2026-10-07 — tRPC over Electron IPC with our own link (`packages/trpc-ipc`)

**Why:** ~250 lines we own: `createIpcHandler` dispatches through `callProcedure`/`getErrorShape` (what tRPC's adapters use; the catalog keeps tRPC pinned exactly), tracks subscriptions per webContents and returns their iterators on stop, abort, navigation or destroy; the preload exposes `{ send, onMessage }` only; `ipcLink` maps AbortSignal to `cancel` and unsubscribe to `subscription.stop`. Round trips are tested over a fake ipc pair with structured clone.
**Rejected:** `electron-trpc` 0.7.1 (Dec 2024) and `trpc-electron` 0.1.2 (Jan 2025): both stale against tRPC 11.19.

## 2026-10-07 — No superjson over IPC; identity `ipcTransformer` for types

**Why:** Electron IPC is structured clone, which already carries Date, Map, Set and typed arrays; superjson would only burn CPU on big payloads. But a router without a transformer makes tRPC type outputs as JSON (`Date` → `string`), so the desktop router uses `ipcTransformer`, an identity serialize/deserialize that only flips tRPC's types. Any HTTP link to a web server keeps superjson.
**Rejected:** superjson on the IPC link (wasted work), no transformer (types lie about Dates).

## 2026-10-07 — No database for desktop-only apps

**Why:** a desktop tool that won't open while Postgres is down is worse than one with a settings file. Desktop-only forks have no Prisma, no auth, no `.env` secrets; app state is a JSON file under `data/.private/`. A desktop app that needs shared data talks to its web app's tRPC, which owns Postgres. Precedent: sal-agent.
**Rejected:** Postgres + Prisma in every surface (couples a local tool to a running server), SQLite (a second database technology).

## 2026-10-07 — `apps/mobile` pins `lru-cache` 5.1.1; init re-resolves the lock only when mobile goes

**Why:** with the hoisted linker, Bun puts one `lru-cache` at the root and its nested `@babel/helper-compilation-targets` copies (under preset-env plugins) get no `lru-cache` of their own. When a resolve hoists v11, those copies load it and Metro fails: `_lruCache is not a constructor`. A fresh `--mobile` fork hit it after `init` re-resolved the lock. A direct `lru-cache@5.1.1` devDependency in `apps/mobile` keeps v5 at the root; v11 users (path-scurry) get nested copies. `init` also stopped re-resolving the lock unless mobile is dropped.
**Rejected:** root `overrides` (forces v5 on everything that needs v11), the isolated linker (Metro/autolinking, see above).

## 2026-10-07 — Design tokens move to `packages/tokens` (`@app/tokens`)

**Why:** a desktop-only fork deletes `apps/web`, which used to own `tokens.css`. Web and desktop import it from `app.css`, mobile from `global.css`, all as `@app/tokens/tokens.css`; `tokens.test.ts` moved with it.
**Rejected:** copying tokens into desktop (drift), keeping `@app/web` as a desktop dependency (web is deleted there).

## 2026-10-02 — Mobile lives in xkcd as an optional `apps/mobile` (monorepo, option b)

**Why:** one template, one sync story: `init` keeps or drops the app, `add:mobile` restores it from upstream, `sync` merges both. Web-only forks pay nothing at runtime (the Expo tree is pruned from their lockfile). The single-package template is tagged `v1-single` for clones that never move.
**Rejected:** a separate `sal-expo-starter` repo (two templates drift, every fix lands twice), mobile always present (web-only forks carry ~900 unused packages and a Metro dev server).

## 2026-10-02 — Expo Router is the one file-based router (exception to rule #3)

**Why:** Expo Router is how Expo does navigation, typed routes and deep links; fighting it with an explicit React Navigation tree costs more than the rule saves. To keep "routes are data you can read", route files are one-line re-exports of `src/screens/*`, groups are `(auth)`/`(app)` only, and guards are `Stack.Protected` in `_layout.tsx` (CLAUDE.md rule #23). Web stays on explicit `RouteObject[]`.
**Rejected:** plain React Navigation (loses typed routes and the Expo defaults), file-based routing on web too (rule #3 stands there).

## 2026-10-02 — Bun hoisted linker for the workspace

**Why:** Metro and React Native's native tooling (autolinking, CocoaPods scripts) expect a flat `node_modules`. `bunfig.toml` sets `linker = "hoisted"`; one React copy is checked with `bun pm why react`.
**Rejected:** Bun's isolated linker (Metro resolution and autolinking break on symlinked layouts), a hand-written Metro `watchFolders`/`nodeModulesPaths` config to compensate (rule #21).

## 2026-10-02 — NativeWind 5 rc on Tailwind 4.1.12

**Why:** NativeWind 5 is the only NativeWind that speaks Tailwind v4, so web and mobile share one token file and one class vocabulary. It's an rc: `nativewind` 5.0.0-rc.0 and `react-native-css` 3.1.0-rc.0 are pinned exactly, Tailwind is held at 4.1.12 and `lightningcss` at 1.30.1 (root `overrides`) because newer ones break its compiler. Revisit at NativeWind 5 GA.
**Rejected:** NativeWind 4 (Tailwind v3 only, so two token systems), plain `StyleSheet` (no shared tokens), Tamagui / Unistyles (a second styling language).

## 2026-10-02 — Native dark mode via a `@media native` block in tokens.css

**Why:** web toggles `.dark` on `<html>`; native has no `<html>`. NativeWind reads `@media (prefers-color-scheme: dark)` but `.dark` never matches on native and `.dark:root` throws. So tokens.css carries the dark values twice, and `tokens.test.ts` asserts both copies match.
**Rejected:** a JS theme provider on mobile (hydration-free here, but a second source of truth), mobile without dark mode.

## 2026-10-02 — Prisma `prisma-client` generator, output in `apps/web/server/generated`

**Why:** the old `prisma-client-js` writes into `node_modules/.prisma`, which a hoisted workspace shares across apps; the new generator emits plain TS next to the server code. Gitignored, regenerated on install. Prisma pinned `~7.10.0` (the CLI's `latest` is the 8.0 RC).
**Rejected:** keeping `prisma-client-js` (deprecated path, shared-`node_modules` collisions).

## 2026-10-02 — TypeScript 7 `tsc` replaces `tsgo`

**Why:** TypeScript 7 is the native compiler, released; the `@typescript/native-preview` dev dependency is gone. One `tsconfig.base.json` (strict, `noUncheckedIndexedAccess`) is extended by every workspace; `bun run typecheck` runs the root and fans out. Expo's install check excludes `typescript` (it still recommends 5.x).
**Rejected:** staying on the preview package, letting `expo install` downgrade TypeScript.

## 2026-10-02 — `project.json` is the single identity file

**Why:** name, display name, scheme, bundle id, API/Metro ports, db name, EAS project id and Apple team id were otherwise smeared across a dozen files. `init` writes it, `app.config.ts` and `scripts/*` validate it with zod, the server reads its port. `.gitattributes` (`merge=ours`) keeps a fork's copy through `sync`.
**Rejected:** `.env` for identity (not committed, not readable by `app.config.ts` on EAS), `app.json` (mobile only).

## 2026-10-02 — No `packages/api`; mobile imports `AppRouter` from `@app/web/router` as a type

**Why:** the server is the web app; splitting it into a package now adds a build boundary for a single consumer. `@app/web` exports `./router` and `./tokens.css`, and mobile may only `import type` / CSS-import them (rule #17). Shared runtime code gets a `packages/shared` when a second consumer exists.
**Rejected:** `packages/api` + `packages/db` (Turborepo-style split; more wiring than product), duplicating router types.

## 2026-10-02 — Web-only forks regenerate `bun.lock`; `sync` keeps the fork's lock

**Why:** `@better-auth/expo` (a web dependency) has optional `expo-*` peers, and Bun keeps resolved optional peers in the lockfile once present. Deleting `apps/mobile` left 1447 lock entries vs 540 from a fresh resolve, and a textual merge on `sync` re-imports them. `init` deletes the lock and reinstalls; `sync` restores `HEAD:bun.lock` and lets `bun install` fold upstream's `package.json` changes in.
**Rejected:** committing the full lock to web-only forks (installs the Expo/Metro tree for nothing), a `trustedDependencies`/override hack (peers still resolve).

## 2026-10-02 — Deploy on Drydock (root `drydock.yaml`), not Render

**Why:** the owner deploys on Drydock. A pre-committed root `drydock.yaml` (`kind: ssr`, `runtime: bun`, `rootDir: apps/web`, `predeploy: bunx prisma migrate deploy`) is the seed every fork inherits; `.gitattributes` marks it `merge=ours` because Drydock rewrites it per project. `predeploy` overrides Drydock's `db push --accept-data-loss` default. `start` has no `--env-file`: prod env comes from Drydock. **Unverified:** Drydock's SSR Dockerfile generator copies `apps/web/bun.lock`, which doesn't exist in a Bun workspace, so a deploy fails until Drydock gets its workspace-aware fix (separate task, owner deferred). The template repo itself is never wired to Drydock.
**Rejected:** keeping `render.yaml` (not the owner's platform), letting Drydock default to `db push` (drops hand-written SQL).

## 2026-09-29 — Dev port from `PORT`, default 6248, unique per project

**Why:** 3000 collides with every other Node project on the machine. `PORT` is zod-validated in `server/env.ts` (default 6248) and `BETTER_AUTH_URL` follows it; `bun run init` derives a per-project port from the name (or `--port`) and rewrites 6248 so clones never share one.
**Rejected:** portless by default (overhead; opt-in only when a stable https origin is needed), a random port per boot (unbookmarkable, breaks auth URLs).

## 2026-09-29 — superjson on the tRPC wire AND the SSR state

**Why:** procedures should return real `Date`s. The transformer alone isn't enough: the dehydrated React Query cache is inlined into the HTML, and `JSON.stringify` there turns Dates back into strings on first client render. `src/lib/ssr-state.ts` routes that payload through superjson too. Supersedes the "return ISO strings" convention.
**Rejected:** ISO strings by convention (every consumer re-parses; easy to forget), TanStack's `dehydrate.serializeData` hook (same result, but splits the serialization across two config sites).

## 2026-09-29 — `prisma migrate`, never `db push`

**Why:** `db push` drops anything Prisma doesn't model (FTS indexes, triggers, exclusion constraints) and needs `--accept-data-loss` on deploy. Committed migrations run identically in dev (`migrate dev`), e2e (global-setup `migrate deploy`) and Render (`preDeployCommand: migrate deploy`); raw SQL lives in migration files.
**Rejected:** keeping `db push` for dev only (dev and prod schemas drift), a separate SQL runner for extensions/triggers (two sources of truth).

## 2026-09-29 — `noUncheckedIndexedAccess` and zero casts

**Why:** type safety is the guardrail on generated code. Index access is `T | undefined`; the template itself has no `any`/`as` casts (React Router's `any` loader context is narrowed by `isSsrContext`). `tsconfig` includes e2e/scripts/configs so they're checked too.
**Rejected:** a lint rule instead of compiler flags (no linter in the template; tsgo is the gate).

## 2026-09-11 — Stylesheet is a `<link>` in `index.html`, not a JS import

**Why:** importing `app.css` from `App.tsx` made Vite inject it after the client module graph loaded, so every dev load painted unstyled SSR HTML first. A head `<link>` is render-blocking in dev (Vite serves compiled CSS, HMR swaps the href) and gets hashed into `<head>` by `vite build`. Zero server code.
**Rejected:** collecting CSS from `vite.moduleGraph` in `server.ts` and inlining `<style data-vite-dev-id>` (works, but ~30 lines of dev-only plumbing for the same result).

## 2026-09-11 — Dark mode: `.dark` class + inline pre-paint script + `dark:` markup swaps

**Why:** the tokens already existed under `.dark`; an inline `<head>` script (stored choice → `prefers-color-scheme`) applies the class before first paint, and components render both variants and hide one with `dark:` so SSR and client markup are identical. Binary toggle persisted in `localStorage.theme`; absence means "follow the OS" (tracked live by `followSystemTheme`).
**Rejected:** media-query-only dark mode (no user override); React state / context for the theme (hydration mismatch or a post-mount icon flip); a system/light/dark tri-state (needs a dropdown → radix Slot dependency the template deliberately avoids).

## 2026-09-11 — Vite HMR websocket shares the Express `http.Server`

**Why:** the fixed `hmr.port: 24678` collided whenever two clones of this template ran at once (HMR silently connected to the wrong server and got a 400). `hmr: { server }` means one port, and it survives reverse proxies.
**Rejected:** `PORT + 1` (still a second port; breaks behind proxies), `hmr.port: 0` (Vite does not pick a free port in middleware mode).

## 2026-09-11 — Client-nav loaders prefetch through lazy browser singletons

**Why:** `getBrowserClients()` in `src/lib/trpc.tsx` gives loaders the same `QueryClient` + tRPC options proxy the app renders with, so `dashboardLoader` can `await prefetchQuery` on client navigation — no "Loading…" flash. Lazy so the shared `routes.tsx` allocates nothing during SSR.
**Rejected:** fire-and-forget prefetch (still flickers), creating the clients in `routes.tsx` at module scope (runs on the server too).

## 2026-10-04 — EAS from `apps/mobile` with the whole repo uploaded; LF line endings; instant OTA

**Why:** Store Brand (cloned from this starter's shape) lost its first EAS attempts to project-root mistakes. Sal's first `eas build` ran at the repo root: eas-cli created a stray project @quickgame/bland with a root `app.json`/`eas.json` and never produced a build. The first errored build on record, c24ca4eb (#3), ran with `EAS_NO_VCS=1`, so the archive root was `app/` alone (302 KB) and Metro failed in Bundle JavaScript: `ENOENT … stat '/Users/expo/workingdir/packages'`; rebuilt with `EAS_PROJECT_ROOT` at the repo root (31.7 MB) it passed (ff10310e, #4). Its first EAS Update also missed: the fingerprint hashed a CRLF file locally and LF on EAS. So: `eas` runs only in `apps/mobile` (git mode uploads the workspace), `EAS_NO_VCS` always pairs with `EAS_PROJECT_ROOT=../..`, and `* text=auto eol=lf` keeps fingerprints equal across Windows and EAS. The bun/node pins match the pair proven on EAS for SDK 57 (bun 1.3.10, node 22.22.2). OTA applies at once (`src/lib/ota.ts`: launch + foreground, fetch, reload) because a fix should reach players today, not on their second cold start.
**Rejected:** a root `eas.json` (makes the root an Expo project), Expo's default apply-on-next-launch (a fix waits a full cold start), `fallbackToCacheTimeout` > 0 (launch blocks on the network).
