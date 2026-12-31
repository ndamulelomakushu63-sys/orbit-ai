import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import {
  inferVideoCategory,
  normalizeVideoCategory,
  searchPublicCreators
} from '../src/utils/publicContent';
import type { CreatorProfileData } from '../src/types';

function read(relPath: string): string {
  return fs.readFileSync(path.join(process.cwd(), relPath), 'utf8');
}

// ============================================================================
// TASK 1: CREATE / POST / AUTO-CATEGORY WORKFLOW
// ============================================================================

test('inferVideoCategory classifies real captions, hashtags, sounds, and arena categories', () => {
  assert.equal(inferVideoCategory({ caption: 'Funny prank on my brother', hashtags: [] }), 'comedy');
  assert.equal(inferVideoCategory({ caption: 'New Gwijo song rehearsal', hashtags: ['vocals'] }), 'music');
  assert.equal(inferVideoCategory({ caption: 'Friday amapiano dance moves', hashtags: [] }), 'dance');
  assert.equal(inferVideoCategory({ caption: 'Quick magic trick with cards', hashtags: [] }), 'talent');
  assert.equal(inferVideoCategory({ caption: 'Weekend viral duet challenge', hashtags: [] }), 'challenges');
  assert.equal(inferVideoCategory({ caption: 'Morning coffee vlog', hashtags: ['CreatorX'] }), 'general');
  assert.equal(inferVideoCategory({ caption: 'Check this out', soundGenre: 'Afrobeats' }), 'music');
  assert.equal(inferVideoCategory({ caption: 'Entry', arenaCategory: 'GWIJO Song Competition' }), 'music');
});

test('normalizeVideoCategory strictly allowlists valid categories with general fallback', () => {
  assert.equal(normalizeVideoCategory('COMEDY'), 'comedy');
  assert.equal(normalizeVideoCategory('music'), 'music');
  assert.equal(normalizeVideoCategory('dance'), 'dance');
  assert.equal(normalizeVideoCategory('talent'), 'talent');
  assert.equal(normalizeVideoCategory('challenges'), 'challenges');
  assert.equal(normalizeVideoCategory('general'), 'general');
  assert.equal(normalizeVideoCategory('unknown_cat'), 'general');
  assert.equal(normalizeVideoCategory(''), 'general');
  assert.equal(normalizeVideoCategory(null), 'general');
});

test('CreateVideoScreen defaults to general with auto-inference and double-tap protection on both Post and Story', () => {
  const src = read('src/screens/creatorx/CreateVideoScreen.tsx');
  assert.ok(src.includes("useState<VideoCategory>(editingDraft?.category || 'general')"));
  assert.ok(src.includes('inferVideoCategory({'));
  assert.ok(src.includes('Optional · Auto-assigned'));
  assert.ok(!src.includes("editingDraft?.category || 'comedy'"));
  // Double-tap guards on both handlePublishPost and handlePublishToStory
  const guardMatches = src.match(/if \(publishInFlightRef\.current \|\| isPublishing\) return;/g) || [];
  assert.equal(guardMatches.length, 2, 'Both handlePublishPost and handlePublishToStory must guard against double-tap');
  // Unified 180s upload timeout for edit (Story) and publish overlays
  assert.ok(!src.includes('timeoutMs={45000}'));
});

test('MediaEditor guards handleNext against duplicate export triggers and avoids misleading upload copy', () => {
  const src = read('src/components/creatorx/studio/MediaEditor.tsx');
  assert.ok(src.includes('if (isExporting) return;'));
  assert.ok(src.includes("'Preparing preview...'"));
});

test('api/creator.ts normalizes categories and supports owner-only update_video_category', () => {
  const src = read('api/creator.ts');
  assert.ok(src.includes('category: normalizeVideoCategoryValue(item.category)'));
  assert.ok(src.includes("action === 'update_video_category'"));
  assert.ok(src.includes(".eq('creator_id', authenticatedUid)"));
});

// ============================================================================
// TASK 2: USER SEARCH & PUBLIC PROFILE DISCOVERY
// ============================================================================

test('searchPublicCreators matches case-insensitively, strips @ prefix, excludes blocked users, and ranks exact/prefix first', () => {
  const sampleCreators: CreatorProfileData[] = [
    {
      id: 'u1',
      username: 'alpha_creator',
      displayName: 'Alpha One',
      avatar: '',
      bio: 'Filmmaker',
      followersCount: 10,
      followingCount: 2,
      likesTotal: 100,
      isFollowing: false,
      achievements: []
    },
    {
      id: 'u2',
      username: 'ndamulelo',
      displayName: 'Ndamulelo Makushu',
      avatar: '',
      bio: 'Founder',
      followersCount: 50,
      followingCount: 5,
      likesTotal: 500,
      isFollowing: false,
      achievements: []
    },
    {
      id: 'u3',
      username: 'fan_of_ndamulelo',
      displayName: 'Super Fan',
      avatar: '',
      bio: 'Loves videos',
      followersCount: 3,
      followingCount: 1,
      likesTotal: 20,
      isFollowing: false,
      achievements: []
    },
    {
      id: 'u4',
      username: 'blocked_ndamulelo',
      displayName: 'Blocked User',
      avatar: '',
      bio: '',
      followersCount: 0,
      followingCount: 0,
      likesTotal: 0,
      isFollowing: false,
      achievements: []
    }
  ];

  const byHandle = searchPublicCreators(sampleCreators, '@@NDAMULELO', ['u4']);
  assert.deepEqual(byHandle.map((c) => c.id), ['u2', 'u3']);

  const byDisplayName = searchPublicCreators(sampleCreators, 'makushu', ['u4']);
  assert.deepEqual(byDisplayName.map((c) => c.id), ['u2']);

  const empty = searchPublicCreators(sampleCreators, '   ', []);
  assert.deepEqual(empty, []);
});

test('api/creator.ts searchUsers and profileHandle expose strictly public columns and never read email', () => {
  const src = read('api/creator.ts');
  assert.ok(src.includes('PUBLIC_PROFILE_COLUMNS'));
  assert.ok(src.includes("req.query?.searchUsers !== undefined"));
  assert.ok(src.includes("req.query?.profileHandle !== undefined"));
  assert.ok(src.includes("supabase.rpc('search_public_profiles'"));
  assert.ok(src.includes("supabase.rpc('get_public_profile'"));
  assert.ok(src.includes('safeLikeHandle'));
  // Ensure mapProfileToCreator does not read row.email
  const mapFnStart = src.indexOf('function mapProfileToCreator(');
  const mapFnEnd = src.indexOf('\n}', mapFnStart);
  const mapFnBody = src.slice(mapFnStart, mapFnEnd);
  assert.ok(!mapFnBody.includes('row.email'), 'Public profile mapper must never inspect row.email');
  // Ensure PUBLIC_PROFILE_COLUMNS excludes sensitive fields
  const colMatch = src.match(/const PUBLIC_PROFILE_COLUMNS =\s*'([^']+)'/);
  assert.ok(colMatch, 'PUBLIC_PROFILE_COLUMNS must be defined');
  const cols = colMatch[1];
  for (const secretCol of ['email', 'phone', 'balance', 'referral_code', 'referred_by', 'stripe']) {
    assert.ok(!cols.includes(secretCol), `PUBLIC_PROFILE_COLUMNS must not include ${secretCol}`);
  }
});

test('creatorx_public_profiles_migration.sql defines safe SECURITY DEFINER RPCs without exposing private fields', () => {
  const sql = read('creatorx_public_profiles_migration.sql');
  assert.ok(sql.includes('CREATE OR REPLACE FUNCTION public.search_public_profiles'));
  assert.ok(sql.includes('CREATE OR REPLACE FUNCTION public.get_public_profile'));
  assert.ok(sql.includes('SECURITY DEFINER'));
  assert.ok(sql.includes('COALESCE(p.is_discoverable, TRUE) = TRUE'));
  assert.ok(sql.includes('GRANT EXECUTE ON FUNCTION public.search_public_profiles(TEXT, INTEGER) TO anon, authenticated, service_role'));
  assert.ok(sql.includes('GRANT EXECUTE ON FUNCTION public.get_public_profile(TEXT) TO anon, authenticated, service_role'));
  // No private columns selected in return tables
  assert.ok(!/\bp\.(email|phone|balance|referral_code|referred_by)\b/i.test(sql));
  // Does NOT weaken public.profiles SELECT policy
  assert.ok(!/ALTER TABLE public\.profiles DISABLE ROW LEVEL SECURITY/i.test(sql));
  assert.ok(!/GRANT SELECT ON TABLE public\.profiles TO anon/i.test(sql));

  // Master migration stays aligned
  const masterSql = read('creatorx_schema_migration.sql');
  assert.ok(masterSql.includes('CREATE OR REPLACE FUNCTION public.search_public_profiles'));
  assert.ok(masterSql.includes('CREATE OR REPLACE FUNCTION public.get_public_profile'));
});

test('SearchModal, DiscoverScreen, CommunityScreen, and ProfileScreen use live remote search and profile fetching', () => {
  const searchModal = read('src/components/creatorx/SearchModal.tsx');
  assert.ok(searchModal.includes('searchCreatorsRemote'));
  assert.ok(searchModal.includes('blockedUsers'));
  assert.ok(searchModal.includes('const isPreSearch = !queryTrimmed;'), 'Typing must immediately show search results');
  assert.ok(searchModal.includes('/avatar-default.svg'));

  const discover = read('src/screens/creatorx/DiscoverScreen.tsx');
  assert.ok(discover.includes('searchCreatorsRemote'));
  assert.ok(discover.includes('searchPublicCreators'));

  const community = read('src/screens/creatorx/CommunityScreen.tsx');
  assert.ok(community.includes('searchCreatorsRemote'));

  const profile = read('src/screens/creatorx/ProfileScreen.tsx');
  assert.ok(profile.includes('fetchPublicProfile'));
  assert.ok(profile.includes('isLoadingRemoteProfile'));
  assert.ok(profile.includes('Loader2'));
});

// ============================================================================
// TASK 4: ADSTERRA & ADSENSE PROTECTION CHECK
// ============================================================================

test('Adsterra and AdSense configurations remain completely intact', () => {
  const adsterra = read('src/services/adsterraManager.ts');
  assert.ok(adsterra.includes('https://afders.org/1/cf9f61312542c87df895f5c24f3ed4e4'));
  assert.ok(adsterra.includes('https://bicea.org/14/874199586f18cc8fbdd8b6456ea1b730'));

  const adConfig = read('src/services/adNetworkConfig.ts');
  assert.ok(adConfig.includes('aa466d7d'));
  assert.ok(adConfig.includes('cfba0089'));
  assert.ok(adConfig.includes('5a522053'));
  assert.ok(adConfig.includes('13158d3c'));

  const indexHtml = read('index.html');
  assert.ok(indexHtml.includes('ca-pub-4390078695601187'));

  const adsTxt = read('public/ads.txt');
  assert.ok(adsTxt.includes('4390078695601187'));
});
