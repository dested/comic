import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Button } from '~/components/ui/button'
import { ADMIN_TOKEN_KEY, useTRPC } from '~/lib/trpc'

const usd = (n: number): string => `$${n.toFixed(2)}`

function TokenForm({ onSet }: { onSet: (token: string) => void }) {
  const [token, setToken] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    window.localStorage.setItem(ADMIN_TOKEN_KEY, token.trim())
    onSet(token.trim())
  }
  return (
    <form onSubmit={submit} className="flex max-w-md flex-wrap gap-2">
      <input
        type="password"
        aria-label="Admin token"
        value={token}
        onChange={(e) => setToken(e.target.value)}
        className="min-w-0 flex-1 border-2 border-foreground px-3 py-2"
      />
      <Button type="submit">Unlock</Button>
    </form>
  )
}

export function AdminPage() {
  const trpc = useTRPC()
  const qc = useQueryClient()
  // The token lives in this browser only; nothing is asked of the server until there is one.
  const [token, setToken] = useState<string | null>(null)
  useEffect(() => setToken(window.localStorage.getItem(ADMIN_TOKEN_KEY)), [])
  const overview = useQuery({ ...trpc.admin.overview.queryOptions(), enabled: Boolean(token), retry: false, refetchInterval: 15_000 })
  const refresh = () => void qc.invalidateQueries()
  const setOpen = useMutation(trpc.admin.setOpen.mutationOptions({ onSuccess: refresh }))
  const setBudget = useMutation(trpc.admin.setBudget.mutationOptions({ onSuccess: refresh }))
  const hide = useMutation(trpc.admin.hide.mutationOptions({ onSuccess: refresh }))
  const keep = useMutation(trpc.admin.keep.mutationOptions({ onSuccess: refresh }))
  const [budget, setBudgetText] = useState('')

  if (!token || overview.isError) {
    return (
      <section className="space-y-4">
        <h1 className="font-display text-4xl uppercase tracking-wide">Admin</h1>
        <TokenForm
          onSet={(t) => {
            setToken(t)
            refresh()
          }}
        />
        {overview.isError ? <p className="text-sm text-destructive">{overview.error.data?.code === 'FORBIDDEN' ? 'That token didn’t work.' : overview.error.message}</p> : null}
      </section>
    )
  }
  const o = overview.data
  if (!o) return <h1 className="font-display text-4xl uppercase tracking-wide">Admin</h1>

  return (
    <div className="space-y-10">
      <section className="space-y-4">
        <h1 className="font-display text-4xl uppercase tracking-wide">Admin</h1>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ['Spent', usd(o.fund.spentUsd)],
            ['Budget', usd(o.fund.budgetUsd)],
            ['Holding', usd(o.fund.reservedUsd)],
            ['Generator', o.fund.why],
          ].map(([k, v]) => (
            <div key={k} className="border-2 border-foreground p-3">
              <dt className="text-xs text-muted-foreground">{k}</dt>
              <dd className="font-display text-2xl uppercase">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant={o.fund.open ? 'outline' : 'default'} onClick={() => setOpen.mutate({ open: o.fund.why === 'paused' })}>
            {o.fund.why === 'paused' ? 'Open the generator' : 'Pause the generator'}
          </Button>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              const n = Number(budget)
              if (Number.isFinite(n) && n >= 0) setBudget.mutate({ usd: n })
            }}>
            <input aria-label="New budget in dollars" inputMode="decimal" value={budget} onChange={(e) => setBudgetText(e.target.value)} placeholder={String(o.fund.budgetUsd)} className="w-24 border-2 border-foreground px-2" />
            <Button type="submit" variant="outline">
              Set budget
            </Button>
          </form>
        </div>
        <p className="text-sm text-muted-foreground">
          {o.statuses.map((s) => `${s.status} ${s.count}`).join(' · ')} · limits {o.limits.perHour}/hour, {o.limits.perDay}/day
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-3xl uppercase tracking-wide">Spend</h2>
        <table className="w-full text-sm">
          <tbody>
            {o.spend.map((s) => (
              <tr key={`${s.step}/${s.model}`} className="border-b border-foreground/20">
                <td className="py-1">{s.step}</td>
                <td>{s.model}</td>
                <td className="text-right tabular-nums">{s.calls} calls</td>
                <td className="text-right tabular-nums">{usd(s.usd)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-3xl uppercase tracking-wide">Reported</h2>
        {o.reported.length === 0 ? <p className="text-sm text-muted-foreground">Nothing reported.</p> : null}
        <ul className="space-y-2">
          {o.reported.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-foreground/20 pb-2 text-sm">
              <Link to={`/c/${c.id}`} className="min-w-0 flex-1 truncate hover:underline">
                {c.title ?? c.id}: “{c.prompt}”
              </Link>
              <span className="tabular-nums">{c.reports} reports</span>
              <span>{c.visible ? 'up' : (c.hiddenReason ?? 'down')}</span>
              <Button size="sm" variant="outline" onClick={() => keep.mutate({ id: c.id })}>
                Keep
              </Button>
              <Button size="sm" variant="outline" onClick={() => hide.mutate({ id: c.id, reason: 'reported' })}>
                Hide
              </Button>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-3xl uppercase tracking-wide">Refused</h2>
        <ul className="space-y-1 text-sm">
          {o.rejected.map((c) => (
            <li key={c.id} className="border-b border-foreground/20 pb-1">
              <span className="text-muted-foreground">{c.hiddenReason}</span> “{c.prompt}” <span className="text-muted-foreground">({c.error})</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-3xl uppercase tracking-wide">Latest</h2>
        <ul className="space-y-2 text-sm">
          {o.recent.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-foreground/20 pb-2">
              <Link to={`/c/${c.id}`} className="min-w-0 flex-1 truncate hover:underline">
                {c.title ?? c.status}: “{c.prompt}”
              </Link>
              <span className="tabular-nums">
                {c.model} {usd(c.costUsd)}
              </span>
              {c.visible ? (
                <Button size="sm" variant="outline" onClick={() => hide.mutate({ id: c.id, reason: 'admin' })}>
                  Hide
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
