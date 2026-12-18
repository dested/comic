import { MakeForm } from './make-form'

export function MakePage() {
  return (
    <section className="mx-auto max-w-[740px] space-y-4">
      <h1 className="font-display text-4xl uppercase tracking-wide">Make a comic</h1>
      <MakeForm autoFocus />
    </section>
  )
}
