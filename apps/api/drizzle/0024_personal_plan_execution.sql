CREATE TABLE personalization.plan_executions (
 user_id text NOT NULL REFERENCES public."user"(id) ON DELETE CASCADE,
 execution_id uuid NOT NULL DEFAULT gen_random_uuid(), operation_id uuid NOT NULL,
 session_id text, item_id uuid NOT NULL, plan_id uuid NOT NULL, plan_version integer NOT NULL CHECK(plan_version>0),
 activity_id text NOT NULL, mode text NOT NULL CHECK(mode IN('standard','seated_upper_body')),
 facts_revision integer NOT NULL, goals_revision integer NOT NULL,
 started_at timestamptz NOT NULL DEFAULT clock_timestamp(), expires_at timestamptz NOT NULL DEFAULT clock_timestamp()+interval '6 hours',
 completion_digest text CHECK(completion_digest ~ '^[a-f0-9]{64}$'), completion_response jsonb,
 PRIMARY KEY(user_id,execution_id), UNIQUE(user_id,operation_id),
 FOREIGN KEY(user_id,item_id) REFERENCES personalization.personal_plan_items(user_id,item_id) DEFERRABLE INITIALLY DEFERRED,
 FOREIGN KEY(user_id,plan_id) REFERENCES personalization.personal_plan_versions(user_id,plan_id) DEFERRABLE INITIALLY DEFERRED,
 CHECK((completion_digest IS NULL)=(completion_response IS NULL))
);
--> statement-breakpoint
ALTER TABLE personalization.plan_executions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY plan_execution_owner ON personalization.plan_executions TO mundoazul_app
 USING(user_id=current_setting('app.user_id',true) AND agent_runtime.person_session_valid())
 WITH CHECK(user_id=current_setting('app.user_id',true) AND agent_runtime.person_session_valid());
--> statement-breakpoint
GRANT SELECT,INSERT,UPDATE ON personalization.plan_executions TO mundoazul_app;
--> statement-breakpoint
CREATE INDEX plan_execution_rate ON personalization.plan_executions(user_id,started_at);
--> statement-breakpoint
ALTER FUNCTION agent_runtime.link_persons(text,text) RENAME TO link_persons_before_executions;
--> statement-breakpoint
CREATE FUNCTION agent_runtime.link_persons(source_person text,target_person text) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 IF source_person=target_person THEN RETURN; END IF;
 IF NOT EXISTS(SELECT 1 FROM public."user" WHERE id=source_person AND is_anonymous IS TRUE)
  OR NOT EXISTS(SELECT 1 FROM public."user" WHERE id=target_person AND is_anonymous IS NOT TRUE) THEN
  RAISE EXCEPTION 'invalid_personal_account_link';
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('mundoazul-agent:'||least(source_person,target_person),0));
 PERFORM pg_advisory_xact_lock(hashtextextended('mundoazul-agent:'||greatest(source_person,target_person),0));
 UPDATE personalization.plan_executions s SET operation_id=gen_random_uuid()
  WHERE s.user_id=source_person AND EXISTS(SELECT 1 FROM personalization.plan_executions t WHERE t.user_id=target_person AND t.operation_id=s.operation_id);
 -- A running source-account exercise cannot be resumed with the target session after linking.
 UPDATE personalization.plan_executions SET user_id=target_person,session_id=NULL WHERE user_id=source_person;
 PERFORM agent_runtime.link_persons_before_executions(source_person,target_person);
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION agent_runtime.link_persons(text,text) FROM PUBLIC;
