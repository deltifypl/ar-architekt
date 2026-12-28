// Geometria jednej ściany. Zdjęcie daje kształt (homografia z czterech rogów), dalmierz daje wymiary w mm.
// Układ ściany: x w prawo, y w górę, lewy dolny róg w zerze, podłoga wzdłuż osi x.

export function solve(A, b) { // eliminacja Gaussa z wyborem elementu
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
/** Przekształcenie czterech punktów w cztery inne, macierz 3×3 wierszami. */
export function homografia(z, na) {
  const A = [], b = [];
  z.forEach(([x, y], i) => { const [u, v] = na[i]; A.push([x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(u, v); });
  const h = solve(A, b); return h && [...h, 1];
}
export const przez = (H, [x, y]) => { const w = H[6] * x + H[7] * y + H[8]; return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w]; };
const odl = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Czy czworokąt lewy górny, prawy górny, prawy dolny, lewy dolny jest wypukły i nieodwrócony (y w dół). */
export const wypukly = (p) => p.every((a, i) => { const b = p[(i + 1) % 4], c = p[(i + 2) % 4]; return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) > 0; });

/**
 * Proporcje ściany (szerokość / wysokość) i miejsce, z którego zrobiono zdjęcie (w wysokościach ściany, środek w zerze).
 * rogi w pikselach; f35: ogniskowa z EXIF w przeliczeniu na 35 mm, jeśli jest. tol: na ile można temu wierzyć.
 */
export function zeZdjecia(rogi, w, h, f35) {
  const H = homografia([[0, 0], [1, 0], [1, 1], [0, 1]], rogi.map(([x, y]) => [x - w / 2, y - h / 2])); if (!H) return null;
  const L = Math.max(w, h), k = [0, 1, 2].map((c) => [H[c], H[c + 3], H[c + 6]]);
  const licz = (f) => {
    const n = k.map(([x, y, z]) => [x / f, y / f, z]), a = Math.hypot(...n[0]) / Math.hypot(...n[1]), l = 1 / Math.hypot(...n[1]);
    const r1 = n[0].map((v) => v * l / a), r2 = n[1].map((v) => v * l), t = n[2].map((v) => v * l), kr = [r1[1] * r2[2] - r1[2] * r2[1], r1[2] * r2[0] - r1[0] * r2[2], r1[0] * r2[1] - r1[1] * r2[0]];
    const C = [r1, r2, kr].map((r) => -(r[0] * t[0] + r[1] * t[1] + r[2] * t[2]));
    return { a, skad: [C[0] - a / 2, C[1] - .5, C[2]] };
  };
  if (f35) return { ...licz(f35 / 43.27 * Math.hypot(w, h)), tol: .08 };
  const f2 = -(k[0][0] * k[1][0] + k[0][1] * k[1][1]) / (k[0][2] * k[1][2]);
  if (Math.abs(k[0][2]) > .08 && Math.abs(k[1][2]) > .08 && f2 > (.3 * L) ** 2 && f2 < (2.5 * L) ** 2) return { ...licz(Math.sqrt(f2)), tol: .15 };
  const r = licz(.72 * L); // typowy aparat główny; szeroki kąt dałby inny wynik, stąd większa tolerancja
  return { ...r, tol: Math.max(.1, Math.abs(licz(.38 * L).a / r.a - 1) + .05) };
}
export function proporcje(zdjecia) {
  const z = zdjecia.map((p) => zeZdjecia(p.rogi, p.w, p.h, p.f35)).filter((r) => r && r.a > .05 && r.a < 40).sort((a, b) => a.tol - b.tol);
  if (!z.length) return null;
  const waga = z.map((r) => 1 / r.tol ** 2), s = waga.reduce((a, b) => a + b);
  return { a: Math.exp(z.reduce((x, r, i) => x + Math.log(r.a) * waga[i], 0) / s), tol: z[0].tol };
}

export const BOKI = ['dol', 'gora', 'lewa', 'prawa', 'przek1', 'przek2'];
const dlugosci = ([b, lx, ly, px, py]) => ({ dol: b, gora: Math.hypot(px - lx, py - ly), lewa: Math.hypot(lx, ly), prawa: Math.hypot(px - b, py), przek1: Math.hypot(px, py), przek2: Math.hypot(b - lx, ly) });
/**
 * Kształt ściany z tego, co zmierzono; braki uzupełniają proporcje ze zdjęcia i założenie prostych kątów.
 * Zwraca rogi [lewy górny, prawy górny, prawy dolny, lewy dolny] w mm, długości i odchyłki pomiarów.
 */
export function sciana(m, prop) {
  const a = prop?.a ?? 1.4, sr = (...v) => { const z = v.filter(Boolean); return z.length ? z.reduce((x, y) => x + y) / z.length : 0; };
  let W = sr(m.dol, m.gora), H = sr(m.lewa, m.prawa); const D = sr(m.przek1, m.przek2);
  if (!W && !H) { H = D ? D / Math.hypot(a, 1) : 2600; W = H * a; } else if (!W) W = D > H ? Math.sqrt(D * D - H * H) : H * a; else if (!H) H = D > W ? Math.sqrt(D * D - W * W) : W / a;
  const mam = BOKI.filter((k) => m[k]), reszty = (p) => {
    const d = dlugosci(p), [b, lx, ly, px, py] = p;
    return [...mam.map((k) => (d[k] - m[k]) / 2), lx / 80, (px - b) / 80, (ly - py) / 80, (b / ((ly + py) / 2) / a - 1) / .1 / 10, (ly - H) / 1e5];
  };
  let p = [W, 0, H, W, H], r = reszty(p), c = r.reduce((s, x) => s + x * x, 0), mu = 1e-3;
  for (let i = 0; i < 100 && mu < 1e9; i++) {
    const J = p.map((_, k) => { const q = p.slice(); q[k] += .01; const s = reszty(q); return s.map((x, j) => (x - r[j]) / .01); });
    const d = solve(J.map((u, k) => J.map((v, l) => u.reduce((s, x, n) => s + x * v[n], 0) * (k === l ? 1 + mu : 1))), J.map((u) => -u.reduce((s, x, n) => s + x * r[n], 0))); if (!d) break;
    const q = p.map((x, k) => x + d[k]), s = reszty(q), e = s.reduce((x, y) => x + y * y, 0);
    if (e < c) { const koniec = c - e < 1e-9; p = q; r = s; c = e; mu = Math.max(1e-9, mu / 6); if (koniec) break; } else mu *= 5;
  }
  const d = dlugosci(p), [b, lx, ly, px, py] = p;
  return { rogi: [[lx, ly], [px, py], [b, 0], [0, 0]], d, zle: Object.fromEntries(mam.map((k) => [k, d[k] - m[k]])) };
}
/** x lewej / prawej krawędzi ściany na wysokości y. */
export const lewy = ({ rogi: [g, , , d] }, y) => d[0] + (g[0] - d[0]) * y / g[1];
export const prawy = ({ rogi: [, g, d] }, y) => d[0] + (g[0] - d[0]) * y / g[1];

/** Gdzie jest okno, drzwi albo punkt: średnia ze zdjęć, na to wchodzą wymiary z dalmierza. */
export function element(e, zdjecia, s) {
  const z = [];
  for (const f of zdjecia) {
    const zn = e.znaki[f.id]; if (!zn || !f.gotowe) continue;
    const H = homografia(f.rogi, s.rogi); if (!H) continue;
    const q = zn.map((p) => przez(H, p)), X = q.map((p) => p[0]), Y = q.map((p) => p[1]);
    z.push(q.length === 1 ? { l: X[0], b: Y[0], w: 0, h: 0 } : { l: (X[0] + X[3]) / 2, b: (Y[2] + Y[3]) / 2, w: (X[1] + X[2] - X[0] - X[3]) / 2, h: (Y[0] + Y[1] - Y[2] - Y[3]) / 2 });
  }
  const sr = (k) => z.reduce((a, q) => a + q[k], 0) / z.length, f = z.length ? { l: sr('l'), b: e.typ === 'drzwi' ? 0 : Math.max(0, sr('b')), w: sr('w'), h: sr('h') } : { l: s.d.dol / 3, b: 900, w: e.typ === 'punkt' ? 0 : 900, h: e.typ === 'punkt' ? 0 : 1200 };
  if (e.typ === 'drzwi' && z.length) f.h = sr('b') + sr('h');
  const rozrzut = z.length > 1 ? Math.max(...['l', 'b'].map((k) => Math.max(...z.map((q) => q[k])) - Math.min(...z.map((q) => q[k])))) : 0;
  const w = e.m.w ?? f.w, h = e.m.h ?? f.h, y = e.m.y ?? f.b, mid = y + h / 2, L = lewy(s, mid), P = prawy(s, mid);
  const x = e.m.x != null ? L + e.m.x : e.m.r != null ? P - e.m.r - w : f.l;
  return { x, y, w, h, est: { w: f.w, h: f.h, y: f.b, x: f.l - L, r: P - f.l - f.w }, teraz: { w, h, y, x: x - L, r: P - x - w }, rozrzut };
}

/** „2,405”, „2.405 m”, „240,5 cm”, „2405” → mm; jednostka domyślna: mm albo cm. */
export function liczba(t, jedn = 'mm') {
  const r = /^\s*[+]?\s*(\d+(?:[.,]\d+)?)\s*(mm|cm|m)?\s*$/i.exec(t); if (!r) return null;
  const v = +r[1].replace(',', '.'), miejsc = (r[1].split(/[.,]/)[1] ?? '').length;
  const u = r[2]?.toLowerCase() ?? (miejsc >= 2 && v < 50 ? 'm' : jedn), mm = Math.round(v * { mm: 1, cm: 10, m: 1000 }[u] * 10) / 10;
  return mm > 0 && mm < 100000 ? mm : mm === 0 ? 0 : null;
}
