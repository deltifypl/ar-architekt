import test from 'node:test';
import assert from 'node:assert/strict';
import { luz, naMm } from '../src/otwor.js';
test('wpisany wymiar: różne zapisy', () => {
  for (const [t, v] of [['982', 982], ['98,2 cm', 982], ['0,982', 982], ['0.982 m', 982], ['2100mm', 2100], ['982.4', 982], [' 1 m ', 1000]]) assert.equal(naMm(t), v, t);
  for (const t of ['', 'abc', '-5', '5', '99999', '1,2,3']) assert.equal(naMm(t), null, t);
});
test('luz i brak miejsca', () => {
  assert.deepEqual(luz({ szer: 900, wys: 2100 }, { szer: 920, wys: 2110 }), { ok: true, tekst: 'Luz: 20 mm na szerokości i 10 mm na wysokości.' });
  assert.deepEqual(luz({ szer: 900, wys: 2100 }, { szer: 888, wys: 2110 }), { ok: false, tekst: 'Nie zmieści się. Brakuje 12 mm na szerokości.' });
  assert.equal(luz({ szer: 900, wys: 2100 }, { szer: null, wys: null }), null);
});
