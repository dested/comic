import { comicsRouter } from './comics/router'
import { router } from './trpc'

export const appRouter = router({
  comics: comicsRouter,
})

export type AppRouter = typeof appRouter
