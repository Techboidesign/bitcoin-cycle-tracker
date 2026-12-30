import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as m from '../public/models.js';
import * as src from '../lib/sources.mjs';
const H = JSON.parse(fs.readFileSync(new URL('../public/data/history.json', import.meta.url)));
const BT = JSON.parse(fs.readFileSync(new URL('../public/data/backtest.json', import.meta.url)));
const p = H.btc.close, start = m.utc(H.btc.start), F = m.featureTable(p), near = (a, b, e) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`);
test('cycles match the known record', () => {
  const c = m.findCycles(p, start);
  assert.deepEqual(c.slice(1, 4).map(x => m.iso(x.topDate)), ['2013-12-04', '2017-12-16', '2021-11-08']);
  assert.deepEqual(c.slice(1, 4).map(x => x.days), [406, 364, 366]);
  near(c[3].drop, -.767, .002);
  assert.equal(c[4].riseDays, 1062);
});
test('a new lower close moves the open low, a rally does not', () => {
  assert.equal(m.findCycles([...p, 30000], start).at(-1).low, 30000);
  assert.equal(m.findCycles([...p, 90000], start).at(-1).low, m.findCycles(p, start).at(-1).low);
});
test('models never see the future', () => {
  const i = 3000, cut = p.slice(0, i + 1), G = m.featureTable(cut);
  for (const [k, f] of Object.entries(m.CONTENDERS)) near(f(p, F, i, 90, start), f(cut, G, i, 90, start), 1e-9);
});
test('basic statistics', () => {
  near(m.normCdf(0), .5, 1e-6); near(m.normCdf(1.2816), .9, 1e-4); near(m.quantile([1, 2, 3, 4], .5), 2.5, 1e-9);
  const f = m.ols([1, 2, 3], [3, 5, 7]); near(f.b, 2, 1e-9); near(f.r, 1, 1e-9);
  assert.equal(m.rsi(Array.from({ length: 30 }, (_, i) => i + 1)).at(-1), 100);
});
test('forecast ranges are ordered and paths agree with them', () => {
  const fc = m.forecast(p, F, start, BT), q = fc(180);
  assert.ok(q.lo80 < q.lo50 && q.lo50 < q.mid && q.mid < q.hi50 && q.hi50 < q.hi80);
  const s = m.simulate(p, fc); assert.ok(s.touch(20000) < s.touch(35000) && s.touch(35000) < s.touch(43000));
  assert.equal(s.touch(p.at(-1) * 2), 1);
});
test('live sources parse, and one failing upstream leaves the rest', async () => {
  const real = globalThis.fetch, t = Math.floor(Date.now() / 1000);
  globalThis.fetch = async u => {
    u = String(u); if (u.includes('MSTR')) throw new Error('down');
    if (u.includes('yahoo')) return Response.json({ chart: { result: [{ timestamp: [t - 172800, t - 86400, t], indicators: { quote: [{ close: [100, 101, 103] }] }, meta: { regularMarketPrice: 103, regularMarketTime: t } }] } });
    if (u.includes('/stats')) return Response.json({ last: '47000', open: '46000', high: '1', low: '1', volume: '1' });
    if (u.includes('candles')) return Response.json([[t - t % 86400, 1, 2, 1, 47000, 5]]);
    throw new Error('unexpected ' + u);
  };
  const k = await src.markets(), b = await src.btc('2026-12-01'); globalThis.fetch = real;
  assert.equal(k.spx.price, 103); assert.equal(k.spx.prev, 101); assert.equal(k.errors.mstr, 'down'); assert.equal(b.spot.price, 47000); assert.equal(b.daily.values.at(-1), 47000);
});
test('next high: three clocks land in 2029 and the price range is ordered', () => {
  const N = m.projectNextPeak(m.findCycles(p, start), Date.UTC(2028, 3, 15));
  assert.deepEqual(N.days, [1067, 1059, 1062]); assert.deepEqual(N.sinceHalving, [525, 546, 534]); assert.deepEqual(N.highToHigh, [1473, 1423, 1428]);
  for (const d of N.dates) assert.equal(m.iso(d).slice(0, 4), '2029');
  assert.ok(N.lo < N.price && N.price < N.hi);
});
test('zones: weights add up, limits hold, and nothing looks ahead', () => {
  near(Object.values(m.ZONE.weights).reduce((a, b) => a + b), 1, 1e-9);
  assert.deepEqual([60, 59.9, 40.1, 40].map(m.zoneOf), ['green', 'yellow', 'yellow', 'red']);
  const i = 3000, cut = p.slice(0, i + 1), none = p.map(() => NaN), lead = m.monthlyLead(H.monthly, 90);
  const a = m.zone(p, F, i, start, none, lead), b = m.zone(cut, m.featureTable(cut), i, start, none.slice(0, i + 1), lead);
  near(a.score, b.score, 1e-9);
  for (const v of Object.values(a.parts)) assert.ok(v >= -1 && v <= 1);
  const M = Object.fromEntries(Object.entries(H.monthly).map(([k, v]) => [k, v.slice(0, 91)]));
  near(m.monthlyLead(M).dxy.lead, lead.dxy.lead, 1e-9);
});
test('zones: the known tops and bottoms land in the right color', () => {
  const Z = JSON.parse(fs.readFileSync(new URL('../public/data/zones.json', import.meta.url))), on = d => m.zoneOf(Z.scores[Math.floor((m.utc(d) - m.utc(Z.from)) / (Z.step * m.DAY))]);
  assert.equal(on('2021-11-08'), 'red'); assert.equal(on('2022-11-21'), 'green');
});
