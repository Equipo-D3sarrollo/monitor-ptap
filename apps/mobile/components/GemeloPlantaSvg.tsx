import { memo, useEffect, useState } from 'react';
import { Animated, Easing, Platform, View } from 'react-native';
import Svg, {
  Defs,
  Line,
  LinearGradient,
  Path,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import type { SignalDto } from '@ptap/shared';
import { Fonts } from '../constants/fonts';
import type { Paleta } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import { estadoCorto, estadoSenal } from '../services/card-look';
import {
  capacidadSinConfirmar,
  instrumentos,
  nivelTanque,
  rayas,
  type Instrumento,
} from '../services/gemelo';
import type { TankView } from '../services/tanks';
import { formatUnit } from '../services/units';
import { Agua } from './DiagramaProceso';

/**
 * Gemelo de la planta en SVG (experiencia inmersiva en Android y en web angosta o sin WebGL):
 * valores de entrada a la izquierda, tanque(s) de vidrio en el centro y salida a la derecha. Ola,
 * burbujas y, si pasa del máximo, anillo rojo y goteo por el borde; todo quieto si `animar` es falso.
 */

const W = 358;
const H = 210;
const TOP = 40;
const BOT = 168;
const PIPE_Y = 150;
const ZONA = [126, 232] as const;
const fmt = (n: number) =>
  n.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const NATIVO = Platform.OS !== 'web';

export interface PropsGemelo {
  entries: [string, SignalDto][];
  tanks: readonly TankView[];
  animar: boolean;
}

function mal(s: SignalDto) {
  const { estado } = estadoSenal(s);
  return estado !== 'ok' && estado !== 'sin_dato';
}
const valor = (s: SignalDto) => (typeof s.value === 'number' ? fmt(s.value) : '—');

export const GemeloPlantaSvg = memo(function GemeloPlantaSvg({
  entries,
  tanks,
  animar,
}: PropsGemelo) {
  const { t, nombre } = useTheme();
  const [ancho, setAncho] = useState(0);
  const s = ancho / W;
  const ins = instrumentos(entries, 'inlet');
  const outs = instrumentos(entries, 'outlet');

  const n = Math.max(1, tanks.length);
  const hueco = 8;
  const tw = Math.min(78, (ZONA[1] - ZONA[0] - (n - 1) * hueco) / n);
  const x0 = (ZONA[0] + ZONA[1]) / 2 - (n * tw + (n - 1) * hueco) / 2;
  const tx = (j: number) => x0 + j * (tw + hueco);
  const tubo = nombre === 'oscuro' ? '#2A4A70' : '#B8C6D6';

  const resumen = [
    lado('Entrada', ins),
    ...tanks.map(
      (k) =>
        `${k.name} ${k.levelM !== null ? `${fmt(k.levelM)} m` : 'sin dato'}${nivelTanque(k)?.rebose ? ', sobre el máximo' : ''}`,
    ),
    lado('Salida', outs),
  ].join('. ');

  return (
    <View
      style={{ width: '100%', aspectRatio: W / H }}
      onLayout={(e) => setAncho(e.nativeEvent.layout.width)}
      accessible
      accessibilityRole="image"
      accessibilityLabel={resumen}
    >
      <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`}>
        <Defs>
          <LinearGradient id="gemeloAgua" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#5BD8FF" />
            <Stop offset="1" stopColor="#1257C9" />
          </LinearGradient>
          <LinearGradient id="gemeloBrillo" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0} />
            <Stop offset="0.3" stopColor="#FFFFFF" stopOpacity={0.18} />
            <Stop offset="0.45" stopColor="#FFFFFF" stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Path
          d={`M10 ${PIPE_Y} H${tx(0)} M${tx(n - 1) + tw} ${PIPE_Y} H${W - 10}`}
          stroke={tubo}
          strokeWidth={7}
          strokeLinecap="round"
        />
        <Valores lista={ins} x={10} ancla="start" titulo="Entrada" t={t} />
        <Valores lista={outs} x={W - 10} ancla="end" titulo="Salida" t={t} />
        {tanks.map((k, j) => (
          <Tanque key={k.id} tank={k} x={tx(j)} w={tw} solo={n === 1} t={t} />
        ))}
      </Svg>
      {s > 0 &&
        tanks.map((k, j) => {
          const nv = nivelTanque(k);
          if (!nv) return null;
          const top = BOT - nv.agua * (BOT - TOP);
          return (
            <View key={k.id} pointerEvents="none" style={{ position: 'absolute', inset: 0 }}>
              <Agua
                left={(tx(j) + 1) * s}
                top={top * s}
                width={(tw - 2) * s}
                height={(BOT - 1 - top) * s}
                animar={animar}
                t={t}
                fondo="transparent"
              />
              {nv.rebose && animar && (
                <Rebose
                  left={tx(j) * s}
                  top={TOP * s}
                  width={tw * s}
                  height={(BOT - TOP) * s}
                  t={t}
                />
              )}
            </View>
          );
        })}
    </View>
  );
});

function lado(titulo: string, lista: Instrumento[]) {
  if (lista.length === 0) return `${titulo}: sin instrumentos`;
  return `${titulo}: ${lista
    .map(
      (i) =>
        `${i.s.label ?? i.key} ${valor(i.s)} ${formatUnit(i.s.unit)}, ${estadoSenal(i.s).texto}`,
    )
    .join('; ')}`;
}

/** Caudal grande con su estado y, debajo, la presión. Solo el primero de cada tipo (el resto, en las tiras). */
function Valores({
  lista,
  x,
  ancla,
  titulo,
  t,
}: {
  lista: Instrumento[];
  x: number;
  ancla: 'start' | 'end';
  titulo: string;
  t: Paleta;
}) {
  const caudal = lista.find((i) => i.tag === 'FIT');
  const presion = lista.find((i) => i.tag === 'PIT');
  return (
    <>
      <SvgText
        x={x}
        y={52}
        fontSize={12}
        fill={t.textoSec}
        textAnchor={ancla}
        fontFamily={Fonts.regular}
      >
        {titulo}
      </SvgText>
      {caudal && (
        <>
          <SvgText
            x={x}
            y={78}
            fontSize={20}
            fill={mal(caudal.s) ? t.criticoTexto : t.texto}
            textAnchor={ancla}
            fontFamily={Fonts.semibold}
          >
            {`${valor(caudal.s)} ${formatUnit(caudal.s.unit)}`}
          </SvgText>
          <SvgText
            x={x}
            y={95}
            fontSize={11}
            fill={mal(caudal.s) ? t.criticoTexto : t.textoSec}
            textAnchor={ancla}
            fontFamily={Fonts.medium}
          >
            {estadoCorto(caudal.s)}
          </SvgText>
        </>
      )}
      {presion && (
        <SvgText
          x={x}
          y={caudal ? 120 : 78}
          fontSize={14}
          fill={mal(presion.s) ? t.criticoTexto : t.texto}
          textAnchor={ancla}
          fontFamily={Fonts.semibold}
        >
          {`${valor(presion.s)} ${formatUnit(presion.s.unit)}`}
        </SvgText>
      )}
    </>
  );
}

function Tanque({
  tank,
  x,
  w,
  solo,
  t,
}: {
  tank: TankView;
  x: number;
  w: number;
  solo: boolean;
  t: Paleta;
}) {
  const nv = nivelTanque(tank);
  const alarma = nv?.rebose || tank.outOfRange;
  const y = (f: number) => BOT - f * (BOT - TOP);
  const cx = x + w / 2;
  const pie = solo
    ? [
        tank.name,
        tank.levelOpMax !== null ? `máx ${fmt(tank.levelOpMax)} m` : 'capacidad sin confirmar',
        tank.volumeM3 !== null ? `${fmt(tank.volumeM3)} m³` : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : tank.name;
  return (
    <>
      <Rect x={x} y={TOP} width={w} height={BOT - TOP} rx={6} fill={t.fila} fillOpacity={0.35} />
      {nv && (
        <Rect x={x} y={y(nv.agua)} width={w} height={BOT - y(nv.agua)} fill="url(#gemeloAgua)" />
      )}
      {/* Sin máximo confirmado: relleno neutro rayado (no es agua: no se sabe cuánto le cabe). */}
      {capacidadSinConfirmar(tank) && (
        <Path
          d={rayas(x + 2, TOP + 2, w - 4, BOT - TOP - 4, 9)}
          stroke={t.textoSec}
          strokeOpacity={0.45}
          strokeWidth={1.5}
        />
      )}
      <Rect x={x} y={TOP} width={w} height={BOT - TOP} fill="url(#gemeloBrillo)" />
      {nv &&
        [nv.max, nv.min].map(
          (f, k) =>
            f !== null && (
              <Line
                key={k}
                x1={x}
                x2={x + w}
                y1={y(f)}
                y2={y(f)}
                stroke={t.alerta}
                strokeWidth={1.5}
                strokeDasharray="5 4"
              />
            ),
        )}
      <Rect
        x={x}
        y={TOP}
        width={w}
        height={BOT - TOP}
        rx={6}
        fill="none"
        stroke={alarma ? t.critico : t.bordeControl}
        strokeWidth={2}
      />
      <SvgText
        x={cx}
        y={TOP - 14}
        fontSize={solo ? 20 : 14}
        textAnchor="middle"
        fill={alarma ? t.criticoTexto : t.texto}
        fontFamily={Fonts.semibold}
      >
        {tank.levelM !== null ? `${fmt(tank.levelM)} m` : 'Sin dato'}
      </SvgText>
      <SvgText
        x={cx}
        y={BOT + 20}
        fontSize={11}
        textAnchor="middle"
        fill={t.textoSec}
        fontFamily={Fonts.regular}
      >
        {pie}
      </SvgText>
      {!solo && capacidadSinConfirmar(tank) && (
        <SvgText
          x={cx}
          y={BOT + 34}
          fontSize={10}
          textAnchor="middle"
          fill={t.textoSec}
          fontFamily={Fonts.regular}
        >
          sin confirmar
        </SvgText>
      )}
      {nv?.rebose && (
        <SvgText
          x={cx}
          y={BOT + 36}
          fontSize={11}
          textAnchor="middle"
          fill={t.criticoTexto}
          fontFamily={Fonts.semibold}
        >
          ▲ sobre el máximo
        </SvgText>
      )}
    </>
  );
}

/** Rebose: anillo rojo que late y gotas que caen por los dos bordes del tanque. */
function Rebose({
  left,
  top,
  width,
  height,
  t,
}: {
  left: number;
  top: number;
  width: number;
  height: number;
  t: Paleta;
}) {
  const [fase] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(fase, {
        toValue: 1,
        duration: 1500,
        easing: Easing.in(Easing.quad),
        useNativeDriver: NATIVO,
        isInteraction: false,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [fase]);
  const gota = (x: number, desfase: number) => {
    const p = Animated.modulo(Animated.add(fase, desfase), 1);
    return (
      <Animated.View
        key={x}
        style={{
          position: 'absolute',
          left: x - 2.5,
          top: top + 4,
          width: 5,
          height: 5,
          borderRadius: 2.5,
          backgroundColor: '#5BD8FF',
          opacity: p.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
          transform: [
            { translateY: p.interpolate({ inputRange: [0, 1], outputRange: [0, height * 0.7] }) },
          ],
        }}
      />
    );
  };
  return (
    <>
      <Animated.View
        style={{
          position: 'absolute',
          left,
          top,
          width,
          height,
          borderWidth: 2,
          borderColor: t.critico,
          borderRadius: 6,
          opacity: fase.interpolate({ inputRange: [0, 1], outputRange: [0.9, 0] }),
          transform: [{ scale: fase.interpolate({ inputRange: [0, 1], outputRange: [1, 1.18] }) }],
        }}
      />
      {gota(left - 4, 0)}
      {gota(left + width + 4, 0.45)}
    </>
  );
}
