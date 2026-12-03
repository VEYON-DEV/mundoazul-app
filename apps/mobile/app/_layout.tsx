import {
  AtkinsonHyperlegibleNext_400Regular,
  AtkinsonHyperlegibleNext_700Bold,
  AtkinsonHyperlegibleNext_800ExtraBold,
} from '@expo-google-fonts/atkinson-hyperlegible-next';
import { Fraunces_600SemiBold } from '@expo-google-fonts/fraunces';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { LogBox } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ApiError } from '../src/api/http';
import { StartupSplash } from '../src/features/brand/StartupSplash';
import { VoiceProvider } from '../src/lib/voice';
import { useAppStartup } from '../src/lib/startup/use-app-startup';
import { colors } from '../src/theme';

// El splash nativo se retira cuando la presentación ya está en pantalla (useAppStartup.onShown).
SplashScreen.preventAutoHideAsync().catch(() => {});
// Avisos internos de react-three-fiber (THREE.Clock) y de three en Android (WEBGL_lose_context): no afectan a la app.
LogBox.ignoreLogs(['THREE.Clock', 'WEBGL_lose_context']);

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    AtkinsonHyperlegibleNext_400Regular,
    AtkinsonHyperlegibleNext_700Bold,
    AtkinsonHyperlegibleNext_800ExtraBold,
    Fraunces_600SemiBold,
  });
  // Las fuentes cargan durante la presentación; si fallan, la app sigue con las del sistema.
  const startup = useAppStartup({ fontsReady: fontsLoaded || Boolean(fontError) });
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: (count, error) => !(error instanceof ApiError && error.status < 500) && count < 2,
            staleTime: 30_000,
          },
        },
      }),
  );

  return (
    <SafeAreaProvider>
      {startup.visible ? (
        <StartupSplash
          frame={startup.frame}
          reducedMotion={startup.reducedMotion}
          onShown={startup.onShown}
          onSkip={startup.skip}
        />
      ) : (
        // Voz, música y pantallas se montan recién al terminar la presentación.
        <QueryClientProvider client={queryClient}>
          <VoiceProvider>
            <StatusBar style="dark" />
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.paper2 }, animation: 'slide_from_right' }}>
              <Stack.Screen name="index" options={{ animation: 'fade' }} />
              <Stack.Screen name="(app)" options={{ animation: 'fade' }} />
              <Stack.Screen name="actividad/[id]" options={{ animation: 'slide_from_bottom' }} />
            </Stack>
          </VoiceProvider>
        </QueryClientProvider>
      )}
    </SafeAreaProvider>
  );
}
