// Panel: logowanie, lista pomiarów i wejście do pomiaru. Adres po # to otwarty pomiar, pusty to lista.
import { polacz } from './chmura.js';
import { pamiec, nowyId, przenies, zajmij } from './pamiec.js';
import { Sync } from './sync.js';
import { proporcje, sciana } from './geo.js';
import { rysunek, svg } from './rysunek.js';
import * as edytor from './pomiar.js';
const $ = (i) => document.getElementById(i), el = (t, wl = {}, ...dz) => { const e = Object.assign(document.createElement(t), wl); e.append(...dz); return e; };
const chmura = polacz(), sync = chmura && new Sync({ pamiec, chmura, zajmij, nowyId });
let ja = null; try { ja = JSON.parse(localStorage.getItem('arvidi-kto')); } catch { /* nie ma konta */ }
const kto = () => ja?.id ?? null;
const EKRANY = ['logowanie', 'lista-e', 'pomiar-e'], ekran = (e) => { for (const x of EKRANY) $(x).hidden = x !== e; $('kroki').hidden = $('wroc').hidden = e !== 'pomiar-e'; };

// ---------- wymiana z kontem
let trwa = null, jeszcze = false, stan = '', czas;
async function wymien() {
  if (!sync || !ja) return; if (trwa) { jeszcze = true; return trwa; }
  trwa = (async () => {
    do {
      jeszcze = false; stan = 'trwa'; pokazStan();
      try { await sync.raz(kto()); stan = ''; }
      catch (e) { if (!e.siec) console.error(e); stan = e.siec ? 'siec' : 'blad'; }
    } while (jeszcze && !stan);
  })();
  await trwa; trwa = null; await pokazStan(); if (!$('lista-e').hidden) await lista();
}
const wkrotce = (ms = 2500) => { clearTimeout(czas); czas = setTimeout(wymien, ms); };
async function pokazStan() {
  const id = edytor.otwarty(); if (!id) return; const r = await pamiec.daj(id); if (r && edytor.otwarty() === id) $('stanZ').textContent = opisStanu(r);
}
const opisStanu = (r) => (!chmura ? 'Zapisany w tej przeglądarce' : !r.brudny ? 'Zapisany na koncie' : stan === 'siec' || !navigator.onLine ? 'Zapisany tutaj, czeka na internet' : stan === 'blad' ? 'Zapisany tutaj, konto na razie nie odpowiada' : 'Zapisuję na koncie');
addEventListener('online', () => wymien()); addEventListener('offline', pokazStan);
document.addEventListener('visibilitychange', () => { if (document.hidden) edytor.zapiszTeraz(); else wymien(); }); addEventListener('pagehide', () => edytor.zapiszTeraz());
setInterval(() => { if (stan) wymien(); }, 60e3);
edytor.poZapisie(() => { pokazStan(); wkrotce(); navigator.storage?.persist?.(); });

// ---------- lista
const data = (t) => new Date(t).toLocaleString('pl-PL', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
async function lista() {
  const l = (await pamiec.lista(kto())).filter((r) => !r.usun).sort((a, b) => b.zmieniono - a.zmieniono); $('pusto').hidden = l.length > 0;
  $('pomiary').replaceChildren(...l.map((r) => {
    const s = sciana(r.P.m, proporcje(r.P.zdjecia.filter((f) => f.gotowe))), m = el('span', { className: 'szkic' }); m.innerHTML = svg({ ...rysunek(r.P, s), T: [] }); m.firstChild.removeAttribute('role'); m.ariaHidden = 'true';
    const wym = r.P.m.dol && r.P.m.lewa ? `${(r.P.m.dol / 1000).toFixed(2)} × ${(r.P.m.lewa / 1000).toFixed(2)} m`.replaceAll('.', ',') : 'Bez wymiarów ściany', n = r.P.nazwa || 'Bez nazwy';
    const u = el('button', { className: 'lk', textContent: 'Usuń', onclick: async () => { if (!confirm(`Usunąć pomiar „${n}” razem ze zdjęciami?${chmura ? ' Zniknie też z konta i z innych urządzeń.' : ''}`)) return; const p = await zajmij(r.id); if (!p) return alert('Ten pomiar jest otwarty w innej karcie. Najpierw ją zamknij.'); try { if (chmura) await pamiec.zmien(r.id, (x) => x && { ...x, usun: true }); else await pamiec.skasuj(r.id); } finally { p(); } await lista(); wymien(); } }); u.setAttribute('aria-label', `Usuń pomiar ${n}`);
    return el('li', {}, m, el('div', {}, el('a', { href: `#${r.id}`, textContent: n }), el('span', { textContent: wym }), el('span', { className: 'sz', textContent: `${data(r.zmieniono)}. ${opisStanu(r)}.` })), u);
  }));
}
$('nowy').onclick = async () => { const id = nowyId(); await pamiec.zmien(id, () => ({ id, kto: kto(), wersja: 0, brudny: false, zapis: nowyId(), zmieniono: Date.now(), foto: [], P: edytor.pusty() })); location.hash = id; };

// ---------- logowanie
let mail = '', ponow;
const BLEDY = { over_email_send_rate_limit: 'Wysłaliśmy już kod. Odczekaj minutę i spróbuj ponownie.', otp_expired: 'Kod jest nieprawidłowy albo stracił ważność. Sprawdź go lub poproś o nowy.', email_address_not_authorized: 'Arvidi jest w testach i ten adres nie ma jeszcze dostępu.', email_address_invalid: 'Sprawdź adres e-mail.', validation_failed: 'Sprawdź adres e-mail.' };
async function proba(f) {
  const p = [...$('logowanie').querySelectorAll('button')]; $('bladL').hidden = true; p.forEach((b) => { b.disabled = true; });
  try { await f(); } catch (e) { if (!e.siec && !BLEDY[e.kod]) console.error(e); $('bladL').textContent = e.siec ? 'Brak połączenia. Do logowania potrzebny jest internet.' : BLEDY[e.kod] ?? 'Nie udało się zalogować. Spróbuj ponownie za chwilę.'; $('bladL').hidden = false; }
  p.forEach((b) => { b.disabled = false; });
}
function krokL(kod) { $('f-mail').hidden = kod; $('f-kod').hidden = !kod; $('bladL').hidden = true; if (kod) { $('dokad').textContent = `Wysłaliśmy go na ${mail}. Jest ważny godzinę.`; $('kod').value = ''; $('kod').focus(); } else $('mail').focus(); }
const wyslij = () => proba(async () => { await chmura.wyslijKod(mail); krokL(true); $('znowu').hidden = true; clearTimeout(ponow); ponow = setTimeout(() => { $('znowu').hidden = false; }, 60e3); });
$('f-mail').onsubmit = (e) => { e.preventDefault(); mail = $('mail').value.trim(); wyslij(); };
$('znowu').onclick = wyslij; $('innyMail').onclick = () => krokL(false);
$('f-kod').onsubmit = (e) => { e.preventDefault(); proba(async () => {
  ja = await chmura.zaloguj(mail, $('kod').value.replace(/\s/g, '')); localStorage.setItem('arvidi-kto', JSON.stringify(ja));
  for (const r of await pamiec.lista(null)) await pamiec.zmien(r.id, (x) => ({ ...x, kto: ja.id, brudny: true })); // pomiary zrobione przed założeniem konta
  await przenies(kto()); await wejdz(); wymien();
}); };
async function wyczysc() { for (const r of await pamiec.lista(kto())) await pamiec.skasuj(r.id); ja = null; localStorage.removeItem('arvidi-kto'); location.hash = ''; await wejdz(); }
$('wyloguj').onclick = async () => {
  await wymien(); const n = (await pamiec.lista(kto())).filter((r) => r.brudny || r.usun).length;
  if (n && !confirm('Część zmian nie trafiła jeszcze na konto. Po wylogowaniu znikną z tego urządzenia. Wylogować mimo to?')) return;
  await chmura.wyloguj(); await wyczysc();
};
$('usunK').onclick = async () => {
  if (!confirm('Usunąć konto razem ze wszystkimi pomiarami i zdjęciami? Tego nie da się cofnąć.')) return;
  try { await chmura.usunKonto(kto()); await wyczysc(); } catch (e) { console.error(e); alert(e.siec ? 'Brak połączenia. Konto nie zostało usunięte.' : 'Nie udało się usunąć konta. Spróbuj ponownie za chwilę.'); }
};
// sesja unieważniona: prosimy o logowanie, ale pomiary zostają na urządzeniu i wrócą po zalogowaniu
chmura?.poWylogowaniu(async () => { if (!ja) return; await edytor.zamknij(); ja = null; localStorage.removeItem('arvidi-kto'); wejdz(); });

// ---------- przejścia
let nr = 0;
async function wejdz() {
  const moj = ++nr, id = location.hash.slice(1); await edytor.zamknij(); if (moj !== nr) return; $('blad0').hidden = true;
  if (chmura && !ja) { ekran('logowanie'); krokL(false); return; }
  if (id) {
    let r = await pamiec.daj(id); if (chmura && navigator.onLine && (!r || !r.brudny)) await Promise.race([wymien(), new Promise((ok) => setTimeout(ok, 4000))]);
    if (moj !== nr) return; const w = await edytor.otworz(id, kto(), chmura); if (moj !== nr) return;
    if (!w) { ekran('pomiar-e'); pokazStan(); return; }
    $('blad0').textContent = w; $('blad0').hidden = false; history.replaceState(null, '', location.pathname);
  }
  $('kim').hidden = !ja; if (ja) $('email').textContent = ja.email; $('start0').hidden = !!chmura; ekran('lista-e'); await lista(); scrollTo(0, 0); wymien();
}
addEventListener('hashchange', wejdz);
try { await przenies(kto()); } catch (e) { console.error(e); $('zapis').hidden = false; }
await wejdz();
if ('serviceWorker' in navigator && !['localhost', '127.0.0.1'].includes(location.hostname) || new URLSearchParams(location.search).has('sw')) navigator.serviceWorker.register('sw.js').catch(console.error);
