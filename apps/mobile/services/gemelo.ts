import type { SignalDto } from '@ptap/shared';
import { directionFor } from './signal-kind';
import type { TankView } from './tanks';

/**
 * Datos del proceso compartidos por el diagrama operacional y los gemelos (SVG y 3D): qué
 * instrumentos hay en cada lado, hasta dónde llega el agua del tanque y a qué ritmo corre el flujo.
 */

export interface Instrumento {
  key: string;
  s: SignalDto;
  tag: 'FIT' | 'PIT';
  num: string;
}

const ES_INSTRUMENTO = /(Flow|Pressure)\d*$/;

/** Caudales (FIT) y presiones (PIT) de un lado, en el orden del snapshot. */
export function instrumentos(
  entries: [string, SignalDto][],
  lado: 'inlet' | 'outlet',
): Instrumento[] {
  return entries
    .filter(([k]) => directionFor(k) === lado && ES_INSTRUMENTO.test(k))
    .map(([key, s]) => ({
      key,
      s,
      tag: key.includes('Flow') ? 'FIT' : 'PIT',
      num: `${lado === 'inlet' ? 'E' : 'S'}${/\d+$/.exec(key)?.[0] ?? '1'}`,
    }));
}

/**
 * Nivel del tanque como fracción de su altura dibujada (0 abajo, 1 arriba). El máximo operativo
 * queda al 80 %: así se ve cuando lo pasa. Sin máximo confirmado o sin lectura: null (no se dibuja
 * agua, sería inventada).
 */
export function nivelTanque(tank: TankView) {
  const max = tank.levelOpMax;
  if (max === null || tank.levelM === null) return null;
  const escala = max * 1.25;
  const f = (v: number) => Math.min(1, Math.max(0, v / escala));
  return {
    agua: f(tank.levelM),
    max: f(max),
    min: tank.levelOpMin !== null ? f(tank.levelOpMin) : null,
    rebose: tank.levelM > max,
  };
}

/**
 * Ritmo del flujo para animar partículas (0–1): 0 si no hay caudal o no hay dato (quietas). Con
 * máximo operativo se compara contra él; sin él, cualquier caudal positivo anima a ritmo medio.
 */
export function ritmoFlujo(s: SignalDto | undefined): number {
  if (!s || typeof s.value !== 'number' || !Number.isFinite(s.value) || s.value <= 0) return 0;
  if (typeof s.opMax !== 'number' || s.opMax <= 0) return 0.5;
  return Math.min(1, 0.2 + 0.8 * (s.value / s.opMax));
}
