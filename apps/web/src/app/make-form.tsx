import { useMutation } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '~/components/ui/button'
import { cn } from '~/lib/utils'
import { useTRPC } from '~/lib/trpc'

const MODELS = [
  { id: 'opus', label: 'Opus 5.5' },
  { id: 'sonnet', label: 'Sonnet 5.5' },
] as const
type ModelId = (typeof MODELS)[number]['id']

/** A prompt in, a comic page out. The comic draws on its own page while you wait. */
export function MakeForm({ autoFocus = false }: { autoFocus?: boolean }) {
  const trpc = useTRPC()
  const navigate = useNavigate()
  const [prompt, setPrompt] = useState('')
  const [model, setModel] = useState<ModelId>('opus')
  const create = useMutation(trpc.comics.create.mutationOptions({ onSuccess: ({ id }) => navigate(`/c/${id}`) }))

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (prompt.trim().length < 3 || create.isPending) return
    create.mutate({ prompt, model })
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <textarea
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        maxLength={600}
        rows={4}
        autoFocus={autoFocus}
        aria-label="What the comic is about"
        placeholder="The senior engineer is also just googling things"
        className="block w-full resize-y border-2 border-foreground bg-background p-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="radiogroup" aria-label="Model" className="flex border-2 border-foreground">
          {MODELS.map((m) => (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={model === m.id}
              onClick={() => setModel(m.id)}
              className={cn(
                'px-3 py-1.5 font-display uppercase tracking-wide',
                model === m.id ? 'bg-foreground text-background' : 'hover:bg-accent'
              )}>
              {m.label}
            </button>
          ))}
        </div>
        <Button type="submit" size="lg" disabled={create.isPending || prompt.trim().length < 3}>
          {create.isPending ? 'Sending…' : 'Draw it'}
        </Button>
      </div>
      {create.error ? <p className="text-sm text-destructive">{create.error.message}</p> : null}
    </form>
  )
}
