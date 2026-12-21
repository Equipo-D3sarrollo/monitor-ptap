import { memo } from 'react';
import { Animated, Text, View } from 'react-native';
import Ionicons from './AppIcon';
import { estilosConTema, sombraFx, useTheme } from '../context/ThemeContext';
import { FX } from '../services/effects-prefs';
import { useCountUp } from '../hooks/useCountUp';
import { useTilt } from '../hooks/useTilt';

/**
 * Titular del tablero: cuántas señales hay, cuántas están fuera de rango y cuántas sin dato.
 *
 * Existe porque el tablero de una planta grande son ~22 tarjetas y más de 100 números: sin esto,
 * saber si algo va mal exige recorrerlos todos con la vista. La lectura correcta es "1 fuera de
 * rango" primero, y el detalle después.
 *
 * Recibe PRIMITIVAS, no el objeto resumen: ese objeto se reconstruye en cada push de ~2 s, así que
 * pasarlo entero dejaría el `memo` sin efecto (comparación por referencia siempre distinta).
 */
function DashboardSummaryBase({
  total,
  anomalies,
  noData,
  compact,
}: {
  total: number;
  anomalies: number;
  noData: number;
  compact: boolean;
}) {
  const allGood = anomalies === 0 && noData === 0;
  const { t, nombre, fx } = useTheme();
  const styles = useStyles();
  const p = FX[fx];
  const tilt = useTilt(p.inclinacion);

  return (
    <Animated.View
      {...tilt.handlers}
      style={[styles.strip, sombraFx(t, nombre, fx, anomalies > 0), tilt.style]}
      accessibilityRole="summary"
      accessibilityLabel={
        allGood
          ? `${total} señales, todas dentro de rango`
          : `${total} señales. ${anomalies} fuera de rango. ${noData} sin dato.`
      }
    >
      <Stat icon="analytics-outline" color={t.antTextoSec} value={total} label="señales" ms={p.conteoMs} />
      <Stat
        icon={anomalies > 0 ? 'alert-circle' : 'checkmark-circle-outline'}
        color={anomalies > 0 ? t.antPeligro : t.antExito}
        value={anomalies}
        label="fuera de rango"
        ms={p.conteoMs}
      />
      <Stat
        icon="help-circle-outline"
        color={noData > 0 ? t.antAdvertencia : t.antTextoSec}
        value={noData}
        label="sin dato"
        ms={p.conteoMs}
      />
      {compact && (
        <View style={styles.compactTag}>
          <Text style={styles.compactTagText}>compacto</Text>
        </View>
      )}
    </Animated.View>
  );
}

function Stat({
  icon,
  color,
  value,
  label,
  ms,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  value: number;
  label: string;
  /** Duración del conteo; 0 = valor directo. El resumen accesible del padre usa el valor real. */
  ms: number;
}) {
  const styles = useStyles();
  const mostrado = Math.round(useCountUp(value, ms));
  return (
    <View style={styles.stat}>
      <Ionicons name={icon} size={15} color={color} />
      <Text style={[styles.statValue, { color }]}>{mostrado}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

export const DashboardSummary = memo(DashboardSummaryBase);

const useStyles = estilosConTema((t) => ({
  strip: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 14,
    backgroundColor: t.antFondoTarjeta,
    borderWidth: 1,
    borderColor: t.antDivisor,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  stat: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  statValue: { fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
  statLabel: { fontSize: 12, color: t.antTextoSec },
  compactTag: {
    marginLeft: 'auto',
    borderWidth: 1,
    borderColor: t.antDivisor,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  compactTagText: { fontSize: 11, color: t.antTextoSec, fontWeight: '600' },
}));
