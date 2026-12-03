import type pg from 'pg';
import { z } from 'zod';
import { milestoneHistorySchema } from '@mundoazul/shared';
import { JourneyFailure } from './journey-failure.js';

const cursorSchema=z.object({at:z.iso.datetime(),id:z.uuid()}).strict();
/** Stable seek pagination. A cursor grants no ownership; every query rechecks the current owner. */
export async function readMilestoneHistory(client:pg.PoolClient,userId:string,milestoneId:unknown,before:unknown){
  if(!z.uuid().safeParse(milestoneId).success||before!==undefined&&(typeof before!=='string'||before.length>160))throw new JourneyFailure('invalid_input');
  let cursor:z.infer<typeof cursorSchema>|null=null;
  if(before!==undefined){try{cursor=cursorSchema.parse(JSON.parse(Buffer.from(String(before),'base64url').toString('utf8')));}catch{throw new JourneyFailure('invalid_input');}}
  const owned=await client.query(`SELECT 1 FROM personalization.goal_milestones m JOIN personalization.personal_goals g USING(user_id,goal_id)
    WHERE m.user_id=$1 AND m.milestone_id=$2 AND NOT m.deleted AND NOT g.deleted`,[userId,milestoneId]);
  if(!owned.rowCount)throw new JourneyFailure('not_found');
  const rows=(await client.query(`SELECT e.*,to_char(e.created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_at
    FROM personalization.milestone_entries e WHERE e.user_id=$1 AND e.milestone_id=$2
    AND($3::timestamptz IS NULL OR(e.created_at,e.entry_id)<($3::timestamptz,$4::uuid))
    ORDER BY e.created_at DESC,e.entry_id DESC LIMIT 51`,[userId,milestoneId,cursor?.at??null,cursor?.id??null])).rows;
  const page=rows.slice(0,50),last=page.at(-1);
  return milestoneHistorySchema.parse({milestoneId,entries:page.map(e=>({id:e.entry_id,milestoneId:e.milestone_id,
    kind:e.kind,outcome:e.outcome,note:e.note??'',createdAt:e.created_at.toISOString(),
    retractedAt:e.retracted_at?.toISOString()??null,activityLogId:e.activity_log_id})),
    nextCursor:rows.length>50&&last?Buffer.from(JSON.stringify({at:last.cursor_at,id:last.entry_id})).toString('base64url'):null});
}
