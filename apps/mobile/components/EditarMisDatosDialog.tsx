import { useState } from 'react';
import { Modal, View, Text, TextInput, ScrollView, TouchableOpacity, Platform, ActivityIndicator } from 'react-native';
import Ionicons from './AppIcon';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { validateProfile, type ProfileFieldErrors } from '../services/profile-validation';
import { updateMe, type UserSummary } from '../services/users';
import { estilosConTema, useTheme } from '../context/ThemeContext';

/**
 * "Editar mis datos": nombre y celular de la cuenta propia. Correo, rol y planta no se tocan aquí
 * (los gestiona un administrador). Valida en el cliente para avisar junto al campo, pero el error
 * del servidor —si lo hay— se muestra tal cual debajo del formulario.
 *
 * La pantalla lo monta al abrirlo, así que el borrador arranca de los datos vigentes cada vez.
 */
interface Props {
  me: UserSummary;
  onSaved: (updated: UserSummary) => void | Promise<void>;
  onCancel: () => void;
}

export function EditarMisDatosDialog({ me, onSaved, onCancel }: Props) {
  const { t } = useTheme();
  const styles = useStyles();
  const reducedMotion = useReducedMotion();
  const [name, setName] = useState(me.name);
  const [phone, setPhone] = useState(me.phone ?? '');
  const [errors, setErrors] = useState<ProfileFieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function guardar() {
    const found = validateProfile(name, phone);
    setErrors(found);
    setServerError(null);
    if (found.name || found.phone) return;
    setSaving(true);
    try {
      await onSaved(await updateMe({ name, phone }));
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'No se pudo guardar. Intenta de nuevo.');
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
              <Ionicons name="person-outline" size={22} color={t.antPrimario} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title} accessibilityRole="header">Editar mis datos</Text>
              <Text style={styles.sub}>{me.email}</Text>
            </View>
          </View>

          <View style={styles.campo}>
            <Text style={styles.label} nativeID="mis-datos-nombre">Nombre completo</Text>
            <TextInput
              style={[styles.input, errors.name && styles.inputMal]}
              value={name}
              onChangeText={setName}
              autoCapitalize="words"
              autoComplete="name"
              maxLength={120}
              editable={!saving}
              accessibilityLabelledBy="mis-datos-nombre"
              accessibilityLabel="Nombre completo"
              placeholderTextColor={t.antTextoSec}
            />
            {errors.name ? <Text style={styles.error}>{errors.name}</Text> : <Text style={styles.ayuda}>Se guarda en mayúsculas.</Text>}
          </View>

          <View style={styles.campo}>
            <Text style={styles.label} nativeID="mis-datos-celular">Celular</Text>
            <TextInput
              style={[styles.input, errors.phone && styles.inputMal]}
              value={phone}
              onChangeText={(v) => setPhone(v.replace(/\D/g, ''))}
              keyboardType="number-pad"
              autoComplete="tel"
              maxLength={10}
              editable={!saving}
              accessibilityLabelledBy="mis-datos-celular"
              accessibilityLabel="Celular, 10 dígitos"
              placeholder="3001234567"
              placeholderTextColor={t.antTextoSec}
            />
            {errors.phone ? <Text style={styles.error}>{errors.phone}</Text> : <Text style={styles.ayuda}>10 dígitos, sin espacios.</Text>}
          </View>

          {serverError && (
            <View style={styles.errorCaja} accessibilityLiveRegion="polite">
              <Ionicons name="alert-circle-outline" size={16} color={t.critico} />
              <Text style={[styles.error, { flex: 1 }]}>{serverError}</Text>
            </View>
          )}

          <View style={styles.botones}>
            <TouchableOpacity style={[styles.btn, styles.btnVolver]} onPress={onCancel} disabled={saving} accessibilityRole="button" accessibilityLabel="Cancelar sin guardar">
              <Text style={styles.btnVolverText}>Cancelar</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.btn, { backgroundColor: t.antPrimario }, saving && { opacity: 0.7 }]}
              onPress={() => void guardar()}
              disabled={saving}
              accessibilityRole="button"
              accessibilityState={{ disabled: saving, busy: saving }}
              accessibilityLabel="Guardar mis datos"
            >
              {saving ? <ActivityIndicator size="small" color={t.antFondo} /> : <Text style={styles.btnGuardarText}>Guardar</Text>}
            </TouchableOpacity>
          </View>
          <Text style={styles.pie}>Tu correo, rol y planta los gestiona un administrador.</Text>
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
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  icono: { width: 42, height: 42, borderRadius: 21, backgroundColor: t.antPrimario + '1A', alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 16, fontWeight: '800', color: t.antTexto },
  sub: { fontSize: 12, color: t.antTextoSec, marginTop: 2 },
  campo: { gap: 6 },
  label: { fontSize: 13, fontWeight: '600', color: t.antTexto },
  input: {
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: t.antDivisor,
    paddingHorizontal: 12,
    fontSize: 15,
    color: t.antTexto,
    backgroundColor: t.antSuperficiePagina,
  },
  inputMal: { borderColor: t.critico, borderWidth: 2 },
  ayuda: { fontSize: 11.5, color: t.antTextoSec },
  error: { fontSize: 12, color: t.critico },
  errorCaja: { flexDirection: 'row', gap: 6, alignItems: 'flex-start', padding: 10, borderRadius: 10, borderWidth: 1, borderColor: t.critico + '55' },
  botones: { flexDirection: 'row', gap: 10, marginTop: 4 },
  btn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 12, borderRadius: 10, minHeight: 44 },
  btnVolver: { backgroundColor: t.antSuperficiePagina, borderWidth: 1, borderColor: t.antDivisor },
  btnVolverText: { fontSize: 14, fontWeight: '700', color: t.antTexto },
  btnGuardarText: { fontSize: 14, fontWeight: '800', color: t.antFondo },
  pie: { fontSize: 11, color: t.antTextoSec, textAlign: 'center', fontStyle: 'italic' },
}));
