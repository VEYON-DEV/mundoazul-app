import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import type { JourneyChange } from '@mundoazul/shared';
import { JourneyFailure } from './journey-failure.js';
import { retireJourneyReceipts } from './journey-goals.js';

export async function changeNote(client: pg.PoolClient, userId: string,
  change: Extract<JourneyChange, { type: 'save_note' | 'delete_note' }>): Promise<string> {
  const existingId = change.noteId;
  if (existingId) {
    const row = (await client.query('SELECT note_id FROM personalization.notebook_notes WHERE user_id=$1 AND note_id=$2 AND NOT deleted FOR UPDATE', [userId,existingId])).rows[0];
    if (!row) throw new JourneyFailure('not_found');
    await retireJourneyReceipts(client,userId,existingId);
    if (change.type === 'delete_note') await client.query(`UPDATE personalization.notebook_notes SET title=NULL,body=NULL,deleted=true,
      revision=revision+1,updated_at=clock_timestamp() WHERE user_id=$1 AND note_id=$2`, [userId,existingId]);
    else await client.query(`UPDATE personalization.notebook_notes SET title=$3,body=$4,revision=revision+1,updated_at=clock_timestamp()
      WHERE user_id=$1 AND note_id=$2`, [userId,existingId,change.title,change.body]);
    return existingId;
  }
  if (change.type !== 'save_note') throw new JourneyFailure('invalid_input');
  const count = (await client.query('SELECT count(*)::int AS n FROM personalization.notebook_notes WHERE user_id=$1 AND NOT deleted', [userId])).rows[0]!.n;
  if (count >= 100) throw new JourneyFailure('capacity');
  const sequence = (await client.query('UPDATE personalization.journey_state SET alias_sequence=alias_sequence+1 WHERE user_id=$1 RETURNING alias_sequence', [userId])).rows[0]!.alias_sequence;
  if (sequence > 999_999_999) throw new JourneyFailure('capacity');
  const id = randomUUID();
  await client.query('INSERT INTO personalization.notebook_notes(user_id,note_id,alias,title,body) VALUES($1,$2,$3,$4,$5)', [userId,id,`nota-${sequence}`,change.title,change.body]);
  return id;
}
