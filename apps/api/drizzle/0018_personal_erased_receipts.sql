-- A deleted value must not remain guessable through an unsalted value-derived digest.
ALTER TABLE personalization.personal_operations ALTER COLUMN request_digest DROP NOT NULL;
--> statement-breakpoint
UPDATE personalization.personal_operations o SET request_digest=NULL
 WHERE EXISTS(SELECT 1 FROM personalization.personal_facts f WHERE f.user_id=o.user_id AND f.fact_id=o.fact_id
   AND f.superseded_at IS NULL AND f.deleted);
