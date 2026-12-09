# Contributing

Use Node.js 22.12 or newer. Run `npm ci` and `npm run dev`. The app runs on localhost without API keys or a backend.

Keep changes focused. If you change how scoring, barcode normalization, or provider data works, update [SPEC.md](SPEC.md) and add a regression test. Cite primary sources for scoring and additive evidence. Mock provider responses in automated tests so they do not depend on availability or API keys.

Before submitting a change:

```sh
npm run typecheck
npm run lint
npx vitest run --coverage
npx playwright install chromium webkit
VITE_BASE_PATH=/openlabel/ npm run build
VITE_BASE_PATH=/openlabel/ npm run test:e2e
```

For camera or installation changes, also check Safari on an iPhone if available. Playwright's WebKit project does not replace testing the OS permission prompt or Home Screen install.

Include reproduction steps and expected behavior in bug reports. Do not post secrets, browsing history, or personal data. Report security issues privately as described in [SECURITY.md](SECURITY.md).
