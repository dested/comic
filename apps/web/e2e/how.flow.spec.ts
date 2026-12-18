import { expect, test } from './flow'

test('how/read · How it works shows every engine drawing and the real JSON', async ({ page }) => {
  // Check: the page's drawings all load, and the example's JSON opens.
  await page.goto('/')
  await page.getByRole('navigation').getByRole('link', { name: 'How it works' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'How the engine draws' })).toBeVisible()
  const demos = page.locator('img[src^="/demo/"]')
  await expect(demos).toHaveCount(14)
  for (const img of await demos.all()) {
    await img.scrollIntoViewIfNeeded()
    await expect.poll(() => img.evaluate((el) => (el instanceof HTMLImageElement ? el.naturalWidth : 0))).toBeGreaterThan(0)
  }
  await page.getByText('The JSON for that comic').click()
  await expect(page.getByText('"rows"').first()).toBeVisible()
})
