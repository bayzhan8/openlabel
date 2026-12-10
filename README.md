# OpenLabel

OpenLabel reads food barcodes and shows nutrition, ingredients, additive citations, and the sources of the data. Use the camera, choose a photo, or type the number. You can also search by product name. If a label is missing, add or complete it on your device. No account is required.

[Open OpenLabel in Safari or another browser](https://bayzhan8.github.io/openlabel/).

## How the score works

OpenLabel scores food from 0 to 100. The default weights are 50% nutrition, 20% processing, 20% additives, and 10% organic certification. Processing uses reported NOVA or a labeled estimate; if processing is unknown its weight is redistributed. Choose General health, Weight loss, Muscle gain, Blood sugar, or Heart health in Settings or Product Detail. The goal changes how nutrition is weighted, including in Compare and Better Alternatives. Nutri-Score D or E, high-concern additives, and detected processed meat still cap the score at 49. Missing required nutrition means no final score. **Why this score** distinguishes trial evidence, observational research, and expert classifications. The score is a comparison tool, not advice or a prediction about your health. See [SPEC.md](SPEC.md) for the formulas and sources.

Ingredient alerts are a prompt to check the package, not an allergy safety check. Product Detail lists tagged allergens even when no preferences are set and flags ingredient text that does not mention a tag. Additive entries link to their Open Food Facts taxonomy pages and, for major additives, specific scientific or regulatory reviews. A score is not medical advice.

**Exposure Notes** shows reported packaging materials, cited category guidance for selected contaminants, and whether a solid food matches a published research definition of hyperpalatability. None affects the score or measures contamination or addiction. Settings can hide the panel.

## Compare and share

Choose **Compare** on a product, a suggested alternative, or a History entry. Use a barcode, recent history, or search to fill either slot. Aisle Compare shows scores, nutrients, additives, and ingredient evidence side by side. Better alternatives start in the most specific available Open Food Facts category and must score higher under your current settings.

Use **Copy link** on Product Detail or Aisle Compare to share the barcode or pair of barcodes. Links don't include your saved records or settings. Results can differ depending on the recipient's preferences, local data, or database availability.

## Read a label photo

If a barcode lookup has no record or lacks required nutrition data, select **Scan label photo (OCR)** on the local product form. Use a sharp photo of the nutrition panel and ingredients. OpenLabel reads English labels on your device, can convert per-serving nutrition to per 100 g or mL when a metric serving size is printed, and shows the raw text for review. Check the numbers and adjust them before saving. If nothing is readable, enter the details manually.

The OCR engine and language data load on demand from the OpenLabel site; the first use needs a connection. The app does not upload the photo or raw text. Only the fields you save are stored.

## Where the data comes from

Barcodes are looked up in local records and the seven-day cache first, then in Open Food Facts, USDA FoodData Central, Open Products Facts, and optionally UPCitemdb Trial. Later exact barcode matches fill missing fields. If no record is available and a provider fails, the app names the provider and offers **Retry lookup** instead of reporting a definitive miss. You can add a local record in either case. Search uses Open Food Facts and USDA in parallel. See [DATA_ATTRIBUTION.md](DATA_ATTRIBUTION.md) for database licenses and image terms.

USDA accepts the default demo key, which has low rate limits, or a free key from [api.data.gov](https://api.data.gov/signup/). UPCitemdb only allows its own website to call its trial endpoint from a browser, so OpenLabel skips it by default. To enable it, set **UPCitemdb proxy URL** in Settings to a trusted HTTPS endpoint. The app adds an `upc` query parameter; the proxy must forward the lookup to `https://api.upcitemdb.com/prod/trial/lookup` and return the UPCitemdb JSON and HTTP status with CORS headers allowing your OpenLabel origin. Leave the field blank to disable it. OpenLabel does not provide or require a proxy.

Providers and configured proxies can see the queries they receive and the requesting IP address. Camera frames and photos are decoded on-device. Custom records, history, bookmarks, and settings stay in this browser; clearing its site data removes them.

## Install on iPhone

1. Open [OpenLabel](https://bayzhan8.github.io/openlabel/) in Safari. You can use it directly without installing anything.
2. Open the Share menu, choose **Add to Home Screen**, leave **Open as Web App** on if offered, then choose **Add**.
3. Open OpenLabel from the home screen. Allow camera access when prompted, or use a photo or manual entry.

Once loaded and installed, the app shell and saved local or cached products can open offline. New lookups and search need a connection. Export scan history from Settings if you need a copy.

## Develop and test

Use Node.js 22.12 or newer.

```sh
npm ci
npm run dev
npm run typecheck
npm run lint
npx vitest run --coverage
npm run build
npx playwright install chromium webkit
npm run test:e2e
```

The camera requires localhost or HTTPS. Vitest runs scoring, database, storage, and React component tests. Playwright tests the built PWA in Chromium and WebKit using mocked product providers. On a Linux CI runner without browser dependencies, use `npx playwright install --with-deps chromium webkit`.

## Deploy as a static site

Run `npm run build` and publish `dist/`. No database or functions are needed. The default base is `/`. For a subpath, set `VITE_BASE_PATH` to that path with a trailing slash at build time.

- **Vercel:** Import the repository, choose Vite, and use `npm run build` with output directory `dist`.
- **Cloudflare Pages:** Connect the repository, set the build command to `npm run build`, and set the output directory to `dist`.
- **GitHub Pages:** In **Settings → Pages**, choose GitHub Actions. The included [workflow](.github/workflows/deploy-pages.yml) builds for `/openlabel/` and deploys on pushes to `main`.

These hosts offer free static hosting tiers subject to their terms. Use HTTPS so the camera and offline service worker work.

OpenLabel's code is [MIT licensed](LICENSE). It is independent of Yuka and the official Nutri-Score program. Third-party data has separate terms.

See [CONTRIBUTING.md](CONTRIBUTING.md) to contribute or [SECURITY.md](SECURITY.md) to report a security issue privately.
