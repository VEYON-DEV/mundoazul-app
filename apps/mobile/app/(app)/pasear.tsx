import { type Activity, activityById, DEFAULT_AVATAR, type IslandId, type IslandState, type SphereState } from '@mundoazul/shared';
import { router, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useProgress, useToday } from '../../src/api/game';
import { useMe, useWorld } from '../../src/api/queries';
import { CompanionSpeech } from '../../src/features/juego/AvatarSpeech';
import { useAvatarScreen } from '../../src/features/juego/avatar-screen';
import { HoySheet } from '../../src/features/juego/HoySheet';
import { PanelActividades, PanelCiudad, PanelIslas } from '../../src/features/juego/paseo/PanelPaseo';
import { BotonMusica, BotonRedondo, PaseoArriba } from '../../src/features/juego/paseo/PaseoArriba';
import { goHome } from '../../src/features/juego/spatial-home-link';
import { StationPins, useStationPins } from '../../src/features/juego/StationPins';
import { WorldLoading } from '../../src/features/juego/WorldLoading';
import { activityHref, irAPestana } from '../../src/features/navegacion/destinos';
import { abrirTienda } from '../../src/features/navegacion/modelo';
import { prefersReducedMotion } from '../../src/lib/feedback';
import { setCurrentIsland, setInsideIsland } from '../../src/lib/donde';
import { limaHour } from '../../src/lib/lima-time';
import { useSceneMusic } from '../../src/lib/music/use-scene-music';
import { useVoice, useVoiceCommands } from '../../src/lib/voice';
import { openAccountRoom } from '../../src/lib/voice/account-runtime';
import { useWorldVoiceNavigation } from '../../src/lib/voice/use-world-voice-navigation';
import { medida } from '../../src/ui/adn';
import type { GuideLine } from '../../src/ui/GuideBubble';
import { MusicPanel } from '../../src/ui/MusicPanel';
import { buildWorld, type WorldProgress } from '../../src/world/build-world';
import { WorldController, type WorldUiState } from '../../src/world/controller';
import { WorldCanvas } from '../../src/world/WorldCanvas';

/*
 * Pasear abre el mundo 3D completo, con el ADN encima y nada más: arriba «Volver» (a donde
 * venías), tu Energía Azul (abre la tienda), el nombre del lugar en grande con su esfera y la
 * música; abajo, tu personaje para hablarle con lo que te dice en su globo, el botón para
 * vestirlo y una tarjeta blanca con una sola acción grande. Dentro de una isla, sus
 * actividades son lugares marcados con su ficha: tocas uno (o usas las flechas, «Todas» o la
 * voz), tu personaje camina hasta él y la cámara lo encuadra; la tarjeta muestra esa
 * actividad y «Empezar». Entre islas, la tarjeta cambia de isla y entra.
 */

/** Abre el probador de tu personaje (en Mi casa). */
const openCharacter = () => openAccountRoom('personaje');

function greeting(): string {
  const h = limaHour();
  return h >= 5 && h < 12 ? 'Buenos días' : h >= 12 && h < 19 ? 'Buenas tardes' : 'Buenas noches';
}

/** El saludo de la mañana: cuántos desafíos quedan hoy y la invitación a empezar. */
function todayLine(total: number, pending: number): string {
  if (!total) return 'Desliza o toca las flechas para ver tus islas.';
  if (!pending) return '¡Ya completaste los desafíos de hoy!';
  const left = pending === total ? `Hoy tienes ${total} ${total === 1 ? 'desafío' : 'desafíos'}.` : `Te ${pending === 1 ? 'queda 1 desafío' : `quedan ${pending} desafíos`} de hoy.`;
  return `${left} ¿Qué hacemos?`;
}

export default function Pasear() {
  const focused = useIsFocused();
  const me = useMe();
  const worldQuery = useWorld();
  const today = useToday();
  const progress = useProgress();
  const { width } = useWindowDimensions();
  const [hoyOpen, setHoyOpen] = useState(false);
  const avatar = me.data?.avatar ?? DEFAULT_AVATAR;
  const nickname = me.data?.profile.nickname ?? '';

  const statesKey = worldQuery.data?.islands.map((i) => `${i.id}:${i.state}`).join(',') ?? '';
  const world = useMemo(() => {
    const states: Partial<Record<IslandId, IslandState>> = {};
    for (const i of worldQuery.data?.islands ?? []) states[i.id] = i.state;
    return buildWorld(states, avatar);
    // El mundo se arma una vez por estado de islas; el avatar se cambia aparte.
  }, [statesKey]);
  useEffect(() => world.setPlayer(avatar), [world, avatar]);
  // Al rearmarse el mundo se libera la memoria de la GPU del anterior.
  useEffect(() => () => world.dispose(), [world]);
  // Las esferas brillan según tu avance y lo que compraste aparece en tu jardín.
  useEffect(() => {
    if (!progress.data) return;
    const spheres = Object.fromEntries(Object.entries(progress.data.spheres).map(([id, sp]) => [id, sp.state])) as WorldProgress['spheres'];
    world.setProgress({ spheres, owned: progress.data.owned });
  }, [world, progress.data]);

  const controller = useMemo(() => new WorldController(world.islands, prefersReducedMotion), [world]);
  const [ui, setUi] = useState<WorldUiState>(controller.ui);
  useEffect(() => {
    setUi(controller.ui);
    return controller.subscribe(setUi);
  }, [controller]);

  const challenges = today.data?.challenges ?? [];
  const pending = challenges.filter((c) => !c.done).length;
  const doneToday = useMemo(() => new Set(challenges.filter((c) => c.done).map((c) => c.activityId)), [challenges]);
  const pendingToday = useMemo(() => new Set(challenges.filter((c) => !c.done).map((c) => c.activityId)), [challenges]);
  // Al entrar a una isla, tu personaje va primero al desafío de hoy que falta.
  const pendingRef = useRef(pendingToday);
  pendingRef.current = pendingToday;
  useEffect(() => {
    controller.pickStation = (isl) => (isl.stations.length ? Math.max(0, isl.stations.findIndex((s) => pendingRef.current.has(s.activity))) : null);
  }, [controller]);

  /* Destello de color al cruzar el portal */
  const flash = useSharedValue(0);
  const [flashColor, setFlashColor] = useState('#FFFFFF');
  useEffect(() => {
    controller.onFlash = (color) => {
      if (color) setFlashColor(color);
      flash.value = withTiming(color ? 1 : 0, { duration: 280 });
    };
  }, [controller, flash]);
  const flashStyle = useAnimatedStyle(() => ({ opacity: flash.value }));

  const [ready, setReady] = useState(false);
  // "Llévame al Valle": la voz pide la isla y aquí se entra con las mismas transiciones de los botones.
  useWorldVoiceNavigation(controller, world.islands, ready);
  const pins = useStationPins(controller, world.islands);
  // Dónde está tu personaje en pantalla: el globo de lo que dice no lo tapa.
  const avatarAt = useAvatarScreen(world);
  const projectPins = pins.project;
  const projectAvatar = avatarAt.project;
  const onFrame = useCallback(
    (camera: Parameters<typeof projectPins>[0], size: Parameters<typeof projectPins>[1]) => {
      projectPins(camera, size);
      projectAvatar(camera, size);
    },
    [projectPins, projectAvatar],
  );
  const [moved, setMoved] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [band, setBand] = useState({ top: 0, bottom: 0 });
  useEffect(() => setNote(null), [ui.index, ui.mode]);
  const [musicOpen, setMusicOpen] = useState(false);
  useEffect(() => setMusicOpen(false), [ui.index, ui.mode]);
  useEffect(() => setListOpen(false), [ui.index, ui.mode]);

  const go = useCallback(
    (dir: 1 | -1) => {
      setMoved(true);
      controller.go(controller.ui.index + dir);
    },
    [controller],
  );
  const choose = (i: number) => controller.select(i);
  const step = (dir: 1 | -1) => controller.step(dir);

  const isl = world.islands[ui.index]!;
  // Las demás pantallas (el editor de tu personaje) usan esta isla de fondo.
  useEffect(() => { if (focused) setCurrentIsland(isl.meta.id); }, [focused, isl]);
  const sleeping = isl.state === 'dormida';
  const home = Boolean(isl.meta.home);
  const inside = ui.mode === 'dentro';
  useEffect(() => {
    if (!focused) return;
    setInsideIsland(inside ? isl.meta.id : null);
    return () => setInsideIsland(null);
  }, [focused, inside, isl]);
  const tint = sleeping ? '#AEB7C6' : isl.meta.color;
  const sphere = progress.data?.spheres[isl.meta.id] ?? { state: 'dormida' as SphereState, percent: 0 };
  const name = nickname ? `, ${nickname}` : '';
  const activities = useMemo(() => isl.stations.map((s) => activityById(s.activity)).filter((a): a is Activity => Boolean(a)), [isl]);
  const chosen = inside && ui.station !== null ? activities[ui.station] : undefined;
  // Cada isla tiene su música; entre islas suena la del recorrido.
  const music = useSceneMusic(inside ? isl.meta.id : 'selector', ready);

  const enter = () => {
    if (sleeping) {
      setNote(`Esta isla aún duerme. ${isl.meta.description}`);
      return;
    }
    controller.enter();
  };
  const start = (activity: Activity | undefined) => {
    if (activity) router.push(activityHref(activity.id, 'pasear'));
  };

  // Lo que dice tu personaje: corto y según lo que estás mirando (el nombre de la actividad ya está en el panel de abajo).
  const line: GuideLine = note
    ? { body: note }
    : inside
      ? {
          body: home
            ? `Esta es tu ciudad${name}. ¡Mira, ahí estoy, frente a tu casa!`
            : chosen
              ? chosen.short
              : 'Pronto habrá desafíos aquí. Mientras tanto, mira cómo pasea la gente.',
        }
      : !moved && home
        ? { title: `${greeting()}${name}.`, body: today.data?.notices[0] ?? todayLine(challenges.length, pending) }
        : {
            body: sleeping
              ? 'Esta isla aún duerme. Se despierta cuando avances en las otras.'
              : home
                ? 'Tu casa, tus vecinos y la plaza. Desde aquí viajas a cada isla.'
                : isl.meta.description,
          };
  const says = [line.title, line.body].filter(Boolean).join(' ');
  const { speak } = useVoice();
  const lastLine = useRef('');
  useEffect(() => {
    if (!focused) { lastLine.current = ''; return; }
    if (!ready || says === lastLine.current) return;
    lastLine.current = says;
    void speak(says);
  }, [focused, ready, says, speak]);

  useVoiceCommands([
    { phrases: ['siguiente', 'siguiente isla', 'otra isla', 'derecha', 'siguiente actividad', 'otra actividad'], label: inside ? 'Actividad siguiente' : 'Siguiente isla', run: () => (inside ? step(1) : go(1)) },
    { phrases: ['anterior', 'isla anterior', 'izquierda', 'atras', 'actividad anterior'], label: inside ? 'Actividad anterior' : 'Isla anterior', run: () => (inside ? step(-1) : go(-1)) },
    { phrases: ['entrar', 'entra', 'abrir'], label: 'Entrar', run: () => (inside ? undefined : enter()) },
    { phrases: ['empezar', 'empieza', 'comenzar', 'jugar'], label: 'Empezar la actividad', run: () => start(chosen) },
    { phrases: ['lista', 'ver lista', 'ver actividades', 'actividades'], label: 'Ver las actividades', run: () => setListOpen(inside && activities.length > 1) },
    { phrases: ['salir', 'volver a las islas'], label: 'Volver a las islas', run: () => controller.exit() },
    { phrases: ['mi ciudad', 'inicio'], label: 'Mi ciudad', run: () => controller.home() },
    { phrases: ['mi casa', 'casa', 'ir a mi casa'], label: 'Yo', run: goHome },
    { phrases: ['hoy', 'desafios', 'mis desafios', 'que hago hoy'], label: 'Desafíos de hoy', run: () => setHoyOpen(true) },
    { phrases: ['acercar', 'acercate', 'mas cerca'], label: 'Acercar la vista', run: () => controller.pinch(1.25) },
    { phrases: ['alejar', 'alejate', 'mas lejos'], label: 'Alejar la vista', run: () => controller.pinch(0.8) },
    { phrases: ['centrar', 'vista inicial', 'volver a la vista'], label: 'Volver a la vista inicial', run: () => controller.resetView() },
  ]);

  const antetitulo = home ? 'Tu ciudad' : sleeping ? 'Isla dormida' : inside ? isl.meta.area : `${isl.meta.area} · ${ui.index + 1} de ${world.islands.length}`;
  const desafios = { hechos: challenges.length - pending, total: challenges.length };
  // «Volver» siempre lleva a donde venías (la isla, la tienda); si no hay a dónde, a Mundos.
  const volver = () => (router.canGoBack() ? router.back() : irAPestana(router, '/mundos'));

  return (
    <View style={styles.root}>
      <WorldCanvas world={world} controller={controller} onSwipe={go} onReady={() => setReady(true)} onFrame={onFrame} />

      {/* Con los controles de la música abiertos, las marcas esperan: no se meten bajo el panel. */}
      {inside && ready && activities.length && !musicOpen ? (
        <StationPins
          layout={pins.layout}
          activities={activities}
          selected={ui.station}
          done={doneToday}
          pending={pendingToday}
          color={tint}
          band={band}
          width={width}
          onSelect={choose}
        />
      ) : null}

      <PaseoArriba
        isla={isl.meta.id}
        nombre={isl.meta.name}
        antetitulo={antetitulo}
        tinte={tint}
        esfera={home ? null : sphere}
        dormida={sleeping}
        energia={progress.data?.credits}
        onVolver={volver}
        onEnergia={abrirTienda}
        herramientas={
          <>
            <BotonMusica music={music} abierta={musicOpen} onPress={() => setMusicOpen((v) => !v)} />
            <BotonRedondo icono="ropa" etiqueta="Editar mi personaje" pista="Abre el probador de tu miniyó" onPress={openCharacter} />
          </>
        }
        // En el flujo de la cabecera (no flotando): en Android solo se toca lo que queda dentro de ella.
        debajo={musicOpen ? <MusicPanel music={music} onClose={() => setMusicOpen(false)} bottom={band.bottom || undefined} /> : null}
        onAlto={(top) => setBand((b) => (b.top === top ? b : { ...b, top }))}
      />

      <SafeAreaView
        style={styles.bottom}
        edges={['bottom']}
        pointerEvents="box-none"
        onLayout={(e) => {
          const bottom = e.nativeEvent.layout.y;
          setBand((b) => (b.bottom === bottom ? b : { ...b, bottom }));
        }}
      >
        <CompanionSpeech text={musicOpen ? '' : says} avoid={{ avatar: avatarAt.box, ceiling: band.top }} />
        <View key={inside ? `dentro-${isl.meta.id}` : 'islas'}>
          {!inside ? (
            <PanelIslas
              nombre={isl.meta.name}
              tinte={tint}
              dormida={sleeping}
              casa={home}
              indice={ui.index}
              total={world.islands.length}
              ocupado={ui.busy}
              desafios={desafios}
              onIr={go}
              onEntrar={enter}
              onDesafios={() => setHoyOpen(true)}
            />
          ) : activities.length ? (
            <PanelActividades
              actividades={activities}
              elegida={ui.station}
              tinte={tint}
              hechas={doneToday}
              pendientes={pendingToday}
              listaAbierta={listOpen}
              onLista={setListOpen}
              onElegir={choose}
              onPaso={step}
              onEmpezar={start}
            />
          ) : (
            <PanelCiudad desafios={desafios} onDesafios={() => setHoyOpen(true)} />
          )}
        </View>
      </SafeAreaView>

      <HoySheet open={hoyOpen} onClose={() => setHoyOpen(false)} />

      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: flashColor }, flashStyle]} />

      {!ready ? <WorldLoading avatar={avatar} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // El cielo del mundo mientras carga (el mismo de antes).
  root: { flex: 1, backgroundColor: '#9ED8F7' },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, gap: 10, paddingHorizontal: 12, paddingBottom: medida.hueco },
});
