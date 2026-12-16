import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatLps, formatM3, formatUnit } from './units';

test('formatUnit: la ele de litro se pinta mayúscula (Poppins confunde «l» con «I»)', () => {
  assert.equal(formatUnit('l/s'), 'L/s');
  assert.equal(formatUnit('l/min'), 'L/min');
  assert.equal(formatUnit(' l/s '), 'L/s');
});

test('formatUnit: el resto de unidades no cambia', () => {
  for (const u of ['L/s', 'm', 'psi', 'm³', 'm³/h', 'ml/s', 'NTU', 'mg/l', 'lux', '%']) {
    assert.equal(formatUnit(u), u);
  }
});

test('formatUnit: sin unidad no inventa nada', () => {
  assert.equal(formatUnit(null), '');
  assert.equal(formatUnit(undefined), '');
  assert.equal(formatUnit(''), '');
});

test('formatM3: dos decimales y coma, igual que el nivel', () => {
  assert.equal(formatM3(13.72), '13,72 m³');
  assert.equal(formatM3(11.559), '11,56 m³');
  assert.equal(formatM3(90.8), '90,80 m³');
  assert.equal(formatM3(0), '0,00 m³');
});

test('formatLps: dos decimales, coma y L/s', () => {
  assert.equal(formatLps(12.34), '12,34 L/s');
  assert.equal(formatLps(2), '2,00 L/s');
});
