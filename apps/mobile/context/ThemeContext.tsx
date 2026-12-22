import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  Platform,
  StyleSheet,
  useColorScheme,
  type ImageStyle,
  type PressableStateCallbackType,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import * as SystemUI from 'expo-system-ui';
import { TEMAS, type NombreTema, type Paleta } from '../constants/theme';
import { resolverTema, temaAlterno, type PreferenciaTema } from '../services/theme-prefs';
import {
  cargarEfectos,
  cargarExperiencia,
  cargarPreferencia,
  efectosSincronos,
  experienciaSincrona,
  guardarEfectos,
  guardarExperiencia,
  guardarPreferencia,
  preferenciaSincrona,
} from '../services/theme-storage';
import {
  FX,
  animaAgua,
  conAlfa,
  leerEfectos,
  leerExperiencia,
  nivelEfectivo,
  type Experiencia,
  type NivelEfectos,
} from '../services/effects-prefs';
import { useReducedMotion } from '../hooks/useReducedMotion';

interface TemaContexto {
  /** Colores del tema que se está pintando. */
  t: Paleta;
  nombre: NombreTema;
  preferencia: PreferenciaTema;
  setPreferencia: (p: PreferenciaTema) => void;
  /** Botón de la barra: pasa al otro tema (y deja de seguir al sistema, si lo hacía). */
  alternar: () => void;
  /** Nivel de efectos elegido (Ajustes, solo web). */
  efectos: NivelEfectos;
  setEfectos: (n: NivelEfectos) => void;
  /** Nivel que se PINTA: `reducido` fuera de la web o con «reducir movimiento». */
  fx: NivelEfectos;
  /** Agua animada del diagrama (web y Android): no con «Reducido» ni «reducir movimiento». */
  animarAgua: boolean;
  /** Tablero inmersivo u operacional (cabecera y Ajustes). */
  experiencia: Experiencia;
  setExperiencia: (e: Experiencia) => void;
}

/** Fuera del proveedor (tests, pantallas sueltas) todo sigue siendo el oscuro de siempre. */
const OSCURO: TemaContexto = {
  t: TEMAS.oscuro,
  nombre: 'oscuro',
  preferencia: 'oscuro',
  setPreferencia: () => {},
  alternar: () => {},
  efectos: 'reducido',
  setEfectos: () => {},
  fx: 'reducido',
  animarAgua: false,
  experiencia: leerExperiencia(null, Platform.OS),
  setExperiencia: () => {},
};

const Contexto = createContext<TemaContexto>(OSCURO);

/**
 * Tema de la app. Va en la raíz, por encima de todo.
 *
 * - Web: la preferencia se lee de `localStorage` de forma SÍNCRONA en el primer render, así que la
 *   app nunca pinta un tema y luego el otro. (El HTML de producción además fija el fondo antes de
 *   que cargue el JS: ver tools/web/prepare-production.cjs.)
 * - Android: AsyncStorage es asíncrono. Mientras se lee (unos milisegundos) se pinta el oscuro: la
 *   app y el navegador de rutas tienen que estar montados desde el primer render (un aviso push
 *   que abre la app en frío navega enseguida). El splash nativo, retenido en app/_layout.tsx, tapa
 *   ese instante y se oculta aquí en cuanto se conoce la preferencia.
 *
 * El contexto cambia SOLO al cambiar de tema, nunca con los datos de la planta: es el uso que
 * React Native recomienda para un contexto (tema, sesión, idioma).
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preferencia, setPref] = useState<PreferenciaTema | undefined>(() =>
    preferenciaSincrona(Platform.OS),
  );
  const esquema = useColorScheme();
  const [efectos, setEf] = useState<NivelEfectos>(
    () => efectosSincronos(Platform.OS) ?? leerEfectos(null),
  );
  const reducirMovimiento = useReducedMotion();
  const fx = nivelEfectivo(efectos, Platform.OS, reducirMovimiento);
  const animarAgua = animaAgua(efectos, reducirMovimiento);
  const setEfectos = useCallback((n: NivelEfectos) => {
    setEf(n);
    void guardarEfectos(n, Platform.OS);
  }, []);
  const [experiencia, setExp] = useState<Experiencia>(
    () => experienciaSincrona(Platform.OS) ?? leerExperiencia(null, Platform.OS),
  );
  // Android: AsyncStorage es asíncrono; mientras tanto se pintan los valores por defecto.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    let vivo = true;
    void cargarExperiencia(Platform.OS).then((e) => {
      if (vivo) setExp(e);
    });
    void cargarEfectos(Platform.OS).then((n) => {
      if (vivo) setEf(n);
    });
    return () => {
      vivo = false;
    };
  }, []);
  const setExperiencia = useCallback((e: Experiencia) => {
    setExp(e);
    void guardarExperiencia(e, Platform.OS);
  }, []);

  useEffect(() => {
    if (preferencia !== undefined) {
      SplashScreen.hide();
      return;
    }
    let vivo = true;
    void cargarPreferencia(Platform.OS).then((p) => {
      if (vivo) setPref(p);
    });
    return () => {
      vivo = false;
    };
  }, [preferencia]);

  const nombre = resolverTema(preferencia ?? 'oscuro', esquema);

  const setPreferencia = useCallback((p: PreferenciaTema) => {
    setPref(p);
    void guardarPreferencia(p, Platform.OS);
  }, []);
  const alternar = useCallback(() => setPreferencia(temaAlterno(nombre)), [nombre, setPreferencia]);

  // El fondo que hay detrás de la app sigue al tema (también tras alternar). Android: la vista raíz,
  // que se ve al rotar o al volver de segundo plano. Web: el documento y la barra del navegador.
  useEffect(() => {
    const fondo = TEMAS[nombre].fondo;
    if (Platform.OS !== 'web') {
      void SystemUI.setBackgroundColorAsync(fondo).catch(() => {});
      return;
    }
    if (typeof document === 'undefined') return;
    document.documentElement.style.backgroundColor = fondo;
    document.documentElement.style.colorScheme = nombre === 'claro' ? 'light' : 'dark';
    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'theme-color');
      document.head.appendChild(meta);
    }
    meta.setAttribute('content', fondo);
  }, [nombre]);

  const valor = useMemo<TemaContexto>(
    () => ({
      t: TEMAS[nombre],
      nombre,
      preferencia: preferencia ?? 'oscuro',
      setPreferencia,
      alternar,
      efectos,
      setEfectos,
      fx,
      animarAgua,
      experiencia,
      setExperiencia,
    }),
    [
      nombre,
      preferencia,
      setPreferencia,
      alternar,
      efectos,
      setEfectos,
      fx,
      animarAgua,
      experiencia,
      setExperiencia,
    ],
  );

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useTheme(): TemaContexto {
  return useContext(Contexto);
}

/**
 * Hoja de estilos que depende del tema, calculada UNA vez por tema y compartida por todas las
 * instancias del componente: en el tablero hay decenas de tarjetas que se re-renderizan con cada
 * snapshot (~2 s), y crear un `StyleSheet` en cada render sería tirar trabajo.
 *
 *   const useStyles = estilosConTema((t, nombre) => ({ card: { backgroundColor: t.superficie } }));
 *   function Tarjeta() { const s = useStyles(); … }
 */
type Estilos = Record<string, ViewStyle | TextStyle | ImageStyle>;

export function estilosConTema<T extends Estilos>(
  crear: (t: Paleta, nombre: NombreTema) => T,
): () => T {
  const cache: Partial<Record<NombreTema, T>> = {};
  return function useEstilos() {
    const { nombre } = useTheme();
    return (cache[nombre] ??= StyleSheet.create(crear(TEMAS[nombre], nombre)));
  };
}

/**
 * Elevación y halo de los efectos (solo web; en Android y en «Reducido» devuelve `{}`).
 * El halo rojo es solo para un estado fuera de rango, y siempre acompaña al texto que lo dice.
 */
export function sombraFx(
  t: Paleta,
  nombre: NombreTema,
  nivel: NivelEfectos,
  alerta = false,
): ViewStyle {
  const p = FX[nivel];
  if (Platform.OS !== 'web' || p.elevacionBlur === 0) return {};
  const capas = [
    `0 ${p.elevacionY}px ${p.elevacionBlur}px ${conAlfa(t.fxSombra, nombre === 'claro' ? 0.18 : 0.55)}`,
    // Filo claro arriba: en el oscuro la sombra negra casi no se ve, el filo es lo que eleva.
    `inset 0 1px 0 ${conAlfa(t.fxBrillo, nombre === 'claro' ? 0.9 : 0.12)}`,
  ];
  if (alerta && p.halo > 0) capas.push(`0 0 ${p.halo}px ${conAlfa(t.critico, 0.45)}`);
  return { boxShadow: capas.join(', ') } as ViewStyle;
}

/**
 * Sombra de las tarjetas: solo en el claro (en el oscuro el borde ya separa, y una sombra negra
 * sobre azul noche no se ve). Web usa `boxShadow`; Android, `elevation`.
 */
export function sombraTarjeta(nombre: NombreTema): ViewStyle {
  if (nombre === 'oscuro') return {};
  return (
    Platform.select<ViewStyle>({
      web: { boxShadow: '0 1px 2px rgba(14,28,40,0.06), 0 1px 3px rgba(14,28,40,0.08)' },
      default: {
        elevation: 1,
        shadowColor: '#0E1C28',
        shadowOpacity: 0.08,
        shadowRadius: 3,
        shadowOffset: { width: 0, height: 1 },
      },
    }) ?? {}
  );
}

/**
 * Anillo de foco visible en web (2 px del color de foco, separado 2 px). En Android no aplica: el
 * foco de teclado lo dibuja el sistema y la navegación táctil no tiene foco visible.
 */
export function anilloFoco(t: Paleta): ViewStyle {
  if (Platform.OS !== 'web') return {};
  return {
    outlineColor: t.foco,
    outlineStyle: 'solid',
    outlineWidth: 2,
    outlineOffset: 2,
  } as ViewStyle;
}

/**
 * ¿El `Pressable` tiene el foco DE TECLADO? react-native-web marca `focused` también al hacer clic,
 * así que se pregunta al navegador si el elemento activo cumple `:focus-visible` (la misma regla
 * con la que el navegador decide su propio anillo: Tab sí, clic no). En Android, false.
 */
export function enfocado(estado: PressableStateCallbackType): boolean {
  if ((estado as PressableStateCallbackType & { focused?: boolean }).focused !== true) return false;
  try {
    return globalThis.document?.activeElement?.matches(':focus-visible') === true;
  } catch {
    return false; // navegador sin :focus-visible: sin anillo propio, queda el del sistema
  }
}
