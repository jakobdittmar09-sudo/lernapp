// Grafiken: Funktionsgraph, Balken, Linie, Klimadiagramm, Tabelle, Zeitstrahl, Ablauf, Mindmap.
// Alles als SVG/HTML-Text, damit es überall gleich aussieht (hell und dunkel).
import { esc } from './ui.js';

const SERIES = ['var(--v1)', 'var(--v2)', 'var(--v3)', 'var(--v4)'];
const de = (n, d = 2) => Number(n).toLocaleString('de-DE', { maximumFractionDigits: d });

// Auf dem Handy: schmalere Zeichenfläche und größere Schrift, damit Achsen und Beschriftungen lesbar bleiben
let NW = false;
const narrow = () => typeof matchMedia === 'function' && matchMedia('(max-width: 560px)').matches;
const big = svg => NW ? svg.replace(/font-size="([\d.]+)"/g, (m, n) => `font-size="${(n * 1.25).toFixed(1)}"`) : svg;

export function renderViz(v) {
  NW = narrow();
  try {
    switch (v.type) {
      case 'plot': return big(v.bare ? plot(v) : fig(v, plot(v)));
      case 'bar': return big(fig(v, bar(v)));
      case 'line': return big(fig(v, line(v)));
      case 'climate': return big(fig(v, climate(v)));
      case 'table': return fig(v, `<div class="scroll"><table class="${v.num === false ? '' : 'num'}"><thead><tr>${v.head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${v.rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
      case 'timeline': return fig(v, `<ol class="tl">${v.events.map(([y, l]) => `<li><b>${esc(y)}</b>${l}</li>`).join('')}</ol>`);
      case 'flow': return fig(v, `<div class="flow">${v.steps.map((s, i) => { const [l, d] = Array.isArray(s) ? s : [s, '']; return `${i ? '<span class="ar" aria-hidden="true">→</span>' : ''}<div class="st"><b>${l}</b>${d ? `<span>${d}</span>` : ''}</div>`; }).join('')}</div>`);
      case 'mindmap': return fig(v, `<div class="mind"><div class="ctr">${v.center}</div>${v.branches.map(([l, items]) => `<div class="br"><b>${l}</b><ul>${items.map(i => `<li>${i}</li>`).join('')}</ul></div>`).join('')}</div>`);
      default: return '';
    }
  } catch (e) {
    console.warn('Grafik fehlerhaft', v, e);
    return '';
  }
}

const fig = (v, inner) => {
  const note = v.note ? `<p class="muted small" style="margin:6px 0 0">${v.note}</p>` : '';
  if (v.collapsed) return `<details class="sec"><summary><b>${v.title || 'Anzeigen'}</b></summary>${inner}${note}</details>`;
  return `<figure class="viz">${v.title ? `<figcaption>${v.title}</figcaption>` : ''}${inner}${note}</figure>`;
};

function niceStep(range, target = 6) {
  const raw = range / target, p = Math.pow(10, Math.floor(Math.log10(raw)));
  const n = raw / p;
  return (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * p;
}

const legend = series => series.length > 1 ? `<div class="legend">${series.map((s, i) => `<span><i style="background:${SERIES[i % 4]}"></i>${esc(s.name)}</span>`).join('')}</div>` : '';
const tableView = (head, rows) => `<details style="margin-top:6px"><summary class="muted small">Als Tabelle</summary><div class="scroll"><table class="num"><thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;

// ---------- Funktionsgraph ----------
export function compileFn(src) {
  const s = String(src).replace(/\s+/g, '');
  const rest = s.replace(/Math\.(sqrt|sin|cos|tan|exp|log|abs|PI|E)/g, '').replace(/(sqrt|sin|cos|tan|exp|log|abs)/g, '').replace(/x/g, '');
  if (/[^0-9.+\-*/()]/.test(rest)) return null; // nur Zahlen, x und Rechenzeichen erlaubt
  const js = s.replace(/(^|[^.a-zA-Z])(sqrt|sin|cos|tan|exp|log|abs)\(/g, '$1Math.$2(');
  try { return new Function('x', `"use strict";return (${js});`); } catch (e) { return null; }
}

function plot(p) {
  const W = NW ? 400 : 560, H = NW ? 300 : 340, m = 16;
  const { xmin, xmax, ymin, ymax } = p;
  const sx = x => m + (x - xmin) / (xmax - xmin) * (W - 2 * m);
  const sy = y => H - m - (y - ymin) / (ymax - ymin) * (H - 2 * m);
  const xs = p.step || niceStep(xmax - xmin, NW ? 6 : 8), ys = p.ystep || niceStep(ymax - ymin, NW ? 6 : 7);
  const id = 'c' + Math.random().toString(36).slice(2, 8);
  let g = `<defs><clipPath id="${id}"><rect x="${m}" y="${m}" width="${W - 2 * m}" height="${H - 2 * m}"/></clipPath></defs>`;
  // Gitter
  for (let x = Math.ceil(xmin / xs) * xs; x <= xmax + 1e-9; x += xs) g += `<line x1="${sx(x)}" x2="${sx(x)}" y1="${m}" y2="${H - m}" stroke="var(--grid)" stroke-width="1"/>`;
  for (let y = Math.ceil(ymin / ys) * ys; y <= ymax + 1e-9; y += ys) g += `<line x1="${m}" x2="${W - m}" y1="${sy(y)}" y2="${sy(y)}" stroke="var(--grid)" stroke-width="1"/>`;
  // Achsen
  const ax = ymin <= 0 && ymax >= 0 ? sy(0) : H - m, ay = xmin <= 0 && xmax >= 0 ? sx(0) : m;
  g += `<line x1="${m}" x2="${W - m + 6}" y1="${ax}" y2="${ax}" stroke="var(--ink2)" stroke-width="1.2"/><path d="M${W - m + 6} ${ax}l-7 -4v8z" fill="var(--ink2)"/>`;
  g += `<line x1="${ay}" x2="${ay}" y1="${H - m}" y2="${m - 6}" stroke="var(--ink2)" stroke-width="1.2"/><path d="M${ay} ${m - 6}l-4 7h8z" fill="var(--ink2)"/>`;
  g += `<text x="${W - m}" y="${ax - 8}" font-size="13" fill="var(--ink2)" text-anchor="end">x</text><text x="${ay + 8}" y="${m + 4}" font-size="13" fill="var(--ink2)">y</text>`;
  for (let x = Math.ceil(xmin / xs) * xs; x <= xmax + 1e-9; x += xs) if (Math.abs(x) > 1e-9) g += `<text x="${sx(x)}" y="${Math.min(H - 2, ax + 15)}" font-size="13" fill="var(--ink2)" text-anchor="middle">${de(x)}</text>`;
  for (let y = Math.ceil(ymin / ys) * ys; y <= ymax + 1e-9; y += ys) if (Math.abs(y) > 1e-9) g += `<text x="${Math.max(m + 2, ay - 5)}" y="${sy(y) + 4}" font-size="13" fill="var(--ink2)" text-anchor="${ay - 5 < m + 2 ? 'start' : 'end'}">${de(y)}</text>`;
  // Kurven
  const fns = [];
  (p.curves || []).forEach((cv, i) => {
    const f = compileFn(cv.f); if (!f) return;
    fns.push(cv.f);
    const col = SERIES[((cv.c || i + 1) - 1) % 4];
    let d = '', pen = false;
    const N = 400, span = ymax - ymin;
    for (let k = 0; k <= N; k++) {
      const x = xmin + (xmax - xmin) * k / N, y = f(x);
      if (!isFinite(y) || y < ymin - span || y > ymax + span) { pen = false; continue; }
      d += `${pen ? 'L' : 'M'}${sx(x).toFixed(1)} ${sy(y).toFixed(1)}`; pen = true;
    }
    g += `<path d="${d}" fill="none" stroke="${col}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" clip-path="url(#${id})"/>`;
  });
  // Punkte
  (p.pts || []).forEach(([x, y, label]) => {
    if (x < xmin || x > xmax || y < ymin || y > ymax) return;
    const X = sx(x), Y = sy(y);
    g += `<circle cx="${X}" cy="${Y}" r="5" fill="var(--ink)" stroke="var(--card)" stroke-width="2"><title>${esc(label || '')} (${de(x)} | ${de(y)})</title></circle>`;
    if (label) g += `<text x="${X + 8}" y="${Y - 8}" font-size="13" font-weight="600" fill="var(--ink)" paint-order="stroke" stroke="var(--card)" stroke-width="3">${esc(label)}</text>`;
  });
  const labelled = (p.curves || []).filter(c => c.label);
  const leg = labelled.length ? `<div class="legend" style="padding:0 10px 8px">${(p.curves || []).map((c, i) => `<span><i style="background:${SERIES[((c.c || i + 1) - 1) % 4]}"></i>${esc(c.label || 'f')}</span>`).join('')}</div>` : '';
  const info = encodeURIComponent(JSON.stringify({ xmin, xmax, ymin, ymax, m, W, H, f: fns[0] || '' }));
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Funktionsgraph" data-plot="${info}">${g}<g class="hov" style="display:none"><line stroke="var(--ink2)" stroke-width="1" stroke-dasharray="4 3"/><circle r="4.5" fill="var(--v1)" stroke="var(--card)" stroke-width="2"/><text font-size="12.5" fill="var(--ink)" paint-order="stroke" stroke="var(--card)" stroke-width="3"></text></g></svg>${leg}`;
}

// Fadenkreuz beim Drüberfahren: zeigt x und f(x) der ersten Kurve
document.addEventListener('pointermove', e => {
  const svg = e.target.closest && e.target.closest('svg[data-plot]');
  document.querySelectorAll('svg[data-plot] .hov').forEach(h => { if (!svg || !svg.contains(h)) h.style.display = 'none'; });
  if (!svg) return;
  const o = JSON.parse(decodeURIComponent(svg.dataset.plot));
  const f = o.f && compileFn(o.f); if (!f) return;
  const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
  const loc = pt.matrixTransform(svg.getScreenCTM().inverse());
  const x = o.xmin + (loc.x - o.m) / (o.W - 2 * o.m) * (o.xmax - o.xmin);
  const y = f(x);
  const hov = svg.querySelector('.hov');
  if (x < o.xmin || x > o.xmax || !isFinite(y) || y < o.ymin || y > o.ymax) { hov.style.display = 'none'; return; }
  const X = o.m + (x - o.xmin) / (o.xmax - o.xmin) * (o.W - 2 * o.m), Y = o.H - o.m - (y - o.ymin) / (o.ymax - o.ymin) * (o.H - 2 * o.m);
  hov.style.display = '';
  const [ln, c, t] = hov.children;
  ln.setAttribute('x1', X); ln.setAttribute('x2', X); ln.setAttribute('y1', o.m); ln.setAttribute('y2', o.H - o.m);
  c.setAttribute('cx', X); c.setAttribute('cy', Y);
  t.textContent = `x = ${de(x, 2)}  f(x) = ${de(y, 2)}`;
  t.setAttribute('x', Math.min(X + 8, o.W - 150)); t.setAttribute('y', Math.max(Y - 10, 16));
});

// ---------- Balken (waagerecht, zum Vergleichen) ----------
function bar(v) {
  const series = v.series, labels = v.labels, unit = v.unit || '';
  const all = series.flatMap(s => s.values);
  const lo = Math.min(0, ...all), hi = Math.max(0, ...all);
  const W = NW ? 400 : 560, L = NW ? 112 : 120, R = NW ? 84 : 70, bh = series.length > 1 ? 16 : 22, gap = 2, groupGap = 16;
  const gh = series.length * bh + (series.length - 1) * gap;
  const H = labels.length * (gh + groupGap) + 8;
  const sx = x => L + (x - lo) / ((hi - lo) || 1) * (W - L - R);
  const x0 = sx(0);
  let g = `<line x1="${x0}" x2="${x0}" y1="0" y2="${H - 4}" stroke="var(--axis)" stroke-width="1"/>`;
  labels.forEach((lab, i) => {
    const gy = i * (gh + groupGap) + 4;
    g += `<text x="${L - 10}" y="${gy + gh / 2 + 4}" font-size="13.5" fill="var(--ink)" text-anchor="end">${esc(lab)}</text>`;
    series.forEach((s, j) => {
      const val = s.values[i], y = gy + j * (bh + gap), x1 = sx(val), r = Math.min(4, Math.abs(x1 - x0));
      const d = val >= 0
        ? `M${x0} ${y}H${x1 - r}Q${x1} ${y} ${x1} ${y + r}V${y + bh - r}Q${x1} ${y + bh} ${x1 - r} ${y + bh}H${x0}Z`
        : `M${x0} ${y}H${x1 + r}Q${x1} ${y} ${x1} ${y + r}V${y + bh - r}Q${x1} ${y + bh} ${x1 + r} ${y + bh}H${x0}Z`;
      g += `<path d="${d}" fill="${SERIES[j % 4]}"><title>${esc(lab)}${series.length > 1 ? ' · ' + esc(s.name) : ''}: ${de(val)} ${esc(unit)}</title></path>`;
      g += `<text x="${val >= 0 ? x1 + 6 : x1 - 6}" y="${y + bh / 2 + 4.5}" font-size="12.5" fill="var(--ink2)" text-anchor="${val >= 0 ? 'start' : 'end'}">${de(val)}${unit ? ' ' + esc(unit) : ''}</text>`;
    });
  });
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(v.title || 'Balkendiagramm')}">${g}</svg>${legend(series)}${tableView(['', ...series.map(s => s.name)], labels.map((l, i) => [esc(l), ...series.map(s => de(s.values[i]) + (unit ? ' ' + esc(unit) : ''))]))}`;
}

// ---------- Linie (Entwicklung über die Zeit) ----------
function line(v) {
  const series = v.series, xl = v.x, unit = v.unit || '';
  const all = series.flatMap(s => s.values);
  let lo = Math.min(...all), hi = Math.max(...all);
  if (v.zero !== false) lo = Math.min(0, lo);
  const st = niceStep(hi - lo || 1, 5); lo = Math.floor(lo / st) * st; hi = Math.ceil(hi / st) * st;
  const W = NW ? 400 : 560, H = NW ? 240 : 260, L = NW ? 62 : 56, R = series.length > 1 ? (NW ? 80 : 90) : 30, T = 14, B = 28;
  const sx = i => L + i / Math.max(1, xl.length - 1) * (W - L - R);
  const sy = y => H - B - (y - lo) / (hi - lo) * (H - T - B);
  let g = '';
  for (let y = lo; y <= hi + 1e-9; y += st) g += `<line x1="${L}" x2="${W - R}" y1="${sy(y)}" y2="${sy(y)}" stroke="${Math.abs(y) < 1e-9 ? 'var(--axis)' : 'var(--grid)'}" stroke-width="1"/><text x="${L - 8}" y="${sy(y) + 4}" font-size="13" fill="var(--ink2)" text-anchor="end">${de(y)}</text>`;
  xl.forEach((x, i) => { g += `<text x="${sx(i)}" y="${H - 8}" font-size="13" fill="var(--ink2)" text-anchor="middle">${esc(x)}</text>`; });
  series.forEach((s, j) => {
    const col = SERIES[j % 4];
    g += `<path d="${s.values.map((y, i) => `${i ? 'L' : 'M'}${sx(i)} ${sy(y)}`).join('')}" fill="none" stroke="${col}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
    s.values.forEach((y, i) => { g += `<circle cx="${sx(i)}" cy="${sy(y)}" r="${i === s.values.length - 1 ? 4.5 : 3}" fill="${col}" stroke="var(--card)" stroke-width="2"><title>${esc(xl[i])}${series.length > 1 ? ' · ' + esc(s.name) : ''}: ${de(y)} ${esc(unit)}</title></circle>`; });
    const last = s.values[s.values.length - 1];
    if (series.length > 1) g += `<text x="${sx(xl.length - 1) + 9}" y="${sy(last) + 4}" font-size="12.5" fill="var(--ink2)">${esc(s.name)}</text>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(v.title || 'Liniendiagramm')}">${g}</svg>${unit ? `<p class="muted small" style="margin:2px 0 0">Werte in ${esc(unit)}</p>` : ''}${legend(series)}${tableView(['', ...series.map(s => s.name)], xl.map((x, i) => [esc(x), ...series.map(s => de(s.values[i]))]))}`;
}

// ---------- Klimadiagramm: Temperatur und Niederschlag in zwei Feldern übereinander ----------
function climate(v) {
  const M = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
  const W = NW ? 400 : 560, L = 50, R = 14;
  const cx = i => L + (i + 0.5) / 12 * (W - L - R);
  // Temperatur
  let tlo = Math.min(0, ...v.temp), thi = Math.max(...v.temp);
  const ts = niceStep(thi - tlo || 1, 4); tlo = Math.floor(tlo / ts) * ts; thi = Math.ceil(thi / ts) * ts;
  const TH = 150, ty = y => TH - 20 - (y - tlo) / (thi - tlo) * (TH - 32);
  let g = `<text x="${L}" y="12" font-size="12.5" fill="var(--ink2)">Temperatur in °C</text>`;
  for (let y = tlo; y <= thi + 1e-9; y += ts) g += `<line x1="${L}" x2="${W - R}" y1="${ty(y)}" y2="${ty(y)}" stroke="${y === 0 ? 'var(--axis)' : 'var(--grid)'}"/><text x="${L - 8}" y="${ty(y) + 4}" font-size="13" fill="var(--ink2)" text-anchor="end">${de(y)}</text>`;
  g += `<path d="${v.temp.map((y, i) => `${i ? 'L' : 'M'}${cx(i)} ${ty(y)}`).join('')}" fill="none" stroke="var(--v2)" stroke-width="2" stroke-linejoin="round"/>`;
  v.temp.forEach((y, i) => { g += `<circle cx="${cx(i)}" cy="${ty(y)}" r="3.5" fill="var(--v2)" stroke="var(--card)" stroke-width="2"><title>${M[i]}: ${de(y, 1)} °C</title></circle>`; });
  // Niederschlag
  const phi = Math.ceil(Math.max(...v.prec, 10) / niceStep(Math.max(...v.prec, 10), 4)) * niceStep(Math.max(...v.prec, 10), 4);
  const ps = niceStep(phi, 4), P0 = TH + 22, PH = 140, py = y => P0 + PH - 20 - y / phi * (PH - 32);
  g += `<text x="${L}" y="${P0 + 2}" font-size="12.5" fill="var(--ink2)">Niederschlag in mm</text>`;
  for (let y = 0; y <= phi + 1e-9; y += ps) g += `<line x1="${L}" x2="${W - R}" y1="${py(y)}" y2="${py(y)}" stroke="${y === 0 ? 'var(--axis)' : 'var(--grid)'}"/><text x="${L - 8}" y="${py(y) + 4}" font-size="13" fill="var(--ink2)" text-anchor="end">${de(y)}</text>`;
  const bw = Math.min(24, (W - L - R) / 12 - 6);
  v.prec.forEach((y, i) => {
    const x = cx(i) - bw / 2, top = py(y), base = py(0), r = Math.min(4, base - top);
    g += `<path d="M${x} ${base}V${top + r}Q${x} ${top} ${x + r} ${top}H${x + bw - r}Q${x + bw} ${top} ${x + bw} ${top + r}V${base}Z" fill="var(--v1)"><title>${M[i]}: ${de(y, 0)} mm</title></path>`;
    g += `<text x="${cx(i)}" y="${P0 + PH - 4}" font-size="13" fill="var(--ink2)" text-anchor="middle">${M[i]}</text>`;
  });
  const H = P0 + PH;
  const mean = v.temp.reduce((a, b) => a + b, 0) / 12, sum = v.prec.reduce((a, b) => a + b, 0);
  const arid = v.prec.map((p, i) => p < 2 * v.temp[i] ? i : -1).filter(i => i >= 0);
  const names = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  return `${v.place ? `<p class="muted small" style="margin:0 0 4px">${esc(v.place)}</p>` : ''}<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Klimadiagramm">${g}</svg>
    <p class="small" style="margin:6px 0 0">Jahresmittel: <b>${de(mean, 1)} °C</b> · Jahresniederschlag: <b>${de(sum, 0)} mm</b> · Aride Monate (Niederschlag kleiner als 2 × Temperatur): <b>${arid.length ? arid.map(i => names[i]).join(', ') : 'keine'}</b></p>
    ${tableView(['Monat', 'Temperatur (°C)', 'Niederschlag (mm)'], names.map((n, i) => [n, de(v.temp[i], 1), de(v.prec[i], 0)]))}`;
}
