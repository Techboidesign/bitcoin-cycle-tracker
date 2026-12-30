// Replays the buy and sell zones week by week since 2016, using only what was known on each day.
import fs from 'node:fs';
import * as m from '../public/models.js';
const read = f => JSON.parse(fs.readFileSync(new URL('../public/data/' + f, import.meta.url)));
const H = read('history.json'), fear = read('latest.json').mood.fng, p = H.btc.close, start = m.utc(H.btc.start), F = m.featureTable(p), M = H.monthly;
const FEE = .002, STEP = 7, from = Math.round((m.utc('2016-07-09') - start) / m.DAY);
const spread = (dates, values, lag) => { let j = 0, v = NaN; return p.map((_, i) => { const d = m.iso(start + (i - lag) * m.DAY); while (j < dates.length && dates[j] <= d) v = values[j++]; return v; }); };
const mvrv = spread(H.mvrv.dates, H.mvrv.values, 1), fng = spread(fear.dates, fear.values, 0), rsi = m.rsi(p); // MVRV is published a day late
const days = []; for (let i = from; i < p.length; i += STEP) days.push(i);
const reading = i => {
  const month = m.iso(start + i * m.DAY).slice(0, 7), next = M.dates.findIndex(d => d.slice(0, 7) >= month), end = (next < 0 ? M.dates.length : next) - 1; // last finished month
  return { i, ...m.zone(p, F, i, start, mvrv, m.monthlyLead(M, end)) };
};
const rows = days.map(reading);
const after = (set, h) => { const r = set.filter(x => x.i + h < p.length).map(x => p[x.i + h] / p[x.i] - 1); return { n: r.length, up: r.filter(x => x > 0).length / r.length, median: r.length ? m.quantile(r, .5) : null }; };
const runs = z => rows.filter((r, k) => r.zone === z && rows[k - 1]?.zone !== z).length;
const record = Object.fromEntries(['green', 'yellow', 'red'].map(z => { const s = rows.filter(r => r.zone === z); return [z, { weeks: s.length, periods: runs(z), h180: after(s, 180), h365: after(s, 365) }]; }));
// All in at the first green week, all out at the first red week, nothing in between.
function trade(signal, set = rows) {
  let cash = 1, coin = 0, peak = 1, worst = 0, trades = 0;
  for (const r of set) {
    const x = p[r.i], v = cash + coin * x; peak = Math.max(peak, v); worst = Math.min(worst, v / peak - 1);
    const s = signal(r);
    if (s > 0 && cash) { coin = cash * (1 - FEE) / x; cash = 0; trades++; } else if (s < 0 && coin) { cash = coin * x * (1 - FEE); coin = 0; trades++; }
  }
  return { times: cash + coin * p[set.at(-1).i], worst, trades };
}
const cut = (g, r) => x => x.score >= g ? 1 : x.score <= r ? -1 : 0;
// The same trading with slightly different limits and weekdays: how much of the result is luck?
const variants = [0, 2, 4].flatMap(shift => { const set = shift ? days.map(i => i + shift).filter(i => i < p.length).map(reading) : rows; return [[55, 45], [60, 40], [65, 35]].map(([g, r]) => trade(cut(g, r), set).times); });
// How far the price still fell in the six months after each move into green.
const dips = rows.filter((r, k) => k && r.zone === 'green' && rows[k - 1].zone !== 'green' && r.i + 180 < p.length).map(r => ({ date: m.iso(start + r.i * m.DAY), dip: Math.min(0, ...p.slice(r.i, r.i + 181).map(x => x / p[r.i] - 1)) }));
const buyFear = rows.filter(r => (m.rank4y(fng, r.i) + m.rank4y(rsi, r.i)) / 2 < .4); // from 2019, once the index has a year of history
const fearFrom = rows.filter(r => Number.isFinite(m.rank4y(fng, r.i)));
const out = {
  from: m.iso(start + from * m.DAY), to: m.iso(start + rows.at(-1).i * m.DAY), step: STEP, scores: rows.map(r => +r.score.toFixed(1)), record, all: { h180: after(rows, 180), h365: after(rows, 365) },
  zones: trade(cut(m.ZONE.green, m.ZONE.red)), variants: [Math.min(...variants), Math.max(...variants)], dips, hold: trade(() => 1), fee: FEE, fear: { buy: after(buyFear, 180), any: after(fearFrom, 180) },
};
console.log('variants', variants.map(Math.round));
fs.writeFileSync(new URL('../public/data/zones.json', import.meta.url), JSON.stringify(out));
const { scores, ...rest } = out; console.log(JSON.stringify(rest, null, 1), 'latest', rows.at(-1));
