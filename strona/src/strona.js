import * as THREE from 'three';
import { DRZWI } from './wzory.js';
import { czytaj, rysunek, Komunikat } from './plik.js';
const $ = (i) => document.getElementById(i), hero = $('hero'), rogi = [...document.querySelectorAll('.rog')], calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const pl = (n) => n.toFixed(2).replace('.', ',');
let r;
try { r = new THREE.WebGLRenderer({ canvas: $('pokoj'), antialias: true, preserveDrawingBuffer: true }); r.localClippingEnabled = true; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; } catch { hero.classList.add('bez3d'); }

// ---------- pokój
const sc = new THREE.Scene(); sc.background = new THREE.Color('#eaf1f2');
const cam = new THREE.PerspectiveCamera(33, 1, .1, 90), G = .22;
sc.add(new THREE.HemisphereLight('#ffffff', '#efe6d6', 2.75));
const front = new THREE.DirectionalLight('#fff', .95); front.position.set(-3, 5, 8); sc.add(front);
const sun = new THREE.DirectionalLight('#fff3d8', 5.2); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -.0004; sun.shadow.normalBias = .012; sun.shadow.radius = 3; sc.add(sun, sun.target);
const mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: .92 }), zolty = mat('#f7b90a'), biel = mat('#f7f4ec');
const floor = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), mat('#9a978f')); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; sc.add(floor);
let pokoj, d, C = [], stoi = false;
const ciecie = new THREE.Plane(new THREE.Vector3(0, -1, 0), 99); // drzwi widać tylko poniżej tej wysokości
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
  const X = hero.clientWidth, Y = hero.clientHeight, P = []; kadr(X, Y, X / Y < .85); d.model.visible = wzrost > 0; ciecie.constant = wzrost < 1 ? wzrost * (d.h + .02) : 99; render(X, Y, Math.min(devicePixelRatio, 2));
  C.forEach((c, i) => { const p = c.clone().project(cam); rogi[i].style.left = (p.x + 1) / 2 * X + 'px'; rogi[i].style.top = (1 - p.y) / 2 * Y + 'px'; P[i] = [(p.x + 1) / 2 * X, (1 - p.y) / 2 * Y]; });
  linie.forEach((l, i) => { const [a, b] = [P[i], P[(i + 1) % 4]]; l.setAttribute('x1', a[0]); l.setAttribute('y1', a[1]); l.setAttribute('x2', b[0]); l.setAttribute('y2', b[1]); });
}
/** Ekrany telefonu i ostatni kadr: te same drzwi, ten sam pokój, inne ujęcie. */
function ujecia() {
  const kopia = (c) => { const s = r.domElement; c.width = s.width; c.height = s.height; c.getContext('2d').drawImage(s, 0, 0); };
  const s = Math.max(d.h / 2.1, d.w / 1.15); ciecie.constant = 99;
  cam.fov = 34; cam.aspect = 300 / 612; cam.position.set(-.5 * s, 1.45 * s, 5.2 * s); cam.lookAt(0, .98 * s, 0);
  document.querySelectorAll('.ekran').forEach((e, n) => {
    d.model.visible = n === 2; render(300, 612, 2); kopia(e.querySelector('canvas'));
    e.querySelectorAll('i').forEach((k, i) => { const p = C[i].clone().project(cam); k.style.left = (p.x + 1) * 50 + '%'; k.style.top = (1 - p.y) * 50 + '%'; });
  });
  const z = $('cien'), X = z.clientWidth, Y = z.clientHeight, t = Math.max(d.h / 2.1, d.w / 1.45, .8), w = X / Y < .85; d.model.visible = true; cam.aspect = X / Y; cam.fov = w ? 46 : 34;
  cam.position.set((w ? -1.6 : -2.2) * t, 2.5 * t, (w ? 6.4 : 5.4) * t); cam.lookAt((w ? -.55 : -1.5) * t, (w ? 2.05 : .28) * t, .7 * t); render(X, Y, Math.min(devicePixelRatio, 1.5)); kopia(z);
}

// ---------- cztery rogi: ramka rysuje się od rogu do rogu, potem drzwi wyrastają od podłogi razem z cieniem
const btn = $('od-nowa'), powiedz = $('pow'), linie = [...document.querySelectorAll('#ramka line')]; let t = [], zazn = new Set(), wzrost = 0, ruch = 0;
function pokaz() {
  rogi.forEach((b, i) => { b.classList.toggle('ok', zazn.has(i)); b.disabled = stoi; });
  linie.forEach((l, i) => l.classList.toggle('jest', zazn.has(i) && zazn.has((i + 1) % 4)));
  btn.textContent = stoi ? 'Zdejmij drzwi i zaznacz rogi' : `Zaznacz rogi otworu: ${zazn.size} z 4`;
}
const stop = () => { t.forEach(clearTimeout); t = []; };
/** Wysuwa drzwi do części wysokości `cel` (0 lub 1). */
function wysun(cel, czas) {
  cancelAnimationFrame(ruch); const od = wzrost, t0 = performance.now(); $('ramka').classList.toggle('znika', cel === 1);
  if (calm || !r) { wzrost = cel; if (r) draw(); return; }
  const krok = (n) => { const x = Math.min(1, Math.max(0, (n - t0) / czas)); wzrost = od + (cel - od) * (x * x * (3 - 2 * x)); draw(); if (x < 1) ruch = requestAnimationFrame(krok); };
  ruch = requestAnimationFrame(krok);
}
function zaznacz(i) {
  zazn.add(i); stoi = zazn.size === 4; pokaz();
  if (stoi) { powiedz.textContent = 'Drzwi stoją w otworze.'; t.push(setTimeout(() => wysun(1, 3200), calm ? 0 : 900)); }
}
function zdejmij(czas) { stop(); zazn = new Set(); stoi = false; pokaz(); wysun(0, czas); }
function sam() { zdejmij(1); [0, 1, 2, 3].forEach((i) => calm ? zaznacz(i) : t.push(setTimeout(() => zaznacz(i), 900 + i * 950))); }
rogi.forEach((b, i) => { b.onclick = () => { if (t.length && !stoi) { stop(); } zaznacz(i); }; });
btn.onclick = () => { zdejmij(1400); rogi[0].focus({ preventScroll: true }); };

// ---------- drzwi: przykładowe albo z pliku gościa
function postaw(n, wlasne) {
  if (d) { sc.remove(d.model); d.model.children.forEach((m) => { m.geometry.dispose(); m.material.dispose(); }); }
  d = n; d.model.position.z = -.07; d.model.children.forEach((m) => { m.castShadow = !m.userData.glass; m.receiveShadow = !m.userData.glass; m.material.clippingPlanes = [ciecie]; m.material.clipShadows = true; }); sc.add(d.model);
  sciana(d.w, d.h); slonce(); $('rys').innerHTML = rysunek(d, true);
  $('nazwa').textContent = `${wlasne ? d.nazwa + ', ' : ''}${pl(d.w)} × ${pl(d.h)} m`;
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

postaw(czytaj('Przykład.dxf', DRZWI)); sam();
if (r) { new ResizeObserver(draw).observe(hero); let k; new ResizeObserver(() => { clearTimeout(k); k = setTimeout(() => { ujecia(); draw(); }, 200); }).observe($('cien')); }

// ---------- płynne przejścia: tło przelewa się między sekcjami, a sceny 3D wchodzą i gasną razem ze scrollem
const BIEL = [255, 255, 255], ZOLTY = [253, 188, 38], sekcje = [['hero', ZOLTY], ['plik', BIEL], ['klient', ZOLTY], ['pytania', BIEL], ['koniec', ZOLTY]].map(([id, k]) => ({ el: $(id), k }));
let klatka = 0;
function tlo() {
  klatka = 0; const V = innerHeight; let k = sekcje[0].k;
  sekcje.slice(1).forEach((s, i) => {
    const x = Math.min(1, Math.max(0, (V * .92 - s.el.getBoundingClientRect().top) / (V * .62))), e = x * x * (3 - 2 * x);
    k = k.map((c, j) => c + (s.k[j] - c) * e);
    if (i === 0) { $('pokoj').style.opacity = 1 - e; $('pokoj').style.setProperty('--m', `${100 - 55 * e}%`); }
    if (i === 3) { const w = Math.max(0, s.el.getBoundingClientRect().top) / V; $('cien').style.opacity = e; $('cien').style.setProperty('--m', `${w < .01 ? 0 : 12 + 60 * w}%`); }
  });
  document.body.style.backgroundColor = `rgb(${k.map(Math.round).join(' ')})`;
}
const odswiez = () => { klatka ||= requestAnimationFrame(tlo); };
addEventListener('scroll', odswiez, { passive: true }); addEventListener('resize', odswiez); tlo();
let jazda = 0;
function jedz(el) {
  cancelAnimationFrame(jazda); const od = scrollY, ile = Math.min(el.getBoundingClientRect().top, document.documentElement.scrollHeight - innerHeight - od), t0 = performance.now(), czas = Math.min(1500, 650 + Math.abs(ile) * .22);
  const krok = (n) => { const x = Math.min(1, (n - t0) / czas); scrollTo(0, od + ile * (x < .5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2)); if (x < 1) jazda = requestAnimationFrame(krok); };
  jazda = requestAnimationFrame(krok);
}
for (const z of ['wheel', 'touchstart', 'keydown']) addEventListener(z, () => cancelAnimationFrame(jazda), { passive: true });
document.querySelectorAll('.pas a').forEach((a) => { a.onclick = (e) => {
  if (calm || e.metaKey || e.ctrlKey || e.shiftKey) return; const el = document.querySelector(a.getAttribute('href'));
  e.preventDefault(); history.pushState(null, '', a.hash); el.tabIndex = -1; el.focus({ preventScroll: true }); jedz(el);
}; });
