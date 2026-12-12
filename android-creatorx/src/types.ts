export interface VideoItem {
  id: string;
  videoUrl: string;
  thumbnailUrl?: string;
  creator: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string;
    bio?: string;
    verified?: boolean;
    isFollowing?: boolean;
  };
  caption: string;
  hashtags: string[];
  arenaCompetitionId?: string;
  arenaCompetitionTitle?: string;
  soundTitle?: string;
  category?: string;
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  viewsCount: number;
  isLiked?: boolean;
  isSaved?: boolean;
  createdAt: string;
}

export interface Comment {
  id: string;
  videoId: string;
  user: {
    id: string;
    username: string;
    avatarUrl: string;
  };
  text: string;
  likesCount: number;
  isLiked?: boolean;
  createdAt: string;
}

export interface CompetitionEntry {
  id: string;
  competitionId: string;
  videoId: string;
  videoUrl: string;
  thumbnailUrl?: string;
  creator: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string;
  };
  title?: string;
  caption: string;
  votesCount: number;
  rank?: number;
}

export interface Competition {
  id: string;
  title: string;
  category: string;
  description: string;
  prizePool: string;
  bannerUrl: string;
  status: 'live' | 'upcoming' | 'ended';
  deadline: string;
  totalEntries: number;
  totalVotes: number;
  rules?: string[];
  entries: CompetitionEntry[];
}

export interface UserProfile {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  bio: string;
  followersCount: number;
  followingCount: number;
  totalLikes: number;
  arenaWins: number;
}

export interface DirectMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderUsername: string;
  senderAvatar: string;
  text: string;
  sentAt: string;
  unread: boolean;
}

export interface NotificationItem {
  id: string;
  type: 'competitions' | 'follows' | 'likes' | 'comments';
  title: string;
  desc: string;
  time: string;
  unread: boolean;
  targetId?: string;
}

export interface VideoDraft {
  id: string;
  videoUri: string;
  caption: string;
  hashtags: string;
  category: string;
  arenaId?: string;
  createdAt: string;
}
