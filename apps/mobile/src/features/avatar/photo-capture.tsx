import * as ImagePicker from 'expo-image-picker';
import { type ReactNode, useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { Image, Platform, StyleSheet, Text, View } from 'react-native';
import { askCamera, smartCameraAvailable } from '../../../modules/smart-camera';
import { useMe } from '../../api/queries';
import { removeAvatarPhotoSource } from '../../lib/avatar-photo/photo-files';
import { type AvatarPhotoFlow, type AvatarPhotoState, EMPTY_AVATAR_PHOTO, type PhotoKind } from '../../lib/avatar-photo/session';
import { colors, fonts, radius, shadow, space, type } from '../../theme';
import { Icon } from '../../ui/icons';
import { BigButton, GuideSays, Notice, Screen, Steps } from '../../ui/kit';
import { PressableScale } from '../../ui/motion';
import { GuidedPhoto } from './GuidedPhoto';

/*
 * Elegir las fotos: primero la cara (de frente y de cerca) y, si quiere, una
 * de cuerpo entero para la ropa. En Android la cámara es guiada (silueta,
 * revisión de luz y posición, y la foto se toma sola). Cada foto pasa al
 * ajuste, que la achica y la cuida mientras dura. El selector siempre entrega
 * una copia en el caché de la app (también desde la galería), así que esa
 * copia es temporal; la foto original de la galería nunca se toca.
 */

interface PhotoRequest {
  kind: PhotoKind;
  selection: ReturnType<AvatarPhotoFlow['selection']>;
  before: AvatarPhotoState;
  autoAnalyze: boolean;
}

const NATIVE_PICKER = Platform.OS !== 'web';

const SLOTS = [
  { kind: 'cara', title: 'Tu cara', hint: 'De frente y de cerca', icon: 'cara', take: 'Tomar foto de mi cara', camera: 'front' },
  { kind: 'cuerpo', title: 'Cuerpo entero', hint: 'Opcional, para tu ropa', icon: 'cuerpo', take: 'Tomar foto de cuerpo entero', camera: 'back' },
] as const;

/** Cámara guiada, cámara del celular o galería; la foto elegida va al ajuste. */
export function usePhotoPicker(flow: AvatarPhotoFlow, state: AvatarPhotoState, autoStart: boolean) {
  const pending = useRef<PhotoRequest | null>(null);
  const started = useRef(false);
  const mounted = useRef(false);
  const [guided, setGuided] = useState<PhotoRequest | null>(null);
  const [picking, setPicking] = useState(false);
  const [openingCamera, setOpeningCamera] = useState(smartCameraAvailable);
  // Si la cámara guiada falla una vez, se sigue con la cámara del celular.
  const [guidedOff, setGuidedOff] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      pending.current = null;
    };
  }, []);

  // Una recuperación o cancelación cambia el estado que autorizó abrir esta cámara.
  const isCurrent = (request: PhotoRequest) => pending.current === request && flow.snapshot() === request.before;
  const finish = useCallback((request: PhotoRequest) => {
    if (pending.current !== request) return;
    pending.current = null;
    setGuided(null);
    setPicking(false);
    setOpeningCamera(false);
  }, []);

  const keep = async (request: PhotoRequest, uri: string) => {
    if (!isCurrent(request)) {
      try { await removeAvatarPhotoSource(uri, true); } catch { /* La copia queda en la caché temporal del celular. */ }
      return;
    }
    setGuided(null);
    try {
      // Cámara o galería siempre entregan una copia temporal, nunca el original.
      await request.selection.keep(request.kind, uri, true);
      const ready = flow.snapshot();
      if (request.autoAnalyze && pending.current === request && ready.phase === 'idle' &&
          ready.photos.some((photo) => photo.kind === 'cara')) {
        void flow.analyze();
      }
    } finally {
      finish(request);
    }
  };

  const pick = async (request: PhotoRequest, from: 'camara' | 'galeria') => {
    try {
      const perm = from === 'camara' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!isCurrent(request)) return;
      if (!perm.granted) {
        setError(from === 'camara' ? 'Necesito permiso para usar la cámara.' : 'Necesito permiso para ver tus fotos.');
        return;
      }
      const front = SLOTS.find((s) => s.kind === request.kind)?.camera === 'front';
      const options: ImagePicker.ImagePickerOptions = {
        mediaTypes: ['images'],
        quality: 0.85,
        exif: false,
        cameraType: front ? ImagePicker.CameraType.front : ImagePicker.CameraType.back,
      };
      const res = from === 'camara' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      const asset = res.canceled ? null : res.assets[0];
      if (asset) await keep(request, asset.uri);
    } catch {
      if (isCurrent(request)) setError(from === 'camara' ? 'No pude abrir la cámara. Puedes elegir una foto.' : 'No pude abrir tus fotos.');
    } finally {
      finish(request);
    }
  };

  const add = async (kind: PhotoKind, from: 'camara' | 'galeria', autoAnalyze = false) => {
    if (!mounted.current || (NATIVE_PICKER && pending.current) || state === EMPTY_AVATAR_PHOTO || state.busy || flow.snapshot() !== state) return;
    const useGuided = from === 'camara' && smartCameraAvailable && !guidedOff;
    const request = { kind, selection: flow.selection(), before: state, autoAnalyze: useGuided && autoAnalyze };
    pending.current = request;
    // El navegador puede cerrar su selector sin devolver una cancelación.
    setPicking(NATIVE_PICKER);
    setError(null);
    if (!useGuided) {
      await pick(request, from);
      return;
    }
    const ok = await askCamera({
      title: 'Una foto para tu personaje',
      message: 'La cámara revisa la luz y la posición en tu celular. Solo se usa la foto que tomes, para este ajuste.',
    });
    if (ok && isCurrent(request)) {
      setGuided(request);
    } else {
      if (isCurrent(request)) setError('Necesito permiso para usar la cámara.');
      finish(request);
    }
  };

  const openFaceCamera = useEffectEvent(() => void add('cara', 'camara', true));
  useEffect(() => {
    if (started.current || state === EMPTY_AVATAR_PHOTO || flow.snapshot() !== state) return;
    started.current = true;
    if (NATIVE_PICKER && autoStart && state.phase === 'idle' && !state.message && state.photos.length === 0) {
      openFaceCamera();
    } else setOpeningCamera(false);
  }, [autoStart, flow, state]);

  useEffect(() => {
    if (guided && guided.before !== state) finish(guided);
  }, [finish, guided, state]);

  const camera = guided && guided.before === state ? (
    <GuidedPhoto
      kind={guided.kind}
      onPhoto={(uri) => void keep(guided, uri)}
      onCancel={() => { if (isCurrent(guided)) finish(guided); }}
      onUnavailable={() => {
        if (!isCurrent(guided)) return;
        const fallback = { ...guided, autoAnalyze: false };
        pending.current = fallback;
        setGuided(null);
        setGuidedOff(true);
        setOpeningCamera(false);
        void pick(fallback, 'camara');
      }}
    />
  ) : null;

  return {
    add, error, camera, openingCamera, picking,
    analyze: () => {
      if (mounted.current && flow.snapshot() === state && (!NATIVE_PICKER || !pending.current)) void flow.analyze();
    },
  };
}

interface Props {
  state: AvatarPhotoState;
  flow: AvatarPhotoFlow;
  picker: ReturnType<typeof usePhotoPicker>;
  showSteps: boolean;
  onBack: () => void;
  onManual: () => void;
  /** Avisos del ajuste (expiró, se canceló, se recuperó un borrador). */
  notice?: ReactNode;
}

export function PhotoCapture({ state, flow, picker, showSteps, onBack, onManual, notice }: Props) {
  const me = useMe();
  const has = (kind: PhotoKind) => state.photos.find((p) => p.kind === kind);
  const next = SLOTS.find((s) => !has(s.kind));
  // La cara es obligatoria; el cuerpo solo acompaña.
  const ready = Boolean(has('cara'));
  const preparing = state.phase === 'preparing';
  const busy = state.busy || picker.picking;
  return (
    <Screen
      footer={
        <>
          {ready ? <BigButton label="Armar mi personaje" icon="check" disabled={busy} onPress={picker.analyze} /> : null}
          <BigButton label="Seguir a mano" kind="soft" icon="mano" disabled={busy} onPress={onManual} />
        </>
      }
    >
      <View style={styles.top}>
        <PressableScale accessibilityRole="button" accessibilityLabel="Volver" onPress={onBack} style={[styles.back, shadow.soft]}>
          <Icon name="atras" size={24} color={colors.azul} />
          <Text style={styles.backText}>Volver</Text>
        </PressableScale>
        {showSteps ? (
          <View style={{ flex: 1 }}>
            <Steps current={1} total={3} label="Tu personaje" />
          </View>
        ) : null}
      </View>
      <GuideSays
        avatar={me.data?.avatar}
        text={
          ready
            ? '¡Bien! Si quieres, agrega una foto de cuerpo entero para copiar tu ropa. Si no, arma tu personaje.'
            : 'Primero una foto de tu cara: de frente, con buena luz y sin lentes de sol. La de cuerpo entero es opcional.'
        }
      />
      {notice}

      <View style={styles.row}>
        {SLOTS.map((slot) => {
          const photo = has(slot.kind);
          return (
            <View key={slot.kind} style={[styles.slot, shadow.soft]}>
              {photo ? (
                <>
                  <Image source={{ uri: photo.uri }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />
                  <PressableScale
                    accessibilityRole="button"
                    accessibilityLabel={`Quitar la foto: ${slot.title}`}
                    disabled={busy}
                    onPress={() => flow.removePhoto(slot.kind)}
                    style={styles.remove}
                  >
                    <Icon name="borrar" size={26} color={colors.paper} fill="rgba(255,255,255,0.2)" />
                  </PressableScale>
                </>
              ) : (
                <View style={[styles.silhouette, slot === next && styles.silhouetteNext]}>
                  <Icon name={slot.icon} size={60} color="#9DB3D6" fill="#E4EDFA" />
                  <Text style={[type.label, styles.slotTitle]}>{slot.title}</Text>
                  <Text style={[type.bodyMuted, styles.slotHint]}>{slot.hint}</Text>
                </View>
              )}
            </View>
          );
        })}
      </View>

      {next ? (
        <View style={{ gap: space.sm }}>
          {/* La de cuerpo es opcional: con la cara lista, el botón principal es armar el personaje. */}
          <BigButton label={next.take} icon="camara" kind={ready ? 'soft' : 'primary'} disabled={busy} loading={preparing} onPress={() => void picker.add(next.kind, 'camara')} />
          <BigButton label="Elegir de mis fotos" icon="foto" kind="ghost" disabled={busy} onPress={() => void picker.add(next.kind, 'galeria')} />
        </View>
      ) : null}
      {picker.error ? <Notice text={picker.error} /> : null}
      <Text style={[type.bodyMuted, styles.privacy]}>
        Tus fotos se envían a un servicio de inteligencia artificial autorizado solo para este ajuste. No se guardan en tu cuenta.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  back: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 48, paddingLeft: 10, paddingRight: 14, borderRadius: radius.pill, backgroundColor: colors.paper },
  backText: { fontFamily: fonts.bold, fontSize: 17, color: colors.azul },
  row: { flexDirection: 'row', gap: space.sm },
  slot: { flex: 1, aspectRatio: 0.8, maxHeight: 230, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.paper },
  slotTitle: { fontSize: 17, textAlign: 'center' },
  slotHint: { fontSize: 15, textAlign: 'center' },
  silhouette: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    padding: 6,
    borderWidth: 3,
    borderStyle: 'dashed',
    borderColor: '#C7D6EE',
    borderRadius: radius.lg,
    margin: 6,
  },
  silhouetteNext: { borderColor: colors.azul, backgroundColor: colors.azulSuave },
  remove: { position: 'absolute', top: 8, right: 8, width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(14,42,92,0.7)', alignItems: 'center', justifyContent: 'center' },
  privacy: { textAlign: 'center', fontSize: 16 },
});
