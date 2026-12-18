import project from '../../../project.json' with { type: 'json' }
import { expect, test } from './flow'

test('shell/home · the home page is the comic, drawn, with its hover text', async ({ page }) => {
  // Check: the comic's title heads the page and the comic image has loaded.
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: project.displayName })).toBeVisible()
  const comic = page.locator('figure img').first()
  await expect(comic).toBeVisible()
  await expect.poll(() => comic.evaluate((el) => (el instanceof HTMLImageElement ? el.naturalWidth : 0))).toBeGreaterThan(0)
  await expect(comic).toHaveAttribute('title', /TypeScript/)
  await expect(page).toHaveScreenshot('home.png')
})

test('shell/not-found · an unknown page shows the 404 screen with a 404 status', async ({
  page,
  problems,
}) => {
  // Check: the 404 screen, served with status 404.
  // Chrome logs the document's own 404 as a failed resource load.
  problems.allow('console', /status of 404 \(Not Found\)/)
  const res = await page.goto('/this-page-does-not-exist')
  expect(res?.status()).toBe(404)
  await expect(page.getByRole('heading', { level: 1, name: '404' })).toBeVisible()
  await expect(page).toHaveScreenshot('not-found.png', { fullPage: true })
})

test('shell/not-found-asset · an asset-looking path 404s without the app', async ({ request }) => {
  // Check: a missing file answers a plain 404, never the rendered app.
  const res = await request.get('/logo-that-does-not-exist.png')
  expect(res.status()).toBe(404)
  expect(res.headers()['content-type']).toContain('text/plain')
  expect(await res.text()).toBe('Not found')
})
