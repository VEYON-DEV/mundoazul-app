import { describe,expect,it,vi } from 'vitest';
import { HomeArrival } from '../src/lib/home-arrival';
import { lineToSay } from '../src/lib/home-arrival-speech';
const owner={userId:'one',sessionId:'session-one'},offer={id:'10000000-0000-4000-8000-000000000001',text:'Hola, qué gusto verte.',expiresAt:'2026-10-31T23:00:00.000Z'};
function setup(){
  const port={offer:vi.fn(async()=>offer),start:vi.fn(async()=>true),receipt:vi.fn(async(_owner:typeof owner,_id:string,_state:'presented'|'spoken',_signal:AbortSignal)=>{}),
    greet:vi.fn(async(_text:string,before:()=>Promise<boolean>)=>before()),current:()=>true,paint:vi.fn()};
  return {port,arrival:new HomeArrival(port)};
}
describe('first-home greeting ownership',()=>{
  it('waits for the visible room, admits once, and waits for paint and speech receipts before listening',async()=>{
    const {port,arrival}=setup();expect(await arrival.enter(owner)).toBe(true);expect(port.start).not.toHaveBeenCalled();
    arrival.sceneReady();await vi.waitFor(()=>expect(port.paint).toHaveBeenCalledWith({pending:false,caption:offer.text}));
    expect(port.greet).not.toHaveBeenCalled();await arrival.presented();await arrival.presented();
    expect(port.start).toHaveBeenCalledTimes(1);expect(port.greet).toHaveBeenCalledTimes(1);
    expect(port.receipt.mock.calls.map(call=>call[2])).toEqual(['presented','spoken']);
  });
  it('does not replay an unknown or previously admitted start',async()=>{
    for(const kind of ['unknown','replayed']){
      const {port,arrival}=setup();if(kind==='unknown')port.start.mockRejectedValue(new Error('lost'));else port.start.mockResolvedValue(false);
      await arrival.enter(owner);arrival.sceneReady();await new Promise(resolve=>setTimeout(resolve,0));
      arrival.sceneReady();await arrival.presented();expect(port.start).toHaveBeenCalledTimes(1);expect(port.greet).not.toHaveBeenCalled();
    }
  });
  it('retires late responses after leaving or changing the owner',async()=>{
    const {port,arrival}=setup();let resolve!:(value:typeof offer)=>void;
    port.offer.mockImplementationOnce(()=>new Promise(done=>{resolve=done;}));const pending=arrival.enter(owner);arrival.sceneReady();arrival.leave();
    resolve(offer);await pending;expect(port.start).not.toHaveBeenCalled();expect(port.greet).not.toHaveBeenCalled();
  });
  it('does not listen when the speech receipt is unknown',async()=>{
    const {port,arrival}=setup();port.receipt.mockImplementation(async(_owner,_id,state)=>{if(state==='spoken')throw Error('lost');});
    await arrival.enter(owner);arrival.sceneReady();await vi.waitFor(()=>expect(port.paint).toHaveBeenCalledWith({pending:false,caption:offer.text}));
    await arrival.presented();expect(await port.greet.mock.results[0]!.value).toBe(false);
  });
});
describe('la línea de Mis mundos y el saludo de llegada',()=>{
  const base={visible:true,inside:false,answered:true,pending:false,caption:null,says:'Buenos días. ¿Qué hacemos?',said:null};
  it('afuera no habla hasta saber si hay saludo, ni mientras se prepara o se dice',()=>{
    expect(lineToSay({...base,answered:false})).toBeNull();
    expect(lineToSay({...base,pending:true})).toBeNull();
    expect(lineToSay({...base,caption:'Hola, qué gusto verte.',says:'Hola, qué gusto verte.'})).toBeNull();
    // Una nota tapa el saludo en la burbuja, pero el saludo sigue siendo del servidor.
    expect(lineToSay({...base,caption:'Hola, qué gusto verte.',says:'Esta es tu Energía Azul.'})).toBeNull();
    expect(lineToSay(base)).toBe(base.says);
  });
  it('dice cada línea una vez y la que quedó al terminar el saludo solo se muestra',()=>{
    expect(lineToSay({...base,said:base.says})).toBeNull();
    expect(lineToSay({...base,said:base.says,says:'Tu casa, tus vecinos y la plaza.'})).toBe('Tu casa, tus vecinos y la plaza.');
  });
  it('dentro de una isla habla sin esperar la llegada; sin escena visible, nada',()=>{
    expect(lineToSay({...base,inside:true,answered:false,pending:true})).toBe(base.says);
    expect(lineToSay({...base,visible:false})).toBeNull();
  });
});
