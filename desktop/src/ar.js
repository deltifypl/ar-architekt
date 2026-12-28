// Strona telefonu: drzwi na żywo między dwoma rogami otworu. Śledzenie ruchu: 8th Wall (XR8), rysowanie: three.js.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { between, floorHit } from './arfit.js';

const $ = (id) => document.getElementById(id), canvas = $('cam');
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, 0.01, 200);
camera.position.set(0, 1.5, 0);
scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f90, 2.2));
const sun = new THREE.DirectionalLight(0xffffff, 2); sun.position.set(-2, 4, 3); scene.add(sun);
const door = new THREE.Group(); door.visible = false; scene.add(door);
const line = new THREE.Mesh(new THREE.BoxGeometry(1, 0.004, 0.02), new THREE.MeshBasicMaterial({ color: 0x4fc4b8 })); line.visible = false; scene.add(line);
const dots = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.RingGeometry(0.025, 0.045, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, depthTest: false })); m.visible = false; scene.add(m); return m; });

let renderer, width = 1, pts = [], tracking = false, done = false, lastOk = 0;
const say = (t) => { if ($('hint').textContent !== t) $('hint').textContent = t; };
const fail = (t) => { $('start').hidden = false; $('go').disabled = false; $('go').textContent = 'Spróbuj ponownie'; $('msg').textContent = t; $('msg').hidden = false; $('ui').hidden = true; };

const ray = new THREE.Raycaster(), v = new THREE.Vector3();
function hit(x, y) { // współrzędne ekranu → podłoga
  ray.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), camera);
  const h = floorHit(ray.ray.origin.toArray(), ray.ray.direction.toArray());
  return h && Math.hypot(h[0] - camera.position.x, h[1] - camera.position.z) < 30 ? h : null;
}
const aim = () => hit(innerWidth / 2, innerHeight / 2);
function toScreen(p) { v.set(p[0], 0, p[1]).project(camera); return v.z < 1 ? [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight] : null; }

function place(a, b) {
  const p = between(a, b, [camera.position.x, camera.position.z], width);
  if (!p) return false;
  door.position.set(p.mid[0], 0, p.mid[1]); door.rotation.y = p.yaw; door.scale.setScalar(p.scale); door.visible = true;
  return true;
}
function update() {
  const h = tracking ? aim() : null;
  if (h) lastOk = performance.now();
  const near = h && pts.length === 1 && Math.hypot(h[0] - pts[0][0], h[1] - pts[0][1]) < 0.15;
  dots.forEach((d, i) => { const p = pts[i]; d.visible = !!p && !done; if (p) d.position.set(p[0], 0.002, p[1]); });
  line.visible = false;
  if (pts.length === 1 && h && !near) { // podgląd: drzwi rosną za krzyżykiem
    place(pts[0], h);
    line.position.set((pts[0][0] + h[0]) / 2, 0.002, (pts[0][1] + h[1]) / 2); line.scale.x = Math.hypot(h[0] - pts[0][0], h[1] - pts[0][1]); line.rotation.y = Math.atan2(-(h[1] - pts[0][1]), h[0] - pts[0][0]); line.visible = true;
  } else if (pts.length === 1) door.visible = false;
  $('add').disabled = !h || !!near;
  $('add').hidden = $('cross').hidden = pts.length === 2;
  $('back').hidden = pts.length === 0; $('ok').hidden = pts.length !== 2;
  $('add').textContent = pts.length ? 'Dodaj prawy róg' : 'Dodaj lewy róg';
  $('ok').textContent = done ? 'Popraw' : 'Gotowe';
  if (!tracking) say('Porusz powoli telefonem, żeby rozpoznał pokój.');
  else if (pts.length === 2) say(done ? 'Możesz obejść drzwi dookoła.' : 'Przeciągnij róg, żeby go poprawić, albo środek, żeby przesunąć drzwi.');
  else if (!h && performance.now() - lastOk > 400) say('Wyceluj niżej, w podłogę.');
  else say(pts.length ? 'Teraz wyceluj w prawy dolny róg otworu.' : 'Wyceluj krzyżykiem w lewy dolny róg otworu, tam gdzie styka się z podłogą.');
}
$('add').onclick = () => { const h = aim(); if (h && pts.length < 2) { pts.push(h); if (pts.length === 2) place(...pts); } };
$('back').onclick = () => { pts = done ? pts : pts.slice(0, -1); done = false; if (!pts.length) door.visible = false; };
$('ok').onclick = () => { done = !done; };

let drag = null;
canvas.onpointerdown = (e) => {
  if (pts.length !== 2 || done || drag) return;
  const h = hit(e.clientX, e.clientY); if (!h) return;
  const near = pts.map((p) => { const s = toScreen(p); return s ? Math.hypot(s[0] - e.clientX, s[1] - e.clientY) : 1e9; });
  const i = near[0] < near[1] ? 0 : 1;
  drag = { id: e.pointerId, i: near[i] < 60 ? i : -1, from: h, pts: pts.map((p) => p.slice()) };
  canvas.setPointerCapture(e.pointerId);
};
canvas.onpointermove = (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const h = hit(e.clientX, e.clientY); if (!h) return;
  const n = drag.pts.map((p, k) => (drag.i === -1 || drag.i === k ? [p[0] + h[0] - drag.from[0], p[1] + h[1] - drag.from[1]] : p));
  if (Math.hypot(n[0][0] - n[1][0], n[0][1] - n[1][1]) > 0.15) { pts = n; place(...pts); }
};
canvas.onpointerup = canvas.onpointercancel = () => { drag = null; };

const size = () => { const r = Math.min(devicePixelRatio, 2); canvas.width = innerWidth * r; canvas.height = innerHeight * r; };
const module = {
  name: 'drzwi',
  onStart: ({ canvas: c, GLctx }) => {
    renderer = new THREE.WebGLRenderer({ canvas: c, context: GLctx, alpha: false, antialias: true });
    renderer.autoClear = false; renderer.setPixelRatio(1); renderer.setSize(c.width, c.height, false);
    XR8.XrController.updateCameraProjectionMatrix({ origin: { x: 0, y: 1.5, z: 0 }, facing: { w: 1, x: 0, y: 0, z: 0 }, cam: { pixelRectWidth: c.width, pixelRectHeight: c.height, nearClipPlane: 0.01, farClipPlane: 200 } });
    $('start').hidden = true; $('ui').hidden = false;
  },
  onUpdate: ({ processCpuResult: { reality } }) => {
    if (!reality) return;
    const { rotation, position, intrinsics, trackingStatus } = reality;
    tracking = trackingStatus === 'NORMAL';
    if (intrinsics) { camera.projectionMatrix.fromArray(intrinsics); camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); }
    if (rotation) camera.quaternion.copy(rotation);
    if (position) camera.position.copy(position);
    camera.updateMatrixWorld(true);
    update();
  },
  onRender: () => { if (!renderer) return; renderer.resetState(); renderer.clearDepth(); renderer.render(scene, camera); renderer.resetState(); },
  onCanvasSizeChange: ({ canvasWidth, canvasHeight }) => renderer?.setSize(canvasWidth, canvasHeight, false),
  onCameraStatusChange: ({ status }) => { if (status === 'failed') { XR8.stop(); fail('Nie ma dostępu do aparatu. Zezwól na aparat w ustawieniach Safari i spróbuj ponownie.'); } },
  onException: (e) => { console.error(e); fail(`AR nie uruchomił się: ${e?.message ?? e}`); },
};

const engine = new Promise((ok, no) => {
  if (window.XR8) return ok();
  addEventListener('xrloaded', () => ok(), { once: true });
  $('xr').addEventListener('error', () => no(new Error('nie wczytał się silnik AR')));
  setTimeout(() => no(new Error('silnik AR nie odpowiada')), 120000);
});
const model = new GLTFLoader().loadAsync('model.glb').then(({ scene: m }) => {
  const b = new THREE.Box3().setFromObject(m); width = b.max.x - b.min.x;
  m.position.set(-(b.min.x + b.max.x) / 2, -b.min.y, -b.max.z); door.add(m); // środek dołu, przód na linii otworu
});
engine.catch(() => {}); model.catch(() => {});
let ready = false;
$('go').onclick = async () => {
  $('go').disabled = true; $('go').textContent = 'Wczytuję AR…'; $('msg').hidden = true;
  try {
    // iPhone pyta o czujniki ruchu tylko bezpośrednio po stuknięciu
    const ask = [window.DeviceMotionEvent, window.DeviceOrientationEvent].filter((E) => E?.requestPermission).map((E) => E.requestPermission());
    if ((await Promise.all(ask)).includes('denied')) throw new Error('potrzebna jest zgoda na czujniki ruchu. Zamknij kartę i zeskanuj kod jeszcze raz.');
    await Promise.all([engine, model]);
    size();
    if (!ready) {
      ready = true;
      await XR8.loadChunk?.('slam');
      XR8.XrController.configure({ scale: 'responsive', disableWorldTracking: false, enableLighting: false });
      XR8.addCameraPipelineModules([XR8.GlTextureRenderer.pipelineModule(), XR8.XrController.pipelineModule(), module]);
    }
    XR8.run({ canvas, ...(window.arTest && { allowedDevices: XR8.XrConfig.device().ANY }) });
  } catch (e) { console.error(e); fail(`AR nie uruchomił się: ${e.message}`); }
};
addEventListener('resize', () => { if (renderer) size(); });
window.ar = { camera, door, model, get pts() { return pts; }, get width() { return width; }, step(p, q) { tracking = true; camera.position.set(...p); camera.lookAt(...q); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); camera.updateMatrixWorld(true); update(); }, demo() { size(); renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); renderer.setClearColor(0xb9b2a6); renderer.setSize(canvas.width, canvas.height, false); $('start').hidden = true; $('ui').hidden = false; }, draw() { renderer.clear(); renderer.render(scene, camera); } };
