import { createAnthropic } from '@ai-sdk/anthropic';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createOpenAI } from '@ai-sdk/openai';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { avatarPhotoPatchSchema } from '../src/avatar-ai/photo-patch.js';
import { boundedStepFetch, companionStep, prefixPrint } from '../src/agent-runtime/providers/companion-step.js';
import { LanguageImage, StepFailure, ToolImageResult, ToolTextResult, type StepRequest } from '../src/agent-runtime/engine/model.js';
import { CAMERA_ALREADY_LOOKED, CAMERA_HISTORY } from '../src/agent-runtime/engine/camera-tool.js';
import { toolContract } from '../src/agent-runtime/engine/tool-contract.js';

const proposal = {
  observations: { personVisible: false, hairLength: 'no-se-distingue', facialHair: 'no-se-distingue', glassesVisible: false },
  seesCane: false, selection: [], colors: [], levels: [], reason: 'Protocolo sintético.',
};
const toolResponse = (name: string, input: unknown) => new Response([
  { type: 'message_start', message: { id: 'msg_fixture', type: 'message', role: 'assistant', model: 'claude-haiku-5-5',
    content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 1 } } },
  { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'tool_fixture', name, input: {} } },
  { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: JSON.stringify(input) } },
  { type: 'content_block_stop', index: 0 },
  { type: 'message_delta', delta: { stop_reason: 'tool_use', stop_sequence: null }, usage: { output_tokens: 100 } },
  { type: 'message_stop' },
].map(event => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join(''), { headers: { 'content-type': 'text/event-stream' } });

describe('Anthropic tool protocol regression from physical avatar QA', () => {
  it('convierte el resultado de cámara a texto e imagen en tool_result y conserva los resultados JSON', async () => {
    const bytes = Buffer.from('test-only-jpeg-bytes');
    const receipts = [
      { call: { id: 'toolu_json', name: 'recordar', input: {} }, result: { valor: 'previo' } },
      { call: { id: 'toolu_camera', name: 'mirar_camara', input: {} },
        result: new ToolImageResult(new LanguageImage('image/jpeg', bytes), 'Foto JPEG: 64 × 64 píxeles.', 'Marcador del historial.') },
    ];
    const transport = vi.fn<typeof fetch>(async (_url, init) => {
      const body = JSON.parse(String(init?.body));
      const results = body.messages.flatMap((message: { content: { type: string }[] }) => message.content)
        .filter((part: { type: string }) => part.type === 'tool_result');
      expect(results[0]).toMatchObject({ tool_use_id: 'toolu_json', content: JSON.stringify(receipts[0]!.result) });
      expect(results[1]).toMatchObject({ tool_use_id: 'toolu_camera', content: [
        { type: 'text', text: 'Foto JPEG: 64 × 64 píxeles.' },
        { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: bytes.toString('base64') } },
      ] });
      expect(JSON.stringify(results[1])).not.toContain('cache_control');
      return textResponse();
    });
    const model = createAnthropic({ apiKey: 'synthetic-key', fetch: boundedStepFetch(transport) }).languageModel('claude-haiku-5-5');
    const trace = { record: vi.fn() };
    await companionStep(model, 'anthropic', 'none', 'responses', undefined, true)({
      instructions: 'Responde.', context: 'Contexto ficticio.', messages: [{ role: 'user', content: '¿Qué ves?' }],
      exchanges: receipts, maxOutputTokens: 256, tools: [],
    }, new AbortController().signal, async () => {}, trace);
    expect(transport).toHaveBeenCalledOnce();
    const sent = trace.record.mock.calls.find(([kind]) => kind === 'provider.request')?.[1].body;
    expect(sent.messages.at(-1).content.at(-1).content).toEqual([
      { type: 'text', text: 'Foto JPEG: 64 × 64 píxeles.' }, { type: 'image', omitted: true },
    ]);
    expect(trace.record).toHaveBeenCalledWith('provider.prefix', prefixPrint(sent));
    expect(JSON.stringify(trace.record.mock.calls)).not.toContain(bytes.toString('base64'));
  });

  it('redacta el file con data anidado del SDK v7 antes de emitir las dos trazas', async () => {
    const bytes = new TextEncoder().encode('sdk-v7-synthetic-jpeg');
    const base64 = Buffer.from(bytes).toString('base64');
    const trace = { record: vi.fn() };
    const transport = vi.fn<typeof fetch>(async () => textResponse());
    const fetch = boundedStepFetch(transport);
    const model = createAnthropic({ apiKey: 'synthetic-key', fetch }).languageModel('claude-haiku-5-5');
    const doStream = model.doStream.bind(model);
    vi.spyOn(model, 'doStream').mockImplementation(async options => {
      const messages = JSON.parse(JSON.stringify(options.prompt, (_key, value) =>
        value instanceof Uint8Array ? Buffer.from(value).toString('base64') : value));
      await fetch('https://sdk-fixture.invalid', { body: JSON.stringify({ messages }) });
      return doStream(options);
    });
    await companionStep(model, 'anthropic', 'none', 'responses', undefined, true)({
      instructions: 'Responde.', messages: [{ role: 'user', content: '¿Qué ves?' }],
      exchanges: [{ call: { id: 'look', name: 'ver_imagen', input: {} },
        result: new ToolImageResult(new LanguageImage('image/jpeg', bytes), 'Foto JPEG: 64 × 64 píxeles.', CAMERA_HISTORY) }],
      tools: [], maxOutputTokens: 256,
    }, new AbortController().signal, async () => {}, trace);
    const raw = JSON.parse(String(transport.mock.calls[0]?.[1]?.body));
    expect(raw.messages.at(-1).content[0].output.value[1]).toEqual({
      type: 'file', mediaType: 'image/jpeg', data: { type: 'data', data: base64 },
    });
    const sent = trace.record.mock.calls.find(([kind]) => kind === 'provider.request')?.[1].body;
    expect(sent.messages.at(-1).content[0].output.value[1]).toEqual({ type: 'image', omitted: true });
    expect(trace.record).toHaveBeenCalledWith('provider.prefix', prefixPrint(sent));
    expect(JSON.stringify(trace.record.mock.calls)).not.toContain(base64);
  });

  it.each(['openai', 'google'] as const)('redacta el cuerpo real de %s sin cambiar lo enviado', async provider => {
    const bytes = Buffer.from('provider-synthetic-jpeg');
    const trace = { record: vi.fn() };
    const transport = vi.fn<typeof fetch>(async () => new Response('{"error":{"message":"Sintético"}}', { status: 400 }));
    const options = { apiKey: 'synthetic-key', fetch: boundedStepFetch(transport) };
    const model = provider === 'openai' ? createOpenAI(options).responses('gpt-5') : createGoogleGenerativeAI(options)('gemini-3-pro');
    await expect(companionStep(model, provider, 'none', 'responses', undefined, true)({
      instructions: 'Responde.', messages: [{ role: 'user', content: '¿Qué ves?' }],
      exchanges: [{ call: { id: 'look', name: 'ver_imagen', input: {} },
        result: new ToolImageResult(new LanguageImage('image/jpeg', bytes), 'Foto JPEG: 64 × 64 píxeles.', CAMERA_HISTORY) }],
      tools: [], maxOutputTokens: 256,
    }, new AbortController().signal, async () => {}, trace)).rejects.toBeInstanceOf(StepFailure);
    expect(transport.mock.calls[0]?.[1]?.body).toContain(bytes.toString('base64'));
    expect(trace.record).toHaveBeenCalledWith('provider.request', expect.anything());
    expect(JSON.stringify(trace.record.mock.calls)).not.toContain(bytes.toString('base64'));
  });

  it('usa texto explícito por tipo, también para herramientas con otro nombre', async () => {
    const transport = vi.fn<typeof fetch>(async () => textResponse());
    const model = createAnthropic({ apiKey: 'synthetic-key', fetch: boundedStepFetch(transport) }).languageModel('claude-haiku-5-5');
    await companionStep(model, 'anthropic', 'none')({
      instructions: 'Responde.', messages: [{ role: 'user', content: '¿Qué ves?' }], maxOutputTokens: 256, tools: [],
      exchanges: [
        { call: { id: 'toolu_0', name: 'mirar_camara', input: {} }, result: CAMERA_HISTORY },
        { call: { id: 'toolu_1', name: 'otra_herramienta', input: {} }, result: new ToolTextResult(CAMERA_ALREADY_LOOKED) },
      ],
    }, new AbortController().signal, async () => {});
    const body = JSON.parse(String(transport.mock.calls[0]?.[1]?.body));
    expect(body.messages.flatMap((message: { content: unknown[] }) => message.content)).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: 'tool_result', content: JSON.stringify(CAMERA_HISTORY) }),
      expect.objectContaining({ type: 'tool_result', content: CAMERA_ALREADY_LOOKED }),
    ]));
  });

  it('passes well-formed objects with invalid fields to the corrective domain contract instead of aborting in the SDK',async()=>{
    const execute=vi.fn(async()=>'Encontrado.'),tool=toolContract('consultar_cuaderno','Consulta por alias.',
      z.object({alias:z.string().regex(/^objetivo-[1-9][0-9]*$/)}).strict(),{execute});
    const transport=vi.fn<typeof fetch>(async()=>toolResponse('consultar_cuaderno',{alias:'objetivo caminar'}));
    const model=createAnthropic({apiKey:'synthetic-key',fetch:boundedStepFetch(transport)}).languageModel('claude-haiku-5-5');
    const response=await companionStep(model,'anthropic','none')({instructions:'Consulta.',messages:[{role:'user',content:'Mi objetivo'}],exchanges:[],maxOutputTokens:512,tools:[tool.declaration]},new AbortController().signal,async()=>{});
    expect(response.toolCalls).toHaveLength(1);
    const raw=response.toolCalls[0]!;
    expect(await tool.execute({...raw,input:tool.parse(raw.input)},new AbortController().signal)).toContain('revisa alias');
    expect(execute).not.toHaveBeenCalled();expect(transport).toHaveBeenCalledTimes(1);
  });
  it('admits the real avatar schema without unsupported strict constraints and keeps local bounds', async () => {
    const parameters = z.toJSONSchema(avatarPhotoPatchSchema);
    const frozen = JSON.stringify(parameters);
    const transport = vi.fn<typeof fetch>(async (_url, init) => {
      const body = JSON.parse(String(init?.body));
      const tool = body.tools[0];
      if (tool.strict && tool.input_schema.properties.selection.maxItems !== undefined) {
        return new Response(JSON.stringify({ type: 'error', error: { type: 'invalid_request_error',
          message: "tools.0.custom: For 'array' type, property 'maxItems' is not supported" } }), { status: 400 });
      }
      expect(tool.strict).toBe(false);
      expect(tool.input_schema.properties.selection.maxItems).toBe(20);
      return toolResponse('proponer_personaje', proposal);
    });
    const model = createAnthropic({ apiKey: 'synthetic-key', fetch: boundedStepFetch(transport) }).languageModel('claude-haiku-5-5');
    const request: StepRequest = { instructions: 'Protocolo sin fotos.', messages: [{ role: 'user', content: 'Comprueba.' }],
      exchanges: [], maxOutputTokens: 512, tools: [{ name: 'proponer_personaje', description: 'Piezas.', parameters,
        bytes: Buffer.byteLength(JSON.stringify(parameters)), maxInputBytes: 4096 }] };
    const result = await companionStep(model, 'anthropic', 'none')(request, new AbortController().signal, async () => {});
    expect(result.toolCalls).toHaveLength(1);
    expect(avatarPhotoPatchSchema.safeParse(result.toolCalls[0]!.input).success).toBe(true);
    const alias = avatarPhotoPatchSchema.shape.selection.element.options[0];
    expect(avatarPhotoPatchSchema.safeParse({ ...proposal, selection: Array(20).fill(alias) }).success).toBe(true);
    expect(avatarPhotoPatchSchema.safeParse({ ...proposal, selection: Array(21).fill(alias) }).success).toBe(false);
    expect(JSON.stringify(parameters)).toBe(frozen);
    expect(transport).toHaveBeenCalledTimes(1);
  });

  it('keeps strict mode for a supported closed object schema', async () => {
    const transport = vi.fn<typeof fetch>(async (_url, init) => {
      expect(JSON.parse(String(init?.body)).tools[0].strict).toBe(true);
      return toolResponse('world_visit', { islandId: 'mente' });
    });
    const model = createAnthropic({ apiKey: 'synthetic-key', fetch: boundedStepFetch(transport) }).languageModel('claude-haiku-5-5');
    await companionStep(model, 'anthropic', 'none')({ instructions: 'Navega.', messages: [{ role: 'user', content: 'Mente.' }],
      exchanges: [], maxOutputTokens: 512, tools: [{ name: 'world_visit', description: 'Isla.', bytes: 200,
        parameters: { type: 'object', properties: { islandId: { type: 'string', enum: ['mente', 'vida'] } },
          required: ['islandId'], additionalProperties: false } }] }, new AbortController().signal, async () => {});
    expect(transport).toHaveBeenCalledTimes(1);
  });
});

const textResponse = () => new Response([
  { type: 'message_start', message: { id: 'msg_cache', type: 'message', role: 'assistant', model: 'claude-haiku-5-5',
    content: [], stop_reason: null, stop_sequence: null,
    usage: { input_tokens: 40, cache_read_input_tokens: 900, cache_creation_input_tokens: 60, output_tokens: 1 } } },
  { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
  { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Hola, Julio.' } },
  { type: 'content_block_stop', index: 0 },
  { type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 5 } },
  { type: 'message_stop' },
].map(event => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join(''), { headers: { 'content-type': 'text/event-stream' } });

describe('caché de la conversación con Claude', () => {
  const send = async (modelId: string, request: StepRequest) => {
    const bodies: any[] = [];
    const transport = vi.fn<typeof fetch>(async (_url, init) => { bodies.push(JSON.parse(String(init?.body))); return textResponse(); });
    const model = createAnthropic({ apiKey: 'synthetic-key', fetch: boundedStepFetch(transport) }).languageModel(modelId);
    const result = await companionStep(model, 'anthropic', 'none')(request, new AbortController().signal, async () => {});
    return { body: bodies[0], result };
  };
  const turn: StepRequest = { instructions: 'Fijas.', context: 'Contexto del turno:\nAhora: vie 13 nov 2026 02:09 (America/Lima).',
    messages: [{ role: 'user', content: 'Hola' }, { role: 'assistant', content: '¿Cómo te llamo?' }, { role: 'user', content: 'Julio' }],
    exchanges: [], maxOutputTokens: 256, tools: [] };

  it('deja fijas las instrucciones, marca el historial y manda lo del turno después, como mensaje de sistema', async () => {
    const { body, result } = await send('claude-haiku-5-5', turn);
    expect(body.system).toEqual([{ type: 'text', text: 'Fijas.', cache_control: { type: 'ephemeral' } }]);
    expect(body.messages.map((m: any) => m.role)).toEqual(['user', 'assistant', 'user', 'system']);
    expect(body.messages[2].content.at(-1)).toMatchObject({ text: 'Julio', cache_control: { type: 'ephemeral' } });
    expect(body.messages[0].content[0].cache_control).toBeUndefined();
    expect(body.messages[3].content).toEqual([{ type: 'text', text: turn.context }]);
    expect(result.usage.cachedInputTokens).toBe(900);
    expect(result.usage.cacheWriteTokens).toBe(60);
  });

  it('deja una huella del pedido que dice qué cambió entre turnos, sin texto', async () => {
    const prints: any[] = [];
    const capture = (request: StepRequest) => {
      const transport = vi.fn<typeof fetch>(async () => textResponse());
      const model = createAnthropic({ apiKey: 'synthetic-key', fetch: boundedStepFetch(transport) }).languageModel('claude-haiku-5-5');
      return companionStep(model, 'anthropic', 'none')(request, new AbortController().signal, async () => {},
        { record: (kind, data) => { if (kind === 'provider.prefix') prints.push(data); } });
    };
    await capture(turn);
    await capture({ ...turn, context: 'Contexto del turno:\nAhora: vie 13 nov 2026 02:10 (America/Lima).',
      messages: [...turn.messages, { role: 'assistant', content: 'Hola, Julio.' }, { role: 'user', content: 'Gracias' }] });
    const [first, second] = prints;
    expect(first.marks).toEqual(['system', 2]);
    expect(second.marks).toEqual(['system', 4]);
    expect([second.model, second.tools, second.system, second.options]).toEqual([first.model, first.tools, first.system, first.options]);
    // El mensaje marcado antes sigue igual sin su marca: el caché del turno anterior se puede releer.
    expect(second.messages.slice(0, 3)).toEqual(first.messages.slice(0, 3));
    expect(JSON.stringify(prints)).not.toMatch(/Julio|Hola|Contexto/);
  });

  it('en un paso con herramienta, el contexto queda antes de la llamada y no se repite', async () => {
    const { body } = await send('claude-haiku-5-5', { ...turn,
      exchanges: [{ call: { id: 'toolu_1', name: 'recordar', input: { query: 'caminar' } }, result: 'Nada guardado.' }] });
    expect(body.messages.map((m: any) => m.role)).toEqual(['user', 'assistant', 'user', 'system', 'assistant', 'user']);
    expect(JSON.stringify(body.messages).split('Contexto del turno').length).toBe(2);
  });

  it('un modelo sin mensajes de sistema intermedios recibe el contexto en las instrucciones, sin marcas de caché', async () => {
    const { body } = await send('claude-sonnet-5', turn);
    expect(body.messages.map((m: any) => m.role)).toEqual(['user', 'assistant', 'user']);
    expect(JSON.stringify(body.system)).toContain('Contexto del turno');
    expect(JSON.stringify(body)).not.toContain('cache_control');
  });

  it('el trabajo puntual sin contexto de turno no cambia', async () => {
    const { body } = await send('claude-haiku-5-5', { ...turn, context: undefined });
    expect(body.messages.map((m: any) => m.role)).toEqual(['user', 'assistant', 'user']);
    expect(JSON.stringify(body)).not.toContain('cache_control');
  });
});
