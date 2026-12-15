import type { NombreTema } from '../constants/theme';

/**
 * Preferencia de tema guardada EN EL DISPOSITIVO (no en la cuenta): es una cuestión de pantalla y
 * de luz ambiente, y un mismo usuario puede querer el claro en la laptop y el oscuro en el teléfono.
 *
 * El oscuro es el predeterminado: es la identidad de Aquora y lo que ve quien nunca tocó el botón.
 *
 * «Según el sistema» en Android depende de configuración NATIVA (`userInterfaceStyle: "automatic"`
 * en app.json y `expo-system-ui`): funciona desde la APK 1.4.2, no llega por OTA a las anteriores.
 */
export type PreferenciaTema = NombreTema | 'sistema';

export const CLAVE_TEMA = 'aquora.tema';

/** Lo que se ofrece en el selector. */
export const OPCIONES_DE_TEMA: { id: PreferenciaTema; etiqueta: string }[] = [
  { id: 'oscuro', etiqueta: 'Oscuro' },
  { id: 'claro', etiqueta: 'Claro' },
  { id: 'sistema', etiqueta: 'Según el sistema' },
];

/** Valor guardado → preferencia válida. Cualquier otra cosa (o nada) es el oscuro de siempre. */
export function leerPreferencia(raw: string | null | undefined): PreferenciaTema {
  return raw === 'claro' || raw === 'sistema' ? raw : 'oscuro';
}

/** Tema que se PINTA. `esquema` es lo que dice `useColorScheme()` (o null si no lo sabe). */
export function resolverTema(
  pref: PreferenciaTema,
  esquema: string | null | undefined,
): NombreTema {
  if (pref === 'sistema') return esquema === 'light' ? 'claro' : 'oscuro';
  return pref;
}

/** El botón de la barra alterna entre los dos temas a partir del que se está viendo. */
export function temaAlterno(actual: NombreTema): NombreTema {
  return actual === 'oscuro' ? 'claro' : 'oscuro';
}
