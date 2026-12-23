import { memo, useId, useState } from 'react';
import { Platform, Pressable, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import type { SignalDto } from '@ptap/shared';
import Ionicons from './AppIcon';
import { DashboardWorkspace, RecentActivity } from './DashboardWorkspace';
import { ChipsCalidad, DiagramaProceso } from './DiagramaProceso';
import { ProcesoTarjetas } from './ProcesoTarjetas';
import { GemeloPlanta, hayWebGL } from './GemeloPlanta';
import { PanelVidrio } from './PanelVidrio';
import { DEGRADADO_MEDIDOR, INMERSIVO } from '../constants/inmersivo';
import { useCountUp } from '../hooks/useCountUp';
import { FX } from '../services/effects-prefs';
import { Fonts } from '../constants/fonts';
import type { Paleta } from '../constants/theme';
import { anilloFoco, enfocado, estilosConTema, useTheme } from '../context/ThemeContext';
import {
  alarmasDe,
  estadoBreve,
  estadoCorto,
  estadoSenal,
  resumenLecturas,
  type EstadoSenal,
} from '../services/card-look';
import { escala, muestras, rutaTendencia, sinCambios, yDe } from '../services/session-trend';
import type { TankView } from '../services/tanks';
import { abreviaturaCalidad, ladoDe, nombreCalidad } from '../services/signal-kind';
import { formatUnit } from '../services/units';

/**
 * Tablero compacto de planta, experiencia operacional: alarmas → proceso + actividad → tiras de
 * señal. Cada señal aparece UNA vez; la tabla completa con búsqueda y filtros sigue disponible
 * detrás de «Ver todas las lecturas».
 *
 * `inmersiva`: MISMA estructura y datos, otra presentación: paneles de vidrio, gemelo de la planta
 * (3D en web, SVG en Android) en lugar del diagrama, hasta 5 tiras por fila con el nombre en 2
 * líneas y el estado en texto, números que cuentan al cargar y gráficas con degradado.
 */

const fmt = (n: number) =>
  n.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ANCHO_ESCRITORIO = 1024;
const POR_FILA = 6;
const POR_FILA_INMERSIVA = 5;
/** Por debajo de este alto de ventana (escritorio) se quita aire vertical. */
const ALTO_COMPACTO = 800;
/** Con más señales que esto, las tiras pasan a compactas (6 por fila) para caber en 1440×900. */
const MAX_TIRAS_NORMALES = 8;
/** Por debajo de este ancho (móvil) el proceso va en bloques y tarjetas de tanque. */
const ANCHO_MOVIL = 768;
const WEB = Platform.OS === 'web';
const LADOS = [
  ['inlet', 'Entrada'],
  ['outlet', 'Salida'],
  ['process', 'Proceso'],
] as const;

export const TableroOperacional = memo(function TableroOperacional({
  plantId,
  entries,
  tanks,
  frozen,
  animar,
  inmersiva = false,
}: {
  plantId: string;
  entries: [string, SignalDto][];
  tanks: readonly TankView[];
  frozen: boolean;
  animar: boolean;
  inmersiva?: boolean;
}) {
  const { t, nombre, animarAgua } = useTheme();
  const v = INMERSIVO[nombre];
  const compactas = entries.length > MAX_TIRAS_NORMALES;
  const porFila = inmersiva && !compactas ? POR_FILA_INMERSIVA : POR_FILA;
  const Panel = inmersiva ? PanelVidrio : View;
  const styles = useStyles();
  const { width: ancho, height: alto } = useWindowDimensions();
  const escritorio = ancho >= ANCHO_ESCRITORIO;
  // Escritorio bajo (p. ej. 1366×768): menos aire para que las tiras quepan sin scroll.
  const bajo = escritorio && alto < ALTO_COMPACTO;
  const [verTodas, setVerTodas] = useState(false);
  const [verAlarmas, setVerAlarmas] = useState(false);
  const alarmas = alarmasDe(entries, tanks);
  const hayCalidad = entries.some(([k]) => nombreCalidad(k) !== null);
  const grupos = LADOS.map(([id, titulo]) => ({
    id,
    titulo,
    items: entries.filter(([k]) => ladoDe(k) === id),
  })).filter((g) => g.items.length > 0);
  const lecturas = resumenLecturas(entries, tanks);
  const movil = ancho < ANCHO_MOVIL;
  // Gemelo 3D en la experiencia inmersiva de escritorio web, con cualquier número de tanques. Con
  // «Reducido», «reducir movimiento» o sin WebGL, igual que en operacional y en
  // móvil, 3+ tanques van en tarjetas: en una sola línea plana sus etiquetas se montaban.
  const gemelo3D = inmersiva && !movil && animarAgua && hayWebGL();
  const enTarjetas = movil || (tanks.length >= 3 && !gemelo3D);
  const chipsCalidad = hayCalidad && (!inmersiva || !compactas) && (
    <ChipsCalidad
      calidad={entries.filter(([k]) => nombreCalidad(k) !== null)}
      compacto={!escritorio}
    />
  );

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
    <View style={[styles.raiz, bajo && { gap: 6 }]}>
      {alarmas.length > 0 && (
        <View
          style={[
            styles.franja,
            bajo && { paddingVertical: 5 },
            inmersiva && {
              backgroundColor: v.alertaFondo,
              borderColor: v.alertaLinea,
              borderRadius: 14,
            },
          ]}
          accessibilityRole="summary"
          accessibilityLabel={`${alarmas.length} alarmas. ${alarmas.join('. ')}`}
        >
          <View style={styles.franjaBadge}>
            <Ionicons
              name="close-circle"
              size={14}
              color={inmersiva ? t.criticoTexto : t.bannerTexto}
            />
            <Text style={[styles.franjaBadgeTexto, inmersiva && { color: t.criticoTexto }]}>
              {alarmas.length} {alarmas.length === 1 ? 'alarma' : 'alarmas'}
            </Text>
          </View>
          {/* Una línea; «Ver todas» la despliega. La lista completa va siempre en el label. */}
          <Text
            style={[styles.franjaTexto, inmersiva && { color: t.texto }]}
            numberOfLines={verAlarmas ? undefined : 1}
          >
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
              <Text style={[styles.franjaBotonTexto, inmersiva && { color: t.enlace }]}>
                {verAlarmas ? 'Ocultar' : 'Ver todas'}
              </Text>
            </Pressable>
          )}
        </View>
      )}

      <View style={[styles.fila, escritorio && styles.filaEscritorio]}>
        <Panel
          style={[
            inmersiva ? styles.panelVidrio : styles.panel,
            styles.proceso,
            bajo && { padding: 10, gap: 6 },
          ]}
        >
          <View style={styles.panelCabecera}>
            <Text style={styles.panelTitulo} accessibilityRole="header">
              Proceso · {entries.length} señales · {tanks.length}{' '}
              {tanks.length === 1 ? 'tanque' : 'tanques'}
            </Text>
            <EstadoSenales {...lecturas} t={t} />
          </View>
          {enTarjetas ? (
            <>
              <ProcesoTarjetas
                entries={entries}
                tanks={tanks}
                animar={animar}
                inmersiva={inmersiva}
                porFila={movil ? 2 : Math.min(4, tanks.length)}
                escritorio={!movil}
              />
              {/* Con tiras compactas cada señal de calidad ya tiene su tira: sin chips repetidos. */}
              {!compactas && chipsCalidad}
            </>
          ) : inmersiva ? (
            <>
              <GemeloPlanta entries={entries} tanks={tanks} animar={animar} />
              {/* Con tiras compactas cada señal de calidad ya tiene su tira: sin chips repetidos,
                  así caben en 1440×900 con el gemelo a su mínimo de 300 px. */}
              {chipsCalidad}
            </>
          ) : (
            <DiagramaProceso
              entries={entries}
              tanks={tanks}
              animar={animar}
              altoMax={escritorio ? (hayCalidad ? 205 : 260) : undefined}
            />
          )}
        </Panel>
        {escritorio && actividad}
      </View>

      <View style={[styles.grupos, compactas && { rowGap: 4 }]}>
        {grupos.map((g) => {
          // Escritorio: hasta 6 tiras por fila (5 en inmersiva); un grupo corto ocupa solo su parte.
          const n = Math.min(porFila, g.items.length);
          return (
            <View
              key={g.id}
              style={[styles.grupo, { width: escritorio ? `${(n / porFila) * 100}%` : '100%' }]}
            >
              <Text style={styles.grupoTitulo} accessibilityRole="header">
                {g.titulo}
              </Text>
              <View style={styles.tiras}>
                {g.items.map(([key, s]) => (
                  <View
                    key={key}
                    style={[
                      styles.celda,
                      compactas && { padding: 3 },
                      { width: escritorio ? `${100 / n}%` : '50%' },
                    ]}
                  >
                    <TiraSenal
                      plantId={plantId}
                      domainKey={key}
                      s={s}
                      frozen={frozen}
                      inmersiva={inmersiva}
                      compacta={compactas}
                    />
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
      accessibilityLabel={`Estado de las lecturas (señales y tanques): ${enRango} en rango, ${fuera} fuera, ${sinDato} sin dato`}
    >
      <View style={styles.barra}>
        {partes
          .filter((p) => p.n > 0)
          .map((p) => (
            <View key={p.texto} style={{ flex: p.n, backgroundColor: p.color }} />
          ))}
      </View>
      <View style={styles.leyenda}>
        {partes.map((p, k) => (
          <View key={p.texto} style={styles.leyendaItem}>
            {k > 0 && <Text style={styles.leyendaSeparador}>·</Text>}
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
  inmersiva,
  compacta,
}: {
  plantId: string;
  domainKey: string;
  s: SignalDto;
  frozen: boolean;
  inmersiva: boolean;
  /** Muchas señales: nombre en 1 línea (completo en tooltip y label), valor + estado, gráfica 20 px. */
  compacta: boolean;
}) {
  const { t, fx } = useTheme();
  const styles = useStyles();
  const { estado, texto } = estadoSenal(s);
  const { icono, color } = aspecto(estado, t);
  const mal = estado !== 'ok' && estado !== 'sin_dato';
  const unidad = formatUnit(s.unit);
  const nombre = s.label ?? domainKey;
  const numero = typeof s.value === 'number';
  // Solo se muestra contando; el label accesible usa el valor real.
  const contado = useCountUp(numero ? (s.value as number) : 0, inmersiva ? FX[fx].conteoMs : 0);
  const valor = numero
    ? fmt(contado)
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
  const Caja = inmersiva ? PanelVidrio : View;
  const label = `${nombre}: ${numero ? fmt(s.value as number) : valor}${numero && unidad ? ` ${unidad}` : ''}, ${texto}. ${rango}${plana ? ', sin cambios desde que abriste la app' : ''}${frozen ? ', datos congelados' : ''}`;
  const grafica = esPresion ? (
    <Medidor v={s.value as number} t={t} degradado={inmersiva} alto={compacta ? 20 : undefined} />
  ) : numero ? (
    <Tendencia
      datos={datos}
      min={s.opMin}
      max={s.opMax}
      color={color}
      t={t}
      area={inmersiva}
      alto={compacta ? 20 : HT}
    />
  ) : null;

  if (compacta) {
    return (
      <Caja
        {...(inmersiva ? { inclinable: true } : {})}
        style={
          inmersiva ? styles.tiraVidrioCompacta : [styles.tira, { paddingVertical: 5, gap: 1 }]
        }
        accessible
        accessibilityLabel={label}
      >
        <View style={styles.tiraLinea}>
          <Ionicons name={icono} size={14} color={color} />
          <Text
            style={[styles.tiraNombre, styles.lineaJusta]}
            numberOfLines={1}
            // Web: el nombre completo en el tooltip (el label accesible ya lo lleva).
            ref={(n) => {
              if (WEB && n) (n as unknown as HTMLElement).title = nombre;
            }}
          >
            {sinLado(nombre)}
          </Text>
        </View>
        <View style={styles.tiraLinea}>
          <Text
            // El valor nunca se corta: si falta sitio, cede el estado.
            style={[styles.tiraValor, styles.tiraValorCompacto, mal && { color: t.criticoTexto }]}
            numberOfLines={1}
          >
            {valor}
            {numero && unidad ? <Text style={styles.tiraUnidad}> {unidad}</Text> : null}
          </Text>
          <Text style={[styles.tiraEstado, styles.tiraEstadoDerecha, { color }]} numberOfLines={1}>
            {estadoBreve(s)}
          </Text>
        </View>
        {grafica}
      </Caja>
    );
  }

  return (
    <Caja
      {...(inmersiva ? { inclinable: true } : {})}
      style={inmersiva ? styles.tiraVidrio : styles.tira}
      accessible
      accessibilityLabel={label}
    >
      {inmersiva && (
        // Nombre en su propia línea (hasta 2): así no se parte a mitad de palabra junto al valor.
        <View style={styles.tiraLinea}>
          <Ionicons name={icono} size={14} color={color} />
          <Text style={styles.tiraNombre} numberOfLines={2}>
            {sinLado(nombre)}
          </Text>
        </View>
      )}
      <View style={styles.tiraLinea}>
        {!inmersiva && (
          <>
            <Ionicons name={icono} size={14} color={color} />
            <Text style={styles.tiraNombre} numberOfLines={1}>
              {abreviaturaCalidad(domainKey) ?? sinLado(nombre)}
            </Text>
          </>
        )}
        <Text
          style={[
            styles.tiraValor,
            inmersiva && styles.tiraValorGrande,
            mal && { color: t.criticoTexto },
          ]}
          numberOfLines={1}
        >
          {valor}
          {numero && unidad ? <Text style={styles.tiraUnidad}> {unidad}</Text> : null}
        </Text>
      </View>
      {inmersiva && (
        <Text style={[styles.tiraEstado, { color }]} numberOfLines={1}>
          {estadoCorto(s)}
        </Text>
      )}
      {grafica}
      {pie && <Text style={styles.tiraPie}>{pie}</Text>}
    </Caja>
  );
}

/** Mini tendencia de 24 px con la franja del rango operativo. Solo lo recibido en esta sesión. */
function Tendencia({
  datos,
  min,
  max,
  color,
  t,
  area = false,
  alto: HT = 24,
}: {
  datos: readonly number[];
  min?: number;
  max?: number;
  color: string;
  t: Paleta;
  area?: boolean;
  alto?: number;
}) {
  const id = `tend${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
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
      {area && datos.length > 1 && (
        <>
          <Defs>
            <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={color} stopOpacity={0.45} />
              <Stop offset="1" stopColor={color} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Path
            d={`${rutaTendencia(datos, r, W, HT)} L${W} ${HT} L0 ${HT} Z`}
            fill={`url(#${id})`}
          />
        </>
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
function Medidor({
  v,
  t,
  degradado = false,
  alto,
}: {
  v: number;
  t: Paleta;
  degradado?: boolean;
  /** Alto fijo (tira compacta): sin la escala 0/120 a los lados. */
  alto?: number;
}) {
  const id = `med${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const f = Math.min(1, Math.max(0, v / 120));
  const a = Math.PI * (1 - f);
  const x = (r: number) => 50 + r * Math.cos(a);
  const y = (r: number) => 46 - r * Math.sin(a);
  const conEscala = degradado && alto === undefined;
  const arco = (
    <Svg
      width={conEscala ? undefined : '100%'}
      height={alto ?? (degradado ? 32 : HT)}
      viewBox="0 0 100 52"
      style={conEscala ? { flex: 1 } : undefined}
    >
      {degradado && (
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={DEGRADADO_MEDIDOR[0]} />
            <Stop offset="1" stopColor={DEGRADADO_MEDIDOR[1]} />
          </LinearGradient>
        </Defs>
      )}
      <Path d="M10 46 A40 40 0 0 1 90 46" stroke={t.bordeSuave} strokeWidth={8} fill="none" />
      {f > 0 && (
        <Path
          d={`M10 46 A40 40 0 0 1 ${x(40).toFixed(2)} ${y(40).toFixed(2)}`}
          stroke={degradado ? `url(#${id})` : t.aguaSuperficie}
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
  if (!conEscala) return arco;
  // Escala visible a los lados del arco (en el SVG quedaría ilegible a este tamaño).
  const escalaTexto = { fontFamily: Fonts.regular, fontSize: 11, color: t.textoSec };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4 }}>
      <Text style={escalaTexto}>0</Text>
      {arco}
      <Text style={escalaTexto}>120</Text>
    </View>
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
  panelVidrio: { padding: 14, gap: 8 },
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
  leyenda: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 6, rowGap: 2, flexShrink: 1 },
  leyendaSeparador: { fontFamily: Fonts.medium, fontSize: 12, color: t.textoSec, marginRight: 2 },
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
  tiraVidrio: { flex: 1, paddingHorizontal: 10, paddingVertical: 8, gap: 3 },
  tiraValorGrande: { fontSize: 20 },
  tiraEstado: { fontFamily: Fonts.medium, fontSize: 11 },
  tiraEstadoDerecha: { marginLeft: 'auto', flexShrink: 1, minWidth: 0 },
  tiraValorCompacto: { flexShrink: 0, fontSize: 14, lineHeight: 18 },
  lineaJusta: { lineHeight: 16 },
  tiraVidrioCompacta: { flex: 1, paddingHorizontal: 10, paddingVertical: 5, gap: 1 },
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
