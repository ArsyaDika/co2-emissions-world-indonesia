import test from 'node:test';
import assert from 'node:assert/strict';
import { toIndex, cagr, requiredRate, targetFromReduction, kaya, quantile, fuelMix, rankOf } from '../site/src/lib.js';

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`);

test('toIndex sets base year to 100 and keeps nulls', () => {
  const s = Array(35).fill(null); s[0] = 50; s[1] = 100; s[34] = 25;
  const r = toIndex(s);
  assert.equal(r[0], 100); assert.equal(r[1], 200); assert.equal(r[34], 50); assert.equal(r[2], null);
});
test('toIndex returns all null when base is missing', () => {
  assert.ok(toIndex(Array(35).fill(null)).every((v) => v === null));
});
test('cagr and requiredRate', () => {
  near(cagr(100, 121, 2), 10);
  near(requiredRate(100, 50, 1), -50);
  assert.equal(cagr(0, 10, 3), null);
  assert.equal(cagr(10, 20, 0), null);
});
test('targetFromReduction', () => {
  near(targetFromReduction(1000, 48), 520);
  assert.equal(targetFromReduction(null, 10), null);
});
test('kaya effects add up to total change', () => {
  const mk = (arr) => { const a = Array(35).fill(null); a[22] = arr[0]; a[32] = arr[1]; return a; };
  const e = { co2: mk([700, 800]), population: mk([240e6, 270e6]), gdp: mk([2e12, 3.2e12]) };
  const r = kaya(e, 2012, 2022);
  near(r.population + r.affluence + r.intensity, r.total, 1e-6);
  assert.equal(Math.round(r.total), 100);
  assert.ok(r.affluence > 0 && r.intensity < 0);
});
test('kaya returns null on missing GDP', () => {
  const mk = (v) => { const a = Array(35).fill(null); a[22] = v; a[32] = v; return a; };
  assert.equal(kaya({ co2: mk(1), population: mk(1), gdp: Array(35).fill(null) }, 2012, 2022), null);
});
test('quantile ignores non-numbers', () => {
  near(quantile([1, 2, 3, 4, null, NaN], 0.5), 2.5);
  assert.equal(quantile([], 0.5), null);
});
test('fuelMix sums to 100', () => {
  const k = ['coal_co2', 'oil_co2', 'gas_co2', 'cement_co2', 'flaring_co2'];
  const e = Object.fromEntries(k.map((x, j) => [x, Array(35).fill(j + 1)]));
  const m = fuelMix(e, 2000);
  near(Object.values(m).reduce((x, y) => x + y, 0), 100);
});
test('rankOf excludes World', () => {
  const mk = (v) => Array(35).fill(v);
  const c = { World: { co2: mk(100) }, A: { co2: mk(10) }, B: { co2: mk(20) } };
  assert.equal(rankOf(c, 'B', 'co2', 2000), 1);
  assert.equal(rankOf(c, 'A', 'co2', 2000), 2);
  assert.equal(rankOf(c, 'World', 'co2', 2000), null);
});

import { kaya4, factorRates, projectCo2, solveFactorRate, fuelLeverCo2, contributors, decoupling, encodeState, decodeState, describeSeries } from '../site/src/lib.js';
import { readFileSync } from 'node:fs';
const DATA = JSON.parse(readFileSync(new URL('../site/data/countries.json', import.meta.url)));

test('kaya4 effects add up to the total and match 3-factor split', () => {
  for (const n of ['Indonesia', 'China', 'Germany', 'India']) {
    const k = kaya4(DATA[n], 2012, 2022);
    assert.ok(k);
    const sum = k.population + k.affluence + k.energyIntensity + k.carbonIntensity;
    assert.ok(Math.abs(sum - k.total) < 1e-6 * Math.abs(k.total) + 1e-6, `${n}: ${sum} vs ${k.total}`);
    const k3 = kaya(DATA[n], 2012, 2022);
    assert.ok(Math.abs(k.energyIntensity + k.carbonIntensity - k3.intensity) < 1e-6 * Math.abs(k3.intensity) + 1e-6);
  }
});
test('kaya4 returns null when a factor is missing', () => {
  const e = JSON.parse(JSON.stringify(DATA.Indonesia)); e.primary_energy_consumption[22] = null;
  assert.equal(kaya4(e, 2012, 2022), null);
});
test('projectCo2 and solveFactorRate are inverse', () => {
  const rates = { pop: 1, affluence: 3, energyIntensity: -1.5, carbonIntensity: 0 };
  const target = projectCo2(1000, rates, 6);
  const solved = solveFactorRate(1000, target, 6, [1, 3, -1.5]);
  assert.ok(Math.abs(solved) < 1e-9);
  assert.equal(solveFactorRate(1000, -5, 6, [1]), null);
});
test('factorRates compound to the CO2 growth rate', () => {
  const r = factorRates(DATA.Indonesia, 2012, 2022), c = cagr(DATA.Indonesia.co2[22], DATA.Indonesia.co2[32], 10);
  const g = ((1 + r.pop / 100) * (1 + r.affluence / 100) * (1 + r.energyIntensity / 100) * (1 + r.carbonIntensity / 100) - 1) * 100;
  assert.ok(Math.abs(g - c) < 1e-6);
});
test('fuelLeverCo2 equals fossil total with no cuts and falls with cuts', () => {
  const e = DATA.Indonesia, base = fuelLeverCo2(e, {});
  assert.ok(Math.abs(base - e.co2[34]) / e.co2[34] < 0.01);
  assert.ok(fuelLeverCo2(e, { coal: 50 }) < base);
});
test('contributors top + rest equals total', () => {
  const c = contributors(DATA, 2012, 2024, 10);
  assert.ok(Math.abs(c.top.reduce((s, r) => s + r.delta, 0) + c.rest - c.total) < 1e-6);
  assert.equal(c.top.length, 10);
});
test('decoupling is stricter with higher thresholds and the relative version is looser', () => {
  const base = decoupling(DATA, 2012, 2022).hit.length, strict = decoupling(DATA, 2012, 2022, { minGdp: 5, minCut: 5 }).hit.length, rel = decoupling(DATA, 2012, 2022, { relative: true }).hit.length;
  assert.ok(strict < base && base < rel);
  assert.equal(base, 39);
});
test('rankOf with a population filter drops microstates', () => {
  const plain = rankOf(DATA, 'Indonesia', 'co2_per_capita', 2024), filtered = rankOf(DATA, 'Indonesia', 'co2_per_capita', 2024, 5e6);
  assert.ok(filtered <= plain);
  assert.equal(rankOf(DATA, 'Sint Maarten (Dutch part)', 'co2_per_capita', 2024, 1e6), null);
});
test('state round trip keeps arrays, numbers and booleans', () => {
  const d = { tab: 'overview', slots: ['', '', '', ''], year: 2024, index: false, metric: 'co2' };
  const s = { tab: 'forecast', slots: ['World', 'Indonesia', '', ''], year: 2019, index: true, metric: 'co2_per_capita' };
  const out = decodeState('#' + encodeState(s, Object.keys(d)), d);
  assert.deepEqual(out, s);
  assert.deepEqual(decodeState('#drivers', d), { tab: 'drivers' });
  assert.deepEqual(decodeState('#year=abc', d), {});
});
test('describeSeries mentions first and last year', () => {
  const t = describeSeries('X', [1990, 1991, 1992], [1, null, 3], 'Mt');
  assert.ok(t.includes('1990') && t.includes('1992'));
});

import { sectorTable, SECTOR_PARTS } from '../site/src/lib.js';
const SEC = JSON.parse(readFileSync(new URL('../site/data/sectors.json', import.meta.url))).data;
test('sector parts add up to total excluding land use (within 2%)', () => {
  for (const n of ['Indonesia', 'World', 'China', 'Germany']) {
    const t = sectorTable(SEC[n], 1990, 2023);
    assert.ok(t, n);
    const sum = t.rows.reduce((s, r) => s + r.b, 0);
    assert.ok(Math.abs(sum - t.totalB) / t.totalB < 0.02, `${n}: ${sum} vs ${t.totalB}`);
    assert.ok(Math.abs(t.resid) / t.totalB < 0.05, `${n} residual ${t.resid}`);
  }
});
test('sectorTable returns null without data and sorts descending', () => {
  assert.equal(sectorTable({}, 2010, 2023), null);
  const t = sectorTable(SEC.Indonesia, 2010, 2023);
  for (let i = 1; i < t.rows.length; i++) assert.ok(t.rows[i - 1].b >= t.rows[i].b);
  assert.equal(SECTOR_PARTS.length, 9);
});

import { sectorShares, sectorPerPerson } from '../site/src/lib.js';
test('sector shares add up to 100 and per-person values are plausible', () => {
  const sh = sectorShares(SEC.Indonesia, 2023);
  assert.ok(Math.abs(Object.values(sh).reduce((a, b) => a + b, 0) - 100) < 1e-9);
  assert.equal(sectorShares({}, 2023), null);
  const pp = sectorPerPerson(SEC.World, DATA.World.population, 2023), sum = Object.values(pp).reduce((a, b) => a + b, 0);
  assert.ok(sum > 5 && sum < 10, `world per person ${sum}`);
  assert.equal(sectorPerPerson(SEC.World, [], 2023), null);
});

test('incomplete sector splits are flagged, not shown as complete', () => {
  assert.equal(sectorTable(SEC.Andorra, 2010, 2023).partial, true);
  assert.equal(sectorShares(SEC.Andorra, 2023), null);
  assert.equal(sectorTable(SEC.Indonesia, 2010, 2023).partial, false);
  assert.ok(sectorShares(SEC.Burundi, 2023), 'one missing small sector is tolerated');
});
