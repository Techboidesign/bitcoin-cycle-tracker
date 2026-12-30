// Turns the text of a House trade report (PTR) into rows, and sorts out which rows are about Bitcoin.
const ROW = /^(.*?)\s+(P|S|E|S \(partial\))\s+(\d\d)\/(\d\d)\/(\d{4})\s+\d\d\/\d\d\/\d{4}\s+(.*)$/;
export function parseReport(text) {
  const out = []; let cur = null, last = null;
  for (const l of text.replace(/\0/g, '').split(/[\n\f]/)) {
    const m = l.match(ROW);
    if (m) {
      const own = m[1].match(/^\s*(?:\d{8,}\s+)?(SP|JT|DC)\s/)?.[1];
      out.push(cur = last = { asset: m[1].replace(/^\s*\d{8,}\s/, ' ').replace(/^\s*(SP|JT|DC)\s+/, '').trim(), side: m[2][0], date: `${m[5]}-${m[3]}-${m[4]}`, amount: m[6], ...(own && { own }) });
      continue;
    }
    const status = l.match(/^\s*F\s+S\s*:\s*(\w+)/);
    if (status && last) { if (status[1] !== 'New') last.status = status[1]; cur = null; continue; }
    if (!cur || !l.trim()) continue;
    if (/^\s*[A-Z](\s+[A-Z])*\s*:|Filing ID|^\s*\* For|CERTIFY/.test(l)) { cur = null; continue; }
    if (/^\s*(ID\s+Owner|Type\s|Gains|\$200)/.test(l)) continue;
    cur.amount += ' ' + (l.match(/\$[\d,]+/)?.[0] || ''); cur.asset += ' ' + l.replace(/\$[\d,]+/g, '').trim();
  }
  return out.map(({ amount, ...r }) => {
    const n = (amount.match(/\$[\d,]+/g) || []).map(x => +x.replace(/\D/g, '')), asset = r.asset.replace(/\s+/g, ' ').trim();
    const ticker = [...asset.matchAll(/\(([A-Z][A-Z.\-]{0,5})\)/g)].at(-1)?.[1], type = asset.match(/\[\s*([A-Z0-9]{2})/)?.[1];
    return { ...r, asset: asset.replace(/\s*\[.*$/, ''), ...(ticker && type !== 'CT' && { ticker }), type, lo: n[0], hi: n[1] ?? n[0] };
  });
}
const TYPES = { Stock: 'ST', 'Stock Option': 'OP', Cryptocurrency: 'CT' }, plain = s => s.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
export function parseSenate(html, amended) {
  return [...html.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(x => [...x[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(c => plain(c[1]))).filter(c => c.length === 9).map(([, day, owner, ticker, asset, type, action, amount]) => {
    const [m, d, y] = day.split('/'), n = (amount.match(/\$[\d,]+/g) || []).map(v => +v.replace(/\D/g, ''));
    return { asset, side: action[0], date: `${y}-${m}-${d}`, ...(owner !== 'Self' && { own: owner }), ...(/^[A-Z][A-Z.\-]*$/.test(ticker) && type !== 'Cryptocurrency' && { ticker }), type: TYPES[type] || type, lo: n[0], hi: n[1] ?? n[0], ...(amended && { status: 'Amended' }) };
  });
}
const FUNDS = ['IBIT', 'BITB', 'FBTC', 'GBTC', 'BTC', 'ARKB', 'HODL', 'BRRR', 'EZBC', 'BTCO', 'BTCW'];
const RELATED = ['COIN', 'MSTR', 'STRC', 'STRK', 'STRF', 'STRD', 'MARA', 'RIOT', 'CLSK', 'CRCL', 'HUT', 'CIFR', 'IREN', 'BMNR', 'GLXY', 'WULF', 'CORZ', 'BTDR', 'ETHA', 'BITO'];
export const kind = r => r.type === 'CT' ? (/bitcoin(?! cash)|\bbtc\b/i.test(r.asset) ? 'btc' : 'crypto') : FUNDS.includes(r.ticker) ? 'btc' : RELATED.includes(r.ticker) ? 'crypto' : null;

// Later reports can correct or withdraw earlier rows. Only the final version of each trade is kept.
export function settle(filings) {
  const rows = [], same = (a, b) => a.who === b.who && a.side === b.side && a.date === b.date && (a.ticker ? a.ticker === b.ticker : kind(a) === kind(b) && (kind(a) === 'btc' || a.asset === b.asset));
  for (const f of [...filings].sort((a, b) => a.filed < b.filed ? -1 : a.filed > b.filed ? 1 : a.id < b.id ? -1 : 1)) for (const r of f.rows) {
    const row = { who: f.who, state: f.state, senate: f.senate, filed: f.filed, id: f.id, url: f.url, ...r };
    if (r.status) { const k = rows.findLastIndex(x => x.id !== f.id && same(x, row)); if (k >= 0) rows.splice(k, 1); if (r.status === 'Deleted') continue; }
    rows.push(row);
  }
  return rows;
}
const ALIAS = { 'Lucia Kay McBath': 'Lucy McBath', 'Gilbert Cisneros': 'Gil Cisneros', 'Ritchie John Torres': 'Ritchie Torres', 'Richard Dean McCormick': 'Rich McCormick', 'Neal Patrick Dunn': 'Neal Dunn', 'Michael A. Collins': 'Mike Collins', 'Scott Scott Franklin': 'Scott Franklin', 'David J. Taylor': 'Dave Taylor', 'Thomas H. Kean': 'Tom Kean', 'Richard W. Allen': 'Rick Allen', 'Robert E. Latta': 'Bob Latta', 'Kelly Louise Morrison': 'Kelly Morrison', 'David H McCormick': 'David McCormick', 'Shelley M Capito': 'Shelley Moore Capito', 'Angus S King': 'Angus King', 'RICHARD BLUMENTHAL': 'Richard Blumenthal', 'Rohit Khanna': 'Ro Khanna', 'Harold Dallas Rogers': 'Hal Rogers', 'Michael T. McCaul': 'Michael McCaul', 'Charles J. "Chuck" Fleischmann': 'Chuck Fleischmann' };
export const cleanName = s => { const n = s.replace(/,/g, ' ').replace(/\b(Hon|Mr|Ms|Mrs|Dr|MD|Facs|FACS|Jr|Sr|II|III)\b\.?/g, ' ').replace(/\s+/g, ' ').trim(); return ALIAS[n] || n; };
