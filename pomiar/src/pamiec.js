// Pomiar zostaje w tej przeglądarce (IndexedDB), żeby odświeżenie strony niczego nie zgubiło.
const baza = () => new Promise((ok, no) => { const r = indexedDB.open('arvidi-pomiar', 1); r.onupgradeneeded = () => r.result.createObjectStore('p'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const na = async (tryb, f) => { const b = await baza(); try { return await new Promise((ok, no) => { const t = b.transaction('p', tryb), r = f(t.objectStore('p')); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error); }); } finally { b.close(); } };
export const wczytaj = () => na('readonly', (s) => s.get('ostatni'));
export const zapisz = (p) => na('readwrite', (s) => s.put(p, 'ostatni'));
