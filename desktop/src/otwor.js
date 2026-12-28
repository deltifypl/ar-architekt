/** „982”, „98,2 cm”, „0,982 m” → milimetry; bez jednostki to milimetry, a liczba z przecinkiem poniżej 20 to metry. */
export function naMm(tekst) {
  const m = String(tekst).trim().toLowerCase().replace(',', '.').match(/^(\d+(?:\.\d+)?)\s*(mm|cm|m)?$/);
  if (!m) return null;
  const v = +m[1] * (m[2] ? { mm: 1, cm: 10, m: 1000 }[m[2]] : m[1].includes('.') && +m[1] < 20 ? 1000 : 1);
  return v >= 10 && v <= 30000 ? Math.round(v) : null;
}
/** Porównanie otworu z rysunkiem, wszystko w mm. Zwraca { ok, tekst } albo null, gdy nie ma czego porównać. */
export function luz(rys, otw) {
  const cz = [['szer', 'na szerokości'], ['wys', 'na wysokości']].filter(([k]) => otw[k] != null).map(([k, n]) => ({ n, d: Math.round(otw[k] - rys[k]) }));
  if (!cz.length) return null;
  const zle = cz.filter((c) => c.d < 0), spis = (a) => a.map((c) => `${Math.abs(c.d)} mm ${c.n}`).join(' i ');
  return zle.length ? { ok: false, tekst: `Nie zmieści się. Brakuje ${spis(zle)}.` } : { ok: true, tekst: `Luz: ${spis(cz)}.` };
}
