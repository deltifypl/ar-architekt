import { homografia, przez, wypukly, proporcje, sciana, element, liczba } from './geo.js';
import { radyZdjecia, radyWymiarow } from './rady.js';
import { rysunek, svg, dxf, opis } from './rysunek.js';
import { Bryla } from './bryla.js';
import { pamiec, nowyId, zajmij } from './pamiec.js';
export const pusty = () => ({ nazwa: '', jedn: 'mm', m: {}, pominiete: {}, zdjecia: [], elementy: [], nr: 1 });
const $ = (i) => document.getElementById(i);
let P = pusty(), foto = null, wybrany = null, aktywny = 'dol', krok = 'zdjecia', bryla = null, widok = '3d';
const obrazy = new Map(), gotowe = () => P.zdjecia.filter((f) => f.gotowe), S = () => sciana(P.m, proporcje(gotowe()));
const el = (t, wl = {}, ...dz) => { const e = Object.assign(document.createElement(t), wl); e.append(...dz); return e; };
let numer = null, pusc = null, zapT = 0, wToku = Promise.resolve(), powiadom = () => {}; // numer: otwarty pomiar
export const otwarty = () => numer, poZapisie = (f) => { powiadom = f; };
function zachowaj() { clearTimeout(zapT); zapT = setTimeout(zapiszTeraz, 300); }
export function zapiszTeraz() {
  if (!zapT || !numer) return wToku; clearTimeout(zapT); zapT = 0; const id = numer, kopia = structuredClone(P);
  return wToku = wToku.then(() => pamiec.zmien(id, (r) => r && { ...r, P: kopia, zapis: nowyId(), zmieniono: Date.now(), brudny: true })).then(powiadom, (e) => { console.error(e); $('zapis').hidden = false; });
}
function rady(gdzie, lista) { gdzie.replaceChildren(...lista.map((r) => el('li', { textContent: r.tekst ?? r }))); gdzie.hidden = !lista.length; }

// ---------- zdjęcia
/** Ogniskowa „jak dla 35 mm” z EXIF: mówi, czy zdjęcie zrobił zwykły, czy szeroki obiektyw. */
function ogniskowa(buf) {
  const d = new DataView(buf); if (d.byteLength < 20 || d.getUint16(0) !== 0xffd8) return null;
  try {
    for (let o = 2; o < d.byteLength - 10;) {
      const zn = d.getUint16(o), dl = d.getUint16(o + 2);
      if (zn === 0xffe1 && d.getUint32(o + 4) === 0x45786966) {
        const t = o + 10, le = d.getUint16(t) === 0x4949, wpis = (ifd, tag) => { const n = d.getUint16(ifd, le); for (let i = 0; i < n; i++) if (d.getUint16(ifd + 2 + i * 12, le) === tag) return ifd + 2 + i * 12 + 8; return null; };
        const ex = wpis(t + d.getUint32(t + 4, le), 0x8769), f = ex && wpis(t + d.getUint32(ex, le), 0xa405), v = f && d.getUint16(f, le); return v > 5 && v < 300 ? v : null;
      }
      if ((zn & 0xff00) !== 0xff00 || zn === 0xffda) return null; o += 2 + dl;
    }
  } catch { /* uszkodzony EXIF */ } return null;
}
async function obraz(f) { if (!obrazy.has(f.id)) obrazy.set(f.id, await createImageBitmap(await pamiec.foto(numer, f.id))); return obrazy.get(f.id); }
async function dodaj(pliki) {
  $('blad').hidden = true;
  for (const plik of pliki) try {
    const b = await createImageBitmap(plik), k = Math.min(1, 2400 / Math.max(b.width, b.height)), c = el('canvas', { width: Math.round(b.width * k), height: Math.round(b.height * k) }), x = c.getContext('2d'); x.drawImage(b, 0, 0, c.width, c.height); b.close();
    const m = el('canvas', { width: 32, height: 32 }), y = m.getContext('2d', { willReadFrequently: true }); y.drawImage(c, 0, 0, 32, 32); const px = y.getImageData(0, 0, 32, 32).data; let j = 0; for (let i = 0; i < px.length; i += 4) j += .3 * px[i] + .59 * px[i + 1] + .11 * px[i + 2];
    const { width: w, height: h } = c, f = { id: 'f' + nowyId().slice(0, 8), w, h, jasnosc: j / 1024, f35: ogniskowa(await plik.arrayBuffer()), gotowe: false, rogi: [[.15, .15], [.85, .15], [.85, .85], [.15, .85]].map(([a, d]) => [a * w, d * h]) };
    await pamiec.zapiszFoto(numer, f.id, await new Promise((ok) => c.toBlob(ok, 'image/jpeg', .86)));
    P.zdjecia.push(f); foto = f; wybrany = null;
  } catch (e) { console.error(e); $('blad').textContent = `Nie udało się otworzyć „${plik.name}”. Wybierz zdjęcie JPG lub PNG.`; $('blad').hidden = false; }
  zachowaj(); await zdjecia();
}
let pole = null; const plotno = $('plotno'), lupa = $('lupa'), uchwyty = [];
const PAD = .06; // zapas dookoła, żeby dało się wskazać róg tuż za kadrem
const naEkran = ([x, y]) => [pole.x + x * pole.k, pole.y + y * pole.k];
/** Punkty wybranego elementu na bieżącym zdjęciu: zaznaczone albo przeniesione z innych zdjęć. */
function znaki(e, s = S()) {
  if (e.znaki[foto.id]) return e.znaki[foto.id]; const H = homografia(s.rogi, foto.rogi), g = element(e, P.zdjecia, s);
  return (e.typ === 'punkt' ? [[g.x, g.y]] : [[g.x, g.y + g.h], [g.x + g.w, g.y + g.h], [g.x + g.w, g.y], [g.x, g.y]]).map((p) => przez(H, p));
}
const NAZWY = ['lewy górny', 'prawy górny', 'prawy dolny', 'lewy dolny'];
for (let i = 0; i < 4; i++) {
  const b = el('button', { className: 'uchwyt' }); let od = null; uchwyty.push(b); $('scena').append(b);
  const mysz = (e) => { const r = $('scena').getBoundingClientRect(); return [(e.clientX - r.left - pole.x) / pole.k, (e.clientY - r.top - pole.y) / pole.k]; };
  b.onpointerdown = (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); const p = mysz(e), q = punkty()[i]; od = [q[0] - p[0], q[1] - p[1]]; lup(q); };
  b.onpointermove = (e) => { if (od) { const p = mysz(e); przesun(i, [p[0] + od[0], p[1] + od[1]]); lup(punkty()[i]); } };
  b.onpointerup = b.onpointercancel = () => { od = null; lupa.hidden = true; zachowaj(); };
  b.onkeydown = (e) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (d) { e.preventDefault(); const q = punkty()[i], n = (e.shiftKey ? 10 : 1) / pole.k; przesun(i, [q[0] + d[0] * n, q[1] + d[1] * n]); zachowaj(); } };
}
const punkty = () => (wybrany ? znaki(wybrany) : foto.rogi);
function przesun(i, [x, y]) {
  const g = PAD * Math.max(foto.w, foto.h) * .9, n = punkty().map((p) => [...p]); n[i] = [Math.min(foto.w + g, Math.max(-g, x)), Math.min(foto.h + g, Math.max(-g, y))];
  if (n.length === 4 && !wypukly(n)) return; if (wybrany) wybrany.znaki[foto.id] = n; else foto.rogi = n; nakladka();
}
function lup([x, y]) {
  const o = obrazy.get(foto.id), c = lupa.getContext('2d'), r = 26 / pole.k, [ex] = naEkran([x, y]); lupa.hidden = false; lupa.classList.toggle('prawa', ex < $('scena').clientWidth / 2);
  c.fillStyle = '#17191a'; c.fillRect(0, 0, 280, 280); c.drawImage(o, x - r, y - r, 2 * r, 2 * r, 0, 0, 280, 280); c.lineWidth = 3;
  for (const [k, d] of [['#17191a', 1.5], ['#fdbc26', 0]]) { c.strokeStyle = k; c.beginPath(); c.moveTo(140 + d, 85); c.lineTo(140 + d, 195); c.moveTo(85, 140 + d); c.lineTo(195, 140 + d); c.stroke(); }
}
function nakladka() {
  if (!foto || !pole) return; const s = S(), sc = $('scena'), W = sc.clientWidth, H = sc.clientHeight, p = punkty().map(naEkran), wiel = (q, k) => `<polygon class="${k}" points="${q.map((a) => a.map((v) => v.toFixed(1)).join()).join(' ')}"/>`;
  let h = wiel(foto.rogi.map(naEkran), wybrany ? 'tlo' : 'wybrane');
  if (foto.gotowe) for (const e of P.elementy) { const q = znaki(e, s).map(naEkran), k = e === wybrany ? 'wybrane' : 'inne', m = q.reduce((a, b) => [a[0] + b[0] / q.length, a[1] + b[1] / q.length], [0, 0]); h += q.length === 1 ? `<circle class="${k}" cx="${q[0][0]}" cy="${q[0][1]}" r="9"/>` : wiel(q, k); h += `<text x="${m[0]}" y="${m[1] - (q.length === 1 ? 20 : 0)}">${e.nazwa.replace(/[&<]/g, '')}</text>`; }
  $('nakl').setAttribute('viewBox', `0 0 ${W} ${H}`); $('nakl').innerHTML = h;
  uchwyty.forEach((b, i) => { b.hidden = !p[i]; if (p[i]) { b.style.left = p[i][0] + 'px'; b.style.top = p[i][1] + 'px'; b.setAttribute('aria-label', wybrany ? (p.length === 1 ? wybrany.nazwa : `${wybrany.nazwa}, ${NAZWY[i]} róg`) : `${NAZWY[i][0].toUpperCase()}${NAZWY[i].slice(1)} róg ściany`); } });
}
function uloz() {
  if (!foto) return; const sc = $('scena'), W = sc.clientWidth, H = sc.clientHeight, g = 2 * PAD * Math.max(foto.w, foto.h), k = Math.min(W / (foto.w + g), H / (foto.h + g)); if (!(k > 0)) return;
  pole = { k, x: (W - foto.w * k) / 2, y: (H - foto.h * k) / 2 }; Object.assign(plotno.style, { left: pole.x + 'px', top: pole.y + 'px', width: foto.w * k + 'px', height: foto.h * k + 'px' }); nakladka();
}
new ResizeObserver(uloz).observe($('scena'));
async function zdjecia() {
  const jest = P.zdjecia.length > 0; if (jest && !P.zdjecia.includes(foto)) foto = P.zdjecia.at(-1); if (!jest) foto = null;
  $('start').hidden = jest; $('praca').hidden = !jest; if (!jest) return;
  const o = await obraz(foto); plotno.width = foto.w; plotno.height = foto.h; plotno.getContext('2d').drawImage(o, 0, 0, foto.w, foto.h);
  $('paski').replaceChildren(...await Promise.all(P.zdjecia.map(async (f, i) => {
    const c = el('canvas', { width: 128, height: 96 }), b = await obraz(f), k = Math.max(128 / f.w, 96 / f.h); c.getContext('2d').drawImage(b, 64 - f.w * k / 2, 48 - f.h * k / 2, f.w * k, f.h * k);
    const z = el('button', { className: 'mini', onclick: () => { foto = f; if (!f.gotowe) wybrany = null; zdjecia(); } }, c); z.setAttribute('aria-label', `Zdjęcie ${i + 1}${f.gotowe ? '' : ', rogi niezaznaczone'}`); z.setAttribute('aria-pressed', f === foto); z.classList.toggle('brak', !f.gotowe); return z;
  })));
  $('polecenie').textContent = !foto.gotowe ? 'Przeciągnij cztery kółka na rogi ściany.' : wybrany ? (wybrany.typ === 'punkt' ? `Przesuń kółko na środek: ${wybrany.nazwa}.` : `Przeciągnij kółka na rogi: ${wybrany.nazwa}.`) : 'Ściana zaznaczona. Dodaj okna, drzwi i przyłącza.';
  $('zatwierdz').hidden = foto.gotowe; $('dodawanie').hidden = !foto.gotowe; $('usunEl').hidden = !wybrany; $('usunEl').textContent = wybrany ? `Usuń: ${wybrany.nazwa}` : '';
  $('elementy').replaceChildren(...(foto.gotowe ? [['Ściana', null], ...P.elementy.map((e) => [e.nazwa, e])] : []).map(([n, e]) => { const b = el('button', { textContent: n, onclick: () => { wybrany = e; zdjecia(); } }); b.setAttribute('aria-pressed', wybrany === e); return b; }));
  rady($('radyZ'), radyZdjecia(foto, P.zdjecia)); uloz();
}
$('zatwierdz').onclick = () => { foto.gotowe = true; zachowaj(); zdjecia(); };
$('usunF').onclick = () => { if (!confirm('Usunąć to zdjęcie razem z zaznaczeniami na nim?')) return; P.zdjecia = P.zdjecia.filter((f) => f !== foto); for (const e of P.elementy) delete e.znaki[foto.id]; obrazy.delete(foto.id); pamiec.usunFoto(numer, foto.id); foto = null; wybrany = null; zachowaj(); zdjecia(); };
$('usunEl').onclick = () => { if (!confirm(`Usunąć: ${wybrany.nazwa}?`)) return; P.elementy = P.elementy.filter((e) => e !== wybrany); wybrany = null; zachowaj(); zdjecia(); };
const TYPY = { okno: ['okno', 'Okno'], drzwi: ['drzwi', 'Drzwi'], gniazdko: ['punkt', 'Gniazdko'], woda: ['punkt', 'Woda'], odplyw: ['punkt', 'Odpływ'], gaz: ['punkt', 'Gaz'], inny: ['punkt', 'Punkt'] };
$('dodawanie').onclick = (z) => {
  const t = TYPY[z.target.dataset?.t]; if (!t) return; const s = S(), H = homografia(s.rogi, foto.rogi), [W, V] = [s.d.dol, s.d.lewa], n = P.elementy.filter((e) => e.nazwa.startsWith(t[1])).length + 1;
  const r = t[0] === 'okno' ? [[.35, .8], [.65, .8], [.65, .4], [.35, .4]] : t[0] === 'drzwi' ? [[.4, .78], [.62, .78], [.62, 0], [.4, 0]] : [[.5, .4]];
  wybrany = { id: 'e' + P.nr++, typ: t[0], nazwa: `${t[1]} ${n}`, m: {}, znaki: { [foto.id]: r.map(([x, y]) => przez(H, [x * W, y * V])) } }; P.elementy.push(wybrany); zachowaj(); zdjecia();
};
for (const i of document.querySelectorAll('input[type=file]')) i.onchange = () => { const p = [...i.files]; i.value = ''; dodaj(p); };

// ---------- wymiary
const POLA = [['dol', 'Szerokość przy podłodze', 'Od lewej do prawej ściany, tuż nad podłogą.'], ['gora', 'Szerokość przy suficie', 'Jeśli nie sięgasz, zmierz tak wysoko, jak się da.'], ['lewa', 'Wysokość z lewej', 'Od podłogi do sufitu przy lewym rogu.'], ['prawa', 'Wysokość z prawej', 'Od podłogi do sufitu przy prawym rogu.'], ['przek1', 'Przekątna od lewego dołu', 'Z lewego dolnego rogu do prawego górnego. Pokazuje, czy kąty są proste.'], ['przek2', 'Przekątna od lewej góry', 'Z lewego górnego rogu do prawego dolnego.'], ['glebL', 'Głębokość wnęki z lewej', 'Tylko gdy ściana jest we wnęce. Przy zwykłej ścianie pomiń.'], ['glebP', 'Głębokość wnęki z prawej', 'Tylko gdy ściana jest we wnęce. Przy zwykłej ścianie pomiń.']];
const lista = () => [...POLA, ...P.elementy.flatMap((e) => { const d = (k, n, o) => [`${e.id}.${k}`, `${e.nazwa}: ${n}`, o], pion = d('y', 'wysokość od podłogi', e.typ === 'punkt' ? 'Od podłogi do środka.' : 'Od podłogi do dolnej krawędzi.');
  return e.typ === 'punkt' ? [d('x', 'odległość od lewej', 'Od lewej ściany do środka.'), pion] : [d('w', 'szerokość', e.typ === 'okno' ? 'Między ościeżami. Nie celuj w szybę, bo laser przez nią przejdzie.' : 'Między ościeżami.'), d('h', 'wysokość', 'Od dolnej do górnej krawędzi otworu.'), d('x', 'odległość od lewej', 'Od lewej ściany do lewej krawędzi.'), ...(e.typ === 'okno' ? [pion] : []), d('r', 'odległość do prawej', 'Do sprawdzenia: od prawej krawędzi do prawej ściany.')]; })];
const gdzie = (k) => { const [a, b] = k.split('.'); return b ? [P.elementy.find((e) => e.id === a).m, b] : [P.m, a]; }, ma = (k) => { const [o, n] = gdzie(k); return o[n]; };
const pokazL = (v) => `${+(P.jedn === 'cm' ? v / 10 : v).toFixed(2)}`.replace('.', ',');
function wymiary(skup) {
  const l = lista(); if (!l.some(([k]) => k === aktywny)) aktywny = l[0][0];
  const s = S(), a = l.find(([k]) => k === aktywny), v = ma(aktywny), zle = radyWymiarow(P), klucze = new Set(zle.flatMap((r) => r.klucze));
  $('coMierzyc').textContent = a[1]; $('jak').textContent = a[2]; $('wart').value = v != null ? pokazL(v) : ''; $('bladW').hidden = true;
  $('postep').textContent = `Zmierzone: ${l.filter(([k]) => ma(k) != null).length} z ${l.length}`; $('skasuj').hidden = v == null;
  for (const b of $('jedn').children) b.setAttribute('aria-pressed', b.dataset.j === P.jedn);
  $('schemat').innerHTML = svg(rysunek(P, s, aktywny), aktywny); rady($('radyW'), zle);
  $('lista').replaceChildren(...l.map(([k, n]) => { const w = ma(k), b = el('button', { onclick: () => { aktywny = k; wymiary(true); } }, el('span', { textContent: n }), el('b', { textContent: w != null ? `${pokazL(w)} ${P.jedn}` : P.pominiete[k] ? 'pominięte' : '' })); b.setAttribute('aria-current', k === aktywny); b.classList.toggle('zle', klucze.has(k)); return el('li', {}, b); }));
  if (skup) { $('wart').focus({ preventScroll: true }); $('wart').select(); }
}
function dalej() { const l = lista().map(([k]) => k), i = l.indexOf(aktywny), n = [...l.slice(i + 1), ...l.slice(0, i)].find((k) => ma(k) == null && !P.pominiete[k]); if (n) { aktywny = n; wymiary(true); } else idz('wynik'); }
function wpisz() {
  const t = $('wart').value.trim(); if (!t) return ma(aktywny) != null ? dalej() : pomin();
  const v = liczba(t, P.jedn), [o, n] = gdzie(aktywny); if (v == null || (v === 0 && !['x', 'y', 'r'].includes(n))) { $('bladW').textContent = 'Wpisz samą liczbę, np. 2405 albo 2,405 m.'; $('bladW').hidden = false; return; }
  o[n] = v; delete P.pominiete[aktywny]; zachowaj(); dalej();
}
function pomin() { P.pominiete[aktywny] = true; zachowaj(); dalej(); }
$('formularz').onsubmit = (e) => { e.preventDefault(); wpisz(); };
$('wart').onkeydown = (e) => { if (e.key === 'Tab' && !e.shiftKey && $('wart').value.trim() && $('wart').value.trim() !== (ma(aktywny) != null ? pokazL(ma(aktywny)) : '')) { e.preventDefault(); wpisz(); } }; // część dalmierzy kończy wynik tabulatorem
$('pomin').onclick = pomin; $('skasuj').onclick = () => { const [o, n] = gdzie(aktywny); delete o[n]; zachowaj(); wymiary(true); };
$('jedn').onclick = (e) => { if (e.target.dataset.j) { P.jedn = e.target.dataset.j; zachowaj(); wymiary(); } };

// ---------- wynik
function wynik(ustaw) {
  const s = S(), braki = lista().filter(([k]) => ma(k) == null && !/^gleb|\.r$|^przek/.test(k)).length, m = P.m, rozne = [];
  for (const [a, b, n] of [['dol', 'gora', ['Dół', 'góra']], ['lewa', 'prawa', ['Lewa strona', 'prawa']]]) if (m[a] && m[b] && m[a] !== m[b]) rozne.push(`${n[0]} ${opis(m[a])}, ${n[1]} ${opis(m[b])}: różnica ${opis(Math.abs(m[a] - m[b]))} mm.`);
  if (m.przek1 || m.przek2) { const o = Math.round(Math.abs(s.rogi[0][0])); if (o >= 3) rozne.push(`Lewa krawędź odchyla się od pionu o ${o} mm.`); }
  $('stan').textContent = braki ? `${braki} ${braki === 1 ? 'wymiar pochodzi' : braki % 10 >= 2 && braki % 10 <= 4 && (braki % 100 < 12 || braki % 100 > 14) ? 'wymiary pochodzą' : 'wymiarów pochodzi'} z szacunku, na rysunku mają dopisek „ok.”. Zmierz je przed zamówieniem.` : 'Wszystkie wymiary na rysunku są zmierzone.';
  rady($('krzywizny'), rozne); rady($('radyK'), radyWymiarow(P));
  for (const b of $('widok').children) b.setAttribute('aria-pressed', b.dataset.v === widok); $('bryla').hidden = widok !== '3d'; $('arkusz').hidden = widok === '3d'; $('zdjNa').hidden = widok !== '3d' || !gotowe().length;
  $('arkusz').innerHTML = svg(rysunek(P, s)); $('tytulD').textContent = P.nazwa || 'Pomiar ściany'; $('dataD').textContent = new Date().toLocaleDateString('pl-PL'); $('drukSvg').innerHTML = $('arkusz').innerHTML;
  if (widok === '3d') { try { bryla ||= new Bryla($('bryla')); } catch { $('stan').textContent += ' Ta przeglądarka nie pokaże bryły 3D.'; return; } const f = gotowe()[0]; bryla.pokaz(P, s, f && $('zdjecieNa').checked ? { obraz: obrazy.get(f.id), rogi: f.rogi, w: f.w, h: f.h } : null, ustaw); }
}
$('widok').onclick = (e) => { if (e.target.dataset.v) { widok = e.target.dataset.v; wynik(true); } }; $('zdjecieNa').onchange = () => wynik();
$('nazwaP').oninput = () => { P.nazwa = $('nazwaP').value; $('tytulD').textContent = P.nazwa || 'Pomiar ściany'; zachowaj(); };
$('dxf').onclick = () => { const a = el('a', { href: URL.createObjectURL(new Blob([dxf(rysunek(P, S()), `${P.nazwa || 'Pomiar sciany'}, wymiary w mm`)], { type: 'application/dxf' })), download: `${(P.nazwa || 'pomiar').replace(/[\\/:*?"<>|]/g, '-')}.dxf` }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); };
$('druk').onclick = () => print();

async function idz(k) {
  krok = k; for (const b of $('kroki').children) b.setAttribute('aria-current', b.dataset.k === k ? 'step' : 'false'); for (const s of ['zdjecia', 'wymiary', 'wynik']) $('k-' + s).hidden = s !== k; scrollTo(0, 0);
  if (k === 'zdjecia') await zdjecia(); if (k === 'wymiary') wymiary(true); if (k === 'wynik') { await Promise.all(P.zdjecia.map(obraz)); wynik(true); }
}
$('kroki').onclick = (e) => { const k = e.target.closest('button')?.dataset.k; if (k) idz(k); }; $('doWymiarow').onclick = () => idz('wymiary'); $('bezZdjec').onclick = () => idz('wymiary');

/** Otwiera pomiar; zwraca zdanie dla użytkownika, jeśli się nie da. */
export async function otworz(id, kto, chmura) {
  const p = await zajmij(id); if (!p) return 'Ten pomiar jest otwarty w innej karcie. Najpierw ją zamknij.';
  const zle = (t) => { p(); return t; }, r = await pamiec.daj(id); if (!r || r.usun || r.kto !== kto) return zle('Nie ma takiego pomiaru na tym koncie.');
  for (const f of r.P.zdjecia) if (!await pamiec.foto(id, f.id)) try { await pamiec.zapiszFoto(id, f.id, await chmura.pobierzFoto(kto, id, f.id)); } catch (e) { return zle(e.siec ? 'Zdjęcia tego pomiaru są na koncie, a nie na tym urządzeniu. Połącz się z internetem i otwórz go jeszcze raz.' : 'Nie udało się pobrać zdjęć tego pomiaru. Spróbuj ponownie za chwilę.'); }
  P = r.P; numer = id; pusc = p; obrazy.clear(); foto = wybrany = null; aktywny = 'dol'; $('blad').hidden = true; $('nazwaP').value = P.nazwa; $('stanZ').textContent = '';
  await idz(P.zdjecia.length || !Object.keys(P.m).length ? 'zdjecia' : 'wymiary'); return null;
}
export async function zamknij() { if (!numer) return; await zapiszTeraz(); const id = numer; numer = null;
  const r = await pamiec.daj(id); if (r && !r.wersja && !r.brudny) await pamiec.skasuj(id); // otwarty i zamknięty bez żadnej zmiany
  for (const o of obrazy.values()) o.close(); obrazy.clear(); foto = wybrany = null; pusc?.(); pusc = null; }
