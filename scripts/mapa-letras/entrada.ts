// Piezas reales del mundo (Kit) para la escena del mapa del Reino de las Letras, como `window.MZ`.
import * as THREE from 'three';
import { shade } from '../../apps/mobile/src/world/blocks';
import { C, Kit, place } from '../../apps/mobile/src/world/kit';
import { stageLights, STAGE_LIGHTS } from '../../apps/mobile/src/world/stage-lighting';

(globalThis as unknown as { MZ: unknown }).MZ = { THREE, C, Kit, place, shade, stageLights, STAGE_LIGHTS };
