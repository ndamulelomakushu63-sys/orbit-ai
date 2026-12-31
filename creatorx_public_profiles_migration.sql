-- ============================================================================
-- CREATOR X PUBLIC PROFILE DISCOVERY RPC MIGRATION
-- Safe & Idempotent: Keeps public.profiles RLS strict (private columns such as
-- email, phone, balance, referral_code, and referred_by are NEVER exposed).
-- Run this in your Supabase SQL Editor to enable fast, secure public user
-- search and public /@handle profile lookup for both guests and signed-in users.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.search_public_profiles(
    p_query TEXT,
    p_limit INTEGER DEFAULT 30
)
RETURNS TABLE (
    id UUID,
    name TEXT,
    username TEXT,
    avatar_url TEXT,
    bio TEXT,
    plan TEXT,
    followers_count INTEGER,
    following_count INTEGER,
    total_likes INTEGER,
    is_verified BOOLEAN,
    badges JSONB,
    created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
    v_raw TEXT;
    v_escaped TEXT;
    v_limit INTEGER;
BEGIN
    v_raw := LOWER(BTRIM(REGEXP_REPLACE(COALESCE(p_query, ''), '^@+', '')));
    v_limit := GREATEST(1, LEAST(COALESCE(p_limit, 30), 60));

    IF v_raw = '' THEN
        RETURN;
    END IF;

    -- Escape LIKE wildcards so user input is matched literally
    v_escaped := REPLACE(REPLACE(REPLACE(v_raw, '\', '\\'), '%', '\%'), '_', '\_');

    RETURN QUERY
    SELECT
        p.id,
        COALESCE(NULLIF(BTRIM(p.name), ''), NULLIF(BTRIM(p.username), ''), 'Creator') AS name,
        COALESCE(NULLIF(BTRIM(p.username), ''), 'creator') AS username,
        COALESCE(p.avatar_url, '') AS avatar_url,
        COALESCE(p.bio, '') AS bio,
        COALESCE(p.plan, 'free') AS plan,
        GREATEST(
            COALESCE(p.followers_count, 0),
            (SELECT COUNT(*)::INTEGER FROM public.creator_follows cf WHERE cf.creator_id = p.id::TEXT)
        ) AS followers_count,
        GREATEST(
            COALESCE(p.following_count, 0),
            (SELECT COUNT(*)::INTEGER FROM public.creator_follows cf WHERE cf.follower_id = p.id)
        ) AS following_count,
        COALESCE(p.total_likes, 0)::INTEGER AS total_likes,
        COALESCE(p.is_verified, FALSE) AS is_verified,
        COALESCE(p.badges, '[]'::jsonb) AS badges,
        p.created_at
    FROM public.profiles p
    WHERE COALESCE(p.is_discoverable, TRUE) = TRUE
      AND (
          LOWER(COALESCE(p.username, '')) LIKE '%' || v_escaped || '%' ESCAPE '\'
          OR LOWER(COALESCE(p.name, '')) LIKE '%' || v_escaped || '%' ESCAPE '\'
          OR LOWER(COALESCE(p.bio, '')) LIKE '%' || v_escaped || '%' ESCAPE '\'
      )
    ORDER BY
        CASE
            WHEN LOWER(COALESCE(p.username, '')) = v_raw THEN 0
            WHEN LOWER(COALESCE(p.name, '')) = v_raw THEN 1
            WHEN LOWER(COALESCE(p.username, '')) LIKE v_escaped || '%' ESCAPE '\' THEN 2
            WHEN LOWER(COALESCE(p.name, '')) LIKE v_escaped || '%' ESCAPE '\' THEN 3
            WHEN LOWER(COALESCE(p.username, '')) LIKE '%' || v_escaped || '%' ESCAPE '\' THEN 4
            WHEN LOWER(COALESCE(p.name, '')) LIKE '%' || v_escaped || '%' ESCAPE '\' THEN 5
            ELSE 6
        END,
        p.created_at DESC
    LIMIT v_limit;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_public_profile(
    p_identifier TEXT
)
RETURNS TABLE (
    id UUID,
    name TEXT,
    username TEXT,
    avatar_url TEXT,
    bio TEXT,
    plan TEXT,
    followers_count INTEGER,
    following_count INTEGER,
    total_likes INTEGER,
    is_verified BOOLEAN,
    badges JSONB,
    created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
    v_clean TEXT;
    v_is_uuid BOOLEAN;
BEGIN
    v_clean := LOWER(BTRIM(REGEXP_REPLACE(COALESCE(p_identifier, ''), '^@+', '')));
    IF v_clean = '' THEN
        RETURN;
    END IF;

    v_is_uuid := v_clean ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';

    RETURN QUERY
    SELECT
        p.id,
        COALESCE(NULLIF(BTRIM(p.name), ''), NULLIF(BTRIM(p.username), ''), 'Creator') AS name,
        COALESCE(NULLIF(BTRIM(p.username), ''), 'creator') AS username,
        COALESCE(p.avatar_url, '') AS avatar_url,
        COALESCE(p.bio, '') AS bio,
        COALESCE(p.plan, 'free') AS plan,
        GREATEST(
            COALESCE(p.followers_count, 0),
            (SELECT COUNT(*)::INTEGER FROM public.creator_follows cf WHERE cf.creator_id = p.id::TEXT)
        ) AS followers_count,
        GREATEST(
            COALESCE(p.following_count, 0),
            (SELECT COUNT(*)::INTEGER FROM public.creator_follows cf WHERE cf.follower_id = p.id)
        ) AS following_count,
        COALESCE(p.total_likes, 0)::INTEGER AS total_likes,
        COALESCE(p.is_verified, FALSE) AS is_verified,
        COALESCE(p.badges, '[]'::jsonb) AS badges,
        p.created_at
    FROM public.profiles p
    WHERE COALESCE(p.is_discoverable, TRUE) = TRUE
      AND (
          (v_is_uuid AND p.id = v_clean::UUID)
          OR LOWER(COALESCE(p.username, '')) = v_clean
      )
    LIMIT 1;
END;
$$;

-- Helpful lookup index for case-insensitive username matching
CREATE INDEX IF NOT EXISTS idx_profiles_lower_username ON public.profiles (LOWER(username));

-- Restrict privileges cleanly: only execute public projection functions (no direct table dump)
REVOKE ALL ON FUNCTION public.search_public_profiles(TEXT, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.search_public_profiles(TEXT, INTEGER) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_public_profile(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_profile(TEXT) TO anon, authenticated, service_role;
