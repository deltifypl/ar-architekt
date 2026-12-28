// Składa całość w jeden plik HTML działający bez internetu.
import { build } from 'esbuild';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const pack = (entry) => build({ entryPoints: [entry], bundle: true, minify: true, format: 'iife', charset: 'utf8', write: false, target: ['safari17', 'chrome115'] });
const code = (r) => r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const js = code(await pack('src/main.js')), ar = code(await pack('src/ar.js'));
const lic = readFileSync('../LICENCJE-BIBLIOTEK.txt', 'utf8').replace(/&/g, '&amp;').replace(/</g, '&lt;');
const name = JSON.parse(readFileSync('package.json', 'utf8')).productName, mark = readFileSync('src/znak.svg', 'utf8').trim(); // nazwa programu: tylko w package.json
const page = (f) => readFileSync(f, 'utf8').replaceAll('%APP%', name).replaceAll('%ZNAK%', mark);
mkdirSync('dist', { recursive: true });
writeFileSync('dist/telefon.html', page('macos/telefon.html'));
writeFileSync('dist/index.html', page('src/index.html').replace('/*LICENCJE*/', () => lic).replace('/*APP*/', () => js));
writeFileSync('dist/ar.html', page('src/ar.html').replace('/*APP*/', () => ar));
// silnik AR w oryginalnej postaci, razem z licencją (tylko śledzenie pokoju, bez twarzy i nieba)
const xr = 'node_modules/@8thwall/engine-binary/dist/';
mkdirSync('dist/xr', { recursive: true });
for (const f of ['xr.js', 'xr-slam.js', 'LICENSE']) cpSync(xr + f, 'dist/xr/' + f);
console.log(`dist/index.html ${(js.length / 1024) | 0} kB`);
