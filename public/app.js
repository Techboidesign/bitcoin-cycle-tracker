import * as m from './models.js';
const $ = id => document.getElementById(id), DAY = m.DAY;
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const usd = x => '$' + (+x.toPrecision(3)).toLocaleString('en-US'); // estimates: three significant digits
const usd0 = x => '$' + (x < 100 ? x.toFixed(2) : Math.round(x).toLocaleString('en-US'));
const short = x => x >= 1e6 ? '$' + x / 1e6 + 'm' : x >= 1e3 ? '$' + +(x / 1e3).toPrecision(3) + 'k' : '$' + +x.toPrecision(3);
const num = (x, d) => { const s = x.toFixed(d); return +s === 0 ? s.replace('-', '') : s.replace('-', '−'); };
const pct = (x, d = 0) => num(x * 100, d) + '%';
const sgn = (x, d = 0) => (+(x * 100).toFixed(d) > 0 ? '+' : '') + pct(x, d);
const date = (t, o = { day: 'numeric', month: 'short', year: 'numeric' }) => new Date(t).toLocaleDateString('en-GB', { ...o, timeZone: 'UTC' });
const monthYear = t => date(t, { month: 'long', year: 'numeric' });
const and = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);
let full = document.documentElement.dataset.level === 'detailed';
// Lists that are redrawn with live data keep what the reader opened or closed.
const isOpen = (box, k) => { const d = $(box).querySelector(`[data-k="${k}"]`); return (d ? d.open : full) ? ' open' : ''; };
const bar3 = (name, share, value, on) => `<div class="bar${on ? ' on' : ''}"><span>${name}</span><i style="width:${share * 100}%"></i><span>${value}</span></div>`;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// ---------- charts ----------
const drawers = new Map(), ro = new ResizeObserver(es => es.forEach(e => drawers.get(e.target)?.()));
function show(svg, fn) { drawers.set(svg, fn); fn(); ro.observe(svg); }
const tip = $('tip');
function placeTip(e, text) {
  tip.textContent = text; tip.hidden = false;
  const r = tip.getBoundingClientRect();
  tip.style.left = Math.max(8, Math.min(innerWidth - r.width - 8, e.clientX + 14)) + 'px';
  tip.style.top = Math.max(8, e.clientY - r.height - 14) + 'px';
}
function lines(svg, o) {
  const W = svg.clientWidth, H = svg.clientHeight, L = o.left ?? 48, R = o.right ?? 12, T = 22, B = 26;
  if (!W) return;
  const ly = o.log ? Math.log : v => v, X = x => L + (x - o.x[0]) / (o.x[1] - o.x[0]) * (W - L - R), Y = y => T + (1 - (ly(y) - ly(o.y[0])) / (ly(o.y[1]) - ly(o.y[0]))) * (H - T - B);
  const path = pts => pts.map((p, i) => (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('');
  let s = '';
  for (const t of o.yt) s += `<path d="M${L} ${Y(t)}H${W - R}" stroke="var(--line)"/><text x="${L - 8}" y="${Y(t) + 4}" text-anchor="end">${o.yf(t)}</text>`;
  let lastX = -99; for (const t of o.xt) { const x = X(t); if (x - lastX < 56 || x > W - R - 10) continue; lastX = x; s += `<text x="${x}" y="${H - 6}" text-anchor="middle">${o.xf(t)}</text>`; }
  for (const a of o.areas || []) s += `<path d="${path(a.pts.map(p => [p[0], p[1]]))}${path(a.pts.map(p => [p[0], p[2]]).reverse()).replace('M', 'L')}Z" fill="${a.fill}"/>`;
  lastX = -99;
  for (const v of o.marks || []) { const x = X(v.x); if (x < L || x > W - R) continue; s += `<path d="M${x} ${T}V${H - B}" stroke="var(--mut)" stroke-dasharray="2 4"/>`; if (x - lastX > 74 && x < W - 40) { s += `<text x="${x}" y="13" text-anchor="middle">${esc(v.label)}</text>`; lastX = x; } }
  for (const l of o.series) s += `<path d="${path(l.pts)}" fill="none" stroke="${l.color}" stroke-width="${l.w || 2}" stroke-linejoin="round"${l.dash ? ` stroke-dasharray="${l.dash}"` : ''}/>`;
  for (const d of o.dots || []) s += `<circle cx="${X(d.x)}" cy="${Y(d.y)}" r="5" ${d.sold ? 'fill="var(--panel)" stroke="var(--ink)"' : 'fill="var(--acc)" stroke="var(--panel)"'} stroke-width="2"/>` + (d.label ? `<text class="k" x="${X(d.x) + (d.dx || 0)}" y="${Y(d.y) + (d.dy || -12)}" text-anchor="${d.anchor || 'middle'}">${esc(d.label)}</text>` : '');
  s += `<path class="cross" stroke="var(--ink)" d=""/>`;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.innerHTML = s;
  const cross = svg.querySelector('.cross');
  svg.onpointermove = e => {
    const x = e.clientX - svg.getBoundingClientRect().left; if (x < L || x > W - R) return svg.onpointerleave();
    const v = o.x[0] + (x - L) / (W - L - R) * (o.x[1] - o.x[0]), t = o.tip(v);
    if (t) { cross.setAttribute('d', `M${x} ${T}V${H - B}`); placeTip(e, t); }
  };
  svg.onpointerleave = () => { tip.hidden = true; cross.setAttribute('d', ''); };
}
function months(svg, vals, up, on) {
  const W = svg.clientWidth, H = svg.clientHeight; if (!W) return;
  const hi = Math.max(0, ...vals), lo = Math.min(0, ...vals), T = 20, B = 24, k = (H - T - B - 16) / (hi - lo), z = T + hi * k, bw = W / 12;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = vals.map((v, i) => `<rect x="${i * bw + 2}" width="${bw - 4}" y="${v > 0 ? z - v * k : z}" height="${Math.max(1, Math.abs(v * k))}" fill="var(${i === on ? '--acc' : '--c2'})"/><text x="${(i + .5) * bw}" y="${H - 4}" text-anchor="middle"${i === on ? ' class="k"' : ''}>${bw > 34 ? MONTHS[i].slice(0, 3) : MONTHS[i][0]}</text>${i === on || v === hi || v === Math.min(...vals) ? `<text class="k" x="${(i + .5) * bw}" y="${v > 0 ? z - v * k - 5 : z - v * k + 14}" text-anchor="middle">${pct(v, 1)}</text>` : ''}`).join('') + `<path d="M0 ${z}H${W}" stroke="var(--mut)"/>`;
  svg.onpointermove = e => { const i = Math.floor((e.clientX - svg.getBoundingClientRect().left) / bw); if (vals[i] != null) placeTip(e, `${MONTHS[i]}\n${sgn(vals[i], 1)}, up ${pct(up[i])} of the time`); };
  svg.onpointerleave = () => tip.hidden = true;
}
const table = (id, head, rows, left = 1) => $(id).innerHTML = `<thead><tr>${head.map((h, i) => `<th${i < left ? ' class="l"' : ''}>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr${r.on ? ' class="on"' : ''}>${(r.cells || r).map((c, i) => `<td${i < left ? ' class="l"' : ''}>${c}</td>`).join('')}</tr>`).join('')}</tbody>`;

// ---------- data ----------
const [H, BT, snap, X, Z] = await Promise.all(['data/history.json', 'data/backtest.json', 'data/latest.json', 'data/congress.json', 'data/zones.json'].map(u => fetch(u).then(r => r.json())));
const listCongress = c => Object.assign(X, c, { congress: c.btc.filter(r => r.side === 'P'), congressSales: c.btc.filter(r => r.side === 'S') }); // X.congress: Bitcoin purchases, oldest first
listCongress(X);
const start = m.utc(H.btc.start), live = { on: false, markets: snap.markets, chain: snap.chain, mood: snap.mood }; // the stored snapshot stands in until live data arrives
let p = [...H.btc.close], range = '4y';
const api = name => fetch('api/' + name).then(r => { if (!r.ok) throw 0; return r.json(); });

const nextHalving = () => { const h = live.chain?.height; return h ? Date.parse(live.chain.asOf) + (1050000 - h) * 6e5 : Date.UTC(2028, 3, 15); };
const index = d => Math.round((m.utc(d) - start) / DAY);

// ---------- everything that depends on the price history ----------
let S; // current state
function compute() {
  const i = p.length - 1, today = start + i * DAY, F = m.featureTable(p), cycles = m.findCycles(p, start), cur = cycles.at(-1);
  const fc = m.forecast(p, F, start, BT), pl = m.powerLaw(p, start), sim = m.simulate(p, fc);
  S = { i, today, F, cycles, cur, fc, pl, sim, price: p[i], drop: p[i] / cur.top - 1, day: i - cur.hi, next: m.projectNextPeak(cycles, nextHalving()), after: m.projectFollowingDrop(cycles), target: m.projectDrop(cycles) };
  for (const f of [renderNow, renderMain, renderCycle, renderForecast, renderWild, renderDrivers, renderPlan, renderDates]) f();
}
// Every digit gets the same width, so a changing price or clock does not move what is next to it.
const digits = (id, text) => { $(id).innerHTML = `<span aria-hidden="true">${text.replace(/\S*\d\S*/g, w => `<span class="nb">${w.replace(/\d/g, '<span class="dg">$&</span>')}</span>`)}</span><span class="sr">${text}</span>`; };
function renderPrice() {
  const x = live.price ?? S.price, prev = live.open ?? p.at(-2);
  digits('price', usd0(x)); digits('mini', usd0(x));
  $('change').textContent = `${sgn(x / prev - 1, 1)} ${live.open ? 'in 24 hours' : 'since the previous daily close'}`;
  // simple view: where today's price sits between the low of this drop and the record high
  const { low, top } = S.cur, at = Math.max(0, Math.min(1, (x - low) / (top - low))) * 100;
  $('span').innerHTML = `<div class="track"><i style="width:${at}%"></i><b style="left:${at}%"></b></div><div class="ends"><span>Recent low<b>${usd0(low)}</b></span><span>Record high<b>${usd0(top)}</b></span></div>`;
  renderCalc();
}
function renderNow() {
  const { cur, day, drop, cycles } = S, done = cycles.filter(c => !c.open && c.name !== '2011').map(c => c.days), late = day > Math.max(...done);
  $('finding').textContent = drop >= 0 ? 'Bitcoin is above its 2025 record high' : `Bitcoin is ${pct(-drop)} below its record high`;
  const y = S.fc(365), again = S.sim.touch(cur.low);
  $('story').innerHTML = `Its lowest point since then was <b>${usd0(cur.low)}</b>, on ${date(cur.lowDate)}. If the usual four-year pattern holds, it could be <mark>around ${usd(y.mid)} in a year</mark>.`;
  $('info').innerHTML = `<p>After its last three record highs, Bitcoin hit bottom ${Math.min(...done)} to ${Math.max(...done)} days later. Today is day ${day}, so ${late ? 'if the pattern holds, the bottom should already be behind us' : 'the usual time for the bottom has not passed yet'}.</p><p>That is not certain. There is a ${pct(again)} chance that Bitcoin drops below ${usd0(cur.low)} at some point in the next six months.</p>`;
  $('kpis').innerHTML = [['Chance of a rise', y.up, `A year from now. Best guess ${usd(y.mid)}`], ['Chance of a new low', again, `Within six months, under ${usd0(cur.low)}`]].map(k => `<div><dt>${k[0]}</dt><dd><span class="ring"><svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15"/><circle class="v" cx="18" cy="18" r="15" pathLength="100" stroke-dasharray="${k[1] * 100} 100"/></svg><b>${pct(k[1])}</b></span><small>${k[2]}</small></dd></div>`).join('');
  renderPrice();
}
// ---------- calculator: always priced now, always dated today ----------
function renderCalc() {
  const price = live.price ?? S.price, q = Math.max(0, +$('qty').value || 0), inUsd = $('unit').value === 'usd', coins = inUsd ? q / price : q, now = coins * price, N = S.next, y = S.fc(365), k = price / S.price;
  const money = v => usd(coins * v), hold = coins < 100 ? +coins.toPrecision(6) : Math.round(coins), days = (N.date - Date.now()) / DAY, chance = m.probTouch(price, S.cur.top, m.coneVol(p), days);
  const day = o => new Date().toLocaleDateString('en-GB', o);
  $('calcDay').innerHTML = `<span class="tod">today, </span><span class="long">${day({ day: 'numeric', month: 'long', year: 'numeric' })}</span><span class="short">${day({ day: 'numeric', month: 'short' })}</span>`;
  $('ans').textContent = q ? `It could be worth about ${money(N.price)} at the next record high, around ${monthYear(N.date)}` : 'Enter an amount to see the estimate';
  $('ansSub').innerHTML = q ? `That is <b>${(N.price / price).toFixed(1)} times your money</b>, but only if the four-year pattern repeats. If it goes badly, it could be worth <b>${money(y.lo80 * k)}</b> in a year.` : '';
  const rows = [['Today', price, usd0(now)], ['In a year, best guess', y.mid * k, money(y.mid * k)], ['In a year, if it goes badly', y.lo80 * k, money(y.lo80 * k)], ['Back at the 2025 record', S.cur.top, money(S.cur.top)], [`Next record, ${monthYear(N.date)}`, N.price, `${money(N.lo)} to ${money(N.hi)}`, 1], ['After the drop that usually follows', N.price * (1 + S.after), money(N.price * (1 + S.after))]], top = Math.max(...rows.map(r => r[1]));
  $('cases').innerHTML = q ? rows.map(r => `<div class="bar${r[3] ? ' on' : ''}"><span>${r[0]}</span><i style="width:${r[1] / top * 100}%"></i><span>${r[2]}</span></div>`).join('') : '';
  $('calcNote').textContent = `${q ? `${inUsd ? `${usd0(q)} buys ${hold} Bitcoin at ${usd0(price)}` : `${hold} Bitcoin costs ${usd0(now)}`}${live.price ? '' : ` (price from ${date(Date.parse(snap.asOf), { day: 'numeric', month: 'long' })})`}. ` : ''}This only works if the four-year pattern repeats, and there have been just four cycles so far. Going by Bitcoin’s normal ups and downs alone, the chance of getting back to its 2025 record by then is about ${pct(chance)}. “If it goes badly” is a price it has about a 1 in 10 chance of ending below. Fees and tax are not included.`;
}
$('qty').oninput = renderCalc;
$('unit').onchange = () => { const x = live.price ?? S.price, q = +$('qty').value || 0; $('qty').value = $('unit').value === 'usd' ? Math.round(q * x) : +(q / x).toPrecision(4); renderCalc(); };
function renderMain() {
  const spans = { '1y': 365, '4y': 1461, '8y': 2922, All: S.i };
  $('range').innerHTML = Object.keys(spans).map(k => `<button aria-pressed="${k === range}">${k}</button>`).join('');
  $('range').querySelectorAll('button').forEach(b => b.onclick = () => { range = b.textContent; renderMain(); });
  const n = spans[range], a = S.i - n, step = Math.max(1, Math.round(n / 700)), end = S.today + 365 * DAY;
  const pts = []; for (let i = S.i; i >= a; i -= step) pts.unshift([start + i * DAY, p[i]]);
  const hs = [0, 7, 14, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330, 365].map(h => h ? S.fc(h) : { h: 0, mid: S.price, lo80: S.price, hi80: S.price, lo50: S.price, hi50: S.price });
  const areas = [{ pts: hs.map(f => [S.today + f.h * DAY, f.lo80, f.hi80]), fill: 'var(--soft2)' }, { pts: hs.map(f => [S.today + f.h * DAY, f.lo50, f.hi50]), fill: 'var(--soft)' }];
  const series = [{ pts, color: 'var(--ink)' }, { pts: hs.map(f => [S.today + f.h * DAY, f.mid]), color: 'var(--acc)', dash: '5 4' }];
  let lo = Math.min(...pts.map(q => q[1]), ...hs.map(f => f.lo80)), hi = Math.max(...pts.map(q => q[1]), ...hs.map(f => f.hi80));
  if ($('trend').checked) {
    const b = [pts[0][0], ...Array.from({ length: 30 }, (_, k) => pts[0][0] + (end - pts[0][0]) * (k + 1) / 30)];
    areas.unshift({ pts: b.map(t => [t, S.pl.fair(t) * Math.exp(S.pl.bands[0]), S.pl.fair(t) * Math.exp(S.pl.bands[4])]), fill: 'color-mix(in srgb,var(--blue) 14%,transparent)' });
    series.unshift({ pts: b.map(t => [t, S.pl.fair(t)]), color: 'var(--blue)', w: 1.5 });
    lo = Math.min(lo, S.pl.fair(b[0]) * Math.exp(S.pl.bands[0])); hi = Math.max(hi, S.pl.fair(end) * Math.exp(S.pl.bands[4]));
  }
  const yt = []; for (let e = -2; e < 8; e++) for (const k of n > 2000 ? [1] : [1, 2, 5]) { const v = k * 10 ** e; if (v >= lo * .95 && v <= hi * 1.05) yt.push(v); }
  const y0 = new Date(pts[0][0]).getUTCFullYear(), xt = []; for (let y = y0; y <= new Date(end).getUTCFullYear(); y++) for (const mo of n < 500 ? [0, 3, 6, 9] : [0]) { const t = Date.UTC(y, mo, 1); if (t >= pts[0][0]) xt.push(t); }
  const dots = S.cycles.flatMap(c => [[c.hi, c.top, -12], [c.lo, c.low, 22]]).filter(d => d[0] >= a).map(d => ({ x: start + d[0] * DAY, y: d[1], dy: d[2], label: short(+d[1].toPrecision(3)) }));
  const last = hs.at(-1);
  show($('main'), () => lines($('main'), {
    x: [pts[0][0], end], y: [lo * .82, hi * 1.12], log: true, yt, yf: short, xt, xf: t => n < 500 ? date(t, { month: 'short', year: '2-digit' }) : new Date(t).getUTCFullYear(),
    areas, series, dots, right: 14, marks: m.HALVINGS.map(h => ({ x: m.utc(h), label: 'Halving' })),
    tip: t => { if (t <= S.today) { const k = Math.round((t - start) / DAY); return `${date(t)}\n${usd0(p[k])}`; } const h = Math.max(1, Math.round((t - S.today) / DAY)), f = S.fc(h); return `${date(t)} (forecast)\nBest guess ${usd(f.mid)}\nEven odds: ${usd(f.lo50)} to ${usd(f.hi50)}\n8 in 10 chance: ${usd(f.lo80)} to ${usd(f.hi80)}`; },
  }));
  $('mainSay').innerHTML = `The dashed line is our best guess for the next year. <b>There is about an 8 in 10 chance that the real price ends up in the shading</b>, from ${usd(last.lo80)} to ${usd(last.hi80)}.`;
  $('mainNote').textContent = `Bitcoin has about even odds of staying in the darker shading, and about an 8 in 10 chance of staying in the lighter one. A year from now, that wide range runs from ${usd(last.lo80)} to ${usd(last.hi80)}. The price scale grows in multiples, so small early prices stay visible.${$('trend').checked ? ` Blue shows Bitcoin’s long-run growth path. Compared with that path, today’s price is lower than on ${pct(1 - m.rankPct(S.pl.resid, S.pl.resid.at(-1)))} of days since 2010.` : ''}`;
}
$('trend').onchange = renderMain;

function renderCycle() {
  const cs = S.cycles.slice(1), cur = S.cur, colors = ['var(--c1)', 'var(--c2)', 'var(--c3)', 'var(--acc)'], N = 760;
  $('cycleTitle').textContent = 'Each drop has been smaller than the one before';
  $('cycleSub').innerHTML = `After every record high, Bitcoin has crashed. But <mark>each crash was a bit smaller than the last</mark>. This time it has fallen ${pct(-cur.drop)} at worst, so far.`;
  $('drops').innerHTML = cs.map(c => bar3(`${c.name} crash`, -c.drop, pct(-c.drop), c.open)).join('');
  const series = cs.map((c, k) => { const pts = []; for (let d = 0; d <= N && c.hi + d <= S.i; d += 3) pts.push([d, p[c.hi + d] / c.top - 1]); if (c.open) pts.push([S.day, S.drop]); return { pts, color: colors[k], w: c.open ? 3 : 2, name: c.name }; });
  $('ddKey').innerHTML = cs.map((c, k) => `<span><i style="background:${colors[k]}"></i>${c.name} high: fell ${pct(-c.drop)} in ${c.days} days</span>`).join('');
  show($('dd'), () => lines($('dd'), {
    x: [0, N], y: [-.92, .02], left: 48, yt: [0, -.2, -.4, -.6, -.8], yf: v => pct(v), xt: [0, 100, 200, 300, 400, 500, 600, 700], xf: v => v ? 'Day ' + v : 'High', series, 
    dots: cs.map(c => ({ x: c.days, y: c.drop })),
    tip: d => { d = Math.round(d); return `Day ${d} after the high\n` + cs.map(c => c.hi + d <= S.i ? `${c.name}: ${pct(p[c.hi + d] / c.top - 1)}` : '').filter(Boolean).join('\n'); },
  }));
  table('cycles', ['Record high', 'Price', 'Bottom', 'Price', 'Drop', 'Days down to the bottom', 'Days up from the last bottom'], S.cycles.map(c => ({ on: c.open, cells: [date(c.topDate), usd0(c.top), date(c.lowDate) + (c.open ? '<small>lowest so far</small>' : ''), usd0(c.low), pct(c.drop), c.days, c.riseDays ?? ''] })));
  const mine = [80, 73, 65], real = cs.slice(1).map(c => -c.drop * 100);
  $('yours').innerHTML = cs.slice(1).map((c, k) => `<div class="bar"><span>${c.name}, the rule</span><i style="width:${mine[k]}%"></i><span>${mine[k]}%</span></div><div class="bar on"><span>${c.name}, actual</span><i style="width:${real[k]}%"></i><span>${real[k].toFixed(1)}%</span></div>`).join('') +
    `<p class="note">A popular rule says the drops shrink from 80% to 73% to 65%. The idea holds up, and this drop is close to 65%. The two before it were a little deeper than the rule says. Measured from the highest to the lowest moment, not daily closes, this drop reached ${pct(1 - H.intradayLow.price / H.intradayHigh.price)}, at ${usd0(H.intradayLow.price)}. Extending the line of past drops would point to ${pct(-S.target)}, or ${usd(cur.top * (1 + S.target))}.</p>`;
}
function renderForecast() {
  const f = [30, 90, 180, 365].map(S.fc), y = f[3], bt = BT.rows.at(-1);
  $('fcTitle').textContent = `The pattern points ${y.mu > 0 ? 'up' : 'down'} over the next year, but the range is huge`;
  $('fcSum').innerHTML = `Our best guess is <b>${usd(y.mid)}</b> a year from now, but <mark>treat it as a rough direction, not a target</mark>.`;
  const pos = v => Math.log(v / y.lo80) / Math.log(y.hi80 / y.lo80) * 100;
  $('fcSpan').innerHTML = `<p class="best" style="left:${pos(y.mid)}%">Best guess<b>${usd(y.mid)}</b></p><div class="track"><i class="all"></i><b class="now" style="left:${Math.max(0, Math.min(100, pos(S.price)))}%"></b><b style="left:${pos(y.mid)}%"></b></div><div class="ends"><span>If it goes badly<b>${usd(y.lo80)}</b></span><span class="dot">Today</span><span>If it goes well<b>${usd(y.hi80)}</b></span></div><p class="note">Where Bitcoin could be a year from now. There is about an 8 in 10 chance it lands between the two ends.</p>`;
  $('fcStrip').innerHTML = [['Best guess in a year', usd(y.mid), `${sgn(y.mid / S.price - 1)} from today`], ['Likely range', `${short(+y.lo80.toPrecision(2))} to ${short(+y.hi80.toPrecision(2))}`, 'about an 8 in 10 chance it lands here'], ['Next record high', monthYear(S.next.date), 'if the four-year pattern repeats']].map(x => `<div><small>${x[0]}</small><b>${x[1]}</b><small>${x[2]}</small></div>`).join('');
  $('fcSub').textContent = `A halving is when the supply of new Bitcoin is cut in half, about every four years. This forecast looks at what Bitcoin did at the same point after earlier halvings, then assumes half of that move. Tested on ${bt.n} past dates, it got the direction a year later right ${pct(bt.models.cycle.hit)} of the time. Always saying “up” was right ${pct(bt.up)} of the time. Those dates overlap and cover only about two and a half cycles, so do not lean on it too hard.`;
  table('fc', ['By', 'Best guess', 'Even odds it lands in', '8 in 10 chance it lands in', 'Chance it is higher than today'], f.map(q => ({ on: q.h === 365, cells: [`${date(S.today + q.h * DAY)}<small>${q.h} days</small>`, `${usd(q.mid)}<small>${sgn(q.mid / S.price - 1)}</small>`, `${usd(q.lo50)} to ${usd(q.hi50)}`, `${usd(q.lo80)} to ${usd(q.hi80)}`, pct(q.up)] })));
  const L = [[-.65, 'The 65% rule'], [S.target, 'In line with past drops'], [-.767, 'Like 2021 to 2022'], [-.838, 'Like 2017 to 2018']];
  $('ladder').innerHTML = L.map(([d, n]) => { const v = S.cur.top * (1 + d), t = v >= S.price ? 1 : S.sim.touch(v); return `<div class="bar${d === -.65 ? ' on' : ''}"><span>${usd(v)}<br><small>${n}, ${pct(-d)}</small></span><i style="width:${Math.max(1, t * 100)}%"></i><span>${pct(t)}</span></div>`; }).join('') + '<p class="note">The chance that Bitcoin touches each price in the next six months, based on 3,000 simulated futures.</p>';
  const N = S.next;
  $('peak').innerHTML = `<p><b class="price" style="font-size:34px">${esc(monthYear(N.date))}</b></p><p>Three ways of counting land close together, though all of them use the same few past highs:</p><ul><li>Bottom to record high took ${N.days.join(', ')} days the last three times. That gives ${monthYear(N.dates[0])}.</li><li>Halving to record high took ${N.sinceHalving.join(', ')} days. That gives ${monthYear(N.dates[1])}.</li><li>One record high to the next took ${N.highToHigh.join(', ')} days. That gives ${monthYear(N.dates[2])}.</li></ul><p>A record in 2028 would be early, because the next halving is only due around ${monthYear(nextHalving())}.</p><p>Each climb has also been smaller. From bottom to high, Bitcoin multiplied by ${S.cycles.filter(c => c.rise).map(c => Math.round(c.rise)).join(', then ')}. If that keeps shrinking, the next high would be between ${usd(N.lo)} and ${usd(N.hi)}.</p><p class="note">This rests on a handful of cycles, so treat it as one possible future, not a target. It changes if Bitcoin makes a new low.</p>`;
}

// ---------- drivers ----------
function monthlyLead() {
  const out = m.monthlyLead(H.monthly);
  for (const k in out) {
    const q = live.markets?.[k]; // live: average of the last 21 sessions against the 21 sessions three months earlier
    if (q?.values.length > 90) { const v = q.values, x = m.mean(v.slice(-21)), z = m.mean(v.slice(-84, -63)); out[k].ch3 = k === 'us10y' || k === 'vix' ? x - z : Math.log(x / z); out[k].month = null; }
  }
  return out;
}
const spread = (dates, values) => { const a = Array(p.length).fill(NaN); let j = 0, v = NaN; for (let i = 0; i < p.length; i++) { const d = m.iso(start + i * DAY); while (j < dates.length && dates[j] <= d) v = values[j++]; a[i] = v; } return a; };
function renderDrivers() {
  const i = S.i, F = S.F, col = j => F.map(r => r ? r[j] : NaN), rows = [];
  const lean = b => b.episodes < 5 ? 0 : b.up - b.allUp > .08 ? 1 : b.up - b.allUp < -.08 ? -1 : 0;
  const hist = (group, name, vals, read) => { const b = m.baseRate(vals, p, i, 180); rows.push({ group, name, read, lean: lean(b), why: `When this looked similar in the past, Bitcoin was higher six months later ${pct(b.up)} of the time. Normally that is ${pct(b.allUp)}. Seen in ${b.episodes} separate period${b.episodes === 1 ? '' : 's'}.` }); };
  const c = S.fc(180), vs = x => `${pct(Math.abs(Math.exp(x) - 1))} ${x < 0 ? 'below' : 'above'}`;
  rows.push({ group: 'Cycle', name: 'Time since the last halving', read: `Day ${Math.round((S.today - m.utc(m.HALVINGS.at(-1))) / DAY)}`, lean: c.mu > .05 ? 1 : c.mu < -.05 ? -1 : 0, why: 'At this point after the 2012, 2016 and 2020 halvings, Bitcoin moved ' + sgn(Math.exp(c.mu * 2) - 1) + ' on average over the next six months.' });
  hist('Price', 'Price vs. its 200-day average', col(0), vs(F[i][0]));
  hist('Price', 'Price vs. its 200-week average', col(1), vs(F[i][1]));
  hist('Price', 'Price change over 90 days', col(2), sgn(Math.exp(F[i][2]) - 1));
  const rsi = m.rsi(p); hist('Price', 'Bought or sold too fast? (RSI)', rsi, rsi[i].toFixed(0) + ' of 100');
  hist('Price', 'How wild the price swings are', col(4), pct(Math.exp(F[i][4])) + ' a year<small>over the last 30 days</small>');
  hist('Price', 'Price vs. its long-run growth path', S.pl.resid, vs(S.pl.resid[i]));
  rows.at(-1).why += ' That path is drawn with hindsight, so this looks better than it should.';
  // MVRV: price against the average price holders paid. Between updates, today's price over the last known average cost.
  const mv = { dates: [...H.mvrv.dates], values: [...H.mvrv.values] };
  if (live.chain?.mvrv) live.chain.mvrv.dates.forEach((d, k) => { if (d > mv.dates.at(-1)) { mv.dates.push(d); mv.values.push(live.chain.mvrv.values[k]); } });
  const at = Math.round((m.utc(mv.dates.at(-1)) - start) / DAY), ms = spread(mv.dates, mv.values), old = i - at > 3;
  ms.fill(NaN, at + 1); ms[i] = mv.values.at(-1) / p[at] * p[i];
  hist('On-chain', 'Price vs. what holders paid (MVRV)', ms, (old ? 'about ' : '') + ms[i].toFixed(2) + ' times' + (old ? `<small>estimated from ${date(m.utc(mv.dates.at(-1)))} data</small>` : ''));
  const h = live.chain?.hash; if (h) { const g = h.now / h.values.at(-91) - 1; rows.push({ group: 'On-chain', name: 'Computing power behind Bitcoin, 90 days', read: sgn(g), lean: 0, why: 'More computing power (the hash rate) makes the network harder to attack. Shown for context only.' }); }
  const fg = live.mood?.fng; if (fg) hist('Mood', 'Fear and Greed index', spread(fg.dates, fg.values), fg.values.at(-1) + ' of 100');
  if (live.mood?.perp) { const a = live.mood.perp.funding8h * 3 * 365; rows.push({ group: 'Mood', name: 'Cost of betting on a rise (funding rate)', read: sgn(a, 1) + ' a year', lean: 0, why: a < 0 ? 'Traders betting on a fall are paying those betting on a rise.' : 'Traders betting on a rise are paying to hold the position.' }); }
  if (live.mood?.stables) rows.push({ group: 'Mood', name: 'Digital dollars in crypto (stablecoins), 90 days', read: sgn(live.mood.stables.now / live.mood.stables.ago90 - 1, 1), lean: 0, why: `$${Math.round(live.mood.stables.now / 1e9)}bn is held in digital dollars that could be used to buy crypto. Shown for context only.` });
  const lead = S.lead = monthlyLead(), bar = 2 / Math.sqrt(lead.spx.n);
  const mac = (k, name, read) => { const l = lead[k], on = Math.abs(l.lead) > bar; rows.push({ group: 'Economy', name, read: read(l.ch3) + (l.month ? `<small>to ${monthYear(m.utc(l.month))}</small>` : ''), lean: on ? Math.sign(l.lead * l.ch3) : 0, why: on ? `When this rises, Bitcoin has tended to do ${l.lead < 0 ? 'worse' : 'better'} the month after.` : `${l.same > .2 ? 'Often rises and falls with Bitcoin in the same month' : l.same < -.2 ? 'Often moves the opposite way to Bitcoin in the same month' : 'Has had little to do with Bitcoin in the same month'}, ${Math.abs(l.same) > .2 ? 'but' : 'and'} it has not been a reliable hint about the next one.` }); };
  mac('dxy', 'US dollar, 3 months', x => sgn(x, 1)); mac('spx', 'S&amp;P 500, 3 months', x => sgn(x, 1)); mac('us10y', 'US 10-year interest rate, 3 months', x => (x > 0 ? '+' : '−') + Math.abs(x).toFixed(2) + ' pts'); mac('vix', 'Stock market fear (VIX), 3 months', x => (x > 0 ? '+' : '−') + Math.abs(x).toFixed(1)); mac('gold', 'Gold, 3 months', x => sgn(x, 1)); mac('oil', 'Brent oil, 3 months', x => sgn(x, 1));
  rows.push({ group: 'Economy', name: 'Federal Reserve', read: '4.00 to 4.25%<small>raised 9 Dec 2026</small>', lean: 0, why: 'Interest rates are going up. That has happened too few times in Bitcoin’s life to draw a conclusion. In the cycle that included the 2022 rises, Bitcoin fell 77%.' });
  rows.push({ group: 'Economy', name: 'Money in and out of US Bitcoin funds', read: 'about −$1.9bn<small>December, press reports</small>', lean: 0, why: 'Investors have been taking money out. There is no free live source for this, so it is a dated note.' });
  const yr = new Date(S.today + 30 * DAY).getUTCFullYear(), py = H.stocks.pres[(yr - 1) % 4];
  const avgUp = m.mean(H.stocks.pres.map(x => x.up)); rows.push({ group: 'Economy', name: `US election cycle (${yr})`, read: py.name, lean: py.up - avgUp > .08 ? 1 : py.up - avgUp < -.08 ? -1 : 0, why: `The S&amp;P 500 rose in ${pct(py.up)} of these years since 1950, average ${sgn(py.avg)}.` });
  const W = S.wild;
  rows.push({ group: 'Politics', name: 'Congress Bitcoin purchases', read: `${pct(Math.abs(W.congress.now))} ${W.congress.now < 0 ? 'loss' : 'gain'} so far`, lean: 0, why: `${W.congress.under} of ${W.congress.n} purchases are at a loss. ${W.congress.people} members are too few to tell us anything.` });
  const up = rows.filter(r => r.lean > 0).length, dn = rows.filter(r => r.lean < 0).length;
  $('drTitle').textContent = `${up} signs point up, ${dn} point down, and ${rows.length - up - dn} say little`;
  $('tally').innerHTML = [['up', '▲', up, 'point up'], ['none', '', rows.length - up - dn, 'say little'], ['dn', '▼', dn, 'point down']].filter(x => x[2]).map(([c, i, n, t]) => `<div class="${c}" style="flex:${n}"><b>${i} ${n}</b><small>${t}</small></div>`).join('');
  rows.sort((a, b) => Math.abs(b.lean) - Math.abs(a.lean) || b.lean - a.lean);
  const plain = { 'Time since the last halving': 'Days since the last halving', 'Price vs. its 200-day average': 'Price against its last 200 days', 'Price vs. its 200-week average': 'Price against its last four years', 'Price change over 90 days': 'Price change in three months', 'Bought or sold too fast? (RSI)': 'Bought or sold too fast?', 'How wild the price swings are': 'How wild the price swings are', 'Price vs. its long-run growth path': 'Price against its long-run path', 'Price vs. what holders paid (MVRV)': 'Price against what owners paid', 'Fear and Greed index': 'How greedy people are (0 to 100)' };
  const side = (v, cls, title) => { const l = rows.filter(r => r.lean === v); return `<div><h3 class="${cls}">${title}</h3>${l.length ? `<ul class="picks">${l.map(r => `<li><b>${plain[r.name] || r.name}</b> <span>${r.read.replace('<small>', ' <small>')}</span></li>`).join('')}</ul>` : '<p>None right now.</p>'}</div>`; };
  $('drSum').innerHTML = side(1, 'up', '▲ Pointing up') + side(-1, 'down', '▼ Pointing down');
  table('dr', ['Sign', 'Points', 'Right now', 'What the past shows'], rows.map(r => [`${r.name}<small>${r.group}</small>`, r.lean > 0 ? '<span class="up">▲ Up</span>' : r.lean < 0 ? '<span class="down">▼ Down</span>' : '<span class="flat">Neutral</span>', r.read, r.why]), 4);
  $('drNote').textContent = 'Several of these measure almost the same thing: how far the price is from its averages. So do not count them as separate votes. Mixing them into one formula did worse in testing than the halving pattern alone. The zone score at the top uses only the few with the best record, and gives the halving pattern half of the weight.';
  S.zone = m.zone(p, F, i, start, ms, lead); S.mvrvDate = mv.dates.at(-1);
  renderZone(); renderStrip(); renderStocks();
}
// ---------- buy and sell zones ----------
const ZONES = { green: ['Green', 'leans buy', 'g'], yellow: ['Yellow', 'wait', 'y'], red: ['Red', 'leans sell', 'r'] };
function renderZone() {
  const { score, zone, parts } = S.zone, [name, act, cls] = ZONES[zone], W = m.ZONE.weights, now = Math.round(score), R = Z.record[zone], F = S.F[S.i], edge = Math.min(Math.abs(score - m.ZONE.green), Math.abs(score - m.ZONE.red));
  $('zone').className = 'zone ' + cls;
  // simple view: a dial. Half a circle holds the 100 points, red on the left and green on the right.
  const pt = (v, rad) => { const t = Math.PI * (1 - v / 100); return `${(120 + rad * Math.cos(t)).toFixed(1)} ${(118 - rad * Math.sin(t)).toFixed(1)}`; }, arc = (from, to, c) => `<path d="M${pt(from, 98)}A98 98 0 0 1 ${pt(to, 98)}" stroke="var(--${c})"/>`;
  $('dial').innerHTML = `<svg viewBox="0 0 240 132" role="img" aria-label="${name} zone, ${act}. Score ${now} out of 100.">${arc(0, m.ZONE.red - .7, 'zr')}${arc(m.ZONE.red + .7, m.ZONE.green - .7, 'zy')}${arc(m.ZONE.green + .7, 100, 'zg')}<path class="needle" d="M120 118L${pt(score, 76)}"/><circle cx="120" cy="118" r="9"/></svg><div class="dends"><span>Sell</span><span>Buy</span></div><p><b>${act[0].toUpperCase() + act.slice(1)}</b><span>${name} zone, ${now} of 100${edge < 5 ? ', but close to the limit' : ''}</span></p>`;
  $('zName').innerHTML = `<b>${name} zone:</b> ${act}`;
  const pts = k => Math.round(parts[k] * W[k] * 50), say = { cycle: ['the four-year cycle', 'the four-year cycle'], value: ['a cheap price', 'an expensive price'], trend: ['a rising trend', 'a falling trend'], economy: ['the economy', 'the economy'] };
  const pro = Object.keys(say).filter(k => pts(k) > 0).map(k => say[k][0]), con = Object.keys(say).filter(k => pts(k) < 0).map(k => say[k][1]), next = zone !== 'yellow' ? 'yellow' : score > 50 ? 'green' : 'red';
  $('zSay').innerHTML = `<b>Score ${now} of 100${edge < 5 ? `, close to ${next}, so it can change soon` : ''}.</b> ${pro.length ? `Good: ${and(pro)}. ` : ''}${con.length ? `Bad: ${and(con)}. ` : ''}<mark>There is still a ${pct(S.sim.touch(S.cur.low))} chance of a new low</mark> within six months.`;
  $('zMark').style.left = score + '%'; $('zMeter').setAttribute('aria-label', `Score ${now} out of 100, ${name.toLowerCase()} zone. Red up to ${m.ZONE.red}, green from ${m.ZONE.green}.`);
  const vs = x => `${pct(Math.abs(Math.exp(x) - 1))} ${x < 0 ? 'below' : 'above'}`, econ = Object.entries(m.economyLeans(S.lead)).filter(x => x[1]);
  const names = { dxy: 'the dollar', spx: 'the S&P 500', us10y: 'US interest rates', vix: 'stock market fear', gold: 'gold', oil: 'oil' }, list = econ.map(([k, l]) => `${names[k]} (${l > 0 ? 'helps' : 'hurts'})`).join(', ');
  const info = {
    cycle: ['Four-year cycle', `Day ${Math.round((S.today - m.utc(m.HALVINGS.at(-1))) / DAY)} since the halving`],
    value: ['Cheap or expensive', `${vs(F[1])} its 200-week average`],
    trend: ['Price trend', `${sgn(Math.exp(F[2]) - 1)} in 90 days`],
    economy: ['Economy', list ? list[0].toUpperCase() + list.slice(1) : 'No clear signal'],
  };
  $('zParts').innerHTML = Object.entries(info).map(([k, [n, read]]) => { const v = Math.round(parts[k] * W[k] * 50), most = Math.round(W[k] * 500) / 10; return `<div><span>${n}</span><b class="${v > 0 ? 'zg' : v < 0 ? 'zr' : ''}">${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)}<small> of ${Math.round(most)} points</small></b><small>${esc(read)}</small></div>`; }).join('');
  $('zNote').innerHTML = `The score starts at 50, and each part adds or takes away points. It looks 6 to 12 months ahead and says nothing about the coming weeks. Since 2016 this zone came up in ${R.periods} separate periods, and Bitcoin was higher a year later in ${pct(R.h365.up)} of those weeks. For any week, that is ${pct(Z.all.h365.up)}. <a href="#zones">See how the zones did in the past</a>`;
  const bad = live.on && live.ready ? [!live.daily && 'the Bitcoin price history', stale('markets', ['spx', 'dxy']) && 'the stock and dollar prices', stale('chain', ['mvrv']) && 'what holders paid'].filter(Boolean) : [];
  $('zAge').textContent = live.failed ? `Worked out from stored data of ${date(Date.parse(snap.asOf))}, because live data is not available here.` : !live.ready ? 'Updating with live data…'
    : `Worked out at ${new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} from live data. It is worked out again each time you load the page, and every few minutes while it is open. What holders paid is published once a day, latest ${date(m.utc(S.mvrvDate), { day: 'numeric', month: 'short' })}.${bad.length ? ` Not answering just now, so older data is used: ${bad.join(', ')}.` : ''}`;
  renderZoneChart();
}
const stale = (feed, keys) => live[feed].asOf === snap[feed].asOf || keys.some(k => live[feed].errors?.[k]);
function renderZoneChart() {
  const a = index(Z.from), at = k => a + k * Z.step, runs = [], fill = { green: 'var(--zg)', yellow: 'var(--zy)', red: 'var(--zr)' };
  const weeks = [...Z.scores.map((s, k) => [start + at(k) * DAY, m.zoneOf(s)]), [S.today, S.zone.zone]].filter((w, k, all) => k === all.length - 1 || w[0] < S.today);
  weeks.forEach(([t, z], k) => { if (runs.at(-1)?.z !== z) { if (runs.length) runs.at(-1).b = t; runs.push({ z, a: t, b: t }); } else runs.at(-1).b = t; });
  const pts = []; for (let k = a; k < S.i; k += 5) pts.push([start + k * DAY, p[k]]); pts.push([S.today, S.price]);
  const lo = Math.min(...pts.map(q => q[1])) * .8, hi = Math.max(...pts.map(q => q[1])) * 1.25;
  show($('zChart'), () => lines($('zChart'), {
    x: [pts[0][0], S.today], y: [lo, hi], log: true, yt: [1000, 3000, 10000, 30000, 100000], yf: short, xt: Array.from({ length: 12 }, (_, k) => Date.UTC(2017 + k, 0, 1)), xf: t => new Date(t).getUTCFullYear(),
    areas: runs.map(r => ({ pts: [[r.a, lo, hi], [r.b, lo, hi]], fill: `color-mix(in srgb,${fill[r.z]} 38%,transparent)` })), series: [{ pts, color: 'var(--ink)' }],
    tip: t => `${date(t)}\n${usd0(p[Math.min(S.i, Math.round((t - start) / DAY))])}\n${ZONES[weeks.filter(w => w[0] <= t).at(-1)?.[1] || 'green'][0]} zone`,
  }));
}
{
  const r = Z.record, n = x => Math.round(x), chg = x => sgn(x);
  $('zSum').innerHTML = `Partly. Green was a good time to buy in the past. But <mark>it is not proven that trading on the colors beats simply holding</mark>, so use them as a hint, not a rule.`;
  $('zBars').innerHTML = [...Object.keys(ZONES).map(z => `<div class="${ZONES[z][2]}">${bar3(`Bought in ${z}`, r[z].h365.up, pct(r[z].h365.up))}</div>`), bar3('Bought any week', Z.all.h365.up, pct(Z.all.h365.up))].join('');
  $('zSub').textContent = `The same rules were replayed week by week from ${monthYear(m.utc(Z.from))} to ${monthYear(m.utc(Z.to))}, using only what was known at the time. The three zones did behave differently, but the rules were chosen by someone who already knew this history, so expect less from them in the future.`;
  table('zRec', ['Zone', 'Weeks', 'Separate periods', 'Higher 6 months later', 'Typical change', 'Higher 1 year later', 'Typical change'], [...Object.keys(ZONES).map(z => [`<span class="tag ${ZONES[z][2]}">${ZONES[z][0]}</span>`, r[z].weeks, r[z].periods, pct(r[z].h180.up), chg(r[z].h180.median), pct(r[z].h365.up), chg(r[z].h365.median)]), ['Any week', Z.scores.length, '', pct(Z.all.h180.up), chg(Z.all.h180.median), pct(Z.all.h365.up), chg(Z.all.h365.median)]]);
  const deep = Z.dips.reduce((a, b) => b.dip < a.dip ? b : a);
  $('zLimits').innerHTML = [
    `Buying at the first green week and selling at the first red one turned $1 into about $${n(Z.zones.times)}, after ${pct(Z.fee, 1)} fees and before tax. Simply holding gave $${n(Z.hold.times)}. But that is only ${Z.zones.trades} trades, and small changes to the rules gave anything from $${n(Z.variants[0])} to $${n(Z.variants[1])}. So it is not proven that trading the zones beats holding.`,
    `The zones did lose less on the way down. The worst drop was ${pct(-Z.zones.worst)}, against ${pct(-Z.hold.worst)} when holding.`,
    `Green does not mean the bottom is in. After the move into green in ${monthYear(m.utc(deep.date))}, the price fell another ${pct(-deep.dip)} within six months.`,
    `These years hold only about two and a half Bitcoin cycles, and half of the score rests on that cycle repeating. If it stops, the zones will be wrong.`,
    `Fear and Greed gets no points. Buying when people were fearful worked ${pct(Z.fear.buy.up)} of the time over six months, against ${pct(Z.fear.any.up)} normally. Trades by Congress, fund flows and the other signs get none either, because their record is too short or no better than chance.`,
  ].map(x => `<li>${x}</li>`).join('');
}
function renderStrip() {
  const q = live.markets, names = { spx: 'S&P 500', spxFut: 'S&P 500 futures', ndx: 'Nasdaq', dxy: 'US dollar index', us10y: 'US 10-year interest rate', vix: 'Stock market fear (VIX)', gold: 'Gold', oil: 'Brent oil', eth: 'Ether', ibit: 'BlackRock ETF (IBIT)', mstr: 'Strategy (MSTR)' };
  const f = v => v.toLocaleString('en-US', { maximumFractionDigits: v > 1000 ? 0 : 2 });
  const main = ['spx', 'dxy', 'us10y', 'gold'].filter(k => q?.[k]), cells = [...main, ...Object.keys(names).filter(k => !main.includes(k))].map(k => {
    const n = names[k];
    const l = q?.[k]; let price, prev, when;
    if (l) { price = l.price; prev = l.prev; when = new Date(l.time).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } else return '';
    const d = prev ? (k === 'us10y' ? price - prev : price / prev - 1) : null;
    return `<div><small>${esc(n)}</small><b>${f(price)}${k === 'us10y' ? '%' : ''}</b><small>${d == null ? '' : `<span class="${d >= 0 ? 'up' : 'down'}">${k === 'us10y' ? (d >= 0 ? '+' : '−') + Math.abs(d).toFixed(2) + ' pts' : sgn(d, 1)}</span> `}${esc(when)}</small></div>`;
  });
  if (live.mood?.dvol) cells.push(`<div><small>Expected price swings (DVOL)</small><b>${live.mood.dvol.toFixed(0)}%</b><small>a year, from Deribit options</small></div>`);
  $('strip').innerHTML = cells.slice(0, main.length).join(''); $('strip2').innerHTML = cells.slice(main.length).join('');
}
function renderStocks() {
  const st = H.stocks, yr = new Date(S.today + 30 * DAY).getUTCFullYear(), on = (yr - 1) % 4, py = st.pres[on], l = S.lead.spx;
  $('stTitle').textContent = `${yr} is ${py.name === 'Pre-election year' ? 'a pre-election year, historically the best for stocks' : py.name.toLowerCase().replace(/^/, 'an ').replace('an year', 'year').replace('an midterm', 'a midterm')}`;
  $('stSub').innerHTML = `<mark>Bitcoin and US stocks usually move together.</mark> When the S&P 500 (the 500 biggest US companies) moved 1% in a month, Bitcoin moved about ${l.beta.toFixed(1)}%. <b>The worry:</b> stocks are more expensive than in ${pct(st.cape.pct)} of months since 1881, and the US central bank is raising interest rates.`;
  const mx = Math.max(...st.pres.map(x => x.avg));
  $('pres').innerHTML = st.pres.map((x, k) => `<div class="bar${k === on ? ' on' : ''}"><span>${x.name}</span><i style="width:${x.avg / mx * 100}%"></i><span>${sgn(x.avg, 1)}</span></div>`).join('') + `<p class="note">Average change per year, 1950 to 2025, without dividends. Stocks rose in pre-election years ${pct(st.pres[2].up)} of the time.</p>`;
  const qs = st.presQuarter.filter(x => x.y === (on + 1) % 4), qm = Math.max(...qs.map(x => Math.abs(x.avg)));
  $('pres').lastElementChild.textContent += ` Stocks now cost ${st.cape.now.toFixed(0)} times their average yearly profit of the last ten years.`;
  $('presQh').textContent = `The same, by quarter of ${yr}`;
  $('presQ').innerHTML = qs.map(x => `<div class="bar"><span>${['January to March', 'April to June', 'July to Sept', 'Oct to Dec'][x.q - 1]}</span><i style="width:${Math.max(0, x.avg) / qm * 100}%"></i><span>${sgn(x.avg, 1)}</span></div>`).join('') + `<p class="note">Stocks rose in the first quarter of these years ${pct(qs[0].up)} of the time.</p>`;
  $('presBtc').innerHTML = '<table id="pb"></table><p class="note">Halvings happen in US election years, so Bitcoin’s four-year cycle and the US election cycle run on the same schedule. The data cannot tell us which one matters.</p>';
  table('pb', ['Year of term', 'Bitcoin return'], st.pres.map((x, k) => ({ on: k === on, cells: [x.name, st.btcByPresYear[x.name].map(v => `${v.y}: ${v.r > 10 ? '+' + Math.round(v.r * 100).toLocaleString('en-US') + '%' : sgn(v.r)}`).join('<br>')] })));
  const mo = new Date(S.today + 15 * DAY).getUTCMonth();
  show($('seasS'), () => months($('seasS'), st.seasonality.map(x => x.avg), st.seasonality.map(x => x.up), mo));
  show($('seasB'), () => months($('seasB'), st.btcSeasonality.map(x => x.med), st.btcSeasonality.map(x => x.up), mo));
  const M = H.monthly, r = (k, j) => Math.log(M[k][j] / M[k][j - 1]), pts = [];
  for (let j = 13; j < M.dates.length; j++) { const a = [], b = []; for (let q = j - 11; q <= j; q++) { a.push(r('spx', q)); b.push(r('btc', q)); } pts.push([m.utc(M.dates[j]), m.correlation(a, b)]); }
  show($('corr'), () => lines($('corr'), { x: [pts[0][0], pts.at(-1)[0]], y: [-1, 1], yt: [-1, -.5, 0, .5, 1], yf: v => String(v).replace('-', '−'), xt: Array.from({ length: 16 }, (_, k) => Date.UTC(2012 + k, 0, 1)), xf: t => new Date(t).getUTCFullYear(), series: [{ pts, color: 'var(--ink)' }], dots: [{ x: pts.at(-1)[0], y: pts.at(-1)[1], label: pts.at(-1)[1].toFixed(2), dx: -8, anchor: 'end' }], tip: t => { const q = pts.reduce((a, b) => Math.abs(b[0] - t) < Math.abs(a[0] - t) ? b : a); return `12 months to ${monthYear(q[0])}\nLink ${num(q[1], 2)}`; } }));
  table('bears', ['High', 'Bottom', 'Drop', 'Days to the bottom', 'Days to recover'], [...st.bears].reverse().map(b => [date(m.utc(b.peak)), date(m.utc(b.low)), pct(b.drop), b.days, b.recover]));
}

// ---------- Congress ----------
function wildTests() {
  const C = X.congress, i = S.i, now = S.price, first = index(C[0].date), last = index(C.at(-1).date), mid = c => (c.lo + c.hi) / 2;
  const at = C.map(c => index(c.date)), any = h => m.mean(m.after(p, Array.from({ length: last - first + 1 }, (_, k) => first + k), h));
  const congress = { n: C.length, people: new Set(C.map(c => c.who)).size, avg: C.reduce((a, c) => a + mid(c), 0) / C.reduce((a, c, k) => a + mid(c) / p[at[k]], 0), under: at.filter(k => p[k] > now).length, r180: m.mean(m.after(p, at, 180)), any180: any(180) };
  congress.now = now / congress.avg - 1;
  return { congress };
}
const band = (lo, hi) => `${short(+lo.toPrecision(2))} to ${short(+hi.toPrecision(2))}`, near = r => Math.min(S.i, index(r.date)); // reports say $1,001 to $15,000: shown as $1k to $15k
function renderWild() {
  const W = S.wild = wildTests(), g = W.congress, C = X.congress, D = X.congressSales, sum = (a, k) => a.reduce((x, r) => x + r[k], 0), mid = r => (r.lo + r.hi) / 2;
  const who = Object.entries([...C, ...D].reduce((o, r) => { (o[r.who] ??= []).push(r); return o; }, {})).map(([name, v]) => { const b = v.filter(r => r.side === 'P'), s = v.filter(r => r.side === 'S'); return { name, r: v[0], b, s, out: b.length && sum(s, 'hi') >= sum(b, 'hi') && p[near(s.at(-1))], last: v.map(r => r.date).sort().at(-1), avg: b.length && sum(b.map(r => ({ m: mid(r) })), 'm') / b.reduce((x, r) => x + mid(r) / p[near(r)], 0) }; }).sort((a, b) => sum(b.b, 'lo') - sum(a.b, 'lo'));
  $('wiTitle').textContent = `Congress is ${pct(Math.abs(g.now))} ${g.now < 0 ? 'down' : 'up'} on its Bitcoin purchases`;
  $('cgSum').innerHTML = `US politicians must report what they and their close family buy and sell. ${g.people} of them reported buying Bitcoin, at about <b>${usd(g.avg)}</b> on average. <mark>That is too few people to copy.</mark> Best at picking shares since 2025: <b>${esc(X.score[0].who)}</b>. Nancy Pelosi is number ${X.score.findIndex(r => r.who === 'Nancy Pelosi') + 1}.`;
  $('cgStrip').innerHTML = [['Bitcoin purchases', g.n, `by ${g.people} members, ${band(sum(C, 'lo'), sum(C, 'hi'))} in total`], ['Bitcoin sales', D.length, D.length ? `${band(sum(D, 'lo'), sum(D, 'hi'))} in total` : 'none reported'], ['Average price paid', usd(g.avg), `${g.under} of ${g.n} purchases are now at a loss`], ['Six months after buying', sgn(g.r180), `any day in that period: ${sgn(g.any180)}`]].map(x => `<div><small>${x[0]}</small><b>${x[1]}</b><small>${x[2]}</small></div>`).join('');
  $('cgText').textContent = `They ${g.r180 > g.any180 ? 'did pick better days than average over six months' : 'did not pick better days than average'}. Most of the money comes from ${who[0].name} and ${who[1].name}, so read this as a few people’s opinions, not a signal from Congress.`;
  const a = index('2024-10-01'), pts = []; for (let k = a; k <= S.i; k += 2) pts.push([start + k * DAY, p[k]]);
  const ys = pts.map(q => q[1]), xt = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(k => Date.UTC(2024, 9 + k * 3, 1)).filter(t => t < S.today), all = [...C, ...D];
  $('cgKey').innerHTML = '<span><i class="dot"></i>Bought</span><span><i class="dot sold"></i>Sold</span>';
  show($('cg'), () => lines($('cg'), { x: [pts[0][0], S.today], y: [Math.min(...ys) * .9, Math.max(...ys) * 1.06], yt: [40000, 60000, 80000, 100000, 120000], yf: short, xt, xf: t => date(t, { month: 'short', year: '2-digit' }), series: [{ pts, color: 'var(--ink)' }], dots: all.map(r => ({ x: m.utc(r.date), y: p[near(r)], sold: r.side === 'S' })), tip: t => { const c = all.filter(r => Math.abs(m.utc(r.date) - t) < 5 * DAY); return `${date(t)}\n${usd0(p[Math.min(S.i, Math.round((t - start) / DAY))])}` + c.slice(0, 4).map(r => `\n${r.who} ${r.side === 'S' ? 'sold' : 'bought'} ${band(r.lo, r.hi)}`).join(''); } }));
  table('cgWho', ['Member', 'Bought', 'Sold', 'Average price paid', 'Result so far', 'Last trade'], who.map(w => [seat(w.name, w.r), w.b.length ? `${band(sum(w.b, 'lo'), sum(w.b, 'hi'))}<small>${w.b.length} ${w.b.length > 1 ? 'purchases' : 'purchase'}</small>` : 'None', w.s.length ? band(sum(w.s, 'lo'), sum(w.s, 'hi')) : 'None', w.avg ? usd(w.avg) : 'Unknown', w.avg ? updown((w.out || S.price) / w.avg - 1) + (w.out ? '<small>when sold</small>' : '') : 'Unknown', date(m.utc(w.last))]));
}
const seat = (name, r) => `${esc(name)}<small>${r.senate ? 'Senator' : `House, ${esc(r.state)}`}</small>`, updown = x => `<span class="${x < 0 ? 'down' : 'up'}">${sgn(x)}</span>`;
let shown = 'crypto';
function renderTrades() { // changes only when new reports arrive, not with the price
  const T = X.score, best = T.slice(0, 8), rank = T.findIndex(r => r.who === 'Nancy Pelosi'), won = T.filter(r => r.gain > r.spx).length, most = T.filter(r => r.beat > .5).length;
  $('pkTitle').textContent = `${T[0].who} has the best record, and Nancy Pelosi is number ${rank + 1}`;
  $('pkSub').textContent = `We took every share purchase reported since 2025 by the ${T.length} members with at least ten of them, and compared each one with buying the S&P 500 on the same day. ${won} of the ${T.length} are ahead on average, but only ${most} picked winners more than half the time. A few big gains did much of the work.`;
  table('pk', ['', 'Member', 'Purchases', 'Average gain', 'S&amp;P 500, same days', 'Picks that beat the S&amp;P 500', 'Gain if you copied them'], [...best, ...(rank >= 8 ? [T[rank]] : [])].map(r => ({ on: r.who === 'Nancy Pelosi', cells: [T.indexOf(r) + 1, seat(r.who, r), r.n, sgn(r.gain), sgn(r.spx), pct(r.beat), `${sgn(r.copy)}<small>S&amp;P 500: ${sgn(r.copySpx)}</small>`] })), 2);
  $('pkNote').innerHTML = `Prices of ${date(m.utc(X.scoredOn))}. This assumes every purchase was kept until then, counts each one equally and leaves out options, which Pelosi uses a lot. Copying means buying on the day the report was filed. With this many members, some will look skilled by luck alone. Rankings of whole portfolios differ: <a href="https://finviz.com/news/279401/top-10-congress-stock-traders-2025-nancy-pelosi-marjorie-taylor-greene-both-bet-big-on-nvda-but-who-came-out-on-top">Unusual Whales</a> put Warren Davidson first and Pelosi 28th for 2025.`;
  const tabs = { crypto: 'Bitcoin and crypto', pelosi: 'Nancy Pelosi', top: 'Top five pickers' };
  $('ltTabs').innerHTML = Object.entries(tabs).map(([k, n]) => `<button type="button" data-k="${k}" aria-pressed="${k === shown}">${n}</button>`).join('');
  table('lt', ['Member', 'Trade', 'Amount', 'Traded', 'Made public'], X.latest[shown].slice(0, 12).map(r => [seat(r.who, r), `<span class="${r.side === 'S' ? 'down' : 'up'}">${r.side === 'S' ? 'Sold' : 'Bought'}</span> ${esc(r.name)}${r.option ? ' options' : ''}${r.ticker ? `<small>${esc(r.ticker)}</small>` : ''}`, band(r.lo, r.hi), date(m.utc(r.date)), `<a href="${esc(r.url)}">${date(m.utc(r.filed))}</a>`]), 2);
  const paper = X.paper.reduce((a, r) => a + r.n, 0);
  $('cgNote').innerHTML = `From ${X.filings.toLocaleString('en-US')} official <a href="https://disclosures-clerk.house.gov/FinancialDisclosure">House</a> and <a href="https://efdsearch.senate.gov/search/">Senate</a> reports filed from January 2025 to ${date(m.utc(X.through))}. They include trades by husbands, wives and children. Members have up to 45 days to report and give only a price range, so amounts are rough. ${paper} reports were filed on paper and are not counted, mostly from ${X.paper.slice(0, 3).map(r => esc(r.who)).join(', ')}.`;
}
$('ltTabs').onclick = e => { const k = e.target.closest('button')?.dataset.k; if (!k) return; shown = k; renderTrades(); tidy(); $('ltTabs').querySelector(`[data-k=${k}]`).focus(); };
// A daily job on GitHub collects new reports into their own branch, so the page can be fresher than the copy it was published with.
fetch('https://raw.githubusercontent.com/techboidesign/bitcoin-cycle-tracker/congress-data/public/data/congress.json').then(r => r.json()).then(c => { if (!c.btc?.length || !c.score?.length || c.scoredOn <= X.scoredOn) return; listCongress(c); renderWild(); renderDrivers(); renderTrades(); tidy(); }).catch(() => { /* the published copy stays */ });

// ---------- plan and dates ----------
function renderPlan() {
  const { cur, sim, F, i } = S, w200 = S.price / Math.exp(F[i][1]), d200 = S.price / Math.exp(F[i][0]), again = sim.touch(cur.low), deep = sim.touch(cur.top * (1 + S.target));
  $('paths').innerHTML = [
    ['The bottom is behind us', `${100 - Math.round(again * 100)}% chance it stays above ${usd0(cur.low)} for six months`, `That was its lowest daily close so far. If it holds, the past pattern points to the next record high around ${monthYear(S.next.date)}.`, `Bitcoin climbs back above its average price of the last 200 days (${usd(d200)}), and later above that of the last 200 weeks (${usd(w200)}).`, `A day ends below ${usd0(cur.low)}.`],
    ['One more drop', `${pct(again)} chance it falls below ${usd0(cur.low)} within six months`, `It could then slide towards ${usd(cur.top * (1 + S.target))}, which would be in line with past drops. The chance of it going that low is ${pct(deep)}.`, 'It falls below that low while the dollar gets stronger and US stocks get weaker.', 'It climbs back above the old low and stays there for two weeks.'],
    ['The pattern breaks', 'We can’t put a number on this one: four cycles are too few', 'Bitcoin does not recover on schedule. The bottom comes later than ever, or the next high is not a new record.', `Bitcoin is still below its 200-week average (${usd(w200)}) in ${monthYear(cur.topDate + 731 * DAY)}, two years after the high. In every earlier cycle it was back above by then.`, 'A week ends above that average.'],
  ].map((x, k) => `<div><h3>${x[0]}</h3><p>${k < 2 ? `<mark>${x[1]}</mark>` : `<b>${x[1]}</b>`}</p><details class="deep" data-k="${k}"${isOpen('paths', k)}><summary>How to tell</summary><div><p>${x[2]}</p><p><b>Signs it is happening:</b> ${x[3]}</p><p><b>Signs it is not:</b> ${x[4]}</p></div></details></div>`).join('');
  renderBuy();
}
function renderBuy() {
  const b = Math.max(0, +$('budget').value || 0), top = S.cur.top, L = [[S.price, .25, 'Today'], [top * .35, .25, '65% below the high'], [top * (1 + S.target), .25, `${pct(-S.target)} below, in line with past drops`], [top * .233, .25, '77% below, like 2022']].filter((l, k) => !k || l[0] < S.price * .995);
  L.forEach(l => l[1] = 1 / L.length); let usdSum = 0, coin = 0;
  table('buy', ['Buy at', 'Amount', 'Bitcoin you get', 'Average price paid by then', 'Chance it gets there'], L.map((l, k) => { usdSum += b * l[1]; coin += b * l[1] / l[0]; return [`${usd(l[0])}<small>${l[2]}</small>`, usd0(b * l[1]), (b * l[1] / l[0]).toFixed(5), b ? usd(usdSum / coin) : '', k ? pct(S.sim.touch(l[0])) : 'Now']; }));
}
try { $('budget').value = localStorage.getItem('budget') || 1000; } catch { }
$('budget').oninput = () => { try { localStorage.setItem('budget', $('budget').value); } catch { } renderBuy(); };
function renderDates() {
  const blocks = live.chain?.height, next = nextHalving(), { cur, cycles } = S, at = t => p[Math.round((t - start) / DAY)];
  const past = m.HALVINGS.map(x => ({ y: x.slice(0, 4), t: m.utc(x) })).filter(x => at(x.t + 365 * DAY)).map(x => ({ ...x, before: at(x.t) / at(x.t - 365 * DAY) - 1, after: at(x.t + 365 * DAY) / at(x.t) - 1 }));
  const list_ = k => past.map(x => `${x[k] < 0 ? 'down' : 'up'} ${Math.round(Math.abs(x[k]) * 100).toLocaleString('en-US')}% (${x.y})`).join(', '), done = cycles.filter(c => !c.open && c.name !== '2011').map(c => -c.drop);
  const meetings = ['2027-01-27', '2027-03-17', '2027-04-28', '2027-06-09', '2027-07-28', '2027-09-15', '2027-10-27', '2027-11-17'].map(m.utc).filter(t => t >= S.today).slice(0, 3), later = meetings.slice(1).map(t => date(t)).join(' and ');
  const fed = ['The Federal Reserve, or Fed, is the US central bank. Eight times a year it announces whether its main interest rate goes up, goes down or stays the same. That rate steers what people and companies pay to borrow.', ['If the rate goes up, or more rises are hinted at', 'Safe savings pay more, so money tends to leave riskier things like Bitcoin.'], ['If the rate stays the same or goes down', 'Borrowing does not get more expensive, which tends to help Bitcoin.'], ['Keep in mind', 'Prices usually move on the surprise. If everyone already expects the decision, little may happen.']];
  const list = [
    ...meetings.slice(0, 1).map(t => [t, 'The Fed announces its interest rate', `The US central bank decides whether borrowing gets cheaper or more expensive.${later ? ` The next ones are ${later}.` : ''}`, fed]),
    [cur.topDate + 731 * DAY, 'Two years after the record high', 'In every earlier cycle, Bitcoin was already recovering by this point.', ['This is a check on whether the four-year pattern is still alive.', ['If Bitcoin is climbing by then', 'It is on schedule, and the pattern still points to a new record later.'], ['If it is still near its low', 'It would be the slowest recovery so far, and a strong hint that the old pattern has stopped working.']]],
    [next, 'Next halving (estimate)', `The supply of new Bitcoin is cut in half.${blocks ? ` ${(1050000 - blocks).toLocaleString('en-US')} blocks to go.` : ''}`, [`New Bitcoin is paid to the miners who run the network. About every four years that payment halves. This time it drops from about 450 to about 225 new Bitcoin a day. If demand stays the same, less new supply can push the price up.`, ['A year after earlier halvings', `Bitcoin was ${list_('after')}.`], ['If the price is rising before it', `That is normal. In the year before earlier halvings it was ${list_('before')}.`], ['If the price is falling before it', `${past.every(x => x.before > 0) ? 'That would be a first, and' : 'That would be unusual, and'} a warning that the pattern may be breaking.`], ['Do not expect a jump on the day', `Everyone knows the date in advance. Past record highs came ${Math.min(...S.next.sinceHalving)} to ${Math.max(...S.next.sinceHalving)} days later.`]]],
    [S.next.date, 'Next record high, if the pattern repeats', `Three ways of counting point to ${S.next.dates.map(monthYear).join(', ')}.`, [`This is an estimate from past cycles, not a scheduled event. The pattern suggests ${usd(S.next.lo)} to ${usd(S.next.hi)}.`, ['If Bitcoin passes its old record', `The pattern has held again. Be careful, though: after the last three completed cycles peaked, it fell ${pct(Math.min(...done))} to ${pct(Math.max(...done))}.`], ['If it does not get there', `The old record of ${usd0(cur.top)} stays in place, and the four-year pattern has probably stopped working.`]]],
  ].sort((a, b) => a[0] - b[0]);
  $('cal').innerHTML = list.map(([t, title, text, [intro, ...more]]) => { const k = title.replace(/\W/g, ''); return `<details class="deep" data-k="${k}"${isOpen('cal', k)}><summary><span><small>${title.startsWith('Next') ? monthYear(t) : date(t)}</small>${title}</span></summary><div><p><b>${text}</b></p><p>${intro}</p>${more.map(x => `<p><b>${x[0]}:</b> ${x[1]}</p>`).join('')}</div></details>`; }).join('');
}

// ---------- method ----------
{
  const names = { cycle: 'Halving pattern (used here)', drift: 'Trend of the last four years', flat: 'No change', factors: 'Five price signs combined' }, r = Object.fromEntries(BT.rows.map(x => [x.h, x]));
  $('btSum').innerHTML = `<mark>As a rough guide, not a promise.</mark> Bitcoin has only been through four cycles, and any pattern can stop working. In tests, the forecast got the direction a year later right <b>${pct(r[365].models.cycle.hit)}</b> of the time. Just saying “up” every time got <b>${pct(r[365].up)}</b>. For the next month, nothing worked, so ignore short-term predictions.`;
  $('btSub').textContent = `Each method was replayed on ${r[365].n} to ${r[30].n} past dates since ${date(m.utc(BT.from), { month: 'long', year: 'numeric' })}, using only what was known on that day. For the next month, nothing did better than simply expecting a rise, so ignore short-term predictions.`;
  table('bt', ['How often it got the direction right', '30 days', '90 days', '180 days', '1 year', 'Typical miss after 1 year'], [...Object.keys(names).filter(k => k !== 'flat').map(k => ({ on: k === 'cycle', cells: [names[k], ...[30, 90, 180, 365].map(h => pct(r[h].models[k].hit)), '×' + Math.exp(r[365].models[k].mae).toFixed(1)] })), ['Always say “up”', ...[30, 90, 180, 365].map(h => pct(r[h].up)), '×' + Math.exp(r[365].models.flat.mae).toFixed(1)]]);
  $('how').innerHTML = ['The forecast takes Bitcoin’s average move over the same stretch after each earlier halving, then cuts it in half, because each cycle has moved less than the last.', 'The ranges start from how much the price has been swinging lately. They are then widened until they would have been right 8 times out of 10 in the past.', 'The chance of reaching a price comes from 3,000 simulated futures. They reshuffle the daily moves of the last four years around the forecast.', 'A sign only gets an arrow if the past clearly differs from normal: at least 8 percentage points, seen in five or more separate periods. For the economy, the link has to be stronger than luck would usually give.', 'A typical miss of ×1.5 means the real price was usually up to about one and a half times higher or lower than the forecast.', 'Highs and lows use the last price of each day (in UTC), so they differ a little from the most extreme moment of that day.'].map(x => `<li>${x}</li>`).join('');
}
function renderSources() {
  const when = t => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const ok = (o, k) => o?.[k] ? (live.on && o.asOf !== snap[o === live.markets ? 'markets' : o === live.chain ? 'chain' : 'mood'].asOf ? 'Live, ' : 'Snapshot, ') + when(o.asOf) : 'Not answering';
  table('src', ['Data', 'Source', 'State'], [
    ['Bitcoin history', 'Coin Metrics, Bitstamp, Coinbase', date(start) + ' to ' + date(S.today)], ['Bitcoin price', 'Coinbase', live.price ? 'Live' : 'Snapshot, ' + when(snap.asOf)], ['S&amp;P 500, dollar, yields, gold', 'Yahoo Finance', ok(live.markets, 'spx')], ['S&amp;P 500 cycles', 'us-market-data', '1950 to ' + date(m.utc(H.stocks.to))], ['Monthly economy series', 'Fed, CBOE, EIA, Shiller', 'To December 2026'], ['What holders paid (MVRV)', 'Coin Metrics', ok(live.chain, 'mvrv')], ['Blocks, hash rate', 'mempool.space', ok(live.chain, 'height')], ['Fear and Greed', 'alternative.me', ok(live.mood, 'fng')], ['Funding rate, expected swings', 'Deribit', ok(live.mood, 'perp')], ['Stablecoins', 'DefiLlama', ok(live.mood, 'stables')], ['Congress trades', 'Official House and Senate reports', 'To ' + date(m.utc(X.through))],
  ], 2);
}

// ---------- live ----------
function setStatus() { digits('status', live.price ? `${Date.now() - live.tick > 18e4 ? 'Delayed, last price' : 'Live,'} ${new Date(live.tick).toLocaleTimeString('en-GB')}` : live.on ? 'Connecting to live prices' : `Snapshot, ${new Date(snap.asOf).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`); }
async function pullBtc() {
  const last = m.iso(start + (H.btc.close.length - 1) * DAY), d = await api('btc?since=' + last);
  if (d.daily) { const q = [...H.btc.close]; d.daily.dates.forEach((x, k) => { const j = Math.round((m.utc(x) - start) / DAY); if (j <= q.length) q[j] = d.daily.values[k]; }); p = q; live.daily = true; }
  if (d.spot && Date.now() - (live.drawn || 0) > 2e4) { live.price = d.spot.price; live.open = d.spot.open; live.tick = Date.now(); renderPrice(); } // the stream wins while it is running
  setStatus();
}
const every = (s, f) => { const go = () => f().catch(() => { }).finally(() => setTimeout(go, s * 1000)); return f().catch(() => { }).finally(() => setTimeout(go, s * 1000)); };
let wsDelay = 1000;
function socket() {
  const ws = new WebSocket('wss://ws-feed.exchange.coinbase.com');
  ws.onopen = () => { wsDelay = 1000; ws.send(JSON.stringify({ type: 'subscribe', product_ids: ['BTC-USD'], channels: ['ticker'] })); };
  ws.onmessage = e => { const d = JSON.parse(e.data); if (d.type !== 'ticker' || !(+d.price > 0)) return; live.price = +d.price; live.open = +d.open_24h; const now = Date.now(); if (now - (live.drawn || 0) > 900) { live.tick = live.drawn = now; renderPrice(); setStatus(); } };
  ws.onclose = () => { setTimeout(socket, wsDelay); wsDelay = Math.min(6e4, wsDelay * 2); };
}
// ---------- page controls and tidy line endings ----------
function setTheme(c) {
  document.documentElement.dataset.color = c;
  for (const b of $('themes').children) b.setAttribute('aria-pressed', b.dataset.set === c);
}
const menu = open => { $('opts').classList.toggle('open', open); $('optBtn').setAttribute('aria-expanded', open); };
$('themes').onclick = e => { const c = e.target.closest('button')?.dataset.set; if (!c) return; setTheme(c); menu(false); try { localStorage.setItem('color', c); } catch { /* storage blocked: the choice lasts for this visit */ } };
$('optBtn').onclick = () => menu(!$('opts').classList.contains('open'));
setTheme(document.documentElement.dataset.color || 'yellow');
// Simple shows pictures and numbers only, medium adds the words with the details folded away, detailed opens everything.
function setLevel(level) {
  const y = here && here !== links[0] ? $(here.hash.slice(1)) : null;
  document.documentElement.dataset.level = level; full = level === 'detailed';
  for (const d of document.querySelectorAll('main details')) d.open = full;
  for (const b of document.querySelectorAll('.view button')) b.setAttribute('aria-pressed', b.dataset.v === level);
  if (y) y.scrollIntoView({ behavior: 'instant' }); // stay at the same section when the page gets longer or shorter
}
const pick = level => { setLevel(level); try { localStorage.setItem('level', level); } catch { /* the choice lasts for this visit */ } };
for (const el of document.querySelectorAll('.view')) el.onclick = e => { const v = e.target.closest('button')?.dataset.v; if (v) pick(v); };
document.querySelector('.next button').onclick = () => { pick('medium'); scrollTo(0, 0); };
const info = open => { $('info').hidden = !open; $('infoBtn').setAttribute('aria-expanded', open); };
$('infoBtn').onclick = () => info($('info').hidden);
document.addEventListener('click', e => { if (!e.target.closest('#info, #infoBtn')) info(false); if (!e.target.closest('.pick')) menu(false); });
document.addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (!$('info').hidden) { info(false); $('infoBtn').focus(); } if ($('opts').classList.contains('open')) { menu(false); $('optBtn').focus(); } });
// The top bar shows the price once the big one has scrolled away, and the menu marks the section on screen.
const links = [...document.querySelectorAll('#nav a')], bar = document.querySelector('header');
let here;
function onScroll() {
  const edge = bar.offsetHeight, below = id => $(id).getBoundingClientRect().bottom > edge;
  document.body.classList.toggle('past', !below('price'));
  $('toTop').hidden = below('main');
  const end = scrollY > 0 && innerHeight + scrollY >= document.documentElement.scrollHeight - 4; // at the very bottom the last section counts, however short it is
  const now = links.filter(a => $(a.hash.slice(1)).offsetParent && $(a.hash.slice(1)).getBoundingClientRect().top <= (end ? innerHeight : edge + 80)).at(-1) || links[0];
  if (now === here) return;
  for (const a of $('tabs').children) a.dataset.tab === now.dataset.tab ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current');
  here?.removeAttribute('aria-current'); (here = now).setAttribute('aria-current', 'true');
  $('nav').scrollLeft = now.offsetLeft - ($('nav').clientWidth - now.offsetWidth) / 2;
}
// The bottom menu on phones and the top menu on larger screens are plain links, so the browser does the scrolling.
document.addEventListener('click', e => { if (e.target.closest('.tabs a')) menu(false); });
// The "Not financial advice" pop-up. It gets its own step in the history, so the phone's back button closes it.
const about = $('about'); let aboutStep = false;
document.addEventListener('click', e => { if (!e.target.closest('[data-about]')) return; menu(false); aboutStep = true; history.pushState(null, ''); about.showModal(); about.querySelector('.abody').scrollTop = 0; });
$('aboutX').onclick = () => about.close();
about.onclick = e => { if (e.target === about) about.close(); }; // a click beside the box
about.onclose = () => { if (aboutStep) history.back(); };
$('aboutMore').onclick = e => { e.preventDefault(); e.stopPropagation(); aboutStep = false; history.replaceState(null, '', '#method'); about.close(); if (!$('method').offsetParent) pick('medium'); $('method').scrollIntoView(); };
addEventListener('popstate', () => { if (aboutStep) { aboutStep = false; about.close(); } });
addEventListener('scroll', onScroll, { passive: true });
$('toTop').onclick = () => { scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); $('infoBtn').focus({ preventScroll: true }); };
// Join the last words of longer texts so that no line ends up holding a single word.
function tidy() {
  for (const el of document.querySelectorAll('main p, main h1 span, main h2, main li, main td')) {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n, last;
    while ((n = walk.nextNode())) if (n.data.trim()) last = n;
    if (last && last.data.trim().split(/\s+/).length > (el.tagName === 'TD' ? 2 : 5)) last.data = last.data.replace(/ (\S+) (\S+)\s*$/, (all, a, b) => (a + b).length < 9 ? `\u00a0${a}\u00a0${b}` : ` ${a}\u00a0${b}`);
  }
}
new MutationObserver(tidy).observe(document.querySelector('main'), { childList: true, subtree: true });

compute(); renderTrades(); renderSources(); setStatus(); setLevel(document.documentElement.dataset.level); tidy(); onScroll(); if (location.hash) $(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' });
try {
  if (!(await api('status')).ok) throw 0;
  live.on = true; setStatus();
  await Promise.all([every(60, async () => { try { await pullBtc(); } finally { setStatus(); } if (Date.now() - (live.computed || 0) > 29e4) { live.computed = Date.now(); compute(); renderSources(); } }), every(60, async () => { live.markets = { ...live.markets, ...await api('markets') }; renderDrivers(); renderSources(); }), every(600, async () => { live.chain = { ...live.chain, ...await api('chain') }; compute(); renderDates(); renderSources(); }), every(900, async () => { live.mood = { ...live.mood, ...await api('mood') }; renderDrivers(); renderSources(); })]);
  live.ready = true; renderZone(); setStatus(); socket();
} catch { live.failed = true; renderZone(); /* no live endpoints here: the page stays on its snapshot */ }
