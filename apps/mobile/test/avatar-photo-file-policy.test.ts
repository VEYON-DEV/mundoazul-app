import { describe,expect,it } from 'vitest';
import { isCacheImage,isOwnedAvatarPhoto } from '../src/lib/avatar-photo/file-policy';
const root='file:///data/user/0/pe.veyon.mundoazul/cache/',folder=root+'mundoazul-avatar-photos-v4/';
describe('photo cleanup stays within owned cache files',()=>{
  it('permits app temporary images and exact own photo names',()=>{
    expect(isCacheImage(root+'ImagePicker/camera.jpg',root)).toBe(true);
    expect(isOwnedAvatarPhoto(folder+'10000000-0000-4000-8000-000000000001.jpg',folder)).toBe(true);
  });
  it('never accepts gallery/network/documents or encoded traversal as owned temporary photos',()=>{
    for(const uri of ['content://gallery/private.jpg','https://host/photo.jpg',root+'../documents/private.jpg',root+'%2e%2e%2fdocuments/private.jpg',root+'camera.jpg?redirect=1'])expect(isCacheImage(uri,root)).toBe(false);
    expect(isOwnedAvatarPhoto(folder+'other-user-file.jpg',folder)).toBe(false);
    expect(isOwnedAvatarPhoto(folder+'nested/10000000-0000-4000-8000-000000000001.jpg',folder)).toBe(false);
  });
});
