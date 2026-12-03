-- Misiones de charla: se cumplen conversando y las da por cumplidas tu personaje (cumplir_mision).
-- No llevan actividades; task dice qué hará la persona. Las de actividades no cambian.
ALTER TABLE avatar_missions ADD COLUMN kind text NOT NULL DEFAULT 'actividad' CHECK (kind IN ('actividad', 'charla'));
--> statement-breakpoint
ALTER TABLE avatar_missions ADD COLUMN task text CHECK (task IS NULL OR char_length(task) BETWEEN 1 AND 200);
--> statement-breakpoint
ALTER TABLE avatar_missions DROP CONSTRAINT avatar_missions_activities_check;
--> statement-breakpoint
ALTER TABLE avatar_missions ADD CONSTRAINT avatar_missions_kind_shape CHECK (
  (kind = 'actividad' AND cardinality(activities) BETWEEN 1 AND 8 AND task IS NULL)
  OR (kind = 'charla' AND cardinality(activities) = 0 AND task IS NOT NULL AND count = 'veces' AND target = 1));
