-- Also retire the category/focus aliases from expired presentation receipts.
-- Persist the privacy boundary across API image changes. No provider or global erasure is triggered.
CREATE OR REPLACE FUNCTION personalization.retire_context(person text) RETURNS boolean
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
 DELETE FROM agent_runtime.view_actions WHERE user_id=person AND context_epoch<=root.context_epoch;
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
