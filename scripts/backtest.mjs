// Walk-forward test: at each past month, forecast using only what was known then.
import fs from 'node:fs';
import * as m from '../public/models.js';
const H = JSON.parse(fs.readFileSync(new URL('../public/data/history.json', import.meta.url)));
const p = H.btc.close, start = m.utc(H.btc.start), F = m.featureTable(p);
const from = Math.round((m.utc('2016-07-09') - start) / m.DAY), out = [];
for (const h of [30, 90, 180, 365]) {
  const row = { h, n: 0, models: {} };
  for (const [name, f] of Object.entries(m.CONTENDERS)) {
    const errs = []; let n = 0, hit = 0, err = 0, in80 = 0, in50 = 0, brier = 0, up = 0;
    for (let i = from; i + h < p.length; i += 30) {
      const mu = f(p, F, i, h, start), s = m.coneVol(p, i) * Math.sqrt(h / 365), y = Math.log(p[i + h] / p[i]);
      n++; errs.push(Math.abs(y - mu) / s); hit += (mu >= 0) === (y > 0); err += Math.abs(y - mu); in80 += Math.abs(y - mu) < 1.2816 * s; in50 += Math.abs(y - mu) < .6745 * s;
      brier += (m.normCdf(mu / s) - (y > 0)) ** 2; up += y > 0;
    }
    row.n = n; row.up = up / n;
    row.models[name] = { hit: hit / n, mae: err / n, in80: in80 / n, in50: in50 / n, brier: brier / n, k80: m.quantile(errs, .8), k50: m.quantile(errs, .5) };
  }
  out.push(row);
}
fs.writeFileSync(new URL('../public/data/backtest.json', import.meta.url), JSON.stringify({ from: '2016-07-09', to: m.iso(start + (p.length - 1) * m.DAY), rows: out }));
for (const r of out) { console.log(r.h, 'n', r.n, 'up', r.up.toFixed(2)); console.table(r.models); }
