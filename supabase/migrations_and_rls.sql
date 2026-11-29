-- ============================================================================
-- ZEN DECK - MIGRACIONES DE LAYOUT POR DISPOSITIVO, DELTA SYNC Y BLINDAJE RLS
-- ============================================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS layout_desktop jsonb DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS layout_mobile jsonb DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();

CREATE OR REPLACE FUNCTION public.zen_set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'profiles',
    'finance_accounts',
    'finance_transactions',
    'finance_categories',
    'finance_planned',
    'todos',
    'reminders',
    'quick_links',
    'custom_widgets',
    'gaming_items',
    'tech_snippets',
    'push_subscriptions'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();', tbl);
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.zen_set_updated_at();',
      tbl, tbl
    );
    IF tbl <> 'profiles' THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
      EXECUTE format('DROP POLICY IF EXISTS "zen_%I_owner_all" ON public.%I;', tbl, tbl);
      EXECUTE format(
        'CREATE POLICY "zen_%I_owner_all" ON public.%I FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);',
        tbl, tbl
      );
    END IF;
  END LOOP;
END $$;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "zen_profiles_owner_all" ON public.profiles;
CREATE POLICY "zen_profiles_owner_all"
  ON public.profiles
  FOR ALL
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

CREATE TABLE IF NOT EXISTS public.coop_rooms (
  room_code text PRIMARY KEY,
  votes jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_coop_rooms_updated_at ON public.coop_rooms;
CREATE TRIGGER trg_coop_rooms_updated_at
  BEFORE UPDATE ON public.coop_rooms
  FOR EACH ROW EXECUTE FUNCTION public.zen_set_updated_at();

ALTER TABLE public.coop_rooms ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "zen_coop_rooms_public_rw" ON public.coop_rooms;
CREATE POLICY "zen_coop_rooms_public_rw"
  ON public.coop_rooms
  FOR ALL
  USING (true)
  WITH CHECK (true);

-- Columnas para votación, vetos y giro sincronizado en Sala Co-Op en Vivo
ALTER TABLE public.coop_rooms
  ADD COLUMN IF NOT EXISTS candidates jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS spin_event jsonb;

-- Activar Supabase Realtime en coop_rooms
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'coop_rooms'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.coop_rooms;
  END IF;
END $$;

-- Control de envío único 24h antes para pagos planificados en Finanzas
ALTER TABLE public.finance_planned
  ADD COLUMN IF NOT EXISTS last_notified_date text;