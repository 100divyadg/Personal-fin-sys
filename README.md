# Batua, a personal finance app

Open `index.html` in a browser. There is nothing to install or build. Opened this way it saves in that browser only, and "Ask Claude" is off. The version published in Claude saves to a private per-person database.

| File | What it does |
|---|---|
| `js/core.js` | Dates, categories, SMS and CSV reading, budgets, bills, loans, SIP, income tax |
| `js/store.js` | Saving, loading, backup and restore |
| `js/sample.js` | The sample household |
| `js/charts.js` | Line and bar charts |
| `js/views.js` | The screens |
| `js/sheets.js` | The forms, including message import |
| `js/app.js` | Navigation, clicks, undo, Ask Claude |

Tests: `node --test test/core.test.js` for the maths and message reading. `node test/e2e.js` drives the page in Chromium and needs Playwright.

Each April, check the tax slabs (`NEW`, `OLD` and `taxOn` in `js/core.js`). They are for tax year 2026-27.

## License

MIT, see `LICENSE`. No third-party code is included. The Anek Latin font loads from Google Fonts and has its own license.
