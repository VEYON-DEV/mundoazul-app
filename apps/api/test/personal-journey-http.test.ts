import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter,type NestFastifyApplication } from '@nestjs/platform-fastify';
import { afterAll,beforeAll,describe,expect,it } from 'vitest';
import { createAuth } from '../src/auth/auth.js';
import { registerAuthHttp } from '../src/auth/http.js';
import { SessionGuard } from '../src/auth/session.guard.js';
import { createOtpDelivery } from '../src/auth/otp-delivery.js';
import { loadEnv } from '../src/env.js';
import { AUTH,ENV } from '../src/tokens.js';
import { PersonalJourneyController,PERSONAL_JOURNEY } from '../src/personalization/journey.controller.js';
import { JourneyStore } from '../src/personalization/journey-store.js';
import { agentTestDatabase } from './agent-test-db.js';

const database=agentTestDatabase(),origin='http://localhost:3100';
const env=loadEnv({NODE_ENV:'test',DATABASE_URL:'isolated-test',BETTER_AUTH_URL:origin,BETTER_AUTH_SECRET:'x'.repeat(32),PERSONALIZATION_ENABLED:'true'});
describe.runIf(database)('journey real HTTP/Auth/Postgres, no providers',()=>{
  let app:NestFastifyApplication,cookie:string,otherCookie:string,goalId:string;
  const payload=(expectedRevision=0)=>({operationId:randomUUID(),expectedRevision,change:{type:'create_goal',goal:{title:'Práctica ficticia',
    description:'',priority:1,milestones:[{title:'Practicar mensajes',activityId:'mensaje'}]}}});
  const write=(body:unknown,auth=cookie,source:string|undefined=origin)=>app.inject({method:'POST',url:'/api/personalization/journey',
    headers:{cookie:auth,...(source?{origin:source}:{})},payload:body});
  beforeAll(async()=>{
    await database!.migrate();const auth=createAuth(env,database!.db,createOtpDelivery(env));
    class TestModule{}
    Module({controllers:[PersonalJourneyController],providers:[SessionGuard,{provide:AUTH,useValue:auth},{provide:ENV,useValue:env},
      {provide:PERSONAL_JOURNEY,useValue:new JourneyStore(database!.pool)}]})(TestModule);
    app=await NestFactory.create<NestFastifyApplication>(TestModule,new FastifyAdapter(),{logger:false});
    app.setGlobalPrefix('api');registerAuthHttp(app.getHttpAdapter().getInstance(),auth,origin);
    await app.init();await app.getHttpAdapter().getInstance().ready();
    const login=async()=>{
      const result=await app.inject({method:'POST',url:'/api/auth/sign-in/anonymous',headers:{origin},payload:{}});
      expect(result.statusCode).toBe(200);const headers=result.headers['set-cookie'];
      return(Array.isArray(headers)?headers:[String(headers)]).map(h=>h.split(';')[0]).join('; ');
    };cookie=await login();otherCookie=await login();
  });
  afterAll(async()=>{await app?.close();await database?.pool.end();});
  it('requires authentication, rejects foreign Origin, actor spoofing and stale-session headers',async()=>{
    expect((await app.inject({url:'/api/personalization/journey'})).statusCode).toBe(401);
    expect((await write(payload(),cookie,'https://foreign.invalid')).statusCode).toBe(403);
    expect((await write({...payload(),userId:'another'})).statusCode).toBe(400);
    const stale=await app.inject({method:'POST',url:'/api/personalization/journey',headers:{cookie,'x-mundoazul-session':'another-session'},payload:payload()});
    expect(stale.statusCode).toBe(409);expect(stale.json().current).toBeUndefined();
  });
  it('returns private receipts, reloads SQL data and retries an ignored response without duplicate goals',async()=>{
    const request=payload(),saved=await write(request,cookie,undefined);
    expect(saved.statusCode).toBe(200);expect(saved.headers['cache-control']).toBe('no-store');
    goalId=saved.json().snapshot.goals[0].id;
    const replay=await write(request);expect(replay.json().applied).toBe(false);
    const read=await app.inject({url:'/api/personalization/journey',headers:{cookie}});
    expect(read.headers['cache-control']).toBe('no-store');expect(read.json().goals).toHaveLength(1);expect(read.json().goals[0].id).toBe(goalId);
  });
  it('returns current authoritative state on conflict and isolates foreign delete IDs',async()=>{
    const conflict=await write(payload());expect(conflict.statusCode).toBe(409);expect(conflict.json().current.revision).toBe(1);
    const foreign=await write({operationId:randomUUID(),expectedRevision:0,change:{type:'delete_goal',goalId}},otherCookie);
    expect(foreign.statusCode).toBe(404);
    expect((await app.inject({url:'/api/personalization/journey',headers:{cookie:otherCookie}})).json().goals).toEqual([]);
  });
  it('erases the goal and treats its original create receipt as retired',async()=>{
    const request=payload(1),created=await write(request),id=created.json().snapshot.goals[1].id;
    const removed=await write({operationId:randomUUID(),expectedRevision:2,change:{type:'delete_goal',goalId:id}});
    expect(removed.statusCode).toBe(200);expect(removed.json().snapshot.goals).toHaveLength(1);
    expect((await write(request)).json().snapshot.goals).toHaveLength(1);
  });
});
