import test from 'node:test'; import assert from 'node:assert/strict'; import { Sync } from '../src/sync.js';
let nr = 0; const nowyId = () => `id${++nr}`, kop = (x) => (x === undefined ? x : structuredClone(x));
function pamiecRam() { const p = new Map(), f = new Map(); return { p, f, lista: async (k) => kop([...p.values()].filter((r) => r.kto === k)), daj: async (i) => kop(p.get(i)), zmien: async (i, fn) => { const n = fn(kop(p.get(i))); if (n) p.set(i, kop(n)); return kop(n ?? p.get(i)); }, skasuj: async (i) => { p.delete(i); for (const k of f.keys()) if (k.startsWith(i + '/')) f.delete(k); }, foto: async (i, x) => f.get(`${i}/${x}`), zapiszFoto: async (i, x, d) => { f.set(`${i}/${x}`, d); }, usunFoto: async (i, x) => { f.delete(`${i}/${x}`); } }; }
function serwer() { const w = new Map(), f = new Map(), s = { w, f, padnij: null }; const siec = (n) => { if (s.padnij === n) { s.padnij = null; const e = new Error('Failed to fetch'); e.siec = true; throw e; } };
  s.api = { naglowki: async () => { siec('naglowki'); return kop([...w.values()].map(({ id, wersja, usuniety }) => ({ id, wersja, usuniety }))); }, pobierz: async (ids) => kop(ids.map((i) => w.get(i)).filter(Boolean)),
    zapisz: async (id, v, dane) => { siec('zapisz'); const x = w.get(id); if (v ? !x || x.wersja !== v || x.usuniety : x) return null; w.set(id, { id, wersja: v + 1, usuniety: false, dane: kop(dane) }); siec('odpowiedz'); return { wersja: v + 1 }; },
    usun: async (k, id) => { const x = w.get(id); if (x) w.set(id, { id, wersja: x.wersja + 1, usuniety: true, dane: {} }); for (const n of f.keys()) if (n.startsWith(`${id}/`)) f.delete(n); }, wyslijFoto: async (k, id, x, d) => { siec('foto'); f.set(`${id}/${x}`, d); }, usunFoto: async (k, id, xs) => { for (const x of xs) f.delete(`${id}/${x}`); } }; return s; }
function urzadzenie(srv) { const pamiec = pamiecRam(), otw = new Set(), zajmij = async (i) => (otw.has(i) ? null : (otw.add(i), () => otw.delete(i))), sync = new Sync({ pamiec, chmura: srv.api, zajmij, nowyId });
  return { pamiec, zajmij, raz: () => sync.raz('ja'), edytuj: (id, P) => pamiec.zmien(id, (r) => ({ kto: 'ja', wersja: 0, foto: [], ...r, id, P: { zdjecia: [], ...r?.P, ...P }, zapis: nowyId(), zmieniono: 1, brudny: true })) }; }
const nazwy = (d) => [...d.pamiec.p.values()].map((r) => r.P.nazwa).sort();

test('pomiar ze zdjęciem przechodzi z telefonu na komputer i z powrotem', async () => {
  const s = serwer(), a = urzadzenie(s), b = urzadzenie(s); await a.pamiec.zapiszFoto('x', 'f1', 'JPG'); await a.edytuj('x', { nazwa: 'Kuchnia', zdjecia: [{ id: 'f1' }] });
  await a.raz(); await b.raz(); assert.deepEqual(nazwy(b), ['Kuchnia']); assert.equal(s.f.get('x/f1'), 'JPG'); assert.equal(a.pamiec.p.get('x').brudny, false);
  await b.edytuj('x', { nazwa: 'Kuchnia 2', zdjecia: [] }); await b.raz(); await a.raz(); assert.deepEqual(nazwy(a), ['Kuchnia 2']); assert.equal(s.f.size, 0);
});
test('zmiana w dwóch miejscach: nic nie ginie', async () => {
  const s = serwer(), a = urzadzenie(s), b = urzadzenie(s); await a.pamiec.zapiszFoto('x', 'f1', 'JPG'); await a.edytuj('x', { nazwa: 'A', zdjecia: [{ id: 'f1' }] }); await a.raz(); await b.raz();
  await a.edytuj('x', { nazwa: 'A telefon' }); await b.edytuj('x', { nazwa: 'A komputer' }); await b.raz(); await a.raz(); await b.raz();
  assert.deepEqual(nazwy(a), ['A komputer', 'A telefon (kopia)']); assert.deepEqual(nazwy(b), nazwy(a)); assert.equal(s.f.size, 2);
});
test('zgubiona odpowiedź serwera nie robi kopii', async () => {
  const s = serwer(), a = urzadzenie(s); await a.edytuj('x', { nazwa: 'A' }); s.padnij = 'odpowiedz'; await assert.rejects(a.raz()); await a.edytuj('x', { nazwa: 'B' }); await a.raz();
  assert.deepEqual(nazwy(a), ['B']); assert.equal(s.w.get('x').dane.nazwa, 'B'); assert.equal(s.w.size, 1);
});
test('brak zasięgu: pomiar zostaje i wychodzi później', async () => {
  const s = serwer(), a = urzadzenie(s); await a.edytuj('x', { nazwa: 'A' }); s.padnij = 'naglowki'; await assert.rejects(a.raz()); assert.equal(a.pamiec.p.get('x').brudny, true); await a.raz(); assert.equal(s.w.size, 1);
});
test('zmiana w trakcie wysyłania nie przepada', async () => {
  const s = serwer(), a = urzadzenie(s); await a.edytuj('x', { nazwa: 'A' }); const z = s.api.zapisz; s.api.zapisz = async (...q) => { s.api.zapisz = z; const o = await z(...q); await a.edytuj('x', { nazwa: 'A+' }); return o; };
  await a.raz(); assert.equal(a.pamiec.p.get('x').brudny, true); assert.equal(a.pamiec.p.get('x').P.nazwa, 'A+'); await a.raz(); assert.equal(s.w.get('x').dane.nazwa, 'A+');
});
test('usunięcie znika wszędzie, ale niewysłana zmiana z innego urządzenia zostaje jako kopia', async () => {
  const s = serwer(), a = urzadzenie(s), b = urzadzenie(s), c = urzadzenie(s); await a.edytuj('x', { nazwa: 'A' }); await a.raz(); await b.raz(); await c.raz(); await c.edytuj('x', { nazwa: 'C' });
  await a.pamiec.zmien('x', (r) => ({ ...r, usun: true })); await a.raz(); await b.raz(); assert.deepEqual([nazwy(a), nazwy(b)], [[], []]); assert.deepEqual(s.w.get('x').dane, {}); await c.raz(); assert.deepEqual(nazwy(c), ['C (kopia)']);
});
test('otwarty pomiar nie zmienia się pod ręką', async () => {
  const s = serwer(), a = urzadzenie(s), b = urzadzenie(s); await a.edytuj('x', { nazwa: 'A' }); await a.raz(); await b.raz(); const pusc = await a.zajmij('x'); await b.edytuj('x', { nazwa: 'B' }); await b.raz(); await a.raz(); assert.deepEqual(nazwy(a), ['A']);
  await a.edytuj('x', { nazwa: 'A2' }); await a.raz(); assert.deepEqual(nazwy(a), ['A2']); pusc(); await a.raz(); assert.deepEqual(nazwy(a), ['A2 (kopia)', 'B']);
});
