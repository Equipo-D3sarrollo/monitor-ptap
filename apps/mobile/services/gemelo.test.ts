import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { SignalDto } from '@ptap/shared';
import {
  agregarOnda,
  capacidadSinConfirmar,
  etiquetasInstrumentos,
  rayas,
  alturaOnda,
  instrumentos,
  MAX_ONDAS,
  nivelTanque,
  ritmoFlujo,
  VIDA_ONDA,
  type Onda,
} from './gemelo';
import type { TankView } from './tanks';

const sig = (v: number | null, extra: Partial<SignalDto> = {}) =>
  ({ value: v, ...extra }) as SignalDto;

test('instrumentos: solo caudal y presión del lado pedido, con su etiqueta', () => {
  const e: [string, SignalDto][] = [
    ['inletFlow1', sig(1)],
    ['inletPh', sig(7)],
    ['inletPressure1', sig(30)],
    ['outletFlow1', sig(2)],
  ];
  assert.deepEqual(
    instrumentos(e, 'inlet').map((i) => `${i.tag} ${i.num}`),
    ['FIT E1', 'PIT E1'],
  );
  assert.deepEqual(
    instrumentos(e, 'outlet').map((i) => `${i.tag} ${i.num}`),
    ['FIT S1'],
  );
});

test('nivelTanque: máximo al 80 %, rebose si lo pasa, null sin máximo', () => {
  const tank = (levelM: number | null, max: number | null) =>
    ({ levelM, levelOpMax: max, levelOpMin: 1 }) as TankView;
  assert.equal(nivelTanque(tank(2, null)), null);
  assert.equal(nivelTanque(tank(null, 2)), null);
  const n = nivelTanque(tank(1, 2));
  assert.ok(n && Math.abs(n.max - 0.8) < 1e-9 && n.agua === 0.4 && !n.rebose);
  const r = nivelTanque(tank(30, 2));
  assert.ok(r && r.agua === 1 && r.rebose);
});

test('ritmoFlujo: 0 sin caudal o sin dato; crece con el caudal hasta 1', () => {
  assert.equal(ritmoFlujo(undefined), 0);
  assert.equal(ritmoFlujo(sig(0, { opMax: 9 })), 0);
  assert.equal(ritmoFlujo(sig(null)), 0);
  assert.equal(ritmoFlujo(sig(5)), 0.5);
  assert.ok(ritmoFlujo(sig(9, { opMax: 9 })) === 1);
  assert.ok(ritmoFlujo(sig(20, { opMax: 9 })) === 1);
});

test('ondas del login: máximo 5 a la vez y las viejas se apagan', () => {
  let l: Onda[] = [];
  for (let i = 0; i < 8; i++) l = agregarOnda(l, { x: i, z: 0, t0: i * 0.1, amp: 0.3 });
  assert.equal(l.length, MAX_ONDAS);
  assert.equal(l[0].x, 3);
  l = agregarOnda(l, { x: 99, z: 0, t0: 10, amp: 0.3 });
  assert.deepEqual(
    l.map((o) => o.x),
    [99],
  );
});

test('ondas del login: anillo que se expande y se apaga', () => {
  assert.equal(alturaOnda(0, -0.1, 1), 0);
  assert.equal(alturaOnda(0, VIDA_ONDA, 1), 0);
  // Al nacer, el pico está en el centro; 1 s después, a 6 unidades.
  assert.ok(alturaOnda(0, 0, 1) > 0.9);
  assert.ok(Math.abs(alturaOnda(0, 1, 1)) < 0.01);
  assert.ok(alturaOnda(6, 1, 1) > 0.25);
  assert.ok(alturaOnda(6, 1, 1) < alturaOnda(0, 0, 1));
});

test('etiquetasInstrumentos: «Caudal»/«Presión» y numeradas solo si se repiten', () => {
  const e: [string, SignalDto][] = [
    ['outletFlow1', sig(1)],
    ['outletFlow2', sig(2)],
    ['outletPressure', sig(3)],
  ];
  assert.deepEqual(etiquetasInstrumentos(instrumentos(e, 'outlet')), [
    'Caudal 1',
    'Caudal 2',
    'Presión',
  ]);
  assert.deepEqual(etiquetasInstrumentos([]), []);
});

test('capacidadSinConfirmar y rayas: rayas dentro del rectángulo', () => {
  const base = { levelM: 2, levelOpMax: null } as TankView;
  assert.equal(capacidadSinConfirmar(base), true);
  assert.equal(capacidadSinConfirmar({ ...base, levelM: null }), false);
  assert.equal(capacidadSinConfirmar({ ...base, levelOpMax: 3 }), false);
  const nums = rayas(10, 20, 40, 60).split(/[ML ]/).filter(Boolean).map(Number);
  for (let k = 0; k < nums.length; k += 2) {
    assert.ok(nums[k] >= 10 && nums[k] <= 50, `x ${nums[k]}`);
    assert.ok(nums[k + 1] >= 20 && nums[k + 1] <= 80, `y ${nums[k + 1]}`);
  }
  assert.ok(nums.length > 10);
});
