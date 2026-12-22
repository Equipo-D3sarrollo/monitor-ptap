/**
 * Nivel de efectos visuales, guardado EN EL DISPOSITIVO junto al tema (`theme-storage.ts`).
 *
 * - `cine`: elevación, halo, inclinación con el puntero y números que cuentan hasta su valor.
 * - `operativo`: elevación, halo y conteo corto; sin inclinación.
 * - `reducido`: el tablero de siempre, sin efectos nuevos.
 *
 * Solo la web pinta efectos de tarjeta. Android usa SIEMPRE `reducido` para ellos; lo único que
 * anima allí es el agua del diagrama (`animaAgua`). «Reducir movimiento» del sistema apaga todo.
 */
export type NivelEfectos = 'cine' | 'operativo' | 'reducido';

export const CLAVE_EFECTOS = 'aquora.efectos';

export const OPCIONES_DE_EFECTOS: { id: NivelEfectos; etiqueta: string; detalle: string }[] = [
  { id: 'cine', etiqueta: 'Cine 3D', detalle: 'Profundidad, halo e inclinación con el puntero.' },
  { id: 'operativo', etiqueta: 'Operativo', detalle: 'Profundidad y halo, sin movimiento extra.' },
  { id: 'reducido', etiqueta: 'Reducido', detalle: 'Sin efectos: el tablero de siempre.' },
];

/** Valor guardado → nivel válido. Sin valor, `operativo`, que es lo que prueba el piloto. */
export function leerEfectos(raw: string | null | undefined): NivelEfectos {
  return raw === 'cine' || raw === 'reducido' ? raw : 'operativo';
}

/** Nivel que se PINTA: fuera de la web o con «reducir movimiento», siempre `reducido`. */
export function nivelEfectivo(
  pref: NivelEfectos,
  plataforma: string,
  reducirMovimiento: boolean,
): NivelEfectos {
  return plataforma !== 'web' || reducirMovimiento ? 'reducido' : pref;
}

/** El agua del diagrama se anima en web y Android, salvo «Reducido» o «reducir movimiento». */
export function animaAgua(pref: NivelEfectos, reducirMovimiento: boolean): boolean {
  return pref !== 'reducido' && !reducirMovimiento;
}

/** Parámetros de cada nivel. Un solo sitio para ajustarlos. */
export interface ParametrosFx {
  /** Sombra de elevación: desplazamiento vertical y difuminado, en px. 0 = sin sombra extra. */
  elevacionY: number;
  elevacionBlur: number;
  /** Halo de estado (fuera de rango): difuminado en px. 0 = sin halo. */
  halo: number;
  /** Inclinación máxima con el puntero, en grados. 0 = sin inclinación. */
  inclinacion: number;
  /** Duración del conteo de los números, en ms. 0 = salta al valor. */
  conteoMs: number;
  /** Sombreado de cilindro en el tanque. */
  cilindro: boolean;
}

export const FX: Record<NivelEfectos, ParametrosFx> = {
  cine: {
    elevacionY: 10,
    elevacionBlur: 28,
    halo: 18,
    inclinacion: 6,
    conteoMs: 700,
    cilindro: true,
  },
  operativo: {
    elevacionY: 4,
    elevacionBlur: 14,
    halo: 10,
    inclinacion: 0,
    conteoMs: 300,
    cilindro: true,
  },
  reducido: {
    elevacionY: 0,
    elevacionBlur: 0,
    halo: 0,
    inclinacion: 0,
    conteoMs: 0,
    cilindro: false,
  },
};

/** `#RRGGBB` + opacidad → `rgba(...)`, para sombras y halos hechos con los tokens del tema. */
export function conAlfa(hex: string, alfa: number): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `rgba(${r},${g},${b},${alfa})`;
}

/**
 * Experiencia del tablero: `inmersiva` (gemelo de la planta, vidrio y luz) u `operacional` (tablero
 * compacto tipo SCADA: alarmas, diagrama de proceso y tiras de señal). Se elige aparte del tema y
 * se guarda igual. Sin valor guardado: web inmersiva (gemelo 3D) y Android operacional; las dos se
 * pueden elegir en ambas plataformas (en Android la inmersiva usa el gemelo en SVG).
 */
export type Experiencia = 'inmersiva' | 'operacional';

export const CLAVE_EXPERIENCIA = 'aquora.experiencia';

export const OPCIONES_DE_EXPERIENCIA: { id: Experiencia; etiqueta: string; detalle: string }[] = [
  {
    id: 'inmersiva',
    etiqueta: 'Inmersiva',
    detalle: 'Gemelo de la planta, vidrio y luz (3D en web).',
  },
  {
    id: 'operacional',
    etiqueta: 'Operacional',
    detalle: 'Alarmas, proceso y señales en una sola pantalla.',
  },
];

export function leerExperiencia(raw: string | null | undefined, plataforma: string): Experiencia {
  if (raw === 'inmersiva' || raw === 'operacional') return raw;
  return plataforma === 'web' ? 'inmersiva' : 'operacional';
}
