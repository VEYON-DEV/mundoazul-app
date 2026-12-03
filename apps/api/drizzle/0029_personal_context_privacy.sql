-- An exposure marker contains no personal values. Retired epochs are never reintroduced by linking.
CREATE TABLE personalization.context_exposures(
 user_id text PRIMARY KEY REFERENCES public."user"(id) ON DELETE CASCADE,
 context_epoch bigint NOT NULL CHECK(context_epoch>0)
);
--> statement-breakpoint
ALTER TABLE personalization.context_exposures ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY personal_context_owner ON personalization.context_exposures TO mundoazul_app
 USING(user_id=current_setting('app.user_id',true) AND agent_runtime.person_session_valid())
 WITH CHECK(user_id=current_setting('app.user_id',true) AND agent_runtime.person_session_valid()
  AND EXISTS(SELECT 1 FROM agent_runtime.conversation_roots r WHERE r.user_id=context_exposures.user_id AND r.context_epoch=context_exposures.context_epoch));
--> statement-breakpoint
GRANT SELECT,INSERT,UPDATE,DELETE ON personalization.context_exposures TO mundoazul_app;
--> statement-breakpoint
ALTER FUNCTION agent_runtime.link_persons(text,text) RENAME TO link_persons_before_personal_context;
--> statement-breakpoint
CREATE FUNCTION agent_runtime.link_persons(source_person text,target_person text) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE exposed boolean;
BEGIN
 IF source_person=target_person THEN RETURN; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('mundoazul-agent:'||least(source_person,target_person),0));
 PERFORM pg_advisory_xact_lock(hashtextextended('mundoazul-agent:'||greatest(source_person,target_person),0));
 SELECT EXISTS(SELECT 1 FROM personalization.context_exposures WHERE user_id IN(source_person,target_person)) INTO exposed;
 PERFORM agent_runtime.link_persons_before_personal_context(source_person,target_person);
 DELETE FROM personalization.context_exposures WHERE user_id IN(source_person,target_person);
 IF exposed THEN
  INSERT INTO personalization.context_exposures(user_id,context_epoch)
   SELECT user_id,context_epoch FROM agent_runtime.conversation_roots WHERE user_id=target_person;
 END IF;
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION agent_runtime.link_persons(text,text) FROM PUBLIC;
