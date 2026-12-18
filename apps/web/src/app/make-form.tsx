import { useMutation, useQuery } from '@tanstack/react-query'
import { useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '~/components/ui/button'
import { useTRPC } from '~/lib/trpc'
import { cn } from '~/lib/utils'

const MODELS = [
  { id: 'opus', label: 'Opus 5.5' },
  { id: 'sonnet', label: 'Sonnet 5.5' },
] as const
type ModelId = (typeof MODELS)[number]['id']

// Mirrors PROMPT_MAX in server/comics/rules.ts (the server is the one that enforces it).
const MAX = 400

const IDEAS = [
  'My smart fridge files a bug report against me',
  'Two LLMs on a first date, each insisting the other is absolutely right',
  'A git merge conflict, narrated as a nature documentary',
  'The printer becomes sentient and still won’t print',
  'Explaining Kubernetes to a medieval peasant',
  'The intern’s first pull request deletes the monolith, and it’s faster',
  'A support group for abandoned side projects',
  'The CEO discovers the AI writes the code, and the AI discovers the CEO writes the emails',
  'A cat reviews my code and requests changes',
  'Daylight saving time as an on-call incident',
]
const CHIPS = IDEAS.slice(0, 3)

/** A prompt in, a comic page out. The comic draws on its own page while you wait. */
export function MakeForm() {
  const trpc = useTRPC()
  const navigate = useNavigate()
  const { data: fund } = useQuery(trpc.comics.fund.queryOptions())
  const [prompt, setPrompt] = useState('')
  const [model, setModel] = useState<ModelId>('opus')
  const box = useRef<HTMLTextAreaElement>(null)
  const create = useMutation(trpc.comics.create.mutationOptions({ onSuccess: ({ id }) => navigate(`/c/${id}`) }))
  const closed = fund ? !fund.open : false

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (prompt.trim().length < 3 || create.isPending || closed) return
    create.mutate({ prompt, model })
  }
  const use = (idea: string) => {
    setPrompt(idea)
    box.current?.focus()
  }

  return (
    <form onSubmit={submit} className="space-y-3" id="make">
      <textarea
        ref={box}
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit(e)
        }}
        maxLength={MAX}
        rows={3}
        disabled={closed}
        aria-label="What the comic is about"
        placeholder="The senior engineer is also just googling things"
        className="block w-full resize-y border-2 border-foreground bg-background p-3 text-lg outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-60"
      />
      <div className="flex flex-wrap gap-2" aria-label="Ideas">
        {CHIPS.map((idea) => (
          <button key={idea} type="button" onClick={() => use(idea)} className="max-w-full truncate border border-foreground px-2 py-1 text-left text-sm hover:bg-accent">
            {idea}
          </button>
        ))}
        <button type="button" onClick={() => use(IDEAS[Math.floor(Math.random() * IDEAS.length)] ?? CHIPS[0] ?? '')} className="border border-foreground px-2 py-1 font-display text-sm uppercase hover:bg-accent">
          Surprise me
        </button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="radiogroup" aria-label="Model" className="flex border-2 border-foreground">
          {MODELS.map((m) => (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={model === m.id}
              onClick={() => setModel(m.id)}
              className={cn('px-3 py-1.5 font-display uppercase tracking-wide', model === m.id ? 'bg-foreground text-background' : 'hover:bg-accent')}>
              {m.label}
            </button>
          ))}
        </div>
        <Button type="submit" size="lg" disabled={create.isPending || prompt.trim().length < 3 || closed}>
          {create.isPending ? 'Sending…' : 'Draw it'}
        </Button>
      </div>
      {create.error ? (
        <p role="alert" className="text-sm text-destructive">
          {create.error.message}
        </p>
      ) : null}
    </form>
  )
}
