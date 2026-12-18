import type { Locator } from '@playwright/test'
import { expect, test } from './flow'

// The flow servers run with COMIC_WRITER=fake (test/env.ts): the prompt check, the comic and the review are canned
// ("reject" is refused, "fail" fails), the renderer is real.

const loaded = (img: Locator) => expect.poll(() => img.evaluate((el) => (el instanceof HTMLImageElement ? el.naturalWidth : 0))).toBeGreaterThan(0)

test('comics/make · a prompt from the landing becomes a drawn comic on its own link, and takes a vote', async ({ page }) => {
  // Check: after Draw it, the comic's page shows its title, the drawn image, the prompt, and an upvote that counts.
  await page.goto('/')
  await page.getByRole('textbox', { name: 'What the comic is about' }).fill('a cat learns git')
  await page.getByRole('radio', { name: 'Sonnet 5.5' }).click()
  await page.getByRole('button', { name: 'Draw it' }).click()
  await expect(page).toHaveURL(/\/c\/[A-Za-z0-9]{8}$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Test comic' })).toBeVisible()
  await loaded(page.getByRole('img', { name: 'Test comic' }))
  await expect(page.getByText('“a cat learns git” · Sonnet 5.5')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Download' })).toHaveAttribute('href', /\.png\?scale=2$/)
  const voted = page.waitForResponse((r) => r.url().includes('comics.vote'))
  await page.getByRole('button', { name: 'Upvote (0)' }).click()
  await expect(page.getByRole('button', { name: 'Take back your vote (1)' })).toHaveAttribute('aria-pressed', 'true')
  expect((await voted).ok()).toBe(true)
  await page.reload()
  await expect(page.getByRole('button', { name: 'Take back your vote (1)' })).toBeVisible()
})

test('comics/rejected · a prompt the check refuses says why, and nothing is drawn', async ({ page }) => {
  // Check: the refusal screen with the checker's reason.
  await page.goto('/')
  await page.getByRole('textbox', { name: 'What the comic is about' }).fill('please reject this ad')
  await page.getByRole('button', { name: 'Draw it' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'We won’t draw that one' })).toBeVisible()
  await expect(page.getByText('That one looks like an ad.')).toBeVisible()
  await page.getByRole('link', { name: 'Try another idea' }).click()
  await expect(page).toHaveURL(/\/$/)
})

test('comics/failed · a comic that could not be drawn says so and offers another go', async ({ page }) => {
  // Check: the failed screen, with the prompt but none of the error's internals.
  await page.goto('/')
  await page.getByRole('textbox', { name: 'What the comic is about' }).fill('please fail')
  await page.getByRole('button', { name: 'Draw it' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'That one didn’t draw' })).toBeVisible()
  await expect(page.getByText('asked to fail')).toHaveCount(0)
  await page.getByRole('link', { name: 'Try again' }).click()
  await expect(page).toHaveURL(/\/$/)
})

test('comics/link-error · a prompt with a link is refused before anything is sent', async ({ page, problems }) => {
  // Check: the form shows the server's message and stays on the page.
  problems.allow('console', /status of 400 \(Bad Request\)/)
  await page.goto('/')
  await page.getByRole('textbox', { name: 'What the comic is about' }).fill('buy now at cheap-pills.com')
  await page.getByRole('button', { name: 'Draw it' }).click()
  await expect(page.getByRole('alert')).toHaveText('Links aren’t allowed in prompts.')
  await expect(page).toHaveURL(/\/$/)
})

test('comics/missing · a link to no comic says so', async ({ page }) => {
  // Check: an unknown comic id shows the empty screen, not an error.
  await page.goto('/c/nothere1')
  await expect(page.getByRole('heading', { level: 1, name: 'No comic here' })).toBeVisible()
  await expect(page).toHaveScreenshot('comic-missing.png', { fullPage: true })
})

test('comics/ceiling · Ceiling reads at /c/ceiling, credited to Sal', async ({ page }) => {
  // Check: the long comic loads with its hover text and byline, and has no report link.
  await page.goto('/c/ceiling')
  await expect(page.getByRole('heading', { level: 1, name: 'Ceiling' })).toBeVisible()
  const img = page.getByRole('img', { name: 'Ceiling' })
  await loaded(img)
  await expect(img).toHaveAttribute('title', /TypeScript/)
  await expect(page.getByText('By Sal, with Claude')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Report' })).toHaveCount(0)
})

test('comics/preview · a comic link unfurls as that comic', async ({ request }) => {
  // Check: /c/<id> carries its own title and an absolute card image; the card is a 1200×630 PNG.
  const html = await (await request.get('/c/it-depends')).text()
  expect(html).toContain('<title>It Depends · Ceiling</title>')
  const image = /<meta property="og:image" content="([^"]+)"/.exec(html)?.[1] ?? ''
  expect(image).toMatch(/^http:\/\/.+\/c\/it-depends\/card\.png$/)
  const card = await request.get(new URL(image).pathname)
  expect(card.headers()['content-type']).toBe('image/png')
  const bytes = await card.body()
  expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([1200, 630])
})
