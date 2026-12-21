import { useMemo, useState } from 'react';
import { Animated, Easing, Platform, type ViewStyle } from 'react-native';

interface Tilt {
  handlers: { onPointerMove?: (e: unknown) => void; onPointerLeave?: () => void };
  style: Animated.WithAnimatedValue<ViewStyle> | null;
}

/**
 * Inclinación con el puntero (solo web, solo ratón). Con `maxGrados` 0, o fuera de la web, no
 * devuelve manejadores ni transformación: la tarjeta queda como siempre.
 *
 * Usa `Animated.Value` + `setValue`: mover el ratón no re-renderiza la tarjeta.
 */
export function useTilt(maxGrados: number): Tilt {
  const [x] = useState(() => new Animated.Value(0));
  const [y] = useState(() => new Animated.Value(0));
  const activo = Platform.OS === 'web' && maxGrados > 0;

  return useMemo<Tilt>(() => {
    if (!activo) return { handlers: {}, style: null };
    const mover = (e: unknown) => {
      const ev = e as { nativeEvent?: PointerEvent; currentTarget?: Element };
      if (ev.nativeEvent?.pointerType !== 'mouse' || !ev.currentTarget) return;
      const r = ev.currentTarget.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      // -0,5 … 0,5 desde el centro de la tarjeta.
      x.setValue((ev.nativeEvent.clientX - r.left) / r.width - 0.5);
      y.setValue((ev.nativeEvent.clientY - r.top) / r.height - 0.5);
    };
    const salir = () => {
      for (const v of [x, y]) {
        Animated.timing(v, { toValue: 0, duration: 220, easing: Easing.out(Easing.quad), useNativeDriver: false }).start();
      }
    };
    const grados = (v: Animated.Value, signo: number) =>
      v.interpolate({ inputRange: [-0.5, 0.5], outputRange: [`${-maxGrados * signo}deg`, `${maxGrados * signo}deg`] });
    return {
      handlers: { onPointerMove: mover, onPointerLeave: salir },
      style: { transform: [{ perspective: 900 }, { rotateX: grados(y, -1) }, { rotateY: grados(x, 1) }] },
    };
  }, [activo, maxGrados, x, y]);
}
