import { useSceneMusic } from '../../src/lib/music/use-scene-music';
import { walkSession } from '../../modules/walk-session';
import { useIsFocused } from 'expo-router';
import { type Activity, type ActivityId, activityById, type CompleteResponse, DEFAULT_AVATAR, ISLANDS, LETTER_ACTIVITY_IDS, type PlanExecution } from '@mundoazul/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCompleteActivity } from '../../src/api/game';
import { useMe, useSession } from '../../src/api/queries';
import { ActivityHeader, type EnVivo } from '../../src/features/actividades/ActivityHeader';
import { ACTIVITY_SCREENS } from '../../src/features/actividades/registry';
import { Resultado } from '../../src/features/actividades/Resultado';
import type { ActivityResult } from '../../src/features/actividades/types';
import { activityReturn } from '../../src/features/navegacion/destinos';
import { usePlanExecution } from '../../src/lib/personalization/use-notebook-activity';
import { useVoice, useVoiceCommands } from '../../src/lib/voice';
import { colors, space } from '../../src/theme';
import { BigButton, Notice } from '../../src/ui/kit';
import { MarcoActividad } from '../../src/ui/adn';
import { Escena } from '../../src/world/Escena';
import { PROPORCION } from '../../src/world/escena-encuadres';

/**
 * Actividades inmersivas: ocupan toda la pantalla con su escenario 3D y su
 * mismo personaje habla y hace el ejercicio, así que aquí no se repite la
 * bienvenida ni la cabeza del guía (taparía su pregunta y abriría otro retrato).
 */
const IMMERSIVE: ReadonlySet<string> = new Set(['rutina', 'terapia']);
/**
 * WhatsApp dice su saludo antes de encender Acompañarme. Caminata da una sola
 * bienvenida con las indicaciones de seguridad al terminar de cargar. Letras
 * coordina su propia bienvenida con la narración del primer paso. La lista del
 * mercado la dice junto con los productos, y Parejas al repartir las tarjetas.
 */
const SAYS_OWN_INTRO: ReadonlySet<string> = new Set(['mensaje', 'foto-familiar', 'caminata', 'lista-compras', 'parejas', ...LETTER_ACTIVITY_IDS]);

/**
 * Una actividad abierta desde una tarea de tu plan llega con su recibo de
 * inicio (`?execution=`): primero se comprueba con el servidor y recién
 * entonces se monta, con la forma que quedó fijada al empezarla. Si el recibo
 * falla o expiró no se abre como práctica suelta: se vuelve al cuaderno.
 * Otra actividad, otra cuenta u otra sesión es otra práctica: nada de la
 * anterior (ni lo hecho a medias ni su resultado) pasa a la nueva.
 */
export default function ActividadScreen() {
  const params = useLocalSearchParams<{ id: string; execution?: string | string[]; origen?: string | string[] }>();
  const activity = activityById(params.id ?? '');
  const auth = useSession();
  const owner = JSON.stringify([auth.data?.user.id, auth.data?.session.id]);
  const raw = Array.isArray(params.execution) ? params.execution[0] : params.execution;
  const plan = usePlanExecution(activity?.id ?? '', activity ? raw : undefined);
  const origen = params.origen;
  const exit = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace(activityReturn(origen, Boolean(raw)));
  }, [origen, raw]);
  const running = Boolean(activity) && plan.phase === 'ready';
  useVoiceCommands([{ phrases: ['salir', 'volver', 'ya no quiero'], label: 'Salir', run: exit }], !running);

  if (!activity) return <Waiting text="No encontré esa actividad." button="Volver" onPress={exit} />;
  if (plan.phase === 'loading') return <Waiting loading text="Preparando la práctica de tu plan…" button="Volver" onPress={exit} />;
  if (plan.phase === 'error') {
    return <Waiting text={`No pude abrir la práctica de tu plan. ${plan.message ?? 'Vuelve a iniciarla desde tu plan.'}`} button="Volver" onPress={exit} />;
  }
  return <ActivityRun key={`${owner}|${activity.id}|${plan.execution?.id ?? ''}`} activity={activity} execution={plan.execution} exit={exit} />;
}

/** Antes de la actividad: no existe, se está preparando o no se pudo abrir. Siempre con una salida. */
function Waiting({ text, button, loading = false, onPress }: { text: string; button: string; loading?: boolean; onPress: () => void }) {
  return (
    <SafeAreaView style={[styles.root, styles.waiting]}>
      {loading ? <ActivityIndicator size="large" color={colors.azul} accessibilityLabel="Preparando" /> : null}
      <Notice text={text} tone={loading ? 'info' : 'error'} />
      <BigButton label={button} icon="atras" kind={loading ? 'ghost' : undefined} onPress={onPress} />
    </SafeAreaView>
  );
}

/**
 * Contenedor de todas las actividades: encabezado con salir, tu personaje que
 * habla arriba, la actividad en el medio y, al terminar, la celebración con la
 * energía ganada. Cada actividad solo se ocupa de su juego (ver types.ts).
 * Una práctica del plan guarda su recibo al terminar. Para practicar de nuevo
 * se vuelve al lugar de origen y se pide un recibo nuevo.
 * Mientras el teclado está abierto, la burbuja de tu personaje se pliega (ya
 * lo dijo en voz alta y la actividad muestra su paso) y el marco se ajusta,
 * para que lo que se escribe y su botón queden a la vista sobre el teclado.
 */
function ActivityRun({ activity, execution, exit }: { activity: Activity; execution: PlanExecution | null; exit: () => void }) {
  const focused = useIsFocused();
  const me = useMe();
  const voice = useVoice();
  const complete = useCompleteActivity();
  const immersive = IMMERSIVE.has(activity.id);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const teclado = useTecladoAbierto();
  const [said, setSaid] = useState(immersive ? '' : activity.intro);
  const [result, setResult] = useState<CompleteResponse | null>(null);
  const [round, setRound] = useState(0);
  const [vivo, setVivo] = useState<EnVivo | null>(null);
  const [plegado, setPlegado] = useState(false);
  const { speak } = voice;
  useSceneMusic(activity.island, activity.id !== 'rutina' && !(walkSession && activity.id === 'caminata') && !result);

  const say = useCallback(
    (text: string) => {
      if (!focused) return Promise.resolve(false);
      setSaid(text);
      return speak(text);
    },
    [speak, focused],
  );
  const mostrar = useCallback(
    (text: string) => {
      if (focused) setSaid(text);
    },
    [focused],
  );
  const repeticion = useRef<(() => void) | null>(null);
  const registrarRepeticion = useCallback((accion: () => void) => {
    repeticion.current = accion;
    return () => {
      if (repeticion.current === accion) repeticion.current = null;
    };
  }, []);
  const repetir = () => repeticion.current ? repeticion.current() : speak(said);

  useEffect(() => {
    if (!immersive && !SAYS_OWN_INTRO.has(activity.id) && focused) say(activity.intro);
  }, [activity, immersive, focused, say, round]);

  useVoiceCommands([
    { phrases: ['salir', 'volver', 'ya no quiero'], label: 'Salir', run: exit },
    { phrases: ['repite', 'repetir', 'otra vez'], label: 'Repetir', run: repetir },
  ]);

  const Body = ACTIVITY_SCREENS[activity.id as ActivityId];
  const island = ISLANDS.find((i) => i.id === activity.island)!;
  const finish = async (r: ActivityResult) => {
    try { setResult(await complete.mutateAsync({ id: activity.id, input: execution ? { ...r, executionId: execution.id } : r })); return true; }
    catch { return false; }
  };
  const saving = complete.isPending ? (
    <View style={styles.saving}>
      <ActivityIndicator size="large" color={colors.azul} />
    </View>
  ) : null;

  if (immersive && !result) {
    return (
      <View style={styles.root}>
        <Body key={round} activity={activity} execution={execution ?? undefined} onComplete={finish} onExit={exit} say={say} mostrar={mostrar} registrarRepeticion={registrarRepeticion} />
        {saving}
        {complete.isError ? (
          <View style={[styles.floatingNotice, { bottom: insets.bottom + space.md }]}>
            <Notice text={complete.error.message} />
          </View>
        ) : null}
      </View>
    );
  }

  if (result) {
    // La celebración ocupa toda la pantalla. Con un recibo de plan hay una sola salida: volver al origen,
    // que pide un recibo nuevo para practicar otra vez.
    return (
      <View style={styles.root}>
        <Resultado
          activity={activity}
          result={result}
          say={say}
          onDone={exit}
          doneLabel="Volver"
          doneIcon="atras"
          {...(execution
            ? {}
            : {
                onAgain: () => {
                  setResult(null);
                  setVivo(null);
                  setPlegado(false);
                  setRound((r) => r + 1);
                },
              })}
        />
      </View>
    );
  }

  return (
    <MarcoActividad
      activity={activity}
      avatar={me.data?.avatar ?? DEFAULT_AVATAR}
      dice={said}
      onRepetir={repetir}
      teclado={teclado || plegado}
      cabecera={<ActivityHeader activity={activity} onExit={exit} vivo={vivo} />}
      escena={<Escena island={island.id} uso="isla" style={[styles.escena, { top: insets.top - 10, height: (width * PROPORCION.isla.h) / PROPORCION.isla.w }]} />}
    >
      <Body key={round} activity={activity} execution={execution ?? undefined} onComplete={finish} onExit={exit} say={say} mostrar={mostrar} registrarRepeticion={registrarRepeticion} avance={setVivo} plegar={setPlegado} />
      {saving}
      {complete.isError ? <Notice text={complete.error.message} /> : null}
    </MarcoActividad>
  );
}

/**
 * Si el teclado del sistema está abierto. En Android se avisa recién cuando
 * terminó de abrirse o cerrarse; en iOS, justo antes.
 */
function useTecladoAbierto(): boolean {
  const [abierto, setAbierto] = useState(() => Keyboard.isVisible());
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const abre = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () => setAbierto(true));
    const cierra = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setAbierto(false));
    return () => {
      abre.remove();
      cierra.remove();
    };
  }, []);
  return abierto;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.paper2 },
  waiting: { justifyContent: 'center', gap: space.md, padding: space.md },
  // La escena de la isla, del ancho de la pantalla: tu personaje asoma a la derecha, sobre la lámina.
  escena: { position: 'absolute', left: 0, right: 0 },
  saving: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(243,246,252,0.6)' },
  floatingNotice: { position: 'absolute', left: space.md, right: space.md },
});
