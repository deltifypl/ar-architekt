// Drzwi loftowe: pola szyb na osobnej warstwie, stal to przestrzeń między nimi.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as THREE from 'three';
import { USDZExporter } from 'three/addons/exporters/USDZExporter.js';
import { parseDxf, bounds } from '../src/dxf.js';
import { buildModel, glaze, guessMode, guessRoles, looksGlazed } from '../src/build3d.js';

const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const door = () => [
  { idx: 0, name: 'OSCIEZNICA', loops: [rect(0, 0, 0.9, 2.1), rect(0.02, 0, 0.88, 2.08)] },
  { idx: 1, name: 'SKRZYDLO', loops: [rect(0.024, 0.005, 0.876, 2.076)] },
  { idx: 2, name: 'SZPROSY', loops: [rect(0.06, 0.04, 0.84, 1), rect(0.06, 1.03, 0.84, 2.04)] },
];
const A = (r) => { const f = (p) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2); return f(r.outer) - r.holes.reduce((s, h) => s + f(h), 0); };
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);

test('rama ze szprosem z jednego kawałka, szyby tylko w polach', () => {
  const g = glaze(door(), 0.25);
  assert.equal(g.glass.length, 2);
  near(g.glass.reduce((s, r) => s + A(r), 0), 0.78 * 0.96 + 0.78 * 1.01);
  assert.equal(g.solid.get(1)[0].holes.length, 2);
  assert.equal(g.solid.get(2), undefined, 'pole szyby nie może być płytą');
  assert.equal(g.outline.size, 0);
});
test('wszystko na jednej warstwie i warstwa „światło”', () => {
  const one = glaze([{ idx: 0, name: '0', loops: door().flatMap((l) => l.loops) }], 0.25);
  assert.equal(one.glass.length, 2);
  const light = glaze([{ idx: 0, name: 'SWIATLO', loops: [rect(0, 0, 0.78, 2.4)] }, { idx: 1, name: 'SZPROSY', loops: [] }], 0.25);
  near(A(light.glass[0]), 0.78 * 2.4);
  assert.equal(light.outline.get(0).length, 1);
});

test('rzut czy widok z przodu', () => {
  const L = (...n) => n.map((name) => ({ name, off: false, tris: [], paths: [{ pts: [] }] }));
  assert.equal(guessMode(L('0'), 2.1), 'front');
  assert.equal(guessMode(L('OSCIEZNICA', 'SKRZYDLO', 'SZPROSY'), 5), 'front', 'duża ścianka loftowa');
  assert.equal(guessMode(L('0', 'MEBLE', 'DRZWI'), 8), 'plan');
  assert.equal(guessMode(L('SCIANY', 'OSCIEZNICE'), 8), 'plan', 'rzut z warstwą ościeżnic');
});

const dir = process.env.DXF_DIR;
test('50 prawdziwych wzorów: stal cienka, szyby osobno, wymiar bez zmian', { skip: !dir }, async () => {
  const files = readdirSync(dir).filter((f) => /\.dxf$/i.test(f));
  for (const f of files) {
    const { layers } = parseDxf(readFileSync(join(dir, f))), b = bounds(layers);
    assert.ok(looksGlazed(layers), f);
    assert.equal(guessMode(layers, 2.1), 'front', f);
    const o = { scale: 0.001, mode: 'front', roles: guessRoles(layers, 'front').roles, height: 0.05, origin: [b[0], b[1]], door: true };
    const m = buildModel(layers, o), panes = layers.find((l) => l.name === 'SZPROSY');
    const by = (n) => m.children.find((c) => c.name === n || c.userData.layer === n);
    assert.ok(by('szyby'), `${f}: brak szyb`);
    assert.ok(by('SKRZYDLO') && by('OSCIEZNICA') && !by('SZPROSY'), `${f}: ${m.children.map((c) => c.userData.layer ?? c.name)}`);
    const s = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3());
    near(s.x, (b[2] - b[0]) / 1000, 1e-3); near(s.y, (b[3] - b[1]) / 1000, 1e-3); near(s.z, 0.05, 1e-6);
    // objętość = pole × grubość: stal i szyby razem nie mogą przekroczyć obrysu, a stali ma być mniejszość
    const vol = (g) => { const p = g.toNonIndexed ? (g.index ? g.toNonIndexed() : g).attributes.position : 0; let v = 0; const a = new THREE.Vector3(), q = new THREE.Vector3(), c = new THREE.Vector3(); for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); q.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); v += a.dot(q.cross(c)) / 6; } return v; };
    const steel = (vol(by('SKRZYDLO').geometry) + vol(by('OSCIEZNICA').geometry)) / 0.05, glass = vol(by('szyby').geometry) / 0.008, full = s.x * s.y;
    assert.ok(steel > 0.03 * full && steel < 0.5 * full, `${f}: stal ${(steel / full).toFixed(2)}`);
    assert.ok(steel + glass > 0.95 * full && steel + glass <= 1.001 * full, `${f}: razem ${((steel + glass) / full).toFixed(3)}`);
    assert.ok(panes);
  }
  if (!existsSync('/usr/bin/usdchecker')) return;
  const { layers } = parseDxf(readFileSync(join(dir, files[0]))), b = bounds(layers);
  {
    const m = buildModel(layers, { scale: 0.001, mode: 'front', roles: guessRoles(layers, 'front').roles, height: 0.05, origin: [b[0], b[1]], door: true });
    const p = join(mkdtempSync(join(tmpdir(), 'ar-')), 'm.usdz');
    writeFileSync(p, new Uint8Array(await new USDZExporter().parseAsync(m, { quickLookCompatible: true })));
    const r = spawnSync('/usr/bin/usdchecker', ['--arkit', p], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const op = [...spawnSync('/usr/bin/usdcat', ['--flatten', p], { encoding: 'utf8', maxBuffer: 1e8 }).stdout.matchAll(/inputs:opacity = ([\d.]+)/g)].map((x) => +x[1]);
    assert.ok(op.some((x) => x < 1) && op.some((x) => x === 1), `przezroczystość w USDZ: ${op}`);
  }
});
