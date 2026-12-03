import type { IslandId } from '@mundoazul/shared';
import type { MusicTrackId } from './music-choice';
const LICENSE = 'https://creativecommons.org/licenses/by/4.0/';
const scott = (title: string, slug: string, source: number) => ({
  title, artist: 'Scott Buckley', source, credit: `${title} · Scott Buckley · CC BY 4.0`,
  creditURL: `https://www.scottbuckley.com.au/library/${slug}/`, licenseURL: LICENSE,
});
export const MUSIC_TRACKS = {
  wanderlust: scott('Wanderlust', 'wanderlust', require('../../../assets/audio/scenes/wanderlust.m4a')),
  carefree: {
    title: 'Carefree', artist: 'Kevin MacLeod', source: require('../../../assets/audio/scenes/carefree.m4a') as number,
    credit: 'Carefree · Kevin MacLeod (incompetech.com) · CC BY 4.0',
    creditURL: 'https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1400037', licenseURL: LICENSE,
  },
  childhood: scott('Childhood', 'childhood', require('../../../assets/audio/scenes/childhood.m4a')),
  'electric-dreams': scott('Electric Dreams', 'electric-dreams', require('../../../assets/audio/scenes/electric-dreams.m4a')),
  snowfall: scott('Snowfall', 'snowfall', require('../../../assets/audio/scenes/snowfall.m4a')),
  'a-kind-of-hope': scott('A Kind Of Hope', 'a-kind-of-hope', require('../../../assets/audio/scenes/a-kind-of-hope.m4a')),
} as const satisfies Record<MusicTrackId, ReturnType<typeof scott>>;
export type MusicScene = 'selector' | IslandId;
export const SCENE_TRACK: Record<MusicScene, keyof typeof MUSIC_TRACKS> = {
  selector: 'wanderlust', ciudad: 'a-kind-of-hope', movimiento: 'carefree', mente: 'childhood',
  digital: 'electric-dreams', tiempo: 'snowfall', vida: 'a-kind-of-hope',
  vinculos: 'a-kind-of-hope', conocimiento: 'childhood', autonomia: 'wanderlust',
};
