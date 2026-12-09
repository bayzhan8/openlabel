import { expect, test } from '@playwright/test'

test('opens the food scanner and serves its install manifest', async ({ page, request }) => {
  await page.goto('./')
  await expect(page.getByRole('heading', { name: 'OpenLabel' })).toBeVisible()
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute('content', /viewport-fit=cover/)
  const touchIcon = page.locator('link[rel="apple-touch-icon"]')
  await expect(touchIcon).toHaveAttribute('sizes', '180x180')
  expect((await request.get(new URL((await touchIcon.getAttribute('href'))!, page.url()).href)).ok()).toBe(true)
  const preview = page.getByLabel('Camera preview')
  for (const attribute of ['playsinline', 'webkit-playsinline', 'muted', 'autoplay']) {
    if (attribute === 'muted') expect(await preview.evaluate((video: HTMLVideoElement) => video.muted)).toBe(true)
    else await expect(preview).toHaveAttribute(attribute, /.*/)
  }
  const manifest = await request.get('./manifest.webmanifest')
  expect(manifest.ok()).toBe(true)
  const install = await manifest.json()
  expect(install).toMatchObject({ short_name: 'OpenLabel', display: 'standalone' })
  expect(new URL(install.start_url, manifest.url()).href).toBe(page.url())
  expect(new URL(install.scope, manifest.url()).href).toBe(page.url())
  for (const icon of install.icons as { src: string }[]) {
    const url = new URL(icon.src, manifest.url())
    expect(url.href.startsWith(page.url())).toBe(true)
    expect((await request.get(url.href)).ok()).toBe(true)
  }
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
