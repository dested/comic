import { adminRouter } from './comics/admin'
import { comicsRouter } from './comics/router'
import { router } from './trpc'

export const appRouter = router({
  comics: comicsRouter,
  admin: adminRouter,
})

export type AppRouter = typeof appRouter
