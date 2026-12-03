-- An internal reentry is context from the server, never a voice exchange from the person.
CREATE OR REPLACE VIEW agent_runtime.canonical_context_entries WITH(security_invoker=true) AS
 SELECT t.user_id,t.conversation_id,t.context_epoch,t.source_cursor,t.id AS source_id,
  CASE WHEN t.surface='internal' THEN 'server_event' ELSE 'voice' END AS origin,
  t.created_at,t.status,t.playback_status,t.heard_ms,t.completed_text,
  u.content AS user_text,u.is_partial AS user_partial,a.content AS assistant_text,a.is_partial AS assistant_partial,
  (t.status<>'active' AND NOT EXISTS(SELECT 1 FROM agent_runtime.tool_calls c LEFT JOIN agent_runtime.tool_results r
    ON r.activity_id=c.id WHERE c.user_id=t.user_id AND c.turn_id=t.id AND r.activity_id IS NULL)) AS complete,
  (CASE WHEN u.id IS NOT NULL THEN 1 ELSE 0 END+CASE WHEN a.id IS NOT NULL THEN 1 ELSE 0 END)::int AS literal_messages,
  (octet_length(coalesce(u.content,''))+octet_length(coalesce(a.content,''))+256+
    coalesce((SELECT sum(octet_length(c.call::text)+coalesce(octet_length(r.result::text),0))
      FROM agent_runtime.tool_calls c LEFT JOIN agent_runtime.tool_results r ON r.activity_id=c.id
      WHERE c.user_id=t.user_id AND c.turn_id=t.id),0))::bigint AS byte_size
 FROM agent_runtime.turns t
 LEFT JOIN agent_runtime.messages u ON u.user_id=t.user_id AND u.turn_id=t.id AND u.role='user'
 LEFT JOIN agent_runtime.messages a ON a.user_id=t.user_id AND a.turn_id=t.id AND a.role='assistant'
 UNION ALL
 SELECT e.user_id,e.conversation_id,e.context_epoch,e.source_cursor,e.id,e.provenance,e.created_at,'completed',
  'pending',NULL,NULL,e.content,false,NULL,false,true,1,octet_length(e.content)+256
 FROM agent_runtime.context_events e;
--> statement-breakpoint
-- Runtime documents contain metadata only. Personal reads are limited to configurations their own turns used.
GRANT SELECT(revision,digest,configuration,created_at) ON agent_runtime.runtime_versions TO mundoazul_app;
--> statement-breakpoint
CREATE POLICY agent_person_pinned_runtime ON agent_runtime.runtime_versions FOR SELECT TO mundoazul_app
 USING(EXISTS(SELECT 1 FROM agent_runtime.turns t WHERE t.user_id=current_setting('app.user_id',true)
  AND t.session_id=current_setting('app.session_id',true) AND t.runtime_digest=runtime_versions.digest));
