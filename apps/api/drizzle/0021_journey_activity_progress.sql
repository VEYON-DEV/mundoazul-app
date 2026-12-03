-- One completion projection is used by manual corrections and canonical activity records.
CREATE FUNCTION personalization.refresh_goal_completion(person text,goal uuid) RETURNS void
 LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
DECLARE incomplete integer;
BEGIN
 SELECT count(*) INTO incomplete FROM personalization.goal_milestones m
 WHERE m.user_id=person AND m.goal_id=goal AND NOT m.deleted AND NOT EXISTS(
   SELECT 1 FROM personalization.milestone_entries e WHERE e.user_id=m.user_id AND e.milestone_id=m.milestone_id
   AND e.retracted_at IS NULL AND e.outcome='completed' AND(e.kind<>'activity_record' OR e.activity_log_id IS NOT NULL));
 UPDATE personalization.personal_goals SET state=CASE
   WHEN NOT completed_explicitly AND state='active' AND incomplete=0 THEN 'completed'
   WHEN NOT completed_explicitly AND state='completed' AND incomplete>0 THEN 'active'
   ELSE state END,revision=revision+1,updated_at=clock_timestamp()
 WHERE user_id=person AND goal_id=goal AND NOT deleted;
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION personalization.refresh_goal_completion(text,uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION personalization.refresh_goal_completion(text,uuid) TO mundoazul_app;
--> statement-breakpoint
CREATE FUNCTION personalization.record_activity_progress() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE changed uuid[]; goal uuid;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('mundoazul-agent:'||NEW.user_id,0));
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
REVOKE ALL ON FUNCTION personalization.record_activity_progress() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER journey_activity_progress AFTER INSERT ON public.activity_log
 FOR EACH ROW EXECUTE FUNCTION personalization.record_activity_progress();
