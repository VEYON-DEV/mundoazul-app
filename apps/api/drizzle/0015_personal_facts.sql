CREATE SCHEMA personalization;
--> statement-breakpoint
GRANT USAGE ON SCHEMA personalization TO mundoazul_app;
--> statement-breakpoint
CREATE TABLE personalization.person_state (
 user_id text PRIMARY KEY REFERENCES public."user"(id) ON DELETE CASCADE,
 revision integer NOT NULL DEFAULT 0 CHECK(revision>=0),
 alias_sequence integer NOT NULL DEFAULT 0 CHECK(alias_sequence>=0),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
--> statement-breakpoint
CREATE TABLE personalization.personal_facts (
 user_id text NOT NULL REFERENCES public."user"(id) ON DELETE CASCADE,
 fact_id uuid NOT NULL,
 revision integer NOT NULL CHECK(revision>0),
 alias text NOT NULL CHECK(alias ~ '^[a-z]+-[1-9][0-9]{0,8}$'),
 kind text NOT NULL CHECK(kind IN ('allergy','condition_reported','medication_reported','mobility','available_minutes','preferred_activities','communication_preference')),
 value jsonb CHECK(octet_length(value::text)<=2048),
 source_kind text NOT NULL CHECK(source_kind IN ('manual','conversation')),
 source_turn_id uuid,
 consent_mode text NOT NULL CHECK(consent_mode IN ('explicit_request','confirmed_proposal')),
 confirmed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 deleted boolean NOT NULL DEFAULT false,
 superseded_at timestamptz,
 PRIMARY KEY(user_id,fact_id,revision),
 FOREIGN KEY(user_id,source_turn_id) REFERENCES agent_runtime.turns(user_id,id) ON DELETE SET NULL(source_turn_id) DEFERRABLE INITIALLY DEFERRED,
 CHECK((deleted AND value IS NULL) OR (NOT deleted AND value IS NOT NULL)),
 CHECK(source_kind='conversation' OR source_turn_id IS NULL)
);
--> statement-breakpoint
CREATE UNIQUE INDEX personal_fact_current ON personalization.personal_facts(user_id,fact_id) WHERE superseded_at IS NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX personal_fact_alias ON personalization.personal_facts(user_id,alias) WHERE superseded_at IS NULL;
--> statement-breakpoint
CREATE INDEX personal_fact_read ON personalization.personal_facts(user_id,confirmed_at,fact_id) WHERE superseded_at IS NULL AND NOT deleted;
--> statement-breakpoint
-- Minimal receipts contain references, not copies of health values or provider text.
CREATE TABLE personalization.personal_operations (
 user_id text NOT NULL REFERENCES public."user"(id) ON DELETE CASCADE,
 operation_id uuid NOT NULL,
 request_digest text NOT NULL CHECK(request_digest ~ '^[a-f0-9]{64}$'),
 fact_id uuid NOT NULL,
 resulting_revision integer NOT NULL CHECK(resulting_revision>0),
 event_id uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(user_id,operation_id),
 FOREIGN KEY(user_id,event_id) REFERENCES agent_runtime.context_events(user_id,id) DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
DO $$ DECLARE tab text; BEGIN
 FOREACH tab IN ARRAY ARRAY['person_state','personal_facts','personal_operations'] LOOP
  EXECUTE format('ALTER TABLE personalization.%I ENABLE ROW LEVEL SECURITY',tab);
  EXECUTE format('ALTER TABLE personalization.%I FORCE ROW LEVEL SECURITY',tab);
  EXECUTE format('CREATE POLICY personal_owner ON personalization.%I TO mundoazul_app USING(user_id=current_setting(''app.user_id'',true) AND agent_runtime.person_session_valid()) WITH CHECK(user_id=current_setting(''app.user_id'',true) AND agent_runtime.person_session_valid())',tab);
  EXECUTE format('GRANT SELECT,INSERT,UPDATE ON personalization.%I TO mundoazul_app',tab);
 END LOOP;
END $$;
