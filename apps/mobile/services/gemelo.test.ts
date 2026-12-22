import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { SignalDto } from '@ptap/shared';
import { instrumentos, nivelTanque, ritmoFlujo } from './gemelo';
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
