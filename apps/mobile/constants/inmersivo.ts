import type { NombreTema } from './theme';

/**
 * Experiencia inmersiva: vidrio y luz sobre un fondo propio (oscuro azul noche, claro «porcelana»).
 * El TEXTO sigue usando los tokens del tema (`texto`, `textoSec`, `criticoTexto`…), cuyo contraste
 * ya se comprueba; `vidrioSolido` es el color que resulta del vidrio sobre `fondo`, y `theme.test.ts`
 * comprueba esos tokens también sobre él.
 */
export interface EstiloInmersivo {
  fondo: string;
  luz1: string;
  luz2: string;
  vidrio: string;
  vidrioSolido: string;
  linea: string;
  especular: string;
  sombra: string;
  halo: string;
  alertaLinea: string;
  alertaFondo: string;
  pista: string;
}

export const INMERSIVO: Record<NombreTema, EstiloInmersivo> = {
  oscuro: {
    fondo: '#050B15',
    luz1: 'rgba(31,123,255,0.20)',
    luz2: 'rgba(56,214,255,0.10)',
    vidrio: 'rgba(16,30,52,0.72)',
    vidrioSolido: '#0D192B',
    linea: 'rgba(150,200,255,0.14)',
    especular: 'rgba(255,255,255,0.08)',
    sombra: '0 18px 50px rgba(0,0,0,0.45)',
    halo: 'rgba(56,214,255,0.16)',
    alertaLinea: 'rgba(255,107,115,0.45)',
    alertaFondo: 'rgba(255,90,97,0.10)',
    pista: 'rgba(150,200,255,0.12)',
  },
  claro: {
    fondo: '#E8EDF3',
    luz1: 'rgba(120,180,255,0.35)',
    luz2: 'rgba(255,255,255,0.90)',
    vidrio: 'rgba(255,255,255,0.82)',
    vidrioSolido: '#FBFCFD',
    linea: 'rgba(20,40,70,0.10)',
    especular: 'rgba(255,255,255,1)',
    sombra: '0 14px 34px rgba(30,50,80,0.12), 0 2px 6px rgba(30,50,80,0.06)',
    halo: 'rgba(0,114,163,0.10)',
    alertaLinea: 'rgba(198,45,53,0.35)',
    alertaFondo: 'rgba(198,45,53,0.07)',
    pista: 'rgba(20,40,70,0.08)',
  },
};

/** Degradado de la marca (logo) y de los medidores. */
export const DEGRADADO_MARCA = ['#38D6FF', '#1F5FE0'] as const;
export const DEGRADADO_MEDIDOR = ['#2A7BFF', '#38D6FF'] as const;

/**
 * Login inmersivo: cielo (degradado radial), olas y marca. El texto del héroe va sobre `cielo[1]` y
 * `cielo[2]` (los tonos de detrás del titular); `theme.test.ts` comprueba el contraste ahí.
 */
export interface LoginInmersivo {
  cielo: readonly [string, string, string];
  olas: readonly [string, string, string];
  marca: string;
  brillo: string;
  orbe: readonly [string, string];
  /** Color sólido del mar 3D (three) y de la niebla. */
  mar: number;
  marEmisivo: number;
  niebla: number;
}

export const LOGIN_INMERSIVO: Record<NombreTema, LoginInmersivo> = {
  oscuro: {
    cielo: ['#0E3566', '#04112A', '#020814'],
    olas: ['rgba(56,214,255,0.22)', 'rgba(31,111,229,0.55)', '#1E8FD8'],
    marca: '#FFFFFF',
    brillo: 'rgba(56,214,255,0.55)',
    orbe: ['#1B4F8F', '#061A36'],
    mar: 0x0b4fa0,
    marEmisivo: 0x021a3a,
    niebla: 0x041124,
  },
  claro: {
    cielo: ['#FFFFFF', '#E6F2FC', '#DAECF9'],
    olas: ['rgba(56,180,255,0.20)', 'rgba(31,111,229,0.35)', '#2E9BE6'],
    marca: '#0B1A2E',
    brillo: 'rgba(31,111,229,0.30)',
    orbe: ['#FFFFFF', '#CFE6F8'],
    mar: 0x3aa6e8,
    marEmisivo: 0x0b3e6e,
    niebla: 0xd9ecf8,
  },
};

/** Botón «Ingresar» inmersivo: degradado con texto blanco ≥ 4,5:1 en sus dos extremos. */
export const DEGRADADO_BOTON = ['#1450C0', '#1F64D6'] as const;
