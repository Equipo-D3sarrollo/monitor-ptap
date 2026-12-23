import { createElement, memo, useEffect, useMemo, useRef, useState } from 'react';
import { Text, View, useWindowDimensions } from 'react-native';
import type { SignalDto } from '@ptap/shared';
import { Fonts } from '../constants/fonts';
import { INMERSIVO } from '../constants/inmersivo';
import { useTheme } from '../context/ThemeContext';
import { estadoCorto, estadoSenal } from '../services/card-look';
import { instrumentos, nivelTanque, ritmoFlujo } from '../services/gemelo';
import { formatUnit } from '../services/units';
import type { DatosEscena, Escena, EstadoBaliza } from './gemelo-escena';
import { GemeloPlantaSvg, type PropsGemelo } from './GemeloPlantaSvg';

/**
 * Gemelo 3D de la planta (solo web). `three` vive en `gemelo-escena` y se carga con `import()`:
 * queda en un trozo aparte que solo se descarga aquí. Sin WebGL, si falla la carga o si el panel es
 * angosto, se muestra el gemelo SVG. Las etiquetas son HTML encima del canvas, con los valores reales.
 */

const ANCHO_MIN_3D = 460;
const fmt = (n: number) =>
  n.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function hayWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') ?? c.getContext('webgl'));
  } catch {
    return false;
  }
}

function estadoBaliza(s: SignalDto): EstadoBaliza {
  const { estado } = estadoSenal(s);
  return estado === 'ok' ? 'ok' : estado === 'sin_dato' ? 'sin_dato' : 'mal';
}

export const GemeloPlanta = memo(function GemeloPlanta(props: PropsGemelo) {
  const { entries, tanks, animar } = props;
  const { t, nombre } = useTheme();
  const v = INMERSIVO[nombre];
  const [ancho, setAncho] = useState(0);
  const [falla, setFalla] = useState(false);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const escena = useRef<Escena | null>(null);
  const etiquetas = useRef<(HTMLDivElement | null)[]>([]);

  const ins = instrumentos(entries, 'inlet');
  const outs = instrumentos(entries, 'outlet');
  const balizas = [...ins, ...outs];
  const datos: DatosEscena = {
    tanques: tanks.map((k) => ({ nivel: nivelTanque(k), alarma: k.outOfRange })),
    balizas: balizas.map((b) => ({
      lado: ins.includes(b) ? 'inlet' : 'outlet',
      estado: estadoBaliza(b.s),
    })),
    ritmoEntrada: ritmoFlujo(ins.find((i) => i.tag === 'FIT')?.s),
    ritmoSalida: ritmoFlujo(outs.find((i) => i.tag === 'FIT')?.s),
  };
  // La escena se rehace solo si cambia su forma (tanques o instrumentos); los valores se actualizan.
  const forma = `${tanks.map((k) => k.id).join(',')}|${ins.length}|${outs.length}`;
  const datosRef = useRef(datos);
  datosRef.current = datos;
  // Pantalla angosta (móvil): SVG como en Android, aunque el panel aún no se haya vuelto a medir.
  const pantalla = useWindowDimensions().width;
  const usar3D = !falla && pantalla >= 700 && ancho >= ANCHO_MIN_3D;
  const webgl = useMemo(() => hayWebGL(), []);

  useEffect(() => {
    if (!usar3D || !webgl || !canvas.current) return;
    let vivo = true;
    const lienzo = canvas.current;
    import('./gemelo-escena')
      .then((m) => {
        if (!vivo) return;
        const e = m.crearEscena(lienzo, datosRef.current, nombre === 'oscuro');
        escena.current = e;
        e.alCuadro((anclas) => {
          anclas.forEach((p, i) => {
            const el = etiquetas.current[i];
            if (!el) return;
            // Dentro del panel aunque el instrumento quede cerca del borde.
            const mitad = el.offsetWidth / 2;
            const ancho = el.parentElement?.clientWidth ?? 0;
            const x = Math.min(Math.max(p.x, mitad + 4), Math.max(mitad + 4, ancho - mitad - 4));
            el.style.transform = `translate(${x}px, ${p.y}px) translate(-50%, -100%)`;
          });
        });
        e.animar(animar);
      })
      .catch(() => vivo && setFalla(true));
    return () => {
      vivo = false;
      escena.current?.destruir();
      escena.current = null;
    };
    // nombre/animar se aplican abajo sin rehacer la escena.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usar3D, webgl, forma]);

  useEffect(() => escena.current?.actualizar(datos));
  useEffect(() => escena.current?.tema(nombre === 'oscuro'), [nombre]);
  useEffect(() => escena.current?.animar(animar), [animar]);

  const medir = (
    <View style={{ width: '100%' }} onLayout={(e) => setAncho(e.nativeEvent.layout.width)} />
  );
  if (!usar3D || !webgl) {
    return (
      <View style={{ width: '100%' }}>
        {medir}
        <GemeloPlantaSvg {...props} />
      </View>
    );
  }

  const etiqueta = (i: number, titulo: string, valor: string, estado: string, malo: boolean) => (
    <div
      key={i}
      ref={(el) => {
        etiquetas.current[i] = el;
      }}
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        pointerEvents: 'none',
        padding: '6px 10px',
        borderRadius: 10,
        background: v.vidrioSolido,
        border: `1px solid ${malo ? v.alertaLinea : v.linea}`,
        boxShadow: `inset 0 1px 0 ${v.especular}`,
        whiteSpace: 'nowrap',
        textAlign: 'center',
        transform: 'translate(-9999px, 0)',
      }}
    >
      <Text style={{ fontFamily: Fonts.regular, fontSize: 12, color: t.textoSec }}>{titulo}</Text>
      {'\n'}
      <Text
        style={{ fontFamily: Fonts.semibold, fontSize: 16, color: malo ? t.criticoTexto : t.texto }}
      >
        {valor}
      </Text>
      {'\n'}
      <Text
        style={{
          fontFamily: Fonts.medium,
          fontSize: 11,
          color: malo ? t.criticoTexto : t.textoSec,
        }}
      >
        {estado}
      </Text>
    </div>
  );

  const resumen = [
    ...balizas.map(
      (b) => `${b.s.label ?? b.key} ${typeof b.s.value === 'number' ? fmt(b.s.value) : 'sin dato'}`,
    ),
    ...tanks.map((k) => `${k.name} ${k.levelM !== null ? `${fmt(k.levelM)} m` : 'sin dato'}`),
  ].join('. ');

  return (
    <View
      style={{ width: '100%', aspectRatio: 16 / 7, minHeight: 300 }}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Gemelo 3D de la planta. ${resumen}`}
      onLayout={(e) => setAncho(e.nativeEvent.layout.width)}
      {...({
        onPointerMove: (e: { nativeEvent: PointerEvent; currentTarget: Element }) => {
          if (e.nativeEvent.pointerType !== 'mouse') return;
          const r = e.currentTarget.getBoundingClientRect();
          escena.current?.mover(
            (e.nativeEvent.clientX - r.left) / r.width - 0.5,
            (e.nativeEvent.clientY - r.top) / r.height - 0.5,
          );
        },
        onPointerLeave: () => escena.current?.mover(0, 0),
      } as object)}
    >
      {createElement('canvas', {
        ref: canvas,
        'aria-hidden': true,
        style: { width: '100%', height: '100%', display: 'block' },
      })}
      <View pointerEvents="none" style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
        {balizas.map((b, i) =>
          etiqueta(
            i,
            `${b.tag} ${b.num}`,
            `${typeof b.s.value === 'number' ? fmt(b.s.value) : '—'} ${formatUnit(b.s.unit)}`,
            estadoCorto(b.s),
            estadoBaliza(b.s) === 'mal',
          ),
        )}
        {tanks.map((k, j) => {
          const nv = nivelTanque(k);
          const malo = !!nv?.rebose || k.outOfRange;
          return etiqueta(
            balizas.length + j,
            k.name,
            k.levelM !== null ? `${fmt(k.levelM)} m` : 'Sin dato',
            nv?.rebose
              ? '▲ sobre el máximo'
              : k.levelOpMax !== null
                ? `máx ${fmt(k.levelOpMax)} m`
                : 'capacidad sin confirmar',
            malo,
          );
        })}
      </View>
    </View>
  );
});

export type { PropsGemelo };
