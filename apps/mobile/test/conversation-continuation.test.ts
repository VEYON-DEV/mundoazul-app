import { describe,expect,it } from 'vitest';
import { ConversationContinuation } from '../src/lib/voice/conversation-continuation';
const state={owner:'one-session',foreground:true,atHome:true,enabled:true,reader:false,micGranted:true,companion:false};
describe('short first-home conversation continuity',()=>{
  it('continues only an admitted session and retires on silence/stop or its deadline',()=>{
    let now=0;const mode=new ConversationContinuation(()=>now);
    expect(mode.next(state)).toBe(false);mode.begin(state.owner);expect(mode.next(state)).toBe(true);
    now=5*60_000;expect(mode.next(state)).toBe(false);mode.begin(state.owner);mode.stop();expect(mode.next(state)).toBe(false);
  });
  it.each([{owner:'other-session'},{foreground:false},{atHome:false},{enabled:false},{reader:true},{micGranted:false},{companion:true}])('retires when authority changes: %j',patch=>{
    const mode=new ConversationContinuation();mode.begin(state.owner);expect(mode.next({...state,...patch})).toBe(false);expect(mode.next(state)).toBe(false);
  });
});
