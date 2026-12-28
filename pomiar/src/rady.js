// Podpowiedzi: co poprawić na zdjęciach i który wymiar zmierzyć jeszcze raz.
import { zeZdjecia, proporcje, sciana, element } from './geo.js';
const ROG = ['Lewy górny', 'Prawy górny', 'Prawy dolny', 'Lewy dolny'], mm = (v) => `${Math.round(v)} mm`, cm = (v) => `${(Math.abs(v) / 10).toFixed(1).replace('.', ',')} cm`;
const dl = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function radyZdjecia(f, wszystkie) {
  const r = [], { w, h, rogi } = f;
  if (f.jasnosc != null && f.jasnosc < 45) r.push('Zdjęcie jest ciemne. Zapal światło albo odsłoń okno i zrób je jeszcze raz.');
  if (!f.gotowe) return r;
  const brzeg = Math.min(w, h) * .008, uciete = rogi.map(([x, y], i) => (x < brzeg || y < brzeg || x > w - brzeg || y > h - brzeg ? i : -1)).filter((i) => i >= 0);
  if (uciete.length > 1) r.push(`Ściana nie mieści się w kadrze (${uciete.map((i) => ROG[i].toLowerCase()).join(', ')} róg). Cofnij się albo włącz obiektyw 0,5× i zrób zdjęcie jeszcze raz.`);
  else if (uciete.length) r.push(`${ROG[uciete[0]]} róg jest ucięty. Cofnij się o krok albo włącz obiektyw 0,5× i zrób zdjęcie jeszcze raz.`);
  const pole = Math.abs(rogi.reduce((s, a, i) => { const b = rogi[(i + 1) % 4]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2 / (w * h);
  if (pole < .12) r.push('Ściana jest mała na zdjęciu, więc rogi trudno trafić. Podejdź bliżej i zrób zdjęcie jeszcze raz.');
  const [L, P] = [dl(rogi[0], rogi[3]), dl(rogi[1], rogi[2])];
  if (Math.max(L, P) / Math.min(L, P) > 2.2) r.push(`Zdjęcie jest mocno z boku. Zrób dwa kroki w ${L > P ? 'prawo' : 'lewo'} i jeszcze jedno zdjęcie.`);
  const inne = wszystkie.filter((g) => g !== f && g.gotowe), ja = zeZdjecia(rogi, w, h, f.f35)?.skad, strona = ja && ja[0] < 0 ? 'prawo' : 'lewo';
  if (!inne.length) { if (!r.length) r.push(`Zrób drugie zdjęcie z innej perspektywy: dwa kroki w ${strona}. Pokaże, czy okna i punkty są dobrze zaznaczone.`); }
  else if (ja && f === wszystkie.at(-1)) {
    const blisko = Math.min(...inne.map((g) => { const c = zeZdjecia(g.rogi, g.w, g.h, g.f35).skad; return Math.hypot(...c.map((v, i) => v - ja[i])); }));
    if (blisko < .25) r.push(`To zdjęcie jest prawie z tego samego miejsca co inne. Zrób dwa kroki w ${strona} i spróbuj jeszcze raz.`);
  }
  return r;
}

export function radyWymiarow(P) {
  const r = [], m = P.m, gotowe = P.zdjecia.filter((f) => f.gotowe), prop = proporcje(gotowe), s = sciana(m, prop);
  const dodaj = (klucze, tekst) => r.push({ klucze, tekst });
  let bokiZle = false;
  for (const [a, b, n] of [['dol', 'gora', 'Szerokość na dole i u góry'], ['lewa', 'prawa', 'Wysokość z lewej i z prawej']])
    if (m[a] && m[b] && Math.abs(m[a] - m[b]) > Math.max(60, .025 * m[a])) { bokiZle = true; dodaj([a, b], `${n} różni się o ${cm(m[a] - m[b])}. Jeśli ściana nie jest aż tak krzywa, zmierz oba boki jeszcze raz.`); }
  const W = m.dol ?? m.gora, H = m.lewa ?? m.prawa;
  let proporcjeZle = false;
  if (W && H && prop) { const a = W / H / prop.a; if (Math.abs(a - 1) > Math.max(.12, prop.tol)) { proporcjeZle = true; dodaj([m.dol ? 'dol' : 'gora', m.lewa ? 'lewa' : 'prawa'], `Szerokość ${mm(W)} i wysokość ${mm(H)} nie pasują do zdjęcia. Przy tej wysokości szerokość powinna wyjść około ${mm(Math.round(H * prop.a / 50) * 50)}. Sprawdź oba wymiary i rogi na zdjęciach.`); } }
  if (m.przek1 && m.przek2 && !bokiZle && W && H) {
    const p = sciana({ ...m, przek2: undefined }, prop).d.przek2 - m.przek2;
    if (Math.abs(p) > 15) dodaj(['przek1', 'przek2'], `Przekątne nie pasują do boków o ${cm(p)}. Zmierz jeszcze raz obie przekątne.`);
  } else if ((m.przek1 || m.przek2) && W && H && !bokiZle && !proporcjeZle) {
    const k = m.przek1 ? 'przek1' : 'przek2', pros = Math.hypot(W, H), skos = (m[k] - pros) * pros / W;
    if (Math.abs(skos) > .04 * H) dodaj([k], `Z przekątnej wychodzi, że ściana jest przechylona o ${cm(skos)}. Zmierz przekątną jeszcze raz.`);
  }
  for (const e of P.elementy) {
    const g = element(e, P.zdjecia, s), ma = Object.keys(e.znaki).some((id) => gotowe.some((f) => f.id === id));
    if (g.rozrzut > Math.max(60, s.d.dol * .025)) dodaj([], `${e.nazwa}: na dwóch zdjęciach wypada w innym miejscu (różnica ${cm(g.rozrzut)}). Popraw zaznaczenie albo rogi ściany.`);
    const N = { w: 'szerokość', h: 'wysokość', x: 'odległość od lewej', y: 'wysokość od podłogi', r: 'odległość do prawej' };
    if (ma) for (const k of Object.keys(N)) if (e.m[k] != null && Math.abs(e.m[k] - g.est[k]) > Math.max(120, .12 * Math.max(e.m[k], g.est[k])) && !(k === 'y' && e.typ === 'drzwi'))
      dodaj([`${e.id}.${k}`], `${e.nazwa}: ${N[k]} ${mm(e.m[k])} nie pasuje do zdjęcia, na którym wychodzi około ${mm(Math.max(0, Math.round(g.est[k] / 10) * 10))}. Zmierz jeszcze raz.`);
    if (e.m.x != null && e.m.r != null && (e.m.w != null || e.typ === 'punkt') && (m.dol || m.gora)) {
      const szer = g.teraz.x + g.teraz.w + g.teraz.r, brak = e.m.x + (e.m.w ?? 0) + e.m.r - szer;
      if (Math.abs(brak) > 15) dodaj([`${e.id}.x`, `${e.id}.r`], `${e.nazwa}: odległości i szerokość razem różnią się od szerokości ściany o ${cm(brak)}. Zmierz je jeszcze raz.`);
    }
  }
  return r;
}
