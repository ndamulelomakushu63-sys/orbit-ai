-- ============================================================================
-- CREATOR X MOBILE — MOBILE DATA ORDERS & WEBHOOK AUDIT LOG
-- Additive, Idempotent & Hardened Supabase PostgreSQL Migration
--
-- Target:   Supabase PostgreSQL 13+ (run manually in Supabase SQL Editor)
-- Safety:   Does NOT drop, rename, truncate, or modify any existing Creator X
--           tables, authentication setup, users, profiles, or RLS policies.
-- Accounts: Reuses existing auth.users (no duplicate user/profile system).
-- ============================================================================

BEGIN;

-- Ensure service_role can resolve objects in public schema (does not widen anon/authenticated)
GRANT USAGE ON SCHEMA public TO service_role;

-- ----------------------------------------------------------------------------
-- 1. public.mobile_data_orders
--    Tracks Creator X Mobile prepaid data bundle orders, recipient numbers,
--    server-validated ZAR totals, provider transaction references, and
--    delivery statuses (pending, processing, successful, failed).
--    Signed-in users may only SELECT their own rows; all writes are restricted
--    to trusted server-side service_role operations.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.mobile_data_orders (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    reference TEXT NOT NULL UNIQUE,
    provider TEXT NOT NULL DEFAULT 'simcloud',
    provider_transaction_ref TEXT,
    network TEXT NOT NULL,
    bundle_code TEXT NOT NULL,
    bundle_name TEXT NOT NULL,
    data_allowance TEXT,
    validity TEXT,
    recipient_msisdn TEXT NOT NULL,
    recipient_local TEXT NOT NULL,
    amount_zar NUMERIC(12, 2) NOT NULL,
    currency TEXT NOT NULL DEFAULT 'ZAR',
    status TEXT NOT NULL DEFAULT 'pending',
    raw_status TEXT,
    payment_status TEXT NOT NULL DEFAULT 'pending',
    payment_reference TEXT,
    service_type TEXT NOT NULL DEFAULT 'data',
    simcloud_request_id BIGINT,
    supplier_network_code TEXT,
    supplier_cost_zar NUMERIC(12, 2),
    gross_margin_zar NUMERIC(12, 2) NOT NULL DEFAULT 0,
    payfast_payment_id TEXT,
    payfast_amount_gross NUMERIC(12, 2),
    payfast_amount_fee NUMERIC(12, 2),
    payfast_amount_net NUMERIC(12, 2),
    payment_verified_at TIMESTAMPTZ,
    fulfillment_uncertain BOOLEAN NOT NULL DEFAULT FALSE,
    last_reconciled_at TIMESTAMPTZ,
    failure_reason TEXT,
    provider_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT mobile_data_orders_network_check
        CHECK (network IN ('MTN', 'VODACOM', 'CELL_C', 'TELKOM')),
    CONSTRAINT mobile_data_orders_status_check
        CHECK (status IN ('pending', 'processing', 'successful', 'failed')),
    CONSTRAINT mobile_data_orders_service_type_check
        CHECK (service_type IN ('data', 'airtime')),
    CONSTRAINT mobile_data_orders_positive_amount_check
        CHECK (amount_zar > 0),
    CONSTRAINT mobile_data_orders_nonneg_cost_check
        CHECK (supplier_cost_zar IS NULL OR supplier_cost_zar >= 0),
    CONSTRAINT mobile_data_orders_payload_object_check
        CHECK (jsonb_typeof(provider_payload) = 'object')
);

-- Additive reconciliation if a partial table exists
ALTER TABLE public.mobile_data_orders
    ADD COLUMN IF NOT EXISTS id UUID DEFAULT gen_random_uuid(),
    ADD COLUMN IF NOT EXISTS user_id UUID,
    ADD COLUMN IF NOT EXISTS reference TEXT,
    ADD COLUMN IF NOT EXISTS provider TEXT NOT NULL DEFAULT 'simcloud',
    ADD COLUMN IF NOT EXISTS provider_transaction_ref TEXT,
    ADD COLUMN IF NOT EXISTS network TEXT,
    ADD COLUMN IF NOT EXISTS bundle_code TEXT,
    ADD COLUMN IF NOT EXISTS bundle_name TEXT,
    ADD COLUMN IF NOT EXISTS data_allowance TEXT,
    ADD COLUMN IF NOT EXISTS validity TEXT,
    ADD COLUMN IF NOT EXISTS recipient_msisdn TEXT,
    ADD COLUMN IF NOT EXISTS recipient_local TEXT,
    ADD COLUMN IF NOT EXISTS amount_zar NUMERIC(12, 2),
    ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'ZAR',
    ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pending',
    ADD COLUMN IF NOT EXISTS raw_status TEXT,
    ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'pending',
    ADD COLUMN IF NOT EXISTS payment_reference TEXT,
    ADD COLUMN IF NOT EXISTS service_type TEXT NOT NULL DEFAULT 'data',
    ADD COLUMN IF NOT EXISTS simcloud_request_id BIGINT,
    ADD COLUMN IF NOT EXISTS supplier_network_code TEXT,
    ADD COLUMN IF NOT EXISTS supplier_cost_zar NUMERIC(12, 2),
    ADD COLUMN IF NOT EXISTS gross_margin_zar NUMERIC(12, 2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS payfast_payment_id TEXT,
    ADD COLUMN IF NOT EXISTS payfast_amount_gross NUMERIC(12, 2),
    ADD COLUMN IF NOT EXISTS payfast_amount_fee NUMERIC(12, 2),
    ADD COLUMN IF NOT EXISTS payfast_amount_net NUMERIC(12, 2),
    ADD COLUMN IF NOT EXISTS payment_verified_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS fulfillment_uncertain BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS last_reconciled_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS failure_reason TEXT,
    ADD COLUMN IF NOT EXISTS provider_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE public.mobile_data_orders
    ALTER COLUMN id SET DEFAULT gen_random_uuid(),
    ALTER COLUMN provider SET DEFAULT 'simcloud',
    ALTER COLUMN currency SET DEFAULT 'ZAR',
    ALTER COLUMN status SET DEFAULT 'pending',
    ALTER COLUMN payment_status SET DEFAULT 'pending',
    ALTER COLUMN service_type SET DEFAULT 'data',
    ALTER COLUMN gross_margin_zar SET DEFAULT 0,
    ALTER COLUMN fulfillment_uncertain SET DEFAULT FALSE,
    ALTER COLUMN provider_payload SET DEFAULT '{}'::jsonb,
    ALTER COLUMN created_at SET DEFAULT NOW(),
    ALTER COLUMN updated_at SET DEFAULT NOW();

-- Reconcile constraints & FK safely
DO $$
DECLARE
    v_has_ref_unique BOOLEAN;
    v_has_fk BOOLEAN;
    v_bad_count BIGINT;
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.mobile_data_orders'::regclass
          AND conname = 'mobile_data_orders_service_type_check'
    ) THEN
        ALTER TABLE public.mobile_data_orders
            ADD CONSTRAINT mobile_data_orders_service_type_check
            CHECK (service_type IN ('data', 'airtime'));
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.mobile_data_orders'::regclass
          AND conname = 'mobile_data_orders_nonneg_cost_check'
    ) THEN
        ALTER TABLE public.mobile_data_orders
            ADD CONSTRAINT mobile_data_orders_nonneg_cost_check
            CHECK (supplier_cost_zar IS NULL OR supplier_cost_zar >= 0);
    END IF;

    SELECT EXISTS (
        SELECT 1
        FROM pg_constraint c
        WHERE c.conrelid = 'public.mobile_data_orders'::regclass
          AND c.contype = 'f'
          AND c.confrelid = 'auth.users'::regclass
    ) INTO v_has_fk;

    IF NOT v_has_fk THEN
        SELECT COUNT(*) INTO v_bad_count
        FROM public.mobile_data_orders o
        WHERE NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = o.user_id);

        IF v_bad_count > 0 THEN
            RAISE EXCEPTION 'Cannot add FK mobile_data_orders(user_id) -> auth.users(id): % orphaned row(s) exist.', v_bad_count;
        END IF;

        ALTER TABLE public.mobile_data_orders
            ADD CONSTRAINT mobile_data_orders_user_id_fkey
            FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
    END IF;

    SELECT EXISTS (
        SELECT 1
        FROM pg_constraint c
        WHERE c.conrelid = 'public.mobile_data_orders'::regclass
          AND c.conname = 'mobile_data_orders_reference_key'
    ) INTO v_has_ref_unique;

    IF NOT v_has_ref_unique THEN
        IF NOT EXISTS (
            SELECT 1
            FROM pg_index i
            JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = i.indkey[1]
            WHERE i.indrelid = 'public.mobile_data_orders'::regclass
              AND i.indisunique
              AND i.indnkeyatts = 1
              AND a.attname = 'reference'
        ) THEN
            ALTER TABLE public.mobile_data_orders
                ADD CONSTRAINT mobile_data_orders_reference_key UNIQUE (reference);
        END IF;
    END IF;
END $$;

-- Indexes
CREATE INDEX IF NOT EXISTS idx_mobile_data_orders_user_created
    ON public.mobile_data_orders (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_mobile_data_orders_user_status_created
    ON public.mobile_data_orders (user_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_mobile_data_orders_provider_ref
    ON public.mobile_data_orders (provider_transaction_ref)
    WHERE provider_transaction_ref IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_mobile_data_orders_simcloud_req
    ON public.mobile_data_orders (simcloud_request_id)
    WHERE simcloud_request_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_mobile_data_orders_dup_window
    ON public.mobile_data_orders (recipient_msisdn, supplier_cost_zar, created_at DESC)
    WHERE supplier_cost_zar IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_mobile_data_orders_payment_status
    ON public.mobile_data_orders (payment_status, status, created_at DESC);

-- Defense-in-depth trigger (SECURITY INVOKER, fixed search_path)
CREATE OR REPLACE FUNCTION public.protect_mobile_order_server_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_claims_raw         TEXT;
    v_claim_role_setting TEXT;
    v_claims_json_role   TEXT;
    v_jwt_role           TEXT;
    v_has_jwt_ctx        BOOLEAN := FALSE;
BEGIN
    v_claim_role_setting := NULLIF(current_setting('request.jwt.claim.role', true), '');
    v_claims_raw         := NULLIF(current_setting('request.jwt.claims', true), '');

    IF v_claims_raw IS NOT NULL AND btrim(v_claims_raw) NOT IN ('', '{}') THEN
        v_has_jwt_ctx := TRUE;
        BEGIN
            v_claims_json_role := NULLIF(v_claims_raw::jsonb ->> 'role', '');
        EXCEPTION WHEN others THEN
            v_claims_json_role := '__invalid__';
        END;
    END IF;

    IF v_claim_role_setting IS NOT NULL THEN
        v_has_jwt_ctx := TRUE;
    END IF;

    IF v_claims_json_role IS NOT NULL
       AND v_claim_role_setting IS NOT NULL
       AND v_claims_json_role <> v_claim_role_setting
    THEN
        v_jwt_role := '__mismatch__';
    ELSE
        v_jwt_role := COALESCE(v_claims_json_role, v_claim_role_setting);
    END IF;

    IF (current_user = 'service_role' AND v_jwt_role = 'service_role')
       OR (
           current_user IN ('postgres', 'supabase_admin', 'service_role')
           AND session_user IN ('postgres', 'supabase_admin', 'service_role')
           AND NOT v_has_jwt_ctx
       )
    THEN
        IF TG_OP = 'DELETE' THEN
            RETURN OLD;
        END IF;
        NEW.updated_at := NOW();
        RETURN NEW;
    END IF;

    RAISE EXCEPTION 'Only trusted server-side service_role operations may modify mobile_data_orders (op: %, role: %, jwt_role: %).',
        TG_OP, current_user, COALESCE(v_jwt_role, 'none')
        USING ERRCODE = '42501';
END;
$$;

REVOKE ALL ON FUNCTION public.protect_mobile_order_server_fields() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.protect_mobile_order_server_fields() TO postgres, service_role;

DROP TRIGGER IF EXISTS trg_protect_mobile_order_server_fields ON public.mobile_data_orders;
CREATE TRIGGER trg_protect_mobile_order_server_fields
    BEFORE INSERT OR UPDATE OR DELETE ON public.mobile_data_orders
    FOR EACH ROW
    EXECUTE FUNCTION public.protect_mobile_order_server_fields();

-- Explicit least-privilege grants & RLS on public.mobile_data_orders
ALTER TABLE public.mobile_data_orders ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.mobile_data_orders FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.mobile_data_orders TO postgres, service_role;
GRANT SELECT ON TABLE public.mobile_data_orders TO authenticated;

DROP POLICY IF EXISTS "Users read own mobile data orders" ON public.mobile_data_orders;
DROP POLICY IF EXISTS "Service role manages mobile data orders" ON public.mobile_data_orders;

CREATE POLICY "Users read own mobile data orders"
    ON public.mobile_data_orders
    FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

CREATE POLICY "Service role manages mobile data orders"
    ON public.mobile_data_orders
    FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- ----------------------------------------------------------------------------
-- 2. public.mobile_webhook_events
--    Idempotency & audit log for mobile data provider delivery webhooks.
--    Completely inaccessible to anon and authenticated clients.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.mobile_webhook_events (
    event_id TEXT PRIMARY KEY,
    provider TEXT NOT NULL DEFAULT 'simcloud',
    event_type TEXT NOT NULL,
    order_reference TEXT,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    processed_at TIMESTAMPTZ,
    processing_error TEXT,
    CONSTRAINT mobile_webhook_events_valid_envelope
        CHECK (
            length(btrim(event_id)) > 0
            AND length(btrim(event_type)) > 0
            AND jsonb_typeof(payload) = 'object'
        )
);

CREATE INDEX IF NOT EXISTS idx_mobile_webhook_events_received
    ON public.mobile_webhook_events (received_at DESC);

CREATE INDEX IF NOT EXISTS idx_mobile_webhook_events_order_ref
    ON public.mobile_webhook_events (order_reference)
    WHERE order_reference IS NOT NULL;

ALTER TABLE public.mobile_webhook_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.mobile_webhook_events FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.mobile_webhook_events TO postgres, service_role;

DROP POLICY IF EXISTS "Service role manages mobile webhook events" ON public.mobile_webhook_events;
CREATE POLICY "Service role manages mobile webhook events"
    ON public.mobile_webhook_events
    FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

COMMIT;

-- ============================================================================
-- Optional Post-Migration Verification Queries (Run Separately After COMMIT)
-- ============================================================================
-- SELECT tablename, rowsecurity FROM pg_tables
-- WHERE schemaname = 'public' AND tablename IN ('mobile_data_orders', 'mobile_webhook_events');
--
-- SELECT tablename, policyname, roles, cmd FROM pg_policies
-- WHERE schemaname = 'public' AND tablename IN ('mobile_data_orders', 'mobile_webhook_events');
