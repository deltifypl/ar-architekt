// Składa stronę w dist/ (same pliki statyczne, bez zapytań na zewnątrz). Użycie: node build.mjs
import { createRequire } from 'node:module';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
const D = new URL('../desktop/', import.meta.url).pathname, S = new URL('./', import.meta.url).pathname, O = S + 'dist/';
const { build } = createRequire(D + 'package.json')('esbuild');
rmSync(O, { recursive: true, force: true }); mkdirSync(O);
await build({ entryPoints: [S + 'src/strona.js'], bundle: true, minify: true, format: 'esm', charset: 'utf8', legalComments: 'none', nodePaths: [D + 'node_modules'], target: ['safari17', 'chrome115'], outfile: O + 'strona.js' });
const F = D + 'node_modules/@fontsource-variable/familjen-grotesk/';
cpSync(F + 'files/familjen-grotesk-latin-wght-normal.woff2', O + 'familjen-latin.woff2'); cpSync(F + 'files/familjen-grotesk-latin-ext-wght-normal.woff2', O + 'familjen-ext.woff2');
for (const f of ['index.html', 'favicon.svg', 'share.jpg']) if (existsSync(S + f)) cpSync(S + f, O + f);
const three = readFileSync(D + 'node_modules/three/LICENSE', 'utf8'), font = readFileSync(F + 'LICENSE', 'utf8');
writeFileSync(O + 'licencje.txt', `three.js (MIT)\n\n${three}\n\n${'='.repeat(60)}\nFamiljen Grotesk (SIL OFL 1.1)\n\n${font}`);
writeFileSync(O + 'CNAME', 'arvidi.deltify.pl\n'); writeFileSync(O + '.nojekyll', ''); // GitHub Pages
console.log('strona/dist gotowe');
