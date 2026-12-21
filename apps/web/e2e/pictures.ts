import type { Page } from '@playwright/test'
import { expect } from './flow'

/**
 * Waits until every picture on screen has drawn. Thumbnails come from the image worker (server/comics/image-pool.ts) and,
 * on a cold server, can land after the rest of the page has settled, so a screenshot taken earlier shows empty cards.
 */
export async function picturesOnScreen(page: Page): Promise<void> {
  await expect
    .poll(
      () =>
        page.locator('img').evaluateAll((imgs) =>
          imgs.every((el) => {
            if (!(el instanceof HTMLImageElement)) return true
            const r = el.getBoundingClientRect()
            const onScreen = r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth
            return !onScreen || (el.complete && el.naturalWidth > 0)
          }),
        ),
      { timeout: 30_000, message: 'every picture on screen has loaded' },
    )
    .toBe(true)
}
