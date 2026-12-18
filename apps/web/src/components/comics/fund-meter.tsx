import { useQuery } from '@tanstack/react-query'
import { useTRPC } from '~/lib/trpc'

const usd = (n: number): string => `$${n.toFixed(2)}`

/** How much of the fund is left, as a bar lettered like the comic. */
export function FundMeter() {
  const trpc = useTRPC()
  const { data: f } = useQuery({ ...trpc.comics.fund.queryOptions(), refetchInterval: 30_000 })
  if (!f) return null
  const left = f.budgetUsd > 0 ? Math.max(0, Math.min(1, f.leftUsd / f.budgetUsd)) : 0
  const label =
    f.why === 'spent'
      ? 'The fund is spent. Thanks for drawing!'
      : f.why === 'open'
        ? `${usd(f.leftUsd)} of ${usd(f.budgetUsd)} left`
        : 'The generator is paused'
  return (
    <div className="space-y-1.5" data-testid="fund">
      <div
        className="h-4 border-2 border-foreground"
        role="meter"
        aria-label="Fund left"
        aria-valuemin={0}
        aria-valuemax={f.budgetUsd}
        aria-valuenow={Math.round(f.leftUsd * 100) / 100}>
        <div className="h-full bg-foreground" style={{ width: `${left * 100}%` }} />
      </div>
      <div className="flex flex-wrap justify-between gap-x-4 font-display text-base uppercase tracking-wide">
        <span>{label}</span>
        <span>{f.drawn.toLocaleString('en-US')} comics drawn</span>
      </div>
    </div>
  )
}
