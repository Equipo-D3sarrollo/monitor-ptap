import { useEffect, useState } from 'react';
import { Linking, Platform, Text, TouchableOpacity, View } from 'react-native';
import {
  fetchAppRelease,
  hayActualizacionInstalada,
  tamanoLegible,
  type AppRelease,
} from '../services/app-release';
import { estilosConTema } from '../context/ThemeContext';

/**
 * Franja de descarga/actualización de la app.
 *
 * Cubre los dos casos con la MISMA consulta, porque son el mismo problema visto desde dos lados:
 *
 *  - **En web** (`modo="descarga"`): quien entra por el navegador quizá no sepa que existe una app.
 *    Se le ofrece el enlace igual que ya se le ofrece "crear cuenta nueva".
 *  - **En la APK** (`modo="actualizacion"`): si la instalada se quedó atrás, se avisa y se lleva a
 *    la página de descargas.
 *
 * **Nunca instala nada por su cuenta.** Android no permite actualizar en silencio una app de fuera
 * de la tienda: haría falta el permiso sensible `REQUEST_INSTALL_PACKAGES`, que el usuario habilite
 * "instalar apps desconocidas" y un módulo nativo — y al final el sistema le pide confirmar igual.
 * Abrir la página de descargas cuesta los mismos toques sin pedir permisos peligrosos.
 */
type Modo = 'descarga' | 'actualizacion';

export function AppUpdateBanner({ modo, compacto = false }: { modo: Modo; compacto?: boolean }) {
  const styles = useStyles();
  const [release, setRelease] = useState<AppRelease | null>(null);

  useEffect(() => {
    let vivo = true;
    void fetchAppRelease().then((r) => {
      if (vivo) setRelease(r);
    });
    return () => {
      vivo = false;
    };
  }, []);

  if (!release) return null;

  // En web se ofrece la descarga siempre; en la app, solo si de verdad hay algo más nuevo.
  const enWeb = Platform.OS === 'web';
  const mostrar = modo === 'descarga' ? enWeb : hayActualizacionInstalada(release);
  if (!mostrar) return null;

  const tamano = tamanoLegible(release.sizeBytes);
  const titulo =
    modo === 'descarga'
      ? '¿No tienes la app instalada?'
      : `Hay una versión nueva${release.version ? ` (${release.version})` : ''}`;
  const detalle =
    modo === 'descarga'
      ? `Descarga la última versión para Android${release.version ? ` (${release.version}` : ''}${
          release.version && tamano ? `, ${tamano})` : release.version ? ')' : ''
        }.`
      : (release.notes ?? 'Descárgala e instálala encima; no perderás tu sesión.');

  if (compacto && modo === 'descarga') {
    // Login inmersivo de escritorio: solo el enlace, en una línea.
    return (
      <TouchableOpacity
        accessibilityRole="link"
        accessibilityLabel={`Descargar la app para Android. ${detalle}`}
        style={styles.enlaceCompacto}
        onPress={() => void Linking.openURL(release.downloadUrl)}
        activeOpacity={0.85}
      >
        <Text style={[styles.botonTexto, styles.enlaceTexto]}>Descargar la app para Android</Text>
      </TouchableOpacity>
    );
  }

  return (
    <View style={styles.caja}>
      <Text style={styles.titulo}>{titulo}</Text>
      <Text style={styles.detalle}>{detalle}</Text>
      <TouchableOpacity
        accessibilityRole="link"
        accessibilityLabel={
          modo === 'descarga' ? 'Descargar la app para Android' : 'Actualizar la app'
        }
        style={styles.boton}
        onPress={() => void Linking.openURL(release.downloadUrl)}
        activeOpacity={0.85}
      >
        <Text style={styles.botonTexto}>
          {modo === 'descarga' ? 'Descargar la app' : 'Actualizar ahora'}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const useStyles = estilosConTema((t) => ({
  caja: {
    marginTop: 20,
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: t.antDivisor,
    backgroundColor: t.antSuperficie,
  },
  titulo: { color: t.antTexto, fontWeight: '700', fontSize: 14, textAlign: 'center' },
  detalle: { color: t.antTextoSec, fontSize: 12, textAlign: 'center', marginTop: 4 },
  boton: {
    marginTop: 10,
    paddingVertical: 10,
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: t.antPrimario,
    alignItems: 'center',
  },
  // Va sobre el vidrio del login inmersivo: `enlace` tiene su contraste comprobado ahí.
  enlaceTexto: { color: t.enlace, textDecorationLine: 'underline' },
  enlaceCompacto: { minHeight: 36, alignItems: 'center', justifyContent: 'center' },
  botonTexto: { color: t.antPrimario, fontWeight: '700', fontSize: 14 },
}));
