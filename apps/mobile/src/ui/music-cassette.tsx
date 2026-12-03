import { useEffect, useMemo, useRef } from 'react';
import { Image, View } from 'react-native';
import type { useSceneMusic } from '../lib/music/use-scene-music';
import { usePreview } from '../lib/previews/usePreview';
import { colors } from '../theme';
import { cassettePreview } from '../world/cassette-preview';
import { MusicGlyph } from './music-glyphs';

/* El casete 3D de la canción que suena, para el botón y para la tarjeta de la música. */

export type SceneMusic = ReturnType<typeof useSceneMusic>;

/** Color de la sombra del casete suelto: la misma silueta, oscura y borrosa, un poco más abajo. */
const SHADOW = '#0B1A3A';

/** El casete de la canción; mientras se dibuja el de otra, sigue el anterior (o la nota, la primera vez). */
export function useCassette(track: SceneMusic['trackId']): string | null {
  const source = useMemo(() => cassettePreview(track), [track]);
  const { uri } = usePreview(source);
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (uri) last.current = uri;
  }, [uri]);
  return uri ?? last.current;
}

/**
 * El casete ocupa el ancho; la imagen es cuadrada y el casete, más ancho que alto: se recorta el
 * aire de arriba y de abajo. `lifted` lo deja suelto sobre el 3D: entero, sin recortar, con una
 * sombra suave que sigue su forma.
 */
export function CassetteImage({ uri, width, dim = false, lifted = false }: { uri: string | null; width: number; dim?: boolean; lifted?: boolean }) {
  const height = Math.round(width * 0.72);
  // La imagen cuadrada, centrada en la franja: lo que sobresale es aire transparente.
  const art = { position: 'absolute', top: Math.round((height - width) / 2), left: 0, width, height: width } as const;
  return (
    <View
      style={{ width, height, alignItems: 'center', justifyContent: 'center', overflow: lifted ? 'visible' : 'hidden' }}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {uri ? (
        <>
          {lifted ? <Image source={{ uri }} blurRadius={4} style={[art, { tintColor: SHADOW, opacity: dim ? 0.22 : 0.35, transform: [{ translateY: 3 }] }]} /> : null}
          {/* Suelto sobre el 3D, apagado se apaga menos: tiene que seguir leyéndose. */}
          <Image source={{ uri }} style={[art, { opacity: dim ? (lifted ? 0.65 : 0.45) : 1 }]} />
        </>
      ) : (
        <MusicGlyph name={dim ? 'nota-apagada' : 'nota'} size={Math.round(height * 0.7)} color={colors.azul} />
      )}
    </View>
  );
}
