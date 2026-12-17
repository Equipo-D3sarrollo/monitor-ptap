/** Avisos de nivel (`opWarnLevels`) de Cabuyo: 1,31 y 0,87 m amarillos, 0,65 m «tanque bajo» también amarillo y 0,25 m «estado crítico» crítico. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import type { PlantSnapshotDto, SignalDto } from '@ptap/shared';
import type { Pool } from 'mysql2/promise';
import { loadJson, validateMapping } from '../scripts/validate-mapping';
import { loadMapping } from '../src/infrastructure/connectivity/mapping/opc-mapping.loader';
import type { PlantCache } from '../src/infrastructure/connectivity/pipeline/plant-cache';
import type { PlantPipelineService } from '../src/infrastructure/connectivity/pipeline/plant-pipeline.service';
import { NotificationRepository } from '../src/modules/notifications/notification.repository';
import { TankOverflowDetector } from '../src/modules/notifications/tank-overflow.detector';

const CONFIG = join(__dirname, '..', 'config');
const RUTA = join(CONFIG, 'opc_mapping.json');
const mapping = loadMapping(RUTA);
const DIA1 = new Date('2026-12-16T15:00:00Z');
const DIA2 = new Date('2026-12-17T15:00:00Z');

/** El detector y el repositorio REALES sobre una tabla en memoria con la clave única de la base. */
function banco() {
  const filas = new Map<string, { severity: string; title: string; message: string }>();
  const estado = { falla: false };
  const pool = {
    query: async (_sql: string, p: string[]) => {
      if (estado.falla) throw new Error('base caída');
      if (filas.has(p[0])) throw Object.assign(new Error('dup'), { code: 'ER_DUP_ENTRY' });
      filas.set(p[0], { severity: p[2], title: p[5], message: p[6] });
      return [{ insertId: filas.size }];
    },
  } as unknown as Pool;
  let snapshot: PlantSnapshotDto;
  const pipeline = {
    listPlants: () => [{ plantId: 'cabuyo', displayName: 'Cabuyo' }],
    getMapping: () => mapping,
  } as unknown as PlantPipelineService;
  const cache = { get: () => snapshot } as unknown as PlantCache;
  const repo = new NotificationRepository(pool);
  (repo as unknown as { logger: { error: () => void } }).logger.error = () => undefined;
  const nuevo = () => new TankOverflowDetector(pipeline, cache, repo);
  let detector = nuevo();
  return {
    estado,
    filas,
    reiniciar: () => { detector = nuevo(); },
    /** Un barrido con ese nivel. Devuelve los avisos NUEVOS como «gravedad título». */
    async barrer(nivel: number, now = DIA1, over: Partial<SignalDto> = {}): Promise<string[]> {
      snapshot = {
        plantId: 'cabuyo',
        signals: {
          tank1Level: { value: nivel, unit: 'm', usable: true, quality: 'Good', label: 'Nivel tanque 1', opMin: 0.1, opMax: 2.62, ts: now.toISOString(), ...over },
        },
      } as unknown as PlantSnapshotDto;
      const antes = filas.size;
      await detector.sweep(now);
      return [...filas.values()].slice(antes).map((f) => `${f.severity} ${f.title}`);
    },
  };
}

const A131 = ['warning Nivel tanque 1: por debajo de 1,31 m'];
const A087 = ['warning Nivel tanque 1: por debajo de 0,87 m'];
const A065 = ['warning Nivel tanque 1: tanque bajo (0,65 m)'];
const A025 = ['critical Nivel tanque 1: estado crítico (0,25 m)'];
const MINIMO = ['critical Nivel tanque 1: por debajo del mínimo de servicio'];

test('mapping de PRODUCCIÓN: solo Cabuyo tiene avisos de nivel, con opMin 0.1', () => {
  assert.deepEqual(
    mapping.signals.filter((s) => s.opWarnLevels).map((s) => [s.plantId, s.domainKey, s.opMin, s.opWarnLevels]),
    [['cabuyo', 'tank1Level', 0.1, [
      { levelM: 1.31, severity: 'warning', label: null },
      { levelM: 0.87, severity: 'warning', label: null },
      { levelM: 0.65, severity: 'warning', label: 'tanque bajo' },
      { levelM: 0.25, severity: 'critical', label: 'estado crítico' },
    ]]],
  );
});

test('bajando: 1,31, 0,87 y 0,65 «tanque bajo» en amarillo, 0,25 «estado crítico» crítico y el mínimo 0,1 crítico', async () => {
  const b = banco();
  assert.deepEqual(await b.barrer(1.332), []);
  assert.deepEqual(await b.barrer(1.3), A131);
  assert.deepEqual(await b.barrer(1.1), []);
  assert.deepEqual(await b.barrer(0.86), A087, 'el de 1,31 no tapa al de 0,87');
  assert.deepEqual(await b.barrer(0.7), []);
  assert.deepEqual(await b.barrer(0.64), A065);
  assert.deepEqual(await b.barrer(0.3), []);
  assert.deepEqual(await b.barrer(0.24), A025);
  assert.deepEqual(await b.barrer(0.15), []);
  assert.deepEqual(await b.barrer(0.09), MINIMO, 'por debajo de opMin sigue el aviso del mínimo');
  assert.deepEqual(await b.barrer(0.05), []);
  assert.match([...b.filas.values()][0].message, /nivel \(1,30 m\).*1,31 m; el mínimo de servicio es 0,10 m/i);
  assert.match([...b.filas.values()][2].message, /por debajo del aviso de tanque bajo de 0,65 m/);
});

test('oscilar alrededor del umbral no repite, ni el mismo día ni al siguiente', async () => {
  const b = banco();
  assert.deepEqual(await b.barrer(1.3), A131);
  for (const n of [1.32, 1.3, 1.35, 1.29]) assert.deepEqual(await b.barrer(n), []);
  for (const n of [1.32, 1.3, 1.35, 1.29]) assert.deepEqual(await b.barrer(n, DIA2), []);
});

test('rearme: tras subir el margen vuelve a avisar, pero como mucho una vez al día', async () => {
  const b = banco();
  assert.deepEqual(await b.barrer(1.3), A131);
  await b.barrer(1.4);
  assert.deepEqual(await b.barrer(1.3), [], 'mismo día');
  await b.barrer(1.4, DIA2);
  assert.deepEqual(await b.barrer(1.3, DIA2), A131, 'otro día y otro descenso');
});

test('si cruza varios de golpe solo avisa el más bajo, y el otro no sale al recuperarse', async () => {
  const b = banco();
  assert.deepEqual(await b.barrer(0.8), A087);
  assert.deepEqual(await b.barrer(1.1), []);
  const c = banco();
  assert.deepEqual(await c.barrer(0.5), A065, 'de golpe a 0,5: solo el «tanque bajo»');
  assert.deepEqual(await c.barrer(0.8), []);
  const e = banco();
  assert.deepEqual(await e.barrer(0.2), A025, 'de golpe a 0,2: solo el «estado crítico»');
  const d = banco();
  assert.deepEqual(await d.barrer(0.05), MINIMO, 'bajo el mínimo, solo el crítico del mínimo');
  assert.deepEqual(await d.barrer(0.4), [], 'y al recuperarse no salen los que se saltó');
});

test('reiniciar la API no repite el aviso del día, y un fallo de la base se reintenta', async () => {
  const b = banco();
  b.estado.falla = true;
  assert.deepEqual(await b.barrer(1.3), []);
  b.estado.falla = false;
  assert.deepEqual(await b.barrer(1.3), A131);
  b.reiniciar();
  assert.deepEqual(await b.barrer(1.29), []);
});

test('una lectura vieja, no usable o negativa no avisa', async () => {
  const b = banco();
  assert.deepEqual(await b.barrer(1.3, DIA1, { ts: '2026-12-16T10:00:00Z' }), []);
  assert.deepEqual(await b.barrer(1.3, DIA1, { usable: false }), []);
  assert.deepEqual(await b.barrer(-0.2), []);
  assert.deepEqual(await b.barrer(1.3), A131, 'y no dejan el umbral gastado');
});

test('el «estado crítico» se rearma y repite al día siguiente como los demás', async () => {
  const b = banco();
  assert.deepEqual(await b.barrer(0.2), A025);
  assert.deepEqual(await b.barrer(0.26), [], 'dentro del margen no se rearma');
  assert.deepEqual(await b.barrer(0.2), []);
  await b.barrer(0.35, DIA2);
  assert.deepEqual(await b.barrer(0.2, DIA2), A025);
});

test('validate:mapping rechaza umbrales fuera de opMin/opMax o en otra señal', () => {
  const schema = loadJson(join(CONFIG, 'opc_mapping.schema.json')) as object;
  type Doc = { plants: { plantId: string; signals: { domainKey: string; opWarnLevels?: unknown[] }[] }[] };
  const con = (domainKey: string, niveles: unknown[]) => {
    const doc = loadJson(RUTA) as Doc;
    doc.plants.find((p) => p.plantId === 'cabuyo')!.signals.find((s) => s.domainKey === domainKey)!.opWarnLevels = niveles;
    return validateMapping(schema, doc).ok;
  };
  assert.equal(con('tank1Level', [1.31, 0.87]), true);
  assert.equal(con('tank1Level', [1.31, { level: 0.65, severity: 'critical', label: 'tanque bajo' }]), true);
  assert.equal(con('tank1Level', [0.1]), false);
  assert.equal(con('tank1Level', [0.65, { level: 0.65, severity: 'critical' }]), false, 'nivel repetido');
  assert.equal(con('tank1Level', [{ level: 0.65, severity: 'info' }]), false);
  assert.equal(con('tank1Level', [{ level: 0.65 }]), false);
  assert.equal(con('tank1Level', [2.62]), false);
  assert.equal(con('tank1Level', []), false);
  assert.equal(con('tank1Volume', [5]), false);
});
