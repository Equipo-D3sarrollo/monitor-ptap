import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  View,
  Text,
  ScrollView,
  RefreshControl,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '../../components/AppIcon';
import { useSnapshot } from '../../hooks/useSnapshot';
import { useTime } from '../../hooks/useTime';
import { usePlant } from '../../context/PlantContext';
import { useAuth } from '../../context/AuthContext';
import { TankGaugeCard } from '../../components/TankGaugeCard';
import { LiveBadge } from '../../components/LiveBadge';
import { PICKER_PANEL_MIN_WIDTH, PlantPickerPanel } from '../../components/PlantPicker';
import { TableroHeader } from '../../components/TableroHeader';
import { plantStatus, EN_INTEGRACION, senalesPrevistas } from '../../services/plant-status';
import { SenalesPrevistas } from '../../components/SenalesPrevistas';
import { ConnectionBanner } from '../../components/ConnectionBanner';
import { AppUpdateBanner } from '../../components/AppUpdateBanner';
import { DashboardActions } from '../../components/DashboardWorkspace';
import { TableroOperacional } from '../../components/TableroOperacional';
import { FondoInmersivo } from '../../components/PanelVidrio';
import { INMERSIVO } from '../../constants/inmersivo';
import { registrarSnapshot } from '../../services/session-trend';
import { DashboardSkeleton } from '../../components/Skeleton';
import { OfflineNotice } from '../../components/OfflineNotice';
import { Fonts } from '../../constants/fonts';
import { groupTanks, tanksFromSnapshot } from '../../services/tanks';
import { dashboardSignals, groupSignals, summarize } from '../../services/signal-groups';
import { ESPERA_MAXIMA_MS } from '../../services/load-wait';
import { useLoadWait } from '../../hooks/useLoadWait';
import { estilosConTema, useTheme } from '../../context/ThemeContext';

export default function TableroScreen() {
  // La inmersiva nueva es la fase 3: mientras tanto se muestra SIEMPRE el operacional.
  const { t, nombre, animarAgua, experiencia } = useTheme();
  const inmersiva = experiencia === 'inmersiva';
  const styles = useStyles();
  const { selectedPlant } = usePlant();
  const { hasPermission } = useAuth();
  const canView = hasPermission('view_dashboard');
  // Una SOLA suscripción por planta (compartida vía `plant-stream.ts`, aunque la cáscara de
  // pestañas también pida la misma), y con `enabled` atado al permiso: el Civil que llegue por
  // deep-link no dispara el fetch (403) ni el socket.
  const {
    data: snapshot,
    isLoading,
    isError,
    refetch,
    isRefetching,
  } = useSnapshot(selectedPlant.id, canView);
  // Mini tendencias de sesión: idempotente por `sequence`, así que basta llamarlo en cada render.
  if (snapshot) registrarSnapshot(snapshot);

  const { width, height } = useWindowDimensions();
  const tanqueAnchoCompleto = width < 600;
  const singleColumn = width < 600;
  const previstas = senalesPrevistas(snapshot?.expectedSignals).lecturas;

  const tanks = useMemo(() => tanksFromSnapshot(snapshot), [snapshot]);
  const tankGroups = useMemo(() => groupTanks(tanks), [tanks]);

  // Memoizado: antes se recalculaba en CADA render (dos predicados por clave), pese a que `tanks`
  // justo encima sí estaba memoizado.
  const signals = useMemo(() => dashboardSignals(snapshot?.signals), [snapshot]);

  const livenessState = snapshot?.liveness.state ?? 'frozen';
  const frozen = livenessState === 'frozen';
  // Aún no conectada al PLC maestro: su `frozen` no es una caída (ver services/plant-status.ts).
  const integrationPending = snapshot?.integrationPending === true;
  const groups = useMemo(() => groupSignals(signals, frozen), [signals, frozen]);
  // Derivado de los grupos, que ya contaron: recorrer otra vez las señales daría los mismos
  // números con el riesgo de que las dos cuentas se contradigan.
  const summary = useMemo(() => summarize(groups), [groups]);
  const hasContent = tanks.length > 0 || signals.length > 0;

  // El servidor se considera alcanzable si NO hubo error REST, o si aún así el socket ya nos
  // entregó datos (en React Query v5 `setQueryData` no limpia el estado 'error'): así el banner
  // rojo no contradice a las tarjetas que ya muestran datos en vivo.
  const apiReachable = !isError || (!!snapshot && !snapshot.pending);
  // Error DE VERDAD: falló la carga y no hay ni respaldo local que enseñar. Si hay respaldo, manda
  // el diseño de siempre (banner + datos congelados), que informa mejor que una pantalla de error.
  const showError = isError && !snapshot;

  // Primera carga: «Consultando…» y, pasado el límite sin respuesta, aviso con Reintentar.
  // `intento` reinicia la cuenta al reintentar o al cambiar de planta.
  const [intento, setIntento] = useState(0);
  const espera = useLoadWait(isLoading && !snapshot, `${selectedPlant.id}:${intento}`);
  const reintentar = useCallback(() => {
    setIntento((n) => n + 1);
    void refetch();
  }, [refetch]);

  // Estado de la planta para el encabezado. Sin snapshot no se afirma nada.
  const status = useMemo(
    () => (snapshot ? plantStatus(snapshot.liveness, snapshot.bridgeStatus) : null),
    [snapshot],
  );

  // Guard de rol: el tablero detallado es para operador/jefe/admin. El Civil (solo estado
  // básico) no entra aquí ni siquiera por navegación directa. El backend igual responde 403.
  if (!canView) {
    return (
      <SafeAreaView style={styles.safe} edges={['bottom']}>
        <View style={styles.centered}>
          <Ionicons name="lock-closed-outline" size={40} color={t.antTextoSec} />
          <Text style={styles.plantName}>Acceso restringido</Text>
          <Text style={styles.sectionSubtitle}>
            El tablero detallado no está disponible para tu rol.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  // Tanques de OTRA planta retransmitidos por esta: se muestran igual en las dos experiencias.
  const tanquesExternos = tankGroups.external.length > 0 && (
    <View style={styles.externalTankSection}>
      <Text accessibilityRole="header" style={styles.tankSectionTitle}>
        Lecturas de tanques externos ({tankGroups.external.length})
      </Text>
      <Text style={styles.tankSectionNote}>
        Recibidas a través de {selectedPlant.name}. No se contabilizan como tanques propios de esta
        planta. Su asociación está pendiente de confirmar.
      </Text>
      <View style={styles.grid}>
        {tankGroups.external.map((tank) => (
          <View key={tank.id} style={tanqueAnchoCompleto ? styles.cellFull : styles.cell}>
            <Text style={styles.externalTankLabel}>Lectura externa · vía {selectedPlant.name}</Text>
            <TankGaugeCard
              tank={tank}
              frozen={frozen}
              still={!status?.online}
              plantId={selectedPlant.id}
            />
          </View>
        ))}
      </View>
    </View>
  );

  const screen = (
    <SafeAreaView
      style={[styles.safe, inmersiva && { backgroundColor: INMERSIVO[nombre].fondo }]}
      edges={['bottom']}
    >
      {inmersiva && <FondoInmersivo />}
      <ConnectionBanner
        apiReachable={apiReachable}
        bridgeStatus={snapshot?.bridgeStatus}
        integrationPending={integrationPending}
      />

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => {
              void refetch();
            }}
            colors={[t.antPrimario]}
            tintColor={t.antPrimario}
          />
        }
      >
        <View style={[styles.scrollHeader, width >= 768 && height < 800 && { marginBottom: 6 }]}>
          {/* Encabezado de operación: nombre (abre "Elegir planta" si es Admin), estado y cifras clave. */}
          <TableroHeader
            plantName={snapshot?.displayName ?? selectedPlant.name}
            status={status}
            lastChangeAt={snapshot?.liveness.lastChangeAt ?? null}
            kpis={[]}
            right={
              <>
                <Clock />
              </>
            }
          />
        </View>
        {/*
          El aviso de versión nueva vive AQUÍ además de en login y Ajustes.
          Antes solo estaba en esas dos, así que quien ya tenía la sesión abierta y no entraba a
          Ajustes no se enteraba nunca: dependía de que le caducara la sesión (8 h) para volver a
          ver el login. El tablero es la pantalla que todo el mundo abre.
          Va DENTRO del ScrollView a propósito, para que scrollee con el contenido en vez de
          comerse altura fija; y se auto-oculta en cuanto el versionCode instalado coincide con el
          publicado, así que no puede molestar a quien ya actualizó.
        */}
        <AppUpdateBanner modo="actualizacion" />

        {/* Desde 1024 px la barra lateral ya tiene Válvulas y Reportes, y la campana abre Alertas:
            aquí solo restarían altura al tablero de una pantalla. */}
        {width < 1024 && <DashboardActions sinDescripcion />}

        {isLoading && !snapshot && espera === 'sin_respuesta' ? (
          // La primera lectura no llegó en 15 s: en vez de cajas grises para siempre, se dice qué
          // pasa y se ofrece reintentar.
          <OfflineNotice
            title="La planta no responde todavía."
            detail={`Pasaron ${ESPERA_MAXIMA_MS / 1000} s sin recibir lecturas de ${selectedPlant.name}. Puede ser la conexión de este dispositivo o del servidor.`}
            onRetry={reintentar}
            retryLabel="Reintentar la carga del tablero"
          />
        ) : isLoading && !snapshot ? (
          <View>
            <View style={styles.loadingRow} accessibilityLiveRegion="polite">
              <ActivityIndicator size="small" color={t.enlace} />
              <Text style={styles.loadingText}>Consultando {selectedPlant.name}…</Text>
            </View>
            <DashboardSkeleton />
          </View>
        ) : showError ? (
          <OfflineNotice
            title="No se pudo cargar el tablero."
            detail="No hay conexión con el servidor y este dispositivo aún no tiene ninguna lectura guardada de esta planta."
            onRetry={() => void refetch()}
            retryLabel="Reintentar la carga del tablero"
          />
        ) : !hasContent ? (
          // Tres vacíos DISTINTOS: una planta en integración (aún no conectada al PLC maestro), sin
          // conexión y sin respaldo local aún (pending), o una planta que de verdad no tiene señales
          // en el mapping. Antes los dos últimos decían "no mapeada" y durante un corte eso
          // desinformaba. La integración va primero: su respuesta de espera también es `pending`, y
          // ahí «sin conexión con la planta» se leería como una caída.
          <View
            style={integrationPending && previstas.length > 0 ? styles.infoPrevistas : styles.info}
          >
            {integrationPending && previstas.length > 0 ? (
              <>
                <Text style={styles.infoText}>{EN_INTEGRACION.titulo}</Text>
                <Text style={styles.infoSub}>{EN_INTEGRACION.previstas}</Text>
                <SenalesPrevistas items={previstas} unaColumna={singleColumn} />
              </>
            ) : integrationPending ? (
              <>
                <Text style={styles.infoText}>{EN_INTEGRACION.titulo}</Text>
                <Text style={styles.infoSub}>{EN_INTEGRACION.lecturas}</Text>
              </>
            ) : snapshot?.pending ? (
              <>
                <Text style={styles.infoText}>
                  Sin datos del PLC por ahora (sin conexión con la planta).
                </Text>
                <Text style={styles.infoSub}>
                  Cuando lleguen lecturas, este dispositivo recordará las últimas y las mostrará
                  aunque la conexión vuelva a caerse.
                </Text>
              </>
            ) : (
              <>
                <Text style={styles.infoText}>Esta planta no tiene señales mapeadas todavía.</Text>
                <Text style={styles.infoSub}>
                  Sus lecturas aparecerán aquí cuando sus señales estén conectadas al PLC maestro.
                </Text>
              </>
            )}
          </View>
        ) : (
          <>
            <TableroOperacional
              plantId={selectedPlant.id}
              entries={signals}
              tanks={tankGroups.own}
              summary={summary}
              frozen={frozen}
              animar={animarAgua && !!status?.online && !frozen}
              inmersiva={inmersiva}
            />
            {tanquesExternos}
          </>
        )}
      </ScrollView>

      <LiveBadge
        state={livenessState}
        loading={isLoading && !snapshot}
        integrationPending={integrationPending}
      />
    </SafeAreaView>
  );

  // Escritorio: panel lateral fijo con las 12 plantas (solo Admin; para los demás no se pinta).
  return (
    <View style={styles.row}>
      {width >= PICKER_PANEL_MIN_WIDTH && <PlantPickerPanel />}
      {screen}
    </View>
  );
}

/** Reloj aislado: el tick de 1 s re-renderiza SOLO este texto, no todo el tablero (antes
 *  `useTime()` en la pantalla recomputaba señales/tanques cada segundo). */
function Clock() {
  const styles = useStyles();
  const time = useTime();
  return (
    <Text style={styles.clock}>
      {time.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
    </Text>
  );
}

const useStyles = estilosConTema((t) => ({
  safe: { flex: 1, backgroundColor: t.fondo },
  row: { flex: 1, flexDirection: 'row', backgroundColor: t.fondo },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 10 },
  content: { padding: 16, paddingBottom: 28 },
  scrollHeader: { marginHorizontal: -16, marginTop: -16, marginBottom: 12 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
    paddingHorizontal: 4,
  },
  plantName: { fontSize: 17, fontWeight: '800', color: t.antTexto },
  sectionSubtitle: { fontSize: 12, color: t.antTextoSec, marginTop: 2 },
  clock: {
    fontFamily: Fonts.medium,
    fontSize: 13,
    color: t.textoSec,
    fontVariant: ['tabular-nums'],
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 8 },
  tankSectionTitle: {
    fontFamily: Fonts.semibold,
    fontSize: 16,
    lineHeight: 24,
    color: t.texto,
    marginHorizontal: 8,
    marginBottom: 8,
  },
  tankSectionNote: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    lineHeight: 20,
    color: t.textoSec,
    marginHorizontal: 8,
    marginBottom: 12,
  },
  externalTankSection: {
    borderTopWidth: 1,
    borderTopColor: t.divisor,
    paddingTop: 16,
    marginTop: 8,
  },
  externalTankLabel: {
    fontFamily: Fonts.medium,
    fontSize: 12,
    lineHeight: 18,
    color: t.textoSec,
    marginHorizontal: 8,
    marginBottom: 4,
  },
  cell: { width: '50%' },
  /** Fila entera: para los tanques en pantallas estrechas, donde el texto largo no cabe a la mitad. */
  cellFull: { width: '100%' },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 8,
    marginBottom: 8,
  },
  loadingText: { fontFamily: Fonts.regular, fontSize: 14, color: t.textoSec },
  info: { paddingVertical: 48, alignItems: 'center', gap: 6 },
  /** En integración con señales previstas: el texto arriba y las tarjetas a todo el ancho. */
  infoPrevistas: { paddingTop: 16, gap: 6 },
  infoText: { color: t.antTextoSec, fontSize: 14, textAlign: 'center' },
  infoSub: {
    color: t.antTextoSec,
    fontSize: 12,
    marginTop: 6,
    textAlign: 'center',
    paddingHorizontal: 20,
  },
}));
