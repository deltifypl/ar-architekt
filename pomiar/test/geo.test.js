import test from 'node:test'; import assert from 'node:assert/strict';
import { homografia, przez, zeZdjecia, sciana, element, liczba, wypukly } from '../src/geo.js';
import { radyZdjecia, radyWymiarow } from '../src/rady.js';
/** Aparat w (x,y,z) mm patrzy na (cx,cy) ściany; zwraca piksele punktów ściany. f w pikselach. */
export function aparat([x, y, z], [cx, cy], f, w, h) {
  const n = (v) => { const l = Math.hypot(...v); return v.map((a) => a / l); }, X = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], D = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const k = n([cx - x, cy - y, -z]), r = n(X(k, [0, 1, 0])), u = X(r, k);
  return ([px, py]) => { const q = [px - x, py - y, -z]; return [w / 2 + f * D(q, r) / D(q, k), h / 2 - f * D(q, u) / D(q, k)]; };
}
const R = [[0, 2600], [3600, 2600], [3600, 0], [0, 0]], w = 4000, h = 3000;
const foto = (poz, f, id = 'a', rogi = R) => ({ id, w, h, gotowe: true, rogi: rogi.map(aparat(poz, [1800, 1250], f, w, h)) });

test('homografia odtwarza punkty', () => { const H = homografia(R, [[3, 4], [90, 10], [80, 70], [5, 66]]); assert.ok(Math.hypot(...przez(H, R[1]).map((v, i) => v - [90, 10][i])) < 1e-6); });
test('proporcje ściany i miejsce aparatu', () => {
  for (const [poz, f35] of [[[600, 1500, 3500], null], [[1800, 1300, 4000], null], [[3200, 1500, 3500], 26]]) {
    const f = 26 / 43.27 * 5000, z = foto(poz, f), r = zeZdjecia(z.rogi, w, h, f35);
    assert.ok(Math.abs(r.a / (3600 / 2600) - 1) <= r.tol, `${poz} ${r.a} ±${r.tol}`);
    if (f35) { assert.ok(Math.abs(r.a - 3600 / 2600) < 1e-3); assert.ok(Math.abs(r.skad[0] * 2600 - (poz[0] - 1800)) < 5); assert.ok(Math.abs(-r.skad[2] * 2600 - poz[2]) < 5); }
  }
});
test('krzywa ściana z sześciu wymiarów', () => {
  const q = [[-12, 2604], [3611, 2590], [3600, 0], [0, 0]], d = (a, b) => Math.hypot(q[a][0] - q[b][0], q[a][1] - q[b][1]);
  const s = sciana({ dol: d(3, 2), gora: d(0, 1), lewa: d(0, 3), prawa: d(1, 2), przek1: d(3, 1), przek2: d(0, 2) }, null);
  s.rogi.forEach((p, i) => assert.ok(Math.hypot(p[0] - q[i][0], p[1] - q[i][1]) < 1, `${i} ${p}`));
});
test('braki uzupełnia zdjęcie; bez wymiarów wysokość 2,60 m', () => {
  let s = sciana({ dol: 3600 }, { a: 3600 / 2600, tol: .1 }); assert.ok(Math.abs(s.d.lewa - 2600) < 5);
  s = sciana({}, { a: 2, tol: .1 }); assert.ok(Math.abs(s.d.lewa - 2600) < 5 && Math.abs(s.d.dol - 5200) < 10);
  s = sciana({ przek1: 4441 }, { a: 3600 / 2600, tol: .1 }); assert.ok(Math.abs(s.d.dol - 3600) < 10);
});
const P = (m, el = {}, f = [foto([600, 1500, 3500], 3000)]) => ({ m, zdjecia: f, elementy: el.typ ? [{ id: 'e1', nazwa: 'Okno 1', m: {}, znaki: {}, ...el }] : [] });
test('okno ze zdjęcia i po zmierzeniu', () => {
  const O = [[1000, 2200], [2200, 2200], [2200, 900], [1000, 900]], z = [[600, 1500, 3500], [3000, 1600, 3300]].map((p, i) => foto(p, 3000, 'ab'[i]));
  const e = { id: 'e1', typ: 'okno', nazwa: 'Okno 1', m: {}, znaki: { a: O.map(aparat([600, 1500, 3500], [1800, 1250], 3000, w, h)), b: O.map(aparat([3000, 1600, 3300], [1800, 1250], 3000, w, h)) } };
  const s = sciana({ dol: 3600, gora: 3600, lewa: 2600, prawa: 2600 }, null); let g = element(e, z, s);
  for (const [k, v] of [['x', 1000], ['y', 900], ['w', 1200], ['h', 1300]]) assert.ok(Math.abs(g[k] - v) < 1, `${k} ${g[k]}`);
  e.m = { x: 1010, w: 1190 }; g = element(e, z, s); assert.equal(Math.round(g.x), 1010); assert.equal(g.w, 1190);
});
test('ostrzeżenia o wymiarach', () => {
  const dobre = { dol: 3600, gora: 3604, lewa: 2600, prawa: 2597, przek1: 4441, przek2: 4441 };
  assert.deepEqual(radyWymiarow(P(dobre)), []);
  assert.match(radyWymiarow(P({ ...dobre, przek2: 4500 }))[0].tekst, /Przekątne/);
  assert.match(radyWymiarow(P({ ...dobre, gora: 3064 }))[0].tekst, /na dole i u góry/);
  assert.match(radyWymiarow(P({ dol: 3600, lewa: 1600 }))[0].tekst, /nie pasują do zdjęcia/);
  const O = [[1000, 2200], [2200, 2200], [2200, 900], [1000, 900]].map(aparat([600, 1500, 3500], [1800, 1250], 3000, w, h));
  assert.match(radyWymiarow(P(dobre, { typ: 'okno', znaki: { a: O }, m: { w: 2100 } }))[0].tekst, /szerokość 2100 mm nie pasuje/);
  assert.match(radyWymiarow(P(dobre, { typ: 'okno', znaki: { a: O }, m: { w: 1200, x: 1000, r: 1450 } }))[0].tekst, /razem różnią się/);
});
test('podpowiedzi do zdjęć', () => {
  const a = foto([600, 1500, 3500], 3000); assert.match(radyZdjecia(a, [a])[0], /dwa kroki w prawo/);
  const b = foto([700, 1500, 3500], 3000, 'b'); assert.match(radyZdjecia(b, [a, b])[0], /z tego samego miejsca/);
  const c = foto([3000, 1500, 3500], 3000, 'c'); assert.deepEqual(radyZdjecia(c, [a, c]), []);
  const d = foto([1800, 1300, 2200], 3000); assert.match(radyZdjecia(d, [d])[0], /nie mieści się/);
  assert.match(radyZdjecia({ ...a, jasnosc: 20 }, [a])[0], /ciemne/);
  assert.ok(wypukly(a.rogi)); assert.ok(!wypukly([a.rogi[1], a.rogi[0], a.rogi[2], a.rogi[3]]));
});
test('zapis liczby z dalmierza i z palca', () => {
  for (const [t, v, j] of [['2405', 2405], ['2,405', 2405], ['2.405 m', 2405], ['240,5 cm', 2405], ['240,5', 2405, 'cm'], ['86', 860, 'cm'], ['0.850', 850], ['0', 0], ['abc', null], ['-5', null], ['', null]]) assert.equal(liczba(t, j), v, t);
});
