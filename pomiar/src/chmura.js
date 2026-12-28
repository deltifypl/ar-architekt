// Konto i dane w Supabase. Reszta panelu zna tylko te funkcje, więc w testach zastępuje je atrapa.
import { createClient } from '@supabase/supabase-js';
import { ADRES, KLUCZ } from './konfig.js';
export function polacz() {
  if (!ADRES || !KLUCZ) return null;
  const sb = createClient(ADRES, KLUCZ, { auth: { storageKey: 'arvidi-sesja', detectSessionInUrl: false } }), zdj = () => sb.storage.from('zdjecia'), sciezka = (kto, id, f) => `${kto}/${id}/${f}.jpg`;
  const ok = ({ data, error }) => { if (error) { const e = new Error(error.message); e.kod = error.code; e.status = error.status ?? error.statusCode; e.siec = !navigator.onLine || /fetch|network|load failed/i.test(error.message); throw e; } return data; };
  const osoba = (u) => u && { id: u.id, email: u.email };
  return {
    wyslijKod: async (email) => { ok(await sb.auth.signInWithOtp({ email })); },
    zaloguj: async (email, token) => osoba(ok(await sb.auth.verifyOtp({ email, token, type: 'email' })).user),
    wyloguj: () => sb.auth.signOut({ scope: 'local' }),
    /** Konto unieważniło sesję (nie: brak zasięgu). */
    poWylogowaniu: (f) => sb.auth.onAuthStateChange((z) => { if (z === 'SIGNED_OUT') setTimeout(f); }),
    naglowki: async () => { const w = []; for (;;) { const c = ok(await sb.from('pomiary').select('id,wersja,usuniety').order('id').range(w.length, w.length + 499)); w.push(...c); if (c.length < 500) return w; } },
    pobierz: async (ids) => { const w = []; for (let i = 0; i < ids.length; i += 50) w.push(...ok(await sb.from('pomiary').select('id,wersja,usuniety,dane').in('id', ids.slice(i, i + 50)))); return w; },
    /** Zapisuje tylko wtedy, gdy na koncie jest nadal wersja, od której zaczęliśmy; inaczej zwraca null. */
    zapisz: async (id, wersja, dane) => {
      if (wersja) return ok(await sb.from('pomiary').update({ dane }).eq('id', id).eq('wersja', wersja).eq('usuniety', false).select('wersja'))[0] ?? null;
      const r = await sb.from('pomiary').insert({ id, dane }).select('wersja'); return r.error?.code === '23505' ? null : ok(r)[0];
    },
    usun: async (kto, id) => { ok(await sb.from('pomiary').update({ usuniety: true }).eq('id', id)); const p = ok(await zdj().list(`${kto}/${id}`, { limit: 1000 })); if (p.length) ok(await zdj().remove(p.map((f) => `${kto}/${id}/${f.name}`))); },
    wyslijFoto: async (kto, id, f, plik) => { ok(await zdj().upload(sciezka(kto, id, f), plik, { upsert: true, contentType: 'image/jpeg' })); },
    pobierzFoto: async (kto, id, f) => ok(await zdj().download(sciezka(kto, id, f))),
    usunFoto: async (kto, id, fs) => { ok(await zdj().remove(fs.map((f) => sciezka(kto, id, f)))); },
    usunKonto: async (kto) => {
      for (;;) { const k = ok(await zdj().list(kto, { limit: 100 })); if (!k.length) break; for (const d of k) { const p = ok(await zdj().list(`${kto}/${d.name}`, { limit: 1000 })); if (p.length) ok(await zdj().remove(p.map((f) => `${kto}/${d.name}/${f.name}`))); } }
      ok(await sb.rpc('usun_konto')); await sb.auth.signOut({ scope: 'local' });
    },
  };
}
