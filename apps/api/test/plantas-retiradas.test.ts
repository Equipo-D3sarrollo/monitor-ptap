import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadMapping } from '../src/infrastructure/connectivity/mapping/opc-mapping.loader';

/**
 * San Antonio y El Quijote NO son plantas (2026-12-04): son tanques lejanos de Soledad. Salieron del
 * mapping y del catálogo del móvil, y sus tanques siguen dentro de Soledad.
 */
const RETIRADAS = ['san-antonio', 'quijote'];
const mapping = loadMapping(join(__dirname, '..', 'config', 'opc_mapping.json'));

test('San Antonio y El Quijote no existen como plantas: 14 plantas y 42 NodeIds', () => {
  const ids = mapping.plants.map((p) => p.plantId);
  for (const id of RETIRADAS) {
    assert.ok(!ids.includes(id), `${id} no es una planta`);
    assert.equal(mapping.targets.filter((t) => t.plantId === id).length, 0);
  }
  assert.equal(ids.length, 14);
  assert.equal(mapping.targets.length, 42, 'quitar las dos resta sus REAL_TK_*: 44 → 42');
  assert.ok(!mapping.targets.some((t) => /^REAL_TK_(SAN_ANTONO|QUIJOTE)$/.test(t.browseName)));
});

test('sus tanques siguen en Soledad, con sus nombres', () => {
  const soledad = new Map(mapping.signals.filter((s) => s.plantId === 'soledad').map((s) => [s.domainKey, s.label]));
  assert.equal(soledad.get('sanAntonioTankLevel'), 'Nivel tanque San Antonio');
  assert.equal(soledad.get('sanAntonioTankVolume'), 'Volumen tanque San Antonio');
  assert.equal(soledad.get('quijoteTankLevel'), 'Nivel tanque El Quijote');
  assert.equal(soledad.get('quijoteTankVolume'), 'Volumen tanque El Quijote');
});

test('el catálogo escrito a mano del móvil es el del mapping, en el mismo orden', () => {
  const fuente = readFileSync(join(__dirname, '..', '..', 'mobile', 'context', 'PlantContext.tsx'), 'utf8');
  const catalogo = [...fuente.matchAll(/\{ id: '([^']+)', name: '[^']+' \}/g)].map((m) => m[1]);
  assert.deepEqual(catalogo, mapping.plants.map((p) => p.plantId));
});
