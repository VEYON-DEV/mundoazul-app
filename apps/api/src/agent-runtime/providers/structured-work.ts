import { z } from 'zod';
import type { AgentIdentity } from '../conversation/ports.js';
import type { AgentRuntimeStore } from '../postgres/runtime-configuration.js';
import type { AgentAttemptStore } from '../postgres/attempts.js';
import type { AgentModelFactory } from './model-factory.js';
import { StepFailure,validateStep,type StepRequest, type AgentMessage } from '../engine/model.js';
import { paidAgentStep } from './paid-step.js';

/** Private typed specialist output. Never routed into conversational text or TTS. One provider request, no fallback replay. */
export async function runStructuredRole<T>(dependencies: { runtime: AgentRuntimeStore; models: Pick<AgentModelFactory, 'create'>;
  attempts: AgentAttemptStore }, identity: AgentIdentity, role: 'avatar', instructions: string,
messages: readonly AgentMessage[], schema: z.ZodType<T>, external: AbortSignal,sourceKey?:string): Promise<T> {
  const runtime = await dependencies.runtime.readForTurn(identity), model = dependencies.models.create(runtime, role);
  const parameters = z.toJSONSchema(schema) as Record<string, unknown>, name = 'proponer_personaje';
  const declaration = { name, description: 'Entrega internamente las piezas observadas del personaje, sin inventar rasgos no visibles.', parameters,
    bytes: Buffer.byteLength(JSON.stringify({ name, parameters })), maxInputBytes: 4096 };
  const signal = AbortSignal.any([external, AbortSignal.timeout(40000)]);
  let output: T | undefined;
  const request:StepRequest={instructions:instructions+'\nTu resultado es interno. Usa proponer_personaje una sola vez, sin texto conversacional.',
    messages,tools:[declaration],requiredTool:name,exchanges:[],maxOutputTokens:runtime.configuration[role].max_output_tokens};
  // Local admission failures must not create an ambiguous paid-attempt receipt.
  validateStep(request,model);
  await paidAgentStep(dependencies.attempts, { identity, turn: null, runtime, role, signal,...(sourceKey?{sourceKey}:{}) }, async () => {
    const response = await model.step(request, signal, async () => {});
    const call = response.toolCalls[0];
    const parsed = call?.name === name && response.toolCalls.length === 1 ? schema.safeParse(call.input) : undefined;
    if (!parsed?.success) throw new StepFailure('invalid_response', response.usage);
    output = parsed.data; return response;
  });
  if (output === undefined) throw new StepFailure('invalid_response');
  return output;
}
