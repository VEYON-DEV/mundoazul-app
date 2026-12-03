import type { IslandId } from '@mundoazul/shared';
import { autonomia } from './autonomia';
import { ciudad } from './ciudad';
import { conocimiento } from './conocimiento';
import type { PlanetDesign } from './design';
import { digital } from './digital';
import { mente } from './mente';
import { movimiento } from './movimiento';
import { tiempo } from './tiempo';
import { vida } from './vida';
import { vinculos } from './vinculos';

/** El planeta de cada isla: su propia tierra, sus monumentos y su anillo. */
export const PLANETS: Record<IslandId, PlanetDesign> = { ciudad, movimiento, mente, digital, tiempo, vida, vinculos, conocimiento, autonomia };
