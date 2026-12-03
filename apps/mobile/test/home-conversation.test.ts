import { describe,expect,it,vi } from 'vitest';
import { ConversationContinuation } from '../src/lib/voice/conversation-continuation';
import { HomeConversationVoice,type HomeVoiceState } from '../src/lib/voice/home-conversation';

function deferred<T>(){let resolve!:(value:T)=>void;const promise=new Promise<T>(done=>{resolve=done;});return {promise,resolve};}
function fixture(){
  let now=0;
  const input={micPermission:'granted',cancel:vi.fn(),listen:vi.fn()};
  const state:HomeVoiceState={owner:'owner',pathname:'/hoy',appActive:true,enabled:true,reader:false,companionActive:false,interacting:false,input};
  const ports={current:()=>state,prepare:vi.fn(()=>1),owns:vi.fn(()=>true),speak:vi.fn(async()=>true)};
  const continuation=new ConversationContinuation(()=>now),voice=new HomeConversationVoice(ports,continuation);
  return {state,input,ports,continuation,voice,advance:(ms:number)=>{now+=ms;}};
}
describe('actual home greeting and reply orchestration',()=>{
  it.each([{owner:null},{appActive:false},{pathname:'/yo'},{enabled:false},{reader:true},{companionActive:true},{interacting:true}])('rejects an ineligible greeting before audio or capture: %j',async patch=>{
    const f=fixture();Object.assign(f.state,patch);const receipt=vi.fn(async()=>true);
    expect(await f.voice.greet('Hola',receipt)).toBe(false);
    expect(f.ports.speak).not.toHaveBeenCalled();expect(receipt).not.toHaveBeenCalled();expect(f.input.listen).not.toHaveBeenCalled();
  });
  it('waits for complete playback and the confirmed receipt before beginning automatic capture',async()=>{
    const f=fixture(),audio=deferred<boolean>(),ack=deferred<boolean>(),order:string[]=[];
    f.ports.speak.mockImplementation(()=>{order.push('audio');return audio.promise;});
    vi.spyOn(f.continuation,'begin').mockImplementation(owner=>{expect(owner).toBe('owner');order.push('begin');});
    f.input.listen.mockImplementation(manual=>{expect(manual).toBe(false);order.push('listen');});
    const receipt=vi.fn(()=>{order.push('receipt');return ack.promise;});
    const greeting=f.voice.greet('Hola',receipt);
    expect(order).toEqual(['audio']);audio.resolve(true);await Promise.resolve();
    expect(order).toEqual(['audio','receipt']);expect(f.input.listen).not.toHaveBeenCalled();
    ack.resolve(true);expect(await greeting).toBe(true);expect(order).toEqual(['audio','receipt','begin','listen']);
  });
  it('does not listen after failed audio, rejected admission or an unconfirmed receipt',async()=>{
    for(const failure of ['audio','admission','receipt']){
      const f=fixture(),receipt=vi.fn(async()=>failure!=='receipt');
      if(failure==='audio')f.ports.speak.mockResolvedValue(false);
      if(failure==='admission')f.ports.prepare.mockReturnValue(-1);
      await f.voice.greet('Hola',receipt);expect(f.input.listen).not.toHaveBeenCalled();
      expect(f.voice.replyFinished()).toBe(false);
      if(failure!=='receipt')expect(receipt).not.toHaveBeenCalled();
    }
  });
  it.each([{owner:'other'},{appActive:false},{pathname:'/yo'}])('rejects stale playback before reporting it: %j',async patch=>{
    const f=fixture(),audio=deferred<boolean>(),receipt=vi.fn(async()=>true);f.ports.speak.mockReturnValue(audio.promise);
    const greeting=f.voice.greet('Hola',receipt);Object.assign(f.state,patch);audio.resolve(true);
    expect(await greeting).toBe(false);expect(receipt).not.toHaveBeenCalled();expect(f.input.listen).not.toHaveBeenCalled();
  });
  it('rejects a superseded assistant token after playback',async()=>{
    const f=fixture(),audio=deferred<boolean>(),receipt=vi.fn(async()=>true);f.ports.speak.mockReturnValue(audio.promise);
    const greeting=f.voice.greet('Hola',receipt);f.ports.owns.mockReturnValue(false);audio.resolve(true);
    expect(await greeting).toBe(false);expect(receipt).not.toHaveBeenCalled();expect(f.input.listen).not.toHaveBeenCalled();
  });
  it.each([{owner:'other'},{appActive:false},{pathname:'/yo'},{enabled:false},{reader:true},{companionActive:true},{input:{micPermission:'denied'}}])('rechecks authority and access after the receipt await: %j',async patch=>{
    const f=fixture(),ack=deferred<boolean>(),receipt=vi.fn(()=>ack.promise);const greeting=f.voice.greet('Hola',receipt);
    await Promise.resolve();expect(receipt).toHaveBeenCalledOnce();
    if(patch.input)f.input.micPermission=patch.input.micPermission;else Object.assign(f.state,patch);
    ack.resolve(true);await greeting;expect(f.input.listen).not.toHaveBeenCalled();expect(f.voice.replyFinished()).toBe(false);
  });
  it('continues a completed visible reply automatically and expires after five minutes',async()=>{
    const f=fixture();await f.voice.greet('Hola',async()=>true);f.input.listen.mockClear();f.state.interacting=true;
    expect(f.voice.replyFinished()).toBe(true);expect(f.input.listen).toHaveBeenCalledExactlyOnceWith(false);
    f.input.listen.mockClear();f.advance(5*60_000);expect(f.voice.replyFinished()).toBe(false);expect(f.input.listen).not.toHaveBeenCalled();
  });
  it.each([{owner:'other'},{appActive:false},{pathname:'/yo'},{enabled:false},{reader:true},{companionActive:true},{input:{micPermission:'denied'}}])('does not reopen capture for an ineligible reply: %j',async patch=>{
    const f=fixture();await f.voice.greet('Hola',async()=>true);f.input.listen.mockClear();
    if(patch.input)f.input.micPermission=patch.input.micPermission;else Object.assign(f.state,patch);
    expect(f.voice.replyFinished()).toBe(false);expect(f.input.listen).not.toHaveBeenCalled();
  });
});
