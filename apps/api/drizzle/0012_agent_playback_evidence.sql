-- A completed native player can confirm text without exposing a media duration.
ALTER TABLE agent_runtime.turns DROP CONSTRAINT turns_playback_status_check,
  DROP CONSTRAINT turns_check, DROP CONSTRAINT turns_check1;
--> statement-breakpoint
ALTER TABLE agent_runtime.turns ADD CONSTRAINT turns_playback_status_check
  CHECK (playback_status IN ('pending','completed','interrupted','not_played')),
  ADD CONSTRAINT turns_playback_pending_check CHECK ((playback_status='pending')=(interrupted IS NULL)),
  ADD CONSTRAINT turns_playback_evidence_check CHECK (
    (playback_status='pending' AND heard_ms IS NULL) OR
    (playback_status='completed' AND interrupted=false) OR
    (playback_status='interrupted' AND interrupted=true) OR
    (playback_status='not_played' AND interrupted=false AND heard_ms=0 AND completed_text IS NULL));
