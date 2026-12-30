// Statistics and forecasting models. Pure functions: used by the page, the backtest and the tests.
export const DAY = 864e5;
export const GENESIS = Date.UTC(2009, 0, 3);
export const iso = t => new Date(t).toISOString().slice(0, 10);
export const utc = s => Date.parse(s + 'T00:00:00Z');
export const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
export const sd = a => { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); };
export function quantile(a, q) {
  const s = [...a].sort((x, y) => x - y), i = (s.length - 1) * q, l = Math.floor(i);
  return s[l] + (s[Math.min(l + 1, s.length - 1)] - s[l]) * (i - l);
}
export const rankPct = (a, x) => a.filter(v => v <= x).length / a.length;
export function normCdf(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp(-z * z / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - p : p;
}
export function ols(x, y) {
  const mx = mean(x), my = mean(y);
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < x.length; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2; }
  const b = sxy / sxx;
  return { a: my - b * mx, b, r: sxy / Math.sqrt(sxx * syy), n: x.length };
}

// ---------- indicators on a daily close array ----------
export function sma(p, n, i = p.length - 1) {
  if (i < n - 1) return NaN;
  let s = 0; for (let k = i - n + 1; k <= i; k++) s += p[k]; return s / n;
}
export function rsi(p, n = 14) { // Wilder smoothing; one value per day
  let g = 0, l = 0; const out = [NaN];
  for (let i = 1; i < p.length; i++) {
    const d = p[i] - p[i - 1], u = Math.max(d, 0), v = Math.max(-d, 0);
    if (i <= n) { g += u / n; l += v / n; } else { g = (g * (n - 1) + u) / n; l = (l * (n - 1) + v) / n; }
    out.push(i < n ? NaN : l === 0 ? 100 : 100 - 100 / (1 + g / l));
  }
  return out;
}
export function realisedVol(p, n = 30, i = p.length - 1) {
  const r = []; for (let k = i - n + 1; k <= i; k++) r.push(Math.log(p[k] / p[k - 1]));
  return sd(r) * Math.sqrt(365);
}

// ---------- cycles ----------
export const HALVINGS = ['2012-11-28', '2016-07-09', '2020-05-11', '2024-04-20'];
const WINDOWS = [ // search windows for daily-close extremes; the last trough stays open
  { name: '2011', top: ['2011-01-01', '2011-10-01'], low: ['2011-06-10', '2012-06-01'] },
  { name: '2013', top: ['2013-06-01', '2014-02-01'], low: ['2014-01-01', '2015-12-01'] },
  { name: '2017', top: ['2017-06-01', '2018-02-01'], low: ['2018-01-01', '2019-06-01'] },
  { name: '2021', top: ['2021-08-01', '2022-01-31'], low: ['2022-01-01', '2023-02-01'] },
  { name: '2025', top: ['2025-08-01', '2026-01-31'], low: ['2025-10-07', '2028-06-01'], open: true },
];
export function findCycles(p, start) {
  const at = s => Math.max(0, Math.min(p.length - 1, Math.round((utc(s) - start) / DAY)));
  const c = WINDOWS.map(w => {
    let hi = at(w.top[0]); for (let i = hi; i <= at(w.top[1]); i++) if (p[i] > p[hi]) hi = i;
    let lo = Math.max(at(w.low[0]), hi); for (let i = lo; i <= at(w.low[1]); i++) if (p[i] < p[lo]) lo = i;
    return { name: w.name, open: !!w.open, hi, lo, top: p[hi], low: p[lo], topDate: start + hi * DAY, lowDate: start + lo * DAY, days: lo - hi, drop: p[lo] / p[hi] - 1 };
  });
  c.forEach((x, i) => { if (i) { x.rise = x.top / c[i - 1].low; x.riseDays = x.hi - c[i - 1].lo; x.peakOnPeak = x.top / c[i - 1].top; } });
  return c;
}
// Straight-line continuation of the completed drops (2013 onward). Three points: an illustration, not a law.
export function projectDrop(cycles) {
  const d = cycles.filter(c => !c.open && c.name !== '2011').map(c => c.drop);
  const f = ols(d.map((_, i) => i), d);
  return f.a + f.b * d.length;
}
// The next record high, from three clocks (date) and two ways of fading earlier gains (price).
export function projectNextPeak(cycles, nextHalving) {
  const cur = cycles.at(-1), fade = logs => { const r = logs.slice(1).map((x, i) => x / logs[i]); return [Math.min(...r), mean(r), Math.max(...r)].map(k => Math.exp(logs.at(-1) * k)); };
  const climbs = cycles.filter(c => c.rise), days = climbs.slice(1).map(c => c.riseDays);
  const sinceHalving = cycles.slice(-3).map((c, i) => (c.topDate - utc(HALVINGS[i + 1])) / DAY);
  const highToHigh = cycles.slice(-3).map((c, i) => c.hi - cycles[i + 1].hi);
  const dates = [cur.lowDate + mean(days) * DAY, nextHalving + mean(sinceHalving) * DAY, cur.topDate + mean(highToHigh) * DAY];
  const a = fade(climbs.map(c => Math.log(c.rise))), b = fade(climbs.map(c => Math.log(c.peakOnPeak)));
  return {
    days, sinceHalving, highToHigh, dates, date: mean(dates),
    price: Math.sqrt(cur.low * a[1] * cur.top * b[1]), lo: Math.min(cur.low * a[0], cur.top * b[0]), hi: Math.max(cur.low * a[2], cur.top * b[2]),
  };
}
// The fall after that, continuing the line through every fall since 2013.
export function projectFollowingDrop(cycles) {
  const d = cycles.filter(c => c.name !== '2011').map(c => c.drop), f = ols(d.map((_, i) => i), d);
  return f.a + f.b * d.length;
}

// ---------- power law ----------
export function powerLaw(p, start, end = p.length) {
  const x = [], y = [];
  for (let i = 0; i < end; i++) { x.push(Math.log((start + i * DAY - GENESIS) / DAY)); y.push(Math.log(p[i])); }
  const f = ols(x, y);
  const resid = y.map((v, i) => v - f.a - f.b * x[i]);
  const fair = t => Math.exp(f.a + f.b * Math.log((t - GENESIS) / DAY));
  return { ...f, r2: f.r ** 2, resid, fair, bands: [0.05, 0.25, 0.5, 0.75, 0.95].map(q => quantile(resid, q)) };
}

// ---------- forecast distribution ----------
// Features known at day i. Everything uses data up to and including i.
export const FEATURES = ['Price vs 200-day average', 'Price vs 200-week average', '90-day momentum', 'Drop from record high', '30-day volatility'];
export function featureTable(p) {
  const c = new Float64Array(p.length + 1); p.forEach((v, i) => c[i + 1] = c[i] + v);
  const avg = (i, n) => (c[i + 1] - c[i + 1 - n]) / n;
  let ath = 0; const out = new Array(p.length).fill(null);
  for (let i = 0; i < p.length; i++) {
    ath = Math.max(ath, p[i]);
    if (i < 1400) continue;
    out[i] = [Math.log(p[i] / avg(i, 200)), Math.log(p[i] / avg(i, 1400)), Math.log(p[i] / p[i - 90]), Math.log(p[i] / ath), Math.log(realisedVol(p, 30, i))];
  }
  return out;
}
function solve(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < n; i++) {
    let k = i; for (let j = i + 1; j < n; j++) if (Math.abs(M[j][i]) > Math.abs(M[k][i])) k = j;
    [M[i], M[k]] = [M[k], M[i]];
    for (let j = i + 1; j < n; j++) { const f = M[j][i] / M[i][i]; for (let l = i; l <= n; l++) M[j][l] -= f * M[i][l]; }
  }
  const x = Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) { x[i] = M[i][n]; for (let j = i + 1; j < n; j++) x[i] -= M[i][j] * x[j]; x[i] /= M[i][i]; }
  return x;
}
export function ridge(X, y, lambda) {
  const k = X[0].length, mu = [], s = [];
  for (let j = 0; j < k; j++) { const c = X.map(r => r[j]); mu.push(mean(c)); s.push(sd(c) || 1); }
  const Z = X.map(r => r.map((v, j) => (v - mu[j]) / s[j])), my = mean(y);
  const A = Array.from({ length: k }, (_, a) => Array.from({ length: k }, (_, b) => Z.reduce((t, r) => t + r[a] * r[b], 0) / Z.length + (a === b ? lambda : 0)));
  const w = solve(A, Array.from({ length: k }, (_, a) => Z.reduce((t, r, i) => t + r[a] * (y[i] - my), 0) / Z.length));
  return { w, predict: x => my + x.reduce((t, v, j) => t + w[j] * (v - mu[j]) / s[j], 0) };
}
// The three contenders. Each returns the expected log return over h days, trained only on outcomes known by day i.
export const CONTENDERS = {
  flat: () => 0,
  drift: (p, F, i, h) => { const n = Math.min(i, 1460); return Math.log(p[i] / p[i - n]) / n * h; },
  factors: (p, F, i, h) => {
    const X = [], y = [];
    for (let k = 1400; k + h <= i; k += 7) { X.push(F[k]); y.push(Math.log(p[k + h] / p[k])); }
    return X.length < 60 ? 0 : ridge(X, y, 1).predict(F[i]);
  },
  // The four-year idea: average what happened over the same stretch after earlier halvings.
  cycle: (p, F, i, h, start) => {
    const hs = HALVINGS.map(d => Math.round((utc(d) - start) / DAY)).filter(k => k <= i);
    if (hs.length < 2) return 0;
    const d = i - hs.at(-1), r = hs.slice(0, -1).filter(k => k + d + h <= i).map(k => Math.log(p[k + d + h] / p[k + d]));
    return r.length ? mean(r) / 2 : 0; // halved: each cycle has moved less than the one before
  },
};
// Volatility for the cone: blend of 30-day, 365-day and 4-year realised volatility.
export const coneVol = (p, i = p.length - 1) => 0.3 * realisedVol(p, 30, i) + 0.4 * realisedVol(p, 365, i) + 0.3 * realisedVol(p, Math.min(1400, i - 1), i);
// The forecast: the four-year model, with ranges widened until they would have held 80% (and 50%) of past outcomes.
export function forecast(p, F, start, backtest) {
  const i = p.length - 1, vol = coneVol(p), rows = backtest.rows.map(r => ({ h: r.h, ...r.models.cycle }));
  const k = (h, key) => {
    if (h <= rows[0].h) return rows[0][key];
    const j = rows.findIndex(r => r.h >= h); if (j < 0) return rows.at(-1)[key];
    const a = rows[j - 1], b = rows[j]; return a[key] + (b[key] - a[key]) * (h - a.h) / (b.h - a.h);
  };
  return h => {
    const mu = CONTENDERS.cycle(p, F, i, h, start), s = vol * Math.sqrt(h / 365), w80 = k(h, 'k80') * s, w50 = k(h, 'k50') * s;
    const at = x => p[i] * Math.exp(x);
    return { h, mu, mid: at(mu), lo80: at(mu - w80), hi80: at(mu + w80), lo50: at(mu - w50), hi50: at(mu + w50), up: normCdf(mu / (w80 / 1.2816)), sd: w80 / 1.2816 };
  };
}
// Simulated daily paths: reshuffled returns of the last four years around the forecast midline.
export function simulate(p, fc, days = 180, n = 3000) {
  let seed = 20090103; const rnd = () => ((seed = Math.imul(seed ^ seed >>> 15, 1 | seed) + 0x6D2B79F5 | 0) >>> 0) / 4294967296;
  const r = []; for (let i = p.length - 1460; i < p.length; i++) r.push(Math.log(p[i] / p[i - 1]));
  const m = mean(r), s = sd(r), end = fc(days), scale = end.sd / Math.sqrt(days) / s, mids = [0];
  for (let d = 1; d <= days; d++) mids.push(fc(d).mu);
  const mins = [];
  for (let k = 0; k < n; k++) {
    let x = 0, lo = 0;
    for (let d = 1; d <= days; d++) { x += (r[Math.floor(rnd() * r.length)] - m) * scale; lo = Math.min(lo, x + mids[d]); }
    mins.push(p.at(-1) * Math.exp(lo));
  }
  return { touch: level => mins.filter(v => v <= level).length / n };
}

// Chance of touching a level within h days on volatility alone (reflection principle, no drift).
export const probTouch = (price, level, vol, h) => Math.min(1, 2 * normCdf(-Math.abs(Math.log(price / level)) / (vol * Math.sqrt(h / 365))));

// ---------- base rates ----------
// What followed on past days when a reading was as extreme as today: neighbours by percentile.
export function baseRate(values, p, i, h, width = 0.1) {
  const known = []; for (let k = 0; k <= i; k++) if (Number.isFinite(values[k])) known.push(k);
  const r = known.map(k => values[k]), pct = rankPct(r, values[i]);
  const lo = quantile(r, Math.max(0, pct - width)), hi = quantile(r, Math.min(1, pct + width));
  const f = [], all = [];
  let episodes = 0, last = -1e9;
  for (const k of known) if (k + h <= i) {
    const x = p[k + h] / p[k] - 1; all.push(x);
    if (values[k] >= lo && values[k] <= hi) { f.push(x); if (k - last > h) { episodes++; last = k; } }
  }
  return { pct, n: f.length, episodes, up: f.filter(x => x > 0).length / f.length, median: f.length ? quantile(f, .5) : NaN, allUp: all.filter(x => x > 0).length / all.length, allMedian: quantile(all, .5) };
}
// Average return over h days after each date, and a t statistic for the difference between two sets.
export const after = (p, idx, h) => idx.filter(i => i >= 0 && i + h < p.length).map(i => p[i + h] / p[i] - 1);
export function correlation(a, b) { return ols(a, b).r; }

// ---------- economy ----------
// Which three-month moves in the economy hinted at Bitcoin's next month, using monthly data up to index `end`.
export function monthlyLead(M, end = M.dates.length - 1) {
  const ch = (k, j, l) => k === 'us10y' || k === 'vix' ? M[k][j] - M[k][j - l] : Math.log(M[k][j] / M[k][j - l]), out = {};
  for (const k of ['spx', 'dxy', 'us10y', 'vix', 'gold', 'oil']) {
    const a = [], b = [], c = [], d = []; let lastJ;
    for (let j = 3; j <= end; j++) { if (M.dates[j] < '2014' || M[k][j] == null) continue; a.push(ch(k, j, 1)); b.push(ch('btc', j, 1)); lastJ = j; if (j < end) { c.push(ch(k, j, 3)); d.push(ch('btc', j + 1, 1)); } }
    out[k] = { same: correlation(a, b), lead: correlation(c, d), n: a.length, beta: ols(a, b).b, ch3: ch(k, lastJ, 3), month: M.dates[lastJ] };
  }
  return out;
}
// A link counts only when it is stronger than luck would usually give.
export const economyLeans = lead => { const bar = 2 / Math.sqrt(lead.spx.n); return Object.fromEntries(Object.entries(lead).map(([k, l]) => [k, Math.abs(l.lead) > bar ? Math.sign(l.lead * l.ch3) : 0])); };

// ---------- buy and sell zones ----------
// Four parts, each from -1 (sell) to +1 (buy). The score runs from 0 to 100, with 50 in the middle.
export const ZONE = { weights: { cycle: .5, value: .25, trend: .125, economy: .125 }, green: 60, red: 40 };
export const zoneOf = score => score >= ZONE.green ? 'green' : score <= ZONE.red ? 'red' : 'yellow';
// Share of the last four years with a reading at or below day i's.
export function rank4y(a, i) {
  let n = 0, k = 0; if (!Number.isFinite(a[i])) return NaN;
  for (let j = Math.max(0, i - 1460); j <= i; j++) if (Number.isFinite(a[j])) { n++; if (a[j] <= a[i]) k++; }
  return n >= 365 ? k / n : NaN;
}
export function zone(p, F, i, start, mvrv, lead) {
  const col = j => F.map(r => r ? r[j] : NaN), rank = as => { const r = as.map(a => rank4y(a, i)).filter(Number.isFinite); return r.length ? 2 * mean(r) - 1 : 0; };
  const parts = {
    cycle: 2 * normCdf(CONTENDERS.cycle(p, F, i, 365, start) / coneVol(p, i)) - 1,
    value: -rank([col(1), col(3), mvrv]),
    trend: rank([col(0), col(2)]),
    economy: Math.max(-1, Math.min(1, Object.values(economyLeans(lead)).reduce((s, x) => s + x, 0) / 2)),
  };
  const score = 50 + 50 * Object.entries(ZONE.weights).reduce((s, [k, w]) => s + w * parts[k], 0);
  return { parts, score, zone: zoneOf(score) };
}
