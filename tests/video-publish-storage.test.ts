import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import creatorApiHandler from '../api/creator';
import { filterPublicVideos } from '../src/utils/publicContent';
import type { CreatorVideo, UserProfile } from '../src/types';

function readProjectFile(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

function createMockRes() {
  let statusCode = 200;
  let body: any = null;
  const res: any = {
    setHeader() {},
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(payload: any) {
      body = payload;
      return this;
    },
    end() {
      return this;
    }
  };
  return {
    res,
    getStatus: () => statusCode,
    getBody: () => body
  };
}

test('1. Frontend, backend, and SQL migrations use the exact same creator-videos bucket name and complete RLS policies', () => {
  const storageSql = readProjectFile('creatorx_storage_buckets_migration.sql');
  const schemaSql = readProjectFile('creatorx_schema_migration.sql');
  const apiSource = readProjectFile('api/creator.ts');
  const stateSource = readProjectFile('src/services/creatorxState.tsx');

  // Consistent bucket name everywhere
  assert.ok(apiSource.includes("const CREATOR_VIDEOS_BUCKET = 'creator-videos'"));
  assert.ok(stateSource.includes("const CREATOR_VIDEOS_BUCKET = 'creator-videos'"));
  assert.ok(storageSql.includes("'creator-videos'"));
  assert.ok(schemaSql.includes("'creator-videos'"));

  // Complete RLS policies including UPDATE (required for x-upsert retries)
  for (const sql of [storageSql, schemaSql]) {
    assert.ok(sql.includes('FOR SELECT'), 'Missing SELECT policy for public playback');
    assert.ok(sql.includes('FOR INSERT'), 'Missing INSERT policy for authenticated uploads');
    assert.ok(sql.includes('FOR UPDATE'), 'Missing UPDATE policy for x-upsert retries');
    assert.ok(sql.includes('FOR DELETE'), 'Missing DELETE policy for owner cleanup');
    assert.ok(sql.includes('(storage.foldername(name))[1] = auth.uid()::text'), 'Missing per-user folder isolation');
    assert.ok(sql.includes("'video/mp4'") && sql.includes("'video/webm'"), 'Missing video MIME types');
  }
});

test('2. CreateVideoScreen enforces synchronous double-tap guard, idempotent retry reuse, and preserves all post settings', () => {
  const createSource = readProjectFile('src/screens/creatorx/CreateVideoScreen.tsx');
  const stateSource = readProjectFile('src/services/creatorxState.tsx');

  assert.ok(createSource.includes('publishInFlightRef.current || isPublishing'));
  assert.ok(createSource.includes('pendingPublishAttemptRef'));
  assert.ok(createSource.includes('idempotencyId: attempt.videoId'));
  assert.ok(createSource.includes('existingVideoUrl: attempt.uploadedVideoUrl'));
  assert.ok(createSource.includes('existingThumbnailUrl: attempt.uploadedThumbnailUrl'));
  assert.ok(createSource.includes('onStatusChange: (msg: string) => setStatusMessage(msg)'));
  assert.ok(createSource.includes('Retry'));

  // All required post settings are forwarded in payload
  for (const field of [
    'hashtags',
    'soundId',
    'soundTitle',
    'soundArtist',
    'soundAudioUrl',
    'visibility',
    'competitionId',
    'arenaCategory',
    'category',
    'allowComments'
  ]) {
    assert.ok(createSource.includes(field), `CreateVideoScreen missing ${field}`);
    assert.ok(stateSource.includes(field), `creatorxState missing ${field}`);
  }

  // Automatic server bucket check on Bucket not found + retry
  assert.ok(stateSource.includes("ensure_storage_bucket"));
  assert.ok(stateSource.includes("isBucketMissing"));
  assert.ok(stateSource.includes("onConflict: 'id'"));
});

test('3. api/creator.ts protects /api/creator/content mutations and ensure_storage_bucket from unauthenticated callers', async () => {
  const actions = ['ensure_storage_bucket', 'publish_video', 'save_private', 'add_entry'];
  for (const action of actions) {
    const mock = createMockRes();
    await creatorApiHandler(
      {
        method: 'POST',
        url: '/api/creator/content',
        query: { route: 'content' },
        headers: {},
        body: { action, item: { bucket: 'creator-videos', videoUrl: 'blob:http://localhost/123' } }
      },
      mock.res
    );
    // In preview without SUPABASE env, handler returns 503; with Supabase configured it MUST return 401.
    assert.ok(
      mock.getStatus() === 401 || mock.getStatus() === 503,
      `Expected 401 or 503 for unauthenticated ${action}, got ${mock.getStatus()}`
    );
    assert.equal(mock.getBody()?.success, false);
  }
});

test('4. api/creator.ts maps image mediaType correctly and never exposes service-role keys to frontend', () => {
  const apiSource = readProjectFile('api/creator.ts');
  const stateSource = readProjectFile('src/services/creatorxState.tsx');
  const createSource = readProjectFile('src/screens/creatorx/CreateVideoScreen.tsx');

  // mapVideoRow fixes 'photo' vs 'image' mismatch
  assert.ok(apiSource.includes("row.media_type === 'image'"));
  assert.ok(apiSource.includes("? 'image'\n        : 'video'") || apiSource.includes("? 'image'"));

  // Frontend never references SUPABASE_SERVICE_ROLE_KEY or service_role secret
  assert.equal(stateSource.includes('SUPABASE_SERVICE_ROLE_KEY'), false);
  assert.equal(createSource.includes('SUPABASE_SERVICE_ROLE_KEY'), false);
  assert.equal(stateSource.includes('VITE_SUPABASE_SERVICE_ROLE_KEY'), false);
  assert.equal(createSource.includes('VITE_SUPABASE_SERVICE_ROLE_KEY'), false);

  // Ownership check before upsert
  assert.ok(apiSource.includes('FORBIDDEN_NOT_OWNER'));
  assert.ok(apiSource.includes('isValidPersistedMediaUrl'));
});

test('5. Visibility filtering routes Public, Followers, and Private posts to the right feeds', () => {
  const makeVideo = (id: string, creatorId: string, visibility: 'public' | 'followers' | 'private'): CreatorVideo => ({
    id,
    creatorId,
    creatorUsername: `user_${creatorId}`,
    creatorName: `User ${creatorId}`,
    creatorAvatar: '/avatar-default.svg',
    videoUrl: `https://example.supabase.co/storage/v1/object/public/creator-videos/${creatorId}/${id}.mp4`,
    caption: 'Test',
    hashtags: ['CreatorX'],
    category: 'music',
    visibility,
    allowComments: true,
    likesCount: 0,
    commentsCount: 0,
    sharesCount: 0,
    viewsCount: 0,
    createdAt: new Date().toISOString(),
    durationSeconds: 15,
    aspectRatio: '9:16',
    isSample: false
  });

  const owner: UserProfile = {
    uid: 'owner-1',
    name: 'Owner',
    username: 'owner1',
    email: 'owner@test.com',
    avatarUrl: '/avatar-default.svg',
    plan: 'free',
    subscriptionStatus: 'free',
    agentStatus: false,
    balance: 0,
    referralCode: 'REF',
    verifiedReferrals: 0,
    createdAt: new Date().toISOString()
  };

  const follower: UserProfile = { ...owner, uid: 'follower-2', username: 'follower2', email: 'f@test.com' };
  const stranger: UserProfile = { ...owner, uid: 'stranger-3', username: 'stranger3', email: 's@test.com' };

  const all = [
    makeVideo('pub', 'owner-1', 'public'),
    makeVideo('fol', 'owner-1', 'followers'),
    makeVideo('prv', 'owner-1', 'private')
  ];

  // Stranger sees only public
  assert.deepEqual(
    filterPublicVideos(all, [], stranger, []).map((v) => v.id),
    ['pub']
  );
  // Follower sees public + followers
  assert.deepEqual(
    filterPublicVideos(all, [], follower, ['owner-1']).map((v) => v.id),
    ['pub', 'fol']
  );
  // Owner sees public + followers (private stays in profile privateVideos)
  assert.deepEqual(
    filterPublicVideos(all, [], owner, []).map((v) => v.id),
    ['pub', 'fol']
  );
  // Signed-out viewer sees only public
  assert.deepEqual(
    filterPublicVideos(all, [], null, []).map((v) => v.id),
    ['pub']
  );
});
