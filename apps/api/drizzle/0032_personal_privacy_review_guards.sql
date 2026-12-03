-- Persist the privacy boundary across API image changes. No provider or global erasure is triggered.
CREATE FUNCTION personalization.retire_context(person text) RETURNS boolean
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE root record; tab text;
BEGIN
 IF current_setting('role',true)='mundoazul_app' AND
  (person<>coalesce(current_setting('app.user_id',true),'') OR NOT agent_runtime.person_session_valid()) THEN
  RAISE EXCEPTION 'personal_context_owner_required' USING ERRCODE='42501';
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('mundoazul-agent:'||person,0));
 SELECT * INTO root FROM agent_runtime.conversation_roots WHERE user_id=person FOR UPDATE;
 IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM personalization.context_exposures WHERE user_id=person AND context_epoch=root.context_epoch) THEN RETURN false; END IF;
 UPDATE agent_runtime.conversation_roots SET context_epoch=context_epoch+1,generation=generation+1 WHERE user_id=person;
 UPDATE agent_runtime.turns SET status=CASE WHEN status='active' THEN 'superseded' ELSE status END,completed_text=NULL,
  finished_at=CASE WHEN status='active' THEN clock_timestamp() ELSE finished_at END
  WHERE user_id=person AND context_epoch<=root.context_epoch AND(status='active' OR completed_text IS NOT NULL);
 DELETE FROM agent_runtime.audio_leases WHERE user_id=person;
 DELETE FROM agent_runtime.messages WHERE user_id=person AND context_epoch<=root.context_epoch AND role='assistant';
 FOREACH tab IN ARRAY ARRAY['checkpoints','curator_state','memories','tool_calls'] LOOP
  EXECUTE format('DELETE FROM agent_runtime.%I WHERE user_id=$1 AND context_epoch<=$2',tab) USING person,root.context_epoch;
 END LOOP;
 DELETE FROM agent_runtime.model_inputs i USING agent_runtime.turns t
  WHERE i.user_id=person AND t.user_id=i.user_id AND t.id=i.turn_id AND t.context_epoch<=root.context_epoch;
 DELETE FROM agent_runtime.trace_payloads p USING agent_runtime.trace_events e,agent_runtime.turns t
  WHERE p.user_id=person AND e.user_id=p.user_id AND e.id=p.event_id AND t.user_id=e.user_id AND t.id=e.turn_id AND t.context_epoch<=root.context_epoch;
 UPDATE agent_runtime.jobs SET payload='{}',result=NULL,label='Preparación retirada',
  status=CASE WHEN status IN('accepted','running') THEN 'cancelled' ELSE status END,lease_owner=NULL,lease_until=NULL,
  failure_code='personal_context_retired',finished_at=coalesce(finished_at,clock_timestamp())
  WHERE user_id=person AND context_epoch<=root.context_epoch AND(payload<>'{}'::jsonb OR result IS NOT NULL OR label<>'Preparación retirada' OR status IN('accepted','running'));
 UPDATE agent_runtime.job_events e SET fact='Contenido retirado por un cambio de datos personales.' FROM agent_runtime.jobs j
  WHERE e.user_id=person AND j.user_id=e.user_id AND j.id=e.job_id AND j.context_epoch<=root.context_epoch
  AND e.fact IS DISTINCT FROM 'Contenido retirado por un cambio de datos personales.';
 UPDATE agent_runtime.job_deliveries d SET status='expired',completed_at=coalesce(completed_at,clock_timestamp())
  FROM agent_runtime.job_events e JOIN agent_runtime.jobs j ON j.user_id=e.user_id AND j.id=e.job_id
  WHERE d.user_id=person AND e.user_id=d.user_id AND e.id=d.event_id AND j.context_epoch<=root.context_epoch AND d.status IN('pending','reserved','started');
 UPDATE agent_runtime.context_events SET content='Contexto anterior retirado por un cambio de datos personales.'
  WHERE user_id=person AND context_epoch<=root.context_epoch AND content IS DISTINCT FROM 'Contexto anterior retirado por un cambio de datos personales.';
 DELETE FROM personalization.context_exposures WHERE user_id=person;
 RETURN true;
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION personalization.retire_context(text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION personalization.retire_context(text) TO mundoazul_app;
--> statement-breakpoint
CREATE FUNCTION personalization.retire_changed_text() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE changed boolean;
BEGIN
 IF NEW.user_id<>OLD.user_id THEN RETURN NEW; END IF;
 CASE TG_TABLE_NAME
  WHEN 'personal_facts' THEN changed:=OLD.value IS NOT NULL AND(NEW.value IS DISTINCT FROM OLD.value OR NEW.deleted IS DISTINCT FROM OLD.deleted);
  WHEN 'personal_goals' THEN changed:=NEW.title IS DISTINCT FROM OLD.title OR NEW.description IS DISTINCT FROM OLD.description OR NEW.deleted IS DISTINCT FROM OLD.deleted;
  WHEN 'goal_milestones' THEN changed:=NEW.title IS DISTINCT FROM OLD.title OR NEW.deleted IS DISTINCT FROM OLD.deleted;
  WHEN 'notebook_notes' THEN changed:=NEW.title IS DISTINCT FROM OLD.title OR NEW.body IS DISTINCT FROM OLD.body OR NEW.deleted IS DISTINCT FROM OLD.deleted;
  WHEN 'milestone_entries' THEN changed:=NEW.note IS DISTINCT FROM OLD.note OR NEW.retracted_at IS DISTINCT FROM OLD.retracted_at;
 END CASE;
 IF changed THEN PERFORM personalization.retire_context(OLD.user_id); END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION personalization.retire_changed_text() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER personal_fact_context BEFORE UPDATE ON personalization.personal_facts FOR EACH ROW EXECUTE FUNCTION personalization.retire_changed_text();
--> statement-breakpoint
CREATE TRIGGER personal_goal_context BEFORE UPDATE ON personalization.personal_goals FOR EACH ROW EXECUTE FUNCTION personalization.retire_changed_text();
--> statement-breakpoint
CREATE TRIGGER personal_milestone_context BEFORE UPDATE ON personalization.goal_milestones FOR EACH ROW EXECUTE FUNCTION personalization.retire_changed_text();
--> statement-breakpoint
CREATE TRIGGER personal_note_context BEFORE UPDATE ON personalization.notebook_notes FOR EACH ROW EXECUTE FUNCTION personalization.retire_changed_text();
--> statement-breakpoint
CREATE TRIGGER personal_entry_context BEFORE UPDATE ON personalization.milestone_entries FOR EACH ROW EXECUTE FUNCTION personalization.retire_changed_text();
--> statement-breakpoint
-- View receipts are ephemeral presentation state. Clear both owners before parent keys move.
ALTER FUNCTION agent_runtime.link_persons(text,text) RENAME TO link_persons_before_privacy_guards;
--> statement-breakpoint
CREATE FUNCTION agent_runtime.link_persons(source_person text,target_person text) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE first_uncovered bigint; retained bigint; current_epoch bigint;
BEGIN
 IF source_person=target_person THEN RETURN; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('mundoazul-agent:'||least(source_person,target_person),0));
 PERFORM pg_advisory_xact_lock(hashtextextended('mundoazul-agent:'||greatest(source_person,target_person),0));
 SELECT min(c.source_cursor) INTO first_uncovered FROM agent_runtime.canonical_context_entries c
  JOIN agent_runtime.conversation_roots r ON r.user_id=c.user_id AND r.context_epoch=c.context_epoch
  LEFT JOIN agent_runtime.curator_state q ON q.user_id=c.user_id AND q.context_epoch=c.context_epoch
  WHERE c.user_id IN(source_person,target_person) AND c.source_cursor>coalesce(q.through_cursor,0);
 DELETE FROM agent_runtime.view_actions WHERE user_id IN(source_person,target_person);
 PERFORM agent_runtime.link_persons_before_privacy_guards(source_person,target_person);
 SELECT context_epoch INTO current_epoch FROM agent_runtime.conversation_roots WHERE user_id=target_person;
 IF current_epoch IS NOT NULL THEN
  SELECT coalesce(max(source_cursor),0) INTO retained FROM agent_runtime.canonical_context_entries
   WHERE user_id=target_person AND context_epoch=current_epoch AND(first_uncovered IS NULL OR source_cursor<first_uncovered);
  UPDATE agent_runtime.curator_state SET through_cursor=retained WHERE user_id=target_person AND context_epoch=current_epoch;
 END IF;
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION agent_runtime.link_persons(text,text) FROM PUBLIC;
--> statement-breakpoint
CREATE FUNCTION personalization.prune_view_actions(person text) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 IF person<>coalesce(current_setting('app.user_id',true),'') OR NOT agent_runtime.person_session_valid() THEN
  RAISE EXCEPTION 'personal_context_owner_required' USING ERRCODE='42501';
 END IF;
 DELETE FROM agent_runtime.view_actions WHERE user_id=person AND created_at<clock_timestamp()-interval '7 days';
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION personalization.prune_view_actions(text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION personalization.prune_view_actions(text) TO mundoazul_app;
