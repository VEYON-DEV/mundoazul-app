-- Preserve immutable configuration/rates/audit while permitting FK anonymization after an operator account is erased.
CREATE OR REPLACE FUNCTION agent_runtime.reject_immutable_update() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE previous jsonb; candidate jsonb; old_operator text;
BEGIN
 previous:=to_jsonb(OLD); candidate:=to_jsonb(NEW); old_operator:=previous->>'operator_id';
 IF TG_OP='UPDATE' AND TG_TABLE_SCHEMA='agent_runtime' AND TG_TABLE_NAME IN ('runtime_versions','ops_audit_events')
   AND old_operator IS NOT NULL AND candidate->>'operator_id' IS NULL
   AND (previous-'operator_id')=(candidate-'operator_id')
   AND NOT EXISTS(SELECT 1 FROM public."user" WHERE id=old_operator) THEN
  RETURN NEW;
 END IF;
 RAISE EXCEPTION 'immutable_runtime_provenance';
END $$;
