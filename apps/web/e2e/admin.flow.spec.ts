import { TEST_ADMIN_TOKEN } from '../test/env'
import { expect, test } from './flow'

test.describe('admin', () => {
  // Its own database: pausing the generator must never leak into another test.
  test.use({ emptyDatabase: true })

  test('admin/locked · without the token, /admin asks for it and shows nothing', async ({ page }) => {
    // Check: only the token field; no fund numbers.
    await page.goto('/admin')
    await expect(page.getByRole('heading', { level: 1, name: 'Admin' })).toBeVisible()
    await expect(page.getByLabel('Admin token')).toBeVisible()
    await expect(page.getByText('Spent')).toHaveCount(0)
  })

  test('admin/pause · the admin pauses the generator, the landing closes, and a hidden comic is taken down', async ({ page }) => {
    // Check: pausing disables Draw it on the landing; Hide takes a comic's page down.
    await page.goto('/')
    await page.getByRole('textbox', { name: 'What the comic is about' }).fill('a comic to take down')
    await page.getByRole('button', { name: 'Draw it' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Test comic' })).toBeVisible()
    const comicUrl = page.url()

    await page.goto('/admin')
    await page.getByLabel('Admin token').fill(TEST_ADMIN_TOKEN)
    await page.getByRole('button', { name: 'Unlock' }).click()
    await expect(page.getByText('Spent')).toBeVisible()
    await page.getByRole('button', { name: 'Pause the generator' }).click()
    await expect(page.getByRole('button', { name: 'Open the generator' })).toBeVisible()

    await page.goto('/')
    await expect(page.getByTestId('fund')).toContainText('The generator is paused')
    await expect(page.getByRole('textbox', { name: 'What the comic is about' })).toBeDisabled()

    await page.goto('/admin')
    await page.getByRole('button', { name: 'Open the generator' }).click()
    await expect(page.getByRole('button', { name: 'Pause the generator' })).toBeVisible()
    await page.getByRole('listitem').filter({ hasText: 'a comic to take down' }).getByRole('button', { name: 'Hide' }).click()
    await expect(page.getByRole('listitem').filter({ hasText: 'a comic to take down' }).getByRole('button', { name: 'Hide' })).toHaveCount(0)

    await page.goto(comicUrl)
    await expect(page.getByRole('heading', { level: 1, name: 'This comic was taken down' })).toBeVisible()
  })
})
