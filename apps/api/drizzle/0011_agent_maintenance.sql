CREATE INDEX agent_payload_retention ON agent_runtime.trace_payloads(expires_at) WHERE payload<>'{"expired":true}'::jsonb;
--> statement-breakpoint
CREATE INDEX agent_trace_retention ON agent_runtime.trace_events(created_at);
--> statement-breakpoint
CREATE INDEX agent_attempt_unsettled ON agent_runtime.provider_attempts(created_at) WHERE status='admitted';
--> statement-breakpoint
CREATE INDEX agent_jobs_person_kind ON agent_runtime.jobs(user_id,context_epoch,kind,created_at DESC);
--> statement-breakpoint
CREATE INDEX agent_jobs_scope_ttl ON agent_runtime.jobs(expires_at,user_id) WHERE status IN ('accepted','running');
--> statement-breakpoint
CREATE INDEX agent_pending_notice ON agent_runtime.job_deliveries(user_id,channel,created_at) WHERE status='pending';
--> statement-breakpoint
CREATE INDEX agent_reserved_notice ON agent_runtime.job_deliveries(reservation_until) WHERE status IN ('reserved','started');
--> statement-breakpoint
CREATE INDEX agent_unsettled_tool ON agent_runtime.tool_calls(user_id,turn_id) WHERE status='admitted';
--> statement-breakpoint
REVOKE UPDATE ON agent_runtime.ops_audit_events FROM mundoazul_ops;
--> statement-breakpoint
CREATE TRIGGER agent_immutable_audit BEFORE UPDATE OR DELETE ON agent_runtime.ops_audit_events
 FOR EACH ROW EXECUTE FUNCTION agent_runtime.reject_immutable_update();
