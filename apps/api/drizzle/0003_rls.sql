-- Row Level Security: la API lee y escribe los datos de cada persona con el rol
-- mundoazul_app (SET LOCAL ROLE dentro de una transacción) y app.user_id. Si
-- falta app.user_id no se ve ninguna fila. Better Auth y las migraciones usan
-- el dueño de las tablas y no pasan por estas políticas.
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'mundoazul_app') THEN
    CREATE ROLE mundoazul_app NOLOGIN;
  END IF;
END $$;
--> statement-breakpoint
GRANT mundoazul_app TO CURRENT_USER;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO mundoazul_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON profiles, avatars, consents, assessments, activity_log, stats, rewards, day_counters, reminders, purchases TO mundoazul_app;
--> statement-breakpoint
-- De la tabla de Better Auth solo lo que la app muestra; nunca correos, sesiones ni cuentas.
GRANT SELECT (id, name, phone_number, is_anonymous), UPDATE (name) ON "user" TO mundoazul_app;
--> statement-breakpoint
ALTER TABLE "user" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY user_own ON "user" TO mundoazul_app USING (id = current_setting('app.user_id', true)) WITH CHECK (id = current_setting('app.user_id', true));
--> statement-breakpoint
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY profiles_own ON profiles TO mundoazul_app USING (user_id = current_setting('app.user_id', true)) WITH CHECK (user_id = current_setting('app.user_id', true));
--> statement-breakpoint
ALTER TABLE avatars ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY avatars_own ON avatars TO mundoazul_app USING (user_id = current_setting('app.user_id', true)) WITH CHECK (user_id = current_setting('app.user_id', true));
--> statement-breakpoint
ALTER TABLE consents ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY consents_own ON consents TO mundoazul_app USING (user_id = current_setting('app.user_id', true)) WITH CHECK (user_id = current_setting('app.user_id', true));
--> statement-breakpoint
ALTER TABLE assessments ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY assessments_own ON assessments TO mundoazul_app USING (user_id = current_setting('app.user_id', true)) WITH CHECK (user_id = current_setting('app.user_id', true));
--> statement-breakpoint
ALTER TABLE activity_log ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY activity_log_own ON activity_log TO mundoazul_app USING (user_id = current_setting('app.user_id', true)) WITH CHECK (user_id = current_setting('app.user_id', true));
--> statement-breakpoint
ALTER TABLE stats ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY stats_own ON stats TO mundoazul_app USING (user_id = current_setting('app.user_id', true)) WITH CHECK (user_id = current_setting('app.user_id', true));
--> statement-breakpoint
ALTER TABLE rewards ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY rewards_own ON rewards TO mundoazul_app USING (user_id = current_setting('app.user_id', true)) WITH CHECK (user_id = current_setting('app.user_id', true));
--> statement-breakpoint
ALTER TABLE day_counters ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY day_counters_own ON day_counters TO mundoazul_app USING (user_id = current_setting('app.user_id', true)) WITH CHECK (user_id = current_setting('app.user_id', true));
--> statement-breakpoint
ALTER TABLE reminders ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY reminders_own ON reminders TO mundoazul_app USING (user_id = current_setting('app.user_id', true)) WITH CHECK (user_id = current_setting('app.user_id', true));
--> statement-breakpoint
ALTER TABLE purchases ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY purchases_own ON purchases TO mundoazul_app USING (user_id = current_setting('app.user_id', true)) WITH CHECK (user_id = current_setting('app.user_id', true));
