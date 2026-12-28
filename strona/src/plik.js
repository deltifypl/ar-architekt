// Plik DXF → drzwi gotowe do postawienia. Ten sam czytnik i ta sama bryła co w aplikacji Arvidi.
import { parseDxf, bounds, guessUnit, UNIT_M, DxfError } from '../../desktop/src/dxf.js';
import { guessMode, guessRoles, buildModel, triangles, HEIGHT } from '../../desktop/src/build3d.js';
export class Komunikat extends Error {}
export function czytaj(nazwa, dane) {
  if (/\.dwg$/i.test(nazwa)) throw new Komunikat('To plik DWG. W programie CAD wybierz „Zapisz jako” i DXF.');
  if (!/\.dxf$/i.test(nazwa)) throw new Komunikat('Wybierz plik z końcówką .dxf.');
  let doc;
  try { doc = parseDxf(dane); } catch (e) { throw new Komunikat(e instanceof DxfError ? e.message : 'Nie udało się odczytać tego pliku. Zapisz go w CAD jako DXF ASCII i spróbuj jeszcze raz.'); }
  const { roles } = guessRoles(doc.layers, 'front'), widoczne = doc.layers.filter((l) => roles[l.name] !== 'hide');
  if (!widoczne.length) throw new Komunikat('W tym pliku nie ma widocznych linii drzwi.');
  const b = bounds(widoczne), u = guessUnit(doc.headerUnit, Math.max(b[2] - b[0], b[3] - b[1])), skala = UNIT_M[u.unit];
  const w = (b[2] - b[0]) * skala, h = (b[3] - b[1]) * skala;
  if (guessMode(doc.layers, Math.max(w, h)) === 'plan') throw new Komunikat('To wygląda na rzut z góry. Tutaj postawisz drzwi albo ściankę narysowaną z przodu, a rzuty otwiera aplikacja.');
  if (!(w > .2 && h > .2 && w < 9 && h < 6)) throw new Komunikat('Rozmiar rysunku nie wygląda na drzwi. Sprawdź jednostkę w pliku.');
  const model = buildModel(doc.layers, { scale: skala, mode: 'front', roles, height: HEIGHT.front, door: true, origin: [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2] });
  if (!model.children.length || triangles(model) > 900000) throw new Komunikat('Ten rysunek jest za duży na podgląd w przeglądarce. Usuń z niego zbędne szczegóły.');
  return { nazwa: nazwa.replace(/\.dxf$/i, ''), w, h, b, skala, pewna: u.sure, model, linie: widoczne.flatMap((l) => l.paths) };
}
const f = (n) => +n.toFixed(2);
/** Same linie, w milimetrach, z wymiarami dookoła. */
export function rysunek({ linie, b, skala, w, h }, wymiary) {
  const k = skala * 1000, W = w * 1000, H = h * 1000, s = Math.max(W, H) / 2100;
  const d = linie.map((p) => p.pts.map((q, i) => `${i ? 'L' : 'M'}${f((q[0] - b[0]) * k)} ${f((b[3] - q[1]) * k)}`).join('') + (p.closed ? 'Z' : '')).join('');
  const m = 300 * s, t = 78 * s, z = 22 * s, x = -170 * s, y = H + 170 * s;
  const kr = (a, c) => `M${a - z} ${c + z}L${a + z} ${c - z}`;
  return `<svg viewBox="${wymiary ? `${-m} ${-20 * s} ${W + m * 1.15} ${H + m}` : `${-8 * s} ${-8 * s} ${W + 16 * s} ${H + 16 * s}`}" aria-hidden="true"><g fill="none" stroke="currentColor"><path vector-effect="non-scaling-stroke" stroke-width="1.6" d="${d}"/>${wymiary ? `<path vector-effect="non-scaling-stroke" stroke-width="1" d="M${-30 * s} 0H${x - 40 * s}M${-30 * s} ${H}H${x - 40 * s}M${x} 0V${H}M0 ${H + 30 * s}V${y + 40 * s}M${W} ${H + 30 * s}V${y + 40 * s}M0 ${y}H${W}"/><path vector-effect="non-scaling-stroke" stroke-width="3" d="${kr(x, 0)}${kr(x, H)}${kr(0, y)}${kr(W, y)}"/>` : ''}</g>${wymiary ? `<g fill="currentColor" font-size="${t}" font-weight="600" text-anchor="middle"><text x="${W / 2}" y="${y - 26 * s}">${Math.round(W)}</text><text transform="translate(${x - 26 * s} ${H / 2}) rotate(-90)">${Math.round(H)}</text></g>` : ''}</svg>`;
}
