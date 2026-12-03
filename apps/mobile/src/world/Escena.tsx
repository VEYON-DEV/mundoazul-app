import { DEFAULT_AVATAR, type AvatarConfig, type IslandId } from '@mundoazul/shared';
import { CryptoDigestAlgorithm, digestStringAsync } from 'expo-crypto';
import { useIsFocused } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Image, type LayoutChangeEvent, PixelRatio, type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import { useMe, useSession } from '../api/queries';
import { esGamaBaja } from '../lib/gama';
import { usePreview } from '../lib/previews/usePreview';
import { useForeground } from '../lib/use-foreground';
import { useVoice } from '../lib/voice/context';
import { PROPORCION, type EscenaUso } from './escena-encuadres';
import { avatarPayload, escenaPreview, escenaSize } from './escena-modelo';
import { EscenaViva } from './escena-viva';

export interface EscenaProps {
  island: IslandId;
  uso: EscenaUso;
  animada?: boolean;
  /** Se prepara antes que las demás (la escena de arriba de la pantalla). */
  prioritaria?: boolean;
  style?: StyleProp<ViewStyle>;
  onListo?(listo: boolean): void;
}

function useEscenaAvatar() {
  const session = useSession();
  const profile = useMe(Boolean(session.data));
  return {
    avatar: profile.data?.avatar ?? DEFAULT_AVATAR,
    ready: !session.isPending && (!session.data || !profile.isPending),
    confirmed: session.data !== undefined && (!session.data || profile.data !== undefined),
  };
}

const hashes = new WeakMap<AvatarConfig, Promise<string>>();

function useEscenaHash(avatar: AvatarConfig, enabled: boolean) {
  const [fingerprint, setFingerprint] = useState<{ avatar: AvatarConfig; hash: string } | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const payload = avatarPayload(avatar);
    let digest = hashes.get(avatar);
    if (!digest) {
      digest = digestStringAsync(CryptoDigestAlgorithm.SHA256, payload).catch(() => payload);
      hashes.set(avatar, digest);
    }
    let current = true;
    void digest.then((hash) => { if (current) setFingerprint({ avatar, hash }); });
    return () => { current = false; };
  }, [avatar, enabled]);
  return enabled && fingerprint?.avatar === avatar ? fingerprint.hash : null;
}

export function Escena({ island, uso, animada = false, prioritaria = animada || uso === 'isla', style, onListo }: EscenaProps) {
  const { avatar, ready: avatarReady, confirmed } = useEscenaAvatar();
  const focused = useIsFocused();
  const foreground = useForeground();
  const { reduceMotion } = useVoice();
  const gamaBaja = esGamaBaja();
  const [owner] = useState(() => Symbol('escena'));
  const [failure, setFailure] = useState<string | null>(null);
  const [liveKey, setLiveKey] = useState<string | null>(null);
  const [releasedKey, setReleasedKey] = useState<string | null>(null);
  const [layout, setLayout] = useState<{ width: number; height: number } | null>(null);
  const active = focused && foreground && avatarReady;
  const hash = useEscenaHash(avatar, active);
  const density = PixelRatio.get();
  const source = useMemo(() => {
    if (!hash || !layout) return null;
    return escenaPreview(avatar, hash, island, uso, escenaSize(uso, layout, density, gamaBaja), {
      visible: prioritaria, soloContexto: gamaBaja, persistir: confirmed,
    });
  }, [avatar, hash, island, uso, layout, density, gamaBaja, prioritaria, confirmed]);
  const key = source?.key;
  const wantsLive = Boolean(key && animada && !reduceMotion && (!gamaBaja || uso === 'bienvenida') && key !== failure);
  const liveReady = wantsLive && key === liveKey;
  const preview = usePreview(liveReady && key === releasedKey ? null : source);

  useEffect(() => {
    if (!wantsLive) {
      setLiveKey(null);
      setReleasedKey(null);
    }
  }, [wantsLive]);

  useEffect(() => {
    if (!key || !liveReady || !preview.uri) return;
    // Keep the still mounted through the native canvas reveal and its next frame.
    let next: number | undefined;
    const first = requestAnimationFrame(() => { next = requestAnimationFrame(() => setReleasedKey(key)); });
    return () => {
      cancelAnimationFrame(first);
      if (next !== undefined) cancelAnimationFrame(next);
    };
  }, [key, liveReady, preview.uri]);

  const notify = useRef(onListo);
  notify.current = onListo;
  useEffect(() => {
    if (preview.uri) notify.current?.(true);
    if (preview.unavailable && !wantsLive) notify.current?.(false);
  }, [preview.uri, preview.unavailable, wantsLive]);

  const measure = ({ nativeEvent: { layout: { width, height } } }: LayoutChangeEvent) => {
    if (width <= 0 || height <= 0) return;
    setLayout((previous) => previous?.width === width && previous.height === height ? previous : { width, height });
  };

  const { w, h } = PROPORCION[uso];
  return (
    <View style={[{ aspectRatio: w / h }, style]} onLayout={measure} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {preview.uri ? <Image source={{ uri: preview.uri }} style={StyleSheet.absoluteFill} resizeMode="cover" fadeDuration={0} /> : null}
      {key && wantsLive && (!gamaBaja || !preview.pending) ? (
        <View style={[StyleSheet.absoluteFill, { opacity: liveReady ? 1 : 0 }]}>
          <EscenaViva key={key} owner={owner} allowCaptureOverlap={!gamaBaja} avatar={avatar} island={island} uso={uso} onListo={(ready) => {
            if (ready) {
              setLiveKey(key);
              notify.current?.(true);
            } else {
              setFailure(key);
            }
          }} />
        </View>
      ) : null}
    </View>
  );
}
