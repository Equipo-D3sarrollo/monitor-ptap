import AsyncStorage from '@react-native-async-storage/async-storage';
import { CLAVE_TEMA, leerPreferencia, type PreferenciaTema } from './theme-prefs';
import {
  CLAVE_EFECTOS,
  CLAVE_EXPERIENCIA,
  leerEfectos,
  leerExperiencia,
  type Experiencia,
  type NivelEfectos,
} from './effects-prefs';

/**
 * Preferencias de apariencia (tema y efectos): localStorage en web, AsyncStorage en Android.
 * Las dos se guardan igual; cada una con su clave y su lector, que convierte lo guardado en un valor
 * válido.
 */

/**
 * Web: lectura SÍNCRONA, para que el primer render ya salga con el valor correcto (sin parpadeo).
 * Android no tiene almacenamiento síncrono: devuelve undefined y se usa la carga asíncrona.
 */
function leerSincrono<T>(
  clave: string,
  leer: (raw: string | null) => T,
  plataforma: string,
): T | undefined {
  if (plataforma !== 'web') return undefined;
  try {
    return leer(globalThis.localStorage?.getItem(clave) ?? null);
  } catch {
    return leer(null);
  }
}

async function cargar<T>(
  clave: string,
  leer: (raw: string | null) => T,
  plataforma: string,
): Promise<T> {
  const sync = leerSincrono(clave, leer, plataforma);
  if (sync !== undefined) return sync;
  try {
    return leer(await AsyncStorage.getItem(clave));
  } catch {
    return leer(null);
  }
}

async function guardar(clave: string, valor: string, plataforma: string): Promise<void> {
  try {
    if (plataforma === 'web') globalThis.localStorage?.setItem(clave, valor);
    else await AsyncStorage.setItem(clave, valor);
  } catch {
    // Sin almacenamiento (modo privado, cuota): vale para esta sesión y ya.
  }
}

export const preferenciaSincrona = (plataforma: string): PreferenciaTema | undefined =>
  leerSincrono(CLAVE_TEMA, leerPreferencia, plataforma);
export const cargarPreferencia = (plataforma: string): Promise<PreferenciaTema> =>
  cargar(CLAVE_TEMA, leerPreferencia, plataforma);
export const guardarPreferencia = (pref: PreferenciaTema, plataforma: string): Promise<void> =>
  guardar(CLAVE_TEMA, pref, plataforma);

// Efectos: en Android solo deciden si el agua del diagrama se anima, pero también se guardan.
export const efectosSincronos = (plataforma: string): NivelEfectos | undefined =>
  leerSincrono(CLAVE_EFECTOS, leerEfectos, plataforma);
export const cargarEfectos = (plataforma: string): Promise<NivelEfectos> =>
  cargar(CLAVE_EFECTOS, leerEfectos, plataforma);
export const guardarEfectos = (nivel: NivelEfectos, plataforma: string): Promise<void> =>
  guardar(CLAVE_EFECTOS, nivel, plataforma);

// Experiencia: también la usa Android, así que tiene lectura asíncrona como el tema.
export const experienciaSincrona = (plataforma: string): Experiencia | undefined =>
  leerSincrono(CLAVE_EXPERIENCIA, (raw) => leerExperiencia(raw, plataforma), plataforma);
export const cargarExperiencia = (plataforma: string): Promise<Experiencia> =>
  cargar(CLAVE_EXPERIENCIA, (raw) => leerExperiencia(raw, plataforma), plataforma);
export const guardarExperiencia = (e: Experiencia, plataforma: string): Promise<void> =>
  guardar(CLAVE_EXPERIENCIA, e, plataforma);
