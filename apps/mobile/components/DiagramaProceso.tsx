import { memo, useEffect, useMemo, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import type { SignalDto } from '@ptap/shared';
import { Fonts } from '../constants/fonts';
import type { Paleta } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import { conAlfa } from '../services/effects-prefs';
import { estadoSenal } from '../services/card-look';
import { directionFor } from '../services/signal-kind';
import type { TankView } from '../services/tanks';
import { formatUnit } from '../services/units';
import { wavePath } from './wave-path';

/**
 * Diagrama de proceso del tablero operacional: Entrada → tanques → Salida, con los caudales (FIT) y
 * las presiones (PIT) reales de la planta. Genérico: se arma con las señales y tanques que tenga.
 *
 * El dibujo es SVG estático; el agua animada (ola y burbujas) son capas `View` encima, para animar
 * solo transform/opacity y no repintar el SVG. Con `animar` falso (Reducido, Android, planta sin
 * datos nuevos) el agua queda quieta.
 */

// Unidades del viewBox. Los instrumentos de cada lado van apilados en una columna para que el
// dibujo sea angosto y el texto se lea a tamaño real en el panel.
const COL = 150;
const PAD = 16;
const TANK_W = 140;
const GAP = 70;
const FILA = 76;
const TOP = 40;

/** Alturas que dependen de cuántos instrumentos hay en el lado más cargado. */
function medidas(filas: number) {
  const pipeY = TOP + 10 + Math.max(2, filas) * FILA;
  const bot = pipeY + 30;
  return { pipeY, bot, h: bot + 56 };
}
type Medidas = ReturnType<typeof medidas>;

const ES_INSTRUMENTO = /(Flow|Pressure)\d*$/;
const fmt = (n: number) =>
  n.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

interface Instrumento {
  key: string;
  s: SignalDto;
  tag: string;
  num: string;
}

function instrumentos(entries: [string, SignalDto][], dir: 'inlet' | 'outlet'): Instrumento[] {
  return entries
    .filter(([k]) => directionFor(k) === dir && ES_INSTRUMENTO.test(k))
    .map(([key, s]) => ({
      key,
      s,
      tag: key.includes('Flow') ? 'FIT' : 'PIT',
      num: `${dir === 'inlet' ? 'E' : 'S'}${/\d+$/.exec(key)?.[0] ?? '1'}`,
    }));
}

/** Altura del agua y líneas del tanque. Sin máximo confirmado no se dibuja agua (sería inventada). */
function geometriaTanque(tank: TankView, bot: number) {
  const max = tank.levelOpMax;
  if (max === null || tank.levelM === null) return null;
  const escala = max * 1.25; // el máximo queda al 80 % de la altura: se ve si lo pasa
  const y = (v: number) => bot - Math.min(1, Math.max(0, v / escala)) * (bot - TOP);
  return {
    agua: y(tank.levelM),
    max: y(max),
    min: tank.levelOpMin !== null ? y(tank.levelOpMin) : null,
    rebose: tank.levelM > max,
  };
}

function resumenAccesible(
  ins: Instrumento[],
  outs: Instrumento[],
  tanks: readonly TankView[],
): string {
  const dice = (i: Instrumento) =>
    `${i.s.label ?? i.key} ${typeof i.s.value === 'number' ? `${fmt(i.s.value)} ${formatUnit(i.s.unit)}` : 'sin dato'}, ${estadoSenal(i.s).texto}`;
  const tanques = tanks.map(
    (t) =>
      `${t.name} ${t.levelM !== null ? `${fmt(t.levelM)} m` : 'sin dato'}${t.levelOpMax !== null && t.levelM !== null && t.levelM > t.levelOpMax ? ', sobre el máximo' : ''}`,
  );
  return [
    `Entrada: ${ins.map(dice).join('; ') || 'sin instrumentos'}`,
    ...tanques,
    `Salida: ${outs.map(dice).join('; ') || 'sin instrumentos'}`,
  ].join('. ');
}

export const DiagramaProceso = memo(function DiagramaProceso({
  entries,
  tanks,
  animar,
}: {
  entries: [string, SignalDto][];
  tanks: readonly TankView[];
  animar: boolean;
}) {
  const { t } = useTheme();
  const [ancho, setAncho] = useState(0);
  const ins = useMemo(() => instrumentos(entries, 'inlet'), [entries]);
  const outs = useMemo(() => instrumentos(entries, 'outlet'), [entries]);

  const m = medidas(Math.max(ins.length, outs.length));
  const H = m.h;
  const leftW = PAD + COL;
  const tanksW = tanks.length > 0 ? tanks.length * TANK_W + (tanks.length + 1) * GAP : 80;
  const VBW = leftW + tanksW + COL + PAD;
  const s = ancho / VBW;
  const tankX = (j: number) => leftW + GAP + j * (TANK_W + GAP);
  // En pantallas angostas el dibujo se reduce mucho: se agranda el texto y se omite el rango
  // (las tiras de señal de abajo lo muestran).
  const compacto = ancho > 0 && ancho < 480;

  return (
    <View
      style={{ width: '100%', aspectRatio: VBW / H }}
      onLayout={(e) => setAncho(e.nativeEvent.layout.width)}
      accessible
      accessibilityRole="image"
      accessibilityLabel={resumenAccesible(ins, outs, tanks)}
    >
      <Svg width="100%" height="100%" viewBox={`0 0 ${VBW} ${H}`}>
        <Path
          d={`M${PAD} ${m.pipeY} H${VBW - PAD}`}
          stroke={t.bordeSuave}
          strokeWidth={6}
          fill="none"
        />
        <SvgText
          x={PAD}
          y={m.pipeY + 22}
          fontSize={compacto ? 18 : 13}
          fill={t.textoSec}
          fontFamily={Fonts.medium}
        >
          Entrada
        </SvgText>
        <SvgText
          x={VBW - PAD}
          y={m.pipeY + 22}
          fontSize={compacto ? 18 : 13}
          fill={t.textoSec}
          fontFamily={Fonts.medium}
          textAnchor="end"
        >
          Salida
        </SvgText>
        {ins.map((i, k) => (
          <InstrumentoSvg
            key={i.key}
            i={i}
            x={PAD}
            fila={k}
            pipeY={m.pipeY}
            compacto={compacto}
            t={t}
          />
        ))}
        {outs.map((i, k) => (
          <InstrumentoSvg
            key={i.key}
            i={i}
            x={leftW + tanksW}
            fila={k}
            pipeY={m.pipeY}
            compacto={compacto}
            t={t}
          />
        ))}
        {tanks.map((tank, j) => (
          <TanqueSvg key={tank.id} tank={tank} x={tankX(j)} m={m} compacto={compacto} t={t} />
        ))}
      </Svg>
      {s > 0 &&
        tanks.map((tank, j) => {
          const g = geometriaTanque(tank, m.bot);
          if (!g) return null;
          return (
            <Agua
              key={tank.id}
              left={(tankX(j) + 2) * s}
              top={g.agua * s}
              width={(TANK_W - 4) * s}
              height={(m.bot - 2 - g.agua) * s}
              animar={animar}
              t={t}
            />
          );
        })}
    </View>
  );
});

function InstrumentoSvg({
  i,
  x,
  fila,
  pipeY,
  compacto,
  t,
}: {
  i: Instrumento;
  x: number;
  fila: number;
  pipeY: number;
  compacto: boolean;
  t: Paleta;
}) {
  const { estado } = estadoSenal(i.s);
  const mal = estado !== 'ok' && estado !== 'sin_dato';
  const valor =
    typeof i.s.value === 'number' ? `${fmt(i.s.value)} ${formatUnit(i.s.unit)}`.trim() : 'Sin dato';
  const min = typeof i.s.opMin === 'number' ? fmt(i.s.opMin) : null;
  const max = typeof i.s.opMax === 'number' ? fmt(i.s.opMax) : null;
  const rango = min && max ? `rango ${min}–${max}` : min ? `mín ${min}` : max ? `máx ${max}` : null;
  const conRango = rango !== null && !compacto;
  const borde = mal ? t.critico : estado === 'ok' ? t.enVivo : t.bordeControl;
  const y0 = TOP + 10 + fila * FILA;
  const cx = x + 22;
  const cy = y0 + 26;
  const caja = { x: x + 48, y: y0 + 4, w: COL - 48, h: 46 };
  return (
    <>
      {fila === 0 && (
        <Line x1={cx} x2={cx} y1={cy} y2={pipeY} stroke={t.bordeControl} strokeDasharray="3 3" />
      )}
      <Circle cx={cx} cy={cy} r={20} fill={t.superficie} stroke={borde} strokeWidth={2} />
      <SvgText
        x={cx}
        y={compacto ? cy + 5 : cy - 2}
        fontSize={compacto ? 16 : 11}
        fontFamily={Fonts.semibold}
        textAnchor="middle"
        fill={t.textoSec}
      >
        {i.tag}
      </SvgText>
      {!compacto && (
        <SvgText
          x={cx}
          y={cy + 11}
          fontSize={11}
          textAnchor="middle"
          fill={t.textoSec}
          fontFamily={Fonts.regular}
        >
          {i.num}
        </SvgText>
      )}
      <Rect
        x={caja.x}
        y={caja.y}
        width={caja.w}
        height={caja.h}
        rx={4}
        fill={mal ? t.bannerFondo : t.fila}
        stroke={mal ? t.critico : t.bordeTarjeta}
      />
      <SvgText
        x={caja.x + caja.w / 2}
        y={conRango ? caja.y + 20 : caja.y + (compacto ? 31 : 29)}
        fontSize={compacto ? 22 : 17}
        fontFamily={Fonts.semibold}
        textAnchor="middle"
        fill={mal ? t.bannerTexto : t.texto}
      >
        {valor}
      </SvgText>
      {conRango && (
        <SvgText
          x={caja.x + caja.w / 2}
          y={caja.y + 38}
          fontSize={12}
          textAnchor="middle"
          fill={mal ? t.bannerTexto : t.textoSec}
          fontFamily={Fonts.regular}
        >
          {rango}
        </SvgText>
      )}
    </>
  );
}

function TanqueSvg({
  tank,
  x,
  m,
  compacto,
  t,
}: {
  tank: TankView;
  x: number;
  m: Medidas;
  compacto: boolean;
  t: Paleta;
}) {
  const g = geometriaTanque(tank, m.bot);
  const mal = g?.rebose || tank.outOfRange;
  const nivel = tank.levelM !== null ? `${fmt(tank.levelM)} m` : 'Sin dato';
  const volumen = tank.volumeM3 !== null ? `${fmt(tank.volumeM3)} m³` : null;
  const nota = g === null ? 'capacidad sin confirmar' : g.rebose ? 'sobre el máximo' : null;
  const cx = x + TANK_W / 2;
  const etiqueta = compacto ? 15 : 12;
  // Etiquetas de mín/máx fuera del tanque (a la derecha): dentro quedarían bajo el agua.
  const lineaLimite = (y: number, texto: string) => (
    <>
      <Line
        x1={x}
        x2={x + TANK_W + 4}
        y1={y}
        y2={y}
        stroke={t.alerta}
        strokeWidth={2}
        strokeDasharray="6 4"
      />
      <SvgText
        x={x + TANK_W + 6}
        y={y + 4}
        fontSize={etiqueta}
        fill={t.alerta}
        fontFamily={Fonts.regular}
      >
        {texto}
      </SvgText>
    </>
  );
  return (
    <>
      <Rect
        x={x}
        y={TOP}
        width={TANK_W}
        height={m.bot - TOP}
        fill={t.fila}
        stroke={mal ? t.critico : t.bordeControl}
        strokeWidth={2}
        strokeDasharray={g === null ? '6 4' : undefined}
      />
      {g?.rebose && (
        <Path
          d={`M${x - 6} ${TOP - 2} L${cx} ${TOP - 22} L${x + TANK_W + 6} ${TOP - 2}`}
          fill="none"
          stroke={t.critico}
          strokeWidth={2}
        />
      )}
      {g && lineaLimite(g.max, `máx ${fmt(tank.levelOpMax as number)}`)}
      {g && g.min !== null && lineaLimite(g.min, `mín ${fmt(tank.levelOpMin as number)}`)}
      <SvgText
        x={cx}
        y={m.bot + 24}
        fontSize={compacto ? 22 : 17}
        fontFamily={Fonts.semibold}
        textAnchor="middle"
        fill={mal ? t.criticoTexto : t.texto}
      >
        {`${tank.name} · ${nivel}`}
      </SvgText>
      {(nota || (!compacto && volumen)) && (
        <SvgText
          x={cx}
          y={m.bot + (compacto ? 46 : 42)}
          fontSize={compacto ? 17 : 12}
          textAnchor="middle"
          fill={nota && mal ? t.criticoTexto : t.textoSec}
          fontFamily={nota ? Fonts.semibold : Fonts.regular}
        >
          {[nota, compacto ? null : volumen].filter(Boolean).join(' · ')}
        </SvgText>
      )}
    </>
  );
}

const OLA = wavePath(4, 20);
const BURBUJAS = [
  { x: 0.2, r: 3, desfase: 0 },
  { x: 0.45, r: 2, desfase: 0.35 },
  { x: 0.7, r: 2.5, desfase: 0.6 },
  { x: 0.85, r: 1.8, desfase: 0.8 },
];
// Android anima con el driver nativo; en web no hay driver nativo y RN avisa si se pide.
const NATIVO = Platform.OS !== 'web';

/** Agua del tanque: relleno fijo según el nivel real; ola y burbujas solo si `animar`. */
function Agua({
  left,
  top,
  width,
  height,
  animar,
  t,
}: {
  left: number;
  top: number;
  width: number;
  height: number;
  animar: boolean;
  t: Paleta;
}) {
  const [fase] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!animar) return;
    const loop = Animated.loop(
      Animated.timing(fase, {
        toValue: 1,
        duration: 3200,
        easing: Easing.linear,
        useNativeDriver: NATIVO,
        isInteraction: false,
      }),
    );
    loop.start();
    return () => {
      loop.stop();
      fase.setValue(0);
    };
  }, [animar, fase]);

  return (
    <View
      pointerEvents="none"
      style={[
        styles.agua,
        {
          left,
          top,
          width,
          height,
          backgroundColor: conAlfa(t.agua, 0.55),
          borderTopColor: t.aguaSuperficie,
        },
      ]}
    >
      {animar && (
        <>
          <Animated.View
            style={[
              styles.ola,
              {
                width: width * 2,
                transform: [
                  {
                    translateX: fase.interpolate({ inputRange: [0, 1], outputRange: [0, -width] }),
                  },
                ],
              },
            ]}
          >
            <Svg width={width * 2} height={10} viewBox="0 0 400 100" preserveAspectRatio="none">
              <Path d={OLA} fill={t.aguaSuperficie} fillOpacity={0.6} />
            </Svg>
          </Animated.View>
          {BURBUJAS.map((b) => {
            const p = Animated.modulo(Animated.add(fase, b.desfase), 1);
            return (
              <Animated.View
                key={b.x}
                style={[
                  styles.burbuja,
                  {
                    left: b.x * width,
                    width: b.r * 2,
                    height: b.r * 2,
                    borderRadius: b.r,
                    backgroundColor: t.fxBrillo,
                    opacity: p.interpolate({ inputRange: [0, 1], outputRange: [0.8, 0] }),
                    transform: [
                      {
                        translateY: p.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0, -height * 0.8],
                        }),
                      },
                    ],
                  },
                ]}
              />
            );
          })}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  agua: { position: 'absolute', overflow: 'hidden', borderTopWidth: 1.5 },
  ola: { position: 'absolute', left: 0, top: -6, height: 10 },
  burbuja: { position: 'absolute', bottom: 4 },
});
