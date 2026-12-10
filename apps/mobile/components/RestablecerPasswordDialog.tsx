import { useState } from 'react';
import { Modal, View, Text, TextInput, ScrollView, TouchableOpacity, Platform, ActivityIndicator } from 'react-native';
import Ionicons from './AppIcon';
import { ROLE_LABELS, type UserSummary } from '@ptap/shared';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { validatePassword } from '../services/profile-validation';
import { canGeneratePassword, generateSecurePassword } from '../services/secure-password';
import { resetUserPassword } from '../services/users';
import { estilosConTema, useTheme } from '../context/ThemeContext';

/**
 * Restablecer la contraseña de un civil u operador, en dos pasos: se escribe (o se genera) y después
 * se CONFIRMA. La pantalla lo monta al abrirlo, así que cada apertura empieza en blanco.
 *
 * "Generar segura" solo aparece si existe `crypto.getRandomValues` (ver `secure-password.ts`).
 */
interface Props {
  user: UserSummary;
  onDone: (user: UserSummary) => void;
  onCancel: () => void;
}

export function RestablecerPasswordDialog({ user, onDone, onCancel }: Props) {
  const { t } = useTheme();
  const styles = useStyles();
  const reducedMotion = useReducedMotion();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [visible, setVisible] = useState(false);
  const [step, setStep] = useState<'form' | 'confirm'>('form');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [canGenerate] = useState(canGeneratePassword);

  function generar() {
    const pw = generateSecurePassword();
    setPassword(pw);
    setConfirm(pw);
    setVisible(true); // hay que leerla para entregarla
    setError(null);
  }

  function continuar() {
    const problem = validatePassword(password) ?? (password !== confirm ? 'Las contraseñas no coinciden' : null);
    setError(problem);
    if (!problem) setStep('confirm');
  }

  async function restablecer() {
    setSaving(true);
    setError(null);
    try {
      onDone(await resetUserPassword(user.id, password));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo restablecer. Intenta de nuevo.');
      setStep('form');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible transparent animationType={reducedMotion ? 'none' : 'fade'} onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <ScrollView style={styles.card} contentContainerStyle={styles.content} accessibilityViewIsModal keyboardShouldPersistTaps="handled">
          <View style={styles.headerRow}>
            <View style={styles.icono}>
              <Ionicons name="key-outline" size={22} color={t.antPrimario} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title} accessibilityRole="header">Restablecer contraseña</Text>
              <Text style={styles.sub}>{user.name} · {ROLE_LABELS[user.role]}</Text>
              <Text style={styles.sub}>{user.email}</Text>
            </View>
          </View>

          {step === 'form' ? (
            <>
              <View style={styles.campo}>
                <Text style={styles.label}>Contraseña nueva</Text>
                <View style={styles.inputFila}>
                  <TextInput
                    style={[styles.input, styles.flex, error && styles.inputMal]}
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry={!visible}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="new-password"
                    maxLength={200}
                    accessibilityLabel="Contraseña nueva"
                  />
                  <TouchableOpacity
                    style={styles.icoBtn}
                    onPress={() => setVisible((v) => !v)}
                    accessibilityRole="button"
                    accessibilityLabel={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  >
                    <Ionicons name={visible ? 'eye-off-outline' : 'eye-outline'} size={20} color={t.antTextoSec} />
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.campo}>
                <Text style={styles.label}>Repite la contraseña</Text>
                <TextInput
                  style={[styles.input, error && styles.inputMal]}
                  value={confirm}
                  onChangeText={setConfirm}
                  secureTextEntry={!visible}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="new-password"
                  maxLength={200}
                  accessibilityLabel="Repite la contraseña"
                />
                <Text style={styles.ayuda}>Mínimo 8 caracteres, con minúscula, mayúscula, dígito y símbolo.</Text>
              </View>

              {canGenerate && (
                <TouchableOpacity style={styles.generar} onPress={generar} accessibilityRole="button" accessibilityLabel="Generar una contraseña segura y mostrarla">
                  <Ionicons name="shuffle-outline" size={18} color={t.antPrimario} />
                  <Text style={styles.generarText}>Generar segura</Text>
                </TouchableOpacity>
              )}

              {error && (
                <View style={styles.errorCaja} accessibilityLiveRegion="polite">
                  <Ionicons name="alert-circle-outline" size={16} color={t.critico} />
                  <Text style={[styles.error, styles.flex]}>{error}</Text>
                </View>
              )}

              <View style={styles.botones}>
                <TouchableOpacity style={[styles.btn, styles.btnVolver]} onPress={onCancel} accessibilityRole="button" accessibilityLabel="Cancelar sin cambiar la contraseña">
                  <Text style={styles.btnVolverText}>Cancelar</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.btn, { backgroundColor: t.antPrimario }]} onPress={continuar} accessibilityRole="button" accessibilityLabel="Continuar a la confirmación">
                  <Text style={styles.btnPrimarioText}>Continuar</Text>
                </TouchableOpacity>
              </View>
            </>
          ) : (
            <>
              <View style={styles.aviso}>
                <Ionicons name="warning-outline" size={18} color={t.antAdvertencia} />
                <View style={[styles.flex, { gap: 6 }]}>
                  <Text style={styles.avisoTitulo}>¿Restablecer la contraseña de {user.name}?</Text>
                  <Text style={styles.avisoTexto}>
                    Su contraseña anterior dejará de servir. Entrégale la nueva por un canal seguro (en persona o
                    por llamada), nunca por un grupo de chat.
                  </Text>
                  <Text style={styles.avisoTexto}>
                    Si tiene una sesión abierta, sigue activa hasta que caduque (máximo 8 horas).
                  </Text>
                </View>
              </View>

              <View style={styles.botones}>
                <TouchableOpacity style={[styles.btn, styles.btnVolver]} onPress={() => setStep('form')} disabled={saving} accessibilityRole="button" accessibilityLabel="Volver a la contraseña">
                  <Ionicons name="arrow-back-outline" size={16} color={t.antTexto} />
                  <Text style={styles.btnVolverText}>Volver</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.btn, { backgroundColor: t.critico }, saving && { opacity: 0.7 }]}
                  onPress={() => void restablecer()}
                  disabled={saving}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: saving, busy: saving }}
                  accessibilityLabel={`Confirmar: restablecer la contraseña de ${user.name}`}
                >
                  {saving ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.btnPeligroText}>Restablecer</Text>}
                </TouchableOpacity>
              </View>
            </>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}

const useStyles = estilosConTema((t) => ({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '100%',
    flexGrow: 0,
    backgroundColor: t.antFondoTarjeta,
    borderRadius: 16,
    ...Platform.select({
      web: { boxShadow: '0 10px 30px rgba(0,0,0,0.25)' } as object,
      default: { elevation: 8, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } },
    }),
  },
  content: { padding: 18, gap: 14 },
  flex: { flex: 1 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  icono: { width: 42, height: 42, borderRadius: 21, backgroundColor: t.antPrimario + '1A', alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 16, fontWeight: '800', color: t.antTexto },
  sub: { fontSize: 12, color: t.antTextoSec, marginTop: 2 },
  campo: { gap: 6 },
  label: { fontSize: 13, fontWeight: '600', color: t.antTexto },
  inputFila: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  input: {
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: t.antDivisor,
    paddingHorizontal: 12,
    fontSize: 15,
    color: t.antTexto,
    backgroundColor: t.antSuperficiePagina,
    fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
  },
  inputMal: { borderColor: t.critico, borderWidth: 2 },
  icoBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  ayuda: { fontSize: 11.5, color: t.antTextoSec },
  generar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: t.antPrimario + '55',
  },
  generarText: { color: t.antPrimario, fontSize: 14, fontWeight: '700' },
  error: { fontSize: 12, color: t.critico },
  errorCaja: { flexDirection: 'row', gap: 6, alignItems: 'flex-start', padding: 10, borderRadius: 10, borderWidth: 1, borderColor: t.critico + '55' },
  aviso: { flexDirection: 'row', gap: 10, padding: 12, borderRadius: 10, backgroundColor: t.antAdvertencia + '12', borderWidth: 1, borderColor: t.antAdvertencia + '55' },
  avisoTitulo: { fontSize: 14, fontWeight: '800', color: t.antTexto },
  avisoTexto: { fontSize: 12.5, color: t.antTexto, lineHeight: 18 },
  botones: { flexDirection: 'row', gap: 10, marginTop: 4 },
  btn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 12, borderRadius: 10, minHeight: 44 },
  btnVolver: { backgroundColor: t.antSuperficiePagina, borderWidth: 1, borderColor: t.antDivisor },
  btnVolverText: { fontSize: 14, fontWeight: '700', color: t.antTexto },
  btnPrimarioText: { fontSize: 14, fontWeight: '800', color: t.antFondo },
  btnPeligroText: { fontSize: 14, fontWeight: '800', color: '#fff' },
}));
