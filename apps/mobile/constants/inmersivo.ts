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
