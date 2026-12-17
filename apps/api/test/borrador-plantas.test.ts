/**
 * `borrador` de las plantas en integración (La Luisa, La Leonera y Gloria, 2026-12-17): el mapping
 * preparado con los tags propuestos al integrador. En producción no se suscribe, no da lecturas ni
 * avisos ni mando, y solo anuncia sus señales (sin valor) para las tarjetas «Esperando señal del PLC».
 * En dev:sim el escenario `produccion` lo promueve en una copia de SIMULACIÓN.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadJson, validateMapping } from '../scripts/validate-mapping';
import { loadMapping } from '../src/infrastructure/connectivity/mapping/opc-mapping.loader';
import {
  asegurarMappingParaPlcReal,
  derivarMappingDeSimulacion,
  leerEscenario,
  opcionesDelEntorno,
  promoverBorradores,
  resolverRutaEscenario,
} from '../src/infrastructure/connectivity/adapters/simulator/sim-scenario';
import { buildSnapshot } from '../src/infrastructure/connectivity/pipeline/snapshot.builder';
import { DeadLetterBuffer } from '../src/infrastructure/connectivity/pipeline/dead-letter.buffer';

const CONFIG = join(__dirname, '..', 'config');
const RUTA = join(CONFIG, 'opc_mapping.json');
const SCHEMA = loadJson(join(CONFIG, 'opc_mapping.schema.json')) as object;
const EN_INTEGRACION = ['luisa', 'leonera', 'gloria'];

type Senal = Record<string, unknown> & { domainKey: string; write?: { readBack?: { stateVerified?: unknown } } };
type Planta = {
  plantId: string;
  opcBuffers: Record<string, unknown[]>;
  signals: unknown[];
  connection: Record<string, unknown>;
  borrador?: { opcBuffers: Record<string, { browseName: string; node: { identifier: string | null }; arrayLength: number | null }[]>; connection: Record<string, unknown>; signals: Senal[] };
};
const doc = () => loadJson(RUTA) as { plants: Planta[]; generatedFrom?: Record<string, unknown> };
const planta = (d: ReturnType<typeof doc>, id: string) => d.plants.find((p) => p.plantId === id)!;
const errores = (d: unknown) => validateMapping(SCHEMA, d).errors;

function escribir(d: unknown): string {
  const ruta = join(mkdtempSync(join(tmpdir(), 'ptap-borrador-')), 'mapping.json');
  writeFileSync(ruta, JSON.stringify(d));
  return ruta;
}

test('producción: las tres tienen borrador con los tags propuestos, sin GUID, y siguen sin buffers ni señales', () => {
  const d = doc();
  assert.deepEqual(errores(d), []);
  for (const id of EN_INTEGRACION) {
    const p = planta(d, id);
    const T = id.toUpperCase();
    assert.deepEqual([p.opcBuffers, p.signals], [{}, []], `${id}: nada activo`);
    const nombres = Object.values(p.borrador!.opcBuffers).flat().map((b) => b.browseName).sort();
    assert.deepEqual(nombres, [`INT_IN_${T}`, `INT_OUT_${T}`, `MSG_READ_${T}`, `MSG_READ_INT_${T}`, `MSG_WRITE_INT_${T}`, `REAL_IN_${T}`].sort());
    assert.ok(Object.values(p.borrador!.opcBuffers).flat().every((b) => b.node.identifier === null), `${id}: GUID pendientes`);
    assert.equal(p.borrador!.connection.sourceBuffer, `MSG_READ_${T}`);
    const indices = Object.fromEntries(p.borrador!.signals.map((s) => [s.domainKey, `${String(s.sourceBuffer ?? s.buffer)}[${String(s.index)}]`]));
    assert.equal(indices.outletFlow1, 'realIn[0]');
    assert.equal(indices.inletFlow1, 'realIn[7]');
    assert.equal(indices.inletPressure1, 'realIn[12]');
    assert.equal(indices.valve1Position, 'realIn[16]');
    assert.equal(indices.valve2, `INT_OUT_${T}[0]`);
    assert.equal(indices.valve1, `INT_OUT_${T}[1]`);
    assert.equal(indices.valve2State, `INT_IN_${T}[1]`);
    assert.equal(indices.tank1Level, id === 'leonera' ? 'realIn[5]' : undefined);
    assert.equal(indices.tank1Volume, id === 'leonera' ? 'realIn[6]' : undefined);
    for (const s of p.borrador!.signals) {
      assert.equal(s.writable, false, `${id}/${s.domainKey}: sin mando`);
      if (s.write?.readBack) assert.equal(s.write.readBack.stateVerified, false, `${id}/${s.domainKey}: sin verificar en campo`);
    }
  }
});

test('el loader no suscribe ni extrae nada del borrador: solo anuncia nombre y unidad', () => {
  const m = loadMapping(RUTA);
  for (const id of EN_INTEGRACION) {
    assert.equal(m.targets.some((t) => t.plantId === id), false);
    assert.equal(m.signals.some((s) => s.plantId === id), false);
  }
  const leonera = m.plants.find((p) => p.plantId === 'leonera')!;
  assert.deepEqual(leonera.expectedSignals?.find((s) => s.domainKey === 'tank1Level'), { domainKey: 'tank1Level', label: 'Nivel tanque 1', unit: 'm' });
  assert.equal(m.plants.find((p) => p.plantId === 'cabuyo')!.expectedSignals, undefined, 'una planta conectada no anuncia nada');
});

test('validate:mapping rechaza un borrador que pudiera mandar, mentir o pisar una planta conectada', () => {
  const con = (cambio: (d: ReturnType<typeof doc>) => void) => {
    const d = doc();
    cambio(d);
    return errores(d).join('\n');
  };
  const senal = (d: ReturnType<typeof doc>, k: string) => planta(d, 'luisa').borrador!.signals.find((s) => s.domainKey === k)!;
  assert.match(con((d) => { senal(d, 'valve2').writable = true; }), /writable: false/);
  assert.match(con((d) => { senal(d, 'valve2').write!.readBack!.stateVerified = true; }), /stateVerified: false/);
  assert.match(con((d) => { senal(d, 'inletFlow1').index = 30; }), /fuera de REAL_IN_LUISA\[30\]/);
  assert.match(con((d) => { planta(d, 'luisa').borrador!.connection.sourceBuffer = 'MSG_READ_OTRA'; }), /connection.sourceBuffer "MSG_READ_OTRA"/);
  assert.match(con((d) => { senal(d, 'outletFlow1').index = 7; }), /luisa \(borrador\): índice duplicado/, 'las reglas de planta valen dentro del borrador');
  assert.match(con((d) => { planta(d, 'cabuyo').borrador = planta(d, 'luisa').borrador; }), /cabuyo: borrador en una planta que ya tiene buffers/);
  assert.match(con((d) => { planta(d, 'luisa').borrador!.opcBuffers.realIn[0].node.identifier = 'REAL_IN_LUISA'; }), /schema/, 'un GUID se escribe con su prefijo');
  assert.equal(con((d) => { planta(d, 'luisa').borrador!.opcBuffers.realIn[0].node.identifier = 'g=95602685-4CD8-F2A1-4522-AA3CA25C6850'; }), '', 'el GUID publicado se acepta');
});

test('snapshot: las señales previstas solo viajan en una planta en integración', () => {
  const base = {
    plantId: 'luisa', displayName: 'La Luisa', protocolVersion: 'v2', dtoVersion: 'v1', sequence: 1,
    bridgeStatus: 'Connected' as const, liveness: { state: 'frozen' as const, lastChangeAt: null, windowSec: 300 },
    extracted: [], deadLetter: new DeadLetterBuffer(10),
    expectedSignals: [{ domainKey: 'inletFlow1', label: 'Caudal de entrada', unit: 'l/s' }],
  };
  const pendiente = buildSnapshot({ ...base, integrationPending: true });
  assert.deepEqual([pendiente.signals, pendiente.expectedSignals?.length], [{}, 1]);
  assert.equal(buildSnapshot({ ...base, integrationPending: false }).expectedSignals, undefined);
});

test('promoverBorradores sube el borrador en una COPIA y se niega a pisar una planta conectada', () => {
  const original = doc();
  const copia = promoverBorradores(original, ['luisa']) as ReturnType<typeof doc>;
  assert.ok(planta(original, 'luisa').borrador, 'no modifica el original');
  const luisa = planta(copia, 'luisa');
  assert.equal(luisa.borrador, undefined);
  assert.equal((luisa.opcBuffers.realIn[0] as { node: { identifier: string } }).node.identifier, 's=SIM/REAL_IN_LUISA');
  assert.equal(luisa.signals.length, 7);
  assert.throws(() => promoverBorradores(original, ['cabuyo']), /cabuyo no tiene borrador/);
  assert.throws(() => promoverBorradores(original, ['nadie']), /nadie no existe/);
  const conBuffers = doc();
  planta(conBuffers, 'luisa').opcBuffers = { realIn: [{}] };
  assert.throws(() => promoverBorradores(conBuffers, ['luisa']), /luisa ya tiene buffers/);
});

test('escenario produccion: la copia derivada es de SIMULACIÓN, el simulador la acepta y el PLC real no', () => {
  const leido = leerEscenario(resolverRutaEscenario('produccion'));
  assert.deepEqual(leido.escenario.promoverBorradores, EN_INTEGRACION);
  assert.equal(derivarMappingDeSimulacion(doc(), { name: 'x' }, RUTA), null, 'sin nada que derivar, el archivo tal cual');

  const derivado = derivarMappingDeSimulacion(doc(), leido.escenario, leido.rutaMapping!) as ReturnType<typeof doc>;
  assert.deepEqual(errores(derivado), []);
  assert.deepEqual([derivado.generatedFrom?.simulationOnly, derivado.generatedFrom?.derivadoDe], [true, leido.rutaMapping]);
  const m = loadMapping(escribir(derivado));
  assert.throws(() => asegurarMappingParaPlcReal(m), /SIMULACIÓN/);

  const antes = process.env.SIM_SCENARIO;
  process.env.SIM_SCENARIO = 'produccion';
  try {
    assert.equal(opcionesDelEntorno(m, '/tmp/copia-temporal.json').name, 'produccion', 'la copia cuenta como su original');
    assert.throws(() => opcionesDelEntorno(loadMapping(RUTA), '/otro/mapping.json'), /exige el mapping/);
  } finally {
    if (antes === undefined) delete process.env.SIM_SCENARIO;
    else process.env.SIM_SCENARIO = antes;
  }
});
