import { imageSize } from 'image-size';
import type { ScreenObservation,ScreenRect } from '@mundoazul/shared';
import { LanguageImage,StepFailure,type AgentMessage } from './model.js';

/** Image bytes exist only in the live model request; LanguageImage omits them from JSON. */
export function screenImage(observation:ScreenObservation):LanguageImage|null {
  const image=observation.image;if(!image)return null;
  try {
    if(image.data.length>800_000||image.data.length%4)throw Error('base64');
    const bytes=Buffer.from(image.data,'base64');
    if(bytes.length>600_000||bytes.toString('base64')!==image.data||bytes[0]!==255||bytes[1]!==216||bytes[2]!==255)throw Error('image');
    const size=imageSize(bytes);
    if(size.width!==image.width||size.height!==image.height||size.width*size.height>3_000_000)throw Error('dimensions');
    const g=observation.geometry;
    if(Math.abs(image.width*g.heightPx-image.height*g.widthPx)>Math.max(g.widthPx,g.heightPx))throw Error('aspect');
    return new LanguageImage('image/jpeg',bytes);
  } catch {throw new StepFailure('invalid_response');}
}
export function screenMessages(messages:readonly AgentMessage[],image:LanguageImage|null):readonly AgentMessage[]{
  if(!image)return messages;
  let last=-1;for(let i=messages.length-1;i>=0;i--)if(messages[i]!.role==='user'){last=i;break;}
  if(last<0)throw new StepFailure('invalid_response');
  return messages.map((message,index)=>index===last?{...message,image}:message);
}
/** Public tool coordinates are pixels in the actual image, independent of display density. */
export function screenPixelRect(observation:ScreenObservation,x:number,y:number):ScreenRect|null{
  const image=observation.image;if(!image||!Number.isSafeInteger(x)||!Number.isSafeInteger(y)||x<0||y<0||x>=image.width||y>=image.height)return null;
  const g=observation.geometry,cx=Math.round(x*g.widthPx/image.width),cy=Math.round(y*g.heightPx/image.height);
  const half=Math.max(12,Math.round(g.densityDpi/160*16));
  return {left:Math.max(0,cx-half),top:Math.max(0,cy-half),right:Math.min(g.widthPx,cx+half),bottom:Math.min(g.heightPx,cy+half)};
}
