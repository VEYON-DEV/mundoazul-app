import { describe, expect, it } from 'vitest';
import { agentConfigurationSchema, type AgentConfiguration } from '@mundoazul/shared';
import { applySection, canonical, readSection, roleSummary, sameValue, slotLimits, validate } from '../src/features/agent/config-draft';
import { reasonError } from '../src/lib/reason';
// La configuración del adaptador de desarrollo también sirve de documento válido de ejemplo.
import { CONFIGURATION } from '../dev/config-fixture.mjs';

const config: AgentConfiguration = agentConfigurationSchema.parse(CONFIGURATION);

describe('secciones del documento', () => {
  it('reemplaza una sola sección y conserva el resto de la última lectura', () => {
    const next = applySection(config, 'instructions', 'Nuevo texto');
    expect(next.editorial.instructions).toBe('Nuevo texto');
    expect(next.editorial.skills).toBe(config.editorial.skills);
    expect(next.conversation).toBe(config.conversation);
  });

  it('lee y escribe el catálogo como proveedores y modelos juntos', () => {
    const catalog = readSection(config, 'catalog') as Pick<AgentConfiguration, 'providers' | 'models'>;
    expect(catalog.models).toHaveLength(config.models.length);
    expect(applySection(config, 'catalog', { ...catalog, providers: catalog.providers.slice(0, 1) }).providers).toHaveLength(1);
  });

  it('compara sin depender del orden de las claves', () => {
    expect(canonical({ b: 1, a: { d: 2, c: 3 } })).toBe(canonical({ a: { c: 3, d: 2 }, b: 1 }));
    expect(sameValue(config.tools, structuredClone(config.tools))).toBe(true);
  });
});

describe('validación previa con el esquema compartido', () => {
  it('acepta el documento de ejemplo', () => {
    expect(validate(config)).toEqual([]);
  });

  it('señala el campo inválido con su ruta', () => {
    const issues = validate(applySection(config, 'conversation', { ...config.conversation, max_output_tokens: 9000 }));
    expect(issues[0]?.path).toBe('conversation.max_output_tokens');
  });

  it('exige un motivo de 1 a 280 caracteres', () => {
    expect(reasonError('  ')).not.toBeNull();
    expect(reasonError('x'.repeat(281))).not.toBeNull();
    expect(reasonError('Bajar costo del curador')).toBeNull();
  });
});

describe('límites del rol según el modelo', () => {
  it('ofrece solo los esfuerzos del modelo más auto y respeta los topes', () => {
    const model = config.models.find(item => item.id === 'anthropic');
    const limits = slotLimits(model);
    expect(limits.efforts).toEqual(['auto', 'none', 'low', 'medium', 'high']);
    expect(limits.maxOutput).toBe(8192);
    expect(limits.maxContext).toBe(262_144);
    expect(limits.temperature).toBe(false);
  });

  it('resume cada rol en una línea', () => {
    expect(roleSummary(config, 'stt')).toBe('Whisper en Groq · idioma es');
    expect(roleSummary(config, 'conversation')).toContain('Claude Haiku 5.5');
  });
});
