import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { element, homografia } from './geo.js';
const KOLOR = { okno: '#a9cfe0', drzwi: '#cdbfa6', punkt: '#d8361f' };
export class Bryla {
  constructor(pole) {
    this.r = new THREE.WebGLRenderer({ canvas: pole, antialias: true }); this.pole = pole; this.sc = new THREE.Scene(); this.sc.background = new THREE.Color('#e9ebe8');
    this.cam = new THREE.PerspectiveCamera(40, 1, .05, 100); this.ster = new OrbitControls(this.cam, pole); this.ster.maxPolarAngle = Math.PI * .56; this.ster.addEventListener('change', () => this.rysuj());
    this.sc.add(new THREE.HemisphereLight('#fff', '#d9d4c8', 2.6)); const l = new THREE.DirectionalLight('#fff', 1.2); l.position.set(2, 4, 5); this.sc.add(l);
    new ResizeObserver(() => this.rysuj()).observe(pole);
  }
  rysuj() {
    const w = this.pole.clientWidth, h = this.pole.clientHeight; if (!w || !h) return;
    this.r.setPixelRatio(Math.min(devicePixelRatio, 2)); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.r.render(this.sc, this.cam);
  }
  /** Ściana z otworami; gleb w mm dokłada boki wnęki; foto: { obraz, rogi } naciąga zdjęcie na ścianę. */
  pokaz(P, s, foto, ustaw) {
    if (this.g) { this.sc.remove(this.g); this.g.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); this.tex?.dispose(); this.tex = null; }
    const g = this.g = new THREE.Group(), k = .001, v = (p) => new THREE.Vector2(p[0] * k, p[1] * k), mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: .9, side: THREE.DoubleSide });
    const [G, Q, D, B] = s.rogi, ksz = new THREE.Shape([B, D, Q, G].map(v));
    for (const e of P.elementy) {
      const q = element(e, P.zdjecia, s);
      if (e.typ === 'punkt') { const m = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, .02, 24), mat(KOLOR.punkt)); m.rotation.x = Math.PI / 2; m.position.set(q.x * k, q.y * k, .01); g.add(m); continue; }
      const r = [[q.x, q.y], [q.x + q.w, q.y], [q.x + q.w, q.y + q.h], [q.x, q.y + q.h]].map(([a, b]) => [a, Math.max(b, 2)]);
      ksz.holes.push(new THREE.Path(r.map(v))); const m = new THREE.Mesh(new THREE.PlaneGeometry(q.w * k, q.h * k), mat(KOLOR[e.typ])); m.position.set((q.x + q.w / 2) * k, (q.y + q.h / 2) * k, -.12); g.add(m);
      const p3 = r.map(([a, b]) => new THREE.Vector3(a * k, b * k, 0)); p3.forEach((a, i) => g.add(this.plyta(a, p3[(i + 1) % 4], new THREE.Vector3(0, 0, -.12), mat('#c9c6bd'))));
    }
    let m = mat('#f3f1ea');
    if (foto) {
      const H = homografia(s.rogi.map((p) => [p[0] * k, p[1] * k]), foto.rogi.map(([x, y]) => [x / foto.w, y / foto.h]));
      this.tex = new THREE.Texture(foto.obraz); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.flipY = false; this.tex.needsUpdate = true;
      m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { t: { value: this.tex }, H: { value: new THREE.Matrix3().set(...H) } }, vertexShader: 'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: 'uniform sampler2D t;uniform mat3 H;varying vec2 p;void main(){vec3 q=H*vec3(p,1.);vec2 u=q.xy/q.z;gl_FragColor=(u.x<0.||u.y<0.||u.x>1.||u.y>1.)?vec4(.9,.89,.86,1.):texture2D(t,u);\n#include <colorspace_fragment>\n}' });
    }
    g.add(new THREE.Mesh(new THREE.ShapeGeometry(ksz), m));
    const gl = [P.m.glebL ?? P.m.glebP ?? 0, P.m.glebP ?? P.m.glebL ?? 0].map((x) => x * k), p3 = (p, z = 0) => new THREE.Vector3(p[0] * k, p[1] * k, z);
    if (gl[0]) { g.add(this.czworokat([p3(B), p3(G), p3(G, gl[0]), p3(B, gl[0])], mat('#e4e1d8')), this.czworokat([p3(D), p3(Q), p3(Q, gl[1]), p3(D, gl[1])], mat('#e4e1d8')), this.czworokat([p3(B), p3(D), p3(D, gl[1]), p3(B, gl[0])], mat('#a19e97'))); }
    else g.add(this.czworokat([p3(B), p3(D), p3(D, 1.2), p3(B, 1.2)], mat('#a19e97')));
    this.sc.add(g);
    if (ustaw) { const W = s.d.dol * k, H = s.d.lewa * k, o = Math.max(H * 1.75, W * 1.75 / Math.max(.6, this.pole.clientWidth / this.pole.clientHeight)); this.ster.target.set(W / 2, H * .47, 0); this.cam.position.set(W / 2 + o * .42, H * .62, o); this.ster.update(); }
    this.rysuj();
  }
  czworokat(p, m) { const b = new THREE.BufferGeometry().setFromPoints([p[0], p[1], p[2], p[0], p[2], p[3]]); b.computeVertexNormals(); return new THREE.Mesh(b, m); }
  plyta(a, b, d, m) { return this.czworokat([a, b, b.clone().add(d), a.clone().add(d)], m); }
}
