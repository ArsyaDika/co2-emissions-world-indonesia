import { isNum, fmt } from './lib.js';
const NS = 'http://www.w3.org/2000/svg';
const el = (n, a = {}, t) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (t != null) e.textContent = t; return e; };
const tip = () => document.getElementById('tip');
function niceScale(lo, hi, ticks = 4) {
  if (hi === lo) hi = lo + 1;
  const raw = (hi - lo) / ticks, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((x) => x >= raw);
  return { lo: Math.floor(lo / step) * step, hi: Math.ceil(hi / step) * step, step };
}

/**
 * Line chart. cfg: { years:[], series:[{name,color,values,dash,width}], band:{lo,hi,color},
 * markerYear, yLabel, decimals, zeroBase }
 */
export function lineChart(svg, cfg) {
  const W = 760, H = 320, pl = 62, pr = 16, pt = 28, pb = 34;
  svg.replaceChildren();
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('role', 'group'); svg.setAttribute('aria-label', cfg.label || cfg.yLabel || 'Line chart');
  const yrs = cfg.years, n = yrs.length;
  const all = [];
  cfg.series.forEach((s) => s.values.forEach((v) => isNum(v) && all.push(v)));
  if (cfg.band) { cfg.band.lo.forEach((v) => isNum(v) && all.push(v)); cfg.band.hi.forEach((v) => isNum(v) && all.push(v)); }
  if (!all.length) { svg.appendChild(el('text', { x: W / 2, y: H / 2, 'text-anchor': 'middle', fill: '#9a9fa8', 'font-size': 14 }, 'No data for this selection')); return; }
  let lo = cfg.zeroBase === false ? Math.min(...all) : Math.min(0, ...all), hi = Math.max(...all);
  const sc = niceScale(lo, hi); lo = sc.lo; hi = sc.hi; const ystep = sc.step;
  const X = (i) => pl + (i * (W - pl - pr)) / (n - 1);
  const Y = (v) => H - pb - ((v - lo) / (hi - lo)) * (H - pt - pb);
  for (let v = lo; v <= hi + ystep / 1000; v += ystep) {
    const y = Y(v);
    svg.appendChild(el('line', { x1: pl, x2: W - pr, y1: y, y2: y, stroke: '#262c36' }));
    svg.appendChild(el('text', { x: pl - 8, y: y + 4, 'text-anchor': 'end', fill: '#9a9fa8', 'font-size': 11 }, fmt(v, cfg.decimals || 0)));
  }
  const step = n > 12 ? 5 : 1;
  yrs.forEach((y, i) => { if (y % step === 0 || i === 0 || i === n - 1) svg.appendChild(el('text', { x: X(i), y: H - 12, 'text-anchor': 'middle', fill: '#9a9fa8', 'font-size': 11 }, y)); });
  if (cfg.yLabel) svg.appendChild(el('text', { x: 6, y: 14, fill: '#9a9fa8', 'font-size': 11 }, cfg.yLabel));
  if (cfg.band) {
    const up = [], dn = [];
    cfg.band.lo.forEach((v, i) => { if (isNum(v) && isNum(cfg.band.hi[i])) { up.push(`${X(i)},${Y(cfg.band.hi[i])}`); dn.unshift(`${X(i)},${Y(v)}`); } });
    if (up.length) svg.appendChild(el('polygon', { points: [...up, ...dn].join(' '), fill: cfg.band.color || '#d9b26f', opacity: 0.18 }));
  }
  cfg.series.forEach((s) => {
    let d = '', pen = false;
    s.values.forEach((v, i) => { if (isNum(v)) { d += `${pen ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)} `; pen = true; } else pen = false; });
    if (d) svg.appendChild(el('path', { d, fill: 'none', stroke: s.color, 'stroke-width': s.width || 2.4, 'stroke-dasharray': s.dash || '', 'stroke-linejoin': 'round' }));
  });
  if (cfg.markerYear != null) {
    const i = yrs.indexOf(cfg.markerYear);
    if (i >= 0) svg.appendChild(el('line', { x1: X(i), x2: X(i), y1: pt, y2: H - pb, stroke: '#d9b26f', 'stroke-dasharray': '4 3' }));
  }
  const hov = el('line', { y1: pt, y2: H - pb, stroke: '#ece8df', opacity: 0, 'stroke-width': 1 });
  svg.appendChild(hov);
  const overlay = el('rect', { x: pl, y: pt, width: W - pl - pr, height: H - pt - pb, fill: 'transparent', tabindex: 0, role: 'slider', 'aria-label': 'Read values by year. Use the left and right arrow keys.', 'aria-valuemin': yrs[0], 'aria-valuemax': yrs[n - 1], class: 'plot' });
  svg.appendChild(overlay);
  const show = (i, cx, cy) => {
    hov.setAttribute('x1', X(i)); hov.setAttribute('x2', X(i)); hov.setAttribute('opacity', 0.5);
    const t = tip(); t.replaceChildren();
    const h = document.createElement('b'); h.textContent = String(yrs[i]); t.appendChild(h);
    const parts = [];
    cfg.series.forEach((s) => { const txt = `${s.name}: ${fmt(s.values[i], cfg.decimals || 0)}`; parts.push(txt); const row = document.createElement('div'); row.textContent = txt; row.style.color = s.color; t.appendChild(row); });
    overlay.setAttribute('aria-valuenow', yrs[i]); overlay.setAttribute('aria-valuetext', `${yrs[i]}. ${parts.join('. ')}`);
    t.style.display = 'block'; t.style.left = `${cx + 14}px`; t.style.top = `${cy + 14}px`;
  };
  let cur = n - 1;
  overlay.addEventListener('mousemove', (ev) => {
    const r = svg.getBoundingClientRect(), px = ((ev.clientX - r.left) / r.width) * W;
    cur = Math.max(0, Math.min(n - 1, Math.round(((px - pl) / (W - pl - pr)) * (n - 1))));
    show(cur, ev.clientX, ev.clientY);
  });
  overlay.addEventListener('keydown', (ev) => {
    if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight' && ev.key !== 'Home' && ev.key !== 'End') return;
    ev.preventDefault();
    cur = ev.key === 'Home' ? 0 : ev.key === 'End' ? n - 1 : Math.max(0, Math.min(n - 1, cur + (ev.key === 'ArrowRight' ? 1 : -1)));
    const r = svg.getBoundingClientRect(); show(cur, r.left + (X(cur) / W) * r.width, r.top + r.height * 0.3);
  });
  overlay.addEventListener('blur', () => { tip().style.display = 'none'; hov.setAttribute('opacity', 0); });
  overlay.addEventListener('mouseleave', () => { tip().style.display = 'none'; hov.setAttribute('opacity', 0); });
}

/** Horizontal diverging bars. items: [{label,value,color}] */
export function barChart(svg, items, unit, label) {
  const W = 760, rowH = 44, H = items.length * rowH + 20, pl = 150, pr = 90;
  svg.replaceChildren(); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', label || items.map((i) => `${i.label} ${fmt(i.value, 0)} ${unit}`).join('; '));
  const mx = Math.max(1, ...items.map((i) => Math.abs(i.value || 0)));
  const mid = pl + (W - pl - pr) / 2, half = (W - pl - pr) / 2;
  svg.appendChild(el('line', { x1: mid, x2: mid, y1: 6, y2: H - 6, stroke: '#444' }));
  items.forEach((it, k) => {
    const y = 12 + k * rowH, w = (Math.abs(it.value) / mx) * half * 0.95, x = it.value >= 0 ? mid : mid - w;
    svg.appendChild(el('text', { x: pl - 10, y: y + 20, 'text-anchor': 'end', fill: '#ece8df', 'font-size': 13 }, it.label));
    svg.appendChild(el('rect', { x, y: y + 4, width: Math.max(w, 1), height: 24, rx: 4, fill: it.color }));
    svg.appendChild(el('text', { x: it.value >= 0 ? x + w + 8 : x - 8, y: y + 21, 'text-anchor': it.value >= 0 ? 'start' : 'end', fill: '#ece8df', 'font-size': 12 }, `${it.value > 0 ? '+' : ''}${fmt(it.value, 0)} ${unit}`));
  });
}

/** Stacked 100% bar rows. rows: [{label, parts:[{name,value,color}]}] */
export function stackBars(svg, rows, opts = {}) {
  const W = 760, rowH = 54, H = rows.length * rowH + 30, pl = opts.pl || 70, pr = 16, nameW = opts.nameMinW || 44;
  svg.replaceChildren(); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', rows.map((r) => `${r.label}: ${r.parts.map((p) => `${p.name} ${p.value.toFixed(0)} percent`).join(', ')}`).join('. '));
  rows.forEach((r, k) => {
    const y = 10 + k * rowH; let x = pl;
    svg.appendChild(el('text', { x: pl - 8, y: y + 26, 'text-anchor': 'end', fill: '#ece8df', 'font-size': 13 }, r.label));
    r.parts.forEach((p) => {
      const w = (p.value / 100) * (W - pl - pr);
      svg.appendChild(el('rect', { x, y, width: Math.max(w, 0), height: 36, fill: p.color }));
      if (w > nameW) svg.appendChild(el('text', { x: x + w / 2, y: y + 23, 'text-anchor': 'middle', fill: '#000', 'font-size': 12, 'font-weight': 700 }, `${p.name} ${p.value.toFixed(0)}%`));
      else if (opts.pctOnly && w > 24) svg.appendChild(el('text', { x: x + w / 2, y: y + 23, 'text-anchor': 'middle', fill: '#000', 'font-size': 11, 'font-weight': 700 }, `${p.value.toFixed(0)}%`));
      x += w;
    });
  });
}

/** Vertical waterfall. items: [{label,value,color,total?}] ; a total item is drawn from zero. */
export function waterfall(svg, items, unit, label) {
  const W = 760, H = 340, pl = 70, pr = 16, pt = 30, pb = 62;
  svg.replaceChildren(); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('role', 'img');
  let run = 0; const segs = items.map((it) => { const a = it.total ? 0 : run, b = it.total ? it.value : run + it.value; run = b; return { ...it, a, b }; });
  svg.setAttribute('aria-label', label || segs.map((s) => `${s.label}: ${s.total ? '' : s.value > 0 ? '+' : ''}${fmt(s.value, 0)} ${unit}`).join('; '));
  const sc = niceScale(Math.min(0, ...segs.map((s) => Math.min(s.a, s.b))), Math.max(...segs.map((s) => Math.max(s.a, s.b))));
  const Y = (v) => H - pb - ((v - sc.lo) / (sc.hi - sc.lo)) * (H - pt - pb);
  for (let v = sc.lo; v <= sc.hi + sc.step / 1000; v += sc.step) {
    svg.appendChild(el('line', { x1: pl, x2: W - pr, y1: Y(v), y2: Y(v), stroke: '#262c36' }));
    svg.appendChild(el('text', { x: pl - 8, y: Y(v) + 4, 'text-anchor': 'end', fill: '#9a9fa8', 'font-size': 11 }, fmt(v, 0)));
  }
  svg.appendChild(el('text', { x: 6, y: 14, fill: '#9a9fa8', 'font-size': 11 }, unit));
  const bw = (W - pl - pr) / segs.length;
  segs.forEach((s, k) => {
    const x = pl + k * bw + bw * 0.18, w = bw * 0.64, top = Math.min(s.a, s.b), bot = Math.max(s.a, s.b);
    svg.appendChild(el('rect', { x, y: Y(bot), width: w, height: Math.max(Y(top) - Y(bot), 2), rx: 3, fill: s.color }));
    svg.appendChild(el('text', { x: x + w / 2, y: Y(bot) - 6, 'text-anchor': 'middle', fill: '#ece8df', 'font-size': 12, 'font-weight': 600 }, `${!s.total && s.value > 0 ? '+' : ''}${fmt(s.value, 0)}`));
    s.label.split('\n').forEach((ln, j) => svg.appendChild(el('text', { x: x + w / 2, y: H - pb + 18 + j * 14, 'text-anchor': 'middle', fill: '#9a9fa8', 'font-size': 12 }, ln)));
    if (k < segs.length - 1) svg.appendChild(el('line', { x1: x + w, x2: x + bw * 1.18, y1: Y(s.b), y2: Y(s.b), stroke: '#5c6270', 'stroke-dasharray': '3 3' }));
  });
}

/** Stacked area with a total line. cfg: { years, layers:[{name,color,values}] (first = bottom), label, unit } */
export function areaChart(svg, cfg) {
  const W = 760, H = 330, pl = 52, pr = 78, pt = 14, pb = 26, yrs = cfg.years, n = yrs.length;
  svg.replaceChildren(); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('role', 'group'); svg.setAttribute('aria-label', cfg.label || 'Stacked area chart');
  const tot = yrs.map((_, i) => cfg.layers.reduce((s, l) => s + (isNum(l.values[i]) ? l.values[i] : 0), 0));
  const sc = niceScale(0, Math.max(...tot));
  const X = (i) => pl + (i * (W - pl - pr)) / (n - 1), Y = (v) => H - pb - (v / sc.hi) * (H - pt - pb);
  for (let v = 0; v <= sc.hi + sc.step / 1000; v += sc.step) {
    svg.appendChild(el('line', { x1: pl, x2: W - pr, y1: Y(v), y2: Y(v), stroke: '#262c36' }));
    svg.appendChild(el('text', { x: pl - 8, y: Y(v) + 4, 'text-anchor': 'end', fill: '#9a9fa8', 'font-size': 11 }, fmt(v, 0)));
  }
  const base = yrs.map(() => 0);
  cfg.layers.forEach((l) => {
    const top = yrs.map((_, i) => base[i] + (isNum(l.values[i]) ? l.values[i] : 0));
    const pts = [...yrs.map((_, i) => `${X(i)},${Y(top[i])}`), ...yrs.map((_, i) => `${X(n - 1 - i)},${Y(base[n - 1 - i])}`)];
    svg.appendChild(el('polygon', { points: pts.join(' '), fill: l.color, opacity: 0.85 }));
    top.forEach((v, i) => { base[i] = v; });
  });
  svg.appendChild(el('polyline', { points: tot.map((v, i) => `${X(i)},${Y(v)}`).join(' '), fill: 'none', stroke: '#fff', 'stroke-width': 2 }));
  svg.appendChild(el('text', { x: X(n - 1) + 6, y: Y(tot[n - 1]) + 4, fill: '#fff', 'font-size': 11, 'font-weight': 700 }, `Total ${fmt(tot[n - 1], 0)}`));
  yrs.forEach((y, i) => { if (y % 10 === 0 || i === 0 || i === n - 1) svg.appendChild(el('text', { x: X(i), y: H - 8, 'text-anchor': 'middle', fill: '#9a9fa8', 'font-size': 11 }, y)); });
  if (cfg.unit) svg.appendChild(el('text', { x: 6, y: 12, fill: '#9a9fa8', 'font-size': 11 }, cfg.unit));
  const hl = el('line', { y1: pt, y2: H - pb, stroke: '#fff', opacity: 0 }); svg.appendChild(hl);
  const ov = el('rect', { x: pl, y: pt, width: W - pl - pr, height: H - pt - pb, fill: 'transparent', tabindex: 0, role: 'slider', 'aria-label': 'Read values by year. Use the left and right arrow keys.', 'aria-valuemin': yrs[0], 'aria-valuemax': yrs[n - 1], class: 'plot' });
  svg.appendChild(ov);
  const show = (i, cx, cy) => {
    hl.setAttribute('x1', X(i)); hl.setAttribute('x2', X(i)); hl.setAttribute('opacity', 0.6);
    const t = tip(); t.replaceChildren(); const b = document.createElement('b'); b.textContent = `${yrs[i]}: total ${fmt(tot[i], 0)}`; t.appendChild(b);
    const parts = [`${yrs[i]} total ${fmt(tot[i], 0)}`];
    [...cfg.layers].reverse().forEach((l) => { const row = document.createElement('div'), v = l.values[i]; row.textContent = `${l.name}: ${fmt(v, 0)} (${tot[i] ? Math.round((v / tot[i]) * 100) : 0}%)`; row.style.color = l.color; t.appendChild(row); parts.push(row.textContent); });
    ov.setAttribute('aria-valuenow', yrs[i]); ov.setAttribute('aria-valuetext', parts.join('. '));
    t.style.display = 'block'; t.style.left = `${cx + 14}px`; t.style.top = `${cy + 14}px`;
  };
  let cur = n - 1;
  ov.addEventListener('mousemove', (ev) => { const r = svg.getBoundingClientRect(); cur = Math.max(0, Math.min(n - 1, Math.round(((((ev.clientX - r.left) / r.width) * W - pl) / (W - pl - pr)) * (n - 1)))); show(cur, ev.clientX, ev.clientY); });
  ov.addEventListener('keydown', (ev) => { if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight') return; ev.preventDefault(); cur = Math.max(0, Math.min(n - 1, cur + (ev.key === 'ArrowRight' ? 1 : -1))); const r = svg.getBoundingClientRect(); show(cur, r.left + (X(cur) / W) * r.width, r.top + r.height * 0.3); });
  const hide = () => { tip().style.display = 'none'; hl.setAttribute('opacity', 0); };
  ov.addEventListener('mouseleave', hide); ov.addEventListener('blur', hide);
}

/** Ranking bars: bar = value now, white tick = value at start. rows: [{label,value,ref,color,right,sub,subColor}] */
export function rankBars(svg, rows, label) {
  const W = 520, rh = 36, H = rows.length * rh + 8, pl = 130, pr = 112;
  svg.replaceChildren(); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', label || 'Ranking');
  const mx = Math.max(...rows.map((r) => Math.max(r.value, r.ref || 0)), 1), sc = (v) => (v / mx) * (W - pl - pr);
  rows.forEach((r, j) => {
    const y = 4 + j * rh;
    svg.appendChild(el('text', { x: pl - 8, y: y + 20, 'text-anchor': 'end', fill: '#ece8df', 'font-size': 12 }, r.label));
    svg.appendChild(el('rect', { x: pl, y: y + 6, width: Math.max(sc(r.value), 1), height: 20, rx: 3, fill: r.color }));
    if (isNum(r.ref)) svg.appendChild(el('line', { x1: pl + sc(r.ref), x2: pl + sc(r.ref), y1: y + 2, y2: y + 30, stroke: '#fff', 'stroke-width': 2.5 }));
    const x = pl + Math.max(sc(r.value), isNum(r.ref) ? sc(r.ref) : 0) + 8;
    svg.appendChild(el('text', { x, y: y + 15, fill: '#ece8df', 'font-size': 11, 'font-weight': 600 }, r.right));
    if (r.sub) svg.appendChild(el('text', { x, y: y + 28, fill: r.subColor || '#9a9fa8', 'font-size': 10 }, r.sub));
  });
}

/** Tiny line panel with a dashed marker at index `mark`. */
export function sparkline(svg, values, color, mark, label) {
  const w = 220, h = 60; svg.replaceChildren(); svg.setAttribute('viewBox', `0 0 ${w} ${h}`); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', label || 'Trend');
  const v = values.filter(isNum), mx = Math.max(...v, 1) * 1.1, n = values.length, X = (i) => 2 + (i * (w - 4)) / (n - 1), Y = (x) => h - 4 - (x / mx) * (h - 8);
  if (mark != null) svg.appendChild(el('line', { x1: X(mark), x2: X(mark), y1: 0, y2: h, stroke: '#5c6270', 'stroke-dasharray': '3 3' }));
  let d = ''; values.forEach((x, i) => { if (isNum(x)) d += `${d ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(x).toFixed(1)} `; });
  svg.appendChild(el('path', { d, fill: 'none', stroke: color, 'stroke-width': 2, 'stroke-linejoin': 'round' }));
}

/** Grouped horizontal bars. groups: [{label, values:[..]}], series: [{name,color}] */
export function groupedBars(svg, groups, series, unit, label) {
  const W = 760, bh = 16, gap = 14, gh = series.length * bh + gap, H = groups.length * gh + 16, pl = 130, pr = 70;
  svg.replaceChildren(); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', label || 'Grouped bars');
  const mx = Math.max(...groups.flatMap((g) => g.values.filter(isNum)), 0.01);
  groups.forEach((g, j) => {
    const y = 6 + j * gh;
    svg.appendChild(el('text', { x: pl - 8, y: y + (series.length * bh) / 2 + 4, 'text-anchor': 'end', fill: '#ece8df', 'font-size': 12 }, g.label));
    g.values.forEach((v, k) => {
      const w = isNum(v) ? (v / mx) * (W - pl - pr) : 0;
      svg.appendChild(el('rect', { x: pl, y: y + k * bh, width: Math.max(w, 1), height: bh - 3, rx: 2, fill: series[k].color }));
      svg.appendChild(el('text', { x: pl + w + 6, y: y + k * bh + 11, fill: '#9a9fa8', 'font-size': 10 }, isNum(v) ? `${fmt(v, mx < 5 ? 2 : 1)} ${unit}` : 'n/a'));
    });
  });
}
