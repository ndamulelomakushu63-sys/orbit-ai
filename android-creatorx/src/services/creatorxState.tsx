import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { 
  VideoItem, 
  Competition, 
  Comment, 
  UserProfile, 
  DirectMessage, 
  NotificationItem, 
  VideoDraft 
} from '../types';
import { INITIAL_VIDEOS, INITIAL_COMPETITIONS, CURRENT_USER_PROFILE } from './mockData';
import { supabase } from './supabase';

interface CreatorXContextType {
  // Feed & Media
  videos: VideoItem[];
  privateVideos: VideoItem[];
  competitions: Competition[];
  currentUser: UserProfile;
  likedVideoIds: Set<string>;
  savedVideoIds: Set<string>;
  followingUserIds: Set<string>;
  votedEntryIds: Set<string>;
  isMuted: boolean;
  toggleLikeVideo: (videoId: string) => void;
  toggleSaveVideo: (videoId: string) => void;
  toggleFollowUser: (userId: string) => void;
  voteForEntry: (competitionId: string, entryId: string) => { success: boolean; message: string };
  addComment: (videoId: string, text: string) => void;
  getVideoComments: (videoId: string) => Comment[];
  addNewVideo: (video: {
    videoUrl: string;
    caption: string;
    hashtags: string[];
    category?: string;
    arenaCompetitionId?: string;
    arenaCompetitionTitle?: string;
    isPrivate?: boolean;
  }) => void;
  toggleMute: () => void;
  updateProfile: (updates: Partial<UserProfile>) => void;

  // Direct Messages & Activity
  directMessages: DirectMessage[];
  sendDirectMessage: (recipientId: string, text: string) => void;
  notifications: NotificationItem[];
  markNotificationsRead: () => void;

  // Drafts
  drafts: VideoDraft[];
  saveDraft: (draft: Omit<VideoDraft, 'id' | 'createdAt'>) => void;
  deleteDraft: (draftId: string) => void;

  // Supabase sync
  refreshFromSupabase: () => Promise<void>;
}

const CreatorXContext = createContext<CreatorXContextType | undefined>(undefined);

export const CreatorXProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [videos, setVideos] = useState<VideoItem[]>(INITIAL_VIDEOS);
  const [privateVideos, setPrivateVideos] = useState<VideoItem[]>([]);
  const [competitions, setCompetitions] = useState<Competition[]>(INITIAL_COMPETITIONS);
  const [currentUser, setCurrentUser] = useState<UserProfile>(CURRENT_USER_PROFILE);
  const [likedVideoIds, setLikedVideoIds] = useState<Set<string>>(new Set(['vid-2']));
  const [savedVideoIds, setSavedVideoIds] = useState<Set<string>>(new Set(['vid-1']));
  const [followingUserIds, setFollowingUserIds] = useState<Set<string>>(new Set(['c-2']));
  const [votedEntryIds, setVotedEntryIds] = useState<Set<string>>(new Set());
  const [isMuted, setIsMuted] = useState<boolean>(false);

  // Direct Messages
  const [directMessages, setDirectMessages] = useState<DirectMessage[]>([
    {
      id: 'dm-1',
      conversationId: 'c-2',
      senderId: 'c-2',
      senderName: 'Elena Rostova',
      senderUsername: 'acoustic_elena',
      senderAvatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200&q=80',
      text: 'Loved your entry in Star Search! Would you be open to collaborating on an acoustic duet?',
      sentAt: '2h ago',
      unread: false,
    },
    {
      id: 'dm-2',
      conversationId: 'c-1',
      senderId: 'c-1',
      senderName: 'Kai Vance',
      senderUsername: 'dancer_kai',
      senderAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&q=80',
      text: 'Great video! Keep pushing for the Arena showdown.',
      sentAt: 'Yesterday',
      unread: false,
    }
  ]);

  // Notifications
  const [notifications, setNotifications] = useState<NotificationItem[]>([
    {
      id: 'n-1',
      type: 'competitions',
      title: 'Street Dance Arena is open for submissions',
      desc: 'Submit your 30s video entry or cast votes for participating creators.',
      time: '1h ago',
      unread: true,
      targetId: 'arena-dance-1',
    },
    {
      id: 'n-2',
      type: 'follows',
      title: 'Elena Rostova started following you',
      desc: '@acoustic_elena followed your profile.',
      time: '3h ago',
      unread: true,
      targetId: 'c-2',
    },
    {
      id: 'n-3',
      type: 'likes',
      title: 'Kai Vance liked your video',
      desc: '@dancer_kai reacted to your video.',
      time: '5h ago',
      unread: false,
      targetId: 'vid-1',
    },
  ]);

  // Drafts
  const [drafts, setDrafts] = useState<VideoDraft[]>([]);

  // Comments Map
  const [commentsMap, setCommentsMap] = useState<Record<string, Comment[]>>({
    'vid-1': [
      {
        id: 'c-101',
        videoId: 'vid-1',
        user: { id: 'u-1', username: 'beatmaster', avatarUrl: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100' },
        text: 'That footwork transition at 0:15 was insane! Definitely voting for you in the Arena.',
        likesCount: 42,
        createdAt: '1h ago',
      },
      {
        id: 'c-102',
        videoId: 'vid-1',
        user: { id: 'u-2', username: 'chloe_moves', avatarUrl: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100' },
        text: 'Fire energy! Arena top contender for sure.',
        likesCount: 18,
        createdAt: '30m ago',
      },
    ],
    'vid-2': [
      {
        id: 'c-201',
        videoId: 'vid-2',
        user: { id: 'u-3', username: 'sound_wave', avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100' },
        text: 'Chills! Beautiful vocal clarity. Name it "Midnight Lanterns"!',
        likesCount: 88,
        createdAt: '2h ago',
      },
    ],
  });

  // Load cached data from AsyncStorage on startup
  useEffect(() => {
    (async () => {
      try {
        const storedLikes = await AsyncStorage.getItem('cx_liked_ids');
        if (storedLikes) setLikedVideoIds(new Set(JSON.parse(storedLikes)));

        const storedSaves = await AsyncStorage.getItem('cx_saved_ids');
        if (storedSaves) setSavedVideoIds(new Set(JSON.parse(storedSaves)));

        const storedDrafts = await AsyncStorage.getItem('cx_drafts');
        if (storedDrafts) setDrafts(JSON.parse(storedDrafts));

        const storedVotes = await AsyncStorage.getItem('cx_voted_entries');
        if (storedVotes) setVotedEntryIds(new Set(JSON.parse(storedVotes)));

        const storedProfile = await AsyncStorage.getItem('cx_user_profile');
        if (storedProfile) setCurrentUser(JSON.parse(storedProfile));
      } catch {
        // Fallback to initial
      }
    })();
  }, []);

  // Sync with Supabase on startup
  const refreshFromSupabase = async () => {
    try {
      const { data, error } = await supabase.from('videos').select('*').limit(20);
      if (!error && data && data.length > 0) {
        const mapped: VideoItem[] = data.map((item: any) => ({
          id: item.id,
          videoUrl: item.video_url || item.url,
          thumbnailUrl: item.thumbnail_url,
          creator: {
            id: item.user_id || 'unknown',
            username: item.username || 'creator',
            displayName: item.display_name || 'Creator',
            avatarUrl: item.avatar_url || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100',
          },
          caption: item.caption || item.description || '',
          hashtags: item.hashtags || ['creatorx'],
          soundTitle: item.sound_title || 'Original Audio',
          likesCount: item.likes_count || 0,
          commentsCount: item.comments_count || 0,
          sharesCount: item.shares_count || 0,
          viewsCount: item.views_count || 1,
          createdAt: item.created_at || 'Just now',
        }));
        setVideos((prev) => [...mapped, ...prev]);
      }
    } catch {
      // Offline or table not populated
    }
  };

  useEffect(() => {
    refreshFromSupabase();
  }, []);

  const toggleLikeVideo = (videoId: string) => {
    setLikedVideoIds((prev) => {
      const next = new Set(prev);
      const isLiked = next.has(videoId);
      if (isLiked) {
        next.delete(videoId);
      } else {
        next.add(videoId);
      }
      AsyncStorage.setItem('cx_liked_ids', JSON.stringify(Array.from(next))).catch(() => {});

      setVideos((vList) =>
        vList.map((v) =>
          v.id === videoId
            ? { ...v, likesCount: isLiked ? Math.max(0, v.likesCount - 1) : v.likesCount + 1, isLiked: !isLiked }
            : v
        )
      );

      return next;
    });
  };

  const toggleSaveVideo = (videoId: string) => {
    setSavedVideoIds((prev) => {
      const next = new Set(prev);
      if (next.has(videoId)) {
        next.delete(videoId);
      } else {
        next.add(videoId);
      }
      AsyncStorage.setItem('cx_saved_ids', JSON.stringify(Array.from(next))).catch(() => {});
      return next;
    });
  };

  const toggleFollowUser = (userId: string) => {
    setFollowingUserIds((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) {
        next.delete(userId);
      } else {
        next.add(userId);
      }
      return next;
    });
  };

  const voteForEntry = (competitionId: string, entryId: string): { success: boolean; message: string } => {
    const voteKey = `${competitionId}:${entryId}`;
    if (votedEntryIds.has(voteKey) || votedEntryIds.has(`comp_${competitionId}`)) {
      return { success: false, message: 'You have already voted in this competition round.' };
    }

    setVotedEntryIds((prev) => {
      const next = new Set(prev);
      next.add(voteKey);
      next.add(`comp_${competitionId}`);
      AsyncStorage.setItem('cx_voted_entries', JSON.stringify(Array.from(next))).catch(() => {});
      return next;
    });

    setCompetitions((prev) =>
      prev.map((comp) => {
        if (comp.id === competitionId) {
          return {
            ...comp,
            totalVotes: comp.totalVotes + 1,
            entries: comp.entries.map((e) =>
              e.id === entryId ? { ...e, votesCount: e.votesCount + 1 } : e
            ),
          };
        }
        return comp;
      })
    );

    return { success: true, message: 'Your vote has been verified and recorded!' };
  };

  const addComment = (videoId: string, text: string) => {
    if (!text.trim()) return;
    const newComment: Comment = {
      id: `comm-${Date.now()}`,
      videoId,
      user: {
        id: currentUser.id,
        username: currentUser.username,
        avatarUrl: currentUser.avatarUrl,
      },
      text: text.trim(),
      likesCount: 0,
      createdAt: 'Just now',
    };

    setCommentsMap((prev) => ({
      ...prev,
      [videoId]: [newComment, ...(prev[videoId] || [])],
    }));

    setVideos((vList) =>
      vList.map((v) => (v.id === videoId ? { ...v, commentsCount: v.commentsCount + 1 } : v))
    );
  };

  const getVideoComments = (videoId: string): Comment[] => {
    return commentsMap[videoId] || [];
  };

  const addNewVideo = (videoData: {
    videoUrl: string;
    caption: string;
    hashtags: string[];
    category?: string;
    arenaCompetitionId?: string;
    arenaCompetitionTitle?: string;
    isPrivate?: boolean;
  }) => {
    const newVideo: VideoItem = {
      id: `vid-${Date.now()}`,
      videoUrl: videoData.videoUrl,
      thumbnailUrl: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=800&q=80',
      creator: {
        id: currentUser.id,
        username: currentUser.username,
        displayName: currentUser.displayName,
        avatarUrl: currentUser.avatarUrl,
        verified: true,
      },
      caption: videoData.caption,
      hashtags: videoData.hashtags,
      category: videoData.category || 'general',
      arenaCompetitionId: videoData.arenaCompetitionId,
      arenaCompetitionTitle: videoData.arenaCompetitionTitle,
      soundTitle: 'Original Audio — ' + currentUser.displayName,
      likesCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      viewsCount: 1,
      createdAt: 'Just now',
    };

    if (videoData.isPrivate) {
      setPrivateVideos((prev) => [newVideo, ...prev]);
    } else {
      setVideos((prev) => [newVideo, ...prev]);

      if (videoData.arenaCompetitionId) {
        setCompetitions((prev) =>
          prev.map((c) => {
            if (c.id === videoData.arenaCompetitionId) {
              const newEntry = {
                id: `entry-${Date.now()}`,
                competitionId: c.id,
                videoId: newVideo.id,
                videoUrl: newVideo.videoUrl,
                thumbnailUrl: newVideo.thumbnailUrl,
                creator: {
                  id: currentUser.id,
                  username: currentUser.username,
                  displayName: currentUser.displayName,
                  avatarUrl: currentUser.avatarUrl,
                },
                caption: newVideo.caption,
                votesCount: 0,
                rank: c.entries.length + 1,
              };
              return {
                ...c,
                totalEntries: c.totalEntries + 1,
                entries: [newEntry, ...c.entries],
              };
            }
            return c;
          })
        );
      }
    }
  };

  const toggleMute = () => {
    setIsMuted((prev) => !prev);
  };

  const updateProfile = (updates: Partial<UserProfile>) => {
    setCurrentUser((prev) => {
      const updated = { ...prev, ...updates };
      AsyncStorage.setItem('cx_user_profile', JSON.stringify(updated)).catch(() => {});
      return updated;
    });
  };

  const sendDirectMessage = (recipientId: string, text: string) => {
    if (!text.trim()) return;
    const newMsg: DirectMessage = {
      id: `dm-${Date.now()}`,
      conversationId: recipientId,
      senderId: currentUser.id,
      senderName: currentUser.displayName,
      senderUsername: currentUser.username,
      senderAvatar: currentUser.avatarUrl,
      text: text.trim(),
      sentAt: 'Just now',
      unread: false,
    };
    setDirectMessages((prev) => [...prev, newMsg]);
  };

  const markNotificationsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
  };

  const saveDraft = (draftData: Omit<VideoDraft, 'id' | 'createdAt'>) => {
    const newDraft: VideoDraft = {
      ...draftData,
      id: `draft-${Date.now()}`,
      createdAt: 'Just now',
    };
    setDrafts((prev) => {
      const next = [newDraft, ...prev];
      AsyncStorage.setItem('cx_drafts', JSON.stringify(next)).catch(() => {});
      return next;
    });
  };

  const deleteDraft = (draftId: string) => {
    setDrafts((prev) => {
      const next = prev.filter((d) => d.id !== draftId);
      AsyncStorage.setItem('cx_drafts', JSON.stringify(next)).catch(() => {});
      return next;
    });
  };

  return (
    <CreatorXContext.Provider
      value={{
        videos,
        privateVideos,
        competitions,
        currentUser,
        likedVideoIds,
        savedVideoIds,
        followingUserIds,
        votedEntryIds,
        isMuted,
        toggleLikeVideo,
        toggleSaveVideo,
        toggleFollowUser,
        voteForEntry,
        addComment,
        getVideoComments,
        addNewVideo,
        toggleMute,
        updateProfile,
        directMessages,
        sendDirectMessage,
        notifications,
        markNotificationsRead,
        drafts,
        saveDraft,
        deleteDraft,
        refreshFromSupabase,
      }}
    >
      {children}
    </CreatorXContext.Provider>
  );
};

export const useCreatorX = () => {
  const context = useContext(CreatorXContext);
  if (!context) {
    throw new Error('useCreatorX must be used within a CreatorXProvider');
  }
  return context;
};
