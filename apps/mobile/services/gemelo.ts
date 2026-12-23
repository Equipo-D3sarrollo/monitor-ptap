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
 * Nombre visible de cada instrumento: «Caudal», «Presión»; si hay dos del mismo tipo en el lado,
 * «Caudal 1», «Caudal 2» (en el orden del snapshot).
 */
export function etiquetasInstrumentos(lista: readonly Instrumento[]): string[] {
  const visto: Record<Instrumento['tag'], number> = { FIT: 0, PIT: 0 };
  return lista.map((i) => {
    const base = i.tag === 'FIT' ? 'Caudal' : 'Presión';
    const total = lista.filter((o) => o.tag === i.tag).length;
    visto[i.tag]++;
    return total > 1 ? `${base} ${visto[i.tag]}` : base;
  });
}

/** Hay nivel pero el máximo del tanque no está confirmado: no se puede dibujar cuánto le cabe. */
export const capacidadSinConfirmar = (tank: TankView) =>
  tank.levelM !== null && tank.levelOpMax === null;

/**
 * Rayas diagonales que llenan el rectángulo (x, y, w, h) sin salirse: relleno neutro para el
 * tanque sin capacidad confirmada (no es agua, es «no se sabe»).
 */
export function rayas(x: number, y: number, w: number, h: number, paso = 8): string {
  const d: string[] = [];
  for (let c = paso; c < w + h; c += paso) {
    const x0 = Math.max(0, c - h);
    const x1 = Math.min(w, c);
    d.push(`M${x + x0} ${y + c - x0}L${x + x1} ${y + c - x1}`);
  }
  return d.join('');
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

/** Onda del mar del login: centro en el plano del agua, momento en que nació y fuerza. */
export interface Onda {
  x: number;
  z: number;
  t0: number;
  amp: number;
}

export const MAX_ONDAS = 5;
export const VIDA_ONDA = 3;
export const VEL_ONDA = 6;

/** Agrega una onda; si ya hay `MAX_ONDAS`, sale la más vieja. Quita las que ya se apagaron. */
export function agregarOnda(lista: readonly Onda[], nueva: Onda): Onda[] {
  const vivas = lista.filter((o) => nueva.t0 - o.t0 < VIDA_ONDA);
  return [...vivas, nueva].slice(-MAX_ONDAS);
}

/**
 * Altura que suma una onda a un punto a distancia `d` de su centro, `edad` segundos después de
 * nacer: un anillo que se expande y se apaga. 0 antes de nacer y al terminar su vida.
 */
export function alturaOnda(d: number, edad: number, amp: number): number {
  if (edad < 0 || edad >= VIDA_ONDA) return 0;
  const frente = d - VEL_ONDA * edad;
  return amp * Math.exp(-edad * 1.2) * Math.exp(-(frente * frente) / 4) * Math.cos(frente * 2.2);
}

/** Tamaño en px de una etiqueta HTML del gemelo 3D. */
export interface Caja {
  w: number;
  h: number;
}
/** Esquina superior izquierda, en px sobre el lienzo. */
export interface Ubicacion {
  x: number;
  y: number;
}

const SEPARACION = 8;
const GUIA = 14;
const BORDE = 6;

/**
 * Coloca las etiquetas del gemelo 3D sin que se crucen:
 *  - instrumentos de entrada en una columna a la izquierda y los de salida a la derecha, cada uno a
 *    la altura de su baliza, empujados hacia abajo si se tocan;
 *  - una por tanque, centrada sobre su techo y dentro del hueco entre las columnas; si choca con la
 *    vecina sube a la fila siguiente (alturas alternas).
 * Devuelve también el espacio que hace falta sobre los techos y a cada lado, para que la escena
 * encuadre los tanques dentro de lo que queda libre.
 */
export function colocarEtiquetas(
  tanques: readonly { x: number; y: number; caja: Caja }[],
  izq: readonly { y: number; caja: Caja }[],
  der: readonly { y: number; caja: Caja }[],
  ancho: number,
  alto: number,
): {
  tanques: Ubicacion[];
  izq: Ubicacion[];
  der: Ubicacion[];
  reserva: { arriba: number; izq: number; der: number };
} {
  const columnaDe = (l: readonly { caja: Caja }[]) =>
    l.length ? Math.max(...l.map((e) => e.caja.w)) + BORDE + SEPARACION : BORDE;
  const colIzq = columnaDe(izq);
  const colDer = columnaDe(der);

  const columna = (lista: readonly { y: number; caja: Caja }[], xDe: (w: number) => number) => {
    const out: Ubicacion[] = [];
    const orden = lista.map((e, i) => ({ ...e, i })).sort((a, b) => a.y - b.y);
    let fondo = -Infinity;
    for (const e of orden) {
      const y = Math.max(e.y - e.caja.h / 2, fondo + SEPARACION, BORDE);
      out[e.i] = { x: xDe(e.caja.w), y };
      fondo = y + e.caja.h;
    }
    // Si el bloque se sale por abajo, sube entero (sin pasar del borde de arriba).
    const exceso = fondo - (alto - BORDE);
    const subir = orden.length ? Math.min(exceso, out[orden[0].i].y - BORDE) : 0;
    if (subir > 0) out.forEach((u) => (u.y -= subir));
    return out;
  };

  const hMax = Math.max(0, ...tanques.map((t) => t.caja.h));
  const techo = Math.min(...tanques.map((t) => t.y));
  const filas: [number, number][][] = [];
  const pT: Ubicacion[] = [];
  const orden = tanques.map((t, i) => ({ ...t, i })).sort((a, b) => a.x - b.x);
  for (const t of orden) {
    const w = t.caja.w;
    const x = Math.max(colIzq, Math.min(t.x - w / 2, ancho - colDer - w));
    let f = 0;
    while (filas[f]?.some(([a, b]) => x < b + SEPARACION && x + w > a - SEPARACION)) f++;
    (filas[f] ??= []).push([x, x + w]);
    // Alineadas por abajo dentro de su fila.
    pT[t.i] = { x, y: techo - GUIA - t.caja.h - f * (hMax + SEPARACION) };
  }
  const n = filas.length;
  return {
    tanques: pT,
    izq: columna(izq, () => BORDE),
    der: columna(der, (w) => ancho - BORDE - w),
    reserva: {
      arriba: n ? GUIA + n * hMax + (n - 1) * SEPARACION + BORDE : BORDE,
      izq: colIzq,
      der: colDer,
    },
  };
}
