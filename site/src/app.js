import { COPY } from './copy.js';
import { tr, apply, setLang, setEntities, miss } from './i18n.js';
import { YEARS, isNum, toIndex, cagr, requiredRate, targetFromReduction, kaya4, factorRates, factorIndex, projectCo2, solveFactorRate, fuelLeverCo2, contributors, decoupling, rankOf, fuelMix, fmt, pct, encodeState, decodeState, describeSeries, sectorTable, SECTOR_PARTS, sectorShares, sectorPerPerson } from './lib.js';
import { lineChart, barChart, stackBars, waterfall, areaChart, rankBars, sparkline, groupedBars } from './charts.js';

const COLORS = ['#8fb3c9', '#d9b26f', '#9bb58a', '#c98b7b'];
const FUEL_COLORS = { coal: '#9a9fa8', oil: '#d9b26f', gas: '#8fb3c9', cement: '#9bb58a', flaring: '#c98b7b' };
const FACTOR_COLORS = { population: '#8fb3c9', affluence: '#d9b26f', energyIntensity: '#9bb58a', carbonIntensity: '#c98b7b' };
const PEERS = {
  asean: ['ASEAN (10 members)', ['Brunei', 'Cambodia', 'Indonesia', 'Laos', 'Malaysia', 'Myanmar', 'Philippines', 'Singapore', 'Thailand', 'Vietnam']],
  g20: ['G20 (19 countries)', ['Argentina', 'Australia', 'Brazil', 'Canada', 'China', 'France', 'Germany', 'India', 'Indonesia', 'Italy', 'Japan', 'Mexico', 'Russia', 'Saudi Arabia', 'South Africa', 'South Korea', 'Turkey', 'United Kingdom', 'United States']],
};
const AUTHOR = { name: 'Arsya Dika', github: 'https://github.com/ArsyaDika/co2-emissions-world-indonesia', linkedin: 'https://www.linkedin.com/in/arsya-dika/' };
const $ = (s, r = document) => r.querySelector(s);

function h(tag, attrs = {}, kids = []) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (v != null) e.setAttribute(k, v);
  }
  for (const c of [].concat(kids)) if (c != null) e.append(c.nodeType ? c : document.createTextNode(String(c)));
  return e;
}
const svgEl = () => document.createElementNS('http://www.w3.org/2000/svg', 'svg');
const tile = (n, l) => h('div', { class: 'tile' }, [h('div', { class: 'n' }, n), h('div', { class: 'l' }, l)]);
const note = (t) => h('p', { class: 'note' }, t);
const card = (title, ...kids) => h('section', { class: 'card' }, [title ? h('h2', {}, title) : null, ...kids]);

let DATA, FC, META, VAL, SEC;
let names = [];
const defaults = {
  tab: 'overview', metric: 'co2', slots: ['World', 'Indonesia', 'China', 'United States'], index: false, from: 1990, to: 2024, year: 2024, minPop: 1e6,
  dEnt: 'Indonesia', dA: 2012, dB: 2022, decPop: 5e6, decGdp: 0, decCut: 0, decRel: false,
  lang: 'en', fEnt: 'Indonesia', fMethod: 'ensemble', sEnt: 'Indonesia', sCustom: 30, peer: 'asean', secEnt: 'Indonesia', secA: 2010, secB: 2023, secDrill: 'Electricity/Heat', cmpA: 'Indonesia', cmpB: 'World', cmpYear: 2022, cmpMetric: 'co2_per_capita', cmpIdx: false,
};
const state = JSON.parse(JSON.stringify(defaults));
const KEYS = Object.keys(defaults);
let modelRates = null; // slider values for the driver model; null = use recent-trend defaults

function select(options, value, onchange, id, label) {
  const s = h('select', { id, 'aria-label': label || null, onchange: (e) => onchange(e.target.value) });
  options.forEach(([v, t]) => { const o = h('option', { value: v }, t); if (String(v) === String(value)) o.selected = true; s.append(o); });
  return s;
}
const labelled = (t, ctl) => h('label', {}, [t, ctl]);
const entOpts = (extra = []) => [...extra, ...names.map((n) => [n, n])];
const yearOpts = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => [a + i, String(a + i)]);
const popOpts = [[0, 'No limit'], [1e6, '1 million'], [5e6, '5 million'], [1e7, '10 million'], [2e7, '20 million']];

/** Range input whose output updates in place (no re-render, so dragging stays smooth). */
function slider(text, min, max, step, value, unit, onInput, id) {
  const out = h('output', {}, `${value}${unit}`);
  const inp = h('input', { type: 'range', min, max, step, value, id, 'aria-label': text });
  inp.addEventListener('input', () => { out.textContent = `${inp.value}${unit}`; onInput(+inp.value); });
  return h('label', { class: 'slider' }, [h('span', {}, text), inp, out]);
}
function tableDetails(years, series, dec = 0) {
  const t = h('table', {}, [h('thead', {}, h('tr', {}, ['Year', ...series.map((s) => s.name)].map((x) => h('th', {}, x)))),
    h('tbody', {}, years.map((y, i) => h('tr', {}, [h('td', {}, y), ...series.map((s) => h('td', {}, fmt(s.values[i], dec)))])))]);
  return h('details', { class: 'datatbl' }, [h('summary', {}, 'View data table'), h('div', { class: 'scroll' }, t)]);
}
function csvButton(file, years, series) {
  return h('button', { class: 'btn', type: 'button', onclick: () => {
    const q = (x) => `"${String(x).replaceAll('"', '""')}"`;
    const rows = [['year', ...series.map((s) => s.name)].map(q).join(','), ...years.map((y, i) => [y, ...series.map((s) => (isNum(s.values[i]) ? s.values[i] : ''))].join(','))];
    const a = h('a', { href: URL.createObjectURL(new Blob([rows.join('\n')], { type: 'text/csv' })), download: file }); a.click(); URL.revokeObjectURL(a.href);
  } }, 'Download CSV');
}
const legendFor = (series) => { const l = h('div', { class: 'legend' }, series.map((s) => h('span', {}, [h('i'), s.name]))); l.querySelectorAll('i').forEach((i, k) => { i.style.background = series[k].color; }); return l; };

/* ------------------------- Key findings (computed from the data) ------------------------- */
function findings() {
  const W = DATA.World, I = DATA.Indonesia, i24 = 34;
  const top = Object.keys(DATA).filter((n) => n !== 'World' && isNum(DATA[n].co2[i24])).sort((a, b) => DATA[b].co2[i24] - DATA[a].co2[i24]).slice(0, 3);
  const share = top.reduce((s, n) => s + DATA[n].co2[i24], 0) / W.co2[i24] * 100;
  const rF = rankOf(DATA, 'Indonesia', 'co2', 2024), rL = rankOf(DATA, 'Indonesia', 'co2_including_luc', 2024);
  const d = ['coal', 'oil', 'gas', 'cement'].map((f) => [f, I[`${f}_co2`][i24] - I[`${f}_co2`][20]]), tot = d.reduce((a, b) => a + b[1], 0);
  const k = kaya4(I, 2012, 2022);
  const drivers = k ? Object.entries({ 'population': k.population, 'income per person': k.affluence, 'energy use per GDP': k.energyIntensity, 'CO2 per unit of energy': k.carbonIntensity }).sort((a, b) => b[1] - a[1]) : null;
  const ens = VAL.methods.ensemble.median_held, naive = VAL.methods.naive.median_held;
  return [
    `World CO2 reached ${fmt(W.co2[i24])} Mt in 2024, ${pct((W.co2[i24] / W.co2[0] - 1) * 100, 0)} versus 1990. ${top.join(', ')} produce ${share.toFixed(0)}% of it (OWID).`,
    `Indonesia emitted ${fmt(I.co2[i24])} Mt of fossil CO2 in 2024, rank #${rF} (#${rL} when land use is included), up ${((I.co2[i24] / I.co2[20] - 1) * 100).toFixed(0)}% since 2010. Coal explains ${((d[0][1] / tot) * 100).toFixed(0)}% of that rise (OWID).`,
    drivers ? `Between 2012 and 2022 the largest upward force in Indonesia was ${drivers[0][0]} (${fmt(drivers[0][1])} Mt); the largest downward force was ${drivers[3][0]} (${fmt(drivers[3][1])} Mt).` : null,
    `Forecast honesty: on years it had not seen, the simple average of three methods missed by a typical ${ens}% (naive: ${naive}%), and picking a method per country did not beat it (${VAL.selected_median_held}%).`,
  ].filter(Boolean);
}

function implications() {
  const I = DATA.Indonesia, W = DATA.World, S = SEC.Indonesia, i24 = 34;
  const t = S && sectorTable(S, 2010, 2023), pw = t && !t.partial ? t.rows.find((r) => r.sector === 'Electricity/Heat') : null;
  const coalShare = (y) => (I.coal_co2[y - 1990] / I.co2[y - 1990]) * 100;
  const k = kaya4(I, 2012, 2022);
  const pcI = I.co2_per_capita[32], pcW = W.co2_per_capita[32];
  const ens = VAL.methods.ensemble.median_held, band6 = VAL.bands.ensemble[5];
  return [
    pw ? `Power is the lever that matters most. In Indonesia, power and heat made up ${pw.share.toFixed(0)}% of greenhouse gases in 2023 and added ${fmt(pw.delta)} of the ${fmt(t.totalB - t.totalA)} Mt rise since 2010 (Climate Watch). Coal grew from ${coalShare(2000).toFixed(0)}% to ${coalShare(2024).toFixed(0)}% of fossil CO2 between 2000 and 2024 (OWID).` : null,
    k ? `Efficiency alone will not be enough. Between 2012 and 2022 income per person added ${fmt(k.affluence)} Mt while less energy per GDP removed only ${fmt(-k.energyIntensity)} Mt, and the carbon content of energy rose (+${fmt(k.carbonIntensity)} Mt). Cleaner energy supply has to do the rest.` : null,
    isNum(pcI) && isNum(pcW) ? `There is room to grow into. In 2022 Indonesia emitted ${pcI.toFixed(1)} t per person, ${((pcI / pcW) * 100).toFixed(0)}% of the world average (${pcW.toFixed(1)} t). As incomes rise, the energy choices made now decide how far per-person emissions climb.` : null,
    `Plan with ranges, not single numbers. On years they had not seen, forecasts missed by a typical ${ens}%, and the range widens to about ±${band6}% six years ahead. Global CO2 is still rising: ${pct((W.co2[i24] / W.co2[29] - 1) * 100, 1)} versus 2019.`,
  ].filter(Boolean);
}

/* ------------------------------ Overview ------------------------------ */
function overview(root) {
  const [mLabel, unit] = COPY.metrics[state.metric];
  const perMetric = state.metric.includes('per');
  const ctl = h('div', { class: 'controls' }, [
    labelled('Metric', select(Object.entries(COPY.metrics).map(([k, v]) => [k, `${v[0]} (${v[1]})`]), state.metric, (v) => { state.metric = v; render(); }, 'metric')),
    ...state.slots.map((s, i) => labelled(`Compare ${i + 1}`, select(entOpts([['', 'None']]), s, (v) => { state.slots[i] = v; render(); }, `slot${i}`))),
    labelled('Show', select([['abs', 'Actual values'], ['idx', 'Index (start year = 100)']], state.index ? 'idx' : 'abs', (v) => { state.index = v === 'idx'; render(); }, 'mode')),
    labelled('From', select(yearOpts(1990, 2023), state.from, (v) => { state.from = Math.min(+v, state.to - 1); render(); }, 'from')),
    labelled('To', select(yearOpts(1991, 2024), state.to, (v) => { state.to = Math.max(+v, state.from + 1); if (state.year > state.to) state.year = state.to; render(); }, 'to')),
    perMetric ? labelled('Rankings: minimum population', select(popOpts, state.minPop, (v) => { state.minPop = +v; render(); }, 'minPop')) : null,
  ]);
  const out = h('div');
  const draw = () => {
    const i0 = state.from - 1990, i1 = state.to - 1990, years = YEARS.slice(i0, i1 + 1);
    const chosen = state.slots.filter(Boolean).filter((n) => DATA[n]);
    const series = chosen.map((n, k) => {
      const b = DATA[n][state.metric][i0];
      const v = state.index ? DATA[n][state.metric].map((x) => (isNum(x) && isNum(b) && b !== 0 ? (x / b) * 100 : null)) : DATA[n][state.metric];
      return { name: n, color: COLORS[k % 4], values: v.slice(i0, i1 + 1) };
    });
    const dec = perMetric ? 2 : 0;
    const svg = svgEl();
    const yl = state.index ? `Index (${state.from} = 100)` : `${mLabel} (${unit})`;
    lineChart(svg, { years, series, markerYear: state.year, yLabel: yl, decimals: state.index ? 0 : dec, zeroBase: !state.index, label: `${mLabel}, ${state.from} to ${state.to}. ${series.map((s) => describeSeries(s.name, years, s.values, state.index ? 'index points' : unit)).join(' ')}` });
    const first = chosen.find((n) => n !== 'World') || chosen[0], e = first && DATA[first];
    const val = e ? e[state.metric][state.year - 1990] : null, base = e ? e[state.metric][0] : null, w = DATA.World[state.metric][state.year - 1990];
    const mp = perMetric ? state.minPop : 0;
    const tiles = h('div', { class: 'tiles' }, e ? [
      tile(isNum(val) ? fmt(val, dec) : 'n/a', `${first}, ${state.year} (${unit})`),
      tile(isNum(val) && isNum(base) && base ? pct((val / base - 1) * 100, 0) : 'n/a', 'change since 1990'),
      tile(isNum(val) && isNum(w) && w && first !== 'World' && !perMetric ? `${((val / w) * 100).toFixed(1)}%` : 'n/a', 'share of world'),
      tile(first !== 'World' ? (rankOf(DATA, first, state.metric, state.year, mp) ?? 'n/a') : '-', `rank among countries, ${state.year}${mp ? ` (population above ${fmt(mp / 1e6, 0)} million)` : ''}`),
    ] : []);
    const rows = Object.keys(DATA).filter((n) => n !== 'World' && isNum(DATA[n][state.metric][state.year - 1990]) && (!mp || DATA[n].population[state.year - 1990] >= mp))
      .sort((a, b) => DATA[b][state.metric][state.year - 1990] - DATA[a][state.metric][state.year - 1990]).slice(0, 10);
    const tbl = h('table', {}, [h('thead', {}, h('tr', {}, ['#', 'Country', `${mLabel} (${unit})`].map((t) => h('th', {}, t)))),
      h('tbody', {}, rows.map((n, k) => h('tr', { class: chosen.includes(n) ? 'sel' : '' }, [h('td', {}, k + 1), h('td', {}, n), h('td', {}, fmt(DATA[n][state.metric][state.year - 1990], dec))])))]);
    out.replaceChildren(tiles, card(mLabel, legendFor(series), svg, h('div', { class: 'row' }, [csvButton(`${state.metric}.csv`, years, series)]), tableDetails(years, series, state.index ? 0 : dec)),
      card(`Top 10, ${state.year}`, tbl, mp ? note(`Countries with fewer than ${fmt(mp / 1e6, 0)} million people are left out of this ranking, because tiny economies dominate per-person lists.`) : null),
      note('Per-person and per-GDP metrics are not summed across countries. GDP series end in 2022.'));
  };
  const sl = slider(`Year for tiles and ranking`, state.from, state.to, 1, state.year, '', (v) => { state.year = v; draw(); save(); }, 'year');
  root.append(h('section', { class: 'banner', 'aria-label': 'Key findings' }, [h('h2', {}, 'Key findings'), h('ul', {}, findings().map((t) => h('li', {}, t)))]),
    h('section', { class: 'banner impl', 'aria-label': 'What this means' }, [h('h2', {}, 'What this means'), h('ol', {}, implications().map((t) => h('li', {}, t))), h('p', { class: 'note' }, 'Implications are for Indonesia, computed from the data on this site; they describe patterns and do not prove cause and effect.')]), ctl, h('div', { class: 'controls' }, [sl]), out);
  draw();
}


/* ------------------------------ Sectors ------------------------------ */
const SHORT = { 'Electricity/Heat': 'Power and\nheat', 'Manufacturing/Construction': 'Industry', 'Transportation': 'Transport', 'Building': 'Buildings', 'Other Fuel Combustion': 'Other fuel', 'Fugitive Emissions': 'Leaks', 'Industrial Processes': 'Industrial\nprocesses', 'Agriculture': 'Farming', 'Waste': 'Waste' };
const SECTOR_COLORS = ['#d9b26f', '#9a9fa8', '#8fb3c9', '#9bb58a', '#c98b7b', '#a99bc4', '#c9a0a8', '#c8b97a', '#86b3ac'];
const flat = (k) => SHORT[k].replace('\n', ' ');
const colorOf = (name) => SECTOR_COLORS[SECTOR_PARTS.indexOf(name) % SECTOR_COLORS.length];
const cell = (cls, title, ...kids) => { const c = card(title, ...kids); c.classList.add(cls); return c; };
function sectors(root) {
  const ents = Object.keys(SEC).sort((a, b) => (a === 'World' ? -1 : b === 'World' ? 1 : a.localeCompare(b)));
  const ctl = h('div', { class: 'controls' }, [
    labelled('Country', select(ents.map((n) => [n, n]), state.secEnt, (v) => { state.secEnt = v; render(); }, 'secEnt')),
    labelled('From year', select(yearOpts(1990, 2022), state.secA, (v) => { state.secA = Math.min(+v, state.secB - 1); render(); }, 'secA')),
    labelled('To year', select(yearOpts(1991, 2023), state.secB, (v) => { state.secB = Math.max(+v, state.secA + 1); render(); }, 'secB')),
  ]);
  const sec = SEC[state.secEnt], t = sectorTable(sec, state.secA, state.secB);
  if (!t) { root.append(ctl, card(null, h('p', {}, `No sector data for ${state.secEnt} in this period.`))); return; }
  if (t.partial) { root.append(ctl, card(null, h('div', { class: 'verdict' }, `The source does not split ${state.secEnt}'s emissions across all sectors (the listed sectors cover only part of the total of ${fmt(t.totalB)} MtCO2e in ${state.secB}), so a sector comparison would mislead. Pick another country.`))); return; }
  const yrs = YEARS.slice(0, 34), i0 = state.secA - 1990, i1 = state.secB - 1990;
  const top = t.rows[0], grow = [...t.rows].sort((a, b) => b.delta - a.delta)[0];
  const tiles = h('div', { class: 'tiles' }, [tile(fmt(t.totalB), `all greenhouse gases excl. land use, ${state.secB} (MtCO2e)`), tile(`${flat(top.sector)} ${top.share.toFixed(0)}%`, 'largest sector, share of total'),
    tile(`${flat(grow.sector)} ${grow.delta > 0 ? '+' : ''}${fmt(grow.delta)}`, `biggest change since ${state.secA} (MtCO2e)`), tile(pct((t.totalB / t.totalA - 1) * 100, 0), `change in total, ${state.secA} to ${state.secB}`)]);
  // 1. stacked area
  const layers = t.rows.map((r) => ({ name: flat(r.sector), color: colorOf(r.sector), values: sec[r.sector].ghg }));
  const sA = svgEl(); areaChart(sA, { years: yrs, layers, unit: 'MtCO2e', label: `${state.secEnt}: greenhouse gases by sector, 1990 to 2023, stacked. ${describeSeries('Total', yrs, yrs.map((_, i) => layers.reduce((x, l) => x + (l.values[i] || 0), 0)), 'MtCO2e')}` });
  // 2. ranking
  const sR = svgEl();
  rankBars(sR, t.rows.map((r) => ({ label: flat(r.sector), value: r.b, ref: r.a, color: colorOf(r.sector), right: `${fmt(r.b)} · ${r.share.toFixed(0)}%`, sub: r.change == null ? '' : `${pct(r.change, 0)} vs ${state.secA}`, subColor: r.change >= 0 ? '#d99a8d' : '#a6cf9f' })), `Sector ranking in ${state.secB}; white tick marks ${state.secA}`);
  // 3. waterfall
  const big = [...t.rows].sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)), shown = big.slice(0, 6), rest = big.slice(6).reduce((x, r) => x + r.delta, 0) + t.resid;
  const sW = svgEl();
  waterfall(sW, [{ label: `Total\n${state.secA}`, value: t.totalA, color: '#ece8df', total: true }, ...shown.map((r) => ({ label: SHORT[r.sector], value: r.delta, color: r.delta < 0 ? '#9bb58a' : colorOf(r.sector) })), { label: 'All\nothers', value: rest, color: '#5c6270' }, { label: `Total\n${state.secB}`, value: t.totalB, color: '#ece8df', total: true }], 'MtCO2e');
  // 4. mix of shares
  const mixYears = [...new Set([1990, state.secA, state.secB])], sM = svgEl();
  stackBars(sM, mixYears.map((y) => { const sh = sectorShares(sec, y); return { label: String(y), parts: sh ? t.rows.map((r) => ({ name: flat(r.sector), value: sh[r.sector], color: colorOf(r.sector) })) : [] }; }), { nameMinW: 95, pctOnly: true });
  // 5. small multiples
  const sparks = h('div', { class: 'sm' }, t.rows.map((r) => { const sv = svgEl(); sparkline(sv, sec[r.sector].ghg, colorOf(r.sector), i0, `${flat(r.sector)} trend`);
    return h('div', { class: 'sp' }, [h('b', { style: `color:${colorOf(r.sector)}` }, flat(r.sector)), h('span', { class: 'v' }, ` ${fmt(r.b)} Mt · ${r.share.toFixed(0)}% · ${r.change == null ? 'n/a' : pct(r.change, 0)}`), sv]); }));
  // table
  const tbl = h('table', {}, [h('thead', {}, h('tr', {}, ['Sector', 'What it is', `${state.secB} (Mt)`, 'Share', `Change since ${state.secA}`, 'of which CO2', 'other gases'].map((x) => h('th', {}, x)))),
    h('tbody', {}, t.rows.map((r) => h('tr', {}, [h('td', {}, flat(r.sector)), h('td', {}, COPY.sectorInfo[r.sector]), h('td', {}, fmt(r.b)), h('td', {}, `${r.share.toFixed(0)}%`), h('td', {}, r.change == null ? 'n/a' : pct(r.change, 0)), h('td', {}, r.co2 == null ? 'not split' : fmt(r.co2)), h('td', {}, r.other == null ? 'mostly CH4, N2O' : fmt(r.other))])))]);
  // drill-down
  const drillOpts = SECTOR_PARTS.filter((x) => sec[x]);
  if (!drillOpts.includes(state.secDrill)) state.secDrill = drillOpts[0];
  const ds = sec[state.secDrill];
  const dser = [{ name: 'All greenhouse gases', color: '#d9b26f', values: ds.ghg }, ...(ds.co2 ? [{ name: 'CO2 only', color: '#8fb3c9', values: ds.co2 }, { name: 'Other gases', color: '#9bb58a', values: ds.ghg.map((v, i) => (isNum(v) && isNum(ds.co2[i]) ? v - ds.co2[i] : null)) }] : [])];
  const sd = svgEl(); lineChart(sd, { years: yrs, series: dser, yLabel: 'MtCO2e', label: `${state.secEnt}, ${flat(state.secDrill)}: ${describeSeries('All greenhouse gases', yrs, ds.ghg, 'MtCO2e')}` });
  const owB = DATA[state.secEnt]?.total_ghg_excluding_lucf?.[i1], owA = DATA[state.secEnt]?.total_ghg_excluding_lucf?.[i0];
  const cross = isNum(owA) && isNum(owB) ? [h('div', { class: 'verdict' }, `Two inventories, two stories: for ${state.secEnt}, Climate Watch (this tab) gives ${fmt(t.totalA)} then ${fmt(t.totalB)} MtCO2e (${pct((t.totalB / t.totalA - 1) * 100, 0)}), while the OWID series used elsewhere gives ${fmt(owA)} then ${fmt(owB)} (${pct((owB / owA - 1) * 100, 0)}). Sources disagree by ${Math.abs((owA / t.totalA - 1) * 100).toFixed(0)}% in ${state.secA} and ${Math.abs((owB / t.totalB - 1) * 100).toFixed(0)}% in ${state.secB}, so quote growth rates together with their source.`)] : [];
  root.append(ctl, tiles,
    h('div', { class: 'grid' }, [
      cell('c7', '1. Total and sectors over time', note('The white line is the total; each coloured band is one sector. Hover or use the arrow keys to read a year.'), sA, legendFor(layers.slice().reverse()), tableDetails(yrs, layers, 0)),
      cell('c5', '2. Who is biggest, and who grew', note(`Bar = ${state.secB}. White tick = ${state.secA}. A tick left of the bar means the sector grew.`), sR),
      cell('c6', '3. What moved the total', note('Waterfall between the two years: start total, each sector\'s change, end total. Green bars lowered emissions.'), sW, note('The six sectors with the largest change are shown; the rest are grouped. Forests and land use are not in this source because the data owner (FAO) restricts republication.')),
      cell('c6', '4. How the mix shifted', note('Each bar is 100% of that year. Compare the widths.'), sM),
      cell('c12', '5. Each sector on its own scale', note(`Small panels with separate vertical scales, so small sectors stay visible. Dashed line = ${state.secA}.`), sparks),
    ]),
    card('Sector by sector', h('div', { class: 'xscroll' }, tbl), note('"Of which CO2" is shown only where the source reports it. Farming and waste are mostly methane and nitrous oxide, which are not CO2 but are counted in CO2-equivalent.')),
    card('Look inside one sector', h('div', { class: 'controls' }, [labelled('Sector', select(drillOpts.map((x) => [x, flat(x)]), state.secDrill, (v) => { state.secDrill = v; render(); }, 'secDrill'))]), h('p', {}, COPY.sectorInfo[state.secDrill]), legendFor(dser), sd, tableDetails(yrs, dser, 0)),
    ...cross, note('Source: Climate Watch. 2026. GHG Emissions. Washington, DC: World Resources Institute (CC BY 4.0), www.climatewatchdata.org/ghg-emissions. Agriculture: FAO 2025, FAOSTAT Emissions Database. Fuel combustion: GHG Emissions from Fuel Combustion, OECD/IEA, 2025. Climate Watch does not endorse this dashboard. Sector totals can differ from the OWID CO2 series because they cover other gases and use different inventories. The sector series ends in 2023, one year before the rest of the dashboard.'));
}

/* ------------------------------ Compare ------------------------------ */
function compare(root) {
  const secNames = new Set(Object.keys(SEC));
  const ctl = h('div', { class: 'controls' }, [
    labelled('Country A', select(entOpts(), state.cmpA, (v) => { state.cmpA = v; render(); }, 'cmpA')),
    labelled('Compared with', select(entOpts(), state.cmpB, (v) => { state.cmpB = v; render(); }, 'cmpB')),
    labelled('Year', select(yearOpts(1990, 2023).reverse(), state.cmpYear, (v) => { state.cmpYear = +v; render(); }, 'cmpYear')),
    labelled('Trend measure', select(Object.entries(COPY.metrics).map(([k, v]) => [k, `${v[0]} (${v[1]})`]), state.cmpMetric, (v) => { state.cmpMetric = v; render(); }, 'cmpMetric')),
    labelled('Trend shown as', select([['abs', 'Actual values'], ['idx', 'Index (1990 = 100)']], state.cmpIdx ? 'idx' : 'abs', (v) => { state.cmpIdx = v === 'idx'; render(); }, 'cmpIdx')),
  ]);
  const A = state.cmpA, B = state.cmpB, y = state.cmpYear, i = y - 1990, a = DATA[A], b = DATA[B], w = DATA.World;
  const val = (e, k) => e[k][i];
  const rows = [['CO2 (Mt)', 'co2', 0], ['CO2 per person (t)', 'co2_per_capita', 2], ['CO2 per GDP (kg/$)', 'co2_per_gdp', 2], ['Greenhouse gases excl. land use (MtCO2e, OWID)', 'total_ghg_excluding_lucf', 0], ['Primary energy (TWh)', 'primary_energy_consumption', 0], ['Population', 'population', 0]];
  const rel = (x, ref) => (isNum(x) && isNum(ref) && ref ? pct((x / ref - 1) * 100, 0) : 'n/a');
  const withB = B !== 'World' && B !== A;
  const score = h('table', {}, [h('thead', {}, h('tr', {}, ['Measure', A, ...(withB ? [B] : []), 'World', `${A} vs World`, ...(withB ? [`${A} vs ${B}`] : [])].map((t) => h('th', {}, t)))),
    h('tbody', {}, rows.map(([lab, k, d]) => h('tr', {}, [h('td', {}, lab), h('td', {}, fmt(val(a, k), d)), ...(withB ? [h('td', {}, fmt(val(b, k), d))] : []), h('td', {}, fmt(val(w, k), d)), h('td', {}, rel(val(a, k), val(w, k))), ...(withB ? [h('td', {}, rel(val(a, k), val(b, k)))] : [])])))]);
  const pcA = val(a, 'co2_per_capita'), pcW = val(w, 'co2_per_capita'), pcB = val(b, 'co2_per_capita');
  const rk = (n, m) => (n === 'World' ? '-' : `#${rankOf(DATA, n, m, y, m.includes('per') ? 1e6 : 0) ?? 'n/a'}`);
  const tiles = h('div', { class: 'tiles' }, [tile(isNum(pcA) && isNum(pcW) ? `${Math.round((pcA / pcW) * 100)}%` : 'n/a', `${A} per person as a share of the world average, ${y}`), tile(isNum(pcA) && isNum(pcB) && B !== 'World' ? `${Math.round((pcA / pcB) * 100)}%` : 'n/a', `${A} per person as a share of ${B}`),
    tile(A === 'World' ? '-' : `${((val(a, 'co2') / val(w, 'co2')) * 100).toFixed(1)}%`, `${A}'s share of world CO2`), tile(`${rk(A, 'co2')} / ${rk(A, 'co2_per_capita')}`, `${A}: rank by total / per person (1M+ people)`)]);
  const verdict = isNum(pcA) && isNum(pcW) ? h('div', { class: 'verdict' }, `In ${y}, ${A} emitted ${fmt(pcA, 1)} t of CO2 per person, ${pcA > pcW ? 'above' : 'below'} the world average of ${fmt(pcW, 1)} t${B !== 'World' && isNum(pcB) ? ` and ${pcA > pcB ? 'above' : 'below'} ${B} (${fmt(pcB, 1)} t)` : ''}.`) : null;
  // trend
  const [mLabel, unit] = COPY.metrics[state.cmpMetric], ids = [...new Set([A, B, 'World'])];
  const years = YEARS;
  const trend = ids.map((n, k) => { const v = DATA[n][state.cmpMetric], base = v[0]; return { name: n, color: COLORS[k % 4], values: state.cmpIdx ? v.map((x) => (isNum(x) && isNum(base) && base !== 0 ? (x / base) * 100 : null)) : v }; });
  const sT = svgEl(); lineChart(sT, { years, series: trend, yLabel: state.cmpIdx ? 'Index (1990 = 100)' : `${mLabel} (${unit})`, decimals: state.cmpIdx ? 0 : (state.cmpMetric.includes('per') ? 2 : 0), zeroBase: !state.cmpIdx, label: `${mLabel}: ${trend.map((s) => describeSeries(s.name, years, s.values, state.cmpIdx ? 'index points' : unit)).join(' ')}` });
  const parts = [ctl, tiles, verdict, card(`${mLabel}: ${ids.join(' vs ')}`, legendFor(trend), sT, h('div', { class: 'row' }, [csvButton(`compare_${state.cmpMetric}.csv`, years, trend)]), tableDetails(years, trend, state.cmpIdx ? 0 : (state.cmpMetric.includes('per') ? 2 : 0))),
    card(`Scorecard, ${y}`, h('div', { class: 'xscroll' }, score), note('Totals depend on the size of the country; "per person" and "per GDP" put countries on a comparable footing. GDP ends in 2022, so its columns are empty after that.'))];
  // sector comparison
  const both = [A, B, 'World'].filter((n, k, arr) => arr.indexOf(n) === k && secNames.has(n));
  if (both.length >= 2) {
    const shares = both.map((n) => ({ n, sh: sectorShares(SEC[n], y) })).filter((x) => x.sh);
    const order = [...SECTOR_PARTS].sort((p, q) => (shares[0].sh[q] || 0) - (shares[0].sh[p] || 0));
    const sS = svgEl();
    stackBars(sS, shares.map((x) => ({ label: x.n, parts: order.map((k) => ({ name: flat(k), value: x.sh[k], color: colorOf(k) })) })), { pl: 110, nameMinW: 95, pctOnly: true });
    const pp = both.map((n) => ({ n, v: sectorPerPerson(SEC[n], DATA[n].population, y) })).filter((x) => x.v);
    const sG = svgEl();
    groupedBars(sG, order.map((k) => ({ label: flat(k), values: pp.map((x) => x.v[k]) })), pp.map((x, k) => ({ name: x.n, color: COLORS[k % 4] })), 't', `Greenhouse gases per person by sector in ${y}: ${pp.map((x) => x.n).join(', ')}`);
    const diff = SECTOR_PARTS.map((k) => [k, shares[0].sh[k] - (shares.find((x) => x.n === 'World')?.sh[k] ?? shares[1].sh[k])]).sort((p, q) => Math.abs(q[1]) - Math.abs(p[1]))[0];
    parts.push(card(`Sector mix, ${y}`, h('div', { class: 'verdict' }, `Biggest difference in make-up: ${flat(diff[0])} is ${Math.abs(diff[1]).toFixed(0)} points ${diff[1] > 0 ? 'larger' : 'smaller'} a share of ${A}'s emissions than of ${shares.find((x) => x.n === 'World') && A !== 'World' ? "the world's" : `${B}'s`}.`), sS, note('Each bar is 100% of that place\'s greenhouse gases excluding land use. Same sector order and colours in every bar.')),
      card(`Greenhouse gases per person by sector, ${y}`, legendFor(pp.map((x, k) => ({ name: x.n, color: COLORS[k % 4] }))), sG, note('Tonnes of CO2-equivalent per person. This removes the effect of country size so sectors can be compared fairly.')));
  } else parts.push(card('Sector mix', h('p', {}, `Sector data is not available for ${A} or ${B}.`)));
  // fuel mix
  const fm = [A, B, 'World'].filter((n, k, arr) => arr.indexOf(n) === k).map((n) => ({ n, m: fuelMix(DATA[n], y) })).filter((x) => x.m);
  if (fm.length) { const sF = svgEl(); stackBars(sF, fm.map((x) => ({ label: x.n, parts: Object.entries(x.m).map(([k, v]) => ({ name: k, value: v, color: FUEL_COLORS[k] })) })), { pl: 110 }); parts.push(card(`Fuel mix of fossil CO2, ${y}`, legendFor(Object.entries(FUEL_COLORS).map(([n, c]) => ({ name: n, color: c }))), sF, note('Share of fossil CO2 by source (OWID). Coal-heavy mixes are harder to decarbonise quickly.'))); }
  parts.push(note('Sources: OWID for totals, per-person, fuel and energy; Climate Watch for sectors (to 2023). They are different inventories and are never mixed in one number.'));
  root.append(...parts.filter(Boolean));
}

/* ------------------------------ Drivers ------------------------------ */
function drivers(root) {
  const ctl = h('div', { class: 'controls' }, [
    labelled('Country', select(entOpts(), state.dEnt, (v) => { state.dEnt = v; render(); }, 'dEnt')),
    labelled('From year', select(yearOpts(1990, 2021), state.dA, (v) => { state.dA = Math.min(+v, state.dB - 1); render(); }, 'dA')),
    labelled('To year', select(yearOpts(1991, 2022), state.dB, (v) => { state.dB = Math.max(+v, state.dA + 1); render(); }, 'dB')),
  ]);
  const e = DATA[state.dEnt], k = kaya4(e, state.dA, state.dB);
  const parts = [ctl];
  if (k) {
    const svg = svgEl();
    waterfall(svg, [
      { label: `CO2\n${state.dA}`, value: e.co2[state.dA - 1990], color: '#ece8df', total: true },
      { label: 'Population', value: k.population, color: FACTOR_COLORS.population },
      { label: 'GDP per\nperson', value: k.affluence, color: FACTOR_COLORS.affluence },
      { label: 'Energy\nper GDP', value: k.energyIntensity, color: FACTOR_COLORS.energyIntensity },
      { label: 'CO2 per\nenergy', value: k.carbonIntensity, color: FACTOR_COLORS.carbonIntensity },
      { label: `CO2\n${state.dB}`, value: e.co2[state.dB - 1990], color: '#ece8df', total: true }], 'Mt');
    const big = Object.entries({ 'population': k.population, 'GDP per person': k.affluence, 'energy per GDP': k.energyIntensity, 'CO2 per energy': k.carbonIntensity }).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
    parts.push(card(`How the four numbers behind CO2 changed in ${state.dEnt}, ${state.dA} to ${state.dB}`, svg, h('div', { class: 'verdict' }, `Largest single force: ${big[0]} (${big[1] > 0 ? '+' : ''}${fmt(big[1])} Mt). Positive bars push emissions up, negative bars pull them down; the four effects add up exactly to the total change. This is an accounting split, not proof of cause: for the activities that emit, see the Sectors tab.`),
      note('Four-factor log-mean Divisia (LMDI) decomposition: CO2 = population x GDP per person x energy per GDP (energy intensity) x CO2 per unit of energy (carbon intensity of energy). Energy is primary energy as reported in the OWID series. Carbon intensity of energy captures both fuel switching and the share of low-carbon energy.')));
    const idx = factorIndex(e, state.dA), yrs = YEARS.slice(state.dA - 1990, state.dB - 1990 + 1);
    const ser = Object.entries({ 'Population': '#8fb3c9', 'GDP per person': '#d9b26f', 'Energy per GDP': '#9bb58a', 'CO2 per energy': '#c98b7b', 'CO2': '#ece8df' }).map(([n, c]) => ({ name: n, color: c, width: n === 'CO2' ? 3 : 2, values: idx[n].slice(state.dA - 1990, state.dB - 1990 + 1) }));
    const s2 = svgEl(); lineChart(s2, { years: yrs, series: ser, yLabel: `Index (${state.dA} = 100)`, zeroBase: false, label: `Each driver of CO2 in ${state.dEnt} as an index, ${state.dA} to ${state.dB}`, decimals: 0 });
    parts.push(card('Each parameter over time', legendFor(ser), s2, tableDetails(yrs, ser, 0), note('CO2 moves with the product of the four lines. A line below 100 means that factor has fallen since the start year.')));
  } else parts.push(card(null, h('p', {}, `Four-factor decomposition is not available for ${state.dEnt} in this period (missing GDP, population or energy data).`), note(COPY.notes.gdp)));

  const c = contributors(DATA, state.dA, state.dB, 10);
  const s3 = svgEl(); barChart(s3, [...c.top.map((r) => ({ label: r.name, value: r.delta, color: r.delta >= 0 ? '#c98b7b' : '#9bb58a' })), { label: 'All others', value: c.rest, color: '#5c6270' }], 'Mt',
    `Contribution of countries to the change in summed country CO2 between ${state.dA} and ${state.dB}`);
  parts.push(card(`Who changed the world total, ${state.dA} to ${state.dB}`, s3, note(`Sum of all country changes: ${c.total > 0 ? '+' : ''}${fmt(c.total)} Mt. Countries only; international transport and aggregates are not included. Red bars add to emissions, green bars subtract.`)));

  const fuel = ['coal', 'oil', 'gas', 'cement', 'flaring'].map((f) => [f, (e[`${f}_co2`][state.dB - 1990] ?? 0) - (e[`${f}_co2`][state.dA - 1990] ?? 0)]);
  const svg2 = svgEl(); barChart(svg2, fuel.map(([f, v]) => ({ label: f[0].toUpperCase() + f.slice(1), value: v, color: FUEL_COLORS[f] })), 'Mt', `Change in ${state.dEnt} CO2 by fuel`);
  parts.push(card(`Change by fuel, ${state.dEnt}`, svg2, note('Differences in CO2 by source between the two years. Not every country reports every source.')));

  const d0 = decoupling(DATA, state.dA, state.dB, { minPop: state.decPop, minGdp: state.decGdp, minCut: state.decCut, relative: state.decRel });
  const variants = [['Any GDP rise and any CO2 fall', { minPop: state.decPop }], ['GDP up more than 5% and CO2 down more than 5%', { minPop: state.decPop, minGdp: 5, minCut: 5 }], ['Relative: CO2 grew slower than GDP', { minPop: state.decPop, relative: true }], ['Absolute, population above 20 million', { minPop: 2e7 }]]
    .map(([t, o]) => { const r = decoupling(DATA, state.dA, state.dB, o); return h('tr', {}, [h('td', {}, t), h('td', {}, `${r.hit.length} of ${r.total}`)]); });
  parts.push(card(`Decoupling: GDP up, CO2 down (${d0.hit.length} of ${d0.total} countries)`,
    h('div', { class: 'controls' }, [
      labelled('Minimum population', select(popOpts, state.decPop, (v) => { state.decPop = +v; render(); }, 'decPop')),
      labelled('GDP must rise by more than', select([[0, '0%'], [5, '5%'], [10, '10%']], state.decGdp, (v) => { state.decGdp = +v; render(); }, 'decGdp')),
      labelled('CO2 must fall by more than', select([[0, '0%'], [5, '5%'], [10, '10%']], state.decCut, (v) => { state.decCut = +v; render(); }, 'decCut')),
      labelled('Definition', select([['abs', 'Absolute (CO2 falls)'], ['rel', 'Relative (CO2 grows slower than GDP)']], state.decRel ? 'rel' : 'abs', (v) => { state.decRel = v === 'rel'; render(); }, 'decRel')),
    ]),
    h('table', {}, [h('thead', {}, h('tr', {}, ['Country', 'GDP change', 'CO2 change'].map((t) => h('th', {}, t)))),
      h('tbody', {}, d0.hit.slice(0, 12).map((x) => h('tr', {}, [h('td', {}, x.n), h('td', {}, pct(x.g, 0)), h('td', {}, pct(x.c, 0))])))]),
    h('h3', {}, 'How much does the answer depend on the definition?'),
    h('table', {}, [h('thead', {}, h('tr', {}, ['Definition', 'Countries'].map((t) => h('th', {}, t)))), h('tbody', {}, variants)]),
    note(`${COPY.notes.gdpSmall} Showing the 12 largest CO2 cuts. Each country is measured between the two years you chose, so a shock year at either end (such as 2020) can change the list.`)));
  root.append(...parts);
}

/* ------------------------------ Forecast ------------------------------ */
function forecast(root) {
  const ctl = h('div', { class: 'controls' }, [
    labelled('Country', select(entOpts().filter(([n]) => FC[n]), state.fEnt, (v) => { state.fEnt = v; render(); }, 'fEnt')),
    labelled('Method', select([...Object.entries(COPY.methods), ['best', 'Best method per country (picked on 2006-2012)']], state.fMethod, (v) => { state.fMethod = v; render(); }, 'fMethod')),
  ]);
  const f = FC[state.fEnt], e = DATA[state.fEnt];
  if (!f) { root.append(ctl, h('p', {}, 'Not enough data for a forecast.')); return; }
  const m = state.fMethod === 'best' ? f.best : state.fMethod, r = f.methods[m];
  const years = [...YEARS, 2025, 2026, 2027, 2028, 2029, 2030];
  const hist = [...e.co2, ...Array(6).fill(null)];
  const back = Array(years.length).fill(null); back[28] = e.co2[28]; r.backtest.forEach((v, i) => { back[29 + i] = v; });
  const fut = Array(years.length).fill(null); fut[34] = e.co2[34]; r.forecast.forEach((v, i) => { fut[35 + i] = v; });
  const bandPct = VAL.bands[m];
  const lo = fut.map((v, i) => (i >= 34 && isNum(v) ? v * (i === 34 ? 1 : 1 - bandPct[i - 35] / 100) : null)), hi = fut.map((v, i) => (i >= 34 && isNum(v) ? v * (i === 34 ? 1 : 1 + bandPct[i - 35] / 100) : null));
  const svg = svgEl();
  const ser = [{ name: 'Observed', color: '#8fb3c9', values: hist }, { name: `Test: forecast made in 2018 (${COPY.methods[m]})`, color: '#9a9fa8', dash: '5 4', values: back, width: 2 }, { name: 'Forecast', color: '#d9b26f', dash: '6 4', values: fut }];
  lineChart(svg, { years, series: ser, band: { lo, hi, color: '#d9b26f' }, yLabel: 'CO2 (Mt)', label: `${state.fEnt} CO2 with forecast to 2030 using ${COPY.methods[m]}. Forecast 2030: ${fmt(r.forecast[5])} Mt.` });
  const heldAvg = r.held.reduce((a, b) => a + b, 0) / r.held.length;
  const tiles = h('div', { class: 'tiles' }, [
    tile(fmt(r.forecast[5]), `Forecast 2030 (Mt), ${COPY.methods[m]}`), tile(`±${bandPct[5]}%`, 'usual range at 2030 (8 out of 10 times)'),
    tile(`${heldAvg.toFixed(1)}%`, `this country's average miss on 2019-2024, years the method had not seen`), tile(`${VAL.methods[m].median_held}%`, `typical miss across ${VAL.entities} countries on unseen years`)]);
  const tbl = h('table', {}, [h('thead', {}, h('tr', {}, ['Method', `${state.fEnt}: miss on unseen years`, 'Typical miss, all countries', 'Range at 1 year (8 of 10 times)', 'Range at 6 years (8 of 10 times)', 'How often reality fell inside the 6-year range'].map((t) => h('th', {}, t)))),
    h('tbody', {}, Object.keys(COPY.methods).map((k) => { const x = f.methods[k]; return h('tr', { class: k === m ? 'sel' : '' }, [h('td', {}, COPY.methods[k]), h('td', {}, `${(x.held.reduce((a, b) => a + b, 0) / 6).toFixed(1)}%`), h('td', {}, `${VAL.methods[k].median_held}%`), h('td', {}, `±${VAL.bands[k][0]}%`), h('td', {}, `±${VAL.bands[k][5]}%`), h('td', {}, `${Math.round(VAL.coverage[k][5] * 100)}%`)]); }))]);
  const hz = h('table', {}, [h('thead', {}, h('tr', {}, ['Years ahead', ...[1, 2, 3, 4, 5, 6].map(String)].map((t) => h('th', {}, t)))),
    h('tbody', {}, [h('tr', {}, [h('td', {}, 'Range width (8 of 10 times)'), ...VAL.bands[m].map((x) => h('td', {}, `±${x}%`))]), h('tr', {}, [h('td', {}, 'How often reality fell inside the range'), ...VAL.coverage[m].map((x) => h('td', {}, `${Math.round(x * 100)}%`))]), h('tr', {}, [h('td', {}, 'Typical miss on unseen years'), ...VAL.methods[m].median_held_apeh.map((x) => h('td', {}, `${x}%`))])])]);
  root.append(ctl, tiles, card(`${state.fEnt}: CO2 forecast to 2030`, svg, csvButton(`forecast_${state.fEnt}.csv`, years, ser.concat([{ name: 'Band low', values: lo }, { name: 'Band high', values: hi }])), tableDetails(years, ser, 0), note(COPY.methodHint[m]), note(COPY.notes.forecast),
    isNum(r.forecast[5]) && Math.abs(r.forecast[5] / r.forecast[0] - 1) < 0.001 ? note('This method repeats the last value, so the line is flat by construction. Choose another method for a trend.') : null),
    card('Test: how wrong were these methods on years they had not seen?', h('div', { class: 'xscroll' }, tbl), h('h3', {}, `How the error grows with time, ${COPY.methods[m]}`), h('div', { class: 'xscroll' }, hz),
      h('div', { class: 'verdict' }, `Choosing the "best" method per country did not help: it typically missed by ${VAL.selected_median_held}% on unseen years, against ${VAL.methods.ensemble.median_held}% for the plain average of three methods and ${VAL.methods.naive.median_held}% for repeating the last value. The default is therefore the ensemble.`),
      note(COPY.notes.backtest), note('The range is calibrated on five past test years. The "how often reality fell inside" row calibrates on 2006-2012 only and checks 2018, which includes the 2020 shock, so shares below 80% are a warning not to read the range as a guarantee.')));
}

/* ------------------------------ Scenarios ------------------------------ */
function scenarios(root) {
  const e = DATA[state.sEnt];
  const reduction = () => state.sCustom;
  const targetNow = () => targetFromReduction(e.co2[29], reduction());
  const pathOut = h('div'), modelOut = h('div'), leverOut = h('div');
  const c24 = e.co2[34];

  const drawPath = () => {
    const red = reduction(), target = targetNow(), c15 = e.co2[25];
    const need = requiredRate(c24, target, 6), trend = cagr(c15, c24, 9), trend30 = isNum(trend) ? c24 * (1 + trend / 100) ** 6 : null;
    const yrs = Array.from({ length: 21 }, (_, i) => 2010 + i), path = yrs.map((y) => (y <= 2024 ? e.co2[y - 1990] : null));
    const req = yrs.map((y) => (y >= 2024 ? c24 * (1 + need / 100) ** (y - 2024) : null)), tr = yrs.map((y) => (y >= 2024 && isNum(trend) ? c24 * (1 + trend / 100) ** (y - 2024) : null));
    const ser = [{ name: 'Observed', color: '#8fb3c9', values: path }, { name: 'Needed path', color: '#9bb58a', dash: '6 4', values: req }, { name: 'Recent trend continues', color: '#c98b7b', dash: '6 4', values: tr }];
    const svg = svgEl(); lineChart(svg, { years: yrs, series: ser, yLabel: 'CO2 (Mt)', label: `${state.sEnt}: needed path versus recent trend to 2030. Needed change ${pct(need, 1)} per year; recent trend ${pct(trend, 1)} per year.` });
    const tiles = h('div', { class: 'tiles' }, [tile(fmt(e.co2[29]), '2019 level (Mt)'), tile(fmt(target), `2030 target, -${red}% (Mt)`), tile(fmt(c24), '2024 level (Mt)'),
      tile(pct(need, 1), 'needed per year, 2024 to 2030'), tile(pct(trend, 1), 'actual per year, 2015 to 2024'), tile(fmt(trend30), '2030 if recent trend continues (Mt)')]);
    const verdict = isNum(need) && isNum(trend) ? h('div', { class: 'verdict' }, `${state.sEnt} would need to change by ${pct(need, 1)} per year, while the last nine years averaged ${pct(trend, 1)} per year. Gap in 2030: ${fmt((trend30 ?? 0) - target)} Mt.`) : null;
    pathOut.replaceChildren(verdict, tiles, card(`${state.sEnt}: needed path versus trend`, legendFor(ser), svg, tableDetails(yrs, ser, 0), note('The needed path assumes a constant percentage change every year, which is a simplification: real pathways are rarely smooth.'), note(COPY.notes.target), state.sEnt === 'Indonesia' ? note(COPY.notes.ndc) : null));
  };

  const defRates = factorRates(e, 2012, 2022);
  if (!modelRates || modelRates.ent !== state.sEnt) modelRates = defRates ? { ent: state.sEnt, v: Object.fromEntries(Object.entries(defRates).map(([k, x]) => [k, +x.toFixed(1)])) } : null;
  const drawModel = () => {
    if (!modelRates) { modelOut.replaceChildren(note(`The driver model needs GDP, population and energy data, which ${state.sEnt} does not have.`)); return; }
    const rt = modelRates.v, target = targetNow(), co30 = projectCo2(c24, rt, 6);
    const needCi = solveFactorRate(c24, target, 6, [rt.pop, rt.affluence, rt.energyIntensity]);
    const yrs = Array.from({ length: 21 }, (_, i) => 2010 + i);
    const ser = [{ name: 'Observed', color: '#8fb3c9', values: yrs.map((y) => (y <= 2024 ? e.co2[y - 1990] : null)) },
      { name: 'Your driver scenario', color: '#d9b26f', dash: '6 4', values: yrs.map((y) => (y >= 2024 ? projectCo2(c24, rt, y - 2024) : null)) },
      { name: 'Target', color: '#9bb58a', dash: '2 4', values: yrs.map((y) => (y === 2030 || y === 2024 ? (y === 2030 ? target : c24) : null)) }];
    const svg = svgEl(); lineChart(svg, { years: yrs, series: ser, yLabel: 'CO2 (Mt)', label: `${state.sEnt} driver scenario to 2030: ${fmt(co30)} Mt versus target ${fmt(target)} Mt.` });
    const gap = co30 - target;
    modelOut.replaceChildren(h('div', { class: 'tiles' }, [tile(fmt(co30), '2030 CO2 in your scenario (Mt)'), tile(fmt(target), '2030 target (Mt)'), tile(`${gap > 0 ? '+' : ''}${fmt(gap)}`, 'gap to target (Mt)'),
      tile(pct(needCi, 1), 'CO2 per energy would need to change per year to hit the target, other sliders unchanged')]),
      h('div', { class: 'verdict' }, gap > 0 ? `With these settings ${state.sEnt} ends 2030 ${fmt(gap)} Mt above the target. To close the gap through cleaner energy alone, CO2 per unit of energy would have to change by ${pct(needCi, 1)} per year.` : `With these settings ${state.sEnt} reaches the target with ${fmt(-gap)} Mt to spare.`),
      svg);
  };
  const modelCtl = () => {
    if (!modelRates) return h('div');
    const L = { pop: 'Population growth', affluence: 'GDP per person growth', energyIntensity: 'Energy per GDP change', carbonIntensity: 'CO2 per energy change' };
    return h('div', { class: 'sliders' }, [...Object.entries(L).map(([k, t]) => slider(`${t}, % per year`, -8, 8, 0.1, modelRates.v[k], '%', (v) => { modelRates.v[k] = v; drawModel(); }, `m-${k}`)),
      h('button', { class: 'btn', type: 'button', onclick: () => { modelRates = null; render(); } }, 'Reset to 2012-2022 trend')]);
  };

  const cuts = { coal: 0, oil: 0, gas: 0 };
  const drawLever = () => {
    const target = targetNow(), base = fuelLeverCo2(e, {}), after = fuelLeverCo2(e, cuts), coal = e.coal_co2[34] ?? 0;
    const need = coal > 0 ? ((base - target) / coal) * 100 : null;
    leverOut.replaceChildren(h('div', { class: 'tiles' }, [tile(fmt(base), '2024 fossil CO2 (Mt)'), tile(fmt(after), '2030 with your cuts (Mt)'), tile(fmt(target), '2030 target (Mt)'),
      tile(!isNum(need) ? 'n/a' : need > 100 ? 'not enough' : `${Math.max(0, need).toFixed(0)}%`, 'coal cut alone needed to reach the target')]),
      h('div', { class: 'verdict' }, after <= target ? `These cuts reach the target (${fmt(after)} Mt vs ${fmt(target)} Mt).` : `Still ${fmt(after - target)} Mt above the target after these cuts.${isNum(need) && need > 100 ? ' Even removing all coal would not be enough.' : ''}`));
  };
  const leverCtl = h('div', { class: 'sliders' }, ['coal', 'oil', 'gas'].map((f) => slider(`Cut ${f} CO2 by 2030, % vs 2024`, 0, 100, 1, 0, '%', (v) => { cuts[f] = v; drawLever(); }, `cut-${f}`)));

  const ctl = h('div', { class: 'controls' }, [
    labelled('Country', select(entOpts(), state.sEnt, (v) => { state.sEnt = v; modelRates = null; render(); }, 'sEnt')),
    slider('Your 2030 target: reduction versus 2019', 0, 80, 1, state.sCustom, '%', (v) => { state.sCustom = v; drawPath(); drawModel(); drawLever(); save(); }, 'sc'),
  ]);
  root.append(ctl, pathOut,
    card('Driver model: set the four forces yourself', note('Start values are the 2012-2022 compound rates of each factor. Move a slider to test a policy idea; CO2 in 2030 is the 2024 level times the four growth factors. Population and income can be adjusted too, so you can see how much cleaner energy would need to do if the economy grows faster.'), modelCtl(), modelOut),
    card('Fuel levers: what if coal, oil or gas fell?', note('A static snapshot: cuts are applied to 2024 fuel CO2 and everything else stays at 2024 levels, so it shows the size of each lever, not a forecast.'), leverCtl, leverOut));
  drawPath(); drawModel(); drawLever();
}

/* ------------------------------ Indonesia ------------------------------ */
function indonesia(root) {
  const e = DATA.Indonesia, i = (y) => y - 1990;
  const r24 = rankOf(DATA, 'Indonesia', 'co2', 2024), r10 = rankOf(DATA, 'Indonesia', 'co2', 2010), r90 = rankOf(DATA, 'Indonesia', 'co2', 1990), rL = rankOf(DATA, 'Indonesia', 'co2_including_luc', 2024);
  const luc = e.land_use_change_co2.filter(isNum), lucMin = Math.min(...luc), lucMax = Math.max(...luc);
  const tiles = h('div', { class: 'tiles' }, [tile(fmt(e.co2[i(2024)]) + ' Mt', 'fossil CO2, 2024'), tile(`#${r24}`, `world rank, fossil CO2 (was #${r10} in 2010, #${r90} in 1990)`),
    tile(`#${rL}`, `world rank including land use (${fmt(e.co2_including_luc[i(2024)])} Mt)`),
    tile(`${(e.co2[i(2024)] / DATA.World.co2[i(2024)] * 100).toFixed(2)}%`, 'share of world fossil CO2'), tile(`${fmt(e.co2_per_capita[i(2024)], 2)} t`, 'CO2 per person, 2024'),
    tile(`${fmt(e.total_ghg_excluding_lucf[i(2024)])} Mt`, 'all greenhouse gases excl. land use, 2024')]);
  const mix = (y) => { const m = fuelMix(e, y); return { label: String(y), parts: Object.entries(m).map(([k, v]) => ({ name: k, value: v, color: FUEL_COLORS[k] })) }; };
  const svg = svgEl(); stackBars(svg, [mix(2000), mix(2024)]);
  const d = ['coal', 'oil', 'gas', 'cement'].map((f) => [f, e[`${f}_co2`][i(2024)] - e[`${f}_co2`][i(2010)]]);
  const tot = d.reduce((a, b) => a + b[1], 0);
  const svg2 = svgEl(); barChart(svg2, d.map(([f, v]) => ({ label: f[0].toUpperCase() + f.slice(1), value: v, color: FUEL_COLORS[f] })), 'Mt', 'Change in Indonesia CO2 by fuel, 2010 to 2024');
  const k = kaya4(e, 2012, 2022), svg3 = svgEl();
  if (k) waterfall(svg3, [{ label: 'CO2\n2012', value: e.co2[22], color: '#ece8df', total: true }, { label: 'Population', value: k.population, color: FACTOR_COLORS.population }, { label: 'GDP per\nperson', value: k.affluence, color: FACTOR_COLORS.affluence }, { label: 'Energy\nper GDP', value: k.energyIntensity, color: FACTOR_COLORS.energyIntensity }, { label: 'CO2 per\nenergy', value: k.carbonIntensity, color: FACTOR_COLORS.carbonIntensity }, { label: 'CO2\n2022', value: e.co2[32], color: '#ece8df', total: true }], 'Mt');
  const members = PEERS[state.peer][1].filter((n) => DATA[n]);
  const peerRows = members.map((n) => ({ n, co2: DATA[n].co2[i(2024)], pc: DATA[n].co2_per_capita[i(2024)], ch: (DATA[n].co2[i(2024)] / DATA[n].co2[i(2010)] - 1) * 100 })).sort((a, b) => b.pc - a.pc);
  const sumSeries = YEARS.map((_, j) => members.reduce((s, n) => s + (DATA[n].co2[j] ?? 0), 0));
  const idxYears = YEARS.slice(10), pser = [{ name: 'Indonesia', color: '#d9b26f', values: toIndex(e.co2, 2000).slice(10) }, { name: PEERS[state.peer][0].split(' (')[0] + ' total', color: '#8fb3c9', values: toIndex(sumSeries, 2000).slice(10) }, { name: 'World', color: '#9a9fa8', values: toIndex(DATA.World.co2, 2000).slice(10) }];
  const svgP = svgEl(); lineChart(svgP, { years: idxYears, series: pser, yLabel: 'Index (2000 = 100)', zeroBase: false, label: 'Indonesia CO2 compared with its peer group and the world, index 2000 = 100' });
  const fc = FC.Indonesia, best = fc.methods.ensemble;
  root.append(tiles,
    h('div', { class: 'verdict' }, `Which rank to quote? #${r24} is fossil CO2 only. Including land use (peat fires, forest loss) Indonesia is #${rL}, but land-use CO2 swings between ${fmt(lucMin)} and ${fmt(lucMax)} Mt a year, so that rank is volatile.`),
    card("Fuel mix of Indonesia's fossil CO2", legendFor(Object.entries(FUEL_COLORS).map(([n, c]) => ({ name: n, color: c }))), svg, note('Coal went from under one fifth of fossil CO2 in 2000 to more than half in 2024.')),
    card(`What added ${fmt(tot)} Mt between 2010 and 2024`, svg2, note(`Coal accounts for ${((d[0][1] / tot) * 100).toFixed(0)}% of the increase.`)),
    k ? card('The four forces behind Indonesia, 2012 to 2022', svg3, note('Open the Drivers tab to change the years or the country.')) : null,
    card('Indonesia against its peers', h('div', { class: 'controls' }, [labelled('Peer group', select(Object.entries(PEERS).map(([key, v]) => [key, v[0]]), state.peer, (v) => { state.peer = v; render(); }, 'peer'))]), legendFor(pser), svgP,
      h('table', {}, [h('thead', {}, h('tr', {}, ['#', 'Country', 'CO2 2024 (Mt)', 'Per person (t)', 'Change since 2010'].map((t) => h('th', {}, t)))),
        h('tbody', {}, peerRows.map((r, j) => h('tr', { class: r.n === 'Indonesia' ? 'sel' : '' }, [h('td', {}, j + 1), h('td', {}, r.n), h('td', {}, fmt(r.co2)), h('td', {}, fmt(r.pc, 2)), h('td', {}, pct(r.ch, 0))])))]),
      note('Ranked by CO2 per person. Group totals are the sum of member countries.')),
    card('Target check on a comparable basis', (() => { const g = SEC.Indonesia?.['Total excluding LULUCF']?.ghg; return g ? h('p', {}, `Climate Watch, all greenhouse gases excluding land use: ${fmt(g[20])} Mt in 2010, ${fmt(g[33])} Mt in 2023 (${pct((g[33] / g[20] - 1) * 100, 0)}). Climate Action Tracker (CAT) estimates 2030 levels of 1,737 Mt (unconditional) and 1,643 Mt (conditional) excluding land use for the 2022 pledge. These are CAT's own conversions of the pledge percentages, not figures printed in the NDC, and we could not open the official document to check them. Both are above the 2023 level, so the pledge as converted by CAT would still allow growth.`) : h('p', {}, 'No data.'); })(), note(COPY.notes.ndc)),
    card('Outlook and target', h('p', {}, `Forecast 2030 (${COPY.methods.ensemble}): ${fmt(best.forecast[5])} Mt, with a typical held-out miss of ${VAL.methods.ensemble.median_held}% across countries.`), note(COPY.notes.ndc),
      h('button', { class: 'btn', type: 'button', onclick: () => { state.tab = 'scenarios'; state.sEnt = 'Indonesia'; render(); } }, 'Open Indonesia in Scenarios')));
}

/* ------------------------------ Method ------------------------------ */
function about(root) {
  const v = VAL;
  root.append(
    card('Why trust these numbers?', h('ul', {}, [
      `Every figure is computed from one public dataset (Our World in Data, release of 10 Nov 2026) and recomputed by the code in the repository; nothing is typed in by hand.`,
      `The forecast is checked on data it has not seen: ${v.origins.length} rolling origins, methods chosen on ${v.selection_origins.join(', ')} only, and scored on ${v.held_out_origin} (forecasting 2019-2024). ${v.entities} countries with at least 1 Mt of CO2 are used for the pooled scores.`,
      'The decomposition adds up exactly: the four effects sum to the total change (checked by unit tests).',
      'Selection bias is avoided on purpose: picking the best method per country did not beat a plain average of three methods.',
    ].map((t) => h('li', {}, t)))),
    card('Method', h('ul', {}, [
      'Four-factor LMDI (log-mean Divisia): CO2 = population x (GDP / population) x (energy / GDP) x (CO2 / energy). Effect of factor X between two years = L x ln(X1 / X0), where L = (CO2_1 - CO2_0) / ln(CO2_1 / CO2_0).',
      'Methods: naive (last value), linear trend on the last 10 years, damped Holt exponential smoothing, and the ensemble (their average).',
      'Bands: the 80th percentile of absolute percentage errors at each horizon from 1 to 6 years, pooled over five origins and over countries with at least 1 Mt of CO2.',
      'Targets: you choose the 2030 reduction versus 2019 yourself. The tab compares that path with the recent trend; it does not claim any particular climate goal.',
      'Driver model: CO2 in 2030 = CO2 in 2024 x the product of (1 + annual change) of the four factors over 6 years. Fuel levers: cuts applied to the 2024 fuel split, other sources unchanged.',
    ].map((t) => h('li', {}, t)))),
    card('Data and limits', h('p', {}, COPY.source), h('ul', {}, [
      'GDP series end in 2022 (Maddison Project via OWID), so driver and decoupling analysis stop at 2022.',
      'Energy uses the OWID primary energy series; its accounting method for non-fossil energy is not re-derived here.',
      'Consumption-based emissions are covered for only about half of the entities, so they are not used.',
      'Continental and income-group aggregates are excluded to avoid double counting; "World" is kept for comparison.',
      'The legacy OWID GitHub repository is archived; newer files with a different energy definition are published on the OWID site.',
      'Forecasts continue recent patterns; they are not predictions. The held-out test includes the 2020 shock, so the miss is larger than in a calm period.',
      'The target on the Scenarios tab is a number you choose, not an official goal. The pledge percentages (31.89% and 43.20% below business as usual) are quoted by CAT from the NDC; the absolute levels are CAT\'s own conversion and use different accounting from this dataset.',
      'Sector figures come from Climate Watch (to 2023) and use another inventory than OWID; the two disagree by up to about 20% in some years, so they are never mixed in one calculation.',
      'Tested in Chromium; not yet tested in Safari or Firefox.',
    ].map((t) => h('li', {}, t)))),
    card('Sources and licences', h('ul', {}, [
      'Our World in Data CO2 and greenhouse gas emissions dataset (github.com/owid/co2-data), 1990-2024.',
      'Climate Watch. 2026. GHG Emissions. Washington, DC: World Resources Institute, CC BY 4.0 (www.climatewatchdata.org/ghg-emissions). Agriculture series: FAO 2025, FAOSTAT Emissions Database. Fuel combustion series: GHG Emissions from Fuel Combustion, OECD/IEA, 2025. Climate Watch and its partners do not endorse this dashboard. The land-use series is not redistributed because FAO allows republication only on request.',
      'Climate Action Tracker (climateactiontracker.org, Indonesia targets page) for the pledge percentages and its own absolute 2030 levels excluding land use. The official Enhanced NDC (UNFCCC, 2022) could not be opened from this build environment, so cite the NDC document directly for anything beyond the percentages.',
    ].map((t) => h('li', {}, t)))),
    card('Author', h('p', {}, [`Built by ${AUTHOR.name}. `, h('a', { href: AUTHOR.github, rel: 'noopener' }, 'Source code'), ' · ', h('a', { href: AUTHOR.linkedin, rel: 'noopener' }, 'LinkedIn')])));
}

/* ------------------------------ Shell ------------------------------ */
const TABS = { overview, sectors, compare, drivers, forecast, scenarios, indonesia, about };
function save() { history.replaceState(null, '', `#${encodeState(state, KEYS)}`); }
function render() {
  $('#tabs').replaceChildren(...Object.keys(TABS).map((t) => h('button', { role: 'tab', 'aria-selected': String(state.tab === t), onclick: () => { state.tab = t; render(); } }, COPY.tabs[t])));
  const main = $('#main'); main.replaceChildren(); main.setAttribute('role', 'tabpanel');
  TABS[state.tab](main);
  main.prepend(h('p', { class: 'srcline' }, `Data used on this page: ${COPY.tabSource[state.tab]}`));
  main.prepend(h('details', { class: 'guide', open: '' }, [h('summary', {}, 'How to read this page'), h('ul', {}, COPY.guide[state.tab].map((x) => h('li', {}, x)))]));
  save(); apply();
}

function bootFoot() {
  const foot = $('#foot');
  foot.replaceChildren(h('span', {}, `${COPY.source} `), h('a', { href: AUTHOR.github, rel: 'noopener' }, 'Source code'), ' · ', h('a', { href: AUTHOR.linkedin, rel: 'noopener' }, AUTHOR.name),
    ' · ', h('button', { class: 'btn', type: 'button', onclick: () => { navigator.clipboard?.writeText(location.href); } }, 'Copy link to this view'));
}
async function boot() {
  [DATA, FC, META, SEC] = await Promise.all(['countries', 'forecasts', 'meta', 'sectors'].map((f) => fetch(`data/${f}.json`).then((r) => { if (!r.ok) throw new Error(f); return r.json(); })));
  VAL = META.validation; SEC = SEC.data;
  window.__miss = miss;
  names = ['World', ...Object.keys(DATA).filter((n) => n !== 'World').sort()];
  const got = decodeState(location.hash, defaults);
  for (const [k, v] of Object.entries(got)) if (k !== 'tab' || v in TABS) state[k] = v;
  if (!names.includes(state.dEnt)) state.dEnt = defaults.dEnt;
  state.slots = state.slots.map((s) => (s === '' || DATA[s] ? s : ''));
  if (!FC[state.fEnt]) state.fEnt = defaults.fEnt;
  if (!DATA[state.sEnt]) state.sEnt = defaults.sEnt;
  for (const k of ['cmpA', 'cmpB']) if (!DATA[state[k]]) state[k] = defaults[k];
  if (!SEC[state.secEnt]) state.secEnt = defaults.secEnt;
  setEntities(Object.keys(DATA)); setLang(state.lang === 'id' ? 'id' : 'en');
  $('#lang').replaceChildren(...[['en', 'EN'], ['id', 'ID']].map(([c, t]) => h('button', { type: 'button', 'aria-pressed': String(state.lang === c), 'aria-label': c === 'en' ? 'English' : 'Bahasa Indonesia', onclick: () => { state.lang = c; setLang(c); $('#lang').querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(['en', 'id'][i] === c))); boot2(); } }, t)));
  boot2();
}
function boot2() {
  $('#h-title').textContent = COPY.title; $('#h-sub').textContent = COPY.subtitle; bootFoot();
  render(); apply();
}
boot().catch((err) => { $('#main').textContent = 'Could not load data. Please reload the page.'; console.error(err); });
