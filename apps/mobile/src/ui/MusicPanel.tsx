import { type ComponentRef, useRef, useState } from 'react';
import { Linking, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { colors, fonts, radius, shadow, type } from '../theme';
import { CASSETTE_LABEL } from '../world/cassette-preview';
import { Icon } from './icons';
import { MusicGlyph, type MusicGlyphName } from './music-glyphs';
import { CassetteImage, type SceneMusic, useCassette } from './music-cassette';
import { PressableScale } from './motion';

/*
 * Los controles de la música, debajo de su botón: el casete que suena con su
 * título y autor, anterior / pausa / siguiente, las seis canciones para elegir
 * y, plegados, los créditos completos (autor, licencia CC BY 4.0, cambios a la
 * grabación, fuente y licencia). Nunca baja de `bottom` (donde empieza lo de
 * abajo de la pantalla: el micrófono y la tarjeta) ni pasa de la mitad de la
 * pantalla: lo que no cabe se desplaza, y los controles quedan siempre a la vista.
 */

/** Lo mínimo que se muestra aunque falte lugar: el casete, su título y los controles. */
const MIN_HEIGHT = 190;
/** Si debajo de los controles no caben ni dos canciones, todo se desplaza junto (nada queda fuera de alcance). */
const LIST_MIN = 110;

export function MusicPanel({ music, onClose, bottom }: { music: SceneMusic; onClose: () => void; bottom?: number }) {
  const { height, width, fontScale } = useWindowDimensions();
  const uri = useCassette(music.trackId);
  const [credits, setCredits] = useState(false);
  const card = useRef<ComponentRef<typeof View>>(null);
  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  const [top, setTop] = useState<number | null>(null);
  const [fixed, setFixed] = useState(0);
  const room = bottom !== undefined && top !== null ? bottom - 8 - top : Infinity;
  const maxHeight = Math.round(Math.max(MIN_HEIGHT, Math.min(height * 0.5, room)));
  // Con letra grande o pantalla angosta, el casete se achica y el título no se corta a mitad de palabra.
  const art = fontScale > 1.15 || width < 370 ? 56 : 76;
  const together = fixed > 0 && maxHeight - fixed < LIST_MIN;
  const controls = (
    <View style={styles.controls} onLayout={(e) => setFixed(Math.round(e.nativeEvent.layout.height))}>
      <View style={styles.head}>
        <CassetteImage uri={uri} width={art} dim={!music.enabled} />
        <View style={styles.now}>
          <Text style={type.kicker}>{music.enabled ? 'SONANDO' : 'EN PAUSA'}</Text>
          <Text style={styles.title} numberOfLines={2} accessibilityLiveRegion="polite">
            {music.title}
          </Text>
          <Text style={styles.artist} numberOfLines={2}>
            {music.artist} · CC BY 4.0
          </Text>
        </View>
        <PressableScale accessibilityRole="button" accessibilityLabel="Cerrar los controles de la música" onPress={onClose} style={styles.close}>
          <Icon name="cerrar" size={22} color={colors.azulHondo} />
        </PressableScale>
      </View>
      <View style={styles.transport}>
        <Transport glyph="anterior" label="Canción anterior" onPress={music.previousTrack} />
        <Transport glyph={music.enabled ? 'pausa' : 'play'} label={music.enabled ? 'Pausar la música' : 'Poner la música'} main onPress={music.toggle} />
        <Transport glyph="siguiente" label="Canción siguiente" onPress={music.nextTrack} />
      </View>
    </View>
  );
  return (
    <Animated.View
      ref={card}
      entering={FadeIn.duration(180)}
      onLayout={() => card.current?.measureInWindow((_x, y) => setTop((t) => (t !== null && Math.abs(t - y) < 1 ? t : y)))}
      style={[styles.card, shadow.card, { maxHeight }]}
    >
      {together ? null : controls}
      <ScrollView
        ref={list}
        style={styles.scroll}
        contentContainerStyle={styles.scrollBody}
        // Al abrir los créditos, se ven enseguida (quedan al final de la lista).
        onContentSizeChange={() => {
          if (credits) list.current?.scrollToEnd({ animated: true });
        }}
      >
        {together ? controls : null}
        <View accessibilityRole="radiogroup" accessibilityLabel="Canciones" style={styles.list}>
          {music.tracks.map((t) => {
            const on = t.id === music.trackId;
            return (
              <PressableScale
                key={t.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={`${t.title}, de ${t.artist}`}
                onPress={() => music.selectTrack(t.id)}
                style={[styles.track, on && styles.trackOn]}
              >
                <View style={[styles.dot, { backgroundColor: CASSETTE_LABEL[t.id] }]} />
                <View style={styles.trackText}>
                  <Text style={[styles.trackTitle, on && styles.onText]}>{t.title}</Text>
                  <Text style={[styles.trackArtist, on && styles.onText]}>{t.artist}</Text>
                </View>
                {on ? <Icon name="check" size={20} color={colors.paper} fill="transparent" /> : null}
              </PressableScale>
            );
          })}
        </View>

        <PressableScale
          accessibilityRole="button"
          accessibilityState={{ expanded: credits }}
          accessibilityHint="Muestra el autor, la licencia y los cambios a la grabación"
          onPress={() => setCredits((v) => !v)}
          style={styles.disclose}
        >
          <Text style={styles.discloseText}>Créditos y licencia</Text>
          <View style={credits && styles.flip}>
            <Icon name="abajo" size={18} color={colors.azulHondo} />
          </View>
        </PressableScale>
        {credits ? (
          <View style={styles.credits}>
            <Text style={styles.credit}>{music.credit}</Text>
            <Text style={styles.note}>Cambios: {music.modification}</Text>
            <View style={styles.links}>
              <CreditLink label="Fuente" a11y={`Fuente de ${music.title}`} url={music.creditURL} />
              <CreditLink label="Licencia CC BY 4.0" a11y="Licencia Creative Commons Atribución 4.0" url={music.licenseURL} />
            </View>
          </View>
        ) : null}
      </ScrollView>
    </Animated.View>
  );
}

function Transport({ glyph, label, main = false, onPress }: { glyph: MusicGlyphName; label: string; main?: boolean; onPress: () => void }) {
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[styles.key, main && styles.keyMain]}>
      <MusicGlyph name={glyph} size={main ? 28 : 22} color={main ? colors.paper : colors.azulHondo} />
    </PressableScale>
  );
}

function CreditLink({ label, a11y, url }: { label: string; a11y: string; url: string }) {
  return (
    <PressableScale accessibilityRole="link" accessibilityLabel={a11y} accessibilityHint="Abre la página en el navegador" onPress={() => void Linking.openURL(url)} style={styles.link}>
      <Text style={styles.linkText}>{label}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: {
    alignSelf: 'flex-end',
    width: '100%',
    maxWidth: 400,
    gap: 10,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 6,
    borderRadius: radius.md,
    backgroundColor: 'rgba(255,255,255,0.97)',
  },
  controls: { gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  now: { flex: 1, minWidth: 0 },
  title: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 23, color: colors.ink },
  artist: { fontFamily: fonts.body, fontSize: 15, lineHeight: 20, color: colors.ink2 },
  close: { alignItems: 'center', justifyContent: 'center', width: 48, height: 48, borderRadius: 24, backgroundColor: colors.azulSuave },
  transport: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 18 },
  key: { alignItems: 'center', justifyContent: 'center', width: 52, height: 52, borderRadius: 26, backgroundColor: colors.azulSuave },
  keyMain: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.azul },
  scroll: { flexShrink: 1 },
  scrollBody: { gap: 8, paddingBottom: 6 },
  list: { gap: 4 },
  track: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.sm },
  trackOn: { backgroundColor: colors.azul },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: colors.azulHondo },
  trackText: { flex: 1, minWidth: 0 },
  trackTitle: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 21, color: colors.ink },
  trackArtist: { fontFamily: fonts.body, fontSize: 14, lineHeight: 18, color: colors.ink2 },
  onText: { color: colors.paper },
  disclose: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48, paddingHorizontal: 10, borderRadius: radius.sm, backgroundColor: colors.paper2 },
  discloseText: { fontFamily: fonts.bold, fontSize: 16, color: colors.azulHondo },
  flip: { transform: [{ rotate: '180deg' }] },
  credits: { gap: 6, paddingHorizontal: 4 },
  credit: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 20, color: colors.ink },
  note: { fontFamily: fonts.body, fontSize: 14, lineHeight: 19, color: colors.ink2 },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  link: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.azulSuave },
  linkText: { fontFamily: fonts.bold, fontSize: 16, color: colors.azulHondo },
});
