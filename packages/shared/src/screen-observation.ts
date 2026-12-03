import { z } from 'zod';

export const screenRectSchema=z.object({left:z.number().int().min(0).max(12000),top:z.number().int().min(0).max(12000),
  right:z.number().int().min(1).max(12000),bottom:z.number().int().min(1).max(12000)}).strict().refine(r=>r.right>r.left&&r.bottom>r.top);
export type ScreenRect=z.infer<typeof screenRectSchema>;
export const rectInside=(rect:ScreenRect,bounds:ScreenRect)=>rect.left>=bounds.left&&rect.top>=bounds.top&&rect.right<=bounds.right&&rect.bottom<=bounds.bottom;
export const screenImageSchema=z.object({mediaType:z.literal('image/jpeg'),data:z.string().min(4).max(800_000).regex(/^[A-Za-z0-9+/]+={0,2}$/),
  width:z.number().int().min(64).max(2400),height:z.number().int().min(64).max(2400)}).strict();
const label=z.string().trim().min(1).max(100).refine(v=>!/[\p{Cc}\p{Cf}]/u.test(v));
export const observedNodeSchema=z.object({alias:z.string().regex(/^elemento-[1-9][0-9]{0,2}$/),label,
  role:z.string().regex(/^[a-zA-Z0-9_.$]{1,60}$/),bounds:screenRectSchema,clickable:z.boolean(),editable:z.boolean()}).strict();
export const screenObservationSchema=z.object({id:z.uuid(),revision:z.number().int().min(0).max(2_000_000_000),
  packageName:z.string().regex(/^[a-zA-Z0-9_]+(?:\.[a-zA-Z0-9_]+)+$/).max(160),appName:z.string().trim().min(1).max(80).refine(v=>!/[\p{Cc}\p{Cf}]/u.test(v)).optional(),windowId:z.number().int().nonnegative(),displayId:z.literal(0),
  window:screenRectSchema,geometry:z.object({widthPx:z.number().int().min(1).max(12000),heightPx:z.number().int().min(1).max(12000),
    rotation:z.number().int().min(0).max(3),densityDpi:z.number().int().min(1).max(2000),bars:z.array(screenRectSchema).max(8),
    keyboard:screenRectSchema.nullable(),cutout:z.array(screenRectSchema).max(8)}).strict(),
  image:screenImageSchema.optional(),capturedAt:z.iso.datetime(),validForMs:z.number().int().min(1).max(30000),nodes:z.array(observedNodeSchema).min(0).max(100),
}).strict().superRefine((value,ctx)=>{
  const screen={left:0,top:0,right:value.geometry.widthPx,bottom:value.geometry.heightPx};
  if(!value.image&&value.validForMs>15000)ctx.addIssue({code:'custom',message:'Invalid control lease'});
  if(!value.image&&!value.nodes.length)ctx.addIssue({code:'custom',message:'Missing screen evidence'});
  if(value.image&&value.nodes.length)ctx.addIssue({code:'custom',message:'Use one screen source'});
  if(value.image&&(value.window.left!==0||value.window.top!==0||value.window.right!==screen.right||value.window.bottom!==screen.bottom))ctx.addIssue({code:'custom',message:'Screen image must match the full display'});
  if(!rectInside(value.window,screen)||value.nodes.some(n=>!rectInside(n.bounds,value.window))
    ||[...value.geometry.bars,...value.geometry.cutout,...(value.geometry.keyboard?[value.geometry.keyboard]:[])].some(r=>!rectInside(r,screen))
    ||new Set(value.nodes.map(n=>n.alias)).size!==value.nodes.length)ctx.addIssue({code:'custom',message:'Invalid screen geometry'});
  if(value.nodes.some(n=>n.editable&&n.label!=='Campo para escribir'))ctx.addIssue({code:'custom',message:'Editable content must be redacted'});
});
export type ScreenObservation=z.infer<typeof screenObservationSchema>;
export const screenHintSchema=z.object({type:z.literal('screen_hint'),id:z.uuid(),observationId:z.uuid(),revision:z.number().int().min(0).max(2_000_000_000),
  packageName:screenObservationSchema.shape.packageName,windowId:z.number().int().nonnegative(),rect:screenRectSchema,
  alias:z.string().regex(/^elemento-[1-9][0-9]{0,2}$/).optional()}).strict();
export type ScreenHint=z.infer<typeof screenHintSchema>;
export const screenHintReceiptSchema=z.object({observationId:z.uuid(),revision:z.number().int().min(0).max(2_000_000_000),accepted:z.boolean()}).strict();
