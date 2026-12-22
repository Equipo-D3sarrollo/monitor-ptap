import { useEffect, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useFonts } from 'expo-font';
import { ArchivoBlack_400Regular } from '@expo-google-fonts/archivo-black/400Regular';
import { Fonts } from '../constants/fonts';
import { DEGRADADO_BOTON, INMERSIVO, LOGIN_INMERSIVO } from '../constants/inmersivo';
import { anilloFoco, enfocado, useTheme } from '../context/ThemeContext';
import { useTilt } from '../hooks/useTilt';
import { MarcaX } from './LogoAquora';
import { LogoRipples } from './LogoRipples';

const WEB = Platform.OS === 'web';

/**
 * Piezas del login inmersivo (los campos, botones y la lógica son los del login de siempre):
 * héroe con el orbe del logo, el brillo del botón «Ingresar» y el selector de experiencia.
 */

/** Orbe con la «X», ondas que se expanden y, en web, leve inclinación con el ratón. */
function Orbe({ tamano, animar }: { tamano: number; animar: boolean }) {
  const { nombre } = useTheme();
  const L = LOGIN_INMERSIVO[nombre];
  const { t } = useTheme();
  const tilt = useTilt(animar ? 14 : 0);
  const d = tamano * 0.72;
  return (
    <View {...tilt.handlers}>
      <LogoRipples width={tamano} height={tamano} ringColor={t.enlace} quieto={!animar}>
        <Animated.View
          style={[
            { width: d, height: d, alignItems: 'center', justifyContent: 'center' },
            WEB && { borderRadius: d / 2, boxShadow: `0 0 60px ${L.brillo}` },
            tilt.style,
          ]}
        >
          <Svg width={d} height={d} style={StyleSheet.absoluteFill}>
            <Defs>
              <RadialGradient id="orbeLogin" cx="35%" cy="30%" r="70%">
                <Stop offset="0" stopColor={L.orbe[0]} />
                <Stop offset="1" stopColor={L.orbe[1]} />
              </RadialGradient>
            </Defs>
            <Circle cx={d / 2} cy={d / 2} r={d / 2} fill="url(#orbeLogin)" />
          </Svg>
          {/* En un View: en web, lo posicionado (el círculo) se pinta encima de lo que no lo está. */}
          <View>
            <MarcaX tamano={d * 0.6} />
          </View>
        </Animated.View>
      </LogoRipples>
    </View>
  );
}

/** «AQUORA» grande con brillo y la firma. */
export function NombreMarca({ grande }: { grande: boolean }) {
  const { t, nombre } = useTheme();
  const L = LOGIN_INMERSIVO[nombre];
  const [archivo] = useFonts({ ArchivoBlack_400Regular });
  const tam = grande ? 76 : 40;
  return (
    <View accessible accessibilityRole="header" accessibilityLabel="Aquora, creado por Xpertic">
      <Text
        style={[
          {
            fontFamily: archivo ? 'ArchivoBlack_400Regular' : Fonts.semibold,
            fontSize: tam,
            lineHeight: tam * 1.05,
            letterSpacing: tam * 0.03,
            color: L.marca,
            textAlign: grande ? 'left' : 'center',
          },
          {
            textShadowColor: L.brillo,
            textShadowRadius: grande ? 40 : 26,
            textShadowOffset: { width: 0, height: 0 },
          },
        ]}
      >
        AQUORA
      </Text>
      <Text
        style={{
          marginTop: grande ? 8 : 6,
          fontFamily: Fonts.semibold,
          fontSize: grande ? 13 : 11,
          letterSpacing: grande ? 5 : 3.5,
          color: t.enlace,
          textAlign: grande ? 'left' : 'center',
        }}
      >
        CREADO POR XPERTIC
      </Text>
    </View>
  );
}

/** Héroe del login inmersivo. `grande`: escritorio (columna izquierda); si no, encabezado móvil. */
export function HeroInmersivo({
  grande,
  animar,
  servidor,
  plantas,
}: {
  grande: boolean;
  animar: boolean;
  servidor: { texto: string; enLinea: boolean };
  plantas: number;
}) {
  const { t, nombre } = useTheme();
  const v = INMERSIVO[nombre];
  if (!grande) {
    return (
      <View style={{ alignItems: 'center', gap: 12 }}>
        <Orbe tamano={120} animar={animar} />
        <NombreMarca grande={false} />
      </View>
    );
  }
  const chip = {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: v.linea,
    backgroundColor: v.vidrio,
  };
  const chipTexto = { fontFamily: Fonts.medium, fontSize: 13, color: t.texto };
  return (
    <View style={{ gap: 22, flexShrink: 1, maxWidth: 620 }}>
      <Orbe tamano={168} animar={animar} />
      <NombreMarca grande />
      <Text
        style={{ fontFamily: Fonts.semibold, fontSize: 34, lineHeight: 40, color: t.texto }}
        role="heading"
        aria-level={1}
      >
        Monitoreo de plantas de agua, en una sola pantalla.
      </Text>
      <Text style={{ fontFamily: Fonts.regular, fontSize: 16, lineHeight: 24, color: t.textoSec }}>
        Caudal, presión, niveles y calidad del agua en tiempo real.
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <View style={chip} accessible accessibilityLabel={servidor.texto}>
          <View
            style={{
              width: 8,
              height: 8,
              borderRadius: 4,
              backgroundColor: servidor.enLinea ? t.enVivo : t.placeholder,
            }}
          />
          <Text style={chipTexto}>{servidor.texto}</Text>
        </View>
        <View style={chip}>
          <Text style={chipTexto}>{plantas} plantas de agua</Text>
        </View>
        <View style={chip}>
          <Text style={chipTexto}>Web y Android</Text>
        </View>
      </View>
    </View>
  );
}

const BRILLO_CSS =
  '@keyframes aquora-brillo{from{transform:translateX(-120%) skewX(-20deg)}to{transform:translateX(420%) skewX(-20deg)}}@media(prefers-reduced-motion:reduce){.aquora-brillo{animation:none!important;opacity:0}}';

/**
 * Fondo del botón «Ingresar» inmersivo: degradado (texto blanco ≥ 4,5:1) y una franja de luz que lo
 * recorre cada 3 s. Va DENTRO del Pressable de siempre, detrás del texto, sin captar toques.
 */
export function BrilloBoton({ animar }: { animar: boolean }) {
  const [ancho, setAncho] = useState(0);
  const [x] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (WEB || !animar || ancho === 0) return;
    const loop = Animated.loop(
      Animated.timing(x, {
        toValue: 1,
        duration: 3000,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true,
        isInteraction: false,
      }),
    );
    loop.start();
    return () => {
      loop.stop();
      x.setValue(0);
    };
  }, [animar, ancho, x]);
  const franja = {
    position: 'absolute' as const,
    top: 0,
    bottom: 0,
    width: '25%' as const,
  };
  const luz = (
    <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 10 10">
      <Defs>
        <LinearGradient id="brilloBoton" x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0} />
          <Stop offset="0.5" stopColor="#FFFFFF" stopOpacity={0.4} />
          <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Rect width={10} height={10} fill="url(#brilloBoton)" />
    </Svg>
  );
  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { overflow: 'hidden', borderRadius: 14 }]}
      onLayout={(e) => setAncho(e.nativeEvent.layout.width)}
    >
      <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 10 10">
        <Defs>
          <LinearGradient id="fondoBoton" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={DEGRADADO_BOTON[0]} />
            <Stop offset="1" stopColor={DEGRADADO_BOTON[1]} />
          </LinearGradient>
        </Defs>
        <Rect width={10} height={10} fill="url(#fondoBoton)" />
      </Svg>
      {animar && WEB && (
        <>
          <style>{BRILLO_CSS}</style>
          <div
            className="aquora-brillo"
            style={{ ...franja, left: 0, animation: 'aquora-brillo 3.2s ease-in-out infinite' }}
          >
            {luz}
          </div>
        </>
      )}
      {animar && !WEB && ancho > 0 && (
        <Animated.View
          style={[
            franja,
            {
              left: 0,
              transform: [
                {
                  translateX: x.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-ancho * 0.3, ancho * 1.05],
                  }),
                },
                { skewX: '-20deg' },
              ],
            },
          ]}
        >
          {luz}
        </Animated.View>
      )}
    </View>
  );
}

/** «Experiencia: Inmersiva · Operacional». La actual en negrita; la otra, tocable. */
export function SelectorExperiencia() {
  const { t, experiencia, setExperiencia } = useTheme();
  const opciones = [
    ['inmersiva', 'Inmersiva'],
    ['operacional', 'Operacional'],
  ] as const;
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel="Experiencia"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        flexWrap: 'wrap',
      }}
    >
      <Text style={{ fontFamily: Fonts.regular, fontSize: 13, color: t.textoSec }}>
        Experiencia:
      </Text>
      {opciones.map(([id, texto], i) => {
        const actual = experiencia === id;
        return (
          <View key={id} style={{ flexDirection: 'row', alignItems: 'center' }}>
            {i > 0 && <Text style={{ fontSize: 13, color: t.textoSec }}>·</Text>}
            <Pressable
              onPress={() => setExperiencia(id)}
              accessibilityRole="radio"
              accessibilityState={{ checked: actual }}
              aria-checked={actual}
              hitSlop={4}
              style={(estado) => [
                { minHeight: 44, justifyContent: 'center', paddingHorizontal: 6, borderRadius: 6 },
                enfocado(estado) && anilloFoco(t),
              ]}
            >
              <Text
                style={
                  actual
                    ? { fontFamily: Fonts.semibold, fontSize: 13, color: t.texto }
                    : {
                        fontFamily: Fonts.medium,
                        fontSize: 13,
                        color: t.enlace,
                        textDecorationLine: 'underline',
                      }
                }
              >
                {texto}
              </Text>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}
