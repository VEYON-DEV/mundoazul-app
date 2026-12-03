import { describe,expect,it,vi } from 'vitest';
import { NotebookViewRequests } from '../src/lib/personalization/view-requests';
import { invalidatePersonalConversation,onPersonalConversationInvalidated,retiresJourneyText } from '../src/lib/personalization/privacy-fence';

const owner={userId:'one',sessionId:'session-one'},id='00000000-0000-4000-a000-000000000001';
describe('rendered notebook observations',()=>{
  it('does not confirm routing or the wrong page, and sends the exact visible target/revision once',async()=>{
    const send=vi.fn<ConstructorParameters<typeof NotebookViewRequests>[0]['send']>(async()=> 'accepted' as const),store=new NotebookViewRequests({now:()=>0,send});
    store.setIdentity(owner);store.receive(id,{kind:'notebook',page:'goals',focusAlias:'objetivo-1',step:2});expect(send).not.toHaveBeenCalled();
    expect(await store.observed({kind:'notebook',page:'facts'},3)).toBe(false);
    expect(await store.observed({kind:'notebook',page:'goals'},3)).toBe(false);
    expect(await store.observed({kind:'notebook',page:'goals',focusAlias:'objetivo-1',step:2},3)).toBe(true);
    expect(send).toHaveBeenCalledTimes(1);expect(send.mock.calls[0]![2]).toEqual({target:{kind:'notebook',page:'goals',focusAlias:'objetivo-1',step:2},state:'rendered',viewRevision:3});
    expect(store.snapshot()).toBeNull();
  });
  it('retries an unknown observation with the identical body and drops late results after an owner change',async()=>{
    let complete!:(value:'accepted')=>void;
    const send=vi.fn().mockResolvedValueOnce('unknown').mockImplementationOnce(()=>new Promise(resolve=>{complete=resolve;}));
    const store=new NotebookViewRequests({now:()=>0,send});store.setIdentity(owner);store.receive(id,{kind:'notebook',page:'notes'});
    const pending=store.observed({kind:'notebook',page:'notes'},4);await Promise.resolve();await Promise.resolve();
    expect(send).toHaveBeenCalledTimes(2);expect(send.mock.calls[0]![2]).toBe(send.mock.calls[1]![2]);
    const signal=send.mock.calls[1]![3] as AbortSignal;store.setIdentity({userId:'two',sessionId:'session-two'});expect(signal.aborted).toBe(true);
    complete('accepted');expect(await pending).toBe(false);expect(store.snapshot()).toBeNull();
  });
  it('fails closed for expiry and a replaced request',async()=>{
    let now=0;const send=vi.fn(async()=> 'accepted' as const),store=new NotebookViewRequests({now:()=>now,send});store.setIdentity(owner);
    store.receive(id,{kind:'notebook',page:'today'});now=30000;expect(await store.observed({kind:'notebook',page:'today'},1)).toBe(false);
    store.receive('00000000-0000-4000-a000-000000000002',{kind:'notebook',page:'facts'});
    expect(await store.observed({kind:'notebook',page:'today'},1)).toBe(false);expect(send).not.toHaveBeenCalled();
  });
});
describe('transient privacy boundary',()=>{
  it('clears the targeted owner synchronously before a retiring write and does not classify new notes as erasure',()=>{
    const clear=vi.fn(),unsubscribe=onPersonalConversationInvalidated(clear);invalidatePersonalConversation(owner.userId);
    expect(clear).toHaveBeenCalledWith(owner.userId);unsubscribe();invalidatePersonalConversation('other');expect(clear).toHaveBeenCalledTimes(1);
    expect(retiresJourneyText({type:'save_note',title:'Nueva',body:'Ficticia'})).toBe(false);
    expect(retiresJourneyText({type:'save_note',noteId:id,title:'Actual',body:'Ficticia'})).toBe(true);
    expect(retiresJourneyText({type:'retract_entry',entryId:id})).toBe(true);
  });
});
