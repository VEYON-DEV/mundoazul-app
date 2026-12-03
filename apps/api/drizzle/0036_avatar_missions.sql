-- Misiones que crea tu personaje cuando la persona acepta su propuesta. Se cumplen solas con
-- actividades contadas de la app antes del plazo y acreditan una vez la Energía Azul que el
-- personaje eligió (clave de premio ia:<id>). Sin tope práctico: rewards.credits pasa a entero.
ALTER TABLE rewards ALTER COLUMN credits TYPE integer;
--> statement-breakpoint
CREATE TABLE avatar_missions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  number integer NOT NULL CHECK (number > 0),
  operation uuid NOT NULL,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 60),
  island text NOT NULL,
  activities text[] NOT NULL CHECK (cardinality(activities) BETWEEN 1 AND 8),
  count text NOT NULL CHECK (count IN ('dias', 'veces')),
  target smallint NOT NULL CHECK (target BETWEEN 1 AND 60),
  credits integer NOT NULL CHECK (credits BETWEEN 1 AND 1000000),
  due_at timestamptz NOT NULL,
  state text NOT NULL DEFAULT 'active' CHECK (state IN ('active', 'completed', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  UNIQUE (user_id, number),
  UNIQUE (user_id, operation)
);
--> statement-breakpoint
CREATE INDEX avatar_missions_user_state_idx ON avatar_missions (user_id, state, due_at);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON avatar_missions TO mundoazul_app;
--> statement-breakpoint
ALTER TABLE avatar_missions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY avatar_missions_own ON avatar_missions TO mundoazul_app
  USING (user_id = current_setting('app.user_id', true)) WITH CHECK (user_id = current_setting('app.user_id', true));
