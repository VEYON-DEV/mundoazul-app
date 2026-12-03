import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ files: new Map<string, string>(), failJournal: false,
  manipulate: vi.fn(), root: 'file:///private/app/cache/' }));
vi.mock('expo-crypto', () => ({ randomUUID: () => '10000000-0000-4000-8000-000000000001' }));
vi.mock('expo-file-system', () => {
  const uriOf = (parent: string | { uri: string }, child?: string) =>
    (typeof parent === 'string' ? parent : parent.uri) + (child ? '/' + child : '');
  class File {
    uri: string;
    constructor(parent: string | { uri: string }, child?: string) { this.uri = uriOf(parent, child); }
    get exists() { return state.files.has(this.uri); }
    delete() { state.files.delete(this.uri); }
    write(data: string) { if (state.failJournal) throw Error('disk full'); state.files.set(this.uri, data); }
    copy(to: File) { state.files.set(to.uri, state.files.get(this.uri) ?? ''); }
  }
  class Directory {
    uri: string;
    constructor(parent: string | { uri: string }, child?: string) { this.uri = uriOf(parent, child); }
    create() {}
    list() { return []; }
  }
  return { Directory, File, Paths: { cache: { uri: state.root.replace(/\/$/, '') } } };
});
vi.mock('expo-image-manipulator', () => ({ ImageManipulator: { manipulate: state.manipulate }, SaveFormat: { JPEG: 'jpeg' } }));

beforeEach(() => { vi.resetModules(); state.files.clear(); state.failJournal = false; state.manipulate.mockReset(); });
describe('native photo source cleanup on failed preparation', () => {
  it('removes a delivered camera cache file even when cancelled before preparation', async () => {
    const uri = state.root + 'ImagePicker/photo.jpg'; state.files.set(uri, 'private photo');
    const abort = new AbortController(); abort.abort();
    const { prepareAvatarPhoto } = await import('../src/lib/avatar-photo/photo-files');
    await expect(prepareAvatarPhoto('cara', uri, true, abort.signal)).rejects.toThrow('canceló');
    expect(state.files.has(uri)).toBe(false); expect(state.manipulate).not.toHaveBeenCalled();
  });
  it('still cleans the source when writing the private cleanup journal fails', async () => {
    const uri = state.root + 'ImagePicker/photo.jpg'; state.files.set(uri, 'private photo'); state.failJournal = true;
    const { prepareAvatarPhoto } = await import('../src/lib/avatar-photo/photo-files');
    await expect(prepareAvatarPhoto('cara', uri, true, new AbortController().signal)).rejects.toThrow('disk full');
    expect(state.files.has(uri)).toBe(false); expect(state.manipulate).not.toHaveBeenCalled();
  });
  it('cleans a source when the native manipulator fails without deleting an external original', async () => {
    const cache = state.root + 'ImagePicker/photo.jpg', original = 'file:///storage/DCIM/original.jpg';
    state.files.set(cache, 'copy'); state.files.set(original, 'original'); state.manipulate.mockImplementation(() => { throw Error('decode failed'); });
    const { prepareAvatarPhoto, removeAvatarPhotoSource } = await import('../src/lib/avatar-photo/photo-files');
    await expect(prepareAvatarPhoto('cara', cache, true, new AbortController().signal)).rejects.toThrow('decode failed');
    await removeAvatarPhotoSource(original, true);
    expect(state.files.has(cache)).toBe(false); expect(state.files.get(original)).toBe('original');
  });
});
