import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { 
  CreatorVideo, 
  ArenaCompetition, 
  CompetitionEntry, 
  VideoComment, 
  CreatorProfileData, 
  ContentReport,
  UserProfile,
  UserPlan,
  VideoDraft,
  CreatorPrivacySettings,
  CreatorMonetizationData,
  CreatorVerificationData,
  CreatorSound,
  DirectMessageItem,
  VideoCategory
} from '../types';
import { 
  INITIAL_ARENA_COMPETITIONS, 
  INITIAL_CREATOR_VIDEOS, 
  INITIAL_COMPETITION_ENTRIES, 
  INITIAL_VIDEO_COMMENTS, 
  INITIAL_POPULAR_CREATORS
} from '../data/creatorxData';
import { isRemovedMockCompetitionId } from '../data/gwijoCompetition';
import {
  supabase,
  supabaseUrl,
  supabaseAnonKey,
  isSupabaseConfigured,
  supabaseConfigError,
  dbFetchProfileById,
  dbUpsertProfile,
  isBrowserSupabaseReachable,
  getAuthenticatedSupabaseClient,
  getFreshSupabaseAccessToken,
  refreshSupabaseSessionSingleFlight,
  getSupabaseDiagnostics
} from './supabase';
import { readStoredConsentDecision, readStoredPersonalizationDecision } from './adSenseManager';
import { uploadMediaWithProgress } from '../utils/mediaProcessor';
import { captureVideoThumbnailQueued } from '../utils/mediaThumbnail';
import { cacheDeviceMediaItems, loadCachedDeviceMediaItems } from '../utils/deviceMediaCache';
import { fetchMusicCatalogue, recordSoundUsage } from './musicApi';
import { CREATOR_GUIDES } from '../data/guidesData';
import { PRIMARY_PRODUCTION_ORIGIN } from '../data/seoConfig';
import {
  buildProfilePageMeta,
  buildVideoPageMeta,
  filterPublicVideos,
  isGuestOrUnauthenticated,
  isPubliclyAccessibleVideo
} from '../utils/publicContent';

export interface PendingCreateMediaItem {
  id: string;
  file: File;
  url: string;
  type: 'video' | 'image';
  name: string;
  duration?: number;
  thumbnailUrl?: string;
  albumName?: string;
}

export interface RecentAccountHint {
  uid: string;
  name: string;
  username: string;
  email: string;
  avatarUrl?: string;
}

export type CreatorXTab =
  | 'home'
  | 'search'
  | 'community'
  | 'create'
  | 'inbox'
  | 'profile'
  | 'arena'
  | 'campaigns'
  | 'mobile'
  | 'mobile_admin'
  | 'discover'
  | 'about'
  | 'contact'
  | 'privacy'
  | 'terms'
  | 'guidelines'
  | 'copyright'
  | 'reporting'
  | 'cookies'
  | 'guides'
  | 'not_found';

interface CreatorXContextType {
  // Navigation
  currentTab: CreatorXTab;
  setCurrentTab: (tab: CreatorXTab) => void;
  viewingCreatorId: string | null;
  setViewingCreatorId: (id: string | null) => void;
  selectedCompetitionId: string | null;
  setSelectedCompetitionId: (id: string | null) => void;
  selectedGuideSlug: string | null;
  setSelectedGuideSlug: (slug: string | null) => void;
  targetCompetitionForCreate: string | null;
  setTargetCompetitionForCreate: (id: string | null) => void;
  previousTabBeforeCreate: CreatorXTab;
  closeCreateFlow: () => void;
  createInitialStage: 'gallery' | 'camera' | 'live';
  openGoLive: () => void;
  openCreateStudio: (options?: { initialStage?: 'gallery' | 'camera' | 'live' }) => void;
  requestedInboxSection: 'messages' | 'activity' | 'requests' | null;
  setRequestedInboxSection: (section: 'messages' | 'activity' | 'requests' | null) => void;
  requestedProfileModal: 'privacy' | 'earnings' | 'analytics' | null;
  setRequestedProfileModal: (modal: 'privacy' | 'earnings' | 'analytics' | null) => void;
  deviceMediaLibrary: PendingCreateMediaItem[];
  setDeviceMediaLibrary: React.Dispatch<React.SetStateAction<PendingCreateMediaItem[]>>;
  pendingCreateMedia: PendingCreateMediaItem[];
  setPendingCreateMedia: React.Dispatch<React.SetStateAction<PendingCreateMediaItem[]>>;
  createPickerError: string | null;
  setCreatePickerError: React.Dispatch<React.SetStateAction<string | null>>;
  openCreatePicker: (options?: {
    append?: boolean;
    immediatePicker?: boolean;
    acceptMode?: 'all' | 'image' | 'video';
    autoSelect?: boolean;
  }) => void;
  addMediaFilesToCreate: (
    files: FileList | File[],
    options?: { append?: boolean; albumName?: string; autoSelect?: boolean }
  ) => Promise<{ addedItems: PendingCreateMediaItem[]; errors: string[] }>;
  clearPendingCreateMedia: (clearLibrary?: boolean) => void;

  // Feed Filter: 'live' | 'following' | 'for_you' | 'community'
  feedFilter: 'live' | 'following' | 'for_you' | 'community';
  setFeedFilter: (filter: 'live' | 'following' | 'for_you' | 'community') => void;

  // Sounds & Music Discovery
  sounds: CreatorSound[];
  addUploadedSound: (sound: CreatorSound) => void;
  rememberSound: (sound: CreatorSound) => void;
  refreshMusicCatalogue: () => Promise<void>;
  musicProviderNotice: string | null;
  activeSound: CreatorSound | null;
  setActiveSound: (sound: CreatorSound | null) => void;
  savedSoundIds: string[];
  toggleSaveSound: (soundId: string, soundObj?: CreatorSound) => void;
  selectedSoundForCreate: CreatorSound | null;
  setSelectedSoundForCreate: (sound: CreatorSound | null) => void;
  getSoundById: (id: string) => CreatorSound | null;

  // Direct Messages
  directMessages: DirectMessageItem[];
  sendDirectMessage: (recipientId: string, text: string) => void;
  markDirectMessagesRead: (partnerId: string) => void;
  activeDirectChatId: string | null;
  setActiveDirectChatId: (id: string | null) => void;

  // Video Feed & Player
  videos: CreatorVideo[];
  isAppInitializing: boolean;
  finishAppInitializing: () => void;
  feedLoading: boolean;
  feedError: string | null;
  feedHasMore: boolean;
  loadingMoreVideos: boolean;
  refreshFeed: () => Promise<void>;
  loadMoreVideos: () => Promise<void>;
  activeVideoIndex: number;
  setActiveVideoIndex: (index: number) => void;
  isMuted: boolean;
  setIsMuted: React.Dispatch<React.SetStateAction<boolean>>;
  playVideoById: (id: string) => void;
  requestedVideoId: string | null;
  clearRequestedVideo: () => void;

  // Competitions & Entries
  competitions: ArenaCompetition[];
  setCompetitions: React.Dispatch<React.SetStateAction<ArenaCompetition[]>>;
  competitionEntries: CompetitionEntry[];
  setCompetitionEntries: React.Dispatch<React.SetStateAction<CompetitionEntry[]>>;
  participantVotes: Record<string, 'up' | 'down'>;
  competitionVotes: Record<string, string>;
  hasVotedInCompetition: (competitionId: string) => boolean;
  getVotedEntryForCompetition: (competitionId: string) => string | null;
  voteParticipant: (entryId: string, voteType?: 'up' | 'down') => Promise<{ success: boolean; message: string; competitionId?: string; entryId?: string }>;
  createCompetition: (data: {
    title: string;
    subtitle?: string;
    description: string;
    category?: any;
    startDate: string;
    endDate: string;
    rules: string[];
    eligibility: string;
    prizePool?: string;
  }) => { success: boolean; message: string; competition?: ArenaCompetition };
  voteForCompetitionEntry: (entryId: string, competitionId: string) => Promise<{ success: boolean; message: string }>;

  // Interactions
  likeVideo: (videoId: string) => void;
  followCreator: (creatorId: string) => void;
  followedCreatorIds: string[];
  likedVideoIds: string[];
  votedEntryIds: string[];

  // Saved Videos (Bookmarks)
  savedVideoIds: string[];
  toggleSaveVideo: (videoId: string) => void;

  // Private Videos & Drafts
  privateVideos: CreatorVideo[];
  drafts: VideoDraft[];
  saveVideoAsDraft: (draftData: Omit<VideoDraft, 'id' | 'savedAt' | 'creatorId'>) => Promise<{ success: boolean; draftId: string }>;
  saveVideoAsPrivate: (data: {
    videoUrl: string;
    thumbnailUrl?: string;
    mediaType?: 'video' | 'image';
    caption: string;
    hashtags: string[];
    category: any;
    competitionId?: string | null;
    arenaCategory?: any;
    durationSeconds?: number;
    aspectRatio?: '9:16' | '16:9' | '1:1';
    soundId?: string;
    soundTitle?: string;
    soundArtist?: string;
    soundCoverUrl?: string;
    soundAudioUrl?: string;
    soundTrimStart?: number;
    originalAudioVolume?: number;
    musicVolume?: number;
    editorPreset?: string;
    editorBakedAudio?: boolean;
    allowComments?: boolean;
    idempotencyId?: string;
    existingVideoUrl?: string;
    existingThumbnailUrl?: string;
    onUploadProgress?: (pct: number) => void;
    onStatusChange?: (status: string) => void;
  }) => Promise<{
    success: boolean;
    videoId: string;
    uploadedVideoUrl?: string;
    uploadedThumbnailUrl?: string;
    message?: string;
  }>;
  publishDraft: (draftId: string) => Promise<{ success: boolean; videoId?: string; message: string }>;
  deleteDraft: (draftId: string) => void;
  deleteVideo: (videoId: string) => void;
  makePrivateVideoPublic: (videoId: string) => void;
  makePublicVideoPrivate: (videoId: string) => void;
  updateVideoCategory: (videoId: string, category: VideoCategory) => Promise<{ success: boolean; error?: string }>;
  editingDraft: VideoDraft | null;
  setEditingDraft: (draft: VideoDraft | null) => void;

  // Privacy & Settings
  privacySettings: CreatorPrivacySettings;
  updatePrivacySettings: (updates: Partial<CreatorPrivacySettings>) => void;

  // Monetization
  monetizationData: CreatorMonetizationData;
  applyForMonetization: () => Promise<{ success: boolean; message: string }>;
  savePayoutSettings: (method: 'bank_transfer' | 'payfast' | 'paypal', accountIdentifier: string) => Promise<{ success: boolean; message: string }>;
  requestMonetizationPayout: (amount: number, method: 'bank_transfer' | 'payfast' | 'paypal', destination: string) => Promise<{ success: boolean; message: string }>;

  // Engagement & Analytics
  profileVisits: number;
  recordVideoView: (videoId: string) => void;
  recordProfileVisit: (creatorId: string) => void;
  syncServerContent: (action: string, item: any) => Promise<{ success: boolean; error?: string }>;

  // Verification Program
  verificationData: CreatorVerificationData;
  submitVerificationApplication: (data: Partial<CreatorVerificationData> & { documentFile?: File | null }) => Promise<{ success: boolean; message: string }>;
  cancelPaidVerification: () => Promise<{ success: boolean; message: string }>;
  
  // Comments
  comments: Record<string, VideoComment[]>;
  activeCommentsVideoId: string | null;
  setActiveCommentsVideoId: (videoId: string | null) => void;
  addComment: (videoId: string, text: string) => void;
  likeComment: (videoId: string, commentId: string) => void;

  // Sharing & Moderation
  activeShareVideo: CreatorVideo | null;
  setActiveShareVideo: (video: CreatorVideo | null) => void;
  shareVideo: (video: CreatorVideo) => Promise<{ success: boolean; method: string }>;
  incrementShareCount: (videoId: string) => void;
  activeReportTarget: { type: 'video' | 'comment' | 'user'; id: string; title?: string; creatorId?: string; creatorUsername?: string } | null;
  setActiveReportTarget: (target: { type: 'video' | 'comment' | 'user'; id: string; title?: string; creatorId?: string; creatorUsername?: string } | null) => void;
  submitReport: (report: Omit<ContentReport, 'id' | 'reportedAt'>) => void;
  blockUser: (userId: string) => void;
  unblockUser: (userId: string) => void;
  blockedUsers: string[];

  // Creators & Profiles
  creators: CreatorProfileData[];
  getCreatorById: (id: string) => CreatorProfileData | null;
  searchCreatorsRemote: (query: string) => Promise<CreatorProfileData[]>;
  fetchPublicProfile: (handleOrId: string) => Promise<{ creator: CreatorProfileData | null; videos: CreatorVideo[] }>;
  updateCurrentUserProfile: (updates: { displayName?: string; bio?: string; avatar?: string; username?: string }) => void;

  // Video Creation & Upload
  uploadCreatorMedia: (
    mediaUrl: string | Blob,
    filePrefix: string,
    defaultExt: string,
    onProgress?: (pct: number) => void
  ) => Promise<string>;
  publishVideo: (data: {
    videoUrl: string;
    thumbnailUrl?: string;
    mediaType?: 'video' | 'image';
    caption: string;
    hashtags: string[];
    category: any;
    competitionId?: string | null;
    arenaCategory?: any;
    durationSeconds?: number;
    aspectRatio?: '9:16' | '16:9' | '1:1';
    entryTitle?: string;
    soundId?: string;
    soundTitle?: string;
    soundArtist?: string;
    soundCoverUrl?: string;
    soundAudioUrl?: string;
    soundTrimStart?: number;
    originalAudioVolume?: number;
    musicVolume?: number;
    editorPreset?: string;
    editorBakedAudio?: boolean;
    isOriginalAudio?: boolean;
    visibility?: 'public' | 'followers' | 'private';
    allowComments?: boolean;
    idempotencyId?: string;
    existingVideoUrl?: string;
    existingThumbnailUrl?: string;
    onUploadProgress?: (pct: number) => void;
    onStatusChange?: (status: string) => void;
  }) => Promise<{
    success: boolean;
    videoId: string;
    entryId?: string;
    uploadedVideoUrl?: string;
    uploadedThumbnailUrl?: string;
    message: string;
  }>;

  // Auth Integration
  currentUser: UserProfile | null;
  setCurrentUser: (user: UserProfile | null) => void;
  authSessionToken: string | null;
  setAuthSessionToken: (token: string | null) => void;
  recentAccounts: RecentAccountHint[];
  removeRecentAccount: (email: string) => void;
  recentSearches: string[];
  addRecentSearch: (term: string) => void;
  removeRecentSearch: (term: string) => void;
  clearRecentSearches: () => void;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  authModalMode: 'login' | 'signup' | 'forgot' | 'reset';
  setAuthModalMode: (mode: 'login' | 'signup' | 'forgot' | 'reset') => void;
  authModalPrefillEmail: string | null;
  authModalNotice: { type: 'error' | 'success' | 'info'; message: string } | null;
  setAuthModalNotice: (notice: { type: 'error' | 'success' | 'info'; message: string } | null) => void;
  openAuthModal: (
    mode?: 'login' | 'signup' | 'forgot' | 'reset',
    options?: { email?: string; error?: string; success?: string; info?: string }
  ) => void;
  logout: () => void;
}

const CreatorXContext = createContext<CreatorXContextType | undefined>(undefined);

function safeGetStorage<T>(key: string, fallback: T): T {
  try {
    const item = localStorage.getItem(key);
    if (!item) return fallback;
    return JSON.parse(item) as T;
  } catch (e) {
    return fallback;
  }
}

function safeSetStorage(key: string, value: any): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {}
}

function getOrCreateGuestVoterId(): string {
  try {
    const existing = localStorage.getItem('creatorx_guest_voter_id');
    if (existing && existing.length >= 8) return existing;
    const generated = `cx_guest_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem('creatorx_guest_voter_id', generated);
    return generated;
  } catch {
    return 'cx_guest_fallback';
  }
}

function resolveRouteFromPath(pathname: string): {
  tab: CreatorXTab;
  feedFilter: 'live' | 'following' | 'for_you' | 'community';
  competitionId: string | null;
  guideSlug: string | null;
  creatorHandle: string | null;
  videoId: string | null;
  inboxSection: 'messages' | 'activity' | 'requests' | null;
  profileSection: 'privacy' | 'earnings' | 'analytics' | null;
} {
  const baseResult = {
    feedFilter: 'for_you' as const,
    competitionId: null,
    guideSlug: null,
    creatorHandle: null,
    videoId: null,
    inboxSection: null,
    profileSection: null
  };

  const cleanRaw = (pathname || '/').split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
  const lower = cleanRaw.toLowerCase();
  const normalized = lower === '/index.html' ? '/' : lower;

  switch (normalized) {
    case '/':
    case '/home':
    case '/feed':
    case '/for-you':
    case '/foryou':
      return { ...baseResult, tab: 'home', feedFilter: 'for_you' };
    case '/following':
    case '/live':
      return { ...baseResult, tab: 'home', feedFilter: 'for_you' };
    case '/search':
    case '/explore':
      return { ...baseResult, tab: 'search' };
    case '/community':
    case '/discover':
      return { ...baseResult, tab: 'community' };
    case '/arena':
    case '/competitions':
    case '/tournaments':
      return { ...baseResult, tab: 'arena' };
    case '/campaigns':
    case '/brand-campaigns':
      return { ...baseResult, tab: 'campaigns' };
    case '/mobile':
    case '/creator-x-mobile':
      return { ...baseResult, tab: 'mobile' };
    case '/admin/mobile':
    case '/mobile/admin':
      return { ...baseResult, tab: 'mobile_admin' };
    case '/create':
    case '/upload':
    case '/camera':
      return { ...baseResult, tab: 'create' };
    case '/inbox':
    case '/messages':
    case '/chats':
    case '/direct':
    case '/dm':
      return { ...baseResult, tab: 'inbox', inboxSection: 'messages' };
    case '/notifications':
    case '/activity':
      return { ...baseResult, tab: 'inbox', inboxSection: 'activity' };
    case '/profile':
    case '/me':
    case '/login':
    case '/signin':
    case '/signup':
    case '/register':
    case '/forgot-password':
    case '/reset-password':
    case '/payment-success':
    case '/payment-failed':
      return { ...baseResult, tab: 'profile' };
    case '/settings':
    case '/settings/privacy':
    case '/account':
    case '/privacy-settings':
      return { ...baseResult, tab: 'profile', profileSection: 'privacy' };
    case '/wallet':
    case '/earnings':
    case '/monetization':
    case '/rewards':
    case '/payouts':
      return { ...baseResult, tab: 'profile', profileSection: 'earnings' };
    case '/analytics':
    case '/studio':
    case '/creator-studio':
    case '/dashboard':
      return { ...baseResult, tab: 'profile', profileSection: 'analytics' };
    case '/about':
      return { ...baseResult, tab: 'about' };
    case '/contact':
      return { ...baseResult, tab: 'contact' };
    case '/privacy':
      return { ...baseResult, tab: 'privacy' };
    case '/terms':
      return { ...baseResult, tab: 'terms' };
    case '/guidelines':
    case '/community-guidelines':
      return { ...baseResult, tab: 'guidelines' };
    case '/copyright':
      return { ...baseResult, tab: 'copyright' };
    case '/reporting':
    case '/content-removal':
      return { ...baseResult, tab: 'reporting' };
    case '/cookies':
      return { ...baseResult, tab: 'cookies' };
    case '/guides':
      return { ...baseResult, tab: 'guides' };
    case '/auth':
    case '/auth/callback':
    case '/auth/confirm':
    case '/auth/verify':
      return { ...baseResult, tab: 'profile' };
    default: {
      if (normalized.startsWith('/guides/')) {
        const slug = decodeURIComponent(normalized.slice('/guides/'.length));
        const matched = CREATOR_GUIDES.find((g) => g.slug.toLowerCase() === slug);
        if (matched) {
          return { ...baseResult, tab: 'guides', guideSlug: matched.slug };
        }
        return { ...baseResult, tab: 'not_found' };
      }
      if (normalized.startsWith('/arena/')) {
        const slug = decodeURIComponent(cleanRaw.slice('/arena/'.length));
        return { ...baseResult, tab: 'arena', competitionId: slug || null };
      }
      if (normalized.startsWith('/@') && cleanRaw.length > 2) {
        const handle = decodeURIComponent(cleanRaw.slice(2).split('/')[0]).trim();
        if (handle) {
          return { ...baseResult, tab: 'profile', creatorHandle: handle };
        }
      }
      const creatorPrefixes = ['/u/', '/user/', '/creator/', '/creators/', '/profile/'];
      for (const prefix of creatorPrefixes) {
        if (normalized.startsWith(prefix) && cleanRaw.length > prefix.length) {
          const idOrHandle = decodeURIComponent(cleanRaw.slice(prefix.length).split('/')[0]).trim();
          if (idOrHandle) {
            return { ...baseResult, tab: 'profile', creatorHandle: idOrHandle };
          }
        }
      }
      const videoPrefixes = ['/video/', '/watch/', '/v/', '/post/'];
      for (const prefix of videoPrefixes) {
        if (normalized.startsWith(prefix) && cleanRaw.length > prefix.length) {
          const vidId = decodeURIComponent(cleanRaw.slice(prefix.length).split('/')[0]).trim();
          if (vidId) {
            return { ...baseResult, tab: 'home', videoId: vidId };
          }
        }
      }
      return { ...baseResult, tab: 'not_found' };
    }
  }
}

function getAuthCallbackStateFromWindow() {
  if (typeof window === 'undefined') {
    return {
      isCallbackPath: false,
      hasParams: false,
      type: '',
      code: '',
      tokenHash: '',
      accessToken: '',
      refreshToken: '',
      errorMsg: ''
    };
  }
  const pathname = window.location.pathname.replace(/\/+$/, '').toLowerCase() || '/';
  const isCallbackPath = pathname === '/auth/callback' || pathname === '/auth/confirm' || pathname === '/auth/verify';
  const searchParams = new URLSearchParams(window.location.search || '');
  const rawHash = window.location.hash ? window.location.hash.replace(/^#/, '') : '';
  const hashParams = new URLSearchParams(rawHash.includes('=') ? rawHash : '');

  const type = (searchParams.get('type') || hashParams.get('type') || '').toLowerCase();
  const code = searchParams.get('code') || '';
  const tokenHash = searchParams.get('token_hash') || searchParams.get('token') || '';
  const accessToken = hashParams.get('access_token') || searchParams.get('access_token') || '';
  const refreshToken = hashParams.get('refresh_token') || searchParams.get('refresh_token') || '';
  const errorCode = searchParams.get('error_code') || hashParams.get('error_code') || '';
  const rawErrorDesc =
    searchParams.get('error_description') ||
    hashParams.get('error_description') ||
    searchParams.get('error') ||
    hashParams.get('error') ||
    '';
  const errorMsg = rawErrorDesc ? rawErrorDesc.replace(/\+/g, ' ').trim() : errorCode;

  const hasParams = Boolean(
    isCallbackPath ||
      code ||
      tokenHash ||
      accessToken ||
      errorMsg ||
      type === 'recovery' ||
      type === 'signup' ||
      type === 'email' ||
      type === 'magiclink'
  );

  return { isCallbackPath, hasParams, type, code, tokenHash, accessToken, refreshToken, errorMsg };
}

function getPathForState(
  tab: CreatorXTab,
  competitionId: string | null,
  guideSlug: string | null,
  viewingCreatorId: string | null = null,
  requestedVideoId: string | null = null
): string {
  switch (tab) {
    case 'home':
      return requestedVideoId ? `/video/${encodeURIComponent(requestedVideoId)}` : '/';
    case 'search':
      return '/search';
    case 'community':
    case 'discover':
      return '/community';
    case 'arena': {
      if (competitionId && !isRemovedMockCompetitionId(competitionId)) {
        return `/arena/${encodeURIComponent(competitionId)}`;
      }
      return '/arena';
    }
    case 'campaigns':
      return '/campaigns';
    case 'mobile':
      return '/mobile';
    case 'mobile_admin':
      return '/admin/mobile';
    case 'create':
      return '/create';
    case 'inbox':
      return '/inbox';
    case 'profile':
      return viewingCreatorId ? `/@${encodeURIComponent(viewingCreatorId)}` : '/profile';
    case 'about':
      return '/about';
    case 'contact':
      return '/contact';
    case 'privacy':
      return '/privacy';
    case 'terms':
      return '/terms';
    case 'guidelines':
      return '/guidelines';
    case 'copyright':
      return '/copyright';
    case 'reporting':
      return '/reporting';
    case 'cookies':
      return '/cookies';
    case 'guides':
      return guideSlug ? `/guides/${encodeURIComponent(guideSlug)}` : '/guides';
    case 'not_found':
      return typeof window !== 'undefined'
        ? (window.location.pathname.replace(/\/+$/, '') || '/404')
        : '/404';
    default:
      return '/';
  }
}

const ROUTE_SEO_META: Record<string, { title: string; description: string }> = {
  home: {
    title: 'Creator X | Short-Form Video Platform & Live Creator Arena',
    description: 'Watch trending short videos, discover emerging creators, and vote in live Creator X Arena tournaments.'
  },
  search: {
    title: 'Search Creators & Videos | Creator X',
    description: 'Search Creator X for trending videos, rising creators, music sounds, and live Arena competitions.'
  },
  community: {
    title: 'Creator Community | Creator X',
    description: 'Explore comedy, music, dance, and talent creators across the Creator X community.'
  },
  arena: {
    title: 'Arena Competitions & Leaderboards | Creator X',
    description: 'Compete and cast your verified vote in official Creator X Arena competitions.'
  },
  campaigns: {
    title: 'Brand Campaigns | Creator X',
    description: 'Discover brand campaigns, review requirements, apply for slots, and track verified earnings on Creator X.'
  },
  mobile: {
    title: 'Creator X Mobile | Affordable Mobile Data',
    description: 'Purchase affordable South African mobile data bundles for MTN, Vodacom, Cell C, and Telkom directly through Creator X.'
  },
  mobile_admin: {
    title: 'Creator X Mobile Administration | Creator X',
    description: 'Protected administrative ledger and SIMcloud reconciliation for Creator X Mobile.'
  },
  create: {
    title: 'Create Video | Creator X',
    description: 'Record or upload short-form videos and submit entries to live Creator X Arena tournaments.'
  },
  inbox: {
    title: 'Inbox & Direct Messages | Creator X',
    description: 'Connect and collaborate directly with creators on Creator X.'
  },
  profile: {
    title: 'Creator Profile | Creator X',
    description: 'Manage your Creator X profile, published videos, saved clips, drafts, and creator analytics.'
  },
  about: {
    title: 'About Creator X | Short-Form Video & Competition Platform',
    description: 'Learn how Creator X empowers creators to publish short videos, compete in fair Arena tournaments, and grow their audience.'
  },
  contact: {
    title: 'Contact Creator X | Support & Inquiries',
    description: 'Reach the Creator X support, verification, copyright, and privacy team.'
  },
  privacy: {
    title: 'Privacy Policy | Creator X',
    description: 'Read how Creator X collects, protects, and handles personal data, POPIA rights, and advertising cookies.'
  },
  terms: {
    title: 'Terms & Conditions | Creator X',
    description: 'Review Creator X platform terms, content licensing, fair Arena voting rules, and community standards.'
  },
  guidelines: {
    title: 'Community Guidelines | Creator X',
    description: 'Review Creator X community safety standards, originality rules, Arena integrity, and audio attribution policies.'
  },
  copyright: {
    title: 'Copyright & IP Policy | Creator X',
    description: 'Learn how Creator X protects intellectual property, moderates original music uploads, and processes takedown notices.'
  },
  reporting: {
    title: 'Content Reporting & Removal | Creator X',
    description: 'Report inappropriate videos, comments, harassment, vote manipulation, or copyright issues on Creator X.'
  },
  cookies: {
    title: 'Cookie & Advertising Policy | Creator X',
    description: 'Understand essential cookies, Google AdSense advertising cookies, and how to manage personalization preferences on Creator X.'
  },
  guides: {
    title: 'Creator Handbook & Studio Guides | Creator X',
    description: 'Practical guides on mobile 9:16 filming, audio mixing, Arena fair voting, monetization readiness, and POPIA creator safety.'
  },
  not_found: {
    title: 'Page Not Found (404) | Creator X',
    description: 'The requested Creator X page could not be found.'
  }
};

export const CreatorXProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialRoute = typeof window !== 'undefined'
    ? resolveRouteFromPath(window.location.pathname)
    : {
        tab: 'home' as CreatorXTab,
        feedFilter: 'for_you' as const,
        competitionId: null,
        guideSlug: null,
        creatorHandle: null,
        videoId: null,
        inboxSection: null,
        profileSection: null
      };

  // Navigation
  const [currentTab, setCurrentTabInternal] = useState<CreatorXTab>(initialRoute.tab);
  const [previousTabBeforeCreate, setPreviousTabBeforeCreate] = useState<CreatorXTab>(
    initialRoute.tab !== 'create' && initialRoute.tab !== 'not_found' ? initialRoute.tab : 'home'
  );
  const [viewingCreatorId, setViewingCreatorId] = useState<string | null>(initialRoute.creatorHandle);
  const [requestedVideoId, setRequestedVideoId] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      const qVid = new URLSearchParams(window.location.search).get('video');
      if (qVid) return qVid;
    }
    return initialRoute.videoId || null;
  });
  const [selectedCompetitionId, setSelectedCompetitionId] = useState<string | null>(initialRoute.competitionId);
  const [selectedGuideSlug, setSelectedGuideSlug] = useState<string | null>(initialRoute.guideSlug);
  const [requestedInboxSection, setRequestedInboxSection] = useState<'messages' | 'activity' | 'requests' | null>(
    initialRoute.inboxSection
  );
  const [requestedProfileModal, setRequestedProfileModal] = useState<'privacy' | 'earnings' | 'analytics' | null>(
    initialRoute.profileSection
  );
  const [targetCompetitionForCreate, setTargetCompetitionForCreate] = useState<string | null>(null);
  const [createInitialStage, setCreateInitialStage] = useState<'gallery' | 'camera' | 'live'>('gallery');
  const MAX_CREATE_SELECTED_ITEMS = 10;
  const [deviceMediaLibrary, setDeviceMediaLibrary] = useState<PendingCreateMediaItem[]>([]);
  const deviceMediaLibraryRef = useRef<PendingCreateMediaItem[]>([]);
  deviceMediaLibraryRef.current = deviceMediaLibrary;
  const [pendingCreateMedia, setPendingCreateMedia] = useState<PendingCreateMediaItem[]>([]);
  const pendingCreateMediaRef = useRef<PendingCreateMediaItem[]>([]);
  pendingCreateMediaRef.current = pendingCreateMedia;
  const [createPickerError, setCreatePickerError] = useState<string | null>(null);
  const [nativePickerAccept, setNativePickerAccept] = useState<string>('image/*,video/*');
  const nativeCreateInputRef = useRef<HTMLInputElement>(null);
  const nativeCreateAppendRef = useRef(false);
  const nativeCreateAutoSelectRef = useRef(true);

  const readPickedVideoDuration = (url: string): Promise<number> => {
    return new Promise((resolve) => {
      const v = document.createElement('video');
      v.preload = 'metadata';
      const tm = setTimeout(() => {
        v.removeAttribute('src');
        resolve(15);
      }, 2500);
      v.onloadedmetadata = () => {
        clearTimeout(tm);
        const dur = v.duration && isFinite(v.duration) ? Math.max(1, Math.round(v.duration)) : 15;
        v.removeAttribute('src');
        resolve(dur);
      };
      v.onerror = () => {
        clearTimeout(tm);
        resolve(15);
      };
      v.src = url;
    });
  };

  const clearPendingCreateMedia = (clearLibrary = false) => {
    setPendingCreateMedia([]);
    if (clearLibrary) {
      setDeviceMediaLibrary((prev) => {
        prev.forEach((item) => {
          if (item.url.startsWith('blob:')) {
            try {
              URL.revokeObjectURL(item.url);
            } catch {}
          }
        });
        return [];
      });
    }
    setCreatePickerError(null);
  };

  const rememberTabBeforeCreate = () => {
    if (currentTab !== 'create' && currentTab !== 'not_found') {
      setPreviousTabBeforeCreate(currentTab);
    }
  };

  const openCreateStudio = (options?: { initialStage?: 'gallery' | 'camera' | 'live' }) => {
    if (isGuestOrUnauthenticated(currentUser)) {
      pendingReturnActionRef.current = {
        type: 'open_create',
        stage: options?.initialStage || 'gallery'
      };
      openAuthModal('login', {
        info: 'Create an account or sign in to upload and publish videos on Creator X.'
      });
      return;
    }
    rememberTabBeforeCreate();
    setCreatePickerError(null);
    setEditingDraft(null);
    setCreateInitialStage(options?.initialStage || 'gallery');
    setCurrentTabInternal('create');
  };

  const openCreatePicker = (options?: {
    append?: boolean;
    immediatePicker?: boolean;
    acceptMode?: 'all' | 'image' | 'video';
    autoSelect?: boolean;
  }) => {
    if (isGuestOrUnauthenticated(currentUser)) {
      pendingReturnActionRef.current = {
        type: 'open_create',
        stage: 'gallery'
      };
      openAuthModal('login', {
        info: 'Create an account or sign in to upload media and publish posts on Creator X.'
      });
      return;
    }
    // Default navigation behavior (BottomNav +, Profile, Search, SoundDetail):
    // ALWAYS open the dedicated Create gallery screen directly without an intermediate screen.
    if (!options?.immediatePicker) {
      openCreateStudio({ initialStage: 'gallery' });
      return;
    }

    const nextAccept =
      options.acceptMode === 'image'
        ? 'image/*'
        : options.acceptMode === 'video'
        ? 'video/*'
        : 'image/*,video/*';
    setNativePickerAccept(nextAccept);
    nativeCreateAppendRef.current = Boolean(options?.append);
    nativeCreateAutoSelectRef.current = options?.autoSelect !== false;
    setCreatePickerError(null);

    const input = nativeCreateInputRef.current;
    if (input) {
      input.accept = nextAccept;
      input.setAttribute('accept', nextAccept);
      input.multiple = true;
      input.setAttribute('multiple', '');
      input.value = '';
      input.click();
    } else {
      openCreateStudio({ initialStage: 'gallery' });
    }
  };

  const addMediaFilesToCreate = async (
    files: FileList | File[],
    options?: { append?: boolean; albumName?: string; autoSelect?: boolean }
  ): Promise<{ addedItems: PendingCreateMediaItem[]; errors: string[] }> => {
    const fileArray = Array.from(files || []);
    if (fileArray.length === 0) {
      return { addedItems: [], errors: [] };
    }

    const ALLOWED_VIDEO_MIMES = new Set([
      'video/mp4',
      'video/webm',
      'video/quicktime',
      'video/x-m4v',
      'video/3gpp',
      'video/x-matroska'
    ]);
    const ALLOWED_IMAGE_MIMES = new Set([
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/webp',
      'image/gif',
      'image/avif',
      'image/heic',
      'image/heif'
    ]);
    const MAX_VIDEO_BYTES = 250 * 1024 * 1024;
    const MAX_IMAGE_BYTES = 25 * 1024 * 1024;

    const pickedItems: PendingCreateMediaItem[] = [];
    const errors: string[] = [];

    for (const file of fileArray) {
      const mime = (file.type || '').toLowerCase();
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      const isVideo =
        mime.startsWith('video/') ||
        ALLOWED_VIDEO_MIMES.has(mime) ||
        ['mp4', 'webm', 'mov', 'm4v', '3gp', 'mkv'].includes(ext);
      const isImage =
        mime.startsWith('image/') ||
        ALLOWED_IMAGE_MIMES.has(mime) ||
        ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif', 'heic', 'heif'].includes(ext);

      if (!isVideo && !isImage) {
        errors.push(`Unsupported format (${file.name}). Select a video or photo.`);
        continue;
      }
      if (isVideo && file.size > MAX_VIDEO_BYTES) {
        errors.push(`${file.name} exceeds the 250 MB video limit.`);
        continue;
      }
      if (isImage && file.size > MAX_IMAGE_BYTES) {
        errors.push(`${file.name} exceeds the 25 MB image limit.`);
        continue;
      }

      const url = URL.createObjectURL(file);
      pickedItems.push({
        id: `media-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        url,
        type: isVideo ? 'video' : 'image',
        name: file.name,
        duration: isVideo ? undefined : undefined,
        thumbnailUrl: isVideo ? undefined : url,
        albumName: options?.albumName || 'Recent Media'
      });
    }

    setCreatePickerError(errors.length > 0 ? errors[0] : null);

    if (pickedItems.length > 0) {
      // Resolve deduplication synchronously OUTSIDE setState updater so React StrictMode
      // never double-revokes blob URLs or leaves resolvedItems stale.
      const prevLib = deviceMediaLibraryRef.current;
      const bySig = new Map<string, PendingCreateMediaItem>();
      prevLib.forEach((m) => {
        if (m.file && m.file.size > 0) {
          bySig.set(`${m.name}:${m.file.size}:${m.file.lastModified || 0}`, m);
        }
      });

      const fresh: PendingCreateMediaItem[] = [];
      const seenFreshSigs = new Set<string>();
      const resolvedItems: PendingCreateMediaItem[] = pickedItems.map((item) => {
        const sig =
          item.file.size > 0
            ? `${item.name}:${item.file.size}:${item.file.lastModified || 0}`
            : item.id;
        const existing = bySig.get(sig);
        if (existing && existing.url) {
          if (item.url.startsWith('blob:') && item.url !== existing.url) {
            try {
              URL.revokeObjectURL(item.url);
            } catch {}
          }
          return existing;
        }
        if (!seenFreshSigs.has(sig)) {
          seenFreshSigs.add(sig);
          fresh.push(item);
        }
        return item;
      });

      if (fresh.length > 0) {
        const nextLib = [...fresh, ...prevLib].slice(0, 60);
        deviceMediaLibraryRef.current = nextLib;
        setDeviceMediaLibrary(nextLib);
      }

      const cacheScopeUid =
        currentUser?.uid && !currentUser.uid.startsWith('guest_') ? currentUser.uid : 'guest_local';

      let limitNotice: string | null = null;
      if (options?.autoSelect !== false) {
        const prevSelected = pendingCreateMediaRef.current;
        let combined: PendingCreateMediaItem[];
        if (options?.append && prevSelected.length > 0) {
          const seenIds = new Set(prevSelected.map((p) => p.id));
          const uniqueNew = resolvedItems.filter((item) => !seenIds.has(item.id));
          combined = [...prevSelected, ...uniqueNew];
        } else {
          const seenIds = new Set<string>();
          combined = resolvedItems.filter((item) => {
            if (seenIds.has(item.id)) return false;
            seenIds.add(item.id);
            return true;
          });
        }
        if (combined.length > MAX_CREATE_SELECTED_ITEMS) {
          limitNotice = `You can select up to ${MAX_CREATE_SELECTED_ITEMS} photos & videos per post. The first ${MAX_CREATE_SELECTED_ITEMS} items were kept.`;
          combined = combined.slice(0, MAX_CREATE_SELECTED_ITEMS);
        }
        pendingCreateMediaRef.current = combined;
        setPendingCreateMedia(combined);
      }

      if (limitNotice) {
        setCreatePickerError(limitNotice);
      } else if (errors.length === 0) {
        setCreatePickerError(null);
      }

      rememberTabBeforeCreate();
      setEditingDraft(null);
      setCreateInitialStage('gallery');
      setCurrentTabInternal('create');

      // Enrich video duration & thumbnail with concurrency-limited queue so Android decoders never starve
      const videoItems = resolvedItems.filter((item) => item.type === 'video');
      if (videoItems.length > 0) {
        Promise.all(
          videoItems.map(async (vItem) => {
            const duration = vItem.duration ?? (await readPickedVideoDuration(vItem.url));
            let thumbnailUrl = vItem.thumbnailUrl;
            if (!thumbnailUrl) {
              try {
                thumbnailUrl = await captureVideoThumbnailQueued(vItem.url);
              } catch {
                thumbnailUrl = undefined;
              }
            }
            return { id: vItem.id, duration, thumbnailUrl };
          })
        )
          .then((metaList) => {
            const metaById = new Map(metaList.map((m) => [m.id, m]));
            const patchList = (list: PendingCreateMediaItem[]) =>
              list.map((entry) => {
                const patch = metaById.get(entry.id);
                if (!patch) return entry;
                return {
                  ...entry,
                  duration: patch.duration ?? entry.duration,
                  thumbnailUrl: patch.thumbnailUrl ?? entry.thumbnailUrl
                };
              });
            setDeviceMediaLibrary((prev) => {
              const patched = patchList(prev);
              deviceMediaLibraryRef.current = patched;
              return patched;
            });
            setPendingCreateMedia((prev) => {
              const patched = patchList(prev);
              pendingCreateMediaRef.current = patched;
              return patched;
            });
            const enrichedForCache = resolvedItems.map((entry) => {
              const patch = metaById.get(entry.id);
              return patch
                ? {
                    ...entry,
                    duration: patch.duration ?? entry.duration,
                    thumbnailUrl: patch.thumbnailUrl ?? entry.thumbnailUrl
                  }
                : entry;
            });
            cacheDeviceMediaItems(cacheScopeUid, enrichedForCache).catch(() => {});
          })
          .catch(() => {
            cacheDeviceMediaItems(cacheScopeUid, resolvedItems).catch(() => {});
          });
      } else {
        cacheDeviceMediaItems(cacheScopeUid, resolvedItems).catch(() => {});
      }
    } else if (errors.length > 0 && currentTab !== 'create') {
      rememberTabBeforeCreate();
      setCreateInitialStage('gallery');
      setCurrentTabInternal('create');
    }

    return { addedItems: pickedItems, errors };
  };

  const handleNativeCreateFilesPicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    // Copy live FileList BEFORE resetting input.value (resetting clears e.target.files in Chrome/Android)
    const pickedFiles = e.target.files ? Array.from(e.target.files) : [];
    const isAppend = nativeCreateAppendRef.current;
    const shouldAutoSelect = nativeCreateAutoSelectRef.current;
    nativeCreateAppendRef.current = false;
    nativeCreateAutoSelectRef.current = true;
    e.target.value = '';
    if (nativeCreateInputRef.current) {
      nativeCreateInputRef.current.value = '';
    }
    if (pickedFiles.length === 0) {
      return;
    }

    await addMediaFilesToCreate(pickedFiles, {
      append: isAppend,
      albumName: 'Recent Media',
      autoSelect: shouldAutoSelect
    });
  };

  // Feed Filter: 'live' | 'following' | 'for_you' | 'community'
  const [feedFilter, setFeedFilter] = useState<'live' | 'following' | 'for_you' | 'community'>(
    initialRoute.feedFilter || 'for_you'
  );

  // Sounds & Music Discovery State (zero mock/scraped tracks)
  const [sounds, setSounds] = useState<CreatorSound[]>(() => {
    const cached = safeGetStorage<CreatorSound[]>("creatorx_cached_sounds", []);
    const map = new Map<string, CreatorSound>();
    for (const s of cached) {
      if (
        s?.id &&
        !s.id.startsWith('itunes_') &&
        !s.id.startsWith('sound-star-') &&
        !s.id.startsWith('sound-dance-') &&
        !s.id.startsWith('sound-fail-') &&
        (s.sourceType as string) !== 'licensed_provider' &&
        s.audioUrl &&
        !s.audioUrl.includes('itunes.apple.com') &&
        !s.audioUrl.includes('mzstatic.com')
      ) {
        map.set(s.id, s);
      }
    }
    return Array.from(map.values());
  });
  const [musicProviderNotice, setMusicProviderNotice] = useState<string | null>(null);
  const [activeSound, setActiveSound] = useState<CreatorSound | null>(null);
  const [savedSoundIds, setSavedSoundIds] = useState<string[]>(() => {
    const saved = safeGetStorage<string[]>("creatorx_saved_sound_ids", []);
    return saved.filter((id) => !id.startsWith('sound-star-') && !id.startsWith('itunes_'));
  });
  const [selectedSoundForCreate, setSelectedSoundForCreate] = useState<CreatorSound | null>(null);

  const rememberSound = (sound: CreatorSound) => {
    if (!sound?.id) return;
    setSounds(prev => {
      const updated = [sound, ...prev.filter(s => s.id !== sound.id)];
      safeSetStorage("creatorx_cached_sounds", updated.slice(0, 120));
      return updated;
    });
  };

  const addUploadedSound = (sound: CreatorSound) => {
    setSounds(prev => {
      const updated = [sound, ...prev.filter(s => s.id !== sound.id)];
      safeSetStorage("creatorx_cached_sounds", updated.slice(0, 120));
      return updated;
    });
  };

  const refreshMusicCatalogue = async () => {
    try {
      const data = await fetchMusicCatalogue({ tab: 'all' });
      const approvedTracks = data.tracks || [];
      setSounds(approvedTracks);
      safeSetStorage("creatorx_cached_sounds", approvedTracks.slice(0, 120));
      setMusicProviderNotice(null);
    } catch {
      // keep existing sounds on offline hiccup
    }
  };

  // Direct Messages State
  const [directMessages, setDirectMessages] = useState<DirectMessageItem[]>(() => {
    return safeGetStorage<DirectMessageItem[]>("creatorx_direct_messages", []);
  });

  // Direct Messages
  const [activeDirectChatId, setActiveDirectChatId] = useState<string | null>(null);
  
  // Moderation, Blocking & Sharing State
  const [blockedUsers, setBlockedUsers] = useState<string[]>(() => {
    return safeGetStorage<string[]>("creatorx_blocked_users", []);
  });
  const [activeShareVideo, setActiveShareVideo] = useState<CreatorVideo | null>(null);
  const [activeReportTarget, setActiveReportTarget] = useState<{ type: 'video' | 'comment' | 'user'; id: string; title?: string; creatorId?: string; creatorUsername?: string } | null>(null);

  const SAMPLE_VIDEO_IDS = new Set([
    'vid-sample-fail-1',
    'vid-sample-fail-2',
    'vid-sample-star-1',
    'vid-sample-star-2',
    'vid-sample-dance-1'
  ]);
  const SAMPLE_ENTRY_IDS = new Set([
    'entry-fail-1',
    'entry-fail-2',
    'entry-fail-3',
    'entry-star-1',
    'entry-star-2'
  ]);
  const SAMPLE_CREATOR_IDS = new Set([
    'user-sipho-comedy',
    'user-maya-vocals',
    'user-zane-motion',
    'user-brent-fails',
    'user-tumi-keys'
  ]);

  // Video feed state (real user & Supabase content only, purge legacy mock items)
  const [videos, setVideos] = useState<CreatorVideo[]>(() => {
    const saved = safeGetStorage<CreatorVideo[]>("creatorx_videos", []);
    if (Array.isArray(saved) && saved.length > 0) {
      return saved.filter(v => v?.id && !v.isSample && !SAMPLE_VIDEO_IDS.has(v.id));
    }
    return INITIAL_CREATOR_VIDEOS;
  });

  const [activeVideoIndex, setActiveVideoIndex] = useState<number>(0);
  const [feedHasMore, setFeedHasMore] = useState<boolean>(false);
  const [loadingMoreVideos, setLoadingMoreVideos] = useState<boolean>(false);
  const serverVideoOffsetRef = useRef<number>(0);
  const loadingMoreRef = useRef<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(() => {
    const prefs = safeGetStorage<CreatorPrivacySettings | null>("creatorx_privacy_settings", null);
    return prefs?.startMuted !== undefined ? prefs.startMuted : true;
  });

  // Competitions & entries — strictly purge removed mock/sample competitions from storage
  const [competitions, setCompetitions] = useState<ArenaCompetition[]>(() => {
    const saved = safeGetStorage<ArenaCompetition[]>("creatorx_competitions", INITIAL_ARENA_COMPETITIONS);
    if (!Array.isArray(saved) || saved.length === 0) {
      return INITIAL_ARENA_COMPETITIONS;
    }
    const cleaned = saved.filter(
      (c) =>
        c?.id &&
        !c.isSample &&
        !isRemovedMockCompetitionId(c.id) &&
        !isRemovedMockCompetitionId(c.slug) &&
        c.id !== 'arena-street-beats-2026'
    );
    if (cleaned.length !== saved.length) {
      safeSetStorage("creatorx_competitions", cleaned);
    }
    return cleaned;
  });

  // Sync live Arena competitions from authoritative backend endpoint when available
  useEffect(() => {
    let active = true;
    fetch('/api/arena/competitions')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data || !Array.isArray(data.competitions)) return;
        const genuine = data.competitions.filter(
          (c: ArenaCompetition) =>
            c?.id &&
            !c.isSample &&
            !isRemovedMockCompetitionId(c.id) &&
            !isRemovedMockCompetitionId(c.slug)
        );
        setCompetitions(genuine);
        safeSetStorage("creatorx_competitions", genuine);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const [competitionVotes, setCompetitionVotes] = useState<Record<string, string>>(() => {
    return safeGetStorage<Record<string, string>>("creatorx_competition_votes", {});
  });

  const [participantVotes, setParticipantVotes] = useState<Record<string, 'up' | 'down'>>(() => {
    return safeGetStorage<Record<string, 'up' | 'down'>>("creatorx_participant_votes", {});
  });

  const [competitionEntries, setCompetitionEntries] = useState<CompetitionEntry[]>(() => {
    const saved = safeGetStorage<CompetitionEntry[]>("creatorx_competition_entries", []);
    const initialCompVotes = safeGetStorage<Record<string, string>>("creatorx_competition_votes", {});

    const cleanedSaved = Array.isArray(saved)
      ? saved.filter(
          (e) =>
            e?.id &&
            !SAMPLE_ENTRY_IDS.has(e.id) &&
            !SAMPLE_VIDEO_IDS.has(e.videoId) &&
            !isRemovedMockCompetitionId(e.competitionId)
        )
      : [];

    const entriesToUse = cleanedSaved.length > 0 ? cleanedSaved : INITIAL_COMPETITION_ENTRIES;

    return entriesToUse.map((e) => {
      const votedEntryId = initialCompVotes[e.competitionId];
      const isVotedForThis = votedEntryId === e.id;
      const count = e.upvotesCount ?? e.votesCount ?? 0;

      return {
        ...e,
        upvotesCount: count,
        votesCount: count,
        userVote: isVotedForThis ? ('up' as const) : null,
        hasVoted: isVotedForThis
      };
    });
  });

  // Social interactions: likes, follows, votes
  const [likedVideoIds, setLikedVideoIds] = useState<string[]>(() => {
    return safeGetStorage<string[]>("creatorx_liked_video_ids", []);
  });

  const [followedCreatorIds, setFollowedCreatorIds] = useState<string[]>(() => {
    return safeGetStorage<string[]>("creatorx_followed_creator_ids", []);
  });

  const [votedEntryIds, setVotedEntryIds] = useState<string[]>(() => {
    return safeGetStorage<string[]>("creatorx_voted_entry_ids", []);
  });

  // Comments (purge legacy static sample comments if cached)
  const [comments, setComments] = useState<Record<string, VideoComment[]>>(() => {
    const saved = safeGetStorage<Record<string, VideoComment[]>>("creatorx_comments", INITIAL_VIDEO_COMMENTS);
    const cleaned: Record<string, VideoComment[]> = {};
    const legacyIds = new Set(['comm-1', 'comm-2', 'comm-3', 'comm-4']);
    for (const [vid, list] of Object.entries(saved || {})) {
      if (!Array.isArray(list)) continue;
      const filtered = list.filter(c => c?.id && !legacyIds.has(c.id));
      if (filtered.length > 0) cleaned[vid] = filtered;
    }
    return cleaned;
  });
  const [activeCommentsVideoId, setActiveCommentsVideoId] = useState<string | null>(null);

  // Saved videos (Bookmarks)
  const [savedVideoIds, setSavedVideoIds] = useState<string[]>(() => {
    return safeGetStorage<string[]>("creatorx_saved_video_ids", []);
  });

  // Private videos & Drafts (strictly scoped by authenticated user ID; empty when signed out)
  const [privateVideos, setPrivateVideos] = useState<CreatorVideo[]>(() => {
    const savedUser = safeGetStorage<UserProfile | null>("creatorx_current_user", null);
    if (!savedUser || savedUser.uid === "user-creator-me") return [];
    const scoped = safeGetStorage<CreatorVideo[]>(`creatorx_private_videos_${savedUser.uid}`, []);
    if (scoped.length > 0) return scoped;
    const legacy = safeGetStorage<CreatorVideo[]>("creatorx_private_videos", []);
    return legacy.filter(v => v.creatorId === savedUser.uid);
  });

  // Drafts
  const [drafts, setDrafts] = useState<VideoDraft[]>(() => {
    const savedUser = safeGetStorage<UserProfile | null>("creatorx_current_user", null);
    if (!savedUser || savedUser.uid === "user-creator-me") return [];
    const scoped = safeGetStorage<VideoDraft[]>(`creatorx_drafts_${savedUser.uid}`, []);
    if (scoped.length > 0) return scoped;
    const legacy = safeGetStorage<VideoDraft[]>("creatorx_drafts", []);
    return legacy.filter(d => d.creatorId === savedUser.uid);
  });
  const [editingDraft, setEditingDraft] = useState<VideoDraft | null>(null);

  // Privacy Settings
  const [privacySettings, setPrivacySettings] = useState<CreatorPrivacySettings>(() => {
    return safeGetStorage<CreatorPrivacySettings>("creatorx_privacy_settings", {
      isPrivateAccount: false,
      commentPermissions: 'everyone',
      videoVisibility: 'everyone',
      likedVideosPrivacy: 'public',
      savedVideosPrivacy: 'private',
      allowDuetOrRemix: true,
      allowStitchOrReaction: true,
      allowStickerReuse: true,
      directMessagePermissions: 'followers',
      mentionPermissions: 'everyone',
      displayProfileOnShare: true,
      allowVideoDownloads: true,
      followingListPrivacy: 'everyone',
      profileViewHistory: true,
      postViewHistory: true,
      notificationsEnabled: true,
      notifications: {
        arena: true,
        likes: true,
        comments: true,
        followers: true,
        dms: true,
        live: true
      },
      screenTimeLimitMinutes: 0,
      sleepReminderEnabled: false,
      sleepReminderTime: '22:30',
      breakReminderMinutes: 0,
      familyPairingMode: 'off',
      familyRestrictedMode: false,
      livePermissions: 'everyone',
      liveCommentFilter: true,
      liveGiftsEnabled: true,
      preferredCategories: ['comedy', 'music', 'dance', 'talent'],
      filteredKeywords: [],
      commentSpamFilter: true,
      readReceiptsEnabled: true,
      messageRequestFilter: true,
      suggestContactsToMessage: true,
      matureContentFilter: true,
      personalizedAds:
        readStoredConsentDecision() === 'granted' && readStoredPersonalizationDecision() === true,
      autoScrollFeed: false,
      autoCaptions: true,
      loopVideos: true,
      startMuted: true,
      displayTheme: 'light',
      highContrastText: false,
      appLanguage: 'English (South Africa)',
      autoTranslateCaptions: false,
      reduceMotion: false,
      alwaysShowCaptions: false,
      allowContactDiscovery: true,
      contactSyncingEnabled: false,
      locationAccess: 'off',
      offlineWifiOnly: true,
      dataSaverMode: false,
      chatWallpaper: 'white',
      liteMode: false,
      twoFactorEnabled: false
    });
  });

  // Monetization Data (Zero fake initial earnings)
  const DEFAULT_MONETIZATION_STATE: CreatorMonetizationData = {
    status: 'not_eligible',
    eligibilityFollowersRequired: 1000,
    eligibilityVideosRequired: 3,
    isEligible: false,
    verifiedEarnings: 0,
    currency: 'ZAR',
    earningsHistory: [],
    payoutMethod: undefined
  };

  const [monetizationData, setMonetizationData] = useState<CreatorMonetizationData>(() => {
    const stored = safeGetStorage<CreatorMonetizationData | null>("creatorx_monetization_data", null);
    if (stored) {
      return stored;
    }
    return DEFAULT_MONETIZATION_STATE;
  });

  // Creator Verification Data
  const [verificationData, setVerificationData] = useState<CreatorVerificationData>(() => {
    return safeGetStorage<CreatorVerificationData>("creatorx_verification_data", {
      status: 'not_applied'
    });
  });

  const [profileVisits, setProfileVisits] = useState<number>(0);

  // Creators directory (real creators from Supabase profiles & activity only)
  const [creators, setCreators] = useState<CreatorProfileData[]>(() => {
    const saved = safeGetStorage<CreatorProfileData[]>("creatorx_creators", INITIAL_POPULAR_CREATORS);
    return Array.isArray(saved)
      ? saved.filter(c => c?.id && !SAMPLE_CREATOR_IDS.has(c.id))
      : [];
  });

  // Auth User — null when unauthenticated so visitors see the Creator X welcome / Sign Up / Log In screen on Profile
  const [currentUser, setCurrentUserState] = useState<UserProfile | null>(() => {
    const saved = safeGetStorage<UserProfile | null>("creatorx_current_user", null);
    if (saved && saved.uid !== "user-creator-me") return saved;
    return null;
  });

  const getRecentSearchesStorageKey = (uid?: string | null) =>
    uid && !uid.startsWith('guest_') ? `creatorx_recent_searches_${uid}` : 'creatorx_recent_searches_guest';

  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    const savedUser = safeGetStorage<UserProfile | null>("creatorx_current_user", null);
    const saved = safeGetStorage<string[]>(getRecentSearchesStorageKey(savedUser?.uid), []);
    return Array.isArray(saved) ? saved.filter((s) => typeof s === 'string' && s.trim().length > 0) : [];
  });

  const addRecentSearch = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    setRecentSearches((prev) => {
      const filtered = prev.filter((item) => item.toLowerCase() !== clean.toLowerCase());
      const next = [clean, ...filtered].slice(0, 20);
      safeSetStorage(getRecentSearchesStorageKey(currentUser?.uid), next);
      if (currentUser?.uid && !currentUser.uid.startsWith('guest_')) {
        try {
          supabase.auth.updateUser({ data: { recent_searches: next } }).catch(() => {});
        } catch {}
      }
      return next;
    });
  };

  const removeRecentSearch = (term: string) => {
    setRecentSearches((prev) => {
      const next = prev.filter((item) => item !== term);
      safeSetStorage(getRecentSearchesStorageKey(currentUser?.uid), next);
      if (currentUser?.uid && !currentUser.uid.startsWith('guest_')) {
        try {
          supabase.auth.updateUser({ data: { recent_searches: next } }).catch(() => {});
        } catch {}
      }
      return next;
    });
  };

  const clearRecentSearches = () => {
    setRecentSearches([]);
    try {
      localStorage.removeItem(getRecentSearchesStorageKey(currentUser?.uid));
    } catch {}
    if (currentUser?.uid && !currentUser.uid.startsWith('guest_')) {
      try {
        supabase.auth.updateUser({ data: { recent_searches: [] } }).catch(() => {});
      } catch {}
    }
  };

  const [recentAccounts, setRecentAccounts] = useState<RecentAccountHint[]>(() => {
    return safeGetStorage<RecentAccountHint[]>("creatorx_recent_accounts", []);
  });

  const removeRecentAccount = (email: string) => {
    const normalized = email.trim().toLowerCase();
    setRecentAccounts(prev => {
      const next = prev.filter(a => a.email.toLowerCase() !== normalized);
      safeSetStorage("creatorx_recent_accounts", next);
      return next;
    });
  };

  const setCurrentUser = (user: UserProfile | null) => {
    setCurrentUserState(user);
    if (user) {
      safeSetStorage("creatorx_current_user", user);
      const userSearches = safeGetStorage<string[]>(getRecentSearchesStorageKey(user.uid), []);
      setRecentSearches(Array.isArray(userSearches) ? userSearches.filter((s) => typeof s === 'string' && s.trim().length > 0) : []);
      if (user.email && !user.uid.startsWith('guest_')) {
        const hint: RecentAccountHint = {
          uid: user.uid,
          name: user.name || 'Creator',
          username: user.username || 'creator',
          email: user.email,
          avatarUrl: user.avatarUrl
        };
        setRecentAccounts(prev => {
          const filtered = prev.filter(a => a.email.toLowerCase() !== hint.email.toLowerCase() && a.uid !== hint.uid);
          const next = [hint, ...filtered].slice(0, 5);
          safeSetStorage("creatorx_recent_accounts", next);
          return next;
        });
      }
    } else {
      try {
        localStorage.removeItem("creatorx_current_user");
      } catch {}
      const guestSearches = safeGetStorage<string[]>(getRecentSearchesStorageKey(null), []);
      setRecentSearches(Array.isArray(guestSearches) ? guestSearches.filter((s) => typeof s === 'string' && s.trim().length > 0) : []);
    }
  };

  const [authSessionToken, setAuthSessionToken] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'signup' | 'forgot' | 'reset'>('login');
  const [authModalPrefillEmail, setAuthModalPrefillEmail] = useState<string | null>(null);
  const [authModalNotice, setAuthModalNotice] = useState<{ type: 'error' | 'success' | 'info'; message: string } | null>(null);
  const pendingReturnActionRef = useRef<{ type: 'open_create'; stage: 'gallery' | 'camera' | 'live' } | null>(null);
  const [isAppInitializing, setIsAppInitializing] = useState<boolean>(true);
  const [feedLoading, setFeedLoading] = useState<boolean>(false);
  const [feedError, setFeedError] = useState<string | null>(null);
  const authCallbackSettledRef = useRef<boolean>(!getAuthCallbackStateFromWindow().hasParams);
  const [authCallbackSettled, setAuthCallbackSettled] = useState<boolean>(
    () => !getAuthCallbackStateFromWindow().hasParams
  );

  const finishAppInitializing = () => setIsAppInitializing(false);

  const openAuthModal = (
    mode: 'login' | 'signup' | 'forgot' | 'reset' = 'login',
    options?: { email?: string; error?: string; success?: string; info?: string }
  ) => {
    setAuthModalMode(mode);
    setAuthModalPrefillEmail(options?.email !== undefined ? options.email : null);
    if (options?.error) {
      setAuthModalNotice({ type: 'error', message: options.error });
    } else if (options?.success) {
      setAuthModalNotice({ type: 'success', message: options.success });
    } else if (options?.info) {
      setAuthModalNotice({ type: 'info', message: options.info });
    } else {
      setAuthModalNotice(null);
    }
    setAuthModalOpen(true);
  };

  useEffect(() => {
    if (!isGuestOrUnauthenticated(currentUser) && pendingReturnActionRef.current) {
      const pending = pendingReturnActionRef.current;
      pendingReturnActionRef.current = null;
      if (pending.type === 'open_create') {
        rememberTabBeforeCreate();
        setCreatePickerError(null);
        setEditingDraft(null);
        setCreateInitialStage(pending.stage);
        setCurrentTabInternal('create');
      }
    } else if (!authModalOpen && isGuestOrUnauthenticated(currentUser)) {
      pendingReturnActionRef.current = null;
    }
  }, [currentUser, authModalOpen]);

  // Sync Supabase user session, process auth confirmation/recovery callbacks, and load profiles row
  useEffect(() => {
    let active = true;

    const syncSupabaseUser = async (u: any) => {
      if (!u) return;
      const dbProfile = await dbFetchProfileById(u.id).catch(() => null);
      const updated: UserProfile = {
        uid: u.id,
        name: dbProfile?.name || u.user_metadata?.name || u.email?.split('@')[0] || "Creator",
        email: dbProfile?.email || u.email || "",
        username: dbProfile?.username || u.user_metadata?.username || u.email?.split('@')[0] || "creator",
        phone: dbProfile?.phone || u.phone || "",
        avatarUrl: dbProfile ? (dbProfile.avatarUrl || '') : (u.user_metadata?.avatar_url || ''),
        bio: dbProfile?.bio || u.user_metadata?.bio || "Creating on Creator X.",
        plan: dbProfile?.plan || UserPlan.FREE,
        balance: dbProfile?.balance ?? 0,
        referralCode: dbProfile?.referralCode || `CX-${u.id.substring(0, 6).toUpperCase()}`,
        agentStatus: dbProfile?.agentStatus ?? false,
        createdAt: dbProfile?.createdAt || u.created_at || new Date().toISOString(),
        allow_contact_discovery: dbProfile?.allow_contact_discovery,
        is_discoverable: dbProfile?.is_discoverable,
        who_can_message: dbProfile?.who_can_message,
        who_can_view_posts: dbProfile?.who_can_view_posts,
        contact_syncing_enabled: dbProfile?.contact_syncing_enabled
      };
      if (!active) return;
      setCurrentUser(updated);
      if (!dbProfile && isSupabaseConfigured) {
        dbUpsertProfile(updated).catch(() => false);
      }

      const localSearches = safeGetStorage<string[]>(getRecentSearchesStorageKey(u.id), []);
      const remoteSearches = Array.isArray(u.user_metadata?.recent_searches)
        ? (u.user_metadata.recent_searches as unknown[]).filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        : [];
      const seen = new Set<string>();
      const mergedSearches: string[] = [];
      for (const term of [...localSearches, ...remoteSearches]) {
        const clean = term.trim();
        const key = clean.toLowerCase();
        if (clean && !seen.has(key)) {
          seen.add(key);
          mergedSearches.push(clean);
        }
      }
      const cappedSearches = mergedSearches.slice(0, 20);
      safeSetStorage(getRecentSearchesStorageKey(u.id), cappedSearches);
      setRecentSearches(cappedSearches);

      if (dbProfile) {
        setPrivacySettings(prev => ({
          ...prev,
          isPrivateAccount: dbProfile.is_discoverable === false,
          directMessagePermissions: dbProfile.who_can_message === 'none' ? 'off' : dbProfile.who_can_message === 'friends' ? 'followers' : (dbProfile.who_can_message || prev.directMessagePermissions),
          allowContactDiscovery: dbProfile.allow_contact_discovery ?? prev.allowContactDiscovery,
          contactSyncingEnabled: dbProfile.contact_syncing_enabled ?? prev.contactSyncingEnabled
        }));
      }
    };

    const cleanCallbackUrl = (targetTab: CreatorXTab = 'profile') => {
      if (typeof window === 'undefined') return;
      try {
        const cleanPath = getPathForState(targetTab, null, null);
        window.history.replaceState({ tab: targetTab, competitionId: null, guideSlug: null }, '', cleanPath);
      } catch {}
    };

    const processInitialAuthAndCallback = async () => {
      const cb = getAuthCallbackStateFromWindow();
      const entryPath =
        typeof window !== 'undefined' ? window.location.pathname.replace(/\/+$/, '') || '/' : '/';
      try {
        if (cb.errorMsg) {
          const isExpired = cb.errorMsg.toLowerCase().includes('expired') || cb.errorMsg.toLowerCase().includes('invalid');
          const friendlyError = isExpired
            ? 'This email verification or reset link has expired or was already used. Please sign in or request a new link.'
            : cb.errorMsg;
          setCurrentTabInternal('profile');
          cleanCallbackUrl('profile');
          openAuthModal(cb.type === 'recovery' ? 'forgot' : 'login', { error: friendlyError });
          return;
        }

        if (cb.type === 'recovery') {
          setAuthModalMode('reset');
          setAuthModalOpen(true);
        }

        if (!isSupabaseConfigured) {
          if (cb.hasParams) {
            setCurrentTabInternal('profile');
            cleanCallbackUrl('profile');
          }
          return;
        }

        const { data: initialData, error: initialErr } = await supabase.auth.getSession();
        let activeSession = initialData?.session || null;
        if (
          activeSession &&
          (!activeSession.access_token ||
            (typeof activeSession.expires_at === 'number' &&
              activeSession.expires_at * 1000 <= Date.now() + 60_000))
        ) {
          const refreshedToken = await refreshSupabaseSessionSingleFlight();
          if (refreshedToken) {
            const { data: afterRefresh } = await supabase.auth.getSession().catch(() => ({
              data: { session: null }
            }));
            if (afterRefresh?.session) {
              activeSession = afterRefresh.session;
            }
          }
        }

        if (!activeSession && cb.accessToken && cb.refreshToken) {
          const { data: setData, error: setErr } = await supabase.auth.setSession({
            access_token: cb.accessToken,
            refresh_token: cb.refreshToken
          });
          if (setErr) {
            setCurrentTabInternal('profile');
            cleanCallbackUrl('profile');
            openAuthModal(cb.type === 'recovery' ? 'forgot' : 'login', {
              error: setErr.message || 'Verification link expired or could not be verified. Please sign in.'
            });
            return;
          }
          activeSession = setData?.session || null;
        } else if (!activeSession && cb.code) {
          const { data: exData, error: exErr } = await supabase.auth.exchangeCodeForSession(cb.code);
          if (exErr) {
            setCurrentTabInternal('profile');
            cleanCallbackUrl('profile');
            const exLower = String(exErr.message || '').toLowerCase();
            if (cb.type !== 'recovery' && (exLower.includes('code verifier') || exLower.includes('both auth code'))) {
              openAuthModal('login', {
                success: 'Email verified! Please sign in with your email and password to continue.'
              });
            } else {
              openAuthModal(cb.type === 'recovery' ? 'forgot' : 'login', {
                error: exErr.message || 'Verification link expired or could not be verified. Please sign in.'
              });
            }
            return;
          }
          activeSession = exData?.session || null;
        } else if (!activeSession && cb.tokenHash) {
          const validOtpTypes = new Set(['signup', 'email', 'recovery', 'magiclink', 'invite', 'email_change']);
          const otpType = validOtpTypes.has(cb.type) ? cb.type : 'email';
          const { data: otpData, error: otpErr } = await supabase.auth.verifyOtp({
            token_hash: cb.tokenHash,
            type: otpType as any
          });
          if (otpErr) {
            setCurrentTabInternal('profile');
            cleanCallbackUrl('profile');
            openAuthModal(cb.type === 'recovery' ? 'forgot' : 'login', {
              error: otpErr.message || 'Verification link expired or could not be verified. Please sign in.'
            });
            return;
          }
          activeSession = otpData?.session || null;
        }

        if (activeSession?.access_token && active) {
          setAuthSessionToken(activeSession.access_token);
        }
        if (activeSession?.user && active) {
          await syncSupabaseUser(activeSession.user);
          if (cb.type === 'recovery') {
            setCurrentTabInternal('profile');
            cleanCallbackUrl('profile');
            openAuthModal('reset');
          } else if (cb.hasParams) {
            setCurrentTabInternal('profile');
            cleanCallbackUrl('profile');
            setAuthModalOpen(false);
            setAuthModalNotice(null);
          }
        } else if (cb.hasParams && active) {
          setCurrentTabInternal('profile');
          cleanCallbackUrl('profile');
          if (initialErr?.message) {
            openAuthModal('login', { error: initialErr.message });
          } else {
            openAuthModal('login', {
              success: 'Email verified! Please sign in with your email and password to continue.'
            });
          }
        } else if (active && !cb.hasParams) {
          if (entryPath === '/login' || entryPath === '/signin') {
            setCurrentTabInternal('profile');
            cleanCallbackUrl('profile');
            openAuthModal('login');
          } else if (entryPath === '/signup' || entryPath === '/register') {
            setCurrentTabInternal('profile');
            cleanCallbackUrl('profile');
            openAuthModal('signup');
          } else if (entryPath === '/forgot-password' || entryPath === '/reset-password') {
            setCurrentTabInternal('profile');
            cleanCallbackUrl('profile');
            openAuthModal('forgot');
          }
        }
      } catch {
        if (cb.hasParams) {
          setCurrentTabInternal('profile');
          cleanCallbackUrl('profile');
        }
      } finally {
        authCallbackSettledRef.current = true;
        if (active) setAuthCallbackSettled(true);
      }
    };

    processInitialAuthAndCallback();

    if (!isSupabaseConfigured) {
      return () => {
        active = false;
      };
    }

    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      if (session?.access_token) {
        setAuthSessionToken(session.access_token);
      }
      if (event === 'PASSWORD_RECOVERY') {
        setAuthModalMode('reset');
        setAuthModalOpen(true);
      }
      if (event === 'SIGNED_OUT') {
        setCurrentUser(null);
        setAuthSessionToken(null);
        clearPendingCreateMedia(true);
        setMonetizationData(DEFAULT_MONETIZATION_STATE);
        setVerificationData({ status: 'not_applied' });
        setProfileVisits(0);
        setDirectMessages([]);
        try {
          localStorage.removeItem('creatorx_monetization_data');
          localStorage.removeItem('creatorx_verification_data');
          localStorage.removeItem('creatorx_direct_messages');
        } catch {}
      } else if (session?.user) {
        syncSupabaseUser(session.user);
      }
    });

    return () => {
      active = false;
      authListener?.subscription?.unsubscribe();
    };
  }, []);

  const fetchCreatorContentFromServer = async (tokenOverride?: string | null, uidOverride?: string | null) => {
    const headers: Record<string, string> = {};
    const token = tokenOverride ?? authSessionToken;
    const resolvedUid = uidOverride ?? currentUser?.uid ?? null;
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    const res = await fetch('/api/creator/content', {
      method: 'GET',
      credentials: 'same-origin',
      headers
    });
    if (!res.ok) {
      throw new Error('Failed to load creator content');
    }
    const data = await res.json();
    if (!data?.success) return;

    if (Array.isArray(data.videos)) {
      const serverVideos = (data.videos as CreatorVideo[]).filter(v => v?.id && !v.isSample && !SAMPLE_VIDEO_IDS.has(v.id));
      serverVideoOffsetRef.current =
        typeof data.nextOffset === 'number' ? data.nextOffset : serverVideos.length;
      setFeedHasMore(Boolean(data.hasMore));
      setVideos(prev => {
        const cleanPrev = prev.filter(v => v?.id && !v.isSample && !SAMPLE_VIDEO_IDS.has(v.id));
        const serverMap = new Map<string, CreatorVideo>(serverVideos.map(v => [v.id, v]));
        const localUnsynced = cleanPrev.filter(v => !serverMap.has(v.id));
        return [...serverVideos, ...localUnsynced];
      });
    }
    if (Array.isArray(data.privateVideos)) {
      setPrivateVideos(prev => {
        if (!resolvedUid) return [];
        const existingIds = new Set(prev.map(v => v.id));
        const serverNew = data.privateVideos.filter((v: CreatorVideo) => v?.id && !existingIds.has(v.id));
        return [...serverNew, ...prev];
      });
    }
    if (Array.isArray(data.drafts)) {
      setDrafts(prev => {
        if (!resolvedUid) return [];
        const existingIds = new Set(prev.map(d => d.id));
        const serverNew = data.drafts.filter((d: VideoDraft) => d?.id && !existingIds.has(d.id));
        return [...serverNew, ...prev];
      });
    }
    if (Array.isArray(data.entries)) {
      const serverEntries = (data.entries as CompetitionEntry[]).filter(
        e => e?.id && !SAMPLE_ENTRY_IDS.has(e.id) && !SAMPLE_VIDEO_IDS.has(e.videoId)
      );
      setCompetitionEntries(prev => {
        const cleanPrev = prev.filter(e => e?.id && !SAMPLE_ENTRY_IDS.has(e.id) && !SAMPLE_VIDEO_IDS.has(e.videoId));
        const serverMap = new Map<string, CompetitionEntry>(serverEntries.map(e => [e.id, e]));
        const localOnly = cleanPrev.filter(e => !serverMap.has(e.id));
        return [...serverEntries, ...localOnly];
      });
    }
    if (Array.isArray(data.creators)) {
      const serverCreators = (data.creators as CreatorProfileData[]).filter(
        c => c?.id && !SAMPLE_CREATOR_IDS.has(c.id)
      );
      setCreators(serverCreators);
      safeSetStorage("creatorx_creators", serverCreators);
    }
    if (Array.isArray(data.followedCreatorIds) && token) {
      setFollowedCreatorIds(data.followedCreatorIds);
    }
    if (Array.isArray(data.directMessages) && token) {
      setDirectMessages(prev => {
        const map = new Map<string, DirectMessageItem>();
        for (const m of data.directMessages) {
          if (m?.id) map.set(m.id, m);
        }
        for (const m of prev) {
          if (m?.id && !map.has(m.id)) map.set(m.id, m);
        }
        const merged = Array.from(map.values());
        safeSetStorage("creatorx_direct_messages", merged);
        return merged;
      });
    }
    if (typeof data.profileVisits === 'number') {
      setProfileVisits(data.profileVisits);
    }
  };

  const loadMoreVideos = async () => {
    if (loadingMoreRef.current || !feedHasMore) return;
    loadingMoreRef.current = true;
    setLoadingMoreVideos(true);
    try {
      const headers: Record<string, string> = {};
      if (authSessionToken) {
        headers['Authorization'] = `Bearer ${authSessionToken}`;
      }
      const offset = Math.max(0, serverVideoOffsetRef.current);
      const res = await fetch(`/api/creator/content?videoOffset=${offset}&videoLimit=24`, {
        method: 'GET',
        credentials: 'same-origin',
        headers
      });
      if (!res.ok) return;
      const data = await res.json().catch(() => null);
      if (!data?.success || !Array.isArray(data.videos)) return;

      const nextPageVideos = (data.videos as CreatorVideo[]).filter(
        (v) => v?.id && !v.isSample && !SAMPLE_VIDEO_IDS.has(v.id)
      );
      serverVideoOffsetRef.current =
        typeof data.nextOffset === 'number'
          ? data.nextOffset
          : offset + nextPageVideos.length;
      setFeedHasMore(Boolean(data.hasMore));

      if (nextPageVideos.length > 0) {
        setVideos((prev) => {
          const existingIds = new Set(prev.map((v) => v.id));
          const uniqueAdditions = nextPageVideos.filter((v) => !existingIds.has(v.id));
          if (uniqueAdditions.length === 0) return prev;
          return [...prev, ...uniqueAdditions];
        });
      }
    } catch {
      // Fail gracefully without interrupting active feed playback
    } finally {
      loadingMoreRef.current = false;
      setLoadingMoreVideos(false);
    }
  };

  const refreshFeed = async () => {
    setFeedLoading(true);
    setFeedError(null);
    try {
      await Promise.all([
        fetchCreatorContentFromServer(),
        fetchMusicCatalogue({ tab: 'all' }).then(data => {
          const tracks = data.tracks || [];
          setSounds(tracks);
          safeSetStorage("creatorx_cached_sounds", tracks.slice(0, 120));
        })
      ]);
    } catch {
      setFeedError('Unable to refresh feed right now. Please try again.');
    } finally {
      setFeedLoading(false);
    }
  };

  // Hydrate server-backed session, Supabase browser session, music catalogue, and persisted creator content across page refreshes
  useEffect(() => {
    let active = true;
    const initTimeout = setTimeout(() => {
      if (active) setIsAppInitializing(false);
    }, 4500);

    const bootstrap = async () => {
      try {
        const sbAccessTokenInitial = await getFreshSupabaseAccessToken(null, { skewMs: 60_000 });
        const sbSessionRes = isSupabaseConfigured ? await supabase.auth.getSession().catch(() => null) : null;
        let sbSession = sbSessionRes?.data?.session || null;
        let sbAccessToken: string | null = sbAccessTokenInitial || sbSession?.access_token || null;
        let resolvedToken: string | null = sbAccessToken;
        let hydratedUid: string | null = sbSession?.user?.id || null;

        const fetchServerSession = async (bearerToken: string | null) => {
          const sessionHeaders: Record<string, string> = {};
          if (bearerToken) {
            sessionHeaders['Authorization'] = `Bearer ${bearerToken}`;
          }
          return fetch('/api/auth/session', {
            method: 'GET',
            credentials: 'same-origin',
            headers: sessionHeaders
          }).catch(() => null);
        };

        let sessionRes = await fetchServerSession(sbAccessToken);

        if (sessionRes && sessionRes.status === 401 && isSupabaseConfigured && sbSession) {
          const refreshedOn401 = await refreshSupabaseSessionSingleFlight();
          if (refreshedOn401) {
            const { data: afterRefresh } = await supabase.auth.getSession().catch(() => ({
              data: { session: null }
            }));
            sbSession = afterRefresh?.session || sbSession;
            sbAccessToken = refreshedOn401;
            resolvedToken = sbAccessToken;
            hydratedUid = sbSession?.user?.id || hydratedUid;
            sessionRes = await fetchServerSession(sbAccessToken);
          }
        }

        if (sessionRes && sessionRes.ok) {
          const data = await sessionRes.json().catch(() => null);
          if (active && data?.authenticated && data?.user) {
            setCurrentUser(data.user);
            hydratedUid = data.user.uid || hydratedUid;
            if (data.sessionToken) {
              resolvedToken = data.sessionToken;
              setAuthSessionToken(data.sessionToken);
            } else if (sbAccessToken) {
              setAuthSessionToken(sbAccessToken);
            }
          }
        } else if (active && sbAccessToken) {
          setAuthSessionToken(sbAccessToken);
        } else if (
          active &&
          sessionRes &&
          sessionRes.status === 401 &&
          !getAuthCallbackStateFromWindow().hasParams
        ) {
          const latestToken = await getFreshSupabaseAccessToken(null, { skewMs: 0 });
          if (!latestToken) {
            setCurrentUser(null);
            setAuthSessionToken(null);
          } else {
            setAuthSessionToken(latestToken);
          }
        }

        await Promise.allSettled([
          fetchMusicCatalogue({ tab: 'all' }).then(data => {
            if (!active) return;
            const tracks = data.tracks || [];
            setSounds(tracks);
            safeSetStorage("creatorx_cached_sounds", tracks.slice(0, 120));
          }),
          fetchCreatorContentFromServer(resolvedToken, hydratedUid)
        ]);
      } finally {
        if (active) {
          clearTimeout(initTimeout);
          setIsAppInitializing(false);
        }
      }
    };

    bootstrap();

    return () => {
      active = false;
      clearTimeout(initTimeout);
    };
  }, []);

  // Re-scope private videos, drafts, monetization, and verification cleanly whenever authenticated user changes
  useEffect(() => {
    if (!currentUser?.uid) {
      setPrivateVideos([]);
      setDrafts([]);
      setEditingDraft(null);
      setProfileVisits(0);
      loadCachedDeviceMediaItems('guest_local')
        .then((cachedItems) => {
          if (cachedItems.length === 0) return;
          setDeviceMediaLibrary((prev) => {
            const existingIds = new Set(prev.map((p) => p.id));
            const extra = cachedItems.filter((c) => !existingIds.has(c.id));
            return [...prev, ...extra].slice(0, 60);
          });
        })
        .catch(() => {});
      return;
    }

    const uid = currentUser.uid;
    const scopedPriv = safeGetStorage<CreatorVideo[]>(`creatorx_private_videos_${uid}`, []);
    const legacyPriv = safeGetStorage<CreatorVideo[]>("creatorx_private_videos", []).filter(v => v.creatorId === uid);
    const mergedPriv = scopedPriv.length > 0 ? scopedPriv : legacyPriv;
    setPrivateVideos(mergedPriv);

    const scopedDrafts = safeGetStorage<VideoDraft[]>(`creatorx_drafts_${uid}`, []);
    const legacyDrafts = safeGetStorage<VideoDraft[]>("creatorx_drafts", []).filter(d => d.creatorId === uid);
    const mergedDrafts = scopedDrafts.length > 0 ? scopedDrafts : legacyDrafts;
    setDrafts(mergedDrafts);

    fetchCreatorContentFromServer(authSessionToken).catch(() => {});

    const cacheScopeUid = uid && !uid.startsWith('guest_') ? uid : 'guest_local';
    loadCachedDeviceMediaItems(cacheScopeUid)
      .then((cachedItems) => {
        if (cachedItems.length === 0) return;
        setDeviceMediaLibrary((prev) => {
          const existingIds = new Set(prev.map((p) => p.id));
          const extra = cachedItems.filter((c) => !existingIds.has(c.id));
          return [...prev, ...extra].slice(0, 60);
        });
      })
      .catch(() => {});

    if (!uid.startsWith('guest_')) {
      (async () => {
        try {
          const headers: Record<string, string> = {};
          const token =
            authSessionToken ||
            (await supabase.auth.getSession().catch(() => null))?.data?.session?.access_token ||
            null;
          if (token) headers['Authorization'] = `Bearer ${token}`;

          const [monRes, verRes] = await Promise.all([
            fetch('/api/creator/monetization', { method: 'GET', credentials: 'same-origin', headers }).catch(() => null),
            fetch('/api/creator/verification', { method: 'GET', credentials: 'same-origin', headers }).catch(() => null)
          ]);

          if (monRes && monRes.ok) {
            const mData = await monRes.json().catch(() => null);
            if (mData?.success && mData.monetization) {
              setMonetizationData(mData.monetization);
              safeSetStorage("creatorx_monetization_data", mData.monetization);
            }
          }
          if (verRes && verRes.ok) {
            const vData = await verRes.json().catch(() => null);
            if (vData?.success && vData.verification) {
              setVerificationData(vData.verification);
              safeSetStorage("creatorx_verification_data", vData.verification);
            }
          }
        } catch {}
      })();
    }
  }, [currentUser?.uid, authSessionToken]);

  // Save changes to localStorage for offline robustness
  useEffect(() => {
    safeSetStorage("creatorx_videos", videos);
  }, [videos]);

  useEffect(() => {
    safeSetStorage("creatorx_competitions", competitions);
  }, [competitions]);

  useEffect(() => {
    safeSetStorage("creatorx_competition_entries", competitionEntries);
  }, [competitionEntries]);

  useEffect(() => {
    safeSetStorage("creatorx_competition_votes", competitionVotes);
  }, [competitionVotes]);

  // Sync browser URL path, popstate navigation, and per-route document metadata
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!authCallbackSettledRef.current && getAuthCallbackStateFromWindow().hasParams) {
      return;
    }
    const targetPath = getPathForState(
      currentTab,
      selectedCompetitionId,
      selectedGuideSlug,
      viewingCreatorId,
      requestedVideoId
    );
    const currentPath = window.location.pathname.replace(/\/+$/, '') || '/';
    if (currentPath !== targetPath) {
      const searchSuffix = targetPath === '/' && window.location.search ? window.location.search : '';
      window.history.pushState(
        {
          tab: currentTab,
          competitionId: selectedCompetitionId,
          guideSlug: selectedGuideSlug,
          viewingCreatorId,
          requestedVideoId
        },
        '',
        `${targetPath}${searchSuffix}`
      );
      window.dispatchEvent(new Event('creatorx:route-synced'));
    }

    const currentOrigin =
      typeof window !== 'undefined' && window.location.origin
        ? window.location.origin
        : PRIMARY_PRODUCTION_ORIGIN;

    const publicFeedVideos = filterPublicVideos(videos, blockedUsers, currentUser, followedCreatorIds);
    const matchedDeepLinkVideo =
      currentTab === 'home' && requestedVideoId
        ? publicFeedVideos.find((v) => v.id === requestedVideoId) || null
        : null;

    let meta = ROUTE_SEO_META[currentTab] || ROUTE_SEO_META.home;
    let isMissingRequestedVideo = false;
    if (currentTab === 'home' && requestedVideoId) {
      if (matchedDeepLinkVideo && isPubliclyAccessibleVideo(matchedDeepLinkVideo)) {
        meta = buildVideoPageMeta(matchedDeepLinkVideo, currentOrigin);
      } else if (!feedLoading) {
        isMissingRequestedVideo = true;
        meta = {
          title: 'Video Not Found | Creator X',
          description: 'This video could not be found. It may have been removed or set to private.'
        };
      }
    } else if (currentTab === 'arena' && selectedCompetitionId) {
      const activeComp = competitions.find(
        (c) => c.id === selectedCompetitionId || c.slug === selectedCompetitionId
      );
      if (activeComp) {
        meta = {
          title: `${activeComp.title} | Creator X Arena`,
          description: activeComp.description
        };
      }
    } else if (currentTab === 'guides' && selectedGuideSlug) {
      const matchedGuide = CREATOR_GUIDES.find((g) => g.slug === selectedGuideSlug);
      if (matchedGuide) {
        meta = {
          title: `${matchedGuide.title} | Creator X Handbook`,
          description: matchedGuide.description
        };
      }
    } else if (currentTab === 'profile' && viewingCreatorId) {
      const cleanHandle = viewingCreatorId.replace(/^@+/, '');
      const matchedCreator = creators.find(
        (c) =>
          c.id === viewingCreatorId ||
          c.username.toLowerCase() === cleanHandle.toLowerCase()
      );
      meta = buildProfilePageMeta(matchedCreator || cleanHandle, currentOrigin);
    }

    const fullUrl = `${currentOrigin}${targetPath}`;
    document.title = meta.title;

    const setMetaTag = (selector: string, content: string) => {
      const el = document.querySelector(selector);
      if (el) el.setAttribute('content', content);
    };

    setMetaTag('meta[name="description"]', meta.description);
    setMetaTag('meta[property="og:title"]', meta.title);
    setMetaTag('meta[property="og:description"]', meta.description);
    setMetaTag('meta[property="og:url"]', fullUrl);
    if (matchedDeepLinkVideo?.thumbnailUrl) {
      setMetaTag('meta[property="og:image"]', matchedDeepLinkVideo.thumbnailUrl);
      setMetaTag('meta[name="twitter:image"]', matchedDeepLinkVideo.thumbnailUrl);
    }
    setMetaTag('meta[name="twitter:title"]', meta.title);
    setMetaTag('meta[name="twitter:description"]', meta.description);

    let robotsMeta = document.querySelector('meta[name="robots"]');
    if (!robotsMeta) {
      robotsMeta = document.createElement('meta');
      robotsMeta.setAttribute('name', 'robots');
      document.head.appendChild(robotsMeta);
    }
    const isNoIndexRoute =
      isMissingRequestedVideo ||
      (currentTab === 'home' && Boolean(requestedVideoId) && !matchedDeepLinkVideo) ||
      currentTab === 'not_found' ||
      currentTab === 'inbox' ||
      currentTab === 'create' ||
      currentTab === 'mobile_admin' ||
      currentTab === 'search' ||
      currentTab === 'mobile' ||
      currentTab === 'campaigns' ||
      (currentTab === 'profile' && !viewingCreatorId);
    robotsMeta.setAttribute('content', isNoIndexRoute ? 'noindex, nofollow' : 'index, follow');

    const canonicalEl = document.querySelector('link[rel="canonical"]');
    if (canonicalEl) {
      canonicalEl.setAttribute('href', fullUrl);
    }
  }, [
    currentTab,
    selectedCompetitionId,
    selectedGuideSlug,
    viewingCreatorId,
    requestedVideoId,
    videos,
    creators,
    blockedUsers,
    followedCreatorIds,
    currentUser,
    feedLoading,
    authCallbackSettled
  ]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      const resolved = resolveRouteFromPath(window.location.pathname);
      const qVid = new URLSearchParams(window.location.search).get('video');
      setCurrentTabInternal(resolved.tab);
      if (resolved.tab === 'home') {
        setFeedFilter(resolved.feedFilter);
      }
      setSelectedCompetitionId(resolved.competitionId);
      setSelectedGuideSlug(resolved.guideSlug);
      setViewingCreatorId(resolved.tab === 'profile' ? resolved.creatorHandle : null);
      setRequestedVideoId(resolved.tab === 'home' ? (resolved.videoId || qVid || null) : null);
      setRequestedInboxSection(resolved.inboxSection);
      setRequestedProfileModal(resolved.profileSection);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Align activeVideoIndex with incoming ?video= shared link or /video/:id deep-link
  const deepLinkAppliedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!requestedVideoId) {
      deepLinkAppliedRef.current = null;
      return;
    }
    if (deepLinkAppliedRef.current === requestedVideoId) return;
    const visibleVideos = filterPublicVideos(videos, blockedUsers, currentUser, followedCreatorIds);
    const foundIdx = visibleVideos.findIndex((v) => v.id === requestedVideoId);
    if (foundIdx !== -1) {
      deepLinkAppliedRef.current = requestedVideoId;
      setFeedFilter('for_you');
      setActiveVideoIndex(foundIdx);
      setCurrentTabInternal('home');
    }
  }, [requestedVideoId, videos, blockedUsers, currentUser, followedCreatorIds]);

  // Fetch persistent competition votes & entry counts from backend
  useEffect(() => {
    let active = true;
    const loadArenaState = async () => {
      try {
        const headers: Record<string, string> = {
          'x-guest-id': getOrCreateGuestVoterId()
        };
        if (authSessionToken) {
          headers['Authorization'] = `Bearer ${authSessionToken}`;
        } else {
          const { data: sessionData } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
          if (sessionData?.session?.access_token) {
            headers['Authorization'] = `Bearer ${sessionData.session.access_token}`;
          }
        }

        const votesRes = await fetch('/api/arena/votes', { headers });
        const votesData = await votesRes.json();
        if (active && votesData.success && votesData.votes && typeof votesData.votes === 'object') {
          setCompetitionVotes(prev => {
            const merged = { ...prev, ...votesData.votes };
            safeSetStorage("creatorx_competition_votes", merged);
            return merged;
          });
        }
      } catch {}

      try {
        const countsRes = await fetch("/api/arena/entry-counts");
        const countsData = await countsRes.json();
        if (active && countsData.success && countsData.counts && typeof countsData.counts === 'object') {
          setCompetitionEntries(prev => prev.map(e => {
            const count = countsData.counts[e.id];
            if (typeof count === 'number') {
              return {
                ...e,
                votesCount: count,
                upvotesCount: count
              };
            }
            return e;
          }));
        }
      } catch {}
    };

    loadArenaState();
    return () => {
      active = false;
    };
  }, [currentUser?.uid]);

  useEffect(() => {
    safeSetStorage("creatorx_liked_video_ids", likedVideoIds);
  }, [likedVideoIds]);

  useEffect(() => {
    safeSetStorage("creatorx_followed_creator_ids", followedCreatorIds);
  }, [followedCreatorIds]);

  useEffect(() => {
    safeSetStorage("creatorx_voted_entry_ids", votedEntryIds);
  }, [votedEntryIds]);

  useEffect(() => {
    safeSetStorage("creatorx_comments", comments);
  }, [comments]);

  useEffect(() => {
    safeSetStorage("creatorx_blocked_users", blockedUsers);
  }, [blockedUsers]);

  useEffect(() => {
    safeSetStorage("creatorx_saved_video_ids", savedVideoIds);
  }, [savedVideoIds]);

  useEffect(() => {
    if (!currentUser?.uid) return;
    safeSetStorage(`creatorx_private_videos_${currentUser.uid}`, privateVideos);
  }, [privateVideos, currentUser?.uid]);

  useEffect(() => {
    if (!currentUser?.uid) return;
    safeSetStorage(`creatorx_drafts_${currentUser.uid}`, drafts);
  }, [drafts, currentUser?.uid]);

  useEffect(() => {
    safeSetStorage("creatorx_privacy_settings", privacySettings);
  }, [privacySettings]);

  useEffect(() => {
    safeSetStorage("creatorx_monetization_data", monetizationData);
  }, [monetizationData]);

  // Toggle Save/Bookmark video (requires authenticated account)
  const toggleSaveVideo = (videoId: string) => {
    if (isGuestOrUnauthenticated(currentUser)) {
      openAuthModal('login', {
        info: 'Create an account or sign in to save videos to your profile.'
      });
      return;
    }
    setSavedVideoIds(prev => {
      const exists = prev.includes(videoId);
      return exists ? prev.filter(id => id !== videoId) : [videoId, ...prev];
    });
  };

  const CREATOR_VIDEOS_BUCKET = 'creator-videos';

  const ensureCreatorVideosBucketServerSide = async (token?: string | null): Promise<{ ok: boolean; error?: string }> => {
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const res = await fetch('/api/creator/content', {
        method: 'POST',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify({ action: 'ensure_storage_bucket', item: { bucket: CREATOR_VIDEOS_BUCKET } })
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        return { ok: true };
      }
      return {
        ok: false,
        error: data?.error || `Storage bucket "${CREATOR_VIDEOS_BUCKET}" could not be created automatically (HTTP ${res.status}).`
      };
    } catch (err: any) {
      return {
        ok: false,
        error: err?.message || `Could not reach server to initialize "${CREATOR_VIDEOS_BUCKET}" bucket.`
      };
    }
  };

  // Upload local blob/data/File media strictly to Supabase Storage `creator-videos` (with local Express fallback ONLY when running offline on localhost dev)
  const uploadCreatorMedia = async (
    mediaUrl: string | Blob,
    filePrefix: string,
    defaultExt: string,
    onProgress?: (pct: number) => void
  ): Promise<string> => {
    if (typeof mediaUrl === 'string' && !mediaUrl.startsWith('blob:') && !mediaUrl.startsWith('data:')) {
      onProgress?.(100);
      return mediaUrl;
    }

    if (!currentUser || currentUser.uid.startsWith('guest_')) {
      throw new Error('Please sign in to upload media files to Creator X.');
    }

    const fallbackMime =
      defaultExt === 'pdf'
        ? 'application/pdf'
        : defaultExt === 'webp'
        ? 'image/webp'
        : defaultExt === 'png'
        ? 'image/png'
        : defaultExt === 'jpg' || defaultExt === 'jpeg'
        ? 'image/jpeg'
        : defaultExt === 'webm'
        ? 'video/webm'
        : defaultExt === 'mp3'
        ? 'audio/mpeg'
        : 'video/mp4';

    const blob = typeof mediaUrl === 'string' ? await (await fetch(mediaUrl)).blob() : mediaUrl;
    if (!blob || blob.size === 0) {
      throw new Error('Selected media file is empty or unreadable.');
    }
    const mime = (blob.type || fallbackMime).split(';')[0].trim().toLowerCase();
    const ext = mime.includes('png')
      ? 'png'
      : mime.includes('jpeg') || mime.includes('jpg')
      ? 'jpg'
      : mime.includes('webp')
      ? 'webp'
      : mime.includes('gif')
      ? 'gif'
      : mime.includes('webm')
      ? 'webm'
      : mime.includes('quicktime')
      ? 'mov'
      : mime.includes('mp4')
      ? 'mp4'
      : defaultExt;

    const isLocalHost =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

    if (!isSupabaseConfigured) {
      if (isLocalHost && authSessionToken) {
        return uploadMediaWithProgress(blob, filePrefix, mime, onProgress, authSessionToken);
      }
      throw new Error(
        supabaseConfigError ||
          'Supabase Storage is not configured. Check VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in Vercel and redeploy.'
      );
    }

    const supabaseReachable = await isBrowserSupabaseReachable().catch(() => false);
    const { client: storageClient, accessToken: storageToken } = await getAuthenticatedSupabaseClient(authSessionToken);

    if (supabaseReachable) {
      if (!storageToken) {
        throw new Error('Your Supabase authentication session expired. Please sign in again before uploading.');
      }

      const storagePath = `${currentUser.uid}/${filePrefix}.${ext}`;
      const encodedPath = storagePath.split('/').map((seg) => encodeURIComponent(seg)).join('/');
      onProgress?.(8);

      const performUpload = () =>
        new Promise<{ ok: boolean; status: number; message: string; isBucketMissing: boolean }>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open('POST', `${supabaseUrl}/storage/v1/object/${CREATOR_VIDEOS_BUCKET}/${encodedPath}`, true);
          xhr.timeout = 180_000;
          xhr.setRequestHeader('apikey', supabaseAnonKey);
          xhr.setRequestHeader('Authorization', `Bearer ${storageToken}`);
          xhr.setRequestHeader('x-upsert', 'true');
          if (mime) {
            xhr.setRequestHeader('Content-Type', mime);
          }

          xhr.upload.onprogress = (evt) => {
            if (evt.lengthComputable && evt.total > 0) {
              const pct = Math.min(95, Math.max(10, Math.round((evt.loaded / evt.total) * 90) + 5));
              onProgress?.(pct);
            }
          };

          xhr.onload = () => {
            if (xhr.status >= 200 && xhr.status < 300) {
              onProgress?.(98);
              resolve({ ok: true, status: xhr.status, message: '', isBucketMissing: false });
              return;
            }
            let msg = `Storage upload failed (HTTP ${xhr.status})`;
            let code = '';
            try {
              const parsed = JSON.parse(xhr.responseText);
              msg = parsed?.message || parsed?.error || msg;
              code = String(parsed?.code || parsed?.error || '');
            } catch {}
            const lowerMsg = msg.toLowerCase();
            const isBucketMissing =
              lowerMsg.includes('bucket not found') ||
              code.toLowerCase() === 'nosuchbucket' ||
              (xhr.status === 404 && lowerMsg.includes('bucket'));
            resolve({ ok: false, status: xhr.status, message: msg, isBucketMissing });
          };

          xhr.onerror = () => reject(new Error('Network error while uploading media to Supabase Storage.'));
          xhr.ontimeout = () => reject(new Error('Upload timed out. Check your connection and retry.'));
          xhr.send(blob);
        });

      let uploadRes = await performUpload();

      // Auto-bootstrap missing `creator-videos` bucket once via authenticated server endpoint (if service_role is configured)
      if (!uploadRes.ok && uploadRes.isBucketMissing) {
        const ensureRes = await ensureCreatorVideosBucketServerSide(authSessionToken || storageToken);
        if (ensureRes.ok) {
          uploadRes = await performUpload();
        } else {
          throw new Error(
            `Supabase Storage upload failed: Bucket "${CREATOR_VIDEOS_BUCKET}" not found. Run creatorx_storage_buckets_migration.sql in your Supabase SQL Editor to create the "${CREATOR_VIDEOS_BUCKET}" bucket and retry.`
          );
        }
      }

      if (!uploadRes.ok) {
        const lowerMsg = uploadRes.message.toLowerCase();
        if (uploadRes.isBucketMissing) {
          throw new Error(
            `Supabase Storage upload failed: Bucket "${CREATOR_VIDEOS_BUCKET}" not found. Run creatorx_storage_buckets_migration.sql in your Supabase SQL Editor and retry.`
          );
        }
        if (
          uploadRes.status === 401 ||
          uploadRes.status === 403 ||
          lowerMsg.includes('row-level security') ||
          lowerMsg.includes('unauthorized')
        ) {
          throw new Error(
            `Supabase Storage permission error (${uploadRes.message}). Please sign out and sign in again, then retry.`
          );
        }
        throw new Error(`Supabase Storage upload failed: ${uploadRes.message}`);
      }

      const { data: pub } = storageClient.storage.from(CREATOR_VIDEOS_BUCKET).getPublicUrl(storagePath);
      if (!pub?.publicUrl) {
        throw new Error('Media uploaded to Supabase Storage, but public URL could not be resolved.');
      }
      onProgress?.(100);
      return pub.publicUrl;
    }

    const isServerLocalToken = Boolean(authSessionToken && authSessionToken.split('.').length === 2);

    if (isLocalHost && (isServerLocalToken || authSessionToken)) {
      return uploadMediaWithProgress(blob, filePrefix, mime, onProgress, authSessionToken);
    }

    const diag = getSupabaseDiagnostics();
    throw new Error(
      `Unable to reach Supabase Storage (${diag.host}${diag.lastHealthStatus ? ` HTTP ${diag.lastHealthStatus}` : ''}). Please check your connection and Supabase configuration.`
    );
  };

  const syncServerContent = async (action: string, item: any): Promise<{ success: boolean; error?: string }> => {
    if (!currentUser || currentUser.uid.startsWith('guest_')) {
      return { success: false, error: 'Authentication required.' };
    }
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const { accessToken } = await getAuthenticatedSupabaseClient(authSessionToken);
      const tokenToSend = authSessionToken || accessToken;
      if (tokenToSend) {
        headers['Authorization'] = `Bearer ${tokenToSend}`;
      }
      const res = await fetch('/api/creator/content', {
        method: 'POST',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify({ action, item })
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        return {
          success: false,
          error: data?.error || `Database sync failed (HTTP ${res.status}).`
        };
      }
      return { success: true };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Unable to reach Creator X content API.'
      };
    }
  };

  const persistGuestDraftMediaLocally = async (mediaUrl: string): Promise<string> => {
    if (!mediaUrl.startsWith('blob:')) return mediaUrl;
    const blob = await (await fetch(mediaUrl)).blob();
    if (blob.size > 3_500_000) {
      throw new Error('Sign in to save larger video drafts across sessions.');
    }
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || mediaUrl));
      reader.onerror = () => reject(new Error('Could not save draft locally.'));
      reader.readAsDataURL(blob);
    });
  };

  // Save video as Draft
  const saveVideoAsDraft = async (draftData: Omit<VideoDraft, 'id' | 'savedAt' | 'creatorId'>): Promise<{ success: boolean; draftId: string }> => {
    const isSignedIn = Boolean(currentUser && !currentUser.uid.startsWith('guest_'));
    if (!isSignedIn || !currentUser) {
      return { success: false, draftId: '' };
    }
    const draftId = `draft_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const creatorId = currentUser.uid;

    const defaultExt = draftData.mediaType === 'image' ? 'jpg' : 'webm';
    const persistedVideoUrl = isSignedIn
      ? await uploadCreatorMedia(draftData.videoUrl, draftId, defaultExt)
      : await persistGuestDraftMediaLocally(draftData.videoUrl);
    const persistedThumbUrl = draftData.thumbnailUrl
      ? isSignedIn
        ? await uploadCreatorMedia(draftData.thumbnailUrl, `${draftId}_thumb`, 'jpg')
        : await persistGuestDraftMediaLocally(draftData.thumbnailUrl)
      : undefined;

    const newDraft: VideoDraft = {
      ...draftData,
      videoUrl: persistedVideoUrl,
      thumbnailUrl: persistedThumbUrl,
      id: draftId,
      creatorId,
      savedAt: 'Just now'
    };

    if (isSignedIn && currentUser) {
      const { client: dbClient, accessToken } = await getAuthenticatedSupabaseClient(authSessionToken);
      let persistedOk = false;
      if (accessToken && (await isBrowserSupabaseReachable().catch(() => false))) {
        const { error: dbErr } = await dbClient.from('creator_drafts').insert({
          id: newDraft.id,
          creator_id: newDraft.creatorId,
          media_url: newDraft.videoUrl,
          media_type: newDraft.mediaType || 'video',
          thumbnail_url: newDraft.thumbnailUrl || null,
          caption: newDraft.caption,
          category: newDraft.category,
          saved_at: new Date().toISOString()
        });
        if (!dbErr) persistedOk = true;
      }
      if (!persistedOk) {
        await syncServerContent('save_draft', newDraft);
      }
    }

    setDrafts(prev => [newDraft, ...prev.filter(d => d.id !== editingDraft?.id)]);
    setEditingDraft(null);
    return { success: true, draftId };
  };

  // Save video as Private (strict Storage + DB verification before state update)
  const saveVideoAsPrivate = async (data: {
    videoUrl: string;
    thumbnailUrl?: string;
    mediaType?: 'video' | 'image';
    caption: string;
    hashtags: string[];
    category: any;
    competitionId?: string | null;
    arenaCategory?: any;
    durationSeconds?: number;
    aspectRatio?: '9:16' | '16:9' | '1:1';
    soundId?: string;
    soundTitle?: string;
    soundArtist?: string;
    soundCoverUrl?: string;
    soundAudioUrl?: string;
    soundTrimStart?: number;
    originalAudioVolume?: number;
    musicVolume?: number;
    editorPreset?: string;
    editorBakedAudio?: boolean;
    allowComments?: boolean;
    idempotencyId?: string;
    existingVideoUrl?: string;
    existingThumbnailUrl?: string;
    onUploadProgress?: (pct: number) => void;
    onStatusChange?: (status: string) => void;
  }): Promise<{
    success: boolean;
    videoId: string;
    uploadedVideoUrl?: string;
    uploadedThumbnailUrl?: string;
    message?: string;
  }> => {
    if (!currentUser || currentUser.uid.startsWith('guest_')) {
      openAuthModal('login');
      return { success: false, videoId: '', message: 'Please sign in to save private videos to your Creator X library.' };
    }
    const newVideoId =
      data.idempotencyId && data.idempotencyId.trim().length > 0
        ? data.idempotencyId.trim()
        : `vid_priv_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const activeUid = currentUser.uid;
    const activeUsername = currentUser.username || 'creator';
    const activeName = currentUser.name || 'Creator X User';
    const activeAvatar = currentUser.avatarUrl || '/avatar-default.svg';

    const defaultExt = data.mediaType === 'image' ? 'jpg' : 'webm';
    let persistedVideoUrl =
      data.existingVideoUrl && !data.existingVideoUrl.startsWith('blob:') && !data.existingVideoUrl.startsWith('data:')
        ? data.existingVideoUrl
        : '';
    let persistedThumbUrl: string | undefined =
      data.existingThumbnailUrl &&
      !data.existingThumbnailUrl.startsWith('blob:') &&
      !data.existingThumbnailUrl.startsWith('data:')
        ? data.existingThumbnailUrl
        : undefined;

    try {
      if (!persistedVideoUrl) {
        data.onStatusChange?.(data.mediaType === 'image' ? 'Uploading photo...' : 'Uploading video...');
        persistedVideoUrl = await uploadCreatorMedia(data.videoUrl, newVideoId, defaultExt, (p) => {
          data.onUploadProgress?.(Math.min(78, Math.round(p * 0.78)));
        });
      } else {
        data.onUploadProgress?.(78);
      }
      if (!persistedThumbUrl) {
        if (data.thumbnailUrl) {
          data.onStatusChange?.('Uploading cover...');
          persistedThumbUrl = await uploadCreatorMedia(data.thumbnailUrl, `${newVideoId}_thumb`, 'jpg');
        } else if (data.mediaType === 'image') {
          persistedThumbUrl = persistedVideoUrl;
        }
      }
    } catch (uploadErr: any) {
      return {
        success: false,
        videoId: newVideoId,
        uploadedVideoUrl: persistedVideoUrl || undefined,
        uploadedThumbnailUrl: persistedThumbUrl,
        message: uploadErr?.message || 'Media upload failed. Please try again.'
      };
    }

    if (!persistedVideoUrl || persistedVideoUrl.startsWith('blob:')) {
      return {
        success: false,
        videoId: newVideoId,
        message: 'Media upload did not return a persistent URL. Please retry.'
      };
    }

    data.onStatusChange?.('Saving private post...');
    data.onUploadProgress?.(85);

    const privateVideo: CreatorVideo = {
      id: newVideoId,
      creatorId: activeUid,
      creatorUsername: activeUsername,
      creatorName: activeName,
      creatorAvatar: activeAvatar,
      creatorBio: currentUser?.bio || "Creating on Creator X",
      videoUrl: persistedVideoUrl,
      thumbnailUrl: persistedThumbUrl,
      mediaType: data.mediaType || 'video',
      caption: data.caption,
      hashtags: data.hashtags,
      category: data.category || 'general',
      arenaCategory: data.arenaCategory || null,
      competitionId: null,
      likesCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      viewsCount: 0,
      visibility: 'private',
      allowComments: data.allowComments ?? true,
      isLiked: false,
      isFollowing: false,
      createdAt: new Date().toISOString(),
      durationSeconds: data.durationSeconds || 15,
      aspectRatio: data.aspectRatio || '9:16',
      soundId: data.soundId,
      soundTitle: data.soundTitle,
      soundArtist: data.soundArtist,
      soundCoverUrl: data.soundCoverUrl,
      soundAudioUrl: data.soundAudioUrl,
      soundTrimStart: data.soundTrimStart,
      originalAudioVolume: data.originalAudioVolume,
      musicVolume: data.musicVolume,
      editorPreset: data.editorPreset,
      editorBakedAudio: data.editorBakedAudio,
      isSample: false
    };

    const { client: dbClient, accessToken } = await getAuthenticatedSupabaseClient(authSessionToken);
    const supabaseReachable = await isBrowserSupabaseReachable().catch(() => false);
    let savedToDb = false;
    let dbErrorMsg = '';

    if (supabaseReachable && accessToken) {
      const basePayload = {
        id: privateVideo.id,
        creator_id: currentUser.uid,
        creator_username: privateVideo.creatorUsername,
        creator_name: privateVideo.creatorName,
        creator_avatar: privateVideo.creatorAvatar,
        video_url: privateVideo.videoUrl,
        thumbnail_url: privateVideo.thumbnailUrl || null,
        caption: privateVideo.caption,
        hashtags: privateVideo.hashtags,
        category: privateVideo.category,
        sound_id: privateVideo.soundId || null,
        sound_title: privateVideo.soundTitle || null,
        sound_artist: privateVideo.soundArtist || null,
        duration_seconds: privateVideo.durationSeconds,
        aspect_ratio: privateVideo.aspectRatio,
        visibility: 'private',
        is_sample: false
      };
      let { error: dbErr } = await dbClient
        .from('creator_videos')
        .upsert(
          {
            ...basePayload,
            media_type: privateVideo.mediaType || 'video',
            allow_comments: privateVideo.allowComments ?? true,
            sound_cover_url: privateVideo.soundCoverUrl || null,
            sound_audio_url: privateVideo.soundAudioUrl || null,
            sound_trim_start: privateVideo.soundTrimStart ?? 0,
            original_audio_volume: privateVideo.originalAudioVolume ?? 100,
            music_volume: privateVideo.musicVolume ?? 70,
            editor_baked_audio: Boolean(privateVideo.editorBakedAudio)
          },
          { onConflict: 'id' }
        );
      if (dbErr && (dbErr.code === '42703' || dbErr.code === 'PGRST204' || dbErr.message?.toLowerCase().includes('column'))) {
        ({ error: dbErr } = await dbClient.from('creator_videos').upsert(basePayload, { onConflict: 'id' }));
      }
      if (!dbErr) {
        savedToDb = true;
      } else {
        dbErrorMsg = dbErr.message || 'Database insert failed';
      }
    }

    const serverSyncRes = await syncServerContent('save_private', privateVideo);
    if (!savedToDb && serverSyncRes.success) {
      savedToDb = true;
    } else if (!savedToDb && !serverSyncRes.success) {
      dbErrorMsg = serverSyncRes.error || dbErrorMsg || 'Could not save private post to database.';
    }

    if (!savedToDb) {
      return {
        success: false,
        videoId: newVideoId,
        uploadedVideoUrl: persistedVideoUrl,
        uploadedThumbnailUrl: persistedThumbUrl,
        message: dbErrorMsg
      };
    }

    data.onUploadProgress?.(100);
    setPrivateVideos(prev => (prev.some(v => v.id === privateVideo.id) ? prev : [privateVideo, ...prev]));
    return {
      success: true,
      videoId: newVideoId,
      uploadedVideoUrl: persistedVideoUrl,
      uploadedThumbnailUrl: persistedThumbUrl
    };
  };

  // Publish Draft
  const publishDraft = async (draftId: string): Promise<{ success: boolean; videoId?: string; message: string }> => {
    const draft = drafts.find(d => d.id === draftId);
    if (!draft) {
      return { success: false, message: "Draft not found." };
    }

    const res = await publishVideo({
      videoUrl: draft.videoUrl,
      thumbnailUrl: draft.thumbnailUrl,
      mediaType: draft.mediaType,
      caption: draft.caption,
      hashtags: draft.hashtags,
      category: draft.category,
      competitionId: draft.competitionId,
      arenaCategory: draft.arenaCategory,
      durationSeconds: draft.durationSeconds,
      aspectRatio: draft.aspectRatio,
      soundId: draft.soundId,
      soundTitle: draft.soundTitle,
      soundArtist: draft.soundArtist,
      soundCoverUrl: draft.soundCoverUrl,
      soundAudioUrl: draft.soundAudioUrl,
      soundTrimStart: draft.soundTrimStart,
      originalAudioVolume: draft.originalAudioVolume,
      musicVolume: draft.musicVolume,
      editorPreset: draft.editorPreset,
      editorBakedAudio: draft.editorBakedAudio
    });

    if (res.success) {
      setDrafts(prev => prev.filter(d => d.id !== draftId));
      syncServerContent('delete_draft', { id: draftId });
    }

    return res;
  };

  // Delete Draft
  const deleteDraft = (draftId: string) => {
    setDrafts(prev => prev.filter(d => d.id !== draftId));
    syncServerContent('delete_draft', { id: draftId });
    try {
      supabase.from('creator_drafts').delete().eq('id', draftId).then(() => {});
    } catch {}
  };

  // Delete Video (public or private)
  const deleteVideo = (videoId: string) => {
    setVideos(prev => prev.filter(v => v.id !== videoId));
    setPrivateVideos(prev => prev.filter(v => v.id !== videoId));
    syncServerContent('delete_video', { id: videoId });
    try {
      supabase.from('creator_videos').delete().eq('id', videoId).then(() => {});
    } catch {}
  };

  // Make a private video public
  const makePrivateVideoPublic = (videoId: string) => {
    const target = privateVideos.find(v => v.id === videoId);
    if (!target) return;
    const publicCopy: CreatorVideo = { ...target, visibility: 'public' };
    setPrivateVideos(prev => prev.filter(v => v.id !== videoId));
    setVideos(prev => [publicCopy, ...prev.filter(v => v.id !== videoId)]);
    syncServerContent('make_public', { id: videoId });
    try {
      supabase.from('creator_videos').update({ visibility: 'public' }).eq('id', videoId).then(() => {});
    } catch {}
  };

  // Make a public video private
  const makePublicVideoPrivate = (videoId: string) => {
    const target = videos.find(v => v.id === videoId);
    if (!target) return;
    const privateCopy: CreatorVideo = { ...target, visibility: 'private' };
    setVideos(prev => prev.filter(v => v.id !== videoId));
    setPrivateVideos(prev => [privateCopy, ...prev.filter(v => v.id !== videoId)]);
    syncServerContent('make_private', { id: videoId });
    try {
      supabase.from('creator_videos').update({ visibility: 'private' }).eq('id', videoId).then(() => {});
    } catch {}
  };

  // Update video category later (owner-only)
  const updateVideoCategory = async (
    videoId: string,
    category: VideoCategory
  ): Promise<{ success: boolean; error?: string }> => {
    if (!currentUser || currentUser.uid.startsWith('guest_')) {
      return { success: false, error: 'Sign in required to update post category.' };
    }
    const safeCat = (category || 'general') as VideoCategory;
    setVideos(prev => prev.map(v => (v.id === videoId ? { ...v, category: safeCat } : v)));
    setPrivateVideos(prev => prev.map(v => (v.id === videoId ? { ...v, category: safeCat } : v)));
    const syncRes = await syncServerContent('update_video_category', { id: videoId, category: safeCat });
    try {
      await supabase
        .from('creator_videos')
        .update({ category: safeCat })
        .eq('id', videoId)
        .eq('creator_id', currentUser.uid);
    } catch {}
    return syncRes;
  };

  // Update Privacy Settings & sync relevant fields to Supabase profiles
  const updatePrivacySettings = (updates: Partial<CreatorPrivacySettings>) => {
    setPrivacySettings(prev => {
      const next = { ...prev, ...updates };
      safeSetStorage("creatorx_privacy_settings", next);
      if (updates.startMuted !== undefined) {
        setIsMuted(updates.startMuted);
      }
      if (currentUser && !currentUser.uid.startsWith('guest_')) {
        try {
          supabase.from('profiles').update({
            is_discoverable: !next.isPrivateAccount,
            who_can_message: next.directMessagePermissions === 'off' ? 'none' : next.directMessagePermissions === 'followers' ? 'friends' : 'everyone',
            allow_contact_discovery: next.allowContactDiscovery !== false,
            contact_syncing_enabled: next.contactSyncingEnabled === true
          }).eq('id', currentUser.uid).then(() => {});
        } catch {}
      }
      return next;
    });
  };

  const resolveAuthHeaders = async (includeJson = true): Promise<Record<string, string>> => {
    const headers: Record<string, string> = {};
    if (includeJson) headers['Content-Type'] = 'application/json';
    const token =
      authSessionToken ||
      (await supabase.auth.getSession().catch(() => null))?.data?.session?.access_token ||
      null;
    if (token) headers['Authorization'] = `Bearer ${token}`;
    return headers;
  };

  // Record genuine video views & profile visits (server deduped)
  const recordVideoView = (videoId: string) => {
    if (!videoId) return;
    resolveAuthHeaders(true).then((headers) => {
      headers['x-guest-id'] = getOrCreateGuestVoterId();
      return fetch('/api/creator/engagement', {
        method: 'POST',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify({ type: 'video_view', targetId: videoId })
      });
    })
      .then((r) => r.json())
      .then((data) => {
        if (data?.success && data.counted) {
          setVideos(prev => prev.map(v =>
            v.id === videoId
              ? { ...v, viewsCount: typeof data.viewsCount === 'number' ? data.viewsCount : (v.viewsCount || 0) + 1 }
              : v
          ));
        }
      })
      .catch(() => {});
  };

  const recordProfileVisit = (creatorId: string) => {
    if (!creatorId) return;
    if (currentUser?.uid && creatorId === currentUser.uid) return;
    resolveAuthHeaders(true).then((headers) => {
      headers['x-guest-id'] = getOrCreateGuestVoterId();
      return fetch('/api/creator/engagement', {
        method: 'POST',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify({ type: 'profile_visit', targetId: creatorId })
      });
    }).catch(() => {});
  };

  // Apply for Monetization
  const applyForMonetization = async (): Promise<{ success: boolean; message: string }> => {
    if (!currentUser || currentUser.uid.startsWith('guest_')) {
      openAuthModal('login');
      return { success: false, message: 'Please sign in to apply for monetization.' };
    }
    try {
      const headers = await resolveAuthHeaders(true);
      const res = await fetch('/api/creator/monetization', {
        method: 'POST',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify({ action: 'apply', currency: monetizationData.currency })
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        return { success: false, message: data?.error || 'Could not submit application.' };
      }
      if (data.monetization) {
        setMonetizationData(data.monetization);
        safeSetStorage("creatorx_monetization_data", data.monetization);
      }
      return {
        success: true,
        message: data.message || "Application submitted! Creator X will verify your account activity."
      };
    } catch {
      return { success: false, message: 'Network error while submitting application.' };
    }
  };

  // Save Payout Settings
  const savePayoutSettings = async (
    method: 'bank_transfer' | 'payfast' | 'paypal',
    accountIdentifier: string
  ): Promise<{ success: boolean; message: string }> => {
    if (!currentUser || currentUser.uid.startsWith('guest_')) {
      openAuthModal('login');
      return { success: false, message: 'Please sign in to save payout settings.' };
    }
    try {
      const headers = await resolveAuthHeaders(true);
      const res = await fetch('/api/creator/monetization', {
        method: 'POST',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify({ action: 'save_payout', method, accountIdentifier })
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        return { success: false, message: data?.error || 'Could not save payout settings.' };
      }
      if (data.monetization) {
        setMonetizationData(data.monetization);
        safeSetStorage("creatorx_monetization_data", data.monetization);
      }
      return { success: true, message: data.message || 'Payout settings saved.' };
    } catch {
      return { success: false, message: 'Network error while saving payout settings.' };
    }
  };

  // Request Monetization EFT Payout
  const requestMonetizationPayout = async (
    amount: number,
    method: 'bank_transfer' | 'payfast' | 'paypal',
    destination: string
  ): Promise<{ success: boolean; message: string }> => {
    if (!currentUser || currentUser.uid.startsWith('guest_')) {
      openAuthModal('login');
      return { success: false, message: 'Please sign in to request a payout.' };
    }
    if (isNaN(amount) || amount <= 0) {
      return { success: false, message: 'Enter a valid payout amount.' };
    }
    if (amount > monetizationData.verifiedEarnings) {
      return { success: false, message: 'Insufficient available balance.' };
    }
    try {
      const headers = await resolveAuthHeaders(true);
      const res = await fetch('/api/creator/monetization', {
        method: 'POST',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify({
          action: 'request_payout',
          amount,
          method,
          accountIdentifier: destination
        })
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        return { success: false, message: data?.error || 'Could not process payout request.' };
      }
      if (data.monetization) {
        setMonetizationData(data.monetization);
        safeSetStorage("creatorx_monetization_data", data.monetization);
      }
      return {
        success: true,
        message: data.message || `EFT payout of ${monetizationData.currency === 'USD' ? '$' : 'R'} ${amount.toFixed(2)} submitted.`
      };
    } catch {
      return { success: false, message: 'Network error while requesting payout.' };
    }
  };

  // Submit Verification Application (Organic or Paid)
  const submitVerificationApplication = async (
    data: Partial<CreatorVerificationData> & { documentFile?: File | null }
  ): Promise<{ success: boolean; message: string }> => {
    if (!currentUser || currentUser.uid.startsWith('guest_')) {
      openAuthModal('login');
      return { success: false, message: 'Please sign in to submit verification credentials.' };
    }
    try {
      let documentUrl = data.documentUrl || '';
      if (data.documentFile) {
        const mime = (data.documentFile.type || '').toLowerCase();
        const ext = mime.includes('pdf') ? 'pdf' : mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : 'jpg';
        documentUrl = await uploadCreatorMedia(
          data.documentFile,
          `id_doc_${currentUser.uid}_${Date.now()}`,
          ext
        );
      }
      const headers = await resolveAuthHeaders(true);
      const res = await fetch('/api/creator/verification', {
        method: 'POST',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify({
          route: data.route || 'organic',
          fullName: data.fullName,
          documentType: data.documentType,
          documentNumber: data.documentNumber,
          notabilityCategory: data.notabilityCategory,
          notabilityLinks: data.notabilityLinks,
          documentUrl
        })
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok || !payload?.success) {
        return { success: false, message: payload?.error || 'Could not submit verification request.' };
      }
      if (payload.verification) {
        setVerificationData(payload.verification);
        safeSetStorage("creatorx_verification_data", payload.verification);
      }
      return {
        success: true,
        message: payload.message || "Application submitted securely. Creator X trust and identity team will authenticate your account."
      };
    } catch {
      return { success: false, message: 'Network error while uploading verification document.' };
    }
  };

  // Cancel Paid Verification Subscription
  const cancelPaidVerification = async (): Promise<{ success: boolean; message: string }> => {
    if (!currentUser || currentUser.uid.startsWith('guest_')) {
      openAuthModal('login');
      return { success: false, message: 'Please sign in first.' };
    }
    try {
      const headers = await resolveAuthHeaders(true);
      const res = await fetch('/api/creator/verification', {
        method: 'POST',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify({ action: 'cancel_paid' })
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok || !payload?.success) {
        return { success: false, message: payload?.error || 'Could not cancel subscription.' };
      }
      if (payload.verification) {
        setVerificationData(payload.verification);
        safeSetStorage("creatorx_verification_data", payload.verification);
      }
      return { success: true, message: payload.message || 'Paid verification subscription cancelled.' };
    } catch {
      return { success: false, message: 'Network error while updating verification subscription.' };
    }
  };

  const setCurrentTab = (tab: CreatorXTab) => {
    // If 'discover' was requested, map cleanly to 'community'
    const targetTab: CreatorXTab = tab === 'discover' ? 'community' : tab;
    if (targetTab === 'create' && currentTab !== 'create' && currentTab !== 'not_found') {
      setPreviousTabBeforeCreate(currentTab);
    }
    setCreateInitialStage('gallery');
    setCurrentTabInternal(targetTab);
    // When changing main tabs, reset specific viewing overlay unless staying on profile
    if (targetTab !== 'profile') {
      setViewingCreatorId(null);
    }
    if (targetTab !== 'arena') {
      setSelectedCompetitionId(null);
    }
    if (targetTab !== 'guides') {
      setSelectedGuideSlug(null);
    }
    if (targetTab !== 'home') {
      setRequestedVideoId(null);
    }
  };

  const closeCreateFlow = () => {
    const returnTab =
      previousTabBeforeCreate &&
      previousTabBeforeCreate !== 'create' &&
      previousTabBeforeCreate !== 'not_found'
        ? previousTabBeforeCreate
        : 'home';
    setCurrentTabInternal(returnTab);
  };

  const openGoLive = () => {
    if (isGuestOrUnauthenticated(currentUser)) {
      pendingReturnActionRef.current = { type: 'open_create', stage: 'live' };
      openAuthModal('login', {
        info: 'Create an account or sign in to go LIVE on Creator X.'
      });
      return;
    }
    rememberTabBeforeCreate();
    setTargetCompetitionForCreate(null);
    setEditingDraft(null);
    setCreateInitialStage('live');
    setCurrentTabInternal('create');
  };

  // Sound operations (saving requires an authenticated account)
  const toggleSaveSound = (soundId: string, soundObj?: CreatorSound) => {
    if (isGuestOrUnauthenticated(currentUser)) {
      openAuthModal('login', {
        info: 'Create an account or sign in to save sounds.'
      });
      return;
    }
    if (soundObj) {
      rememberSound(soundObj);
    }
    setSavedSoundIds(prev => {
      const isSaved = prev.includes(soundId);
      const updated = isSaved ? prev.filter(id => id !== soundId) : [...prev, soundId];
      safeSetStorage("creatorx_saved_sound_ids", updated);
      return updated;
    });
  };

  const getSoundById = (id: string): CreatorSound | null => {
    return sounds.find(s => s.id === id) || null;
  };

  const incrementShareCount = (videoId: string) => {
    setVideos(prev => prev.map(v => {
      if (v.id !== videoId) return v;
      const nextCount = (v.sharesCount || 0) + 1;
      syncServerContent('share_video', { id: videoId, sharesCount: nextCount });
      return { ...v, sharesCount: nextCount };
    }));
  };

  // Native & Fallback Sharing
  const shareVideo = async (video: CreatorVideo): Promise<{ success: boolean; method: string }> => {
    const origin = typeof window !== 'undefined' ? window.location.origin : PRIMARY_PRODUCTION_ORIGIN;
    const shareUrl = `${origin}/?video=${encodeURIComponent(video.id)}`;
    const shareTitle = video.caption
      ? `${video.caption.slice(0, 60)} — Creator X`
      : `Creator X — @${video.creatorUsername}`;
    const shareText = `Watch @${video.creatorUsername} on Creator X${video.caption ? `: ${video.caption}` : ''}`;

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          url: shareUrl
        });
        incrementShareCount(video.id);
        return { success: true, method: 'native' };
      } catch (err: any) {
        if (err?.name === 'AbortError') {
          return { success: false, method: 'cancelled' };
        }
      }
    }

    setActiveShareVideo(video);
    return { success: true, method: 'modal' };
  };

  // Direct messaging operations (requires authenticated account)
  const sendDirectMessage = (recipientId: string, text: string) => {
    if (!text.trim()) return;
    if (isGuestOrUnauthenticated(currentUser) || !currentUser) {
      openAuthModal('login', {
        info: 'Create an account or sign in to send messages on Creator X.'
      });
      return;
    }
    const recipient = creators.find(c => c.id === recipientId || c.username === recipientId);
    const activeUid = currentUser.uid;
    const activeName = currentUser.name || 'Creator X User';
    const activeUsername = currentUser.username || 'creator';
    const activeAvatar = currentUser.avatarUrl || '/avatar-default.svg';
    const newMsg: DirectMessageItem = {
      id: `dm_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      conversationId: recipientId,
      senderId: activeUid,
      senderName: activeName,
      senderUsername: activeUsername,
      senderAvatar: activeAvatar,
      recipientId: recipientId,
      recipientUsername: recipient?.username || recipientId,
      text: text.trim(),
      sentAt: 'Just now',
      read: true
    };
    setDirectMessages(prev => {
      const updated = [...prev, newMsg];
      safeSetStorage("creatorx_direct_messages", updated);
      return updated;
    });
    syncServerContent('send_dm', newMsg);
  };

  const markDirectMessagesRead = (partnerId: string) => {
    if (!partnerId) return;
    setDirectMessages(prev => {
      let changed = false;
      const updated = prev.map(m => {
        const matches =
          m.conversationId === partnerId ||
          m.senderId === partnerId ||
          m.recipientId === partnerId;
        if (matches && !m.read) {
          changed = true;
          return { ...m, read: true };
        }
        return m;
      });
      if (!changed) return prev;
      safeSetStorage("creatorx_direct_messages", updated);
      return updated;
    });
    if (currentUser && !currentUser.uid.startsWith('guest_')) {
      syncServerContent('mark_dms_read', { partnerId });
    }
  };

  const clearRequestedVideo = () => {
    setRequestedVideoId(null);
    deepLinkAppliedRef.current = null;
  };

  const playVideoById = (id: string) => {
    const filteredList = filterPublicVideos(videos, blockedUsers, currentUser, followedCreatorIds);
    const idx = filteredList.findIndex(v => v.id === id);
    if (idx >= 0) {
      setFeedFilter('for_you');
      setRequestedVideoId(id);
      setActiveVideoIndex(idx);
      setCurrentTabInternal('home');
    }
  };

  // Like video (requires authenticated account)
  const likeVideo = (videoId: string) => {
    if (isGuestOrUnauthenticated(currentUser)) {
      openAuthModal('login', {
        info: 'Create an account or sign in to like videos on Creator X.'
      });
      return;
    }

    const isCurrentlyLiked = likedVideoIds.includes(videoId);
    const newLikedIds = isCurrentlyLiked 
      ? likedVideoIds.filter(id => id !== videoId)
      : [...likedVideoIds, videoId];

    setLikedVideoIds(newLikedIds);

    setVideos(prev => prev.map(v => {
      if (v.id === videoId) {
        const nextLikesCount = isCurrentlyLiked ? Math.max(0, v.likesCount - 1) : v.likesCount + 1;
        syncServerContent('like_video', { id: videoId, liked: !isCurrentlyLiked, likesCount: nextLikesCount });
        return {
          ...v,
          likesCount: nextLikesCount,
          isLiked: !isCurrentlyLiked
        };
      }
      return v;
    }));
  };

  // Follow creator (requires authenticated account so public counts stay authentic)
  const followCreator = (creatorId: string) => {
    if (isGuestOrUnauthenticated(currentUser)) {
      openAuthModal('login', {
        info: 'Create an account or sign in to follow creators on Creator X.'
      });
      return;
    }

    const isCurrentlyFollowing = followedCreatorIds.includes(creatorId);
    const newFollowed = isCurrentlyFollowing
      ? followedCreatorIds.filter(id => id !== creatorId)
      : [...followedCreatorIds, creatorId];

    setFollowedCreatorIds(newFollowed);

    // Update videos
    setVideos(prev => prev.map(v => {
      if (v.creatorId === creatorId || v.creatorUsername === creatorId) {
        return { ...v, isFollowing: !isCurrentlyFollowing };
      }
      return v;
    }));

    // Update creators directory
    setCreators(prev => prev.map(c => {
      if (c.id === creatorId || c.username === creatorId) {
        return {
          ...c,
          isFollowing: !isCurrentlyFollowing,
          followersCount: isCurrentlyFollowing ? Math.max(0, c.followersCount - 1) : c.followersCount + 1
        };
      }
      return c;
    }));

    syncServerContent('follow_creator', { creatorId, following: !isCurrentlyFollowing });
  };

  // Add Comment (requires authenticated account)
  const addComment = (videoId: string, text: string) => {
    if (!text.trim()) return;
    if (isGuestOrUnauthenticated(currentUser) || !currentUser) {
      openAuthModal('login', {
        info: 'Create an account or sign in to comment on videos.'
      });
      return;
    }
    const targetVideo = videos.find(v => v.id === videoId);
    if (targetVideo?.allowComments === false) return;

    const newComment: VideoComment = {
      id: `comm_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      videoId,
      userId: currentUser.uid,
      userName: currentUser.name || "Creator",
      userAvatar: currentUser.avatarUrl || '/avatar-default.svg',
      text: text.trim(),
      createdAt: new Date().toISOString(),
      likesCount: 0,
      isLiked: false
    };

    setComments(prev => {
      const existing = prev[videoId] || [];
      return {
        ...prev,
        [videoId]: [newComment, ...existing]
      };
    });

    // Increment count on video and persist to Supabase
    setVideos(prev => prev.map(v => {
      if (v.id === videoId) {
        const nextCommentsCount = (v.commentsCount || 0) + 1;
        syncServerContent('add_comment', {
          id: videoId,
          commentId: newComment.id,
          userName: newComment.userName,
          userAvatar: newComment.userAvatar,
          text: newComment.text,
          commentsCount: nextCommentsCount
        });
        return { ...v, commentsCount: nextCommentsCount };
      }
      return v;
    }));
  };

  // Like Comment (requires authenticated account)
  const likeComment = (videoId: string, commentId: string) => {
    if (isGuestOrUnauthenticated(currentUser)) {
      openAuthModal('login', {
        info: 'Create an account or sign in to like comments.'
      });
      return;
    }
    setComments(prev => {
      const list = prev[videoId] || [];
      const updated = list.map(c => {
        if (c.id === commentId) {
          const isLiked = !c.isLiked;
          return {
            ...c,
            isLiked,
            likesCount: isLiked ? c.likesCount + 1 : Math.max(0, c.likesCount - 1)
          };
        }
        return c;
      });
      return { ...prev, [videoId]: updated };
    });
  };

  // Normalize competition identifier
  const normalizeCompId = (id?: string | null): string => {
    if (!id) return '';
    return id.trim();
  };

  const hasVotedInCompetition = (competitionId: string): boolean => {
    const norm = normalizeCompId(competitionId);
    return Boolean(competitionVotes[norm]);
  };

  const getVotedEntryForCompetition = (competitionId: string): string | null => {
    const norm = normalizeCompId(competitionId);
    return competitionVotes[norm] || null;
  };

  // Vote for participant in Arena: STRICT 1 AUTHENTICATED VOTE PER COMPETITION (UP THUMB ONLY)
  const voteParticipant = async (
    entryId: string,
    _voteType?: 'up' | 'down'
  ): Promise<{ success: boolean; message: string; competitionId?: string; entryId?: string }> => {
    if (isGuestOrUnauthenticated(currentUser) || !currentUser) {
      openAuthModal('login', {
        info: 'Create an account or sign in to vote in Creator X Arena.'
      });
      return {
        success: false,
        message: "Sign in or create an account to vote in Creator X Arena."
      };
    }

    const targetEntry = competitionEntries.find(e => e.id === entryId);
    if (!targetEntry) {
      return {
        success: false,
        message: "Competition participant not found."
      };
    }

    const currentUid = currentUser.uid;
    const currentUsername = currentUser.username;
    if (
      (currentUid && targetEntry.creatorId === currentUid) ||
      (currentUsername && targetEntry.creatorUsername.toLowerCase() === currentUsername.toLowerCase())
    ) {
      return {
        success: false,
        message: "You cannot vote for your own entry."
      };
    }

    const compId = normalizeCompId(targetEntry.competitionId);

    // Enforce 1 vote per competition: Check if user already voted in this competition
    const existingVotedEntryId = competitionVotes[compId];
    if (existingVotedEntryId) {
      if (existingVotedEntryId === entryId) {
        return {
          success: false,
          message: "Your vote for this participant has already been submitted.",
          competitionId: compId,
          entryId
        };
      } else {
        return {
          success: false,
          message: "You have already cast your 1 vote in this competition. Only 1 vote per competition is allowed.",
          competitionId: compId,
          entryId: existingVotedEntryId
        };
      }
    }

    // Capture previous state so we can roll back cleanly if the backend rejects or fails.
    const prevCompVotes = competitionVotes;
    const prevParticipantVotes = participantVotes;
    const prevEntries = competitionEntries;

    const rollbackVote = () => {
      setCompetitionVotes(prevCompVotes);
      safeSetStorage("creatorx_competition_votes", prevCompVotes);
      setParticipantVotes(prevParticipantVotes);
      safeSetStorage("creatorx_participant_votes", prevParticipantVotes);
      setCompetitionEntries(prevEntries);
      safeSetStorage("creatorx_competition_entries", prevEntries);
    };

    // 1. Optimistically record in local state
    const nextCompVotes = {
      ...competitionVotes,
      [compId]: entryId
    };
    setCompetitionVotes(nextCompVotes);
    safeSetStorage("creatorx_competition_votes", nextCompVotes);

    const nextParticipantVotes = {
      ...participantVotes,
      [entryId]: 'up' as const
    };
    setParticipantVotes(nextParticipantVotes);
    safeSetStorage("creatorx_participant_votes", nextParticipantVotes);

    // 2. Optimistically increment vote count
    setCompetitionEntries(prev => {
      const updated = prev.map(e => {
        const eCompId = normalizeCompId(e.competitionId);
        if (e.id === entryId) {
          const currentCount = e.upvotesCount ?? e.votesCount ?? 0;
          const newCount = currentCount + 1;
          return {
            ...e,
            votesCount: newCount,
            upvotesCount: newCount,
            userVote: 'up' as const,
            hasVoted: true
          };
        } else if (eCompId === compId) {
          return {
            ...e,
            userVote: null,
            hasVoted: false
          };
        }
        return e;
      });
      safeSetStorage("creatorx_competition_entries", updated);
      return updated;
    });

    // 3. Persist strictly to authoritative backend and Supabase; rollback on any rejection/error.
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json"
      };
      if (authSessionToken) {
        headers["Authorization"] = `Bearer ${authSessionToken}`;
      } else {
        const { data: sessionData } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
        if (sessionData?.session?.access_token) {
          headers["Authorization"] = `Bearer ${sessionData.session.access_token}`;
        }
      }

      const res = await fetch("/api/arena/vote", {
        method: "POST",
        headers,
        body: JSON.stringify({
          competitionId: compId,
          entryId
        })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        rollbackVote();
        return {
          success: false,
          message: data?.message || data?.error || "Vote could not be verified and was not recorded."
        };
      }

      if (typeof data.totalVotes === 'number') {
        setCompetitionEntries(prev => {
          const synced = prev.map(e => {
            if (e.id === entryId) {
              return {
                ...e,
                votesCount: data.totalVotes,
                upvotesCount: data.totalVotes
              };
            }
            return e;
          });
          safeSetStorage("creatorx_competition_entries", synced);
          return synced;
        });
      }

      return {
        success: true,
        message: "Vote cast successfully! Your verified vote has been recorded.",
        competitionId: compId,
        entryId
      };
    } catch {
      rollbackVote();
      return {
        success: false,
        message: "Unable to reach the server to verify your vote. Please try again."
      };
    }
  };

  // Vote for competition entry (backward compatibility)
  const voteForCompetitionEntry = async (entryId: string, _competitionId: string): Promise<{ success: boolean; message: string }> => {
    const res = await voteParticipant(entryId);
    return { success: res.success, message: res.message };
  };

  // Create Competition with validation (requires authenticated account)
  const createCompetition = (data: {
    title: string;
    subtitle?: string;
    description: string;
    category?: any;
    startDate: string;
    endDate: string;
    rules: string[];
    eligibility: string;
    prizePool?: string;
  }): { success: boolean; message: string; competition?: ArenaCompetition } => {
    if (isGuestOrUnauthenticated(currentUser)) {
      openAuthModal('login', {
        info: 'Create an account or sign in to host an Arena competition.'
      });
      return { success: false, message: "Sign in or create an account to create a competition." };
    }
    const trimmedTitle = data.title.trim();
    if (!trimmedTitle || trimmedTitle.length < 4) {
      return { success: false, message: "Competition name must be at least 4 characters long." };
    }
    if (trimmedTitle.length > 80) {
      return { success: false, message: "Competition name cannot exceed 80 characters." };
    }

    // Abuse / profanity check
    const abusiveTerms = ['hate', 'scam', 'fraud', 'exploit', 'illegal', 'abuse'];
    const lower = (trimmedTitle + ' ' + (data.description || '')).toLowerCase();
    for (const term of abusiveTerms) {
      if (lower.includes(term)) {
        return { success: false, message: "Competition content violates community safety guidelines." };
      }
    }

    if (!data.description || data.description.trim().length < 10) {
      return { success: false, message: "Please provide a clear description of at least 10 characters." };
    }

    const start = new Date(data.startDate);
    const end = new Date(data.endDate);
    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      return { success: false, message: "Please specify valid start and end dates." };
    }
    if (end.getTime() <= start.getTime()) {
      return { success: false, message: "The competition end date must be after the start date." };
    }

    if (!data.rules || data.rules.filter(r => r.trim()).length === 0) {
      return { success: false, message: "Please provide at least one competition rule." };
    }

    const now = new Date().getTime();
    let computedStatus: 'live' | 'upcoming' | 'completed' = 'upcoming';
    if (now >= start.getTime() && now <= end.getTime()) {
      computedStatus = 'live';
    } else if (now > end.getTime()) {
      computedStatus = 'completed';
    }

    const compId = `arena-user-${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const compSlug = trimmedTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

    const newComp: ArenaCompetition = {
      id: compId,
      slug: compSlug || compId,
      title: trimmedTitle,
      subtitle: data.subtitle?.trim() || "Community Competition",
      category: data.category || 'epic-fail',
      status: computedStatus,
      description: data.description.trim(),
      coverImage: "/og-creatorx.svg",
      startDate: start.toISOString(),
      endDate: end.toISOString(),
      eligibility: data.eligibility?.trim() || "Open to all Creator X community members.",
      rules: data.rules.filter(r => r.trim()),
      judgingCriteria: ["Community votes and creative timing."],
      prizePool: data.prizePool?.trim() || "Hall of Fame Recognition & Community Spotlight",
      prizeDetails: [
        {
          place: "1st Place Champion",
          reward: "Hall of Fame Feature",
          description: "Top community honors and verified listing in Hall of Fame."
        }
      ],
      entryInstructions: ["Record or upload your video and enter via the Arena."],
      entriesCount: 0,
      totalVotes: 0,
      isSample: false
    };

    setCompetitions(prev => [newComp, ...prev]);

    // Sync to Supabase if table exists
    try {
      supabase.from('arena_competitions').insert({
        id: newComp.id,
        title: newComp.title,
        slug: newComp.slug,
        description: newComp.description,
        status: newComp.status,
        start_date: newComp.startDate,
        end_date: newComp.endDate,
        creator_id: currentUser?.uid
      }).then(() => {});
    } catch {}

    return {
      success: true,
      message: `Competition "${trimmedTitle}" published successfully!`,
      competition: newComp
    };
  };

  // Publish new video or photo post (strictly verifies upload + DB save before updating feed state)
  const publishVideo = async (data: {
    videoUrl: string;
    thumbnailUrl?: string;
    mediaType?: 'video' | 'image';
    caption: string;
    hashtags: string[];
    category: any;
    competitionId?: string | null;
    arenaCategory?: any;
    durationSeconds?: number;
    aspectRatio?: '9:16' | '16:9' | '1:1';
    entryTitle?: string;
    soundId?: string;
    soundTitle?: string;
    soundArtist?: string;
    soundCoverUrl?: string;
    soundAudioUrl?: string;
    soundTrimStart?: number;
    originalAudioVolume?: number;
    musicVolume?: number;
    editorPreset?: string;
    editorBakedAudio?: boolean;
    isOriginalAudio?: boolean;
    visibility?: 'public' | 'followers' | 'private';
    allowComments?: boolean;
    idempotencyId?: string;
    existingVideoUrl?: string;
    existingThumbnailUrl?: string;
    onUploadProgress?: (pct: number) => void;
    onStatusChange?: (status: string) => void;
  }): Promise<{
    success: boolean;
    videoId: string;
    entryId?: string;
    uploadedVideoUrl?: string;
    uploadedThumbnailUrl?: string;
    message: string;
  }> => {
    if (!currentUser || currentUser.uid.startsWith('guest_')) {
      openAuthModal('login');
      return {
        success: false,
        videoId: '',
        message: 'Please sign in to publish videos or photos on Creator X.'
      };
    }

    const newVideoId =
      data.idempotencyId && data.idempotencyId.trim().length > 0
        ? data.idempotencyId.trim()
        : `vid_cx_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const activeUid = currentUser.uid;
    const activeUsername = currentUser.username || 'creator';
    const activeName = currentUser.name || 'Creator X User';
    const activeAvatar = currentUser.avatarUrl || '/avatar-default.svg';

    const defaultExt = data.mediaType === 'image' ? 'jpg' : 'webm';
    let persistedVideoUrl =
      data.existingVideoUrl && !data.existingVideoUrl.startsWith('blob:') && !data.existingVideoUrl.startsWith('data:')
        ? data.existingVideoUrl
        : '';
    let persistedThumbUrl: string | undefined =
      data.existingThumbnailUrl &&
      !data.existingThumbnailUrl.startsWith('blob:') &&
      !data.existingThumbnailUrl.startsWith('data:')
        ? data.existingThumbnailUrl
        : undefined;

    try {
      if (!persistedVideoUrl) {
        data.onStatusChange?.(data.mediaType === 'image' ? 'Uploading photo...' : 'Uploading video...');
        persistedVideoUrl = await uploadCreatorMedia(data.videoUrl, newVideoId, defaultExt, (p) => {
          data.onUploadProgress?.(Math.min(78, Math.round(p * 0.78)));
        });
      } else {
        data.onUploadProgress?.(78);
      }
      if (!persistedThumbUrl) {
        if (data.thumbnailUrl) {
          data.onStatusChange?.('Uploading cover...');
          persistedThumbUrl = await uploadCreatorMedia(data.thumbnailUrl, `${newVideoId}_thumb`, 'jpg');
        } else if (data.mediaType === 'image') {
          persistedThumbUrl = persistedVideoUrl;
        }
      }
    } catch (uploadErr: any) {
      return {
        success: false,
        videoId: newVideoId,
        uploadedVideoUrl: persistedVideoUrl || undefined,
        uploadedThumbnailUrl: persistedThumbUrl,
        message: uploadErr?.message || 'Upload failed. Please verify your connection and retry.'
      };
    }

    if (!persistedVideoUrl || persistedVideoUrl.startsWith('blob:')) {
      return {
        success: false,
        videoId: newVideoId,
        message: 'Media upload did not return a valid storage URL. Please try again.'
      };
    }

    data.onStatusChange?.('Processing & saving post...');
    data.onUploadProgress?.(85);
    const resolvedVisibility = data.visibility || 'public';

    const newVideo: CreatorVideo = {
      id: newVideoId,
      creatorId: activeUid,
      creatorUsername: activeUsername,
      creatorName: activeName,
      creatorAvatar: activeAvatar,
      creatorBio: currentUser?.bio || "Creating on Creator X",
      videoUrl: persistedVideoUrl,
      thumbnailUrl: persistedThumbUrl,
      mediaType: data.mediaType || 'video',
      caption: data.caption,
      hashtags: data.hashtags,
      category: data.category || 'general',
      arenaCategory: data.arenaCategory || null,
      competitionId: resolvedVisibility === 'private' ? null : data.competitionId || null,
      likesCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      viewsCount: 0,
      visibility: resolvedVisibility,
      allowComments: data.allowComments ?? true,
      isLiked: false,
      isFollowing: false,
      createdAt: new Date().toISOString(),
      durationSeconds: data.durationSeconds || 15,
      aspectRatio: data.aspectRatio || '9:16',
      soundId: data.soundId,
      soundTitle: data.soundTitle,
      soundArtist: data.soundArtist,
      soundCoverUrl: data.soundCoverUrl,
      soundAudioUrl: data.soundAudioUrl,
      soundTrimStart: data.soundTrimStart,
      originalAudioVolume: data.originalAudioVolume,
      musicVolume: data.musicVolume,
      editorPreset: data.editorPreset,
      editorBakedAudio: data.editorBakedAudio,
      isOriginalAudio: data.isOriginalAudio ?? !data.soundId,
      isSample: false
    };

    const { client: dbClient, accessToken } = await getAuthenticatedSupabaseClient(authSessionToken);
    const supabaseReachable = await isBrowserSupabaseReachable().catch(() => false);

    let savedVideoToDb = false;
    let videoDbErrMsg = '';

    if (supabaseReachable && accessToken) {
      const basePayload = {
        id: newVideo.id,
        creator_id: currentUser.uid,
        creator_username: newVideo.creatorUsername,
        creator_name: newVideo.creatorName,
        creator_avatar: newVideo.creatorAvatar,
        video_url: newVideo.videoUrl,
        thumbnail_url: newVideo.thumbnailUrl || null,
        caption: newVideo.caption,
        hashtags: newVideo.hashtags,
        category: newVideo.category,
        arena_category: newVideo.arenaCategory,
        competition_id: newVideo.competitionId,
        visibility: resolvedVisibility,
        sound_id: newVideo.soundId || null,
        sound_title: newVideo.soundTitle || null,
        sound_artist: newVideo.soundArtist || null,
        duration_seconds: newVideo.durationSeconds,
        aspect_ratio: newVideo.aspectRatio,
        is_sample: false
      };
      let { error: vidErr } = await dbClient
        .from('creator_videos')
        .upsert(
          {
            ...basePayload,
            media_type: newVideo.mediaType || 'video',
            allow_comments: newVideo.allowComments ?? true,
            sound_cover_url: newVideo.soundCoverUrl || null,
            sound_audio_url: newVideo.soundAudioUrl || null,
            sound_trim_start: newVideo.soundTrimStart ?? 0,
            original_audio_volume: newVideo.originalAudioVolume ?? 100,
            music_volume: newVideo.musicVolume ?? 75,
            editor_baked_audio: newVideo.editorBakedAudio ?? false
          },
          { onConflict: 'id' }
        );
      if (vidErr && (vidErr.code === '42703' || vidErr.code === 'PGRST204' || vidErr.message?.toLowerCase().includes('column'))) {
        ({ error: vidErr } = await dbClient.from('creator_videos').upsert(basePayload, { onConflict: 'id' }));
      }
      if (!vidErr) {
        savedVideoToDb = true;
      } else {
        videoDbErrMsg = vidErr.message || 'Database insert failed';
      }
    }

    const contentAction = resolvedVisibility === 'private' ? 'save_private' : 'publish_video';
    const serverSyncRes = await syncServerContent(contentAction, newVideo);
    if (!savedVideoToDb && serverSyncRes.success) {
      savedVideoToDb = true;
    } else if (!savedVideoToDb && !serverSyncRes.success) {
      videoDbErrMsg = serverSyncRes.error || videoDbErrMsg || 'Could not save post record to database.';
    }

    if (!savedVideoToDb) {
      return {
        success: false,
        videoId: newVideoId,
        uploadedVideoUrl: persistedVideoUrl,
        uploadedThumbnailUrl: persistedThumbUrl,
        message: `Your media uploaded, but saving the post to the database failed: ${videoDbErrMsg}`
      };
    }

    data.onUploadProgress?.(92);

    let createdEntryId: string | undefined;
    let newEntry: CompetitionEntry | null = null;

    if (data.competitionId && resolvedVisibility !== 'private') {
      data.onStatusChange?.('Submitting to Arena...');
      const entryId = `entry_${newVideoId}`;
      createdEntryId = entryId;
      newEntry = {
        id: entryId,
        competitionId: data.competitionId,
        videoId: newVideoId,
        creatorId: activeUid,
        creatorUsername: activeUsername,
        creatorName: activeName,
        creatorAvatar: activeAvatar,
        videoUrl: persistedVideoUrl,
        thumbnailUrl: persistedThumbUrl,
        title: (data.entryTitle || data.caption || "Arena Submission").slice(0, 60),
        caption: data.caption,
        submittedAt: new Date().toISOString(),
        votesCount: 0,
        upvotesCount: 0,
        hasVoted: false,
        status: "approved"
      };

      let savedEntryToDb = false;
      let entryDbErrMsg = '';
      if (supabaseReachable && accessToken) {
        const { error: entryErr } = await dbClient
          .from('competition_entries')
          .upsert(
            {
              id: newEntry.id,
              competition_id: newEntry.competitionId,
              video_id: newEntry.videoId,
              creator_id: currentUser.uid,
              creator_username: newEntry.creatorUsername,
              creator_name: newEntry.creatorName,
              creator_avatar: newEntry.creatorAvatar,
              video_url: newEntry.videoUrl,
              thumbnail_url: newEntry.thumbnailUrl || null,
              title: newEntry.title,
              caption: newEntry.caption,
              votes_count: 0,
              status: 'approved'
            },
            { onConflict: 'id' }
          );
        if (!entryErr) {
          savedEntryToDb = true;
        } else {
          entryDbErrMsg = entryErr.message || 'Arena entry database insert failed';
        }
      }

      const entrySyncRes = await syncServerContent('add_entry', newEntry);
      if (!savedEntryToDb && entrySyncRes.success) {
        savedEntryToDb = true;
      } else if (!savedEntryToDb && !entrySyncRes.success) {
        entryDbErrMsg = entrySyncRes.error || entryDbErrMsg || 'Could not submit Arena entry.';
      }

      if (!savedEntryToDb) {
        return {
          success: false,
          videoId: newVideoId,
          uploadedVideoUrl: persistedVideoUrl,
          uploadedThumbnailUrl: persistedThumbUrl,
          message: `Post saved, but submitting to the Arena failed: ${entryDbErrMsg}`
        };
      }
    }

    data.onUploadProgress?.(100);

    if (resolvedVisibility === 'private') {
      setPrivateVideos(prev => (prev.some(v => v.id === newVideo.id) ? prev : [newVideo, ...prev]));
    } else {
      setVideos(prev => (prev.some(v => v.id === newVideo.id) ? prev : [newVideo, ...prev]));
    }

    if (data.soundId) {
      recordSoundUsage(data.soundId);
      setSounds(prev => prev.map(s => (s.id === data.soundId ? { ...s, usageCount: (s.usageCount || 0) + 1 } : s)));
    }

    if (newEntry && data.competitionId) {
      setCompetitionEntries(prev => (prev.some(e => e.id === newEntry!.id) ? prev : [newEntry!, ...prev]));
      setCompetitions(prev => prev.map(c => {
        if (c.id === data.competitionId) {
          return { ...c, entriesCount: (c.entriesCount || 0) + 1 };
        }
        return c;
      }));
    }

    return {
      success: true,
      videoId: newVideoId,
      entryId: createdEntryId,
      uploadedVideoUrl: persistedVideoUrl,
      uploadedThumbnailUrl: persistedThumbUrl,
      message: "Published successfully! It is now live in the Creator X feed."
    };
  };

  // Submit Report
  const submitReport = (report: Omit<ContentReport, 'id' | 'reportedAt'>) => {
    const fullReport: ContentReport = {
      ...report,
      id: `rep_${Date.now()}`,
      reportedAt: new Date().toISOString(),
      reporterId: currentUser?.uid
    };

    const existingReports = safeGetStorage<ContentReport[]>("creatorx_reports", []);
    safeSetStorage("creatorx_reports", [fullReport, ...existingReports]);

    // Persist report via server API endpoint
    fetch('/api/report', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(authSessionToken ? { Authorization: `Bearer ${authSessionToken}` } : {})
      },
      body: JSON.stringify(fullReport)
    }).catch(() => {});

    // Also send to Supabase if table exists
    try {
      supabase.from('content_reports').insert({
        id: fullReport.id,
        target_type: fullReport.targetType,
        target_id: fullReport.targetId,
        target_title: fullReport.targetTitle || '',
        target_creator_handle: fullReport.targetCreatorHandle || '',
        reason: fullReport.reason,
        details: fullReport.details,
        reporter_id: fullReport.reporterId
      }).then(() => {}, () => {});
    } catch (e) {}
  };

  // Block User
  const blockUser = (userId: string) => {
    if (!blockedUsers.includes(userId)) {
      const next = [...blockedUsers, userId];
      setBlockedUsers(next);
      safeSetStorage("creatorx_blocked_users", next);
    }
  };

  // Unblock User
  const unblockUser = (userId: string) => {
    const next = blockedUsers.filter(id => id !== userId);
    setBlockedUsers(next);
    safeSetStorage("creatorx_blocked_users", next);
  };

  // Get Creator by ID or Username
  const getCreatorById = (id: string): CreatorProfileData | null => {
    const cleanLookup = (id || '').replace(/^@+/, '');
    const lowerLookup = cleanLookup.toLowerCase();
    if (
      currentUser &&
      (currentUser.uid === id ||
        (currentUser.username && currentUser.username.toLowerCase() === lowerLookup))
    ) {
      const ownVideos = videos.filter(
        v => v.creatorId === currentUser.uid || (currentUser.username && v.creatorUsername === currentUser.username)
      );
      const realLikes = ownVideos.reduce((sum, v) => sum + (v.likesCount || 0), 0);
      const realFollowers = safeGetStorage<number>(`creatorx_followers_count_${currentUser.uid}`, 0);
      return {
        id: currentUser.uid,
        username: currentUser.username || "creator",
        displayName: currentUser.name || "Creator",
        avatar: currentUser.avatarUrl || '/avatar-default.svg',
        bio: currentUser.bio || "Creating on Creator X.",
        followersCount: realFollowers,
        followingCount: followedCreatorIds.length,
        likesTotal: realLikes,
        isFollowing: false,
        achievements: []
      };
    }
    const found = creators.find(
      c => c.id === id || c.username.toLowerCase() === lowerLookup
    );
    if (found) {
      return {
        ...found,
        isFollowing: followedCreatorIds.includes(found.id) || followedCreatorIds.includes(found.username)
      };
    }
    return null;
  };

  // Search public creators on the server (bypasses initial 60-creator limit & strict table RLS safely)
  const searchCreatorsRemote = async (query: string): Promise<CreatorProfileData[]> => {
    const clean = (query || '').trim().replace(/^@+/, '');
    if (!clean) return [];
    try {
      const res = await fetch(`/api/creator/content?searchUsers=${encodeURIComponent(clean)}`, {
        method: 'GET',
        credentials: 'same-origin'
      });
      if (!res.ok) return [];
      const data = await res.json().catch(() => null);
      if (!data?.success || !Array.isArray(data.creators)) return [];
      const remoteCreators = (data.creators as CreatorProfileData[]).filter(
        c => c?.id && !SAMPLE_CREATOR_IDS.has(c.id)
      );
      if (remoteCreators.length > 0) {
        setCreators(prev => {
          const map = new Map<string, CreatorProfileData>();
          for (const c of prev) {
            if (c?.id) map.set(c.id, c);
          }
          for (const rc of remoteCreators) {
            if (rc?.id) map.set(rc.id, { ...(map.get(rc.id) || {}), ...rc });
          }
          return Array.from(map.values());
        });
      }
      return remoteCreators;
    } catch {
      return [];
    }
  };

  // Fetch a specific public creator profile + their public posts by @handle or ID
  const fetchPublicProfile = async (
    handleOrId: string
  ): Promise<{ creator: CreatorProfileData | null; videos: CreatorVideo[] }> => {
    const clean = (handleOrId || '').trim().replace(/^@+/, '');
    if (!clean) return { creator: null, videos: [] };
    try {
      const res = await fetch(`/api/creator/content?profileHandle=${encodeURIComponent(clean)}`, {
        method: 'GET',
        credentials: 'same-origin'
      });
      if (!res.ok) return { creator: null, videos: [] };
      const data = await res.json().catch(() => null);
      if (!data?.success || !data.creator?.id) return { creator: null, videos: [] };
      const remoteCreator = data.creator as CreatorProfileData;
      const remoteVideos = (Array.isArray(data.videos) ? data.videos : []).filter(
        (v: CreatorVideo) => v?.id && !v.isSample && !SAMPLE_VIDEO_IDS.has(v.id)
      );
      if (!SAMPLE_CREATOR_IDS.has(remoteCreator.id)) {
        setCreators(prev => {
          const map = new Map<string, CreatorProfileData>();
          for (const c of prev) {
            if (c?.id) map.set(c.id, c);
          }
          map.set(remoteCreator.id, { ...(map.get(remoteCreator.id) || {}), ...remoteCreator });
          return Array.from(map.values());
        });
      }
      if (remoteVideos.length > 0) {
        setVideos(prev => {
          const map = new Map<string, CreatorVideo>();
          for (const v of prev) {
            if (v?.id) map.set(v.id, v);
          }
          for (const rv of remoteVideos) {
            if (rv?.id && !map.has(rv.id)) map.set(rv.id, rv);
          }
          return Array.from(map.values()).sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
        });
      }
      return { creator: remoteCreator, videos: remoteVideos };
    } catch {
      return { creator: null, videos: [] };
    }
  };

  // Update profile & propagate avatar/identity across feed, private videos, Arena, comments, creators, and DMs
  const updateCurrentUserProfile = (updates: { displayName?: string; bio?: string; avatar?: string; username?: string }) => {
    if (!currentUser) {
      openAuthModal('login');
      return;
    }

    const hasAvatarUpdate = updates.avatar !== undefined;
    const rawAvatarUpdate = hasAvatarUpdate ? updates.avatar!.trim() : '';
    const isRemovingAvatar = hasAvatarUpdate && (rawAvatarUpdate === '' || rawAvatarUpdate === '/avatar-default.svg');
    const nextAvatarUrl = hasAvatarUpdate
      ? (isRemovingAvatar ? '' : rawAvatarUpdate)
      : (currentUser.avatarUrl || '');
    const displayAvatarUrl = nextAvatarUrl || '/avatar-default.svg';

    const updated: UserProfile = {
      ...currentUser,
      name: updates.displayName !== undefined && updates.displayName.trim() ? updates.displayName.trim() : currentUser.name,
      username: updates.username !== undefined && updates.username.trim() ? updates.username.trim() : currentUser.username,
      bio: updates.bio !== undefined ? updates.bio : currentUser.bio,
      avatarUrl: nextAvatarUrl
    };
    setCurrentUser(updated);

    const matchesUser = (id?: string, handle?: string) =>
      id === updated.uid || (Boolean(currentUser.username) && handle === currentUser.username);

    setCreators(prev => prev.map(c =>
      matchesUser(c.id, c.username)
        ? {
            ...c,
            displayName: updated.name,
            username: updated.username || c.username,
            bio: updated.bio || c.bio,
            avatar: displayAvatarUrl
          }
        : c
    ));

    setVideos(prev => prev.map(v =>
      matchesUser(v.creatorId, v.creatorUsername)
        ? {
            ...v,
            creatorName: updated.name,
            creatorUsername: updated.username || v.creatorUsername,
            creatorAvatar: displayAvatarUrl
          }
        : v
    ));

    setPrivateVideos(prev => prev.map(v =>
      matchesUser(v.creatorId, v.creatorUsername)
        ? {
            ...v,
            creatorName: updated.name,
            creatorUsername: updated.username || v.creatorUsername,
            creatorAvatar: displayAvatarUrl
          }
        : v
    ));

    setCompetitionEntries(prev => prev.map(e =>
      matchesUser(e.creatorId, e.creatorUsername)
        ? {
            ...e,
            creatorName: updated.name,
            creatorUsername: updated.username || e.creatorUsername,
            creatorAvatar: displayAvatarUrl
          }
        : e
    ));

    setComments(prev => {
      const next: Record<string, VideoComment[]> = {};
      for (const [vidId, list] of Object.entries(prev)) {
        next[vidId] = list.map(c =>
          c.userId === updated.uid
            ? { ...c, userName: updated.name, userAvatar: displayAvatarUrl }
            : c
        );
      }
      return next;
    });

    setDirectMessages(prev => {
      const next = prev.map(m =>
        m.senderId === updated.uid
          ? {
              ...m,
              senderName: updated.name,
              senderUsername: updated.username || m.senderUsername,
              senderAvatar: displayAvatarUrl
            }
          : m
      );
      safeSetStorage("creatorx_direct_messages", next);
      return next;
    });

    // Sync to server auth store (cookie OR Bearer token), creator content store, and Supabase
    if (!updated.uid.startsWith('guest_')) {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authSessionToken) {
        headers['Authorization'] = `Bearer ${authSessionToken}`;
      }
      fetch('/api/auth/profile', {
        method: 'POST',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify({
          name: updated.name,
          username: updated.username,
          bio: updated.bio,
          avatarUrl: nextAvatarUrl
        })
      }).catch(() => {});

      syncServerContent('sync_author', {
        uid: updated.uid,
        name: updated.name,
        username: updated.username,
        avatarUrl: nextAvatarUrl
      });

      if (isSupabaseConfigured) {
        try {
          supabase.auth.updateUser({
            data: {
              name: updated.name,
              username: updated.username,
              bio: updated.bio,
              avatar_url: nextAvatarUrl
            }
          }).catch(() => {});

          dbUpsertProfile(updated).catch(() => {});
          supabase
            .from('creator_videos')
            .update({ creator_avatar: displayAvatarUrl })
            .eq('creator_id', updated.uid)
            .then(() => {}, () => {});
          supabase
            .from('competition_entries')
            .update({ creator_avatar: displayAvatarUrl })
            .eq('creator_id', updated.uid)
            .then(() => {}, () => {});
        } catch (e) {}
      }
    }
  };

  // Logout — clear session credentials and active private/draft/account state cleanly
  const logout = () => {
    setAuthSessionToken(null);
    clearPendingCreateMedia(true);
    setPrivateVideos([]);
    setDrafts([]);
    setEditingDraft(null);
    setMonetizationData(DEFAULT_MONETIZATION_STATE);
    setVerificationData({ status: 'not_applied' });
    setProfileVisits(0);
    setDirectMessages([]);
    try {
      localStorage.removeItem("creatorx_private_videos");
      localStorage.removeItem("creatorx_drafts");
      localStorage.removeItem("creatorx_monetization_data");
      localStorage.removeItem("creatorx_verification_data");
      localStorage.removeItem("creatorx_direct_messages");
      localStorage.removeItem("creatorx_mobile_pending_checkout");
    } catch {}
    try {
      sessionStorage.removeItem("creatorx_mobile_pending_checkout");
    } catch {}
    fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {});
    if (isSupabaseConfigured) {
      try {
        supabase.auth.signOut().catch(() => {});
      } catch (e) {}
    }
    setCurrentUser(null);
  };

  return (
    <CreatorXContext.Provider
      value={{
        currentTab,
        setCurrentTab,
        viewingCreatorId,
        setViewingCreatorId,
        selectedCompetitionId,
        setSelectedCompetitionId,
        selectedGuideSlug,
        setSelectedGuideSlug,
        targetCompetitionForCreate,
        setTargetCompetitionForCreate,
        previousTabBeforeCreate,
        closeCreateFlow,
        createInitialStage,
        openGoLive,
        openCreateStudio,
        requestedInboxSection,
        setRequestedInboxSection,
        requestedProfileModal,
        setRequestedProfileModal,
        deviceMediaLibrary,
        setDeviceMediaLibrary,
        pendingCreateMedia,
        setPendingCreateMedia,
        createPickerError,
        setCreatePickerError,
        openCreatePicker,
        addMediaFilesToCreate,
        clearPendingCreateMedia,

        // Feed Filter
        feedFilter,
        setFeedFilter,

        // Sounds & Music Discovery
        sounds,
        addUploadedSound,
        rememberSound,
        refreshMusicCatalogue,
        musicProviderNotice,
        activeSound,
        setActiveSound,
        savedSoundIds,
        toggleSaveSound,
        selectedSoundForCreate,
        setSelectedSoundForCreate,
        getSoundById,

        // Direct Messages
        directMessages,
        sendDirectMessage,
        markDirectMessagesRead,
        activeDirectChatId,
        setActiveDirectChatId,

        videos: filterPublicVideos(videos, blockedUsers, currentUser, followedCreatorIds),
        isAppInitializing,
        finishAppInitializing,
        feedLoading,
        feedError,
        feedHasMore,
        loadingMoreVideos,
        refreshFeed,
        loadMoreVideos,
        activeVideoIndex,
        setActiveVideoIndex,
        isMuted,
        setIsMuted,
        playVideoById,
        requestedVideoId,
        clearRequestedVideo,

        competitions,
        setCompetitions,
        competitionEntries,
        setCompetitionEntries,
        participantVotes,
        competitionVotes,
        hasVotedInCompetition,
        getVotedEntryForCompetition,
        voteParticipant,
        createCompetition,
        voteForCompetitionEntry,

        likeVideo,
        followCreator,
        followedCreatorIds,
        likedVideoIds,
        votedEntryIds,

        savedVideoIds,
        toggleSaveVideo,
        privateVideos,
        drafts,
        saveVideoAsDraft,
        saveVideoAsPrivate,
        publishDraft,
        deleteDraft,
        deleteVideo,
        makePrivateVideoPublic,
        makePublicVideoPrivate,
        updateVideoCategory,
        editingDraft,
        setEditingDraft,

        privacySettings,
        updatePrivacySettings,
        monetizationData,
        applyForMonetization,
        savePayoutSettings,
        requestMonetizationPayout,
        profileVisits,
        recordVideoView,
        recordProfileVisit,
        syncServerContent,
        verificationData,
        submitVerificationApplication,
        cancelPaidVerification,

        comments,
        activeCommentsVideoId,
        setActiveCommentsVideoId,
        addComment,
        likeComment,

        activeShareVideo,
        setActiveShareVideo,
        shareVideo,
        incrementShareCount,
        activeReportTarget,
        setActiveReportTarget,
        submitReport,
        blockUser,
        unblockUser,
        blockedUsers,

        creators,
        getCreatorById,
        searchCreatorsRemote,
        fetchPublicProfile,
        updateCurrentUserProfile,

        uploadCreatorMedia,
        publishVideo,

        currentUser,
        setCurrentUser,
        authSessionToken,
        setAuthSessionToken,
        recentAccounts,
        removeRecentAccount,
        recentSearches,
        addRecentSearch,
        removeRecentSearch,
        clearRecentSearches,
        authModalOpen,
        setAuthModalOpen,
        authModalMode,
        setAuthModalMode,
        authModalPrefillEmail,
        authModalNotice,
        setAuthModalNotice,
        openAuthModal,
        logout
      }}
    >
      <input
        ref={nativeCreateInputRef}
        type="file"
        accept={nativePickerAccept}
        multiple
        onChange={handleNativeCreateFilesPicked}
        className="fixed -top-24 -left-24 w-px h-px opacity-0 pointer-events-none"
        tabIndex={-1}
        aria-hidden="true"
      />
      {children}
    </CreatorXContext.Provider>
  );
};

export const useCreatorX = () => {
  const context = useContext(CreatorXContext);
  if (!context) {
    throw new Error("useCreatorX must be used within a CreatorXProvider");
  }
  return context;
};
