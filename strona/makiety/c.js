import { THREE, w, h, mat, renderer, sunlight, door, wall, floor } from './scena.js';
const hero = document.getElementById('hero'), base = document.getElementById('pokoj'), lens = document.getElementById('przez'), tel = document.getElementById('tel');
const r = renderer(document.createElement('canvas')), sc = new THREE.Scene(); sc.background = new THREE.Color('#dfe9ee');
const cam = new THREE.PerspectiveCamera(33, 1, .1, 60);
sc.add(new THREE.HemisphereLight('#ffffff', '#f0dcd2', 2.5)); const f = new THREE.DirectionalLight('#fff', .8); f.position.set(-3, 5, 8); sc.add(f);
sunlight(sc, '#fff0d6', 4.6, [3.6, 5.4, -5.6], [-.3, 0, .9]); wall(sc, '#c23a22', .3); floor(sc, '#c9b8a6');
const d = door('Wzór 2', '#17191a'); d.position.z = -.08; sc.add(d);
const C = [[-w / 2, h], [w / 2, h], [w / 2, 0], [-w / 2, 0]].map(([x, y]) => new THREE.Vector3(x, y, 0));
let X, Y, pos, moved = false, mid;
function shot(on, X, Y) { d.visible = on; r.setSize(X, Y, false); cam.aspect = X / Y; cam.updateProjectionMatrix(); r.render(sc, cam); return r.domElement; }
const paint = (c, src) => { c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0); };
function place(x, y) {
  const a = tel.offsetWidth, b = tel.offsetHeight; pos = [Math.min(X - a / 2, Math.max(a / 2, x)), Math.min(Y - b * .42, Math.max(b * .42, y))];
  tel.style.transform = `translate(${pos[0] - a / 2}px,${pos[1] - b / 2}px)`; const m = 9;
  lens.style.clipPath = `inset(${pos[1] - b / 2 + m}px ${X - pos[0] - a / 2 + m}px ${Y - pos[1] - b / 2 + m}px ${pos[0] - a / 2 + m}px round 32px)`;
}
function draw() {
  X = hero.clientWidth; Y = hero.clientHeight; const tall = X / Y < .85;
  if (tall) { cam.fov = 40; cam.position.set(-.9, 1.5, 7.3); cam.lookAt(0, 1.17, 0); } else { cam.fov = 33; cam.position.set(-1.5, 1.45, 5.6 * Math.max(1, 1.5 / (X / Y))); cam.lookAt(-1.05, 1.18, 0); }
  paint(base, shot(false, X, Y)); paint(lens, shot(true, X, Y));
  const p = C.map((c) => c.clone().project(cam)).map((q) => [(q.x + 1) / 2 * X, (1 - q.y) / 2 * Y]);
  document.querySelectorAll('#rogi i').forEach((e, i) => { e.style.left = p[i][0] + 'px'; e.style.top = p[i][1] + 'px'; });
  const dh = p[3][1] - p[0][1]; tel.style.height = dh * 1.22 + 'px'; mid = [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[3][1]) / 2];
  moved ? place(...pos) : place(mid[0] + dh * .2, mid[1] - dh * .035);
}
let off = null;
tel.onpointerdown = (e) => { off = [pos[0] - e.clientX, pos[1] - e.clientY]; moved = true; tel.setPointerCapture(e.pointerId); };
tel.onpointermove = (e) => { if (off) place(e.clientX + off[0], e.clientY + off[1]); };
tel.onpointerup = tel.onpointercancel = () => { off = null; };
tel.onkeydown = (e) => { const k = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }[e.key]; if (k) { e.preventDefault(); moved = true; place(pos[0] + k[0], pos[1] + k[1]); } };
draw(); new ResizeObserver(draw).observe(hero);
// trzy ekrany telefonu z tej samej sceny
const ek = document.querySelectorAll('.ekran canvas'), old = [cam.position.clone(), cam.quaternion.clone(), cam.fov];
cam.fov = 34; cam.position.set(-.5, 1.45, 4.9); cam.lookAt(0, 1.02, 0); ek.forEach((c, i) => paint(c, shot(i === 2, 300, 612)));
const q = C.map((c) => c.clone().project(cam)); document.querySelectorAll('.ekran').forEach((e, n) => { if (n < 2) q.forEach((p, i) => { const b = document.createElement('i'); b.style.left = (p.x + 1) * 50 + (n ? 0 : [9, -8, -11, 7][i]) + '%'; b.style.top = (1 - p.y) * 50 + (n ? 0 : [7, 5, -9, -6][i]) + '%'; e.append(b); }); });
cam.position.copy(old[0]); cam.quaternion.copy(old[1]); cam.fov = old[2];
