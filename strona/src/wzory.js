// Własne przykładowe drzwi (nie z katalogu żadnego klienta), zapisane jako prawdziwy DXF w milimetrach.
const W = 1000, H = 2100;
const POLA = [
  ['Wzór 1', [[50, 50, 250, 2000], [328, 50, 622, 640], [328, 718, 622, 652], [328, 1398, 622, 652]]],
  ['Wzór 2', [[50, 50, 900, 370], [50, 448, 436, 1204], [514, 448, 436, 1204], [50, 1680, 900, 370]]],
  ['Wzór 3', [50, 588, 1078, 1568].flatMap((y, i) => [50, 514].map((x) => [x, y, 436, [510, 462, 462, 482][i]]))],
];
function dxf(pola) {
  const o = ['0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1009', '9', '$INSUNITS', '70', '4', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES'];
  for (const [x, y, w, h] of [[0, 0, W, H], ...pola]) {
    const p = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
    p.forEach((a, i) => { const b = p[(i + 1) % 4]; o.push('0', 'LINE', '8', 'DRZWI', '10', a[0], '20', a[1], '11', b[0], '21', b[1]); });
  }
  return [...o, '0', 'ENDSEC', '0', 'EOF'].join('\n') + '\n';
}
export const WZORY = POLA.map(([nazwa, pola]) => ({ nazwa, tekst: dxf(pola) }));
