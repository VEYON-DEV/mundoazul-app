import { HOME_GREETING } from '@mundoazul/shared';
import type pg from 'pg';

// Once personal tools enter an epoch, the default Ops view keeps operational
// metadata but hides conversation-derived data. This is not a database-admin ACL.
const personalTools = ['consultar_cuaderno', 'anotar_dato', 'guardar_nombre', 'crear_objetivo', 'activar_objetivo',
  'proponer_plan', 'activar_plan', 'anotar_nota', 'registrar_avance', 'abrir_cuaderno', 'crear_mision', 'cancelar_mision',
  'crear_mision_charla', 'cumplir_mision', 'programar_aviso', 'cancelar_aviso', 'acompanar_en_otra_app', 'abrir_app'];
const textFields = new Set(['content', 'completed_text', 'summary', 'quote', 'label', 'fact', 'request_digest']);
const valueFields = new Set(['input', 'result', 'model_result', 'payload', 'pressure_evidence']);

/** Personal tools in this epoch, or the welcome greeting that invites health answers (personal-agent welcome). */
export async function privateConversation(client: pg.PoolClient, userId: string): Promise<boolean> {
  const row = (await client.query<{ private: boolean }>(`SELECT EXISTS(
    SELECT 1 FROM agent_runtime.tool_calls c JOIN agent_runtime.conversation_roots r ON r.user_id=c.user_id
    WHERE c.user_id=$1 AND c.context_epoch=r.context_epoch AND c.name=ANY($2::text[])) OR EXISTS(
    SELECT 1 FROM agent_runtime.context_events e JOIN agent_runtime.conversation_roots r ON r.user_id=e.user_id
    WHERE e.user_id=$1 AND e.context_epoch=r.context_epoch AND e.source_key LIKE 'home-arrival:%' AND strpos(e.content,$3)>0) AS private`,
  [userId, personalTools, HOME_GREETING])).rows[0];
  return row?.private === true;
}

export function maskPersonal<T>(value: T): T {
  return JSON.parse(JSON.stringify(value, (key, item: unknown) => {
    if (item === null) return null;
    if (textFields.has(key)) return '[Contenido privado]';
    if (valueFields.has(key)) return { omitted: true };
    return item;
  })) as T;
}
