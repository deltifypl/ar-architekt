// Eksport USDZ przechodzi kontrolę Apple (usdchecker --arkit) i trzyma skalę 1:1.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { USDZExporter } from 'three/addons/exporters/USDZExporter.js';
import { parseDxf, bounds } from '../src/dxf.js';
import { buildModel, guessRoles } from '../src/build3d.js';
import { sampleDxf } from '../src/sample.js';

test('USDZ z przykładowego mieszkania', { skip: !existsSync('/usr/bin/usdchecker') }, async () => {
  const { layers } = parseDxf(sampleDxf()), b = bounds(layers);
  const g = buildModel(layers, { scale: 0.001, mode: 'plan', roles: guessRoles(layers, 'plan').roles, height: 2.6, origin: [b[0], b[1]] });
  const f = join(mkdtempSync(join(tmpdir(), 'ar-')), 'm.usdz');
  writeFileSync(f, new Uint8Array(await new USDZExporter().parseAsync(g, { quickLookCompatible: true })));
  const r = spawnSync('/usr/bin/usdchecker', ['--arkit', f], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const flat = spawnSync('/usr/bin/usdcat', ['--flatten', f], { encoding: 'utf8', maxBuffer: 1e8 }).stdout;
  assert.match(flat, /metersPerUnit = 1\b/);
  assert.match(flat, /upAxis = "Y"/);
  assert.match(flat, /alignment = "horizontal"/);
});
