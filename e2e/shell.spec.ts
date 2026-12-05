import { expect, test } from '@playwright/test'

test('opens the food scanner and serves its install manifest', async ({ page, request }) => {
  await page.goto('./')
  await expect(page.getByRole('heading', { name: 'OpenLabel' })).toBeVisible()
  const manifest = await request.get('./manifest.webmanifest')
  expect(manifest.ok()).toBe(true)
  expect(await manifest.json()).toMatchObject({ short_name: 'OpenLabel', display: 'standalone' })
})

test('reopens the installed app shell offline', async ({ page, context }) => {
  await page.goto('./')
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.reload()
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'OpenLabel' })).toBeVisible()
})
