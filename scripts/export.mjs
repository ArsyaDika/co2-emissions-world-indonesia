// Copy site/ to dist/ and scan for leaks. Exit code 1 on any hit.
import { cpSync, rmSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, extname } from 'node:path';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const src = join(root, 'site'), dist = join(root, 'dist');
rmSync(dist, { recursive: true, force: true });
cpSync(src, dist, { recursive: true });
writeFileSync(join(dist, '.nojekyll'), '');

const FORBIDDEN = [/[A-Za-z]:\\/, /\/mnt\//, /\/home\//, /C:\/Users/i, /localhost/, /TODO|FIXME|PLACEHOLDER|lorem ipsum/i, /api[_-]?key|secret|token/i];
let hits = 0, files = 0;
(function walk(d) {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) { walk(p); continue; }
    files++;
    if (!['.js', '.html', '.css', '.json', '.md'].includes(extname(p))) continue;
    const t = readFileSync(p, 'utf8');
    for (const re of FORBIDDEN) { const m = t.match(re); if (m) { console.error(`LEAK? ${p}: ${m[0]}`); hits++; } }
  }
})(dist);
console.log(`dist ready: ${files} files, ${hits} findings`);
process.exit(hits ? 1 : 0);
