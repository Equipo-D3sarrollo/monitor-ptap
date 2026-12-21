import { Platform, Pressable, Text, View } from 'react-native';
import Ionicons from './AppIcon';
import { anilloFoco, enfocado, estilosConTema, useTheme } from '../context/ThemeContext';
import { OPCIONES_DE_TEMA } from '../services/theme-prefs';
import { OPCIONES_DE_EFECTOS } from '../services/effects-prefs';

/**
 * Apariencia, en Ajustes: la opción completa del tema, incluida «Según el sistema».
 */
export function ThemePreferenceCard() {
  const { preferencia, setPreferencia, t } = useTheme();
  const styles = useStyles();
  return (
    <>
    <View style={styles.card} role="radiogroup" aria-label="Tema de la aplicación">
      {OPCIONES_DE_TEMA.map((o, i) => {
        const on = o.id === preferencia;
        return (
          <Pressable
            key={o.id}
            onPress={() => setPreferencia(o.id)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            aria-checked={on}
            style={(estado) => [
              styles.row,
              i > 0 && styles.rowDivider,
              enfocado(estado) && anilloFoco(t),
            ]}
          >
            <Ionicons
              name={on ? 'radio-button-on' : 'radio-button-off'}
              size={20}
              color={on ? t.enlace : t.antTextoSec}
            />
            <Text style={styles.label}>{o.etiqueta}</Text>
          </Pressable>
        );
      })}
      <Text style={styles.hint}>
        {Platform.OS === 'web'
          ? 'Se guarda en este navegador. «Según el sistema» sigue el modo claro u oscuro del equipo.'
          : 'Se guarda en este teléfono. «Según el sistema» sigue el modo claro u oscuro de Android.'}
      </Text>
    </View>
    {Platform.OS === 'web' && <EfectosCard />}
    </>
  );
}

/** Nivel de efectos visuales. Solo en web: Android pinta siempre «Reducido». */
function EfectosCard() {
  const { efectos, setEfectos, fx, t } = useTheme();
  const styles = useStyles();
  const forzado = fx === 'reducido' && efectos !== 'reducido';
  return (
    <View style={[styles.card, styles.cardSeparada]} role="radiogroup" aria-label="Efectos visuales">
      {OPCIONES_DE_EFECTOS.map((o, i) => {
        const on = o.id === efectos;
        return (
          <Pressable
            key={o.id}
            onPress={() => setEfectos(o.id)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            aria-checked={on}
            accessibilityHint={o.detalle}
            style={(estado) => [
              styles.row,
              i > 0 && styles.rowDivider,
              enfocado(estado) && anilloFoco(t),
            ]}
          >
            <Ionicons
              name={on ? 'radio-button-on' : 'radio-button-off'}
              size={20}
              color={on ? t.enlace : t.antTextoSec}
            />
            <View style={styles.textos}>
              <Text style={styles.label}>{o.etiqueta}</Text>
              <Text style={styles.detalle}>{o.detalle}</Text>
            </View>
          </Pressable>
        );
      })}
      <Text style={styles.hint}>
        {forzado
          ? 'Tu equipo tiene activado «reducir movimiento»: se muestra sin efectos.'
          : 'Se guarda en este navegador. En la app de Android se usa siempre «Reducido».'}
      </Text>
    </View>
  );
}

const useStyles = estilosConTema((t) => ({
  card: {
    backgroundColor: t.antSuperficie,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: t.bordeSuave,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, borderRadius: 8 },
  rowDivider: { borderTopWidth: 1, borderTopColor: t.antDivisor },
  label: { fontSize: 14, color: t.antTexto },
  cardSeparada: { marginTop: 12 },
  textos: { flex: 1, paddingVertical: 8 },
  detalle: { fontSize: 12, color: t.antTextoSec, lineHeight: 17 },
  hint: { fontSize: 11.5, color: t.antTextoSec, lineHeight: 16, paddingVertical: 10 },
}));
