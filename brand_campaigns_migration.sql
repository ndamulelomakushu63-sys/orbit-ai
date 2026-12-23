-- ====================================================
-- CREATOR X — BRAND CAMPAIGNS (UGC AFRICA INTEGRATION)
-- Additive & Idempotent Migration
-- Reuses existing auth.users / public.profiles (no duplicate accounts).
-- Run in your Supabase SQL Editor.
-- ====================================================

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

CREATE INDEX IF NOT EXISTS idx_brand_campaign_apps_user
    ON public.brand_campaign_applications (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_brand_campaign_apps_slot
    ON public.brand_campaign_applications (slot_id)
    WHERE slot_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_brand_campaign_apps_campaign
    ON public.brand_campaign_applications (campaign_id);

ALTER TABLE public.brand_campaign_applications ENABLE ROW LEVEL SECURITY;

GRANT ALL ON TABLE public.brand_campaign_applications TO postgres, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.brand_campaign_applications TO authenticated;

DROP POLICY IF EXISTS "Creators read own brand campaign applications" ON public.brand_campaign_applications;
CREATE POLICY "Creators read own brand campaign applications"
    ON public.brand_campaign_applications FOR SELECT
    USING (auth.uid() = user_id OR (auth.jwt() ->> 'role') IN ('admin', 'service_role'));

DROP POLICY IF EXISTS "Creators insert own brand campaign applications" ON public.brand_campaign_applications;
CREATE POLICY "Creators insert own brand campaign applications"
    ON public.brand_campaign_applications FOR INSERT
    WITH CHECK (auth.uid() = user_id OR (auth.jwt() ->> 'role') IN ('admin', 'service_role'));

DROP POLICY IF EXISTS "Creators update own brand campaign applications" ON public.brand_campaign_applications;
CREATE POLICY "Creators update own brand campaign applications"
    ON public.brand_campaign_applications FOR UPDATE
    USING (auth.uid() = user_id OR (auth.jwt() ->> 'role') IN ('admin', 'service_role'))
    WITH CHECK (auth.uid() = user_id OR (auth.jwt() ->> 'role') IN ('admin', 'service_role'));

-- Webhook idempotency & audit log (server / service_role only)
CREATE TABLE IF NOT EXISTS public.ugc_webhook_events (
    event_id TEXT PRIMARY KEY,
    trigger TEXT NOT NULL,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    received_at TIMESTAMPTZ DEFAULT NOW(),
    processed_at TIMESTAMPTZ
);

ALTER TABLE public.ugc_webhook_events ENABLE ROW LEVEL SECURITY;

GRANT ALL ON TABLE public.ugc_webhook_events TO postgres, service_role;

DROP POLICY IF EXISTS "Service role manages UGC webhook events" ON public.ugc_webhook_events;
CREATE POLICY "Service role manages UGC webhook events"
    ON public.ugc_webhook_events FOR ALL
    USING ((auth.jwt() ->> 'role') IN ('admin', 'service_role'))
    WITH CHECK ((auth.jwt() ->> 'role') IN ('admin', 'service_role'));
