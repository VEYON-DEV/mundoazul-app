ALTER TABLE public.assessments ADD COLUMN last_operation_id uuid;
--> statement-breakpoint
ALTER TABLE personalization.assessment_submissions ADD COLUMN source_operation_id uuid;
--> statement-breakpoint
CREATE UNIQUE INDEX assessment_submission_operation ON personalization.assessment_submissions(user_id,source_operation_id);
--> statement-breakpoint
-- Only the final pre-history assessment still exists; never invent its earlier overwritten applications.
INSERT INTO personalization.journey_state(user_id) SELECT user_id FROM public.assessments ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO personalization.assessment_submissions(user_id,submission_id,instrument,instrument_version,answers,interests,music,goals,submitted_at)
 SELECT a.user_id,gen_random_uuid(),'mundoazul-initial','1',a.answers,a.interests,a.music,a.goals,a.updated_at
 FROM public.assessments a WHERE NOT EXISTS(SELECT 1 FROM personalization.assessment_submissions s WHERE s.user_id=a.user_id);
--> statement-breakpoint
CREATE FUNCTION personalization.record_assessment_submission() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE inserted integer;
BEGIN
 IF current_setting('app.linking_persons',true)='true' THEN RETURN NEW; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('mundoazul-agent:'||NEW.user_id,0));
 INSERT INTO personalization.journey_state(user_id) VALUES(NEW.user_id) ON CONFLICT DO NOTHING;
 INSERT INTO personalization.assessment_submissions(user_id,submission_id,instrument,instrument_version,answers,interests,music,goals,source_operation_id)
 VALUES(NEW.user_id,gen_random_uuid(),'mundoazul-initial','1',NEW.answers,NEW.interests,NEW.music,NEW.goals,NEW.last_operation_id)
 ON CONFLICT(user_id,source_operation_id) DO NOTHING;
 GET DIAGNOSTICS inserted=ROW_COUNT;
 IF inserted>0 THEN UPDATE personalization.journey_state SET revision=revision+1,updated_at=clock_timestamp() WHERE user_id=NEW.user_id; END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION personalization.record_assessment_submission() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER personal_assessment_history AFTER INSERT OR UPDATE ON public.assessments
 FOR EACH ROW EXECUTE FUNCTION personalization.record_assessment_submission();
