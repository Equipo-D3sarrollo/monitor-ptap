import type { PlantSnapshotDto } from './api';

/**
 * Mini tendencias del tablero operacional. La API NO guarda historial de telemetría: esto es solo
 * lo recibido desde que se abrió la app, en memoria. Se pierde al cerrarla y nunca se presenta como
 * «últimas 24 h».
 */
export const MAX_MUESTRAS = 120;

const muestrasPorClave = new Map<string, number[]>();
const ultimaSecuencia = new Map<string, number>();

/** Agrega `v` al final y descarta las más viejas por encima de `max`. Devuelve un arreglo nuevo. */
export function agregarMuestra(arr: readonly number[], v: number, max = MAX_MUESTRAS): number[] {
  const out = [...arr, v];
  return out.length > max ? out.slice(out.length - max) : out;
}

/**
 * Guarda los valores numéricos del snapshot. Una vez por `sequence` (el tablero re-renderiza más
 * que eso) y nunca con la planta congelada: repetir la última lectura dibujaría una línea plana
 * falsa.
 */
export function registrarSnapshot(snap: PlantSnapshotDto): void {
  if (snap.pending || snap.liveness.state === 'frozen') return;
  if (ultimaSecuencia.get(snap.plantId) === snap.sequence) return;
  ultimaSecuencia.set(snap.plantId, snap.sequence);
  for (const [key, s] of Object.entries(snap.signals)) {
    if (typeof s.value !== 'number' || !Number.isFinite(s.value)) continue;
    const id = `${snap.plantId}:${key}`;
    muestrasPorClave.set(id, agregarMuestra(muestrasPorClave.get(id) ?? [], s.value));
  }
}

export function muestras(plantId: string, key: string): readonly number[] {
  return muestrasPorClave.get(`${plantId}:${key}`) ?? [];
}

/** Escala vertical de la mini gráfica: abarca los datos y la franja de rango, con un poco de aire. */
export function escala(datos: readonly number[], min?: number, max?: number): [number, number] {
  const vals = [...datos, ...(min === undefined ? [] : [min]), ...(max === undefined ? [] : [max])];
  if (vals.length === 0) return [0, 1];
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const aire = (hi - lo) * 0.1 || Math.abs(hi) * 0.1 || 1;
  return [lo - aire, hi + aire];
}

/** `y` en píxeles para `v` dentro de [lo, hi] en un alto `h` (0 arriba). */
export function yDe(v: number, [lo, hi]: [number, number], h: number): number {
  return h - ((v - lo) / (hi - lo)) * h;
}

/** Trazo SVG de la serie: de izquierda a derecha, ocupando todo el ancho `w`. */
export function rutaTendencia(
  datos: readonly number[],
  rango: [number, number],
  w: number,
  h: number,
): string {
  if (datos.length === 0) return '';
  if (datos.length === 1) return `M0 ${yDe(datos[0], rango, h).toFixed(1)} H${w}`;
  return datos
    .map(
      (v, i) =>
        `${i === 0 ? 'M' : 'L'}${((i / (datos.length - 1)) * w).toFixed(1)} ${yDe(v, rango, h).toFixed(1)}`,
    )
    .join(' ');
}

/**
 * Dos o más lecturas y todas iguales (p. ej. un caudal en 0,00 desde que se abrió la app). Con una
 * sola lectura aún no se puede decir que no cambió.
 */
export function sinCambios(datos: readonly number[]): boolean {
  return datos.length > 1 && datos.every((v) => v === datos[0]);
}
