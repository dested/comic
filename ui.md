# Ceiling: UI / visual language

> Source of truth for how this looks and feels. Follow it for anything visual, and keep it current as part of finishing a UI change.
> Fork-owned: `bun run sync` keeps this file as the fork wrote it.

## North star

**Ink: the page is paper and the comic is the design.** The site is a frame around a comic; it never competes with one.

- Fails as: too app: cards, shadows, gradients, rounded pills, a hero banner. Anything that looks like SaaS around a stick figure.
- Fails as: too costume: an xkcd knock-off (their logo, nav, layout or name). We credit xkcd; we don't dress up as it.
- Signature move: anything that speaks (headings, buttons, the wordmark) is lettered in the comic's own hand, `font-display`, uppercase, the same xkcd-script file the renderer draws with. Panels are 2px black borders with square corners, like the comic's.

## Rules (every project)

1. **One theme.** `packages/tokens/tokens.css` is the look: `color-scheme` there equals `project.json` `look.scheme`. No dark mode, no toggle, no following the OS. `dark:` classes compile but never match (`theme.css`), so don't write them.
2. **Tokens over values.** Classes come from tokens (`bg-primary`, `text-muted-foreground`, `rounded-lg`, `shadow-card`); code that needs hex imports `colors` from `@app/tokens`. Never a Tailwind palette class (`bg-blue-500`) or a literal color.
3. **A brand change edits `tokens.css` values**, then `bun run tokens` and `bun run brand`. Never a second `:root`, a `.dark` block, or brand colors in `app.css` / `global.css`. A new role goes in `theme.css` (mapping) and `tokens.css` (value).
4. **No eyebrows** (no kicker above a heading), **no taglines, helper text or captions**, **no period at the end of a heading.** If a screen needs words to make sense, fix the layout, naming or grouping.

## Palette

| Role                  | Class                                         | Use                         | Value |
| --------------------- | --------------------------------------------- | --------------------------- | ----- |
| Background            | `bg-background`                               | page canvas                 | white |
| Foreground            | `text-foreground`                             | primary text                | near-black `oklch(0.13 0 0)` |
| Card / Popover        | `bg-card` / `bg-popover`                      | raised surfaces             | white |
| Primary               | `bg-primary` / `text-primary-foreground`      | the main action             | near-black (ink); white text |
| Secondary             | `bg-secondary`                                | quiet actions, chips        | `oklch(0.96 0 0)` |
| Muted                 | `bg-muted` / `text-muted-foreground`          | secondary text, wells       | `oklch(0.96 0 0)` / text `oklch(0.48 0 0)` |
| Accent                | `bg-accent`                                   | hover and selected surfaces | `oklch(0.93 0 0)` hover wash |
| Destructive           | `text-destructive` / `bg-destructive`         | errors, dangerous actions   | brick `oklch(0.52 0.19 27)` |
| Success / Warning     | `bg-success` / `bg-warning` (+ `-foreground`) | confirmations, cautions     | green / amber, rarely used |
| Border / Input / Ring | `border`, `border-input`, `ring-ring`         | hairlines, fields, focus    | ink: borders are black, 2px |

## Type

| Role    | Family   | Class / token                                 |
| ------- | -------- | --------------------------------------------- |
| Display | xkcd Script (`/fonts/xkcd-script.ttf`, CC BY-NC 3.0) | `font-display` (`--font-heading`)             |
| Body    | IBM Plex Sans Variable | `font-sans`, the body default (`--font-body`) |
| Mono    | system mono | `font-mono` (`--font-code`)                   |

Scale: page H1 `font-display text-4xl uppercase tracking-wide` (never bold: the hand has one weight), section `font-display text-3xl uppercase`, body default / `text-sm`, secondary `text-sm text-muted-foreground`. Hover text under a comic is `text-sm italic text-muted-foreground`.

Web and desktop load fonts with `@fontsource-variable/*` imported at the top of `app.css`; mobile loads the same families with `expo-font` + `@expo-google-fonts/*` (see Mobile).

## Surfaces

- Radius: `--radius` = 0. Every corner is square.
- Elevation: none (`--card-shadow` = none). Structure is 2px `border-foreground` lines, like panel borders; fills only for the pressed/selected state (ink background, paper text).
- Container: one 820px column (`max-w-[820px] px-4`); comics sit in a 740px figure, their native width.

## Motion

Buttons drop 1px when pressed (`active:translate-y-px`). Everything else is instant; the comic itself never animates.

## Components

Reuse these; restyle them to the surface rule, don't hand-roll. They take `className` (merged with `cn()`); Base UI's `render` prop swaps the element (no `asChild`).

| Component                   | File (web)                            | Notes                                                                                                            |
| --------------------------- | ------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `Button` + `buttonVariants` | `src/components/ui/button.tsx`        | Base UI Button, `type="button"` by default; default/destructive/outline/secondary/ghost/link; default/sm/lg/icon |
| `Card` family               | `src/components/ui/card.tsx`          | Card / Header / Title / Description / Content / Footer                                                           |
| `Input`, `Label`            | `src/components/ui/{input,label}.tsx` | Base UI Input; pair `Label htmlFor` with `Input id`                                                              |
| `KickoffRibbon`             | `src/components/kickoff-ribbon.tsx`   | dev only, while `look` is null; renders nothing after the kickoff                                                |
| `ComicCard`                 | `src/components/comics/comic-card.tsx` | gallery card: 740×440 thumb (`thumbUrl`, bump its `?v=` when thumbs change), lettered title, prompt, vote      |
| `VoteButton`                | `src/components/comics/vote-button.tsx` | ▲ + count, 2px border; pressed = ink fill (`aria-pressed`); optimistic, reverts with the server's message     |
| `FundMeter`                 | `src/components/comics/fund-meter.tsx` | ink bar (`role="meter"`) + lettered "$x of $y left" / paused / spent, and the drawn count                       |
| Segmented control           | `make-form.tsx` (model), `gallery.tsx` (sort) | one 2px box, options lettered, the chosen one ink-filled; links for sorts (`aria-current`), radios for choices |
| `cn()`                      | `src/lib/utils.ts`                    | re-exports shadcn's `cn` package (clsx + tailwind-merge in one)                                                  |
| Icons                       | `lucide-react`                        | (`lucide-react-native` on mobile)                                                                                |

Add more with `bunx --bun shadcn@latest add <name>` (Base UI components in `src/components/ui/`; their `import { cn } from "cn"` works as is), then restyle it. Never add `@radix-ui/*`.

```tsx
// Link styled as a button (no asChild here)
;<Link to="/" className={buttonVariants()}>
  Back home
</Link>

// Or let the Button render the Link
<Button nativeButton={false} render={<Link to="/" />}>
  Back home
</Button>

// Inline error
{
  error && <p className="text-sm text-destructive">{error}</p>
}
```

## Icon and splash

One mark, every surface: `packages/brand/mark.svg` (one color, `fill="currentColor"`) and `packages/brand/brand.json` (token roles for the icon tile and the splash) → `bun run brand`. The icon is the mark on its tile; the splash is the brand color full-bleed with the bare mark, never a tile on a different color. Never hand-edit an output.

## States (every async surface)

- **Loading:** one muted line, or a skeleton in the surface style.
- **Empty:** one short sentence, no illustration unless the direction calls for one.
- **Pending action:** disable the button and swap its label ("Posting…").
- **Error:** inline `text-destructive` under the form; route errors fall to the root `ErrorBoundary` (`src/app/error-boundary.tsx`).

## Voice / copy

Dry and brief, like the comic's narrator. Buttons are short imperatives lettered in the hand ("Draw it", "Make another"); waiting lines are small jokes about drawing ("Lettering by hand…"). No marketing fluff, exclamation marks, ALL-CAPS or emoji in UI.

## Mobile (apps/mobile)

Same tokens and class names through Uniwind (`global.css` imports `tailwindcss`, `uniwind`, then `theme.css` and `tokens.css`).

- **One scheme:** `userInterfaceStyle` comes from `look.scheme`, so keyboards, alerts and pickers match, and `_layout.tsx` pins `Uniwind.setTheme` to it so the OS never flips the app. `dark:` and `light:` never match. The native splash and `BrandSplash` paint brand.json `splash.background` with the bare mark (never a tile on another color), then the mark grows slightly as the overlay fades out (a plain fade with reduced motion). The root view and the stack's `contentStyle` paint `colors.background`; the status bar contrasts with it.
- **Fonts:** `@expo-google-fonts/*` weights listed in `FONTS` (`src/lib/fonts.ts`), loaded behind the splash; `--font-sans` / `--font-display` mapped in `global.css` (`@theme`) to the loaded names, one per weight. Never point them at the web stacks in `tokens.css`: native takes a single family name.
- **Primitives** in `src/components/ui/` mirror web's names and cva variants. `Button` adds a light haptic and a press scale (none with reduced motion). Placeholder text uses `colors.mutedForeground` (`placeholderTextColor` can't take a class). Icons: `lucide-react-native`, colored with `colors.<role>`. Toasts: sonner-native's `Toaster` in the root layout, styled from tokens.
- **Screen anatomy:** every screen is a `Screen` (`~/components/screen`): safe area (`edges`), `bg-background`, a keyboard-aware scroll with `p-6` content (`className` adds to it, e.g. `gap-8`), or `scroll={false}` for a fixed layout. Any third-party view that takes `className` goes through `withUniwind`.
- No web-only utilities on native (`hover:`, `focus-visible:`); they compile to nothing.

## Desktop (apps/desktop)

Same tokens and fonts as web (`src/renderer/src/styles/app.css`). The window paints `colors.background` before the renderer loads, so there's no white flash.

## Don'ts

- ❌ Dark mode in any form: a `.dark` block, `prefers-color-scheme`, a toggle, `useColorScheme`, `nativeTheme`, `dark:` classes.
- ❌ Colors outside `tokens.css`: palette classes, hex literals, a second `:root`.
- ❌ Shipping the placeholder: neutral greys, the system font, `/` as a stack showcase.
- ❌ `tailwind.config.{js,ts}`: Tailwind v4, tokens live in `packages/tokens`.
- ❌ `asChild` or `@radix-ui/*` on shadcn components; use Base UI's `render` prop or `buttonVariants()`.
- ❌ Hand-made icons, splash images or favicons: edit the mark and run `bun run brand`.
- ❌ Treating `CardTitle` as a heading element: it's a `<div>` (matters for a11y and test selectors).
- ❌ `import './x.css'` from a component: the stylesheet is a `<link>` in `index.html`; `@import` new CSS from `app.css`, or the dev build paints unstyled first.
