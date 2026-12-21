import { expect, test } from './flow'
import { picturesOnScreen } from './pictures'

test.describe('fresh site', () => {
  // An empty database holds only the house comics, so what's hot and what's left in the fund are the same every run.
  test.use({ emptyDatabase: true })

  test('shell/home · the landing takes a prompt, says it is public, and shows the fund and hot comics', async ({ page }) => {
    // Check: the prompt box, the public notice, the full fund, and four hot comics with pictures.
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1, name: 'Type an idea, get a comic' })).toBeVisible()
    await expect(page.getByRole('textbox', { name: 'What the comic is about' })).toBeVisible()
    await expect(page.getByText('Everything here is public.')).toBeVisible()
    await expect(page.getByTestId('fund')).toContainText('$50.00 of $50.00 left')
    const cards = page.locator('article').filter({ has: page.getByRole('button', { name: /Upvote/ }) })
    await expect(cards).toHaveCount(4)
    const first = cards.first().locator('img')
    await expect.poll(() => first.evaluate((el) => (el instanceof HTMLImageElement ? el.naturalWidth : 0))).toBe(740)
    await picturesOnScreen(page)
    await expect(page).toHaveScreenshot('home.png')
  })

  test('shell/ideas · an idea chip fills the prompt', async ({ page }) => {
    // Check: clicking an idea puts its words in the box and enables Draw it.
    await page.goto('/')
    await expect(page.getByRole('button', { name: 'Draw it' })).toBeDisabled()
    await page.getByRole('button', { name: 'My smart fridge files a bug report against me' }).click()
    await expect(page.getByRole('textbox', { name: 'What the comic is about' })).toHaveValue('My smart fridge files a bug report against me')
    await expect(page.getByRole('button', { name: 'Draw it' })).toBeEnabled()
  })
})

test('shell/not-found · an unknown page shows the 404 screen with a 404 status', async ({ page, problems }) => {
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
