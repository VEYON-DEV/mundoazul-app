import { useIsFocused } from 'expo-router';
import { useEffect, useEffectEvent } from 'react';
import { useForeground } from '../../lib/use-foreground';
import type { ActivityProps } from './types';
import { scheduleFeedbackAdvance } from './feedback-advance';

interface Feedback {
  line: string;
  minimumMs: number;
  onAdvance: () => void;
  say: ActivityProps['say'];
  paused?: boolean;
}

export function useFeedbackAdvance({ line, minimumMs, onAdvance, say, paused = false }: Feedback) {
  const focused = useIsFocused();
  const foreground = useForeground();
  const narrate = useEffectEvent(() => say(line));
  const advance = useEffectEvent(onAdvance);
  useEffect(() => {
    if (!line || !focused || !foreground || paused) return;
    return scheduleFeedbackAdvance(narrate(), minimumMs, advance);
  }, [line, minimumMs, focused, foreground, paused]);
}
