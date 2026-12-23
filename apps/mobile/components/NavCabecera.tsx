import { useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { router, usePathname, type Href } from 'expo-router';
import { Fonts } from '../constants/fonts';
import { useAuth } from '../context/AuthContext';
import { usePlant } from '../context/PlantContext';
import { anilloFoco, enfocado, estilosConTema, useTheme } from '../context/ThemeContext';
import { useSnapshot } from '../hooks/useSnapshot';
import { presentacionDeValvula, valvesFromSnapshot } from '../services/valves';

/**
 * Pestañas de módulos en la cabecera de escritorio web (≥ 1024 px): reemplazan al riel lateral.
 * Mismas rutas que las pestañas de siempre; el Civil no las ve (tampoco veía el riel).
 */
const MODULOS: { ruta: Href; path: string; label: string; icono: string }[] = [
  {
    ruta: '/(app)/tablero',
    path: '/tablero',
    label: 'Tablero',
    // Rejilla con indicador.
    icono: 'M3 4h8v7H3zM13 4h8v4h-8zM13 10h8v10h-8zM3 13h8v7H3zM6 9.5a2 2 0 0 1 2-2',
  },
  {
    ruta: '/(app)/electrovalvulas',
    path: '/electrovalvulas',
    label: 'Válvulas',
    icono: 'M3 15l5-3v6zM21 15l-5-3v6zM8 15h8M12 15V8M8 6h8M12 6V4',
  },
  {
    ruta: '/(app)/reportes',
    path: '/reportes',
    label: 'Reportes',
    // Documento con barras.
    icono: 'M7 3h7l5 5v13H7zM14 3v5h5M10 17v-3M13 17v-5M16 17v-2',
  },
];

/** Válvulas de la planta elegida cuyo estado el PLC no informa («Sin confirmar»). */
function useValvulasSinDato(): number {
  const { selectedPlant } = usePlant();
  const { hasPermission } = useAuth();
  const { data } = useSnapshot(selectedPlant.id, hasPermission('view_dashboard'));
  return useMemo(
    () =>
      valvesFromSnapshot(data && !data.pending ? data : undefined).filter(
        (v) => presentacionDeValvula(v).kind === 'unknown',
      ).length,
    [data],
  );
}

export function NavCabecera() {
  const { t } = useTheme();
  const styles = useStyles();
  const pathname = usePathname();
  const sinDato = useValvulasSinDato();
  return (
    <View role="navigation" aria-label="Módulos" style={styles.grupo}>
      {MODULOS.map((m) => {
        const activa = pathname === m.path;
        const aviso = m.path === '/electrovalvulas' && sinDato > 0;
        const color = activa ? t.enlace : t.textoSec;
        return (
          <Pressable
            key={m.path}
            // Enlace real (<a href>): Ctrl/⌘+clic abre otra pestaña; el clic normal navega en la app.
            {...({ href: m.path } as object)}
            onPress={(e) => {
              const ev = e.nativeEvent as unknown as MouseEvent;
              if (ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
              e.preventDefault();
              router.navigate(m.ruta);
            }}
            role="link"
            aria-current={activa ? 'page' : undefined}
            accessibilityLabel={
              aviso
                ? `${m.label}. ${sinDato} ${sinDato === 1 ? 'válvula' : 'válvulas'} sin dato del PLC`
                : m.label
            }
            style={(estado) => [
              styles.item,
              activa && styles.activa,
              !activa && (estado as { hovered?: boolean }).hovered && styles.hover,
              enfocado(estado) && anilloFoco(t),
            ]}
          >
            <View>
              <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" aria-hidden>
                <Path
                  d={m.icono}
                  stroke={color}
                  strokeWidth={1.8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
              {aviso && <View style={styles.punto} aria-hidden />}
            </View>
            <Text style={[styles.texto, { color }]}>{m.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = estilosConTema((t) => ({
  grupo: {
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: t.bordeSuave,
    backgroundColor: t.fondo,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  activa: { backgroundColor: t.seleccionado, borderColor: t.foco },
  hover: { backgroundColor: t.pulsado },
  texto: { fontFamily: Fonts.semibold, fontSize: 14 },
  punto: {
    position: 'absolute',
    top: -2,
    right: -3,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: t.critico,
  },
}));
