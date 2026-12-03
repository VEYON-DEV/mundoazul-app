import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { DEFAULT_AVATAR,AVATAR_CATALOG_VERSION,AVATAR_FRAMING_VERSION,AVATAR_RENDERER_VERSION,avatarConfigSchema,catalogSheets } from '@mundoazul/shared';
import { z } from 'zod';
import { imageSize } from 'image-size';

const manifestSchema=z.object({
  catalogVersion:z.literal(AVATAR_CATALOG_VERSION),rendererVersion:z.literal(AVATAR_RENDERER_VERSION),framingVersion:z.literal(AVATAR_FRAMING_VERSION),
  baseConfig:avatarConfigSchema,
  sheets:z.array(z.object({id:z.string(),field:z.string(),view:z.string(),cols:z.literal(4),
    cells:z.array(z.object({alias:z.string(),field:z.string(),id:z.string()})).min(1).max(12),
    file:z.string().regex(/^[a-z0-9-]+\.jpg$/),sha256:z.string().regex(/^[a-f0-9]{64}$/),
    width:z.number().int().min(100).max(1536),height:z.number().int().min(100).max(1536)})).min(1).max(26),
});
export interface VisualCatalogSheet {id:string;label:string;bytes:Uint8Array}
/** Only checked-in synthetic renders are cached. User photos and candidate renders never use this loader. */
export class AvatarVisualCatalog {
  private cached:Promise<readonly VisualCatalogSheet[]>|null=null;
  constructor(private readonly folder=new URL('../../assets/avatar-catalog/'+AVATAR_CATALOG_VERSION+'/',import.meta.url)){}
  load(){
    this.cached??=this.read().catch(error=>{this.cached=null;throw error;});return this.cached;
  }
  private async read():Promise<readonly VisualCatalogSheet[]>{
    const manifest=manifestSchema.parse(JSON.parse(await readFile(new URL('manifest.json',this.folder),'utf8')));
    if(JSON.stringify(manifest.baseConfig)!==JSON.stringify(avatarConfigSchema.parse(DEFAULT_AVATAR)))throw Error('avatar_catalog_base');
    const expected=catalogSheets();if(manifest.sheets.length!==expected.length)throw Error('avatar_catalog_coverage');
    const result:VisualCatalogSheet[]=[];let total=0;
    for(const sheet of expected){
      const actual=manifest.sheets.find(s=>s.id===sheet.id);
      if(!actual||actual.field!==sheet.field||actual.view!==sheet.view||actual.cells.length!==sheet.cells.length
        ||sheet.cells.some((cell,i)=>actual.cells[i]?.alias!==cell.alias||actual.cells[i]?.field!==cell.field||actual.cells[i]?.id!==cell.id))throw Error('avatar_catalog_alias');
      const bytes=await readFile(new URL(actual.file,this.folder));total+=bytes.length;
      if(bytes.length>4*1024*1024||total>10*1024*1024||createHash('sha256').update(bytes).digest('hex')!==actual.sha256)throw Error('avatar_catalog_digest');
      const dimensions=imageSize(bytes);
      if(dimensions.type!=='jpg'||dimensions.width!==actual.width||dimensions.height!==actual.height)throw Error('avatar_catalog_dimensions');
      result.push({id:sheet.id,label:`Catálogo ${sheet.field}. Alias de izquierda a derecha y de arriba abajo: ${sheet.cells.map(c=>c.alias).join(', ')}.`,bytes});
    }
    return result;
  }
}
