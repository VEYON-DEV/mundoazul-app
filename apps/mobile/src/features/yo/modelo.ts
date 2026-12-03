import { VOICE_PERSONAS } from '@mundoazul/shared';
import { router } from 'expo-router';
import { useMe } from '../../api/queries';
import { useSceneMusic } from '../../lib/music/use-scene-music';
import { useVoicePrefs } from '../../lib/voice/prefs';
import { nombreVisible } from '../account/account-name';
import { useEnergia } from '../navegacion/modelo';

export function useYoModelo() {
  const { data } = useMe();
  const prefs = useVoicePrefs();
  useSceneMusic('ciudad');
  const voz = prefs.enabled ? { activa: true, nombre: VOICE_PERSONAS[prefs.voice], velocidad: prefs.speed } : { activa: false };
  return {
    ...useEnergia(),
    nombre: data ? nombreVisible(data.profile) : 'Yo',
    voz,
    abrirRopa: () => router.push('/ropa'),
    abrirVoz: () => router.push('/voz'),
    abrirCuenta: () => router.push('/cuenta'),
  };
}
export type YoProps = ReturnType<typeof useYoModelo>;
