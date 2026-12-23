-- ============================================================================
-- CREATOR X — BRAND CAMPAIGNS (UGC AFRICA INTEGRATION)
-- Final Audited, Hardened, Additive & Idempotent Migration
--
-- Target:   Supabase PostgreSQL 13+ (run manually in Supabase SQL Editor)
-- Safety:   Does NOT drop, rename, truncate, or modify any existing Creator X
--           tables, authentication setup, users, profiles, or data.
-- Accounts: Reuses existing auth.users (no duplicate user/profile system).
-- ============================================================================

BEGIN;

-- Ensure service_role can resolve objects in public schema (does not widen anon/authenticated)
GRANT USAGE ON SCHEMA public TO service_role;

-- ----------------------------------------------------------------------------
-- 1. public.brand_campaign_applications
--    Tracks creator campaign applications, slot IDs, post proof submissions,
--    statuses, verified views, and gross pending/available earnings synced from
--    UGC Africa. Creators may only read their own rows; all writes are
--    restricted to trusted server-side service_role operations.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.brand_campaign_applications (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    campaign_id TEXT NOT NULL,
    slot_id TEXT,
    provider TEXT NOT NULL DEFAULT 'ugc_africa',
    status TEXT NOT NULL DEFAULT 'reserved',
    raw_status TEXT,
    brand_name TEXT,
    campaign_title TEXT NOT NULL,
    campaign_type TEXT,
    payout_type TEXT,
    payout_rate NUMERIC,
    payout_currency TEXT DEFAULT 'USD',
    platform TEXT,
    post_url TEXT,
    post_proof_urls JSONB DEFAULT '[]'::jsonb,
    original_asset_url TEXT,
    ad_disclosure_included BOOLEAN DEFAULT FALSE,
    earnings_pending NUMERIC DEFAULT 0,
    earnings_available NUMERIC DEFAULT 0,
    verified_views INT DEFAULT 0,
    campaign_snapshot JSONB DEFAULT '{}'::jsonb,
    last_error TEXT,
    last_synced_at TIMESTAMPTZ,
    submitted_at TIMESTAMPTZ,
    approved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT brand_campaign_applications_user_campaign_unique UNIQUE (user_id, campaign_id)
);

-- Additive reconciliation if a partial draft table already exists.
-- Safe defaults ensure PG 11+ metadata-only column additions never fail on existing rows.
ALTER TABLE public.brand_campaign_applications
    ADD COLUMN IF NOT EXISTS id UUID DEFAULT gen_random_uuid(),
    ADD COLUMN IF NOT EXISTS user_id UUID,
    ADD COLUMN IF NOT EXISTS campaign_id TEXT,
    ADD COLUMN IF NOT EXISTS slot_id TEXT,
    ADD COLUMN IF NOT EXISTS provider TEXT NOT NULL DEFAULT 'ugc_africa',
    ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'reserved',
    ADD COLUMN IF NOT EXISTS raw_status TEXT,
    ADD COLUMN IF NOT EXISTS brand_name TEXT,
    ADD COLUMN IF NOT EXISTS campaign_title TEXT NOT NULL DEFAULT 'Brand Campaign',
    ADD COLUMN IF NOT EXISTS campaign_type TEXT,
    ADD COLUMN IF NOT EXISTS payout_type TEXT,
    ADD COLUMN IF NOT EXISTS payout_rate NUMERIC,
    ADD COLUMN IF NOT EXISTS payout_currency TEXT DEFAULT 'USD',
    ADD COLUMN IF NOT EXISTS platform TEXT,
    ADD COLUMN IF NOT EXISTS post_url TEXT,
    ADD COLUMN IF NOT EXISTS post_proof_urls JSONB DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS original_asset_url TEXT,
    ADD COLUMN IF NOT EXISTS ad_disclosure_included BOOLEAN DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS earnings_pending NUMERIC DEFAULT 0,
    ADD COLUMN IF NOT EXISTS earnings_available NUMERIC DEFAULT 0,
    ADD COLUMN IF NOT EXISTS verified_views INT DEFAULT 0,
    ADD COLUMN IF NOT EXISTS campaign_snapshot JSONB DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS last_error TEXT,
    ADD COLUMN IF NOT EXISTS last_synced_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW(),
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- Ensure consistent column defaults on pre-existing partial tables (metadata-only, non-destructive)
ALTER TABLE public.brand_campaign_applications
    ALTER COLUMN id SET DEFAULT gen_random_uuid(),
    ALTER COLUMN provider SET DEFAULT 'ugc_africa',
    ALTER COLUMN status SET DEFAULT 'reserved',
    ALTER COLUMN payout_currency SET DEFAULT 'USD',
    ALTER COLUMN post_proof_urls SET DEFAULT '[]'::jsonb,
    ALTER COLUMN ad_disclosure_included SET DEFAULT FALSE,
    ALTER COLUMN earnings_pending SET DEFAULT 0,
    ALTER COLUMN earnings_available SET DEFAULT 0,
    ALTER COLUMN verified_views SET DEFAULT 0,
    ALTER COLUMN campaign_snapshot SET DEFAULT '{}'::jsonb,
    ALTER COLUMN created_at SET DEFAULT NOW(),
    ALTER COLUMN updated_at SET DEFAULT NOW();

-- Reconcile and strictly verify PK, NOT NULL columns, FK (ON DELETE CASCADE + validated),
-- UNIQUE (user_id, campaign_id), and CHECK constraints (definition + validated).
-- Aborts atomically with clear diagnostics rather than silently leaving requirements unenforced
-- or deleting existing data.
DO $$
DECLARE
    v_pk_name         TEXT;
    v_pk_cols         TEXT[];
    v_is_not_null     BOOLEAN;
    v_fk_name         TEXT;
    v_fk_deltype      "char";
    v_fk_validated    BOOLEAN;
    v_has_user_camp_u BOOLEAN;
    v_chk_def         TEXT;
    v_chk_norm        TEXT;
    v_chk_validated   BOOLEAN;
    v_bad_count       BIGINT;
    v_col_type        TEXT;
BEGIN
    -- (0) Verify data types of critical columns on any pre-existing partial table
    FOR v_col_type IN
        SELECT format('%s is %s (expected %s)', a.attname, format_type(a.atttypid, a.atttypmod), exp.expected_type)
        FROM (VALUES
            ('id', 'uuid'),
            ('user_id', 'uuid'),
            ('campaign_id', 'text'),
            ('slot_id', 'text'),
            ('provider', 'text'),
            ('status', 'text'),
            ('campaign_title', 'text'),
            ('earnings_pending', 'numeric'),
            ('earnings_available', 'numeric'),
            ('verified_views', 'integer'),
            ('payout_rate', 'numeric'),
            ('post_proof_urls', 'jsonb'),
            ('campaign_snapshot', 'jsonb'),
            ('created_at', 'timestamp with time zone'),
            ('updated_at', 'timestamp with time zone')
        ) AS exp(col_name, expected_type)
        JOIN pg_attribute a
          ON a.attrelid = 'public.brand_campaign_applications'::regclass
         AND a.attname = exp.col_name
         AND NOT a.attisdropped
        WHERE format_type(a.atttypid, a.atttypmod) <> exp.expected_type
    LOOP
        RAISE EXCEPTION 'Incompatible column type on public.brand_campaign_applications: %. Reconcile manually before rerunning.', v_col_type;
    END LOOP;

    -- (a) PRIMARY KEY must exist AND be specifically on (id)
    SELECT c.conname,
           (
               SELECT array_agg(a.attname::text ORDER BY k.ord)
               FROM unnest(c.conkey) WITH ORDINALITY AS k(attnum, ord)
               JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.attnum
           )
      INTO v_pk_name, v_pk_cols
    FROM pg_constraint c
    WHERE c.conrelid = 'public.brand_campaign_applications'::regclass
      AND c.contype = 'p';

    IF v_pk_name IS NOT NULL THEN
        IF v_pk_cols IS DISTINCT FROM ARRAY['id'] THEN
            RAISE EXCEPTION 'Existing PRIMARY KEY % on brand_campaign_applications covers columns %, expected (id). Reconcile manually before rerunning.',
                v_pk_name, v_pk_cols;
        END IF;
    ELSE
        SELECT COUNT(*) INTO v_bad_count
        FROM public.brand_campaign_applications
        WHERE id IS NULL;
        IF v_bad_count > 0 THEN
            RAISE EXCEPTION 'Cannot add PRIMARY KEY on brand_campaign_applications(id): % row(s) have NULL id. Backfill with gen_random_uuid() and rerun.', v_bad_count;
        END IF;

        SELECT COUNT(*) INTO v_bad_count
        FROM (
            SELECT id FROM public.brand_campaign_applications GROUP BY id HAVING COUNT(*) > 1
        ) dup;
        IF v_bad_count > 0 THEN
            RAISE EXCEPTION 'Cannot add PRIMARY KEY on brand_campaign_applications(id): % duplicate id value(s) found. Resolve duplicates manually and rerun.', v_bad_count;
        END IF;

        ALTER TABLE public.brand_campaign_applications
            ADD CONSTRAINT brand_campaign_applications_pkey PRIMARY KEY (id);
    END IF;

    -- (b) Validate existing data & enforce NOT NULL on user_id (never delete existing rows)
    SELECT a.attnotnull INTO v_is_not_null
    FROM pg_attribute a
    WHERE a.attrelid = 'public.brand_campaign_applications'::regclass
      AND a.attname = 'user_id'
      AND NOT a.attisdropped;

    IF NOT COALESCE(v_is_not_null, FALSE) THEN
        SELECT COUNT(*) INTO v_bad_count
        FROM public.brand_campaign_applications
        WHERE user_id IS NULL;
        IF v_bad_count > 0 THEN
            RAISE EXCEPTION 'Cannot set brand_campaign_applications.user_id NOT NULL: % row(s) have NULL user_id. Inspect via SELECT id, campaign_id, created_at FROM public.brand_campaign_applications WHERE user_id IS NULL; backfill manually, then rerun.', v_bad_count;
        END IF;

        ALTER TABLE public.brand_campaign_applications
            ALTER COLUMN user_id SET NOT NULL;
    END IF;

    -- (c) Validate existing data & enforce NOT NULL on campaign_id (never delete existing rows)
    SELECT a.attnotnull INTO v_is_not_null
    FROM pg_attribute a
    WHERE a.attrelid = 'public.brand_campaign_applications'::regclass
      AND a.attname = 'campaign_id'
      AND NOT a.attisdropped;

    IF NOT COALESCE(v_is_not_null, FALSE) THEN
        SELECT COUNT(*) INTO v_bad_count
        FROM public.brand_campaign_applications
        WHERE campaign_id IS NULL;
        IF v_bad_count > 0 THEN
            RAISE EXCEPTION 'Cannot set brand_campaign_applications.campaign_id NOT NULL: % row(s) have NULL campaign_id. Inspect via SELECT id, user_id, created_at FROM public.brand_campaign_applications WHERE campaign_id IS NULL; backfill manually, then rerun.', v_bad_count;
        END IF;

        ALTER TABLE public.brand_campaign_applications
            ALTER COLUMN campaign_id SET NOT NULL;
    END IF;

    -- (d) Validate existing data & enforce NOT NULL on provider, status, and campaign_title
    SELECT a.attnotnull INTO v_is_not_null
    FROM pg_attribute a
    WHERE a.attrelid = 'public.brand_campaign_applications'::regclass
      AND a.attname = 'provider'
      AND NOT a.attisdropped;

    IF NOT COALESCE(v_is_not_null, FALSE) THEN
        SELECT COUNT(*) INTO v_bad_count
        FROM public.brand_campaign_applications
        WHERE provider IS NULL;
        IF v_bad_count > 0 THEN
            RAISE EXCEPTION 'Cannot set brand_campaign_applications.provider NOT NULL: % row(s) have NULL provider. Inspect via SELECT id, user_id, campaign_id FROM public.brand_campaign_applications WHERE provider IS NULL; backfill manually, then rerun.', v_bad_count;
        END IF;

        ALTER TABLE public.brand_campaign_applications
            ALTER COLUMN provider SET NOT NULL;
    END IF;

    SELECT a.attnotnull INTO v_is_not_null
    FROM pg_attribute a
    WHERE a.attrelid = 'public.brand_campaign_applications'::regclass
      AND a.attname = 'status'
      AND NOT a.attisdropped;

    IF NOT COALESCE(v_is_not_null, FALSE) THEN
        SELECT COUNT(*) INTO v_bad_count
        FROM public.brand_campaign_applications
        WHERE status IS NULL;
        IF v_bad_count > 0 THEN
            RAISE EXCEPTION 'Cannot set brand_campaign_applications.status NOT NULL: % row(s) have NULL status. Inspect via SELECT id, user_id, campaign_id FROM public.brand_campaign_applications WHERE status IS NULL; backfill manually, then rerun.', v_bad_count;
        END IF;

        ALTER TABLE public.brand_campaign_applications
            ALTER COLUMN status SET NOT NULL;
    END IF;

    SELECT a.attnotnull INTO v_is_not_null
    FROM pg_attribute a
    WHERE a.attrelid = 'public.brand_campaign_applications'::regclass
      AND a.attname = 'campaign_title'
      AND NOT a.attisdropped;

    IF NOT COALESCE(v_is_not_null, FALSE) THEN
        SELECT COUNT(*) INTO v_bad_count
        FROM public.brand_campaign_applications
        WHERE campaign_title IS NULL;
        IF v_bad_count > 0 THEN
            RAISE EXCEPTION 'Cannot set brand_campaign_applications.campaign_title NOT NULL: % row(s) have NULL campaign_title. Inspect via SELECT id, user_id, campaign_id FROM public.brand_campaign_applications WHERE campaign_title IS NULL; backfill manually, then rerun.', v_bad_count;
        END IF;

        ALTER TABLE public.brand_campaign_applications
            ALTER COLUMN campaign_title SET NOT NULL;
    END IF;

    -- (e) Foreign key: single-column user_id -> auth.users(id) with ON DELETE CASCADE and validated
    SELECT c.conname, c.confdeltype, c.convalidated
      INTO v_fk_name, v_fk_deltype, v_fk_validated
    FROM pg_constraint c
    JOIN pg_attribute la
      ON la.attrelid = c.conrelid
     AND la.attnum = c.conkey[1]
    JOIN pg_attribute ra
      ON ra.attrelid = c.confrelid
     AND ra.attnum = c.confkey[1]
    WHERE c.conrelid = 'public.brand_campaign_applications'::regclass
      AND c.contype = 'f'
      AND c.confrelid = 'auth.users'::regclass
      AND array_length(c.conkey, 1) = 1
      AND array_length(c.confkey, 1) = 1
      AND la.attname = 'user_id'
      AND ra.attname = 'id'
    LIMIT 1;

    IF v_fk_name IS NOT NULL THEN
        IF v_fk_deltype <> 'c' THEN
            RAISE EXCEPTION 'Existing FK % on brand_campaign_applications(user_id) -> auth.users(id) has confdeltype = %, expected ''c'' (ON DELETE CASCADE). Update it manually before rerunning.',
                v_fk_name, v_fk_deltype;
        END IF;

        IF NOT v_fk_validated THEN
            SELECT COUNT(*) INTO v_bad_count
            FROM public.brand_campaign_applications b
            WHERE NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = b.user_id);

            IF v_bad_count > 0 THEN
                RAISE EXCEPTION 'Cannot validate FK % on brand_campaign_applications(user_id) -> auth.users(id): % orphaned row(s) exist. Inspect via SELECT b.id, b.user_id FROM public.brand_campaign_applications b LEFT JOIN auth.users u ON u.id = b.user_id WHERE u.id IS NULL; reconcile manually, then rerun.',
                    v_fk_name, v_bad_count;
            END IF;

            EXECUTE format(
                'ALTER TABLE public.brand_campaign_applications VALIDATE CONSTRAINT %I',
                v_fk_name
            );
        END IF;
    ELSE
        SELECT COUNT(*) INTO v_bad_count
        FROM public.brand_campaign_applications b
        WHERE NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = b.user_id);

        IF v_bad_count > 0 THEN
            RAISE EXCEPTION 'Cannot add FK brand_campaign_applications(user_id) -> auth.users(id): % orphaned row(s) exist. Inspect via SELECT b.id, b.user_id FROM public.brand_campaign_applications b LEFT JOIN auth.users u ON u.id = b.user_id WHERE u.id IS NULL; reconcile manually, then rerun.', v_bad_count;
        END IF;

        ALTER TABLE public.brand_campaign_applications
            ADD CONSTRAINT brand_campaign_applications_user_id_fkey
            FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
    END IF;

    -- (f) Non-partial, plain-column, valid UNIQUE index/constraint on exact key columns (user_id, campaign_id)
    SELECT EXISTS (
        SELECT 1
        FROM pg_index i
        JOIN pg_class tbl ON tbl.oid = i.indrelid
        WHERE tbl.oid = 'public.brand_campaign_applications'::regclass
          AND i.indisunique
          AND i.indisvalid
          AND i.indisready
          AND i.indpred IS NULL
          AND i.indexprs IS NULL
          AND i.indnkeyatts = 2
          AND (
              SELECT array_agg(a.attname::text ORDER BY a.attname::text)
              FROM unnest(i.indkey) WITH ORDINALITY AS k(attnum, ord)
              JOIN pg_attribute a ON a.attrelid = tbl.oid AND a.attnum = k.attnum
              WHERE k.ord <= i.indnkeyatts
                AND a.attnum > 0
          ) = ARRAY['campaign_id', 'user_id']
    ) INTO v_has_user_camp_u;

    IF NOT v_has_user_camp_u THEN
        SELECT COUNT(*) INTO v_bad_count
        FROM (
            SELECT user_id, campaign_id
            FROM public.brand_campaign_applications
            GROUP BY user_id, campaign_id
            HAVING COUNT(*) > 1
        ) dup;

        IF v_bad_count > 0 THEN
            RAISE EXCEPTION 'Cannot add UNIQUE (user_id, campaign_id): % duplicate pair(s) exist. Inspect via SELECT user_id, campaign_id, COUNT(*) FROM public.brand_campaign_applications GROUP BY user_id, campaign_id HAVING COUNT(*) > 1; deduplicate manually, then rerun.', v_bad_count;
        END IF;

        ALTER TABLE public.brand_campaign_applications
            ADD CONSTRAINT brand_campaign_applications_user_campaign_unique
            UNIQUE (user_id, campaign_id);
    END IF;

    -- (g) CHECK brand_campaign_applications_non_negative_amounts: verify definition & validation
    SELECT pg_get_constraintdef(c.oid), c.convalidated
      INTO v_chk_def, v_chk_validated
    FROM pg_constraint c
    WHERE c.conname = 'brand_campaign_applications_non_negative_amounts'
      AND c.conrelid = 'public.brand_campaign_applications'::regclass
      AND c.contype = 'c';

    IF v_chk_def IS NOT NULL THEN
        v_chk_norm := lower(regexp_replace(regexp_replace(v_chk_def, '\s+NOT\s+VALID$', '', 'i'), '[\s()]|::numeric|::integer|::bigint', '', 'g'));
        IF v_chk_norm <> 'checkearnings_pendingisnullorearnings_pending>=0andearnings_availableisnullorearnings_available>=0andverified_viewsisnullorverified_views>=0andpayout_rateisnullorpayout_rate>=0' THEN
            RAISE EXCEPTION 'Existing CHECK brand_campaign_applications_non_negative_amounts has unexpected definition: %. Review manually before rerunning.',
                v_chk_def;
        END IF;

        IF NOT v_chk_validated THEN
            SELECT COUNT(*) INTO v_bad_count
            FROM public.brand_campaign_applications
            WHERE (earnings_pending IS NOT NULL AND earnings_pending < 0)
               OR (earnings_available IS NOT NULL AND earnings_available < 0)
               OR (verified_views IS NOT NULL AND verified_views < 0)
               OR (payout_rate IS NOT NULL AND payout_rate < 0);

            IF v_bad_count > 0 THEN
                RAISE EXCEPTION 'CHECK brand_campaign_applications_non_negative_amounts is NOT VALID and % row(s) contain negative values. Inspect via SELECT id, earnings_pending, earnings_available, verified_views, payout_rate FROM public.brand_campaign_applications WHERE earnings_pending < 0 OR earnings_available < 0 OR verified_views < 0 OR payout_rate < 0; reconcile manually, then rerun.', v_bad_count;
            END IF;

            ALTER TABLE public.brand_campaign_applications
                VALIDATE CONSTRAINT brand_campaign_applications_non_negative_amounts;
        END IF;
    ELSE
        SELECT COUNT(*) INTO v_bad_count
        FROM public.brand_campaign_applications
        WHERE (earnings_pending IS NOT NULL AND earnings_pending < 0)
           OR (earnings_available IS NOT NULL AND earnings_available < 0)
           OR (verified_views IS NOT NULL AND verified_views < 0)
           OR (payout_rate IS NOT NULL AND payout_rate < 0);

        IF v_bad_count > 0 THEN
            RAISE EXCEPTION 'Cannot add validated CHECK brand_campaign_applications_non_negative_amounts: % row(s) contain negative values. Inspect and fix manually, then rerun.', v_bad_count;
        END IF;

        ALTER TABLE public.brand_campaign_applications
            ADD CONSTRAINT brand_campaign_applications_non_negative_amounts
            CHECK (
                (earnings_pending IS NULL OR earnings_pending >= 0)
                AND (earnings_available IS NULL OR earnings_available >= 0)
                AND (verified_views IS NULL OR verified_views >= 0)
                AND (payout_rate IS NULL OR payout_rate >= 0)
            );
    END IF;

    -- (h) CHECK brand_campaign_applications_json_types: verify definition & validation
    SELECT pg_get_constraintdef(c.oid), c.convalidated
      INTO v_chk_def, v_chk_validated
    FROM pg_constraint c
    WHERE c.conname = 'brand_campaign_applications_json_types'
      AND c.conrelid = 'public.brand_campaign_applications'::regclass
      AND c.contype = 'c';

    IF v_chk_def IS NOT NULL THEN
        v_chk_norm := lower(regexp_replace(regexp_replace(v_chk_def, '\s+NOT\s+VALID$', '', 'i'), '[\s()]|::text', '', 'g'));
        IF v_chk_norm <> 'checkpost_proof_urlsisnullorjsonb_typeofpost_proof_urls=''array''andcampaign_snapshotisnullorjsonb_typeofcampaign_snapshot=''object''' THEN
            RAISE EXCEPTION 'Existing CHECK brand_campaign_applications_json_types has unexpected definition: %. Review manually before rerunning.',
                v_chk_def;
        END IF;

        IF NOT v_chk_validated THEN
            SELECT COUNT(*) INTO v_bad_count
            FROM public.brand_campaign_applications
            WHERE (post_proof_urls IS NOT NULL AND jsonb_typeof(post_proof_urls) <> 'array')
               OR (campaign_snapshot IS NOT NULL AND jsonb_typeof(campaign_snapshot) <> 'object');

            IF v_bad_count > 0 THEN
                RAISE EXCEPTION 'CHECK brand_campaign_applications_json_types is NOT VALID and % row(s) contain invalid JSON types. Inspect via SELECT id, jsonb_typeof(post_proof_urls), jsonb_typeof(campaign_snapshot) FROM public.brand_campaign_applications WHERE (post_proof_urls IS NOT NULL AND jsonb_typeof(post_proof_urls) <> ''array'') OR (campaign_snapshot IS NOT NULL AND jsonb_typeof(campaign_snapshot) <> ''object''); fix manually, then rerun.', v_bad_count;
            END IF;

            ALTER TABLE public.brand_campaign_applications
                VALIDATE CONSTRAINT brand_campaign_applications_json_types;
        END IF;
    ELSE
        SELECT COUNT(*) INTO v_bad_count
        FROM public.brand_campaign_applications
        WHERE (post_proof_urls IS NOT NULL AND jsonb_typeof(post_proof_urls) <> 'array')
           OR (campaign_snapshot IS NOT NULL AND jsonb_typeof(campaign_snapshot) <> 'object');

        IF v_bad_count > 0 THEN
            RAISE EXCEPTION 'Cannot add validated CHECK brand_campaign_applications_json_types: % row(s) contain unexpected JSON types. Fix manually, then rerun.', v_bad_count;
        END IF;

        ALTER TABLE public.brand_campaign_applications
            ADD CONSTRAINT brand_campaign_applications_json_types
            CHECK (
                (post_proof_urls IS NULL OR jsonb_typeof(post_proof_urls) = 'array')
                AND (campaign_snapshot IS NULL OR jsonb_typeof(campaign_snapshot) = 'object')
            );
    END IF;
END $$;

-- Indexes (idempotent)
CREATE INDEX IF NOT EXISTS idx_brand_campaign_apps_user
    ON public.brand_campaign_applications (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_brand_campaign_apps_slot
    ON public.brand_campaign_applications (slot_id)
    WHERE slot_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_brand_campaign_apps_campaign
    ON public.brand_campaign_applications (campaign_id);

-- Defense-in-depth trigger (SECURITY INVOKER, fixed search_path):
--   * PostgREST service_role requests require BOTH current_user = 'service_role'
--     AND verified JWT role = 'service_role' (compatible with both
--     request.jwt.claims jsonb and legacy request.jwt.claim.role GUCs).
--   * Direct SQL Editor / cron maintenance requires current_user AND session_user
--     in ('postgres', 'supabase_admin', 'service_role') WITH NO JWT context
--     (blocks bypass via any SECURITY DEFINER RPC called by a client).
--   * Blocks all client INSERT, UPDATE, and DELETE with SQLSTATE 42501.
--   * Keeps updated_at current on trusted INSERT/UPDATE operations.
CREATE OR REPLACE FUNCTION public.protect_brand_campaign_server_fields()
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
            -- Fail closed on malformed JWT claims context
            v_claims_json_role := '__invalid__';
        END;
    END IF;

    IF v_claim_role_setting IS NOT NULL THEN
        v_has_jwt_ctx := TRUE;
    END IF;

    -- If both PostgREST JWT GUCs are populated, require them to agree.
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

    RAISE EXCEPTION 'Only trusted server-side service_role operations may modify brand_campaign_applications (op: %, role: %, jwt_role: %).',
        TG_OP, current_user, COALESCE(v_jwt_role, 'none')
        USING ERRCODE = '42501';
END;
$$;

REVOKE ALL ON FUNCTION public.protect_brand_campaign_server_fields() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.protect_brand_campaign_server_fields() TO postgres, service_role;

DROP TRIGGER IF EXISTS trg_protect_brand_campaign_server_fields ON public.brand_campaign_applications;
CREATE TRIGGER trg_protect_brand_campaign_server_fields
    BEFORE INSERT OR UPDATE OR DELETE ON public.brand_campaign_applications
    FOR EACH ROW
    EXECUTE FUNCTION public.protect_brand_campaign_server_fields();

-- Explicit least-privilege grants & RLS on brand_campaign_applications
ALTER TABLE public.brand_campaign_applications ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.brand_campaign_applications FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.brand_campaign_applications TO postgres, service_role;
GRANT SELECT ON TABLE public.brand_campaign_applications TO authenticated;

DROP POLICY IF EXISTS "Creators read own brand campaign applications" ON public.brand_campaign_applications;
DROP POLICY IF EXISTS "Creators insert own brand campaign applications" ON public.brand_campaign_applications;
DROP POLICY IF EXISTS "Creators update own brand campaign applications" ON public.brand_campaign_applications;
DROP POLICY IF EXISTS "Service role manages brand campaign applications" ON public.brand_campaign_applications;

CREATE POLICY "Creators read own brand campaign applications"
    ON public.brand_campaign_applications
    FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

CREATE POLICY "Service role manages brand campaign applications"
    ON public.brand_campaign_applications
    FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- Warn (non-destructively) if any unexpected pre-existing policy exists on this table
DO $$
DECLARE
    v_extra_policies TEXT;
BEGIN
    SELECT string_agg(policyname, ', ' ORDER BY policyname)
      INTO v_extra_policies
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'brand_campaign_applications'
      AND policyname NOT IN (
          'Creators read own brand campaign applications',
          'Service role manages brand campaign applications'
      );

    IF v_extra_policies IS NOT NULL THEN
        RAISE WARNING 'Unexpected pre-existing RLS policies found on public.brand_campaign_applications: %. Review them because permissive policies OR-combine.', v_extra_policies;
    END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 2. public.ugc_webhook_events
--    Duplicate-event idempotency & audit log for UGC Africa webhooks.
--    Completely inaccessible to anon and authenticated clients.
--    NOTE: Signature verification (HMAC-SHA256) must be performed server-side
--    in your Vercel API route or Supabase Edge Function before inserting here.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ugc_webhook_events (
    event_id TEXT PRIMARY KEY,
    trigger TEXT NOT NULL,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    received_at TIMESTAMPTZ DEFAULT NOW(),
    processed_at TIMESTAMPTZ,
    processing_error TEXT
);

-- Additive reconciliation if a partial draft table already exists
ALTER TABLE public.ugc_webhook_events
    ADD COLUMN IF NOT EXISTS event_id TEXT,
    ADD COLUMN IF NOT EXISTS trigger TEXT NOT NULL DEFAULT 'unknown',
    ADD COLUMN IF NOT EXISTS payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS received_at TIMESTAMPTZ DEFAULT NOW(),
    ADD COLUMN IF NOT EXISTS processed_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS processing_error TEXT;

-- Ensure consistent defaults on pre-existing partial tables (metadata-only, non-destructive)
ALTER TABLE public.ugc_webhook_events
    ALTER COLUMN payload SET DEFAULT '{}'::jsonb,
    ALTER COLUMN received_at SET DEFAULT NOW();

DO $$
DECLARE
    v_pk_name       TEXT;
    v_pk_cols       TEXT[];
    v_is_not_null   BOOLEAN;
    v_chk_def       TEXT;
    v_chk_norm      TEXT;
    v_chk_validated BOOLEAN;
    v_bad_count     BIGINT;
    v_col_type      TEXT;
BEGIN
    -- (0) Verify data types of columns on any pre-existing partial table
    FOR v_col_type IN
        SELECT format('%s is %s (expected %s)', a.attname, format_type(a.atttypid, a.atttypmod), exp.expected_type)
        FROM (VALUES
            ('event_id', 'text'),
            ('trigger', 'text'),
            ('payload', 'jsonb'),
            ('received_at', 'timestamp with time zone'),
            ('processed_at', 'timestamp with time zone'),
            ('processing_error', 'text')
        ) AS exp(col_name, expected_type)
        JOIN pg_attribute a
          ON a.attrelid = 'public.ugc_webhook_events'::regclass
         AND a.attname = exp.col_name
         AND NOT a.attisdropped
        WHERE format_type(a.atttypid, a.atttypmod) <> exp.expected_type
    LOOP
        RAISE EXCEPTION 'Incompatible column type on public.ugc_webhook_events: %. Reconcile manually before rerunning.', v_col_type;
    END LOOP;

    -- (a) Validate existing data & enforce NOT NULL on event_id (never delete existing rows)
    SELECT a.attnotnull INTO v_is_not_null
    FROM pg_attribute a
    WHERE a.attrelid = 'public.ugc_webhook_events'::regclass
      AND a.attname = 'event_id'
      AND NOT a.attisdropped;

    IF NOT COALESCE(v_is_not_null, FALSE) THEN
        SELECT COUNT(*) INTO v_bad_count
        FROM public.ugc_webhook_events
        WHERE event_id IS NULL;
        IF v_bad_count > 0 THEN
            RAISE EXCEPTION 'Cannot set ugc_webhook_events.event_id NOT NULL: % row(s) have NULL event_id. Inspect via SELECT ctid, trigger, received_at FROM public.ugc_webhook_events WHERE event_id IS NULL; fix manually, then rerun.', v_bad_count;
        END IF;

        ALTER TABLE public.ugc_webhook_events
            ALTER COLUMN event_id SET NOT NULL;
    END IF;

    -- (b) Validate existing data & enforce NOT NULL on trigger (never delete existing rows)
    SELECT a.attnotnull INTO v_is_not_null
    FROM pg_attribute a
    WHERE a.attrelid = 'public.ugc_webhook_events'::regclass
      AND a.attname = 'trigger'
      AND NOT a.attisdropped;

    IF NOT COALESCE(v_is_not_null, FALSE) THEN
        SELECT COUNT(*) INTO v_bad_count
        FROM public.ugc_webhook_events
        WHERE trigger IS NULL;
        IF v_bad_count > 0 THEN
            RAISE EXCEPTION 'Cannot set ugc_webhook_events.trigger NOT NULL: % row(s) have NULL trigger. Inspect via SELECT event_id, received_at FROM public.ugc_webhook_events WHERE trigger IS NULL; fix manually, then rerun.', v_bad_count;
        END IF;

        ALTER TABLE public.ugc_webhook_events
            ALTER COLUMN trigger SET NOT NULL;
    END IF;

    -- (c) Validate existing data & enforce NOT NULL on payload (never delete existing rows)
    SELECT a.attnotnull INTO v_is_not_null
    FROM pg_attribute a
    WHERE a.attrelid = 'public.ugc_webhook_events'::regclass
      AND a.attname = 'payload'
      AND NOT a.attisdropped;

    IF NOT COALESCE(v_is_not_null, FALSE) THEN
        SELECT COUNT(*) INTO v_bad_count
        FROM public.ugc_webhook_events
        WHERE payload IS NULL;
        IF v_bad_count > 0 THEN
            RAISE EXCEPTION 'Cannot set ugc_webhook_events.payload NOT NULL: % row(s) have NULL payload. Inspect via SELECT event_id, trigger, received_at FROM public.ugc_webhook_events WHERE payload IS NULL; fix manually, then rerun.', v_bad_count;
        END IF;

        ALTER TABLE public.ugc_webhook_events
            ALTER COLUMN payload SET NOT NULL;
    END IF;

    -- (d) PRIMARY KEY must exist AND be specifically on (event_id) for duplicate detection (23505)
    SELECT c.conname,
           (
               SELECT array_agg(a.attname::text ORDER BY k.ord)
               FROM unnest(c.conkey) WITH ORDINALITY AS k(attnum, ord)
               JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.attnum
           )
      INTO v_pk_name, v_pk_cols
    FROM pg_constraint c
    WHERE c.conrelid = 'public.ugc_webhook_events'::regclass
      AND c.contype = 'p';

    IF v_pk_name IS NOT NULL THEN
        IF v_pk_cols IS DISTINCT FROM ARRAY['event_id'] THEN
            RAISE EXCEPTION 'Existing PRIMARY KEY % on ugc_webhook_events covers columns %, expected (event_id). Reconcile manually before rerunning.',
                v_pk_name, v_pk_cols;
        END IF;
    ELSE
        SELECT COUNT(*) INTO v_bad_count
        FROM (
            SELECT event_id FROM public.ugc_webhook_events GROUP BY event_id HAVING COUNT(*) > 1
        ) dup;
        IF v_bad_count > 0 THEN
            RAISE EXCEPTION 'Cannot add PRIMARY KEY on ugc_webhook_events(event_id): % duplicate event_id(s) found. Deduplicate manually and rerun.', v_bad_count;
        END IF;

        ALTER TABLE public.ugc_webhook_events
            ADD CONSTRAINT ugc_webhook_events_pkey PRIMARY KEY (event_id);
    END IF;

    -- (e) CHECK ugc_webhook_events_valid_envelope: verify definition & validation
    SELECT pg_get_constraintdef(c.oid), c.convalidated
      INTO v_chk_def, v_chk_validated
    FROM pg_constraint c
    WHERE c.conname = 'ugc_webhook_events_valid_envelope'
      AND c.conrelid = 'public.ugc_webhook_events'::regclass
      AND c.contype = 'c';

    IF v_chk_def IS NOT NULL THEN
        v_chk_norm := lower(regexp_replace(regexp_replace(v_chk_def, '\s+NOT\s+VALID$', '', 'i'), '[\s()]|::text|::integer|::bigint', '', 'g'));
        IF v_chk_norm NOT IN (
            'checklengthbtrimevent_id>0andlengthbtrimtrigger>0andpayloadisnotnullandjsonb_typeofpayload=''object''',
            'checklengthbtrimevent_id>0andlengthbtrimtrigger>0andjsonb_typeofpayload=''object''',
            'checklengthbtrimevent_id>0andlengthbtrimtrigger>0andpayloadisnullorjsonb_typeofpayload=''object'''
        ) THEN
            RAISE EXCEPTION 'Existing CHECK ugc_webhook_events_valid_envelope has unexpected definition: %. Review manually before rerunning.',
                v_chk_def;
        END IF;

        IF NOT v_chk_validated THEN
            SELECT COUNT(*) INTO v_bad_count
            FROM public.ugc_webhook_events
            WHERE length(btrim(event_id)) = 0
               OR length(btrim(trigger)) = 0
               OR payload IS NULL
               OR jsonb_typeof(payload) <> 'object';

            IF v_bad_count > 0 THEN
                RAISE EXCEPTION 'CHECK ugc_webhook_events_valid_envelope is NOT VALID and % row(s) have invalid envelopes. Inspect via SELECT event_id, trigger, jsonb_typeof(payload) FROM public.ugc_webhook_events WHERE length(btrim(event_id)) = 0 OR length(btrim(trigger)) = 0 OR payload IS NULL OR jsonb_typeof(payload) <> ''object''; fix manually, then rerun.', v_bad_count;
            END IF;

            ALTER TABLE public.ugc_webhook_events
                VALIDATE CONSTRAINT ugc_webhook_events_valid_envelope;
        END IF;
    ELSE
        SELECT COUNT(*) INTO v_bad_count
        FROM public.ugc_webhook_events
        WHERE length(btrim(event_id)) = 0
           OR length(btrim(trigger)) = 0
           OR payload IS NULL
           OR jsonb_typeof(payload) <> 'object';

        IF v_bad_count > 0 THEN
            RAISE EXCEPTION 'Cannot add validated CHECK ugc_webhook_events_valid_envelope: % row(s) have invalid envelopes. Inspect via SELECT event_id, trigger, jsonb_typeof(payload) FROM public.ugc_webhook_events WHERE length(btrim(event_id)) = 0 OR length(btrim(trigger)) = 0 OR payload IS NULL OR jsonb_typeof(payload) <> ''object''; fix manually, then rerun.', v_bad_count;
        END IF;

        ALTER TABLE public.ugc_webhook_events
            ADD CONSTRAINT ugc_webhook_events_valid_envelope
            CHECK (
                length(btrim(event_id)) > 0
                AND length(btrim(trigger)) > 0
                AND payload IS NOT NULL
                AND jsonb_typeof(payload) = 'object'
            );
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_ugc_webhook_events_received
    ON public.ugc_webhook_events (received_at DESC);

CREATE INDEX IF NOT EXISTS idx_ugc_webhook_events_unprocessed
    ON public.ugc_webhook_events (received_at DESC)
    WHERE processed_at IS NULL;

ALTER TABLE public.ugc_webhook_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.ugc_webhook_events FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.ugc_webhook_events TO postgres, service_role;

DROP POLICY IF EXISTS "Service role manages UGC webhook events" ON public.ugc_webhook_events;
CREATE POLICY "Service role manages UGC webhook events"
    ON public.ugc_webhook_events
    FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- Warn (non-destructively) if any unexpected pre-existing policy exists on webhook events
DO $$
DECLARE
    v_extra_policies TEXT;
BEGIN
    SELECT string_agg(policyname, ', ' ORDER BY policyname)
      INTO v_extra_policies
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'ugc_webhook_events'
      AND policyname <> 'Service role manages UGC webhook events';

    IF v_extra_policies IS NOT NULL THEN
        RAISE WARNING 'Unexpected pre-existing RLS policies found on public.ugc_webhook_events: %. Review them because permissive policies OR-combine.', v_extra_policies;
    END IF;
END $$;

COMMIT;
