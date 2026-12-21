import { createExpressMiddleware } from '@trpc/server/adapters/express'
import express from 'express'
import * as fs from 'node:fs'
import * as http from 'node:http'
import * as path from 'node:path'
import { fileURLToPath } from 'node:url'
import { isAssetPath } from './server/asset-path'
import { env } from './server/env'
import { healthz } from './server/health'
import { formatError, log, requestLogger, startupBanner } from './server/logger'
import { mountComicImages, warmPictures } from './server/comics/images'
import { resumeQueue } from './server/comics/jobs'
import { pageMeta, withMeta } from './server/comics/meta'
import { loadHouseComics } from './server/comics/seeds'
import { appRouter } from './server/router'
import { createContext } from './server/trpc'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const isProd = process.env.NODE_ENV === 'production'
const PORT = env.PORT

const resolve = (p: string) => path.resolve(__dirname, p)

async function createServer() {
  const app = express()
  // Vite's HMR websocket rides on this same server (see `hmr.server` below),
  // so dev needs one port and two clones of this template can run side by side.
  const httpServer = http.createServer(app)
  app.disable('x-powered-by')
  // One proxy in front (Drydock's Caddy), which rewrites X-Forwarded-For: req.ip is the real client and can't be
  // forged. Not `true`, which would trust a client-sent header.
  app.set('trust proxy', 1)

  // One tidy log line per request (status + timing), asset noise filtered out.
  app.use(requestLogger(isProd))

  // Pings the DB and reports the deployed commit (server/health.ts).
  app.get('/healthz', healthz())

  // /c/<id>.svg|png, thumbs, cards, /demo/*.svg: comics drawn on the server (server/comics/images.ts).
  mountComicImages(app)
  // House comics are in the database before the first request (a fresh deploy's gallery is never half full).
  await loadHouseComics()
  void resumeQueue()

  app.use(
    '/api/trpc',
    createExpressMiddleware({
      router: appRouter,
      createContext,
      onError({ error, type, path: trpcPath, input }) {
        log.error(`[trpc] ${type} ${trpcPath ?? '<unknown>'} ${error.code} — ${error.message}`, {
          input,
        })
        if (error.code === 'INTERNAL_SERVER_ERROR' && error.stack) {
          console.error(error.stack)
        }
      },
    })
  )

  let vite: Awaited<ReturnType<typeof import('vite').createServer>> | undefined

  if (!isProd) {
    vite = await (
      await import('vite')
    ).createServer({
      root: __dirname,
      server: { middlewareMode: true, hmr: { server: httpServer } },
      appType: 'custom',
    })
    app.use(vite.middlewares)
  } else {
    app.use(
      (await import('compression')).default(),
      express.static(resolve('./dist/client'), {
        index: false,
        // Vite content-hashes everything under /assets — cache it forever.
        setHeaders(res, filePath) {
          if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
          }
        },
      })
    )
  }

  const indexProd = isProd ? fs.readFileSync(resolve('./dist/client/index.html'), 'utf-8') : ''

  app.use(async (req, res) => {
    // Unmatched API routes return JSON, never the HTML SPA.
    if (req.path.startsWith('/api/')) {
      res.status(404).json({ error: 'Not found' })
      return
    }
    // GET and HEAD on non-asset paths are SSR navigations; express strips the
    // body from a HEAD response, and unfurlers/uptime checks use it.
    const navigational = req.method === 'GET' || req.method === 'HEAD'
    if (!navigational || isAssetPath(req.path)) {
      res.status(404).type('txt').end('Not found')
      return
    }
    try {
      let template: string
      let render: typeof import('./src/entry-server').render

      if (!isProd && vite) {
        template = fs.readFileSync(resolve('./index.html'), 'utf-8')
        template = await vite.transformIndexHtml(req.originalUrl, template)
        render = (await vite.ssrLoadModule('/src/entry-server.tsx')).render
      } else {
        template = indexProd
        // @ts-ignore — produced by `vite build --ssr`; may not exist before first build
        render = (await import('./dist/server/entry-server.js')).render
      }

      const { html: appHtml, status, ssrState } = await render(req)

      const stateScript = `<script>window.__SSR_STATE__ = ${ssrState}</script>`
      // Link previews need an absolute image URL; the host is whatever this request came in on.
      const origin = `${req.get('x-forwarded-proto') ?? req.protocol}://${req.get('host') ?? 'localhost'}`
      const html = withMeta(template, origin, await pageMeta(req.path))
        .replace('<!--app-state-->', stateScript)
        .replace('<!--app-html-->', appHtml)

      res.status(status).set({ 'Content-Type': 'text/html' }).end(html)
    } catch (e: unknown) {
      if (e instanceof Response) {
        const location = e.headers.get('location')
        if (location) {
          res.redirect(e.status, location)
        } else {
          const body = await e.text()
          res.status(e.status).end(body)
        }
        return
      }
      if (!isProd && vite && e instanceof Error) vite.ssrFixStacktrace(e)
      log.error(`SSR render failed for ${req.method} ${req.originalUrl}`)
      console.error(formatError(e))
      res
        .status(500)
        .type('txt')
        .end(isProd ? 'Internal Server Error' : formatError(e))
    }
  })

  httpServer.listen(PORT, () => {
    startupBanner({
      port: PORT,
      isProd,
      databaseUrl: env.DATABASE_URL,
      routes: ['/', '/dashboard', '/healthz', '/api/trpc'],
    })
    warmPictures().catch((e: unknown) => log.warn(`[image] warm-up failed: ${formatError(e)}`))
  })
}

createServer().catch((e) => {
  log.error('failed to start server')
  console.error(formatError(e))
  process.exit(1)
})
