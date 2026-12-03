import { jsonSchema, type JSONSchema7, type ToolSet } from 'ai';
import type { LanguageProvider, TurnTool } from '../engine/model.js';

const compiled = new WeakMap<readonly TurnTool[], Map<LanguageProvider, ToolSet>>();
const strictKeywords = new Set(['$schema', 'type', 'properties', 'required', 'additionalProperties', 'items',
  'enum', 'const', 'anyOf', 'allOf', 'default', 'description', 'title', 'format', 'minItems']);
const formats = new Set(['date-time', 'time', 'date', 'duration', 'email', 'hostname', 'uri', 'ipv4', 'ipv6', 'uuid']);
const object = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const primitive = (value: unknown) => value === null || ['string', 'number', 'boolean'].includes(typeof value);

/** Conservative grammar subset. Unsupported constraints still reach the model and remain enforced locally. */
export function supportsAnthropicStrict(schema: unknown): boolean {
  if (!object(schema) || Object.keys(schema).some(key => !strictKeywords.has(key))) return false;
  if (schema.type === 'object' && schema.additionalProperties !== false) return false;
  if ('format' in schema && !formats.has(String(schema.format))) return false;
  if ('minItems' in schema && schema.minItems !== 0 && schema.minItems !== 1) return false;
  if ('enum' in schema && (!Array.isArray(schema.enum) || !schema.enum.every(primitive))) return false;
  if ('const' in schema && !primitive(schema.const)) return false;
  if ('properties' in schema && (!object(schema.properties) || !Object.values(schema.properties).every(supportsAnthropicStrict))) return false;
  if ('items' in schema && !supportsAnthropicStrict(schema.items)) return false;
  for (const key of ['anyOf', 'allOf']) {
    if (key in schema && (!Array.isArray(schema[key]) || !schema[key].every(supportsAnthropicStrict))) return false;
  }
  return true;
}

/** OpenAI-compatible strict objects require every property, recursively. Keep other schemas non-strict. */
export function supportsOpenAIStrict(schema:unknown,root=true):boolean {
  if(!object(schema)||(root&&(schema.type!=='object'||'anyOf' in schema)))return false;
  if(Object.keys(schema).some(key=>!strictKeywords.has(key)))return false;
  if('allOf' in schema)return false;
  if(schema.type==='object') {
    if(schema.additionalProperties!==false||!object(schema.properties))return false;
    const keys=Object.keys(schema.properties),required=schema.required??[];
    if(!Array.isArray(required)||required.length!==keys.length||keys.some(key=>!required.includes(key)))return false;
    if(!Object.values(schema.properties).every(value=>supportsOpenAIStrict(value,false)))return false;
  }
  if('items' in schema&&!supportsOpenAIStrict(schema.items,false))return false;
  if('anyOf' in schema&&(!Array.isArray(schema.anyOf)||!schema.anyOf.every(value=>supportsOpenAIStrict(value,false))))return false;
  if('format' in schema&&!formats.has(String(schema.format)))return false;
  if('enum' in schema&&(!Array.isArray(schema.enum)||!schema.enum.every(primitive)))return false;
  if('const' in schema&&!primitive(schema.const))return false;
  return true;
}

/** Cache by provider as well as the frozen declaration list; grammar support differs across adapters. */
export function compileToolSet(declarations: readonly TurnTool[], provider: LanguageProvider): ToolSet {
  let providers = compiled.get(declarations);
  if (!providers) { providers = new Map(); compiled.set(declarations, providers); }
  const cached = providers.get(provider);
  if (cached) return cached;
  const tools: ToolSet = Object.fromEntries(declarations.map(declaration => [declaration.name, {
    description: declaration.description,
    strict: provider==='anthropic'?supportsAnthropicStrict(declaration.parameters)
      :provider==='google'?true:supportsOpenAIStrict(declaration.parameters),
    inputSchema: jsonSchema(declaration.parameters as JSONSchema7),
  }]));
  providers.set(provider, tools);
  return tools;
}
