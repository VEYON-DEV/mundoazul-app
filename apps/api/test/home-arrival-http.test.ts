import 'reflect-metadata';
import { describe,expect,it,vi } from 'vitest';
import { HomeArrivalController } from '../src/agent-runtime/http/home-arrival.controller.js';
import type { AgentRuntimeComponents } from '../src/agent-runtime/composition.js';
import type { MeService } from '../src/me/me.service.js';
import type { AuthSession } from '../src/auth/auth.js';
import type { FastifyRequest } from 'fastify';

const session={user:{id:'one'},session:{id:'session-one'}} as AuthSession;
const id='10000000-0000-4000-8000-000000000001';
const request=(headers:Record<string,string>={})=>({headers:{'x-mundoazul-session':session.session.id,...headers}} as FastifyRequest);
function setup(onboarded:boolean){
  const arrivals={offer:vi.fn(async()=>null),start:vi.fn(async()=>({created:true})),receipt:vi.fn(async()=>({accepted:true}))};
  const me={get:vi.fn(async()=>({profile:{onboarded}}))};
  const controller=new HomeArrivalController({env:{BETTER_AUTH_URL:'http://localhost:3100',EXTRA_TRUSTED_ORIGINS:''},arrivals} as unknown as AgentRuntimeComponents,me as unknown as MeService);
  return {controller,arrivals,me};
}
describe('home greeting endpoint authority',()=>{
  it('does not reserve or start before the existing registration and consent requirements are complete',async()=>{
    const {controller,arrivals}=setup(false);
    expect(await controller.offer(session,request(),{})).toEqual({offer:null});expect(arrivals.offer).not.toHaveBeenCalled();
    await expect(controller.start(session,request(),id,{})).rejects.toMatchObject({status:409});
    await expect(controller.receipt(session,request(),id,{state:'presented'})).rejects.toMatchObject({status:409});
    expect(arrivals.start).not.toHaveBeenCalled();expect(arrivals.receipt).not.toHaveBeenCalled();
  });
  it('rejects invented user text, a mismatched session and an unapproved browser origin before effects',async()=>{
    const {controller,arrivals,me}=setup(true);
    await expect(controller.offer(session,request(),{text:'Fake user words'})).rejects.toMatchObject({status:400});
    await expect(controller.start(session,request({'x-mundoazul-session':'other'}),id,{})).rejects.toMatchObject({status:409});
    await expect(controller.start(session,request({origin:'https://untrusted.invalid'}),id,{})).rejects.toMatchObject({status:403});
    expect(me.get).not.toHaveBeenCalled();expect(arrivals.start).not.toHaveBeenCalled();
  });
});
