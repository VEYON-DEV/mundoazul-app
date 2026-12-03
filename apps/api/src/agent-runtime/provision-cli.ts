import { createDb } from '../db/client.js';
import { loadEnv } from '../env.js';
import { OpsProvisionFailure, provisionOpsOperator } from './ops-provision.js';

// One bounded JSON object on stdin, never a password in argv, shell history, stdout or a repository file.
let pool: ReturnType<typeof createDb>['pool'] | undefined;
try {
  const env = loadEnv();
  if (!env.AGENT_RUNTIME_ENABLED || process.stdin.isTTY) throw new OpsProvisionFailure('invalid_input');
  let data = '';
  for await (const chunk of process.stdin) {
    data += Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk);
    if (Buffer.byteLength(data) > 2048) throw new OpsProvisionFailure('invalid_input');
  }
  const input: unknown = JSON.parse(data); data = '';
  pool = createDb(env.DATABASE_URL, 1).pool;
  console.log(JSON.stringify(await provisionOpsOperator(pool, input)));
} catch (error) {
  console.error(JSON.stringify({ code: error instanceof OpsProvisionFailure ? error.code : 'provision_unavailable' }));
  process.exitCode = 1;
} finally { await pool?.end(); }
