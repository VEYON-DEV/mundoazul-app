-- Trusted auth linking must run with the migration owner's authority; app transactions still SET ROLE.
ALTER TABLE personalization.person_state NO FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE personalization.personal_facts NO FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE personalization.personal_operations NO FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE INDEX personal_operation_time ON personalization.personal_operations(user_id,created_at);
--> statement-breakpoint
CREATE FUNCTION personalization.link_persons(source_person text,target_person text) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE incoming record; existing record; item record; next_sequence integer;
BEGIN
 IF source_person=target_person THEN RETURN; END IF;
 IF NOT EXISTS(SELECT 1 FROM public."user" WHERE id=source_person AND is_anonymous IS TRUE)
  OR NOT EXISTS(SELECT 1 FROM public."user" WHERE id=target_person AND is_anonymous IS NOT TRUE) THEN
  RAISE EXCEPTION 'invalid_personal_account_link';
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('mundoazul-agent:'||least(source_person,target_person),0));
 PERFORM pg_advisory_xact_lock(hashtextextended('mundoazul-agent:'||greatest(source_person,target_person),0));
 SELECT * INTO incoming FROM personalization.person_state WHERE user_id=source_person FOR UPDATE;
 IF NOT FOUND THEN RETURN; END IF;
 INSERT INTO personalization.person_state(user_id) VALUES(target_person) ON CONFLICT DO NOTHING;
 SELECT * INTO existing FROM personalization.person_state WHERE user_id=target_person FOR UPDATE;
 next_sequence:=greatest(existing.alias_sequence,incoming.alias_sequence);
 -- Imported aliases are rebound; current target aliases and all logical fact IDs stay intact.
 -- Conflicting singleton declarations both remain visible for the person to resolve.
 FOR item IN SELECT DISTINCT fact_id,alias FROM personalization.personal_facts WHERE user_id=source_person ORDER BY fact_id LOOP
  next_sequence:=next_sequence+1;
  UPDATE personalization.personal_facts SET alias=split_part(item.alias,'-',1)||'-'||next_sequence
   WHERE user_id=source_person AND fact_id=item.fact_id;
 END LOOP;
 UPDATE personalization.personal_facts SET user_id=target_person WHERE user_id=source_person;
 UPDATE personalization.personal_operations SET user_id=target_person WHERE user_id=source_person;
 UPDATE personalization.person_state SET revision=greatest(incoming.revision,existing.revision)+1,
  alias_sequence=next_sequence,updated_at=clock_timestamp() WHERE user_id=target_person;
 DELETE FROM personalization.person_state WHERE user_id=source_person;
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION personalization.link_persons(text,text) FROM PUBLIC;
--> statement-breakpoint
-- Preserve compatibility with the original auth hook while extending its atomic ownership move.
ALTER FUNCTION agent_runtime.link_persons(text,text) RENAME TO link_persons_before_personalization;
--> statement-breakpoint
CREATE FUNCTION agent_runtime.link_persons(source_person text,target_person text) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 PERFORM agent_runtime.link_persons_before_personalization(source_person,target_person);
 PERFORM personalization.link_persons(source_person,target_person);
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION agent_runtime.link_persons(text,text) FROM PUBLIC;
