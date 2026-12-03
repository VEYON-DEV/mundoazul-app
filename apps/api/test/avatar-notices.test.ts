import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { AgentTurn } from '../src/agent-runtime/conversation/ports.js';
import { limaInstant, NOTICE_URL } from '../src/avisos/avatar-notices.js';
import { classify, FcmSender, type PushMessage, type PushResult, type PushSender } from '../src/avisos/fcm.js';
import { nextDaily, NoticeSender } from '../src/avisos/notice-sender.js';
import { reminderNoticePlan, reminderOperation } from '../src/avisos/reminder-notices.js';
import { AgendaService } from '../src/juego/agenda.service.js';
import { JuegoService } from '../src/juego/juego.service.js';
import { AgentPersonalDomain } from '../src/personalization/agent-domain.js';
import { agentTestDatabase } from './agent-test-db.js';

describe('avisos, sin base de datos', () => {
  it('las horas son de Lima y una fecha que no existe no se acepta', () => {
    expect(limaInstant('2026-11-14', '09:00')?.toISOString()).toBe('2026-11-14T14:00:00.000Z');
    expect(limaInstant('2026-02-30', '09:00')).toBeNull();
    expect(limaInstant('2026-11-14', '24:00')).toBeNull();
    expect(limaInstant('14/11/2026', '09:00')).toBeNull();
  });
  it('un aviso diario salta a la misma hora del siguiente día que no pasó', () => {
    const at = new Date('2026-11-13T14:00:00Z');
    expect(nextDaily(at, new Date('2026-11-13T14:00:30Z')).toISOString()).toBe('2026-11-14T14:00:00.000Z');
    expect(nextDaily(at, new Date('2026-11-16T15:00:00Z')).toISOString()).toBe('2026-11-17T14:00:00.000Z');
  });
  it('al tocarlo abre rutas fijas de la app', () => {
    expect(NOTICE_URL.objetivos).toBe('/yo?section=cuaderno&page=goals');
    expect(Object.values(NOTICE_URL).every(url => url.startsWith('/'))).toBe(true);
  });
  it('un celular dado de baja se olvida; lo demás se reintenta', () => {
    expect(classify(404, '')).toBe('gone');
    expect(classify(400, '{"error":{"status":"INVALID_ARGUMENT","message":"The registration token is not a valid FCM registration token"}}')).toBe('gone');
    expect(classify(403, '{"details":[{"errorCode":"SENDER_ID_MISMATCH"}]}')).toBe('gone');
    expect(classify(429, '')).toBe('retry');
    expect(classify(503, '')).toBe('retry');
  });

  it('FCM v1: firma con la cuenta de servicio, reutiliza el token y lo renueva una vez ante 401', async () => {
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const calls: { url: string; body: string }[] = [];
    let tokens = 0, rejectOnce = true;
    const http = (async (url: string, init?: RequestInit) => {
      calls.push({ url, body: String(init?.body) });
      if (url.includes('oauth2')) return new Response(JSON.stringify({ access_token: `t${++tokens}`, expires_in: 3600 }));
      if (rejectOnce) { rejectOnce = false; return new Response('', { status: 401 }); }
      return new Response('{}');
    }) as typeof fetch;
    const fcm = new FcmSender({ project_id: 'mundoazul-avisos', client_email: 'sender@mundoazul-avisos.iam.gserviceaccount.com',
      private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(), token_uri: 'https://oauth2.googleapis.com/token' }, http);
    expect(await fcm.send('device-token-0123456789', { title: 'MundoAzul', body: 'Hora de caminar', url: '/mundo' })).toBe('sent');
    expect(await fcm.send('device-token-0123456789', { title: 'MundoAzul', body: 'Otra vez', url: '/mundo' })).toBe('sent');
    expect(tokens).toBe(2); // el primero se rechazó con 401 y se pidió otro una sola vez
    const sends = calls.filter(c => c.url.includes('fcm.googleapis.com/v1/projects/mundoazul-avisos/messages:send'));
    expect(sends).toHaveLength(3);
    const message = JSON.parse(sends[2]!.body).message;
    expect(message).toMatchObject({ token: 'device-token-0123456789', notification: { title: 'MundoAzul', body: 'Otra vez' }, data: { url: '/mundo' },
      android: { priority: 'HIGH', restricted_package_name: 'pe.veyon.mundoazul', notification: { channel_id: 'avisos' } } });
    const assertion = new URLSearchParams(calls[0]!.body).get('assertion')!;
    expect(JSON.parse(Buffer.from(assertion.split('.')[1]!, 'base64url').toString())).toMatchObject({ scope: 'https://www.googleapis.com/auth/firebase.messaging' });
  });
});

describe('avisos de la agenda, sin base de datos', () => {
  it('medicina cada día a su hora, cita la víspera y una hora antes, fecha el mismo día; sin nombres', () => {
    const today = '2026-11-13';
    expect(reminderNoticePlan({ id: 'm', kind: 'medicina', title: 'Metformina', times: ['08:00', '20:00'] }, today).map(n => [n.text, n.date, n.time, n.daily]))
      .toEqual([['Hora de tu medicina de las 08:00 💊', today, '08:00', true], ['Hora de tu medicina de las 20:00 💊', today, '20:00', true]]);
    expect(reminderNoticePlan({ id: 'c', kind: 'cita', title: 'Cardiólogo', date: '2026-11-20', time: '10:30' }, today).map(n => [n.text, n.date, n.time]))
      .toEqual([['Mañana tienes una cita a las 10:30 📅', '2026-11-19', '19:00'], ['Tu cita es en una hora, a las 10:30 📅', '2026-11-20', '09:30']]);
    expect(reminderNoticePlan({ id: 'c', kind: 'cita', title: 'Análisis', date: '2026-11-20' }, today).map(n => n.time)).toEqual(['19:00', '08:00']);
    expect(reminderNoticePlan({ id: 'f', kind: 'fecha', title: 'Cumpleaños de Ana', date: '2026-12-01' }, today)[0]).toMatchObject({ date: '2026-12-01', time: '09:00' });
    expect(reminderOperation('r-1', 0)).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(reminderOperation('r-1', 0)).toBe(reminderOperation('r-1', 0));
    expect(reminderOperation('r-1', 1)).not.toBe(reminderOperation('r-1', 0));
  });
});

class FakePush implements PushSender {
  sent: { token: string; message: PushMessage }[] = [];
  outcome: Record<string, PushResult> = {};
  async send(token: string, message: PushMessage): Promise<PushResult> {
    const result = this.outcome[token] ?? 'sent';
    if (result === 'sent') this.sent.push({ token, message });
    return result;
  }
}

const database = agentTestDatabase();
const ana = { userId: 'notice-ana', sessionId: 'notice-ana-session' }, beto = { userId: 'notice-beto', sessionId: 'notice-beto-session' };
describe.runIf(database)('avisos con PostgreSQL real', () => {
  const pool = database?.pool!, game = new JuegoService(database?.db!), domain = new AgentPersonalDomain(pool, { notices: true });
  const turn = { id: randomUUID() } as AgentTurn;
  const tomorrow = () => new Date(Date.now() + 86_400_000 - 5 * 3_600_000).toISOString().slice(0, 10);
  const asPerson = async <T>(userId: string, run: (client: import('pg').PoolClient) => Promise<T>) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SELECT set_config('role','mundoazul_app',true), set_config('app.user_id',$1,true)`, [userId]);
      const result = await run(client);
      await client.query('COMMIT');
      return result;
    } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
  };
  beforeAll(async () => {
    await database!.migrate();
    for (const p of [ana, beto]) await pool.query('INSERT INTO public."user"(id,name,email) VALUES($1,$1,$2) ON CONFLICT DO NOTHING', [p.userId, `${p.userId}@example.invalid`]);
  });
  beforeEach(async () => {
    await pool.query('TRUNCATE public.avatar_notices, public.push_devices');
    for (const p of [ana, beto]) await pool.query(`INSERT INTO public.session(id,token,user_id,expires_at) VALUES($1,$1,$2,clock_timestamp()+interval '1 hour')
      ON CONFLICT(id) DO UPDATE SET expires_at=excluded.expires_at`, [p.sessionId, p.userId]);
  });
  afterAll(async () => { await pool.end(); });

  it('un celular es de quien tiene la sesión: registrarlo lo quita de la otra cuenta, y nadie ve los ajenos', async () => {
    const token = 'shared-phone-token-0123456789';
    await asPerson(ana.userId, c => c.query('SELECT public.claim_push_device($1)', [token]));
    expect((await pool.query('SELECT user_id FROM push_devices')).rows).toEqual([{ user_id: ana.userId }]);
    await asPerson(beto.userId, c => c.query('SELECT public.claim_push_device($1)', [token]));
    expect((await pool.query('SELECT user_id FROM push_devices')).rows).toEqual([{ user_id: beto.userId }]);
    expect(await asPerson(ana.userId, async c => (await c.query('SELECT count(*)::int AS n FROM push_devices')).rows[0].n)).toBe(0);
    expect(await asPerson(beto.userId, async c => (await c.query('SELECT count(*)::int AS n FROM push_devices')).rows[0].n)).toBe(1);
  });

  it('programa una vez por llamada, avisa si su celular no recibe y se cancela', async () => {
    const input = { text: '¡Hora de tu caminata! 🚶', date: tomorrow(), time: '09:00', daily: false, open: 'mundos' as const };
    const first = await domain.createNotice(ana, turn, 'n-1', input);
    expect(first).toMatch(/^Programé aviso-1 el .+: «¡Hora de tu caminata! 🚶»\. Ojo: su celular todavía no tiene los avisos activados/);
    expect(await domain.createNotice(ana, turn, 'n-1', input)).toBe('Este pedido ya fue atendido: es aviso-1.');
    await asPerson(ana.userId, c => c.query('SELECT public.claim_push_device($1)', ['ana-phone-token-0123456789']));
    expect(await domain.createNotice(ana, turn, 'n-2', { ...input, daily: true, time: '20:00', text: 'Hora de tu medicina de las 8 💊', open: 'medicinas' }))
      .toMatch(/^Programé aviso-2 cada día a las 20:00, desde el .+ Llegará a su celular aunque la app esté cerrada\.$/);
    const summary = await game.noticesSummary(ana.userId);
    expect(summary).toContain('Su celular recibe avisos con la app cerrada. Avisos programados: aviso-1 «¡Hora de tu caminata! 🚶» el ');
    expect(summary).toContain('aviso-2 «Hora de tu medicina de las 8 💊» cada día a las 20:00');
    expect(await game.noticesSummary(beto.userId)).toBe('Su celular todavía no tiene los avisos activados. No hay avisos programados.');
    expect(await domain.cancelNotice(ana, 'aviso-1')).toBe('Cancelé aviso-1: «¡Hora de tu caminata! 🚶». Ya no llegará.');
    expect(await domain.cancelNotice(ana, 'aviso-1')).toBe('No lo cancelé: aviso-1 ya estaba cancelado.');
    expect(await domain.cancelNotice(ana, 'aviso-9')).toContain('No encontré aviso-9');
  });

  it('una hora pasada o inexistente devuelve un error corregible, sin efectos', async () => {
    expect(await domain.createNotice(ana, turn, 'n-3', { text: 'x', date: '2020-01-01', time: '09:00', daily: false, open: 'casa' })).toContain('ya pasó en Lima');
    expect(await domain.createNotice(ana, turn, 'n-4', { text: 'x', date: '2026-02-30', time: '09:00', daily: false, open: 'casa' })).toContain('que existan');
    // Cada día con una hora que ya pasó hoy empieza mañana, no se rechaza.
    expect(await domain.createNotice(ana, turn, 'n-5', { text: 'Buenos días', date: '2020-01-01', time: '07:00', daily: true, open: 'casa' })).toMatch(/^Programé aviso-1 cada día a las 07:00/);
    expect((await pool.query('SELECT count(*)::int AS n FROM avatar_notices')).rows[0].n).toBe(1);
  });

  it('el envío: manda lo vencido a cada celular, avanza los diarios, pierde los atrasados y olvida celulares dados de baja', async () => {
    const push = new FakePush(), sender = new NoticeSender(pool, push);
    await pool.query(`INSERT INTO push_devices(token,user_id) VALUES ('ana-phone-a-0123456789',$1),('ana-phone-b-0123456789',$1),('beto-phone-0123456789',$2)`, [ana.userId, beto.userId]);
    push.outcome['ana-phone-b-0123456789'] = 'gone';
    const now = new Date();
    const due = new Date(now.getTime() - 60_000), late = new Date(now.getTime() - 2 * 3_600_000), later = new Date(now.getTime() + 3_600_000);
    await pool.query(`INSERT INTO avatar_notices(user_id,number,operation,text,open,next_at,daily) VALUES
      ($1,1,gen_random_uuid(),'Hora de tu caminata','mundos',$3,false),
      ($1,2,gen_random_uuid(),'Tu medicina de las 8','medicinas',$3,true),
      ($1,3,gen_random_uuid(),'Atrasado','casa',$4,false),
      ($1,4,gen_random_uuid(),'Todavía no','casa',$5,false),
      ($2,1,gen_random_uuid(),'Para Beto','misiones',$3,false)`, [ana.userId, beto.userId, due.toISOString(), late.toISOString(), later.toISOString()]);

    expect(await sender.sweep(now)).toEqual({ sent: 3, missed: 1, gone: 1, retry: 0 });
    expect(push.sent.map(s => `${s.token}:${s.message.body}:${s.message.url}`).sort()).toEqual([
      'ana-phone-a-0123456789:Hora de tu caminata:/mundo',
      'ana-phone-a-0123456789:Tu medicina de las 8:/actividad/medicinas',
      'beto-phone-0123456789:Para Beto:/avance',
    ]);
    const rows = (await pool.query(`SELECT user_id, number, state, next_at, sending_at FROM avatar_notices ORDER BY user_id, number`)).rows;
    expect(rows.map(r => `${r.user_id}:${r.number}:${r.state}`)).toEqual([`${ana.userId}:1:sent`, `${ana.userId}:2:pending`, `${ana.userId}:3:missed`, `${ana.userId}:4:pending`, `${beto.userId}:1:sent`]);
    expect(new Date(rows[1].next_at).getTime()).toBe(due.getTime() + 86_400_000);
    expect(rows.every(r => r.sending_at === null)).toBe(true);
    expect((await pool.query('SELECT token FROM push_devices ORDER BY token')).rows.map(r => r.token)).toEqual(['ana-phone-a-0123456789', 'beto-phone-0123456789']);
    // Otra vuelta no repite nada.
    expect(await sender.sweep(now)).toEqual({ sent: 0, missed: 0, gone: 0, retry: 0 });
  });

  it('si ningún celular lo aceptó se reintenta; un envío que quedó a medias no se repite a ciegas', async () => {
    const push = new FakePush(), sender = new NoticeSender(pool, push);
    await pool.query(`INSERT INTO push_devices(token,user_id) VALUES ('ana-phone-a-0123456789',$1)`, [ana.userId]);
    push.outcome['ana-phone-a-0123456789'] = 'retry';
    const now = new Date(), due = new Date(now.getTime() - 60_000);
    await pool.query(`INSERT INTO avatar_notices(user_id,number,operation,text,next_at) VALUES ($1,1,gen_random_uuid(),'Reintento',$2),
      ($1,2,gen_random_uuid(),'A medias',$2)`, [ana.userId, due.toISOString()]);
    await pool.query(`UPDATE avatar_notices SET sending_at = now() - interval '10 minutes' WHERE number = 2`);
    expect(await sender.sweep(now)).toEqual({ sent: 0, missed: 0, gone: 0, retry: 1 });
    expect((await pool.query('SELECT number, state, sending_at FROM avatar_notices ORDER BY number')).rows.map(r => `${r.number}:${r.state}:${r.sending_at === null}`))
      .toEqual(['1:pending:true', '2:sent:true']);
    delete push.outcome['ana-phone-a-0123456789'];
    expect(await sender.sweep(now)).toEqual({ sent: 1, missed: 0, gone: 0, retry: 0 });
    expect(push.sent.map(s => s.message.body)).toEqual(['Reintento']);
  });
  it('la agenda programa sola sus avisos, no los repite al listar y al borrar un recordatorio cancela los suyos', async () => {
    const agenda = new AgendaService(database!.db);
    await pool.query('DELETE FROM public.reminders WHERE user_id = $1', [ana.userId]);
    const inThreeDays = new Date(Date.now() + 3 * 86_400_000 - 5 * 3_600_000).toISOString().slice(0, 10);
    await agenda.add(ana.userId, { kind: 'medicina', title: 'Metformina', times: ['08:00', '20:00'] });
    const cita = await agenda.add(ana.userId, { kind: 'cita', title: 'Cardiólogo', date: inThreeDays, time: '10:30' });
    const rows = async () => (await pool.query('SELECT text, daily, open, state FROM avatar_notices WHERE user_id = $1 ORDER BY number', [ana.userId])).rows;
    expect(await rows()).toEqual([
      { text: 'Hora de tu medicina de las 08:00 💊', daily: true, open: 'medicinas', state: 'pending' },
      { text: 'Hora de tu medicina de las 20:00 💊', daily: true, open: 'medicinas', state: 'pending' },
      { text: 'Mañana tienes una cita a las 10:30 📅', daily: false, open: 'hoy', state: 'pending' },
      { text: 'Tu cita es en una hora, a las 10:30 📅', daily: false, open: 'hoy', state: 'pending' },
    ]);
    await agenda.list(ana.userId);
    expect(await rows()).toHaveLength(4);
    expect(await game.noticesSummary(beto.userId)).toContain('No hay avisos programados.');
    await agenda.remove(ana.userId, cita.id);
    expect((await rows()).map(r => r.state)).toEqual(['pending', 'pending', 'cancelled', 'cancelled']);
  });
});
