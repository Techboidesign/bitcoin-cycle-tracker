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
  for (const d of o.dots || []) s += `<circle cx="${X(d.x)}" cy="${Y(d.y)}" r="5" fill="var(--acc)" stroke="var(--panel)" stroke-width="2"/>` + (d.label ? `<text class="k" x="${X(d.x) + (d.dx || 0)}" y="${Y(d.y) + (d.dy || -12)}" text-anchor="${d.anchor || 'middle'}">${esc(d.label)}</text>` : '');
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
const [H, BT, snap, SKY, X] = await Promise.all(['data/history.json', 'data/backtest.json', 'data/latest.json', 'data/sky.json', 'data/extras.json'].map(u => fetch(u).then(r => r.json())));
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
function renderPrice() {
  const x = live.price ?? S.price, prev = live.open ?? p.at(-2);
  $('price').textContent = usd0(x);
  $('change').textContent = `${sgn(x / prev - 1, 1)} ${live.open ? 'in 24 hours' : 'since the previous daily close'}`;
  renderCalc();
}
function renderNow() {
  const { cur, day, drop, cycles } = S, done = cycles.filter(c => !c.open && c.name !== '2011').map(c => c.days), late = day > Math.max(...done);
  $('finding').textContent = drop >= 0 ? 'Bitcoin is above its 2025 record high' : `Bitcoin is ${pct(-drop)} below its record high`;
  const y = S.fc(365), again = S.sim.touch(cur.low);
  $('story').textContent = `Lowest close since then: ${usd0(cur.low)} on ${date(cur.lowDate)}. The four-year pattern points to about ${usd(y.mid)} in a year.`;
  $('info').innerHTML = `<p>The last three lows came ${Math.min(...done)} to ${Math.max(...done)} days after the record high. Today is day ${day}, so the usual date for the low ${late ? 'has passed' : 'has not passed yet'}.</p><p>A price below ${usd0(cur.low)} within six months is still ${again > .5 ? 'more likely than not' : again > .35 ? 'close to a coin flip' : 'possible'}, at ${pct(again)}.</p>`;
  $('kpis').innerHTML = [['Below the record high', pct(-drop), `High ${usd0(cur.top)}, ${date(cur.topDate)}`], ['Days since the high', day, `Past lows: day ${done.join(', ')}`], ['Chance of being higher in a year', pct(y.up), `Middle estimate ${usd(y.mid)}`], ['Chance of a new low in six months', pct(again), `Below ${usd0(cur.low)}`]].map(k => `<div><dt>${k[0]}</dt><dd>${k[1]}<small>${k[2]}</small></dd></div>`).join('');
  renderPrice();
}
// ---------- calculator: always priced now, always dated today ----------
function renderCalc() {
  const price = live.price ?? S.price, q = Math.max(0, +$('qty').value || 0), inUsd = $('unit').value === 'usd', coins = inUsd ? q / price : q, now = coins * price, N = S.next, y = S.fc(365), k = price / S.price;
  const money = v => usd(coins * v), hold = coins < 100 ? +coins.toPrecision(6) : Math.round(coins), days = (N.date - Date.now()) / DAY, chance = m.probTouch(price, S.cur.top, m.coneVol(p), days);
  $('calcDay').textContent = `today, ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`;
  $('ans').textContent = q ? `It could be worth about ${money(N.price)} at the next record high, around ${monthYear(N.date)}` : 'Enter an amount to see the estimate';
  $('ansSub').textContent = q ? `${inUsd ? `${usd0(q)} buys ${hold} Bitcoin at ${usd0(price)}` : `${hold} Bitcoin costs ${usd0(now)}`}${live.price ? '' : ` (price from ${date(Date.parse(snap.asOf), { day: 'numeric', month: 'long' })})`}. That would be ${(N.price / price).toFixed(1)} times your money if the four-year pattern repeats with smaller gains, as it has so far.` : '';
  const rows = [['Today', price, usd0(now)], ['In one year, middle', y.mid * k, money(y.mid * k)], ['In one year, bad case', y.lo80 * k, money(y.lo80 * k)], ['Back at the 2025 high', S.cur.top, money(S.cur.top)], [`Next high, ${monthYear(N.date)}`, N.price, `${money(N.lo)} to ${money(N.hi)}`, 1], ['After the fall that follows', N.price * (1 + S.after), money(N.price * (1 + S.after))]], top = Math.max(...rows.map(r => r[1]));
  $('cases').innerHTML = q ? rows.map(r => `<div class="bar${r[3] ? ' on' : ''}"><span>${r[0]}</span><i style="width:${r[1] / top * 100}%"></i><span>${r[2]}</span></div>`).join('') : '';
  $('calcNote').textContent = `Not financial advice. This assumes the pattern holds, and it rests on four cycles. Without any pattern, Bitcoin's normal swings alone would get back to the 2025 high by then only about ${pct(chance)} of the time. “Bad case” is the low end of the 80% range. Fees and tax are not included.`;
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
    tip: t => { if (t <= S.today) { const k = Math.round((t - start) / DAY); return `${date(t)}\n${usd0(p[k])}`; } const h = Math.max(1, Math.round((t - S.today) / DAY)), f = S.fc(h); return `${date(t)} (forecast)\nMiddle ${usd(f.mid)}\nHalf of outcomes ${usd(f.lo50)} to ${usd(f.hi50)}\n80% of outcomes ${usd(f.lo80)} to ${usd(f.hi80)}`; },
  }));
  $('mainNote').textContent = `Log scale. Dashed line: middle forecast. Dark and light shading: ranges that held 50% and 80% of past outcomes. A year out the wide range is ${usd(last.lo80)} to ${usd(last.hi80)}.${$('trend').checked ? ` Blue: long-run growth curve with its 5 to 95% band; today's price is lower against it than on ${pct(1 - m.rankPct(S.pl.resid, S.pl.resid.at(-1)))} of days since 2010.` : ''}`;
}
$('trend').onchange = renderMain;

function renderCycle() {
  const cs = S.cycles.slice(1), cur = S.cur, colors = ['var(--c1)', 'var(--c2)', 'var(--c3)', 'var(--acc)'], N = 760;
  $('cycleTitle').textContent = 'Each fall has been shallower than the one before';
  $('cycleSub').textContent = `Falls from the high were ${cs.map(c => pct(-c.drop)).join(', ')}. The line below starts every cycle at its record high, so you can see where this one stands.`;
  const series = cs.map((c, k) => { const pts = []; for (let d = 0; d <= N && c.hi + d <= S.i; d += 3) pts.push([d, p[c.hi + d] / c.top - 1]); if (c.open) pts.push([S.day, S.drop]); return { pts, color: colors[k], w: c.open ? 3 : 2, name: c.name }; });
  $('ddKey').innerHTML = cs.map((c, k) => `<span><i style="background:${colors[k]}"></i>${c.name} high: ${pct(c.drop)} by day ${c.days}</span>`).join('');
  show($('dd'), () => lines($('dd'), {
    x: [0, N], y: [-.92, .02], left: 48, yt: [0, -.2, -.4, -.6, -.8], yf: v => pct(v), xt: [0, 100, 200, 300, 400, 500, 600, 700], xf: v => v ? 'Day ' + v : 'High', series, 
    dots: cs.map(c => ({ x: c.days, y: c.drop })),
    tip: d => { d = Math.round(d); return `Day ${d} after the high\n` + cs.map(c => c.hi + d <= S.i ? `${c.name}: ${pct(p[c.hi + d] / c.top - 1)}` : '').filter(Boolean).join('\n'); },
  }));
  table('cycles', ['High', 'Price', 'Low', 'Price', 'Fall', 'Days high to low', 'Days low to high'], S.cycles.map(c => ({ on: c.open, cells: [date(c.topDate), usd0(c.top), date(c.lowDate) + (c.open ? '<small>lowest so far</small>' : ''), usd0(c.low), pct(c.drop), c.days, c.riseDays ?? ''] })));
  const mine = [80, 73, 65], real = cs.slice(1).map(c => -c.drop * 100);
  $('yours').innerHTML = cs.slice(1).map((c, k) => `<div class="bar"><span>${c.name}, you said</span><i style="width:${mine[k]}%"></i><span>${mine[k]}%</span></div><div class="bar on"><span>${c.name}, measured</span><i style="width:${real[k]}%"></i><span>${real[k].toFixed(1)}%</span></div>`).join('') +
    `<p class="note">You had the pattern right, and the fall this time matches your 65% on daily closes. The two earlier falls were a little deeper than you remembered. Counting the intraday spike to ${usd0(H.intradayLow.price)}, this fall reached ${pct(1 - H.intradayLow.price / H.intradayHigh.price)}. A straight line through the last three completed falls would have pointed to ${pct(-S.target)}, or ${usd(cur.top * (1 + S.target))}.</p>`;
}
function renderForecast() {
  const f = [30, 90, 180, 365].map(S.fc), y = f[3], bt = BT.rows.at(-1);
  $('fcTitle').textContent = `The four-year pattern leans ${y.mu > 0 ? 'up' : 'down'}, with a very wide range`;
  $('fcSub').textContent = `This model repeats what happened at the same point after earlier halvings, at half strength. Tested on ${bt.n} past dates, it called the one-year direction right ${pct(bt.models.cycle.hit)} of the time, against ${pct(bt.up)} for always saying “up”. Those dates overlap and cover only about two and a half cycles.`;
  table('fc', ['By', 'Middle estimate', 'Half of outcomes', '80% of outcomes', 'Chance higher than today'], f.map(q => ({ on: q.h === 365, cells: [`${date(S.today + q.h * DAY)}<small>${q.h} days</small>`, `${usd(q.mid)}<small>${sgn(q.mid / S.price - 1)}</small>`, `${usd(q.lo50)} to ${usd(q.hi50)}`, `${usd(q.lo80)} to ${usd(q.hi80)}`, pct(q.up)] })));
  const L = [[-.65, 'Your figure'], [S.target, 'Trend of past falls'], [-.767, 'Like 2021 to 2022'], [-.838, 'Like 2017 to 2018']];
  $('ladder').innerHTML = L.map(([d, n]) => { const v = S.cur.top * (1 + d), t = v >= S.price ? 1 : S.sim.touch(v); return `<div class="bar${d === -.65 ? ' on' : ''}"><span>${usd(v)}<br><small>${n}, ${pct(-d)}</small></span><i style="width:${Math.max(1, t * 100)}%"></i><span>${pct(t)}</span></div>`; }).join('') + '<p class="note">Chance of touching each price within six months, from 3,000 simulated paths.</p>';
  const N = S.next;
  $('peak').innerHTML = `<p><b class="price" style="font-size:34px">${esc(monthYear(N.date))}</b></p><p>Three clocks agree closely, though they share the same past highs. Low to high took ${N.days.join(', ')} days the last three times, which gives ${monthYear(N.dates[0])}. Halving to high took ${N.sinceHalving.join(', ')} days, which gives ${monthYear(N.dates[1])}. High to high took ${N.highToHigh.join(', ')} days, which gives ${monthYear(N.dates[2])}. A high in 2028 would be early: the halving itself is only due around ${monthYear(nextHalving())}.</p><p>Gains shrink each time: ${S.cycles.filter(c => c.rise).map(c => Math.round(c.rise) + '×').join(', ')} from low to high. Fading them further gives ${usd(N.lo)} to ${usd(N.hi)}.</p><p class="note">Built on a handful of cycles. Treat it as a scenario to watch, not a target. It moves if a lower low appears.</p>`;
}

// ---------- drivers ----------
function monthlyLead() {
  const M = H.monthly, ch = (k, j, l) => k === 'us10y' || k === 'vix' ? M[k][j] - M[k][j - l] : Math.log(M[k][j] / M[k][j - l]);
  const out = {};
  for (const k of ['spx', 'dxy', 'us10y', 'vix', 'gold', 'oil']) {
    const a = [], b = [], c = [], d = []; let lastJ;
    for (let j = 3; j < M.dates.length; j++) { if (M.dates[j] < '2014' || M[k][j] == null) continue; a.push(ch(k, j, 1)); b.push(ch('btc', j, 1)); lastJ = j; if (j + 1 < M.dates.length) { c.push(ch(k, j, 3)); d.push(ch('btc', j + 1, 1)); } }
    out[k] = { same: m.correlation(a, b), lead: m.correlation(c, d), n: a.length, beta: m.ols(a, b).b, ch3: ch(k, lastJ, 3), month: M.dates[lastJ] };
    const q = live.markets?.[k]; // live: average of the last 21 sessions against the 21 sessions three months earlier
    if (q?.values.length > 90) { const v = q.values, x = m.mean(v.slice(-21)), z = m.mean(v.slice(-84, -63)); out[k].ch3 = k === 'us10y' || k === 'vix' ? x - z : Math.log(x / z); out[k].month = null; }
  }
  return out;
}
const spread = (dates, values) => { const a = Array(p.length).fill(NaN); let j = 0, v = NaN; for (let i = 0; i < p.length; i++) { const d = m.iso(start + i * DAY); while (j < dates.length && dates[j] <= d) v = values[j++]; a[i] = v; } return a; };
function renderDrivers() {
  const i = S.i, F = S.F, col = j => F.map(r => r ? r[j] : NaN), rows = [];
  const lean = b => b.episodes < 5 ? 0 : b.up - b.allUp > .08 ? 1 : b.up - b.allUp < -.08 ? -1 : 0;
  const hist = (group, name, vals, read) => { const b = m.baseRate(vals, p, i, 180); rows.push({ group, name, read, lean: lean(b), why: `Six months after similar readings Bitcoin was higher ${pct(b.up)} of the time (normal: ${pct(b.allUp)}). ${b.episodes} separate spells.` }); };
  const c = S.fc(180);
  rows.push({ group: 'Cycle', name: 'Halving clock', read: `Day ${Math.round((S.today - m.utc(m.HALVINGS.at(-1))) / DAY)}`, lean: c.mu > .05 ? 1 : c.mu < -.05 ? -1 : 0, why: 'At this point after the 2012, 2016 and 2020 halvings, the next six months averaged ' + sgn(Math.exp(c.mu * 2) - 1) + '.' });
  hist('Price', '200-day average', col(0), sgn(Math.exp(F[i][0]) - 1) + ' from it');
  hist('Price', '200-week average', col(1), sgn(Math.exp(F[i][1]) - 1) + ' from it');
  hist('Price', '90-day momentum', col(2), sgn(Math.exp(F[i][2]) - 1));
  const rsi = m.rsi(p); hist('Price', 'RSI, 14 days', rsi, rsi[i].toFixed(0));
  hist('Price', 'Volatility, 30 days', col(4), pct(Math.exp(F[i][4])) + ' a year');
  hist('Price', 'Long-run growth curve', S.pl.resid, sgn(Math.exp(S.pl.resid[i]) - 1) + ' from it');
  rows.at(-1).why += ' The curve is fitted with hindsight, so this flatters it.';
  // MVRV: price against the average price holders paid. Between updates, today's price over the last known average cost.
  const mv = { dates: [...H.mvrv.dates], values: [...H.mvrv.values] };
  if (live.chain?.mvrv) live.chain.mvrv.dates.forEach((d, k) => { if (d > mv.dates.at(-1)) { mv.dates.push(d); mv.values.push(live.chain.mvrv.values[k]); } });
  const at = Math.round((m.utc(mv.dates.at(-1)) - start) / DAY), ms = spread(mv.dates, mv.values), old = i - at > 3;
  ms.fill(NaN, at + 1); ms[i] = mv.values.at(-1) / p[at] * p[i];
  hist('On-chain', 'MVRV (price ÷ holders’ average cost)', ms, (old ? 'about ' : '') + ms[i].toFixed(2) + (old ? `<small>estimated from ${date(m.utc(mv.dates.at(-1)))} cost</small>` : ''));
  const h = live.chain?.hash; if (h) { const g = h.now / h.values.at(-91) - 1; rows.push({ group: 'On-chain', name: 'Hash rate, 90 days', read: sgn(g), lean: 0, why: `Network power is ${Math.round(h.now)} EH/s. Context only, no lean assigned.` }); }
  const fg = live.mood?.fng; if (fg) hist('Mood', 'Fear and Greed index', spread(fg.dates, fg.values), fg.values.at(-1) + ' of 100');
  if (live.mood?.perp) { const a = live.mood.perp.funding8h * 3 * 365; rows.push({ group: 'Mood', name: 'Futures funding rate', read: sgn(a, 1) + ' a year', lean: 0, why: a < 0 ? 'Traders betting on a fall are paying those betting on a rise.' : 'Traders betting on a rise are paying to hold the position.' }); }
  if (live.mood?.stables) rows.push({ group: 'Mood', name: 'Stablecoin supply, 90 days', read: sgn(live.mood.stables.now / live.mood.stables.ago90 - 1, 1), lean: 0, why: `$${Math.round(live.mood.stables.now / 1e9)}bn of dollars parked in crypto. Context only.` });
  const lead = S.lead = monthlyLead(), bar = 2 / Math.sqrt(lead.spx.n);
  const mac = (k, name, read) => { const l = lead[k], on = Math.abs(l.lead) > bar; rows.push({ group: 'Economy', name, read: read(l.ch3) + (l.month ? `<small>to ${monthYear(m.utc(l.month))}</small>` : ''), lean: on ? Math.sign(l.lead * l.ch3) : 0, why: on ? `${l.lead < 0 ? 'A rise has tended to come before weaker' : 'A rise has tended to come before stronger'} Bitcoin the following month (correlation ${num(l.lead, 2)}).` : `Moves with Bitcoin in the same month (${num(l.same, 2)}) but has not reliably predicted the next one (${num(l.lead, 2)}).` }); };
  mac('dxy', 'US dollar, 3 months', x => sgn(x, 1)); mac('spx', 'S&amp;P 500, 3 months', x => sgn(x, 1)); mac('us10y', 'US 10-year yield, 3 months', x => (x > 0 ? '+' : '−') + Math.abs(x).toFixed(2) + ' pts'); mac('vix', 'VIX, 3 months', x => (x > 0 ? '+' : '−') + Math.abs(x).toFixed(1)); mac('gold', 'Gold, 3 months', x => sgn(x, 1)); mac('oil', 'Brent oil, 3 months', x => sgn(x, 1));
  rows.push({ group: 'Economy', name: 'Federal Reserve', read: '4.00 to 4.25%<small>raised 9 Dec 2026</small>', lean: 0, why: 'Rates are rising. Too few hiking cycles overlap with Bitcoin to measure a lean. The 2022 one came with a 77% fall.' });
  rows.push({ group: 'Economy', name: 'US Bitcoin ETF flows', read: 'about −$1.9bn<small>December, press reports</small>', lean: 0, why: 'Money has been leaving. There is no free live feed, so this is a dated note.' });
  const yr = new Date(S.today + 30 * DAY).getUTCFullYear(), py = H.stocks.pres[(yr - 1) % 4];
  const avgUp = m.mean(H.stocks.pres.map(x => x.up)); rows.push({ group: 'Economy', name: `S&amp;P 500 term year (${yr})`, read: py.name, lean: py.up - avgUp > .08 ? 1 : py.up - avgUp < -.08 ? -1 : 0, why: `The S&amp;P 500 rose in ${pct(py.up)} of these years since 1950, average ${sgn(py.avg)}.` });
  const W = S.wild, sky = (name, t, read) => rows.push({ group: 'Wildcard', name, read, lean: Math.abs(t.t) > 2 ? Math.sign(t.a - t.b) : 0, why: Math.abs(t.t) > 2 ? 'Beats chance since 2014.' : 'Tested on every day since 2014. No better than chance.' });
  rows.push({ group: 'Wildcard', name: 'Congress Bitcoin purchases', read: `${sgn(W.congress.now)} on average cost`, lean: 0, why: `${W.congress.under} of ${W.congress.n} purchases are at a loss. Four members are too few to give a signal.` });
  sky('Moon phase', W.moon, nextMoon()); sky('Mercury retrograde', W.mercury, W.mercury.active ? 'Active' : 'Not active');
  const up = rows.filter(r => r.lean > 0).length, dn = rows.filter(r => r.lean < 0).length;
  $('drTitle').textContent = `${up} factors lean up, ${dn} lean down, ${rows.length - up - dn} say little`;
  rows.sort((a, b) => Math.abs(b.lean) - Math.abs(a.lean) || b.lean - a.lean);
  table('dr', ['Factor', 'Push', 'Reading now', 'What the past shows'], rows.map(r => [`${r.name}<small>${r.group}</small>`, r.lean > 0 ? '<span class="up">▲ Up</span>' : r.lean < 0 ? '<span class="down">▼ Down</span>' : '<span class="flat">Neutral</span>', r.read, r.why]), 4);
  $('drNote').textContent = 'Several price factors measure nearly the same thing (a price far below its averages), so do not count them as independent votes. Combining them into one formula did worse in testing than the halving clock alone. See Method.';
  renderStrip(); renderStocks();
}
function renderStrip() {
  const q = live.markets, names = { spx: 'S&P 500', spxFut: 'S&P 500 futures', ndx: 'Nasdaq', dxy: 'US dollar index', us10y: 'US 10-year yield', vix: 'VIX', gold: 'Gold', oil: 'Brent oil', eth: 'Ether', ibit: 'BlackRock ETF (IBIT)', mstr: 'Strategy (MSTR)' };
  const f = v => v.toLocaleString('en-US', { maximumFractionDigits: v > 1000 ? 0 : 2 });
  const cells = Object.entries(names).map(([k, n]) => {
    const l = q?.[k]; let price, prev, when;
    if (l) { price = l.price; prev = l.prev; when = new Date(l.time).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } else return '';
    const d = prev ? (k === 'us10y' ? price - prev : price / prev - 1) : null;
    return `<div><small>${esc(n)}</small><b>${f(price)}${k === 'us10y' ? '%' : ''}</b><small>${d == null ? '' : `<span class="${d >= 0 ? 'up' : 'down'}">${k === 'us10y' ? (d >= 0 ? '+' : '−') + Math.abs(d).toFixed(2) + ' pts' : sgn(d, 1)}</span> `}${esc(when)}</small></div>`;
  });
  if (live.mood?.dvol) cells.push(`<div><small>Expected volatility (DVOL)</small><b>${live.mood.dvol.toFixed(0)}%</b><small>Deribit options</small></div>`);
  $('strip').innerHTML = cells.join('');
}
function renderStocks() {
  const st = H.stocks, yr = new Date(S.today + 30 * DAY).getUTCFullYear(), on = (yr - 1) % 4, py = st.pres[on], l = S.lead.spx;
  $('stTitle').textContent = `${yr} is ${py.name === 'Pre-election year' ? 'a pre-election year, historically the best for stocks' : py.name.toLowerCase().replace(/^/, 'an ').replace('an year', 'year').replace('an midterm', 'a midterm')}`;
  $('stSub').textContent = `Bitcoin and the S&P 500 usually move together: a 1% monthly move in stocks has come with about ${l.beta.toFixed(1)}% in Bitcoin (correlation ${num(l.same, 2)} since 2014). The caution is price. US stocks trade at ${st.cape.now.toFixed(0)} times ten-year average earnings, higher than in ${pct(st.cape.pct)} of months since 1881, while the Fed is raising rates.`;
  const mx = Math.max(...st.pres.map(x => x.avg));
  $('pres').innerHTML = st.pres.map((x, k) => `<div class="bar${k === on ? ' on' : ''}"><span>${x.name}</span><i style="width:${x.avg / mx * 100}%"></i><span>${sgn(x.avg, 1)}</span></div>`).join('') + `<p class="note">Average price return, 1950 to 2025. Pre-election years rose ${pct(st.pres[2].up)} of the time.</p>`;
  const qs = st.presQuarter.filter(x => x.y === (on + 1) % 4), qm = Math.max(...qs.map(x => Math.abs(x.avg)));
  $('presQh').textContent = `The same, by quarter of ${yr}`;
  $('presQ').innerHTML = qs.map(x => `<div class="bar"><span>${['January to March', 'April to June', 'July to Sept', 'Oct to Dec'][x.q - 1]}</span><i style="width:${Math.max(0, x.avg) / qm * 100}%"></i><span>${sgn(x.avg, 1)}</span></div>`).join('') + `<p class="note">The first quarter of these years rose ${pct(qs[0].up)} of the time.</p>`;
  $('presBtc').innerHTML = '<table id="pb"></table><p class="note">Halvings fall in election years, so Bitcoin’s four-year cycle and the US political cycle are the same clock. The data cannot say which one drives it.</p>';
  table('pb', ['Year of term', 'Bitcoin return'], st.pres.map((x, k) => ({ on: k === on, cells: [x.name, st.btcByPresYear[x.name].map(v => `${v.y}: ${v.r > 10 ? '+' + Math.round(v.r * 100).toLocaleString('en-US') + '%' : sgn(v.r)}`).join('<br>')] })));
  const mo = new Date(S.today + 15 * DAY).getUTCMonth();
  show($('seasS'), () => months($('seasS'), st.seasonality.map(x => x.avg), st.seasonality.map(x => x.up), mo));
  show($('seasB'), () => months($('seasB'), st.btcSeasonality.map(x => x.med), st.btcSeasonality.map(x => x.up), mo));
  const M = H.monthly, r = (k, j) => Math.log(M[k][j] / M[k][j - 1]), pts = [];
  for (let j = 13; j < M.dates.length; j++) { const a = [], b = []; for (let q = j - 11; q <= j; q++) { a.push(r('spx', q)); b.push(r('btc', q)); } pts.push([m.utc(M.dates[j]), m.correlation(a, b)]); }
  show($('corr'), () => lines($('corr'), { x: [pts[0][0], pts.at(-1)[0]], y: [-1, 1], yt: [-1, -.5, 0, .5, 1], yf: v => String(v).replace('-', '−'), xt: Array.from({ length: 16 }, (_, k) => Date.UTC(2012 + k, 0, 1)), xf: t => new Date(t).getUTCFullYear(), series: [{ pts, color: 'var(--ink)' }], dots: [{ x: pts.at(-1)[0], y: pts.at(-1)[1], label: pts.at(-1)[1].toFixed(2), dx: -8, anchor: 'end' }], tip: t => { const q = pts.reduce((a, b) => Math.abs(b[0] - t) < Math.abs(a[0] - t) ? b : a); return `12 months to ${monthYear(q[0])}\nCorrelation ${q[1].toFixed(2)}`; } }));
  table('bears', ['High', 'Low', 'Fall', 'Days to low', 'Days to recover'], [...st.bears].reverse().map(b => [date(m.utc(b.peak)), date(m.utc(b.low)), pct(b.drop), b.days, b.recover]));
}

// ---------- Congress and astrology ----------
function wildTests() {
  const C = X.congress, i = S.i, now = S.price, first = index(C[0].date), last = index(C.at(-1).date), mid = c => (c.lo + c.hi) / 2;
  const at = C.map(c => index(c.date)), any = h => m.mean(m.after(p, Array.from({ length: last - first + 1 }, (_, k) => first + k), h));
  const congress = { n: C.length, people: new Set(C.map(c => c.who)).size, avg: C.reduce((a, c) => a + mid(c), 0) / C.reduce((a, c, k) => a + mid(c) / p[at[k]], 0), under: at.filter(k => p[k] > now).length, r180: m.mean(m.after(p, at, 180)), any180: any(180) };
  congress.now = now / congress.avg - 1;
  const from = index('2014-01-01'), pick = a => a.map(index).filter(k => k >= from && k <= i), full = m.after(p, pick(SKY.full), 7), fresh = m.after(p, pick(SKY.new), 7);
  const inside = key => { const on = new Set(); SKY[key].forEach(([a, b]) => { for (let k = index(a); k <= index(b); k++) on.add(k); }); const A = [], B = []; for (let k = from; k <= i; k++) (on.has(k) ? A : B).push(p[k] / p[k - 1] - 1); return { a: m.mean(A) * 30, b: m.mean(B) * 30, t: m.tStat(A, B), n: A.length, active: on.has(i) }; };
  return { congress, moon: { a: m.mean(full), b: m.mean(fresh), t: m.tStat(full, fresh), n: full.length }, mercury: inside('mercury'), saturn: inside('saturn'), mars: inside('mars') };
}
function renderWild() {
  const W = S.wild = wildTests(), g = W.congress, C = X.congress, tests = [W.moon, W.mercury, W.saturn, W.mars], pass = tests.filter(t => Math.abs(t.t) > 2).length;
  $('wiTitle').textContent = `Congress is ${pct(Math.abs(g.now))} ${g.now < 0 ? 'down' : 'up'} on its Bitcoin, and the stars ${pass ? 'pass ' + pass + ' of 4 tests' : 'fail all four tests'}`;
  $('cgStrip').innerHTML = [['Disclosed purchases', g.n, `by ${g.people} members, no sales`], ['Average price paid', usd(g.avg), 'weighted by the middle of each range'], ['Purchases now at a loss', `${g.under} of ${g.n}`, `at ${usd0(S.price)}`], ['Six months after buying', sgn(g.r180), `any day in that period: ${sgn(g.any180)}`]].map(x => `<div><small>${x[0]}</small><b>${x[1]}</b><small>${x[2]}</small></div>`).join('');
  $('cgText').textContent = `They ${g.r180 > g.any180 ? 'did pick better days than average over six months' : 'did not pick better days than average'}, but the list shows no sales before the fall. ${C.filter(c => c.who === 'David McCormick').length} of the ${g.n} purchases are one senator, mostly buying the early 2025 dip, so this is closer to four opinions than ${g.n}. On ordinary shares, a study of 4,967 purchases by Congress found the typical one trailed the S&P 500 by 3.5 points after six months.`;
  const a = index('2024-10-01'), pts = []; for (let k = a; k <= S.i; k += 2) pts.push([start + k * DAY, p[k]]);
  const ys = pts.map(q => q[1]), xt = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(k => Date.UTC(2024, 9 + k * 3, 1)).filter(t => t < S.today);
  show($('cg'), () => lines($('cg'), { x: [pts[0][0], S.today], y: [Math.min(...ys) * .9, Math.max(...ys) * 1.06], yt: [40000, 60000, 80000, 100000, 120000], yf: short, xt, xf: t => date(t, { month: 'short', year: '2-digit' }), series: [{ pts, color: 'var(--ink)' }], dots: C.map(c => ({ x: m.utc(c.date), y: p[index(c.date)] })), tip: t => { const near = C.filter(c => Math.abs(m.utc(c.date) - t) < 5 * DAY); return `${date(t)}\n${usd0(p[Math.min(S.i, Math.round((t - start) / DAY))])}` + near.slice(0, 4).map(c => `\n${c.who}: ${usd0(c.lo)} to ${usd0(c.hi)}`).join(''); } }));
  $('cgNote').innerHTML = `The dots are disclosed purchases of the IBIT and BITB funds, collected by <a href="https://www.capitolexposed.com/crypto">CapitolExposed</a> (checked 25 Dec 2026, the list may be incomplete). Members can wait up to 45 days to report, so the public sees trades late. Share study: <a href="https://www.yieldtheory.app/research/does-copying-congress-stock-trades-work">Yield Theory</a>. On 9 Dec 2026 the House voted 296 to 126 to stop members buying shares. The bill does not mention crypto, and the Senate has not acted.`;
  const v = t => Math.abs(t.t) > 2 ? '<b>Beats chance</b>' : 'No better than chance';
  table('sky', ['Rule', 'When it applies', 'Otherwise', 'Now', 'Verdict'], [['Rises after a full moon, tops at a new moon<small>Maren Altman’s rule, next 7 days</small>', sgn(W.moon.a, 1), sgn(W.moon.b, 1), nextMoon(), v(W.moon)], ...[['mercury', 'Mercury retrograde<small>average month</small>'], ['saturn', 'Saturn at a hard angle to Bitcoin’s birth chart<small>average month</small>'], ['mars', 'Mars at a hard angle to Bitcoin’s birth chart<small>average month</small>']].map(([k, n]) => [n, sgn(W[k].a, 1), sgn(W[k].b, 1), W[k].active ? 'Active' : nextSpan(k), v(W[k])])]);
  $('asText').textContent = `The best known is Maren Altman, who became known on TikTok and Twitter for reading Bitcoin’s “birth chart” (3 January 2009, its first block). Her rules can be tested, so here they are, against every day since 2014.`;
  table('calls', ['Astrologer', 'Said', 'Bitcoin over that stretch', 'Result'], X.calls.map(c => [`<a href="${esc(c.url)}">${esc(c.who)}</a><small>${c.when}</small>`, esc(c.call), `${usd0(p[index(c.from)])} to ${usd0(p[index(c.to)])}<small>${date(m.utc(c.from))} to ${date(m.utc(c.to))}</small>`, c.verdict === 'Hit' ? '<span class="up">Hit</span>' : c.verdict === 'Miss' ? '<span class="down">Miss</span>' : '<span class="flat">Unclear</span>']), 4);
  const n = k => X.calls.filter(c => c.verdict === k).length;
  $('asNote').innerHTML = `${n('Hit')} hits, ${n('Miss')} misses and ${n('Unclear')} too vague to score, which is what guessing looks like. These are the dated calls found in articles, not a full record. Still to come: Rowan Hogg likes May 2027, and <a href="https://www.jessicaadams.com/2026/12/06/blog/bitcoin-in-astrology-2027-2030/">Jessica Adams</a> marks April 2028 to May 2030 as Bitcoin’s big window, which happens to contain the date the cycle points to.`;
}
const nextMoon = () => { const t = m.iso(S.today), f = SKY.full.find(d => d >= t), n = SKY.new.find(d => d >= t); return !f || !n ? '' : f < n ? `Full moon ${date(m.utc(f))}` : `New moon ${date(m.utc(n))}`; };
const nextSpan = k => { const s = SKY[k].find(x => x[0] > m.iso(S.today)); return s ? `Next from ${date(m.utc(s[0]))}` : ''; };

// ---------- plan and dates ----------
function renderPlan() {
  const { cur, sim, F, i } = S, w200 = S.price / Math.exp(F[i][1]), d200 = S.price / Math.exp(F[i][0]), again = sim.touch(cur.low), deep = sim.touch(cur.top * (1 + S.target));
  $('paths').innerHTML = [
    [`The low is in`, `${pct(1 - again)} chance of no lower close in six months`, `${usd0(cur.low)} holds. The past pattern then points to ${monthYear(S.next.date)} for the next high.`, `Daily closes back above the 200-day average (${usd(d200)}), then the 200-week average (${usd(w200)}).`, `A daily close under ${usd0(cur.low)}.`],
    [`One more leg down`, `${pct(again)} chance of a lower low in six months`, `Price breaks ${usd0(cur.low)} and heads for ${usd(cur.top * (1 + S.target))}, the trend of past falls (${pct(deep)} chance of touching it).`, `A close under the low while the dollar keeps rising and the S&amp;P 500 weakens.`, `Two weeks back above the broken low.`],
    [`The cycle breaks`, `Cannot be measured from four cycles`, `No recovery on schedule. The low comes later than ever, or the next high is not a new record.`, `Still under the 200-week average (${usd(w200)}) by ${monthYear(cur.topDate + 731 * DAY)}, two years after the high. Every earlier cycle was back above it by then.`, `A weekly close above it.`],
  ].map(x => `<div><h3>${x[0]}</h3><p><b>${x[1]}</b></p><p>${x[2]}</p><p><b>Confirms it:</b> ${x[3]}</p><p><b>Rules it out:</b> ${x[4]}</p></div>`).join('');
  renderBuy();
}
function renderBuy() {
  const b = Math.max(0, +$('budget').value || 0), top = S.cur.top, L = [[S.price, .25, 'Today'], [top * .35, .25, '65% below the high'], [top * (1 + S.target), .25, `${pct(-S.target)} below, trend of past falls`], [top * .233, .25, '77% below, like 2022']].filter((l, k) => !k || l[0] < S.price * .995);
  L.forEach(l => l[1] = 1 / L.length); let usdSum = 0, coin = 0;
  table('buy', ['Buy at', 'Amount', 'Bitcoin', 'Average cost if filled', 'Chance in six months'], L.map((l, k) => { usdSum += b * l[1]; coin += b * l[1] / l[0]; return [`${usd(l[0])}<small>${l[2]}</small>`, usd0(b * l[1]), (b * l[1] / l[0]).toFixed(5), b ? usd(usdSum / coin) : '', k ? pct(S.sim.touch(l[0])) : 'Now']; }));
}
try { $('budget').value = localStorage.getItem('budget') || 1000; } catch { }
$('budget').oninput = () => { try { localStorage.setItem('budget', $('budget').value); } catch { } renderBuy(); };
function renderDates() {
  const h = live.chain?.height, next = nextHalving();
  const fomc = ['2027-01-27', '2027-03-17', '2027-04-28', '2027-06-09', '2027-07-28', '2027-09-15', '2027-10-27', '2027-11-17'].map(d => [m.utc(d), 'Fed rate decision', 'Markets move on surprises here. Rising rates have been a headwind.']);
  const list = [...fomc.filter(x => x[0] >= S.today).slice(0, 3), [S.cur.topDate + 731 * DAY, 'Two years after the high', 'Every earlier cycle had already turned up by this point.'], [next, 'Next halving (estimate)', h ? `${(1050000 - h).toLocaleString('en-US')} blocks to go. New supply drops to 1.5625 BTC a block.` : 'New supply drops to 1.5625 BTC a block.'], [S.next.date, 'Next high, if the pattern repeats', `The average of three clocks. They point to ${S.next.dates.map(monthYear).join(', ')}.`]].sort((a, b) => a[0] - b[0]);
  $('cal').innerHTML = list.map(x => `<li><b>${x[1].startsWith('Next') ? monthYear(x[0]) : date(x[0])}</b><span><b>${x[1]}</b><br>${x[2]}</span></li>`).join('');
}

// ---------- method ----------
{
  const names = { cycle: 'Halving clock (used here)', drift: 'Trend of the last four years', flat: 'No change', factors: 'Five price factors combined' }, r = Object.fromEntries(BT.rows.map(x => [x.h, x]));
  $('btSub').textContent = `Each model was replayed on ${r[365].n} to ${r[30].n} past dates since ${date(m.utc(BT.from), { month: 'long', year: 'numeric' })}, seeing only what was known on that day. Within a month nothing beat simply expecting a rise, so ignore short-term calls.`;
  table('bt', ['Direction called right', '30 days', '90 days', '180 days', '1 year', 'Typical miss, 1 year'], [...Object.keys(names).filter(k => k !== 'flat').map(k => ({ on: k === 'cycle', cells: [names[k], ...[30, 90, 180, 365].map(h => pct(r[h].models[k].hit)), '×' + Math.exp(r[365].models[k].mae).toFixed(1)] })), ['Always say “up”', ...[30, 90, 180, 365].map(h => pct(r[h].up)), '×' + Math.exp(r[365].models.flat.mae).toFixed(1)]]);
  $('how').innerHTML = ['The forecast averages Bitcoin’s move over the same stretch after each earlier halving, then halves it because each cycle has moved less than the last.', 'Ranges start from recent volatility and are widened until they would have held 80% of past outcomes.', 'The chance of touching a price comes from 3,000 paths built by reshuffling the last four years of daily moves around that forecast.', 'A factor gets an arrow only if past outcomes differ from normal by at least 8 points across five or more separate spells, or, for the economy, if the link is stronger than chance would usually give.', 'Highs and lows use daily closing prices in UTC, so they differ slightly from intraday records.'].map(x => `<li>${x}</li>`).join('');
}
function renderSources() {
  const when = t => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const ok = (o, k) => o?.[k] ? (live.on && o.asOf !== snap[o === live.markets ? 'markets' : o === live.chain ? 'chain' : 'mood'].asOf ? 'Live, ' : 'Snapshot, ') + when(o.asOf) : 'Not answering';
  table('src', ['Data', 'Source', 'State'], [
    ['Bitcoin history', 'Coin Metrics, Bitstamp, Coinbase', date(start) + ' to ' + date(S.today)], ['Bitcoin price', 'Coinbase', live.price ? 'Live' : 'Snapshot, ' + when(snap.asOf)], ['S&amp;P 500, dollar, yields, gold', 'Yahoo Finance', ok(live.markets, 'spx')], ['S&amp;P 500 cycles', 'us-market-data', '1950 to ' + date(m.utc(H.stocks.to))], ['Monthly economy series', 'Fed, CBOE, EIA, Shiller', 'To December 2026'], ['MVRV', 'Coin Metrics', ok(live.chain, 'mvrv')], ['Blocks, hash rate', 'mempool.space', ok(live.chain, 'height')], ['Fear and Greed', 'alternative.me', ok(live.mood, 'fng')], ['Funding, expected volatility', 'Deribit', ok(live.mood, 'perp')], ['Stablecoins', 'DefiLlama', ok(live.mood, 'stables')], ['Congress purchases', 'CapitolExposed', 'Checked 25 Dec 2026'], ['Moon and planets', 'Calculated', 'To 2031'],
  ], 2);
}

// ---------- live ----------
function setStatus() { $('status').textContent = live.price ? `${Date.now() - live.tick > 18e4 ? 'Delayed, last price' : 'Live,'} ${new Date(live.tick).toLocaleTimeString('en-GB')}` : live.on ? 'Connecting to live prices' : `Snapshot, ${new Date(snap.asOf).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`; }
async function pullBtc() {
  const last = m.iso(start + (H.btc.close.length - 1) * DAY), d = await api('btc?since=' + last);
  if (d.daily) { const q = [...H.btc.close]; d.daily.dates.forEach((x, k) => { const j = Math.round((m.utc(x) - start) / DAY); if (j <= q.length) q[j] = d.daily.values[k]; }); p = q; }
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
$('themes').onclick = e => { const c = e.target.dataset.set; if (!c) return; setTheme(c); try { localStorage.setItem('color', c); } catch { /* storage blocked: the choice lasts for this visit */ } };
setTheme(document.documentElement.dataset.color || 'red');
const info = open => { $('info').hidden = !open; $('infoBtn').setAttribute('aria-expanded', open); };
$('infoBtn').onclick = () => info($('info').hidden);
document.addEventListener('click', e => { if (!e.target.closest('#info, #infoBtn')) info(false); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('info').hidden) { info(false); $('infoBtn').focus(); } });
// Join the last words of longer texts so that no line ends up holding a single word.
function tidy() {
  for (const el of document.querySelectorAll('main p, main h1 span, main h2, main li, main td')) {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n, last;
    while ((n = walk.nextNode())) if (n.data.trim()) last = n;
    if (last && last.data.trim().split(/\s+/).length > (el.tagName === 'TD' ? 2 : 5)) last.data = last.data.replace(/ (\S+) (\S+)\s*$/, (all, a, b) => (a + b).length < 9 ? `\u00a0${a}\u00a0${b}` : ` ${a}\u00a0${b}`);
  }
}
new MutationObserver(tidy).observe(document.querySelector('main'), { childList: true, subtree: true });

compute(); renderSources(); setStatus(); tidy();
try {
  if (!(await api('status')).ok) throw 0;
  live.on = true; setStatus();
  await Promise.all([every(60, async () => { try { await pullBtc(); } finally { setStatus(); } if (Date.now() - (live.computed || 0) > 29e4) { live.computed = Date.now(); compute(); renderSources(); } }), every(60, async () => { live.markets = { ...live.markets, ...await api('markets') }; renderDrivers(); renderSources(); }), every(600, async () => { live.chain = { ...live.chain, ...await api('chain') }; compute(); renderDates(); renderSources(); }), every(900, async () => { live.mood = { ...live.mood, ...await api('mood') }; renderDrivers(); renderSources(); })]);
  setStatus(); socket();
} catch { /* no live endpoints here: the page stays on its snapshot */ }
