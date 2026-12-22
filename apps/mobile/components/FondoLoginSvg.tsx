import { StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { LOGIN_INMERSIVO } from '../constants/inmersivo';
import { useTheme } from '../context/ThemeContext';
import { WaterBackground } from './WaterBackground';

export interface PropsFondoLogin {
  /** Fracción de alto que cubren las olas. */
  nivel: number;
  animar: boolean;
}

/**
 * Fondo del login inmersivo en SVG: cielo con degradado radial y tres capas de olas (animadas en
 * Android con el driver nativo; quietas con «reducir movimiento» o efectos «Reducido»).
 */
export function FondoLoginSvg({ nivel, animar }: PropsFondoLogin) {
  const { nombre } = useTheme();
  const L = LOGIN_INMERSIVO[nombre];
  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      aria-hidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id="cieloLogin" cx="30%" cy="10%" r="90%">
            <Stop offset="0" stopColor={L.cielo[0]} />
            <Stop offset="0.6" stopColor={L.cielo[1]} />
            <Stop offset="1" stopColor={L.cielo[2]} />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#cieloLogin)" />
      </Svg>
      <WaterBackground level={nivel} colores={L.olas} quieta={!animar} />
    </View>
  );
}
