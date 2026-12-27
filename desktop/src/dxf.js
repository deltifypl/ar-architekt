// Czytnik DXF (ASCII, R12–2018). Zwraca odcinki 2D pogrupowane w łamane + siatki 3D, wg warstw.

export class DxfError extends Error {}

const UNIT = { 1: 'in', 2: 'ft', 4: 'mm', 5: 'cm', 6: 'm', 14: 'dm' };
export const UNIT_M = { mm: 0.001, cm: 0.01, dm: 0.1, m: 1, in: 0.0254, ft: 0.3048 };

export function decode(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const head = String.fromCharCode(...u8.subarray(0, 22));
  if (head.startsWith('AutoCAD Binary DXF')) {
    throw new DxfError('To binarny DXF. Zapisz go w CAD jako „DXF ASCII” i wrzuć ponownie.');
  }
  if (/^AC10\d\d/.test(head)) {
    throw new DxfError('To plik DWG, nie DXF. W CAD wybierz „Zapisz jako… → DXF”.');
  }
  const latin = new TextDecoder('windows-1252').decode(u8);
  const ver = +(latin.match(/\$ACADVER\s+1\s+AC(\d+)/)?.[1] ?? 0);
  const cp = latin.match(/\$DWGCODEPAGE\s+3\s+ANSI_(\d+)/i)?.[1];
  if (ver < 1021) {
    // Stare wersje: strona kodowa z nagłówka; bez niej UTF-8, a potem polska 1250.
    if (cp) {
      try { return new TextDecoder(`windows-${cp}`).decode(u8); } catch { /* nieznana strona */ }
    }
    try { return new TextDecoder('utf-8', { fatal: true }).decode(u8); } catch { return new TextDecoder('windows-1250').decode(u8); }
  }
  return new TextDecoder('utf-8').decode(u8);
}

const unescape = (s) => s.replace(/\\U\+([0-9A-F]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));

function readPairs(text) {
  const lines = text.split(/\r\n|\r|\n/);
  const out = [];
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = parseInt(lines[i], 10);
    if (Number.isNaN(code)) {
      if (lines[i].trim() === '' && i + 2 >= lines.length) break;
      throw new DxfError(`Uszkodzony plik DXF (linia ${i + 1}).`);
    }
    out.push([code, lines[i + 1].trim()]);
  }
  return out;
}

// --- macierz 2D [a,b,c,d,e,f]: x' = a x + c y + e, y' = b x + d y + f; z: skala i przesunięcie
const ID = { m: [1, 0, 0, 1, 0, 0], sz: 1, tz: 0 };
const apply = (t, p) => {
  const [a, b, c, d, e, f] = t.m;
  return [a * p[0] + c * p[1] + e, b * p[0] + d * p[1] + f, (p[2] || 0) * t.sz + t.tz];
};
const mul = (p, q) => {
  const [a, b, c, d, e, f] = p.m, [A, B, C, D, E, F] = q.m;
  return {
    m: [a * A + c * B, b * A + d * B, a * C + c * D, b * C + d * D, a * E + c * F + e, b * E + d * F + f],
    sz: p.sz * q.sz, tz: p.sz * q.tz + p.tz,
  };
};

const STEP = Math.PI / 24; // 7,5° na odcinek łuku

function arcPts(cx, cy, r, a0, a1, z = 0) {
  const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / STEP));
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / n;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a), z];
  });
}

function bulgePts(p, q, bulge) {
  const dx = q[0] - p[0], dy = q[1] - p[1], d = Math.hypot(dx, dy);
  if (!bulge || d < 1e-12) return [q];
  const h = (1 - bulge * bulge) / (4 * bulge);
  const cx = (p[0] + q[0]) / 2 - dy * h, cy = (p[1] + q[1]) / 2 + dx * h;
  const r = Math.hypot(p[0] - cx, p[1] - cy), a0 = Math.atan2(p[1] - cy, p[0] - cx);
  const pts = arcPts(cx, cy, r, a0, a0 + 4 * Math.atan(bulge), p[2]).slice(1);
  pts[pts.length - 1] = q;
  return pts;
}

function bspline(deg, knots, ctrl, weights) {
  const n = ctrl.length;
  if (knots.length < n + deg + 1 || n <= deg) return ctrl;
  const t0 = knots[deg], t1 = knots[n], N = Math.min(400, Math.max(16, (n - deg) * 8)), out = [];
  for (let s = 0; s <= N; s++) {
    const t = t0 + ((t1 - t0) * s) / N;
    let k = deg;
    while (k < n - 1 && t >= knots[k + 1]) k++;
    const d = [];
    for (let j = 0; j <= deg; j++) {
      const i = j + k - deg, w = weights[i] ?? 1;
      d.push([ctrl[i][0] * w, ctrl[i][1] * w, w]);
    }
    for (let r = 1; r <= deg; r++) for (let j = deg; j >= r; j--) {
      const i = j + k - deg, den = knots[i + deg - r + 1] - knots[i], a = den ? (t - knots[i]) / den : 0;
      d[j] = d[j].map((v, x) => (1 - a) * d[j - 1][x] + a * v);
    }
    out.push([d[deg][0] / d[deg][2], d[deg][1] / d[deg][2], 0]);
  }
  return out;
}

function polyPts(verts, closed) {
  if (!verts.length) return [];
  const pts = [verts[0].p];
  const n = closed ? verts.length : verts.length - 1;
  for (let i = 0; i < n; i++) pts.push(...bulgePts(verts[i].p, verts[(i + 1) % verts.length].p, verts[i].b));
  return pts;
}

export function parseDxf(input) {
  const text = typeof input === 'string' ? input : decode(input);
  const pairs = readPairs(text);
  if (!pairs.some(([c, v]) => c === 0 && v === 'SECTION')) throw new DxfError('To nie wygląda na plik DXF.');

  let insunits = 0;
  const layerInfo = new Map(), blocks = new Map(), entities = [];

  // rekordy: ciąg par od kodu 0 do następnego kodu 0
  let section = '', block = null, i = 0;
  const next = () => {
    const type = pairs[i][1], g = [];
    for (i++; i < pairs.length && pairs[i][0] !== 0; i++) g.push(pairs[i]);
    return { type, g };
  };
  while (i < pairs.length && pairs[i][0] !== 0) i++;
  while (i < pairs.length) {
    const r = next();
    const get = (c) => r.g.find((x) => x[0] === c)?.[1];
    if (r.type === 'SECTION') {
      section = get(2);
      if (section === 'HEADER') {
        const k = r.g.findIndex((x) => x[1] === '$INSUNITS');
        if (k >= 0) insunits = +r.g[k + 1]?.[1] || 0;
      }
    } else if (r.type === 'ENDSEC') section = '';
    else if (r.type === 'EOF') break;
    else if (section === 'TABLES' && r.type === 'LAYER') {
      layerInfo.set(unescape(get(2) ?? '0'), { off: +(get(62) ?? 7) < 0 || (+(get(70) ?? 0) & 1) === 1 });
    } else if (section === 'BLOCKS') {
      if (r.type === 'BLOCK') {
        block = { base: [+(get(10) ?? 0), +(get(20) ?? 0), +(get(30) ?? 0)], ents: [] };
        blocks.set(get(2), block);
      } else if (r.type === 'ENDBLK') block = null;
      else block?.ents.push(r);
    } else if (section === 'ENTITIES') entities.push(r);
  }

  const layers = new Map(), skipped = {};
  const layer = (name) => {
    if (!layers.has(name)) layers.set(name, { name, off: layerInfo.get(name)?.off ?? false, paths: [], tris: [] });
    return layers.get(name);
  };
  let budget = 2_000_000;

  function walk(list, t, inherit, depth) {
    for (let k = 0; k < list.length; k++) {
      const { type, g } = list[k];
      const get = (c, d) => { const x = g.find((y) => y[0] === c); return x ? x[1] : d; };
      const num = (c, d = 0) => { const v = parseFloat(get(c)); return Number.isFinite(v) ? v : d; };
      const all = (c) => g.filter((x) => x[0] === c).map((x) => parseFloat(x[1]));
      if (num(67) === 1) continue; // arkusz wydruku
      let name = unescape(get(8, '0'));
      if (name === '0' && inherit) name = inherit;
      const flip = num(230, 1) < 0 ? -1 : 1; // obiekt odbity (oś Z w dół)
      const emit = (pts, closed = false, ocs = true) => {
        if (pts.length < 2) return;
        if ((budget -= pts.length) < 0) throw new DxfError('Rysunek jest za duży. Wyczyść go w CAD poleceniem PURGE albo wyeksportuj sam rzut.');
        layer(name).paths.push({ closed, pts: pts.map((p) => apply(t, ocs && flip < 0 ? [-p[0], p[1], -(p[2] || 0)] : p)) });
      };
      const tri = (...ps) => layer(name).tris.push(...ps.flatMap((p) => apply(t, p)));

      switch (type) {
        case 'LINE':
          emit([[num(10), num(20), num(30)], [num(11), num(21), num(31)]], false, false);
          break;
        case 'ARC': {
          const a0 = (num(50) * Math.PI) / 180;
          let a1 = (num(51) * Math.PI) / 180;
          while (a1 <= a0) a1 += 2 * Math.PI;
          emit(arcPts(num(10), num(20), num(40), a0, a1, num(30)));
          break;
        }
        case 'CIRCLE':
          emit(arcPts(num(10), num(20), num(40), 0, 2 * Math.PI, num(30)).slice(0, -1), true);
          break;
        case 'ELLIPSE': {
          const mx = num(11), my = num(21), q = num(40, 1), a0 = num(41);
          let a1 = num(42, 2 * Math.PI);
          if (a1 <= a0) a1 += 2 * Math.PI;
          const full = Math.abs(a1 - a0 - 2 * Math.PI) < 1e-6;
          const pts = arcPts(0, 0, 1, a0, a1).map(([c, s]) => [num(10) + c * mx - s * q * my * flip, num(20) + c * my + s * q * mx * flip, num(30)]);
          emit(full ? pts.slice(0, -1) : pts, full, false);
          break;
        }
        case 'LWPOLYLINE': {
          const v = [];
          for (const [c, val] of g) {
            if (c === 10) v.push({ p: [parseFloat(val), 0, num(38)], b: 0 });
            else if (c === 20 && v.length) v.at(-1).p[1] = parseFloat(val);
            else if (c === 42 && v.length) v.at(-1).b = parseFloat(val);
          }
          const closed = (num(70) & 1) === 1, pts = polyPts(v, closed);
          emit(closed ? pts.slice(0, -1) : pts, closed);
          break;
        }
        case 'POLYLINE': {
          const flags = num(70), vs = [];
          while (list[k + 1]?.type === 'VERTEX') vs.push(list[++k].g);
          if (list[k + 1]?.type === 'SEQEND') k++;
          const val = (v, c) => parseFloat(v.find((x) => x[0] === c)?.[1] ?? 0) || 0;
          const pt = (v) => [val(v, 10), val(v, 20), val(v, 30)];
          if (flags & 64) { // siatka wielościenna
            const pos = vs.filter((v) => val(v, 70) & 64).map(pt);
            for (const f of vs.filter((v) => (val(v, 70) & 192) === 128)) {
              const id = [71, 72, 73, 74].map((c) => Math.abs(val(f, c))).filter(Boolean).map((n) => pos[n - 1]);
              if (id.length >= 3 && id.every(Boolean)) { tri(id[0], id[1], id[2]); if (id[3]) tri(id[0], id[2], id[3]); }
            }
          } else if (flags & 16) { // siatka M×N
            const M = num(71), N = num(72), p = vs.map(pt), at = (m, n) => p[(m % M) * N + (n % N)];
            for (let m = 0; m < M - (flags & 1 ? 0 : 1); m++) for (let n = 0; n < N - (flags & 32 ? 0 : 1); n++) {
              const q = [at(m, n), at(m + 1, n), at(m + 1, n + 1), at(m, n + 1)];
              if (q.every(Boolean)) { tri(q[0], q[1], q[2]); tri(q[0], q[2], q[3]); }
            }
          } else {
            const closed = (flags & 1) === 1;
            const pts = polyPts(vs.filter((v) => !(val(v, 70) & 16)).map((v) => ({ p: pt(v), b: val(v, 42) })), closed);
            emit(closed ? pts.slice(0, -1) : pts, closed, !(flags & 8));
          }
          break;
        }
        case 'SPLINE': {
          const xs = all(10), ys = all(20), fx = all(11), fy = all(21), closed = (num(70) & 1) === 1;
          const pts = xs.length
            ? bspline(num(71, 3), all(40), xs.map((x, j) => [x, ys[j], 0]), all(41))
            : fx.map((x, j) => [x, fy[j], 0]);
          emit(pts, closed, false);
          break;
        }
        case '3DFACE':
        case 'SOLID':
        case 'TRACE': {
          const p = [0, 1, 2, 3].map((n) => (get(10 + n) === undefined ? null : [num(10 + n), num(20 + n), num(30 + n)]));
          if (type !== '3DFACE') { // wypełnienie 2D: kolejność 1-2-4-3
            const q = [p[0], p[1], p[3], p[2]].filter(Boolean);
            emit(q, true);
          } else if (p[0] && p[1] && p[2]) {
            tri(p[0], p[1], p[2]);
            if (p[3] && p[3].some((v, j) => v !== p[2][j])) tri(p[0], p[2], p[3]);
          }
          break;
        }
        case 'INSERT': {
          const b = blocks.get(get(2));
          if (!b || depth > 12) break;
          const a = (num(50) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
          const sx = num(41, 1), sy = num(42, 1), sz = num(43, 1);
          const cols = Math.min(500, Math.max(1, num(70, 1))), rows = Math.min(500, Math.max(1, num(71, 1)));
          for (let ix = 0; ix < cols; ix++) for (let iy = 0; iy < rows; iy++) {
            const ox = ix * num(44), oy = iy * num(45);
            let loc = { m: [c, s, -s, c, num(10) + ox * c - oy * s, num(20) + ox * s + oy * c], sz: 1, tz: num(30) };
            loc = mul(loc, { m: [sx, 0, 0, sy, -b.base[0] * sx, -b.base[1] * sy], sz, tz: -b.base[2] * sz });
            if (flip < 0) loc = mul({ m: [-1, 0, 0, 1, 0, 0], sz: -1, tz: 0 }, loc);
            walk(b.ents, mul(t, loc), name, depth + 1);
          }
          break;
        }
        case 'ATTRIB': case 'ATTDEF': case 'SEQEND': case 'VERTEX': case 'POINT': case 'VIEWPORT':
        case 'TEXT': case 'MTEXT': case 'DIMENSION': case 'LEADER': case 'MULTILEADER': case 'HATCH':
          break; // opisy, wymiary i kreskowanie nie są bryłą
        default:
          skipped[type] = (skipped[type] ?? 0) + 1;
      }
    }
  }
  walk(entities, ID, null, 0);

  const list = [...layers.values()].filter((l) => l.paths.length || l.tris.length);
  if (!list.length) {
    const s = Object.keys(skipped);
    throw new DxfError(s.length
      ? `W pliku są tylko obiekty, których DXF nie opisuje siatką (${s.join(', ')}). W CAD użyj EXPLODE albo wyeksportuj model do USDZ.`
      : 'W pliku nie ma żadnych linii ani brył.');
  }
  return { layers: list, headerUnit: UNIT[insunits] ?? null, skipped };
}

/** Obwiednia [minX, minY, maxX, maxY] w jednostkach rysunku. */
export function bounds(layers) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  const add = (x, y) => { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); };
  for (const l of layers) {
    for (const p of l.paths) for (const q of p.pts) add(q[0], q[1]);
    for (let k = 0; k < l.tris.length; k += 3) add(l.tris[k], l.tris[k + 1]);
  }
  return b;
}

/** Jednostka z nagłówka, chyba że daje absurdalny rozmiar — wtedy zgadujemy z wymiarów. */
export function guessUnit(headerUnit, size) {
  if (headerUnit) {
    const m = size * UNIT_M[headerUnit];
    if (m > 0.3 && m < 500) return { unit: headerUnit, sure: true };
  }
  return { unit: size > 500 ? 'mm' : size > 60 ? 'cm' : 'm', sure: false };
}
