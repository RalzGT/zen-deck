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
SET search_path = public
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
        'CREATE POLICY "zen_%I_owner_all" ON public.%I FOR ALL USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);',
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
  USING ((select auth.uid()) = id)
  WITH CHECK ((select auth.uid()) = id);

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

  -- ============================================================================
-- MEJORAS DE MÓDULOS: MONITOR SLA CLOUD, SOBRES DE AHORRO Y LIGA DE PARLEYS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.sla_endpoints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  url text NOT NULL,
  env text NOT NULL DEFAULT 'PROD',
  status text NOT NULL DEFAULT 'PENDING',
  http_code integer,
  latency_ms integer,
  last_check timestamptz,
  last_alert_status text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_sla_endpoints_updated_at ON public.sla_endpoints;
CREATE TRIGGER trg_sla_endpoints_updated_at
  BEFORE UPDATE ON public.sla_endpoints
  FOR EACH ROW EXECUTE FUNCTION public.zen_set_updated_at();

ALTER TABLE public.sla_endpoints ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "zen_sla_endpoints_owner_all" ON public.sla_endpoints;
CREATE POLICY "zen_sla_endpoints_owner_all"
  ON public.sla_endpoints
  FOR ALL
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE TABLE IF NOT EXISTS public.finance_goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  target_amount numeric(14,2) NOT NULL DEFAULT 0,
  current_amount numeric(14,2) NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'HNL',
  account_id text,
  deadline text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_finance_goals_updated_at ON public.finance_goals;
CREATE TRIGGER trg_finance_goals_updated_at
  BEFORE UPDATE ON public.finance_goals
  FOR EACH ROW EXECUTE FUNCTION public.zen_set_updated_at();

ALTER TABLE public.finance_goals ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "zen_finance_goals_owner_all" ON public.finance_goals;
CREATE POLICY "zen_finance_goals_owner_all"
  ON public.finance_goals
  FOR ALL
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE TABLE IF NOT EXISTS public.parley_league_members (
  id text PRIMARY KEY,
  room_code text NOT NULL,
  player_nick text NOT NULL,
  win_rate integer NOT NULL DEFAULT 0,
  won_count integer NOT NULL DEFAULT 0,
  settled_count integer NOT NULL DEFAULT 0,
  avg_odd numeric(6,2) NOT NULL DEFAULT 0,
  roi numeric(7,1) NOT NULL DEFAULT 0,
  streak_label text DEFAULT 'Sin racha',
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_parley_league_members_updated_at ON public.parley_league_members;
CREATE TRIGGER trg_parley_league_members_updated_at
  BEFORE UPDATE ON public.parley_league_members
  FOR EACH ROW EXECUTE FUNCTION public.zen_set_updated_at();

ALTER TABLE public.parley_league_members ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "zen_parley_league_public_rw" ON public.parley_league_members;
CREATE POLICY "zen_parley_league_public_rw"
  ON public.parley_league_members
  FOR ALL
  USING (true)
  WITH CHECK (true);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'parley_league_members'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.parley_league_members;
  END IF;
END $$;

-- ============================================================================
-- OPTIMIZACIÓN ADITIVA: COLUMNAS FALTANTES, CENTRO NOTIFICACIONES E ÍNDICES
-- (100% idempotente: no borra datos ni altera conexiones existentes)
-- ============================================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS app_settings jsonb DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS saved_presets jsonb DEFAULT '{}'::jsonb;

CREATE TABLE IF NOT EXISTS public.app_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category text NOT NULL DEFAULT 'system',
  title text NOT NULL,
  body text,
  module text DEFAULT 'dashboard-module',
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_app_notifications_updated_at ON public.app_notifications;
CREATE TRIGGER trg_app_notifications_updated_at
  BEFORE UPDATE ON public.app_notifications
  FOR EACH ROW EXECUTE FUNCTION public.zen_set_updated_at();

ALTER TABLE public.app_notifications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "zen_app_notifications_owner_all" ON public.app_notifications;
CREATE POLICY "zen_app_notifications_owner_all"
  ON public.app_notifications
  FOR ALL
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

-- Índices compuestos para acelerar Delta Sync (updated_at) y consultas frecuentes
DO $$ DECLARE tbl text; BEGIN FOREACH tbl IN ARRAY ARRAY[ 'finance_accounts', 'finance_transactions', 'finance_categories', 'finance_planned', 'finance_goals', 'todos', 'reminders', 'quick_links', 'custom_widgets', 'gaming_items', 'tech_snippets', 'push_subscriptions', 'sla_endpoints', 'app_notifications' ] LOOP IF EXISTS ( SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = tbl ) THEN EXECUTE format( 'CREATE INDEX IF NOT EXISTS idx_\%I_user_updated ON public.\%I (user_id, updated_at DESC);', tbl, tbl ); END IF; END LOOP; END $$;