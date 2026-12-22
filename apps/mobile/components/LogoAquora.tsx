import { useId } from 'react';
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
export function LogoAquora({
  compacto = false,
  escala = 1,
  colores,
}: {
  compacto?: boolean;
  /** Tamaño relativo (1 = cabecera). */
  escala?: number;
  /** Colores fijos, p. ej. sobre el panel oscuro del login operacional en los dos temas. */
  colores?: { texto: string; firma: string };
}) {
  const { t } = useTheme();
  const k = escala;
  const [archivo] = useFonts({ ArchivoBlack_400Regular });
  return (
    <View
      style={{ flexDirection: 'row', alignItems: 'center', gap: 8 * k }}
      accessible
      accessibilityLabel="Aquora, creado por Xpertic"
    >
      <MarcaX tamano={compacto ? 22 : 28 * k} />
      {/* En la cabecera angosta solo la «X»: el nombre no cabe junto a los iconos. */}
      {!compacto && (
        <View>
          <Text
            style={{
              fontFamily: archivo ? 'ArchivoBlack_400Regular' : Fonts.semibold,
              fontSize: 18 * k,
              lineHeight: 20 * k,
              letterSpacing: 0.7 * k,
              color: colores?.texto ?? t.texto,
            }}
          >
            AQUORA
          </Text>
          <Text
            style={{
              fontFamily: Fonts.semibold,
              fontSize: 9 * k,
              lineHeight: 11 * k,
              letterSpacing: 1.8 * k,
              color: colores?.firma ?? t.enlace,
            }}
          >
            CREADO POR XPERTIC
          </Text>
        </View>
      )}
    </View>
  );
}

/** La «X» de la marca con su degradado. Ids propios por instancia: puede haber varias en pantalla. */
export function MarcaX({ tamano }: { tamano: number }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const a = `marcaA${id}`;
  const b = `marcaB${id}`;
  return (
    <Svg width={tamano} height={tamano} viewBox="0 0 40 40">
      <Defs>
        <LinearGradient id={a} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={DEGRADADO_MARCA[0]} />
          <Stop offset="1" stopColor={DEGRADADO_MARCA[1]} />
        </LinearGradient>
        <LinearGradient id={b} x1="1" y1="0" x2="0" y2="1">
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
        fill={`url(#${a})`}
      />
      <Rect
        x={15}
        y={1}
        width={10}
        height={38}
        rx={5}
        transform="rotate(-45 20 20)"
        fill={`url(#${b})`}
        opacity={0.92}
      />
    </Svg>
  );
}
