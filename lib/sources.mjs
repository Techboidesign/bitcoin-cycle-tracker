// Live data. One function per topic; each upstream can fail alone without taking the others down.
const UA = { 'user-agent': 'Mozilla/5.0 (compatible; btc-tracker)' };
async function get(url, ms = 6000, retry = true) {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(ms) });
  if (r.status === 429 && retry) { await new Promise(f => setTimeout(f, 1500)); return get(url, ms, false); }
  if (!r.ok) throw new Error(`${new URL(url).host} answered ${r.status}`);
  return r.json();
}
async function all(jobs) { // {name: promise} -> {data, errors}
  const out = { asOf: new Date().toISOString(), errors: {} };
  await Promise.all(Object.entries(jobs).map(async ([k, f]) => { try { out[k] = await f(); } catch (e) { out.errors[k] = String(e.message || e); } }));
  return out;
}
const DAY = 864e5, iso = t => new Date(t).toISOString().slice(0, 10);

export const MARKETS = {
  spx: ['^GSPC', 'S&P 500'], spxFut: ['ES=F', 'S&P 500 futures'], ndx: ['^IXIC', 'Nasdaq'], vix: ['^VIX', 'VIX'],
  dxy: ['DX-Y.NYB', 'US dollar index'], us10y: ['^TNX', 'US 10-year yield'], gold: ['GC=F', 'Gold'], oil: ['BZ=F', 'Brent oil'],
  eth: ['ETH-USD', 'Ether'], ibit: ['IBIT', 'BlackRock Bitcoin ETF'], mstr: ['MSTR', 'Strategy'],
};
async function yahoo(symbol) {
  const j = await get(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=1y&interval=1d`);
  const r = j.chart.result[0], closes = r.indicators.quote[0].close, dates = [], values = [];
  r.timestamp.forEach((t, i) => { if (closes[i] != null) { dates.push(iso(t * 1000)); values.push(+closes[i].toPrecision(6)); } });
  const price = r.meta.regularMarketPrice, today = iso(r.meta.regularMarketTime * 1000);
  // Previous close: the last daily bar before the session the price belongs to.
  let k = dates.length - 1; while (k > 0 && dates[k] >= today) k--;
  return { price, prev: values[k], time: r.meta.regularMarketTime * 1000, dates, values };
}
export const markets = () => all(Object.fromEntries(Object.entries(MARKETS).map(([k, [s]]) => [k, () => yahoo(s)])));

export const btc = since => all({
  spot: async () => { const s = await get('https://api.exchange.coinbase.com/products/BTC-USD/stats'); return { price: +s.last, open: +s.open, high: +s.high, low: +s.low, volume: +s.volume }; },
  daily: async () => { // closes from `since` to today, 300 days a page
    const rows = {};
    for (let a = Date.parse(since + 'T00:00:00Z'), n = 0; a <= Date.now() && n < 12; a += 299 * DAY, n++) {
      const b = Math.min(a + 298 * DAY, Date.now());
      for (const c of await get(`https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=86400&start=${new Date(a).toISOString()}&end=${new Date(b).toISOString()}`)) rows[iso(c[0] * 1000)] = c[4];
    }
    const dates = Object.keys(rows).sort(); return { dates, values: dates.map(d => rows[d]) };
  },
});

export const chain = () => all({
  height: async () => { const r = await fetch('https://mempool.space/api/blocks/tip/height', { headers: UA, signal: AbortSignal.timeout(6000) }); if (!r.ok) throw new Error('mempool.space answered ' + r.status); return +(await r.text()); },
  difficulty: async () => { const d = await get('https://mempool.space/api/v1/difficulty-adjustment'); return { change: d.difficultyChange, blocks: d.remainingBlocks, blockMs: d.timeAvg }; },
  fees: async () => { const f = await get('https://mempool.space/api/v1/fees/recommended'); return { fast: f.fastestFee, hour: f.hourFee }; },
  hash: async () => { const h = await get('https://mempool.space/api/v1/mining/hashrate/1y'); return { now: h.currentHashrate / 1e18, dates: h.hashrates.map(x => iso(x.timestamp * 1000)), values: h.hashrates.map(x => +(x.avgHashrate / 1e18).toFixed(1)) }; },
  mvrv: async () => { const j = await get(`https://community-api.coinmetrics.io/v4/timeseries/asset-metrics?assets=btc&metrics=CapMVRVCur&frequency=1d&page_size=1000&start_time=${iso(Date.now() - 400 * DAY)}`); return { dates: j.data.map(x => x.time.slice(0, 10)), values: j.data.map(x => +(+x.CapMVRVCur).toFixed(3)) }; },
});

export const mood = () => all({
  fng: async () => { const j = await get('https://api.alternative.me/fng/?limit=0'); const d = j.data.map(x => [iso(x.timestamp * 1000), +x.value]).reverse(); return { dates: d.map(x => x[0]), values: d.map(x => x[1]) }; },
  perp: async () => { const r = (await get('https://www.deribit.com/api/v2/public/ticker?instrument_name=BTC-PERPETUAL')).result; return { funding8h: r.funding_8h, openInterest: r.open_interest }; },
  dvol: async () => { const now = Date.now(), r = (await get(`https://www.deribit.com/api/v2/public/get_volatility_index_data?currency=BTC&start_timestamp=${now - 5 * DAY}&end_timestamp=${now}&resolution=43200`)).result; return r.data.at(-1)[4]; },
  stables: async () => { const j = await get('https://stablecoins.llama.fi/stablecoincharts/all'); const v = j.slice(-91).map(x => x.totalCirculatingUSD.peggedUSD); return { now: v.at(-1), ago90: v[0] }; },
});

const TTL = { markets: 45, btc: 60, chain: 300, mood: 600 }, cache = new Map();
export async function handle(path, query) {
  const name = path.replace(/^.*\/api\//, '').replace(/\/$/, '');
  if (name === 'status') return { ok: true };
  if (!TTL[name]) return null;
  const since = /^\d{4}-\d\d-\d\d$/.test(query.get('since') || '') ? query.get('since') : iso(Date.now() - 200 * DAY);
  const key = name + (name === 'btc' ? since : ''), hit = cache.get(key);
  if (hit && Date.now() - hit.t < TTL[name] * 1000) return hit.v;
  const v = await ({ markets, chain, mood, btc: () => btc(since) })[name]();
  if (cache.size > 50) cache.clear();
  // A partial answer is kept for ten seconds only, so a brief outage heals quickly.
  cache.set(key, { t: Object.keys(v.errors).length ? Date.now() - (TTL[name] - 10) * 1000 : Date.now(), v });
  return v;
}
