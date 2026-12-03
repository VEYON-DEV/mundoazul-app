import type { AvatarConfig } from '@mundoazul/shared';
import { StyleSheet, View } from 'react-native';
import { BRAND_MOTION } from '../brand/brand-art';
import { StartupSplash } from '../brand/StartupSplash';

// Fotograma fijo: no hay splash nativo que ocultar ni presentación que omitir.
const noop = () => {};

/** Mientras se arma el mundo: el logo final de la presentación, quieto y sin «Omitir». */
export function WorldLoading(_props: { avatar: AvatarConfig }) {
  return (
    <View style={StyleSheet.absoluteFill}>
      <StartupSplash frame={BRAND_MOTION.lastFrame} reducedMotion onShown={noop} onSkip={noop} />
    </View>
  );
}
