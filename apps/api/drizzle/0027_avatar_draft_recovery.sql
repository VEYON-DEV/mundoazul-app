-- Persist pieces only. Images, renders and photo-derived hashes never enter these rows.
CREATE TABLE public.avatar_proposals (
 user_id text NOT NULL REFERENCES public."user"(id) ON DELETE CASCADE,
 proposal_id uuid NOT NULL DEFAULT gen_random_uuid(),operation_id uuid NOT NULL,
 round smallint NOT NULL CHECK(round BETWEEN 0 AND 2),base_revision integer NOT NULL CHECK(base_revision>=0),
 config jsonb NOT NULL CHECK(octet_length(config::text)<=12288),changes jsonb NOT NULL CHECK(octet_length(changes::text)<=32768),
 sees_cane boolean NOT NULL DEFAULT false,catalog_version text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 expires_at timestamptz NOT NULL DEFAULT clock_timestamp()+interval '7 days',
 PRIMARY KEY(user_id,proposal_id),UNIQUE(user_id,operation_id)
);
--> statement-breakpoint
ALTER TABLE public.avatar_proposals ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY avatar_proposal_owner ON public.avatar_proposals TO mundoazul_app
 USING(user_id=current_setting('app.user_id',true) AND agent_runtime.person_session_valid())
 WITH CHECK(user_id=current_setting('app.user_id',true) AND agent_runtime.person_session_valid());
--> statement-breakpoint
GRANT SELECT,INSERT,UPDATE,DELETE ON public.avatar_proposals TO mundoazul_app;
--> statement-breakpoint
CREATE INDEX avatar_proposal_recent ON public.avatar_proposals(user_id,updated_at DESC);
--> statement-breakpoint
-- A stable opaque business key fences a paid step even after an API restart; it contains no image-derived data.
ALTER TABLE agent_runtime.provider_attempts ADD COLUMN source_key text CHECK(length(source_key) BETWEEN 1 AND 240);
--> statement-breakpoint
CREATE UNIQUE INDEX agent_attempt_source_once ON agent_runtime.provider_attempts(operation,source_key) WHERE source_key IS NOT NULL;
