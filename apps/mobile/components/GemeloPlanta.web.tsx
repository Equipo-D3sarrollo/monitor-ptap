import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import type { SignalDto } from '@ptap/shared';
import { Fonts } from '../constants/fonts';
import { INMERSIVO } from '../constants/inmersivo';
import { useTheme } from '../context/ThemeContext';
import { estadoCorto, estadoSenal, estadoTanque } from '../services/card-look';
import {
  capacidadSinConfirmar,
  colocarEtiquetas,
  etiquetasInstrumentos,
  instrumentos,
  nivelTanque,
  ritmoFlujo,
} from '../services/gemelo';
import { formatUnit } from '../services/units';
import type { DatosEscena, Escena, EstadoBaliza } from './gemelo-escena';
import { GemeloPlantaSvg, type PropsGemelo } from './GemeloPlantaSvg';

/**
 * Gemelo 3D de la planta (solo web), con 1 a 6 tanques. `three` vive en `gemelo-escena` y se carga
 * con `import()`: queda en un trozo aparte que solo se descarga aquí. Sin WebGL, si falla la carga o
 * si el panel es angosto, se muestra el gemelo SVG.
 *
 * Las etiquetas son HTML encima del canvas, con los valores reales: una por tanque sobre su techo
 * (en filas alternas si no caben) y las de los instrumentos en columnas a cada lado, todas con línea
 * guía. `colocarEtiquetas` evita que se crucen y dice cuánto espacio ocupan; la escena encuadra los
 * tanques en el resto.
 */

const ANCHO_MIN_3D = 460;
const fmt = (n: number) =>
  n.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

let webglCache: boolean | undefined;
export function hayWebGL() {
  if (webglCache !== undefined) return webglCache;
  try {
    const c = document.createElement('canvas');
    webglCache = !!(c.getContext('webgl2') ?? c.getContext('webgl'));
  } catch {
    webglCache = false;
  }
  return webglCache;
}

function estadoBaliza(s: SignalDto): EstadoBaliza {
  const { estado } = estadoSenal(s);
  return estado === 'ok' ? 'ok' : estado === 'sin_dato' ? 'sin_dato' : 'mal';
}

type Reserva = { arriba: number; izq: number; der: number };

export const GemeloPlanta = memo(function GemeloPlanta(props: PropsGemelo) {
  const { entries, tanks, animar } = props;
  const { t, nombre } = useTheme();
  const v = INMERSIVO[nombre];
  const [ancho, setAncho] = useState(0);
  const [falla, setFalla] = useState(false);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const escena = useRef<Escena | null>(null);
  const elTanques = useRef<(HTMLDivElement | null)[]>([]);
  const elBalizas = useRef<(HTMLDivElement | null)[]>([]);
  const guias = useRef<(SVGLineElement | null)[]>([]);

  const ins = instrumentos(entries, 'inlet');
  const outs = instrumentos(entries, 'outlet');
  const balizas = [...ins, ...outs];
  const nombres = [...etiquetasInstrumentos(ins), ...etiquetasInstrumentos(outs)];
  const datos: DatosEscena = {
    tanques: tanks.map((k) => ({
      nivel: nivelTanque(k),
      alarma: k.outOfRange,
      esmerilado: capacidadSinConfirmar(k),
    })),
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
  const nEntradas = ins.length;
  useEffect(() => {
    datosRef.current = datos;
  });
  // Pantalla angosta (móvil): SVG como en Android, aunque el panel aún no se haya vuelto a medir.
  const pantalla = useWindowDimensions().width;
  const usar3D = !falla && pantalla >= 700 && ancho >= ANCHO_MIN_3D;
  const webgl = useMemo(() => hayWebGL(), []);

  useEffect(() => {
    if (!usar3D || !webgl || !canvas.current) return;
    let vivo = true;
    const lienzo = canvas.current;
    // Lo que ya se le pidió a la escena; solo crece mientras viva (evita que el encuadre oscile).
    let reservado: Reserva = { arriba: 0, izq: 0, der: 0 };
    import('./gemelo-escena')
      .then((m) => {
        if (!vivo) return;
        const e = m.crearEscena(lienzo, datosRef.current, nombre === 'oscuro');
        escena.current = e;
        e.alCuadro((anclas) => {
          const w = lienzo.clientWidth;
          const h = lienzo.clientHeight;
          const caja = (el: HTMLDivElement | null | undefined) => ({
            w: el?.offsetWidth ?? 0,
            h: el?.offsetHeight ?? 0,
          });
          // Primero se leen todos los tamaños y después se escribe: una sola maquetación por cuadro.
          const cT = anclas.tanques.map((_, j) => caja(elTanques.current[j]));
          const cB = anclas.balizas.map((_, k) => caja(elBalizas.current[k]));
          const col = colocarEtiquetas(
            anclas.tanques.map((p, j) => ({ ...p, caja: cT[j] })),
            anclas.balizas.slice(0, nEntradas).map((p, k) => ({ y: p.y, caja: cB[k] })),
            anclas.balizas.slice(nEntradas).map((p, k) => ({ y: p.y, caja: cB[nEntradas + k] })),
            w,
            h,
          );
          const linea = (i: number, x1: number, y1: number, x2: number, y2: number) => {
            const l = guias.current[i];
            if (!l) return;
            l.setAttribute('x1', `${x1}`);
            l.setAttribute('y1', `${y1}`);
            l.setAttribute('x2', `${x2}`);
            l.setAttribute('y2', `${y2}`);
          };
          col.tanques.forEach((u, j) => {
            const el = elTanques.current[j];
            if (el) el.style.transform = `translate(${u.x}px, ${u.y}px)`;
            const a = anclas.tanques[j];
            const x = Math.min(Math.max(a.x, u.x + 10), u.x + cT[j].w - 10);
            linea(j, x, u.y + cT[j].h, a.x, a.y);
          });
          [...col.izq, ...col.der].forEach((u, k) => {
            const el = elBalizas.current[k];
            if (el) el.style.transform = `translate(${u.x}px, ${u.y}px)`;
            const a = anclas.balizas[k];
            const borde = k < nEntradas ? u.x + cB[k].w : u.x;
            linea(anclas.tanques.length + k, borde, u.y + cB[k].h / 2, a.x, a.y);
          });
          const r = col.reserva;
          if (
            r.arriba > reservado.arriba + 2 ||
            r.izq > reservado.izq + 2 ||
            r.der > reservado.der + 2
          ) {
            reservado = {
              arriba: Math.max(r.arriba, reservado.arriba),
              izq: Math.max(r.izq, reservado.izq),
              der: Math.max(r.der, reservado.der),
            };
            // Fuera del cuadro en curso: reencuadra y vuelve a llamar a este mismo callback.
            queueMicrotask(() => vivo && e.reservar({ ...reservado }));
          }
        });
        e.animar(animar);
      })
      .catch(() => vivo && setFalla(true));
    return () => {
      vivo = false;
      escena.current?.destruir();
      escena.current = null;
    };
    // nombre/animar se aplican abajo sin rehacer la escena. `ancho` reinicia la reserva.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usar3D, webgl, forma, ancho]);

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

  const base = {
    position: 'absolute' as const,
    left: 0,
    top: 0,
    pointerEvents: 'none' as const,
    padding: '5px 9px',
    borderRadius: 10,
    background: v.vidrioSolido,
    whiteSpace: 'nowrap' as const,
    boxShadow: `inset 0 1px 0 ${v.especular}`,
    transform: 'translate(-9999px, 0)',
    lineHeight: 1.25,
  };
  const linea = (texto: string, estilo: object) => (
    <span style={{ display: 'block', ...estilo }}>{texto}</span>
  );

  const resumen = [
    ...balizas.map(
      (b, i) =>
        `${nombres[i]} ${typeof b.s.value === 'number' ? `${fmt(b.s.value)} ${formatUnit(b.s.unit)}` : 'sin dato'}`,
    ),
    ...tanks.map((k) => `${k.name} ${k.levelM !== null ? `${fmt(k.levelM)} m` : 'sin dato'}`),
  ].join('. ');

  return (
    <View
      style={{ width: '100%', aspectRatio: 16 / 7, minHeight: 300 }}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Gemelo 3D de la planta. ${resumen}`}
      onLayout={(e) => setAncho(Math.round(e.nativeEvent.layout.width))}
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
      <canvas
        ref={canvas}
        aria-hidden
        style={{ width: '100%', height: '100%', display: 'block' }}
      />
      <div
        aria-hidden
        data-gemelo-etiquetas
        style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none' }}
      >
        <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
          {[...tanks, ...balizas].map((_, i) => (
            <line
              key={i}
              ref={(el) => {
                guias.current[i] = el;
              }}
              stroke={t.textoSec}
              strokeOpacity={0.7}
              strokeWidth={1}
              strokeDasharray="3 3"
            />
          ))}
        </svg>
        {tanks.map((k, j) => {
          const st = estadoTanque(k);
          const malo = st.estado === 'fuera';
          const sinMax = capacidadSinConfirmar(k);
          return (
            <div
              key={k.id}
              ref={(el) => {
                elTanques.current[j] = el;
              }}
              style={{ ...base, border: `1px solid ${malo ? v.alertaLinea : v.linea}` }}
            >
              {linea(k.name, { fontFamily: Fonts.regular, fontSize: 12, color: t.textoSec })}
              <span style={{ display: 'block', whiteSpace: 'nowrap' }}>
                <span
                  style={{
                    fontFamily: Fonts.semibold,
                    fontSize: 15,
                    color: malo ? t.criticoTexto : t.texto,
                  }}
                >
                  {k.levelM !== null ? `${fmt(k.levelM)} m` : 'Sin dato'}
                </span>{' '}
                {k.levelM !== null && (
                  <span
                    style={{
                      fontFamily: Fonts.medium,
                      fontSize: 11,
                      color: malo ? t.criticoTexto : t.textoSec,
                    }}
                  >
                    {malo ? '▲ ' : st.estado === 'ok' ? '● ' : ''}
                    {st.texto}
                  </span>
                )}
              </span>
              {sinMax &&
                linea('capacidad sin confirmar', {
                  fontFamily: Fonts.medium,
                  fontSize: 11,
                  color: t.textoSec,
                })}
            </div>
          );
        })}
        {balizas.map((b, i) => {
          const malo = estadoBaliza(b.s) === 'mal';
          return (
            <div
              key={b.key}
              ref={(el) => {
                elBalizas.current[i] = el;
              }}
              style={{ ...base, border: `1px solid ${malo ? v.alertaLinea : v.linea}` }}
            >
              {linea(`${nombres[i]} · ${b.tag} ${b.num}`, {
                fontFamily: Fonts.regular,
                fontSize: 12,
                color: t.textoSec,
              })}
              <span style={{ display: 'block', whiteSpace: 'nowrap' }}>
                <span
                  style={{
                    fontFamily: Fonts.semibold,
                    fontSize: 15,
                    color: malo ? t.criticoTexto : t.texto,
                  }}
                >
                  {typeof b.s.value === 'number' ? fmt(b.s.value) : '—'}
                </span>{' '}
                <span style={{ fontFamily: Fonts.regular, fontSize: 11, color: t.textoSec }}>
                  {formatUnit(b.s.unit)}
                </span>
              </span>
              {linea(estadoCorto(b.s), {
                fontFamily: Fonts.medium,
                fontSize: 11,
                color: malo ? t.criticoTexto : t.textoSec,
              })}
            </div>
          );
        })}
      </div>
    </View>
  );
});

export type { PropsGemelo };
