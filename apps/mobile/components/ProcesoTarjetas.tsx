import { memo, useId } from 'react';
import { Text, View } from 'react-native';
import Svg, { Defs, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import type { SignalDto } from '@ptap/shared';
import Ionicons from './AppIcon';
import { Agua } from './DiagramaProceso';
import { Fonts } from '../constants/fonts';
import { INMERSIVO } from '../constants/inmersivo';
import type { Paleta } from '../constants/theme';
import { estilosConTema, useTheme } from '../context/ThemeContext';
import { estadoSenal, estadoTanque } from '../services/card-look';
import {
  capacidadSinConfirmar,
  etiquetasInstrumentos,
  instrumentos,
  nivelTanque,
  rayas,
  type Instrumento,
} from '../services/gemelo';
import type { TankView } from '../services/tanks';
import { formatUnit } from '../services/units';

/**
 * Proceso en bloques: arriba Entrada y Salida con sus caudales y presiones ETIQUETADOS; debajo, una
 * tarjeta por tanque (dibujo con el agua, nombre, nivel, estado y límites). Lo usan el móvil y el
 * escritorio con 3 o más tanques: el diagrama en una sola línea apretaba los tanques y montaba sus
 * etiquetas. Todo es texto en flujo (no SVG posicionado), así que nada puede quedar encima de nada.
 */

const fmt = (n: number) =>
  n.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const TW = 56;
// En escritorio el dibujo es más bajo: la fila de tanques no debe empujar las tiras fuera de vista.
const altoDe = (escritorio: boolean) => (escritorio ? 48 : 76);

export const ProcesoTarjetas = memo(function ProcesoTarjetas({
  entries,
  tanks,
  animar,
  inmersiva,
  porFila,
  escritorio,
}: {
  entries: [string, SignalDto][];
  tanks: readonly TankView[];
  animar: boolean;
  inmersiva: boolean;
  /** Tarjetas de tanque por fila (con un solo tanque, siempre 1). */
  porFila: number;
  /** Bloques en fila con la tubería entre ellos; en móvil van sin tubería. */
  escritorio: boolean;
}) {
  const styles = useStyles();
  const { t } = useTheme();
  const ins = instrumentos(entries, 'inlet');
  const outs = instrumentos(entries, 'outlet');
  const cols = tanks.length === 1 ? 1 : porFila;
  return (
    <View style={styles.raiz}>
      {(ins.length > 0 || outs.length > 0) && (
        <View style={styles.bloques}>
          {/* Sin señales de entrada no hay bloque vacío; la salida sigue a la derecha en escritorio. */}
          {ins.length > 0 && <Bloque titulo="Entrada" lista={ins} inmersiva={inmersiva} />}
          {escritorio && (
            <View
              style={[
                styles.tuberia,
                // Con un solo bloque la tubería ocupa el otro lado: la salida queda a la derecha.
                ins.length > 0 && outs.length > 0 ? { width: 32 } : { flex: 1 },
                { backgroundColor: t.bordeSuave },
              ]}
              accessible={false}
            />
          )}
          {outs.length > 0 && <Bloque titulo="Salida" lista={outs} inmersiva={inmersiva} />}
        </View>
      )}
      {tanks.length > 0 && (
        <View style={styles.rejilla}>
          {tanks.map((tank) => (
            <View key={tank.id} style={[styles.celda, { width: `${100 / cols}%` }]}>
              <TarjetaTanque
                tank={tank}
                animar={animar}
                inmersiva={inmersiva}
                solo={cols === 1}
                alto={altoDe(escritorio)}
                escritorio={escritorio}
              />
            </View>
          ))}
        </View>
      )}
    </View>
  );
});

function Bloque({
  titulo,
  lista,
  inmersiva,
}: {
  titulo: string;
  lista: Instrumento[];
  inmersiva: boolean;
}) {
  const styles = useStyles();
  const { t, nombre } = useTheme();
  const v = INMERSIVO[nombre];
  const etiquetas = etiquetasInstrumentos(lista);
  return (
    <View
      style={[
        styles.bloque,
        inmersiva && { backgroundColor: v.vidrio, borderColor: v.linea, borderRadius: 14 },
      ]}
    >
      <Text style={styles.bloqueTitulo} accessibilityRole="header">
        {titulo}
      </Text>
      <View style={styles.valores}>
        {lista.map((i, k) => {
          const { estado, texto } = estadoSenal(i.s);
          const mal = estado !== 'ok' && estado !== 'sin_dato';
          const color = mal ? t.criticoTexto : estado === 'ok' ? t.enVivo : t.textoSec;
          const valor = typeof i.s.value === 'number' ? fmt(i.s.value) : 'Sin dato';
          const unidad = typeof i.s.value === 'number' ? formatUnit(i.s.unit) : '';
          return (
            <View
              key={i.key}
              style={styles.valor}
              accessible
              accessibilityLabel={`${titulo}, ${etiquetas[k]}: ${valor} ${unidad}, ${texto}`}
            >
              <Text style={styles.valorEtiqueta}>{etiquetas[k]}</Text>
              <Text style={[styles.valorNumero, mal && { color: t.criticoTexto }]}>
                {valor}
                {unidad ? <Text style={styles.valorUnidad}> {unidad}</Text> : null}
              </Text>
              <View style={styles.estadoFila}>
                <Ionicons name={iconoDe(estado)} size={12} color={color} />
                <Text style={[styles.estadoTexto, { color }]}>{texto}</Text>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

function iconoDe(estado: string) {
  if (estado === 'ok') return 'checkmark-circle' as const;
  if (estado === 'sin_dato') return 'help-circle-outline' as const;
  return 'close-circle' as const;
}

function TarjetaTanque({
  tank,
  animar,
  inmersiva,
  solo,
  alto,
  escritorio,
}: {
  tank: TankView;
  animar: boolean;
  inmersiva: boolean;
  solo: boolean;
  alto: number;
  escritorio: boolean;
}) {
  const styles = useStyles();
  const { t, nombre } = useTheme();
  const v = INMERSIVO[nombre];
  const { estado, texto } = estadoTanque(tank);
  const mal = estado === 'fuera';
  const color = mal ? t.criticoTexto : estado === 'ok' ? t.enVivo : t.textoSec;
  const nivel = tank.levelM !== null ? `${fmt(tank.levelM)} m` : 'Sin dato';
  const limites = [
    tank.levelOpMin !== null ? `mín ${fmt(tank.levelOpMin)}` : null,
    tank.levelOpMax !== null ? `máx ${fmt(tank.levelOpMax)}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const sinCapacidad = capacidadSinConfirmar(tank);
  return (
    <View
      style={[
        styles.tanque,
        solo && styles.tanqueSolo,
        escritorio && styles.tanqueEscritorio,
        inmersiva && { backgroundColor: v.vidrio, borderColor: v.linea, borderRadius: 14 },
        mal && { borderColor: t.critico },
      ]}
      accessible
      accessibilityLabel={`${tank.name}: ${nivel}, ${texto}${limites ? `, ${limites}` : ''}${sinCapacidad ? ', capacidad sin confirmar' : ''}`}
    >
      <DibujoTanque tank={tank} animar={animar} inmersiva={inmersiva} mal={mal} alto={alto} t={t} />
      <View style={[styles.tanqueTextos, solo && styles.tanqueTextosSolo]}>
        <Text style={styles.tanqueNombre} numberOfLines={1}>
          {tank.name}
        </Text>
        <Text style={[styles.tanqueNivel, mal && { color: t.criticoTexto }]}>{nivel}</Text>
        <View style={[styles.estadoFila, !solo && styles.centro]}>
          <Ionicons name={iconoDe(estado)} size={12} color={color} />
          <Text style={[styles.estadoTexto, { color }]}>{texto}</Text>
        </View>
        {limites ? (
          <Text style={[styles.tanqueNota, !solo && styles.textoCentro]}>{limites}</Text>
        ) : null}
        {sinCapacidad && (
          <Text style={[styles.tanqueNota, !solo && styles.textoCentro]}>
            capacidad sin confirmar
          </Text>
        )}
      </View>
    </View>
  );
}

/** Tanque dibujado: agua animada al nivel real; sin capacidad confirmada, rayas neutras. */
function DibujoTanque({
  tank,
  animar,
  inmersiva,
  mal,
  alto: TH,
  t,
}: {
  tank: TankView;
  animar: boolean;
  inmersiva: boolean;
  mal: boolean;
  alto: number;
  t: Paleta;
}) {
  const id = useId().replace(/:/g, '');
  const nv = nivelTanque(tank);
  const y = (f: number) => TH - f * TH;
  const sup = nv ? y(nv.agua) : TH;
  return (
    <View style={{ width: TW, height: TH }} accessible={false}>
      <Svg width={TW} height={TH} viewBox={`0 0 ${TW} ${TH}`}>
        {inmersiva && (
          <Defs>
            <LinearGradient id={`${id}agua`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#5BD8FF" />
              <Stop offset="1" stopColor="#1257C9" />
            </LinearGradient>
          </Defs>
        )}
        <Rect x={1} y={1} width={TW - 2} height={TH - 2} rx={6} fill={t.fila} />
        {capacidadSinConfirmar(tank) && (
          <Path d={rayas(3, 3, TW - 6, TH - 6, 7)} stroke={t.textoSec} strokeOpacity={0.45} />
        )}
        {inmersiva && nv && (
          <Rect x={1} y={sup} width={TW - 2} height={TH - 1 - sup} fill={`url(#${id}agua)`} />
        )}
        {nv &&
          [nv.max, nv.min].map(
            (f, k) =>
              f !== null && (
                <Line
                  key={k}
                  x1={1}
                  x2={TW - 1}
                  y1={y(f)}
                  y2={y(f)}
                  stroke={t.alerta}
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                />
              ),
          )}
        <Rect
          x={1}
          y={1}
          width={TW - 2}
          height={TH - 2}
          rx={6}
          fill="none"
          stroke={mal ? t.critico : t.bordeControl}
          strokeWidth={2}
        />
      </Svg>
      {nv && (
        <Agua
          left={2}
          top={sup}
          width={TW - 4}
          height={TH - 2 - sup}
          animar={animar}
          t={t}
          fondo={inmersiva ? 'transparent' : undefined}
        />
      )}
    </View>
  );
}

const useStyles = estilosConTema((t) => ({
  raiz: { gap: 10 },
  bloques: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tuberia: { height: 6, borderRadius: 3 },
  bloque: {
    flex: 1,
    minWidth: 0,
    alignSelf: 'stretch',
    borderWidth: 1,
    borderColor: t.bordeTarjeta,
    backgroundColor: t.fila,
    borderRadius: 8,
    padding: 10,
    gap: 6,
  },
  bloqueTitulo: { fontFamily: Fonts.semibold, fontSize: 13, color: t.textoSec },
  valores: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 8 },
  valor: { minWidth: 110, flexGrow: 1, flexBasis: 110, gap: 1 },
  valorEtiqueta: { fontFamily: Fonts.regular, fontSize: 12, color: t.textoSec },
  valorNumero: {
    fontFamily: Fonts.semibold,
    fontSize: 18,
    lineHeight: 24,
    color: t.texto,
    fontVariant: ['tabular-nums'],
  },
  valorUnidad: { fontFamily: Fonts.regular, fontSize: 12, color: t.textoSec },
  estadoFila: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  estadoTexto: { fontFamily: Fonts.medium, fontSize: 12, flexShrink: 1 },
  centro: { justifyContent: 'center' },
  textoCentro: { textAlign: 'center' },
  rejilla: { flexDirection: 'row', flexWrap: 'wrap', margin: -4 },
  celda: { padding: 4 },
  tanque: {
    flex: 1,
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: t.bordeTarjeta,
    backgroundColor: t.fila,
    borderRadius: 8,
    padding: 10,
  },
  tanqueSolo: { flexDirection: 'row', gap: 14 },
  tanqueEscritorio: { paddingVertical: 8, gap: 4 },
  tanqueTextos: { alignSelf: 'stretch', alignItems: 'center', gap: 1 },
  tanqueTextosSolo: { flex: 1, alignSelf: 'center', alignItems: 'flex-start' },
  tanqueNombre: { fontFamily: Fonts.semibold, fontSize: 13, color: t.texto },
  tanqueNivel: {
    fontFamily: Fonts.semibold,
    fontSize: 20,
    lineHeight: 26,
    color: t.texto,
    fontVariant: ['tabular-nums'],
  },
  tanqueNota: { fontFamily: Fonts.regular, fontSize: 12, color: t.textoSec },
}));
