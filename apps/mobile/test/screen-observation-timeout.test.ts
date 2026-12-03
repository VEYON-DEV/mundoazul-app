import { afterEach,describe,it,expect,vi } from 'vitest';
import { awaitScreenObservation } from '../src/lib/voice/companion-screen';
afterEach(()=>vi.useRealTimers());
describe('bounded native screen capture',()=>{
 it('continues without an image when the service is destroyed with a queued promise',async()=>{
  vi.useFakeTimers();const result=awaitScreenObservation(()=>new Promise(()=>{}));
  await vi.advanceTimersByTimeAsync(4500);expect(await result).toBeNull();expect(vi.getTimerCount()).toBe(0);
 });
 it('returns the actual native evidence and removes its watchdog',async()=>{
  vi.useFakeTimers();const evidence={available:true,observation:{image:'synthetic'}};
  expect(await awaitScreenObservation(async()=>evidence)).toBe(evidence);expect(vi.getTimerCount()).toBe(0);
 });
 it('degrades to voice if native capture rejects',async()=>{
  expect(await awaitScreenObservation(async()=>{throw Error('service gone');})).toBeNull();
 });
});
