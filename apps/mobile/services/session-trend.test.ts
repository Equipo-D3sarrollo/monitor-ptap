import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  agregarMuestra,
  escala,
  sinCambios,
  muestras,
  registrarSnapshot,
  rutaTendencia,
} from './session-trend';
import type { PlantSnapshotDto } from './api';

const snap = (sequence: number, value: number | null, state = 'live'): PlantSnapshotDto =>
  ({
    plantId: 'p-test',
    sequence,
    liveness: { state },
    signals: { inletFlow1: { value } },
  }) as unknown as PlantSnapshotDto;

test('tendencia: guarda una muestra por secuencia y nunca con la planta congelada', () => {
  registrarSnapshot(snap(1, 5));
  registrarSnapshot(snap(1, 5));
  registrarSnapshot(snap(2, 6));
  registrarSnapshot(snap(3, 7, 'frozen'));
  registrarSnapshot(snap(4, null));
  assert.deepEqual(muestras('p-test', 'inletFlow1'), [5, 6]);
});

test('tendencia: el búfer descarta las muestras más viejas', () => {
  assert.deepEqual(agregarMuestra([1, 2, 3], 4, 3), [2, 3, 4]);
});

test('tendencia: la escala incluye la franja de rango y el trazo ocupa el ancho', () => {
  const [lo, hi] = escala([5, 6], 4, 9);
  assert.ok(lo < 4 && hi > 9);
  assert.equal(rutaTendencia([], [0, 1], 100, 10), '');
  assert.equal(rutaTendencia([0, 1], [0, 1], 100, 10), 'M0.0 10.0 L100.0 0.0');
});

test('sinCambios: solo con datos y todos iguales', () => {
  assert.equal(sinCambios([]), false);
  assert.equal(sinCambios([3]), false);
  assert.equal(sinCambios([0, 0, 0]), true);
  assert.equal(sinCambios([0, 0.1]), false);
});
