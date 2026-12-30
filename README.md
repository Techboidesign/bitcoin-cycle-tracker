# Bitcoin cycle tracker

Plain JavaScript, no dependencies, Node 18 or newer.

- Run it live on a Mac: double-click `Start tracker.command`, or run `npm start` and open http://localhost:4321
- `npm test` checks the models and live-data parsing. `npm run backtest` replays the models and the buy and sell zones on past dates; run it after `npm run snapshot`.
- `public/` is the page, `lib/sources.mjs` the live data, `netlify/functions/api.mjs` the same data on Netlify.
- `npm run snapshot` refreshes the stored data; without the `/api` endpoints the page shows that dated snapshot.

Netlify: publish as is, `netlify.toml` is set and no keys are needed. The site is public with search engines asked not to list it.

Congress trades: `npm run congress` reads new House and Senate reports (needs `pdftotext` and `unzip`) and rewrites `public/data/congress.json`. `.github/workflows/congress.yml` runs it every day and puts the result on the `congress-data` branch, which the page reads, so no Netlify deploy is used. The Senate site's terms forbid commercial use of the reports.
