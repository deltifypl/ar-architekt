import test from 'node:test'; import assert from 'node:assert/strict';
import { sciana } from '../src/geo.js'; import { rysunek, dxf, svg, opis } from '../src/rysunek.js'; import { parseDxf } from '../../desktop/src/dxf.js';
const P = { m: { dol: 3600, gora: 3604, lewa: 2600, prawa: 2597 }, zdjecia: [], elementy: [{ id: 'e1', typ: 'okno', nazwa: 'Okno <1>', znaki: {}, m: { w: 1200, h: 1300, x: 1000, y: 900 } }] };
const r = rysunek(P, sciana(P.m, { a: 1.38, tol: .1 }));
test('rysunek pokazuje surowe pomiary, szacunek ma „ok.”', () => {
  const t = r.T.map((x) => x.tekst); for (const w of ['3600', '3604', '2600', '2597', '1200', '1300', '1000', '900']) assert.ok(t.includes(w), w);
  assert.equal(opis(null, 1234), 'ok. 1230'); assert.ok(!svg(r).includes('<1>'));
});
test('DXF ma warstwy, milimetry i czyste ASCII', () => {
  const d = dxf(r, 'Łazienka żółta'); assert.match(d, /^[\x20-\x7e\r\n]*$/); assert.match(d, /Lazienka zolta/);
  const l = d.split('\r\n'), x = []; for (let i = 0; i < l.length - 1; i++) if (l[i] === 'LINE' && l[i + 2] === 'OTWORY') x.push(+l[i + 4], +l[i + 8]);
  assert.ok(Math.abs(Math.max(...x) - Math.min(...x) - 1200) < .2);
});
test('DXF wczytuje się w aplikacji Arvidi', () => { const p = parseDxf(dxf(r, 'x')); assert.equal(p.headerUnit, "mm"); assert.ok(["SCIANA", "OTWORY", "WYMIARY"].every((n) => p.layers.some((l) => l.name === n))); });
