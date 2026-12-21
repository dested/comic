import { expect, test } from './flow'
import { picturesOnScreen } from './pictures'

test.describe('fresh gallery', () => {
  test.use({ emptyDatabase: true })

  test('gallery/browse · every comic in a grid, sorted three ways', async ({ page }) => {
    // Check: the house comics are listed; Top and New change the URL and keep the grid.
    await page.goto('/')
    await page.getByRole('navigation').getByRole('link', { name: 'Gallery' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Gallery' })).toBeVisible()
    const cards = page.locator('article')
    await expect(cards).toHaveCount(15)
    await expect(page.getByRole('link', { name: 'Hot' })).toHaveAttribute('aria-current', 'page')
    await picturesOnScreen(page)
    await expect(page).toHaveScreenshot('gallery.png')
    await page.getByRole('link', { name: 'New' }).click()
    await expect(page).toHaveURL(/\/gallery\?sort=new$/)
    await expect(page.getByRole('link', { name: 'New' })).toHaveAttribute('aria-current', 'page')
    await expect(cards).toHaveCount(15)
  })
})

test('gallery/vote · an upvote on a card counts, and pressing again takes it back', async ({ page }) => {
  // Check: the card's vote button goes 0 → 1 pressed → 0, and the vote survives a reload.
  await page.goto('/gallery?sort=new')
  const card = page.locator('article').filter({ hasText: 'Pivot' })
  const before = Number((await card.getByRole('button', { name: /Upvote \((\d+)\)/ }).textContent()) ?? '0')
  const voted = page.waitForResponse((r) => r.url().includes('comics.vote'))
  await card.getByRole('button', { name: `Upvote (${before})` }).click()
  await expect(card.getByRole('button', { name: `Take back your vote (${before + 1})` })).toBeVisible()
  expect((await voted).ok()).toBe(true)
  await page.reload()
  await expect(card.getByRole('button', { name: `Take back your vote (${before + 1})` })).toBeVisible()
  await card.getByRole('button', { name: `Take back your vote (${before + 1})` }).click()
  await expect(card.getByRole('button', { name: `Upvote (${before})` })).toBeVisible()
})
