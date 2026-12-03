ALTER TABLE agent_runtime.conversation_roots ADD COLUMN time_zone text NOT NULL DEFAULT 'America/Lima';
--> statement-breakpoint
ALTER TABLE agent_runtime.turns ADD COLUMN metrics jsonb NOT NULL DEFAULT '{}' CHECK(octet_length(metrics::text)<=4096);
--> statement-breakpoint
ALTER TABLE agent_runtime.turns ADD COLUMN generated_at timestamptz;
--> statement-breakpoint
ALTER TABLE agent_runtime.turns ADD COLUMN audio_sent_at timestamptz;
--> statement-breakpoint
ALTER TABLE agent_runtime.turns ADD COLUMN audio_duration_ms integer CHECK(audio_duration_ms BETWEEN 0 AND 600000);
--> statement-breakpoint
ALTER TABLE agent_runtime.memories ADD COLUMN kind text NOT NULL DEFAULT 'hot' CHECK(kind IN ('profile','hot','cold'));
--> statement-breakpoint
ALTER TABLE agent_runtime.job_deliveries ADD COLUMN reentry_turn_id uuid;
--> statement-breakpoint
ALTER TABLE agent_runtime.job_deliveries ADD FOREIGN KEY(user_id,reentry_turn_id) REFERENCES agent_runtime.turns(user_id,id) ON DELETE CASCADE;
--> statement-breakpoint
CREATE FUNCTION agent_runtime.worker_session_valid(person text,auth_session text) RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT EXISTS(SELECT 1 FROM public.session s WHERE s.user_id=person AND s.id=auth_session AND s.expires_at>clock_timestamp())
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION agent_runtime.worker_session_valid(text,text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION agent_runtime.worker_session_valid(text,text) TO mundoazul_worker;
--> statement-breakpoint
-- A canonical entry is one whole turn/event, including all of its tool pairs.
CREATE VIEW agent_runtime.canonical_context_entries WITH(security_invoker=true) AS
 SELECT t.user_id,t.conversation_id,t.context_epoch,t.source_cursor,t.id AS source_id,'voice'::text AS origin,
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
GRANT SELECT ON agent_runtime.canonical_context_entries TO mundoazul_app,mundoazul_worker,mundoazul_ops;
--> statement-breakpoint
GRANT SELECT(created_at) ON public."user" TO mundoazul_ops;
--> statement-breakpoint
CREATE INDEX agent_events_context ON agent_runtime.context_events(user_id,context_epoch,source_cursor);
--> statement-breakpoint
CREATE INDEX agent_memories_context ON agent_runtime.memories(user_id,context_epoch,saved_at,id);
--> statement-breakpoint
CREATE FUNCTION agent_runtime.person_session_valid() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
 SET search_path=pg_catalog,pg_temp AS $$
 SELECT EXISTS(SELECT 1 FROM public.session s WHERE s.user_id=current_setting('app.user_id',true)
  AND s.id=current_setting('app.session_id',true) AND s.expires_at>clock_timestamp())
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION agent_runtime.person_session_valid() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION agent_runtime.person_session_valid() TO mundoazul_app;
