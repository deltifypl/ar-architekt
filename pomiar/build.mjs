// Składa stronę pomiaru w dist/. Korzysta z node_modules aplikacji: wcześniej `npm install` w ../desktop.
import { createRequire } from 'node:module'; import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
const D = new URL('../desktop/', import.meta.url).pathname, S = new URL('./', import.meta.url).pathname, O = S + 'dist/', { build } = createRequire(D + 'package.json')('esbuild');
mkdirSync(O, { recursive: true }); for (const f of readdirSync(O)) rmSync(O + f, { recursive: true });
await build({ entryPoints: [S + 'src/pomiar.js'], bundle: true, minify: true, format: 'esm', charset: 'utf8', legalComments: 'none', nodePaths: [D + 'node_modules'], target: ['safari17', 'chrome115'], outfile: O + 'pomiar.js' });
const F = D + 'node_modules/@fontsource-variable/familjen-grotesk/';
for (const [a, b] of [['latin', 'latin'], ['latin-ext', 'ext']]) cpSync(`${F}files/familjen-grotesk-${a}-wght-normal.woff2`, `${O}familjen-${b}.woff2`);
cpSync(S + 'index.html', O + 'index.html'); writeFileSync(O + 'licencje.txt', `three.js (MIT)\n\n${readFileSync(D + 'node_modules/three/LICENSE', 'utf8')}\n\nFamiljen Grotesk (SIL OFL 1.1)\n\n${readFileSync(F + 'LICENSE', 'utf8')}`); console.log('pomiar/dist gotowe');
