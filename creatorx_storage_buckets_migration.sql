-- =========================================================================
-- CREATOR X — SUPABASE STORAGE BUCKETS & RLS POLICIES MIGRATION
-- Safe & Idempotent: Run this in your Supabase SQL Editor
-- (Project: https://ptpnvrgzdnawvvxrkkid.supabase.co -> SQL Editor -> Run)
--
-- Fixes: "Supabase Storage upload failed: Bucket not found" (NoSuchBucket)
-- Creates:
--   1. creator-videos  (public playback, 100 MB limit, video + image covers)
--   2. creator-avatars (public display, 10 MB limit, image avatars)
--   3. creator-music   (public audio playback, 25 MB limit, audio + covers)
--
-- Security:
--   - Anyone can read published media from public buckets (playback/display).
--   - Only authenticated users can INSERT, UPDATE (required for x-upsert
--     retries), or DELETE files strictly inside their own folder:
--       <auth.uid()>/<filename>
--   - Users can never overwrite or delete another creator's files.
-- =========================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'creator-videos',
  'creator-videos',
  true,
  104857600,
  ARRAY[
    'video/mp4',
    'video/webm',
    'video/quicktime',
    'video/ogg',
    'video/x-m4v',
    'video/3gpp',
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
    'image/gif'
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
  ARRAY[
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp'
  ]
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

-- Public read access for playback & display
DROP POLICY IF EXISTS "Creator media publicly readable" ON storage.objects;
CREATE POLICY "Creator media publicly readable" ON storage.objects
  FOR SELECT
  USING (bucket_id IN ('creator-videos', 'creator-avatars', 'creator-music'));

-- Authenticated users can upload ONLY into their own <auth.uid()>/ folder
DROP POLICY IF EXISTS "Users upload own creator media" ON storage.objects;
CREATE POLICY "Users upload own creator media" ON storage.objects
  FOR INSERT
  WITH CHECK (
    bucket_id IN ('creator-videos', 'creator-avatars', 'creator-music')
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- Authenticated users can update/upsert ONLY their own <auth.uid()>/ files (required for x-upsert retry)
DROP POLICY IF EXISTS "Users update own creator media" ON storage.objects;
CREATE POLICY "Users update own creator media" ON storage.objects
  FOR UPDATE
  USING (
    bucket_id IN ('creator-videos', 'creator-avatars', 'creator-music')
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id IN ('creator-videos', 'creator-avatars', 'creator-music')
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- Authenticated users can delete ONLY their own <auth.uid()>/ files
DROP POLICY IF EXISTS "Users delete own creator media" ON storage.objects;
CREATE POLICY "Users delete own creator media" ON storage.objects
  FOR DELETE
  USING (
    bucket_id IN ('creator-videos', 'creator-avatars', 'creator-music')
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
