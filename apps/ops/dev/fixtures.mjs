// Datos simulados SOLO para el adaptador de desarrollo (dev/mock-api.mjs). Nunca se empaquetan en la app.
// Cubren estados normales, largos, vacíos, desconocidos y de error para la prueba visual.
import { createHash } from 'node:crypto';

export const uuid = seed => {
  const hex = createHash('sha256').update(String(seed)).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
};
const now = Date.now();
const at = minutesAgo => new Date(now - minutesAgo * 60_000).toISOString();
const plus = (iso, ms) => new Date(Date.parse(iso) + ms).toISOString();
const DIGEST = 'a'.repeat(64);
// Tiempos como los mide el servidor: la generación no incluye dictado (sin métrica por turno) ni reproducción.
const GENERATION = { llm_first_token_ms: 620, llm_complete_ms: 1880, total_ms: 1881 };

function turn(user, index, cursor, created, extra = {}) {
  const id = uuid(`${user}-turn-${index}`);
  const facts = { id, client_turn_id: uuid(`${user}-client-${index}`), context_epoch: 1, generation: 1, source_cursor: cursor,
    status: 'completed', surface: 'app', interrupted_turn_id: null, playback_status: 'completed', heard_ms: 4200, interrupted: false,
    completed_text: null, runtime_digest: DIGEST, created_at: created, finished_at: plus(created, 6100), generated_at: plus(created, 1900),
    // La petición de audio llega a los ~0.9 s, después del primer token; el servidor ofrece el primer bloque 520 ms más tarde.
    audio_sent_at: plus(created, 1400), metrics: { ...GENERATION, tts_first_audio_ms: 520 }, ...extra };
  // La duración solo sale de un recibo completo y medido; nunca del reloj.
  return { ...facts, audio_duration_ms: facts.playback_status === 'completed' ? facts.heard_ms : null };
}
const message = (t, role, content, extra = {}) => ({ id: uuid(`${t.id}-${role}`), turn_id: t.id, role, content, is_partial: false,
  created_at: plus(t.created_at, role === 'user' ? 0 : 1900), ...extra });
const activity = (t, ordinal, name, status, input, result) => ({ id: uuid(`${t.id}-act-${ordinal}`), turn_id: t.id, step: 1, ordinal, name,
  call: { id: `call_${ordinal}`, name, input }, result, status, created_at: plus(t.created_at, 900), finished_at: status === 'unknown' ? null : plus(t.created_at, 1400) });
const attempt = (t, operation, amount, extra = {}) => ({ id: uuid(`${t.id}-${operation}`), turn_id: t.id, operation, status: 'completed',
  provider_id: operation === 'tts' ? 'fish' : operation === 'stt' ? 'groq' : 'anthropic',
  remote_id: operation === 'tts' ? 's1' : operation === 'stt' ? 'whisper-large-v3-turbo' : 'claude-haiku-5-5', runtime_digest: DIGEST,
  usage: operation === 'conversation' ? { inputTokens: 18_204, outputTokens: 96 } : {}, amount, currency: 'USD', duration_ms: 1880,
  first_output_ms: 620, failure_code: null, created_at: plus(t.created_at, 500), finished_at: plus(t.created_at, 2400), ...extra });

// Rosa: hilo normal con herramientas, interrupción, fallo, resumen, recuerdos y trabajos.
const rosaTurns = [
  turn('rosa', 1, 1, at(52)), turn('rosa', 2, 2, at(48)), turn('rosa', 3, 4, at(31), { playback_status: 'interrupted', heard_ms: 2300, interrupted: true, completed_text: 'Claro, Rosa. Para mandar una foto por WhatsApp' }),
  turn('rosa', 4, 5, at(30), { status: 'failed', generated_at: null, audio_sent_at: null, playback_status: 'pending', heard_ms: null, interrupted: null, metrics: {} }),
  turn('rosa', 5, 6, at(12), { playback_status: 'pending', heard_ms: null, interrupted: null, audio_sent_at: null, metrics: { llm_first_token_ms: 700 } }),
];
rosaTurns[2].interrupted_turn_id = rosaTurns[1].id;
const rosaMessages = [
  message(rosaTurns[0], 'user', '¿Cómo sale la lava de un volcán?'), message(rosaTurns[0], 'assistant', 'La lava es roca derretida que sube desde muy adentro de la Tierra y sale por una abertura llamada cráter.'),
  message(rosaTurns[1], 'user', 'Ábreme la actividad de caminar'), message(rosaTurns[1], 'assistant', 'Listo, abrí la caminata suave. Empecemos cuando quieras.'),
  message(rosaTurns[2], 'user', 'Ayúdame a mandar una foto a mi hija'), message(rosaTurns[2], 'assistant', 'Claro, Rosa. Para mandar una foto por WhatsApp, abre el chat de tu hija y toca el clip.', { is_partial: true }),
  message(rosaTurns[3], 'user', 'Y después qué hago'),
  message(rosaTurns[4], 'user', '¿Te acuerdas de lo que te conté de mi nieta?'), message(rosaTurns[4], 'assistant', 'Sí: me contaste que tu nieta Valeria empezó clases de piano el lunes.'),
];
const rosaActivities = [
  activity(rosaTurns[1], 1, 'activity_open', 'completed', { activity_id: 'caminata-suave' }, { opened: true, screen: 'actividad/caminata-suave' }),
  activity(rosaTurns[1], 2, 'runtime_load_skill', 'unknown', { key: 'world-navigation' }, null),
  activity(rosaTurns[4], 1, 'recordar', 'completed', { query: 'nieta' }, { quotes: ['Mi nieta Valeria empezó piano el lunes.'] }),
];
const rosaEvents = [{ id: uuid('rosa-ev-1'), provenance: 'app_activity', source_key: 'activity:caminata', content: 'Rosa terminó la caminata suave (12 minutos).', source_cursor: 3, created_at: at(40) }];

// Largo: muchos turnos (paginación), textos y JSON largos.
const longName = 'Juan Carlos de la Cruz Mamani Villanueva, nombre muy largo para probar cortes';
const longTurns = Array.from({ length: 64 }, (_, index) => turn('largo', index + 1, index + 1, at(600 - index * 8)));
const longMessages = longTurns.flatMap((t, index) => [
  message(t, 'user', index === 63 ? 'Te cuento algo largo: '.concat('mi barrio tenía una panadería donde hacían pan de yema cada mañana y todos los vecinos hacían cola desde las seis. '.repeat(6)) : `Pregunta número ${index + 1}`),
  message(t, 'assistant', index === 63 ? 'Qué recuerdo tan bonito. '.repeat(18) : `Respuesta ${index + 1}`),
]);
const longActivities = [activity(longTurns[63], 1, 'consultar_trabajos', 'failed', { filtro: 'todos', incluir: Array.from({ length: 30 }, (_, i) => `campo_${i}`) },
  { error: 'timeout', detalle: 'x'.repeat(900), lista: Array.from({ length: 40 }, (_, i) => ({ indice: i, valor: `elemento-${i}` })) })];

// Ana: resumen bloqueado porque el último resumen quedó con resultado desconocido (para el reintento explícito).
const anaTurns = [turn('ana', 1, 1, at(180)), turn('ana', 2, 2, at(170)), turn('ana', 3, 3, at(95))];
const anaMessages = [
  message(anaTurns[0], 'user', 'Cuéntame otra vez cómo regar mis plantas'), message(anaTurns[0], 'assistant', 'Riégalas temprano, cuando la tierra esté seca al tocarla.'),
  message(anaTurns[1], 'user', '¿Y las suculentas?'), message(anaTurns[1], 'assistant', 'Las suculentas necesitan poca agua: una vez por semana basta.'),
  message(anaTurns[2], 'user', 'Gracias, mañana te cuento cómo me fue'), message(anaTurns[2], 'assistant', 'Me encantará saberlo, Ana.'),
];

// Lucía: un turno por cada recibo de reproducción. La salida de audio del servidor es un hecho aparte de la reproducción.
const luciaTurns = [
  turn('lucia', 1, 1, at(75), { completed_text: 'Buenos días, Lucía. Hoy toca regar el huerto.' }),
  turn('lucia', 2, 2, at(70), { surface: 'internal', heard_ms: null, completed_text: 'Martín, tu hijo, llamó ayer por la tarde y dejó saludos.' }),
  turn('lucia', 3, 3, at(64), { playback_status: 'interrupted', heard_ms: null, interrupted: true, completed_text: 'Para ver tus fotos, abre la galería.' }),
  turn('lucia', 4, 4, at(58), { surface: 'internal', playback_status: 'not_played', heard_ms: 0, audio_sent_at: null, metrics: GENERATION }),
  // Desde una versión anterior de la app (otro teléfono): se ofreció la respuesta, sin recibo de reproducción.
  turn('lucia', 5, 5, at(30), { playback_status: 'legacy_unconfirmed', heard_ms: null }),
  turn('lucia', 6, 6, at(9), { playback_status: 'pending', heard_ms: null, interrupted: null, finished_at: null }),
];
const luciaMessages = [
  message(luciaTurns[0], 'user', '¿Qué toca hoy?'), message(luciaTurns[0], 'assistant', 'Buenos días, Lucía. Hoy toca regar el huerto.'),
  message(luciaTurns[1], 'assistant', 'Martín, tu hijo, llamó ayer por la tarde y dejó saludos.'),
  message(luciaTurns[2], 'user', '¿Cómo veo mis fotos?'), message(luciaTurns[2], 'assistant', 'Para ver tus fotos, abre la galería. Luego toca la foto que quieras agrandar.'),
  message(luciaTurns[3], 'assistant', 'Ya está lista la explicación sobre las vacunas de este año.'),
  message(luciaTurns[4], 'user', '¿Cómo subo el volumen?'), message(luciaTurns[4], 'assistant', 'Presiona el botón de arriba, al costado del teléfono.'),
  message(luciaTurns[5], 'user', '¿Mañana llueve?'), message(luciaTurns[5], 'assistant', 'Según el pronóstico, mañana habrá lloviznas por la tarde.'),
];

export const CONTACTS = [
  { id: 'u-rosa', name: 'Rosa Quispe Huamán', conversation_id: uuid('conv-rosa'), context_epoch: 1, turns: rosaTurns.length, last_activity_at: at(12) },
  { id: 'u-largo', name: longName, conversation_id: uuid('conv-largo'), context_epoch: 1, turns: longTurns.length, last_activity_at: at(96) },
  { id: 'u-vacia', name: 'Elena Torres', conversation_id: uuid('conv-vacia'), context_epoch: 2, turns: 0, last_activity_at: at(60 * 30) },
  { id: 'u-errores', name: 'Mario Flores (estados de error)', conversation_id: uuid('conv-err'), context_epoch: 1, turns: 1, last_activity_at: at(60 * 26) },
  { id: 'u-bloqueada', name: 'Ana Ríos (resumen bloqueado)', conversation_id: uuid('conv-ana'), context_epoch: 1, turns: anaTurns.length, last_activity_at: at(95) },
  { id: 'u-voz', name: 'Lucía Mamani (recibos de voz)', conversation_id: uuid('conv-lucia'), context_epoch: 1, turns: luciaTurns.length, last_activity_at: at(9) },
];

const errTurn = turn('err', 1, 1, at(60 * 26), { runtime_digest: null, audio_sent_at: null, metrics: {} });
export const THREADS = {
  'u-rosa': { turns: rosaTurns, messages: rosaMessages, activities: rosaActivities, context_events: rosaEvents },
  'u-largo': { turns: longTurns, messages: longMessages, activities: longActivities, context_events: [] },
  'u-vacia': { turns: [], messages: [], activities: [], context_events: [] },
  'u-errores': { turns: [errTurn], messages: [message(errTurn, 'user', 'Hola'), message(errTurn, 'assistant', 'Hola, Mario.')], activities: [], context_events: [] },
  'u-bloqueada': { turns: anaTurns, messages: anaMessages, activities: [], context_events: [] },
  'u-voz': { turns: luciaTurns, messages: luciaMessages, activities: [], context_events: [] },
};

export function turnExtras(t) {
  const trace = [
    { id: uuid(`${t.id}-tr-1`), kind: 'stt.final', step: null, elapsed_ms: 410, created_at: plus(t.created_at, 410), payload_state: 'expired', payload: null, expires_at: plus(t.created_at, 86_400_000) },
    { id: uuid(`${t.id}-tr-2`), kind: 'provider.request', step: 1, elapsed_ms: 500, created_at: plus(t.created_at, 500), payload_state: 'recorded', payload: null, expires_at: plus(t.created_at, 86_400_000) },
    { id: uuid(`${t.id}-tr-3`), kind: 'audio.first_sent', step: 1, elapsed_ms: 800, created_at: plus(t.created_at, 800), payload_state: 'unavailable', payload: null, expires_at: null },
  ];
  const attempts = t.status === 'failed' ? [attempt(t, 'stt', '0.000412'), attempt(t, 'conversation', null, { status: 'failed', failure_code: 'provider_timeout', usage: {} })]
    : [attempt(t, 'stt', '0.000412'), attempt(t, 'conversation', '0.0031'), attempt(t, 'tts', t.id === rosaTurns[4].id ? null : '0.000845')];
  const inputs = [{ id: uuid(`${t.id}-in-1`), step: 1, runtime_digest: DIGEST, created_at: plus(t.created_at, 450),
    tools: [], events: t.source_cursor === 4 ? [{ event_id: rosaEvents[0].id, model_role: 'user', content: rosaEvents[0].content }] : [] }];
  return { trace, attempts, inputs };
}

export const MEMORY = {
  'u-rosa': { checkpoint: { revision: 3, summary: 'Rosa vive en Arequipa, le gusta caminar por las mañanas y está aprendiendo a usar WhatsApp para hablar con su hija Carmen. Su nieta Valeria empezó clases de piano.',
    through_cursor: 3, context_epoch: 1, pressure_target: 96_000, pressure_evidence: { estimated_input_tokens: 101_240, estimator: 'chars/3.6', measured_at: at(35), available_input: 139_264, decision: 'requested' },
    blocked_reason: null, updated_at: at(34), literal_entries: 3, pending_curator: 1 },
  memories: [
    { id: uuid('m1'), quote: 'Mi nieta Valeria empezó piano el lunes.', source_turn_id: rosaTurns[4].id, occurred_at: at(12), saved_at: at(11), tier: 'recent' },
    { id: uuid('m2'), quote: 'Me gusta caminar temprano, antes de que haga calor.', source_turn_id: rosaTurns[0].id, occurred_at: at(52), saved_at: at(50), tier: 'archive' },
  ] },
  'u-largo': { checkpoint: { revision: 0, summary: null, through_cursor: 0, context_epoch: 1, pressure_target: null, pressure_evidence: null,
    blocked_reason: 'El presupuesto de entrada es menor a 128 000 tokens (budget_too_small).', updated_at: at(96), literal_entries: 64, pending_curator: 64 }, memories: [] },
  'u-vacia': { checkpoint: { revision: 0, summary: null, through_cursor: 0, context_epoch: 2, pressure_target: null, pressure_evidence: null,
    blocked_reason: null, updated_at: at(60 * 30), literal_entries: 0, pending_curator: 0 }, memories: [] },
  'u-bloqueada': { checkpoint: { revision: 2, summary: 'Ana vive en Miraflores y cuida plantas en su balcón; pregunta seguido cómo regarlas.',
    through_cursor: 1, context_epoch: 1, pressure_target: 96_000, pressure_evidence: { estimated_input_tokens: 99_870, estimator: 'chars/3.6',
      measured_at: at(121), available_input: 139_264, decision: 'requested' },
    blocked_reason: 'checkpoint_job_not_running', updated_at: at(118), literal_entries: 2, pending_curator: 0 },
  memories: [{ id: uuid('m-ana'), quote: 'Las suculentas de mi balcón son de mi mamá.', source_turn_id: anaTurns[1].id, occurred_at: at(170), saved_at: at(169), tier: 'recent' }] },
  'u-voz': { checkpoint: { revision: 0, summary: null, through_cursor: 0, context_epoch: 1, pressure_target: null, pressure_evidence: null,
    blocked_reason: null, updated_at: at(75), literal_entries: 5, pending_curator: 0 }, memories: [] },
};

const job = (seed, extra) => ({ id: uuid(seed), alias: `explicar-${seed}`, kind: 'assistant.prepare', label: 'Explicación: volcanes', status: 'completed', context_epoch: 1,
  origin_turn_id: rosaTurns[0].id, attempt_count: 1, max_attempts: 3, created_at: at(51), run_after: at(51), started_at: at(51), finished_at: at(50),
  failure_code: null, result: 'Explicación lista: la lava es roca derretida que sale por el cráter.', runtime_digest: DIGEST, queue_ms: 416, run_ms: 27_000, ...extra });
const rosaJobs = [job('volcanes', {}), job('piano', { label: 'Resumen de contexto', kind: 'checkpoint.compact', status: 'running', finished_at: null, result: null, run_ms: null, origin_turn_id: null })];
const rosaJobEvents = [{ id: uuid('je1'), job_id: rosaJobs[0].id, kind: 'completed', fact: 'La explicación quedó lista.', created_at: at(50) }];
// Entregas en voz de Lucía: confirmada sin medir (turno 2) y cerrada con 0 s porque se mostró sin voz automática (turno 4).
const luciaJobs = [
  job('lucia-llamada', { alias: 'avisar-llamada', label: 'Aviso: llamada de Martín', origin_turn_id: luciaTurns[0].id, created_at: at(72), run_after: at(72),
    started_at: at(72), finished_at: at(71), result: 'Martín llamó ayer por la tarde y dejó saludos.' }),
  job('lucia-vacunas', { alias: 'explicar-vacunas', label: 'Explicación: vacunas', origin_turn_id: luciaTurns[0].id, created_at: at(60), run_after: at(60),
    started_at: at(60), finished_at: at(59), result: 'Explicación lista sobre las vacunas de este año.' }),
];
const luciaJobEvents = luciaJobs.map((item, index) => ({ id: uuid(`je-lucia-${index}`), job_id: item.id, kind: 'completed', fact: 'El resultado quedó listo.', created_at: item.finished_at }));
const voiceDelivery = (seed, event, reentry, heard_ms) => ({ id: uuid(seed), event_id: event.id, channel: 'avatar_speech', status: 'completed', heard_ms,
  created_at: event.created_at, started_at: reentry.created_at, completed_at: reentry.finished_at, reentry_turn_id: reentry.id });

export const BACKGROUND = {
  'u-rosa': { jobs: rosaJobs, events: rosaJobEvents, deliveries: [
    { id: uuid('d1'), event_id: rosaJobEvents[0].id, channel: 'app_card', status: 'completed', heard_ms: null, created_at: at(50), started_at: at(50), completed_at: at(49), reentry_turn_id: null },
    { id: uuid('d2'), event_id: rosaJobEvents[0].id, channel: 'avatar_speech', status: 'completed', heard_ms: 5100, created_at: at(50), started_at: at(49), completed_at: at(49), reentry_turn_id: null }] },
  'u-largo': { jobs: [], events: [], deliveries: [] },
  'u-vacia': { jobs: [], events: [], deliveries: [] },
  // El último resumen perdió su ejecución: resultado desconocido, nunca se repite solo.
  'u-bloqueada': { jobs: [job('ana-resumen', { alias: 'resumen-1', kind: 'checkpoint.compact', label: 'Resumen de contexto', status: 'unknown',
    origin_turn_id: anaTurns[2].id, created_at: at(122), run_after: at(122), started_at: at(121), finished_at: at(118), failure_code: 'worker_lease_expired',
    result: null, run_ms: null })], events: [], deliveries: [] },
  'u-voz': { jobs: luciaJobs, events: luciaJobEvents, deliveries: [
    { id: uuid('d-lucia-card'), event_id: luciaJobEvents[0].id, channel: 'app_card', status: 'completed', heard_ms: null, created_at: at(71), started_at: at(71), completed_at: at(71), reentry_turn_id: null },
    voiceDelivery('d-lucia-voz', luciaJobEvents[0], luciaTurns[1], null),
    voiceDelivery('d-lucia-sin-voz', luciaJobEvents[1], luciaTurns[3], 0)] },
};

export const COSTS = {
  'u-rosa': { attempts: 14, unknown_attempts: 1, known_amount: '0.0218', total_amount: null, currency: 'USD',
    operations: [{ operation: 'conversation', attempts: 5, unknown_attempts: 0, known_amount: '0.0155', total_amount: '0.0155' },
      { operation: 'stt', attempts: 5, unknown_attempts: 0, known_amount: '0.00206', total_amount: '0.00206' },
      { operation: 'tts', attempts: 4, unknown_attempts: 1, known_amount: '0.004235', total_amount: null }], coverage: { complete: true, reason: null } },
  'u-largo': { attempts: 192, unknown_attempts: 0, known_amount: '0.6312', total_amount: null, currency: 'USD', operations: [
    { operation: 'conversation', attempts: 64, unknown_attempts: 0, known_amount: '0.5', total_amount: '0.5' }],
    coverage: { complete: false, reason: 'La cuenta existía antes del registro de costos del motor; puede haber uso anterior sin registrar.' } },
  'u-vacia': { attempts: 0, unknown_attempts: 0, known_amount: '0', total_amount: '0', currency: 'USD', operations: [], coverage: { complete: true, reason: null } },
  'u-bloqueada': { attempts: 10, unknown_attempts: 1, known_amount: '0.013071', total_amount: null, currency: 'USD', operations: [
    { operation: 'conversation', attempts: 3, unknown_attempts: 0, known_amount: '0.0093', total_amount: '0.0093' },
    { operation: 'stt', attempts: 3, unknown_attempts: 0, known_amount: '0.001236', total_amount: '0.001236' },
    { operation: 'tts', attempts: 3, unknown_attempts: 0, known_amount: '0.002535', total_amount: '0.002535' },
    { operation: 'checkpoint', attempts: 1, unknown_attempts: 1, known_amount: '0', total_amount: null }], coverage: { complete: true, reason: null } },
  'u-voz': { attempts: 15, unknown_attempts: 0, known_amount: '0.021785', total_amount: '0.021785', currency: 'USD', operations: [
    { operation: 'conversation', attempts: 5, unknown_attempts: 0, known_amount: '0.0155', total_amount: '0.0155' },
    { operation: 'stt', attempts: 5, unknown_attempts: 0, known_amount: '0.00206', total_amount: '0.00206' },
    { operation: 'tts', attempts: 5, unknown_attempts: 0, known_amount: '0.004225', total_amount: '0.004225' }], coverage: { complete: true, reason: null } },
};
