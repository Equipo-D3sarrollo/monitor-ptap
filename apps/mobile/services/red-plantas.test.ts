import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { PlantSnapshotDto, SignalDto } from './api';
import { EN_INTEGRACION_LISTA, type PickerRow } from './plant-picker';
import { conteosRed, pasaFiltro, resumenPlanta } from './red-plantas';

const sig = (value: number | null, over: Partial<SignalDto> = {}): SignalDto =>
  ({
    value,
    unit: 'L/s',
    quality: 'Good',
    usable: true,
    label: null,
    ts: null,
    ...over,
  }) as SignalDto;
const snap = (signals: Record<string, SignalDto>): PlantSnapshotDto =>
  ({
    plantId: 'p',
    sequence: 1,
    bridgeStatus: 'Connected',
    liveness: { state: 'live', lastChangeAt: null, windowSec: 60 },
    signals,
  }) as PlantSnapshotDto;
const plant = { id: 'p', name: 'Planta' };
const enVivo: PickerRow = {
  plant,
  status: { kind: 'live', tone: 'ok', label: 'En vivo', icon: 'radio', online: true },
};

test('red: en línea, nivel del tanque principal y caudal de salida como valor clave', () => {
  const r = resumenPlanta(
    enVivo,
    snap({
      inletFlow1: sig(3.2),
      outletFlow1: sig(26.1),
      tank1Level: sig(2, { unit: 'm', opMax: 2 }),
    }),
  );
  assert.equal(r.estado, 'linea');
  assert.equal(r.texto, 'En vivo');
  assert.equal(r.nivel, 0.8); // el máximo queda al 80 % de la altura
  assert.deepEqual(r.valor, { key: 'outletFlow1', texto: '26,10 L/s' });
});

test('red: alarmas solo con la planta en línea; sin estado no se inventa nada', () => {
  const malo = snap({ outletPressure1: sig(90, { unit: 'psi', opMax: 60 }) });
  assert.equal(resumenPlanta(enVivo, malo).texto, '1 alarma');
  const caida: PickerRow = {
    plant,
    status: {
      kind: 'frozen',
      tone: 'muted',
      label: 'Sin datos',
      icon: 'time-outline',
      online: false,
    },
  };
  assert.equal(resumenPlanta(caida, malo).estado, 'sin');
  assert.equal(resumenPlanta({ plant, status: null }, undefined).estado, 'desconocido');
  const integ = resumenPlanta({ plant, status: EN_INTEGRACION_LISTA }, undefined);
  assert.deepEqual([integ.estado, integ.nivel, integ.valor], ['integracion', null, null]);
});

test('red: filtros y conteos («En línea» incluye las que tienen alarma)', () => {
  assert.equal(pasaFiltro('alarma', 'linea'), true);
  assert.equal(pasaFiltro('integracion', 'sin'), false);
  assert.deepEqual(conteosRed(['alarma', 'linea', 'sin', 'integracion', 'desconocido']), {
    todas: 5,
    alarma: 1,
    linea: 2,
    sin: 1,
    integracion: 1,
  });
});
