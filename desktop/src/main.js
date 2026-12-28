import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { USDZExporter } from 'three/addons/exporters/USDZExporter.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { parseDxf, bounds, guessUnit, UNIT_M } from './dxf.js';
import { buildModel, guessMode, guessRoles, looksGlazed, triangles, HEIGHT } from './build3d.js';
import { sampleDxf } from './sample.js';
import { luz, naMm } from './otwor.js';

const $ = (id) => document.getElementById(id);
const pl = (v, d = 2) => v.toFixed(d).replace('.', ',');
const native = window.webkit?.messageHandlers?.save;
const S = { doc: null, name: '', mode: 'plan', unit: 'mm', sure: true, roles: {}, guessed: null, door: false, view: '3d', model: null, cam: null, measure: null };

let toastT;
function toast(msg) { $('toast').textContent = msg; $('toast').hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { $('toast').hidden = true; }, 7000); }

// ---------- plik
function load(name, data) {
  let doc;
  try { doc = parseDxf(data); } catch (e) {
    console.error(e);
    toast(e.constructor.name === 'DxfError' || /[ąęłśżźćń]/i.test(e.message) ? e.message : 'Nie udało się odczytać tego pliku DXF.');
    return;
  }
  const vis = doc.layers.filter((l) => !l.off), b = bounds(vis.length ? vis : doc.layers), w = b[2] - b[0], h = b[3] - b[1];
  const g = guessUnit(doc.headerUnit, Math.max(w, h));
  const big = Math.max(w, h) * UNIT_M[g.unit];
  Object.assign(S, { doc, name: name.replace(/\.dxf$/i, ''), unit: g.unit, sure: g.sure });
  $('szer').value = $('wys').value = ''; cel('szer');
  S.door = looksGlazed(doc.layers, S.name);
  setMode(guessMode(doc.layers, big), true);
  $('empty').hidden = $('steps').hidden = true; $('panel').hidden = $('save').hidden = false; $('qr').hidden = !native; $('bar').hidden = false;
  setView('3d'); fit();
}
async function openFile(f) {
  if (!f) return;
  if (!/\.dxf$/i.test(f.name)) { toast(/\.dwg$/i.test(f.name) ? 'To plik DWG. W CAD wybierz „Zapisz jako… → DXF”.' : 'Wybierz plik z rozszerzeniem .dxf.'); return; }
  load(f.name, new Uint8Array(await f.arrayBuffer()));
}
window.openDxfBase64 = (name, b64) => load(name, Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));

function setMode(mode, fresh) {
  S.mode = mode;
  const { roles, guessed } = guessRoles(S.doc.layers, mode);
  S.roles = roles; S.guessed = guessed;
  refresh();
  if (!fresh) fit();
}

function refresh() {
  if (S.model) { scene.remove(S.model); S.model.children.forEach((m) => { m.geometry.dispose(); m.material.dispose(); }); }
  const shown = S.doc.layers.filter((l) => S.roles[l.name] !== 'hide');
  const b = bounds(shown.length ? shown : S.doc.layers);
  S.model = buildModel(S.doc.layers, { scale: UNIT_M[S.unit], mode: S.mode, roles: S.roles, height: HEIGHT[S.mode], door: S.door, origin: [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2] });
  S.model.traverse((o) => { o.castShadow = o.receiveShadow = !o.userData.glass; });
  scene.add(S.model);
  const has = S.model.children.length > 0;
  const s = has ? new THREE.Box3().setFromObject(S.model).getSize(new THREE.Vector3()) : new THREE.Vector3();
  const tri = triangles(S.model);
  const dw = (b[2] - b[0]) * UNIT_M[S.unit], dh = (b[3] - b[1]) * UNIT_M[S.unit]; // wymiar z rysunku, bez grubości linii

  S.rys = has && { szer: dw * 1000, wys: dh * 1000 }; $('otwor').hidden = S.mode !== 'front' || !has; porownaj();
  $('name').textContent = `${S.name}.dxf`;
  $('dims').textContent = !has ? 'Brak widocznych warstw' : `${pl(dw)} × ${pl(dh)} m`;
  $('dimsHint').textContent = S.mode === 'plan' ? 'Długość i szerokość. Porównaj z projektem przed zapisem.' : 'Szerokość i wysokość. Porównaj z projektem przed zapisem.';
  $('unit').value = S.unit; $('unitRow').hidden = S.sure; // pytamy tylko, gdy plik nie podaje jednostki
  for (const x of $('mode').children) x.setAttribute('aria-pressed', x.dataset.v === S.mode);

  const notes = [], big = Math.max(s.x, s.y, s.z);
  if (!S.sure) notes.push('Plik nie podaje wiarygodnej jednostki, więc została odgadnięta z rozmiaru. Sprawdź wymiary.');
  else if (has && (big > 100 || big < 0.3)) notes.push('Ten rozmiar wygląda na błędną jednostkę.');
  if (S.guessed && S.roles[S.guessed] === 'wall') notes.push(`Żadna warstwa nie nazywa się jak ściany. Podniesiona została „${S.guessed}”.`);
  const sk = Object.entries(S.doc.skipped);
  if (sk.length) notes.push(`Pominięte obiekty: ${sk.map(([k, n]) => `${k} (${n})`).join(', ')}.`);
  if (tri > 500000) notes.push(`Model ma ${Math.round(tri / 1000)} tys. trójkątów i może się zacinać na telefonie.`);
  $('note').hidden = !notes.length; $('note').textContent = notes.join(' ');

  for (const id of ['usdz', 'glb', 'airdrop', 'qr']) $(id).disabled = !has;
  draw();
}

// ---------- 3D
const renderer = new THREE.WebGLRenderer({ canvas: $('c3d'), antialias: true, alpha: true });
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, 1, 0.01, 2000);
const orbit = new OrbitControls(camera, renderer.domElement);
orbit.maxPolarAngle = Math.PI / 2 - 0.01; orbit.addEventListener('change', draw);
scene.add(new THREE.HemisphereLight(0xffffff, 0x9aa5a5, 2));
const sun = new THREE.DirectionalLight(0xffffff, 2.4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);
const grid = new THREE.GridHelper(1, 1); grid.material.transparent = true; scene.add(grid);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.18 })); ground.receiveShadow = true; scene.add(ground);

function fit() {
  S.cam = null;
  if (S.model?.children.length) {
    const b = new THREE.Box3().setFromObject(S.model), r = b.getSize(new THREE.Vector3()).length() / 2, c = b.getCenter(new THREE.Vector3());
    const dist = (r / Math.sin((camera.fov * Math.PI) / 360)) * Math.max(1, 1 / camera.aspect) * 1.12;
    const dir = (S.mode === 'plan' ? new THREE.Vector3(0.45, 1, 0.75) : new THREE.Vector3(0.5, 0.25, 1)).normalize();
    orbit.target.copy(c); camera.position.copy(c).addScaledVector(dir, dist);
    camera.near = dist / 200; camera.far = dist * 20; camera.updateProjectionMatrix();
    sun.target.position.copy(c); sun.position.copy(c).add(new THREE.Vector3(-r, r * 2, r * 0.8));
    Object.assign(sun.shadow.camera, { left: -r * 1.2, right: r * 1.2, top: r * 1.2, bottom: -r * 1.2, near: 0.01, far: r * 5 }); sun.shadow.camera.updateProjectionMatrix();
    const n = Math.max(4, Math.min(200, Math.ceil(r) * 4));
    grid.geometry.dispose(); grid.geometry = new THREE.GridHelper(n, n, 0x8fa0a3, 0xb6c0c1).geometry; grid.material.opacity = 0.35; grid.position.y = -0.003;
    ground.scale.set(n, 1, n); ground.position.y = -0.002;
    orbit.update();
  }
  draw();
}

// ---------- 2D
const c2 = $('c2d'), ctx = c2.getContext('2d');
function cam2d() {
  if (S.cam) return S.cam;
  const v = S.doc.layers.filter((l) => S.roles[l.name] !== 'hide'), b = bounds(v.length ? v : S.doc.layers), W = c2.clientWidth, H = c2.clientHeight;
  const k = Math.min((W - 80) / (b[2] - b[0] || 1), (H - 140) / (b[3] - b[1] || 1));
  return (S.cam = { k, x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2 });
}
const toScreen = ([x, y]) => { const c = cam2d(); return [c2.clientWidth / 2 + (x - c.x) * c.k, c2.clientHeight / 2 - (y - c.y) * c.k]; };
const toWorld = (sx, sy) => { const c = cam2d(); return [c.x + (sx - c2.clientWidth / 2) / c.k, c.y - (sy - c2.clientHeight / 2) / c.k]; };
function draw2d() {
  const r = devicePixelRatio, css = getComputedStyle(document.documentElement);
  c2.width = c2.clientWidth * r; c2.height = c2.clientHeight * r; ctx.setTransform(r, 0, 0, r, 0, 0);
  for (const l of S.doc.layers) {
    const role = S.roles[l.name];
    if (role === 'hide') continue;
    ctx.strokeStyle = css.getPropertyValue(role === 'lines' ? '--flat' : '--wall'); ctx.lineWidth = role === 'lines' ? 1 : 1.8;
    ctx.beginPath();
    for (const p of l.paths) { p.pts.forEach((q, i) => ctx[i ? 'lineTo' : 'moveTo'](...toScreen(q))); if (p.closed) ctx.closePath(); }
    for (let i = 0; i < l.tris.length; i += 9) { for (let j = 0; j < 3; j++) ctx[j ? 'lineTo' : 'moveTo'](...toScreen([l.tris[i + j * 3], l.tris[i + j * 3 + 1]])); ctx.closePath(); }
    ctx.stroke();
  }
  const m = S.measure;
  if (m?.a) {
    const a = toScreen(m.a), b = toScreen(m.b ?? m.a);
    ctx.strokeStyle = ctx.fillStyle = css.getPropertyValue('--acc'); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke();
    for (const p of [a, b]) { ctx.beginPath(); ctx.arc(...p, 4, 0, 7); ctx.fill(); }
  }
}
function snap(sx, sy) { // przyciąganie do najbliższego końca linii
  let best = toWorld(sx, sy), d = 12;
  for (const l of S.doc.layers) if (S.roles[l.name] !== 'hide') for (const p of l.paths) for (const q of p.pts) {
    const s = toScreen(q), e = Math.hypot(s[0] - sx, s[1] - sy);
    if (e < d) { d = e; best = q; }
  }
  return best;
}
let drag = null;
c2.onpointerdown = (e) => { c2.setPointerCapture(e.pointerId); drag = { x: e.offsetX, y: e.offsetY, moved: false }; };
c2.onpointermove = (e) => {
  if (drag) {
    const dx = e.offsetX - drag.x, dy = e.offsetY - drag.y;
    if (drag.moved || Math.hypot(dx, dy) > 4) { const c = cam2d(); c.x -= dx / c.k; c.y += dy / c.k; Object.assign(drag, { x: e.offsetX, y: e.offsetY, moved: true }); draw(); }
  } else if (S.measure?.a && !S.measure.done) { S.measure.b = snap(e.offsetX, e.offsetY); showLen(); draw(); }
};
c2.onpointerup = (e) => {
  const click = drag && !drag.moved; drag = null;
  if (!click || !S.measure) return;
  const p = snap(e.offsetX, e.offsetY);
  if (!S.measure.a || S.measure.done) S.measure = { a: p }; else Object.assign(S.measure, { b: p, done: true });
  showLen(); draw();
};
c2.addEventListener('wheel', (e) => { e.preventDefault(); const c = cam2d(), w = toWorld(e.offsetX, e.offsetY); c.k *= Math.exp(-e.deltaY * 0.002); const n = toWorld(e.offsetX, e.offsetY); c.x += w[0] - n[0]; c.y += w[1] - n[1]; draw(); }, { passive: false });
function showLen() {
  const m = S.measure; $('len').hidden = !m; $('measure').setAttribute('aria-pressed', !!m);
  if (m) $('len').textContent = m.b ? `${pl(Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1]) * UNIT_M[S.unit], 3)} m` : m.a ? 'Kliknij drugi punkt' : 'Kliknij pierwszy punkt';
}

function setView(v) {
  S.view = v; $('c2d').hidden = v !== '2d'; $('c3d').hidden = v !== '3d';
  for (const x of $('view').children) x.setAttribute('aria-pressed', x.dataset.v === v);
  if (v === '3d') { S.measure = null; showLen(); }
  resize();
}
let queued = false;
function draw() {
  if (queued || !S.doc) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; if (S.view === '2d') draw2d(); else renderer.render(scene, camera); });
}
function resize() {
  const m = document.querySelector('main'), w = m.clientWidth, h = m.clientHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix(); draw();
}
new ResizeObserver(resize).observe(document.querySelector('main'));
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', draw);

// ---------- eksport
export async function exportBytes(kind) {
  const root = new THREE.Group(); root.name = 'Projekt';
  for (const m of S.model.children) { const c = new THREE.Mesh(m.geometry, m.material); c.name = m.name; root.add(c); } // bez userData
  root.updateMatrixWorld(true);
  return kind === 'usdz' ? new USDZExporter().parseAsync(root, { quickLookCompatible: true }) : new GLTFExporter().parseAsync(root, { binary: true });
}
window.exportBytes = exportBytes;
async function save(kind, action = 'save') {
  const btn = $(action === 'airdrop' ? 'airdrop' : kind); btn.disabled = true;
  try {
    const u8 = new Uint8Array(await exportBytes(kind)), name = `${S.name}.${kind}`;
    if (native) {
      let bin = ''; for (let i = 0; i < u8.length; i += 32768) bin += String.fromCharCode(...u8.subarray(i, i + 32768));
      native.postMessage({ name, action, data: btoa(bin) });
    } else {
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([u8])); a.download = name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    }
  } catch (e) { console.error(e); toast('Nie udało się przygotować pliku.'); }
  btn.disabled = false;
}

// ---------- kod QR (tylko aplikacja na Maca: ona udostępnia model w Wi-Fi)
const b64 = (buf) => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
function poster() {
  const size = renderer.getSize(new THREE.Vector2()), ratio = renderer.getPixelRatio(), asp = camera.aspect, pos = camera.position.clone(), tgt = orbit.target.clone(), zoom = [camera.near, camera.far];
  renderer.setPixelRatio(1); renderer.setSize(900, 900, false); camera.aspect = 1; camera.updateProjectionMatrix(); fit();
  grid.visible = false; renderer.render(scene, camera);
  const png = $('c3d').toDataURL('image/png').split(',')[1];
  grid.visible = true; renderer.setPixelRatio(ratio); renderer.setSize(size.x, size.y, false);
  camera.aspect = asp; camera.position.copy(pos); orbit.target.copy(tgt); [camera.near, camera.far] = zoom; camera.updateProjectionMatrix(); orbit.update(); draw();
  return png;
}
/** Drzwi dokładnie od przodu, bez tła: telefon wpasowuje ten obraz w otwór na zdjęciu. */
function frontPng() {
  const b = new THREE.Box3().setFromObject(S.model), s = b.getSize(new THREE.Vector3()), k = 1600 / Math.max(s.x, s.y);
  const cam = new THREE.OrthographicCamera(b.min.x, b.max.x, b.max.y, b.min.y, 0.1, s.z + 2); cam.position.z = b.max.z + 1;
  const size = renderer.getSize(new THREE.Vector2()), ratio = renderer.getPixelRatio();
  renderer.setPixelRatio(1); renderer.setSize(Math.max(1, Math.round(s.x * k)), Math.max(1, Math.round(s.y * k)), false);
  grid.visible = ground.visible = false; renderer.render(scene, cam);
  const png = $('c3d').toDataURL('image/png').split(',')[1];
  grid.visible = ground.visible = true; renderer.setPixelRatio(ratio); renderer.setSize(size.x, size.y, false); draw();
  return png;
}
async function shareQR() {
  $('qrWait').hidden = false; $('qrOk').hidden = true; $('qrUrl').textContent = ''; $('qrCopy').disabled = true; $('qrCopy').textContent = 'Kopiuj link';
  if (!$('qrBox').open) $('qrBox').showModal();
  try {
    const cam = S.cam, usdz = await exportBytes('usdz'), glb = await exportBytes('glb'), png = poster();
    S.cam = cam;
    native.postMessage({ action: 'share', name: S.name, dims: $('dims').textContent, usdz: b64(usdz), glb: b64(glb), poster: png, ...(S.mode === 'front' && { front: frontPng() }) });
  } catch (e) { console.error(e); window.onShared({ error: 'Nie udało się przygotować modelu.' }); }
}
window.shareQR = shareQR;
window.onShared = (r) => {
  if (r.error || !r.qr) { $('qrBox').close(); toast(r.error || 'Nie udało się utworzyć kodu QR.'); return; }
  $('qrImg').src = `data:image/png;base64,${r.qr}`; $('qrName').textContent = `${S.name}, ${$('dims').textContent}`; $('qrUrl').textContent = r.url;
  $('qrInfo').textContent = r.url.startsWith('https:')
    ? 'Możesz też wysłać link. Działa wszędzie, dopóki nie zakończysz aplikacji, i otworzy go każdy, kto go dostanie.'
    : 'Publiczny adres jest chwilowo niedostępny, więc telefon musi być w tym samym Wi-Fi, a przycisk „Ustaw w otworze” jest ukryty. Spróbuj ponownie później albo przez inne łącze, np. hotspot z telefonu.';
  $('qrInfo').classList.toggle('warn', !r.url.startsWith('https:'));
  $('qrWait').hidden = true; $('qrOk').hidden = false; $('qrCopy').disabled = false;
};

// ---------- otwór u klienta: wpisany, z dalmierza (Bluetooth) albo z telefonu
let pole = 'szer', dal = 'wylaczony';
const PODPOWIEDZ = 'Zmierz w kilku miejscach i wpisz najmniejszy wymiar.';
function cel(id) { pole = id; for (const k of ['szer', 'wys']) $(k).classList.toggle('cel', dal === 'gotowy' && k === id); }
function porownaj() {
  const o = {}; for (const k of ['szer', 'wys']) { const t = $(k).value.trim(); o[k] = t ? naMm(t) : null; $(k).setAttribute('aria-invalid', !!t && o[k] == null); }
  const w = S.rys && luz(S.rys, o); $('luz').hidden = !w; if (w) { $('luz').textContent = w.tekst; $('luz').classList.toggle('zle', !w.ok); }
}
for (const k of ['szer', 'wys']) {
  $(k).oninput = porownaj; $(k).onfocus = () => cel(k);
  $(k).onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); $(k === 'szer' ? 'wys' : 'szer').focus(); } }; // dalmierz udający klawiaturę kończy wpis Enterem
  $(k).onchange = () => { const v = naMm($(k).value); if (v != null) $(k).value = v; porownaj(); };
}
window.onPomiar = ({ mm }) => {
  if ($('otwor').hidden) { toast(`Dalmierz: ${mm} mm. Otwórz rysunek w widoku z przodu, żeby wpisać wymiar.`); return; }
  $(pole).value = mm; porownaj(); const byl = pole; cel(pole === 'szer' ? 'wys' : 'szer');
  if (document.activeElement === $(byl)) $(pole).focus();
};
window.onPomiarAR = ({ name, szer, wys }) => {
  if (name !== S.name || $('otwor').hidden) { toast(`Pomiar z telefonu dla „${name}”: ${szer} × ${wys} mm.`); return; }
  $('szer').value = szer; $('wys').value = wys; porownaj(); toast('Wpisano pomiar z telefonu. Przed zamówieniem sprawdź go miarką albo dalmierzem.');
};
window.onDalmierz = ({ stan, nazwa, tekst }) => {
  dal = stan; const praca = stan === 'szukam' || stan === 'lacze';
  $('dal').textContent = stan === 'gotowy' ? 'Rozłącz dalmierz' : praca ? 'Przerwij' : 'Połącz dalmierz';
  $('dalStan').textContent = stan === 'szukam' ? 'Szukam dalmierza. Włącz w nim Bluetooth.' : stan === 'lacze' ? `Łączę: ${nazwa}. Jeśli zgasł, włącz go.`
    : stan === 'gotowy' ? `${nazwa} połączony. Pomiar trafi do zaznaczonego pola.` : stan === 'blad' ? tekst : PODPOWIEDZ;
  cel(pole);
};
$('dal').hidden = !native;
$('dal').onclick = () => native.postMessage({ action: 'dalmierz', wlacz: dal === 'wylaczony' || dal === 'blad' });

// ---------- zdarzenia
$('qrCopy').onclick = () => { // strona z pliku nie ma navigator.clipboard
  const r = document.createRange(), s = getSelection(); r.selectNodeContents($('qrUrl')); s.removeAllRanges(); s.addRange(r);
  const ok = document.execCommand('copy'); s.removeAllRanges();
  $('qrCopy').textContent = ok ? 'Skopiowano' : 'Nie udało się skopiować';
};
$('lic').onclick = () => $('licBox').showModal(); $('licClose').onclick = () => $('licBox').close();
$('qr').onclick = shareQR; $('qrClose').onclick = () => $('qrBox').close();
if (!native) $('usdz').classList.add('main');
$('open').onclick = $('open2').onclick = () => $('file').click();
$('file').onchange = (e) => { openFile(e.target.files[0]); e.target.value = ''; };
$('sample').onclick = () => load('Przykładowe mieszkanie.dxf', sampleDxf());
$('mode').onclick = (e) => { const v = e.target.dataset.v; if (v && v !== S.mode) setMode(v); };
$('view').onclick = (e) => { if (e.target.dataset.v) setView(e.target.dataset.v); };
$('unit').onchange = (e) => { S.unit = e.target.value; refresh(); fit(); showLen(); };
$('fit').onclick = fit;
$('measure').onclick = () => { const on = !S.measure; if (on) setView('2d'); S.measure = on ? {} : null; showLen(); draw(); };
$('usdz').onclick = () => save('usdz'); $('glb').onclick = () => save('glb'); $('airdrop').onclick = () => save('usdz', 'airdrop');
$('airdrop').hidden = !native;
let depth = 0;
addEventListener('dragenter', (e) => { e.preventDefault(); depth++; document.body.classList.add('drag'); });
addEventListener('dragleave', () => { if (--depth <= 0) { depth = 0; document.body.classList.remove('drag'); } });
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => { e.preventDefault(); depth = 0; document.body.classList.remove('drag'); openFile(e.dataTransfer.files[0]); });
native?.postMessage({ action: 'ready' });
