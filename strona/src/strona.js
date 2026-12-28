import * as THREE from 'three';
import { WZORY } from './wzory.js';
import { czytaj, rysunek, Komunikat } from './plik.js';
const $ = (i) => document.getElementById(i), hero = $('hero'), rogi = [...document.querySelectorAll('.rog')], calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const pl = (n) => n.toFixed(2).replace('.', ',');
let r;
try { r = new THREE.WebGLRenderer({ canvas: $('pokoj'), antialias: true, preserveDrawingBuffer: true }); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; } catch { hero.classList.add('bez3d'); }

// ---------- pokój
const sc = new THREE.Scene(); sc.background = new THREE.Color('#eaf1f2');
const cam = new THREE.PerspectiveCamera(33, 1, .1, 90), G = .22;
sc.add(new THREE.HemisphereLight('#ffffff', '#efe6d6', 2.75));
const front = new THREE.DirectionalLight('#fff', .95); front.position.set(-3, 5, 8); sc.add(front);
const sun = new THREE.DirectionalLight('#fff3d8', 5.2); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -.0004; sun.shadow.normalBias = .012; sun.shadow.radius = 3; sc.add(sun, sun.target);
const mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: .92 }), zolty = mat('#f7b90a'), biel = mat('#f7f4ec');
const floor = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), mat('#9a978f')); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; sc.add(floor);
let pokoj, d, C = [], stoi = false;
function sciana(w, h) {
  if (pokoj) { sc.remove(pokoj); pokoj.children.forEach((m) => m.geometry.dispose()); }
  pokoj = new THREE.Group(); const E = 24;
  const sh = new THREE.Shape([[-E, 0], [-w / 2, 0], [-w / 2, h], [w / 2, h], [w / 2, 0], [E, 0], [E, 16], [-E, 16]].map((p) => new THREE.Vector2(...p)));
  const m = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: G, bevelEnabled: false }), zolty); m.position.z = -G; m.castShadow = m.receiveShadow = true; pokoj.add(m);
  for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(E - w / 2 - .03, .09, .018), biel); b.position.set(s * (w / 2 + .03 + (E - w / 2 - .03) / 2), .045, .009); b.receiveShadow = true; pokoj.add(b); }
  sc.add(pokoj); C = [[-w / 2, h], [w / 2, h], [w / 2, 0], [-w / 2, 0]].map(([x, y]) => new THREE.Vector3(x, y, 0));
}
/** Kadr rośnie razem z drzwiami, więc każda szerokość mieści się obok tekstu. */
function kadr(X, Y, tall) {
  const s = Math.max(d.h / 2.1, d.w / (tall ? 1.05 : 1.45), .8), k = Math.max(1, 1.5 / (X / Y)); cam.aspect = X / Y;
  if (tall) { cam.fov = 40; cam.position.set(-1.1 * s, 1.5 * s, 7.1 * s); cam.lookAt(.02 * s, .92 * s, 0); } else { cam.fov = 33; cam.position.set(-1.7 * s, 1.45 * s, 5.3 * k * s); cam.lookAt((-1.12 + .34 * Math.min(1, Math.max(0, (d.w / s - 1) / .45))) * s, 1.22 * s, 0); }
}
function slonce() {
  const s = Math.max(d.h / 2.1, d.w / 1.45, .8), q = 8 * s; sun.position.set(4.1 * s, 5.4 * s, -5.6 * s); sun.target.position.set(-.4 * s, 0, .9 * s);
  Object.assign(sun.shadow.camera, { left: -q, right: q, top: q, bottom: -q, near: .5, far: 24 * s }); sun.shadow.camera.updateProjectionMatrix();
}
function render(X, Y, dpr) { r.setPixelRatio(dpr); r.setSize(X, Y, false); cam.updateProjectionMatrix(); r.render(sc, cam); }
function draw() {
  const X = hero.clientWidth, Y = hero.clientHeight; kadr(X, Y, X / Y < .85); d.model.visible = stoi; render(X, Y, Math.min(devicePixelRatio, 2));
  C.forEach((c, i) => { const p = c.clone().project(cam); rogi[i].style.left = (p.x + 1) / 2 * X + 'px'; rogi[i].style.top = (1 - p.y) / 2 * Y + 'px'; });
}
/** Ekrany telefonu i ostatni kadr: te same drzwi, ten sam pokój, inne ujęcie. */
function ujecia() {
  const kopia = (c) => { const s = r.domElement; c.width = s.width; c.height = s.height; c.getContext('2d').drawImage(s, 0, 0); };
  const s = Math.max(d.h / 2.1, d.w / 1.15);
  cam.fov = 34; cam.aspect = 300 / 612; cam.position.set(-.5 * s, 1.45 * s, 5.2 * s); cam.lookAt(0, .98 * s, 0);
  document.querySelectorAll('.ekran').forEach((e, n) => {
    d.model.visible = n === 2; render(300, 612, 2); kopia(e.querySelector('canvas'));
    e.querySelectorAll('i').forEach((k, i) => { const p = C[i].clone().project(cam); k.style.left = (p.x + 1) * 50 + '%'; k.style.top = (1 - p.y) * 50 + '%'; });
  });
  const z = $('cien'), X = z.clientWidth, Y = z.clientHeight, t = Math.max(d.h / 2.1, d.w / 1.45, .8), w = X / Y < .85; d.model.visible = true; cam.aspect = X / Y; cam.fov = w ? 46 : 34;
  cam.position.set((w ? -1.6 : -2.2) * t, 2.5 * t, (w ? 6.4 : 5.4) * t); cam.lookAt((w ? -.55 : -1.5) * t, (w ? 2.05 : .28) * t, .7 * t); render(X, Y, Math.min(devicePixelRatio, 1.5)); kopia(z);
}

// ---------- cztery rogi
const btn = $('od-nowa'), powiedz = $('pow'); let t = [], zazn = new Set();
function stan(n) { zazn = new Set([0, 1, 2, 3].slice(0, n)); stoi = n === 4; pokaz(); }
function pokaz() {
  rogi.forEach((b, i) => { b.classList.toggle('ok', zazn.has(i)); b.disabled = stoi; });
  btn.textContent = stoi ? 'Zdejmij drzwi i zaznacz rogi' : `Zaznacz rogi otworu: ${zazn.size} z 4`; if (r) draw();
}
const stop = () => { t.forEach(clearTimeout); t = []; };
function sam() { stop(); if (calm) return stan(4); stan(0); [1, 2, 3, 4].forEach((n) => t.push(setTimeout(() => stan(n), 450 + n * 330))); }
rogi.forEach((b, i) => b.onclick = () => { stop(); zazn.add(i); stoi = zazn.size === 4; pokaz(); if (stoi) powiedz.textContent = 'Drzwi stoją w otworze.'; });
btn.onclick = () => { stop(); stan(0); rogi[0].focus({ preventScroll: true }); };

// ---------- drzwi: przykładowe albo z pliku gościa
function postaw(n, wlasne) {
  if (d) { sc.remove(d.model); d.model.children.forEach((m) => { m.geometry.dispose(); m.material.dispose(); }); }
  d = n; d.model.position.z = -.07; d.model.children.forEach((m) => { m.castShadow = !m.userData.glass; m.receiveShadow = !m.userData.glass; }); sc.add(d.model);
  sciana(d.w, d.h); slonce(); $('rys').innerHTML = rysunek(d, true);
  $('nazwa').textContent = `${wlasne ? d.nazwa + ', ' : ''}${pl(d.w)} × ${pl(d.h)} m`;
  document.querySelectorAll('#wzory button').forEach((b) => b.setAttribute('aria-pressed', !wlasne && b.dataset.n === d.nazwa));
  if (r) ujecia();
}
const blad = $('blad');
async function wczytaj(f) {
  if (!f) return; blad.hidden = true;
  try {
    if (f.size > 25e6) throw new Komunikat('Plik ma ponad 25 MB. Zapisz w nim same drzwi, bez reszty projektu.');
    const n = czytaj(f.name, new Uint8Array(await f.arrayBuffer()));
    postaw(n, true); scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' }); sam();
    powiedz.textContent = `Wczytano ${n.nazwa}, ${pl(n.w)} na ${pl(n.h)} metra.`;
    if (!n.pewna) { blad.textContent = 'Plik nie podaje jednostki, więc odgadliśmy ją z rozmiaru. Sprawdź wymiar.'; blad.hidden = false; }
    document.querySelectorAll('.wgraj span').forEach((e) => { e.textContent = 'Wgraj inny rysunek'; });
  } catch (e) { if (!(e instanceof Komunikat)) console.error(e); blad.textContent = e instanceof Komunikat ? e.message : 'Nie udało się postawić tych drzwi. Spróbuj z innym plikiem.'; blad.hidden = false; scrollTo({ top: 0 }); }
}
document.querySelectorAll('.wgraj input').forEach((i) => { i.onchange = () => { wczytaj(i.files[0]); i.value = ''; }; });
let gl = 0; const drag = (v) => document.body.classList.toggle('upusc', v), plik = (e) => e.dataTransfer?.types.includes('Files');
addEventListener('dragenter', (e) => { if (plik(e)) { e.preventDefault(); gl++; drag(true); } });
addEventListener('dragover', (e) => { if (plik(e)) e.preventDefault(); });
addEventListener('dragleave', (e) => { if (plik(e) && --gl <= 0) { gl = 0; drag(false); } });
addEventListener('drop', (e) => { if (plik(e)) { e.preventDefault(); gl = 0; drag(false); wczytaj(e.dataTransfer.files[0]); } });

const przyklad = (w) => czytaj(w.nazwa + '.dxf', w.tekst);
for (const w of WZORY) {
  const b = document.createElement('button'), n = przyklad(w); b.dataset.n = w.nazwa; b.setAttribute('aria-label', w.nazwa); b.innerHTML = rysunek(n); $('wzory').append(b);
  b.onclick = () => { stop(); blad.hidden = true; postaw(przyklad(w)); stan(4); };
}
postaw(przyklad(WZORY[0])); r ? sam() : stan(4);
if (r) { new ResizeObserver(draw).observe(hero); let k; new ResizeObserver(() => { clearTimeout(k); k = setTimeout(() => { ujecia(); draw(); }, 200); }).observe($('cien')); }
