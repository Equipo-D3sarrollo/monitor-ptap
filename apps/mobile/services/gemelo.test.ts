import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { SignalDto } from '@ptap/shared';
import {
  agregarOnda,
  capacidadSinConfirmar,
  colocarEtiquetas,
  etiquetasInstrumentos,
  rayas,
  alturaOnda,
  instrumentos,
  MAX_ONDAS,
  nivelTanque,
  ritmoFlujo,
  VIDA_ONDA,
  type Caja,
  type Onda,
  type Ubicacion,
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

test('etiquetas del gemelo 3D: ninguna se cruza y se reserva el espacio que usan', () => {
  const cruzan = (a: Ubicacion & Caja, b: Ubicacion & Caja) =>
    a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const caja = { w: 130, h: 44 };
  // 6 tanques apretados en 900 px, 2 instrumentos de entrada casi a la misma altura, 1 de salida.
  const tanques = [300, 360, 420, 480, 540, 600].map((x) => ({ x, y: 200, caja }));
  const izq = [
    { y: 250, caja: { w: 120, h: 40 } },
    { y: 255, caja: { w: 120, h: 40 } },
  ];
  const der = [{ y: 250, caja: { w: 120, h: 40 } }];
  const r = colocarEtiquetas(tanques, izq, der, 900, 420);
  const todas = [
    ...r.tanques.map((u) => ({ ...u, ...caja })),
    ...r.izq.map((u) => ({ ...u, w: 120, h: 40 })),
    ...r.der.map((u) => ({ ...u, w: 120, h: 40 })),
  ];
  for (let a = 0; a < todas.length; a++)
    for (let b = a + 1; b < todas.length; b++) assert.equal(cruzan(todas[a], todas[b]), false);
  // Ninguna etiqueta de tanque invade las columnas de los instrumentos.
  for (const u of r.tanques) {
    assert.ok(u.x >= r.reserva.izq && u.x + caja.w <= 900 - r.reserva.der);
    assert.ok(200 - u.y <= r.reserva.arriba); // cabe en lo reservado sobre los techos
  }
  assert.ok(r.reserva.arriba > 2 * 44); // hicieron falta varias filas
  // Sin instrumentos: sin columnas.
  assert.equal(colocarEtiquetas(tanques, [], [], 900, 420).reserva.izq, 6);
});
