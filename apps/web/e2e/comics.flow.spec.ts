import { expect, test } from './flow'

// The flow servers run with COMIC_WRITER=fake (test/env.ts): a canned comic titled "Test comic", drawn by the real
// renderer, so these flows prove the queue, the page and the image route without a model.

test('comics/make · a prompt becomes a drawn comic on its own link', async ({ page }) => {
  // Check: after Draw it, the comic's page shows its title and the drawn image.
  await page.goto('/')
  await page.getByRole('navigation').getByRole('link', { name: 'Make a comic' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Make a comic' })).toBeVisible()
  await page.getByRole('textbox', { name: 'What the comic is about' }).fill('a cat learns git')
  await page.getByRole('radio', { name: 'Sonnet 5.5' }).click()
  await page.getByRole('button', { name: 'Draw it' }).click()
  await expect(page).toHaveURL(/\/c\/[A-Za-z0-9]{8}$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Test comic' })).toBeVisible()
  const img = page.getByRole('img', { name: 'Test comic' })
  await expect.poll(() => img.evaluate((el) => (el instanceof HTMLImageElement ? el.naturalWidth : 0))).toBeGreaterThan(0)
  await expect(page.getByText('"a cat learns git" · Sonnet 5.5')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Download PNG' })).toHaveAttribute('href', /\.png\?scale=2$/)
})

test('comics/home-form · the form under the comic makes one too', async ({ page }) => {
  // Check: the home page's form lands on a drawn comic.
  await page.goto('/')
  await page.getByRole('textbox', { name: 'What the comic is about' }).fill('tabs versus spaces')
  await page.getByRole('button', { name: 'Draw it' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Test comic' })).toBeVisible()
})

test('comics/failed · a comic that could not be drawn says so and offers another go', async ({ page }) => {
  // Check: the failed screen with the reason and a way back.
  await page.goto('/make')
  await page.getByRole('textbox', { name: 'What the comic is about' }).fill('please fail')
  await page.getByRole('button', { name: 'Draw it' }).click()
  await expect(page.getByRole('heading', { level: 1, name: "That one didn't draw" })).toBeVisible()
  await expect(page.getByText('asked to fail')).toBeVisible()
  await page.getByRole('link', { name: 'Try again' }).click()
  await expect(page).toHaveURL(/\/make$/)
})

test('comics/missing · a link to no comic says so', async ({ page }) => {
  // Check: an unknown comic id shows the empty screen, not an error.
  await page.goto('/c/nothere1')
  await expect(page.getByRole('heading', { level: 1, name: 'No comic here' })).toBeVisible()
  await expect(page).toHaveScreenshot('comic-missing.png', { fullPage: true })
})
