-- One admitted greeting per account. This is delivery metadata, not a second conversation.
CREATE TABLE agent_runtime.home_arrivals (
 user_id text PRIMARY KEY REFERENCES public."user"(id) ON DELETE CASCADE,
 id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
 session_id text REFERENCES public.session(id) ON DELETE SET NULL,
 context_epoch bigint NOT NULL CHECK(context_epoch>0), generation bigint NOT NULL CHECK(generation>=0),
 lease_until timestamptz NOT NULL,
 started_at timestamptz, presented_at timestamptz, spoken_at timestamptz,
 CHECK(presented_at IS NULL OR started_at IS NOT NULL),
 CHECK(spoken_at IS NULL OR presented_at IS NOT NULL)
);
--> statement-breakpoint
ALTER TABLE agent_runtime.home_arrivals ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY home_arrival_person ON agent_runtime.home_arrivals TO mundoazul_app
 USING(user_id=current_setting('app.user_id',true) AND agent_runtime.person_session_valid())
 WITH CHECK(user_id=current_setting('app.user_id',true) AND agent_runtime.person_session_valid());
--> statement-breakpoint
GRANT SELECT,INSERT,UPDATE ON agent_runtime.home_arrivals TO mundoazul_app;
--> statement-breakpoint
-- Keep an admitted greeting across account saving; never transfer a pending session lease.
ALTER FUNCTION agent_runtime.link_persons(text,text) RENAME TO link_persons_before_home_arrival;
--> statement-breakpoint
CREATE FUNCTION agent_runtime.link_persons(source_person text,target_person text) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 IF source_person=target_person THEN RETURN; END IF;
 PERFORM agent_runtime.link_persons_before_home_arrival(source_person,target_person);
 DELETE FROM agent_runtime.home_arrivals WHERE user_id=target_person AND started_at IS NULL;
 INSERT INTO agent_runtime.home_arrivals(user_id,session_id,context_epoch,generation,lease_until,started_at,presented_at,spoken_at)
  SELECT target_person,NULL,context_epoch,generation,clock_timestamp(),started_at,presented_at,spoken_at
   FROM agent_runtime.home_arrivals WHERE user_id=source_person AND started_at IS NOT NULL
  ON CONFLICT(user_id) DO NOTHING;
 DELETE FROM agent_runtime.home_arrivals WHERE user_id=source_person;
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION agent_runtime.link_persons(text,text) FROM PUBLIC;
