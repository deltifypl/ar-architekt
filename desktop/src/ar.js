// Strona telefonu: drzwi na żywo między dwoma rogami otworu. Śledzenie ruchu: 8th Wall (XR8), rysowanie: three.js.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { doorMatrix, fitOpening, lensCheck, onRays } from './arfit.js';
import { naMm } from './otwor.js';

const $ = (id) => document.getElementById(id), canvas = $('cam'), still = $('still'), stage = $('stage'), pic = $('przod'), lens = $('lens');
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, 0.01, 200);
camera.position.set(0, 1.5, 0);
scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f90, 2.2));
const sun = new THREE.DirectionalLight(0xffffff, 2); sun.position.set(-2, 4, 3); scene.add(sun);
const door = new THREE.Group(); door.visible = false; door.matrixAutoUpdate = false; scene.add(door);

let renderer, width = 1, height = 1, tracking = false, phase = 'live', wantShot = 0, calm = 0, shot = null, views = [], note = '';
const pomiar = location.hash.startsWith('#pomiar'); let otwor = null; // tryb „Zmierz otwór”: zamiast drzwi rysujemy ramkę i podajemy wymiar
let q = [], box = null; // rogi 0–1 na zatrzymanym obrazie: lewy górny, prawy górny, prawy dolny, lewy dolny
const fail = (t) => { $('start').hidden = false; $('go').disabled = false; $('go').textContent = 'Spróbuj ponownie'; $('msg').textContent = t; $('msg').hidden = false; $('ui').hidden = true; };

function ui() {
  const live = phase === 'live', set = door.visible;
  $('still-box').hidden = live;
  $('left').hidden = live && !set; $('left').textContent = live ? 'Od nowa' : 'Wróć';
  $('main').textContent = live ? (set ? 'Popraw' : 'Zatrzymaj obraz') : pomiar ? 'Zmierz' : 'Postaw drzwi';
  $('wynik').hidden = !pomiar || !live || !set;
  $('main').disabled = live && (!tracking || !!wantShot);
  const t = live && wantShot ? 'Trzymaj telefon nieruchomo…' : !live ? 'Przeciągnij cztery kółka na rogi otworu.'
    : !tracking ? 'Porusz powoli telefonem, żeby rozpoznał pokój.'
    : set && pomiar ? (views.length < 2 ? 'Zrób 2 kroki w bok, stuknij Popraw i zaznacz rogi jeszcze raz. Wynik będzie dokładniejszy.' : 'Zmierzone z dwóch miejsc.')
    : set ? note || (views.length < 2 ? 'Zrób 2 kroki w bok. Jeśli drzwi odstają, stuknij Popraw.' : 'Możesz obejść drzwi dookoła.')
    : 'Przejdź powoli krok w bok i z powrotem. Potem pokaż cały otwór i zatrzymaj obraz.';
  if ($('hint').textContent !== t) $('hint').textContent = t;
}

// ---------- zatrzymany obraz
const names = ['lewy górny', 'prawy górny', 'prawy dolny', 'lewy dolny'];
const at = (e) => { const r = stage.getBoundingClientRect(); return [(e.clientX - r.left - box.x) / box.w, (e.clientY - r.top - box.y) / box.h]; };
const handles = names.map((n, i) => {
  const b = document.createElement('button'); b.className = 'h'; b.setAttribute('aria-label', 'Róg ' + n); stage.append(b);
  let off = null;
  b.onpointerdown = (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); const p = at(e); off = [q[i][0] - p[0], q[i][1] - p[1]]; loupe(i); };
  b.onpointermove = (e) => { if (off) { const p = at(e); move(i, p[0] + off[0], p[1] + off[1]); loupe(i); } };
  b.onpointerup = b.onpointercancel = () => { off = null; lens.hidden = true; };
  b.onkeydown = (e) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (d) { e.preventDefault(); move(i, q[i][0] + d[0] / box.w, q[i][1] + d[1] / box.h); } };
  return b;
});
const convex = (p) => p.every((_, i) => { const [a, b, c] = [p[i], p[(i + 1) % 4], p[(i + 2) % 4]]; return ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) * box.w * box.h > 60; });
function move(i, x, y) { const n = q.slice(); n[i] = [Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y))]; if (convex(n)) { q = n; place(); } }
/** Prostokąt w×h → czworokąt, zapis dla CSS matrix3d. */
function warp(w, h, [[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) {
  const a = x1 - x2, b = x3 - x2, c = x0 - x1 + x2 - x3, d = y1 - y2, e = y3 - y2, f = y0 - y1 + y2 - y3, D = a * e - b * d, g = (c * e - b * f) / D, k = (a * f - c * d) / D;
  return [(x1 - x0 + g * x1) / w, (y1 - y0 + g * y1) / w, 0, g / w, (x3 - x0 + k * x3) / h, (y3 - y0 + k * y3) / h, 0, k / h, 0, 0, 1, 0, x0, y0, 0, 1];
}
function place() {
  const p = q.map(([x, y]) => [box.x + x * box.w, box.y + y * box.h]);
  if (pomiar) $('rama').firstChild.setAttribute('points', p.map((c) => c.join()).join(' '));
  else if (pic.naturalWidth) pic.style.transform = `matrix3d(${warp(pic.naturalWidth, pic.naturalHeight, p).map((v) => v.toFixed(10)).join()})`;
  handles.forEach((b, i) => { b.style.left = p[i][0] + 'px'; b.style.top = p[i][1] + 'px'; });
}
function layout() {
  if (phase !== 'still') return;
  const W = stage.clientWidth, H = stage.clientHeight, k = Math.min(W / still.width, H / still.height), w = still.width * k, h = still.height * k;
  box = { x: (W - w) / 2, y: (H - h) / 2, w, h };
  Object.assign(still.style, { left: box.x + 'px', top: box.y + 'px', width: w + 'px', height: h + 'px' });
  place();
}
new ResizeObserver(layout).observe(stage);
function loupe(i) {
  const [x, y] = q[i], c = lens.getContext('2d'), r = still.width / box.w * 20, left = box.x + x * box.w < stage.clientWidth / 2;
  lens.hidden = false; lens.style.left = left ? 'auto' : '8px'; lens.style.right = left ? '8px' : 'auto';
  c.fillStyle = '#14181a'; c.fillRect(0, 0, 280, 280); c.drawImage(still, x * still.width - r, y * still.height - r, 2 * r, 2 * r, 0, 0, 280, 280);
  c.lineWidth = 2;
  for (const [s, o] of [['#000', 1], ['#fff', 0]]) { c.strokeStyle = s; c.beginPath(); c.moveTo(140 + o, 95); c.lineTo(140 + o, 185); c.moveTo(95, 140 + o); c.lineTo(185, 140 + o); c.stroke(); }
}

// tylko liczby (kąty, odległości, błędy), bez obrazu: trafiają do dziennika na Macu, który pokazał kod
const info = {}, num = (x) => +(+x).toFixed(4);
const report = (what, o) => { fetch('diag?' + new URLSearchParams({ d: JSON.stringify({ what, ...info, ...o }) })).catch(() => {}); };
const last = { q: new THREE.Quaternion(), p: new THREE.Vector3() }; let turn = 0, shift = 0;
/** Ruch telefonu między klatkami; obraz zatrzymujemy, gdy ustanie, bo ruch rozmywa rogi i rozjeżdża je z położeniem. */
function motion() {
  turn = last.q.angleTo(camera.quaternion); shift = last.p.distanceTo(camera.position);
  last.q.copy(camera.quaternion); last.p.copy(camera.position);
  calm = turn < 0.003 && shift < 0.004 ? calm + 1 : 0;
}
const v3 = new THREE.Vector3();
/** Klatka z aparatu i położenie telefonu z tej samej chwili; wołane, zanim narysują się drzwi. */
function capture() {
  info.czekal = Math.round(performance.now() - wantShot); info.obrot = num(turn); info.przesuniecie = num(shift); wantShot = 0;
  still.width = canvas.width; still.height = canvas.height; still.getContext('2d').drawImage(canvas, 0, 0);
  shot = { view: camera.matrixWorldInverse.elements.slice(), inv: camera.projectionMatrixInverse.clone() };
  const was = door.visible && door.userData.c.map((c) => { v3.set(...c).applyMatrix4(camera.matrixWorldInverse); if (v3.z > -0.1) return null; v3.applyMatrix4(camera.projectionMatrix); return [(v3.x + 1) / 2, (1 - v3.y) / 2]; });
  phase = 'still'; ui(); box = { w: still.width, h: still.height }; // tymczasowo, dla proporcji
  if (was && was.every((c) => c && c.every((n) => n >= 0 && n <= 1)) && convex(was)) q = was;
  else { const a = still.width / still.height; let h = 0.6, w = (h * width) / height / a; if (w > 0.7) { h *= 0.7 / w; w = 0.7; } q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [0.5 + x * w / 2, 0.5 + y * h / 2]); }
  layout();
}
function put() {
  const uv = q.map(([x, y]) => { v3.set(x * 2 - 1, 1 - y * 2, 0.5).applyMatrix4(shot.inv); return [v3.x / -v3.z, v3.y / -v3.z]; });
  const all = [...views, { view: shot.view, uv }].slice(-4);
  let f = fitOpening(all), used = all;
  if (all.length > 1 && (!f || f.err > 0.05)) { used = all.slice(-1); f = fitOpening(used); } // telefon zgubił orientację: licz od nowa
  if (!f || f.err > 0.15) { $('hint').textContent = 'Te rogi nie tworzą prostokąta. Popraw kółka i spróbuj ponownie.'; return; }
  views = used;
  if (pomiar) { otwor = { szer: Math.exp(f.p[4]) * 1000, wys: Math.exp(f.p[5]) * 1000 }; ramka(otwor.szer / 1000, otwor.wys / 1000); wynik(); }
  const [, , , , lw, lh] = f.p, sx = Math.exp(lw) / width, sy = Math.exp(lh) / height;
  const c = onRays(used.at(-1), f.p), m = doorMatrix(c, f.p, width, height, sx);
  if (!m) return;
  door.userData.c = c; door.matrix.fromArray(m); door.matrixWorldNeedsUpdate = true; door.visible = true;
  const P = camera.projectionMatrix.elements;
  report(pomiar ? 'pomiar' : 'drzwi', { klatek: used.length, odrzucone: all.length - used.length, blad: num(f.err), p: f.p.map(num), kamery: used.map((v) => { const e = new THREE.Matrix4().fromArray(v.view).invert().elements; return [e[12], e[13], e[14]].map(num); }), uv: used.map((v) => v.uv.map((a) => a.map(num))), obiektyw: lensCheck(used), rzut: [P[0], P[5], P[8], P[9]].map(num), ekran: [canvas.clientWidth, canvas.clientHeight, canvas.width, canvas.height] });
  note = Math.abs(sy / sx - 1) > 0.07 ? `Otwór jest ${sy > sx ? 'wyższy' : 'szerszy'}, niż pozwalają proporcje drzwi, więc są rozciągnięte.` : '';
  phase = 'live'; ui();
}
/** Obrys otworu w pokoju zamiast drzwi. */
function ramka(w, h) {
  width = w; height = h; door.children.forEach((m) => m.geometry.dispose()); door.clear(); const g = 0.025, m = new THREE.MeshBasicMaterial({ color: 0x4cbdb0 });
  for (const [x, y, a, b] of [[0, h - g / 2, w, g], [0, g / 2, w, g], [-w / 2 + g / 2, h / 2, g, h], [w / 2 - g / 2, h / 2, g, h]]) { const e = new THREE.Mesh(new THREE.BoxGeometry(a, b, 0.004), m); e.position.set(x, y, 0); e.frustumCulled = false; door.add(e); }
}
/** Wymiar na ekranie; znana szerokość z miarki poprawia też wysokość, bo proporcje są dokładniejsze niż skala. */
function wynik() {
  const wz = naMm($('wzor').value), k = wz ? wz / otwor.szer : 1; otwor.wynik = [otwor.szer * k, otwor.wys * k].map(Math.round);
  $('wym').textContent = otwor.wynik.map((v) => (v / 1000).toFixed(2).replace('.', ',')).join(' × ') + ' m';
  $('wymOpis').textContent = wz ? 'Szerokość z miarki, wysokość wyliczona z proporcji.' : 'Szerokość i wysokość z aparatu. Mogą różnić się o kilka centymetrów.';
  $('wyslij').disabled = false; $('wyslij').textContent = 'Wyślij na Maca';
}
$('wzor').oninput = () => otwor && wynik();
$('wyslij').onclick = async () => {
  const [s, w] = otwor.wynik; $('wyslij').disabled = true; let ok = false;
  try { ok = (await fetch(`pomiar?s=${s}&w=${w}`)).ok; } catch { /* brak połączenia */ }
  $('wyslij').disabled = ok; $('wyslij').textContent = ok ? 'Wysłano na Maca' : 'Nie wysłano. Spróbuj ponownie';
};
if (pomiar) {
  width = 0.9; height = 2.1; document.title = 'Zmierz otwór'; $('tyt').textContent = 'Zmierz otwór'; pic.hidden = true; $('rama').hidden = false; $('pokaz').querySelector('img').style.visibility = 'hidden';
  $('kroki').innerHTML = '<li>Stań 2–3 metry od otworu, tak żeby widać było podłogę.</li><li>Zatrzymaj obraz i zaznacz cztery rogi.</li><li>Zrób dwa kroki w bok i zaznacz je jeszcze raz.</li>';
  $('uwaga').textContent = 'Pomiar aparatem jest orientacyjny. Wymiar do zamówienia zmierz miarką albo dalmierzem.';
}
$('main').onclick = () => { if (phase === 'live') { wantShot = performance.now(); calm = 0; ui(); } else put(); };
$('left').onclick = () => { if (phase === 'live') { views = []; door.visible = false; note = ''; } phase = 'live'; ui(); };

// rozmiar bierzemy z elementu, nie z okna: pasek Safari potrafi je rozjechać i zniekształcić obraz
const size = () => { const r = Math.min(devicePixelRatio, 2), w = Math.round(canvas.clientWidth * r), h = Math.round(canvas.clientHeight * r); if (w && h && (canvas.width !== w || canvas.height !== h)) { canvas.width = w; canvas.height = h; } };
const module = {
  name: 'drzwi',
  onStart: ({ canvas: c, GLctx }) => {
    renderer = new THREE.WebGLRenderer({ canvas: c, context: GLctx, alpha: false, antialias: true });
    renderer.autoClear = false; renderer.setPixelRatio(1); renderer.setSize(c.width, c.height, false);
    XR8.XrController.updateCameraProjectionMatrix({ origin: { x: 0, y: 1.5, z: 0 }, facing: { w: 1, x: 0, y: 0, z: 0 }, cam: { pixelRectWidth: c.width, pixelRectHeight: c.height, nearClipPlane: 0.01, farClipPlane: 200 } });
    $('start').hidden = true; $('ui').hidden = false; ui();
  },
  onUpdate: ({ processCpuResult: { reality } }) => {
    if (!reality) return;
    const { rotation, position, intrinsics, trackingStatus } = reality;
    tracking = trackingStatus === 'NORMAL';
    if (intrinsics) { camera.projectionMatrix.fromArray(intrinsics); camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); }
    if (rotation) camera.quaternion.copy(rotation);
    if (position) camera.position.copy(position);
    camera.updateMatrixWorld(true);
    motion();
    if (phase === 'live') ui();
  },
  onRender: () => {
    if (!renderer) return;
    renderer.resetState(); if (wantShot && (calm >= 6 || performance.now() - wantShot > 2500)) capture(); // na płótnie jest teraz sam obraz z aparatu
    renderer.clearDepth(); renderer.render(scene, camera); renderer.resetState();
  },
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
const model = pomiar ? Promise.resolve() : new GLTFLoader().loadAsync('model.glb').then(({ scene: m }) => {
  const b = new THREE.Box3().setFromObject(m); width = b.max.x - b.min.x; height = b.max.y - b.min.y;
  m.traverse((o) => { o.frustumCulled = false; }); m.position.set(-(b.min.x + b.max.x) / 2, -b.min.y, -b.max.z); door.add(m); // środek dołu, przód na linii otworu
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
      XR8.XrController.configure({ scale: pomiar ? 'absolute' : 'responsive', disableWorldTracking: false, enableLighting: false });
      XR8.addCameraPipelineModules([XR8.GlTextureRenderer.pipelineModule(), XR8.XrController.pipelineModule(), module]);
    }
    XR8.run({ canvas, ...(window.arTest && { allowedDevices: XR8.XrConfig.device().ANY }) });
  } catch (e) { console.error(e); fail(`AR nie uruchomił się: ${e.message}`); }
};
new ResizeObserver(() => { if (renderer) size(); }).observe(canvas);
if (/test$/.test(location.hash)) window.ar = { THREE, scene, camera, door, model, get views() { return views; }, get q() { return q; }, set q(v) { q = v; place(); }, start() { size(); renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true }); renderer.autoClear = false; renderer.setPixelRatio(1); renderer.setSize(canvas.width, canvas.height, false); camera.aspect = canvas.width / canvas.height; camera.updateProjectionMatrix(); $('start').hidden = true; $('ui').hidden = false; }, frame(pos, look, room) { tracking = true; camera.position.set(...pos); camera.lookAt(...look); camera.updateMatrixWorld(true); renderer.setClearColor(0xb9b2a6); renderer.clear(); renderer.render(room, camera); motion(); if (phase === 'live') ui(); module.onRender(); } };
