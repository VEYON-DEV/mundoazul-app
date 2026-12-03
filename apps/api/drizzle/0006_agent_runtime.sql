DO $$ BEGIN
 IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='mundoazul_ops') THEN CREATE ROLE mundoazul_ops NOLOGIN; END IF;
 IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='mundoazul_worker') THEN CREATE ROLE mundoazul_worker NOLOGIN; END IF;
END $$;
--> statement-breakpoint
GRANT mundoazul_ops,mundoazul_worker TO CURRENT_USER;
--> statement-breakpoint
GRANT USAGE ON SCHEMA agent_runtime TO mundoazul_ops,mundoazul_worker;
--> statement-breakpoint
CREATE TABLE agent_runtime.ops_operators (
 user_id text PRIMARY KEY REFERENCES public."user"(id) ON DELETE CASCADE,
 role text NOT NULL CHECK(role IN ('viewer','admin')),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
--> statement-breakpoint
CREATE FUNCTION agent_runtime.ops_role() RETURNS text LANGUAGE sql STABLE SECURITY DEFINER
 SET search_path=pg_catalog,pg_temp AS $$
 SELECT o.role FROM agent_runtime.ops_operators o JOIN public.session s ON s.user_id=o.user_id
 JOIN public."user" u ON u.id=o.user_id
 WHERE o.user_id=current_setting('app.ops_user_id',true)
 AND s.id=current_setting('app.ops_session_id',true) AND s.expires_at>clock_timestamp() AND u.is_anonymous IS NOT TRUE
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION agent_runtime.ops_role() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION agent_runtime.ops_role() TO mundoazul_ops;
--> statement-breakpoint
CREATE TABLE agent_runtime.runtime_configuration (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 configuration jsonb NOT NULL CHECK(octet_length(configuration::text)<=66560),
 digest text NOT NULL CHECK(digest ~ '^[a-f0-9]{64}$'),
 revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
--> statement-breakpoint
CREATE TABLE agent_runtime.runtime_versions (
 revision bigint PRIMARY KEY,
 digest text NOT NULL,
 configuration jsonb NOT NULL,
 operator_id text REFERENCES public."user"(id) ON DELETE SET NULL,
 reason text NOT NULL CHECK(length(reason) BETWEEN 1 AND 280),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
--> statement-breakpoint
CREATE TABLE agent_runtime.rate_cards (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 runtime_digest text NOT NULL,
 model_id text NOT NULL,
 provider_id text NOT NULL,
 remote_id text NOT NULL,
 pricing jsonb,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(runtime_digest,model_id)
);
--> statement-breakpoint
CREATE TABLE agent_runtime.ops_audit_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 operator_id text REFERENCES public."user"(id) ON DELETE SET NULL,
 action text NOT NULL,
 target text NOT NULL,
 details jsonb NOT NULL DEFAULT '{}',
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
--> statement-breakpoint
CREATE TABLE agent_runtime.tool_calls (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id text NOT NULL,
 conversation_id uuid NOT NULL, turn_id uuid NOT NULL, context_epoch bigint NOT NULL,
 step integer NOT NULL CHECK(step BETWEEN 0 AND 2), ordinal integer NOT NULL CHECK(ordinal BETWEEN 1 AND 2),
 call_id text NOT NULL CHECK(length(call_id) BETWEEN 1 AND 200), name text NOT NULL,
 call jsonb NOT NULL CHECK(octet_length(call::text)<=4096),
 status text NOT NULL DEFAULT 'admitted' CHECK(status IN ('admitted','completed','failed','unknown')),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(), finished_at timestamptz,
 UNIQUE(user_id,id), UNIQUE(user_id,turn_id,call_id), UNIQUE(user_id,turn_id,step,ordinal),
 FOREIGN KEY(user_id,turn_id) REFERENCES agent_runtime.turns(user_id,id) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE agent_runtime.tool_results (
 activity_id uuid PRIMARY KEY, user_id text NOT NULL,
 result jsonb NOT NULL CHECK(octet_length(result::text)<=32768),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(user_id,activity_id) REFERENCES agent_runtime.tool_calls(user_id,id) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE agent_runtime.model_inputs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id text NOT NULL, turn_id uuid NOT NULL,
 step integer NOT NULL CHECK(step BETWEEN 0 AND 2), runtime_digest text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(), UNIQUE(user_id,id),
 FOREIGN KEY(user_id,turn_id) REFERENCES agent_runtime.turns(user_id,id) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE agent_runtime.tool_inclusions (
 user_id text NOT NULL, input_id uuid NOT NULL, activity_id uuid NOT NULL, model_result jsonb,
 PRIMARY KEY(input_id,activity_id),
 FOREIGN KEY(user_id,input_id) REFERENCES agent_runtime.model_inputs(user_id,id) ON DELETE CASCADE,
 FOREIGN KEY(user_id,activity_id) REFERENCES agent_runtime.tool_calls(user_id,id) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE agent_runtime.context_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id text NOT NULL, conversation_id uuid NOT NULL,
 context_epoch bigint NOT NULL, source_key text NOT NULL, provenance text NOT NULL CHECK(provenance IN ('app_activity','server_event')),
 content text NOT NULL CHECK(octet_length(content)<=16384), created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(user_id,id), UNIQUE(user_id,context_epoch,source_key),
 FOREIGN KEY(user_id,conversation_id) REFERENCES agent_runtime.conversations(user_id,id) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE agent_runtime.model_events (
 user_id text NOT NULL, input_id uuid NOT NULL, event_id uuid NOT NULL,
 model_role text NOT NULL, content text NOT NULL,
 PRIMARY KEY(input_id,event_id),
 FOREIGN KEY(user_id,input_id) REFERENCES agent_runtime.model_inputs(user_id,id) ON DELETE CASCADE,
 FOREIGN KEY(user_id,event_id) REFERENCES agent_runtime.context_events(user_id,id) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE agent_runtime.provider_attempts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id text NOT NULL,
 turn_id uuid, operation text NOT NULL CHECK(operation IN ('conversation','curator','checkpoint','avatar','stt','tts')),
 rate_card_id uuid NOT NULL REFERENCES agent_runtime.rate_cards(id), runtime_digest text NOT NULL,
 status text NOT NULL DEFAULT 'admitted' CHECK(status IN ('admitted','completed','failed','unknown')),
 usage jsonb NOT NULL DEFAULT '{}', amount numeric(24,12), currency text NOT NULL DEFAULT 'USD',
 failure_code text, duration_ms integer, first_output_ms integer,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(), finished_at timestamptz,
 FOREIGN KEY(user_id,turn_id) REFERENCES agent_runtime.turns(user_id,id) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX agent_attempt_person ON agent_runtime.provider_attempts(user_id,created_at,id);
--> statement-breakpoint
CREATE TABLE agent_runtime.trace_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id text NOT NULL, turn_id uuid NOT NULL,
 kind text NOT NULL, step integer, elapsed_ms integer NOT NULL CHECK(elapsed_ms>=0),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(), UNIQUE(user_id,id),
 FOREIGN KEY(user_id,turn_id) REFERENCES agent_runtime.turns(user_id,id) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX agent_trace_turn ON agent_runtime.trace_events(user_id,turn_id,created_at,id);
--> statement-breakpoint
CREATE TABLE agent_runtime.trace_payloads (
 event_id uuid PRIMARY KEY, user_id text NOT NULL, payload jsonb NOT NULL CHECK(octet_length(payload::text)<=65536),
 expires_at timestamptz NOT NULL DEFAULT clock_timestamp()+interval '24 hours',
 FOREIGN KEY(user_id,event_id) REFERENCES agent_runtime.trace_events(user_id,id) ON DELETE CASCADE
);
--> statement-breakpoint
DO $$ DECLARE tab text; BEGIN
 FOREACH tab IN ARRAY ARRAY['conversations','conversation_roots','turns','messages','audio_leases',
  'tool_calls','tool_results','model_inputs','tool_inclusions','context_events','model_events','provider_attempts','trace_events','trace_payloads'] LOOP
  EXECUTE format('ALTER TABLE agent_runtime.%I ENABLE ROW LEVEL SECURITY',tab);
  IF tab NOT IN ('conversations','conversation_roots','turns','messages','audio_leases') THEN
   EXECUTE format('CREATE POLICY agent_person ON agent_runtime.%I TO mundoazul_app USING(user_id=current_setting(''app.user_id'',true)) WITH CHECK(user_id=current_setting(''app.user_id'',true))',tab);
   EXECUTE format('GRANT SELECT,INSERT,UPDATE,DELETE ON agent_runtime.%I TO mundoazul_app',tab);
  END IF;
  EXECUTE format('CREATE POLICY agent_ops_read ON agent_runtime.%I FOR SELECT TO mundoazul_ops USING(agent_runtime.ops_role() IS NOT NULL)',tab);
  EXECUTE format('CREATE POLICY agent_worker ON agent_runtime.%I TO mundoazul_worker USING(true) WITH CHECK(true)',tab);
  EXECUTE format('GRANT SELECT ON agent_runtime.%I TO mundoazul_ops',tab);
  EXECUTE format('GRANT SELECT,INSERT,UPDATE,DELETE ON agent_runtime.%I TO mundoazul_worker',tab);
 END LOOP;
 FOREACH tab IN ARRAY ARRAY['runtime_configuration','runtime_versions','rate_cards','ops_audit_events'] LOOP
  EXECUTE format('ALTER TABLE agent_runtime.%I ENABLE ROW LEVEL SECURITY',tab);
  EXECUTE format('CREATE POLICY runtime_ops_read ON agent_runtime.%I FOR SELECT TO mundoazul_ops USING(agent_runtime.ops_role() IS NOT NULL)',tab);
  EXECUTE format('CREATE POLICY runtime_ops_write ON agent_runtime.%I TO mundoazul_ops USING(agent_runtime.ops_role()=''admin'') WITH CHECK(agent_runtime.ops_role()=''admin'')',tab);
  EXECUTE format('GRANT SELECT,INSERT,UPDATE ON agent_runtime.%I TO mundoazul_ops',tab);
  IF tab IN ('runtime_configuration','rate_cards') THEN
   EXECUTE format('CREATE POLICY runtime_app_read ON agent_runtime.%I FOR SELECT TO mundoazul_app,mundoazul_worker USING(true)',tab);
   EXECUTE format('GRANT SELECT ON agent_runtime.%I TO mundoazul_app,mundoazul_worker',tab);
  END IF;
 END LOOP;
END $$;
--> statement-breakpoint
CREATE FUNCTION agent_runtime.reject_immutable_update() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 RAISE EXCEPTION 'immutable_runtime_provenance';
END $$;
--> statement-breakpoint
CREATE TRIGGER agent_immutable_rates BEFORE UPDATE OR DELETE ON agent_runtime.rate_cards
 FOR EACH ROW EXECUTE FUNCTION agent_runtime.reject_immutable_update();
--> statement-breakpoint
CREATE TRIGGER agent_immutable_versions BEFORE UPDATE OR DELETE ON agent_runtime.runtime_versions
 FOR EACH ROW EXECUTE FUNCTION agent_runtime.reject_immutable_update();
--> statement-breakpoint
GRANT USAGE ON ALL SEQUENCES IN SCHEMA agent_runtime TO mundoazul_ops,mundoazul_worker;
