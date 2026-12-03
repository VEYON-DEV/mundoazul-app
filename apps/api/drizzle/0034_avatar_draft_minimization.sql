-- Retire unused photo-derived observations; drafts contain only editable pieces.
UPDATE public.avatar_proposals SET changes='[]'::jsonb,sees_cane=false WHERE changes<>'[]'::jsonb OR sees_cane;
