// Wspólne klocki sceny 3D dla makiet.
import * as THREE from 'three';
import { WZORY, W, H } from './drzwi.js';
export { THREE };
export const w = W / 1000, h = H / 1000, calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
export const mat = (c, o) => new THREE.MeshStandardMaterial({ color: c, roughness: .92, ...o });
export function renderer(canvas) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.setPixelRatio(Math.min(devicePixelRatio, 2)); return r;
}
export function sunlight(sc, color, power, from, to) {
  const s = new THREE.DirectionalLight(color, power); s.position.set(...from); s.target.position.set(...to); sc.add(s, s.target);
  s.castShadow = true; s.shadow.mapSize.set(4096, 4096); Object.assign(s.shadow.camera, { left: -8, right: 8, top: 7, bottom: -7, near: .5, far: 24 }); s.shadow.bias = -.0004; s.shadow.normalBias = .012; s.shadow.radius = 3; return s;
}
export function door(name, color = '#1b1d1e') {
  const g = new THREE.Group(), steel = mat(color, { roughness: .55, metalness: .25 });
  for (const [x, y, a, b] of WZORY[name]) { const m = new THREE.Mesh(new THREE.BoxGeometry(a / 1000, b / 1000, .05), steel); m.position.set((x + a / 2 - W / 2) / 1000, (y + b / 2) / 1000, 0); m.castShadow = m.receiveShadow = true; g.add(m); }
  const s = new THREE.Mesh(new THREE.PlaneGeometry(w - .08, h - .08), new THREE.MeshStandardMaterial({ color: '#e6f2f2', transparent: true, opacity: .2, roughness: .08, side: THREE.DoubleSide })); s.position.y = h / 2; g.add(s);
  const k = new THREE.Mesh(new THREE.BoxGeometry(.018, .26, .03), mat('#c9ccca', { metalness: .6, roughness: .35 })); k.position.set(w / 2 - .075, 1.05, .05); k.castShadow = true; g.add(k);
  return g;
}
export function wall(sc, color, G = .22) {
  const sh = new THREE.Shape([[-16, 0], [-w / 2, 0], [-w / 2, h], [w / 2, h], [w / 2, 0], [16, 0], [16, 9], [-16, 9]].map((p) => new THREE.Vector2(...p)));
  const m = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: G, bevelEnabled: false }), mat(color)); m.position.z = -G; m.castShadow = m.receiveShadow = true; sc.add(m);
}
export function floor(sc, color) { const f = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), mat(color)); f.rotation.x = -Math.PI / 2; f.receiveShadow = true; sc.add(f); return f; }
