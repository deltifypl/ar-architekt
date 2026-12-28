import { THREE, w, h, calm, mat, renderer, sunlight, door, floor } from './scena.js';
import { WZORY, W, H } from './drzwi.js';
const hero = document.getElementById('hero'), r = renderer(document.getElementById('pokoj')), sc = new THREE.Scene(), GR = '#00693a';
sc.background = new THREE.Color('#0a8a50'); sc.fog = new THREE.Fog('#0a8a50', 8, 15);
const cam = new THREE.PerspectiveCamera(30, 1, .1, 80);
sc.add(new THREE.HemisphereLight('#ffffff', '#cfeedd', 2.2)); sunlight(sc, '#fff6e2', 3.1, [-4.6, 5.2, 3.4], [.4, 0, -.6]);
floor(sc, GR).material = new THREE.MeshLambertMaterial({ color: GR });
// rysunek z wymiarami leży na podłodze
const c = document.createElement('canvas'), K = .82, ox = 420, oy = 180; c.width = 1500 * K; c.height = 2600 * K;
const tex = new THREE.CanvasTexture(c); tex.anisotropy = 16; tex.colorSpace = THREE.SRGBColorSpace;
function sheet() {
  const g = c.getContext('2d'); g.setTransform(K, 0, 0, K, 0, 0); g.clearRect(0, 0, 1500, 2600); g.translate(ox, oy); g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 9;
  for (const [x, y, a, b] of WZORY['Wzór 1']) g.strokeRect(x, H - y - b, a, b);
  g.lineWidth = 5; const L = (...p) => { g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p[2], p[3]); g.stroke(); };
  L(-20, 0, -210, 0); L(-20, H, -210, H); L(-170, 0, -170, H); L(0, H + 20, 0, H + 200); L(W, H + 20, W, H + 200); L(0, H + 160, W, H + 160);
  g.lineWidth = 12; for (const [x, y] of [[-170, 0], [-170, H], [0, H + 160], [W, H + 160]]) L(x - 26, y + 26, x + 26, y - 26);
  g.font = '600 108px Archivo, sans-serif'; g.textAlign = 'center'; g.fillText('1000', W / 2, H + 130); g.save(); g.translate(-205, H / 2); g.rotate(-Math.PI / 2); g.fillText('2100', 0, 0); g.restore(); tex.needsUpdate = true;
}
const pl = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.6), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })); pl.rotation.x = -Math.PI / 2; pl.position.set(-.5 - ox / 1000 + .75, .004, .0 + (2600 - oy - H) / 1000 - 1.3); sc.add(pl);
const d = door('Wzór 1'); d.children.at(-2).material.opacity = .1; sc.add(d);
const range = document.getElementById('kat'), out = document.getElementById('stopnie');
let a = 0;
function draw() {
  const X = hero.clientWidth, Y = hero.clientHeight, tall = X / Y < .85; r.setSize(X, Y, false); cam.aspect = X / Y;
  if (tall) { cam.fov = 40; cam.position.set(-1.7, 2.7, 6.6); cam.lookAt(-.12, .9, 0); } else { const k = Math.max(1, 1.5 / cam.aspect); cam.fov = 30; cam.position.set(-2.5, 2.35, 5.7 * k); cam.lookAt(-1.12, .86, 0); }
  cam.updateProjectionMatrix();
  d.rotation.x = -(1 - a) * Math.PI / 2; d.position.y = .03 * (1 - a); d.visible = a > .004; range.value = a * 100; out.textContent = a > .995 ? 'Drzwi stoją' : a < .005 ? 'Sam rysunek' : `${Math.round(a * 90)}°`; r.render(sc, cam);
}
let run; range.oninput = () => { cancelAnimationFrame(run); a = range.value / 100; draw(); };
// łapanie drzwi wprost na scenie: w górę podnosi, w dół kładzie
const cv = r.domElement; let from = null;
cv.onpointerdown = (e) => { cancelAnimationFrame(run); from = [e.clientY, a]; cv.setPointerCapture(e.pointerId); };
cv.onpointermove = (e) => { if (from) { a = Math.min(1, Math.max(0, from[1] + (from[0] - e.clientY) / (hero.clientHeight * .5))); draw(); } };
cv.onpointerup = cv.onpointercancel = () => { from = null; };
if (calm) a = 1; else { let t0; const step = (t) => { t0 ??= t; const p = Math.min(1, Math.max(0, (t - t0 - 700) / 1700)); a = 1 - Math.pow(1 - p, 3); draw(); if (p < 1) run = requestAnimationFrame(step); }; run = requestAnimationFrame(step); }
sheet(); document.fonts.load('600 40px Archivo').then(() => { sheet(); draw(); });
new ResizeObserver(draw).observe(hero);
