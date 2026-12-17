import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { loadJson } from '../scripts/validate-mapping';

/**
 * Rangos operativos entregados por los operadores (2026-12-04). Fijan qué dispara el aviso de
 * «fuera de rango»: si alguien los mueve sin querer, este test lo dice. Donde Operación solo dio
 * máximo, NO hay mínimo. La Vorágine de salida (por día) queda como estaba; el cloro de Carbonero
 * está pendiente y no existe en el mapping.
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
    ['carbonero', 'inletTurbidity', undefined, 20],
    ['carbonero', 'outletTurbidity', undefined, 2],
    ['cascajal', 'inletFlow1', 0.98, 43],
    ['cascajal', 'outletFlow1', 2, 5],
    // La que mira la válvula de salida (valve1.flowDomainKey): solo cambian sus límites operativos.
    ['cascajal', 'outletFlow2', 0.98, 3.5],
    // Entregados por el encargado de Cabuyo el 2026-12-16 (opMin corregido de 0.65 a 0.1).
    ['cabuyo', 'tank1Level', 0.1, 2.62],
  ];
  for (const [plantId, key, opMin, opMax] of esperado) {
    assert.deepEqual(rango(senal(plantId, key)), { opMin, opMax }, `${plantId}/${key}`);
  }
});

test('lo que NO cambió: la salida de la Vorágine, la válvula de Cascajal y los rangos físicos', () => {
  const valvula = prod.plants.find((p) => p.plantId === 'cascajal')?.signals?.find((x) => x.domainKey === 'valve1') as
    | { flowDomainKey?: string }
    | undefined;
  assert.equal(valvula?.flowDomainKey, 'outletFlow2', 'la válvula de salida sigue mirando outletFlow2');
  const salida = senal('voragine', 'outletFlow1');
  assert.deepEqual(rango(salida), { opMin: 1, opMax: 3 });
  assert.deepEqual(salida.opRangeByDay, { semana: { opMin: 1, opMax: 3 }, finde: { opMin: 1, opMax: 2 } });
  for (const [p, k] of [
    ['sirena', 'outletTurbidity'],
    ['montebello', 'outletFlow1'],
    ['voragine', 'inletFlow1'],
    ['carbonero', 'inletTurbidity'],
    ['cascajal', 'outletFlow2'],
  ]) {
    const s = senal(p, k);
    assert.deepEqual([s.min, s.max], [0, 1000], `${p}/${k}: el rango físico no se toca`);
  }
});
