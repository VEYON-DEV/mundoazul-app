import { describe, expect, it } from 'vitest';
import { compileToolSet, supportsAnthropicStrict, supportsOpenAIStrict } from '../src/agent-runtime/providers/tool-declarations.js';

const closed = { type: 'object', properties: { name: { type: 'string' } }, required: ['name'], additionalProperties: false };

describe('provider-specific strict tool admission', () => {
  it('does not mark optional, nested optional or root union schemas as OpenAI-compatible strict',()=>{
    expect(supportsOpenAIStrict(closed)).toBe(true);
    expect(supportsOpenAIStrict({...closed,required:[]})).toBe(false);
    expect(supportsOpenAIStrict({...closed,properties:{name:{...closed,required:[]}}})).toBe(false);
    expect(supportsOpenAIStrict({anyOf:[closed,closed]})).toBe(false);
    const declaration={name:'read',description:'Consulta.',parameters:{...closed,required:[]},bytes:100};
    for(const provider of ['openai','groq','together'] as const)expect(compileToolSet([declaration],provider).read?.strict).toBe(false);
  });
  it('keeps supported closed objects, optional fields and primitive enums strict', () => {
    expect(supportsAnthropicStrict(closed)).toBe(true);
    expect(supportsAnthropicStrict({ ...closed, required: [], properties: { name: { type: 'string', enum: ['a', 'b'] } } })).toBe(true);
    expect(supportsAnthropicStrict({ type: 'array', minItems: 1, items: closed })).toBe(true);
  });
  it.each([
    { type: 'array', maxItems: 20, items: { type: 'string' } },
    { type: 'array', minItems: 2, items: { type: 'string' } },
    { type: 'string', minLength: 1 }, { type: 'number', maximum: 3 },
    { type: 'string', pattern: '\\bword\\b' }, { type: 'object', additionalProperties: true },
    { $ref: '#/recursive' }, { type: 'string', enum: [{}] },
    { anyOf: [closed, { type: 'string', maxLength: 10 }] },
  ])('uses ordinary validated tool calls for a schema outside the grammar subset: %j', schema => {
    expect(supportsAnthropicStrict(schema)).toBe(false);
  });
  it('does not confuse a field name with a schema keyword and does not share provider policy in cache', () => {
    expect(supportsAnthropicStrict({ ...closed, properties: { maxItems: { type: 'string' } } })).toBe(true);
    const declarations = [{ name: 'note', description: 'Nota.', parameters: { ...closed,
      properties: { name: { type: 'string', maxLength: 40 } } }, bytes: 200 }];
    const before = JSON.stringify(declarations);
    const anthropic = compileToolSet(declarations, 'anthropic');
    const google = compileToolSet(declarations, 'google');
    expect(anthropic.note?.strict).toBe(false);
    expect(google.note?.strict).toBe(true);
    expect(compileToolSet(declarations, 'anthropic')).toBe(anthropic);
    expect(compileToolSet(declarations, 'google')).toBe(google);
    expect(JSON.stringify(declarations)).toBe(before);
  });
});
