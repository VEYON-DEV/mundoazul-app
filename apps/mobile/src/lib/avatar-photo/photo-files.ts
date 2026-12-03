import { Directory,File,Paths } from 'expo-file-system';
import { ImageManipulator,SaveFormat } from 'expo-image-manipulator';
import { randomUUID } from 'expo-crypto';
import type { AvatarPhotoAsset,PhotoKind } from './session';
import { isCacheImage,isOwnedAvatarPhoto } from './file-policy';

const folder=()=>new Directory(Paths.cache,'mundoazul-avatar-photos-v4');
type PhotoContext=ReturnType<typeof ImageManipulator.manipulate>;
let startup:Promise<void>|null=null;
function deleteTemporary(uri:string){if(isCacheImage(uri,Paths.cache.uri)){const file=new File(uri);if(file.exists)file.delete();}}
/** One startup snapshot of our directory; never scans or deletes unrelated app caches. */
export function sweepAvatarPhotoOrphans():Promise<void>{
  startup??=(async()=>{
    const dir=folder();dir.create({intermediates:true,idempotent:true});const previous=dir.list();
    for(const entry of previous){
      if(!(entry instanceof File))continue;
      if(/^[a-f0-9-]{36}\.json$/.test(entry.name)){
        const data=await entry.json().catch(()=>null) as {temporaryUris?:unknown}|null;
        if(Array.isArray(data?.temporaryUris))for(const uri of data.temporaryUris.slice(0,4))if(typeof uri==='string')deleteTemporary(uri);
        if(entry.exists)entry.delete();
      }else if(isOwnedAvatarPhoto(entry.uri,dir.uri)&&entry.exists)entry.delete();
    }
  })().catch(error=>{startup=null;throw error;});return startup;
}
export async function prepareAvatarPhoto(_kind:PhotoKind,uri:string,temporary:boolean,signal:AbortSignal):Promise<AvatarPhotoAsset>{
  const dir=folder(),id=randomUUID(),journal=new File(dir,id+'.json'),destination=new File(dir,id+'.jpg');
  const temporaryUris=temporary&&isCacheImage(uri,Paths.cache.uri)?[uri]:[];
  let context:PhotoContext|null=null;
  let ref:Awaited<ReturnType<PhotoContext['renderAsync']>>|null=null;
  let completed=false;
  try{
    await sweepAvatarPhotoOrphans();if(signal.aborted)throw Error('Se canceló la foto.');
    await journal.write(JSON.stringify({temporaryUris}));
    context=ImageManipulator.manipulate(uri,{maxWidth:1024,maxHeight:1024});
    ref=await context.renderAsync();
    const output=await ref.saveAsync({format:SaveFormat.JPEG,compress:0.7,base64:true});
    if(output.uri!==uri&&isCacheImage(output.uri,Paths.cache.uri)){temporaryUris.push(output.uri);await journal.write(JSON.stringify({temporaryUris}));}
    if(signal.aborted)throw Error('Se canceló la foto.');
    if(!output.base64||output.base64.length>4_000_000)throw Error('La foto es demasiado grande. Elige otra.');
    await new File(output.uri).copy(destination);
    if(signal.aborted)throw Error('Se canceló la foto.');
    completed=true;return {uri:destination.uri,data:output.base64,mediaType:'image/jpeg'};
  }finally{
    try{ref?.release();}catch{/* Native resources also release with their owner. */}
    try{context?.release();}catch{/* Continue file cleanup even after a lost native context. */}
    let cleanupFailed=false;
    try{if(!completed&&destination.exists)destination.delete();}catch{cleanupFailed=true;}
    for(const temporaryUri of temporaryUris)try{deleteTemporary(temporaryUri);}catch{cleanupFailed=true;}
    // A surviving journal lets the next startup retry only our unfinished temporary cleanup.
    if(!cleanupFailed&&journal.exists)try{journal.delete();}catch{/* Retain the cleanup receipt. */}
  }
}
/** Only a URI delivered by this picker/camera and proven to be in our app cache. */
export async function removeAvatarPhotoSource(uri:string,temporary:boolean){
  if(!temporary||!isCacheImage(uri,Paths.cache.uri))return;
  try{deleteTemporary(uri);}catch{
    const dir=folder();dir.create({intermediates:true,idempotent:true});
    await new File(dir,randomUUID()+'.json').write(JSON.stringify({temporaryUris:[uri]}));
  }
}
export function removeAvatarPhoto(photo:AvatarPhotoAsset){
  if(isOwnedAvatarPhoto(photo.uri,folder().uri)){const file=new File(photo.uri);if(file.exists)file.delete();}
}
export async function encodeAvatarRender(uri:string):Promise<{data:string;mediaType:'image/png'}>{
  if(!isCacheImage(uri,Paths.cache.uri)||!uri.toLowerCase().endsWith('.png'))throw Error('No pude leer el dibujo del candidato.');
  const data=await new File(uri).base64();if(data.length>4_000_000)throw Error('El dibujo del candidato es demasiado grande.');
  return {data,mediaType:'image/png'};
}
