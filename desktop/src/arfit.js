// Położenie prostokątnego otworu w pokoju na podstawie czterech rogów wskazanych na zatrzymanych klatkach.
// Otwór jest pionowy (pion zna czujnik telefonu), więc ma 6 niewiadomych: środek dołu x, y, z, obrót, szerokość i wysokość.
// Jedna klatka daje kształt i kierunek, a odległość bierze z podłogi (y = 0). Druga klatka z innego miejsca wylicza odległość sama.

/** Rogi otworu w pokoju: lewy górny, prawy górny, prawy dolny, lewy dolny, patrząc od przodu. */
export function corners([x, y, z, yaw, lw, lh]) {
  const c = Math.cos(yaw) * Math.exp(lw) / 2, s = Math.sin(yaw) * Math.exp(lw) / 2, h = Math.exp(lh);
  return [[x - c, y + h, z + s], [x + c, y + h, z - s], [x + c, y, z - s], [x - c, y, z + s]];
}
const apply = (m, [x, y, z]) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
/** Kierunek z kamery przez punkt obrazu (u, v) w osiach pokoju; view: pokój → kamera, kolumnami jak w three.js. */
const dir = (m, [u, v]) => [m[0] * u + m[1] * v - m[2], m[4] * u + m[5] * v - m[6], m[8] * u + m[9] * v - m[10]];
const eye = (m) => [0, 4, 8].map((k) => -(m[k] * m[12] + m[k + 1] * m[13] + m[k + 2] * m[14]));

const SIGMA = 0.004, FLOOR = 0.1; // błąd palca ok. 2 px na ekranie; podłoga pewna do ok. 10% wysokości telefonu
function residuals(p, views) {
  const r = [], C = corners(p);
  for (const { view, uv, w } of views) C.forEach((q, i) => {
    const [x, y, z] = apply(view, q), d = Math.max(-z, 0.05);
    r.push(w * (x / d - uv[i][0]) / SIGMA, w * (y / d - uv[i][1]) / SIGMA);
  });
  r.push(p[1] / (FLOOR * Math.max(0.2, Math.abs(eye(views.at(-1).view)[1]))));
  return r;
}
const cost = (r) => r.reduce((s, x) => s + x * x, 0);

function guess({ view, uv }) {
  const o = eye(view), d = uv.map((q) => dir(view, q));
  const foot = [3, 2].map((i) => { // dolne rogi na podłodze; gdy to niemożliwe, ok. 2,5 m przed telefonem
    const t = d[i][1] < -0.05 * Math.hypot(...d[i]) ? Math.min(-o[1] / d[i][1], 15 / Math.hypot(...d[i])) : 2.5 / Math.hypot(...d[i]);
    return [o[0] + d[i][0] * t, o[2] + d[i][2] * t];
  });
  const dx = foot[1][0] - foot[0][0], dz = foot[1][1] - foot[0][1], w = Math.max(0.2, Math.hypot(dx, dz));
  const mid = [(foot[0][0] + foot[1][0]) / 2, (foot[0][1] + foot[1][1]) / 2], far = Math.hypot(mid[0] - o[0], mid[1] - o[2]);
  const top = (d[0][1] / Math.hypot(d[0][0], d[0][2]) + d[1][1] / Math.hypot(d[1][0], d[1][2])) / 2;
  return [mid[0], 0, mid[1], Math.atan2(-dz, dx), Math.log(w), Math.log(Math.max(0.3, o[1] + far * top))];
}

function solve(A, b) { // eliminacja Gaussa z wyborem elementu
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let k = c; for (let i = c + 1; i < n; i++) if (Math.abs(M[i][c]) > Math.abs(M[k][c])) k = i;
    if (Math.abs(M[k][c]) < 1e-12) return null;
    [M[c], M[k]] = [M[k], M[c]];
    for (let i = c + 1; i < n; i++) { const f = M[i][c] / M[c][c]; for (let j = c; j <= n; j++) M[i][j] -= f * M[c][j]; }
  }
  const x = Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) x[i] = (M[i][n] - M[i].slice(i + 1, n).reduce((s, a, j) => s + a * x[i + 1 + j], 0)) / M[i][i];
  return x;
}
/**
 * views: [{ view: 16 liczb (matrixWorldInverse), uv: cztery rogi jako [x/-z, y/-z] w osiach kamery }], od najstarszej.
 * Zwraca { p, err }: err to największa odchyłka rogu w ostatniej klatce (w tych samych jednostkach co uv).
 */
export function fitOpening(views) {
  const V = views.map((v, i) => ({ ...v, w: i === views.length - 1 ? 1 : 0.6 })); // świeższa klatka ważniejsza
  let best = null;
  for (const start of [guess(V.at(-1)), guess(V[0])]) {
    let p = start, r = residuals(p, V), c = cost(r), mu = 1e-2;
    for (let it = 0; it < 80 && mu < 1e9; it++) {
      const J = p.map((_, k) => { const q = p.slice(); q[k] += 1e-6; const s = residuals(q, V); return s.map((x, i) => (x - r[i]) / 1e-6); });
      const g = J.map((a) => -a.reduce((s, x, i) => s + x * r[i], 0));
      const A = J.map((a, i) => J.map((b, j) => a.reduce((s, x, k) => s + x * b[k], 0) * (i === j ? 1 + mu : 1)));
      const d = solve(A, g); if (!d) break;
      const q = p.map((x, i) => x + d[i]), s = residuals(q, V), e = cost(s);
      if (e < c) { const done = c - e < 1e-10 * c; p = q; r = s; c = e; mu = Math.max(1e-9, mu / 5); if (done) break; } else mu *= 4;
    }
    if (Number.isFinite(c) && (!best || c < best.c)) best = { p, c };
  }
  if (!best) return null;
  const last = V.at(-1), err = Math.max(...corners(best.p).map((q, i) => { const [x, y, z] = apply(last.view, q); return z < 0 ? Math.hypot(x / -z - last.uv[i][0], y / -z - last.uv[i][1]) : 1e9; }));
  return { p: best.p, err };
}

/**
 * Rogi leżące dokładnie na wskazanych promieniach ostatniej klatki, na płaszczyźnie otworu p.
 * Dzięki temu drzwi trafiają w zaznaczone punkty nawet przy błędach obiektywu i śledzenia.
 */
export function onRays({ view, uv }, p) {
  const o = eye(view), n = [Math.sin(p[3]), 0, Math.cos(p[3])], C = corners(p);
  const far = (p[0] - o[0]) * n[0] + (p[2] - o[2]) * n[2];
  const out = uv.map((q) => { const d = dir(view, q), t = far / (d[0] * n[0] + d[2] * n[2]); return t > 0 && t < 60 ? o.map((x, k) => x + d[k] * t) : null; });
  return out.every(Boolean) ? out : C;
}
/** Macierz 4×4 (kolumnami): front drzwi w×h (środek dołu w zerze, przód +Z) → cztery rogi c leżące w płaszczyźnie p. */
export function doorMatrix(c, p, w, h, depth) {
  const e1 = [Math.cos(p[3]), 0, -Math.sin(p[3])], n = [Math.sin(p[3]), 0, Math.cos(p[3])], o = [p[0], p[1], p[2]];
  const src = [[-w / 2, h], [w / 2, h], [w / 2, 0], [-w / 2, 0]], A = [], b = [];
  c.forEach((q, i) => {
    const d = q.map((x, k) => x - o[k]), a = d[0] * e1[0] + d[2] * e1[2], y = d[1], [u, v] = src[i];
    A.push([u, v, 1, 0, 0, 0, -u * a, -v * a], [0, 0, 0, u, v, 1, -u * y, -v * y]); b.push(a, y);
  });
  const H = solve(A, b); if (!H) return null;
  const [h1, h2, h3, h4, h5, h6, h7, h8] = H;
  const col = (x, y, z, k) => [e1[0] * x + n[0] * z + o[0] * k, y + o[1] * k, e1[2] * x + n[2] * z + o[2] * k, k];
  return [...col(h1, h4, 0, h7), ...col(h2, h5, 0, h8), ...col(0, 0, depth, 0), ...col(h3, h6, 0, 1)];
}
/** Do diagnostyki: jaka poprawka ogniskowej najlepiej godzi klatki (1 = silnik zna obiektyw). */
export function lensCheck(views) {
  let best = [1, Infinity];
  for (let k = 0.8; k <= 1.2501; k += 0.025) {
    const V = views.map((v) => ({ ...v, uv: v.uv.map(([x, y]) => [x / k, y / k]) })), f = fitOpening(V);
    if (f) { const c = cost(residuals(f.p, V.map((v) => ({ ...v, w: 1 })))); if (c < best[1]) best = [k, c]; }
  }
  return +best[0].toFixed(3);
}
