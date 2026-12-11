# OpenLabel

OpenLabel is a free, open-source food scanner PWA with transparent scoring that runs in your browser—no account or app backend required.

**[Live App](https://bayzhan8.github.io/openlabel/)** · **[Live Compare Demo](https://bayzhan8.github.io/openlabel/?compare=3017620422003,3068320055008)** · **[Spec](SPEC.md)** · **[Data Attribution](DATA_ATTRIBUTION.md)** · **[MIT License](LICENSE)**

![OpenLabel — Scan, Score, Compare](docs/screenshots/hero-trio.png)

<sub>Nutella product photo: [Ferrero France Commerciale via Open Food Facts](https://world.openfoodfacts.org/product/3017620422003), resized in the preview; [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).</sub>

## Highlights

- Scan a barcode with your camera or a photo, type it in, or read a missing label with on-device OCR.
- Look up products across Open Food Facts, USDA FoodData Central, and Open Products Facts.
- Compare foods across five scoring goals, with citations for 261 E-number additives.
- Check ingredient and allergen flags against the package; they are not safety verdicts.
- See unscored notes on packaging, category-level contaminants, and hyperpalatability.
- Reopen saved and cached products offline; new lookups and search need a connection.

## Scoring

Default weights: **50% Nutrition (Nutri-Score 2023) · 20% Processing (NOVA) · 20% Additives · 10% Organic**.

Nutri-Score D/E, high-risk additives, or detected processed meat cap the score at **49/100**. Choose General health, Weight loss, Muscle gain, Blood sugar, or Heart health to see how nutrition priorities change the score.

Scores compare foods; they do not predict health outcomes. See the [scoring spec](SPEC.md#openlabel-score) for formulas, sources, and how the app handles missing data.

## Install on iPhone

1. Open [OpenLabel](https://bayzhan8.github.io/openlabel/) in Safari.
2. Tap **Share → Add to Home Screen → Add**.

## Development

Use Node.js 22.12 or newer.

```sh
npm ci
npm run dev
npm test
npm run build
npm run test:e2e
```

Run `npx playwright install chromium webkit` before the first browser test. Playwright tests the built PWA, so build before running it.

To self-host, publish `dist/` over HTTPS. For a subpath, set `VITE_BASE_PATH` with a trailing slash at build time.

See [Contributing](CONTRIBUTING.md) for the test workflow or [Security](SECURITY.md) to report a vulnerability privately.

## Data & License

OpenLabel code is [MIT licensed](LICENSE). Third-party product data and images have separate terms; see [Data Attribution](DATA_ATTRIBUTION.md).

Camera frames and label photos stay on-device. Lookup providers receive the queries sent to them.
