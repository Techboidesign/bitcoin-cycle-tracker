// Collects trades reported by members of the US Congress and scores them: npm run congress
// Needs pdftotext (poppler-utils) and unzip. Filings already read are kept in data/filings.jsonl.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseReport, parseSenate, settle, kind, cleanName } from '../lib/disclosures.mjs';
const at = f => new URL('../' + f, import.meta.url), HOUSE = 'https://disclosures-clerk.house.gov/public_disc/', FROM = 2025, STORE = at('data/filings.jsonl'), OUT = at('public/data/congress.json');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'congress-')), wait = ms => new Promise(f => setTimeout(f, ms));
async function get(url, tries = 3) {
  for (let k = 1; ; k++) try {
    const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; btc-tracker)' }, signal: AbortSignal.timeout(30000) });
    if (!r.ok) throw Object.assign(new Error(`${url} answered ${r.status}`), { status: r.status });
    return r;
  } catch (e) { if (k >= tries || e.status === 404) throw e; await wait(1500 * k); }
}
async function pool(items, n, f) { const q = [...items]; await Promise.all(Array.from({ length: n }, async () => { while (q.length) await f(q.shift()); })); }

// 1. New filings
const seen = new Map(fs.existsSync(STORE) ? fs.readFileSync(STORE, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)).map(f => [f.id, f]) : []), todo = [];
for (let y = FROM; y <= new Date().getUTCFullYear(); y++) {
  const zip = path.join(tmp, y + '.zip');
  try { fs.writeFileSync(zip, Buffer.from(await (await get(`${HOUSE}financial-pdfs/${y}FD.zip`)).arrayBuffer())); } catch (e) { if (e.status === 404 && y > FROM) continue; throw e; } // early January: no file yet
  for (const l of execFileSync('unzip', ['-p', zip, `${y}FD.txt`], { encoding: 'utf8', maxBuffer: 1e8 }).split(/\r?\n/).slice(1)) {
    const [, last, first, , type, state, , filed, id] = l.split('\t'); if (type !== 'P' || !/^\d+$/.test(id) || seen.has(id)) continue;
    const [m, d, yy] = filed.split('/'); todo.push({ id, year: y, who: cleanName(`${first} ${last}`), state: state.slice(0, 2), filed: `${yy}-${m.padStart(2, '0')}-${d.padStart(2, '0')}` });
  }
}
let failed = 0;
await pool(todo, 4, async f => {
  try {
    const url = `${HOUSE}ptr-pdfs/${f.year}/${f.id}.pdf`, pdf = path.join(tmp, f.id + '.pdf');
    fs.writeFileSync(pdf, Buffer.from(await (await get(url)).arrayBuffer()));
    const text = execFileSync('pdftotext', ['-layout', pdf, '-'], { encoding: 'utf8', maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'ignore'] }), { year, ...rest } = f;
    seen.set(f.id, { ...rest, url, ...(text.trim().length < 200 && { paper: true }), rows: parseReport(text).filter(r => (r.ticker || r.type === 'CT') && r.lo) });
    fs.unlinkSync(pdf);
  } catch (e) { failed++; console.error(f.id, e.message); }
});
if (failed > 20) { console.error(`${failed} filings could not be read. Nothing saved.`); process.exit(1); }
// Senators report on their own site. Its usage terms are accepted here for this non-commercial project, as its owner chose on 2026-12-30.
const SENATE = 'https://efdsearch.senate.gov', jar = {};
async function senate(url, form, headers = {}) {
  for (let k = 0; k < 5; k++) {
    const r = await fetch(SENATE + url, { method: form ? 'POST' : 'GET', body: form && new URLSearchParams(form), redirect: 'manual', signal: AbortSignal.timeout(30000), headers: { 'user-agent': 'Mozilla/5.0 (compatible; btc-tracker)', referer: SENATE + '/search/', cookie: Object.entries(jar).map(x => x.join('=')).join('; '), ...headers } });
    for (const c of r.headers.getSetCookie()) { const [, n, v] = c.match(/^([^=]+)=([^;]*)/); jar[n] = v; }
    if (r.status >= 300 && r.status < 400) { url = new URL(r.headers.get('location'), SENATE + url).pathname; form = null; continue; }
    if (!r.ok) throw new Error(`Senate site answered ${r.status}`);
    return r.text();
  }
  throw new Error('Senate site keeps redirecting');
}
let senators = 0;
try {
  const token = (await senate('/search/home/')).match(/csrfmiddlewaretoken" value="([^"]+)/)[1], list = [];
  await senate('/search/home/', { csrfmiddlewaretoken: token, prohibition_agreement: '1' });
  for (let n = 0, total = 1; n < total; n += 100) {
    const j = JSON.parse(await senate('/search/report/data/', { start: n, length: 100, report_types: '[11]', filter_types: '[]', submitted_start_date: `01/01/${FROM} 00:00:00`, submitted_end_date: '', candidate_state: '', senator_state: '', office_id: '', first_name: '', last_name: '' }, { 'x-csrftoken': jar.csrftoken, 'x-requested-with': 'XMLHttpRequest' }));
    total = j.recordsTotal; list.push(...j.data);
  }
  await pool(list, 3, async ([first, last, , link, day]) => {
    const [, page, id] = link.match(/href="([^"]+\/([\w-]+)\/)"/), [m, d, y] = day.split('/'); if (seen.has(id)) return;
    const f = { id, who: cleanName(`${first} ${last}`), senate: true, filed: `${y}-${m}-${d}`, url: SENATE + page };
    if (page.includes('/paper/')) { seen.set(id, { ...f, paper: true, rows: [] }); senators++; return; }
    try {
      const html = await senate(page); if (!/Periodic Transaction Report/.test(html) || !/<table/.test(html)) throw new Error('unexpected page');
      seen.set(id, { ...f, rows: parseSenate(html, /Amendment/.test(link)).filter(r => (r.ticker || r.type === 'CT') && r.lo) }); senators++;
    } catch (e) { console.error(f.who, id, e.message); }
  });
} catch (e) { console.error('Senate skipped, earlier reports kept:', e.message); }
const filings = [...seen.values()].sort((a, b) => a.filed < b.filed ? -1 : a.filed > b.filed ? 1 : a.id < b.id ? -1 : 1);
fs.mkdirSync(at('data/'), { recursive: true }); fs.writeFileSync(STORE, filings.map(f => JSON.stringify(f)).join('\n') + '\n');

// 2. How each member's share purchases did against the S&P 500 (shares and funds only, options left out)
const rows = settle(filings), buys = rows.filter(r => r.side === 'P' && ['ST', 'ET', 'EF'].includes(r.type) && r.ticker && r.date >= '2024-12-01');
const count = Object.groupBy(buys, r => r.who), scored = Object.entries(count).filter(([, v]) => v.length >= 10 && new Set(v.map(r => r.ticker)).size >= 5);
const prices = new Map(), tickers = [...new Set(scored.flatMap(([, v]) => v.map(r => r.ticker)))];
const load = async t => {
  const j = await (await get(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(t.replace('.', '-'))}?period1=${Date.UTC(2024, 10, 25) / 1000}&period2=${Math.floor(Date.now() / 1000)}&interval=1d`)).json(), r = j.chart.result[0], c = r.indicators.adjclose?.[0].adjclose || r.indicators.quote[0].close;
  prices.set(t, r.timestamp.map((s, k) => [new Date(s * 1000).toISOString().slice(0, 10), c[k]]).filter(x => x[1] != null));
};
await load('SPY'); let missing = 0;
await pool(tickers, 6, async t => { try { await load(t); } catch { missing++; } });
const since = (t, d) => { const p = prices.get(t), i = p?.findIndex(x => x[0] >= d); return p && i >= 0 && (Date.parse(p[i][0]) - Date.parse(d)) < 7 * 864e5 ? p.at(-1)[1] / p[i][1] - 1 : null; };
const mean = a => +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(4), old = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT)) : {};
const score = scored.map(([who, v]) => {
  const q = v.map(r => [since(r.ticker, r.date), since('SPY', r.date), since(r.ticker, r.filed), since('SPY', r.filed)]).filter(x => x.every(y => y != null));
  return q.length >= 10 && { who, ...(v[0].state && { state: v[0].state }), ...(v[0].senate && { senate: true }), n: q.length, gain: mean(q.map(x => x[0])), spx: mean(q.map(x => x[1])), beat: +(q.filter(x => x[0] > x[1]).length / q.length).toFixed(3), copy: mean(q.map(x => x[2])), copySpx: mean(q.map(x => x[3])) };
}).filter(Boolean).sort((a, b) => (b.gain - b.spx) - (a.gain - a.spx));
const ok = missing <= tickers.length * .1; if (!ok) console.error(`${missing} of ${tickers.length} prices missing. Keeping the earlier scores.`);
const table = ok ? score : old.score || [], scoredOn = ok ? new Date().toISOString().slice(0, 10) : old.scoredOn;

// 3. What the page needs
const brand = r => r.asset.replace(/\s*\([A-Z.\-]+\).*$/, '').replace(/\s+-\s.*$/, '').replace(/,?\s+(Class [A-Z]\b.*|Common (Stock|Shares?).*|Ordinary Shares?.*|American Depositary.*)$/i, '').replace(/,?\s+(Inc|Incorporated|Corp|Corporation|Company|Co|Ltd|Limited|plc|Holdings)\.?$/i, '').trim();
const slim = r => ({ who: r.who, ...(r.state && { state: r.state }), ...(r.senate && { senate: true }), side: r.side, name: r.type !== 'CT' ? brand(r) || r.ticker : kind(r) === 'btc' ? 'Bitcoin' : r.asset, ...(r.type !== 'CT' && { ticker: r.ticker }), ...(r.type === 'OP' && { option: true }), lo: r.lo, hi: r.hi, date: r.date, filed: r.filed, url: r.url });
const cut = (k, n) => rows.filter(k).sort((a, b) => a.date < b.date ? 1 : -1).slice(0, n).map(slim), stock = r => r.ticker && 'PS'.includes(r.side), top = table.slice(0, 5).map(x => x.who);
const btc = rows.filter(r => kind(r) === 'btc' && 'PS'.includes(r.side)).sort((a, b) => a.date < b.date ? -1 : 1).map(slim);
const paper = Object.entries(Object.groupBy(filings.filter(f => f.paper), f => f.who)).map(([who, v]) => ({ who, n: v.length })).sort((a, b) => b.n - a.n);
const next = { through: filings.at(-1).filed, filings: filings.length, paper, btc, scoredOn, score: table, latest: { crypto: cut(r => kind(r) && 'PS'.includes(r.side), 40), pelosi: cut(r => r.who === 'Nancy Pelosi' && stock(r), 40), top: cut(r => top.includes(r.who) && stock(r), 40) } };
fs.writeFileSync(OUT, JSON.stringify(next)); fs.rmSync(tmp, { recursive: true });
console.log(`${filings.length} filings (${todo.length - failed + senators} new, ${failed} failed), ${btc.length} Bitcoin trades, ${table.length} members scored, ${missing}/${tickers.length} prices missing`);
