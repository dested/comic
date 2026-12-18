// Writes the site's starter comics with Claude Code on this machine (never the API), through the same pipeline the
// site uses: the prompt check, the write, the fix rounds, the review. Each lands in server/comics/seed/<slug>.json;
// server/comics/seeds.ts loads them into the gallery at boot.
//
//   bun --env-file=../../.env scripts/seed-comics.ts [--only slug,slug] [--model opus|sonnet] [--parallel 3]

import { existsSync, writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { claudeCodeClient } from '../server/comics/models'
import { makeComic } from '../server/comics/pipeline'

export const SEED_PROMPTS: Record<string, string> = {
  'aws-dragon': 'A dragon hoarding gold, except the gold is unpaid AWS invoices',
  'it-depends': "The senior engineer's most powerful tool: saying 'it depends'",
  'explain-job': 'Explaining my job to my parents: I tell the computer what to do, and it tells me I’m absolutely right',
  'standup': 'A standup meeting where every update is "still blocked on the standup"',
  'duck-fees': 'Rubber duck debugging, but the duck has started billing consulting fees',
  'regex-retires': 'The last person who understood the regex retires',
  'pivot': 'A startup pivots so many times it becomes a ceiling fan',
  'node-modules': 'A time traveler from 2006 opens a modern JavaScript project’s node_modules',
  'tabs-spaces': 'Two AIs argue tabs versus spaces all night while the humans go home',
  'cat-fix': 'A cat walks across the keyboard and fixes the production bug, and now nobody may touch the cat',
  'hn-expert': 'A Hacker News commenter explains the inventor’s own invention to the inventor',
  'microservices': 'The microservices diagram becomes self-aware and asks for a monolith',
  'k8s-todo': 'Deploying a todo app with Kubernetes, a service mesh, and three on-call rotations',
  'haiku-debt': 'An AI asked for a haiku about technical debt keeps adding footnotes',
}

const { values } = parseArgs({
  options: { only: { type: 'string' }, model: { type: 'string', default: 'opus' }, parallel: { type: 'string', default: '3' }, force: { type: 'boolean', default: false } },
})
const model = values.model === 'sonnet' ? 'sonnet' : 'opus'
const only = values.only ? new Set(values.only.split(',')) : null
const todo = Object.entries(SEED_PROMPTS).filter(([slug]) => (!only || only.has(slug)) && (values.force || !existsSync(file(slug))))
const client = claudeCodeClient()

function file(slug: string): string {
  return new URL(`../server/comics/seed/${slug}.json`, import.meta.url).pathname
}

async function one(slug: string, prompt: string): Promise<void> {
  const started = Date.now()
  let usd = 0
  const steps: string[] = []
  try {
    const outcome = await makeComic({
      prompt,
      model,
      client,
      hooks: {
        async spent(step, m, cost) {
          usd += cost
          steps.push(`${step}:${m}:$${cost.toFixed(3)}`)
        },
      },
    })
    const secs = Math.round((Date.now() - started) / 1000)
    if (outcome.kind === 'rejected') {
      console.log(`✗ ${slug} rejected at the ${outcome.stage}: ${outcome.verdict.category} — ${outcome.verdict.reason}`)
      return
    }
    writeFileSync(file(slug), `${JSON.stringify({ slug, prompt, model, rounds: outcome.rounds, warnings: outcome.warnings, usd: Math.round(usd * 1000) / 1000, spec: outcome.spec }, null, 1)}\n`)
    console.log(`✓ ${slug} "${outcome.spec.title}" ${secs}s, ${outcome.rounds} fix, ${outcome.warnings.length} warn, $${usd.toFixed(3)} (${steps.join(' ')})`)
  } catch (e) {
    console.log(`✗ ${slug} failed: ${e instanceof Error ? e.message : String(e)} (${steps.join(' ')})`)
  }
}

const parallel = Math.max(1, Number(values.parallel) || 3)
const work = [...todo]
await Promise.all(
  Array.from({ length: parallel }, async () => {
    for (let next = work.shift(); next; next = work.shift()) await one(next[0], next[1])
  }),
)
console.log(`done: ${todo.length} prompt(s)`)
