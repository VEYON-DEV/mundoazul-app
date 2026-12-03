import { AVATAR_ALIASES,COLOR_FIELDS,LEVEL_FIELDS,avatarConfigSchema,resolveAvatarAlias,wearAvatarPiece,type AvatarConfig,type AvatarPhotoChange } from '@mundoazul/shared';
import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';
import { applyPhotoEvidence,photoEvidenceSchema } from './photo-policy.js';

const aliases=Object.values(AVATAR_ALIASES).flatMap(items=>Object.keys(items)) as [string,...string[]];
const colors=Object.keys(COLOR_FIELDS).filter(k=>k!=='accentColor') as [string,...string[]];
const levels=Object.keys(LEVEL_FIELDS) as [string,...string[]];
export const avatarPhotoPatchSchema=z.object({
  observations:photoEvidenceSchema.describe('Rasgos visibles de la foto de cara, antes de seleccionar piezas; no infieras salud, edad ni origen.'),
  seesCane:z.boolean().describe('true solo si se distingue un bastón. No lo añadas: la persona debe elegirlo aparte.'),
  selection:z.array(z.enum(aliases).describe('Alias impreso en la hoja visual del catálogo, por ejemplo el de una prenda o peinado. Copia la etiqueta; no inventes piezas.')).max(20),
  colors:z.array(z.object({field:z.enum(colors).describe('Ranura de color que deseas ajustar; modifica solo la pieza indicada.'),value:z.string().regex(/^#[0-9A-F]{6}$/).describe('Color visible en hexadecimal, por ejemplo #405A7B. Conserva los colores no solicitados.')}).strict()).max(24),
  levels:z.array(z.object({field:z.enum(levels).describe('Rasgo visual del catálogo que ajustarás, como wrinkles (arrugas).'),value:z.number().int().min(-2).max(3).describe('Nivel de la escala del catálogo para ese rasgo; no todos permiten el mismo rango.')}).strict()).max(20),
  reason:z.string().trim().min(1).max(240).describe('Motivo breve sobre las piezas elegidas y lo visible. No describas identidad ni atributos sensibles de la persona.'),
}).strict();
const invalid=()=>new BadRequestException({code:'invalid_proposal',message:'La propuesta no corresponde al catálogo. Conserva tu personaje y prueba otra foto.'});

/** The model names public visual aliases; IDs and legal material/measure fields are resolved here. */
export function applyAvatarPhotoPatch(before:AvatarConfig,raw:unknown,round:number){
  const parsed=avatarPhotoPatchSchema.safeParse(raw);if(!parsed.success)throw invalid();
  const input=parsed.data,next={...before},assigned=new Set<string>();
  const set=(field:string,value:string|number)=>{
    if(assigned.has(field))throw invalid();assigned.add(field);
    Object.assign(next,{[field]:value});
  };
  for(const alias of input.selection){const resolved=resolveAvatarAlias(alias);if(!resolved)throw invalid();
    const dressed=wearAvatarPiece(next,resolved.field,resolved.id);set(resolved.field,resolved.id);Object.assign(next,dressed);}
  for(const color of input.colors)set(color.field,color.value);
  for(const level of input.levels){
    const spec=LEVEL_FIELDS[level.field as keyof typeof LEVEL_FIELDS];
    if(level.value<spec.min||level.value>spec.max)throw invalid();set(level.field,level.value);
  }
  const chosenHand=next.hand;
  const proposal=applyPhotoEvidence(avatarConfigSchema.parse(next),input.observations);
  // A cane remains a separate explicit choice; other visible hand accessories are ordinary visual pieces.
  if(chosenHand!=='baston')proposal.hand=chosenHand;
  else if(before.hand==='baston')proposal.hand='baston';
  else {proposal.hand=before.hand;proposal.handColor=before.handColor;}
  if(input.observations.hairLength==='no-se-distingue')proposal.hairStyle=before.hairStyle;
  if(input.observations.facialHair==='no-se-distingue')proposal.facialHair=before.facialHair;
  const changes:AvatarPhotoChange[]=[];
  for(const field of Object.keys(avatarConfigSchema.shape) as (keyof AvatarConfig)[]){
    if(field==='v'||field==='accentColor'||before[field]===proposal[field])continue;
    changes.push({field,before:before[field],after:proposal[field],reason:input.reason});
  }
  if(round>0&&changes.length>6)throw invalid();
  return {proposal,changes,seesCane:input.seesCane};
}
