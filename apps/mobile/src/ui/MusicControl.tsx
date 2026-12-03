import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, shadow } from '../theme';
import { CassetteImage, type SceneMusic, useCassette } from './music-cassette';
import { MusicGlyph } from './music-glyphs';
import { MusicPanel } from './MusicPanel';
import { PressableScale } from './motion';

/*
 * La música de la escena, flotando sobre el 3D: el casete de la canción que
 * suena (en 3D, dibujado una vez por canción), suelto y entero, con su sombra;
 * sin cajita alrededor. En pausa el casete se apaga y lleva la nota tachada. Al
 * tocarlo se abre MusicPanel con los controles, las seis canciones y sus
 * créditos; cerrado no ocupa más que el casete.
 */

interface ButtonProps {
  music: SceneMusic;
  size: number;
  open: boolean;
  onToggle: () => void;
}

export function MusicButton({ music, size, open, onToggle }: ButtonProps) {
  const uri = useCassette(music.trackId);
  const state = music.enabled ? 'Sonando' : 'En pausa';
  // El casete, más ancho que alto, llena el alto del botón sin tocar sus bordes.
  const width = Math.round(size * 1.4);
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`Música: ${music.title}, de ${music.artist}. ${state}`}
      accessibilityHint={open ? 'Cierra los controles de la música' : 'Abre los controles de la música y las canciones'}
      accessibilityState={{ expanded: open }}
      onPress={onToggle}
      hitSlop={4}
      style={[styles.button, { minWidth: width, minHeight: size }]}
    >
      <CassetteImage uri={uri} width={width} dim={!music.enabled} lifted />
      {music.enabled ? null : (
        <View style={styles.badge} pointerEvents="none">
          <MusicGlyph name="nota-apagada" size={16} color={colors.azulHondo} />
        </View>
      )}
    </PressableScale>
  );
}

/** Botón y tarjeta juntos, para una fila que se acomoda sola (la tarjeta baja a su propia línea). */
export function MusicControl({ music, size = 56 }: { music: SceneMusic; size?: number }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <MusicButton music={music} size={size} open={open} onToggle={() => setOpen((v) => !v)} />
      {open ? (
        <View style={styles.row}>
          <MusicPanel music={music} onClose={() => setOpen(false)} />
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  button: { alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    alignItems: 'center',
    justifyContent: 'center',
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.paper,
    ...shadow.soft,
  },
  row: { flexBasis: '100%' },
});
