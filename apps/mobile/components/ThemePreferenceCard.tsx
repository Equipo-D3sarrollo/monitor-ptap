import { Platform, Pressable, Text, View } from 'react-native';
import Ionicons from './AppIcon';
import { anilloFoco, enfocado, estilosConTema, useTheme } from '../context/ThemeContext';
import { OPCIONES_DE_TEMA } from '../services/theme-prefs';
import { OPCIONES_DE_EFECTOS, OPCIONES_DE_EXPERIENCIA } from '../services/effects-prefs';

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
      <ExperienciaCard />
      <EfectosCard />
    </>
  );
}

/** Grupo de opciones con detalle (experiencia y efectos): radios de 48 px con foco visible. */
function GrupoOpciones<T extends string>({
  etiqueta,
  opciones,
  valor,
  onCambio,
  pie,
}: {
  etiqueta: string;
  opciones: { id: T; etiqueta: string; detalle: string }[];
  valor: T;
  onCambio: (v: T) => void;
  pie: string;
}) {
  const { t } = useTheme();
  const styles = useStyles();
  return (
    <View style={[styles.card, styles.cardSeparada]} role="radiogroup" aria-label={etiqueta}>
      {opciones.map((o, i) => {
        const on = o.id === valor;
        return (
          <Pressable
            key={o.id}
            onPress={() => onCambio(o.id)}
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
      <Text style={styles.hint}>{pie}</Text>
    </View>
  );
}

/** Tablero inmersivo u operacional: en web y en Android. */
function ExperienciaCard() {
  const { experiencia, setExperiencia } = useTheme();
  return (
    <GrupoOpciones
      etiqueta="Experiencia del tablero"
      opciones={OPCIONES_DE_EXPERIENCIA}
      valor={experiencia}
      onCambio={setExperiencia}
      pie="También se cambia con el botón de la barra superior."
    />
  );
}

/** Nivel de efectos visuales. En Android solo decide si el agua del diagrama se anima. */
function EfectosCard() {
  const { efectos, setEfectos, animarAgua } = useTheme();
  const forzado = !animarAgua && efectos !== 'reducido';
  return (
    <GrupoOpciones
      etiqueta="Efectos visuales"
      opciones={OPCIONES_DE_EFECTOS}
      valor={efectos}
      onCambio={setEfectos}
      pie={
        forzado
          ? 'Tu equipo tiene activado «reducir movimiento»: se muestra sin efectos.'
          : Platform.OS === 'web'
            ? 'Se guarda en este navegador.'
            : 'En Android solo «Reducido» cambia algo: detiene el agua animada del diagrama.'
      }
    />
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
