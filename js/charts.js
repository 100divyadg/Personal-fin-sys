/* Two small SVG charts, drawn at the width they are given, with hover. */
(function () {
'use strict';
const C = Core, esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const nice = m => { const p = 10 ** Math.floor(Math.log10(m || 1)), f = m / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; };
const axis = max => { const s = nice(max / 3), t = []; for (let v = 0; v < max + s * .999; v += s) t.push(v); return t; };
function hover(el, n, at, html, guide) {
  const tip = document.createElement('div'); tip.className = 'tip'; tip.hidden = true; el.append(tip);
  const svg = el.querySelector('svg');
  const show = e => {
    const b = svg.getBoundingClientRect(), px = e.clientX - b.left; let i = 0, best = 1e9;
    for (let k = 0; k < n; k++) { const d = Math.abs(at(k) - px); if (d < best) { best = d; i = k; } }
    tip.innerHTML = html(i); tip.hidden = false; if (guide) guide(i);
    tip.style.transform = 'translate(' + Math.max(0, Math.min(b.width - tip.offsetWidth, at(i) + (at(i) > b.width / 2 ? -tip.offsetWidth - 12 : 12))) + 'px,' + 6 + 'px)';
  };
  const hide = () => { tip.hidden = true; if (guide) guide(-1); };
  svg.onpointermove = show; svg.onpointerdown = show; svg.onpointerleave = hide;
}
/* lines:[{name,color,vals,width,area}], x:i=>label, xt:[indexes to label], mark:{v,name} */
function line(el, { lines, n, x, xt, mark, h = 220, label, surface = 'var(--bg)', grid = 'var(--line)', guideColor = 'var(--soft)' }) {
  const w = el.clientWidth; if (!w) return;
  const top = Math.max(...lines.flatMap(l => l.vals), mark ? mark.v : 0, 1), ticks = axis(top * 1.02), max = ticks[ticks.length - 1];
  const L = 48, R = 10, T = 14, B = 26, X = i => L + (w - L - R) * (n > 1 ? i / (n - 1) : .5), Y = v => T + (h - T - B) * (1 - Math.max(0, v) / max);
  let s = ticks.map(t => `<line x1="${L}" x2="${w - R}" y1="${Y(t)}" y2="${Y(t)}" stroke="${grid}"/><text x="${L - 8}" y="${Y(t) + 4}" text-anchor="end">${t ? esc(C.short(t)) : '0'}</text>`).join('');
  s += xt.map((i, k) => `<text x="${X(i)}" y="${h - 6}" text-anchor="${k === 0 ? 'start' : k === xt.length - 1 ? 'end' : 'middle'}">${esc(x(i))}</text>`).join('');
  if (mark) s += `<line x1="${L}" x2="${w - R}" y1="${Y(mark.v)}" y2="${Y(mark.v)}" stroke="${guideColor}" stroke-width="1.5" stroke-dasharray="6 4"/><text x="${L + 6}" y="${Y(mark.v) - 6}">${esc(mark.name + ' ' + C.short(mark.v))}</text>`;
  for (const l of lines) {
    if (!l.vals.length) continue; const pts = l.vals.map((v, i) => X(i) + ',' + Y(v)).join(' '), e = l.vals.length - 1;
    if (l.area) s += `<polygon points="${X(0)},${Y(0)} ${pts} ${X(e)},${Y(0)}" fill="${l.color}" opacity=".14"/>`;
    s += `<polyline points="${pts}" fill="none" stroke="${l.color}" stroke-width="${l.width || 2}" stroke-linejoin="round" stroke-linecap="round"/>`;
    if (l.dot) s += `<circle cx="${X(e)}" cy="${Y(l.vals[e])}" r="6" fill="${l.color}" stroke="${surface}" stroke-width="2"/>`;
  }
  s += `<line class="g" y1="${T}" y2="${h - B}" stroke="${guideColor}" visibility="hidden"/>`;
  el.innerHTML = `<svg height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}">${s}</svg>`;
  const g = el.querySelector('.g');
  hover(el, n, X, i => esc(x(i)) + lines.filter(l => l.vals[i] != null).map(l => '<br>' + esc(l.name) + ': <b>' + esc(C.inr(l.vals[i])) + '</b>').join(''),
    i => { if (i < 0) return g.setAttribute('visibility', 'hidden'); g.setAttribute('x1', X(i)); g.setAttribute('x2', X(i)); g.setAttribute('visibility', 'visible'); });
}
/* groups:[{name,vals}], series:[{name,color}] */
function bars(el, { groups, series, h = 220, label }) {
  const w = el.clientWidth; if (!w) return;
  const ticks = axis(Math.max(1, ...groups.flatMap(g => g.vals)) * 1.02), max = ticks[ticks.length - 1], L = 48, T = 12, B = 26, slot = (w - L) / groups.length, k = series.length;
  const bw = Math.min(24, (slot * .62 - 2 * (k - 1)) / k), Y = v => T + (h - T - B) * (1 - Math.max(0, v) / max), X = i => L + slot * (i + .5);
  let s = ticks.map(t => `<line x1="${L}" x2="${w}" y1="${Y(t)}" y2="${Y(t)}" stroke="var(--line)"/><text x="${L - 8}" y="${Y(t) + 4}" text-anchor="end">${t ? esc(C.short(t)) : '0'}</text>`).join('');
  groups.forEach((g, i) => {
    s += `<text x="${X(i)}" y="${h - 6}" text-anchor="middle">${esc(g.name)}</text>`;
    g.vals.forEach((v, j) => { if (v <= 0) return; const x = X(i) + (j - k / 2) * (bw + 2) + 1, y = Y(v), b = Y(0), r = Math.min(4, b - y, bw / 2);
      s += `<path d="M${x},${b}V${y + r}q0,${-r} ${r},${-r}H${x + bw - r}q${r},0 ${r},${r}V${b}z" fill="${series[j].color}"/>`; });
  });
  el.innerHTML = `<svg height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}"><rect x="0" y="0" width="${w}" height="${h}" fill="transparent"/>${s}</svg>`;
  hover(el, groups.length, X, i => esc(groups[i].name) + groups[i].vals.map((v, j) => '<br>' + esc(series[j].name) + ': <b>' + esc(C.inr(v)) + '</b>').join(''));
}
window.Charts = { line, bars };
})();
