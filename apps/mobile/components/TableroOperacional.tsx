import { memo, useState } from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import type { SignalDto } from '@ptap/shared';
import Ionicons from './AppIcon';
import { DashboardWorkspace, RecentActivity } from './DashboardWorkspace';
import { DiagramaProceso } from './DiagramaProceso';
import { Fonts } from '../constants/fonts';
import type { Paleta } from '../constants/theme';
import { anilloFoco, enfocado, estilosConTema, useTheme } from '../context/ThemeContext';
import { alarmasDe, estadoSenal, type EstadoSenal } from '../services/card-look';
import { escala, muestras, rutaTendencia, sinCambios, yDe } from '../services/session-trend';
import type { DashboardSummary } from '../services/signal-groups';
import type { TankView } from '../services/tanks';
import { abreviaturaCalidad, ladoDe, nombreCalidad } from '../services/signal-kind';
import { formatUnit } from '../services/units';

/**
 * Tablero compacto de planta, experiencia operacional: alarmas → proceso + actividad → tiras de
 * señal. Cada señal aparece UNA vez; la tabla completa con búsqueda y filtros sigue disponible
 * detrás de «Ver todas las lecturas».
 */

const fmt = (n: number) =>
  n.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ANCHO_ESCRITORIO = 1024;
const POR_FILA = 6;
const LADOS = [
  ['inlet', 'Entrada'],
  ['outlet', 'Salida'],
  ['process', 'Proceso'],
] as const;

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
  const [verAlarmas, setVerAlarmas] = useState(false);
  const alarmas = alarmasDe(entries, tanks);
  const hayCalidad = entries.some(([k]) => nombreCalidad(k) !== null);
  const grupos = LADOS.map(([id, titulo]) => ({
    id,
    titulo,
    items: entries.filter(([k]) => ladoDe(k) === id),
  })).filter((g) => g.items.length > 0);
  const enRango = summary.total - summary.anomalies - summary.noData;

  const actividad = (
    <View
      style={[
        styles.aside,
        escritorio && styles.asideEscritorio,
        // Con chips de calidad el diagrama necesita el ancho para dejarlos en pocas líneas.
        escritorio && hayCalidad && styles.asideAngosto,
      ]}
    >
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
          {/* Una línea; «Ver todas» la despliega. La lista completa va siempre en el label. */}
          <Text style={styles.franjaTexto} numberOfLines={verAlarmas ? undefined : 1}>
            {alarmas.join('   ·   ')}
          </Text>
          {alarmas.length > 1 && (
            <Pressable
              onPress={() => setVerAlarmas((v) => !v)}
              accessibilityRole="button"
              accessibilityState={{ expanded: verAlarmas }}
              hitSlop={10}
              style={(estado) => [styles.franjaBoton, enfocado(estado) && anilloFoco(t)]}
            >
              <Text style={styles.franjaBotonTexto}>{verAlarmas ? 'Ocultar' : 'Ver todas'}</Text>
            </Pressable>
          )}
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
          <DiagramaProceso
            entries={entries}
            tanks={tanks}
            animar={animar}
            altoMax={escritorio ? (hayCalidad ? 205 : 260) : undefined}
          />
        </View>
        {escritorio && actividad}
      </View>

      <View style={styles.grupos}>
        {grupos.map((g) => {
          // Escritorio: hasta 6 tiras por fila; un grupo corto ocupa solo su parte de la fila.
          const n = Math.min(POR_FILA, g.items.length);
          return (
            <View
              key={g.id}
              style={[styles.grupo, { width: escritorio ? `${(n / POR_FILA) * 100}%` : '100%' }]}
            >
              <Text style={styles.grupoTitulo} accessibilityRole="header">
                {g.titulo}
              </Text>
              <View style={styles.tiras}>
                {g.items.map(([key, s]) => (
                  <View
                    key={key}
                    style={[styles.celda, { width: escritorio ? `${100 / n}%` : '50%' }]}
                  >
                    <TiraSenal plantId={plantId} domainKey={key} s={s} frozen={frozen} />
                  </View>
                ))}
              </View>
            </View>
          );
        })}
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
const HT = 24;

/** «Caudal de entrada» → «Caudal»: dentro del grupo «Entrada» el lado ya se sabe. */
const sinLado = (n: string) => n.replace(/\s+(de\s+(la\s+)?)?(entrada|salida)$/i, '');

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
  const mal = estado !== 'ok' && estado !== 'sin_dato';
  const unidad = formatUnit(s.unit);
  const nombre = s.label ?? domainKey;
  const numero = typeof s.value === 'number';
  const valor = numero
    ? fmt(s.value as number)
    : typeof s.value === 'boolean'
      ? s.value
        ? 'Activo'
        : 'Inactivo'
      : '—';
  const min = typeof s.opMin === 'number' ? fmt(s.opMin) : null;
  const max = typeof s.opMax === 'number' ? fmt(s.opMax) : null;
  const rango =
    min && max ? `rango ${min}–${max}` : min ? `mín ${min}` : max ? `máx ${max}` : 'sin rango';
  const esPresion = unidad === 'psi' && numero;
  const datos = muestras(plantId, domainKey);
  const plana = sinCambios(datos);
  // Pie solo cuando hay algo que decir de la gráfica; el rango y el estado van en el label.
  const pie = frozen
    ? 'datos congelados'
    : plana && !esPresion
      ? 'sin cambios desde que abriste la app'
      : null;
  return (
    <View
      style={styles.tira}
      accessible
      accessibilityLabel={`${nombre}: ${valor}${numero && unidad ? ` ${unidad}` : ''}, ${texto}. ${rango}${plana ? ', sin cambios desde que abriste la app' : ''}`}
    >
      <View style={styles.tiraLinea}>
        <Ionicons name={icono} size={14} color={color} />
        <Text style={styles.tiraNombre} numberOfLines={1}>
          {abreviaturaCalidad(domainKey) ?? sinLado(nombre)}
        </Text>
        <Text style={[styles.tiraValor, mal && { color: t.criticoTexto }]} numberOfLines={1}>
          {valor}
          {numero && unidad ? <Text style={styles.tiraUnidad}> {unidad}</Text> : null}
        </Text>
      </View>
      {esPresion ? (
        <Medidor v={s.value as number} t={t} />
      ) : numero ? (
        <Tendencia datos={datos} min={s.opMin} max={s.opMax} color={color} t={t} />
      ) : null}
      {pie && <Text style={styles.tiraPie}>{pie}</Text>}
    </View>
  );
}

/** Mini tendencia de 24 px con la franja del rango operativo. Solo lo recibido en esta sesión. */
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
  // Todo igual (p. ej. 0,00 fijo): la línea iría pegada a un borde y no se vería; va al medio.
  if (datos.length > 0 && datos.every((v) => v === datos[0])) {
    return (
      <Svg width="100%" height={HT} viewBox={`0 0 ${W} ${HT}`} preserveAspectRatio="none">
        <Line x1={0} x2={W} y1={HT / 2} y2={HT / 2} stroke={color} strokeWidth={2} />
      </Svg>
    );
  }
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

/**
 * Medidor 0–120 psi: arco de fondo completo y arco lleno continuo desde 0 hasta el valor, con la
 * aguja saliendo del centro del arco. Fuera de escala queda en el tope.
 */
function Medidor({ v, t }: { v: number; t: Paleta }) {
  const f = Math.min(1, Math.max(0, v / 120));
  const a = Math.PI * (1 - f);
  const x = (r: number) => 50 + r * Math.cos(a);
  const y = (r: number) => 46 - r * Math.sin(a);
  return (
    <Svg width="100%" height={HT} viewBox="0 0 100 52">
      <Path d="M10 46 A40 40 0 0 1 90 46" stroke={t.bordeSuave} strokeWidth={8} fill="none" />
      {f > 0 && (
        <Path
          d={`M10 46 A40 40 0 0 1 ${x(40).toFixed(2)} ${y(40).toFixed(2)}`}
          stroke={t.aguaSuperficie}
          strokeWidth={8}
          fill="none"
        />
      )}
      <Line
        x1={50}
        y1={46}
        x2={x(30)}
        y2={y(30)}
        stroke={t.texto}
        strokeWidth={2.5}
        strokeLinecap="round"
      />
      <Circle cx={50} cy={46} r={3.5} fill={t.texto} />
    </Svg>
  );
}

const useStyles = estilosConTema((t) => ({
  raiz: { gap: 8, marginBottom: 12 },
  franja: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: t.bannerFondo,
    borderWidth: 1,
    borderColor: t.critico,
    borderRadius: 8,
  },
  franjaBadge: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  franjaBadgeTexto: { fontFamily: Fonts.semibold, fontSize: 12, color: t.bannerTexto },
  franjaBoton: { paddingHorizontal: 4, borderRadius: 4 },
  franjaBotonTexto: {
    fontFamily: Fonts.semibold,
    fontSize: 13,
    color: t.bannerTexto,
    textDecorationLine: 'underline',
  },
  franjaTexto: {
    flex: 1,
    minWidth: 0,
    fontFamily: Fonts.regular,
    fontSize: 13,
    color: t.bannerTexto,
    fontVariant: ['tabular-nums'],
  },
  fila: { gap: 8 },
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
  asideAngosto: { width: 280 },
  estado: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'wrap',
    flexShrink: 1,
  },
  barra: {
    width: 120,
    flexDirection: 'row',
    gap: 2,
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    backgroundColor: t.bordeSuave,
  },
  leyenda: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, flexShrink: 1 },
  leyendaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  leyendaTexto: { fontFamily: Fonts.medium, fontSize: 12, fontVariant: ['tabular-nums'] },
  grupos: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 8 },
  grupo: { gap: 2 },
  grupoTitulo: {
    fontFamily: Fonts.semibold,
    fontSize: 12,
    color: t.textoSec,
    paddingHorizontal: 4,
  },
  tiras: { flexDirection: 'row', flexWrap: 'wrap' },
  celda: { padding: 4 },
  tira: {
    flex: 1,
    backgroundColor: t.superficie,
    borderWidth: 1,
    borderColor: t.bordeTarjeta,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    gap: 3,
  },
  tiraLinea: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  tiraNombre: { flex: 1, minWidth: 0, fontFamily: Fonts.regular, fontSize: 12, color: t.textoSec },
  tiraValor: {
    fontFamily: Fonts.semibold,
    fontSize: 15,
    color: t.texto,
    fontVariant: ['tabular-nums'],
  },
  tiraUnidad: { fontFamily: Fonts.regular, fontSize: 11, color: t.textoSec },
  tiraPie: {
    fontFamily: Fonts.regular,
    fontSize: 11,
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
