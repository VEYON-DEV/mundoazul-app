import type { AccountSpot } from '../../features/account/account-model';
import type { VoiceCommand } from './commands';

const destructive = /\b(?:borr\w*|elimin\w*|cerr\w*|cierra|salir|salte|desconect\w*)\b/;
const negative = /\bno\b/;
export type AccountEntry = AccountSpot | 'personaje' | 'tienda' | 'cuaderno';

/** Estas órdenes solo abren lugares; nunca ejecutan una salida ni un borrado. */
export function accountEntryCommands(open: (spot: AccountEntry) => void, screen = ''): VoiceCommand[] {
  const shop = ['ir a la tienda', 'abrir la tienda', 'abre la tienda', 'la tienda'];
  const entries: { spot: AccountEntry; label: string; phrases: string[] }[] = [
    { spot: 'personaje', label: 'Mi personaje', phrases: ['mi personaje', 'mi avatar', 'mi miniyo', 'mi mini yo', 'cambiar mi apariencia', 'personalizar mi personaje', 'abrir el armario', 'armario'] },
    { spot: 'cuaderno', label: 'Mi cuaderno', phrases: ['abre mi cuaderno', 'abrir mi cuaderno', 'mi cuaderno', 'ver mi cuaderno'] },
    { spot: 'inicio', label: 'Mis ajustes', phrases: ['mis ajustes', 'abre ajustes', 'configuracion', 'ajustes de mi casa'] },
    { spot: 'voz', label: 'Elegir mi voz', phrases: ['mi voz', 'cambiar mi voz', 'otra voz', 'elegir voz', 'ajustar la voz'] },
    { spot: 'ritmo', label: 'Ritmo de voz', phrases: ['habla mas despacio', 'habla mas lento', 'velocidad de voz'] },
    { spot: 'hey', label: 'Llamar al personaje', phrases: ['configurar hey', 'despertar con hey'] },
    { spot: 'ayuda', label: 'Ayuda del personaje', phrases: ['ayuda del personaje', 'acompanarme en otras apps'] },
    ...(screen.startsWith('/actividad/') ? [] : [{ spot: 'tienda' as const, label: 'Tienda', phrases: shop }]),
    { spot: 'datos', label: 'Mi cuenta', phrases: ['mi cuenta', 'ver mi cuenta', 'mis datos'] },
  ];
  return entries.map(({ spot, label, phrases }) => ({
    label, phrases, accepts: (text) => spot === 'tienda' ? shop.includes(text) : !destructive.test(text) && !negative.test(text),
    run: () => open(spot),
  }));
}
