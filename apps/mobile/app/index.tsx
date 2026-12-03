import { useQueryClient } from '@tanstack/react-query';
import { Redirect } from 'expo-router';
import { Text } from 'react-native';
import { authClient } from '../src/api/auth-client';
import { ApiError } from '../src/api/http';
import { useMe, useSession } from '../src/api/queries';
import { BRAND_MOTION } from '../src/features/brand/brand-art';
import { StartupSplash } from '../src/features/brand/StartupSplash';
import { entryDestination } from '../src/lib/entry-policy';
import { type } from '../src/theme';
import { BigButton, Screen } from '../src/ui/kit';

// Fotograma fijo mientras carga la sesión: no hay splash nativo que ocultar ni presentación que omitir.
const noop = () => {};

/** Puerta de entrada: decide a qué pantalla va la persona según su sesión y lo que le falta. */
export default function Gate() {
  const session = useSession();
  const hasSession = Boolean(session.data);
  const me = useMe(hasSession);
  const qc = useQueryClient();

  if (session.isPending || (hasSession && me.isPending)) {
    return <StartupSplash frame={BRAND_MOTION.lastFrame} reducedMotion onShown={noop} onSkip={noop} />;
  }

  if (!hasSession) return <Redirect href="/bienvenida" />;

  if (me.isError || !me.data) {
    if (me.error instanceof ApiError && me.error.status === 401) {
      void authClient.signOut().finally(() => qc.clear());
      return <Redirect href="/bienvenida" />;
    }
    return (
      <Screen>
        <Text style={type.title}>No pudimos conectarnos</Text>
        <Text style={type.body}>Revisa que tengas internet y prueba otra vez.</Text>
        <BigButton label="Probar otra vez" onPress={() => void me.refetch()} />
      </Screen>
    );
  }

  return <Redirect href={entryDestination(me.data)} />;
}
