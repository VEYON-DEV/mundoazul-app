// Adaptador simulado de DESARROLLO para la prueba visual de Ops sin backend. No llama proveedores ni toca la base.
// Cada respuesta lleva `x-ops-fixture: 1` y la interfaz muestra una franja «Datos simulados de desarrollo».
// Acceso simulado: cualquier contraseña no vacía. El correo elige el caso: lectura@… → viewer, sinrol@… → 403,
// error@… → 401; cualquier otro → admin. GET /api/__mock/expire vence la sesión para probar el reingreso.
// Un motivo de guardado que contenga «conflicto» simula que otra persona guardó antes (409).
// Reintento de resumen (POST …/memory/retry): 409 con las reglas del servidor o con «conflicto» en el motivo;
// con «corte», el trabajo queda en cola pero la conexión se corta antes de responder (resultado incierto).
// GET /api/__mock/reset devuelve memoria y trabajos simulados a su estado inicial.
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { BACKGROUND, CONTACTS, COSTS, MEMORY, THREADS, turnExtras, uuid } from './fixtures.mjs';
import { CONFIGURATION, CREDENTIALS, TOOLS, VOICES } from './config-fixture.mjs';

const PORT = Number(process.env.OPS_MOCK_PORT ?? 3901);
const canonical = value => JSON.stringify(value, (_key, item) => (item && typeof item === 'object' && !Array.isArray(item)
  ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b))) : item));
const digestOf = configuration => createHash('sha256').update(canonical(configuration)).digest('hex');

let current = { configuration: CONFIGURATION, digest: digestOf(CONFIGURATION), revision: 3, updated_at: '2026-10-27T15:00:00.000Z' };
const versions = [
  { revision: 3, digest: current.digest, operator: 'Diego P.', reason: 'Pausar la guía de WhatsApp mientras revisamos el guion.', created_at: current.updated_at, configuration: CONFIGURATION },
  { revision: 2, digest: digestOf({ ...CONFIGURATION, tools: [] }), operator: 'Diego P.', reason: 'Curador con más salida para citas largas.', created_at: '2026-10-25T10:00:00.000Z', configuration: { ...CONFIGURATION, tools: [] } },
  { revision: 1, digest: digestOf({ ...CONFIGURATION, tools: [], curator: { ...CONFIGURATION.curator, max_output_tokens: 1024 } }), operator: null, reason: 'Configuración inicial', created_at: '2026-10-20T09:00:00.000Z',
    configuration: { ...CONFIGURATION, tools: [], curator: { ...CONFIGURATION.curator, max_output_tokens: 1024 } } },
];

function commit(configuration, reason, operator = 'Operador simulado') {
  current = { configuration, digest: digestOf(configuration), revision: current.revision + 1, updated_at: new Date().toISOString() };
  versions.unshift({ revision: current.revision, digest: current.digest, operator, reason, created_at: current.updated_at, configuration });
  return { configuration: current.configuration, digest: current.digest, revision: current.revision, updated_at: current.updated_at };
}

const send = (res, status, body, headers = {}) => {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, no-store', 'x-ops-fixture': '1', ...headers });
  res.end(body === undefined ? '' : JSON.stringify(body));
};
const fail = (res, status, code, message, extra = {}) => send(res, status, { code, message, ...extra });
const isRetryBody = body => body !== null && Object.keys(body).sort().join() === 'acknowledge_cost,expected_revision,reason'
  && Number.isInteger(body.expected_revision) && typeof body.reason === 'string' && body.reason.trim().length >= 1
  && body.reason.trim().length <= 280 && body.acknowledge_cost === true;
const role = req => /ops_mock=([a-z]+)/.exec(req.headers.cookie ?? '')?.[1];
const readBody = req => new Promise(resolve => {
  let raw = '';
  req.on('data', chunk => { raw += chunk; });
  req.on('end', () => { try { resolve(raw ? JSON.parse(raw) : {}); } catch { resolve(null); } });
});

const pristine = structuredClone({ MEMORY, BACKGROUND });
const resetFixtures = () => { Object.assign(MEMORY, structuredClone(pristine.MEMORY)); Object.assign(BACKGROUND, structuredClone(pristine.BACKGROUND)); };
let retries = 0;
/** Encola un resumen nuevo como el servidor, o `null` si el estado no lo permite (409). */
function retryCheckpoint(id, body) {
  const { checkpoint } = MEMORY[id];
  const jobs = BACKGROUND[id].jobs;
  const active = jobs.some(job => job.kind === 'checkpoint.compact' && ['accepted', 'running'].includes(job.status));
  if (body.reason.includes('conflicto') || active || checkpoint.revision !== body.expected_revision || checkpoint.pressure_target === null) return null;
  const created = new Date().toISOString();
  const job = { id: uuid(`retry-${id}-${++retries}`), alias: `resumen-${jobs.length + 1}`, kind: 'checkpoint.compact', label: 'Reintentar resumen de contexto',
    status: 'accepted', context_epoch: checkpoint.context_epoch, origin_turn_id: THREADS[id].turns.at(-1)?.id ?? null, attempt_count: 0, max_attempts: 3,
    created_at: created, run_after: created, started_at: null, finished_at: null, failure_code: null, result: null, runtime_digest: current.digest,
    queue_ms: null, run_ms: null };
  jobs.unshift(job);
  checkpoint.blocked_reason = null;
  return job;
}

function detail(id, before) {
  const thread = THREADS[id];
  const contact = CONTACTS.find(item => item.id === id);
  const eligible = thread.turns.filter(turn => before === null || turn.source_cursor < before);
  const turns = eligible.slice(-50);
  const ids = new Set(turns.map(turn => turn.id));
  return { contact, turns, messages: thread.messages.filter(item => ids.has(item.turn_id)),
    activities: thread.activities.filter(item => ids.has(item.turn_id)).map(item => ({ ...item, result: null, detail_available: true })),
    context_events: thread.context_events, before: eligible.length > 50 ? turns[0].source_cursor : null };
}

async function route(req, res, url) {
  const path = url.pathname;
  if (path === '/api/__mock/reset') { resetFixtures(); return send(res, 200, { reset: true }); }
  if (path === '/api/__mock/expire') return send(res, 200, { expired: true }, { 'set-cookie': 'ops_mock=expired; Path=/; HttpOnly; SameSite=Lax' });
  if (path === '/api/auth/sign-in/email' && req.method === 'POST') {
    const body = await readBody(req);
    if (!body?.email || !body?.password) return fail(res, 400, 'VALIDATION_ERROR', 'Faltan datos');
    if (body.email.startsWith('error')) return fail(res, 401, 'INVALID_EMAIL_OR_PASSWORD', 'Invalid email or password');
    const next = body.email.startsWith('lectura') ? 'viewer' : body.email.startsWith('sinrol') ? 'none' : 'admin';
    return send(res, 200, { redirect: false, token: 'simulado', user: { id: 'u-op', email: body.email } }, { 'set-cookie': `ops_mock=${next}; Path=/; HttpOnly; SameSite=Lax` });
  }
  if (path === '/api/auth/sign-out' && req.method === 'POST') return send(res, 200, { success: true }, { 'set-cookie': 'ops_mock=; Path=/; Max-Age=0' });
  if (!path.startsWith('/api/ops/')) return fail(res, 404, 'not_found', 'No existe');

  const who = role(req);
  if (!who || who === 'expired') return fail(res, 401, 'unauthorized', 'Inicia sesión para entrar a Operación.');
  if (who === 'none') return fail(res, 403, 'forbidden', 'Esta cuenta no tiene acceso a esta operación.');
  const ops = path.slice('/api/ops'.length);
  const write = ['PUT', 'POST'].includes(req.method);
  if (write && (who !== 'admin' || !req.headers.origin)) return fail(res, 403, 'forbidden', 'Esta cuenta no tiene acceso a esta operación.');

  if (ops === '/me') return send(res, 200, { user_id: 'u-op', role: who, runtime: { revision: current.revision, digest: current.digest }, dropped_trace_events: 0 });
  if (ops === '/contacts') {
    const q = (url.searchParams.get('q') ?? '').toLowerCase();
    return send(res, 200, { contacts: CONTACTS.filter(item => item.name.toLowerCase().includes(q)), before: null });
  }
  let match = /^\/contacts\/([^/]+)$/.exec(ops);
  if (match) {
    if (!THREADS[match[1]]) return fail(res, 404, 'not_found', 'No se encontró ese registro.');
    const before = url.searchParams.get('before');
    return send(res, 200, detail(match[1], before === null ? null : Number(before)));
  }
  match = /^\/contacts\/([^/]+)\/turns\/([^/]+)$/.exec(ops);
  if (match) {
    const thread = THREADS[match[1]];
    const turn = thread?.turns.find(item => item.id === match[2]);
    if (!turn) return fail(res, 404, 'not_found', 'No se encontró ese registro.');
    return send(res, 200, { turn, messages: thread.messages.filter(item => item.turn_id === turn.id),
      activities: thread.activities.filter(item => item.turn_id === turn.id), ...turnExtras(turn) });
  }
  match = /^\/contacts\/([^/]+)\/trace\/([^/]+)$/.exec(ops);
  if (match) return send(res, 200, { id: match[2], kind: 'provider.request', step: 1, elapsed_ms: 500, created_at: new Date().toISOString(),
    payload_state: 'recorded', expires_at: new Date(Date.now() + 86_400_000).toISOString(),
    payload: { model: 'claude-haiku-5-5', max_tokens: 1024, messages: [{ role: 'user', content: '<script>alert(1)</script> se muestra como texto' }] } });
  match = /^\/contacts\/([^/]+)\/activity\/([^/]+)$/.exec(ops);
  if (match) {
    const item = THREADS[match[1]]?.activities.find(entry => entry.id === match[2]);
    return item ? send(res, 200, item) : fail(res, 404, 'not_found', 'No se encontró ese registro.');
  }
  match = /^\/contacts\/([^/]+)\/memory\/retry$/.exec(ops);
  if (match && req.method === 'POST') {
    const body = await readBody(req);
    if (!MEMORY[match[1]] || !BACKGROUND[match[1]]) return fail(res, 404, 'not_found', 'No se encontró ese registro.');
    if (!isRetryBody(body)) return fail(res, 400, 'invalid_configuration', 'Revisa los datos de la solicitud.');
    const job = retryCheckpoint(match[1], body);
    if (!job) return fail(res, 409, 'conflict', 'El estado cambió. Actualiza y vuelve a intentarlo.');
    if (body.reason.includes('corte')) return req.socket.destroy();
    return send(res, 201, { id: job.id, alias: job.alias, status: 'accepted' });
  }
  match = /^\/contacts\/([^/]+)\/(memory|background|costs)$/.exec(ops);
  if (match) {
    if (match[1] === 'u-errores') {
      if (match[2] === 'background') return fail(res, 404, 'unavailable', 'Ruta aún no portada.');
      return fail(res, 503, 'unavailable', 'No se pudo completar la operación.');
    }
    const table = { memory: MEMORY, background: BACKGROUND, costs: COSTS }[match[2]];
    return table[match[1]] ? send(res, 200, table[match[1]]) : fail(res, 404, 'not_found', 'No se encontró ese registro.');
  }
  if (ops === '/configuration' && req.method === 'GET') return send(res, 200, { ...current, credentials: CREDENTIALS });
  if ((ops === '/configuration' && req.method === 'PUT') || ops === '/configuration/restore') {
    const body = await readBody(req);
    if (!body?.expected_digest || !body?.reason?.trim()) return fail(res, 400, 'invalid_configuration', 'Revisa los datos de la solicitud.');
    if (body.reason.includes('conflicto')) commit({ ...current.configuration, editorial: { ...current.configuration.editorial,
      instructions: `${current.configuration.editorial.instructions}\n(Cambio simultáneo simulado.)` } }, 'Cambio simultáneo (simulado)', 'Otra operadora');
    if (body.expected_digest !== current.digest) return fail(res, 409, 'conflict', 'Otra sesión guardó cambios. Recarga antes de volver a guardar.', { current: { revision: current.revision, digest: current.digest } });
    if (ops === '/configuration/restore') {
      const version = versions.find(item => item.revision === body.revision);
      return version ? send(res, 200, commit(version.configuration, body.reason.trim())) : fail(res, 404, 'not_found', 'No se encontró ese registro.');
    }
    return send(res, 200, commit(body.configuration, body.reason.trim()));
  }
  if (ops === '/configuration/history') return send(res, 200, versions.map(({ configuration: _omit, ...version }) => version));
  match = /^\/configuration\/by-digest\/([a-f0-9]{64})$/.exec(ops);
  if (match) {
    const version = versions.find(item => item.digest === match[1]);
    return version ? send(res, 200, { configuration: version.configuration, digest: version.digest, revision: version.revision, updated_at: version.created_at, credentials: CREDENTIALS })
      : fail(res, 404, 'not_found', 'No se encontró ese registro.');
  }
  if (ops === '/tools') return send(res, 200, TOOLS);
  if (ops === '/voices') return send(res, 200, { voices: VOICES });
  if (ops === '/models/probe' && req.method === 'POST') {
    const body = await readBody(req);
    if (body?.role !== undefined && !['conversation', 'curator', 'checkpoint', 'avatar'].includes(body.role)) return fail(res, 400, 'invalid_configuration', 'Revisa los datos de la solicitud.');
    if (body?.expected_digest !== current.digest) return fail(res, 409, 'conflict', 'El estado cambió.', { current: { revision: current.revision, digest: current.digest } });
    const model = current.configuration.models.find(item => item.id === body.model_id);
    await new Promise(resolve => setTimeout(resolve, 700));
    return send(res, 200, { ok: true, attempt_id: uuid(`probe-${Date.now()}`), text: 'listo (respuesta simulada, sin proveedor)', duration_ms: 702,
      first_output_ms: 340, usage: { inputTokens: 14, outputTokens: 3 }, amount: model?.pricing ? '0.000029' : null, currency: 'USD', error_code: null });
  }
  return fail(res, 404, 'not_found', 'No existe');
}

createServer((req, res) => {
  route(req, res, new URL(req.url ?? '/', `http://${req.headers.host}`)).catch(error => fail(res, 500, 'unavailable', String(error)));
}).listen(PORT, '127.0.0.1', () => console.log(`Adaptador simulado de Ops en http://127.0.0.1:${PORT} (solo desarrollo)`));
