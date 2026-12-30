import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseReport, parseSenate, settle, kind, cleanName } from '../lib/disclosures.mjs';
const page = `ID         Owner Asset                          Transaction Date       Notification Amount        Cap.
                      BTC [CT]                             P               06/20/2025 06/20/2025        $500,001 -
                                                                                                         $1,000,000
                      F      S       : New
           SP         Abbott Laboratories Common Stock     S (partial)     12/04/2025 01/01/2026       $1,001 - $15,000
                      (ABT) [ST]
                      F      S       : New
                      S             O : Coinbase wallet
2000152815 SP              Bitcoin (CRYPTO:BTC) [CT]               P                  12/18/2025 12/18/2025               $50,001 -
                                                                                                                          $100,000
                           F       S       : Amended`;
test('House reports: wrapped names and amounts, owner, partial sales, amendments', () => {
  const r = parseReport(page); assert.equal(r.length, 3);
  assert.deepEqual([r[0].side, r[0].date, r[0].lo, r[0].hi, kind(r[0])], ['P', '2025-06-20', 500001, 1000000, 'btc']);
  assert.deepEqual([r[1].ticker, r[1].side, r[1].own, r[1].hi, kind(r[1])], ['ABT', 'S', 'SP', 15000, null]);
  assert.deepEqual([r[2].status, r[2].hi, kind(r[2])], ['Amended', 100000, 'btc']);
});
test('Senate reports', () => {
  const td = ['1', ' 02/25/2025 ', 'Joint', '<a href="x">BITB</a>', 'Bitwise Bitcoin ETF', 'Stock', 'Purchase', '$50,001 - $100,000', '--'].map(x => `<td>${x}</td>`).join('');
  assert.deepEqual(parseSenate(`<tr>${td}</tr>`), [{ asset: 'Bitwise Bitcoin ETF', side: 'P', date: '2025-02-25', own: 'Joint', ticker: 'BITB', type: 'ST', lo: 50001, hi: 100000 }]);
});
test('an amendment replaces the first report, a deletion removes it', () => {
  const row = { asset: 'Bitcoin', type: 'CT', side: 'P', date: '2025-12-18', lo: 50001, hi: 100000 }, f = (id, filed, x) => ({ id, who: 'A', filed, rows: [{ ...row, ...x }] });
  assert.deepEqual(settle([f('2', '2026-01-09', { status: 'Amended', asset: 'BTC' }), f('1', '2026-01-07')]).map(r => r.id), ['2']);
  assert.equal(settle([f('1', '2026-01-07'), f('2', '2026-01-09', { status: 'Deleted' })]).length, 0);
});
test('names', () => { assert.equal(cleanName('Hon. Lucia Kay Ms McBath'), 'Lucy McBath'); assert.equal(cleanName('Michael A. Collins, Jr'), 'Mike Collins'); });
test('published file: dated in order, valid ranges, links to the official sites', () => {
  const c = JSON.parse(fs.readFileSync(new URL('../public/data/congress.json', import.meta.url)));
  assert.ok(c.btc.length > 40 && c.score.length > 20 && c.score.some(r => r.who === 'Nancy Pelosi'));
  c.btc.forEach((r, i) => { assert.ok(r.lo <= r.hi && r.date <= r.filed && (!i || c.btc[i - 1].date <= r.date), JSON.stringify(r)); assert.match(r.url, /^https:\/\/(disclosures-clerk\.house|efdsearch\.senate)\.gov\//); });
});
