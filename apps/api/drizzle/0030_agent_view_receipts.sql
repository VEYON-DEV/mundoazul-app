-- Presentation receipts contain destinations/revisions, never copied ficha values or note bodies.
CREATE TABLE agent_runtime.view_actions(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id text NOT NULL REFERENCES public."user"(id) ON DELETE CASCADE,
 session_id text NOT NULL,turn_id uuid NOT NULL,context_epoch bigint NOT NULL,generation bigint NOT NULL,
 source_call_id text NOT NULL CHECK(length(source_call_id) BETWEEN 1 AND 200),target jsonb NOT NULL CHECK(octet_length(target::text)<=1024),
 state text NOT NULL DEFAULT 'requested' CHECK(state IN('requested','rendered','denied','stale','unknown')),
 view_revision integer CHECK(view_revision>=0),created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 expires_at timestamptz NOT NULL DEFAULT clock_timestamp()+interval '30 seconds',observed_at timestamptz,
 UNIQUE(user_id,id),UNIQUE(user_id,turn_id,source_call_id),
 FOREIGN KEY(user_id,turn_id) REFERENCES agent_runtime.turns(user_id,id) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX agent_view_person ON agent_runtime.view_actions(user_id,created_at DESC);
--> statement-breakpoint
ALTER TABLE agent_runtime.view_actions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY agent_view_owner ON agent_runtime.view_actions TO mundoazul_app
 USING(user_id=current_setting('app.user_id',true) AND session_id=current_setting('app.session_id',true) AND agent_runtime.person_session_valid());
--> statement-breakpoint
GRANT SELECT,INSERT,UPDATE,DELETE ON agent_runtime.view_actions TO mundoazul_app;
