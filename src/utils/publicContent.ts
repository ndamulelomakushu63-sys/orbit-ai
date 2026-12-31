import type { CreatorProfileData, CreatorVideo, UserProfile, VideoCategory } from '../types';

export const PUBLIC_FALLBACK_ORIGIN = 'https://creator-x-eosin.vercel.app';

export const ALLOWED_VIDEO_CATEGORIES: readonly VideoCategory[] = [
  'comedy',
  'music',
  'dance',
  'talent',
  'challenges',
  'general'
];

export function normalizeVideoCategory(raw: unknown): VideoCategory {
  const clean = String(raw || '').trim().toLowerCase();
  if ((ALLOWED_VIDEO_CATEGORIES as readonly string[]).includes(clean)) {
    return clean as VideoCategory;
  }
  return 'general';
}

export function inferVideoCategory(input: {
  caption?: string;
  hashtags?: string[];
  soundGenre?: string;
  soundTitle?: string;
  arenaCategory?: string | null;
}): VideoCategory {
  const arena = String(input.arenaCategory || '').trim().toLowerCase();
  if (arena.includes('music') || arena.includes('song') || arena.includes('gwijo') || arena.includes('sing')) {
    return 'music';
  }
  if (arena.includes('comedy') || arena.includes('skit') || arena.includes('humor')) {
    return 'comedy';
  }
  if (arena.includes('dance')) return 'dance';
  if (arena.includes('challenge')) return 'challenges';
  if (arena.includes('talent')) return 'talent';

  const text = [
    input.caption || '',
    ...(Array.isArray(input.hashtags) ? input.hashtags : []),
    input.soundGenre || '',
    input.soundTitle || ''
  ]
    .join(' ')
    .toLowerCase();

  if (/\b(dance|dancing|choreo|choreography|amapiano\s*dance|bhenga|pantsula|shuffle|moves|tiktokdance)\b/.test(text)) {
    return 'dance';
  }
  if (/\b(comedy|funny|joke|jokes|prank|skit|meme|lol|lmao|hilarious|standup|parody|laugh)\b/.test(text)) {
    return 'comedy';
  }
  if (/\b(challenge|duet|trend|trending|viralchallenge|dare)\b/.test(text)) {
    return 'challenges';
  }
  if (/\b(music|song|sing|singing|vocals|vocal|beat|beats|rap|freestyle|track|cover|guitar|piano|gwijo|choir|acappella|a\s*cappella|studio|remix|audio)\b/.test(text)) {
    return 'music';
  }
  if (/\b(talent|magic|art|painting|drawing|sketch|skills|acrobat|trick|juggle|craft|diy|cooking|recipe|tutorial)\b/.test(text)) {
    return 'talent';
  }
  if (input.soundGenre && input.soundGenre.trim().length > 0) {
    return 'music';
  }
  return 'general';
}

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
  const q = normalizeHandle(query);
  if (!q) return [];
  const matches = visible.filter((c) => {
    const u = (c.username || '').toLowerCase();
    const d = (c.displayName || '').toLowerCase();
    const b = (c.bio || '').toLowerCase();
    return u.includes(q) || d.includes(q) || b.includes(q);
  });
  return matches.sort((a, b) => {
    const au = (a.username || '').toLowerCase();
    const bu = (b.username || '').toLowerCase();
    const ad = (a.displayName || '').toLowerCase();
    const bd = (b.displayName || '').toLowerCase();
    const score = (u: string, d: string) => {
      if (u === q) return 0;
      if (d === q) return 1;
      if (u.startsWith(q)) return 2;
      if (d.startsWith(q)) return 3;
      if (u.includes(q)) return 4;
      if (d.includes(q)) return 5;
      return 6;
    };
    return score(au, ad) - score(bu, bd);
  });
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
