-- Keep only activity receipts that create new milestone evidence; preserve existing history.
CREATE INDEX personal_activity_day ON personalization.activity_evidence(user_id,activity_id,day);
--> statement-breakpoint
CREATE OR REPLACE FUNCTION personalization.record_activity_progress() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE changed uuid[]; goal uuid;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('mundoazul-agent:'||NEW.user_id,0));
 -- Capture only records that back an actual personal milestone, never a second wallet.
 IF EXISTS(SELECT 1 FROM personalization.goal_milestones m JOIN personalization.personal_goals g USING(user_id,goal_id)
  WHERE m.user_id=NEW.user_id AND m.activity_id=NEW.activity_id AND NOT m.deleted AND NOT g.deleted AND g.state='active'
   AND NOT EXISTS(SELECT 1 FROM personalization.milestone_entries e WHERE e.user_id=m.user_id AND e.milestone_id=m.milestone_id
    AND e.outcome='completed' AND e.retracted_at IS NULL AND(e.kind<>'activity_record' OR e.activity_log_id IS NOT NULL))) THEN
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

