import { DEFAULT_AVATAR } from '@mundoazul/shared';
import { describe, expect, it } from 'vitest';
import { prepareHeadAppearance } from '../src/features/companion3d/head-appearance';

describe('shared head geometry preparation', () => {
  it('reuses one immutable appearance for the same avatar in-app and in the overlay', () => {
    const avatar = { ...DEFAULT_AVATAR };
    const appearance = prepareHeadAppearance(avatar);
    expect(prepareHeadAppearance(avatar)).toBe(appearance);
    expect(Object.isFrozen(appearance)).toBe(true);
    expect(appearance.revision).toMatch(/^[a-f0-9]{8}-[a-f0-9]+$/);
    expect(atob(appearance.base64).slice(0, 4)).toBe('MZH3');
  });
  it('a revised avatar object gets its own geometry without modifying the previous one', () => {
    const original = prepareHeadAppearance({ ...DEFAULT_AVATAR });
    const changed = prepareHeadAppearance({ ...DEFAULT_AVATAR, skin: '#000000' });
    expect(changed.base64).not.toBe(original.base64);
    expect(original).toEqual(prepareHeadAppearance({ ...DEFAULT_AVATAR }));
  });
});
