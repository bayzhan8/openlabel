import { expect, test } from '@playwright/test'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'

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

test('activates a new release on foreground and reloads only on request', async ({ page, baseURL }) => {
  const upstream = new URL(baseURL!)
  let release = 'a'
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url!, upstream)
      const response = await fetch(url)
      res.writeHead(response.status, { 'content-type': response.headers.get('content-type') ?? '', 'cache-control': 'no-cache' })
      if (url.pathname.endsWith('/sw.js')) {
        res.end((await response.text()).replace(/(url:"index\.html",revision:")[^"]+/, `$1release-${release}`))
      } else if (url.pathname === upstream.pathname || url.pathname === upstream.pathname + 'index.html') {
        res.end((await response.text()).replace('<html lang="en">', `<html lang="en" data-release="${release}">`))
      } else {
        res.end(Buffer.from(await response.arrayBuffer()))
      }
    } catch {
      res.end()
    }
  })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  try {
    await page.goto(`http://127.0.0.1:${(server.address() as AddressInfo).port}${upstream.pathname}`)
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
    await expect(page.getByText('New version')).toHaveCount(0)
    await page.getByLabel('Enter barcode').fill('3017620422003')
    release = 'b'
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await expect(page.getByText('New version')).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('data-release', 'a')
    await expect(page.getByLabel('Enter barcode')).toHaveValue('3017620422003')
    await page.getByRole('button', { name: 'Reload', exact: true }).click()
    await expect(page.locator('html')).toHaveAttribute('data-release', 'b')
    await expect(page.getByText('New version')).toHaveCount(0)
  } finally {
    server.closeAllConnections()
    await new Promise<void>(resolve => server.close(() => resolve()))
  }
})
