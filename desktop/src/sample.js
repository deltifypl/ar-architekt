// Przykładowe mieszkanie 8 × 6 m (mm) jako prawdziwy tekst DXF.
export function sampleDxf() {
  const out = ['0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1009', '9', '$INSUNITS', '70', '4', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES'];
  const poly = (layer, pts) => pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; out.push('0', 'LINE', '8', layer, '10', p[0], '20', p[1], '11', q[0], '21', q[1]); });
  const box = (layer, x, y, w, h) => poly(layer, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
  const W = 'SCIANY', M = 'MEBLE';
  // zewnętrzne z otworem wejściowym na dole (x 1000–2000)
  poly(W, [[2000, 0], [8000, 0], [8000, 6000], [0, 6000], [0, 0], [1000, 0], [1000, 300], [300, 300], [300, 5700], [7700, 5700], [7700, 300], [2000, 300]]);
  box(W, 4500, 300, 120, 1200); box(W, 4500, 2400, 120, 3300); box(W, 4620, 3000, 1500, 120); box(W, 7020, 3000, 680, 120);
  box(M, 400, 3400, 950, 2200); box(M, 2200, 3800, 1400, 800); box(M, 5400, 3700, 1600, 2000); box(M, 4700, 350, 600, 1100);
  const arc = (x, y, r, a, b) => out.push('0', 'ARC', '8', 'DRZWI', '10', x, '20', y, '40', r, '50', a, '51', b);
  arc(1000, 300, 1000, 0, 90); arc(4620, 1500, 900, 0, 90); arc(6120, 3120, 900, 0, 90);
  out.push('0', 'ENDSEC', '0', 'EOF');
  return out.join('\n') + '\n';
}
