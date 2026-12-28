// Własne przykładowe drzwi (nie z katalogu żadnego klienta), zapisane jako prawdziwy DXF w milimetrach.
const W = 1000, H = 2100;
const POLA = [[50, 50, 250, 2000], [328, 50, 622, 640], [328, 718, 622, 652], [328, 1398, 622, 652]];
function dxf(pola) {
  const o = ['0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1009', '9', '$INSUNITS', '70', '4', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES'];
  for (const [x, y, w, h] of [[0, 0, W, H], ...pola]) {
    const p = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
    p.forEach((a, i) => { const b = p[(i + 1) % 4]; o.push('0', 'LINE', '8', 'DRZWI', '10', a[0], '20', a[1], '11', b[0], '21', b[1]); });
  }
  return [...o, '0', 'ENDSEC', '0', 'EOF'].join('\n') + '\n';
}
export const DRZWI = dxf(POLA);
