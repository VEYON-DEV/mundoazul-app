import { describe,expect,it } from 'vitest';
import { avatarImage } from '../src/avatar-ai/photo-image.js';
function header(width=100,height=100){const b=Buffer.alloc(100);Buffer.from([137,80,78,71,13,10,26,10]).copy(b);b.write('IHDR',12);b.writeUInt32BE(width,16);b.writeUInt32BE(height,20);return b.toString('base64');}
describe('avatar image header admission without decoding or logging pixels',()=>{
  it('admits declared supported image dimensions and omits all bytes from JSON',()=>{
    const image=avatarImage({data:header(),mediaType:'image/png'});expect(image.data().length).toBe(100);expect(JSON.stringify(image)).toBe('{"mimeType":"image/png","omitted":true}');
  });
  it('rejects unsupported/mismatched signatures, oversized dimensions and malformed base64',()=>{
    expect(()=>avatarImage({data:header(),mediaType:'image/jpeg'})).toThrow();
    expect(()=>avatarImage({data:header(100000,100000),mediaType:'image/png'})).toThrow();
    expect(()=>avatarImage({data:'invalid image',mediaType:'image/png'})).toThrow();
  });
});
