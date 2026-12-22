import { Text, View } from 'react-native';
import { useFonts } from 'expo-font';
import { ArchivoBlack_400Regular } from '@expo-google-fonts/archivo-black/400Regular';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Fonts } from '../constants/fonts';
import { DEGRADADO_MARCA } from '../constants/inmersivo';
import { useTheme } from '../context/ThemeContext';

/**
 * Logo de la experiencia inmersiva: «X» con degradado #38D6FF→#1F5FE0, AQUORA en Archivo Black y
 * «CREADO POR XPERTIC». Mientras carga la fuente se ve en Poppins (sin saltos de tamaño).
 */
export function LogoAquora({ compacto = false }: { compacto?: boolean }) {
  const { t } = useTheme();
  const [archivo] = useFonts({ ArchivoBlack_400Regular });
  return (
    <View
      style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
      accessible
      accessibilityLabel="Aquora, creado por Xpertic"
    >
      <Svg width={compacto ? 22 : 28} height={compacto ? 22 : 28} viewBox="0 0 40 40">
        <Defs>
          <LinearGradient id="logoAquoraA" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={DEGRADADO_MARCA[0]} />
            <Stop offset="1" stopColor={DEGRADADO_MARCA[1]} />
          </LinearGradient>
          <LinearGradient id="logoAquoraB" x1="1" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#8BEAFF" />
            <Stop offset="1" stopColor="#2A7BFF" />
          </LinearGradient>
        </Defs>
        <Rect
          x={15}
          y={1}
          width={10}
          height={38}
          rx={5}
          transform="rotate(45 20 20)"
          fill="url(#logoAquoraA)"
        />
        <Rect
          x={15}
          y={1}
          width={10}
          height={38}
          rx={5}
          transform="rotate(-45 20 20)"
          fill="url(#logoAquoraB)"
          opacity={0.92}
        />
      </Svg>
      {/* En la cabecera angosta solo la «X»: el nombre no cabe junto a los iconos. */}
      {!compacto && (
        <View>
          <Text
            style={{
              fontFamily: archivo ? 'ArchivoBlack_400Regular' : Fonts.semibold,
              fontSize: 18,
              lineHeight: 20,
              letterSpacing: 0.7,
              color: t.texto,
            }}
          >
            AQUORA
          </Text>
          <Text
            style={{
              fontFamily: Fonts.semibold,
              fontSize: 9,
              lineHeight: 11,
              letterSpacing: 1.8,
              color: t.enlace,
            }}
          >
            CREADO POR XPERTIC
          </Text>
        </View>
      )}
    </View>
  );
}
