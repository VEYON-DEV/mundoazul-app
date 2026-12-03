import { Tabs } from 'expo-router';
import { Barra } from '../../../src/features/navegacion/barra.vista';
import { TAB_NAMES, type AppTab } from '../../../src/features/navegacion/destinos';
import { useBarraModelo } from '../../../src/features/navegacion/modelo';

export const unstable_settings = { anchor: 'hoy' };

const TAB = { hoy: 'Hoy', mundos: 'Mundos', cuaderno: 'Cuaderno', yo: 'Yo' } satisfies Record<AppTab, string>;

export default function AppTabs() {
  return (
    <Tabs
      backBehavior="history"
      screenOptions={{ headerShown: false }}
      tabBar={({ state, navigateToTab }) => (
        <TabBar activa={state.routes[state.index]?.name as AppTab} onTab={(tab) => {
          const route = state.routes.find((candidate) => candidate.name === tab);
          if (route) navigateToTab(route.key);
        }} />
      )}
    >
      {TAB_NAMES.map((tab) => <Tabs.Screen key={tab} name={tab} options={{ title: TAB[tab] }} />)}
    </Tabs>
  );
}

function TabBar({ activa, onTab }: { activa: AppTab; onTab: (tab: AppTab) => void }) {
  return <Barra {...useBarraModelo(activa, onTab)} />;
}
