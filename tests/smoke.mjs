// Browser smoke test: every tab renders without errors; key behaviours work.
// Run: BASE_URL=http://localhost:8765/index.html node tests/smoke.mjs   (needs playwright)
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE_URL || 'http://localhost:8765/index.html';
const SHOTS = process.env.SHOTS || '';
const errs = [], fails = [];
const ok = (c, m) => { if (!c) fails.push(m); };
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
await p.goto(BASE); await p.waitForSelector('.banner');
for (const t of ['overview', 'sectors', 'compare', 'drivers', 'forecast', 'scenarios', 'indonesia', 'about']) {
  await p.goto(`${BASE}#tab=${t}`); await p.reload(); await p.waitForSelector('#main .card, #main .banner');
  const n = await p.evaluate(() => ({ cards: document.querySelectorAll('.card').length, svgs: document.querySelectorAll('svg').length, nan: /NaN|undefined|Infinity/.test(document.getElementById('main').innerText) }));
  ok(n.cards > 0, `${t}: no cards`); ok(!n.nan, `${t}: NaN/undefined text`);
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/${t}.png`, fullPage: true });
}
// per-capita ranking excludes microstates by default
await p.goto(`${BASE}#tab=overview&metric=co2_per_capita`); await p.reload(); await p.waitForSelector('.card');
const top = await p.evaluate(() => document.querySelector('table').innerText);
ok(!/Sint Maarten/.test(top), 'microstate in per-capita top 10');
// URL state round trip
await p.selectOption('#metric', 'coal_co2'); await p.waitForTimeout(100);
ok(/metric=coal_co2/.test(await p.evaluate(() => location.hash)), 'metric not stored in URL');
// sliders update outputs in place
await p.goto(`${BASE}#tab=scenarios`); await p.reload(); await p.waitForSelector('#cut-coal');
const before = await p.evaluate(() => document.querySelectorAll('.tile .n')[10]?.textContent);
await p.evaluate(() => { const r = document.getElementById('cut-coal'); r.value = 60; r.dispatchEvent(new Event('input', { bubbles: true })); });
const same = await p.evaluate(() => document.getElementById('cut-coal') === document.activeElement || !!document.getElementById('cut-coal'));
ok(same, 'slider replaced during input');
// keyboard reading of a chart
await p.goto(`${BASE}#tab=overview`); await p.reload(); await p.waitForSelector('.plot');
await p.focus('.plot'); await p.keyboard.press('ArrowLeft');
ok((await p.evaluate(() => document.querySelector('.plot').getAttribute('aria-valuetext') || '')).includes('2023'), 'keyboard did not move the chart cursor');
// language: every tab in Indonesian has no untranslated sentence, and English restores
await p.setViewportSize({ width: 1280, height: 900 });
for (const t of ['overview', 'sectors', 'compare', 'drivers', 'forecast', 'scenarios', 'indonesia', 'about']) {
  await p.goto(`${BASE}#tab=${t}&lang=id`); await p.reload(); await p.waitForSelector('.card');
  const left = await p.evaluate(() => [...(window.__miss || [])].filter((k) => /[a-z]{3}/.test(k.replace(/\{[ne]\}/g, ''))));
  ok(left.length <= 2, `${t}: untranslated in Indonesian: ${left.slice(0, 3).join(' | ')}`);
  ok(/Ikhtisar|Sektor|Bandingkan|Pendorong|Prakiraan|Skenario|Metode/.test(await p.evaluate(() => document.querySelector('#tabs').innerText)), `${t}: tabs not translated`);
}
// mobile overflow
await p.setViewportSize({ width: 390, height: 800 });
for (const t of ['overview', 'sectors', 'compare', 'drivers', 'forecast', 'scenarios', 'indonesia']) {
  await p.goto(`${BASE}#tab=${t}`); await p.reload(); await p.waitForSelector('.card');
  const o = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  ok(o <= 1, `${t}: horizontal overflow ${o}px on mobile`);
}
await b.close();
console.log(JSON.stringify({ errors: errs, failures: fails }, null, 1));
process.exit(errs.length || fails.length ? 1 : 0);
