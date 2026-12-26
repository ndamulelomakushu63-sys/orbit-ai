import type { CreatorProfileData, CreatorVideo, UserProfile } from '../types';

export const PUBLIC_FALLBACK_ORIGIN = 'https://creator-x-eosin.vercel.app';

export function normalizeHandle(raw: string): string {
  return (raw || '').trim().replace(/^@+/, '').toLowerCase();
}

export function isGuestOrUnauthenticated(user: UserProfile | null | undefined): boolean {
  return !user || !user.uid || user.uid.startsWith('guest_');
}

export function isPubliclyAccessibleVideo(video: CreatorVideo | null | undefined): boolean {
  if (!video || !video.id || !video.videoUrl) return false;
  if (video.isSample) return false;
  const visibility = (video.visibility || 'public').toLowerCase();
  return visibility === 'public';
}

export function filterPublicVideos(
  videos: CreatorVideo[],
  blockedUsers: string[],
  currentUser: UserProfile | null | undefined,
  followedCreatorIds: string[]
): CreatorVideo[] {
  return videos.filter((v) => {
    if (!v || !v.id || v.isSample) return false;
    if (blockedUsers.includes(v.creatorId) || blockedUsers.includes(v.creatorUsername)) return false;
    const visibility = (v.visibility || 'public').toLowerCase();
    if (visibility === 'private') return false;
    if (visibility === 'followers') {
      const isOwn = Boolean(
        currentUser &&
          !currentUser.uid.startsWith('guest_') &&
          (v.creatorId === currentUser.uid ||
            (currentUser.username && v.creatorUsername === currentUser.username))
      );
      const isFollowingAuthor =
        followedCreatorIds.includes(v.creatorId) || followedCreatorIds.includes(v.creatorUsername);
      return isOwn || isFollowingAuthor;
    }
    return true;
  });
}

export function searchPublicCreators(
  creators: CreatorProfileData[],
  query: string,
  blockedUsers: string[]
): CreatorProfileData[] {
  const visible = creators.filter(
    (c) => c && c.id && !blockedUsers.includes(c.id) && !blockedUsers.includes(c.username)
  );
  const q = query.toLowerCase().trim().replace(/^@+/, '');
  if (!q) return [];
  return visible.filter(
    (c) =>
      c.username.toLowerCase().includes(q) ||
      c.displayName.toLowerCase().includes(q) ||
      (c.bio && c.bio.toLowerCase().includes(q))
  );
}

export function filterPublicCategoryVideos(
  videos: CreatorVideo[],
  query: string,
  category: 'all' | 'comedy' | 'music' | 'dance' | 'talent'
): CreatorVideo[] {
  let list = videos.filter((v) => v && v.id && !v.isSample);
  const q = query.toLowerCase().trim().replace(/^#+/, '');
  if (q) {
    list = list.filter(
      (v) =>
        (v.caption || '').toLowerCase().includes(q) ||
        (v.creatorUsername || '').toLowerCase().includes(q) ||
        (v.creatorName || '').toLowerCase().includes(q) ||
        (Array.isArray(v.hashtags) && v.hashtags.some((tag) => (tag || '').toLowerCase().includes(q)))
    );
  }
  if (category !== 'all') {
    list = list.filter((v) => (v.category || '').toLowerCase() === category);
  }
  return list;
}

export function buildPublicVideoUrl(videoId: string, origin = PUBLIC_FALLBACK_ORIGIN): string {
  const cleanOrigin = (origin || PUBLIC_FALLBACK_ORIGIN).replace(/\/+$/, '');
  return `${cleanOrigin}/video/${encodeURIComponent(videoId)}`;
}

export function buildPublicProfileUrl(username: string, origin = PUBLIC_FALLBACK_ORIGIN): string {
  const cleanOrigin = (origin || PUBLIC_FALLBACK_ORIGIN).replace(/\/+$/, '');
  return `${cleanOrigin}/@${encodeURIComponent(normalizeHandle(username))}`;
}

export function buildVideoPageMeta(
  video: CreatorVideo,
  origin = PUBLIC_FALLBACK_ORIGIN
): { title: string; description: string; canonicalUrl: string; imageUrl?: string } {
  const cleanCaption = (video.caption || '').replace(/\s+/g, ' ').trim();
  const shortCaption =
    cleanCaption.length > 60 ? `${cleanCaption.slice(0, 57).trimEnd()}...` : cleanCaption;
  const authorLabel = video.creatorUsername ? `@${video.creatorUsername}` : video.creatorName || 'Creator';
  const title = shortCaption
    ? `${shortCaption} — ${authorLabel} | Creator X`
    : `Video by ${authorLabel} | Creator X`;
  const description = cleanCaption
    ? `Watch "${cleanCaption.slice(0, 140)}" published by ${video.creatorName || authorLabel} on Creator X.`
    : `Watch this public video published by ${video.creatorName || authorLabel} on Creator X.`;
  return {
    title,
    description,
    canonicalUrl: buildPublicVideoUrl(video.id, origin),
    imageUrl: video.thumbnailUrl || undefined
  };
}

export function buildProfilePageMeta(
  handleOrCreator: string | Pick<CreatorProfileData, 'username' | 'displayName' | 'bio'>,
  origin = PUBLIC_FALLBACK_ORIGIN
): { title: string; description: string; canonicalUrl: string } {
  if (typeof handleOrCreator === 'string') {
    const cleanHandle = normalizeHandle(handleOrCreator) || 'creator';
    return {
      title: `@${cleanHandle} | Creator X`,
      description: `Explore @${cleanHandle}'s public creator profile and published videos on Creator X.`,
      canonicalUrl: buildPublicProfileUrl(cleanHandle, origin)
    };
  }
  const cleanHandle = normalizeHandle(handleOrCreator.username) || 'creator';
  const cleanName = (handleOrCreator.displayName || '').trim();
  const cleanBio = (handleOrCreator.bio || '').replace(/\s+/g, ' ').trim();
  return {
    title: cleanName && cleanName.toLowerCase() !== cleanHandle
      ? `${cleanName} (@${cleanHandle}) | Creator X`
      : `@${cleanHandle} | Creator X`,
    description: cleanBio
      ? `${cleanBio.slice(0, 150)} — Public creator profile on Creator X.`
      : `Explore @${cleanHandle}'s public creator profile and published videos on Creator X.`,
    canonicalUrl: buildPublicProfileUrl(cleanHandle, origin)
  };
}

export function deriveCreatorCategories(videos: CreatorVideo[]): string[] {
  const seen = new Set<string>();
  const categories: string[] = [];
  for (const v of videos) {
    const cat = (v.category || '').trim().toLowerCase();
    if (!cat || cat === 'general') continue;
    if (!seen.has(cat)) {
      seen.add(cat);
      categories.push(cat.charAt(0).toUpperCase() + cat.slice(1));
    }
  }
  return categories;
}
