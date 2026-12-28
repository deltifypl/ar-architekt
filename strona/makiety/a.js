import * as THREE from 'three';
import { WZORY, W, H, svg } from './drzwi.js';
const cv = document.getElementById('pokoj'), hero = document.getElementById('hero'), rogi = [...document.querySelectorAll('.rog')], calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true });
r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.setPixelRatio(Math.min(devicePixelRatio, 2));
const sc = new THREE.Scene(); sc.background = new THREE.Color('#eaf1f2');
const cam = new THREE.PerspectiveCamera(33, 1, .1, 60);
sc.add(new THREE.HemisphereLight('#ffffff', '#efe6d6', 2.75));
const front = new THREE.DirectionalLight('#fff', .95); front.position.set(-3, 5, 8); sc.add(front);
const sun = new THREE.DirectionalLight('#fff3d8', 5.2); sun.position.set(4.1, 5.4, -5.6); sun.target.position.set(-.4, 0, .9); sc.add(sun, sun.target);
sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 7, bottom: -7, near: .5, far: 22 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .012; sun.shadow.radius = 3;
const mat = (c, o) => new THREE.MeshStandardMaterial({ color: c, roughness: .92, ...o });
const w = W / 1000, h = H / 1000, G = .22;
const sh = new THREE.Shape([[-16, 0], [-w / 2, 0], [-w / 2, h], [w / 2, h], [w / 2, 0], [16, 0], [16, 9], [-16, 9]].map((p) => new THREE.Vector2(...p)));
const wall = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: G, bevelEnabled: false }), mat('#f7b90a')); wall.position.z = -G; wall.castShadow = wall.receiveShadow = true; sc.add(wall);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 30), mat('#9a978f')); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; sc.add(floor);
for (const s of [-1, 1]) { const L = 15.4, b = new THREE.Mesh(new THREE.BoxGeometry(L, .09, .018), mat('#f7f4ec')); b.position.set(s * (w / 2 + .03 + L / 2), .045, .009); b.receiveShadow = true; sc.add(b); }
const steel = mat('#1b1d1e', { roughness: .55, metalness: .25 }), glass = new THREE.MeshStandardMaterial({ color: '#dfeeee', transparent: true, opacity: .2, roughness: .08 });
let door;
function build(name) {
  if (door) sc.remove(door);
  door = new THREE.Group(); const T = .05;
  for (const [x, y, a, b] of WZORY[name]) { const m = new THREE.Mesh(new THREE.BoxGeometry(a / 1000, b / 1000, T), steel); m.position.set((x + a / 2 - W / 2) / 1000, (y + b / 2) / 1000, 0); m.castShadow = m.receiveShadow = true; door.add(m); }
  const g = new THREE.Mesh(new THREE.PlaneGeometry(w - .08, h - .08), glass); g.position.y = h / 2; door.add(g);
  const k = new THREE.Mesh(new THREE.BoxGeometry(.018, .26, .03), mat('#c9ccca', { metalness: .6, roughness: .35 })); k.position.set(w / 2 - .075, 1.05, .05); k.castShadow = true; door.add(k);
  door.position.z = -.07; sc.add(door);
}
const C = [[-w / 2, h], [w / 2, h], [w / 2, 0], [-w / 2, 0]].map(([x, y]) => new THREE.Vector3(x, y, 0));
function draw() {
  const X = hero.clientWidth, Y = hero.clientHeight, tall = X / Y < .85; r.setSize(X, Y, false); cam.aspect = X / Y;
  if (tall) { cam.fov = 40; cam.position.set(-1.1, 1.5, 7.1); cam.lookAt(.02, .92, 0); }
  else { const k = Math.max(1, 1.5 / cam.aspect); cam.fov = 33; cam.position.set(-1.7, 1.45, 5.3 * k); cam.lookAt(-1.12 , 1.22, 0); }
  cam.updateProjectionMatrix(); r.render(sc, cam);
  C.forEach((c, i) => { const p = c.clone().project(cam); rogi[i].style.left = (p.x + 1) / 2 * X + 'px'; rogi[i].style.top = (1 - p.y) / 2 * Y + 'px'; });
}
const btn = document.getElementById('od-nowa'), pow = document.getElementById('pow');
let t = [];
function set(n) { rogi.forEach((b, i) => b.classList.toggle('ok', i < n)); door.visible = n === 4; hero.classList.toggle('stoi', n === 4); btn.textContent = n === 4 ? 'Zdejmij drzwi i zaznacz rogi' : `Zaznacz rogi otworu: ${n} z 4`; draw(); }
const picked = new Set();
rogi.forEach((b, i) => b.onclick = () => { if (door.visible) return; t.forEach(clearTimeout); picked.add(i); rogi.forEach((x, j) => x.classList.toggle('ok', picked.has(j))); btn.textContent = `Zaznacz rogi otworu: ${picked.size} z 4`; if (picked.size === 4) { set(4); pow.textContent = 'Drzwi stoją w otworze.'; } });
btn.onclick = () => { t.forEach(clearTimeout); picked.clear(); set(0); rogi[0].focus(); };
for (const n of Object.keys(WZORY)) { const b = document.createElement('button'); b.innerHTML = svg(n); b.setAttribute('aria-label', n); b.onclick = () => { const v = door.visible; build(n); door.visible = v; mark(n); draw(); }; b.dataset.n = n; document.getElementById('wzory').append(b); }
const mark = (n) => document.querySelectorAll('#wzory button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.n === n));
build('Wzór 1'); mark('Wzór 1');
if (calm || location.hash === '#stoi') set(4); else { set(0); [1, 2, 3, 4].forEach((n) => t.push(setTimeout(() => set(n), 500 + n * 380))); }
new ResizeObserver(draw).observe(hero);
document.querySelectorAll('[data-drzwi]').forEach((e) => e.innerHTML = svg(e.dataset.drzwi, { line: 'linia' in e.dataset }));
