// Geometria wstawiania na żywo: punkty na podłodze (y = 0) → położenie drzwi. Bez three.js, żeby dało się testować.
/** Przecięcie promienia z podłogą albo null, gdy celuje w poziom, w górę lub bardzo daleko. */
export function floorHit(o, d) {
  if (d[1] > -0.05 * Math.hypot(...d)) return null;
  const t = -o[1] / d[1];
  return t > 0 ? [o[0] + d[0] * t, o[2] + d[2] * t] : null;
}
/**
 * Drzwi o szerokości w między punktami a i b ([x, z]), przodem do kamery cam ([x, z]). Kolejność punktów dowolna.
 * Skala świata jest nieznana (telefon bez LiDAR-u), więc odległość punktów przyjmujemy za szerokość drzwi.
 */
export function between(a, b, cam, w) {
  const dx = b[0] - a[0], dz = b[1] - a[1], gap = Math.hypot(dx, dz);
  if (gap < 1e-3) return null;
  const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  // oś X modelu wzdłuż a→b daje przód (+Z) w stronę [-dz, dx]
  const front = -dz * (cam[0] - mid[0]) + dx * (cam[1] - mid[1]) >= 0 ? 1 : -1;
  return { mid, yaw: Math.atan2(-dz * front, dx * front), scale: gap / w };
}
