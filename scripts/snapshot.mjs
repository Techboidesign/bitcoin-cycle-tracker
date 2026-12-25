// Refresh the stored snapshot from the live services: npm run snapshot
import fs from 'node:fs';
import * as s from '../lib/sources.mjs';
import { utc, iso, DAY } from '../public/models.js';
const dir = new URL('../public/data/', import.meta.url), H = JSON.parse(fs.readFileSync(new URL('history.json', dir)));
const start = utc(H.btc.start), c = H.btc.close, last = iso(start + (c.length - 1) * DAY);
const [markets, chain, mood, btc] = await Promise.all([s.markets(), s.chain(), s.mood(), s.btc(last)]);
const bad = Object.entries({ markets, chain, mood, btc }).flatMap(([k, v]) => Object.entries(v.errors).map(e => `${k}.${e[0]}: ${e[1]}`));
if (bad.length) { console.error('Snapshot not saved. ' + bad.join('; ')); process.exit(1); }
btc.daily.dates.forEach((d, k) => { const j = Math.round((utc(d) - start) / DAY); if (j <= c.length) c[j] = +btc.daily.values[k].toPrecision(6); });
chain.mvrv.dates.forEach((d, k) => { if (d > H.mvrv.dates.at(-1)) { H.mvrv.dates.push(d); H.mvrv.values.push(chain.mvrv.values[k]); } });
delete H.snapshot;
fs.writeFileSync(new URL('history.json', dir), JSON.stringify(H));
fs.writeFileSync(new URL('latest.json', dir), JSON.stringify({ asOf: btc.asOf, markets, chain, mood }));
console.log('Saved', btc.asOf, 'last close', c.at(-1));
