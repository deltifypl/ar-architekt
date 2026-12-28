import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { corners, fitOpening } from '../src/arfit.js';

let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2;
const shot = (pos, look, truth, noise = 0) => {
  const c = new THREE.PerspectiveCamera(); c.position.set(...pos); c.lookAt(...look); c.updateMatrixWorld(true);
  const view = c.matrixWorldInverse.elements.slice();
  return { view, uv: corners(truth).map((q) => { const v = new THREE.Vector3(...q).applyMatrix4(c.matrixWorldInverse); return [v.x / -v.z + noise * rnd(), v.y / -v.z + noise * rnd()]; }) };
};
const worst = (a, b) => Math.max(...corners(a).map((q, i) => Math.hypot(...q.map((x, k) => x - corners(b)[i][k]))));
const T = (y = 0, yaw = 0.3) => [0.4, y, -2.6, yaw, Math.log(0.92), Math.log(2.1)];

test('jedna klatka: dokładne położenie, wymiary i kierunek, także z boku', () => {
  for (const pos of [[0, 1.5, 0], [1.6, 1.4, -0.4], [-1.5, 1.6, 0.3]]) for (const yaw of [0, 0.3, -0.5]) {
    const t = T(0, yaw), f = fitOpening([shot(pos, [0.4, 1, -2.6], t)]);
    assert.ok(worst(f.p, t) < 1e-4, `${pos} ${yaw}: ${worst(f.p, t)}`);
  }
});
test('źle oceniona podłoga: druga klatka z boku naprawia odległość', () => {
  const t = T(-0.3), a = shot([0, 1.5, 0], [0.4, 1, -2.6], t), b = shot([1.3, 1.5, -0.3], [0.4, 1, -2.6], t);
  const one = fitOpening([a]), two = fitOpening([a, b]);
  assert.ok(one.err < 1e-3, 'w pierwszej klatce drzwi pasują mimo złej odległości');
  assert.ok(worst(one.p, t) > 0.2);
  assert.ok(worst(two.p, t) < 0.02, `${worst(two.p, t)}`);
});
test('niedokładny palec (ok. 2 px): błąd rzędu centymetrów', () => {
  let s1 = 0, s2 = 0; const n = 200;
  for (let i = 0; i < n; i++) {
    const t = T(0, rnd() * 0.5), a = shot([0, 1.5, 0], [0.4, 1, -2.6], t, 0.004), b = shot([1.2, 1.5, -0.2], [0.4, 1, -2.6], t, 0.004);
    s1 += worst(fitOpening([a]).p, t) / n; s2 += worst(fitOpening([a, b]).p, t) / n;
  }
  console.log(`# średni błąd najgorszego rogu: 1 klatka ${(s1 * 100).toFixed(1)} cm, 2 klatki ${(s2 * 100).toFixed(1)} cm`);
  assert.ok(s1 < 0.08 && s2 < 0.05);
});
