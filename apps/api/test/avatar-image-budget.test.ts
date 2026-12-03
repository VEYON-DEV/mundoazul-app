import { describe,expect,it } from 'vitest';
import { LanguageImage,validateStep } from '../src/agent-runtime/engine/model.js';
const request=(count:number,bytes=10)=>({instructions:'Choose only catalog pieces.',messages:Array.from({length:count},()=>({role:'user' as const,content:'synthetic catalog',image:new LanguageImage('image/jpeg',new Uint8Array(bytes))})),exchanges:[],tools:[],maxOutputTokens:512});
describe('specialist image admission stays separate from the conversation limit',()=>{
  it('keeps normal conversation at two images and admits a bounded avatar catalog under the same token budget',()=>{
    expect(()=>validateStep(request(3))).toThrow();
    expect(()=>validateStep(request(26),{maxImages:32,maxImageBytes:16*1024*1024,maxContextTokens:147456,contextWindowTokens:1000000})).not.toThrow();
    expect(()=>validateStep(request(33),{maxImages:32,maxImageBytes:16*1024*1024,maxContextTokens:147456,contextWindowTokens:1000000})).toThrow();
    expect(()=>validateStep(request(26),{maxImages:32,maxContextTokens:32768,contextWindowTokens:1000000})).toThrow();
  });
  it('rejects the aggregate image budget even when every individual image fits',()=>{
    expect(()=>validateStep(request(5,4*1024*1024),{maxImages:32,maxImageBytes:16*1024*1024,maxContextTokens:147456,contextWindowTokens:1000000})).toThrow();
  });
});
