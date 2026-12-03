import { z } from 'zod';
import { avatarConfigSchema,type AvatarConfig } from './avatar-schema.js';
import { AVATAR_CATALOG_VERSION } from './avatar-aliases.js';

export const AVATAR_RENDERER_VERSION='person-v4-1' as const;
export const AVATAR_FRAMING_VERSION='avatar-sample-v2' as const;
const image=z.object({data:z.string().min(100).max(4_000_000),mediaType:z.enum(['image/jpeg','image/png','image/webp'])}).strict();
export const avatarPhotoRoundSchema=z.object({
  operationId:z.uuid(),startedAt:z.iso.datetime(),round:z.number().int().min(0).max(2),baseRevision:z.number().int().min(0).max(2_000_000_000),
  catalogVersion:z.literal(AVATAR_CATALOG_VERSION),rendererVersion:z.literal(AVATAR_RENDERER_VERSION),framingVersion:z.literal(AVATAR_FRAMING_VERSION),
  baseConfig:avatarConfigSchema,images:z.array(image.extend({kind:z.enum(['cara','cuerpo'])})).min(1).max(2),
  candidate:z.object({config:avatarConfigSchema,renders:z.array(image.extend({view:z.enum(['busto','figura'])})).length(2)}).strict().optional(),
}).strict().superRefine((value,context)=>{
  if(value.images.filter(i=>i.kind==='cara').length!==1||value.images.filter(i=>i.kind==='cuerpo').length>1)context.addIssue({code:'custom',message:'A single face photo is required.'});
  if(value.round>0&&!value.candidate||value.round===0&&value.candidate)context.addIssue({code:'custom',message:'A refinement requires the exact preceding candidate.'});
  if(value.candidate&&new Set(value.candidate.renders.map(r=>r.view)).size!==2)context.addIssue({code:'custom',message:'Both real candidate views are required.'});
  if([...value.images,...value.candidate?.renders??[]].reduce((sum,image)=>sum+image.data.length,0)>7_000_000)context.addIssue({code:'custom',message:'Combined photo payload is too large.'});
});
export type AvatarPhotoRound=z.infer<typeof avatarPhotoRoundSchema>;
export interface AvatarPhotoChange {field:Exclude<keyof AvatarConfig,'v'|'accentColor'>;before:string|number;after:string|number;reason:string}
export interface AvatarPhotoResult {
  proposalId?:string;
  operationId:string;round:number;baseRevision:number;catalogVersion:typeof AVATAR_CATALOG_VERSION;
  proposal:AvatarConfig;changes:AvatarPhotoChange[];seesCane:boolean;canRefine:boolean;
}
export const avatarPhotoResultSchema=z.object({
  proposalId:z.uuid().optional(),
  operationId:z.uuid(),round:z.number().int().min(0).max(2),baseRevision:z.number().int().nonnegative(),
  catalogVersion:z.literal(AVATAR_CATALOG_VERSION),proposal:avatarConfigSchema,
  changes:z.array(z.object({field:avatarConfigSchema.omit({v:true,accentColor:true}).keyof(),before:z.union([z.string(),z.number()]),
    after:z.union([z.string(),z.number()]),reason:z.string().max(240)}).strict()).max(60),seesCane:z.boolean(),canRefine:z.boolean(),
}).strict().superRefine((value,context)=>{
  if(value.canRefine!==(value.round<2)||value.round>0&&value.changes.length>6)context.addIssue({code:'custom',message:'Invalid refinement receipt.'});
});
export const avatarProposalDraftSchema=z.object({id:z.uuid(),config:avatarConfigSchema,baseRevision:z.number().int().nonnegative(),
  createdAt:z.iso.datetime(),expiresAt:z.iso.datetime(),outdated:z.boolean(),photosAvailable:z.literal(false)}).strict();
export type AvatarProposalDraft=z.infer<typeof avatarProposalDraftSchema>;
