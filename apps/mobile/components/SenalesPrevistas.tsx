import { Text, View } from 'react-native';
import type { ExpectedSignalDto } from '@ptap/shared';
import Ionicons from './AppIcon';
import { Fonts } from '../constants/fonts';
import { estilosConTema, useTheme } from '../context/ThemeContext';
import { EN_INTEGRACION } from '../services/plant-status';
import { formatUnit } from '../services/units';

/**
 * Tarjetas de una planta EN INTEGRACIÓN: el equipo que tendrá, sin un solo número. Gris y con borde
 * punteado, sin colores de alarma ni botones: no hay nada que leer ni que mandar todavía. El texto
 * dice lo que pasa en palabras, así que no depende del color.
 */
export function SenalesPrevistas({ items, unaColumna }: { items: ExpectedSignalDto[]; unaColumna: boolean }) {
  const { t } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.grid}>
      {items.map((s) => (
        <View key={s.domainKey} style={unaColumna ? styles.cellFull : styles.cell}>
          <View
            style={styles.card}
            accessible
            accessibilityLabel={`${s.label}: ${EN_INTEGRACION.esperando}`}
          >
            <Text style={styles.label} numberOfLines={2}>{s.label}</Text>
            <View style={styles.row}>
              <Ionicons name="hourglass-outline" size={16} color={t.textoSec} />
              <Text style={styles.esperando}>{EN_INTEGRACION.esperando}</Text>
            </View>
            {s.unit ? <Text style={styles.unidad}>{formatUnit(s.unit)}</Text> : null}
          </View>
        </View>
      ))}
    </View>
  );
}

const useStyles = estilosConTema((t) => ({
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 8 },
  cell: { width: '50%' },
  cellFull: { width: '100%' },
  card: {
    flex: 1,
    margin: 5,
    padding: 16,
    gap: 8,
    backgroundColor: t.superficie,
    borderRadius: 16,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: t.bordeTarjeta,
  },
  label: { fontFamily: Fonts.semibold, fontSize: 14, lineHeight: 20, color: t.texto },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  esperando: { fontFamily: Fonts.regular, fontSize: 13, lineHeight: 18, color: t.textoSec, flexShrink: 1 },
  unidad: { fontFamily: Fonts.regular, fontSize: 12, lineHeight: 16, color: t.textoSec },
}));
