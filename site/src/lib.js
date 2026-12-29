// Pure calculation helpers (no DOM). Covered by tests/lib.test.mjs
export const YEARS = Array.from({ length: 35 }, (_, i) => 1990 + i);

export const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

/** Index a series so that the base year equals 100. Null stays null. */
export function toIndex(series, baseYear = 1990) {
  const b = series[baseYear - 1990];
  if (!isNum(b) || b === 0) return series.map(() => null);
  return series.map((v) => (isNum(v) ? (v / b) * 100 : null));
}

/** Compound annual growth rate in percent between two year indexes. */
export function cagr(a, b, years) {
  if (!isNum(a) || !isNum(b) || a <= 0 || b <= 0 || years <= 0) return null;
  return ((b / a) ** (1 / years) - 1) * 100;
}

/** Constant annual percent change needed to go from `current` to `target` in `years`. */
export function requiredRate(current, target, years) {
  return cagr(current, target, years);
}

/** Target level given a baseline and a percent reduction (e.g. 48 for -48%). */
export function targetFromReduction(baseline, reductionPct) {
  return isNum(baseline) ? baseline * (1 - reductionPct / 100) : null;
}

const logMean = (a, b) => (a === b ? a : (b - a) / (Math.log(b) - Math.log(a)));

/**
 * LMDI (Kaya) decomposition of the change in CO2 between two years into
 * population, GDP per person and carbon intensity (CO2 per GDP) effects.
 * Returns null when any input is missing or non-positive.
 */
export function kaya(entity, y0, y1) {
  const i0 = y0 - 1990, i1 = y1 - 1990;
  const g = (k, i) => entity[k][i];
  const a = { co2: g('co2', i0), pop: g('population', i0), gdp: g('gdp', i0) };
  const b = { co2: g('co2', i1), pop: g('population', i1), gdp: g('gdp', i1) };
  for (const v of [...Object.values(a), ...Object.values(b)]) if (!isNum(v) || v <= 0) return null;
  const L = logMean(a.co2, b.co2);
  return {
    total: b.co2 - a.co2,
    population: L * Math.log(b.pop / a.pop),
    affluence: L * Math.log(b.gdp / b.pop / (a.gdp / a.pop)),
    intensity: L * Math.log(b.co2 / b.gdp / (a.co2 / a.gdp)),
  };
}

/**
 * Four-factor LMDI (Kaya) decomposition of the change in CO2 between two years:
 * population x GDP per person x energy intensity (energy per GDP) x carbon intensity of energy (CO2 per energy).
 * The four effects add up exactly to the total change. Returns null if any input is missing or non-positive.
 */
export function kaya4(entity, y0, y1) {
  const i0 = y0 - 1990, i1 = y1 - 1990;
  const get = (i) => ({ co2: entity.co2[i], pop: entity.population[i], gdp: entity.gdp[i], en: entity.primary_energy_consumption[i] });
  const a = get(i0), b = get(i1);
  for (const v of [...Object.values(a), ...Object.values(b)]) if (!isNum(v) || v <= 0) return null;
  const L = logMean(a.co2, b.co2);
  return {
    total: b.co2 - a.co2,
    population: L * Math.log(b.pop / a.pop),
    affluence: L * Math.log(b.gdp / b.pop / (a.gdp / a.pop)),
    energyIntensity: L * Math.log(b.en / b.gdp / (a.en / a.gdp)),
    carbonIntensity: L * Math.log(b.co2 / b.en / (a.co2 / a.en)),
  };
}

/** Annual percent growth of every Kaya factor over a window (compound rate). Null if data are missing. */
export function factorRates(entity, y0, y1) {
  const i0 = y0 - 1990, i1 = y1 - 1990, n = y1 - y0;
  const f = (i) => ({ pop: entity.population[i], apc: entity.gdp[i] / entity.population[i], ei: entity.primary_energy_consumption[i] / entity.gdp[i], ci: entity.co2[i] / entity.primary_energy_consumption[i] });
  const a = f(i0), b = f(i1);
  const r = { pop: cagr(a.pop, b.pop, n), affluence: cagr(a.apc, b.apc, n), energyIntensity: cagr(a.ei, b.ei, n), carbonIntensity: cagr(a.ci, b.ci, n) };
  return Object.values(r).every(isNum) ? r : null;
}

/** CO2 after `years` years when each factor changes by a constant annual percent (rates in percent). */
export function projectCo2(base, rates, years) {
  const g = (1 + rates.pop / 100) * (1 + rates.affluence / 100) * (1 + rates.energyIntensity / 100) * (1 + rates.carbonIntensity / 100);
  return base * g ** years;
}

/** Annual percent change of ONE factor needed to reach `target` from `base` in `years`, given the product of the other factors' growth. */
export function solveFactorRate(base, target, years, otherRates) {
  if (!isNum(base) || !isNum(target) || target <= 0 || base <= 0) return null;
  const others = otherRates.reduce((p, r) => p * (1 + r / 100), 1);
  return ((target / base) ** (1 / years) / others - 1) * 100;
}

/** CO2 in the target year when fuels (coal, oil, gas) are cut by the given percentages; other sources stay flat. */
export function fuelLeverCo2(entity, cuts, year = 2024) {
  const i = year - 1990, g = (k) => (isNum(entity[k][i]) ? entity[k][i] : 0);
  const kept = g('cement_co2') + g('flaring_co2');
  return kept + ['coal', 'oil', 'gas'].reduce((s, f) => s + g(`${f}_co2`) * (1 - (cuts[f] || 0) / 100), 0);
}

/** Largest contributors to the change in summed country CO2 between two years. */
export function contributors(countries, y0, y1, n = 10) {
  const i0 = y0 - 1990, i1 = y1 - 1990;
  const rows = Object.entries(countries).filter(([k, c]) => k !== 'World' && isNum(c.co2[i0]) && isNum(c.co2[i1]))
    .map(([k, c]) => ({ name: k, delta: c.co2[i1] - c.co2[i0] }));
  const total = rows.reduce((s, r) => s + r.delta, 0);
  rows.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  const top = rows.slice(0, n), rest = total - top.reduce((s, r) => s + r.delta, 0);
  return { total, top, rest };
}

/** Countries whose GDP rose while CO2 fell, under adjustable definitions. */
export function decoupling(countries, y0, y1, { minPop = 5e6, minGdp = 0, minCut = 0, relative = false } = {}) {
  const i0 = y0 - 1990, i1 = y1 - 1990, all = [];
  for (const [n, a] of Object.entries(countries)) {
    if (n === 'World') continue;
    const p = a.population[i1], g0 = a.gdp[i0], g1 = a.gdp[i1], c0 = a.co2[i0], c1 = a.co2[i1];
    if (![p, g0, g1, c0, c1].every(isNum) || p < minPop || g0 <= 0 || c0 <= 0) continue;
    all.push({ n, g: (g1 / g0 - 1) * 100, c: (c1 / c0 - 1) * 100 });
  }
  const hit = all.filter((x) => x.g > minGdp && (relative ? x.c < x.g : x.c < 0 && x.c < -minCut)).sort((a, b) => a.c - b.c);
  return { total: all.length, hit };
}

/** Rank of `name` among real countries for a metric/year (1 = highest); optional minimum population filter. */
export function rankOf(countries, name, metric, year, minPop = 0) {
  const i = year - 1990;
  const list = Object.entries(countries)
    .filter(([n, c]) => n !== 'World' && isNum(c[metric][i]) && (!minPop || (isNum(c.population[i]) && c.population[i] >= minPop)))
    .sort((x, y) => y[1][metric][i] - x[1][metric][i])
    .map(([n]) => n);
  const r = list.indexOf(name);
  return r < 0 ? null : r + 1;
}

/** Quantile (0..1) of a numeric array, ignoring non-numbers. */
export function quantile(arr, q) {
  const s = arr.filter(isNum).sort((a, b) => a - b);
  if (!s.length) return null;
  const pos = (s.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
  return s[lo] + (s[hi] - s[lo]) * (pos - lo);
}

/** Fuel shares (percent) of fossil CO2 for a year; null if the sum is 0. */
export function fuelMix(entity, year) {
  const i = year - 1990;
  const keys = ['coal_co2', 'oil_co2', 'gas_co2', 'cement_co2', 'flaring_co2'];
  const vals = keys.map((k) => (isNum(entity[k][i]) ? entity[k][i] : 0));
  const t = vals.reduce((x, y) => x + y, 0);
  if (!t) return null;
  return Object.fromEntries(keys.map((k, j) => [k.replace('_co2', ''), (vals[j] / t) * 100]));
}

export function fmt(v, d = 0) {
  if (!isNum(v)) return 'n/a';
  return v.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d });
}
export const pct = (v, d = 1) => (isNum(v) ? `${v > 0 ? '+' : ''}${v.toFixed(d)}%` : 'n/a');

/** Hash state: "#tab=forecast&fEnt=Indonesia&slots=World,Indonesia". Only whitelisted keys are read back. */
export function encodeState(state, keys) {
  const p = new URLSearchParams();
  for (const k of keys) { const v = state[k]; if (v == null) continue; p.set(k, Array.isArray(v) ? v.filter(Boolean).join('|') : String(v)); }
  return p.toString();
}
export function decodeState(hash, defaults) {
  const out = {}, raw = hash.replace(/^#/, '');
  if (!raw) return out;
  if (!raw.includes('=')) { out.tab = raw; return out; }
  const p = new URLSearchParams(raw);
  for (const [k, d] of Object.entries(defaults)) {
    if (!p.has(k)) continue;
    const v = p.get(k);
    if (Array.isArray(d)) out[k] = [...v.split('|'), '', '', '', ''].slice(0, d.length);
    else if (typeof d === 'number') { const x = Number(v); if (Number.isFinite(x)) out[k] = x; }
    else if (typeof d === 'boolean') out[k] = v === 'true';
    else out[k] = v;
  }
  return out;
}

/** Plain-language note for charts (used as aria-label). */
export function describeSeries(name, years, values, unit) {
  const idx = values.map((v, i) => [v, i]).filter(([v]) => isNum(v));
  if (!idx.length) return `${name}: no data.`;
  const [v0, i0] = idx[0], [v1, i1] = idx[idx.length - 1];
  return `${name}: from ${fmt(v0, 1)} ${unit} in ${years[i0]} to ${fmt(v1, 1)} ${unit} in ${years[i1]}.`;
}

/** Each Kaya factor and CO2 as an index (base year = 100). Null entries where data are missing. */
export function factorIndex(entity, baseYear) {
  const b = baseYear - 1990, n = YEARS.length;
  const raw = {
    'CO2': entity.co2, 'Population': entity.population,
    'GDP per person': YEARS.map((_, i) => (isNum(entity.gdp[i]) && isNum(entity.population[i]) ? entity.gdp[i] / entity.population[i] : null)),
    'Energy per GDP': YEARS.map((_, i) => (isNum(entity.primary_energy_consumption[i]) && isNum(entity.gdp[i]) && entity.gdp[i] > 0 ? entity.primary_energy_consumption[i] / entity.gdp[i] : null)),
    'CO2 per energy': YEARS.map((_, i) => (isNum(entity.co2[i]) && isNum(entity.primary_energy_consumption[i]) && entity.primary_energy_consumption[i] > 0 ? entity.co2[i] / entity.primary_energy_consumption[i] : null)),
  };
  const out = {};
  for (const [k, v] of Object.entries(raw)) { const base = v[b]; out[k] = v.map((x) => (isNum(x) && isNum(base) && base > 0 ? (x / base) * 100 : null)); }
  return out;
}

/** Sectors that add up to "Total excluding land use" (bunker fuels are reported separately). */
export const SECTOR_PARTS = ['Electricity/Heat', 'Manufacturing/Construction', 'Transportation', 'Building', 'Other Fuel Combustion', 'Fugitive Emissions', 'Industrial Processes', 'Agriculture', 'Waste'];

/** Sector table for one entity between two years (index 0 = 1990). Greenhouse gases in MtCO2e. */
export function sectorTable(sec, y0, y1) {
  const i0 = y0 - 1990, i1 = y1 - 1990, tot = sec['Total excluding LULUCF']?.ghg;
  if (!tot || !isNum(tot[i0]) || !isNum(tot[i1])) return null;
  const rows = SECTOR_PARTS.filter((s) => sec[s]?.ghg && isNum(sec[s].ghg[i0]) && isNum(sec[s].ghg[i1])).map((s) => {
    const g = sec[s].ghg, c = sec[s].co2;
    const co2 = c && isNum(c[i1]) ? c[i1] : null;
    return { sector: s, a: g[i0], b: g[i1], delta: g[i1] - g[i0], share: (g[i1] / tot[i1]) * 100, change: g[i0] > 0 ? (g[i1] / g[i0] - 1) * 100 : null, co2, other: co2 == null ? null : g[i1] - co2 };
  }).sort((x, y) => y.b - x.b);
  const resid = tot[i1] - tot[i0] - rows.reduce((s, r) => s + r.delta, 0);
  return { rows, totalA: tot[i0], totalB: tot[i1], resid, partial: Math.abs(resid) / tot[i1] > 0.05 || rows.reduce((x, r) => x + r.b, 0) / tot[i1] < 0.95 };
}

/** Share (percent) of each sector in the sum of the nine sectors for one year. A sector the source does not list counts as zero;
 *  returns null when the listed sectors cover less than 95% of the reported total (an incomplete split). */
export function sectorShares(sec, year) {
  const i = year - 1990, vals = SECTOR_PARTS.map((k) => (sec[k]?.ghg && isNum(sec[k].ghg[i]) ? sec[k].ghg[i] : 0));
  const t = vals.reduce((a, b) => a + b, 0), tot = sec['Total excluding LULUCF']?.ghg?.[i];
  if (!(t > 0) || !isNum(tot) || t / tot < 0.95 || t / tot > 1.05) return null;
  return Object.fromEntries(SECTOR_PARTS.map((k, j) => [k, (vals[j] / t) * 100]));
}

/** Tonnes of CO2-equivalent per person by sector (population in people). */
export function sectorPerPerson(sec, population, year) {
  const i = year - 1990, pop = population?.[i];
  if (!isNum(pop) || pop <= 0) return null;
  return Object.fromEntries(SECTOR_PARTS.map((k) => [k, sec[k]?.ghg && isNum(sec[k].ghg[i]) ? (sec[k].ghg[i] * 1e6) / pop : null]));
}
