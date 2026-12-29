// Language layer: the interface is written in English and translated at the text-node level.
// A sentence is looked up after numbers become {n} and country names become {e}.
import { ID } from './id.js';
let lang = 'en', entRe = null, obs = null, busy = false;
const NUM = /(?<![A-Za-z0-9_])[+\-\u2212\u00b1#]?\d+(?:,\d{3})*(?:\.\d+)?%?/g;
export const miss = new Set();
export function setEntities(list) {
  const esc = list.filter((n) => n.length > 2).sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  entRe = new RegExp(`(?<![A-Za-z])(?:${esc.join('|')})(?![A-Za-z])`, 'g');
}
const PROT = [['Our World in Data', '{o}'], ['World Resources Institute', '{w}']];
const PUNCT = /([.,;:!?]+)$/;
function lookup(piece) {
  const m = piece.match(PUNCT), tail = m ? m[1] : '', core = m ? piece.slice(0, -tail.length) : piece;
  if (!core) return null;
  let t = core;
  for (const [a, b] of PROT) t = t.split(a).join(b);
  const nums = [], ents = [];
  const k = t.replace(entRe || /$^/g, (x) => { ents.push(x); return '{e}'; }).replace(NUM, (x) => { nums.push(x); return '{n}'; });
  const hit = ID[core] ?? ID[k];
  if (hit == null) return null;
  let i = 0, j = 0;
  const out = ID[core] != null ? hit : hit.replace(/\{n(\d?)\}|\{e(\d?)\}/g, (x, ni, ei) => (x[1] === 'n' ? nums[ni ? +ni - 1 : i++] ?? '' : (ents[ei ? +ei - 1 : j++] === 'World' ? 'Dunia' : ents[ei ? +ei - 1 : j - 1] ?? '')));
  return out.replace('{o}', 'Our World in Data').replace('{w}', 'World Resources Institute') + (hit.endsWith(tail) && tail ? '' : tail);
}
function split(text, re) { return text.split(re).filter((x) => x && x.trim()); }
function trCore(core) {
  const whole = lookup(core);
  if (whole != null) return whole;
  const sents = split(core, /(?<=[.!?])\s+(?=[A-Z"{\d])/);
  if (sents.length > 1) return sents.map(trCore).join(' ');
  const clauses = /percent|index points|MtCO2e|from \d/.test(core) ? split(core, /(?<=[,;])\s+/) : [];
  if (clauses.length > 1) return clauses.map(trCore).join(' ');
    miss.add(PROT.reduce((t, [a, b]) => t.split(a).join(b), core.replace(PUNCT, '')).replace(entRe || /$^/g, '{e}').replace(NUM, '{n}'));
  return core;
}
const OUT = new Set();
export function tr(text) {
  if (lang !== 'id' || !text || !/[A-Za-z]/.test(text)) return text;
  const lead = text.match(/^\s*/)[0], trail = text.match(/\s*$/)[0], core = text.trim();
  if (OUT.has(core)) return text;
  const out = trCore(core.replace(/\s*\n\s*/g, ' ').replace(/[ \t]+/g, ' '));
  OUT.add(out);
  return lead + out + trail;
}
const ATTRS = ['aria-label', 'title'];
function walk(root) {
  if (root.nodeType === 3) { const v = tr(root.nodeValue); if (v !== root.nodeValue) root.nodeValue = v; return; }
  if (root.nodeType !== 1) return;
  if (/^(SCRIPT|STYLE)$/.test(root.tagName)) return;
  for (const a of ATTRS) if (root.hasAttribute(a)) { const v = tr(root.getAttribute(a)); if (v !== root.getAttribute(a)) root.setAttribute(a, v); }
  for (const c of root.childNodes) walk(c);
}
export function apply(root = document.body) { if (lang !== 'id') return; busy = true; try { walk(root); document.title = tr(document.title); } finally { busy = false; obs?.takeRecords(); } }
export function setLang(l) {
  lang = l; document.documentElement.lang = l;
  if (obs) obs.disconnect();
  if (l === 'id') {
    obs = new MutationObserver((ms) => { if (busy) return; busy = true; try { for (const m of ms) { if (m.type === 'characterData') walk(m.target); else if (m.type === 'attributes') walk(m.target); else m.addedNodes.forEach((n) => walk(n)); } } finally { busy = false; obs.takeRecords(); } });
    obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
}
export const getLang = () => lang;
