import React, { useState, useRef, useEffect } from 'react';
import { 
  ArrowLeft, 
  Menu, 
  Share2, 
  X, 
  Lock, 
  Bookmark, 
  Heart, 
  FileText, 
  LayoutGrid, 
  Play, 
  Pause,
  Check, 
  Video as VideoIcon,
  Trash2,
  Edit3,
  Globe,
  Volume2,
  VolumeX,
  Camera,
  Flag,
  Loader2
} from 'lucide-react';
import { useCreatorX } from '../../services/creatorxState';
import { CreatorVideo, VideoDraft } from '../../types';
import { CreatorMenuDrawer, MenuModalType } from '../../components/creatorx/profile/CreatorMenuDrawer';
import { CreatorStudioModal } from '../../components/creatorx/profile/CreatorStudioModal';
import { CreatorAnalyticsModal } from '../../components/creatorx/profile/CreatorAnalyticsModal';
import { MonetizationModal } from '../../components/creatorx/profile/MonetizationModal';
import { VerificationModal } from '../../components/creatorx/profile/VerificationModal';
import { RewardsModal } from '../../components/creatorx/profile/RewardsModal';
import { CompetitionHistoryModal } from '../../components/creatorx/profile/CompetitionHistoryModal';
import { AccountSettingsModal } from '../../components/creatorx/profile/AccountSettingsModal';
import { HelpSupportModal } from '../../components/creatorx/profile/HelpSupportModal';
import { VerifiedBadge } from '../../components/creatorx/VerifiedBadge';
import { ProfilePhotoModal, AvatarDisplayShape } from '../../components/creatorx/profile/ProfilePhotoModal';
import { AdminMusicModal } from '../../components/creatorx/profile/AdminMusicModal';
import { SignedOutWelcomeView } from '../../components/creatorx/SignedOutWelcomeView';
import { deriveCreatorCategories } from '../../utils/publicContent';

const FALLBACK_AVATAR = '/avatar-default.svg';

function isDefaultPlaceholderAvatar(url?: string): boolean {
  const trimmed = (url || '').trim();
  return !trimmed || trimmed === FALLBACK_AVATAR;
}

const GridVideoPreview: React.FC<{ thumbnailUrl?: string; videoUrl: string; alt: string; className?: string }> = ({
  thumbnailUrl,
  videoUrl,
  alt,
  className = 'w-full h-full object-cover'
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (thumbnailUrl && !imgFailed) {
    return (
      <img
        src={thumbnailUrl}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={className}
      />
    );
  }

  return (
    <video
      src={videoUrl}
      muted
      playsInline
      preload="metadata"
      className={className}
    />
  );
};

function formatCompactCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(n);
}

export const ProfileScreen: React.FC = () => {
  const { 
    currentUser, 
    creators,
    viewingCreatorId, 
    setViewingCreatorId, 
    getCreatorById, 
    fetchPublicProfile,
    followCreator, 
    followedCreatorIds, 
    videos, 
    playVideoById,
    updateCurrentUserProfile,
    likedVideoIds,
    savedVideoIds,
    privateVideos,
    drafts,
    deleteDraft,
    publishDraft,
    deleteVideo,
    makePrivateVideoPublic,
    updateVideoCategory,
    setEditingDraft,
    setCurrentTab,
    setActiveDirectChatId,
    verificationData,
    openAuthModal,
    recentAccounts,
    removeRecentAccount,
    blockedUsers,
    unblockUser,
    setActiveReportTarget,
    recordProfileVisit,
    openCreatePicker,
    requestedProfileModal,
    setRequestedProfileModal
  } = useCreatorX();

  const [activeTab, setActiveTab] = useState<'videos' | 'private' | 'saved' | 'liked' | 'drafts'>('videos');

  // Menu Drawer & Modals State
  const [isMenuDrawerOpen, setIsMenuDrawerOpen] = useState(false);
  const [activeMenuModal, setActiveMenuModal] = useState<MenuModalType>(null);
  const [accountSettingsSection, setAccountSettingsSection] = useState<'index' | 'privacy' | 'account' | 'security' | 'notifications'>('index');

  // Edit Profile Modal & Profile Photo Cropper
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [isPhotoModalOpen, setIsPhotoModalOpen] = useState(false);
  const [photoCropSource, setPhotoCropSource] = useState<string>('');
  const [avatarShape, setAvatarShape] = useState<AvatarDisplayShape>('circle');
  const [pendingAvatarShape, setPendingAvatarShape] = useState<AvatarDisplayShape>('circle');
  const [editName, setEditName] = useState(currentUser?.name || '');
  const [editBio, setEditBio] = useState(currentUser?.bio || '');
  const [editAvatar, setEditAvatar] = useState('');
  const [editUsername, setEditUsername] = useState(currentUser?.username || '');
  const [editError, setEditError] = useState<string | null>(null);

  useEffect(() => {
    const key = `creatorx_avatar_shape_${currentUser?.uid || 'guest'}`;
    try {
      const saved = localStorage.getItem(key);
      const next: AvatarDisplayShape = saved === 'square' ? 'square' : 'circle';
      setAvatarShape(next);
      setPendingAvatarShape(next);
    } catch {
      setAvatarShape('circle');
      setPendingAvatarShape('circle');
    }
  }, [currentUser?.uid]);

  // Share Feedback Toast
  const [shareFeedback, setShareFeedback] = useState(false);

  // Following / Followers interactive list modal
  const [connectionsModalTab, setConnectionsModalTab] = useState<'following' | 'followers' | null>(null);

  // In-app delete draft confirmation
  const [pendingDeleteDraftId, setPendingDeleteDraftId] = useState<string | null>(null);

  // Interactive Private Video Player
  const [activePrivateVideo, setActivePrivateVideo] = useState<CreatorVideo | null>(null);
  const [isPrivatePlaying, setIsPrivatePlaying] = useState(true);
  const [isPrivateMuted, setIsPrivateMuted] = useState(false);
  const [confirmDeletePrivateId, setConfirmDeletePrivateId] = useState<string | null>(null);
  const privateVideoRef = useRef<HTMLVideoElement | null>(null);

  // Horizontal swipe gesture across profile content tabs
  const swipeStartX = useRef<number>(0);
  const swipeStartY = useRef<number>(0);

  // Determine if viewing own profile or another creator's
  const isAuthenticated = Boolean(currentUser && !currentUser.uid.startsWith('guest_'));
  const isViewingSelf =
    !viewingCreatorId ||
    (currentUser !== null &&
      (viewingCreatorId === currentUser.uid ||
        (Boolean(currentUser.username) &&
          viewingCreatorId.replace(/^@+/, '').toLowerCase() === currentUser.username.toLowerCase())));
  const targetCreator = !isViewingSelf ? getCreatorById(viewingCreatorId!) : null;
  const selfProfileData = isViewingSelf && isAuthenticated && currentUser ? getCreatorById(currentUser.uid) : null;
  const [isLoadingRemoteProfile, setIsLoadingRemoteProfile] = useState(false);

  useEffect(() => {
    if (isViewingSelf || !viewingCreatorId) {
      setIsLoadingRemoteProfile(false);
      return;
    }
    if (targetCreator?.id) {
      setIsLoadingRemoteProfile(false);
      return;
    }
    let cancelled = false;
    setIsLoadingRemoteProfile(true);
    fetchPublicProfile(viewingCreatorId)
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setIsLoadingRemoteProfile(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isViewingSelf, viewingCreatorId, targetCreator?.id]);

  useEffect(() => {
    if (isViewingSelf && isAuthenticated && requestedProfileModal) {
      if (requestedProfileModal === 'privacy') {
        setAccountSettingsSection('index');
        setActiveMenuModal('privacy');
      } else {
        setActiveMenuModal(requestedProfileModal);
      }
      setRequestedProfileModal(null);
    }
  }, [isViewingSelf, isAuthenticated, requestedProfileModal, setRequestedProfileModal]);

  useEffect(() => {
    if (!isViewingSelf && targetCreator?.id) {
      recordProfileVisit(targetCreator.id);
    }
  }, [isViewingSelf, targetCreator?.id]);

  const displayName = isViewingSelf ? (currentUser?.name || 'Creator X') : (targetCreator?.displayName || 'Creator');
  const username = isViewingSelf ? (currentUser?.username || 'creator') : (targetCreator?.username || 'creator');
  const avatar = isViewingSelf ? (currentUser?.avatarUrl || FALLBACK_AVATAR) : (targetCreator?.avatar || FALLBACK_AVATAR);
  const bio = isViewingSelf ? (currentUser?.bio || '') : (targetCreator?.bio || '');
  const followersCount = isViewingSelf ? (selfProfileData?.followersCount ?? 0) : (targetCreator?.followersCount || 0);
  const followingCount = isViewingSelf ? followedCreatorIds.length : (targetCreator?.followingCount || 0);

  const isFollowing = !isViewingSelf && targetCreator
    ? (followedCreatorIds.includes(targetCreator.id) || followedCreatorIds.includes(targetCreator.username))
    : false;
  const isBlockedCreator = !isViewingSelf && targetCreator
    ? (blockedUsers.includes(targetCreator.id) || blockedUsers.includes(targetCreator.username))
    : false;

  const isVerifiedBadgeVisible = isViewingSelf
    ? Boolean(currentUser && verificationData?.status === 'approved')
    : Boolean(targetCreator?.isVerified);

  // Filter real public videos for this creator (exclude bundled samples)
  const creatorVideos = isViewingSelf
    ? (currentUser
        ? videos.filter((v) => !v.isSample && (v.creatorId === currentUser.uid || (currentUser.username && v.creatorUsername === currentUser.username)))
        : [])
    : videos.filter((v) => !v.isSample && (v.creatorId === targetCreator?.id || v.creatorUsername === targetCreator?.username));

  const realTotalLikes = creatorVideos.reduce((acc, v) => acc + (v.likesCount || 0), 0);
  const creatorCategories = deriveCreatorCategories(creatorVideos);
  const savedVideos = videos.filter((v) => savedVideoIds.includes(v.id));
  const likedVideos = videos.filter((v) => likedVideoIds.includes(v.id));

  const availableTabs: Array<'videos' | 'private' | 'saved' | 'liked' | 'drafts'> = isViewingSelf
    ? ['videos', 'private', 'saved', 'liked', 'drafts']
    : ['videos', 'liked'];

  const handleTouchStartTabs = (e: React.TouchEvent) => {
    swipeStartX.current = e.touches[0].clientX;
    swipeStartY.current = e.touches[0].clientY;
  };

  const handleTouchEndTabs = (e: React.TouchEvent) => {
    const dx = swipeStartX.current - e.changedTouches[0].clientX;
    const dy = swipeStartY.current - e.changedTouches[0].clientY;
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 55) {
      const idx = availableTabs.indexOf(activeTab);
      if (dx > 0 && idx < availableTabs.length - 1) {
        setActiveTab(availableTabs[idx + 1]);
      } else if (dx < 0 && idx > 0) {
        setActiveTab(availableTabs[idx - 1]);
      }
    }
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedUsername = editUsername.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
    if (!editName.trim()) {
      setEditError('Display name is required.');
      return;
    }
    if (cleanedUsername.length < 3) {
      setEditError('Username must contain at least 3 letters, numbers, or underscores.');
      return;
    }
    const trimmedAvatar = editAvatar.trim();
    if (
      trimmedAvatar &&
      !trimmedAvatar.startsWith('/api/media/file/') &&
      !trimmedAvatar.startsWith('https://') &&
      !trimmedAvatar.startsWith('http://') &&
      !trimmedAvatar.startsWith('data:image/')
    ) {
      setEditError('Photo URL must begin with https://, http://, or be an uploaded image.');
      return;
    }
    updateCurrentUserProfile({
      displayName: editName.trim(),
      bio: editBio.trim(),
      avatar: trimmedAvatar || FALLBACK_AVATAR,
      username: cleanedUsername
    });
    setAvatarShape(pendingAvatarShape);
    try {
      localStorage.setItem(`creatorx_avatar_shape_${currentUser?.uid || 'guest'}`, pendingAvatarShape);
    } catch {}
    setEditError(null);
    setIsEditingProfile(false);
  };

  const handleShareProfile = () => {
    const origin =
      typeof window !== 'undefined' && window.location.origin
        ? window.location.origin
        : 'https://creator-x-eosin.vercel.app';
    const url = `${origin}/@${username}`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url).catch(() => {});
    }
    setShareFeedback(true);
    setTimeout(() => setShareFeedback(false), 2000);
  };

  const handleEditDraft = (draft: VideoDraft) => {
    setEditingDraft(draft);
    setCurrentTab('create');
  };

  const handleOpenAccountSettingsSection = (sec: 'index' | 'privacy' | 'account' | 'security' | 'notifications') => {
    setAccountSettingsSection(sec);
    setActiveMenuModal('privacy');
  };

  const followedCreatorsList = creators.filter(
    (c) => followedCreatorIds.includes(c.id) || followedCreatorIds.includes(c.username)
  );

  return (
    <div className="h-full w-full bg-white text-black overflow-y-auto overflow-x-hidden pb-20 select-none">
      <div className="max-w-lg mx-auto min-h-full bg-white flex flex-col md:border-x md:border-neutral-100">
        {/* ============================================================== */}
        {/* 1. COMPACT TOP BAR (White, Blue, Black Creator X Identity) */}
        {/* ============================================================== */}
        <header className="sticky top-0 z-30 h-12 bg-white/95 backdrop-blur-md border-b border-neutral-100 px-3 sm:px-4 flex items-center justify-between shrink-0">
          <div className="flex items-center min-w-0">
            {!isViewingSelf ? (
              <button
                onClick={() => setViewingCreatorId(null)}
                className="flex items-center gap-1.5 min-h-[44px] px-1 text-xs font-semibold text-black hover:text-blue-600 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 stroke-[1.75]" />
                <span className="truncate">@{username}</span>
              </button>
            ) : (
              <span className="text-[15px] sm:text-base font-bold tracking-[0.08em] text-black uppercase pl-1 whitespace-nowrap">
                CREATOR <span className="text-red-600">X</span>
              </span>
            )}
          </div>

          {isViewingSelf && (
            <button
              onClick={() => setIsMenuDrawerOpen(true)}
              className="w-11 h-11 min-w-[44px] min-h-[44px] -mr-1.5 flex items-center justify-center rounded-full text-black hover:bg-neutral-100 transition-colors cursor-pointer shrink-0"
              title="Menu"
              aria-label="Open Menu"
            >
              <Menu className="w-[21px] h-[21px] text-neutral-900 stroke-[1.75]" />
            </button>
          )}
        </header>

        {/* Share Toast Feedback */}
        {shareFeedback && (
          <div className="fixed top-14 left-1/2 -translate-x-1/2 z-40 bg-blue-600 text-white text-xs font-semibold px-4 py-1.5 rounded-full shadow flex items-center gap-1.5 animate-in fade-in slide-in-from-top-2 duration-200">
            <Check className="w-3.5 h-3.5 text-white" />
            <span>Profile link copied</span>
          </div>
        )}

        {/* ============================================================== */}
        {/* UNAUTHENTICATED PROFILE GATE (Visitor View)                    */}
        {/* ============================================================== */}
        {isViewingSelf && !isAuthenticated ? (
          <SignedOutWelcomeView
            recentAccounts={recentAccounts}
            onLogin={(prefillEmail) =>
              openAuthModal('login', prefillEmail !== undefined ? { email: prefillEmail } : undefined)
            }
            onSignup={() => openAuthModal('signup')}
            onRemoveRecentAccount={removeRecentAccount}
          />
        ) : !isViewingSelf && !targetCreator ? (
          isLoadingRemoteProfile ? (
            <div className="flex-1 flex flex-col items-center justify-center px-6 py-20 text-center space-y-3">
              <Loader2 className="w-6 h-6 text-blue-600 animate-spin" />
              <p className="text-xs font-medium text-neutral-700">Loading profile...</p>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center px-6 py-16 text-center space-y-4">
              <h1 className="text-lg font-semibold text-black">Creator profile not found</h1>
              <p className="text-xs text-neutral-700 max-w-xs leading-relaxed">
                This creator profile may have been updated or is no longer available publicly.
              </p>
              <button
                type="button"
                onClick={() => {
                  setViewingCreatorId(null);
                  setCurrentTab('community');
                }}
                className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                Back to Community
              </button>
            </div>
          )
        ) : (
          <>
            {/* ============================================================== */}
            {/* 2. PROFILE IDENTITY & STATS (Minimal, balanced, zero cards) */}
            {/* ============================================================== */}
            <section className="px-4 pt-4 pb-3 flex flex-col items-center text-center">
              {/* Avatar (Interactive upload & crop when viewing own profile) */}
              <div className="relative">
                {isViewingSelf ? (
                  <button
                    type="button"
                    onClick={() => {
                      const raw = currentUser?.avatarUrl || avatar;
                      setPhotoCropSource(isDefaultPlaceholderAvatar(raw) ? '' : raw);
                      setPendingAvatarShape('circle');
                      setIsPhotoModalOpen(true);
                    }}
                    className="relative group cursor-pointer focus:outline-none rounded-full"
                    title="Update profile picture"
                    aria-label="Update profile picture"
                  >
                    <img
                      src={avatar}
                      alt={displayName}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).src = FALLBACK_AVATAR;
                      }}
                      className={`w-[88px] h-[88px] object-cover bg-neutral-100 rounded-full ${
                        isVerifiedBadgeVisible
                          ? 'ring-2 ring-blue-600 ring-offset-2'
                          : 'border border-neutral-200'
                      }`}
                    />
                    <span className="absolute -bottom-0.5 right-0 w-7 h-7 rounded-full bg-white text-neutral-900 border border-neutral-200 flex items-center justify-center shadow-sm group-hover:bg-neutral-50 transition-colors">
                      <Camera className="w-3.5 h-3.5 stroke-[1.75]" />
                    </span>
                  </button>
                ) : (
                  <img
                    src={avatar}
                    alt={displayName}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = FALLBACK_AVATAR;
                    }}
                    className={`w-[88px] h-[88px] rounded-full object-cover bg-neutral-100 ${
                      isVerifiedBadgeVisible
                        ? 'ring-2 ring-blue-600 ring-offset-2'
                        : 'border border-neutral-200'
                    }`}
                  />
                )}
                {isVerifiedBadgeVisible && !isViewingSelf && (
                  <div className="absolute bottom-0 right-0 bg-white p-0.5 rounded-full ring-2 ring-white">
                    <VerifiedBadge size="sm" />
                  </div>
                )}
              </div>

              {/* Name + Verification Badge + @username */}
              <div className="mt-2.5 flex flex-col items-center">
                <div className="flex items-center justify-center gap-1">
                  <h1 className="text-[16px] font-semibold text-black tracking-tight">{displayName}</h1>
                  {isVerifiedBadgeVisible && <VerifiedBadge size="sm" />}
                </div>
                <p className="text-[13px] font-medium text-neutral-900 mt-0.5">@{username}</p>
              </div>

              {/* Stats Row: Following | Followers | Likes */}
              <div className="mt-3.5 flex items-center justify-center gap-6 text-center">
                <button
                  type="button"
                  onClick={() => setConnectionsModalTab('following')}
                  className="min-w-[58px] min-h-[40px] cursor-pointer hover:opacity-70 transition-opacity"
                >
                  <p className="text-[15px] font-semibold text-black tabular-nums leading-tight">
                    {formatCompactCount(followingCount)}
                  </p>
                  <p className="text-[11px] text-neutral-900 font-medium mt-0.5">Following</p>
                </button>
                <div className="h-4 w-px bg-neutral-200" />
                <button
                  type="button"
                  onClick={() => setConnectionsModalTab('followers')}
                  className="min-w-[58px] min-h-[40px] cursor-pointer hover:opacity-70 transition-opacity"
                >
                  <p className="text-[15px] font-semibold text-black tabular-nums leading-tight">
                    {formatCompactCount(followersCount)}
                  </p>
                  <p className="text-[11px] text-neutral-900 font-medium mt-0.5">Followers</p>
                </button>
                <div className="h-4 w-px bg-neutral-200" />
                <div className="min-w-[58px]">
                  <p className="text-[15px] font-semibold text-black tabular-nums leading-tight">
                    {formatCompactCount(realTotalLikes)}
                  </p>
                  <p className="text-[11px] text-neutral-900 font-medium mt-0.5">Likes</p>
                </div>
              </div>

              {/* Primary Actions */}
              <div className="mt-3 w-full max-w-[308px] flex items-center gap-1.5 justify-center">
                {!isViewingSelf && targetCreator ? (
                  <>
                    <button
                      onClick={() => followCreator(targetCreator.id)}
                      className={`flex-1 h-10 px-3 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                        isFollowing
                          ? 'bg-neutral-100 text-black hover:bg-neutral-200'
                          : 'bg-blue-600 text-white hover:bg-blue-700'
                      }`}
                    >
                      {isFollowing ? 'Following' : 'Follow'}
                    </button>

                    <button
                      onClick={() => {
                        setActiveDirectChatId(targetCreator.id);
                        setCurrentTab('inbox');
                      }}
                      className="flex-1 h-10 px-3 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-xs font-semibold text-black transition-colors cursor-pointer"
                    >
                      Message
                    </button>

                    <button
                      onClick={handleShareProfile}
                      className="w-10 h-10 rounded-xl bg-neutral-100 hover:bg-neutral-200 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                      title="Share profile"
                      aria-label="Share profile"
                    >
                      <Share2 className="w-4 h-4 text-neutral-900 stroke-[1.75]" />
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setActiveReportTarget({
                          type: 'user',
                          id: targetCreator.id,
                          title: `@${targetCreator.username}`,
                          creatorId: targetCreator.id,
                          creatorUsername: targetCreator.username
                        })
                      }
                      className="w-10 h-10 rounded-xl bg-neutral-100 hover:bg-neutral-200 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                      title="Report or block creator"
                      aria-label="Report or block creator"
                    >
                      <Flag className="w-4 h-4 text-neutral-900 stroke-[1.75]" />
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      onClick={() => {
                        setEditName(currentUser?.name || '');
                        setEditBio(currentUser?.bio || '');
                        setEditAvatar(isDefaultPlaceholderAvatar(currentUser?.avatarUrl) ? '' : (currentUser?.avatarUrl || ''));
                        setPendingAvatarShape(avatarShape);
                        setEditUsername(currentUser?.username || '');
                        setEditError(null);
                        setIsEditingProfile(true);
                      }}
                      className="flex-1 h-10 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Edit profile
                    </button>

                    <button
                      onClick={handleShareProfile}
                      className="flex-1 h-10 px-3 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-xs font-semibold text-black transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {shareFeedback ? 'Copied' : 'Share profile'}
                    </button>
                  </>
                )}
              </div>

              {/* Creator Bio */}
              {bio && (
                <p className="mt-2.5 text-[13px] text-neutral-900 max-w-[300px] leading-snug px-2">
                  {bio}
                </p>
              )}
              {creatorCategories.length > 0 && (
                <p className="mt-1.5 text-[11px] font-medium text-neutral-600 px-2">
                  {creatorCategories.join(' · ')}
                </p>
              )}
              {isBlockedCreator && targetCreator && (
                <div className="mt-3 px-3 py-2 rounded-xl bg-neutral-100 text-xs text-neutral-900 flex items-center gap-2">
                  <span>You blocked @{targetCreator.username}.</span>
                  <button
                    type="button"
                    onClick={() => {
                      unblockUser(targetCreator.id);
                      unblockUser(targetCreator.username);
                    }}
                    className="font-semibold text-blue-600 hover:underline cursor-pointer"
                  >
                    Unblock
                  </button>
                </div>
              )}
            </section>

            {/* ============================================================== */}
            {/* 3. CONTENT NAVIGATION BAR (Icons only, Blue Active Indicator) */}
            {/* ============================================================== */}
            <div className="sticky top-12 z-20 bg-white flex items-center justify-around border-b border-neutral-100 h-11 shrink-0">
          <button
            onClick={() => setActiveTab('videos')}
            className={`flex-1 h-full flex items-center justify-center relative cursor-pointer transition-colors ${
              activeTab === 'videos' ? 'text-black' : 'text-neutral-900 hover:text-neutral-900'
            }`}
            title="Videos"
            aria-label="Public Videos"
          >
            <LayoutGrid className="w-[18px] h-[18px] stroke-[1.75]" />
            {activeTab === 'videos' && (
              <span className="absolute bottom-0 w-8 h-[2px] bg-blue-600 rounded-full" />
            )}
          </button>

          {isViewingSelf && (
            <>
              <button
                onClick={() => setActiveTab('private')}
                className={`flex-1 h-full flex items-center justify-center relative cursor-pointer transition-colors ${
                  activeTab === 'private' ? 'text-black' : 'text-neutral-900 hover:text-neutral-900'
                }`}
                title="Private"
                aria-label="Private Videos"
              >
                <Lock className="w-[18px] h-[18px] stroke-[1.75]" />
                {activeTab === 'private' && (
                  <span className="absolute bottom-0 w-8 h-[2px] bg-blue-600 rounded-full" />
                )}
              </button>

              <button
                onClick={() => setActiveTab('saved')}
                className={`flex-1 h-full flex items-center justify-center relative cursor-pointer transition-colors ${
                  activeTab === 'saved' ? 'text-black' : 'text-neutral-900 hover:text-neutral-900'
                }`}
                title="Saved"
                aria-label="Saved Videos"
              >
                <Bookmark className="w-[18px] h-[18px] stroke-[1.75]" />
                {activeTab === 'saved' && (
                  <span className="absolute bottom-0 w-8 h-[2px] bg-blue-600 rounded-full" />
                )}
              </button>
            </>
          )}

          <button
            onClick={() => setActiveTab('liked')}
            className={`flex-1 h-full flex items-center justify-center relative cursor-pointer transition-colors ${
              activeTab === 'liked' ? 'text-black' : 'text-neutral-900 hover:text-neutral-900'
            }`}
            title="Liked"
            aria-label="Liked Videos"
          >
            <Heart className="w-[18px] h-[18px] stroke-[1.75]" />
            {activeTab === 'liked' && (
              <span className="absolute bottom-0 w-8 h-[2px] bg-blue-600 rounded-full" />
            )}
          </button>

          {isViewingSelf && (
            <button
              onClick={() => setActiveTab('drafts')}
              className={`flex-1 h-full flex items-center justify-center relative cursor-pointer transition-colors ${
                activeTab === 'drafts' ? 'text-black' : 'text-neutral-900 hover:text-neutral-900'
              }`}
              title="Drafts"
              aria-label="Drafts"
            >
              <FileText className="w-[18px] h-[18px] stroke-[1.75]" />
              {activeTab === 'drafts' && (
                <span className="absolute bottom-0 w-8 h-[2px] bg-blue-600 rounded-full" />
              )}
            </button>
          )}
        </div>

        {/* ============================================================== */}
        {/* 4. EDGE-TO-EDGE 3-COLUMN VIDEO GRID */}
        {/* ============================================================== */}
        <div
          className="flex-1 bg-white"
          onTouchStart={handleTouchStartTabs}
          onTouchEnd={handleTouchEndTabs}
        >
          {/* Public Videos */}
          {activeTab === 'videos' && (
            <div>
              {creatorVideos.length === 0 ? (
                <div className="py-16 px-6 text-center space-y-2.5">
                  <VideoIcon className="w-7 h-7 text-neutral-900 mx-auto" />
                  <p className="text-sm font-semibold text-black">No public videos yet</p>
                  <p className="text-xs text-neutral-600 max-w-xs mx-auto leading-relaxed">
                    {isViewingSelf
                      ? 'Videos you publish publicly will appear here and on your shareable profile link.'
                      : `@${username} has not published any public videos yet.`}
                  </p>
                  {isViewingSelf && (
                    <button
                      onClick={() => openCreatePicker()}
                      className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Create video
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-[1.5px]">
                  {creatorVideos.map((vid) => (
                    <a
                      key={vid.id}
                      href={`/video/${encodeURIComponent(vid.id)}`}
                      onClick={(e) => {
                        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                        e.preventDefault();
                        playVideoById(vid.id);
                      }}
                      className="relative aspect-[3/4] bg-neutral-100 cursor-pointer overflow-hidden group text-left block"
                    >
                      <GridVideoPreview
                        thumbnailUrl={vid.thumbnailUrl}
                        videoUrl={vid.videoUrl}
                        alt={vid.caption ? `${vid.caption} by @${username}` : `Public video by @${username}`}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                      />
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent px-1.5 py-1.5 flex items-center gap-1">
                        <Play className="w-3 h-3 text-white fill-white/90 shrink-0" />
                        <span className="text-[11px] text-white font-semibold tabular-nums">
                          {formatCompactCount(vid.viewsCount || 0)}
                        </span>
                      </div>
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Private Videos */}
          {isViewingSelf && activeTab === 'private' && (
            <div>
              {privateVideos.length === 0 ? (
                <div className="py-16 px-6 text-center space-y-1.5">
                  <Lock className="w-7 h-7 text-neutral-900 mx-auto" />
                  <p className="text-sm font-semibold text-black">No private videos</p>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-[1.5px]">
                  {privateVideos.map((vid) => (
                    <button
                      key={vid.id}
                      type="button"
                      onClick={() => {
                        setActivePrivateVideo(vid);
                        setIsPrivatePlaying(true);
                        setConfirmDeletePrivateId(null);
                      }}
                      className="relative aspect-[3/4] bg-neutral-100 cursor-pointer overflow-hidden group text-left"
                    >
                      <GridVideoPreview
                        thumbnailUrl={vid.thumbnailUrl}
                        videoUrl={vid.videoUrl}
                        alt={vid.caption}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                      />
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent px-1.5 py-1.5 flex items-center gap-1">
                        <Lock className="w-3 h-3 text-white shrink-0" />
                        <span className="text-[11px] text-white font-semibold">Private</span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Saved Videos */}
          {isViewingSelf && activeTab === 'saved' && (
            <div>
              {savedVideos.length === 0 ? (
                <div className="py-16 px-6 text-center space-y-2.5">
                  <Bookmark className="w-7 h-7 text-neutral-900 mx-auto" />
                  <p className="text-sm font-semibold text-black">No saved videos</p>
                  <button
                    onClick={() => setCurrentTab('home')}
                    className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Explore feed
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-[1.5px]">
                  {savedVideos.map((vid) => (
                    <button
                      key={vid.id}
                      type="button"
                      onClick={() => playVideoById(vid.id)}
                      className="relative aspect-[3/4] bg-neutral-100 cursor-pointer overflow-hidden group text-left"
                    >
                      <GridVideoPreview
                        thumbnailUrl={vid.thumbnailUrl}
                        videoUrl={vid.videoUrl}
                        alt={vid.caption}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                      />
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent px-1.5 py-1.5 flex items-center gap-1">
                        <Play className="w-3 h-3 text-white fill-white/90 shrink-0" />
                        <span className="text-[11px] text-white font-semibold tabular-nums">
                          {formatCompactCount(vid.viewsCount || 0)}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Liked Videos */}
          {activeTab === 'liked' && (
            <div>
              {!isViewingSelf ? (
                <div className="py-16 px-6 text-center space-y-1.5">
                  <Lock className="w-7 h-7 text-neutral-900 mx-auto" />
                  <p className="text-sm font-semibold text-black">Liked videos are private</p>
                </div>
              ) : likedVideos.length === 0 ? (
                <div className="py-16 px-6 text-center space-y-1.5">
                  <Heart className="w-7 h-7 text-neutral-900 mx-auto" />
                  <p className="text-sm font-semibold text-black">No liked videos</p>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-[1.5px]">
                  {likedVideos.map((vid) => (
                    <button
                      key={vid.id}
                      type="button"
                      onClick={() => playVideoById(vid.id)}
                      className="relative aspect-[3/4] bg-neutral-100 cursor-pointer overflow-hidden group text-left"
                    >
                      <GridVideoPreview
                        thumbnailUrl={vid.thumbnailUrl}
                        videoUrl={vid.videoUrl}
                        alt={vid.caption}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                      />
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent px-1.5 py-1.5 flex items-center gap-1">
                        <Play className="w-3 h-3 text-white fill-white/90 shrink-0" />
                        <span className="text-[11px] text-white font-semibold tabular-nums">
                          {formatCompactCount(vid.viewsCount || 0)}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Drafts */}
          {isViewingSelf && activeTab === 'drafts' && (
            <div className="px-4 py-3">
              {drafts.length === 0 ? (
                <div className="py-14 text-center space-y-1.5">
                  <FileText className="w-7 h-7 text-neutral-900 mx-auto" />
                  <p className="text-sm font-semibold text-black">No drafts saved</p>
                </div>
              ) : (
                <div className="divide-y divide-neutral-100">
                  {drafts.map((draft) => (
                    <div key={draft.id} className="py-3 flex items-center gap-3">
                      <div className="w-12 h-16 rounded-lg overflow-hidden bg-neutral-100 shrink-0">
                        <GridVideoPreview
                          thumbnailUrl={draft.thumbnailUrl}
                          videoUrl={draft.videoUrl}
                          alt={draft.caption || 'Draft'}
                          className="w-full h-full object-cover"
                        />
                      </div>

                      <div className="flex-1 min-w-0 space-y-0.5">
                        <p className="text-xs font-semibold text-black truncate">
                          {draft.caption || 'Untitled Draft'}
                        </p>
                        <div className="flex items-center gap-1.5 text-[11px] text-neutral-900">
                          <span className="capitalize">{draft.category}</span>
                          <span>·</span>
                          <span>{draft.savedAt}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => publishDraft(draft.id)}
                          className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                        >
                          Publish
                        </button>
                        <button
                          onClick={() => handleEditDraft(draft)}
                          className="w-9 h-9 flex items-center justify-center rounded-lg text-neutral-900 hover:text-black hover:bg-neutral-100 transition-colors cursor-pointer"
                          title="Edit draft"
                          aria-label="Edit draft"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setPendingDeleteDraftId(draft.id)}
                          className="w-9 h-9 flex items-center justify-center rounded-lg text-neutral-900 hover:text-black hover:bg-neutral-100 transition-colors cursor-pointer"
                          title="Delete draft"
                          aria-label="Delete draft"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
          </>
        )}
      </div>

      {/* ============================================================== */}
      {/* IN-APP DRAFT DELETE CONFIRMATION MODAL */}
      {/* ============================================================== */}
      {pendingDeleteDraftId && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPendingDeleteDraftId(null)}
        >
          <div
            className="w-full max-w-xs bg-white rounded-2xl p-5 shadow-2xl border border-neutral-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-black">Delete this draft?</h3>
              <p className="text-xs text-neutral-900">
                This draft will be permanently removed.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setPendingDeleteDraftId(null)}
                className="flex-1 py-2.5 bg-neutral-100 hover:bg-neutral-200 rounded-xl text-xs font-semibold text-black cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  deleteDraft(pendingDeleteDraftId);
                  setPendingDeleteDraftId(null);
                }}
                className="flex-1 py-2.5 bg-black hover:bg-neutral-800 text-white rounded-xl text-xs font-semibold cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* INTERACTIVE PRIVATE VIDEO PLAYER OVERLAY */}
      {/* ============================================================== */}
      {activePrivateVideo && (
        <div
          className="fixed inset-0 z-50 bg-black flex items-center justify-center select-none"
          onClick={() => setActivePrivateVideo(null)}
        >
          <div
            className="w-full max-w-md h-full sm:h-[90vh] sm:rounded-2xl bg-black relative overflow-hidden flex flex-col justify-between"
            onClick={(e) => e.stopPropagation()}
          >
            <video
              ref={privateVideoRef}
              src={activePrivateVideo.videoUrl}
              poster={activePrivateVideo.thumbnailUrl}
              autoPlay
              loop
              muted={isPrivateMuted}
              playsInline
              onClick={() => {
                const el = privateVideoRef.current;
                if (!el) return;
                if (el.paused) {
                  el.play().catch(() => {});
                  setIsPrivatePlaying(true);
                } else {
                  el.pause();
                  setIsPrivatePlaying(false);
                }
              }}
              className="w-full h-full object-cover cursor-pointer"
            />

            {!isPrivatePlaying && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="w-14 h-14 rounded-full bg-black/60 flex items-center justify-center">
                  <Play className="w-7 h-7 text-white fill-white ml-0.5" />
                </div>
              </div>
            )}

            <div className="absolute top-0 inset-x-0 p-4 bg-gradient-to-b from-black/80 to-transparent flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-white text-xs font-semibold">
                <Lock className="w-3.5 h-3.5" />
                <span>Private</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setIsPrivateMuted(!isPrivateMuted)}
                  className="w-10 h-10 rounded-full bg-black/50 text-white flex items-center justify-center cursor-pointer"
                  aria-label="Toggle mute"
                >
                  {isPrivateMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
                <button
                  onClick={() => setActivePrivateVideo(null)}
                  className="w-10 h-10 rounded-full bg-black/50 text-white flex items-center justify-center cursor-pointer"
                  aria-label="Close player"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="absolute bottom-0 inset-x-0 p-4 bg-gradient-to-t from-black/90 via-black/50 to-transparent space-y-3">
              <div className="flex items-end justify-between gap-2">
                {activePrivateVideo.caption ? (
                  <p className="text-xs text-white font-medium line-clamp-2 flex-1">
                    {activePrivateVideo.caption}
                  </p>
                ) : (
                  <span className="flex-1" />
                )}
                <select
                  aria-label="Post category"
                  value={activePrivateVideo.category || 'general'}
                  onChange={(e) => {
                    const nextCat = e.target.value as any;
                    setActivePrivateVideo({ ...activePrivateVideo, category: nextCat });
                    void updateVideoCategory(activePrivateVideo.id, nextCat);
                  }}
                  className="h-8 px-2 rounded-lg bg-white/15 text-white text-[11px] font-semibold outline-none cursor-pointer shrink-0"
                >
                  <option value="general" className="text-black">General</option>
                  <option value="comedy" className="text-black">Comedy</option>
                  <option value="music" className="text-black">Music</option>
                  <option value="dance" className="text-black">Dance</option>
                  <option value="talent" className="text-black">Talent</option>
                  <option value="challenges" className="text-black">Challenges</option>
                </select>
              </div>

              {confirmDeletePrivateId === activePrivateVideo.id ? (
                <div className="bg-white rounded-xl p-3 flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-black">Delete this video?</span>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => setConfirmDeletePrivateId(null)}
                      className="px-3 py-1.5 bg-neutral-100 rounded-lg text-xs font-semibold text-black cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={() => {
                        deleteVideo(activePrivateVideo.id);
                        setConfirmDeletePrivateId(null);
                        setActivePrivateVideo(null);
                      }}
                      className="px-3 py-1.5 bg-black text-white rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      const el = privateVideoRef.current;
                      if (el) {
                        if (el.paused) {
                          el.play().catch(() => {});
                          setIsPrivatePlaying(true);
                        } else {
                          el.pause();
                          setIsPrivatePlaying(false);
                        }
                      }
                    }}
                    className="w-10 h-10 rounded-xl bg-white/15 text-white flex items-center justify-center cursor-pointer"
                    aria-label="Play or Pause"
                  >
                    {isPrivatePlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  </button>
                  <button
                    onClick={() => {
                      makePrivateVideoPublic(activePrivateVideo.id);
                      setActivePrivateVideo(null);
                      setActiveTab('videos');
                    }}
                    className="flex-1 h-10 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>Make Public</span>
                  </button>
                  <button
                    onClick={() => setConfirmDeletePrivateId(activePrivateVideo.id)}
                    className="h-10 px-3.5 rounded-xl bg-white text-black text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer hover:bg-neutral-200"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* FOLLOWING / FOLLOWERS MODAL SHEET */}
      {/* ============================================================== */}
      {connectionsModalTab && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setConnectionsModalTab(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-t-2xl sm:rounded-2xl max-h-[80vh] flex flex-col overflow-hidden border border-neutral-200 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 h-14 bg-white border-b border-neutral-100 shrink-0">
              <div className="flex items-center gap-5 text-xs font-semibold">
                <button
                  onClick={() => setConnectionsModalTab('following')}
                  className={`py-4 border-b-2 cursor-pointer ${
                    connectionsModalTab === 'following'
                      ? 'border-blue-600 text-black font-semibold'
                      : 'border-transparent text-neutral-900 font-medium'
                  }`}
                >
                  Following ({followingCount})
                </button>
                <button
                  onClick={() => setConnectionsModalTab('followers')}
                  className={`py-4 border-b-2 cursor-pointer ${
                    connectionsModalTab === 'followers'
                      ? 'border-blue-600 text-black font-semibold'
                      : 'border-transparent text-neutral-900 font-medium'
                  }`}
                >
                  Followers ({followersCount})
                </button>
              </div>
              <button
                onClick={() => setConnectionsModalTab(null)}
                className="w-11 h-11 min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-full text-neutral-900 hover:text-black hover:bg-neutral-100 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5 stroke-[1.75]" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4">
              <div className="divide-y divide-neutral-100">
              {connectionsModalTab === 'following' ? (
                followedCreatorsList.length === 0 ? (
                  <div className="py-12 text-center">
                    <p className="text-sm font-semibold text-black">Not following anyone yet</p>
                  </div>
                ) : (
                  followedCreatorsList.map((c) => (
                    <div key={c.id} className="py-3 flex items-center justify-between gap-3">
                      <div
                        onClick={() => {
                          setConnectionsModalTab(null);
                          setViewingCreatorId(c.id);
                        }}
                        className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer"
                      >
                        <img src={c.avatar} alt={c.displayName} referrerPolicy="no-referrer" className="w-10 h-10 rounded-full object-cover shrink-0 bg-neutral-100" />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-black truncate">{c.displayName}</p>
                          <p className="text-[11px] text-neutral-900 truncate">@{c.username}</p>
                        </div>
                      </div>
                      <button
                        onClick={() => followCreator(c.id)}
                        className="px-3.5 py-1.5 bg-neutral-100 hover:bg-neutral-200 text-black rounded-xl text-xs font-semibold cursor-pointer shrink-0"
                      >
                        Following
                      </button>
                    </div>
                  ))
                )
              ) : followersCount === 0 ? (
                <div className="py-12 text-center">
                  <p className="text-sm font-semibold text-black">No followers yet</p>
                </div>
              ) : (
                <div className="py-10 px-3 text-center space-y-1.5">
                  <p className="text-sm font-semibold text-black tabular-nums">
                    {formatCompactCount(followersCount)} {followersCount === 1 ? 'follower' : 'followers'}
                  </p>
                  <p className="text-xs text-neutral-900 leading-relaxed">
                    Follower counts are synced from your Creator X profile record. Individual follower profiles appear as creators interact with your posts.
                  </p>
                </div>
              )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* THREE-LINE MENU DRAWER & CONNECTED MODALS */}
      {/* ============================================================== */}
      <CreatorMenuDrawer
        isOpen={isMenuDrawerOpen}
        onClose={() => setIsMenuDrawerOpen(false)}
        onOpenModal={(type) => {
          if (type === 'inbox') {
            setActiveDirectChatId(null);
            setCurrentTab('inbox');
          } else if (type === 'privacy' || type === 'account' || type === 'security' || type === 'notifications') {
            handleOpenAccountSettingsSection(type === 'privacy' ? 'index' : type);
          } else {
            setActiveMenuModal(type);
          }
        }}
      />

      {activeMenuModal === 'studio' && (
        <CreatorStudioModal
          isOpen={true}
          onClose={() => setActiveMenuModal(null)}
          creatorVideos={creatorVideos}
        />
      )}

      {activeMenuModal === 'admin_music' && (
        <AdminMusicModal
          isOpen={true}
          onClose={() => setActiveMenuModal(null)}
        />
      )}

      {activeMenuModal === 'analytics' && (
        <CreatorAnalyticsModal
          isOpen={true}
          onClose={() => setActiveMenuModal(null)}
          creatorVideos={creatorVideos}
          followersCount={followersCount}
        />
      )}

      {activeMenuModal === 'monetization' && (
        <MonetizationModal
          isOpen={true}
          onClose={() => setActiveMenuModal(null)}
          creatorVideos={creatorVideos}
          followersCount={followersCount}
          initialTab="eligibility"
        />
      )}

      {activeMenuModal === 'earnings' && (
        <MonetizationModal
          isOpen={true}
          onClose={() => setActiveMenuModal(null)}
          creatorVideos={creatorVideos}
          followersCount={followersCount}
          initialTab="earnings"
        />
      )}

      {activeMenuModal === 'verification' && (
        <VerificationModal
          isOpen={true}
          onClose={() => setActiveMenuModal(null)}
          creatorVideos={creatorVideos}
          followersCount={followersCount}
        />
      )}

      {activeMenuModal === 'rewards' && (
        <RewardsModal
          isOpen={true}
          onClose={() => setActiveMenuModal(null)}
        />
      )}

      {activeMenuModal === 'competitions' && (
        <CompetitionHistoryModal
          isOpen={true}
          onClose={() => setActiveMenuModal(null)}
        />
      )}

      {activeMenuModal === 'privacy' && (
        <AccountSettingsModal
          isOpen={true}
          onClose={() => setActiveMenuModal(null)}
          initialSection={accountSettingsSection}
          onOpenEditProfile={() => {
            setActiveMenuModal(null);
            setEditName(currentUser?.name || '');
            setEditBio(currentUser?.bio || '');
            setEditAvatar(isDefaultPlaceholderAvatar(currentUser?.avatarUrl) ? '' : (currentUser?.avatarUrl || ''));
            setPendingAvatarShape(avatarShape);
            setEditUsername(currentUser?.username || '');
            setEditError(null);
            setIsEditingProfile(true);
          }}
          onOpenHelpSupport={() => setActiveMenuModal('help')}
        />
      )}

      {activeMenuModal === 'help' && (
        <HelpSupportModal
          isOpen={true}
          onClose={() => setActiveMenuModal(null)}
        />
      )}

      {/* ============================================================== */}
      {/* EDIT PROFILE MODAL */}
      {/* ============================================================== */}
      {isEditingProfile && (
        <div 
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4 select-none animate-in fade-in duration-200"
          onClick={() => setIsEditingProfile(false)}
        >
          <div 
            className="w-full max-w-md bg-white rounded-t-2xl sm:rounded-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden border border-neutral-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-neutral-100 px-5 h-14 shrink-0 bg-white">
              <h3 className="text-[16px] font-semibold tracking-tight text-black">Edit profile</h3>
              <button
                onClick={() => setIsEditingProfile(false)}
                className="w-11 h-11 min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-neutral-900 hover:text-black rounded-full hover:bg-neutral-100 transition-colors cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5 stroke-[1.75]" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="overflow-y-auto px-5 py-5 space-y-5">
              <div className="flex flex-col items-center gap-2 pb-4 border-b border-neutral-100">
                <button
                  type="button"
                  onClick={() => {
                    setPhotoCropSource(isDefaultPlaceholderAvatar(editAvatar) ? '' : editAvatar);
                    setIsPhotoModalOpen(true);
                  }}
                  className="relative group rounded-full cursor-pointer focus:outline-none"
                  aria-label="Update profile picture"
                >
                  <img
                    src={editAvatar.trim() || FALLBACK_AVATAR}
                    alt="Avatar preview"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = FALLBACK_AVATAR;
                    }}
                    className="w-20 h-20 object-cover border border-neutral-200 bg-neutral-100 rounded-full"
                  />
                  <span className="absolute -bottom-0.5 right-0 w-7 h-7 rounded-full bg-white text-neutral-900 border border-neutral-200 flex items-center justify-center shadow-sm group-hover:bg-neutral-50 transition-colors">
                    <Camera className="w-3.5 h-3.5 stroke-[1.75]" />
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPhotoCropSource(isDefaultPlaceholderAvatar(editAvatar) ? '' : editAvatar);
                    setIsPhotoModalOpen(true);
                  }}
                  className="px-3 min-h-[36px] rounded-lg hover:bg-neutral-50 text-xs font-semibold text-blue-600 flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <span>Change profile picture</span>
                </button>
              </div>

              {editError && (
                <p className="text-xs font-medium text-red-700 bg-red-50 px-3.5 py-2.5 rounded-lg text-center">{editError}</p>
              )}

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-neutral-900 mb-1.5">Display name</label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-neutral-200 text-black focus:outline-none focus:border-blue-600 bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-neutral-900 mb-1.5">Username</label>
                  <input
                    type="text"
                    required
                    value={editUsername}
                    onChange={(e) => setEditUsername(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-neutral-200 text-black focus:outline-none focus:border-blue-600 bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-neutral-900 mb-1.5">Bio</label>
                  <textarea
                    value={editBio}
                    onChange={(e) => setEditBio(e.target.value)}
                    rows={3}
                    maxLength={150}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-neutral-200 text-black focus:outline-none focus:border-blue-600 bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-neutral-900 mb-1.5">Photo URL</label>
                  <input
                    type="text"
                    value={editAvatar}
                    onChange={(e) => setEditAvatar(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-neutral-200 text-black focus:outline-none focus:border-blue-600 bg-white"
                  />
                </div>
              </div>

              <div className="pt-2 flex gap-2.5">
                <button
                  type="submit"
                  className="flex-1 min-h-[44px] py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-xl transition-colors cursor-pointer"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditingProfile(false)}
                  className="px-5 min-h-[44px] py-2.5 bg-neutral-100 hover:bg-neutral-200 text-black text-xs font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* PROFILE PHOTO BOTTOM SHEET, SOURCES, AI & CIRCULAR EDITOR */}
      {/* ============================================================== */}
      <ProfilePhotoModal
        isOpen={isPhotoModalOpen}
        initialImageUrl={
          isEditingProfile
            ? isDefaultPlaceholderAvatar(editAvatar)
              ? ''
              : editAvatar
            : isDefaultPlaceholderAvatar(currentUser?.avatarUrl || avatar)
              ? photoCropSource
              : currentUser?.avatarUrl || avatar
        }
        initialShape={isEditingProfile ? pendingAvatarShape : avatarShape}
        onClose={() => setIsPhotoModalOpen(false)}
        onSaved={(persistedUrl) => {
          setPhotoCropSource(persistedUrl);
          setEditAvatar(persistedUrl);
          setPendingAvatarShape('circle');
          if (!isEditingProfile) {
            setAvatarShape('circle');
            try {
              localStorage.setItem(`creatorx_avatar_shape_${currentUser?.uid || 'guest'}`, 'circle');
            } catch {}
            updateCurrentUserProfile({ avatar: persistedUrl });
          }
        }}
        onRemoved={() => {
          setPhotoCropSource('');
          setEditAvatar('');
          setPendingAvatarShape('circle');
          if (!isEditingProfile) {
            setAvatarShape('circle');
            try {
              localStorage.setItem(`creatorx_avatar_shape_${currentUser?.uid || 'guest'}`, 'circle');
            } catch {}
            updateCurrentUserProfile({ avatar: '' });
          }
        }}
      />
    </div>
  );
};
