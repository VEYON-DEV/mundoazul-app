import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import { useForeground } from '../use-foreground';
import { StartupClock } from './startup-clock';

/** La pantalla nativa solo se retira cuando ya existe el primer frame de marca. */
export function useAppStartup({ fontsReady }: { fontsReady: boolean }) {
  const [clock] = useState(() => new StartupClock());
  const [shown, setShown] = useState(false);
  const [reducedMotion, setReduced] = useState<boolean | null>(null);
  const [frame, setFrame] = useState(0);
  const [complete, setComplete] = useState(false);
  const [fontDeadline, setFontDeadline] = useState(false);
  const foreground = useForeground();
  const nativeHidden = useRef(false);
  useEffect(() => {
    let valid = true;
    const fallback = setTimeout(() => { if (valid) setReduced((old) => old ?? true); }, 500);
    void Promise.all([AccessibilityInfo.isReduceMotionEnabled(), AccessibilityInfo.isScreenReaderEnabled()])
      .then(([reduced, reader]) => { if (valid) setReduced(reduced || reader); })
      .catch(() => { if (valid) setReduced(true); });
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => { if (enabled) { clock.skip(); setReduced(true); } });
    const reader = AccessibilityInfo.addEventListener('screenReaderChanged', (enabled) => { if (enabled) { clock.skip(); setReduced(true); } });
    const deadline = setTimeout(() => setFontDeadline(true), 12_000);
    return () => { valid = false; clearTimeout(fallback); clearTimeout(deadline); motion.remove(); reader.remove(); };
  }, [clock]);
  useEffect(() => {
    if (!shown || reducedMotion === null || !foreground || complete) { clock.suspend(); return; }
    let raf = 0;
    const update = (at: number) => {
      const next = clock.tick(at, reducedMotion);
      setFrame((old) => old === next.frame ? old : next.frame);
      if (next.complete) setComplete(true);
      else raf = requestAnimationFrame(update);
    };
    raf = requestAnimationFrame(update);
    return () => { cancelAnimationFrame(raf); clock.suspend(); };
  }, [clock, shown, reducedMotion, foreground, complete]);
  const onShown = useCallback(() => {
    if (nativeHidden.current) return;
    nativeHidden.current = true;
    setShown(true);
    void SplashScreen.hideAsync().catch(() => {});
  }, []);
  const skip = useCallback(() => { clock.skip(); setFrame(191); setComplete(true); }, [clock]);
  return { visible: !(complete && (fontsReady || fontDeadline)), frame: reducedMotion ? 191 : frame,
    reducedMotion: reducedMotion ?? true, onShown, skip };
}
