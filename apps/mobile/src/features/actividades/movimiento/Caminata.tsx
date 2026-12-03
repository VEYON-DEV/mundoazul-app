import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { space, TOUCH } from '../../../theme';
import { Boton, color, Enlace, entrar, fuente, PieAcciones } from '../../../ui/adn';
import { Icon } from '../../../ui/icons';
import { Notice } from '../../../ui/kit';
import type { ActivityProps } from '../types';
import { ExerciseStage } from './ExerciseStage';
import { letraValle, PausaGrande } from './movement-kit';
import { useWalkController } from './use-walk-controller';

/*
 * Caminata de 10 minutos. OMS 2020: 150 min a la semana de actividad moderada
 * (caminar a un paso en el que aún se puede conversar), en bloques cortos.
 * El reloj, la guía, las órdenes de voz y el guardado de los minutos del día
 * los lleva useWalkController (en Android, un servicio que sigue con el
 * celular bloqueado); esta pantalla solo los muestra: el camino con tu
 * personaje, el reloj «0:00 de 10:00», antes de empezar la línea roja de
 * cuidado y, abajo, «Empezar» ancha con «Aún no» al lado (al caminar, solo
 * una «Pausa» enorme). Mientras caminas, la cápsula de arriba lleva los minutos.
 */

const GOAL_MIN = 10;
/** Alto mínimo del escenario 3D y alto del reloj. */
const STAGE_MIN = 96;
const CLOCK_H = 60;
/** Tu personaje dice la bienvenida entera; el globo muestra solo la invitación. */
const BIENVENIDA = 'Camina a tu paso, con zapatos cerrados, en un lugar plano y con buena luz. Si tienes dolor, mareo o falta de aire, detente. ¿Todo listo? Di sí o no.';
const GLOBO = 'Camina a tu paso. ¿Empezamos?';

const minutos = (n: number) => `${n} ${n === 1 ? 'minuto' : 'minutos'}`;
const clockText = (secs: number) => {
  const t = Math.floor(secs);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

export default function Caminata({ onComplete, say, mostrar, registrarRepeticion, avance }: ActivityProps) {
  const walk = useWalkController({ onComplete, say });
  const { status } = walk;
  // La seguridad va en la línea roja de abajo: el globo queda corto.
  useEffect(() => {
    if (status === 'antes' && walk.focused && !walk.loading) {
      void say(BIENVENIDA);
      mostrar?.(GLOBO);
    }
  }, [status, walk.focused, walk.loading, say, mostrar]);
  // Antes de empezar, al tocar a tu personaje (o decir «repite») vuelve a decir la bienvenida entera.
  useEffect(() => {
    if (status !== 'antes') return;
    return registrarRepeticion?.(() => {
      void say(BIENVENIDA);
      mostrar?.(GLOBO);
    });
  }, [status, registrarRepeticion, say, mostrar]);

  const done = Math.min(GOAL_MIN, Math.floor(walk.lapSecs / 60));
  const clock = clockText(walk.lapSecs);
  const going = status === 'caminando' || status === 'pausa';
  // Mientras camina (o en pausa), la cápsula de arriba lleva los minutos y el reloj.
  useEffect(() => {
    avance?.(going ? { hecho: done, total: GOAL_MIN, tiempo: clock } : null);
  }, [avance, going, done, clock]);

  const { height: winH, width: winW, fontScale } = useWindowDimensions();
  // Alto real de la actividad: en pantallas bajas el escenario cede alto y, si ni así cabe
  // (letra grande en un celular chico), se omite: el reloj es lo que hay que ver.
  const [body, setBody] = useState(0);
  const withStage = body >= STAGE_MIN + CLOCK_H + TOUCH + space.sm * 4;
  const stageH = Math.round(Math.max(STAGE_MIN, Math.min(240, winH * 0.2, body * 0.28)));
  // Con poco ancho o letra grande los botones van sin ícono: así la palabra entera entra.
  const roomyActions = winW >= 360 && fontScale <= 1.15;
  // Sin permiso de avisos no va un cartel: una línea chica con «Permitir avisos».
  const askAlerts = walk.needsAlerts;

  const line =
    status === 'antes'
      ? walk.todayMin > 0
        ? `Hoy ya caminaste ${minutos(walk.todayMin)}. ¡Sigamos!`
        : null
      : status === 'caminando'
        ? `Hoy llevas ${minutos(walk.dayTotal)}. ¡Sigue así!`
        : status === 'pausa'
          ? 'En pausa. Descansa y sigue cuando quieras.'
          : '¡Lo lograste!';
  // Solo el servicio de Android sigue contando con el celular bloqueado.
  const pocket = walk.backgroundSupported
    ? 'Puedes bloquear o guardar el celular: el tiempo sigue contando.'
    : 'Deja esta pantalla abierta: si sales, la caminata se pausa.';

  return (
    <View style={styles.root} onLayout={(e) => setBody(e.nativeEvent.layout.height)}>
      {withStage ? (
        <ExerciseStage
          config={walk.avatar}
          activity={status === 'caminando' ? 'walk' : status === 'fin' ? 'cheer' : 'idle'}
          scene="camino"
          height={stageH}
          view={0.6}
          label={status === 'caminando' ? 'Tu personaje camina contigo.' : 'Tu personaje, listo para caminar.'}
        />
      ) : null}

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Primero el aviso: si algo falló, se lee antes que el reloj. */}
        {walk.message && !askAlerts ? (
          <View style={styles.stretch}>
            <Notice text={walk.message} />
          </View>
        ) : null}
        <View
          style={styles.clock}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={`Llevas ${minutos(done)} de ${GOAL_MIN}`}
          accessibilityValue={{ min: 0, max: GOAL_MIN, now: done }}
        >
          <Text style={styles.time} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2}>
            {clock}
            <Text style={styles.goal}> de {GOAL_MIN}:00</Text>
          </Text>
        </View>
        {line ? (
          <Text style={[letraValle.fuerte, styles.center]} accessibilityLiveRegion="polite">
            {line}
          </Text>
        ) : null}
        {status === 'antes' ? (
          <Animated.View entering={entrar(1)} style={styles.notes}>
            <View style={styles.care}>
              <Icon name="alerta" size={24} color={color.peligro} />
              <Text style={styles.careText}>Zapatos cerrados, lugar plano y con luz. Si te duele el pecho, te mareas o te falta el aire, detente.</Text>
            </View>
            {askAlerts ? (
              // Solo pide el permiso (o abre los Ajustes si Android ya no lo pregunta); después se toca «Empezar».
              <View style={[styles.pocket, styles.alerts]} accessibilityLiveRegion="polite">
                <Text style={styles.pocketText}>Para ver el tiempo con el celular bloqueado:</Text>
                <Enlace texto="Permitir avisos" etiqueta="Permitir los avisos de MundoAzul" desactivado={walk.starting} onPress={() => void walk.allowAlerts()} />
              </View>
            ) : (
              <View style={styles.pocket}>
                <Text style={styles.pocketText}>{pocket}</Text>
              </View>
            )}
          </Animated.View>
        ) : null}
      </ScrollView>

      {status === 'fin' && !walk.message ? null : (
        <Animated.View key={status} entering={FadeIn.duration(220)} style={styles.actions}>
          {status === 'antes' ? (
            // Con palabras cortas, como la pregunta «¿Todo listo? Di sí o no.». El lector de pantalla oye la frase entera.
            <PieAcciones
              principal={{ texto: 'Empezar', etiqueta: 'Sí, empezar a caminar', cargando: walk.loading || walk.starting, onPress: () => void walk.start() }}
              secundaria={{ texto: 'Aún no', etiqueta: 'No, aún no', desactivado: walk.starting, onPress: walk.notReady }}
            />
          ) : status === 'fin' ? (
            // El avance no se pudo guardar: queda aquí hasta que se guarde.
            <Boton texto="Guardar avance" icono="check" onPress={() => void walk.finish()} />
          ) : status === 'caminando' ? (
            <PausaGrande onPress={() => void walk.pause()} />
          ) : (
            <PieAcciones
              principal={{ texto: 'Seguir', icono: roomyActions ? 'zapatilla' : undefined, onPress: () => void walk.resume() }}
              secundaria={{ texto: 'Terminar', pista: 'Guarda tus minutos', onPress: () => void walk.finish() }}
            />
          )}
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, gap: space.sm },
  // Sin necesidad de bajar, el reloj y las notas se reparten el alto libre.
  scroll: { alignItems: 'center', justifyContent: 'space-evenly', gap: space.sm, flexGrow: 1 },
  center: { textAlign: 'center' },
  stretch: { alignSelf: 'stretch' },
  clock: { minHeight: CLOCK_H, justifyContent: 'center' },
  time: { fontFamily: fuente.titulo, fontSize: 52, lineHeight: 60, color: color.tinta, fontVariant: ['tabular-nums'] },
  goal: { fontFamily: fuente.titulo, fontSize: 26, color: color.tinta },
  notes: { alignSelf: 'stretch', gap: 8 },
  care: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  careText: { flex: 1, fontFamily: fuente.fuerte, fontSize: 18, lineHeight: 24, color: color.peligro },
  pocket: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, backgroundColor: color.niebla },
  alerts: { alignItems: 'center', paddingBottom: 0 },
  pocketText: { fontFamily: fuente.fuerte, fontSize: 18, lineHeight: 23, color: color.tinta, textAlign: 'center' },
  actions: { gap: space.sm, minHeight: TOUCH },
});
