import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { describe, expect, it, vi } from 'vitest';
import { boundedStepFetch, companionStep } from '../src/agent-runtime/providers/companion-step.js';
import { languageOptions } from '../src/agent-runtime/providers/language-options.js';
import { LanguageImage, type StepRequest } from '../src/agent-runtime/engine/model.js';

const sse = (parts: unknown[]) => new Response(parts.map(part => `data: ${JSON.stringify(part)}\n\n`).join(''),
  { headers: { 'content-type': 'text/event-stream' } });
const chunk = (parts: unknown[]) => ({ candidates: [{ index: 0, content: { role: 'model', parts }, finishReason: 'STOP' }],
  usageMetadata: { promptTokenCount: 20, candidatesTokenCount: 6, thoughtsTokenCount: 2, totalTokenCount: 28 } });
const request: StepRequest = { instructions: 'Responde en español.', messages: [{ role: 'user', content: 'Busca caminar' }], exchanges: [], maxOutputTokens: 512,
  tools: [{ name: 'recordar', description: 'Busca un recuerdo.', parameters: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'], additionalProperties: false }, bytes: 200 }] };

describe('Google SDK wire with local HTTP fixtures, no provider traffic', () => {
  it('preserves a native signature across a tool step, omits it from trace, and never speaks thought content', async () => {
    const transport = vi.fn<typeof fetch>().mockResolvedValueOnce(sse([chunk([
      { thought: true, text: 'private planning must not be spoken', thoughtSignature: 'synthetic-thinking-state' },
      { functionCall: { name: 'recordar', args: { query: 'caminar' } }, thoughtSignature: 'synthetic-call-state' },
    ])])).mockResolvedValueOnce(sse([chunk([{ text: 'Podemos continuar.' }])]));
    const trace = { record: vi.fn() }, heard: string[] = [];
    const model = createGoogleGenerativeAI({ apiKey: 'synthetic-key', fetch: boundedStepFetch(transport) }).languageModel('gemini-3.5-flash-lite');
    const step = companionStep(model, 'google', 'minimal', 'responses', 0.4);
    const first = await step(request, new AbortController().signal, async text => { heard.push(text); }, trace);
    expect(first.toolCalls).toHaveLength(1); expect(first.continuation).toBeDefined(); expect(heard).toEqual([]);
    await step({ ...request, exchanges: [{ call: first.toolCalls[0]!, result: 'Sin recuerdos.', continuation: first.continuation }] },
      new AbortController().signal, async text => { heard.push(text); }, trace);
    expect(heard).toEqual(['Podemos continuar.']); expect(transport).toHaveBeenCalledTimes(2);
    const second = JSON.parse(String(transport.mock.calls[1]![1]?.body));
    expect(JSON.stringify(second.contents)).toContain('synthetic-call-state');
    expect(second.generationConfig).toMatchObject({ temperature: 0.4, thinkingConfig: { thinkingLevel: 'minimal', includeThoughts: false } });
    expect(JSON.stringify(trace.record.mock.calls)).not.toContain('synthetic-call-state');
    expect(JSON.stringify(trace.record.mock.calls)).not.toContain('private planning must not be spoken');
  });
  it('keeps Google inline photo bytes on the provider wire and out of request traces', async () => {
    const photo = Buffer.from('synthetic-private-photo-content');
    const transport = vi.fn<typeof fetch>().mockResolvedValue(sse([chunk([{ text: 'Listo.' }])]));
    const trace = { record: vi.fn() };
    const model = createGoogleGenerativeAI({ apiKey: 'synthetic-key', fetch: boundedStepFetch(transport) }).languageModel('gemini-3.5-flash-lite');
    await companionStep(model, 'google', 'minimal', 'responses', undefined, true)({ ...request,
      messages: [{ role: 'user', content: 'Mira esta foto.', image: new LanguageImage('image/png', photo) }] },
      new AbortController().signal, async () => {}, trace);
    expect(String(transport.mock.calls[0]![1]?.body)).toContain(photo.toString('base64'));
    expect(JSON.stringify(trace.record.mock.calls)).not.toContain(photo.toString('base64'));
    expect(JSON.stringify(trace.record.mock.calls)).not.toContain('synthetic-private-photo-content');
  });
  it('keeps provider default temperature when absent and does not serialize private image bytes', () => {
    expect(languageOptions('google', 'minimal')).not.toHaveProperty('temperature');
    const image = new LanguageImage('image/png', new Uint8Array([1, 2, 3]));
    expect(JSON.stringify(image)).toBe('{"mimeType":"image/png","omitted":true}');
    expect(image.data()).toEqual(new Uint8Array([1, 2, 3]));
  });
  it('does not automatically retry a rejected provider request', async () => {
    const transport = vi.fn<typeof fetch>(async () => new Response('{"error":{"code":500,"message":"synthetic provider error","status":"INTERNAL"}}', { status: 500 }));
    const model = createGoogleGenerativeAI({ apiKey: 'synthetic-key', fetch: boundedStepFetch(transport) }).languageModel('gemini-3.5-flash-lite');
    await expect(companionStep(model, 'google', 'minimal')({ ...request, tools: [] }, new AbortController().signal, async () => {}))
      .rejects.toMatchObject({ code: 'provider_unavailable' });
    expect(transport).toHaveBeenCalledTimes(1);
  });
});
