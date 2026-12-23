import type { PlantSnapshotDto } from './api';
import { alarmasDe } from './card-look';
import { instrumentos, nivelTanque } from './gemelo';
import { normalize, type PickerRow } from './plant-picker';
import { dashboardSignals } from './signal-groups';
import { groupTanks, tanksFromSnapshot } from './tanks';
import { formatUnit } from './units';

/**
 * Resumen de cada planta para el panel de plantas de escritorio (lista y mapa 3D). Todo sale del
 * estado de `GET /api/plants` y del snapshot real de la planta; lo que no se sabe queda en null.
 */

export type EstadoRed = 'alarma' | 'linea' | 'sin' | 'integracion' | 'desconocido';

export interface ResumenPlanta {
  estado: EstadoRed;
  /** «3 alarmas», «En vivo», «Sin conexión», «En integración»… */
  texto: string;
  /** Agua del tanque principal (fracción 0–1 de la altura, como `nivelTanque`); null = sin dato. */
  nivel: number | null;
  /** Lectura clave: caudal de salida, si no de entrada, si no la primera presión. */
  valor: { key: string; texto: string } | null;
}

const fmt = (n: number) =>
  n.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function resumenPlanta(row: PickerRow, snap: PlantSnapshotDto | undefined): ResumenPlanta {
  const s = row.status;
  const conDatos = snap && !snap.pending ? snap : undefined;
  const entries = dashboardSignals(conDatos?.signals);
  const propios = groupTanks(tanksFromSnapshot(conDatos)).own;
  const principal = propios.find((k) => nivelTanque(k) !== null);
  const nivel = principal ? nivelTanque(principal)!.agua : null;
  const ins = instrumentos(entries, 'inlet');
  const outs = instrumentos(entries, 'outlet');
  const clave =
    outs.find((i) => i.tag === 'FIT') ?? ins.find((i) => i.tag === 'FIT') ?? [...outs, ...ins][0];
  const valor =
    clave && typeof clave.s.value === 'number' && Number.isFinite(clave.s.value)
      ? { key: clave.key, texto: `${fmt(clave.s.value)} ${formatUnit(clave.s.unit)}`.trim() }
      : null;

  if (!s) return { estado: 'desconocido', texto: 'Sin estado', nivel, valor };
  if (s.kind === 'integration') return { estado: 'integracion', texto: s.label, nivel, valor };
  if (!s.online) return { estado: 'sin', texto: s.label, nivel, valor };
  // Solo con la planta en línea: alarmas de una lectura congelada serían viejas.
  const n = conDatos ? alarmasDe(entries, propios).length : 0;
  if (n > 0)
    return { estado: 'alarma', texto: `${n} ${n === 1 ? 'alarma' : 'alarmas'}`, nivel, valor };
  return { estado: 'linea', texto: s.label, nivel, valor };
}

export type FiltroRed = 'todas' | 'alarma' | 'linea' | 'sin' | 'integracion';

export const FILTROS_RED: { id: FiltroRed; label: string }[] = [
  { id: 'todas', label: 'Todas' },
  { id: 'alarma', label: 'Alarma' },
  { id: 'linea', label: 'En línea' },
  { id: 'sin', label: 'Sin conexión' },
  { id: 'integracion', label: 'Integración' },
];

/** «En línea» incluye las plantas con alarma: siguen conectadas. */
export function pasaFiltro(estado: EstadoRed, filtro: FiltroRed): boolean {
  if (filtro === 'todas') return true;
  if (filtro === 'linea') return estado === 'linea' || estado === 'alarma';
  return estado === filtro;
}

export function conteosRed(estados: readonly EstadoRed[]): Record<FiltroRed, number> {
  const out = { todas: 0, alarma: 0, linea: 0, sin: 0, integracion: 0 };
  for (const f of FILTROS_RED) out[f.id] = estados.filter((e) => pasaFiltro(e, f.id)).length;
  return out;
}

export const coincideNombre = (nombre: string, q: string) =>
  !normalize(q) || normalize(nombre).includes(normalize(q));
