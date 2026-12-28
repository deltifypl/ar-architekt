# Strona Arvidi

Statyczna strona produktu. Czyta DXF tym samym kodem co aplikacja (`../desktop/src/dxf.js`, `build3d.js`), w całości w przeglądarce.

```bash
cd ../desktop && npm install
cd ../strona && node build.mjs
```

Gotowe pliki są w `strona/dist/`. `./publikuj.sh` buduje stronę i publikuje ją na https://arvidi.deltify.pl (GitHub Pages, gałąź `gh-pages`).
