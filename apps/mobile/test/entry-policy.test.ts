import { DEFAULT_AVATAR } from '@mundoazul/shared';
import { describe, expect, it } from 'vitest';
import { entryDestination, type EntryProfile } from '../src/lib/entry-policy';

const ready = (assessed = false): EntryProfile & { assessed: boolean } => ({
  avatar: DEFAULT_AVATAR,
  profile: { nickname: 'Rosa' },
  consents: { datos: { accepted: true, outdated: false } },
  assessed,
});

describe('entry into the home', () => {
  it('admits a new person without answering an assessment', () => {
    expect(entryDestination(ready(false))).toBe('/hoy');
  });

  it('also opens the home for a person with past assessment answers', () => {
    expect(entryDestination(ready(true))).toBe('/hoy');
  });

  it('preserves the existing avatar and name setup', () => {
    expect(entryDestination({ ...ready(), avatar: null })).toBe('/avatar');
    expect(entryDestination({ ...ready(), profile: { nickname: null } })).toBe('/nombre');
  });

  it.each([null, { accepted: false, outdated: false }, { accepted: true, outdated: true }])(
    'keeps the data-consent requirement with %j',
    (datos) => {
      expect(entryDestination({ ...ready(), consents: { datos } })).toBe('/permisos');
    },
  );
});
