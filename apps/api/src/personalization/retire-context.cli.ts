import pg from 'pg';

// Explicit operator command for the pre-rollback procedure; never runs on boot.
// The connection is supplied by the operator environment and is never logged.
const apply = process.argv.includes('--apply');
if (process.argv.slice(2).some(arg => !['--apply', '--workers-stopped'].includes(arg))) {
  throw new Error('Usage: retire-context.cli.ts [--apply --workers-stopped]');
}
if (apply && !process.argv.includes('--workers-stopped')) {
  throw new Error('Stop API admission and workers before --apply; attest with --workers-stopped.');
}
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
try {
  const visibility = (await pool.query<{ allowed: boolean }>(`SELECT r.rolsuper OR r.rolbypassrls OR
    (NOT c.relforcerowsecurity AND pg_has_role(current_user,c.relowner,'USAGE')) AS allowed
    FROM pg_roles r CROSS JOIN pg_class c
    WHERE r.rolname=current_user AND c.oid='personalization.context_exposures'::regclass`)).rows[0];
  if (!visibility?.allowed) throw Object.assign(new Error('Operator visibility required'), { code: '42501' });
  const exposed = (await pool.query<{ user_id: string }>(`SELECT e.user_id FROM personalization.context_exposures e
    JOIN agent_runtime.conversation_roots r ON r.user_id=e.user_id AND r.context_epoch=e.context_epoch`)).rows;
  let retired = 0;
  if (apply) for (const person of exposed) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await client.query('SELECT personalization.retire_context($1) AS retired', [person.user_id]);
      await client.query('COMMIT');
      if (result.rows[0]?.retired === true) retired++;
    } catch (error) { await client.query('ROLLBACK'); throw error; }
    finally { client.release(); }
  }
  const remaining = Number((await pool.query(`SELECT count(*) FROM personalization.context_exposures e
    JOIN agent_runtime.conversation_roots r ON r.user_id=e.user_id AND r.context_epoch=e.context_epoch`)).rows[0].count);
  process.stdout.write(JSON.stringify({ mode: apply ? 'apply' : 'read-only', exposed: exposed.length, retired, remaining }) + '\n');
  if (apply && remaining) process.exitCode = 1;
} catch (error) {
  process.stderr.write(JSON.stringify({ error: 'retirement_failed', code: (error as { code?: string }).code ?? 'unknown' }) + '\n');
  process.exitCode = 1;
} finally { await pool.end(); }
