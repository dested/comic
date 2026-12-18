// Link previews: a published comic's page gets its own title, description and card image, so a shared /c/<id>
// unfurls as that comic on HN, Slack and X. Every other page keeps index.html's.

import { prisma } from '../prisma'

export type Meta = { title: string; description: string; image: string }

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export async function pageMeta(path: string): Promise<Meta | null> {
  const id = /^\/c\/([A-Za-z0-9-]{4,24})\/?$/.exec(path)?.[1]
  if (!id) return null
  const row = await prisma.comic.findUnique({ where: { id }, select: { title: true, prompt: true, status: true, visible: true } })
  if (!row || row.status !== 'done' || !row.visible) return null
  return { title: `${row.title ?? 'A comic'} · Ceiling`, description: `“${row.prompt.slice(0, 180)}”, drawn by Claude and a few thousand lines of TypeScript.`, image: `/c/${id}/card.png` }
}

/** index.html with this page's preview tags, and the image made absolute (previews need a full URL). */
export function withMeta(template: string, origin: string, meta: Meta | null): string {
  let html = template
  if (meta) {
    html = html
      .replace(/<title>[^<]*<\/title>/, `<title>${esc(meta.title)}</title>`)
      .replace(/(<meta property="og:title" content=")[^"]*"/, `$1${esc(meta.title)}"`)
      .replace(/(<meta property="og:description" content=")[^"]*"/, `$1${esc(meta.description)}"`)
      .replace(/(<meta property="og:image" content=")[^"]*"/, `$1${meta.image}"`)
  }
  return html.replace(/(<meta property="og:image" content=")(\/[^"]*)"/, `$1${origin}$2"`)
}
