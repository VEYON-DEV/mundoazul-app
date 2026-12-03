CREATE FUNCTION personalization.link_journey(source_person text,target_person text) RETURNS void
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
  FOR item IN SELECT goal_id FROM personalization.personal_goals WHERE user_id=source_person ORDER BY goal_id LOOP
   next_alias:=next_alias+1;
   UPDATE personalization.personal_goals SET alias='objetivo-'||next_alias WHERE user_id=source_person AND goal_id=item.goal_id;
  END LOOP;
  FOR item IN SELECT note_id FROM personalization.notebook_notes WHERE user_id=source_person ORDER BY note_id LOOP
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
 -- Preserve the source records referenced by goal evidence; the auth hook deletes the anonymous user afterwards.
 UPDATE public.activity_log SET user_id=target_person WHERE user_id=source_person;
 previous_link_setting:=current_setting('app.linking_persons',true);
 PERFORM set_config('app.linking_persons','true',true);
 INSERT INTO public.assessments(user_id,answers,interests,music,goals,route,created_at,updated_at,last_operation_id)
  SELECT target_person,answers,interests,music,goals,route,created_at,updated_at,last_operation_id
  FROM public.assessments WHERE user_id=source_person ON CONFLICT(user_id) DO NOTHING;
 PERFORM set_config('app.linking_persons',coalesce(previous_link_setting,''),true);
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION personalization.link_journey(text,text) FROM PUBLIC;
--> statement-breakpoint
ALTER FUNCTION agent_runtime.link_persons(text,text) RENAME TO link_persons_before_journey;
--> statement-breakpoint
CREATE FUNCTION agent_runtime.link_persons(source_person text,target_person text) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 PERFORM agent_runtime.link_persons_before_journey(source_person,target_person);
 PERFORM personalization.link_journey(source_person,target_person);
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION agent_runtime.link_persons(text,text) FROM PUBLIC;
