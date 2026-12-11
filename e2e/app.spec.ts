import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

const main = '3017620422003'
const fallback = '036000291452'
const missing = '2999999999991'
const evian = '3068320055008'
const alternative = '96385074'
const nutrition = {
  'energy-kj_100g': 1550, sugars_100g: 1, 'saturated-fat_100g': 1.2,
  salt_100g: 0, fiber_100g: 10, proteins_100g: 14, 'fruits-vegetables-legumes_100g': 0,
}
const facts = {
  code: main, product_name: 'Test cereal', brands: 'Example Foods', quantity: '300 g',
  ingredients_text: 'Oats, milk, Red 40.', additives_tags: ['en:e129'], allergens_tags: ['en:milk'],
  nova_group: 4, categories_tags: ['en:breakfast-cereals'], nutriments: nutrition,
  serving_size: '30 g', serving_quantity: 30,
}
const alternate = { code: alternative, product_name: 'Plain whole oats', ingredients_text: 'Whole oats', nutriments: nutrition }

test('broken product photos use category illustrations and valid photos follow products across views', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const broken = 'https://images.openfoodfacts.org/test-broken.jpg'
  const working = 'https://images.openfoodfacts.org/test-working.svg'
  await page.route(broken, route => route.fulfill({ status: 404, body: '' }))
  await page.route(working, route => route.fulfill({ path: 'public/icon.svg', contentType: 'image/svg+xml' }))
  const cereal = { ...facts, image_front_url: broken }
  await mockProviders(page, cereal)
  await page.route(/world\.openfoodfacts\.org\/api\/v2\/product\/0*3068320055008\.json/, route => route.fulfill({
    json: { status: 1, product: {
      code: evian, product_name: 'Evian 500ml', categories_tags: ['en:mineral-waters'], image_url: working,
      nutriments: { 'energy-kj_100g': 0, sugars_100g: 0, 'saturated-fat_100g': 0, salt_100g: 0, proteins_100g: 0 },
    } },
    headers: { 'access-control-allow-origin': '*' },
  }))
  const productVisual = page.locator('.product-header .product-visual')
  await scan(page, main)
  await expect(title(page, 'Test cereal')).toBeVisible()
  await expect(productVisual.locator('img')).toHaveCount(0)
  await expect(productVisual).toHaveAttribute('data-illustration', 'grain')
  await expect(productVisual.locator('svg')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Better alternatives' }).locator('[data-illustration="grain"] svg')).toBeVisible()

  await page.getByRole('button', { name: 'Back to Scan' }).click()
  await page.getByRole('button', { name: 'Evian' }).click()
  await expect(title(page, 'Evian 500ml')).toBeVisible()
  await expect(productVisual.locator('img')).toHaveAttribute('data-loaded', 'true')
  await expect(productVisual.locator('img')).toHaveAttribute('src', working)

  await tab(page, 'History')
  await page.reload()
  await expect(page.getByRole('button', { name: /^Evian 500ml/ }).locator('img')).toHaveAttribute('data-loaded', 'true')
  await expect(page.getByRole('button', { name: /^Test cereal/ }).locator('[data-illustration="grain"] svg')).toBeVisible()

  await page.goto(`./?compare=${main},${evian}`)
  const left = page.getByRole('region', { name: 'Product A', exact: true })
  const right = page.getByRole('region', { name: 'Product B', exact: true })
  await expect(left.locator('[data-illustration="grain"] svg')).toBeVisible()
  await expect(right.locator('img')).toHaveAttribute('data-loaded', 'true')
  await page.getByRole('button', { name: 'Swap' }).click()
  await expect(left.locator('img')).toHaveAttribute('data-loaded', 'true')
  await expect(right.locator('[data-illustration="grain"] svg')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)

  await tab(page, 'Search')
  await page.getByRole('searchbox', { name: 'Product name or brand' }).fill('cereal')
  await page.getByRole('button', { name: 'Search', exact: true }).last().click()
  await expect(page.getByRole('list', { name: 'Search results' }).getByRole('button', { name: /^Test cereal/ })
    .locator('[data-illustration="grain"] svg')).toBeVisible()
})

test('shows informational exposure findings, compare rows and a persistent display setting at 390 px', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const product = {
    ...facts, product_name: 'Chocolate rice cereal with crunchy toasted wholegrain flakes and unsweetened cocoa powder', ingredients_text: 'Rice, sugar, cocoa powder',
    packaging_materials_tags: ['en:plastic'],
    packagings: [{ shape: 'en:brick' }],
    nutriments: { ...nutrition, fat_100g: 12, sugars_100g: 24, carbohydrates_100g: 60 },
  }
  await mockProviders(page, product, `./?barcode=${main}`)
  const panel = page.getByRole('region', { name: 'Exposure Notes' })
  const exposureDrawer = page.getByRole('button', { name: 'Exposure & palatability' })
  await expect(exposureDrawer).toHaveAttribute('aria-expanded', 'false')
  await expect(panel).toHaveCount(0)
  await exposureDrawer.click()
  await expect(panel.getByText('Not counted in the OpenLabel score.', { exact: false })).toBeVisible()
  await expect(panel.getByText('Plastic', { exact: true })).toBeVisible()
  await expect(panel.getByText('Carton', { exact: true })).toBeVisible()
  await expect(panel.getByText('Inorganic arsenic', { exact: true })).toBeVisible()
  await expect(panel.getByText('Lead and cadmium', { exact: true })).toBeVisible()
  await expect(panel.getByText('Category-level guidance, not a test of this product.', { exact: true })).toHaveCount(2)
  await expect(panel.getByText(/Fat \+ simple sugars:.*25\.9/)).toBeVisible()
  await expect(panel.getByRole('link', { name: 'Fazzino et al. (2019)' })).toHaveAttribute('href', 'https://pubmed.ncbi.nlm.nih.gov/31689013/')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)

  await page.goto(`./?compare=${main},${alternative}`)
  const compareDrawer = page.getByRole('button', { name: 'Exposure, packaging & watch' })
  const metric = (name: string) => page.getByRole('group', { name, exact: true })
  await expect(compareDrawer).toHaveAttribute('aria-expanded', 'false')
  await expect(metric('Packaging')).toHaveCount(0)
  await compareDrawer.click()
  await expect(metric('Hyper-palatable')).toContainText(/Yes.*Unknown/)
  await expect(metric('Packaging')).toContainText(/Plastic, Carton.*Unavailable/)
  await expect(metric('Category guidance')).toContainText(/Arsenic \(rice\); Lead & cadmium \(cocoa\).*None matched/)
  const compareName = page.getByRole('button', { name: product.product_name, exact: true })
  await expect(compareName).toHaveAttribute('title', product.product_name)
  expect(await compareName.locator('span').evaluate(node => {
    const height = parseFloat(getComputedStyle(node).lineHeight)
    return node.clientHeight <= Math.ceil(height * 2) && node.scrollHeight > node.clientHeight
  })).toBe(true)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)

  await tab(page, 'Settings')
  const toggle = page.getByRole('checkbox', { name: 'Show Exposure Notes' })
  await expect(toggle).toBeChecked()
  await toggle.uncheck()
  await expect(toggle).not.toBeChecked()
  await page.reload()
  await tab(page, 'Settings')
  await expect(toggle).not.toBeChecked()
  await page.goto(`./?barcode=${main}`)
  await expect(title(page, product.product_name)).toBeVisible()
  await expect(exposureDrawer).toHaveCount(0)
  await page.goto(`./?compare=${main},${alternative}`)
  await expect(page.getByRole('region', { name: 'Product A', exact: true })).toBeVisible()
  await compareDrawer.click()
  await expect(metric('Ingredient Watch')).toBeVisible()
  for (const name of ['Hyper-palatable', 'Packaging', 'Category guidance']) {
    await expect(metric(name)).toHaveCount(0)
  }
  await tab(page, 'Settings')
  await page.getByLabel('Show Ingredient Watch').uncheck()
  await page.goBack()
  await expect(page.getByRole('region', { name: 'Head-to-head metrics' })).toBeVisible()
  await expect(compareDrawer).toHaveCount(0)
})
const usda = {
  dataType: 'Branded', gtinUpc: fallback, description: 'USDA cured pork', brandOwner: 'Test Deli', ingredients: 'Pork, sodium nitrite',
  foodNutrients: [
    { nutrientId: 1062, value: 550 }, { nutrientId: 2000, value: 2 }, { nutrientId: 1258, value: 1 },
    { nutrientId: 1093, value: 400 }, { nutrientId: 1003, value: 20 },
  ],
}
async function mockProviders(page: Page, product: typeof facts & { labels_tags?: string[] } = facts, path = './') {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.serviceWorker, 'register', {
      value: () => Promise.reject(new Error('Service worker registration disabled for mocked providers')),
    })
  })
  await page.route(/^https:\/\/(?:world\.open(?:food|products)facts\.org|api\.nal\.usda\.gov|api\.upcitemdb\.com)\//, async route => {
    const url = new URL(route.request().url())
    const fulfill = (json: unknown, status = 200) => route.fulfill({ status, json, headers: { 'access-control-allow-origin': '*' } })
    if (url.host === 'world.openfoodfacts.org') {
      if (url.pathname === '/cgi/search.pl') return fulfill({ products: [facts] })
      if (url.pathname === '/api/v2/search') return fulfill({ products: [facts, alternate] })
      const code = url.pathname.split('/').at(-1)?.replace('.json', '').replace(/^0+/, '')
      if (code === main) return fulfill({ status: 1, product })
      if (code === alternative) return fulfill({ status: 1, product: alternate })
      if (code === evian) return fulfill({ status: 1, product: { code: evian, product_name: 'Evian 500ml' } })
      return fulfill({ status: 0 }, 404)
    }
    if (url.host === 'api.nal.usda.gov') {
      const query = url.searchParams.get('query') ?? ''
      if (query === 'cereal') return fulfill({ foods: [usda,
        { ...usda, gtinUpc: '0' + main, description: 'Duplicate FROM USDA' }] })
      if (query.replace(/^0+/, '') === fallback.replace(/^0+/, '')) return fulfill({ foods: [usda] })
      return fulfill({ foods: [] })
    }
    return fulfill({}, 404)
  })
  await page.goto(path)
}

async function tab(page: Page, name: string) {
  await page.getByRole('navigation').getByRole('button', { name, exact: true }).click()
}

async function scan(page: Page, barcode: string) {
  await page.getByLabel('Enter barcode').fill(barcode)
  await page.getByRole('button', { name: 'Look up' }).click()
}

const score = (page: Page) => page.getByRole('region', { name: 'OpenLabel score' })
const title = (page: Page, name: string) => page.getByRole('heading', { name, exact: true })

async function captureClipboard(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: {
      writeText: async (href: string) => sessionStorage.setItem('clipboard', href),
    } })
  })
}

test('the Evian sample opens the Evian 500ml product', async ({ page }) => {
  await mockProviders(page)
  await page.getByRole('button', { name: 'Evian', exact: true }).click()
  await expect(title(page, 'Evian 500ml')).toBeVisible()
})

test('product deep link opens directly and Copy link copies the current URL', async ({ page }) => {
  await captureClipboard(page)
  await mockProviders(page, facts, `./?barcode=${main}`)
  await expect(title(page, 'Test cereal')).toBeVisible()
  await page.getByRole('button', { name: 'Copy link' }).click()
  await expect(page.getByRole('status')).toHaveText('Copied')
  expect(await page.evaluate(() => sessionStorage.getItem('clipboard'))).toBe(page.url())
  await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('Clipboard blocked')) })
  await page.getByRole('button', { name: 'Copy link' }).click()
  await expect(page.getByLabel('Copy this link manually')).toHaveValue(page.url())
  await page.getByRole('button', { name: 'Back to Scan' }).click()
  await expect(page.getByLabel('Enter barcode')).toBeVisible()
  expect(new URL(page.url()).search).toBe('')
})

test('alternative Compare opens both products and browser back and forward restore each screen at 390 px', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockProviders(page)
  await scan(page, main)
  await expect(page.getByRole('region', { name: 'Better alternatives' })).toContainText(/\+\d+ pts/)
  await page.getByRole('button', { name: 'Compare with Plain whole oats' }).click()
  const left = page.getByRole('region', { name: 'Product A', exact: true })
  const right = page.getByRole('region', { name: 'Product B', exact: true })
  await expect(title(page, 'Aisle Compare')).toBeVisible()
  await expect(left).toContainText('Test cereal')
  await expect(right).toContainText('Plain whole oats')
  await expect(page.getByRole('group', { name: 'Sugars' }).locator('.dual-bars > div')).toHaveCount(2)
  await expect(page.getByRole('group', { name: 'Energy' })).toContainText('370 kcal / 100 g')
  expect(new URL(page.url()).search).toBe(`?compare=${main},${alternative.padStart(14, '0')}`)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await page.goBack()
  await expect(title(page, 'Test cereal')).toBeVisible()
  expect(new URL(page.url()).search).toBe(`?barcode=${main}`)
  await page.goBack()
  await expect(page.getByLabel('Enter barcode')).toBeVisible()
  expect(new URL(page.url()).search).toBe('')
  await page.goForward()
  await expect(title(page, 'Test cereal')).toBeVisible()
  await page.goForward()
  await expect(right).toContainText('Plain whole oats')
})

test('comparison deep link allows copying, swapping, and opening an individual product', async ({ page }) => {
  await captureClipboard(page)
  await mockProviders(page, facts, `./?compare=${main},${alternative}`)
  const left = page.getByRole('region', { name: 'Product A', exact: true })
  const right = page.getByRole('region', { name: 'Product B', exact: true })
  await expect(left).toContainText('Test cereal')
  await expect(right).toContainText('Plain whole oats')
  await page.getByRole('button', { name: 'Swap' }).click()
  await expect(left).toContainText('Plain whole oats')
  expect(new URL(page.url()).search).toBe(`?compare=${alternative},${main}`)
  await page.getByRole('button', { name: 'Copy link' }).click()
  await expect(page.getByRole('status')).toHaveText('Copied')
  expect(await page.evaluate(() => sessionStorage.getItem('clipboard'))).toBe(page.url())
  await left.getByRole('button', { name: 'Plain whole oats' }).click()
  await expect(title(page, 'Plain whole oats')).toBeVisible()
  await page.getByRole('button', { name: 'Back to compare' }).click()
  await expect(left).toContainText('Plain whole oats')
})

test('compare from history supports the manual barcode picker and live search in either slot', async ({ page }) => {
  await mockProviders(page)
  await scan(page, main)
  await expect(title(page, 'Test cereal')).toBeVisible()
  await page.getByRole('button', { name: 'Compare', exact: true }).click()
  await expect(title(page, 'Pick product B')).toBeVisible()
  await tab(page, 'History')
  await page.getByRole('button', { name: 'Compare', exact: true }).click()
  const picker = page.getByRole('region', { name: 'Pick product B' })
  await picker.getByLabel('Enter barcode').fill(alternative)
  await picker.getByRole('button', { name: 'Use barcode' }).click()
  await expect(page.getByRole('region', { name: 'Product B', exact: true })).toContainText('Plain whole oats')
  await page.getByRole('button', { name: 'Change product A' }).click()
  await page.getByLabel('Product name or brand').fill('cereal')
  await page.getByRole('region', { name: 'Pick product A' }).getByRole('button', { name: 'Search', exact: true }).click()
  await page.getByRole('list', { name: 'Search results' }).getByRole('button', { name: /USDA cured pork/ }).click()
  await expect(page.getByRole('region', { name: 'Product A', exact: true })).toContainText('USDA cured pork')
})

test('Ingredient Watch reports exact text and tags separately from source labels', async ({ page }) => {
  await mockProviders(page, {
    ...facts, ingredients_text: 'Pork fat, Gelatine, Wine, Oats.', additives_tags: ['en:e120'],
    labels_tags: ['en:halal'],
  })
  await scan(page, main)
  const watch = page.getByRole('region', { name: 'Ingredient Watch' })
  await page.getByRole('button', { name: 'Ingredient watch & allergens' }).click()
  await expect(watch.locator('q')).toHaveText(['Pork fat', 'Wine', 'Gelatine'])
  await expect(watch).toContainText('Listed ingredient')
  await expect(watch).toContainText('Check source')
  await expect(watch).toContainText('Database tags: en:e120')
  await expect(watch).toContainText('Labelled by manufacturer/source: Halal-labeled')
})

test('Ingredient Watch warns when tags are available but ingredient text is missing', async ({ page }) => {
  await mockProviders(page, { ...facts, ingredients_text: '', additives_tags: ['en:e120'] })
  await scan(page, main)
  const watch = page.getByRole('region', { name: 'Ingredient Watch' })
  await page.getByRole('button', { name: 'Ingredient watch & allergens' }).click()
  await expect(watch).toContainText('Ingredient list not provided by database — cannot check for unlisted ingredients')
  await expect(watch).toContainText('Carmine (E120)')
  await expect(watch).not.toContainText('No watched')
})

test('nutrient amounts change with serving basis without changing the levels or Macro Lens', async ({ page }) => {
  await mockProviders(page, { ...facts, nutriments: { ...nutrition, sugars_100g: 16 } })
  await scan(page, main)
  const sugars = page.getByRole('row', { name: /Sugars/ })
  const macro = page.getByRole('region', { name: 'Macro Lens' })
  const energy = page.getByRole('row', { name: /Energy/ })
  const serving = page.getByRole('button', { name: 'Per serving (30 g)', exact: true })
  await expect(sugars).toContainText('16 g')
  await expect(macro).toContainText('Protein / 100 kcal')
  await expect(macro.getByText('3.78 g', { exact: true })).toHaveCSS('text-transform', 'none')
  await expect(energy).toContainText('370 kcal / 1,550 kJ')
  await expect(macro).toContainText('15.12%')
  await expect(macro).toContainText('Ultra-processed (NOVA 4)')
  await serving.click()
  await expect(serving).toHaveAttribute('aria-pressed', 'true')
  await expect(energy).toContainText('111 kcal / 465 kJ')
  await expect(sugars).toContainText('4.8 g')
  await expect(sugars).toContainText('Moderate')
  await expect(macro).toContainText('High sugar: at least 15 g per 100 g.')
  await page.getByRole('button', { name: 'Per 100 g', exact: true }).click()
  await expect(sugars).toContainText('16 g')
})

test('display settings persist on reload and apply to the next product', async ({ page }) => {
  await mockProviders(page)
  await tab(page, 'Settings')
  await page.getByLabel('Show Ingredient Watch').uncheck()
  await page.getByLabel('Show Fitness / Macro Lens').uncheck()
  await page.getByLabel('Default nutrition basis').selectOption('serving')
  await tab(page, 'Scan')
  await scan(page, main)
  await expect(page.getByRole('button', { name: 'Per serving (30 g)' })).toHaveAttribute('aria-pressed', 'true')
  await expect(title(page, 'Ingredient Watch')).toHaveCount(0)
  await expect(title(page, 'Macro Lens')).toHaveCount(0)
  await page.reload()
  await tab(page, 'Settings')
  await expect(page.getByLabel('Default nutrition basis')).toHaveValue('serving')
  await expect(page.getByLabel('Show Ingredient Watch')).not.toBeChecked()
  await expect(page.getByLabel('Show Fitness / Macro Lens')).not.toBeChecked()
  await page.getByLabel('Show Ingredient Watch').check()
  await page.getByLabel('Show Fitness / Macro Lens').check()
  await tab(page, 'Scan')
  await scan(page, main)
  await page.getByRole('button', { name: 'Ingredient watch & allergens' }).click()
  await expect(page.getByRole('region', { name: 'Ingredient Watch' })).toContainText('No watched animal-derived or alcohol ingredients detected in listed text.')
  await expect(title(page, 'Macro Lens')).toBeVisible()
})

test('manual scan shows nutrition, raw and structured additives, and better alternatives', async ({ page }) => {
  await mockProviders(page)
  await scan(page, main)
  await expect(title(page, 'Test cereal')).toBeVisible()
  await expect(page.getByText('Example Foods · 300 g')).toBeVisible()
  await expect(score(page).locator('.score-value')).toHaveText('54')
  await expect(score(page)).toContainText(' / 50')
  await expect(page.getByRole('region', { name: 'Nutrition' })).toContainText('Raw -5')
  await expect(page.getByRole('row', { name: /Sugars/ })).toContainText('1 g')
  await page.getByRole('button', { name: 'Additives', exact: true }).click()
  await page.getByText(/Allura Red AC/).click()
  await expect(page.getByText('Detected by taxonomy and ingredient text.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'EFSA', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Ingredients', exact: true }).click()
  await expect(page.locator('mark')).toHaveText('Red 40')
  await expect(title(page, 'Better alternatives')).toBeVisible()
  await page.getByRole('button', { name: 'Inspect Plain whole oats' }).click()
  await expect(title(page, 'Plain whole oats')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(title(page, 'Test cereal')).toBeVisible()
  await page.getByRole('button', { name: 'Inspect Plain whole oats' }).click()
  await page.getByRole('button', { name: 'Back to product' }).click()
  await expect(title(page, 'Test cereal')).toBeVisible()
})

test('USDA fallback supplies nutrition and uncatalogued raw ingredient alerts', async ({ page }) => {
  await mockProviders(page)
  await scan(page, fallback)
  await expect(title(page, 'USDA cured pork')).toBeVisible()
  await expect(page.getByText('USDA FDC', { exact: true })).toBeVisible()
  await expect(page.getByText(/Raw /)).toBeVisible()
  await expect(score(page)).toContainText('Score capped at 49/100 because of a high-risk additive and processed meat.')
  await page.getByRole('button', { name: 'Why this score', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Why this score' }).locator('a[href="https://publications.iarc.who.int/564"]'))
    .toHaveText('Expert classification')
  await page.getByRole('button', { name: 'Additives', exact: true }).click()
  await page.locator('summary').filter({ hasText: 'Sodium nitrite' }).click()
  await expect(page.getByText('Detected by ingredient text.')).toBeVisible()
})

test('a missing barcode can be scored locally and reopened from persistent history', async ({ page }) => {
  await mockProviders(page)
  const directUpcRequests: string[] = []
  page.context().on('request', request => {
    if (new URL(request.url()).hostname === 'api.upcitemdb.com') directUpcRequests.push(request.url())
  })
  await scan(page, missing)
  await expect(title(page, 'Product not found')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Retry lookup' })).toHaveCount(0)
  expect(directUpcRequests).toEqual([])
  const form = page.getByRole('region', { name: 'Add product locally' })
  await expect(form).toHaveCSS('border-top-color', 'rgb(223, 221, 213)')
  for (const selector of ['input[name="name"]', 'select[name="category"]', 'textarea[name="ingredients"]']) {
    await expect(form.locator(selector)).toHaveCSS('border-top-color', 'rgb(133, 131, 122)')
  }
  await page.getByLabel('Name', { exact: true }).fill('My local product')
  for (const [name, value] of [['Energy (kJ)', '300'], ['Sugars (g)', '0'], ['Saturated fat (g)', '0'], ['Salt (g)', '0'], ['Protein (g)', '6']]) {
    await page.getByLabel(name, { exact: true }).fill(value)
  }
  await page.getByLabel('Ingredients', { exact: true }).fill('Oats')
  await page.getByRole('button', { name: 'Save local product' }).click()
  await expect(title(page, 'My local product')).toBeVisible()
  await expect(score(page).locator('.score-value')).toHaveText('83')
  await expect(page.getByText('Local', { exact: true })).toBeVisible()
  await page.reload()
  await tab(page, 'History')
  await page.getByRole('button', { name: /^My local product/ }).click()
  await expect(title(page, 'My local product')).toBeVisible()
})

test('reads a synthetic label photo locally, reviews the values, and saves a scored product', async ({ page }) => {
  const ocrRequests: string[] = []
  page.on('request', request => {
    const path = new URL(request.url()).pathname
    if (/(?:tesseract|worker\.min-|eng\.traineddata\.gz|recognizeLabel-)/.test(path)) ocrRequests.push(path)
  })
  await mockProviders(page)
  await scan(page, missing)
  const form = page.getByRole('region', { name: 'Add product locally' })
  const picker = form.getByLabel('Scan label photo (OCR)')
  await expect(picker).toBeEnabled()
  expect(ocrRequests).toEqual([])
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 1200
    canvas.height = 930
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.fillStyle = '#000'
    ctx.font = '42px sans-serif'
    const lines = [
      'Nutrition Facts', 'Serving size 50 g', 'Calories 150', 'Total Fat 4 g', 'Saturated Fat 1 g',
      'Sodium 150 mg', 'Dietary Fiber 3 g', 'Total Sugars 5 g', 'Protein 5 g',
      'Ingredients: Oats, gelatin, sugar.', 'Certified Organic',
    ]
    lines.forEach((line, index) => ctx.fillText(line, 60, 88 + 72 * index))
    return canvas.toDataURL('image/png').split(',')[1]
  })
  await picker.setInputFiles({ name: 'nutrition-label.png', mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') })
  await expect(form.getByText('Review the label readings before saving.')).toBeVisible({ timeout: 20_000 })
  await expect(form.getByText('Converted per-serving amounts to per 100 g using 50 g per serving.')).toBeVisible()
  for (const [label, value] of [
    ['Energy (kJ)', '1255.2'], ['Sugars (g)', '10'], ['Saturated fat (g)', '2'],
    ['Salt (g)', '0.75'], ['Fiber (g)', '6'], ['Protein (g)', '10'],
    ['Total fat (g)', '8'], ['Serving size', '50 g'], ['Serving quantity (g)', '50'],
  ]) await expect(form.getByLabel(label, { exact: true })).toHaveValue(value)
  await expect(form.getByRole('textbox', { name: 'Ingredients', exact: true })).toHaveValue('Oats, gelatin, sugar.')
  await expect(form.getByLabel('A certified organic label is on the package')).toBeChecked()
  await form.getByText('Raw OCR text', { exact: true }).click()
  await expect(form.locator('pre')).toContainText('Nutrition Facts')
  expect(ocrRequests.some(path => /\/tesseract-[\w-]{8}\.js$/.test(path))).toBe(true)
  await form.getByLabel('Name', { exact: true }).fill('Label photo cereal')
  await form.getByLabel('Protein (g)', { exact: true }).fill('11')
  await form.getByRole('button', { name: 'Save local product' }).click()
  await expect(title(page, 'Label photo cereal')).toBeVisible()
  await expect(score(page).locator('.score-value')).toHaveText(/^\d+$/)
  await page.getByRole('button', { name: 'Ingredient watch & allergens' }).click()
  await expect(page.getByRole('region', { name: 'Ingredient Watch' })).toContainText('Gelatin (E441)')
  await expect(page.getByRole('row', { name: /Protein/ })).toContainText('11 g')
  await page.reload()
  await tab(page, 'History')
  await page.getByRole('button', { name: /^Label photo cereal/ }).click()
  await expect(title(page, 'Label photo cereal')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Per serving (50 g)' })).toBeVisible()
})

test('upstream outage offers retry above the local form and is not called a definitive miss', async ({ page }) => {
  await mockProviders(page)
  let unavailable = true
  await page.route('https://world.openfoodfacts.org/api/v2/product/**', route => unavailable
    ? route.fulfill({ status: 503, json: {}, headers: { 'access-control-allow-origin': '*' } })
    : route.fallback())
  await scan(page, missing)
  await expect(page.getByRole('alert')).toHaveText('Upstream lookup incomplete — Open Food Facts returned an error or timed out.')
  await expect(title(page, 'Product not found')).toHaveCount(0)
  await expect(title(page, 'Add product locally')).toBeVisible()
  unavailable = false
  await page.getByRole('button', { name: 'Retry lookup' }).click()
  await expect(title(page, 'Product not found')).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('a saved UPCitemdb proxy supplies fallback barcode metadata', async ({ page }) => {
  await mockProviders(page)
  await page.route('https://proxy.example/upc?**', route => {
    const url = new URL(route.request().url())
    expect(url.searchParams.get('upc')?.replace(/^0+/, '')).toBe(missing)
    return route.fulfill({ json: { items: [{ ean: missing, title: 'Proxied UPC product' }] },
      headers: { 'access-control-allow-origin': '*' } })
  })
  await tab(page, 'Settings')
  await page.getByLabel('UPCitemdb proxy URL').fill('https://proxy.example/upc')
  await page.getByRole('button', { name: 'Save UPCitemdb proxy' }).click()
  await expect(page.getByRole('status')).toHaveText('UPCitemdb proxy updated.')
  await page.reload()
  await tab(page, 'Scan')
  await scan(page, missing)
  await expect(title(page, 'Proxied UPC product')).toBeVisible()
  await expect(page.getByText('UPCitemdb', { exact: true })).toBeVisible()
})

test('search merges both databases and opens the chosen result', async ({ page }) => {
  await mockProviders(page)
  await tab(page, 'Search')
  await page.getByLabel('Product name or brand').fill('cereal')
  await page.getByRole('main').getByRole('button', { name: 'Search', exact: true }).click()
  const results = page.getByRole('list', { name: 'Search results' })
  await expect(results.getByRole('listitem')).toHaveCount(2)
  await expect(results.getByText('Duplicate FROM USDA')).toHaveCount(0)
  await results.getByRole('button', { name: /USDA cured pork/ }).click()
  await expect(title(page, 'USDA cured pork')).toBeVisible()
})

test('food alerts and normalized weights are applied and can be reset', async ({ page }) => {
  await mockProviders(page)
  await tab(page, 'Settings')
  await page.getByRole('checkbox', { name: 'Milk', exact: true }).check()
  await page.getByLabel('Additives weight').fill('0')
  await page.getByLabel('Organic weight').fill('0')
  await page.getByLabel('Processing weight').fill('0')
  await tab(page, 'Scan')
  await scan(page, main)
  await expect(page.getByRole('alert')).toContainText('Ingredient alerts: Milk')
  await expect(score(page).locator('.score-value')).toHaveText('89')
  await tab(page, 'Settings')
  await page.getByRole('button', { name: 'Reset to default 50/20/20/10' }).click()
  await tab(page, 'Scan')
  await scan(page, main)
  await expect(score(page).locator('.score-value')).toHaveText('54')
})

test('persisted goal changes the score and reasons and follows the product into Compare', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockProviders(page, facts, `./?barcode=${main}`)
  await expect(score(page).locator('.score-value')).toHaveText('54')
  const reasons = page.getByRole('region', { name: 'Why this score' })
  const why = page.getByRole('button', { name: 'Why this score', exact: true })
  await expect(why).toHaveAttribute('aria-expanded', 'false')
  await why.click()
  await expect(reasons).toContainText('Fiber improves the nutrition quality')
  const muscle = page.getByRole('button', { name: 'Muscle gain', exact: true })
  await muscle.click()
  await expect(score(page).locator('.score-value')).toHaveText('43')
  await expect(reasons).toContainText('Protein per 100 kcal limits')
  await expect(reasons.getByRole('link', { name: 'Controlled trial' })).toHaveAttribute('href', 'https://pubmed.ncbi.nlm.nih.gov/31105044/')
  await expect(reasons.getByRole('link', { name: 'Observational' })).toHaveCount(2)
  await expect(reasons.getByRole('listitem').filter({ hasText: 'Protein per 100 kcal limits' })).toContainText('OpenLabel’s own thresholds')
  await expect(reasons.getByRole('listitem').filter({ hasText: 'Protein per 100 kcal limits' }).getByRole('link', { name: 'Public health guideline' })).toBeVisible()
  await expect(reasons.getByRole('link', { name: 'Expert classification' })).toHaveCount(0)
  await page.reload()
  await expect(muscle).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('region', { name: 'Better alternatives' }).getByRole('button', { name: 'Compare with Plain whole oats' }).click()
  await expect(page.getByRole('combobox', { name: 'Scoring goal' })).toHaveValue('muscle-gain')
  await expect(page.getByText('Scoring goal: Muscle gain')).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Product A', exact: true }).locator('.compare-score strong')).toHaveText('43')
  await expect(page.getByRole('region', { name: 'Product B', exact: true }).locator('.compare-score strong')).toHaveText('73')
  await expect(page.getByRole('group', { name: 'NOVA Processing' })).toContainText('1 (estimated)')
  await page.getByLabel('Scoring goal').selectOption('general')
  await expect(page.getByRole('region', { name: 'Product A', exact: true }).locator('.compare-score strong')).toHaveText('54')
  await page.getByRole('button', { name: '← Back' }).click()
  await expect(title(page, 'Test cereal')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
})

test('bookmarks filter history and cached products open while offline', async ({ page, context }) => {
  await mockProviders(page)
  await scan(page, main)
  await expect(title(page, 'Test cereal')).toBeVisible()
  await page.getByRole('button', { name: 'Bookmark', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Remove bookmark' })).toBeVisible()
  await tab(page, 'History')
  await page.getByRole('button', { name: 'Saved', exact: true }).click()
  await expect(page.getByRole('listitem')).toHaveCount(1)
  await context.setOffline(true)
  await page.getByRole('button', { name: /^Test cereal/ }).click()
  await expect(title(page, 'Test cereal')).toBeVisible()
  await page.getByRole('button', { name: 'Remove bookmark' }).click()
  await expect(page.getByRole('button', { name: 'Bookmark', exact: true })).toBeVisible()
})

test('390px viewport has no horizontal overflow on all tabs and detail', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockProviders(page)
  const fits = () => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  for (const name of ['Scan', 'Search', 'History', 'Settings']) {
    await tab(page, name)
    await fits()
  }
  await tab(page, 'Scan')
  await scan(page, main)
  await expect(title(page, 'Test cereal')).toBeVisible()
  await fits()
})

test('camera permission denial keeps photo and manual options available', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'mediaDevices', { value: {
      getUserMedia: async () => { throw new DOMException('Denied', 'NotAllowedError') },
    } })
  })
  await mockProviders(page)
  await page.getByRole('button', { name: 'Start camera' }).click()
  await expect(page.getByRole('alert')).toContainText('Camera permission was denied')
  await expect(page.getByLabel('Decode from photo')).toBeAttached()
  await expect(page.getByLabel('Enter barcode')).toBeVisible()
})

async function mockCamera(page: Page, bits?: string) {
  await page.addInitScript(encoded => {
    let starts = 0
    let stops = 0
    Object.defineProperty(navigator, 'mediaDevices', { value: {
      getUserMedia: async (constraints: MediaStreamConstraints) => {
        const facing = (constraints.video as MediaTrackConstraints).facingMode as ConstrainDOMStringParameters
        document.documentElement.dataset.cameraStarts = String(++starts)
        document.documentElement.dataset.cameraFacing = String(facing.ideal)
        const track = Object.assign(new EventTarget(), {
          getCapabilities: () => ({}),
          stop: () => { document.documentElement.dataset.cameraStops = String(++stops) },
        })
        return { getTracks: () => [track], getVideoTracks: () => [track] }
      },
      enumerateDevices: async () => [{ kind: 'videoinput', label: '' }, { kind: 'videoinput', label: '' }],
    } })
    Object.defineProperties(HTMLVideoElement.prototype, {
      srcObject: { writable: true, value: null },
      readyState: { get: () => 2 },
      videoWidth: { get: () => 476 },
      videoHeight: { get: () => 138 },
      play: { value: async () => undefined },
    })
    Object.defineProperty(globalThis, 'BarcodeDetector', { value: class {
      static async getSupportedFormats() { return ['ean_8', 'ean_13', 'upc_a', 'upc_e', 'itf', 'code_128'] }
      async detect() {
        if (encoded) throw new DOMException('Cannot read the video frame', 'InvalidStateError')
        const rawValue = document.documentElement.dataset.scanBarcode
        return rawValue ? [
          { rawValue: '3017620422004', format: 'ean_13' },
          { rawValue, format: 'ean_13' }, { rawValue, format: 'ean_13' },
        ] : []
      }
    } })
    if (encoded) {
      const drawImage = CanvasRenderingContext2D.prototype.drawImage
      Object.defineProperty(CanvasRenderingContext2D.prototype, 'drawImage', { value: function (this: CanvasRenderingContext2D, ...args: Parameters<typeof drawImage>) {
        if (!(args[0] instanceof HTMLVideoElement)) return drawImage.apply(this, args)
        this.fillStyle = 'white'
        this.fillRect(0, 0, 476, 138)
        this.fillStyle = 'black'
        for (const [index, bit] of [...encoded].entries()) {
          if (bit === '1') this.fillRect((index + 12) * 4, 8, 4, 120)
        }
      } })
    }
  }, bits)
}

test('camera stops when hidden, flips, and scans the same and different products after Back', async ({ page }) => {
  await mockCamera(page)
  await mockProviders(page)
  const html = page.locator('html')
  const start = page.getByRole('button', { name: 'Start camera' })
  const ready = page.getByText('Camera ready. Point it at a barcode.')
  await start.click()
  await expect(ready).toBeVisible()
  await page.getByRole('button', { name: 'Flip camera' }).click()
  await expect(html).toHaveAttribute('data-camera-facing', 'user')
  await expect(html).toHaveAttribute('data-camera-stops', '1')
  await expect(ready).toBeVisible()
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    document.dispatchEvent(new Event('visibilitychange'))
    Object.defineProperty(document, 'hidden', { value: false })
  })
  await expect(start).toBeVisible()
  await expect(html).toHaveAttribute('data-camera-stops', '2')
  expect(await page.locator('video').evaluate(video => (video as HTMLVideoElement).srcObject)).toBeNull()

  for (const [index, barcode] of [main, main, evian, main].entries()) {
    await start.click()
    await expect(ready).toBeVisible()
    await html.evaluate((node, code) => { node.dataset.scanBarcode = code }, barcode)
    await expect(title(page, barcode === main ? 'Test cereal' : 'Evian 500ml')).toBeVisible()
    await expect(html).toHaveAttribute('data-camera-stops', String(index + 3))
    await html.evaluate(node => { delete node.dataset.scanBarcode })
    await page.getByRole('button', { name: 'Back to Scan' }).click()
    await expect(start).toBeVisible()
    await expect(page).not.toHaveURL(/barcode=/)
  }
  await tab(page, 'History')
  await expect(page.getByRole('button', { name: /^Test cereal/ })).toHaveCount(3)
  await expect(page.getByRole('button', { name: /^Evian 500ml/ })).toHaveCount(1)
})

test('a photo decoded by BarcodeDetector opens its product', async ({ page }) => {
  await page.addInitScript(barcode => {
    Object.defineProperty(globalThis, 'BarcodeDetector', { value: class {
      static async getSupportedFormats() { return ['ean_13'] }
      async detect() { return [{ rawValue: barcode, format: 'ean_13' }] }
    } })
  }, main)
  await mockProviders(page)
  await page.getByLabel('Decode from photo').setInputFiles('public/icon-192.png')
  await expect(title(page, 'Test cereal')).toBeVisible()
})

function ean13Fixture() {
  const left = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011']
  const invert = (data: string) => [...data].map(bit => bit === '0' ? '1' : '0').join('')
  const parity = 'LLGGGL'
  const encodedLeft = [...main.slice(1, 7)].map((digit, index) => {
    const data = left[Number(digit)]
    return parity[index] === 'L' ? data : [...invert(data)].reverse().join('')
  }).join('')
  const encodedRight = [...main.slice(7)].map(digit => invert(left[Number(digit)])).join('')
  return '101' + encodedLeft + '01010' + encodedRight + '101'
}

test('camera falls back to real ZXing decoding after native detection throws', async ({ page }) => {
  await mockCamera(page, ean13Fixture())
  await mockProviders(page)
  await page.getByRole('button', { name: 'Start camera' }).click()
  await expect(title(page, 'Test cereal')).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-camera-stops', '1')
})

test('ZXing reads a real EAN-13 image without BarcodeDetector', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(globalThis, 'BarcodeDetector', { value: undefined })
  })
  const bits = ean13Fixture()
  const bars = [...bits].map((bit, index) => bit === '1' ? `<rect x="${(index + 12) * 4}" y="8" width="4" height="120"/>` : '').join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="476" height="138"><rect width="100%" height="100%" fill="white"/>${bars}</svg>`
  await mockProviders(page)
  const picker = page.getByLabel('Decode from photo')
  const icon = 'public/icon-192.png'
  for (let attempt = 0; attempt < 2; attempt++) {
    await picker.setInputFiles(icon)
    await expect(picker).toHaveValue('')
    await expect(page.getByRole('alert')).toContainText('No readable food barcode found in this photo')
  }
  await picker.setInputFiles({ name: 'label.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(svg) })
  await expect(title(page, 'Test cereal')).toBeVisible()
})
