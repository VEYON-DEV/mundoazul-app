-- Retain minimal genuine personal evidence separately from game caps/wallet history.
CREATE TABLE personalization.activity_evidence (
 user_id text NOT NULL REFERENCES public."user"(id) ON DELETE CASCADE,
 evidence_id uuid NOT NULL, activity_id text NOT NULL, day date NOT NULL, recorded_at timestamptz NOT NULL,
 source_log_id uuid, PRIMARY KEY(user_id,evidence_id),
 FOREIGN KEY(user_id,source_log_id) REFERENCES public.activity_log(user_id,id) ON DELETE SET NULL(source_log_id) DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
INSERT INTO personalization.activity_evidence(user_id,evidence_id,activity_id,day,recorded_at,source_log_id)
 SELECT DISTINCT e.user_id,l.id,l.activity_id,l.day,l.created_at,l.id FROM personalization.milestone_entries e
 JOIN public.activity_log l ON l.user_id=e.user_id AND l.id=e.activity_log_id;
--> statement-breakpoint
SET CONSTRAINTS ALL IMMEDIATE;
--> statement-breakpoint
ALTER TABLE personalization.activity_evidence ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY personal_activity_owner ON personalization.activity_evidence TO mundoazul_app
 USING(user_id=current_setting('app.user_id',true) AND agent_runtime.person_session_valid());
--> statement-breakpoint
GRANT SELECT ON personalization.activity_evidence TO mundoazul_app;
--> statement-breakpoint
DO $$ DECLARE constraint_name text; BEGIN
 SELECT conname INTO constraint_name FROM pg_constraint WHERE conrelid='personalization.milestone_entries'::regclass
 AND confrelid='public.activity_log'::regclass AND contype='f';
 EXECUTE format('ALTER TABLE personalization.milestone_entries DROP CONSTRAINT %I',constraint_name);
END $$;
--> statement-breakpoint
ALTER TABLE personalization.milestone_entries ADD CONSTRAINT milestone_actual_evidence
 FOREIGN KEY(user_id,activity_log_id) REFERENCES personalization.activity_evidence(user_id,evidence_id)
 ON DELETE SET NULL(activity_log_id) DEFERRABLE INITIALLY DEFERRED;
--> statement-breakpoint
ALTER TABLE personalization.personal_plan_versions ADD COLUMN source_digest text CHECK(source_digest ~ '^[a-f0-9]{64}$');
--> statement-breakpoint
REVOKE INSERT,UPDATE ON personalization.assessment_submissions FROM mundoazul_app;
--> statement-breakpoint
REVOKE UPDATE ON personalization.personal_plan_items FROM mundoazul_app;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION personalization.record_activity_progress() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE changed uuid[]; goal uuid;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('mundoazul-agent:'||NEW.user_id,0));
 -- Capture only records that back an actual personal milestone, never a second wallet.
 IF EXISTS(SELECT 1 FROM personalization.goal_milestones m JOIN personalization.personal_goals g USING(user_id,goal_id)
  WHERE m.user_id=NEW.user_id AND m.activity_id=NEW.activity_id AND NOT m.deleted AND NOT g.deleted AND g.state='active') THEN
  INSERT INTO personalization.activity_evidence(user_id,evidence_id,activity_id,day,recorded_at,source_log_id)
   VALUES(NEW.user_id,NEW.id,NEW.activity_id,NEW.day,NEW.created_at,NEW.id) ON CONFLICT DO NOTHING;
 END IF;
 -- Credits are deliberately ignored: finishing beyond the daily cap is still real practice.
 WITH added AS(
  INSERT INTO personalization.milestone_entries(user_id,entry_id,milestone_id,kind,outcome,note,activity_log_id)
  SELECT NEW.user_id,gen_random_uuid(),m.milestone_id,'activity_record','completed','',NEW.id
  FROM personalization.goal_milestones m JOIN personalization.personal_goals g USING(user_id,goal_id)
  WHERE m.user_id=NEW.user_id AND m.activity_id=NEW.activity_id AND NOT m.deleted AND NOT g.deleted AND g.state='active'
   AND NOT EXISTS(SELECT 1 FROM personalization.milestone_entries e WHERE e.user_id=m.user_id AND e.milestone_id=m.milestone_id
    AND e.outcome='completed' AND e.retracted_at IS NULL AND(e.kind<>'activity_record' OR e.activity_log_id IS NOT NULL))
  ON CONFLICT DO NOTHING RETURNING milestone_id
 ) SELECT array_agg(DISTINCT m.goal_id) INTO changed FROM added a JOIN personalization.goal_milestones m
   ON m.user_id=NEW.user_id AND m.milestone_id=a.milestone_id;
 IF changed IS NULL THEN RETURN NEW; END IF;
 FOREACH goal IN ARRAY changed LOOP PERFORM personalization.refresh_goal_completion(NEW.user_id,goal); END LOOP;
 UPDATE personalization.journey_state SET revision=revision+1,updated_at=clock_timestamp() WHERE user_id=NEW.user_id;
 RETURN NEW;
END $$;

--> statement-breakpoint
CREATE OR REPLACE FUNCTION personalization.link_journey(source_person text,target_person text) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE incoming record; existing record; item record; next_alias integer; next_plan integer; previous_link_setting text;
BEGIN
 IF source_person=target_person THEN RETURN; END IF;
 IF NOT EXISTS(SELECT 1 FROM public."user" WHERE id=source_person AND is_anonymous IS TRUE)
  OR NOT EXISTS(SELECT 1 FROM public."user" WHERE id=target_person AND is_anonymous IS NOT TRUE) THEN
  RAISE EXCEPTION 'invalid_personal_account_link';
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('mundoazul-agent:'||least(source_person,target_person),0));
 PERFORM pg_advisory_xact_lock(hashtextextended('mundoazul-agent:'||greatest(source_person,target_person),0));
 SELECT * INTO incoming FROM personalization.journey_state WHERE user_id=source_person FOR UPDATE;
 IF FOUND THEN
  INSERT INTO personalization.journey_state(user_id) VALUES(target_person) ON CONFLICT DO NOTHING;
  SELECT * INTO existing FROM personalization.journey_state WHERE user_id=target_person FOR UPDATE;
  IF (SELECT count(*) FROM personalization.personal_goals WHERE user_id IN(source_person,target_person) AND NOT deleted)>128
   OR (SELECT count(*) FROM personalization.notebook_notes WHERE user_id IN(source_person,target_person) AND NOT deleted)>200 THEN
   RAISE EXCEPTION 'personal_merge_limit';
  END IF;
  next_alias:=greatest(existing.alias_sequence,incoming.alias_sequence);
  FOR item IN SELECT goal_id FROM personalization.personal_goals WHERE user_id=source_person ORDER BY created_at,goal_id LOOP
   next_alias:=next_alias+1;
   UPDATE personalization.personal_goals SET alias='objetivo-'||next_alias WHERE user_id=source_person AND goal_id=item.goal_id;
  END LOOP;
  FOR item IN SELECT note_id FROM personalization.notebook_notes WHERE user_id=source_person ORDER BY created_at,note_id LOOP
   next_alias:=next_alias+1;
   UPDATE personalization.notebook_notes SET alias='nota-'||next_alias WHERE user_id=source_person AND note_id=item.note_id;
  END LOOP;
  next_plan:=greatest(existing.plan_sequence,incoming.plan_sequence);
  FOR item IN SELECT plan_id FROM personalization.personal_plan_versions WHERE user_id=source_person ORDER BY version LOOP
   next_plan:=next_plan+1;
   UPDATE personalization.personal_plan_versions SET version=next_plan,
    state=CASE WHEN state='active' THEN 'superseded' ELSE state END WHERE user_id=source_person AND plan_id=item.plan_id;
  END LOOP;
  -- An old operation is inert after the owner merge; never bind a pending request to another intent.
  UPDATE personalization.journey_operations SET request_digest=NULL WHERE user_id IN(source_person,target_person);
  UPDATE personalization.journey_operations s SET operation_id=gen_random_uuid()
   WHERE s.user_id=source_person AND EXISTS(SELECT 1 FROM personalization.journey_operations t
    WHERE t.user_id=target_person AND t.operation_id=s.operation_id);
  UPDATE personalization.assessment_submissions s SET source_operation_id=NULL
   WHERE s.user_id=source_person AND s.source_operation_id IS NOT NULL AND EXISTS(
    SELECT 1 FROM personalization.assessment_submissions t WHERE t.user_id=target_person AND t.source_operation_id=s.source_operation_id);
  UPDATE personalization.activity_evidence SET user_id=target_person,source_log_id=NULL WHERE user_id=source_person;
  UPDATE personalization.personal_goals SET user_id=target_person WHERE user_id=source_person;
  UPDATE personalization.goal_milestones SET user_id=target_person WHERE user_id=source_person;
  UPDATE personalization.milestone_entries SET user_id=target_person WHERE user_id=source_person;
  UPDATE personalization.personal_plan_versions SET user_id=target_person WHERE user_id=source_person;
  UPDATE personalization.personal_plan_items SET user_id=target_person WHERE user_id=source_person;
  UPDATE personalization.notebook_notes SET user_id=target_person WHERE user_id=source_person;
  UPDATE personalization.assessment_submissions SET user_id=target_person WHERE user_id=source_person;
  UPDATE personalization.journey_operations SET user_id=target_person WHERE user_id=source_person;
  UPDATE personalization.journey_state SET revision=greatest(incoming.revision,existing.revision)+1,
   goals_revision=greatest(incoming.goals_revision,existing.goals_revision)+1,alias_sequence=next_alias,
   plan_sequence=next_plan,updated_at=clock_timestamp() WHERE user_id=target_person;
  DELETE FROM personalization.journey_state WHERE user_id=source_person;
 END IF;
 -- Game logs/caps and wallet keep the existing link policy; only minimal personal evidence is transferred.
 previous_link_setting:=current_setting('app.linking_persons',true);
 PERFORM set_config('app.linking_persons','true',true);
 INSERT INTO public.assessments(user_id,answers,interests,music,goals,route,created_at,updated_at,last_operation_id)
  SELECT target_person,answers,interests,music,goals,route,created_at,updated_at,last_operation_id
  FROM public.assessments WHERE user_id=source_person ON CONFLICT(user_id) DO NOTHING;
 PERFORM set_config('app.linking_persons',coalesce(previous_link_setting,''),true);
END $$;

