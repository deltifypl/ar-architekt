import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Role warstw: wall = ściany (auto), solid = pełna bryła, lines = linie na podłodze, hide = ukryta
export const ROLES = { wall: 'Ściany', solid: 'Pełna bryła', lines: 'Linie płaskie', hide: 'Ukryj' };

const HIDE = /wymiar|dim|text|tekst|opis|osie|\bos\b|axis|grid|hatch|kreskow|ramka|tabel|defpoints|viewport|title/i;
const WALL = /wall|scian|ścian|mur|słup|slup|column|konstr|struct/i;

export function guessRoles(layers, mode) {
  const roles = {};
  for (const l of layers) {
    const n = l.name;
    if (l.off) roles[n] = 'hide';
    else if (mode === 'front') roles[n] = /wymiar|\bdim|text|tekst|opis|defpoints/i.test(n) ? 'hide' : 'wall';
    else roles[n] = WALL.test(n) ? 'wall' : HIDE.test(n) ? 'hide' : 'lines';
  }
  let guessed = null;
  if (mode === 'plan' && !Object.values(roles).includes('wall')) {
    const len = (l) => l.paths.reduce((s, p) => s + p.pts.slice(1).reduce((a, q, i) => a + Math.hypot(q[0] - p.pts[i][0], q[1] - p.pts[i][1]), 0), 0);
    const c = layers.filter((l) => roles[l.name] === 'lines' && l.paths.length).sort((a, b) => len(b) - len(a))[0];
    if (c) { roles[c.name] = 'wall'; guessed = c.name; }
  }
  return { roles, guessed };
}

const area = (p) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
const perim = (p) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + Math.hypot(b[0] - a[0], b[1] - a[1]); }, 0);
function inside([x, y], poly) {
  let r = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) r = !r;
  }
  return r;
}

/** Łączy odcinki w zamknięte pętle; to, czego nie da się zamknąć, zwraca jako luźne odcinki. (metry) */
export function chain(paths, tol = 0.002) {
  const nodes = [], grid = new Map();
  const node = (p) => {
    const gx = Math.floor(p[0] / tol), gy = Math.floor(p[1] / tol);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      for (const id of grid.get(`${gx + a},${gy + b}`) ?? []) {
        if (Math.hypot(nodes[id].p[0] - p[0], nodes[id].p[1] - p[1]) <= tol) return id;
      }
    }
    const id = nodes.push({ p, e: [] }) - 1, key = `${gx},${gy}`;
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push(id);
    return id;
  };
  const loops = [], edges = [], seen = new Set();
  for (const { pts, closed } of paths) {
    if (closed && pts.length >= 3) { loops.push(pts); continue; }
    for (let i = 0; i + 1 < pts.length + (closed ? 1 : 0); i++) {
      const a = node(pts[i]), b = node(pts[(i + 1) % pts.length]);
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      if (a === b || seen.has(key)) continue;
      seen.add(key);
      const id = edges.push({ a, b, used: false }) - 1;
      nodes[a].e.push(id); nodes[b].e.push(id);
    }
  }
  const loose = [];
  edges.forEach((start) => {
    if (start.used) return;
    // cała składowa; pętla tylko wtedy, gdy każdy węzeł ma dokładnie dwie krawędzie
    const comp = [], stack = [start];
    start.used = true;
    let ring = true;
    while (stack.length) {
      const e = stack.pop();
      comp.push(e);
      for (const n of [e.a, e.b]) {
        if (nodes[n].e.length !== 2) ring = false;
        for (const id of nodes[n].e) if (!edges[id].used) { edges[id].used = true; stack.push(edges[id]); }
      }
    }
    if (ring && comp.length >= 3) {
      const pts = [];
      let e = start, n = start.a;
      do {
        pts.push(nodes[n].p);
        n = e.a === n ? e.b : e.a;
        const [x, y] = nodes[n].e;
        e = edges[x] === e ? edges[y] : edges[x];
      } while (e !== start);
      loops.push(pts);
    } else for (const c of comp) loose.push([nodes[c.a].p, nodes[c.b].p]);
  });
  return { loops, loose };
}

/** Drzewo zagnieżdżenia pętli, od największej; powtórzone pętle są odrzucane. loops: [{ p, ...dane }] */
function nest(loops) {
  const L = loops.map((l) => ({ ...l, a: Math.abs(area(l.p)) })).filter((l) => l.a > 1e-6).sort((x, y) => y.a - x.a);
  const uniq = L.filter((l, i) => !L.slice(0, i).some((k) => Math.abs(k.a - l.a) < 1e-6 && Math.hypot(k.p[0][0] - l.p[0][0], k.p[0][1] - l.p[0][1]) < 1e-3));
  uniq.forEach((l, i) => {
    // punkt tuż wewnątrz pętli: odporny na wspólne krawędzie
    const [a, b] = l.p, s = Math.sign(area(l.p)) || 1, d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const q = [(a[0] + b[0]) / 2 - (s * (b[1] - a[1]) / d) * 1e-4, (a[1] + b[1]) / 2 + (s * (b[0] - a[0]) / d) * 1e-4];
    const parents = uniq.slice(0, i).filter((k) => inside(q, k.p));
    l.depth = parents.length;
    l.parent = parents.at(-1);
    l.holes = [];
  });
  return uniq;
}

/** Obrys zewnętrzny + otwory (parzystość zagnieżdżenia). */
export function regions(loops) {
  const uniq = nest(loops.map((p) => ({ p })));
  const out = uniq.filter((l) => l.depth % 2 === 0);
  uniq.filter((l) => l.depth % 2 === 1).forEach((l) => l.parent.holes.push(l));
  return out.map((l) => region(l, l.holes));
}
function region(l, holes) {
  const A = l.a - holes.reduce((s, h) => s + h.a, 0);
  const P = perim(l.p) + holes.reduce((s, h) => s + perim(h.p), 0);
  return { outer: l.p, holes: holes.map((h) => h.p), thickness: (2 * A) / P };
}

export const COLORS = {
  neutral: { label: 'Neutralny' },
  black: { label: 'Czarna stal', color: 0x1d1e20, roughness: 0.5, metalness: 0.35 },
  graphite: { label: 'Antracyt', color: 0x42474c, roughness: 0.5, metalness: 0.3 },
  white: { label: 'Biały', color: 0xf1f1ee, roughness: 0.55, metalness: 0 },
  oak: { label: 'Dąb', color: 0xb58a5c, roughness: 0.7, metalness: 0 },
};
export const GLASS = {
  none: { label: 'Bez szyb' },
  clear: { label: 'Przezroczyste', color: 0xdcebea, opacity: 0.18, roughness: 0.05 },
  milk: { label: 'Mleczne', color: 0xf4f7f6, opacity: 0.8, roughness: 0.9 },
  smoke: { label: 'Przydymione', color: 0x2c3033, opacity: 0.55, roughness: 0.05 },
};
const GLASS_T = 0.008;
const GLASS_LAYER = /szyb|szk[lł]|glass|[sś]wiat[lł]o/i;
const DOOR = /szpros|skrzyd|o[sś]cie[zż]|szyb|szk[lł]|glass|[sś]wiat[lł]o|drzwi|door|loft/i;
/** Czy rysunek wygląda na przeszklone drzwi lub ściankę (nazwy warstw albo pliku). */
export const looksGlazed = (layers, name = '') => DOOR.test(name) || layers.some((l) => !l.off && DOOR.test(l.name));

/**
 * Widok z przodu z szybami. Pętle wszystkich warstw tworzą jedno drzewo: ościeżnica → wnęka → skrzydło → pole szyby.
 * Co drugi poziom to konstrukcja, a pomiędzy jest szyba albo pusta wnęka (gdy prawie całą zajmuje skrzydło).
 * items: [{ idx, role, name, loops, loose }] → { solid: Map(idx → [region]), outline: Map(idx → [pętla]), glass: [region] }
 */
export function glaze(items, maxT) {
  const solid = new Map(), outline = new Map(), glass = [];
  const put = (m, k, v) => m.set(k, [...(m.get(k) ?? []), v]);
  const lights = items.filter((i) => i.role !== 'solid' && GLASS_LAYER.test(i.name));
  if (lights.length) { // warstwa „światło/szyby” wprost mówi, gdzie jest szkło; reszta to listwy na szybie
    for (const i of lights) for (const r of regions(i.loops)) { glass.push(r); for (const p of [r.outer, ...r.holes]) put(outline, i.idx, p); }
    for (const i of items) if (!lights.includes(i)) for (const r of regions(i.loops)) {
      if (i.role === 'solid' || r.thickness <= maxT) put(solid, i.idx, r); else for (const p of [r.outer, ...r.holes]) put(outline, i.idx, p);
    }
    return { solid, outline, glass };
  }
  const all = nest(items.flatMap((i) => i.loops.map((p) => ({ p, idx: i.idx, role: i.role }))));
  for (const l of all) if (l.parent) l.parent.holes.push(l);
  for (const l of all) {
    const r = region(l, l.holes);
    if (l.depth % 2 === 0) {
      if (l.role === 'solid' || r.thickness <= maxT) put(solid, l.idx, r);
      else { put(outline, l.idx, l.p); glass.push(r); }
    } else if (l.role === 'solid') put(solid, l.idx, r); // pole wypełnione na życzenie
    else if (l.holes.reduce((s, h) => s + h.a, 0) < l.a / 2) glass.push(r);
  }
  return { solid, outline, glass };
}

function bar([x0, y0], [x1, y1], w, h) {
  const len = Math.hypot(x1 - x0, y1 - y0);
  if (len < 1e-4) return null;
  const g = new THREE.BoxGeometry(len + w * 0.98, w, h);
  g.translate(0, 0, h / 2);
  g.rotateZ(Math.atan2(y1 - y0, x1 - x0));
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, 0);
  return g.toNonIndexed();
}

function extrude(r, h) {
  const v = (p) => p.map((q) => new THREE.Vector2(q[0], q[1]));
  const s = new THREE.Shape(v(r.outer));
  s.holes = r.holes.map((p) => new THREE.Path(v(p)));
  return new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false });
}

/**
 * opts: { scale (jednostka → m), mode: 'plan'|'front', roles, height, origin:[x,y] (jednostki rysunku), color?, glass? }
 * Wynik: grupa w metrach, Y w górę, podstawa na y = 0, środek w x/z = 0.
 */
export function buildModel(layers, opts) {
  const { scale, mode, roles, height } = opts;
  const group = new THREE.Group();
  group.name = 'Projekt';
  const maxT = mode === 'front' ? 0.25 : 0.8; // grubsza „ściana” to raczej obrys pomieszczenia
  const lineW = mode === 'front' ? 0.02 : 0.01;
  const [ox, oy] = opts.origin;
  const toM = (l) => l.paths.map((p) => ({ closed: p.closed, pts: p.pts.map((q) => [(q[0] - ox) * scale, (q[1] - oy) * scale]) }));
  const pane = mode === 'front' && GLASS[opts.glass]?.color !== undefined ? GLASS[opts.glass] : null;
  const paint = mode === 'front' && COLORS[opts.color]?.color !== undefined ? COLORS[opts.color] : null;
  const glazed = pane && glaze(layers.flatMap((l, idx) => {
    const role = roles[l.name];
    return role === 'wall' || role === 'solid' ? [{ idx, role, name: l.name, ...chain(toM(l)) }] : [];
  }), maxT);

  layers.forEach((l, idx) => {
    const role = roles[l.name];
    if (!role || role === 'hide') return;
    const paths = toM(l);
    const geos = [];
    const h = role === 'lines' ? 0.004 : height;
    if (role === 'lines') {
      for (const p of paths) {
        const n = p.pts.length;
        for (let i = 0; i < n - (p.closed ? 0 : 1); i++) geos.push(bar(p.pts[i], p.pts[(i + 1) % n], 0.012, h));
      }
    } else {
      const { loops, loose } = chain(paths);
      if (glazed) {
        for (const r of glazed.solid.get(idx) ?? []) geos.push(extrude(r, h));
        for (const p of glazed.outline.get(idx) ?? []) p.forEach((a, i) => geos.push(bar(a, p[(i + 1) % p.length], lineW, h)));
      } else for (const r of regions(loops)) {
        if (role === 'solid' || r.thickness <= maxT) geos.push(extrude(r, h));
        else for (const p of [r.outer, ...r.holes]) p.forEach((a, i) => geos.push(bar(a, p[(i + 1) % p.length], lineW, h)));
      }
      for (const [a, b] of loose) geos.push(bar(a, b, lineW, h));
    }
    const ok = geos.filter(Boolean);
    if (l.tris.length) { // gotowe bryły 3D z pliku
      const pos = new Float32Array(l.tris.length);
      for (let k = 0; k < pos.length; k += 3) {
        pos[k] = (l.tris[k] - ox) * scale; pos[k + 1] = (l.tris[k + 1] - oy) * scale; pos[k + 2] = l.tris[k + 2] * scale;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
      g.computeVertexNormals();
      ok.push(g);
    }
    if (!ok.length) return;
    const geo = mergeGeometries(ok, false);
    // Rzut kładziemy na podłodze (Z rysunku w górę); widok z przodu już stoi (Y w górę).
    if (mode === 'plan') geo.rotateX(-Math.PI / 2);
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      color: role === 'lines' ? 0x2f4858 : paint?.color ?? layerColor(idx, role), roughness: paint?.roughness ?? 0.85, metalness: paint?.metalness ?? 0,
      side: l.tris.length ? THREE.DoubleSide : THREE.FrontSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = `warstwa_${idx}`;
    mesh.userData.layer = l.name;
    group.add(mesh);
  });

  if (glazed?.glass.length) {
    const t = Math.min(GLASS_T, height / 2);
    const geo = mergeGeometries(glazed.glass.map((r) => extrude(r, t).translate(0, 0, (height - t) / 2)), false);
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: pane.color, roughness: pane.roughness, metalness: 0, transparent: true, opacity: pane.opacity }));
    mesh.name = 'szyby';
    mesh.userData.glass = true;
    group.add(mesh);
  }

  if (group.children.length) {
    const b = new THREE.Box3().setFromObject(group), c = b.getCenter(new THREE.Vector3());
    for (const m of group.children) m.geometry.translate(-c.x, -b.min.y, -c.z);
  }
  return group;
}

const PALETTE = [0xe9e4da, 0xc9b79c, 0x9fb0b8, 0xb9c4a9, 0xd0a58a, 0xa9a3b8];
export const layerColor = (i, role) => PALETTE[role === 'wall' || role === 'solid' ? i % PALETTE.length : 0];

export const triangles = (group) => group.children.reduce((s, m) => s + (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3, 0);
