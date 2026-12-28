import test from 'node:test';
import assert from 'node:assert/strict';
import { between, floorHit } from '../src/arfit.js';
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);
test('celowanie w podłogę', () => {
  assert.deepEqual(floorHit([0, 1.5, 0], [0, -1, -2]).map((x) => +x.toFixed(6)), [0, -3]);
  assert.equal(floorHit([0, 1.5, 0], [0, 0.2, -1]), null);
  assert.equal(floorHit([0, 1.5, 0], [0, -0.01, -1]), null);
});
test('drzwi trafiają w oba rogi i stoją przodem do kamery, w dowolnej kolejności', () => {
  for (const [a, b, cam] of [[[-0.5, -3], [0.5, -3], [0, 0]], [[0.5, -3], [-0.5, -3], [0, 0]], [[1, 1], [2.2, 2.6], [5, 0]], [[-2, 4], [-2, 3], [3, 3]]]) {
    const w = 0.9, p = between(a, b, cam, w), c = Math.cos(p.yaw), s = Math.sin(p.yaw);
    const end = (x) => [p.mid[0] + x * p.scale * c, p.mid[1] - x * p.scale * s]; // obrót Y jak w three.js
    const L = end(-w / 2), R = end(w / 2), d = (u, q) => Math.hypot(u[0] - q[0], u[1] - q[1]);
    near(Math.min(d(L, a) + d(R, b), d(L, b) + d(R, a)), 0);
    assert.ok(s * (cam[0] - p.mid[0]) + c * (cam[1] - p.mid[1]) > 0, 'przód do kamery');
  }
  assert.equal(between([1, 1], [1, 1], [0, 0], 0.9), null);
});
