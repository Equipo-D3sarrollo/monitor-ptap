import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FX, conAlfa, leerEfectos, leerExperiencia, nivelEfectivo } from './effects-prefs';

test('efectos: valor guardado inválido o ausente → operativo', () => {
  assert.equal(leerEfectos(null), 'operativo');
  assert.equal(leerEfectos('otro'), 'operativo');
  assert.equal(leerEfectos('cine'), 'cine');
  assert.equal(leerEfectos('reducido'), 'reducido');
});

test('efectos: Android y «reducir movimiento» pintan siempre reducido', () => {
  assert.equal(nivelEfectivo('cine', 'android', false), 'reducido');
  assert.equal(nivelEfectivo('cine', 'ios', false), 'reducido');
  assert.equal(nivelEfectivo('cine', 'web', true), 'reducido');
  assert.equal(nivelEfectivo('cine', 'web', false), 'cine');
  assert.equal(nivelEfectivo('operativo', 'web', false), 'operativo');
});

test('efectos: reducido no tiene ningún efecto y solo cine inclina', () => {
  assert.deepEqual(Object.values(FX.reducido).filter((v) => v !== 0 && v !== false), []);
  assert.equal(FX.operativo.inclinacion, 0);
  assert.ok(FX.cine.inclinacion > 0);
});

test('efectos: conAlfa convierte un token #RRGGBB', () => {
  assert.equal(conAlfa('#D32F2F', 0.5), 'rgba(211,47,47,0.5)');
});

test('experiencia: lo guardado manda; sin valor, web inmersiva y Android operacional', () => {
  assert.equal(leerExperiencia('operacional', 'web'), 'operacional');
  assert.equal(leerExperiencia('inmersiva', 'android'), 'inmersiva');
  assert.equal(leerExperiencia(null, 'web'), 'inmersiva');
  assert.equal(leerExperiencia('otra', 'android'), 'operacional');
});
