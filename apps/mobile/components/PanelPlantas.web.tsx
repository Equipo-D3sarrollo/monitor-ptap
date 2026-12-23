import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import Ionicons from './AppIcon';
import { Fonts } from '../constants/fonts';
import { INMERSIVO } from '../constants/inmersivo';
import type { Paleta } from '../constants/theme';
import { useAuth } from '../context/AuthContext';
import { PLANTS, usePlant } from '../context/PlantContext';
import { useTheme } from '../context/ThemeContext';
import { fetchPlants, fetchSnapshot } from '../services/api';
import { pickerRows } from '../services/plant-picker';
import {
  FILTROS_RED,
  coincideNombre,
  conteosRed,
  pasaFiltro,
  resumenPlanta,
  type EstadoRed,
  type FiltroRed,
  type ResumenPlanta,
} from '../services/red-plantas';
import { escala, muestras, registrarSnapshot, rutaTendencia } from '../services/session-trend';
import { hayWebGL } from './GemeloPlanta.web';
import type { EscenaRed, TorreRed } from './red-escena';

/**
 * Panel de plantas de escritorio web: mapa 3D de la red, buscador, filtros con conteo y la lista
 * con mini tanque, estado, valor clave y mini tendencia de sesión. Contraíble a 76 px (se recuerda
 * como el tema). Sin WebGL, con efectos «Reducido» o con «reducir movimiento» no hay mapa ni
 * animaciones; el resto funciona igual.
 */

const ANCHO = 300;
const ANCHO_CONTRAIDO = 76;
/**
 * Snapshot de cada planta: 1 petición por planta y minuto, solo con la pestaña visible. El límite
 * general de la API es de 300 peticiones/min POR IP (una sala de control comparte IP), y al pasarlo
 * responde 429 sin cabeceras CORS: todo el tablero se quedaría sin datos.
 */
const SONDEO_MS = 60_000;

// Contraído/abierto: compartido por los paneles de Tablero, Válvulas y Reportes, y guardado.
const CLAVE = 'aquora.panelPlantas';
let contraido = (() => {
  try {
    return globalThis.localStorage?.getItem(CLAVE) === 'contraido';
  } catch {
    return false;
  }
})();
const subs = new Set<() => void>();
function fijarContraido(v: boolean) {
  contraido = v;
  try {
    globalThis.localStorage?.setItem(CLAVE, v ? 'contraido' : 'abierto');
  } catch {
    // Sin almacenamiento: vale para esta sesión.
  }
  subs.forEach((f) => f());
}
const suscribir = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};

const ICONO: Record<EstadoRed, keyof typeof Ionicons.glyphMap> = {
  alarma: 'alert-circle-outline',
  linea: 'radio',
  sin: 'cloud-offline-outline',
  integracion: 'construct-outline',
  desconocido: 'help-circle-outline',
};
const TORRE: Record<EstadoRed, TorreRed['estado']> = {
  alarma: 'mal',
  linea: 'ok',
  sin: 'sin_dato',
  integracion: 'sin_dato',
  desconocido: 'sin_dato',
};
/** Color del texto (contraste comprobado en theme.test) y del relleno del tanque. */
function colores(t: Paleta, e: EstadoRed) {
  if (e === 'alarma') return { texto: t.criticoTexto, relleno: t.critico };
  if (e === 'linea') return { texto: t.enVivo, relleno: t.enVivo };
  return { texto: t.textoSec, relleno: t.integracion };
}

interface Fila {
  id: string;
  nombre: string;
  r: ResumenPlanta;
}

/** Estado de `GET /api/plants` + snapshot real de cada planta (cada 30 s, mientras el panel vive). */
function useRed(): Fila[] {
  const { hasPermission } = useAuth();
  const puede = hasPermission('view_all_plants') && hasPermission('view_dashboard');
  const { data } = useQuery({
    queryKey: ['plants'],
    queryFn: fetchPlants,
    refetchInterval: 30_000, // la misma cadencia que el selector de plantas, que comparte la consulta
  });
  const filas = pickerRows(PLANTS, data);
  const snaps = useQueries({
    queries: filas.map(({ plant, status }) => ({
      queryKey: ['red-snapshot', plant.id],
      queryFn: () => fetchSnapshot(plant.id),
      refetchInterval: SONDEO_MS,
      // Cambiar de pestaña vuelve a montar el panel: sin esto pediría todas otra vez.
      staleTime: SONDEO_MS,
      // Sin estado aún, o en integración (no hay datos que pedir): no se consulta.
      enabled: puede && !!status && status.kind !== 'integration',
      retry: false,
    })),
  });
  return filas.map((row, i) => {
    const snap = snaps[i].data;
    // Buffer de sesión de las mini tendencias: idempotente por `sequence`.
    if (snap) registrarSnapshot(snap);
    return { id: row.plant.id, nombre: row.plant.name, r: resumenPlanta(row, snap) };
  });
}

export function PanelPlantas() {
  const { t, nombre, experiencia, animarAgua } = useTheme();
  const v = INMERSIVO[nombre];
  const inmersiva = experiencia === 'inmersiva';
  const { selectedPlant, setSelectedPlant } = usePlant();
  const cerrado = useSyncExternalStore(
    suscribir,
    () => contraido,
    () => false,
  );
  const filas = useRed();
  const [q, setQ] = useState('');
  const [filtro, setFiltro] = useState<FiltroRed>('todas');
  const [tip, setTip] = useState<{ texto: string; x: number; y: number } | null>(null);
  const webgl = useMemo(() => hayWebGL(), []);
  const [fallaMapa, setFallaMapa] = useState(false);
  const mapa = !cerrado && animarAgua && webgl && !fallaMapa;
  const lista = useRef<HTMLDivElement | null>(null);
  const uid = useId().replace(/:/g, '');
  const conteos = conteosRed(filas.map((f) => f.r.estado));
  const visibles = filas.filter(
    (f) => cerrado || (pasaFiltro(f.r.estado, filtro) && coincideNombre(f.nombre, q)),
  );
  const sel = filas.findIndex((f) => f.id === selectedPlant.id);
  const elegir = (i: number) => {
    const p = PLANTS[i];
    if (p) setSelectedPlant(p);
  };

  // Elegida desde el mapa (o desde otra pantalla): que quede a la vista en la lista.
  useEffect(() => {
    lista.current
      ?.querySelector('[aria-pressed="true"]')
      ?.scrollIntoView({ block: 'nearest', behavior: animarAgua ? 'smooth' : 'auto' });
  }, [selectedPlant.id, animarAgua]);

  const vars = {
    '--pp-foco': t.foco,
    '--pp-hover': t.pulsado,
    '--pp-sombra': nombre === 'claro' ? 'rgba(14,28,40,.18)' : 'rgba(0,0,0,.5)',
  } as CSSProperties;

  return (
    <aside
      aria-label="Panel de plantas"
      className={animarAgua ? 'pp pp-anim' : 'pp'}
      style={{
        ...vars,
        flex: 'none',
        width: cerrado ? ANCHO_CONTRAIDO : ANCHO,
        display: 'flex',
        flexDirection: 'column',
        minHeight: 0,
        overflow: 'hidden',
        boxSizing: 'border-box',
        color: t.texto,
        fontFamily: Fonts.regular,
        ...(inmersiva
          ? {
              margin: '12px 0 12px 12px',
              borderRadius: 16,
              border: `1px solid ${v.linea}`,
              background: v.vidrioSolido,
              boxShadow: `${v.sombra}, inset 0 1px 0 ${v.especular}`,
            }
          : { background: t.panel, borderRight: `1px solid ${t.divisor}` }),
      }}
    >
      <style>{CSS}</style>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: cerrado ? 'center' : 'space-between',
          padding: '10px 12px 8px 16px',
        }}
      >
        {!cerrado && (
          <h2 style={{ margin: 0, fontFamily: Fonts.semibold, fontSize: 18, fontWeight: 'normal' }}>
            Plantas{' '}
            <span style={{ color: t.textoSec, fontSize: 13, fontVariantNumeric: 'tabular-nums' }}>
              {PLANTS.length}
            </span>
          </h2>
        )}
        <button
          type="button"
          className="pp-btn"
          onClick={() => fijarContraido(!cerrado)}
          aria-expanded={!cerrado}
          aria-controls={`${uid}-lista`}
          aria-label={cerrado ? 'Expandir panel de plantas' : 'Contraer panel de plantas'}
          style={{
            width: 44,
            height: 44,
            borderRadius: 10,
            border: `1px solid ${t.bordeSuave}`,
            background: t.superficie,
            color: t.texto,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons
            name={cerrado ? 'chevron-forward' : 'chevron-back'}
            size={18}
            color={t.texto}
            aria-hidden
          />
        </button>
      </div>

      {mapa && (
        <MapaRed
          filas={filas}
          sel={sel}
          oscuro={nombre === 'oscuro'}
          t={t}
          onElegir={elegir}
          onFalla={() => setFallaMapa(true)}
        />
      )}

      {!cerrado && (
        <div style={{ padding: '10px 12px 6px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <label
            className="pp-campo"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              height: 44,
              padding: '0 12px',
              borderRadius: 10,
              border: `1.5px solid ${t.bordeControl}`,
              background: t.superficie,
              boxSizing: 'border-box',
            }}
          >
            <Ionicons name="search" size={18} color={t.placeholder} aria-hidden />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Buscar planta…"
              aria-label="Buscar planta"
              autoComplete="off"
              spellCheck={false}
              style={{
                flex: 1,
                minWidth: 0,
                height: '100%',
                border: 0,
                outline: 'none',
                background: 'transparent',
                color: t.texto,
                fontFamily: Fonts.regular,
                fontSize: 15,
              }}
            />
          </label>
          <div
            role="group"
            aria-label="Filtrar por estado"
            style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}
          >
            {FILTROS_RED.map((f) => {
              const on = f.id === filtro;
              return (
                <button
                  key={f.id}
                  type="button"
                  className="pp-btn"
                  aria-pressed={on}
                  onClick={() => setFiltro(f.id)}
                  style={{
                    minHeight: 44,
                    padding: '0 10px',
                    borderRadius: 999,
                    cursor: 'pointer',
                    fontFamily: on ? Fonts.semibold : Fonts.medium,
                    fontSize: 13,
                    background: on ? t.accion : 'transparent',
                    color: on ? t.sobreAccion : t.texto,
                    border: `1px solid ${on ? t.accion : t.bordeSuave}`,
                  }}
                >
                  {f.label}{' '}
                  <span style={{ fontVariantNumeric: 'tabular-nums', opacity: 0.85 }}>
                    {conteos[f.id]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div
        id={`${uid}-lista`}
        ref={lista}
        role="list"
        aria-label="Plantas"
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          padding: cerrado ? '4px 10px 12px' : '4px 12px 12px',
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
        }}
        onScroll={() => setTip(null)}
      >
        {visibles.length === 0 && (
          <p style={{ margin: '6px 4px', color: t.textoSec, fontSize: 13 }}>
            Ninguna planta coincide.
          </p>
        )}
        {visibles.map((f) => {
          const i = filas.indexOf(f);
          const elegida = i === sel;
          const c = colores(t, f.r.estado);
          const etiqueta = `${f.nombre}, ${f.r.texto}${f.r.valor ? `, ${f.r.valor.texto}` : ''}${
            elegida ? ', seleccionada' : ''
          }`;
          const mostrarTip = (el: HTMLElement) => {
            if (!cerrado) return;
            const b = el.getBoundingClientRect();
            setTip({
              texto: `${f.nombre} · ${f.r.texto}`,
              x: b.right + 10,
              y: b.top + b.height / 2,
            });
          };
          return (
            <div role="listitem" key={f.id}>
              <button
                type="button"
                className="pp-btn pp-fila"
                aria-pressed={elegida}
                aria-label={etiqueta}
                onClick={() => elegir(i)}
                onPointerEnter={(e) => mostrarTip(e.currentTarget)}
                onPointerLeave={() => setTip(null)}
                onFocus={(e) => mostrarTip(e.currentTarget)}
                onBlur={() => setTip(null)}
                style={{
                  width: '100%',
                  minHeight: 56,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: cerrado ? 'center' : 'flex-start',
                  gap: 10,
                  padding: cerrado ? 8 : '8px 10px',
                  borderRadius: 12,
                  cursor: 'pointer',
                  textAlign: 'left',
                  color: t.texto,
                  background: elegida ? t.seleccionado : inmersiva ? 'transparent' : t.fila,
                  border: `1px solid ${elegida ? t.foco : inmersiva ? v.linea : t.bordeFila}`,
                }}
              >
                <MiniTanque id={`${uid}-${f.id}`} nivel={f.r.nivel} color={c.relleno} t={t} />
                {!cerrado && (
                  <>
                    <span
                      style={{
                        flex: 1,
                        minWidth: 0,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 2,
                      }}
                    >
                      <span
                        style={{
                          fontFamily: Fonts.medium,
                          fontSize: 14,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {f.nombre}
                      </span>
                      <span
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 5,
                          fontSize: 12,
                          color: c.texto,
                        }}
                      >
                        <Ionicons name={ICONO[f.r.estado]} size={13} color={c.texto} aria-hidden />
                        <span
                          style={{
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {f.r.texto}
                        </span>
                      </span>
                    </span>
                    <span
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'flex-end',
                        gap: 2,
                      }}
                    >
                      <span
                        style={{
                          fontFamily: Fonts.semibold,
                          fontSize: 13,
                          fontVariantNumeric: 'tabular-nums',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {f.r.valor?.texto ?? '—'}
                      </span>
                      <Tendencia plantId={f.id} clave={f.r.valor?.key} color={c.texto} />
                    </span>
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>

      {tip && (
        <div
          aria-hidden
          style={{
            position: 'fixed',
            left: tip.x,
            top: tip.y,
            transform: 'translateY(-50%)',
            zIndex: 50,
            pointerEvents: 'none',
            padding: '6px 10px',
            borderRadius: 8,
            background: t.superficie,
            border: `1px solid ${t.bordeSuave}`,
            boxShadow: '0 6px 18px var(--pp-sombra)',
            color: t.texto,
            fontFamily: Fonts.medium,
            fontSize: 13,
            whiteSpace: 'nowrap',
          }}
        >
          {tip.texto}
        </div>
      )}
    </aside>
  );
}

/** Tanque de 26×36 con el agua al nivel real; la ola solo se mueve con animaciones permitidas. */
function MiniTanque({
  id,
  nivel,
  color,
  t,
}: {
  id: string;
  nivel: number | null;
  color: string;
  t: Paleta;
}) {
  const y = 31 - (nivel ?? 0) * 26;
  return (
    <svg width={26} height={36} viewBox="0 0 26 36" aria-hidden style={{ flex: 'none' }}>
      <defs>
        <clipPath id={id}>
          <path d="M2 5 L2 31 A11 4 0 0 0 24 31 L24 5 Z" />
        </clipPath>
      </defs>
      <path d="M2 5 L2 31 A11 4 0 0 0 24 31 L24 5" fill={t.divisor} />
      {nivel !== null && (
        <g clipPath={`url(#${id})`}>
          <rect x={0} y={y} width={26} height={40} fill={color} opacity={0.85} />
          <path
            className="pp-ola"
            d={`M0 ${y} q6 -3 12 0 t12 0 t12 0 t12 0 V${y + 3} H0 Z`}
            fill="#fff"
            opacity={0.35}
          />
        </g>
      )}
      <ellipse cx={13} cy={5} rx={11} ry={4} fill="none" stroke={t.bordeControl} />
      <path d="M2 5 L2 31 A11 4 0 0 0 24 31 L24 5" fill="none" stroke={t.bordeControl} />
    </svg>
  );
}

/** Mini tendencia del valor clave con lo recibido en esta sesión (nada si aún no hay 2 lecturas). */
function Tendencia({ plantId, clave, color }: { plantId: string; clave?: string; color: string }) {
  const datos = clave ? muestras(plantId, clave) : [];
  const d = datos.length > 1 ? rutaTendencia(datos, escala(datos), 46, 12) : '';
  return (
    <svg width={46} height={14} viewBox="0 -1 46 14" aria-hidden>
      {d && <path d={d} fill="none" stroke={color} strokeWidth={1.6} />}
    </svg>
  );
}

function MapaRed({
  filas,
  sel,
  oscuro,
  t,
  onElegir,
  onFalla,
}: {
  filas: Fila[];
  sel: number;
  oscuro: boolean;
  t: Paleta;
  onElegir: (i: number) => void;
  onFalla: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const escena = useRef<EscenaRed | null>(null);
  const [hover, setHover] = useState(-1);
  const torres: TorreRed[] = filas.map((f) => ({ nivel: f.r.nivel, estado: TORRE[f.r.estado] }));
  const ultimo = useRef({ torres, sel, oscuro, onElegir, onFalla });
  // Declarado antes del efecto que crea la escena: así la crea con los valores de este render.
  useEffect(() => {
    ultimo.current = { torres, sel, oscuro, onElegir, onFalla };
  });

  useEffect(() => {
    const lienzo = canvas.current;
    if (!lienzo) return;
    let vivo = true;
    import('./red-escena')
      .then((m) => {
        if (!vivo) return;
        const u = ultimo.current;
        const e = m.crearRed(lienzo, u.torres, u.sel, u.oscuro);
        e.alApuntar(setHover);
        e.alElegir((i) => ultimo.current.onElegir(i));
        escena.current = e;
      })
      .catch(() => vivo && ultimo.current.onFalla());
    return () => {
      vivo = false;
      escena.current?.destruir();
      escena.current = null;
    };
  }, []);
  useEffect(() => escena.current?.actualizar(torres, sel));
  useEffect(() => escena.current?.tema(oscuro), [oscuro]);

  const h = filas[hover];
  const leyenda: [string, string][] = [
    [t.enVivo, 'En línea'],
    [t.critico, 'Alarma'],
    [t.integracion, 'Sin datos'],
  ];
  return (
    <div
      style={{
        margin: '0 12px',
        position: 'relative',
        height: 168,
        flex: 'none',
        borderRadius: 14,
        overflow: 'hidden',
        border: `1px solid ${t.bordeSuave}`,
        background: t.fondo,
      }}
    >
      <canvas
        ref={canvas}
        role="img"
        aria-label="Mapa 3D de la red de plantas. Elige una torre o una planta de la lista."
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }}
      />
      <span
        style={{
          position: 'absolute',
          left: 10,
          top: 8,
          fontSize: 12,
          color: t.textoSec,
          pointerEvents: 'none',
        }}
      >
        Red de plantas
      </span>
      <span
        aria-hidden
        style={{
          position: 'absolute',
          left: 10,
          bottom: 6,
          display: 'flex',
          gap: 10,
          fontSize: 12,
          color: t.textoSec,
          pointerEvents: 'none',
        }}
      >
        {leyenda.map(([c, l]) => (
          <span key={l} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <span style={{ width: 8, height: 8, borderRadius: 4, background: c }} />
            {l}
          </span>
        ))}
      </span>
      {h && (
        <span
          aria-hidden
          style={{
            position: 'absolute',
            right: 8,
            top: 8,
            maxWidth: 190,
            padding: '4px 8px',
            borderRadius: 8,
            background: t.superficie,
            border: `1px solid ${t.bordeSuave}`,
            fontFamily: Fonts.medium,
            fontSize: 12,
            color: t.texto,
            pointerEvents: 'none',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {h.nombre} · {h.r.texto}
        </span>
      )}
    </div>
  );
}

// Inclinación, ola y foco. Todo el movimiento cuelga de `.pp-anim` (sin «Reducido» ni «reducir
// movimiento»); la media query es una segunda red por si el sistema cambia antes que el tema.
const CSS = `
.pp-btn:focus-visible{outline:2px solid var(--pp-foco);outline-offset:2px}
.pp-campo:focus-within{border-color:var(--pp-foco)!important}
.pp-fila:not([aria-pressed="true"]):hover{background-color:var(--pp-hover)!important}
.pp-anim .pp-fila{transition:transform .22s cubic-bezier(.2,.8,.2,1),box-shadow .22s;transform-origin:left center}
.pp-anim .pp-fila:hover{transform:perspective(700px) rotateY(-6deg) translateX(3px);box-shadow:-8px 10px 22px var(--pp-sombra)}
.pp-anim .pp-ola{animation:pp-ola 2.6s linear infinite}
@keyframes pp-ola{to{transform:translateX(-24px)}}
@media (prefers-reduced-motion: reduce){.pp-anim .pp-fila{transition:none}.pp-anim .pp-fila:hover{transform:none}.pp-anim .pp-ola{animation:none}}
`;
