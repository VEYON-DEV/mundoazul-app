import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/** Preferencias del sistema reactivas, sin confundir el lector con todos los servicios Android. */
export function useVoiceAccessibility() {
  const [screenReaderEnabled, setReader] = useState(false);
  const [reduceMotion, setMotion] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let mounted = true;
    let readerChanged = false;
    let motionChanged = false;
    const reader = AccessibilityInfo.addEventListener('screenReaderChanged', (value) => { readerChanged = true; setReader(value); setReady(true); });
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', (value) => { motionChanged = true; setMotion(value); });
    void AccessibilityInfo.isScreenReaderEnabled().then((value) => {
      if (mounted) { if (!readerChanged) setReader(value); setReady(true); }
    }).catch(() => { if (mounted) setReady(true); });
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (mounted && !motionChanged) setMotion(value);
    }).catch(() => {});
    return () => { mounted = false; reader.remove(); motion.remove(); };
  }, []);
  return { screenReaderEnabled, reduceMotion, ready };
}
