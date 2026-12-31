-- ====================================================
-- CREATOR X ADDITIVE SCHEMA MIGRATION & RLS HARDENING
-- Safe & Idempotent: Preserves all existing tables and records.
-- Run this in your Supabase SQL Editor to enable & secure cloud persistence for Creator X.
-- ====================================================

-- 0. PROFILES TABLE COMPATIBILITY & AUTH SIGNUP TRIGGER
GRANT USAGE ON SCHEMA public TO postgres, anon, authenticated, service_role, supabase_auth_admin;

CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
    name TEXT NOT NULL DEFAULT 'Creator',
    email TEXT UNIQUE,
    username TEXT,
    phone TEXT,
    avatar_url TEXT DEFAULT '',
    bio TEXT DEFAULT '',
    plan TEXT NOT NULL DEFAULT 'free',
    subscription_status TEXT DEFAULT 'free',
    agent_status BOOLEAN DEFAULT FALSE,
    balance NUMERIC DEFAULT 0,
    referral_code TEXT UNIQUE,
    agent_id TEXT,
    referral_link TEXT,
    referred_by TEXT,
    verified_referrals INT DEFAULT 0,
    verified_referrals_count INT DEFAULT 0,
    active_agent_id TEXT DEFAULT 'assistant',
    allow_contact_discovery BOOLEAN DEFAULT TRUE,
    is_discoverable BOOLEAN DEFAULT TRUE,
    who_can_message TEXT DEFAULT 'everyone',
    who_can_view_posts TEXT DEFAULT 'everyone',
    contact_syncing_enabled BOOLEAN DEFAULT FALSE,
    followers_count INT DEFAULT 0,
    following_count INT DEFAULT 0,
    total_likes INT DEFAULT 0,
    is_verified BOOLEAN DEFAULT FALSE,
    badges JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS name TEXT DEFAULT 'Creator';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS username TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_url TEXT DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS bio TEXT DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS plan TEXT NOT NULL DEFAULT 'free';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS subscription_status TEXT DEFAULT 'free';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS agent_status BOOLEAN DEFAULT FALSE;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS balance NUMERIC DEFAULT 0;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS referral_code TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS agent_id TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS referral_link TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS referred_by TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS verified_referrals INT DEFAULT 0;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS verified_referrals_count INT DEFAULT 0;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS active_agent_id TEXT DEFAULT 'assistant';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS allow_contact_discovery BOOLEAN DEFAULT TRUE;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_discoverable BOOLEAN DEFAULT TRUE;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS who_can_message TEXT DEFAULT 'everyone';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS who_can_view_posts TEXT DEFAULT 'everyone';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS contact_syncing_enabled BOOLEAN DEFAULT FALSE;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS followers_count INT DEFAULT 0;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS following_count INT DEFAULT 0;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS total_likes INT DEFAULT 0;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_verified BOOLEAN DEFAULT FALSE;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS badges JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();

ALTER TABLE public.profiles ALTER COLUMN name SET DEFAULT 'Creator';
ALTER TABLE public.profiles ALTER COLUMN plan SET DEFAULT 'free';
ALTER TABLE public.profiles ALTER COLUMN subscription_status SET DEFAULT 'free';
ALTER TABLE public.profiles ALTER COLUMN balance SET DEFAULT 0;
ALTER TABLE public.profiles ALTER COLUMN email DROP NOT NULL;
ALTER TABLE public.profiles ALTER COLUMN username DROP NOT NULL;
ALTER TABLE public.profiles ALTER COLUMN bio DROP NOT NULL;
ALTER TABLE public.profiles ALTER COLUMN avatar_url DROP NOT NULL;
ALTER TABLE public.profiles ALTER COLUMN phone DROP NOT NULL;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
GRANT ALL ON TABLE public.profiles TO postgres, service_role, supabase_auth_admin;
GRANT SELECT, INSERT, UPDATE ON TABLE public.profiles TO authenticated;

DROP POLICY IF EXISTS "Users can view their own profile only" ON public.profiles;
CREATE POLICY "Users can view their own profile only"
    ON public.profiles FOR SELECT
    USING (auth.uid() = id OR (auth.jwt() ->> 'role') IN ('admin', 'service_role'));

DROP POLICY IF EXISTS "Users can insert their own profile." ON public.profiles;
CREATE POLICY "Users can insert their own profile."
    ON public.profiles FOR INSERT
    WITH CHECK (auth.uid() = id OR (auth.jwt() ->> 'role') IN ('admin', 'service_role'));

DROP POLICY IF EXISTS "Users can update their own profile." ON public.profiles;
CREATE POLICY "Users can update their own profile."
    ON public.profiles FOR UPDATE
    USING (auth.uid() = id OR (auth.jwt() ->> 'role') IN ('admin', 'service_role'))
    WITH CHECK (auth.uid() = id OR (auth.jwt() ->> 'role') IN ('admin', 'service_role'));

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
    v_email TEXT;
    v_name TEXT;
    v_base_username TEXT;
    v_username TEXT;
    v_avatar_url TEXT;
    v_ref_code TEXT;
BEGIN
    v_email := NULLIF(LOWER(TRIM(COALESCE(NEW.email, ''))), '');

    v_name := COALESCE(
        NULLIF(TRIM(NEW.raw_user_meta_data->>'name'), ''),
        NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''),
        NULLIF(split_part(COALESCE(v_email, ''), '@', 1), ''),
        'Creator'
    );

    v_base_username := LOWER(REGEXP_REPLACE(
        COALESCE(
            NULLIF(TRIM(NEW.raw_user_meta_data->>'username'), ''),
            NULLIF(split_part(COALESCE(v_email, ''), '@', 1), ''),
            'creator'
        ),
        '[^a-z0-9_]',
        '',
        'g'
    ));
    IF v_base_username IS NULL OR LENGTH(v_base_username) < 3 THEN
        v_base_username := 'creator';
    END IF;
    v_base_username := LEFT(v_base_username, 20);

    v_username := v_base_username;
    IF EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE LOWER(COALESCE(p.username, '')) = v_username
          AND p.id <> NEW.id
    ) THEN
        v_username := LEFT(v_base_username, 15) || '_' || LOWER(SUBSTR(REPLACE(NEW.id::text, '-', ''), 1, 4));
    END IF;

    v_avatar_url := COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'avatar_url'), ''), '');

    v_ref_code := 'CX-' || UPPER(SUBSTR(REPLACE(NEW.id::text, '-', ''), 1, 8));
    IF EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE (p.referral_code = v_ref_code OR p.agent_id = v_ref_code)
          AND p.id <> NEW.id
    ) THEN
        v_ref_code := 'CX-' || UPPER(SUBSTR(REPLACE(NEW.id::text, '-', ''), 1, 12));
    END IF;

    IF v_email IS NOT NULL THEN
        UPDATE public.profiles p
        SET email = NULL
        WHERE LOWER(p.email) = v_email
          AND p.id <> NEW.id
          AND NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = p.id);
    END IF;

    INSERT INTO public.profiles (
        id,
        name,
        email,
        username,
        avatar_url,
        bio,
        plan,
        subscription_status,
        balance,
        referral_code,
        agent_id,
        agent_status,
        created_at
    )
    VALUES (
        NEW.id,
        v_name,
        v_email,
        v_username,
        v_avatar_url,
        '',
        'free',
        'free',
        0,
        v_ref_code,
        v_ref_code,
        FALSE,
        COALESCE(NEW.created_at, NOW())
    )
    ON CONFLICT (id) DO UPDATE SET
        name = COALESCE(NULLIF(TRIM(public.profiles.name), ''), EXCLUDED.name),
        email = COALESCE(public.profiles.email, EXCLUDED.email),
        username = COALESCE(NULLIF(TRIM(public.profiles.username), ''), EXCLUDED.username),
        avatar_url = COALESCE(public.profiles.avatar_url, EXCLUDED.avatar_url),
        referral_code = COALESCE(NULLIF(TRIM(public.profiles.referral_code), ''), EXCLUDED.referral_code),
        agent_id = COALESCE(NULLIF(TRIM(public.profiles.agent_id), ''), EXCLUDED.agent_id);

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 1. CREATOR VIDEOS TABLE
CREATE TABLE IF NOT EXISTS public.creator_videos (
    id TEXT PRIMARY KEY,
    creator_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    creator_username TEXT NOT NULL,
    creator_name TEXT NOT NULL,
    creator_avatar TEXT,
    video_url TEXT NOT NULL,
    thumbnail_url TEXT,
    caption TEXT DEFAULT '',
    hashtags TEXT[] DEFAULT '{}',
    category TEXT DEFAULT 'general',
    arena_category TEXT,
    competition_id TEXT,
    visibility TEXT DEFAULT 'public',
    sound_id TEXT,
    sound_title TEXT,
    sound_artist TEXT,
    likes_count INT DEFAULT 0,
    comments_count INT DEFAULT 0,
    shares_count INT DEFAULT 0,
    views_count INT DEFAULT 0,
    duration_seconds INT DEFAULT 0,
    aspect_ratio TEXT DEFAULT '9:16',
    is_sample BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.creator_videos ADD COLUMN IF NOT EXISTS visibility TEXT DEFAULT 'public';
ALTER TABLE public.creator_videos ADD COLUMN IF NOT EXISTS sound_id TEXT;
ALTER TABLE public.creator_videos ADD COLUMN IF NOT EXISTS sound_title TEXT;
ALTER TABLE public.creator_videos ADD COLUMN IF NOT EXISTS sound_artist TEXT;
ALTER TABLE public.creator_videos ADD COLUMN IF NOT EXISTS sound_cover_url TEXT;
ALTER TABLE public.creator_videos ADD COLUMN IF NOT EXISTS sound_audio_url TEXT;
ALTER TABLE public.creator_videos ADD COLUMN IF NOT EXISTS sound_trim_start INT DEFAULT 0;
ALTER TABLE public.creator_videos ADD COLUMN IF NOT EXISTS original_audio_volume INT DEFAULT 100;
ALTER TABLE public.creator_videos ADD COLUMN IF NOT EXISTS music_volume INT DEFAULT 75;
ALTER TABLE public.creator_videos ADD COLUMN IF NOT EXISTS editor_baked_audio BOOLEAN DEFAULT FALSE;
ALTER TABLE public.creator_videos ADD COLUMN IF NOT EXISTS media_type TEXT DEFAULT 'video';
ALTER TABLE public.creator_videos ADD COLUMN IF NOT EXISTS allow_comments BOOLEAN DEFAULT TRUE;

-- 1B. CREATOR MUSIC CATALOGUE & MODERATION SUBMISSIONS TABLE
CREATE TABLE IF NOT EXISTS public.creator_music (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    artist TEXT NOT NULL,
    genre TEXT NOT NULL DEFAULT 'general',
    description TEXT DEFAULT '',
    duration_seconds INT NOT NULL DEFAULT 30,
    audio_url TEXT NOT NULL,
    cover_url TEXT,
    mime_type TEXT,
    file_size_bytes BIGINT,
    source_type TEXT NOT NULL DEFAULT 'admin_catalogue', -- 'admin_catalogue' | 'creator_submission' | 'original_audio'
    status TEXT NOT NULL DEFAULT 'pending', -- 'pending' | 'approved' | 'unpublished' | 'rejected'
    is_recommended BOOLEAN DEFAULT FALSE,
    usage_count INT DEFAULT 0,
    submitted_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    uploader_email TEXT,
    rights_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
    rights_confirmed_at TIMESTAMPTZ,
    moderation_note TEXT,
    reviewed_by TEXT,
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_creator_music_status ON public.creator_music(status);
CREATE INDEX IF NOT EXISTS idx_creator_music_genre ON public.creator_music(genre);
CREATE INDEX IF NOT EXISTS idx_creator_music_usage ON public.creator_music(usage_count DESC);
CREATE INDEX IF NOT EXISTS idx_creator_music_created ON public.creator_music(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_creator_music_submitted_by ON public.creator_music(submitted_by);

-- 2. VIDEO COMMENTS TABLE
CREATE TABLE IF NOT EXISTS public.video_comments (
    id TEXT PRIMARY KEY,
    video_id TEXT NOT NULL REFERENCES public.creator_videos(id) ON DELETE CASCADE,
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    user_name TEXT NOT NULL,
    user_avatar TEXT,
    comment_text TEXT NOT NULL,
    likes_count INT DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. VIDEO LIKES TABLE (Prevents duplicate likes)
CREATE TABLE IF NOT EXISTS public.video_likes (
    id TEXT PRIMARY KEY,
    video_id TEXT NOT NULL REFERENCES public.creator_videos(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(video_id, user_id)
);

-- 4. CREATOR FOLLOWS TABLE
CREATE TABLE IF NOT EXISTS public.creator_follows (
    id TEXT PRIMARY KEY,
    follower_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    creator_id TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(follower_id, creator_id)
);

-- 5. ARENA COMPETITIONS TABLE
CREATE TABLE IF NOT EXISTS public.arena_competitions (
    id TEXT PRIMARY KEY,
    slug TEXT UNIQUE NOT NULL,
    title TEXT NOT NULL,
    subtitle TEXT,
    category TEXT NOT NULL,
    status TEXT DEFAULT 'live',
    description TEXT,
    cover_image TEXT,
    start_date TIMESTAMPTZ DEFAULT NOW(),
    end_date TIMESTAMPTZ,
    eligibility TEXT,
    rules JSONB DEFAULT '[]'::jsonb,
    judging_criteria JSONB DEFAULT '[]'::jsonb,
    prize_pool TEXT,
    prize_details JSONB DEFAULT '[]'::jsonb,
    entry_instructions JSONB DEFAULT '[]'::jsonb,
    entries_count INT DEFAULT 0,
    total_votes INT DEFAULT 0,
    winners JSONB DEFAULT '[]'::jsonb,
    creator_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    is_sample BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.arena_competitions ADD COLUMN IF NOT EXISTS creator_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;

-- 6. COMPETITION ENTRIES TABLE
CREATE TABLE IF NOT EXISTS public.competition_entries (
    id TEXT PRIMARY KEY,
    competition_id TEXT NOT NULL REFERENCES public.arena_competitions(id) ON DELETE CASCADE,
    video_id TEXT REFERENCES public.creator_videos(id) ON DELETE CASCADE,
    creator_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    creator_username TEXT NOT NULL,
    creator_name TEXT NOT NULL,
    creator_avatar TEXT,
    video_url TEXT NOT NULL,
    thumbnail_url TEXT,
    title TEXT NOT NULL,
    caption TEXT DEFAULT '',
    votes_count INT DEFAULT 0,
    status TEXT DEFAULT 'approved',
    submitted_at TIMESTAMPTZ DEFAULT NOW()
);

-- 7. COMPETITION VOTES TABLE (Enforces 1 vote per user per competition)
CREATE TABLE IF NOT EXISTS public.competition_votes (
    id TEXT PRIMARY KEY,
    competition_id TEXT NOT NULL REFERENCES public.arena_competitions(id) ON DELETE CASCADE,
    entry_id TEXT NOT NULL REFERENCES public.competition_entries(id) ON DELETE CASCADE,
    voter_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    user_id TEXT,
    vote_type TEXT DEFAULT 'up',
    voter_ip TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(competition_id, voter_id)
);

ALTER TABLE public.competition_votes ADD COLUMN IF NOT EXISTS user_id TEXT;
ALTER TABLE public.competition_votes ADD COLUMN IF NOT EXISTS vote_type TEXT DEFAULT 'up';

-- 8. CONTENT REPORTS TABLE
CREATE TABLE IF NOT EXISTS public.content_reports (
    id TEXT PRIMARY KEY,
    target_type TEXT NOT NULL,
    target_id TEXT NOT NULL,
    target_title TEXT,
    target_creator_handle TEXT,
    reason TEXT NOT NULL,
    details TEXT,
    reporter_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    status TEXT DEFAULT 'pending',
    reported_at TIMESTAMPTZ DEFAULT NOW()
);

-- 9. USER BLOCKS TABLE
CREATE TABLE IF NOT EXISTS public.blocked_users (
    id TEXT PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    blocked_user_id TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(user_id, blocked_user_id)
);

-- ====================================================
-- ROW LEVEL SECURITY (RLS) HARDENING
-- ====================================================
ALTER TABLE public.creator_videos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.video_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.video_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.creator_follows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.arena_competitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.competition_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.competition_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocked_users ENABLE ROW LEVEL SECURITY;

-- creator_videos policies
DROP POLICY IF EXISTS "Public videos are viewable by everyone" ON public.creator_videos;
CREATE POLICY "Public videos are viewable by everyone" ON public.creator_videos
  FOR SELECT USING (
    COALESCE(visibility, 'public') = 'public'
    OR auth.uid() = creator_id
    OR (
      visibility = 'followers'
      AND auth.uid() IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM public.creator_follows cf
        WHERE cf.follower_id = auth.uid()
          AND cf.creator_id = creator_videos.creator_id::text
      )
    )
  );

DROP POLICY IF EXISTS "Users can insert own videos" ON public.creator_videos;
CREATE POLICY "Users can insert own videos" ON public.creator_videos
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL AND auth.uid() = creator_id);

DROP POLICY IF EXISTS "Users can update own videos" ON public.creator_videos;
CREATE POLICY "Users can update own videos" ON public.creator_videos
  FOR UPDATE USING (auth.uid() = creator_id) WITH CHECK (auth.uid() = creator_id);

DROP POLICY IF EXISTS "Users can delete own videos" ON public.creator_videos;
CREATE POLICY "Users can delete own videos" ON public.creator_videos
  FOR DELETE USING (auth.uid() = creator_id);

-- video_comments policies
DROP POLICY IF EXISTS "Comments on accessible videos are readable" ON public.video_comments;
CREATE POLICY "Comments on accessible videos are readable" ON public.video_comments
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Authenticated users can add own comments" ON public.video_comments;
CREATE POLICY "Authenticated users can add own comments" ON public.video_comments
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL AND auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own comments" ON public.video_comments;
CREATE POLICY "Users can delete own comments" ON public.video_comments
  FOR DELETE USING (auth.uid() = user_id);

-- video_likes policies
DROP POLICY IF EXISTS "Likes are readable" ON public.video_likes;
CREATE POLICY "Likes are readable" ON public.video_likes
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Users can manage own likes" ON public.video_likes;
CREATE POLICY "Users can manage own likes" ON public.video_likes
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- creator_follows policies
DROP POLICY IF EXISTS "Follows are readable" ON public.creator_follows;
CREATE POLICY "Follows are readable" ON public.creator_follows
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Users can manage own follows" ON public.creator_follows;
CREATE POLICY "Users can manage own follows" ON public.creator_follows
  FOR ALL USING (auth.uid() = follower_id) WITH CHECK (auth.uid() = follower_id);

-- arena_competitions policies
DROP POLICY IF EXISTS "Arena competitions are publicly readable" ON public.arena_competitions;
CREATE POLICY "Arena competitions are publicly readable" ON public.arena_competitions
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Authenticated users can create competitions" ON public.arena_competitions;
CREATE POLICY "Authenticated users can create competitions" ON public.arena_competitions
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL AND auth.uid() = creator_id);

DROP POLICY IF EXISTS "Owners can update competitions" ON public.arena_competitions;
CREATE POLICY "Owners can update competitions" ON public.arena_competitions
  FOR UPDATE USING (auth.uid() = creator_id) WITH CHECK (auth.uid() = creator_id);

-- competition_entries policies
DROP POLICY IF EXISTS "Approved arena entries are readable" ON public.competition_entries;
CREATE POLICY "Approved arena entries are readable" ON public.competition_entries
  FOR SELECT USING (status = 'approved' OR auth.uid() = creator_id);

DROP POLICY IF EXISTS "Users can submit own competition entries" ON public.competition_entries;
CREATE POLICY "Users can submit own competition entries" ON public.competition_entries
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL AND auth.uid() = creator_id);

DROP POLICY IF EXISTS "Owners can update own competition entries" ON public.competition_entries;
CREATE POLICY "Owners can update own competition entries" ON public.competition_entries
  FOR UPDATE USING (auth.uid() = creator_id) WITH CHECK (auth.uid() = creator_id);

-- competition_votes policies (users manage only their own votes)
DROP POLICY IF EXISTS "Users can view own votes" ON public.competition_votes;
CREATE POLICY "Users can view own votes" ON public.competition_votes
  FOR SELECT USING (auth.uid() = voter_id OR (auth.uid() IS NOT NULL AND auth.uid()::text = user_id));

DROP POLICY IF EXISTS "Users can cast own vote" ON public.competition_votes;
CREATE POLICY "Users can cast own vote" ON public.competition_votes
  FOR INSERT WITH CHECK (
    auth.uid() IS NOT NULL AND (auth.uid() = voter_id OR auth.uid()::text = user_id)
  );

-- content_reports policies (reporters can submit, only reporter or service_role can read)
DROP POLICY IF EXISTS "Users can submit content reports" ON public.content_reports;
CREATE POLICY "Users can submit content reports" ON public.content_reports
  FOR INSERT WITH CHECK (reporter_id IS NULL OR auth.uid() = reporter_id);

DROP POLICY IF EXISTS "Users can view own submitted reports" ON public.content_reports;
CREATE POLICY "Users can view own submitted reports" ON public.content_reports
  FOR SELECT USING (auth.uid() IS NOT NULL AND auth.uid() = reporter_id);

-- blocked_users policies (strictly private to user)
DROP POLICY IF EXISTS "Users manage own blocked accounts" ON public.blocked_users;
CREATE POLICY "Users manage own blocked accounts" ON public.blocked_users
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

ALTER TABLE public.creator_music ENABLE ROW LEVEL SECURITY;

-- creator_music policies
-- Public can read ONLY approved tracks; authenticated creators can also read their own pending/rejected submissions
DROP POLICY IF EXISTS "Approved music is publicly readable" ON public.creator_music;
CREATE POLICY "Approved music is publicly readable" ON public.creator_music
  FOR SELECT USING (status = 'approved' OR (auth.uid() IS NOT NULL AND auth.uid() = submitted_by));

-- Authenticated creators can ONLY insert pending submissions with explicit rights confirmation
DROP POLICY IF EXISTS "Creators submit pending music with rights" ON public.creator_music;
CREATE POLICY "Creators submit pending music with rights" ON public.creator_music
  FOR INSERT WITH CHECK (
    auth.uid() IS NOT NULL
    AND auth.uid() = submitted_by
    AND source_type = 'creator_submission'
    AND status = 'pending'
    AND rights_confirmed = true
  );

-- ====================================================
-- LEAST-PRIVILEGE GRANTS
-- ====================================================
REVOKE ALL ON TABLE public.content_reports FROM anon;
REVOKE ALL ON TABLE public.blocked_users FROM anon;
GRANT SELECT ON TABLE public.creator_videos, public.video_comments, public.video_likes, public.creator_follows, public.arena_competitions, public.competition_entries, public.creator_music TO anon;
GRANT INSERT ON TABLE public.content_reports TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.creator_videos, public.video_comments, public.video_likes, public.creator_follows, public.arena_competitions, public.competition_entries, public.competition_votes, public.blocked_users TO authenticated;
GRANT SELECT, INSERT ON TABLE public.creator_music TO authenticated;
GRANT SELECT ON TABLE public.content_reports TO authenticated;
GRANT ALL ON TABLE public.creator_videos, public.video_comments, public.video_likes, public.creator_follows, public.arena_competitions, public.competition_entries, public.competition_votes, public.content_reports, public.blocked_users, public.creator_music TO service_role;

-- ====================================================
-- STORAGE BUCKET POLICIES (Creator Videos, Avatars & Music)
-- ====================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'creator-videos',
  'creator-videos',
  true,
  104857600,
  ARRAY[
    'video/mp4', 'video/webm', 'video/quicktime', 'video/ogg', 'video/x-m4v', 'video/3gpp',
    'image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'creator-avatars',
  'creator-avatars',
  true,
  10485760,
  ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'creator-music',
  'creator-music',
  true,
  26214400,
  ARRAY[
    'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/wave',
    'audio/ogg', 'audio/mp4', 'audio/m4a', 'audio/x-m4a', 'audio/aac',
    'image/jpeg', 'image/jpg', 'image/png', 'image/webp'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Creator media publicly readable" ON storage.objects;
CREATE POLICY "Creator media publicly readable" ON storage.objects
  FOR SELECT USING (bucket_id IN ('creator-videos', 'creator-avatars', 'creator-music'));

DROP POLICY IF EXISTS "Users upload own creator media" ON storage.objects;
CREATE POLICY "Users upload own creator media" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id IN ('creator-videos', 'creator-avatars', 'creator-music')
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Users update own creator media" ON storage.objects;
CREATE POLICY "Users update own creator media" ON storage.objects
  FOR UPDATE USING (
    bucket_id IN ('creator-videos', 'creator-avatars', 'creator-music')
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] = auth.uid()::text
  ) WITH CHECK (
    bucket_id IN ('creator-videos', 'creator-avatars', 'creator-music')
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Users delete own creator media" ON storage.objects;
CREATE POLICY "Users delete own creator media" ON storage.objects
  FOR DELETE USING (
    bucket_id IN ('creator-videos', 'creator-avatars', 'creator-music')
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- ============================================================================
-- 10. PUBLIC PROFILE DISCOVERY RPCs (Strict RLS preserved on public.profiles)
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

CREATE INDEX IF NOT EXISTS idx_profiles_lower_username ON public.profiles (LOWER(username));

REVOKE ALL ON FUNCTION public.search_public_profiles(TEXT, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.search_public_profiles(TEXT, INTEGER) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_public_profile(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_profile(TEXT) TO anon, authenticated, service_role;

