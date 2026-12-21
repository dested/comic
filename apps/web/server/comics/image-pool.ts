// Comic pictures (SVG and PNG), drawn in worker threads (image-worker.ts) and kept in memory up to a byte budget. Each
// is drawn once however many people ask at the same moment; a visitor's request goes ahead of the boot-time warm-up,
// and one already queued at low priority moves up when a visitor asks for it.

import { availableParallelism } from 'node:os'
import { Worker } from 'node:worker_threads'
import { z } from 'zod'
import { formatError, log } from '../logger'
import type { ImageJob } from './render'

type Priority = 'high' | 'low'
type Pending = { id: number; key: string; job: ImageJob; done: Promise<Buffer>; resolve: (b: Buffer) => void; reject: (e: Error) => void }
type Slot = { worker: Worker | null; busy: Pending | null }

/** Leave a core for the server itself; two at most on a big machine. */
const SIZE = Math.max(1, Math.min(2, availableParallelism() - 1))
/** What drawn pictures may hold in memory: Ceiling's SVG alone is 10 MB. */
const KEEP_BYTES = 96 * 1024 * 1024

const reply = z.union([z.object({ id: z.number(), bytes: z.instanceof(Uint8Array) }), z.object({ id: z.number(), error: z.string() })])

const slots: Slot[] = Array.from({ length: SIZE }, () => ({ worker: null, busy: null }))
const queues: Record<Priority, Pending[]> = { high: [], low: [] }
const inFlight = new Map<string, Pending>()
const drawn = new Map<string, Buffer>()
let drawnBytes = 0
let nextId = 1

/** The picture for `key`, from memory or drawn by a worker. */
export function image(key: string, job: ImageJob, priority: Priority = 'high'): Promise<Buffer> {
  const hit = drawn.get(key)
  if (hit) {
    drawn.delete(key)
    drawn.set(key, hit)
    return Promise.resolve(hit)
  }
  const pending = inFlight.get(key)
  if (pending) {
    const i = queues.low.indexOf(pending)
    if (priority === 'high' && i >= 0) {
      queues.low.splice(i, 1)
      queues.high.push(pending)
    }
    return pending.done
  }
  let resolve: (b: Buffer) => void = () => undefined
  let reject: (e: Error) => void = () => undefined
  const done = new Promise<Buffer>((res, rej) => {
    resolve = res
    reject = rej
  })
  const p: Pending = { id: nextId++, key, job, done, resolve, reject }
  inFlight.set(key, p)
  queues[priority].push(p)
  dispatch()
  return done
}

function settle(p: Pending, result: Buffer | Error): void {
  inFlight.delete(p.key)
  if (result instanceof Error) return p.reject(result)
  drawn.set(p.key, result)
  drawnBytes += result.byteLength
  while (drawnBytes > KEEP_BYTES && drawn.size > 1) {
    const oldest = drawn.entries().next().value
    if (!oldest) break
    drawn.delete(oldest[0])
    drawnBytes -= oldest[1].byteLength
  }
  p.resolve(result)
}

function dispatch(): void {
  for (const slot of slots) {
    if (slot.busy) continue
    const p = queues.high.shift() ?? queues.low.shift()
    if (!p) return
    slot.busy = p
    workerFor(slot).postMessage({ id: p.id, job: p.job })
  }
}

function workerFor(slot: Slot): Worker {
  if (slot.worker) return slot.worker
  const worker = new Worker(new URL('./image-worker.ts', import.meta.url))
  worker.unref()
  const lost = (why: Error): void => {
    if (slot.worker !== worker) return
    slot.worker = null
    const p = slot.busy
    slot.busy = null
    if (p) settle(p, why)
    dispatch()
  }
  worker.on('message', (raw: unknown) => {
    const m = reply.safeParse(raw)
    const p = slot.busy
    if (!p || !m.success || m.data.id !== p.id) return
    slot.busy = null
    settle(p, 'bytes' in m.data ? Buffer.from(m.data.bytes.buffer, m.data.bytes.byteOffset, m.data.bytes.byteLength) : new Error(m.data.error))
    dispatch()
  })
  worker.on('error', (e) => {
    log.error(`[image] worker failed: ${formatError(e)}`)
    lost(e instanceof Error ? e : new Error(String(e)))
  })
  worker.on('exit', (code) => lost(new Error(`the image worker exited (${code})`)))
  slot.worker = worker
  return worker
}
