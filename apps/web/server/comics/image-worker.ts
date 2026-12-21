// A worker thread that draws comics (SVG, thumbs, link cards, full PNGs), so the server's own thread never waits on
// them: a thumbnail is about a second of resvg, and Ceiling's SVG two seconds of drawing, during which the server could
// answer nothing else. image-pool.ts starts it; one message in, one out.

import { parentPort } from 'node:worker_threads'
import { z } from 'zod'
import { imageJobSchema, runImageJob } from './render'

const request = z.object({ id: z.number().int(), job: imageJobSchema })

parentPort?.on('message', (raw: unknown) => {
  const msg = request.safeParse(raw)
  if (!msg.success) return
  try {
    // A copy with its own memory, so handing it over can't detach a pooled Buffer.
    const bytes = new Uint8Array(runImageJob(msg.data.job))
    parentPort?.postMessage({ id: msg.data.id, bytes }, [bytes.buffer])
  } catch (e) {
    parentPort?.postMessage({ id: msg.data.id, error: e instanceof Error ? e.message : String(e) })
  }
})
