import { StatusBar } from 'expo-status-bar';
import { useMemo, useRef } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SvgXml } from 'react-native-svg';
import { BRAND_COLORS, BRAND_MOTION, STARTUP_BOX, startupFrameSvg } from './brand-art';

export interface StartupSplashProps {
  /** Fotograma de la animación (24 fps) que decide el reloj de arranque: se redondea y se limita a 0–191. */
  frame: number;
  /** Con movimiento reducido el reloj ya entrega el logo final y lo retira enseguida: no hace falta «Omitir». */
  reducedMotion: boolean;
  /** Primer layout real en pantalla: ya se puede ocultar el splash nativo. */
  onShown: () => void;
  onSkip: () => void;
}

/**
 * Presentación de arranque: la animación aprobada del logo a todo lo ancho,
 * centrada en vertical sobre azul noche. El planeta queda en el centro de la
 * pantalla, donde el splash nativo mostraba el núcleo. Sin audio ni bucle.
 */
export function StartupSplash({ frame, reducedMotion, onShown, onSkip }: StartupSplashProps) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const announced = useRef(false);
  const current = Math.min(BRAND_MOTION.lastFrame, Math.max(0, Math.floor(frame)));
  // Mismo fotograma, mismo SVG: no se vuelve a interpretar si el reloj avanza más rápido que 24 fps.
  const xml = useMemo(() => startupFrameSvg(current), [current]);

  return (
    <View
      style={styles.root}
      onLayout={() => {
        if (announced.current) return;
        announced.current = true;
        onShown();
      }}
    >
      <StatusBar style="light" />
      <View accessible accessibilityRole="image" accessibilityLabel="Mundo Azul">
        <SvgXml xml={xml} width={width} height={(width * STARTUP_BOX.height) / STARTUP_BOX.width} />
      </View>
      {reducedMotion ? null : (
        <Pressable
          onPress={onSkip}
          accessibilityRole="button"
          accessibilityLabel="Omitir la presentación"
          hitSlop={8}
          style={({ pressed }) => [styles.skip, { bottom: insets.bottom + 28 }, pressed && styles.skipPressed]}
        >
          <Text style={styles.skipText} maxFontSizeMultiplier={1.6}>
            Omitir
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: BRAND_COLORS.navy, justifyContent: 'center' },
  // Letra del sistema: la presentación corre mientras cargan las fuentes de la app.
  skip: {
    position: 'absolute',
    alignSelf: 'center',
    minHeight: 56,
    minWidth: 128,
    paddingHorizontal: 28,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: BRAND_COLORS.sky,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipPressed: { backgroundColor: 'rgba(141,187,255,0.22)' },
  skipText: { color: BRAND_COLORS.white, fontSize: 18, fontWeight: '700', letterSpacing: 0.3 },
});
