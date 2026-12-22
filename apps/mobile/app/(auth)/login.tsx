import { forwardRef, useEffect, useRef, useState, type ReactNode, type ComponentRef } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
  Animated,
  Easing,
  useWindowDimensions,
  type TextInputProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '../../components/AppIcon';
import { router } from 'expo-router';
import { AppUpdateBanner } from '../../components/AppUpdateBanner';
import { WaterBackground } from '../../components/WaterBackground';
import { LogoRipples } from '../../components/LogoRipples';
import { LogoAquora } from '../../components/LogoAquora';
import { ThemeToggle } from '../../components/ThemeToggle';
import { FondoLogin } from '../../components/FondoLogin';
import { PanelVidrio } from '../../components/PanelVidrio';
import { BrilloBoton, HeroInmersivo, SelectorExperiencia } from '../../components/LoginInmersivo';
import { LOGIN_INMERSIVO } from '../../constants/inmersivo';
import { PLANTS } from '../../context/PlantContext';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useAuth } from '../../context/AuthContext';
import { checkServerHealth } from '../../services/api';
import { runningVersion } from '../../services/app-release';
import { apiLogin } from '../../services/auth';
import { validateLogin, type LoginFieldErrors } from '../../services/login-validation';
import { toast } from '../../services/toast-store';
import Colors from '../../constants/colors';
import { Fonts, usePoppins } from '../../constants/fonts';
import { estilosConTema, useTheme } from '../../context/ThemeContext';

const L = Colors.login;
/** Desde este ancho el login usa dos columnas (panel de agua + formulario). */
const WIDE_BREAKPOINT = 900;
/** Fracción del panel izquierdo que cubre el agua en escritorio. */
const WIDE_WATER_LEVEL = 0.26;

export default function LoginScreen() {
  const { t, nombre, experiencia, animarAgua } = useTheme();
  // Experiencia guardada en el equipo (primera vez: web inmersiva, Android operacional).
  const inmersiva = experiencia === 'inmersiva';
  const styles = useStyles();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [pressScale] = useState(() => new Animated.Value(1));
  const reducedMotion = useReducedMotion();
  useEffect(() => {
    if (isLoading || reducedMotion) pressScale.setValue(1);
    return () => pressScale.stopAnimation();
  }, [isLoading, reducedMotion, pressScale]);
  function animatePress(value: number) {
    pressScale.stopAnimation();
    if (reducedMotion) return pressScale.setValue(1);
    Animated.timing(pressScale, {
      toValue: value,
      duration: 120,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }
  const [errors, setErrors] = useState<LoginFieldErrors>({});
  const emailRef = useRef<ComponentRef<typeof TextInput>>(null);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);
  // `disabled` del botón llega un render tarde: dos Enter seguidos mandaban dos logins.
  const submitting = useRef(false);
  const { login } = useAuth();
  const { width } = useWindowDimensions();
  const isWide = width >= WIDE_BREAKPOINT;
  const [fontsLoaded, fontError] = usePoppins();
  // null = comprobando. Nunca se asume "en línea" sin respuesta real del backend.
  const [serverUp, setServerUp] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    checkServerHealth().then((ok) => alive && setServerUp(ok));
    return () => {
      alive = false;
    };
  }, []);

  async function handleLogin() {
    if (submitting.current) return;
    const found = validateLogin(email, password);
    setErrors(found);
    if (found.email) return emailRef.current?.focus();
    if (found.password) return passwordRef.current?.focus();

    submitting.current = true;
    setIsLoading(true);
    try {
      const { token, user } = await apiLogin(email.trim(), password);
      await login(token, user, remember);
      toast.success('Sesión iniciada', 'Bienvenido a Aquora.');
      router.replace(user.role === 'civil' ? '/(app)/estado' : '/(app)/tablero');
    } catch (err) {
      // Mostrar el motivo REAL: un servidor caído o un rate-limit no son una contraseña mala.
      // Decir siempre "credenciales inválidas" manda a la gente a revisar lo que no falla.
      toast.error(
        'Error de acceso',
        err instanceof Error ? err.message : 'No se pudo iniciar sesión.',
        4000,
      );
    } finally {
      submitting.current = false;
      setIsLoading(false);
    }
  }

  // Mantener una señal de carga accesible mientras se cargan las fuentes.
  if (Platform.OS !== 'web' && !fontsLoaded && !fontError)
    return (
      <View style={[styles.safe, styles.loading]}>
        <ActivityIndicator color={t.marca} accessibilityLabel="Cargando Aquora" />
      </View>
    );

  const version = runningVersion();
  const serverLabel =
    serverUp === null
      ? 'Comprobando el servidor…'
      : serverUp
        ? 'Servidor en línea'
        : 'Sin conexión con el servidor';

  const olvide = (
    <Pressable
      onPress={() =>
        // No hay endpoint de recuperación de contraseña: el acceso lo restablece un administrador.
        toast.info(
          '¿Problemas para ingresar?',
          'Contacta al administrador de Aquora para recuperar tu acceso.',
        )
      }
      accessibilityRole="button"
      style={styles.linkTap}
    >
      <Text style={styles.linkMuted}>¿Olvidaste tu contraseña?</Text>
    </Pressable>
  );

  // Inmersiva de escritorio: tarjeta compacta que cabe entera en 1366×768 sin scroll.
  const compacta = inmersiva && isWide;
  const form = (
    <View style={styles.form}>
      <View style={styles.titleRow}>
        <Text style={[styles.title, compacta && styles.titleC]} accessibilityRole="header">
          Ingresa a Aquora
        </Text>
        <ThemeToggle color={t.texto} />
      </View>
      {!compacta && (
        <View style={styles.brandBar} accessible={false}>
          <View style={[styles.brandSeg, { flex: 55, backgroundColor: t.marca }]} />
          <View style={[styles.brandSeg, { flex: 30, backgroundColor: t.marcaVerde }]} />
          <View style={[styles.brandSeg, { flex: 15, backgroundColor: t.marcaAmarillo }]} />
        </View>
      )}
      <Text style={[styles.subtitle, compacta && styles.subtitleC]}>
        Acceso para operadores y personal autorizado.
      </Text>

      <Field
        compacto={compacta}
        ref={emailRef}
        label="Correo electrónico"
        icon="mail-outline"
        error={errors.email}
        value={email}
        onChangeText={(v) => {
          setEmail(v);
          if (errors.email) setErrors((e) => ({ ...e, email: undefined }));
        }}
        placeholder="nombre@empresa.co"
        keyboardType="email-address"
        autoComplete="email"
        textContentType="emailAddress"
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={255}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => passwordRef.current?.focus()}
      />

      <Field
        compacto={compacta}
        ref={passwordRef}
        label="Contraseña"
        icon="lock-closed-outline"
        error={errors.password}
        value={password}
        onChangeText={(v) => {
          setPassword(v);
          if (errors.password) setErrors((e) => ({ ...e, password: undefined }));
        }}
        secureTextEntry={!showPassword}
        autoComplete="current-password"
        textContentType="password"
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={200}
        returnKeyType="go"
        onSubmitEditing={handleLogin}
        accessory={
          <Pressable
            onPress={() => setShowPassword((v) => !v)}
            style={styles.eye}
            accessibilityRole="button"
            accessibilityLabel={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          >
            <Ionicons
              name={showPassword ? 'eye-off-outline' : 'eye-outline'}
              size={22}
              color={t.textoSec}
            />
          </Pressable>
        }
      />

      <Pressable
        onPress={() => setRemember((value) => !value)}
        disabled={isLoading}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: remember, disabled: isLoading }}
        aria-checked={remember}
        style={[styles.rememberRow, compacta && { minHeight: 40 }]}
      >
        <Ionicons name={remember ? 'checkbox' : 'square-outline'} size={22} color={t.marca} />
        <Text style={styles.rememberText}>Recordar sesión en este dispositivo</Text>
      </Pressable>
      {!remember && (
        <Text style={styles.hint}>Al recargar o cerrar la app tendrás que iniciar sesión.</Text>
      )}

      <Animated.View style={{ transform: [{ scale: pressScale }] }}>
        <Pressable
          onPressIn={() => animatePress(0.985)}
          onPressOut={() => animatePress(1)}
          onPress={handleLogin}
          disabled={isLoading}
          accessibilityRole="button"
          accessibilityState={{ busy: isLoading, disabled: isLoading }}
          // react-native-web 0.21 ya no traduce accessibilityState: los aria-* cubren la web.
          aria-busy={isLoading}
          aria-disabled={isLoading}
          style={({ pressed }) => [
            styles.btnPrimary,
            compacta && styles.btnC,
            inmersiva
              ? [styles.btnInmersivo, (pressed || isLoading) && { opacity: 0.88 }]
              : (pressed || isLoading) && { backgroundColor: t.accionPresionada },
          ]}
        >
          {inmersiva && <BrilloBoton animar={animarAgua && !isLoading} />}
          {isLoading && <ActivityIndicator color={t.sobreAccion} />}
          <Text style={styles.btnPrimaryText}>{isLoading ? 'Ingresando…' : 'Ingresar'}</Text>
        </Pressable>
      </Animated.View>

      {compacta ? (
        // Compacta: los dos enlaces en una fila, sin «¿Aún no tienes cuenta?».
        <>
          <View style={styles.filaEnlaces}>
            {olvide}
            <Pressable
              onPress={() => router.push('/(auth)/register')}
              accessibilityRole="link"
              accessibilityLabel="Solicitar acceso: ¿aún no tienes cuenta?"
              style={styles.linkTap}
            >
              <Text style={styles.linkGreen}>Solicitar acceso</Text>
            </Pressable>
          </View>
          <Text style={[styles.hint, styles.hintC]}>
            Las cuentas nuevas son de consulta hasta que un administrador las apruebe.
          </Text>
        </>
      ) : (
        <>
          {olvide}
          <View style={styles.divider} />

          {/* El alta crea SIEMPRE una cuenta Civil (solo consulta); elevar el rol es
              potestad de un administrador. Ver app/(auth)/register.tsx. */}
          <View style={styles.registerRow}>
            <Text style={styles.registerText}>¿Aún no tienes cuenta?</Text>
            <Pressable
              onPress={() => router.push('/(auth)/register')}
              accessibilityRole="link"
              style={styles.linkTap}
            >
              <Text style={styles.linkGreen}>Solicitar acceso</Text>
            </Pressable>
          </View>
          <Text style={styles.hint}>
            Las cuentas nuevas son de consulta hasta que un administrador las apruebe.
          </Text>
        </>
      )}

      <SelectorExperiencia />

      {/* En WEB ofrece descargar la app (mismo gesto que "crear cuenta nueva"); en la APK avisa
          si la instalada se quedó atrás. El propio componente decide cuál aplica y si mostrarse
          — aquí no hace falta ramificar por plataforma. */}
      <AppUpdateBanner modo="descarga" compacto={compacta} />
      <AppUpdateBanner modo="actualizacion" />

      <View
        style={[styles.footer, compacta && { marginTop: 6 }]}
        accessible
        accessibilityLabel={serverLabel}
      >
        <View style={[styles.dot, { backgroundColor: serverUp ? t.enVivo : t.placeholder }]} />
        <Text style={styles.footerText}>
          {serverLabel}
          {version ? ` · v${version}` : ''}
        </Text>
      </View>
    </View>
  );

  const servidor = { texto: serverLabel, enLinea: serverUp === true };
  if (inmersiva) {
    const cielo = LOGIN_INMERSIVO[nombre].cielo[1];
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: cielo }]} role="main">
        <FondoLogin nivel={isWide ? 0.3 : 0.36} animar={animarAgua} />
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.flex}
        >
          <ScrollView
            contentContainerStyle={isWide ? styles.inmWide : styles.inmNarrow}
            keyboardShouldPersistTaps="handled"
          >
            <HeroInmersivo
              grande={isWide}
              animar={animarAgua}
              servidor={servidor}
              plantas={PLANTS.length}
            />
            <PanelVidrio style={isWide ? styles.cardWide : styles.cardNarrow}>{form}</PanelVidrio>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} role="main">
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.flex}
      >
        {isWide ? (
          <View style={styles.wideRow}>
            {/* El logo y la frase se centran en la parte seca, por encima del agua. */}
            <View style={styles.wideWater}>
              <WaterBackground level={WIDE_WATER_LEVEL} />
              <LogoRipples width={260} height={170}>
                <LogoAquora escala={2} colores={{ texto: L.text, firma: L.textSecondary }} />
              </LogoRipples>
              <Text style={styles.tagline}>
                Monitoreo de plantas de agua, en una sola pantalla.
              </Text>
              <Text style={styles.taglineSub}>
                Caudal, presión, niveles y calidad del agua en tiempo real.
              </Text>
            </View>
            <ScrollView
              style={styles.flex}
              contentContainerStyle={styles.wideFormScroll}
              keyboardShouldPersistTaps="handled"
            >
              {form}
            </ScrollView>
          </View>
        ) : (
          <ScrollView
            contentContainerStyle={styles.narrowScroll}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.narrowWater}>
              <WaterBackground level={0.2} />
              <LogoRipples width={240} height={108}>
                <LogoAquora escala={1.3} colores={{ texto: L.text, firma: L.textSecondary }} />
              </LogoRipples>
            </View>
            <View style={styles.narrowForm}>{form}</View>
          </ScrollView>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

interface FieldProps extends TextInputProps {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  error?: string;
  /** Elemento a la derecha del campo (el ojo de la contraseña). */
  accessory?: ReactNode;
  /** Tarjeta compacta del login inmersivo de escritorio: campo de 46 px y 12 px hasta el siguiente. */
  compacto?: boolean;
}

/** Campo con etiqueta, icono y tres estados: normal, foco (borde azul + halo) y error. */
const Field = forwardRef<ComponentRef<typeof TextInput>, FieldProps>(function Field(
  { label, icon, error, accessory, compacto = false, onFocus, onBlur, ...input },
  ref,
) {
  const { t } = useTheme();
  const styles = useStyles();
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      {/* El halo es un anillo exterior siempre presente (transparente sin foco): así el foco no
          mueve el diseño, y se ve igual en iOS, Android y web. */}
      <View style={[styles.halo, focused && !error && { borderColor: L.focusHalo }]}>
        <View
          style={[
            styles.inputRow,
            compacto && { height: 46 },
            focused && { borderColor: t.foco },
            !!error && { borderColor: t.critico },
          ]}
        >
          <Ionicons name={icon} size={20} color={t.textoSec} />
          <TextInput
            ref={ref}
            style={styles.input}
            placeholderTextColor={t.placeholder}
            accessibilityLabel={label}
            aria-invalid={!!error}
            onFocus={(e) => {
              setFocused(true);
              onFocus?.(e);
            }}
            onBlur={(e) => {
              setFocused(false);
              onBlur?.(e);
            }}
            {...input}
          />
          {accessory}
        </View>
      </View>
      {/* Siempre montado para que el lector de pantalla anuncie el mensaje al aparecer. */}
      <Text
        style={[styles.fieldError, compacto && styles.fieldErrorC]}
        accessibilityLiveRegion="polite"
        aria-live="polite"
      >
        {error ?? ''}
      </Text>
    </View>
  );
});

// El panel de marca (agua, logo, frase) usa `Colors.login` FIJO: es oscuro en los dos temas.
// Solo el formulario sigue el tema.
const useStyles = estilosConTema((t) => ({
  rememberRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 },
  rememberText: { flex: 1, fontFamily: Fonts.regular, fontSize: 13, color: t.textoSec },
  safe: { flex: 1, backgroundColor: t.fondo },
  flex: { flex: 1 },
  loading: { alignItems: 'center', justifyContent: 'center' },

  // Escritorio/tablet: panel de agua a la izquierda, formulario centrado a la derecha.
  wideRow: { flex: 1, flexDirection: 'row', padding: 24, gap: 24 },
  wideWater: {
    flex: 0.9,
    borderRadius: 16,
    paddingVertical: 96,
    backgroundColor: L.waterPanel,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 48,
    overflow: 'hidden',
  },
  wideFormScroll: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingVertical: 40,
  },
  tagline: {
    marginTop: 28,
    fontFamily: Fonts.semibold,
    fontSize: 32,
    lineHeight: 44,
    color: L.text,
    textAlign: 'center',
    maxWidth: 440,
  },
  taglineSub: {
    marginTop: 10,
    fontFamily: Fonts.regular,
    fontSize: 16,
    lineHeight: 24,
    color: L.textSecondary,
    textAlign: 'center',
    maxWidth: 440,
  },

  // En celular, el logo compacto deja visible la acción principal sin recorrer un hero.
  narrowScroll: { flexGrow: 1 },
  narrowWater: {
    height: 152,
    backgroundColor: L.waterPanel,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 12,
    overflow: 'hidden',
  },
  narrowForm: { paddingHorizontal: 24, paddingTop: 24, paddingBottom: 28, alignItems: 'center' },

  form: { width: '100%', maxWidth: 440 },
  title: {
    flexShrink: 1,
    fontFamily: Fonts.semibold,
    fontSize: 28,
    lineHeight: 38,
    color: t.texto,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },

  // Inmersiva: héroe + tarjeta de vidrio sobre el agua.
  inmWide: {
    flexGrow: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    // Con wrap, sin esto la fila queda arriba y la tarjeta no se centra en la pantalla.
    alignContent: 'center',
    justifyContent: 'space-between',
    gap: 40,
    paddingVertical: 24,
    paddingHorizontal: '7%',
  },
  inmNarrow: {
    flexGrow: 1,
    alignItems: 'center',
    gap: 18,
    paddingHorizontal: 18,
    paddingTop: 36,
    paddingBottom: 28,
  },
  cardWide: { width: 400, maxWidth: '100%', borderRadius: 24, padding: 28 },
  titleC: { fontSize: 24, lineHeight: 30 },
  subtitleC: { marginTop: 4, marginBottom: 14, fontSize: 14, lineHeight: 20 },
  fieldErrorC: { minHeight: 12, marginTop: 2, fontSize: 12, lineHeight: 16 },
  btnC: { height: 46, marginTop: 6 },
  hintC: { fontSize: 12, lineHeight: 17, marginBottom: 2 },
  filaEnlaces: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardNarrow: { width: '100%', maxWidth: 440, borderRadius: 22, padding: 20 },
  brandBar: {
    flexDirection: 'row',
    width: 72,
    height: 4,
    marginTop: 10,
    borderRadius: 2,
    overflow: 'hidden',
  },
  brandSeg: { height: '100%' },
  subtitle: {
    marginTop: 12,
    marginBottom: 24,
    fontFamily: Fonts.regular,
    fontSize: 15,
    lineHeight: 22,
    color: t.textoSec,
  },

  field: { marginBottom: 4 },
  label: { fontFamily: Fonts.medium, fontSize: 14, color: t.texto, marginBottom: 6 },
  halo: { borderWidth: 3, borderColor: 'transparent', borderRadius: 17, margin: -3 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 52,
    backgroundColor: t.superficie,
    borderRadius: 14,
    borderWidth: 1.5,
    // Borde del control ≥ 3:1 contra el campo (antes #24384A, 1,5:1): el mismo del buscador.
    borderColor: t.bordeControl,
    paddingLeft: 14,
    gap: 10,
  },
  input: {
    flex: 1,
    minWidth: 0,
    height: '100%',
    paddingRight: 14,
    fontFamily: Fonts.regular,
    fontSize: 16,
    color: t.texto,
    // En web el navegador dibuja su propio contorno encima del halo: el halo ya marca el foco.
    // Con estilo `auto` Chrome pinta su anillo aunque el ancho sea 0: hace falta `solid`.
    ...(Platform.OS === 'web' ? { outlineStyle: 'solid', outlineWidth: 0 } : null),
  },
  eye: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: 4 },
  fieldError: {
    minHeight: 20,
    marginTop: 4,
    fontFamily: Fonts.regular,
    fontSize: 13,
    lineHeight: 18,
    color: t.criticoTexto,
  },

  btnPrimary: {
    marginTop: 12,
    height: 52,
    flexDirection: 'row',
    gap: 10,
    backgroundColor: t.accion,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnInmersivo: { backgroundColor: 'transparent', overflow: 'hidden' },
  btnPrimaryText: { fontFamily: Fonts.semibold, color: t.sobreAccion, fontSize: 16 },

  linkTap: { minHeight: 44, justifyContent: 'center', alignSelf: 'center', paddingHorizontal: 8 },
  linkMuted: {
    fontFamily: Fonts.medium,
    fontSize: 14,
    color: t.textoSec,
    textDecorationLine: 'underline',
  },
  linkGreen: { fontFamily: Fonts.semibold, fontSize: 14, color: t.enlaceVerde },
  divider: { height: 1, backgroundColor: t.bordeSuave, marginVertical: 12 },
  registerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
  },
  registerText: { fontFamily: Fonts.regular, fontSize: 14, color: t.textoSec },
  hint: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    lineHeight: 19,
    color: t.textoSec,
    textAlign: 'center',
    marginTop: 2,
    marginBottom: 8,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 20,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  footerText: { fontFamily: Fonts.regular, fontSize: 13, color: t.textoSec },
}));
