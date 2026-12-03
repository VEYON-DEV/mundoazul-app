-- Cross-owner movement is an atomic trusted auth-hook operation. No app or worker can call it.
DO $$ DECLARE item record; BEGIN
 FOR item IN SELECT c.conname,c.conrelid::regclass AS tab FROM pg_constraint c
  JOIN pg_namespace n ON n.oid=c.connamespace WHERE n.nspname='agent_runtime' AND c.contype='f' LOOP
  EXECUTE format('ALTER TABLE %s ALTER CONSTRAINT %I DEFERRABLE INITIALLY IMMEDIATE',item.tab,item.conname);
 END LOOP;
END $$;
--> statement-breakpoint
CREATE FUNCTION agent_runtime.link_persons(source_person text,target_person text) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE source_root record; target_root record; canonical_id uuid; next_epoch bigint; next_generation bigint; tab text; first_uncovered bigint; retained_curator bigint;
BEGIN
 IF source_person=target_person THEN RETURN; END IF;
 IF NOT EXISTS(SELECT 1 FROM public."user" WHERE id=source_person AND is_anonymous IS TRUE)
  OR NOT EXISTS(SELECT 1 FROM public."user" WHERE id=target_person AND is_anonymous IS NOT TRUE) THEN
  RAISE EXCEPTION 'invalid_agent_account_link';
 END IF;
 -- The same lock ordering is used by canonical conversation admissions.
 PERFORM pg_advisory_xact_lock(hashtextextended('mundoazul-agent:'||least(source_person,target_person),0));
 PERFORM pg_advisory_xact_lock(hashtextextended('mundoazul-agent:'||greatest(source_person,target_person),0));
 SELECT * INTO source_root FROM agent_runtime.conversation_roots WHERE user_id=source_person FOR UPDATE;
 IF NOT FOUND THEN RETURN; END IF;
 SELECT * INTO target_root FROM agent_runtime.conversation_roots WHERE user_id=target_person FOR UPDATE;
 canonical_id:=coalesce(target_root.conversation_id,source_root.conversation_id);
 next_epoch:=greatest(source_root.context_epoch,coalesce(target_root.context_epoch,0))+1;
 next_generation:=greatest(source_root.generation,coalesce(target_root.generation,0))+1;
 -- Preserve only the shared prefix proven curated by each original owner. A merged gap is never skipped.
 SELECT min(c.source_cursor) INTO first_uncovered FROM agent_runtime.canonical_context_entries c
  LEFT JOIN agent_runtime.curator_state q ON q.user_id=c.user_id AND q.context_epoch=c.context_epoch
  WHERE c.user_id IN(source_person,target_person) AND c.source_cursor>coalesce(q.through_cursor,0);
 SELECT coalesce(max(source_cursor),0) INTO retained_curator FROM agent_runtime.canonical_context_entries
  WHERE user_id IN(source_person,target_person) AND (first_uncovered IS NULL OR source_cursor<first_uncovered);
 SET CONSTRAINTS ALL DEFERRED;
 -- Old owner sessions and both producers lose authority before ownership moves.
 UPDATE public.session SET expires_at=least(expires_at,clock_timestamp()) WHERE user_id=source_person;
 UPDATE agent_runtime.provider_attempts SET status='unknown',failure_code='account_linked',finished_at=clock_timestamp()
  WHERE user_id=source_person AND status='admitted';
 UPDATE agent_runtime.turns SET status='superseded',finished_at=coalesce(finished_at,clock_timestamp())
  WHERE user_id IN(source_person,target_person) AND status='active';
 UPDATE agent_runtime.jobs SET status='cancelled',failure_code='account_linked',lease_owner=NULL,lease_until=NULL,
  finished_at=clock_timestamp() WHERE user_id IN(source_person,target_person) AND status IN('accepted','running');
 UPDATE agent_runtime.job_deliveries SET status='expired',completed_at=clock_timestamp()
  WHERE user_id IN(source_person,target_person) AND (status IN('reserved','started') OR status='pending' AND channel='avatar_speech');
 DELETE FROM agent_runtime.audio_leases WHERE user_id IN(source_person,target_person);
 -- Rebuild derived coverage from literal sources; old summaries must not hide newly merged history.
 DELETE FROM agent_runtime.checkpoints WHERE user_id IN(source_person,target_person);
 DELETE FROM agent_runtime.curator_state WHERE user_id IN(source_person,target_person);
 DELETE FROM agent_runtime.conversation_roots WHERE user_id IN(source_person,target_person);
 FOREACH tab IN ARRAY ARRAY['turns','messages','tool_calls','context_events','memories','jobs'] LOOP
  EXECUTE format('UPDATE agent_runtime.%I SET context_epoch=$1 WHERE (user_id=$2 AND context_epoch=$3) OR (user_id=$4 AND context_epoch=$5)',tab)
   USING next_epoch,source_person,source_root.context_epoch,target_person,target_root.context_epoch;
 END LOOP;
 FOREACH tab IN ARRAY ARRAY['turns','messages','tool_calls','context_events','jobs'] LOOP
  EXECUTE format('UPDATE agent_runtime.%I SET conversation_id=$1 WHERE user_id IN($2,$3)',tab)
   USING canonical_id,source_person,target_person;
 END LOOP;
 FOREACH tab IN ARRAY ARRAY['conversations','turns','messages','tool_calls','tool_results','model_inputs','tool_inclusions',
  'context_events','model_events','provider_attempts','trace_events','trace_payloads','memories','jobs','job_events','job_deliveries'] LOOP
  EXECUTE format('UPDATE agent_runtime.%I SET user_id=$1 WHERE user_id=$2',tab) USING target_person,source_person;
 END LOOP;
 INSERT INTO agent_runtime.conversation_roots(user_id,conversation_id,context_epoch,generation,time_zone)
  VALUES(target_person,canonical_id,next_epoch,next_generation,coalesce(target_root.time_zone,source_root.time_zone));
 INSERT INTO agent_runtime.curator_state(user_id,conversation_id,context_epoch,through_cursor)
  VALUES(target_person,canonical_id,next_epoch,retained_curator);
 -- Operator membership and operator credentials are deliberately outside this ownership transfer.
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION agent_runtime.link_persons(text,text) FROM PUBLIC;
