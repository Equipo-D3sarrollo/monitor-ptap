import { createElement, useRef, type ReactNode } from 'react';
import { Animated, Platform, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { INMERSIVO } from '../constants/inmersivo';
import { useTheme } from '../context/ThemeContext';
import { useTilt } from '../hooks/useTilt';

const WEB = Platform.OS === 'web';

interface EventoPuntero {
  nativeEvent?: PointerEvent;
  currentTarget?: Element;
}

/**
 * Panel de vidrio de la experiencia inmersiva: fondo translúcido, borde fino y filo especular arriba.
 * Solo en web y con efectos «Cine»: halo de luz que sigue al puntero y, si `inclinable`, tilt ±6°.
 * `onPuntero` recibe la posición del ratón (-0,5 … 0,5 desde el centro), p. ej. para la cámara del
 * gemelo; al salir recibe (0, 0).
 */
export function PanelVidrio({
  children,
  style,
  alerta = false,
  inclinable = false,
  onPuntero,
  accessibilityLabel,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  alerta?: boolean;
  inclinable?: boolean;
  onPuntero?: (x: number, y: number) => void;
  accessibilityLabel?: string;
}) {
  const { nombre, fx } = useTheme();
  const v = INMERSIVO[nombre];
  const cine = WEB && fx === 'cine';
  const tilt = useTilt(cine && inclinable ? 6 : 0);
  const halo = useRef<HTMLDivElement | null>(null);

  const mover = (e: unknown) => {
    tilt.handlers.onPointerMove?.(e);
    const ev = e as EventoPuntero;
    if (ev.nativeEvent?.pointerType !== 'mouse' || !ev.currentTarget) return;
    const r = ev.currentTarget.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return;
    const x = ev.nativeEvent.clientX - r.left;
    const y = ev.nativeEvent.clientY - r.top;
    halo.current?.style.setProperty('--mx', `${x}px`);
    halo.current?.style.setProperty('--my', `${y}px`);
    onPuntero?.(x / r.width - 0.5, y / r.height - 0.5);
  };
  const salir = () => {
    tilt.handlers.onPointerLeave?.();
    halo.current?.style.setProperty('--my', '-30%');
    onPuntero?.(0, 0);
  };

  return (
    <Animated.View
      accessibilityLabel={accessibilityLabel}
      // Sin manejadores fuera de la web: en Android el panel es un View quieto.
      {...(WEB ? { onPointerMove: mover, onPointerLeave: salir } : {})}
      style={[
        {
          backgroundColor: v.vidrio,
          borderColor: alerta ? v.alertaLinea : v.linea,
          borderWidth: 1,
          borderRadius: 16,
          overflow: 'hidden',
        },
        WEB && ({ boxShadow: `${v.sombra}, inset 0 1px 0 ${v.especular}` } as ViewStyle),
        tilt.style,
        style,
      ]}
    >
      {cine && (
        <div
          ref={halo}
          aria-hidden
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            background: `radial-gradient(360px circle at var(--mx, 50%) var(--my, -30%), ${v.halo}, transparent 45%)`,
          }}
        />
      )}
      {children}
    </Animated.View>
  );
}

/** Fondo de la experiencia inmersiva: color propio del tema y dos luces radiales quietas. */
export function FondoInmersivo() {
  const { nombre } = useTheme();
  const v = INMERSIVO[nombre];
  if (WEB) {
    return createElement('div', {
      'aria-hidden': true,
      style: {
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        background: `radial-gradient(900px 520px at 18% -8%, ${v.luz1}, transparent 60%), radial-gradient(700px 480px at 92% 10%, ${v.luz2}, transparent 60%), ${v.fondo}`,
      },
    });
  }
  return (
    <Svg style={StyleSheet.absoluteFill} pointerEvents="none" aria-hidden>
      <Rect width="100%" height="100%" fill={v.fondo} />
      <Defs>
        <RadialGradient id="fondoLuz1" cx="15%" cy="0%" r="70%">
          <Stop offset="0" stopColor={v.luz1} />
          <Stop offset="1" stopColor={v.luz1} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#fondoLuz1)" />
    </Svg>
  );
}
