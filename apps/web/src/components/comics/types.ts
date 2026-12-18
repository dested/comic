import type { inferRouterOutputs } from '@trpc/server'
import type { AppRouter } from '../../../server/router'

export type Outputs = inferRouterOutputs<AppRouter>
export type ComicCardData = Outputs['comics']['list']['items'][number]
export type ComicDetail = NonNullable<Outputs['comics']['get']>
export type FundState = Outputs['comics']['fund']

export const modelName = (m: string): string => (m === 'opus' ? 'Opus 5.5' : m === 'sonnet' ? 'Sonnet 5.5' : m)

/** Bump when the thumbnail drawing changes, so browsers don't keep the old one. */
export const thumbUrl = (id: string): string => `/c/${id}/thumb.png?v=2`
