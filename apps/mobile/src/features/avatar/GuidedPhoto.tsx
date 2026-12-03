import { DEFAULT_AVATAR } from '@mundoazul/shared';
import { useIsFocused } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Ellipse, Path } from 'react-native-svg';
import { type FaceEvent, type PoseEvent, SmartCamera, type SmartCameraHandle } from '../../../modules/smart-camera';
import { useMe } from '../../api/queries';
import { success, tap } from '../../lib/feedback';
import { color, fuente, medida, usePresion } from '../../ui/adn';
import { AvatarHead } from '../../ui/AvatarHead';
import { Icon } from '../../ui/icons';
import { checkBody, checkFace, type PhotoCheck, ShotTimer, SILHOUETTE } from './photo-check';

/*
 * Cámara guiada para las fotos del personaje, a pantalla completa sobre fondo oscuro: una
 * silueta muestra dónde ponerse y la cápsula de arriba, con la carita de tu personaje, dice qué
 * corregir (luz, distancia, de frente). Cuando todo está bien la silueta se pone verde, cuenta
 * 3, 2, 1 y toma la foto sola; abajo, «Tomar» la toma ya y «Volver» sale. Todo se revisa en el
 * celular; solo sale la foto que se toma.
 */

export type PhotoKind = 'cara' | 'cuerpo';

const FIRST_TIP: Record<PhotoKind, string> = {
  cara: 'Pon tu cara dentro del óvalo, de frente y con buena luz. Yo tomo la foto.',
  cuerpo: 'Que alguien te tome la foto de la cabeza a los pies, dentro de la silueta.',
};
/** Un consejo nuevo se dice solo si se mantiene un momento, y no más seguido que esto. */
const TIP_STABLE_MS = 700;
const TIP_EVERY_MS = 2500;

interface Props {
  kind: PhotoKind;
  /** Foto tomada (file:// en la caché); quien la recibe la achica y la borra. */
  onPhoto: (uri: string) => void;
  onCancel: () => void;
  /** La cámara no se pudo usar: se sigue con la cámara del celular. */
  onUnavailable: () => void;
}

export function GuidedPhoto({ kind, onPhoto, onCancel, onUnavailable }: Props) {
  const me = useMe();
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const camera = useRef<SmartCameraHandle>(null);
  const timer = useRef(new ShotTimer());
  const shooting = useRef(false);
  const lastTipAt = useRef(0);
  const [facing, setFacing] = useState<'front' | 'back'>(kind === 'cara' ? 'front' : 'back');
  const [check, setCheck] = useState<PhotoCheck>({ ok: false, tip: FIRST_TIP[kind] });
  const [tip, setTip] = useState(FIRST_TIP[kind]);
  const [count, setCount] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  // Tu personaje no habla sin parar: el consejo cambia cuando se mantiene un momento.
  useEffect(() => {
    if (check.tip === tip) return;
    const wait = Math.max(TIP_STABLE_MS, lastTipAt.current + TIP_EVERY_MS - Date.now());
    const id = setTimeout(() => {
      lastTipAt.current = Date.now();
      setTip(check.tip);
    }, wait);
    return () => clearTimeout(id);
  }, [check.tip, tip]);

  const shoot = async () => {
    if (shooting.current || !camera.current) return;
    shooting.current = true;
    setBusy(true);
    try {
      const uri = await camera.current.capture();
      success();
      onPhoto(uri);
    } catch {
      shooting.current = false;
      setBusy(false);
      timer.current.reset();
      setTip('No pude tomar la foto. Probemos otra vez.');
    }
  };

  const review = (next: PhotoCheck) => {
    if (shooting.current) return;
    setCheck((prev) => (prev.ok === next.ok && prev.tip === next.tip ? prev : next));
    const left = timer.current.push(next.ok, Date.now());
    setCount((prev) => {
      if (left !== prev && left) tap(); // un toque suave en cada número
      return left;
    });
    if (left === 0) void shoot();
  };

  const flip = () => {
    timer.current.reset();
    setFacing((f) => (f === 'front' ? 'back' : 'front'));
  };

  if (!SmartCamera) return null;

  return (
    <View style={styles.root}>
      <View style={[styles.arriba, { paddingTop: insets.top + 6 }]}>
        <View style={styles.capsula} accessibilityLiveRegion="polite">
          <View style={styles.cara} importantForAccessibility="no-hide-descendants">
            <AvatarHead config={me.data?.avatar ?? DEFAULT_AVATAR} size={44} ring="transparent" />
          </View>
          <View style={styles.raya} />
          <Text style={styles.consejo}>{tip}</Text>
        </View>
      </View>

      <View style={styles.frame} accessible accessibilityLabel={`Cámara. ${tip}`}>
        <SmartCamera
          ref={camera}
          active={focused}
          facing={facing}
          detect={kind === 'cara' ? 'face' : 'pose'}
          photo
          style={StyleSheet.absoluteFill}
          onFace={({ nativeEvent }: { nativeEvent: FaceEvent }) => review(checkFace(nativeEvent))}
          onPose={({ nativeEvent }: { nativeEvent: PoseEvent }) => review(checkBody(nativeEvent))}
          onCameraError={onUnavailable}
        />
        <Silhouette kind={kind} ok={check.ok} />
        {count ? (
          <View style={styles.countWrap} pointerEvents="none">
            <Animated.Text key={count} entering={ZoomIn.springify().damping(10)} style={styles.count}>
              {count}
            </Animated.Text>
          </View>
        ) : null}
        <Pressable accessibilityRole="button" accessibilityLabel="Girar la cámara" onPress={flip} hitSlop={6} style={styles.flip}>
          <Icon name="girar" size={30} color="#FFFFFF" />
        </Pressable>
      </View>

      <View style={[styles.abajo, { paddingBottom: insets.bottom + 18 }]}>
        <View style={styles.lado}>
          <Pressable accessibilityRole="button" accessibilityLabel="Volver" onPress={onCancel} hitSlop={6} style={styles.volver}>
            <Icon name="atras" size={24} color={color.tinta} />
            <Text style={styles.volverTexto}>Volver</Text>
          </Pressable>
        </View>
        <Disparador busy={busy} onPress={() => void shoot()} />
        <View style={styles.lado} />
      </View>
    </View>
  );
}

/** El botón redondo grande, con su palabra: toma la foto ya, sin esperar la cuenta. */
function Disparador({ busy, onPress }: { busy: boolean; onPress: () => void }) {
  const { estilo, onPressIn, onPressOut, alTocar } = usePresion({ hundir: 0, achicar: 0.93 });
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Tomar la foto ya"
      accessibilityState={{ busy }}
      disabled={busy}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      onPress={() => {
        alTocar();
        onPress();
      }}
    >
      <Animated.View style={[styles.disparo, estilo]}>
        <View style={styles.disparoCara}>{busy ? <ActivityIndicator color={color.tinta} /> : <Text style={styles.disparoTexto}>Tomar</Text>}</View>
      </Animated.View>
    </Pressable>
  );
}

/** Oscurece fuera de la silueta; el borde se pone verde cuando todo está bien. */
function Silhouette({ kind, ok }: { kind: PhotoKind; ok: boolean }) {
  // La vista es 3:4 como el cuadro analizado: 300 × 400 unidades.
  const { cx, cy, w, h } = SILHOUETTE[kind];
  const x = cx * 300;
  const y = cy * 400;
  const rx = (w / 2) * 300;
  const ry = (h / 2) * 400;
  const hole = `M${x - rx},${y} a${rx},${ry} 0 1,0 ${rx * 2},0 a${rx},${ry} 0 1,0 ${-rx * 2},0 Z`;
  return (
    <Svg style={StyleSheet.absoluteFill} viewBox="0 0 300 400" preserveAspectRatio="none" pointerEvents="none">
      <Path d={`M0,0 H300 V400 H0 Z ${hole}`} fill="rgba(14,42,92,0.45)" fillRule="evenodd" />
      <Ellipse
        cx={x}
        cy={y}
        rx={rx}
        ry={ry}
        fill="none"
        stroke={ok ? '#22C55E' : '#FFFFFF'}
        strokeWidth={ok ? 6 : 4}
        strokeDasharray={ok ? undefined : '14 10'}
      />
    </Svg>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.tinta, justifyContent: 'space-between' },
  arriba: { paddingHorizontal: 12, paddingBottom: 10 },
  capsula: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 68, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 34, backgroundColor: '#0A1430', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  cara: { width: 48, height: 48, borderRadius: 24, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: '#FDF3DC' },
  raya: { width: 2, alignSelf: 'stretch', marginVertical: 6, borderRadius: 1, backgroundColor: 'rgba(255,255,255,0.25)' },
  consejo: { flex: 1, fontFamily: fuente.titulo, fontSize: 20, lineHeight: 25, color: '#FFFFFF' },
  // Del mismo formato que el cuadro que se revisa (3:4): la silueta cae justo donde se mide.
  frame: { width: '100%', aspectRatio: 3 / 4, overflow: 'hidden', backgroundColor: '#1F2937' },
  countWrap: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  count: { fontFamily: fuente.titulo, fontSize: 120, color: '#FFFFFF', textShadowColor: 'rgba(0,0,0,0.4)', textShadowRadius: 12 },
  flip: { position: 'absolute', top: 12, right: 12, width: 56, height: 56, borderRadius: 28, backgroundColor: 'rgba(14,27,61,0.7)', alignItems: 'center', justifyContent: 'center' },
  abajo: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingTop: 16 },
  lado: { flex: 1 },
  volver: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: medida.toque, paddingHorizontal: 18, borderRadius: medida.pildora, backgroundColor: '#FFFFFF' },
  volverTexto: { fontFamily: fuente.titulo, fontSize: 19, color: color.tinta },
  disparo: { width: 104, height: 104, borderRadius: 52, padding: 6, backgroundColor: '#FFFFFF' },
  disparoCara: { flex: 1, borderRadius: 46, borderWidth: 3, borderColor: color.tinta, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' },
  disparoTexto: { fontFamily: fuente.titulo, fontSize: 22, color: color.tinta },
});
