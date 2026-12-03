import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { hashPassword, verifyPassword } from 'better-auth/crypto';
import { z } from 'zod';

const inputSchema = z.object({ email: z.email().trim().toLowerCase().max(254), password: z.string().min(8).max(128),
  name: z.string().trim().min(1).max(120), role: z.enum(['admin', 'viewer']).default('admin') }).strict();
export class OpsProvisionFailure extends Error {
  constructor(readonly code: 'invalid_input' | 'account_exists' | 'state_changed') { super(code); }
}

/** Explicit trusted CLI only. Never overwrites an existing credential or grants a role through public signup. */
export async function provisionOpsOperator(pool: pg.Pool, raw: unknown) {
  const parsed = inputSchema.safeParse(raw);
  if (!parsed.success) throw new OpsProvisionFailure('invalid_input');
  const input = parsed.data;
  const existing = (await pool.query<{ id: string; password: string | null; role: string | null; is_anonymous: boolean }>(
    `SELECT u.id,u.is_anonymous,a.password,o.role FROM public."user" u
     LEFT JOIN public.account a ON a.user_id=u.id AND a.provider_id='credential'
     LEFT JOIN agent_runtime.ops_operators o ON o.user_id=u.id WHERE lower(u.email)=$1`, [input.email])).rows;
  if (existing.length > 1) throw new OpsProvisionFailure('account_exists');
  const before = existing[0];
  if (before && (before.is_anonymous || before.role !== input.role || !before.password
    || !await verifyPassword({ hash: before.password, password: input.password }))) throw new OpsProvisionFailure('account_exists');
  const passwordHash = before ? null : await hashPassword(input.password);
  input.password = '';
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended('mundoazul-ops-bootstrap:'||$1,0))", [input.email]);
    const current = (await client.query(`SELECT u.id,a.password,o.role FROM public."user" u
      LEFT JOIN public.account a ON a.user_id=u.id AND a.provider_id='credential'
      LEFT JOIN agent_runtime.ops_operators o ON o.user_id=u.id WHERE lower(u.email)=$1 FOR UPDATE OF u`, [input.email])).rows;
    if (before) {
      if (current.length !== 1 || current[0].id !== before.id || current[0].password !== before.password || current[0].role !== before.role) {
        throw new OpsProvisionFailure('state_changed');
      }
      await client.query('COMMIT'); return { created: false, user_id: before.id, role: input.role };
    }
    if (current.length) throw new OpsProvisionFailure('account_exists');
    const id = randomUUID();
    await client.query('INSERT INTO public."user"(id,name,email,is_anonymous) VALUES($1,$2,$3,false)', [id, input.name, input.email]);
    await client.query(`INSERT INTO public.account(id,user_id,account_id,provider_id,password)
      VALUES($1,$2,$2,'credential',$3)`, [randomUUID(), id, passwordHash]);
    await client.query('INSERT INTO agent_runtime.ops_operators(user_id,role) VALUES($1,$2)', [id, input.role]);
    await client.query(`INSERT INTO agent_runtime.ops_audit_events(operator_id,action,target,details)
      VALUES($1,'operator.provisioned',$1,$2)`, [id, JSON.stringify({ role: input.role, source: 'trusted_cli' })]);
    await client.query('COMMIT'); return { created: true, user_id: id, role: input.role };
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}
