import type { IslandId } from '@mundoazul/shared';
import type { IslandBuilder } from '../kit';
import { ciudad } from './ciudad';
import { digital } from './digital';
import { autonomia, vinculos } from './dormidas';
import { conocimiento } from './letras';
import { mente } from './mente';
import { movimiento } from './movimiento';
import { tiempo } from './tiempo';
import { vida } from './vida';

/** Qué arma cada isla. */
export const BUILDERS: Record<IslandId, IslandBuilder> = { ciudad, movimiento, mente, digital, tiempo, vida, vinculos, conocimiento, autonomia };
