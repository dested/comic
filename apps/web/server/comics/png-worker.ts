// A worker thread that draws comic PNGs (thumbs, link cards, full pictures), so the server's own thread never waits on
// resvg: about a second a picture, during which it could answer nothing else. png-pool.ts starts it; one message in,
// one out.

import { parentPort } from 'node:worker_threads'
import { z } from 'zod'
import { pngJobSchema, runPngJob } from './render'

const request = z.object({ id: z.number().int(), job: pngJobSchema })

parentPort?.on('message', (raw: unknown) => {
  const msg = request.safeParse(raw)
  if (!msg.success) return
  try {
    // A copy with its own memory, so handing it over can't detach a pooled Buffer.
    const png = new Uint8Array(runPngJob(msg.data.job))
    parentPort?.postMessage({ id: msg.data.id, png }, [png.buffer])
  } catch (e) {
    parentPort?.postMessage({ id: msg.data.id, error: e instanceof Error ? e.message : String(e) })
  }
})
