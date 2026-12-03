-- Goals, evidence, immutable plan versions and notes share the canonical person lock.
CREATE TABLE personalization.journey_state (
 user_id text PRIMARY KEY REFERENCES public."user"(id) ON DELETE CASCADE,
 revision integer NOT NULL DEFAULT 0 CHECK(revision>=0),
 goals_revision integer NOT NULL DEFAULT 0 CHECK(goals_revision>=0),
 alias_sequence integer NOT NULL DEFAULT 0 CHECK(alias_sequence>=0),
 plan_sequence integer NOT NULL DEFAULT 0 CHECK(plan_sequence>=0),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
--> statement-breakpoint
CREATE TABLE personalization.personal_goals (
 user_id text NOT NULL REFERENCES personalization.journey_state(user_id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
 goal_id uuid NOT NULL,
 alias text NOT NULL CHECK(alias ~ '^objetivo-[1-9][0-9]{0,8}$'),
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 title text CHECK(length(title)<=160),
 description text CHECK(length(description)<=1200),
 priority smallint NOT NULL CHECK(priority BETWEEN 1 AND 3),
 state text NOT NULL CHECK(state IN('draft','active','paused','completed','archived')),
 completed_explicitly boolean NOT NULL DEFAULT false,
 deleted boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(user_id,goal_id), UNIQUE(user_id,alias),
 CHECK((deleted AND title IS NULL AND description IS NULL) OR (NOT deleted AND length(title)>0 AND description IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE personalization.goal_milestones (
 user_id text NOT NULL,
 milestone_id uuid NOT NULL,
 goal_id uuid NOT NULL,
 position smallint NOT NULL CHECK(position BETWEEN 0 AND 11),
 title text CHECK(length(title)<=160),
 activity_id text CHECK(activity_id IN('lista-compras','parejas','rutina','caminata','estafa','mensaje','foto-familiar','medicinas','agenda','agua','plato')),
 deleted boolean NOT NULL DEFAULT false,
 PRIMARY KEY(user_id,milestone_id), UNIQUE(user_id,goal_id,position),
 FOREIGN KEY(user_id,goal_id) REFERENCES personalization.personal_goals(user_id,goal_id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
 CHECK((deleted AND title IS NULL) OR (NOT deleted AND length(title)>0))
);
--> statement-breakpoint
ALTER TABLE public.activity_log ADD CONSTRAINT activity_log_person_id UNIQUE(user_id,id);
--> statement-breakpoint
CREATE TABLE personalization.milestone_entries (
 user_id text NOT NULL,
 entry_id uuid NOT NULL,
 milestone_id uuid NOT NULL,
 kind text NOT NULL CHECK(kind IN('self_report','activity_record','screen_observation')),
 outcome text NOT NULL CHECK(outcome IN('progress','completed')),
 note text CHECK(length(note)<=1200),
 activity_log_id uuid,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 retracted_at timestamptz,
 PRIMARY KEY(user_id,entry_id), UNIQUE(user_id,milestone_id,activity_log_id),
 FOREIGN KEY(user_id,milestone_id) REFERENCES personalization.goal_milestones(user_id,milestone_id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
 FOREIGN KEY(user_id,activity_log_id) REFERENCES public.activity_log(user_id,id) ON DELETE SET NULL(activity_log_id) DEFERRABLE INITIALLY DEFERRED,
 CHECK(kind='activity_record' OR activity_log_id IS NULL)
);
--> statement-breakpoint
CREATE INDEX milestone_entry_read ON personalization.milestone_entries(user_id,milestone_id,created_at,entry_id);
--> statement-breakpoint
CREATE TABLE personalization.personal_plan_versions (
 user_id text NOT NULL REFERENCES personalization.journey_state(user_id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
 plan_id uuid NOT NULL,
 version integer NOT NULL CHECK(version>0),
 state text NOT NULL CHECK(state IN('draft','active','superseded','cancelled')),
 facts_revision integer NOT NULL CHECK(facts_revision>=0),
 goals_revision integer NOT NULL CHECK(goals_revision>=0),
 rules_version text NOT NULL CHECK(rules_version='personal-plan-1'),
 start_date date NOT NULL,
 days smallint NOT NULL CHECK(days BETWEEN 1 AND 7),
 warnings jsonb NOT NULL DEFAULT '[]' CHECK(jsonb_typeof(warnings)='array' AND jsonb_array_length(warnings)<=12),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(user_id,plan_id), UNIQUE(user_id,version)
);
--> statement-breakpoint
CREATE UNIQUE INDEX personal_plan_one_active ON personalization.personal_plan_versions(user_id) WHERE state='active';
--> statement-breakpoint
CREATE TABLE personalization.personal_plan_items (
 user_id text NOT NULL,
 item_id uuid NOT NULL,
 plan_id uuid NOT NULL,
 day date NOT NULL,
 position smallint NOT NULL CHECK(position>=0),
 goal_id uuid,
 milestone_id uuid,
 activity_id text NOT NULL CHECK(activity_id IN('lista-compras','parejas','rutina','caminata','estafa','mensaje','foto-familiar','medicinas','agenda','agua','plato')),
 minutes smallint NOT NULL CHECK(minutes BETWEEN 1 AND 60),
 mode text NOT NULL CHECK(mode IN('standard','seated_upper_body')),
 PRIMARY KEY(user_id,item_id), UNIQUE(user_id,plan_id,day,position),
 FOREIGN KEY(user_id,plan_id) REFERENCES personalization.personal_plan_versions(user_id,plan_id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
 FOREIGN KEY(user_id,goal_id) REFERENCES personalization.personal_goals(user_id,goal_id) DEFERRABLE INITIALLY DEFERRED,
 FOREIGN KEY(user_id,milestone_id) REFERENCES personalization.goal_milestones(user_id,milestone_id) DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE personalization.notebook_notes (
 user_id text NOT NULL REFERENCES personalization.journey_state(user_id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
 note_id uuid NOT NULL,
 alias text NOT NULL CHECK(alias ~ '^nota-[1-9][0-9]{0,8}$'),
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 title text CHECK(length(title)<=160),
 body text CHECK(length(body)<=6000),
 deleted boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(user_id,note_id), UNIQUE(user_id,alias),
 CHECK((deleted AND title IS NULL AND body IS NULL) OR (NOT deleted AND length(title)>0 AND length(body)>0))
);
--> statement-breakpoint
CREATE TABLE personalization.assessment_submissions (
 user_id text NOT NULL REFERENCES personalization.journey_state(user_id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
 submission_id uuid NOT NULL,
 instrument text NOT NULL CHECK(instrument='mundoazul-initial'),
 instrument_version text NOT NULL CHECK(instrument_version='1'),
 answers jsonb NOT NULL,
 interests jsonb NOT NULL,
 music jsonb NOT NULL,
 goals jsonb NOT NULL,
 submitted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(user_id,submission_id)
);
--> statement-breakpoint
CREATE TABLE personalization.journey_operations (
 user_id text NOT NULL REFERENCES personalization.journey_state(user_id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
 operation_id uuid NOT NULL,
 request_digest text CHECK(request_digest ~ '^[a-f0-9]{64}$'),
 entity_id uuid,
 resulting_revision integer NOT NULL CHECK(resulting_revision>0),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(user_id,operation_id)
);
--> statement-breakpoint
CREATE INDEX journey_operation_rate ON personalization.journey_operations(user_id,created_at);
--> statement-breakpoint
-- The migration owner alone also performs trusted auth linking. Application access always uses RLS.
DO $$ DECLARE tab text; BEGIN
 FOREACH tab IN ARRAY ARRAY['journey_state','personal_goals','goal_milestones','milestone_entries','personal_plan_versions','personal_plan_items','notebook_notes','assessment_submissions','journey_operations'] LOOP
  EXECUTE format('ALTER TABLE personalization.%I ENABLE ROW LEVEL SECURITY',tab);
  EXECUTE format('CREATE POLICY journey_owner ON personalization.%I TO mundoazul_app USING(user_id=current_setting(''app.user_id'',true) AND agent_runtime.person_session_valid()) WITH CHECK(user_id=current_setting(''app.user_id'',true) AND agent_runtime.person_session_valid())',tab);
  EXECUTE format('GRANT SELECT,INSERT,UPDATE ON personalization.%I TO mundoazul_app',tab);
 END LOOP;
END $$;
