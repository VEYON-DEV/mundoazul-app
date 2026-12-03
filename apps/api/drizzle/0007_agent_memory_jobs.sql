ALTER TABLE agent_runtime.turns ADD UNIQUE(user_id,conversation_id,id,context_epoch);
--> statement-breakpoint
ALTER TABLE agent_runtime.messages ADD FOREIGN KEY(user_id,conversation_id,turn_id,context_epoch)
 REFERENCES agent_runtime.turns(user_id,conversation_id,id,context_epoch) ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE agent_runtime.context_events ADD COLUMN source_cursor bigint NOT NULL
 DEFAULT nextval('agent_runtime.turns_source_cursor_seq') UNIQUE;
--> statement-breakpoint
CREATE TABLE agent_runtime.checkpoints (
 user_id text PRIMARY KEY, conversation_id uuid NOT NULL, context_epoch bigint NOT NULL,
 revision bigint NOT NULL DEFAULT 0, through_cursor bigint NOT NULL DEFAULT 0,
 summary text CHECK(octet_length(summary)<=1600), pressure_target bigint, pressure_evidence jsonb,
 blocked_reason text, updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(user_id,conversation_id) REFERENCES agent_runtime.conversations(user_id,id) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE agent_runtime.curator_state (
 user_id text PRIMARY KEY, conversation_id uuid NOT NULL, context_epoch bigint NOT NULL,
 through_cursor bigint NOT NULL DEFAULT 0, revision bigint NOT NULL DEFAULT 0,
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(user_id,conversation_id) REFERENCES agent_runtime.conversations(user_id,id) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE agent_runtime.memories (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id text NOT NULL, context_epoch bigint NOT NULL,
 source_turn_id uuid NOT NULL, quote text NOT NULL CHECK(octet_length(quote) BETWEEN 1 AND 800),
 occurred_at timestamptz NOT NULL, saved_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 tier text NOT NULL DEFAULT 'recent' CHECK(tier IN ('recent','archive')),
 UNIQUE(user_id,context_epoch,source_turn_id,quote),
 FOREIGN KEY(user_id,source_turn_id) REFERENCES agent_runtime.turns(user_id,id) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE SEQUENCE agent_runtime.job_alias_seq;
--> statement-breakpoint
CREATE TABLE agent_runtime.jobs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id text NOT NULL, conversation_id uuid NOT NULL,
 context_epoch bigint NOT NULL, origin_turn_id uuid, origin_session_id text NOT NULL,
 idempotency_key text NOT NULL CHECK(length(idempotency_key)<=200),
 alias text NOT NULL, label text NOT NULL CHECK(length(label) BETWEEN 1 AND 120),
 kind text NOT NULL CHECK(kind IN ('checkpoint.compact','memory.curate','assistant.prepare')),
 status text NOT NULL DEFAULT 'accepted' CHECK(status IN ('accepted','running','completed','failed','cancelled','unknown','expired')),
 payload jsonb NOT NULL CHECK(octet_length(payload::text)<=16384),
 runtime_revision bigint NOT NULL REFERENCES agent_runtime.runtime_versions(revision), runtime_digest text NOT NULL,
 attempt_count integer NOT NULL DEFAULT 0 CHECK(attempt_count>=0), max_attempts integer NOT NULL DEFAULT 2 CHECK(max_attempts BETWEEN 1 AND 2),
 run_after timestamptz NOT NULL DEFAULT clock_timestamp(), expires_at timestamptz NOT NULL,
 lease_owner uuid, lease_until timestamptz,
 result text CHECK(octet_length(result)<=16384), failure_code text,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(), started_at timestamptz, finished_at timestamptz,
 UNIQUE(user_id,id), UNIQUE(user_id,idempotency_key), UNIQUE(user_id,alias),
 FOREIGN KEY(user_id,conversation_id) REFERENCES agent_runtime.conversations(user_id,id) ON DELETE CASCADE,
 FOREIGN KEY(user_id,origin_turn_id) REFERENCES agent_runtime.turns(user_id,id) ON DELETE CASCADE,
 CHECK((lease_owner IS NULL)=(lease_until IS NULL)),
 CHECK((status='running')=(lease_owner IS NOT NULL)), CHECK(attempt_count<=max_attempts)
);
--> statement-breakpoint
CREATE INDEX agent_jobs_due ON agent_runtime.jobs(run_after,id) WHERE status='accepted';
--> statement-breakpoint
CREATE INDEX agent_jobs_expired_lease ON agent_runtime.jobs(lease_until,id) WHERE status='running';
--> statement-breakpoint
CREATE UNIQUE INDEX agent_coalesce_memory_jobs ON agent_runtime.jobs(user_id,kind)
 WHERE status='accepted' AND kind IN ('checkpoint.compact','memory.curate');
--> statement-breakpoint
CREATE TABLE agent_runtime.job_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id text NOT NULL, job_id uuid NOT NULL,
 kind text NOT NULL CHECK(kind IN ('completed','failed','cancelled','unknown','expired')),
 fact text NOT NULL CHECK(octet_length(fact)<=8192), context_event_id uuid,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(), UNIQUE(user_id,id), UNIQUE(job_id,kind),
 FOREIGN KEY(user_id,job_id) REFERENCES agent_runtime.jobs(user_id,id) ON DELETE CASCADE,
 FOREIGN KEY(user_id,context_event_id) REFERENCES agent_runtime.context_events(user_id,id) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE agent_runtime.job_deliveries (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id text NOT NULL, event_id uuid NOT NULL,
 channel text NOT NULL CHECK(channel IN ('app_card','avatar_speech')),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','reserved','started','completed','interrupted','expired')),
 receipt_id uuid NOT NULL DEFAULT gen_random_uuid(), session_id text, turn_id uuid,
 heard_ms integer CHECK(heard_ms BETWEEN 0 AND 600000), reservation_until timestamptz,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(), started_at timestamptz, completed_at timestamptz,
 UNIQUE(event_id,channel), UNIQUE(user_id,receipt_id),
 FOREIGN KEY(user_id,event_id) REFERENCES agent_runtime.job_events(user_id,id) ON DELETE CASCADE,
 FOREIGN KEY(user_id,turn_id) REFERENCES agent_runtime.turns(user_id,id) ON DELETE CASCADE
);
--> statement-breakpoint
ALTER TABLE agent_runtime.provider_attempts ADD COLUMN job_id uuid;
--> statement-breakpoint
ALTER TABLE agent_runtime.provider_attempts ADD FOREIGN KEY(user_id,job_id) REFERENCES agent_runtime.jobs(user_id,id) ON DELETE CASCADE;
--> statement-breakpoint
CREATE TABLE agent_runtime.worker_status (
 worker_id uuid PRIMARY KEY, heartbeat_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 active integer NOT NULL CHECK(active BETWEEN 0 AND 2), last_job_at timestamptz, last_error text
);
--> statement-breakpoint
DO $$ DECLARE tab text; BEGIN
 FOREACH tab IN ARRAY ARRAY['checkpoints','curator_state','memories','jobs','job_events','job_deliveries'] LOOP
  EXECUTE format('ALTER TABLE agent_runtime.%I ENABLE ROW LEVEL SECURITY',tab);
  EXECUTE format('CREATE POLICY agent_person ON agent_runtime.%I TO mundoazul_app USING(user_id=current_setting(''app.user_id'',true)) WITH CHECK(user_id=current_setting(''app.user_id'',true))',tab);
  EXECUTE format('CREATE POLICY agent_ops_read ON agent_runtime.%I FOR SELECT TO mundoazul_ops USING(agent_runtime.ops_role() IS NOT NULL)',tab);
  EXECUTE format('CREATE POLICY agent_worker ON agent_runtime.%I TO mundoazul_worker USING(true) WITH CHECK(true)',tab);
  EXECUTE format('GRANT SELECT,INSERT,UPDATE,DELETE ON agent_runtime.%I TO mundoazul_app,mundoazul_worker',tab);
  EXECUTE format('GRANT SELECT ON agent_runtime.%I TO mundoazul_ops',tab);
 END LOOP;
END $$;
--> statement-breakpoint
ALTER TABLE agent_runtime.worker_status ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY agent_worker_status ON agent_runtime.worker_status TO mundoazul_worker USING(true) WITH CHECK(true);
--> statement-breakpoint
CREATE POLICY agent_ops_worker_status ON agent_runtime.worker_status FOR SELECT TO mundoazul_ops USING(agent_runtime.ops_role() IS NOT NULL);
--> statement-breakpoint
GRANT SELECT,INSERT,UPDATE,DELETE ON agent_runtime.worker_status TO mundoazul_worker;
--> statement-breakpoint
GRANT SELECT ON agent_runtime.worker_status TO mundoazul_ops;
--> statement-breakpoint
GRANT SELECT ON agent_runtime.runtime_versions TO mundoazul_worker;
--> statement-breakpoint
CREATE POLICY agent_worker_versions ON agent_runtime.runtime_versions FOR SELECT TO mundoazul_worker USING(true);
--> statement-breakpoint
GRANT USAGE ON ALL SEQUENCES IN SCHEMA agent_runtime TO mundoazul_worker,mundoazul_app;
--> statement-breakpoint
GRANT SELECT(id,name,is_anonymous) ON public."user" TO mundoazul_ops;
--> statement-breakpoint
CREATE POLICY agent_ops_person ON public."user" FOR SELECT TO mundoazul_ops USING(agent_runtime.ops_role() IS NOT NULL);
