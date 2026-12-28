// Składa całość w jeden plik HTML działający bez internetu.
import { build } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const r = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', charset: 'utf8', write: false, target: ['safari17', 'chrome115'] });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const lic = readFileSync('../LICENCJE-BIBLIOTEK.txt', 'utf8').replace(/&/g, '&amp;').replace(/</g, '&lt;');
mkdirSync('dist', { recursive: true });
writeFileSync('dist/index.html', readFileSync('src/index.html', 'utf8').replace('/*LICENCJE*/', () => lic).replace('/*APP*/', () => js));
console.log(`dist/index.html ${(js.length / 1024) | 0} kB`);
