import { Link, NavLink, Outlet, ScrollRestoration } from 'react-router'

const NAV = [
  { to: '/gallery', label: 'Gallery' },
  { to: '/how', label: 'How it works' },
] as const

export function Layout() {
  return (
    <>
      <header className="border-b-2 border-foreground">
        <nav className="mx-auto flex max-w-[820px] items-center justify-between gap-6 px-4 py-3">
          <Link to="/" className="font-display text-2xl uppercase tracking-wide">
            Ceiling
          </Link>
          <div className="flex items-center gap-4 sm:gap-6">
            {NAV.map(({ to, label }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `font-display text-lg uppercase tracking-wide underline-offset-4 hover:underline ${isActive ? 'underline' : ''}`
                }>
                {label}
              </NavLink>
            ))}
          </div>
        </nav>
      </header>
      <main className="mx-auto max-w-[820px] px-4 py-8">
        <Outlet />
      </main>
      <footer className="mx-auto max-w-[820px] px-4 pb-10 text-xs text-muted-foreground">
        Made by Sal with Claude Code. Comic style after xkcd by Randall Munroe (CC BY-NC 2.5). Lettering: xkcd-script by the
        ipython/xkcd-font project (CC BY-NC 3.0). Not affiliated with xkcd.
      </footer>
      <ScrollRestoration />
    </>
  )
}
