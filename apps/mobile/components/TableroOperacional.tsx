import { memo, useState } from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Line, Path, Rect } from 'react-native-svg';
import type { SignalDto } from '@ptap/shared';
import Ionicons from './AppIcon';
import { DashboardWorkspace, RecentActivity } from './DashboardWorkspace';
import { DiagramaProceso } from './DiagramaProceso';
import { Fonts } from '../constants/fonts';
import type { Paleta } from '../constants/theme';
import { anilloFoco, enfocado, estilosConTema, useTheme } from '../context/ThemeContext';
import { alarmasDe, estadoSenal, type EstadoSenal } from '../services/card-look';
import { escala, muestras, rutaTendencia, yDe } from '../services/session-trend';
import type { DashboardSummary } from '../services/signal-groups';
import type { TankView } from '../services/tanks';
import { formatUnit } from '../services/units';

/**
 * Tablero compacto de planta, experiencia operacional: alarmas → proceso + actividad → tiras de
 * señal. Cada señal aparece UNA vez; la tabla completa con búsqueda y filtros sigue disponible
 * detrás de «Ver todas las lecturas».
 */

const fmt = (n: number) =>
  n.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ANCHO_ESCRITORIO = 1024;

export const TableroOperacional = memo(function TableroOperacional({
  plantId,
  entries,
  tanks,
  summary,
  frozen,
  animar,
}: {
  plantId: string;
  entries: [string, SignalDto][];
  tanks: readonly TankView[];
  summary: DashboardSummary;
  frozen: boolean;
  animar: boolean;
}) {
  const { t } = useTheme();
  const styles = useStyles();
  const ancho = useWindowDimensions().width;
  const escritorio = ancho >= ANCHO_ESCRITORIO;
  const [verTodas, setVerTodas] = useState(false);
  const alarmas = alarmasDe(entries, tanks);
  const enRango = summary.total - summary.anomalies - summary.noData;

  const actividad = (
    <View style={[styles.aside, escritorio && styles.asideEscritorio]}>
      <RecentActivity plantId={plantId} max={escritorio ? 2 : 4} />
    </View>
  );

  return (
    <View style={styles.raiz}>
      {alarmas.length > 0 && (
        <View
          style={styles.franja}
          accessibilityRole="summary"
          accessibilityLabel={`${alarmas.length} alarmas. ${alarmas.join('. ')}`}
        >
          <View style={styles.franjaBadge}>
            <Ionicons name="close-circle" size={14} color={t.bannerTexto} />
            <Text style={styles.franjaBadgeTexto}>
              {alarmas.length} {alarmas.length === 1 ? 'alarma' : 'alarmas'}
            </Text>
          </View>
          {alarmas.map((a) => (
            <Text key={a} style={styles.franjaTexto}>
              {a}
            </Text>
          ))}
        </View>
      )}

      <View style={[styles.fila, escritorio && styles.filaEscritorio]}>
        <View style={[styles.panel, styles.proceso]}>
          <View style={styles.panelCabecera}>
            <Text style={styles.panelTitulo} accessibilityRole="header">
              Proceso · {entries.length} señales · {tanks.length}{' '}
              {tanks.length === 1 ? 'tanque' : 'tanques'}
            </Text>
            <EstadoSenales
              enRango={enRango}
              fuera={summary.anomalies}
              sinDato={summary.noData}
              t={t}
            />
          </View>
          <DiagramaProceso entries={entries} tanks={tanks} animar={animar} />
        </View>
        {escritorio && actividad}
      </View>

      <View style={styles.tiras} accessibilityLabel="Señales de la planta">
        {entries.map(([key, s]) => (
          <View
            key={key}
            style={[styles.celda, escritorio ? styles.celdaEscritorio : styles.celdaMovil]}
          >
            <TiraSenal plantId={plantId} domainKey={key} s={s} frozen={frozen} />
          </View>
        ))}
      </View>

      {!escritorio && actividad}

      <Pressable
        onPress={() => setVerTodas((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded: verTodas }}
        style={(estado) => [styles.boton, enfocado(estado) && anilloFoco(t)]}
      >
        <Ionicons name={verTodas ? 'chevron-up' : 'list-outline'} size={18} color={t.enlace} />
        <Text style={styles.botonTexto}>
          {verTodas ? 'Ocultar la tabla de lecturas' : 'Ver todas las lecturas'}
        </Text>
      </Pressable>
      {verTodas && (
        <DashboardWorkspace entries={entries} frozen={frozen} plantId={plantId} soloLecturas />
      )}
    </View>
  );
});

/** Icono y color de cada estado: el color nunca va solo. */
function aspecto(estado: EstadoSenal, t: Paleta) {
  switch (estado) {
    case 'ok':
      return { icono: 'checkmark-circle' as const, color: t.enVivo };
    case 'sin_dato':
      return { icono: 'help-circle-outline' as const, color: t.textoSec };
    default:
      return { icono: 'close-circle' as const, color: t.criticoTexto };
  }
}

function EstadoSenales({
  enRango,
  fuera,
  sinDato,
  t,
}: {
  enRango: number;
  fuera: number;
  sinDato: number;
  t: Paleta;
}) {
  const styles = useStyles();
  const partes = [
    { n: enRango, color: t.enVivo, texto: 'en rango', icono: 'checkmark-circle' as const },
    { n: fuera, color: t.criticoTexto, texto: 'fuera', icono: 'close-circle' as const },
    { n: sinDato, color: t.textoSec, texto: 'sin dato', icono: 'help-circle-outline' as const },
  ];
  return (
    <View
      style={styles.estado}
      accessible
      accessibilityLabel={`Estado de las señales: ${enRango} en rango, ${fuera} fuera, ${sinDato} sin dato`}
    >
      <View style={styles.barra}>
        {partes
          .filter((p) => p.n > 0)
          .map((p) => (
            <View key={p.texto} style={{ flex: p.n, backgroundColor: p.color }} />
          ))}
      </View>
      <View style={styles.leyenda}>
        {partes.map((p) => (
          <View key={p.texto} style={styles.leyendaItem}>
            <Ionicons name={p.icono} size={14} color={p.color} />
            <Text style={[styles.leyendaTexto, { color: p.color }]}>
              {p.n} {p.texto}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const W = 160;
const HT = 48;

function TiraSenal({
  plantId,
  domainKey,
  s,
  frozen,
}: {
  plantId: string;
  domainKey: string;
  s: SignalDto;
  frozen: boolean;
}) {
  const { t } = useTheme();
  const styles = useStyles();
  const { estado, texto } = estadoSenal(s);
  const { icono, color } = aspecto(estado, t);
  const unidad = formatUnit(s.unit);
  const nombre = s.label ?? domainKey;
  const valor =
    typeof s.value === 'number'
      ? fmt(s.value)
      : typeof s.value === 'boolean'
        ? s.value
          ? 'Activo'
          : 'Inactivo'
        : '—';
  const rango =
    typeof s.opMin === 'number' || typeof s.opMax === 'number'
      ? [
          typeof s.opMin === 'number' ? `mín ${fmt(s.opMin)}` : null,
          typeof s.opMax === 'number' ? `máx ${fmt(s.opMax)}` : null,
        ]
          .filter(Boolean)
          .join(' · ')
      : 'sin rango operativo';
  const esPresion = unidad === 'psi' && typeof s.value === 'number';
  return (
    <View
      style={styles.tira}
      accessible
      accessibilityLabel={`${nombre}: ${valor}${typeof s.value === 'number' && unidad ? ` ${unidad}` : ''}, ${texto}. ${rango}`}
    >
      <View style={styles.tiraCabecera}>
        <Text style={styles.tiraNombre} numberOfLines={2}>
          {nombre}
        </Text>
        <View style={styles.tiraEstado}>
          <Ionicons name={icono} size={13} color={color} />
          <Text style={[styles.tiraEstadoTexto, { color }]}>{texto}</Text>
        </View>
      </View>
      <Text
        style={[
          styles.tiraValor,
          estado !== 'ok' && estado !== 'sin_dato' && { color: t.criticoTexto },
        ]}
      >
        {valor}
        {typeof s.value === 'number' && unidad ? (
          <Text style={styles.tiraUnidad}> {unidad}</Text>
        ) : null}
      </Text>
      {esPresion ? (
        <Medidor v={s.value as number} t={t} />
      ) : typeof s.value === 'number' ? (
        <Tendencia
          datos={muestras(plantId, domainKey)}
          min={s.opMin}
          max={s.opMax}
          color={color}
          t={t}
        />
      ) : null}
      <Text style={styles.tiraPie}>
        {esPresion
          ? `${rango} · escala 0–120 psi`
          : `${rango} · ${frozen ? 'datos congelados' : 'desde que abriste la app'}`}
      </Text>
    </View>
  );
}

/** Mini tendencia con la franja del rango operativo. Solo lo recibido en esta sesión. */
function Tendencia({
  datos,
  min,
  max,
  color,
  t,
}: {
  datos: readonly number[];
  min?: number;
  max?: number;
  color: string;
  t: Paleta;
}) {
  const r = escala(datos, min, max);
  const banda =
    min !== undefined || max !== undefined
      ? { y: yDe(max ?? r[1], r, HT), h: yDe(min ?? r[0], r, HT) - yDe(max ?? r[1], r, HT) }
      : null;
  return (
    <Svg width="100%" height={HT} viewBox={`0 0 ${W} ${HT}`} preserveAspectRatio="none">
      {banda && (
        <Rect
          x={0}
          y={banda.y}
          width={W}
          height={Math.max(1, banda.h)}
          fill={t.enVivo}
          fillOpacity={0.18}
        />
      )}
      {datos.length > 0 ? (
        <Path d={rutaTendencia(datos, r, W, HT)} stroke={color} strokeWidth={1.8} fill="none" />
      ) : (
        <Line x1={0} x2={W} y1={HT / 2} y2={HT / 2} stroke={t.bordeSuave} strokeDasharray="4 4" />
      )}
    </Svg>
  );
}

/** Medidor 0–120 psi: arco con el valor y aguja. Fuera de escala, la aguja queda en el tope. */
function Medidor({ v, t }: { v: number; t: Paleta }) {
  const a = Math.PI * (1 - Math.min(1, Math.max(0, v / 120)));
  const ex = 80 + 58 * Math.cos(a);
  const ey = 48 - 58 * Math.sin(a);
  return (
    <Svg width="100%" height={HT} viewBox={`0 0 ${W} 52`}>
      <Path d="M22 48 A58 58 0 0 1 138 48" stroke={t.bordeSuave} strokeWidth={7} fill="none" />
      <Path
        d={`M22 48 A58 58 0 0 1 ${ex.toFixed(1)} ${ey.toFixed(1)}`}
        stroke={t.aguaSuperficie}
        strokeWidth={7}
        fill="none"
      />
      <Line
        x1={80}
        y1={48}
        x2={(80 + 46 * Math.cos(a)).toFixed(1)}
        y2={(48 - 46 * Math.sin(a)).toFixed(1)}
        stroke={t.texto}
        strokeWidth={2}
      />
    </Svg>
  );
}

const useStyles = estilosConTema((t) => ({
  raiz: { gap: 12, marginBottom: 12 },
  franja: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    columnGap: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: t.bannerFondo,
    borderWidth: 1,
    borderColor: t.critico,
    borderRadius: 8,
  },
  franjaBadge: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  franjaBadgeTexto: { fontFamily: Fonts.semibold, fontSize: 12, color: t.bannerTexto },
  franjaTexto: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    color: t.bannerTexto,
    fontVariant: ['tabular-nums'],
  },
  fila: { gap: 12 },
  filaEscritorio: { flexDirection: 'row', alignItems: 'stretch' },
  panel: {
    backgroundColor: t.superficie,
    borderWidth: 1,
    borderColor: t.bordeTarjeta,
    borderRadius: 8,
    padding: 12,
    gap: 8,
  },
  proceso: { flex: 1, minWidth: 0 },
  panelCabecera: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 6,
  },
  panelTitulo: { fontFamily: Fonts.semibold, fontSize: 13, color: t.texto },
  aside: { gap: 12 },
  asideEscritorio: { width: 340 },
  estado: { gap: 6, minWidth: 220 },
  barra: {
    flexDirection: 'row',
    gap: 2,
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    backgroundColor: t.bordeSuave,
  },
  leyenda: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  leyendaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  leyendaTexto: { fontFamily: Fonts.medium, fontSize: 12, fontVariant: ['tabular-nums'] },
  tiras: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 },
  celda: { padding: 4 },
  celdaEscritorio: { width: '20%', minWidth: 190 },
  celdaMovil: { width: '50%' },
  tira: {
    flex: 1,
    backgroundColor: t.superficie,
    borderWidth: 1,
    borderColor: t.bordeTarjeta,
    borderRadius: 8,
    padding: 10,
    gap: 4,
  },
  tiraCabecera: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 6,
  },
  tiraNombre: { flex: 1, fontFamily: Fonts.regular, fontSize: 12, color: t.textoSec },
  tiraEstado: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  tiraEstadoTexto: { fontFamily: Fonts.semibold, fontSize: 12 },
  tiraValor: {
    fontFamily: Fonts.semibold,
    fontSize: 22,
    color: t.texto,
    fontVariant: ['tabular-nums'],
  },
  tiraUnidad: { fontFamily: Fonts.regular, fontSize: 12, color: t.textoSec },
  tiraPie: {
    fontFamily: Fonts.regular,
    fontSize: 12,
    color: t.textoSec,
    fontVariant: ['tabular-nums'],
  },
  boton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 8,
    minHeight: 48,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: t.bordeSuave,
    borderRadius: 8,
  },
  botonTexto: { fontFamily: Fonts.medium, fontSize: 14, color: t.enlace },
}));
