// Składa stronę pomiaru w dist/. Korzysta z node_modules aplikacji: wcześniej `npm install` w ../desktop.
import { createRequire } from 'node:module'; import { createHash } from 'node:crypto'; import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
const D = new URL('../desktop/', import.meta.url).pathname, S = new URL('./', import.meta.url).pathname, PROBA = process.argv.includes('--proba'), O = S + (PROBA ? 'dist-proba/' : 'dist/'), { build } = createRequire(D + 'package.json')('esbuild');
mkdirSync(O, { recursive: true }); for (const f of readdirSync(O)) rmSync(O + f, { recursive: true });
await build({ entryPoints: [S + 'src/panel.js'], bundle: true, minify: true, format: 'esm', charset: 'utf8', legalComments: 'none', nodePaths: [D + 'node_modules'], plugins: PROBA ? [{ name: 'atrapa', setup: (b) => b.onResolve({ filter: /\/chmura\.js$/ }, () => ({ path: S + 'test/atrapa.js' })) }] : [], target: ['safari17', 'chrome115'], outfile: O + 'pomiar.js' });
const F = D + 'node_modules/@fontsource-variable/familjen-grotesk/';
for (const [a, b] of [['latin', 'latin'], ['latin-ext', 'ext']]) cpSync(`${F}files/familjen-grotesk-${a}-wght-normal.woff2`, `${O}familjen-${b}.woff2`);
cpSync(S + 'index.html', O + 'index.html'); cpSync(S + '../strona/favicon.svg', O + 'favicon.svg'); writeFileSync(O + 'licencje.txt', `three.js (MIT)\n\n${readFileSync(D + 'node_modules/three/LICENSE', 'utf8')}\n\nsupabase-js (MIT)\n\n${readFileSync(S + 'node_modules/@supabase/supabase-js/LICENSE', 'utf8')}\n\nFamiljen Grotesk (SIL OFL 1.1)\n\n${readFileSync(F + 'LICENSE', 'utf8')}`); 
const skrot = createHash('sha256'); for (const f of ['pomiar.js', 'index.html']) skrot.update(readFileSync(O + f)); writeFileSync(O + 'sw.js', readFileSync(S + 'src/sw.js', 'utf8').replace('__WERSJA__', `arvidi-${skrot.digest('hex').slice(0, 12)}`));
console.log(`${O} gotowe`);
