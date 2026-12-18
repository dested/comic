import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useTRPC } from '~/lib/trpc'
import { cn } from '~/lib/utils'

/** ▲ and a count. Pressed = this visitor voted; pressing again takes the vote back. */
export function VoteButton({ id, votes, voted, size = 'sm' }: { id: string; votes: number; voted: boolean; size?: 'sm' | 'lg' }) {
  const trpc = useTRPC()
  const [state, setState] = useState({ votes, voted })
  const [error, setError] = useState<string | null>(null)
  const vote = useMutation(
    trpc.comics.vote.mutationOptions({
      onSuccess: (r) => setState(r),
      onError: (e) => {
        setState({ votes, voted })
        setError(e.message)
      },
    })
  )
  const press = () => {
    const up = !state.voted
    setError(null)
    setState((s) => ({ votes: s.votes + (up ? 1 : -1), voted: up }))
    vote.mutate({ id, up })
  }
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={press}
        aria-pressed={state.voted}
        aria-label={state.voted ? `Take back your vote (${state.votes})` : `Upvote (${state.votes})`}
        className={cn(
          'inline-flex items-center gap-1.5 border-2 border-foreground font-display uppercase transition-all active:translate-y-px',
          size === 'lg' ? 'h-11 px-4 text-lg' : 'h-8 px-2.5 text-base',
          state.voted ? 'bg-foreground text-background' : 'bg-background hover:bg-accent'
        )}>
        <svg viewBox="0 0 12 10" aria-hidden className={size === 'lg' ? 'size-4' : 'size-3'}>
          <path d="M6 1 L11 9 L1 9 Z" fill="currentColor" />
        </svg>
        <span className="tabular-nums">{state.votes}</span>
      </button>
      {error ? <span className="text-xs text-destructive">{error}</span> : null}
    </span>
  )
}
