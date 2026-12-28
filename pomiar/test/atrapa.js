// Atrapa konta do prób na Macu (node build.mjs --proba): udaje Supabase w localStorage. Kod logowania: 123456. window.atrapa.siec = false udaje brak zasięgu.
const w = () => JSON.parse(localStorage.getItem('atrapa') ?? '{"p":{},"f":{}}'), z = (x) => localStorage.setItem('atrapa', JSON.stringify(x));
export function polacz() {
  const a = window.atrapa = { siec: localStorage.getItem('atrapa-siec') !== '0' }, ok = async () => { await new Promise((r) => setTimeout(r, 60)); if (!a.siec) throw Object.assign(new Error('Failed to fetch'), { siec: true }); }, zlap = (kod) => { throw Object.assign(new Error(kod), { kod }); };
  const b64 = (b) => new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); });
  return {
    wyslijKod: async (m) => { await ok(); if (m.startsWith('obcy')) zlap('email_address_not_authorized'); }, zaloguj: async (m, k) => { await ok(); if (k !== '123456') zlap('otp_expired'); return { id: `u-${m}`, email: m }; }, wyloguj: async () => {}, poWylogowaniu: (f) => { a.uniewaznij = f; },
    naglowki: async () => { await ok(); return Object.values(w().p).map(({ id, wersja, usuniety }) => ({ id, wersja, usuniety })); }, pobierz: async (i) => { await ok(); return i.map((x) => w().p[x]).filter(Boolean); },
    zapisz: async (id, v, dane) => { await ok(); const x = w(), p = x.p[id]; if (v ? !p || p.wersja !== v || p.usuniety : p) return null; x.p[id] = { id, wersja: v + 1, usuniety: false, dane }; z(x); return { wersja: v + 1 }; },
    usun: async (k, id) => { await ok(); const x = w(); if (x.p[id]) x.p[id] = { id, wersja: x.p[id].wersja + 1, usuniety: true, dane: {} }; for (const f in x.f) if (f.includes(id)) delete x.f[f]; z(x); },
    wyslijFoto: async (k, id, f, b) => { await ok(); const x = w(); x.f[`${id}/${f}`] = await b64(b); z(x); }, pobierzFoto: async (k, id, f) => { await ok(); return (await fetch(w().f[`${id}/${f}`])).blob(); }, usunFoto: async (k, id, fs) => { await ok(); const x = w(); for (const f of fs) delete x.f[`${id}/${f}`]; z(x); },
    usunKonto: async () => { await ok(); localStorage.removeItem('atrapa'); },
  };
}
