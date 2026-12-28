// Pomiary i zdjęcia w tej przeglądarce (IndexedDB). Tu trafia każda zmiana najpierw, więc panel działa też bez zasięgu.
// Zapis: { id, kto, wersja, brudny, zapis, wyslany, usun, zmieniono, foto: [wysłane zdjęcia], P }
export const nowyId = () => { const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128; return [...b].map((x) => x.toString(16).padStart(2, '0')).join('').replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-'); };
let otwarta; const baza = () => (otwarta ??= new Promise((ok, no) => {
  const r = indexedDB.open('arvidi-pomiar', 2);
  r.onupgradeneeded = () => { const b = r.result; for (const n of ['p', 'foto']) if (!b.objectStoreNames.contains(n)) b.createObjectStore(n); if (!b.objectStoreNames.contains('pomiary')) b.createObjectStore('pomiary', { keyPath: 'id' }); };
  r.onsuccess = () => { r.result.onversionchange = r.result.onclose = () => { r.result.close(); otwarta = null; }; ok(r.result); }; r.onerror = () => { otwarta = null; no(r.error); };
}));
const na = async (sklep, tryb, f) => { const b = await baza(); return new Promise((ok, no) => { const t = b.transaction(sklep, tryb); let w; f(t.objectStore(sklep), (x) => { w = x; }); t.oncomplete = () => ok(w); t.onerror = t.onabort = () => no(t.error); }); };
const jeden = (sklep, tryb, f) => na(sklep, tryb, (s, daj) => { const r = f(s); r.onsuccess = () => daj(r.result); });
const zakres = (id) => IDBKeyRange.bound(`${id}/`, `${id}/\uffff`);
export const pamiec = {
  lista: async (kto) => (await jeden('pomiary', 'readonly', (s) => s.getAll())).filter((r) => r.kto === kto),
  daj: (id) => jeden('pomiary', 'readonly', (s) => s.get(id)),
  /** Odczyt i zapis w jednej transakcji, więc edycja i wysyłanie nie nadpiszą się nawzajem. f zwraca nowy zapis; undefined zostawia stary. */
  zmien: (id, f) => na('pomiary', 'readwrite', (s, daj) => { const r = s.get(id); r.onsuccess = () => { const n = f(r.result); if (n) s.put(n); daj(n ?? r.result); }; }),
  skasuj: async (id) => { await jeden('pomiary', 'readwrite', (s) => s.delete(id)); await jeden('foto', 'readwrite', (s) => s.delete(zakres(id))); },
  foto: (id, f) => jeden('foto', 'readonly', (s) => s.get(`${id}/${f}`)),
  zapiszFoto: (id, f, plik) => jeden('foto', 'readwrite', (s) => s.put(plik, `${id}/${f}`)),
  usunFoto: (id, f) => jeden('foto', 'readwrite', (s) => s.delete(`${id}/${f}`)),
};
/** Pomiar z poprzedniej wersji strony, która pamiętała tylko jeden. */
export async function przenies(kto) {
  const P = await jeden('p', 'readonly', (s) => s.get('ostatni')); if (!P) return;
  if (P.zdjecia?.length || Object.keys(P.m ?? {}).length) {
    const id = nowyId(); for (const f of P.zdjecia) { await pamiec.zapiszFoto(id, f.id, f.plik); delete f.plik; }
    await pamiec.zmien(id, () => ({ id, kto, wersja: 0, brudny: true, zapis: nowyId(), zmieniono: Date.now(), foto: [], P }));
  }
  await jeden('p', 'readwrite', (s) => s.delete('ostatni'));
}
/** Pomiar otwarty w tej lub innej karcie. Zwraca funkcję zwalniającą albo null, gdy ktoś go trzyma. */
const trzymane = new Set();
export async function zajmij(id) {
  if (globalThis.navigator?.locks) return new Promise((ok) => { navigator.locks.request(`arvidi-${id}`, { ifAvailable: true }, (l) => (l ? new Promise((pusc) => ok(pusc)) : ok(null))); });
  if (trzymane.has(id)) return null; trzymane.add(id); return () => trzymane.delete(id);
}
