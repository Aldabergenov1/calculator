// A mistake in the code of a figure is told in its row and does not stop the rest.
import test from 'node:test';
import assert from 'node:assert/strict';
import { blame, explain } from '../engine/faults.js';
import { setLang } from '../engine/i18n.js';

test('the reader sees words, not the insides of a program', () => {
  assert.equal(explain(new Error('Окно не помещается')), 'Окно не помещается');
  assert.equal(explain(new TypeError("Cannot read properties of undefined (reading 'map')")), 'Это не удалось посчитать');
  setLang('en'); assert.equal(explain(new RangeError('Invalid array length')), 'This could not be computed'); setLang('ru');
});

test('the rows that break the picture are found, the others stay', () => {
  const draw = (items) => { if (items.some((it) => it.broken)) throw new Error('no'); if (items.includes(e) && items.includes(f)) throw new Error('not together'); }, [a, b, c, d, e, f] = [{}, { broken: true }, {}, { broken: true }, {}, {}];
  assert.deepEqual(blame([a, b, c], draw), [b]);
  assert.deepEqual(blame([a, b, c, d], draw), [b, d]);
  const bad = blame([e, a, f], draw); assert.equal(bad.length, 1); assert.equal(bad[0], f);
  assert.deepEqual(blame([], draw), []);
});
