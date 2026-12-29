import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'node:fs';
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const all = new Set(); const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
const tabs = ['overview', 'sectors', 'compare', 'drivers', 'forecast', 'scenarios', 'indonesia', 'about'];
const extra = ['', '&metric=co2_per_capita', '&metric=coal_co2', '&metric=energy_per_gdp', '&sEnt=China', '&sEnt=World', '&fEnt=China', '&fEnt=Andorra', '&fMethod=naive', '&fMethod=holt', '&fMethod=linear10', '&secEnt=Andorra', '&secEnt=World', '&secEnt=China', '&cmpA=Germany&cmpB=India', '&cmpA=Indonesia&cmpB=Indonesia', '&cmpMetric=co2', '&cmpIdx=true', '&peer=g20', '&sCustom=60', '&index=true'];
for (const t of tabs) for (const x of extra) {
  await p.goto(`http://localhost:8765/#tab=${t}&lang=id${x}`); await p.reload(); await p.waitForTimeout(450);
  // open details and interact a little
  await p.evaluate(() => { document.querySelectorAll('details').forEach((d) => (d.open = true)); document.querySelectorAll('input[type=range]').forEach((r, i) => { r.value = i % 2 ? r.min : r.max; r.dispatchEvent(new Event('input', { bubbles: true })); }); });
  await p.waitForTimeout(150);
  (await p.evaluate(() => [...window.__miss])).forEach((k) => all.add(k));
}
// select options across tabs
fs.writeFileSync(new URL('./untranslated.json', import.meta.url).pathname, JSON.stringify([...all].sort(), null, 1));
console.log(all.size, errs.slice(0, 3));
await b.close();
