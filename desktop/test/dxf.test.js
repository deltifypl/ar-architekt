import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import * as THREE from 'three';
import { parseDxf, bounds, guessUnit, UNIT_M } from '../src/dxf.js';
import { buildModel, guessRoles, chain, regions } from '../src/build3d.js';

const wrap = (ents, { units = 4, blocks = '' } = {}) =>
  `0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1009\n9\n$INSUNITS\n70\n${units}\n0\nENDSEC\n0\nSECTION\n2\nBLOCKS\n${blocks}0\nENDSEC\n0\nSECTION\n2\nENTITIES\n${ents}0\nENDSEC\n0\nEOF\n`;
const line = (a, b, c, d, l = 'SCIANY') => `0\nLINE\n8\n${l}\n10\n${a}\n20\n${b}\n11\n${c}\n21\n${d}\n`;
const rect = (x, y, w, h, l) => line(x, y, x + w, y, l) + line(x + w, y, x + w, y + h, l) + line(x + w, y + h, x, y + h, l) + line(x, y + h, x, y, l);
const lw = (pts, l = 'SCIANY', extra = '') => `0\nLWPOLYLINE\n8\n${l}\n70\n1\n${extra}` + pts.map(([x, y, b]) => `10\n${x}\n20\n${y}\n${b ? `42\n${b}\n` : ''}`).join('');
const model = (d, o = {}) => {
  const b = bounds(d.layers), mode = o.mode ?? 'plan';
  return buildModel(d.layers, { scale: 0.001, mode, roles: guessRoles(d.layers, mode).roles, height: 2.6, origin: [b[0], b[1]], ...o });
};
const size = (g) => new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3()).toArray();
const near = (a, b, t = 1e-3) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < t, `${a} != ${b}`));
const volume = (g) => { // objętość ze znakiem: sprawdza też kierunek ścianek
  let v = 0;
  for (const m of g.children) {
    const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry, p = geo.attributes.position;
    const [a, b, c] = [0, 1, 2].map(() => new THREE.Vector3());
    for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); v += a.dot(b.cross(c)) / 6; }
  }
  return v;
};

test('pokój z linii: ściany z otworem, wymiary 1:1, podstawa na podłodze', () => {
  const d = parseDxf(wrap(rect(0, 0, 5000, 4000) + rect(200, 200, 4600, 3600)));
  const g = model(d);
  near(size(g), [5, 2.6, 4]);
  near([volume(g)], [(20 - 4.6 * 3.6) * 2.6], 1e-2);
  assert.ok(Math.abs(new THREE.Box3().setFromObject(g).min.y) < 1e-6);
});

test('sam obrys pokoju nie zamienia się w pełny blok', () => {
  const g = model(parseDxf(wrap(rect(0, 0, 5000, 4000))));
  assert.ok(volume(g) < 1, `objętość ${volume(g)}`);
});

test('współrzędne geodezyjne nie psują dokładności', () => {
  const X = 5_600_000_000, g = model(parseDxf(wrap(rect(X, X, 5000, 4000) + rect(X + 200, X + 200, 4600, 3600))));
  near(size(g), [5, 2.6, 4]);
});

test('blok: obrót, skala, warstwa dziedziczona', () => {
  const blocks = `0\nBLOCK\n8\n0\n2\nB\n10\n0\n20\n0\n${line(0, 0, 100, 0, '0')}0\nENDBLK\n`;
  const d = parseDxf(wrap(`0\nINSERT\n8\nMEBLE\n2\nB\n10\n10\n20\n20\n41\n2\n50\n90\n`, { blocks }));
  assert.equal(d.layers[0].name, 'MEBLE');
  near(d.layers[0].paths[0].pts.flat(), [10, 20, 0, 10, 220, 0], 1e-6);
});

test('bulge = 1 daje półokrąg po prawej stronie odcinka', () => {
  const p = parseDxf(wrap(lw([[0, 0, 1], [10, 0]]))).layers[0].paths[0].pts;
  assert.ok(Math.abs(Math.min(...p.map((q) => q[1])) + 5) < 1e-6);
});

test('obiekt odbity (oś Z w dół) i łuk przez 0°', () => {
  const p = parseDxf(wrap(lw([[0, 0], [10, 0], [10, 5]], 'A', '230\n-1\n'))).layers[0].paths[0].pts;
  assert.equal(Math.min(...p.map((q) => q[0])), -10);
  const a = parseDxf(wrap('0\nARC\n8\nA\n10\n0\n20\n0\n40\n10\n50\n270\n51\n90\n')).layers[0].paths[0].pts;
  assert.ok(Math.max(...a.map((q) => q[0])) > 9.99);
});

test('3DFACE zachowuje wysokość (Z → Y)', () => {
  const f = '0\n3DFACE\n8\nBRYLA\n10\n0\n20\n0\n30\n0\n11\n1000\n21\n0\n31\n0\n12\n1000\n22\n0\n32\n2000\n13\n0\n23\n0\n33\n2000\n';
  near(size(model(parseDxf(wrap(f)))), [1, 2, 0]);
});

test('jednostki: nagłówek, a przy absurdzie zgadywanie', () => {
  assert.deepEqual(guessUnit('mm', 9000), { unit: 'mm', sure: true });
  assert.equal(guessUnit('m', 9000).unit, 'mm');
  assert.equal(guessUnit(null, 900).unit, 'mm');
  assert.equal(guessUnit(null, 12).unit, 'm');
});

test('czytelne błędy: DWG, binarny, śmieci, pusty', () => {
  const b = (s) => new TextEncoder().encode(s);
  assert.throws(() => parseDxf(b('AC1032......................')), /DWG/);
  assert.throws(() => parseDxf(b('AutoCAD Binary DXF\r\n\x1a\0...')), /binarny/);
  assert.throws(() => parseDxf(b('hello\nworld\n')), /DXF/);
  assert.throws(() => parseDxf(wrap('')), /nie ma/);
});

test('polskie znaki w cp1250', () => {
  const s = wrap(line(0, 0, 1, 1, 'XCIANY')), u = new TextEncoder().encode(s);
  u[u.indexOf(88, s.indexOf('LINE'))] = 0x8c; // Ś w cp1250
  assert.equal(parseDxf(u).layers[0].name, 'ŚCIANY');
});

test('łączenie pętli i skrzyżowania', () => {
  const s = (a, b) => ({ closed: false, pts: [a, b] });
  const sq = [s([0, 0], [1, 0]), s([1, 1], [1, 0]), s([1, 1], [0, 1]), s([0, 1.001], [0, 0])];
  assert.equal(chain(sq).loops.length, 1);
  assert.equal(chain([...sq, s([1, 1], [2, 2])]).loose.length, 5);
  assert.equal(regions(chain(sq).loops).length, 1);
});

const real = process.env.DXF_DIR;
test('prawdziwe pliki DXF', { skip: !real || !existsSync(real) }, () => {
  const files = readdirSync(real).filter((f) => /\.dxf$/i.test(f));
  assert.ok(files.length);
  for (const f of files) {
    const d = parseDxf(readFileSync(`${real}/${f}`)), b = bounds(d.layers);
    const { unit } = guessUnit(d.headerUnit, Math.max(b[2] - b[0], b[3] - b[1]));
    const s = size(model(d, { mode: 'front', height: 0.05, scale: UNIT_M[unit] }));
    assert.ok(s[1] > 1.9 && s[1] < 2.6, `${f}: ${s}`);
    assert.ok(s.every(Number.isFinite), f);
  }
  console.log(`# plików: ${files.length}`);
});
