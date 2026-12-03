import 'reflect-metadata';
import { describe,it,expect,vi } from 'vitest';
import { AgentConversationController } from '../src/agent-runtime/http/conversation.controller.js';
import type { AgentRuntimeComponents } from '../src/agent-runtime/composition.js';
import type { AuthSession } from '../src/auth/auth.js';
const session={user:{id:'own'},session:{id:'session'}} as AuthSession;
describe('screen vision capability reflects the current conversation model',()=>{
 it.each([true,false])('advertises images only when the current model supports them: %s',async(images)=>{
  const readForTurn=vi.fn(async()=>({})),create=vi.fn(()=>({images}));
  const controller=new AgentConversationController({env:{PERSONALIZATION_ENABLED:true},runtime:{readForTurn},models:{create}} as unknown as AgentRuntimeComponents);
  expect(await controller.capabilities(session)).toEqual({screenGuidance:1,viewReceipts:1,personalization:true,therapy:1,companionStart:1,appLaunch:1,companionIntro:1,screenStatus:1,...(images?{screenVision:1}:{})});
  expect(readForTurn).toHaveBeenCalledWith({userId:'own',sessionId:'session'});
 });
 it('keeps legacy voice/control capability if model metadata is temporarily unavailable',async()=>{
  const controller=new AgentConversationController({env:{PERSONALIZATION_ENABLED:true},runtime:{readForTurn:async()=>{throw Error('offline');}}} as unknown as AgentRuntimeComponents);
  expect(await controller.capabilities(session)).toEqual({screenGuidance:1,viewReceipts:1,personalization:true,therapy:1,companionStart:1,appLaunch:1,companionIntro:1,screenStatus:1});
 });
});
