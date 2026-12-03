-- Avisos en el celular con la app cerrada (Firebase Cloud Messaging).
-- push_devices: el token FCM de cada celular con sesión. Un celular es de quien tiene la sesión ahora:
-- registrarlo lo quita de cualquier otra cuenta (claim_push_device), así nadie recibe avisos ajenos.
CREATE TABLE push_devices (
  token text PRIMARY KEY CHECK (char_length(token) BETWEEN 20 AND 4096),
  user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX push_devices_user_idx ON push_devices (user_id);
--> statement-breakpoint
GRANT SELECT, DELETE ON push_devices TO mundoazul_app;
--> statement-breakpoint
ALTER TABLE push_devices ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY push_devices_own ON push_devices TO mundoazul_app USING (user_id = current_setting('app.user_id', true));
--> statement-breakpoint
CREATE FUNCTION public.claim_push_device(device_token text) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE person text := current_setting('app.user_id', true);
BEGIN
 IF person IS NULL OR person = '' THEN RAISE EXCEPTION 'push_device_without_person'; END IF;
 INSERT INTO public.push_devices(token, user_id) VALUES (device_token, person)
  ON CONFLICT (token) DO UPDATE SET user_id = EXCLUDED.user_id, updated_at = now();
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.claim_push_device(text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.claim_push_device(text) TO mundoazul_app;
--> statement-breakpoint
-- Avisos que programa tu personaje (programar_aviso): una vez o cada día a la misma hora.
-- El envío lo reclama el servidor (sending_at); si quedó a medias no se repite a ciegas.
CREATE TABLE avatar_notices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  number integer NOT NULL CHECK (number > 0),
  operation uuid NOT NULL,
  text text NOT NULL CHECK (char_length(text) BETWEEN 1 AND 160),
  open text NOT NULL DEFAULT 'casa' CHECK (open IN ('casa', 'hoy', 'objetivos', 'notas', 'misiones', 'mundos', 'medicinas')),
  next_at timestamptz NOT NULL,
  daily boolean NOT NULL DEFAULT false,
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'sent', 'missed', 'cancelled')),
  sending_at timestamptz,
  last_sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, number),
  UNIQUE (user_id, operation)
);
--> statement-breakpoint
CREATE INDEX avatar_notices_due_idx ON avatar_notices (next_at) WHERE state = 'pending';
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON avatar_notices TO mundoazul_app;
--> statement-breakpoint
ALTER TABLE avatar_notices ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY avatar_notices_own ON avatar_notices TO mundoazul_app
  USING (user_id = current_setting('app.user_id', true)) WITH CHECK (user_id = current_setting('app.user_id', true));
