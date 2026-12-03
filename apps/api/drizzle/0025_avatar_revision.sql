ALTER TABLE public.avatars ADD COLUMN revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 ADD COLUMN last_operation_id uuid, ADD COLUMN last_write_digest text CHECK(last_write_digest ~ '^[a-f0-9]{64}$');
