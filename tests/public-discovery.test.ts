import test from 'node:test';
import assert from 'node:assert/strict';
import { UserPlan, type CreatorProfileData, type CreatorVideo, type UserProfile } from '../src/types';
import {
  buildProfilePageMeta,
  buildVideoPageMeta,
  deriveCreatorCategories,
  filterPublicCategoryVideos,
  filterPublicVideos,
  isGuestOrUnauthenticated,
  isPubliclyAccessibleVideo,
  searchPublicCreators
} from '../src/utils/publicContent';

function makeVideo(overrides: Partial<CreatorVideo> = {}): CreatorVideo {
  return {
    id: overrides.id ?? 'vid-1',
    creatorId: overrides.creatorId ?? 'user-1',
    creatorUsername: overrides.creatorUsername ?? 'creator_one',
    creatorName: overrides.creatorName ?? 'Creator One',
    creatorAvatar: overrides.creatorAvatar ?? '',
    videoUrl: overrides.videoUrl ?? 'https://example.com/v1.mp4',
    thumbnailUrl: overrides.thumbnailUrl ?? 'https://example.com/t1.jpg',
    caption: overrides.caption ?? 'Original street comedy skit',
    hashtags: overrides.hashtags ?? ['comedy'],
    category: overrides.category ?? 'comedy',
    likesCount: overrides.likesCount ?? 0,
    commentsCount: overrides.commentsCount ?? 0,
    sharesCount: overrides.sharesCount ?? 0,
    viewsCount: overrides.viewsCount ?? 0,
    createdAt: overrides.createdAt ?? '2026-01-01T00:00:00.000Z',
    visibility: overrides.visibility ?? 'public',
    isSample: overrides.isSample ?? false
  };
}

function makeCreator(overrides: Partial<CreatorProfileData> = {}): CreatorProfileData {
  return {
    id: overrides.id ?? 'user-1',
    displayName: overrides.displayName ?? 'Creator One',
    username: overrides.username ?? 'creator_one',
    avatar: overrides.avatar ?? '',
    bio: overrides.bio ?? 'Short-form filmmaker',
    followersCount: overrides.followersCount ?? 0,
    followingCount: overrides.followingCount ?? 0,
    likesTotal: overrides.likesTotal ?? 0,
    isFollowing: overrides.isFollowing ?? false,
    achievements: overrides.achievements ?? []
  };
}

const signedInUser: UserProfile = {
  uid: 'viewer-42',
  email: 'viewer@example.com',
  name: 'Viewer',
  username: 'viewer42',
  plan: UserPlan.FREE,
  avatarUrl: ''
};

test('isGuestOrUnauthenticated treats null and guest_ UIDs as unauthenticated', () => {
  assert.equal(isGuestOrUnauthenticated(null), true);
  assert.equal(isGuestOrUnauthenticated(undefined), true);
  assert.equal(
    isGuestOrUnauthenticated({ ...signedInUser, uid: 'guest_abc123' }),
    true
  );
  assert.equal(isGuestOrUnauthenticated(signedInUser), false);
});

test('filterPublicVideos excludes private, sample, blocked, and unfollowed followers-only videos', () => {
  const videos = [
    makeVideo({ id: 'pub-1', visibility: 'public' }),
    makeVideo({ id: 'priv-1', visibility: 'private' }),
    makeVideo({ id: 'sample-1', visibility: 'public', isSample: true }),
    makeVideo({ id: 'blocked-1', visibility: 'public', creatorId: 'bad-user', creatorUsername: 'bad' }),
    makeVideo({ id: 'followers-hidden', visibility: 'followers', creatorId: 'creator-x', creatorUsername: 'cx' }),
    makeVideo({ id: 'followers-ok', visibility: 'followers', creatorId: 'followed-user', creatorUsername: 'fu' }),
    makeVideo({ id: 'followers-own', visibility: 'followers', creatorId: 'viewer-42', creatorUsername: 'viewer42' })
  ];

  const guestVisible = filterPublicVideos(videos, ['bad-user'], null, []);
  assert.deepEqual(
    guestVisible.map((v) => v.id),
    ['pub-1']
  );

  const memberVisible = filterPublicVideos(videos, ['bad-user'], signedInUser, ['followed-user']);
  assert.deepEqual(
    memberVisible.map((v) => v.id),
    ['pub-1', 'followers-ok', 'followers-own']
  );
});

test('isPubliclyAccessibleVideo strictly accepts non-sample public videos with media URL', () => {
  assert.equal(isPubliclyAccessibleVideo(makeVideo({ visibility: 'public', isSample: false })), true);
  assert.equal(isPubliclyAccessibleVideo(makeVideo({ visibility: 'private' })), false);
  assert.equal(isPubliclyAccessibleVideo(makeVideo({ visibility: 'followers' })), false);
  assert.equal(isPubliclyAccessibleVideo(makeVideo({ visibility: 'public', isSample: true })), false);
  assert.equal(isPubliclyAccessibleVideo(makeVideo({ visibility: 'public', videoUrl: '' })), false);
  assert.equal(isPubliclyAccessibleVideo(null), false);
});

test('searchPublicCreators returns only real matching creators and never fabricates fallbacks', () => {
  const list = [
    makeCreator({ id: '1', username: 'amapiano_jay', displayName: 'Jay Beats', bio: 'Music producer' }),
    makeCreator({ id: '2', username: 'blocked_guy', displayName: 'Blocked', bio: 'Music' })
  ];
  assert.deepEqual(searchPublicCreators(list, '', []), []);
  assert.deepEqual(searchPublicCreators(list, 'nonexistent_xyz', []), []);
  assert.deepEqual(
    searchPublicCreators(list, '@amapiano', ['blocked_guy']).map((c) => c.id),
    ['1']
  );
  assert.deepEqual(
    searchPublicCreators(list, 'music', ['2']).map((c) => c.id),
    ['1']
  );
});

test('filterPublicCategoryVideos respects category and query without returning unrelated videos', () => {
  const list = [
    makeVideo({ id: 'c1', category: 'comedy', caption: 'Funny bus moment', hashtags: ['fail'] }),
    makeVideo({ id: 'm1', category: 'music', caption: 'Acoustic session', hashtags: ['guitar'] }),
    makeVideo({ id: 's1', category: 'comedy', caption: 'Sample', isSample: true })
  ];
  assert.deepEqual(
    filterPublicCategoryVideos(list, '', 'comedy').map((v) => v.id),
    ['c1']
  );
  assert.deepEqual(
    filterPublicCategoryVideos(list, '#guitar', 'all').map((v) => v.id),
    ['m1']
  );
  assert.deepEqual(filterPublicCategoryVideos(list, '', 'dance'), []);
});

test('buildVideoPageMeta and buildProfilePageMeta produce unique canonical URLs and creator attribution', () => {
  const vMeta = buildVideoPageMeta(
    makeVideo({ id: 'vid 99', caption: 'My original dance clip', creatorUsername: 'thandi', creatorName: 'Thandi' }),
    'https://creator-x-eosin.vercel.app'
  );
  assert.equal(vMeta.canonicalUrl, 'https://creator-x-eosin.vercel.app/video/vid%2099');
  assert.match(vMeta.title, /My original dance clip/);
  assert.match(vMeta.title, /@thandi/);
  assert.match(vMeta.description, /Thandi/);

  const pMetaDistinct = buildProfilePageMeta(
    makeCreator({ username: 'thandi', displayName: 'Thandi M.', bio: 'Dancer from Cape Town' }),
    'https://creator-x-eosin.vercel.app'
  );
  assert.equal(pMetaDistinct.canonicalUrl, 'https://creator-x-eosin.vercel.app/@thandi');
  assert.match(pMetaDistinct.title, /Thandi M\. \(@thandi\)/);
  assert.match(pMetaDistinct.description, /Cape Town/);

  const pMetaSame = buildProfilePageMeta(
    makeCreator({ username: 'thandi', displayName: 'Thandi', bio: 'Dancer from Cape Town' }),
    'https://creator-x-eosin.vercel.app'
  );
  assert.equal(pMetaSame.title, '@thandi | Creator X');
});

test('deriveCreatorCategories omits general and deduplicates real categories', () => {
  const cats = deriveCreatorCategories([
    makeVideo({ category: 'general' }),
    makeVideo({ category: 'comedy' }),
    makeVideo({ category: 'comedy' }),
    makeVideo({ category: 'music' })
  ]);
  assert.deepEqual(cats, ['Comedy', 'Music']);
});
