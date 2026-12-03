import { movementReply } from './movement-reply';
import { DEFAULT_AVATAR, limaDate } from '@mundoazul/shared';
import { useIsFocused } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';
import { walkSession, type WalkSnapshot, type WalkStart } from '../../../../modules/walk-session';
import { useSetDayCounter, useToday } from '../../../api/game';
import { useMe, useSession } from '../../../api/queries';
import { useMusicEnabled } from '../../../lib/music/music-prefs';
import { useForeground } from '../../../lib/use-foreground';
import { success } from '../../../lib/feedback';
import { useVoice, useVoiceCommands } from '../../../lib/voice';
import { SPEED_RATE, useVoicePrefs } from '../../../lib/voice/prefs';
import type { ActivityProps } from '../types';
import { walkAssets } from './walk-assets';
import { foregroundWalk } from './walk-foreground';
import { WALK_CUES } from './walk-narration';
import { needsMovementPause, wantsRest } from './movement-safety';
import { walkProgress } from './walk-progress';

const client = walkSession ?? foregroundWalk;
const uuid = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
  const r = Math.floor(Math.random() * 16); return (c === 'x' ? r : (r & 3) | 8).toString(16);
});

/** Native playback owns the walk; React only displays and settles its progress. */
export function useWalkController({ onComplete, say }: Pick<ActivityProps, 'onComplete' | 'say'>) {
  const auth = useSession();
  const owner = auth.data?.user.id ?? null;
  const me = useMe();
  const today = useToday();
  const save = useSetDayCounter('caminata-min');
  const voice = useVoice();
  const prefs = useVoicePrefs();
  const music = useMusicEnabled();
  const focused = useIsFocused();
  const foreground = useForeground();
  const [snapshot, setSnapshot] = useState<WalkSnapshot | null>(null);
  const [ready, setReady] = useState(false);
  const [starting, setStarting] = useState(false);
  const [message, setMessage] = useState('');
  // Sin permiso de avisos, en Android no se puede caminar con el celular bloqueado.
  const [needsAlerts, setNeedsAlerts] = useState(false);
  const [retry, setRetry] = useState(0);
  const live = useRef({ owner, snapshot, focused, foreground, onComplete, say });
  live.current = { owner, snapshot, focused, foreground, onComplete, say };
  const opening = useRef(false);
  const generation = useRef(0);
  const saved = useRef({ id: '', minutes: 0, pending: null as Promise<unknown> | null, retryAt: 0 });
  const delivering = useRef<string | null>(null);

  useEffect(() => {
    const token = ++generation.current;
    setSnapshot(null); setReady(false); delivering.current = null;
    if (!owner) return;
    void client.status(owner).then(async (s) => {
      if (token !== generation.current) return;
      if (s && s.day !== limaDate()) { await client.command(owner, s.id, 'discard'); s = null; }
      if (token !== generation.current) return;
      saved.current = { id: s?.id ?? '', minutes: s?.base ?? 0, pending: null, retryAt: 0 };
      setSnapshot(s); setReady(true);
    }).catch(() => { if (token === generation.current) setMessage('No pude recuperar tu caminata. Vuelve a entrar.'); });
    return () => { generation.current += 1; };
  }, [owner]);

  const start = useCallback(async () => {
    const L = live.current;
    const day = today.data;
    if (!L.owner || !ready || opening.current || L.snapshot || !day || day.date !== limaDate()) return;
    opening.current = true; setStarting(true); setMessage(''); setNeedsAlerts(false);
    const token = generation.current;
    const controller = new AbortController();
    try {
      if (walkSession) {
        const permission = await Notifications.getPermissionsAsync();
        if (!permission.granted && !(await Notifications.requestPermissionsAsync()).granted)
          throw new Error('notification-required');
      }
      const assets = walkSession ? await walkAssets(prefs.voice, controller.signal) : { music: '', cues: {} };
      if (token !== generation.current || !live.current.focused || AppState.currentState !== 'active') return;
      voice.stop();
      const config: WalkStart = { id: uuid(), day: day.date, base: day.counters['caminata-min'] ?? 0,
        ...assets, musicEnabled: music, speechEnabled: prefs.enabled && !voice.screenReaderEnabled, rate: SPEED_RATE[prefs.speed] };
      const s = await client.start(L.owner, JSON.stringify(config));
      if (token !== generation.current) { await client.command(L.owner, s.id, 'discard'); return; }
      saved.current = { id: s.id, minutes: s.base, pending: null, retryAt: 0 };
      setSnapshot(s);
      if (!walkSession) void L.say(WALK_CUES.start!);
    } catch (error) {
      const sinAvisos = error instanceof Error && error.message === 'notification-required';
      if (token === generation.current) {
        setNeedsAlerts(sinAvisos);
        setMessage(sinAvisos ? 'Permite las notificaciones para ver el tiempo con el celular bloqueado.' : 'No pude preparar la caminata. Vuelve a intentarlo.');
      }
    } finally {
      controller.abort(); opening.current = false;
      if (token === generation.current) setStarting(false);
    }
  }, [today.data, ready, prefs.voice, prefs.enabled, prefs.speed, music, voice.stop, voice.screenReaderEnabled]);

  const command = useCallback(async (action: 'pause' | 'resume' | 'finish') => {
    const L = live.current;
    if (!L.owner || !L.snapshot) return;
    if (action === 'pause' && L.snapshot.status !== 'caminando') return;
    if (action === 'resume' && L.snapshot.status !== 'pausa') return;
    const id = L.snapshot.id;
    if (action === 'finish' && L.snapshot.status === 'fin') { delivering.current = null; setRetry((n) => n + 1); return; }
    try {
      const s = await client.command(L.owner, id, action);
      if (live.current.owner !== L.owner || live.current.snapshot?.id !== id) return;
      setSnapshot(s);
      if (!walkSession && action !== 'finish') void L.say(WALK_CUES[action === 'pause' ? 'pause' : 'resume']!);
    } catch { setMessage('No pude cambiar la caminata. Intenta otra vez.'); }
  }, []);

  useEffect(() => {
    if (!owner || !ready || !focused || !foreground) return;
    let valid = true;
    let pending = false;
    const poll = async () => {
      if (pending) return;
      pending = true;
      try {
        const s = await client.status(owner);
        if (valid) setSnapshot(s);
      } catch { /* Keep the last confirmed clock; never invent a completion. */ }
      finally { pending = false; }
    };
    void poll(); const timer = setInterval(() => { void poll(); }, 1000);
    return () => { valid = false; clearInterval(timer); };
  }, [owner, ready, focused, foreground]);

  useEffect(() => {
    if (!focused && snapshot?.status === 'caminando') void command('pause');
    if (!walkSession && !foreground && snapshot?.status === 'caminando') void command('pause');
  }, [focused, foreground, snapshot?.status, command]);

  useEffect(() => {
    if (!owner || !snapshot || !walkSession) return;
    const duck = foreground && (voice.preparing || voice.listening || voice.screenReaderEnabled) ? 'capture'
      : foreground && voice.speaking ? 'speech' : 'none';
    void walkSession.policy(owner, snapshot.id, music, prefs.enabled && !voice.screenReaderEnabled, duck).catch(() => {});
  }, [owner, snapshot?.id, music, prefs.enabled, foreground, voice.preparing, voice.listening, voice.speaking, voice.screenReaderEnabled]);

  // One in-flight absolute counter write. Failure is retained locally for retry.
  useEffect(() => {
    if (!owner || !snapshot || !foreground || snapshot.day !== limaDate() || snapshot.status === 'fin') return;
    const s = snapshot;
    const progress = walkProgress(s);
    const mark = saved.current;
    if (mark.id !== s.id || mark.pending || progress.dayTotal <= mark.minutes || Date.now() < mark.retryAt) return;
    mark.pending = save.mutateAsync(progress.dayTotal).then(() => {
      if (live.current.owner === owner && saved.current === mark) mark.minutes = progress.dayTotal;
    }).catch(() => { mark.retryAt = Date.now() + 15_000; })
      .finally(() => { mark.pending = null; });
  }, [owner, snapshot, foreground, save.mutateAsync]);

  useEffect(() => {
    if (!owner || !snapshot || !focused || !foreground || snapshot.status !== 'fin' || snapshot.announcing || delivering.current === snapshot.id) return;
    const s = snapshot;
    if (s.day !== limaDate()) { setMessage('Esta caminata fue otro día. Vuelve para empezar una nueva.'); return; }
    delivering.current = s.id;
    let valid = true;
    let begun = false;
    const timer = setTimeout(() => {
      begun = true;
      void (async () => {
        try {
          const progress = walkProgress(s);
          await saved.current.pending;
          if (!valid || live.current.owner !== owner) { delivering.current = null; return; }
          await save.mutateAsync(progress.dayTotal);
          if (!valid || live.current.owner !== owner) { delivering.current = null; return; }
          success();
          const accepted = await live.current.onComplete(progress.result);
          if (accepted === false) throw new Error('walk-result-not-saved');
          await client.command(owner, s.id, 'discard');
        } catch {
          delivering.current = null;
          if (valid && live.current.owner === owner) setMessage('Tu avance sigue guardado aquí. Toca «Guardar avance» para intentarlo otra vez.');
        }
      })();
    }, 1500);
    return () => { valid = false; clearTimeout(timer); if (!begun && delivering.current === s.id) delivering.current = null; };
  }, [owner, snapshot?.id, snapshot?.status, snapshot?.announcing, focused, foreground, retry, save.mutateAsync]);

  const notReady = () => { if (!opening.current) void say('Está bien. Empezamos cuando tengas todo listo.'); };
  /** Solo pide el permiso de avisos (no empieza a caminar). Si Android ya no lo pregunta, abre los Ajustes de la app. */
  const allowAlerts = useCallback(async () => {
    const now = await Notifications.getPermissionsAsync();
    const asked = now.granted || !now.canAskAgain ? now : await Notifications.requestPermissionsAsync();
    if (asked.granted) {
      setNeedsAlerts(false);
      setMessage('');
      return;
    }
    await Linking.openSettings();
  }, []);
  const actions = { start, allowAlerts, notReady, pause: () => command('pause'), resume: () => command('resume'), finish: () => command('finish') };
  const actionRef = useRef(actions); actionRef.current = actions;
  const status = snapshot?.status ?? 'antes';
  const commands = useMemo(() => {
    if (status === 'antes') return [
      movementReply(['empezar', 'empezar a caminar', 'caminar', 'vamos', 'listo', 'si'], 'Empezar', () => { void actionRef.current.start(); }),
      movementReply(['no', 'aun no', 'no aun no', 'todavia no'], 'No, aún no', () => actionRef.current.notReady()),
    ];
    if (status === 'fin') return [{ phrases: ['guardar avance'], label: 'Guardar avance', run: () => { void actionRef.current.finish(); } }];
    const end = { phrases: ['termine', 'ya termine', 'terminar', 'guardar avance'], label: 'Terminar', run: () => { void actionRef.current.finish(); } };
    return status === 'pausa'
      ? [end, movementReply(['seguir', 'continuar', 'listo', 'ya'], 'Seguir', () => { void actionRef.current.resume(); })]
      : [end, {
        phrases: ['pausa', 'descansar', 'parar', 'detente', 'basta'], label: 'Pausa',
        safety: (text: string) => needsMovementPause(text) || wantsRest(text),
        run: () => { void actionRef.current.pause(); },
      }];
  }, [status]);
  useVoiceCommands(commands, focused);
  const progress = snapshot ? walkProgress(snapshot) : null;
  const todayMin = today.data?.counters['caminata-min'] ?? 0;
  return { ...actions, avatar: me.data?.avatar ?? DEFAULT_AVATAR, status: snapshot?.status ?? 'antes' as const,
    starting, loading: !ready || today.isLoading, focused, message, needsAlerts, backgroundSupported: Boolean(walkSession),
    seconds: progress?.elapsed ?? 0, lapSecs: progress?.lapSeconds ?? (todayMin % 10) * 60,
    dayTotal: progress?.dayTotal ?? todayMin, todayMin };
}
