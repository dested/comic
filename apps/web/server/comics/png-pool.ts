// Comic PNGs, drawn in worker threads (png-worker.ts) and kept in memory. Each picture is drawn once however many
// people ask at the same moment; a visitor's request goes ahead of the boot-time warm-up, and one already queued at
// low priority moves up when a visitor asks for it.

import { availableParallelism } from 'node:os'
import { Worker } from 'node:worker_threads'
import { z } from 'zod'
import { formatError, log } from '../logger'
import type { PngJob } from './render'

type Priority = 'high' | 'low'
type Pending = { id: number; key: string; job: PngJob; done: Promise<Buffer>; resolve: (b: Buffer) => void; reject: (e: Error) => void }
type Slot = { worker: Worker | null; busy: Pending | null }

/** Leave a core for the server itself; two at most on a big machine. */
const SIZE = Math.max(1, Math.min(2, availableParallelism() - 1))
const KEEP = 400

const reply = z.union([z.object({ id: z.number(), png: z.instanceof(Uint8Array) }), z.object({ id: z.number(), error: z.string() })])

const slots: Slot[] = Array.from({ length: SIZE }, () => ({ worker: null, busy: null }))
const queues: Record<Priority, Pending[]> = { high: [], low: [] }
const inFlight = new Map<string, Pending>()
const drawn = new Map<string, Buffer>()
let nextId = 1

/** The PNG for `key`, from memory or drawn by a worker. */
export function png(key: string, job: PngJob, priority: Priority = 'high'): Promise<Buffer> {
  const hit = drawn.get(key)
  if (hit) return Promise.resolve(hit)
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
  while (drawn.size > KEEP) {
    const oldest = drawn.keys().next().value
    if (oldest === undefined) break
    drawn.delete(oldest)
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
  const worker = new Worker(new URL('./png-worker.ts', import.meta.url))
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
    settle(p, 'png' in m.data ? Buffer.from(m.data.png.buffer, m.data.png.byteOffset, m.data.png.byteLength) : new Error(m.data.error))
    dispatch()
  })
  worker.on('error', (e) => {
    log.error(`[png] worker failed: ${formatError(e)}`)
    lost(e instanceof Error ? e : new Error(String(e)))
  })
  worker.on('exit', (code) => lost(new Error(`the PNG worker exited (${code})`)))
  slot.worker = worker
  return worker
}
