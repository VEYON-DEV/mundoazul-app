-- Corrections retain revision/alias continuity without retaining the superseded value.
UPDATE personalization.personal_facts SET value=NULL,deleted=true,source_turn_id=NULL WHERE superseded_at IS NOT NULL;
--> statement-breakpoint
UPDATE personalization.personal_operations o SET request_digest=NULL
 WHERE resulting_revision<(SELECT max(newer.resulting_revision) FROM personalization.personal_operations newer
   WHERE newer.user_id=o.user_id AND newer.fact_id=o.fact_id);
--> statement-breakpoint
UPDATE personalization.personal_facts SET consent_mode='explicit_request' WHERE source_kind='manual';
--> statement-breakpoint
ALTER TABLE personalization.personal_operations ALTER COLUMN event_id DROP NOT NULL;
--> statement-breakpoint
ALTER TABLE personalization.personal_operations DROP CONSTRAINT personal_operations_user_id_event_id_fkey;
--> statement-breakpoint
ALTER TABLE personalization.personal_operations ADD CONSTRAINT personal_operation_event_owner FOREIGN KEY(user_id,event_id)
 REFERENCES agent_runtime.context_events(user_id,id) ON DELETE SET NULL(event_id) DEFERRABLE INITIALLY DEFERRED;
