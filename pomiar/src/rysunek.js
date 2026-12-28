// Jeden rysunek ściany (linie i napisy w mm), z którego powstaje widok na ekranie, wydruk i DXF.
import { BOKI, lewy, prawy, element } from './geo.js';
/** Wymiar zmierzony: „2405”. Szacunek ze zdjęcia: „ok. 2410”. Na rysunku zostaje surowy pomiar, nawet gdy bryła go wyrównuje. */
export const opis = (zm, est) => (zm != null ? `${+zm.toFixed(1)}`.replace('.', ',') : `ok. ${Math.max(0, Math.round(est / 10) * 10)}`);

export function rysunek(P, s, aktywny) {
  const [G, Q, D, B] = s.rogi, W = Math.max(D[0], Q[0]) - Math.min(0, G[0]), H = Math.max(G[1], Q[1]), t = Math.max(W, H) * .026, L = [], T = [];
  const linia = (warstwa, a, b, klucz, kreski) => L.push({ warstwa, a, b, klucz, kreski });
  const napis = (warstwa, p, tekst, kat = 0, klucz, zm = true, wys = t) => T.push({ warstwa, p, tekst, kat, klucz, zm, h: wys });
  /** Wymiar między a i b odsunięty o `ods` w lewo od kierunku a→b. */
  const wymiar = (a, b, ods, klucz, zm, est) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = [-u[1], u[0]], p = (q, k) => [q[0] + n[0] * k, q[1] + n[1] * k];
    const A = p(a, ods), C = p(b, ods), z = t * .32, w = zm != null ? 'WYMIARY' : 'SZACUNEK';
    if (ods) for (const q of [a, b]) linia(w, p(q, Math.sign(ods) * t * .3), p(q, ods + Math.sign(ods) * t * .4), klucz);
    linia(w, A, C, klucz); for (const q of [A, C]) linia(w, [q[0] - z, q[1] - z], [q[0] + z, q[1] + z], klucz);
    let kat = Math.atan2(u[1], u[0]) * 180 / Math.PI; if (kat > 90.5 || kat <= -89.5) kat += kat > 0 ? -180 : 180;
    const r = kat * Math.PI / 180, m = [(A[0] + C[0]) / 2 - Math.sin(r) * t * .8, (A[1] + C[1]) / 2 + Math.cos(r) * t * .8];
    napis(w, m, opis(zm, est), kat, klucz, zm != null);
  };
  s.rogi.forEach((a, i) => linia('SCIANA', a, s.rogi[(i + 1) % 4]));
  wymiar(B, D, -t * 2.6, 'dol', P.m.dol, s.d.dol); wymiar(G, Q, t * 1.6, 'gora', P.m.gora, s.d.gora);
  wymiar(B, G, t * 1.6, 'lewa', P.m.lewa, s.d.lewa); wymiar(D, Q, -t * 2.6, 'prawa', P.m.prawa, s.d.prawa);
  for (const [k, a, b] of [['przek1', B, Q], ['przek2', G, D]]) if (P.m[k] || aktywny === k) {
    linia('PRZEKATNE', a, b, k, true); const f = .8, r = Math.atan2(b[1] - a[1], b[0] - a[0]);
    napis('PRZEKATNE', [a[0] + (b[0] - a[0]) * f - Math.sin(r) * t * .8, a[1] + (b[1] - a[1]) * f + Math.cos(r) * t * .8], opis(P.m[k], s.d[k]), r * 180 / Math.PI, k, P.m[k] != null);
  }
  for (const e of P.elementy) {
    const g = element(e, P.zdjecia, s), { x, y, w, h } = g, id = (k) => `${e.id}.${k}`, my = y + h / 2;
    if (e.typ === 'punkt') {
      const z = t * .55; linia('PUNKTY', [x - z, y], [x + z, y], e.id); linia('PUNKTY', [x, y - z], [x, y + z], e.id);
      linia('PUNKTY', [x - z, y - z], [x + z, y - z], e.id); linia('PUNKTY', [x + z, y - z], [x + z, y + z], e.id); linia('PUNKTY', [x + z, y + z], [x - z, y + z], e.id); linia('PUNKTY', [x - z, y + z], [x - z, y - z], e.id);
    } else {
      const r = [[x, y + h], [x + w, y + h], [x + w, y], [x, y]]; r.forEach((a, i) => linia('OTWORY', a, r[(i + 1) % 4], e.id));
      wymiar([x, y + h], [x + w, y + h], -t * 1.9, id('w'), e.m.w, g.est.w); wymiar([x + w, y], [x + w, y + h], t * 1.0, id('h'), e.m.h, g.est.h);
    }
    napis('OPISY', [e.typ === 'punkt' ? x : x + w / 2, e.typ === 'punkt' ? y + t * 1.35 : my], e.nazwa, 0, e.id);
    wymiar([lewy(s, my), my], [x, my], 0, id('x'), e.m.x, g.teraz.x);
    if (e.m.r != null || aktywny === id('r')) wymiar([x + w, my], [prawy(s, my), my], 0, id('r'), e.m.r, g.teraz.r);
    if (y > t) wymiar([x + w * .35, 0], [x + w * .35, y], 0, id('y'), e.m.y, g.teraz.y);
  }
  return { L, T, t, ramka: [Math.min(0, G[0]) - t * 4.2, -t * 4.6, Math.max(D[0], Q[0]) + t * 4.6, H + t * 4.2] };
}

const esc = (x) => x.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`), n = (v) => +v.toFixed(1);
export function svg({ L, T, ramka: [x0, y0, x1, y1] }, aktywny) {
  const kl = (o) => `${o.warstwa.toLowerCase()}${aktywny && o.klucz === aktywny ? ' teraz' : ''}`;
  return `<svg viewBox="${n(x0)} ${n(-y1)} ${n(x1 - x0)} ${n(y1 - y0)}" role="img" aria-label="Rysunek ściany z wymiarami">${L.map((l) => `<line class="${kl(l)}"${l.kreski ? ' stroke-dasharray="7 6"' : ''} x1="${n(l.a[0])}" y1="${n(-l.a[1])}" x2="${n(l.b[0])}" y2="${n(-l.b[1])}" vector-effect="non-scaling-stroke"/>`).join('')}${T.map((o) => `<text class="${kl(o)}${o.zm ? '' : ' est'}" font-size="${n(o.h * 1.35)}" transform="translate(${n(o.p[0])} ${n(-o.p[1])}) rotate(${n(-o.kat)})" text-anchor="middle" dominant-baseline="central">${esc(o.tekst)}</text>`).join('')}</svg>`;
}

const PL = { ą: 'a', ć: 'c', ę: 'e', ł: 'l', ń: 'n', ó: 'o', ś: 's', ź: 'z', ż: 'z' };
/** DXF R12 w milimetrach. Bez polskich znaków, bo starsze programy CAD pokazują je jako krzaki. */
export function dxf({ L, T }, tytul) {
  const cz = (x) => x.replace(/[ąćęłńóśźż]/gi, (c) => { const z = PL[c.toLowerCase()]; return c === c.toLowerCase() ? z : z.toUpperCase(); }).replace(/[^\x20-\x7e]/g, '?'), o = [], d = (...x) => o.push(...x);
  const kolor = { SCIANA: 7, OTWORY: 5, PUNKTY: 1, WYMIARY: 3, SZACUNEK: 30, PRZEKATNE: 8, OPISY: 7 };
  d(0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009', 9, '$INSUNITS', 70, 4, 0, 'ENDSEC', 0, 'SECTION', 2, 'TABLES', 0, 'TABLE', 2, 'LAYER', 70, 7);
  for (const [k, c] of Object.entries(kolor)) d(0, 'LAYER', 2, k, 70, 0, 62, c, 6, 'CONTINUOUS');
  d(0, 'ENDTAB', 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES');
  for (const l of L) d(0, 'LINE', 8, l.warstwa, 10, n(l.a[0]), 20, n(l.a[1]), 11, n(l.b[0]), 21, n(l.b[1]));
  const tekst = (w, p, h, kat, x, wsp = 1) => d(0, 'TEXT', 8, w, 10, n(p[0]), 20, n(p[1]), 40, n(h), 1, cz(x), 50, n(kat), 72, wsp, 11, n(p[0]), 21, n(p[1]), 73, 2);
  for (const x of T) tekst(x.warstwa, x.p, x.h, x.kat, x.tekst);
  if (tytul) { const t = T[0]?.h ?? 60; tekst('OPISY', [0, -t * 6.5], t, 0, tytul, 0); }
  d(0, 'ENDSEC', 0, 'EOF'); return o.join('\r\n') + '\r\n';
}
export { BOKI };
