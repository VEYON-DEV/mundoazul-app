import { ImageManipulator,SaveFormat } from 'expo-image-manipulator';
import type { AvatarPhotoAsset,PhotoKind } from './session';

export async function sweepAvatarPhotoOrphans():Promise<void>{/* Browser photo copies are ephemeral data/blob URLs. */}
export async function prepareAvatarPhoto(_kind:PhotoKind,uri:string,_temporary:boolean,signal:AbortSignal):Promise<AvatarPhotoAsset>{
  const context=ImageManipulator.manipulate(uri,{maxWidth:1024,maxHeight:1024});
  let ref:Awaited<ReturnType<typeof context.renderAsync>>|null=null;
  try{
    ref=await context.renderAsync();const output=await ref.saveAsync({format:SaveFormat.JPEG,compress:0.7,base64:true});
    if(signal.aborted){if(output.uri.startsWith('blob:'))URL.revokeObjectURL(output.uri);throw Error('Se canceló la foto.');}
    if(!output.base64||output.base64.length>4_000_000)throw Error('La foto es demasiado grande. Elige otra.');
    return {uri:output.uri,data:output.base64,mediaType:'image/jpeg'};
  }finally{ref?.release();context.release();}
}
export function removeAvatarPhoto(photo:AvatarPhotoAsset){if(photo.uri.startsWith('blob:'))URL.revokeObjectURL(photo.uri);}
export function removeAvatarPhotoSource(uri:string,temporary:boolean){if(temporary&&uri.startsWith('blob:'))URL.revokeObjectURL(uri);}
export async function encodeAvatarRender(uri:string):Promise<{data:string;mediaType:'image/png'}>{
  const prefix='data:image/png;base64,';
  if(!uri.startsWith(prefix)||uri.length-prefix.length>4_000_000)throw Error('No pude leer el dibujo del candidato.');
  return {data:uri.slice(prefix.length),mediaType:'image/png'};
}
