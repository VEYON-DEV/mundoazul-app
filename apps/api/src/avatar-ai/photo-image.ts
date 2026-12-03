import { BadRequestException } from '@nestjs/common';
import { imageSize } from 'image-size';
import { LanguageImage } from '../agent-runtime/engine/model.js';
interface ImageInput {data:string;mediaType:'image/jpeg'|'image/png'|'image/webp'}
/** Header/size admission only. It neither decodes pixels nor claims that the image shows a person. */
export function avatarImage(input:ImageInput):LanguageImage{
  try{
    if(input.data.length>4_000_000||input.data.length%4||!/^[A-Za-z0-9+/]+={0,2}$/.test(input.data))throw Error('base64');
    const bytes=Buffer.from(input.data,'base64');
    const valid=input.mediaType==='image/jpeg'?bytes[0]===255&&bytes[1]===216&&bytes[2]===255:
      input.mediaType==='image/png'?bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):
        bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP';
    if(!valid)throw Error('type');
    const size=imageSize(bytes);
    if(!Number.isSafeInteger(size.width)||!Number.isSafeInteger(size.height)||size.width<64||size.height<64||size.width>2048||size.height>2048)throw Error('dimensions');
    return new LanguageImage(input.mediaType,bytes);
  }catch{throw new BadRequestException({code:'invalid_image',message:'No pude leer esa imagen. Elige otra foto de hasta 2048 píxeles por lado.'});}
}
