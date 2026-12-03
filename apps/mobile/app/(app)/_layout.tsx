import { Stack } from 'expo-router';
import { usePushRegistration } from '../../src/lib/push';
import { useReminderNotifications } from '../../src/lib/recordatorios';

export const unstable_settings = { anchor: '(tabs)' };

export default function AppScreens() {
  useReminderNotifications();
  usePushRegistration();
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="pasear" dangerouslySingular />
    </Stack>
  );
}
