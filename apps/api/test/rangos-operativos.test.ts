import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { loadJson } from '../scripts/validate-mapping';

/**
 * Rangos operativos entregados por los operadores (2026-12-04). Fijan qué dispara el aviso de
 * «fuera de rango»: si alguien los mueve sin querer, este test lo dice. Donde Operación solo dio
 * máximo, NO hay mínimo. Carbonero (turbiedad 0–5 / 0–1) y la Vorágine de salida (por día) quedan
 * como estaban.
 */
type Senal = { domainKey: string; min?: number; max?: number; opMin?: number; opMax?: number; opRangeByDay?: unknown };
const prod = loadJson(join(__dirname, '..', 'config', 'opc_mapping.json')) as {
  plants: { plantId: string; signals?: Senal[] }[];
};
const senal = (plantId: string, domainKey: string): Senal => {
  const s = prod.plants.find((p) => p.plantId === plantId)?.signals?.find((x) => x.domainKey === domainKey);
  assert.ok(s, `${plantId}/${domainKey} existe en el mapping`);
  return s;
};
const rango = (s: Senal) => ({ opMin: s.opMin, opMax: s.opMax });

test('rangos operativos de los operadores, tal cual los entregaron', () => {
  const esperado: [string, string, number | undefined, number][] = [
    ['voragine', 'inletFlow1', 4, 9],
    ['sirena', 'inletFlow1', 16, 25],
    ['sirena', 'inletTurbidity', undefined, 20],
    ['sirena', 'outletTurbidity', undefined, 2],
    ['montebello', 'inletFlow1', 8, 13],
    ['montebello', 'inletFlow2', 18, 24],
    ['montebello', 'outletFlow1', 20, 33],
  ];
  for (const [plantId, key, opMin, opMax] of esperado) {
    assert.deepEqual(rango(senal(plantId, key)), { opMin, opMax }, `${plantId}/${key}`);
  }
});

test('lo que NO cambió: Carbonero, la salida de la Vorágine y los rangos físicos', () => {
  assert.deepEqual(rango(senal('carbonero', 'inletTurbidity')), { opMin: 0, opMax: 5 });
  assert.deepEqual(rango(senal('carbonero', 'outletTurbidity')), { opMin: 0, opMax: 1 });
  const salida = senal('voragine', 'outletFlow1');
  assert.deepEqual(rango(salida), { opMin: 1, opMax: 3 });
  assert.deepEqual(salida.opRangeByDay, { semana: { opMin: 1, opMax: 3 }, finde: { opMin: 1, opMax: 2 } });
  for (const [p, k] of [['sirena', 'outletTurbidity'], ['montebello', 'outletFlow1'], ['voragine', 'inletFlow1']]) {
    const s = senal(p, k);
    assert.deepEqual([s.min, s.max], [0, 1000], `${p}/${k}: el rango físico no se toca`);
  }
});
