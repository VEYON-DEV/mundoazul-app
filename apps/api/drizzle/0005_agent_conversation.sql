-- Agent runtime owns a separate namespace. Public product tables remain unchanged.
CREATE SCHEMA agent_runtime;
--> statement-breakpoint
GRANT USAGE ON SCHEMA agent_runtime TO mundoazul_app;
--> statement-breakpoint
CREATE TABLE agent_runtime.conversations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id text NOT NULL REFERENCES public."user"(id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(user_id,id)
);
--> statement-breakpoint
CREATE TABLE agent_runtime.conversation_roots (
 user_id text PRIMARY KEY REFERENCES public."user"(id) ON DELETE CASCADE,
 conversation_id uuid NOT NULL UNIQUE,
 context_epoch bigint NOT NULL DEFAULT 1 CHECK(context_epoch>0),
 generation bigint NOT NULL DEFAULT 0 CHECK(generation>=0),
 last_activity_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(user_id,conversation_id) REFERENCES agent_runtime.conversations(user_id,id) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE agent_runtime.turns (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id text NOT NULL,
 conversation_id uuid NOT NULL,
 session_id text NOT NULL,
 client_turn_id uuid NOT NULL,
 request_digest text NOT NULL CHECK(request_digest ~ '^[a-f0-9]{64}$'),
 context_epoch bigint NOT NULL CHECK(context_epoch>0),
 generation bigint NOT NULL CHECK(generation>0),
 source_cursor bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
 surface text NOT NULL CHECK(surface IN ('app','companion','internal')),
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','completed','superseded','cancelled','failed')),
 interrupted_turn_id uuid,
 playback_status text NOT NULL DEFAULT 'pending' CHECK(playback_status IN ('pending','completed','interrupted')),
 heard_ms integer CHECK(heard_ms BETWEEN 0 AND 600000),
 interrupted boolean,
 completed_text text CHECK(octet_length(completed_text)<=32000),
 runtime_digest text,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 finished_at timestamptz,
 UNIQUE(user_id,id), UNIQUE(user_id,client_turn_id),
 FOREIGN KEY(user_id,conversation_id) REFERENCES agent_runtime.conversations(user_id,id) ON DELETE CASCADE,
 FOREIGN KEY(user_id,interrupted_turn_id) REFERENCES agent_runtime.turns(user_id,id),
 CHECK((heard_ms IS NULL)=(interrupted IS NULL)),
 CHECK((playback_status='pending')=(heard_ms IS NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX agent_one_active_turn ON agent_runtime.turns(user_id) WHERE status='active';
--> statement-breakpoint
CREATE INDEX agent_turn_context ON agent_runtime.turns(user_id,context_epoch,source_cursor);
--> statement-breakpoint
CREATE TABLE agent_runtime.messages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id text NOT NULL,
 conversation_id uuid NOT NULL,
 turn_id uuid NOT NULL,
 context_epoch bigint NOT NULL,
 role text NOT NULL CHECK(role IN ('user','assistant')),
 content text NOT NULL CHECK(length(content)>0 AND length(content)<=8000),
 is_partial boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(user_id,turn_id,role),
 FOREIGN KEY(user_id,conversation_id) REFERENCES agent_runtime.conversations(user_id,id) ON DELETE CASCADE,
 FOREIGN KEY(user_id,turn_id) REFERENCES agent_runtime.turns(user_id,id) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX agent_message_context ON agent_runtime.messages(user_id,context_epoch,turn_id,created_at);
--> statement-breakpoint
CREATE TABLE agent_runtime.audio_leases (
 user_id text PRIMARY KEY,
 conversation_id uuid NOT NULL,
 session_id text NOT NULL,
 generation bigint NOT NULL,
 context_epoch bigint NOT NULL,
 turn_id uuid NOT NULL,
 expires_at timestamptz NOT NULL,
 FOREIGN KEY(user_id,conversation_id) REFERENCES agent_runtime.conversations(user_id,id) ON DELETE CASCADE,
 FOREIGN KEY(user_id,turn_id) REFERENCES agent_runtime.turns(user_id,id) ON DELETE CASCADE
);
--> statement-breakpoint
DO $$ DECLARE tab text; BEGIN
 FOREACH tab IN ARRAY ARRAY['conversations','conversation_roots','turns','messages','audio_leases'] LOOP
  EXECUTE format('ALTER TABLE agent_runtime.%I ENABLE ROW LEVEL SECURITY',tab);
  EXECUTE format('CREATE POLICY agent_person ON agent_runtime.%I TO mundoazul_app USING(user_id=current_setting(''app.user_id'',true)) WITH CHECK(user_id=current_setting(''app.user_id'',true))',tab);
  EXECUTE format('GRANT SELECT,INSERT,UPDATE,DELETE ON agent_runtime.%I TO mundoazul_app',tab);
 END LOOP;
END $$;
--> statement-breakpoint
GRANT USAGE ON ALL SEQUENCES IN SCHEMA agent_runtime TO mundoazul_app;
