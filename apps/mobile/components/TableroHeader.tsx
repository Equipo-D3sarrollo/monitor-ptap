import type { ReactNode } from 'react';
import { Text, View, useWindowDimensions } from 'react-native';
import Ionicons from './AppIcon';
import { Fonts } from '../constants/fonts';
import { estilosConTema, useTheme } from '../context/ThemeContext';
import type { PlantStatus } from '../services/plant-status';
import { formatSince } from '../services/plant-status';
import { PlantPickerTrigger } from './PlantPicker';

/** Controles en fila para escritorio y apilados en pantallas estrechas. */
const KPI_MIN_WIDTH = 768;
const ALTO_COMPACTO = 800;

export interface HeaderKpi {
  key: string;
  label: string;
  /** Ya formateado. Solo se pasa si el dato existe en el snapshot: nunca un valor de ejemplo. */
  value: string;
  unit?: string;
  color: string;
  alert: boolean;
}

/** Estado y cifras principales sin animación decorativa durante la operación. */
export function TableroHeader({
  plantName,
  status,
  lastChangeAt,
  kpis,
  right,
}: {
  plantName: string;
  /** null = aún sin snapshot: no se afirma ningún estado. */
  status: PlantStatus | null;
  lastChangeAt: string | null;
  kpis: HeaderKpi[];
  /** Controles a la derecha de la fila superior (reloj, densidad). */
  right?: ReactNode;
}) {
  const { t } = useTheme();
  const styles = useStyles();
  const { width, height } = useWindowDimensions();
  const wide = width >= KPI_MIN_WIDTH;
  // Escritorio bajo (p. ej. 1366×768): nombre y estado en una sola línea para que quepan las tiras.
  const bajo = wide && height < ALTO_COMPACTO;
  // Móvil: siempre en una línea (nombre + «En vivo · hh:mm»), sin reloj ni franja de colores.
  const compacto = bajo || !wide;
  const tone = status ? (status.tone === 'ok' ? t.enVivo : t.integracion) : t.integracion;
  const toneText = status?.tone === 'ok' ? t.enVivo : t.textoSec;
  // "Sin datos desde…" ya lleva su hora; a "En vivo"/"Estable" se le añade la del último cambio.
  const since =
    status?.online && lastChangeAt
      ? ` · ${wide ? 'último cambio ' : ''}${formatSince(lastChangeAt)}`
      : '';

  return (
    <View
      style={[
        styles.header,
        wide ? styles.headerWide : styles.headerNarrow,
        bajo && styles.headerBajo,
        !wide && styles.headerMovil,
      ]}
    >
      <View style={[styles.content, wide && styles.contentWide, bajo && styles.contentBajo]}>
        <View style={[styles.identity, compacto && styles.identityBajo]}>
          {!compacto && (
            <View style={styles.brandBar} accessible={false}>
              <View style={[styles.brandSeg, { flex: 55, backgroundColor: t.marca }]} />
              <View style={[styles.brandSeg, { flex: 30, backgroundColor: t.marcaVerde }]} />
              <View style={[styles.brandSeg, { flex: 15, backgroundColor: t.marcaAmarillo }]} />
            </View>
          )}
          <PlantPickerTrigger
            name={plantName}
            textStyle={compacto ? styles.nameBajo : styles.nameWide}
          />
          <View
            style={styles.statusRow}
            accessible
            accessibilityLabel={
              status ? `Estado: ${status.label}${since}` : 'Consultando el estado'
            }
            accessibilityLiveRegion="polite"
          >
            <Ionicons
              name={(status?.icon ?? 'help-circle-outline') as never}
              size={14}
              color={tone}
            />
            <Text style={styles.statusText}>
              <Text style={[styles.statusLabel, { color: toneText }]}>
                {status?.label ?? 'Consultando…'}
              </Text>
              {since}
            </Text>
          </View>
        </View>

        {wide && <View style={styles.controls}>{right}</View>}

        {kpis.length > 0 && (
          <View style={styles.kpis}>
            {kpis.map((k) => (
              <View
                key={k.key}
                style={[styles.kpi, wide && styles.kpiWide, k.alert && styles.kpiAlert]}
                accessible
                accessibilityLabel={`${k.label}: ${k.value}${k.unit ? ` ${k.unit}` : ''}${k.alert ? ', fuera de rango' : ''}`}
              >
                <Text style={styles.kpiLabel}>{k.label}</Text>
                <Text
                  style={[
                    styles.kpiValue,
                    !wide && styles.kpiValueNarrow,
                    { color: k.alert ? t.criticoTexto : k.color },
                  ]}
                >
                  {k.value}
                  {k.unit ? <Text style={styles.kpiUnit}> {k.unit}</Text> : null}
                </Text>
              </View>
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

const useStyles = estilosConTema((t) => ({
  header: {
    backgroundColor: t.panel,
    borderBottomWidth: 1,
    borderBottomColor: t.divisor,
    overflow: 'hidden',
  },
  headerWide: { paddingHorizontal: 32, paddingTop: 20, paddingBottom: 24 },
  headerBajo: { paddingTop: 6, paddingBottom: 6 },
  headerMovil: { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 6 },
  headerNarrow: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 20 },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  content: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 16 },
  contentWide: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  contentBajo: { alignItems: 'center' },
  identityBajo: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 12,
    rowGap: 0,
  },
  identity: { gap: 6, flex: 1, minWidth: 160 },
  brandBar: { flexDirection: 'row', width: 64, height: 4, borderRadius: 2, overflow: 'hidden' },
  brandSeg: { height: '100%' },
  nameWide: { fontSize: 28, lineHeight: 38 },
  nameBajo: { fontSize: 20, lineHeight: 30 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statusText: { fontFamily: Fonts.regular, fontSize: 14, color: t.textoSec, flexShrink: 1 },
  statusLabel: { fontFamily: Fonts.medium },
  kpis: { width: '100%', flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  kpi: {
    minWidth: 88,
    flexGrow: 1,
    flexBasis: 88,
    backgroundColor: t.fondo,
    borderWidth: 1,
    borderColor: t.bordeHoja,
    borderRadius: 14,
    paddingHorizontal: 8,
    paddingVertical: 10,
  },
  kpiWide: { paddingHorizontal: 16 },
  kpiValueNarrow: { fontSize: 18, lineHeight: 26 },
  kpiAlert: { borderColor: t.critico },
  kpiLabel: { fontFamily: Fonts.regular, fontSize: 12, color: t.textoSec },
  kpiValue: {
    fontFamily: Fonts.semibold,
    fontSize: 24,
    lineHeight: 32,
    fontVariant: ['tabular-nums'],
  },
  kpiUnit: { fontFamily: Fonts.regular, fontSize: 13, color: t.textoSec },
}));
