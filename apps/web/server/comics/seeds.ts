// House comics: Ceiling, and the starter comics Opus wrote through the site's own pipeline (scripts/seed-comics.ts
// writes server/comics/seed/*.json). Loaded at boot: new ones are added, existing ones get their latest spec, and
// votes are never touched.

import ceiling from '@app/comic/story/ceiling'
import { comicSchema, type Comic } from '@app/comic'
import { readdirSync, readFileSync } from 'node:fs'
import { z } from 'zod'
import { log } from '../logger'
import { prisma } from '../prisma'

const seedFile = z.object({ slug: z.string().regex(/^[a-z0-9-]+$/), prompt: z.string(), model: z.enum(['opus', 'sonnet']), spec: comicSchema })

export type HouseComic = { id: string; prompt: string; model: string; spec: Comic; featured: boolean; createdAt: Date }

export const CEILING_PROMPT = 'Twenty years of writing code, then the year the ceiling disappeared. Sal’s own story, written with Claude.'

export function houseComics(dir = new URL('./seed/', import.meta.url)): HouseComic[] {
  // Seeds are older than anything a visitor makes, oldest first, so "new" opens on real comics.
  const base = Date.UTC(2026, 11, 16)
  const files = readdirSync(dir).filter((f) => f.endsWith('.json')).sort()
  const seeds = files.map((f, i): HouseComic => {
    const s = seedFile.parse(JSON.parse(readFileSync(new URL(f, dir), 'utf8')))
    return { id: s.slug, prompt: s.prompt, model: s.model, spec: s.spec, featured: false, createdAt: new Date(base + i * 60_000) }
  })
  return [{ id: 'ceiling', prompt: CEILING_PROMPT, model: 'opus', spec: ceiling, featured: true, createdAt: new Date(base - 3_600_000) }, ...seeds]
}

export async function loadHouseComics(): Promise<void> {
  const all = houseComics()
  for (const c of all) {
    const spec = comicSchema.parse(c.spec)
    const data = { prompt: c.prompt, model: c.model, title: spec.title, spec: c.spec, status: 'done', source: 'house' }
    await prisma.comic.upsert({
      where: { id: c.id },
      create: { id: c.id, ...data, visible: true, featured: c.featured, createdAt: c.createdAt },
      update: data,
    })
  }
  log.info(`[comic] ${all.length} house comics loaded`)
}
