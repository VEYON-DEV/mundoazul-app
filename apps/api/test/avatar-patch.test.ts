import { AVATAR_ALIASES,DEFAULT_AVATAR } from '@mundoazul/shared';
import { describe,expect,it } from 'vitest';
import { applyAvatarPhotoPatch } from '../src/avatar-ai/photo-patch.js';
const evidence={personVisible:true,hairLength:'corto' as const,facialHair:'ninguno' as const,glassesVisible:false};
const patch={observations:evidence,seesCane:false,selection:['PE-01','BA-01','LE-01'],colors:[{field:'hatColor',value:'#123456'}],levels:[],reason:'Ajusté las piezas que se distinguen en la foto.'};
describe('visual aliases become a small validated proposal, never a clinical inference or save',()=>{
  it('resolves catalog aliases and changes only the selected color slot',()=>{
    const proposal=applyAvatarPhotoPatch(DEFAULT_AVATAR,patch,0);
    expect(proposal.proposal).toMatchObject({v:4,hairStyle:'corto',hatColor:'#123456',neckColor:DEFAULT_AVATAR.neckColor});
    expect(proposal.changes.some(c=>c.field==='hatColor')).toBe(true);
  });
  it('rejects unknown aliases, duplicate fields, invalid levels and a refinement beyond six fields',()=>{
    expect(()=>applyAvatarPhotoPatch(DEFAULT_AVATAR,{...patch,selection:['PE-999']},0)).toThrow();
    expect(()=>applyAvatarPhotoPatch(DEFAULT_AVATAR,{...patch,selection:['PE-01','PE-02']},0)).toThrow();
    expect(()=>applyAvatarPhotoPatch(DEFAULT_AVATAR,{...patch,levels:[{field:'wrinkles',value:-1}]},0)).toThrow();
    expect(()=>applyAvatarPhotoPatch(DEFAULT_AVATAR,{...patch,levels:[{field:'faceWidth',value:2},{field:'faceLength',value:2},{field:'eyeSize',value:2},{field:'eyeHeight',value:2},{field:'earSize',value:2},{field:'belly',value:2},{field:'height',value:2}]},1)).toThrow();
  });
  it('uses natural piece materials, preserves a manual dye and lets an explicit color patch win',()=>{
    const ears=Object.entries(AVATAR_ALIASES.ears).find(([,id])=>id==='perla')![0];
    const change={...patch,selection:[ears],colors:[]};
    expect(applyAvatarPhotoPatch(DEFAULT_AVATAR,change,0).proposal.earsColor).toBe('#FAFAF7');
    expect(applyAvatarPhotoPatch({...DEFAULT_AVATAR,ears:'oro',earsColor:'#123456'},change,0).proposal.earsColor).toBe('#123456');
    expect(applyAvatarPhotoPatch(DEFAULT_AVATAR,{...change,colors:[{field:'earsColor',value:'#223344'}]},0).proposal.earsColor).toBe('#223344');
  });
  it('preserves uncertain prior features and does not add a cane or its material without the explicit choice',()=>{
    const cane=Object.entries(AVATAR_ALIASES.hand).find(([,id])=>id==='baston')![0];
    const change={...patch,selection:[cane],colors:[],observations:{...evidence,hairLength:'no-se-distingue',facialHair:'no-se-distingue'}};
    const before={...DEFAULT_AVATAR,hairStyle:'melena-larga' as const,facialHair:'barba-completa' as const};
    expect(applyAvatarPhotoPatch(before,change,0).proposal).toMatchObject({hairStyle:'melena-larga',facialHair:'barba-completa',hand:'ninguno',handColor:before.handColor});
    expect(applyAvatarPhotoPatch({...before,hand:'baston'},change,0).proposal.hand).toBe('baston');
  });
});
