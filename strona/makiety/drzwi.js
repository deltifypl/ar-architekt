// Własne wzory do makiet (nie z katalogu żadnego klienta). Wymiary w mm, początek w lewym dolnym rogu.
// Każdy pręt: [x, y, szerokość, wysokość].
export const W = 1000, H = 2100, R = 50;
const rama = [[0, 0, R, H], [W - R, 0, R, H], [R, 0, W - 2 * R, R], [R, H - R, W - 2 * R, R]];
export const WZORY = {
  'Wzór 1': [...rama, [300, R, 28, H - 2 * R], [328, 690, 622, 28], [328, 1370, 622, 28]],
  'Wzór 2': [...rama, [R, 420, 900, 28], [R, 1652, 900, 28], [486, 448, 28, 1204]],
  'Wzór 3': [...rama, [R, 560, 900, 28], [R, 1050, 900, 28], [R, 1540, 900, 28], [486, R, 28, H - 2 * R]],
};
/** Rysunek kreskowy albo gotowe drzwi jako SVG. */
export function svg(name, { line = false, cls = '' } = {}) {
  const r = WZORY[name].map(([x, y, w, h]) => `<rect x="${x}" y="${H - y - h}" width="${w}" height="${h}"/>`).join('');
  return `<svg class="${cls}" viewBox="${line ? '-4 -4 1008 2108' : `0 0 ${W} ${H}`}" aria-hidden="true">${line ? `<g fill="none" stroke="currentColor" stroke-width="5">${r}</g>` : `<rect width="${W}" height="${H}" fill="var(--szklo,#cfe0dc)"/><g fill="var(--stal,#17191a)">${r}<rect x="905" y="920" width="22" height="260" rx="6" fill="var(--klamka,#8d9694)"/></g>`}</svg>`;
}
