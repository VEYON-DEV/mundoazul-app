// Configuración simulada del agente para el adaptador de desarrollo. Sigue agentConfigurationSchema.
const llm = (model_id, max_output_tokens, max_context_tokens = 147_456) => ({ model_id, reasoning: 'auto', max_output_tokens, temperature: null, max_context_tokens });
const speech = { images: false, streaming: false, tools: false, structured_output: false, reasoning_efforts: [], default_reasoning: null,
  max_output_tokens: 8192, context_tokens: 262_144, temperature: false };

export const CONFIGURATION = {
  providers: [
    { id: 'anthropic', label: 'Anthropic', adapter: 'anthropic', base_url: 'https://api.anthropic.com/v1', credential_ref: 'anthropic', enabled: true },
    { id: 'google', label: 'Google', adapter: 'google', base_url: 'https://generativelanguage.googleapis.com/v1beta', credential_ref: 'google', enabled: true },
    { id: 'groq', label: 'Groq', adapter: 'groq', base_url: 'https://api.groq.com/openai/v1', credential_ref: 'groq', enabled: true },
    { id: 'fish', label: 'Fish Audio', adapter: 'fish', base_url: 'https://api.fish.audio', credential_ref: 'fish', enabled: true },
    { id: 'openai', label: 'OpenAI', adapter: 'openai-responses', base_url: 'https://api.openai.com/v1', credential_ref: 'openai', enabled: false },
  ],
  models: [
    { id: 'anthropic', label: 'Claude Haiku 5.5', provider_id: 'anthropic', remote_id: 'claude-haiku-5-5', roles: ['conversation', 'curator', 'checkpoint', 'avatar'],
      capabilities: { images: true, streaming: true, tools: true, structured_output: true, reasoning_efforts: ['none', 'low', 'medium', 'high'],
        default_reasoning: 'none', max_output_tokens: 8192, context_tokens: 1_000_000, temperature: false },
      pricing: { currency: 'USD', components: [
        { unit: 'inputTokens', price: 1, per: 1_000_000, minimum: 0, increment: 1 },
        { unit: 'outputTokens', price: 5, per: 1_000_000, minimum: 0, increment: 1 }],
      source_url: 'https://www.anthropic.com/pricing', checked_at: '2026-10-20T00:00:00Z' } },
    { id: 'google', label: 'Gemini 3.5 Flash Lite', provider_id: 'google', remote_id: 'gemini-3.5-flash-lite', roles: ['conversation', 'curator', 'checkpoint', 'avatar'],
      capabilities: { images: true, streaming: true, tools: true, structured_output: true, reasoning_efforts: ['none', 'low', 'medium', 'high'],
        default_reasoning: 'none', max_output_tokens: 8192, context_tokens: 1_000_000, temperature: true }, pricing: null,
      lifecycle: { state: 'deprecated', replacement_model_id: 'anthropic', reason: 'El proveedor anunció su retiro.', changed_at: '2026-10-15T00:00:00Z' } },
    { id: 'groq-whisper', label: 'Whisper en Groq', provider_id: 'groq', remote_id: 'whisper-large-v3-turbo', roles: ['stt'], capabilities: speech, pricing: null },
    { id: 'fish-speech', label: 'Fish Audio S1', provider_id: 'fish', remote_id: 's1', roles: ['tts'], capabilities: speech, pricing: null },
  ],
  conversation: llm('anthropic', 1024), curator: llm('anthropic', 2048), checkpoint: llm('anthropic', 2048), avatar: llm('google', 4096),
  stt: { model_id: 'groq-whisper', language: 'es' },
  tts: { model_id: 'fish-speech', voice_id: 'voz-flavio-peru', style: 'neutral' },
  editorial: {
    instructions: 'Eres el acompañante de MundoAzul. Hablas con personas mayores en español del Perú, con frases cortas y cálidas.\nNunca inventes datos personales; si no recuerdas algo, dilo.',
    skills: [
      { key: 'world-navigation', description: 'Cómo abrir islas, pantallas y actividades.', body: 'Usa world_visit, screen_open y activity_open solo cuando la persona lo pida.' },
      { key: 'phone-guidance', description: 'Guía por voz para WhatsApp.', body: 'Explica un paso a la vez y espera confirmación antes del siguiente.' },
    ],
  },
  tools: [{ name: 'phone_guide', enabled: false, reason: 'Pausa mientras revisamos el guion de WhatsApp.', changed_at: '2026-10-27T15:00:00Z' }],
};

export const CREDENTIALS = [
  { ref: 'anthropic', available: true, adapters: ['anthropic'], allowed_origins: ['https://api.anthropic.com'] },
  { ref: 'google', available: true, adapters: ['google'], allowed_origins: ['https://generativelanguage.googleapis.com'] },
  { ref: 'groq', available: true, adapters: ['groq'], allowed_origins: ['https://api.groq.com'] },
  { ref: 'fish', available: true, adapters: ['fish'], allowed_origins: ['https://api.fish.audio'] },
  { ref: 'openai', available: false, adapters: ['openai-responses', 'openai-chat'], allowed_origins: ['https://api.openai.com'] },
];

const description = {
  runtime_load_skill: 'Lee una guía antes de usar sus herramientas.', world_visit: 'Solicita visitar una isla abierta.',
  activity_open: 'Solicita abrir una actividad publicada.', screen_open: 'Solicita abrir una pantalla de MundoAzul.',
  phone_guide: 'Guía por voz sobre WhatsApp, sin operar otra app.', recordar: 'Busca citas literales de esta persona.',
  preparar_trabajo: 'Prepara una explicación en segundo plano.', consultar_trabajos: 'Consulta preparaciones y sus resultados.',
  cancelar_trabajo: 'Cancela una preparación por su alias.',
};
export const TOOLS = Object.entries(description).map(([name, text]) => ({ name, label: name, description: text, input_summary: text,
  background: name === 'preparar_trabajo', default_enabled: true, requires: name.startsWith('phone_') ? ['phone-guidance']
    : ['world_visit', 'screen_open', 'activity_open'].includes(name) ? ['world-navigation'] : [], deadline_ms: 3000,
  interruption: ['preparar_trabajo', 'cancelar_trabajo'].includes(name) ? 'completes' : 'cancels' }));

export const VOICES = [
  { id: 'voz-flavio-peru', label: 'Flavio · Perú', provider_id: 'fish', language: 'es-PE', sample: 'unavailable' },
  { id: 'voz-camila-peru', label: 'Camila · Perú', provider_id: 'fish', language: 'es-PE', sample: 'unavailable' },
];
