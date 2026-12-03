import type { AnthropicLanguageModelOptions } from '@ai-sdk/anthropic';
import type { JSONValue } from 'ai';
import type { LanguageProvider, LanguageReasoning } from '../engine/model.js';

/** Hidden adaptive thinking avoids Haiku's planning text leaking into spoken replies. */
export function languageOptions(provider: LanguageProvider, reasoning: LanguageReasoning = provider === 'together' ? 'none' : 'low', protocol: 'responses' | 'chat' = 'responses', temperature?: number, nativeContinuation = false): {
  temperature?: number; reasoning?: LanguageReasoning; providerOptions?: Record<string, Record<string, JSONValue>>;
} {
  if (provider === 'openai') return {
    ...(reasoning === 'none' ? { temperature: temperature ?? 0.6 } : {}),
    providerOptions: { openai: { store: false, reasoningEffort: reasoning, parallelToolCalls: false,
      ...(protocol === 'responses' ? { forceReasoning: true, reasoningSummary: null, include: ['reasoning.encrypted_content'] } : {}),
    } },
  };
  // The installed Google SDK maps effort to each model family's native budget/level parameter.
  if (provider === 'google') return { reasoning, ...(temperature === undefined ? {} : { temperature }),
    providerOptions: { google: { thinkingConfig: { includeThoughts: false } } } };
  if (reasoning === 'minimal') throw new Error('Invalid provider reasoning');
  if (provider === 'groq') {
    if (reasoning !== 'low' && reasoning !== 'medium' && reasoning !== 'high') throw new Error('Invalid Groq reasoning');
    return { temperature: temperature ?? 0.6, providerOptions: { groq: { reasoningEffort: reasoning } } };
  }
  if (provider === 'anthropic') return { providerOptions: { anthropic: {
    thinking: reasoning === 'none' ? { type: 'disabled' } : { type: 'adaptive', display: 'omitted',
      // Domain steps may compact context, load guides or close the tool catalog. Let
      // Anthropic discard reasoning bound to an old prefix, keeping tool calls/results.
      ...(nativeContinuation ? { blockBinding: { prefixMismatchBehavior: 'drop_block' } } : {}),
    },
    effort: reasoning === 'none' ? 'low' : reasoning, disableParallelToolUse: true,
  } satisfies AnthropicLanguageModelOptions } };
  if (reasoning !== 'none') throw new Error('Invalid Together reasoning');
  return { temperature: temperature ?? 0.6 };
}
