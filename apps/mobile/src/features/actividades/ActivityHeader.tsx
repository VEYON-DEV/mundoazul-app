import { type Activity, DEFAULT_AVATAR } from '@mundoazul/shared';
import { type ReactNode, useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type ViewInstance } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { useMe, useSession } from '../../api/queries';
import { VoiceButton } from '../../lib/voice/VoiceButton';
import { Anillo, color, entrar, fuente, medida, usePresion } from '../../ui/adn';
import { AvatarHead } from '../../ui/AvatarHead';
import { Icon } from '../../ui/icons';

/** Lo que muestra la cápsula mientras haces la actividad. */
export interface EnVivo {
  /** Avance: cuántos van de cuántos (p. ej. ejercicios o repeticiones). */
  hecho: number;
  total: number;
  /** El tiempo que corre o que queda, ya escrito («04:12»). */
  tiempo?: string;
}

const MARINO = color.tinta;
const DORADO = '#F6D38A';
const ALTO = 72;

/**
 * La cabecera de todas las actividades: una cápsula azul marino que nace de la cámara de arriba.
 * En reposo: volver, tu personaje, el nombre de la actividad, sus minutos y el micrófono.
 * Con `vivo`, mientras haces la actividad: el avance en un anillo dorado y el tiempo; al tocarla se
 * abre con «Pausa» (si la actividad la tiene) y «Salir». `floating` y `children` se conservan para
 * las actividades a pantalla completa: lo que se pase como hijo va debajo de la cápsula.
 */
export function ActivityHeader({
  activity,
  onExit,
  minutes = activity.minutes,
  vivo,
  onPausa,
  children,
}: {
  activity: Activity;
  onExit: () => void;
  floating?: boolean;
  minutes?: number | null;
  vivo?: EnVivo | null;
  onPausa?: () => void;
  children?: ReactNode;
}) {
  const session = useSession();
  const avatar = useMe(Boolean(session.data)).data?.avatar ?? DEFAULT_AVATAR;
  const [abierta, setAbierta] = useState(false);
  const [desdeArriba, setDesdeArriba] = useState<number | null>(null);
  const caja = useRef<ViewInstance>(null);
  const medir = useCallback(() => caja.current?.measureInWindow((_x, y) => setDesdeArriba(y)), []);
  const enVivo = Boolean(vivo);
  const abiertaDeVerdad = enVivo && abierta;

  return (
    <View ref={caja} onLayout={medir} collapsable={false} style={styles.envoltura}>
      {/* El cuello que la une a la cámara de arriba. */}
      {desdeArriba !== null && desdeArriba > 0 ? <Cuello desdeArriba={desdeArriba} /> : null}
      <Animated.View entering={entrar(0)} layout={LinearTransition.duration(220)} style={styles.capsula}>
        <View style={styles.fila}>
          {enVivo ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${activity.title}: van ${vivo!.hecho} de ${vivo!.total}${vivo!.tiempo ? `, ${vivo!.tiempo}` : ''}. ${abierta ? 'Toca para cerrar' : 'Toca para pausar o salir'}.`}
              accessibilityState={{ expanded: abierta }}
              onPress={() => setAbierta((a) => !a)}
              style={styles.cuerpo}
            >
              <Anillo valor={vivo!.total ? vivo!.hecho / vivo!.total : 0} tinte={DORADO} pista="rgba(255,255,255,0.18)" tam={56} grosor={5}>
                {/* Blanco sobre la cápsula; «12/24» se achica para caber dentro del anillo. */}
                <Text style={styles.cuenta} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
                  {vivo!.hecho}/{vivo!.total}
                </Text>
              </Anillo>
              <Text style={[styles.titulo, styles.tituloVivo]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                {activity.title}
              </Text>
              {vivo!.tiempo ? <Text style={styles.tiempo}>{vivo!.tiempo}</Text> : null}
              <View style={abierta && styles.girado}>
                <Icon name="abajo" size={18} color="rgba(255,255,255,0.7)" />
              </View>
            </Pressable>
          ) : (
            <>
              <Volver onPress={onExit} />
              <View style={styles.cara} importantForAccessibility="no-hide-descendants">
                <AvatarHead config={avatar} size={44} ring="transparent" />
              </View>
              <View style={styles.textos}>
                <Text style={styles.titulo} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                  {activity.title}
                </Text>
                {minutes === null ? null : <Text style={styles.minutos}>{minutes} min</Text>}
              </View>
            </>
          )}
          <View style={styles.raya} />
          <VoiceButton floating={false} size={52} face={false} />
        </View>
        {abiertaDeVerdad ? (
          <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(120)} style={styles.acciones}>
            {onPausa ? (
              <Accion texto="Pausa" icono="pausa" claro onPress={() => {
                setAbierta(false);
                onPausa();
              }} />
            ) : null}
            <Accion texto="Salir" icono="salir" onPress={onExit} />
          </Animated.View>
        ) : null}
      </Animated.View>
      {children ? <View style={styles.debajo}>{children}</View> : null}
    </View>
  );
}

/** Ancho de la lomita que rodea la cámara y radio de sus hombros. */
const LOMA = 76;
const HOMBRO = 14;

/**
 * La lomita que une la cápsula con la cámara de arriba: rodea la cámara (al centro de la barra de
 * estado) y baja con hombros curvos hasta la cápsula, como una sola pieza.
 */
function Cuello({ desdeArriba }: { desdeArriba: number }) {
  const camara = useSafeAreaInsets().top / 2;
  const arriba = Math.max(0, camara - LOMA / 2 + 6);
  // Junta: donde empieza la cápsula, medido desde lo alto de la lomita.
  const junta = desdeArriba - arriba;
  if (junta < LOMA / 2 + HOMBRO) return null;
  const r = LOMA / 2;
  const w = LOMA + HOMBRO * 2;
  const h = junta + 24;
  const d = [
    `M0,${junta}`,
    `Q${HOMBRO},${junta} ${HOMBRO},${junta - HOMBRO}`,
    `L${HOMBRO},${r}`,
    `A${r},${r} 0 0 1 ${HOMBRO + LOMA},${r}`,
    `L${HOMBRO + LOMA},${junta - HOMBRO}`,
    `Q${HOMBRO + LOMA},${junta} ${w},${junta}`,
    `L${w},${h} L0,${h} Z`,
  ].join(' ');
  return (
    <Svg pointerEvents="none" width={w} height={h} style={[styles.cuello, { top: -junta, marginLeft: -w / 2 }]}>
      <Path d={d} fill={MARINO} />
    </Svg>
  );
}

function Volver({ onPress }: { onPress: () => void }) {
  const { estilo, onPressIn, onPressOut, alTocar } = usePresion({ hundir: 0, achicar: 0.92 });
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Salir de la actividad"
      hitSlop={6}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      onPress={() => {
        alTocar();
        onPress();
      }}
    >
      <Animated.View style={[styles.volver, estilo]}>
        <Icon name="atras" size={26} color={MARINO} />
      </Animated.View>
    </Pressable>
  );
}

function Accion({ texto, icono, claro = false, onPress }: { texto: string; icono: 'pausa' | 'salir'; claro?: boolean; onPress: () => void }) {
  const { estilo, onPressIn, onPressOut, alTocar } = usePresion({ hundir: 0, achicar: 0.95 });
  const tinta = claro ? MARINO : '#FFFFFF';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={texto === 'Salir' ? 'Salir de la actividad' : 'Pausar la actividad'}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      onPress={() => {
        alTocar();
        onPress();
      }}
      style={styles.accionToque}
    >
      <Animated.View style={[styles.accion, { backgroundColor: claro ? '#FFFFFF' : '#E5534B' }, estilo]}>
        {icono === 'pausa' ? (
          <View style={styles.barras}>
            <View style={[styles.barra, { backgroundColor: tinta }]} />
            <View style={[styles.barra, { backgroundColor: tinta }]} />
          </View>
        ) : (
          <Icon name="cerrar" size={24} color={tinta} />
        )}
        <Text style={[styles.accionTexto, { color: tinta }]}>{texto}</Text>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  envoltura: { alignSelf: 'stretch' },
  cuello: { position: 'absolute', left: '50%' },
  capsula: {
    backgroundColor: MARINO,
    borderRadius: ALTO / 2,
    paddingHorizontal: 8,
    paddingVertical: 6,
    shadowColor: MARINO,
    shadowOpacity: 0.28,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: ALTO - 12 },
  cuerpo: { flex: 1, minWidth: 0, minHeight: medida.toque, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 2 },
  volver: { width: 52, height: 52, borderRadius: 26, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  cara: { width: 46, height: 46, borderRadius: 23, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: '#FDF3DC' },
  textos: { flex: 1, minWidth: 0 },
  titulo: { fontFamily: fuente.titulo, fontSize: 20, lineHeight: 24, color: '#FFFFFF' },
  tituloVivo: { flex: 1, minWidth: 0 },
  cuenta: { maxWidth: 44, fontFamily: fuente.titulo, fontSize: 16, color: '#FFFFFF' },
  minutos: { fontFamily: fuente.fuerte, fontSize: 17, lineHeight: 20, color: DORADO },
  tiempo: { fontFamily: fuente.titulo, fontSize: 21, color: DORADO, fontVariant: ['tabular-nums'] },
  raya: { width: StyleSheet.hairlineWidth * 2, alignSelf: 'stretch', marginVertical: 10, backgroundColor: 'rgba(255,255,255,0.22)' },
  acciones: { flexDirection: 'row', gap: 10, paddingTop: 10, paddingBottom: 4, paddingHorizontal: 4 },
  accionToque: { flex: 1 },
  accion: { minHeight: medida.toque, borderRadius: medida.pildora, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  accionTexto: { fontFamily: fuente.titulo, fontSize: 20 },
  debajo: { marginTop: 8 },
  girado: { transform: [{ rotate: '180deg' }] },
  barras: { flexDirection: 'row', gap: 5 },
  barra: { width: 6, height: 20, borderRadius: 2 },
});
