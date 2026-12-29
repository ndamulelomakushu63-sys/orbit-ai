import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  ArrowLeft,
  ChevronRight,
  Search,
  CheckCircle2,
  FolderKanban,
  SlidersHorizontal,
  Radio,
  Bell,
  Clock,
  Users,
  User,
  ShieldCheck,
  Share2,
  Lock,
  Ban,
  MessageCircle,
  AtSign,
  Send,
  Repeat2,
  UserCheck,
  Download,
  UserPlus,
  Heart,
  Eye,
  Music,
  Inbox,
  Activity,
  Shield,
  Megaphone,
  PlaySquare,
  Moon,
  Globe,
  Accessibility,
  MapPin,
  WifiOff,
  Trash2,
  Gauge,
  Image as ImageIcon,
  Zap,
  HelpCircle,
  FileText,
  Scale,
  ArrowLeftRight,
  LogOut
} from 'lucide-react';
import { useCreatorX } from '../../../services/creatorxState';
import { supabase } from '../../../services/supabase';
import {
  isCmpRequiredRegion,
  readStoredConsentDecision,
  saveConsentDecision
} from '../../../services/adSenseManager';

export type SettingsSubScreen =
  | 'index'
  | 'manage_posts'
  | 'content_preferences'
  | 'live'
  | 'notifications'
  | 'wellbeing'
  | 'family_pairing'
  | 'account'
  | 'security'
  | 'blocked_accounts'
  | 'comments'
  | 'mentions'
  | 'direct_messages'
  | 'reuse_content'
  | 'downloads'
  | 'following_list'
  | 'liked_videos'
  | 'viewers'
  | 'music'
  | 'inbox_messaging'
  | 'activity_centre'
  | 'audience_control'
  | 'ads'
  | 'playback'
  | 'display'
  | 'language'
  | 'accessibility'
  | 'contacts_location'
  | 'offline_videos'
  | 'free_up_space'
  | 'wallpaper'
  | 'privacy_centre'
  | 'terms_policies';

interface AccountSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialSection?: 'index' | 'privacy' | 'account' | 'security' | 'notifications';
  onOpenEditProfile: () => void;
  onOpenHelpSupport?: () => void;
}

const ToggleSwitch: React.FC<{
  checked: boolean;
  onChange: () => void;
  ariaLabel: string;
}> = ({ checked, onChange, ariaLabel }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={ariaLabel}
    onClick={onChange}
    className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
      checked ? 'bg-blue-600' : 'bg-neutral-300'
    }`}
  >
    <div
      className={`w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
        checked ? 'translate-x-5' : 'translate-x-0'
      }`}
    />
  </button>
);

const SCREEN_TITLES: Record<SettingsSubScreen, string> = {
  index: 'Settings & Privacy',
  manage_posts: 'Manage Posts',
  content_preferences: 'Content Preferences',
  live: 'LIVE',
  notifications: 'Notifications',
  wellbeing: 'Time & Well-Being',
  family_pairing: 'Family Pairing',
  account: 'Account',
  security: 'Security & Permissions',
  blocked_accounts: 'Blocked Accounts',
  comments: 'Comments',
  mentions: 'Mentions',
  direct_messages: 'Direct Messages',
  reuse_content: 'Reuse of Content',
  downloads: 'Downloads',
  following_list: 'Following List',
  liked_videos: 'Liked Videos',
  viewers: 'Viewers',
  music: 'Music',
  inbox_messaging: 'Inbox & Messaging',
  activity_centre: 'Activity Centre',
  audience_control: 'Audience Control',
  ads: 'Ads',
  playback: 'Playback',
  display: 'Display',
  language: 'Language',
  accessibility: 'Accessibility',
  contacts_location: 'Contacts & Location',
  offline_videos: 'Offline Videos',
  free_up_space: 'Free Up Space',
  wallpaper: 'Wallpaper',
  privacy_centre: 'Privacy Centre',
  terms_policies: 'Terms & Policies'
};

export const AccountSettingsModal: React.FC<AccountSettingsModalProps> = ({
  isOpen,
  onClose,
  initialSection = 'index',
  onOpenEditProfile,
  onOpenHelpSupport
}) => {
  const {
    currentUser,
    privacySettings,
    updatePrivacySettings,
    blockedUsers,
    unblockUser,
    creators,
    videos,
    privateVideos,
    drafts,
    savedVideoIds,
    likedVideoIds,
    sounds,
    savedSoundIds,
    toggleSaveSound,
    setSelectedSoundForCreate,
    setCurrentTab,
    makePrivateVideoPublic,
    makePublicVideoPrivate,
    deleteVideo,
    deleteDraft,
    playVideoById,
    authSessionToken,
    setAuthModalOpen,
    logout,
    openCreatePicker
  } = useCreatorX();

  const resolveInitialScreen = (sec: AccountSettingsModalProps['initialSection']): SettingsSubScreen => {
    if (sec === 'account' || sec === 'security' || sec === 'notifications') return sec;
    return 'index';
  };

  const [subScreen, setSubScreen] = useState<SettingsSubScreen>(() => resolveInitialScreen(initialSection));
  const [searchQuery, setSearchQuery] = useState('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [keywordInput, setKeywordInput] = useState('');
  const [cacheRevision, setCacheRevision] = useState(0);

  useEffect(() => {
    if (isOpen) {
      setSubScreen(resolveInitialScreen(initialSection));
      setSearchQuery('');
      setConfirmLogoutOpen(false);
      setErrorMsg(null);
    }
  }, [isOpen, initialSection]);

  const showToast = (msg: string) => {
    setErrorMsg(null);
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2600);
  };

  const myPublicVideos = useMemo(
    () =>
      videos.filter(
        (v) =>
          v.creatorId === currentUser?.uid ||
          v.creatorUsername === (currentUser?.username || 'creator_x')
      ),
    [videos, currentUser]
  );

  const savedVideosList = useMemo(
    () => videos.filter((v) => savedVideoIds.includes(v.id)),
    [videos, savedVideoIds]
  );

  const savedSoundsList = useMemo(
    () => sounds.filter((s) => savedSoundIds.includes(s.id)),
    [sounds, savedSoundIds]
  );

  const storageStats = useMemo(() => {
    let totalBytes = 0;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('creatorx_')) {
          const val = localStorage.getItem(key) || '';
          totalBytes += key.length * 2 + val.length * 2;
        }
      }
    } catch {}
    const cacheKb = Math.max(12, Math.round(totalBytes / 1024));
    return { totalBytes, cacheKb };
  }, [cacheRevision, isOpen, subScreen]);

  if (!isOpen) return null;

  const handleShareProfile = () => {
    const handle = currentUser?.username || 'creator_x';
    const origin =
      typeof window !== 'undefined' && window.location.origin
        ? window.location.origin
        : 'https://creator-x-eosin.vercel.app';
    const url = `${origin}/@${handle}`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url).catch(() => {});
    }
    showToast(`Profile link copied (@${handle})`);
  };

  const handleDownloadData = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      platform: 'Creator X',
      profile: currentUser,
      privacySettings,
      publicVideosCount: myPublicVideos.length,
      privateVideosCount: privateVideos.length,
      draftsCount: drafts.length,
      likedVideoIds,
      savedVideoIds
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `creatorx-data-${currentUser?.username || 'creator'}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Creator X account archive downloaded.');
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!currentPassword) {
      setErrorMsg('Please enter your current password.');
      return;
    }
    if (newPassword.length < 6) {
      setErrorMsg('New password must be at least 6 characters.');
      return;
    }
    setPasswordLoading(true);
    try {
      const isLocalGuest =
        !currentUser ||
        currentUser.uid.startsWith('guest_');
      if (!isLocalGuest) {
        let token = authSessionToken;
        if (currentUser?.email) {
          let verifyRes: Response | null = null;
          let verifyData: any = null;
          let verifyFetchErr: any = null;
          try {
            verifyRes = await fetch('/api/auth/login', {
              method: 'POST',
              credentials: 'same-origin',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                email: currentUser.email,
                password: currentPassword
              })
            });
            verifyData = await verifyRes.json().catch(() => null);
          } catch (err) {
            verifyFetchErr = err;
          }

          if (verifyRes && verifyRes.ok) {
            if (verifyData?.sessionToken) {
              token = verifyData.sessionToken;
            }
          } else if (verifyRes && verifyRes.status >= 400 && verifyRes.status < 500 && verifyData?.code !== 'SUPABASE_FETCH_FAILED') {
            setErrorMsg(verifyRes.status === 401 ? 'Current password is incorrect.' : (verifyData?.error || 'Could not verify your current password.'));
            setPasswordLoading(false);
            return;
          } else if (verifyFetchErr || (verifyRes && verifyRes.status >= 500) || verifyData?.code === 'SUPABASE_FETCH_FAILED') {
            const { data: sbLogin, error: sbLoginErr } = await supabase.auth.signInWithPassword({
              email: currentUser.email,
              password: currentPassword
            });
            if (sbLoginErr || !sbLogin?.session?.access_token) {
              setErrorMsg(sbLoginErr?.message || 'Current password is incorrect.');
              setPasswordLoading(false);
              return;
            }
            token = sbLogin.session.access_token;
          }
        }
        if (!token) {
          const { data: sessionData } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
          token = sessionData?.session?.access_token || null;
        }
        if (!token) {
          setErrorMsg('Please sign out and sign back in to update your password.');
          setPasswordLoading(false);
          return;
        }

        let res: Response | null = null;
        let data: any = null;
        let updateFetchErr: any = null;
        try {
          res = await fetch('/api/auth/update-password', {
            method: 'POST',
            credentials: 'same-origin',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`
            },
            body: JSON.stringify({ newPassword })
          });
          data = await res.json().catch(() => null);
        } catch (err) {
          updateFetchErr = err;
        }

        if (!res || !res.ok || !data?.success) {
          if (updateFetchErr || (res && res.status >= 500)) {
            const { error: sbUpdateErr } = await supabase.auth.updateUser({ password: newPassword });
            if (sbUpdateErr) {
              setErrorMsg(sbUpdateErr.message || 'Could not update password. Try again.');
              setPasswordLoading(false);
              return;
            }
          } else {
            setErrorMsg(data?.error || 'Could not update password. Try again.');
            setPasswordLoading(false);
            return;
          }
        }
      }
      setCurrentPassword('');
      setNewPassword('');
      showToast('Password updated.');
    } catch {
      setErrorMsg('Could not update password. Try again.');
    } finally {
      setPasswordLoading(false);
    }
  };

  const handleClearCache = () => {
    try {
      ['creatorx_reports'].forEach((k) => {
        if (localStorage.getItem(k)) {
          localStorage.removeItem(k);
        }
      });
    } catch {}
    setCacheRevision((c) => c + 1);
    showToast('App cache cleared.');
  };

  const handleAddKeyword = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = keywordInput.trim().toLowerCase();
    if (!cleaned) return;
    const existing = privacySettings.filteredKeywords || [];
    if (!existing.includes(cleaned)) {
      updatePrivacySettings({ filteredKeywords: [...existing, cleaned] });
      showToast(`Filtered keyword "${cleaned}" added.`);
    }
    setKeywordInput('');
  };

  const notifs = privacySettings.notifications || {
    arena: true,
    likes: true,
    comments: true,
    followers: true,
    dms: true,
    live: true
  };

  type RowItem = {
    id: string;
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
    value?: string;
    isToggle?: boolean;
    checked?: boolean;
    onClick: () => void;
  };

  const sections: { title: string; items: RowItem[] }[] = [
    {
      title: 'Activity',
      items: [
        {
          id: 'manage_posts',
          label: 'Manage posts',
          Icon: FolderKanban,
          value: `${myPublicVideos.length + privateVideos.length}`,
          onClick: () => setSubScreen('manage_posts')
        },
        {
          id: 'content_preferences',
          label: 'Content preferences',
          Icon: SlidersHorizontal,
          onClick: () => setSubScreen('content_preferences')
        },
        {
          id: 'live',
          label: 'LIVE',
          Icon: Radio,
          onClick: () => setSubScreen('live')
        },
        {
          id: 'notifications',
          label: 'Notifications',
          Icon: Bell,
          onClick: () => setSubScreen('notifications')
        },
        {
          id: 'wellbeing',
          label: 'Time and well-being',
          Icon: Clock,
          onClick: () => setSubScreen('wellbeing')
        },
        {
          id: 'family_pairing',
          label: 'Family Pairing',
          Icon: Users,
          value: privacySettings.familyPairingMode === 'off' ? 'Off' : privacySettings.familyPairingMode,
          onClick: () => setSubScreen('family_pairing')
        }
      ]
    },
    {
      title: 'Account',
      items: [
        {
          id: 'account',
          label: 'Account',
          Icon: User,
          onClick: () => setSubScreen('account')
        },
        {
          id: 'security',
          label: 'Security and permissions',
          Icon: ShieldCheck,
          onClick: () => setSubScreen('security')
        },
        {
          id: 'share_profile',
          label: 'Share profile',
          Icon: Share2,
          onClick: handleShareProfile
        }
      ]
    },
    {
      title: 'Visibility',
      items: [
        {
          id: 'private_account',
          label: 'Private account',
          Icon: Lock,
          isToggle: true,
          checked: Boolean(privacySettings.isPrivateAccount),
          onClick: () => {
            const next = !privacySettings.isPrivateAccount;
            updatePrivacySettings({ isPrivateAccount: next });
            showToast(next ? 'Private account enabled.' : 'Account set to public.');
          }
        },
        {
          id: 'blocked_accounts',
          label: 'Blocked accounts',
          Icon: Ban,
          value: blockedUsers.length > 0 ? `${blockedUsers.length}` : undefined,
          onClick: () => setSubScreen('blocked_accounts')
        }
      ]
    },
    {
      title: 'Interactions',
      items: [
        {
          id: 'comments',
          label: 'Comments',
          Icon: MessageCircle,
          value: privacySettings.commentPermissions,
          onClick: () => setSubScreen('comments')
        },
        {
          id: 'mentions',
          label: 'Mentions',
          Icon: AtSign,
          value: privacySettings.mentionPermissions || 'everyone',
          onClick: () => setSubScreen('mentions')
        },
        {
          id: 'direct_messages',
          label: 'Direct messages',
          Icon: Send,
          value: privacySettings.directMessagePermissions || 'followers',
          onClick: () => setSubScreen('direct_messages')
        },
        {
          id: 'reuse_content',
          label: 'Reuse of content',
          Icon: Repeat2,
          onClick: () => setSubScreen('reuse_content')
        },
        {
          id: 'display_profile_share',
          label: 'Display profile when sharing links',
          Icon: UserCheck,
          isToggle: true,
          checked: privacySettings.displayProfileOnShare !== false,
          onClick: () => {
            const next = privacySettings.displayProfileOnShare === false;
            updatePrivacySettings({ displayProfileOnShare: next });
            showToast(next ? 'Profile shown on shared links.' : 'Profile hidden on shared links.');
          }
        },
        {
          id: 'downloads',
          label: 'Downloads',
          Icon: Download,
          value: privacySettings.allowVideoDownloads !== false ? 'On' : 'Off',
          onClick: () => setSubScreen('downloads')
        },
        {
          id: 'following_list',
          label: 'Following list',
          Icon: UserPlus,
          value: privacySettings.followingListPrivacy || 'everyone',
          onClick: () => setSubScreen('following_list')
        },
        {
          id: 'liked_videos',
          label: 'Liked videos',
          Icon: Heart,
          value: privacySettings.likedVideosPrivacy || 'public',
          onClick: () => setSubScreen('liked_videos')
        },
        {
          id: 'viewers',
          label: 'Viewers',
          Icon: Eye,
          onClick: () => setSubScreen('viewers')
        }
      ]
    },
    {
      title: 'Content & display',
      items: [
        {
          id: 'music',
          label: 'Music',
          Icon: Music,
          value: `${savedSoundsList.length}`,
          onClick: () => setSubScreen('music')
        },
        {
          id: 'inbox_messaging',
          label: 'Inbox and Messaging',
          Icon: Inbox,
          onClick: () => setSubScreen('inbox_messaging')
        },
        {
          id: 'activity_centre',
          label: 'Activity centre',
          Icon: Activity,
          onClick: () => setSubScreen('activity_centre')
        },
        {
          id: 'audience_control',
          label: 'Audience control',
          Icon: Shield,
          onClick: () => setSubScreen('audience_control')
        },
        {
          id: 'ads',
          label: 'Ads',
          Icon: Megaphone,
          onClick: () => setSubScreen('ads')
        },
        {
          id: 'playback',
          label: 'Playback',
          Icon: PlaySquare,
          onClick: () => setSubScreen('playback')
        },
        {
          id: 'display',
          label: 'Display',
          Icon: Moon,
          value: privacySettings.displayTheme || 'light',
          onClick: () => setSubScreen('display')
        },
        {
          id: 'language',
          label: 'Language',
          Icon: Globe,
          value: 'English',
          onClick: () => setSubScreen('language')
        },
        {
          id: 'accessibility',
          label: 'Accessibility',
          Icon: Accessibility,
          onClick: () => setSubScreen('accessibility')
        },
        {
          id: 'contacts_location',
          label: 'Contacts and location',
          Icon: MapPin,
          onClick: () => setSubScreen('contacts_location')
        }
      ]
    },
    {
      title: 'Cache & mobile',
      items: [
        {
          id: 'offline_videos',
          label: 'Offline videos',
          Icon: WifiOff,
          value: `${savedVideosList.length}`,
          onClick: () => setSubScreen('offline_videos')
        },
        {
          id: 'free_up_space',
          label: 'Free up space',
          Icon: Trash2,
          value: `${storageStats.cacheKb} KB`,
          onClick: () => setSubScreen('free_up_space')
        },
        {
          id: 'data_saver',
          label: 'Data Saver',
          Icon: Gauge,
          isToggle: true,
          checked: Boolean(privacySettings.dataSaverMode),
          onClick: () => {
            const next = !privacySettings.dataSaverMode;
            updatePrivacySettings({ dataSaverMode: next });
            showToast(next ? 'Data Saver turned on.' : 'Data Saver turned off.');
          }
        },
        {
          id: 'wallpaper',
          label: 'Wallpaper',
          Icon: ImageIcon,
          value: privacySettings.chatWallpaper || 'white',
          onClick: () => setSubScreen('wallpaper')
        },
        {
          id: 'lite_mode',
          label: 'Lite mode',
          Icon: Zap,
          isToggle: true,
          checked: Boolean(privacySettings.liteMode),
          onClick: () => {
            const next = !privacySettings.liteMode;
            updatePrivacySettings({ liteMode: next });
            showToast(next ? 'Lite mode turned on.' : 'Lite mode turned off.');
          }
        }
      ]
    },
    {
      title: 'Support & about',
      items: [
        {
          id: 'help_centre',
          label: 'Help Centre',
          Icon: HelpCircle,
          onClick: () => {
            onClose();
            onOpenHelpSupport?.();
          }
        },
        {
          id: 'privacy_centre',
          label: 'Privacy Centre',
          Icon: FileText,
          onClick: () => setSubScreen('privacy_centre')
        },
        {
          id: 'terms_policies',
          label: 'Terms and policies',
          Icon: Scale,
          onClick: () => setSubScreen('terms_policies')
        }
      ]
    },
    {
      title: 'Login',
      items: [
        {
          id: 'switch_account',
          label: 'Switch account',
          Icon: ArrowLeftRight,
          onClick: () => {
            onClose();
            setAuthModalOpen(true);
          }
        },
        {
          id: 'log_out',
          label: 'Log out',
          Icon: LogOut,
          onClick: () => setConfirmLogoutOpen(true)
        }
      ]
    }
  ];

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredSections = normalizedQuery
    ? sections
        .map((sec) => ({
          ...sec,
          items: sec.items.filter(
            (it) =>
              it.label.toLowerCase().includes(normalizedQuery) ||
              sec.title.toLowerCase().includes(normalizedQuery)
          )
        }))
        .filter((sec) => sec.items.length > 0)
    : sections;

  const renderRadioOption = (
    label: string,
    selected: boolean,
    onSelect: () => void,
    description?: string
  ) => (
    <button
      type="button"
      onClick={onSelect}
      className="w-full py-3.5 flex items-center justify-between gap-4 text-left cursor-pointer hover:bg-neutral-50/70 transition-colors"
    >
      <div>
        <p className="text-[14px] font-medium text-black">{label}</p>
        {description && <p className="text-xs text-neutral-900 mt-0.5">{description}</p>}
      </div>
      <span
        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
          selected ? 'border-blue-600' : 'border-neutral-300'
        }`}
      >
        {selected && <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />}
      </span>
    </button>
  );

  const renderToggleRow = (
    label: string,
    checked: boolean,
    onToggle: () => void,
    description?: string
  ) => (
    <div className="py-3.5 flex items-center justify-between gap-4">
      <div>
        <p className="text-[14px] font-medium text-black">{label}</p>
        {description && <p className="text-xs text-neutral-900 mt-0.5">{description}</p>}
      </div>
      <ToggleSwitch checked={checked} onChange={onToggle} ariaLabel={label} />
    </div>
  );

  const renderSubScreen = () => {
    switch (subScreen) {
      case 'manage_posts':
        return (
          <div className="divide-y divide-neutral-100">
            <div className="py-3 text-xs font-medium text-neutral-900">
              Public ({myPublicVideos.length}) · Private ({privateVideos.length}) · Drafts ({drafts.length})
            </div>
            {myPublicVideos.map((v) => (
              <div key={v.id} className="px-4 py-3 flex items-center justify-between gap-3">
                <div
                  onClick={() => {
                    playVideoById(v.id);
                    onClose();
                  }}
                  className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer"
                >
                  <img
                    src={v.thumbnailUrl || '/og-creatorx.svg'}
                    alt={v.caption}
                    className="w-10 h-13 rounded object-cover bg-neutral-100 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-black truncate">{v.caption || 'Public video'}</p>
                    <p className="text-[11px] text-neutral-900 tabular-nums">{v.viewsCount} views · Public</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => {
                      makePublicVideoPrivate(v.id);
                      showToast('Moved to Private.');
                    }}
                    className="px-2.5 py-1.5 bg-neutral-100 rounded-lg text-[11px] font-semibold text-black hover:bg-neutral-200 cursor-pointer"
                  >
                    Private
                  </button>
                  <button
                    onClick={() => {
                      deleteVideo(v.id);
                      showToast('Post deleted.');
                    }}
                    className="p-1.5 text-neutral-900 hover:text-black cursor-pointer"
                    aria-label="Delete"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
            {privateVideos.map((v) => (
              <div key={v.id} className="px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <img
                    src={v.thumbnailUrl || '/og-creatorx.svg'}
                    alt={v.caption}
                    className="w-10 h-13 rounded object-cover bg-neutral-100 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-black truncate">{v.caption || 'Private video'}</p>
                    <p className="text-[11px] text-neutral-900">Private</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => {
                      makePrivateVideoPublic(v.id);
                      showToast('Made Public.');
                    }}
                    className="px-2.5 py-1.5 bg-blue-600 text-white rounded-lg text-[11px] font-semibold hover:bg-blue-700 cursor-pointer"
                  >
                    Publish
                  </button>
                  <button
                    onClick={() => {
                      deleteVideo(v.id);
                      showToast('Private video deleted.');
                    }}
                    className="p-1.5 text-neutral-900 hover:text-black cursor-pointer"
                    aria-label="Delete"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
            {drafts.map((d) => (
              <div key={d.id} className="px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <img
                    src={d.thumbnailUrl || '/og-creatorx.svg'}
                    alt={d.caption}
                    className="w-10 h-13 rounded object-cover bg-neutral-100 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-black truncate">{d.caption || 'Draft'}</p>
                    <p className="text-[11px] text-neutral-900">Draft · {d.savedAt}</p>
                  </div>
                </div>
                <button
                  onClick={() => {
                    deleteDraft(d.id);
                    showToast('Draft deleted.');
                  }}
                  className="p-1.5 text-neutral-900 hover:text-black cursor-pointer"
                  aria-label="Delete draft"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        );

      case 'content_preferences': {
        const categories = ['comedy', 'music', 'dance', 'talent', 'challenges'];
        const preferred = privacySettings.preferredCategories || [];
        const keywords = privacySettings.filteredKeywords || [];
        return (
          <div className="divide-y divide-neutral-100">
            <div className="py-4 space-y-3">
              <p className="text-xs font-medium text-neutral-900">Preferred categories</p>
              <div className="flex flex-wrap gap-2">
                {categories.map((cat) => {
                  const active = preferred.includes(cat);
                  return (
                    <button
                      key={cat}
                      onClick={() => {
                        const next = active ? preferred.filter((c) => c !== cat) : [...preferred, cat];
                        updatePrivacySettings({ preferredCategories: next });
                      }}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer transition-colors ${
                        active ? 'bg-blue-600 text-white' : 'bg-neutral-100 text-black'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="py-4 space-y-3">
              <p className="text-xs font-medium text-neutral-900">Filter video keywords</p>
              <form onSubmit={handleAddKeyword} className="flex gap-2">
                <input
                  type="text"
                  value={keywordInput}
                  onChange={(e) => setKeywordInput(e.target.value)}
                  placeholder="Keyword"
                  className="flex-1 px-3 py-2 border border-neutral-200 rounded-lg text-xs text-black focus:outline-none focus:border-blue-600"
                />
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg text-xs font-semibold cursor-pointer"
                >
                  Add
                </button>
              </form>
              {keywords.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {keywords.map((kw) => (
                    <button
                      key={kw}
                      onClick={() =>
                        updatePrivacySettings({
                          filteredKeywords: keywords.filter((item) => item !== kw)
                        })
                      }
                      className="px-3 py-1 bg-neutral-100 hover:bg-neutral-200 text-black text-xs font-medium rounded-lg flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>#{kw}</span>
                      <X className="w-3 h-3" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              {renderToggleRow(
                'Restricted Mode',
                Boolean(privacySettings.matureContentFilter),
                () => {
                  const next = !privacySettings.matureContentFilter;
                  updatePrivacySettings({ matureContentFilter: next });
                  showToast(next ? 'Restricted mode enabled.' : 'Restricted mode disabled.');
                }
              )}
            </div>
          </div>
        );
      }

      case 'live':
        return (
          <div className="divide-y divide-neutral-100">
            <div className="divide-y divide-neutral-100">
              {renderRadioOption('Everyone', (privacySettings.livePermissions || 'everyone') === 'everyone', () => {
                updatePrivacySettings({ livePermissions: 'everyone' });
                showToast('LIVE audience updated.');
              })}
              {renderRadioOption('Followers only', privacySettings.livePermissions === 'followers', () => {
                updatePrivacySettings({ livePermissions: 'followers' });
                showToast('LIVE audience updated.');
              })}
              {renderRadioOption('Subscribers', privacySettings.livePermissions === 'subscribers', () => {
                updatePrivacySettings({ livePermissions: 'subscribers' });
                showToast('LIVE audience updated.');
              })}
            </div>
            <div className="divide-y divide-neutral-100">
              {renderToggleRow('Filter LIVE comments', privacySettings.liveCommentFilter !== false, () => {
                updatePrivacySettings({ liveCommentFilter: privacySettings.liveCommentFilter === false });
              })}
              {renderToggleRow('LIVE Gifts', privacySettings.liveGiftsEnabled !== false, () => {
                updatePrivacySettings({ liveGiftsEnabled: privacySettings.liveGiftsEnabled === false });
              })}
            </div>
          </div>
        );

      case 'notifications':
        return (
          <div className="divide-y divide-neutral-100">
            {renderToggleRow('Push notifications', privacySettings.notificationsEnabled !== false, () => {
              const next = privacySettings.notificationsEnabled === false;
              updatePrivacySettings({ notificationsEnabled: next });
              showToast(next ? 'Notifications enabled.' : 'Notifications paused.');
            })}
            {renderToggleRow('Arena updates', notifs.arena !== false, () => {
              updatePrivacySettings({ notifications: { ...notifs, arena: notifs.arena === false } });
            })}
            {renderToggleRow('Likes & saves', notifs.likes !== false, () => {
              updatePrivacySettings({ notifications: { ...notifs, likes: notifs.likes === false } });
            })}
            {renderToggleRow('Comments', notifs.comments !== false, () => {
              updatePrivacySettings({ notifications: { ...notifs, comments: notifs.comments === false } });
            })}
            {renderToggleRow('New followers', notifs.followers !== false, () => {
              updatePrivacySettings({ notifications: { ...notifs, followers: notifs.followers === false } });
            })}
            {renderToggleRow('Direct messages', notifs.dms !== false, () => {
              updatePrivacySettings({ notifications: { ...notifs, dms: notifs.dms === false } });
            })}
          </div>
        );

      case 'wellbeing':
        return (
          <div className="divide-y divide-neutral-100">
            <div className="py-3.5 flex items-center justify-between">
              <span className="text-[14px] font-medium text-black">Daily screen time</span>
              <select
                value={privacySettings.screenTimeLimitMinutes || 0}
                onChange={(e) => {
                  updatePrivacySettings({ screenTimeLimitMinutes: Number(e.target.value) });
                  showToast('Daily limit saved.');
                }}
                className="px-3 py-1.5 border border-neutral-200 rounded-lg text-xs font-semibold text-black bg-white"
              >
                <option value={0}>Off</option>
                <option value={30}>30 min</option>
                <option value={60}>60 min</option>
                <option value={90}>90 min</option>
                <option value={120}>120 min</option>
              </select>
            </div>
            <div className="py-3.5 flex items-center justify-between">
              <span className="text-[14px] font-medium text-black">Break reminders</span>
              <select
                value={privacySettings.breakReminderMinutes || 0}
                onChange={(e) => {
                  updatePrivacySettings({ breakReminderMinutes: Number(e.target.value) });
                  showToast('Break reminder updated.');
                }}
                className="px-3 py-1.5 border border-neutral-200 rounded-lg text-xs font-semibold text-black bg-white"
              >
                <option value={0}>Off</option>
                <option value={15}>15 min</option>
                <option value={30}>30 min</option>
                <option value={60}>60 min</option>
              </select>
            </div>
            {renderToggleRow('Sleep reminders', Boolean(privacySettings.sleepReminderEnabled), () => {
              updatePrivacySettings({ sleepReminderEnabled: !privacySettings.sleepReminderEnabled });
              showToast('Sleep reminder updated.');
            })}
            {privacySettings.sleepReminderEnabled && (
              <div className="py-3.5 flex items-center justify-between">
                <span className="text-xs font-semibold text-black">Bedtime</span>
                <input
                  type="time"
                  value={privacySettings.sleepReminderTime || '22:30'}
                  onChange={(e) => updatePrivacySettings({ sleepReminderTime: e.target.value })}
                  className="border border-neutral-200 rounded-lg px-2.5 py-1 text-xs tabular-nums text-black"
                />
              </div>
            )}
          </div>
        );

      case 'family_pairing':
        return (
          <div className="divide-y divide-neutral-100">
            <div className="divide-y divide-neutral-100">
              {renderRadioOption('Off', (privacySettings.familyPairingMode || 'off') === 'off', () => {
                updatePrivacySettings({ familyPairingMode: 'off' });
                showToast('Family Pairing off.');
              })}
              {renderRadioOption('Parent / Guardian', privacySettings.familyPairingMode === 'parent', () => {
                updatePrivacySettings({
                  familyPairingMode: 'parent',
                  familyPairingCode: privacySettings.familyPairingCode || String(Math.floor(100000 + Math.random() * 900000))
                });
                showToast('Parent role activated.');
              })}
              {renderRadioOption('Teen', privacySettings.familyPairingMode === 'teen', () => {
                updatePrivacySettings({
                  familyPairingMode: 'teen',
                  familyPairingCode: privacySettings.familyPairingCode || String(Math.floor(100000 + Math.random() * 900000))
                });
                showToast('Teen role activated.');
              })}
            </div>
            {privacySettings.familyPairingMode && privacySettings.familyPairingMode !== 'off' && (
              <div className="py-3.5 flex items-center justify-between">
                <span className="text-xs font-semibold text-black">Pairing code</span>
                <span className="text-sm font-semibold tabular-nums text-blue-600 tracking-widest">
                  {privacySettings.familyPairingCode || 'Pending setup'}
                </span>
              </div>
            )}
            <div>
              {renderToggleRow('Family Restricted Mode', Boolean(privacySettings.familyRestrictedMode), () => {
                updatePrivacySettings({ familyRestrictedMode: !privacySettings.familyRestrictedMode });
              })}
            </div>
          </div>
        );

      case 'account':
        return (
          <div className="space-y-5">
            <div className="divide-y divide-neutral-100 text-xs border-b border-neutral-100">
              <div className="py-3.5 flex items-center justify-between gap-4">
                <span className="font-medium text-neutral-900">Username</span>
                <span className="font-semibold text-black truncate">@{currentUser?.username || 'creator'}</span>
              </div>
              <div className="py-3.5 flex items-center justify-between gap-4">
                <span className="font-medium text-neutral-900">Display name</span>
                <span className="font-semibold text-black truncate">{currentUser?.name || 'Creator'}</span>
              </div>
              <div className="py-3.5 flex items-center justify-between gap-4">
                <span className="font-medium text-neutral-900">Email</span>
                <span className="font-semibold text-black truncate">{currentUser?.email || 'Not provided'}</span>
              </div>
            </div>

            <div className="space-y-2.5">
              <button
                onClick={() => {
                  onClose();
                  onOpenEditProfile();
                }}
                className="w-full min-h-[44px] py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer"
              >
                Edit profile
              </button>
              <button
                onClick={handleDownloadData}
                className="w-full min-h-[44px] py-2.5 bg-neutral-100 hover:bg-neutral-200 text-black text-xs font-semibold rounded-xl transition-colors cursor-pointer"
              >
                Download your data
              </button>
            </div>
          </div>
        );

      case 'security':
        return (
          <div className="divide-y divide-neutral-100">
            <div>
              {renderToggleRow('2-step verification', Boolean(privacySettings.twoFactorEnabled), () => {
                const next = !privacySettings.twoFactorEnabled;
                updatePrivacySettings({ twoFactorEnabled: next });
                showToast(next ? '2FA activated.' : '2FA disabled.');
              })}
            </div>

            <form onSubmit={handlePasswordChange} className="py-4 space-y-3">
              <h4 className="text-sm font-semibold tracking-tight text-black">Change password</h4>
              {errorMsg && <p className="text-xs font-medium text-red-600">{errorMsg}</p>}
              <div className="space-y-2.5 text-xs">
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                  placeholder="Current password"
                  className="w-full px-3.5 py-2.5 border border-neutral-200 rounded-lg text-black focus:outline-none focus:border-blue-600 bg-white"
                />
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                  placeholder="New password (min 6 chars)"
                  className="w-full px-3.5 py-2.5 border border-neutral-200 rounded-lg text-black focus:outline-none focus:border-blue-600 bg-white"
                />
              </div>
              <button
                type="submit"
                disabled={passwordLoading}
                className="w-full min-h-[44px] py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer"
              >
                {passwordLoading ? 'Updating...' : 'Update password'}
              </button>
            </form>
          </div>
        );

      case 'blocked_accounts':
        return (
          <div className="divide-y divide-neutral-100">
            {blockedUsers.length === 0 ? (
              <div className="py-12 text-center">
                <p className="text-sm font-semibold text-black">No blocked accounts</p>
              </div>
            ) : (
              blockedUsers.map((uid) => {
                const match = creators.find((c) => c.id === uid || c.username === uid);
                return (
                  <div key={uid} className="py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={match?.avatar || '/avatar-default.svg'}
                        alt={match?.displayName || uid}
                        className="w-9 h-9 rounded-full object-cover bg-neutral-100 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-black truncate">{match?.displayName || uid}</p>
                        <p className="text-[11px] text-neutral-900 truncate">@{match?.username || uid}</p>
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        unblockUser(uid);
                        showToast(`Unblocked ${match?.displayName || uid}.`);
                      }}
                      className="px-3 py-1.5 bg-neutral-100 hover:bg-neutral-200 rounded-lg text-xs font-semibold text-black cursor-pointer shrink-0"
                    >
                      Unblock
                    </button>
                  </div>
                );
              })
            )}
          </div>
        );

      case 'comments':
        return (
          <div className="divide-y divide-neutral-100">
            <div className="divide-y divide-neutral-100">
              {renderRadioOption('Everyone', privacySettings.commentPermissions === 'everyone', () => {
                updatePrivacySettings({ commentPermissions: 'everyone' });
                showToast('Comments updated.');
              })}
              {renderRadioOption('Followers only', privacySettings.commentPermissions === 'followers', () => {
                updatePrivacySettings({ commentPermissions: 'followers' });
                showToast('Comments updated.');
              })}
              {renderRadioOption('No one', privacySettings.commentPermissions === 'off', () => {
                updatePrivacySettings({ commentPermissions: 'off' });
                showToast('Comments disabled.');
              })}
            </div>
            <div>
              {renderToggleRow('Filter spam comments', privacySettings.commentSpamFilter !== false, () => {
                updatePrivacySettings({ commentSpamFilter: privacySettings.commentSpamFilter === false });
              })}
            </div>
          </div>
        );

      case 'mentions':
        return (
          <div className="divide-y divide-neutral-100">
            {renderRadioOption('Everyone', (privacySettings.mentionPermissions || 'everyone') === 'everyone', () => {
              updatePrivacySettings({ mentionPermissions: 'everyone' });
              showToast('Mentions updated.');
            })}
            {renderRadioOption('Followers', privacySettings.mentionPermissions === 'followers', () => {
              updatePrivacySettings({ mentionPermissions: 'followers' });
              showToast('Mentions updated.');
            })}
            {renderRadioOption('No one', privacySettings.mentionPermissions === 'none', () => {
              updatePrivacySettings({ mentionPermissions: 'none' });
              showToast('Mentions disabled.');
            })}
          </div>
        );

      case 'direct_messages':
        return (
          <div className="divide-y divide-neutral-100">
            <div className="divide-y divide-neutral-100">
              {renderRadioOption('Everyone', privacySettings.directMessagePermissions === 'everyone', () => {
                updatePrivacySettings({ directMessagePermissions: 'everyone' });
                showToast('Direct messages updated.');
              })}
              {renderRadioOption('Followers', (privacySettings.directMessagePermissions || 'followers') === 'followers', () => {
                updatePrivacySettings({ directMessagePermissions: 'followers' });
                showToast('Direct messages updated.');
              })}
              {renderRadioOption('No one', privacySettings.directMessagePermissions === 'off', () => {
                updatePrivacySettings({ directMessagePermissions: 'off' });
                showToast('Direct messages turned off.');
              })}
            </div>
            <div>
              {renderToggleRow('Read receipts', privacySettings.readReceiptsEnabled !== false, () => {
                updatePrivacySettings({ readReceiptsEnabled: privacySettings.readReceiptsEnabled === false });
              })}
            </div>
          </div>
        );

      case 'reuse_content':
        return (
          <div className="divide-y divide-neutral-100">
            {renderToggleRow('Duet & Remix', privacySettings.allowDuetOrRemix !== false, () => {
              updatePrivacySettings({ allowDuetOrRemix: privacySettings.allowDuetOrRemix === false });
            })}
            {renderToggleRow('Stitch & Reaction', privacySettings.allowStitchOrReaction !== false, () => {
              updatePrivacySettings({ allowStitchOrReaction: privacySettings.allowStitchOrReaction === false });
            })}
            {renderToggleRow('Stickers', privacySettings.allowStickerReuse !== false, () => {
              updatePrivacySettings({ allowStickerReuse: privacySettings.allowStickerReuse === false });
            })}
          </div>
        );

      case 'downloads':
        return (
          <div className="divide-y divide-neutral-100">
            {renderToggleRow('Video downloads', privacySettings.allowVideoDownloads !== false, () => {
              updatePrivacySettings({ allowVideoDownloads: privacySettings.allowVideoDownloads === false });
            })}
          </div>
        );

      case 'following_list':
        return (
          <div className="divide-y divide-neutral-100">
            {renderRadioOption('Everyone', (privacySettings.followingListPrivacy || 'everyone') === 'everyone', () => {
              updatePrivacySettings({ followingListPrivacy: 'everyone' });
              showToast('Updated.');
            })}
            {renderRadioOption('Only you', privacySettings.followingListPrivacy === 'private', () => {
              updatePrivacySettings({ followingListPrivacy: 'private' });
              showToast('Updated.');
            })}
          </div>
        );

      case 'liked_videos':
        return (
          <div className="divide-y divide-neutral-100">
            {renderRadioOption('Everyone', privacySettings.likedVideosPrivacy === 'public', () => {
              updatePrivacySettings({ likedVideosPrivacy: 'public' });
              showToast('Updated.');
            })}
            {renderRadioOption('Only you', privacySettings.likedVideosPrivacy === 'private', () => {
              updatePrivacySettings({ likedVideosPrivacy: 'private' });
              showToast('Updated.');
            })}
          </div>
        );

      case 'viewers':
        return (
          <div className="divide-y divide-neutral-100">
            {renderToggleRow('Profile view history', privacySettings.profileViewHistory !== false, () => {
              updatePrivacySettings({ profileViewHistory: privacySettings.profileViewHistory === false });
            })}
            {renderToggleRow('Post view history', privacySettings.postViewHistory !== false, () => {
              updatePrivacySettings({ postViewHistory: privacySettings.postViewHistory === false });
            })}
          </div>
        );

      case 'music':
        return (
          <div className="divide-y divide-neutral-100">
            {savedSoundsList.length === 0 ? (
              <div className="py-12 text-center">
                <p className="text-sm font-semibold text-black">No saved sounds</p>
              </div>
            ) : (
              savedSoundsList.map((s) => (
                <div key={s.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-black truncate">{s.title}</p>
                    <p className="text-[11px] text-neutral-900 truncate">{s.artist}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => {
                        setSelectedSoundForCreate(s);
                        openCreatePicker();
                        onClose();
                      }}
                      className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-[11px] font-semibold cursor-pointer"
                    >
                      Use
                    </button>
                    <button
                      onClick={() => toggleSaveSound(s.id)}
                      className="px-2.5 py-1.5 bg-neutral-100 rounded-lg text-[11px] font-semibold text-black cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        );

      case 'inbox_messaging':
        return (
          <div className="divide-y divide-neutral-100">
            {renderToggleRow('Message requests filter', privacySettings.messageRequestFilter !== false, () => {
              updatePrivacySettings({ messageRequestFilter: privacySettings.messageRequestFilter === false });
            })}
            {renderToggleRow('Read status', privacySettings.readReceiptsEnabled !== false, () => {
              updatePrivacySettings({ readReceiptsEnabled: privacySettings.readReceiptsEnabled === false });
            })}
            {renderToggleRow('Suggested creators', privacySettings.suggestContactsToMessage !== false, () => {
              updatePrivacySettings({ suggestContactsToMessage: privacySettings.suggestContactsToMessage === false });
            })}
          </div>
        );

      case 'activity_centre':
        return (
          <div className="divide-y divide-neutral-100 text-xs">
            <div className="py-3.5 flex items-center justify-between">
              <span className="font-medium text-black">Published videos</span>
              <span className="font-semibold tabular-nums text-black">{myPublicVideos.length}</span>
            </div>
            <div className="py-3.5 flex items-center justify-between">
              <span className="font-medium text-black">Private videos</span>
              <span className="font-semibold tabular-nums text-black">{privateVideos.length}</span>
            </div>
            <div className="py-3.5 flex items-center justify-between">
              <span className="font-medium text-black">Liked videos</span>
              <span className="font-semibold tabular-nums text-black">{likedVideoIds.length}</span>
            </div>
            <div className="py-3.5 flex items-center justify-between">
              <span className="font-medium text-black">Saved videos</span>
              <span className="font-semibold tabular-nums text-black">{savedVideoIds.length}</span>
            </div>
            <div className="py-3.5 flex items-center justify-between">
              <span className="font-medium text-black">Drafts</span>
              <span className="font-semibold tabular-nums text-black">{drafts.length}</span>
            </div>
          </div>
        );

      case 'audience_control':
        return (
          <div className="divide-y divide-neutral-100">
            <div className="divide-y divide-neutral-100">
              {renderRadioOption('Public', (privacySettings.videoVisibility || 'everyone') === 'everyone', () => {
                updatePrivacySettings({ videoVisibility: 'everyone' });
                showToast('Updated.');
              })}
              {renderRadioOption('Followers', privacySettings.videoVisibility === 'followers', () => {
                updatePrivacySettings({ videoVisibility: 'followers' });
                showToast('Updated.');
              })}
              {renderRadioOption('Friends', privacySettings.videoVisibility === 'friends', () => {
                updatePrivacySettings({ videoVisibility: 'friends' });
                showToast('Updated.');
              })}
            </div>
            <div>
              {renderToggleRow('18+ Audience filter', Boolean(privacySettings.matureContentFilter), () => {
                updatePrivacySettings({ matureContentFilter: !privacySettings.matureContentFilter });
              })}
            </div>
          </div>
        );

      case 'ads':
        return (
          <div className="divide-y divide-neutral-100">
            <div>
              {renderToggleRow('Personalized ads', Boolean(privacySettings.personalizedAds), () => {
                const cmpRestricted = isCmpRequiredRegion();
                const currentDecision = readStoredConsentDecision();
                if (privacySettings.personalizedAds) {
                  // Rejecting personalization preserves non-personalized contextual AdSense consent when already granted
                  saveConsentDecision(currentDecision === 'granted' ? 'granted' : 'essential', false);
                  updatePrivacySettings({ personalizedAds: false });
                } else if (!cmpRestricted) {
                  saveConsentDecision('granted', true);
                  updatePrivacySettings({ personalizedAds: true });
                }
              })}
            </div>
            <div className="py-4 flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-neutral-900">Cookie &amp; Advertising Policy</span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  setCurrentTab('cookies');
                }}
                className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer shrink-0"
              >
                Read policy
              </button>
            </div>
          </div>
        );

      case 'playback':
        return (
          <div className="divide-y divide-neutral-100">
            {renderToggleRow('Auto-scroll feed', Boolean(privacySettings.autoScrollFeed), () => {
              updatePrivacySettings({ autoScrollFeed: !privacySettings.autoScrollFeed });
            })}
            {renderToggleRow('Loop videos', privacySettings.loopVideos !== false, () => {
              updatePrivacySettings({ loopVideos: privacySettings.loopVideos === false });
            })}
            {renderToggleRow('Start muted', privacySettings.startMuted !== false, () => {
              updatePrivacySettings({ startMuted: privacySettings.startMuted === false });
            })}
            {renderToggleRow('Auto-captions', privacySettings.autoCaptions !== false, () => {
              updatePrivacySettings({ autoCaptions: privacySettings.autoCaptions === false });
            })}
          </div>
        );

      case 'display':
        return (
          <div className="divide-y divide-neutral-100">
            <div className="divide-y divide-neutral-100">
              {renderRadioOption('Light', (privacySettings.displayTheme || 'light') === 'light', () => {
                updatePrivacySettings({ displayTheme: 'light' });
                showToast('Theme saved.');
              })}
              {renderRadioOption('Dark', privacySettings.displayTheme === 'dark', () => {
                updatePrivacySettings({ displayTheme: 'dark' });
                showToast('Theme saved.');
              })}
              {renderRadioOption('System', privacySettings.displayTheme === 'system', () => {
                updatePrivacySettings({ displayTheme: 'system' });
                showToast('Theme saved.');
              })}
            </div>
            <div>
              {renderToggleRow('High contrast text', Boolean(privacySettings.highContrastText), () => {
                updatePrivacySettings({ highContrastText: !privacySettings.highContrastText });
              })}
            </div>
          </div>
        );

      case 'language': {
        const langs = ['English (South Africa)', 'English (US)', 'isiZulu', 'isiXhosa', 'Afrikaans', 'Sesotho'];
        return (
          <div className="divide-y divide-neutral-100">
            <div className="divide-y divide-neutral-100">
              {langs.map((lang) =>
                renderRadioOption(lang, (privacySettings.appLanguage || 'English (South Africa)') === lang, () => {
                  updatePrivacySettings({ appLanguage: lang });
                  showToast(`Language set to ${lang}.`);
                })
              )}
            </div>
            <div>
              {renderToggleRow('Always translate captions', Boolean(privacySettings.autoTranslateCaptions), () => {
                updatePrivacySettings({ autoTranslateCaptions: !privacySettings.autoTranslateCaptions });
              })}
            </div>
          </div>
        );
      }

      case 'accessibility':
        return (
          <div className="divide-y divide-neutral-100">
            {renderToggleRow('Reduce motion', Boolean(privacySettings.reduceMotion), () => {
              updatePrivacySettings({ reduceMotion: !privacySettings.reduceMotion });
            })}
            {renderToggleRow('Always show captions', Boolean(privacySettings.alwaysShowCaptions), () => {
              updatePrivacySettings({ alwaysShowCaptions: !privacySettings.alwaysShowCaptions });
            })}
          </div>
        );

      case 'contacts_location':
        return (
          <div className="divide-y divide-neutral-100">
            {renderToggleRow('Sync contacts', Boolean(privacySettings.contactSyncingEnabled), () => {
              updatePrivacySettings({ contactSyncingEnabled: !privacySettings.contactSyncingEnabled });
            })}
            {renderToggleRow('Suggest account to contacts', privacySettings.allowContactDiscovery !== false, () => {
              updatePrivacySettings({ allowContactDiscovery: privacySettings.allowContactDiscovery === false });
            })}
            {renderToggleRow('Location services', (privacySettings.locationAccess || 'off') === 'while_using', () => {
              const next = privacySettings.locationAccess === 'while_using' ? 'off' : 'while_using';
              updatePrivacySettings({ locationAccess: next });
            })}
          </div>
        );

      case 'offline_videos':
        return (
          <div className="divide-y divide-neutral-100">
            <div>
              {renderToggleRow('Download over Wi-Fi only', privacySettings.offlineWifiOnly !== false, () => {
                updatePrivacySettings({ offlineWifiOnly: privacySettings.offlineWifiOnly === false });
              })}
            </div>
            <div className="divide-y divide-neutral-100">
              {savedVideosList.length === 0 ? (
                <p className="text-xs text-neutral-900 py-8 text-center">No saved videos.</p>
              ) : (
                savedVideosList.map((v) => (
                  <div key={v.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={v.thumbnailUrl || '/og-creatorx.svg'}
                        alt={v.caption}
                        className="w-10 h-12 rounded object-cover shrink-0 bg-neutral-100"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-black truncate">{v.caption}</p>
                        <p className="text-[11px] text-neutral-900 truncate">@{v.creatorUsername}</p>
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        playVideoById(v.id);
                        onClose();
                      }}
                      className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-[11px] font-semibold cursor-pointer shrink-0"
                    >
                      Play
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        );

      case 'free_up_space':
        return (
          <div className="divide-y divide-neutral-100">
            <div className="py-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-[14px] font-medium text-black">Cache</p>
                <p className="text-xs text-neutral-900 tabular-nums mt-0.5">{storageStats.cacheKb} KB</p>
              </div>
              <button
                onClick={handleClearCache}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl cursor-pointer shrink-0"
              >
                Clear
              </button>
            </div>
            <div className="py-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-[14px] font-medium text-black">Drafts</p>
                <p className="text-xs text-neutral-900 mt-0.5">{drafts.length} saved</p>
              </div>
              <button
                onClick={() => setSubScreen('manage_posts')}
                className="px-4 py-2 bg-neutral-100 hover:bg-neutral-200 text-black text-xs font-semibold rounded-xl cursor-pointer shrink-0"
              >
                Manage
              </button>
            </div>
          </div>
        );

      case 'wallpaper':
        return (
          <div className="divide-y divide-neutral-100">
            {renderRadioOption('Clean White', (privacySettings.chatWallpaper || 'white') === 'white', () => {
              updatePrivacySettings({ chatWallpaper: 'white' });
              showToast('Wallpaper updated.');
            })}
            {renderRadioOption('Soft Slate', privacySettings.chatWallpaper === 'slate', () => {
              updatePrivacySettings({ chatWallpaper: 'slate' });
              showToast('Wallpaper updated.');
            })}
            {renderRadioOption('Midnight Dark', privacySettings.chatWallpaper === 'dark', () => {
              updatePrivacySettings({ chatWallpaper: 'dark' });
              showToast('Wallpaper updated.');
            })}
            {renderRadioOption('Minimal Grid', privacySettings.chatWallpaper === 'grid', () => {
              updatePrivacySettings({ chatWallpaper: 'grid' });
              showToast('Wallpaper updated.');
            })}
          </div>
        );

      case 'privacy_centre':
        return (
          <div className="py-2 space-y-4 text-xs text-neutral-900 leading-relaxed">
            <h3 className="text-sm font-semibold tracking-tight text-black">Creator X Privacy Centre</h3>
            <p>
              Your credentials and profile preferences are protected with row-level access controls. Private videos remain accessible only to your signed-in account.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleDownloadData}
                className="px-4 py-2.5 bg-blue-600 text-white font-semibold rounded-xl cursor-pointer"
              >
                Download account archive
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  setCurrentTab('privacy');
                }}
                className="px-4 py-2.5 bg-neutral-100 hover:bg-neutral-200 text-black font-semibold rounded-xl cursor-pointer"
              >
                Full Privacy Policy
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  setCurrentTab('cookies');
                }}
                className="px-4 py-2.5 bg-neutral-100 hover:bg-neutral-200 text-black font-semibold rounded-xl cursor-pointer"
              >
                Cookie &amp; Ads Policy
              </button>
            </div>
          </div>
        );

      case 'terms_policies':
        return (
          <div className="py-2 space-y-3 text-xs text-neutral-900 leading-relaxed">
            <h3 className="text-sm font-semibold tracking-tight text-black">Terms &amp; Community Policies</h3>
            <p>
              <strong className="text-black">1. Originality:</strong> Videos entered into Arena tournaments must be original creations.
            </p>
            <p>
              <strong className="text-black">2. Payouts:</strong> Creator earnings are distributed to verified payout accounts subject to minimum withdrawal rules.
            </p>
            <p>
              <strong className="text-black">3. Conduct:</strong> Harassment, copyright violations, and vote manipulation are prohibited.
            </p>
            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  setCurrentTab('terms');
                }}
                className="px-3.5 py-2 bg-blue-600 text-white font-semibold rounded-xl cursor-pointer"
              >
                Full Terms &amp; Conditions
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  setCurrentTab('guidelines');
                }}
                className="px-3.5 py-2 bg-neutral-100 text-black font-semibold rounded-xl cursor-pointer"
              >
                Community Guidelines
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  setCurrentTab('copyright');
                }}
                className="px-3.5 py-2 bg-neutral-100 text-black font-semibold rounded-xl cursor-pointer"
              >
                Copyright &amp; IP
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  setCurrentTab('reporting');
                }}
                className="px-3.5 py-2 bg-neutral-100 text-black font-semibold rounded-xl cursor-pointer"
              >
                Content Reporting
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  setCurrentTab('about');
                }}
                className="px-3.5 py-2 bg-neutral-100 text-black font-semibold rounded-xl cursor-pointer"
              >
                About Creator X
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  setCurrentTab('contact');
                }}
                className="px-3.5 py-2 bg-neutral-100 text-black font-semibold rounded-xl cursor-pointer"
              >
                Contact Us
              </button>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4 select-none animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white rounded-t-2xl sm:rounded-2xl h-[92vh] sm:h-[85vh] flex flex-col shadow-2xl overflow-hidden border border-neutral-200 relative"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div className="flex items-center justify-between px-3 h-14 bg-white border-b border-neutral-100 shrink-0">
          <button
            onClick={() => {
              if (subScreen !== 'index') {
                setSubScreen('index');
                setErrorMsg(null);
              } else {
                onClose();
              }
            }}
            className="w-11 h-11 min-w-[44px] min-h-[44px] -ml-1 flex items-center justify-center rounded-full text-black hover:bg-neutral-100 transition-colors cursor-pointer shrink-0"
            aria-label={subScreen !== 'index' ? 'Back' : 'Close'}
          >
            <ArrowLeft className="w-5 h-5 stroke-[1.75]" />
          </button>

          <h2 className="text-[16px] font-semibold tracking-tight text-black truncate px-2">
            {SCREEN_TITLES[subScreen]}
          </h2>

          <button
            onClick={onClose}
            className="w-11 h-11 min-w-[44px] min-h-[44px] -mr-1 flex items-center justify-center rounded-full text-black hover:bg-neutral-100 transition-colors cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5 stroke-[1.75]" />
          </button>
        </div>

        {/* Toast Banner */}
        {toastMsg && (
          <div className="bg-blue-600 text-white px-5 py-2.5 flex items-center gap-2 text-xs font-semibold shrink-0">
            <CheckCircle2 className="w-4 h-4 text-white shrink-0" />
            <span>{toastMsg}</span>
          </div>
        )}

        {/* Body */}
        {subScreen === 'index' ? (
          <div className="flex-1 overflow-y-auto bg-white pb-8">
            {/* Search Box matching SearchModal */}
            <div className="px-4 py-3 sticky top-0 bg-white border-b border-neutral-100 z-10">
              <div className="flex items-center bg-neutral-100/90 rounded-lg pl-3 pr-1 min-h-[40px] gap-1.5 focus-within:bg-neutral-100 focus-within:ring-1 focus-within:ring-neutral-300 transition-colors">
                <Search className="w-4 h-4 text-neutral-900 shrink-0 pointer-events-none stroke-[1.75]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search"
                  className="flex-1 min-w-0 w-full bg-transparent text-xs font-medium text-black placeholder-neutral-400 outline-none border-none p-0 focus:outline-none focus:ring-0"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="w-8 h-8 flex items-center justify-center text-neutral-900 hover:text-black cursor-pointer shrink-0 rounded-full"
                    aria-label="Clear search"
                  >
                    <X className="w-4 h-4 stroke-[1.75]" />
                  </button>
                )}
              </div>
            </div>

            {/* Clean Categorized Sections on White */}
            <div className="divide-y divide-neutral-100">
              {filteredSections.map((sec) => (
                <div key={sec.title} className="pt-4 pb-1">
                  <h3 className="text-xs font-medium text-neutral-900 px-5 pb-1">
                    {sec.title}
                  </h3>
                  <div className="divide-y divide-neutral-100">
                    {sec.items.map((item) => {
                      const Icon = item.Icon;
                      if (item.isToggle) {
                        return (
                          <div
                            key={item.id}
                            className="w-full min-h-[50px] px-5 py-2.5 flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3.5 min-w-0">
                              <Icon className="w-[19px] h-[19px] text-neutral-900 shrink-0 stroke-[1.75]" />
                              <span className="text-[14px] font-medium text-black truncate">
                                {item.label}
                              </span>
                            </div>
                            <ToggleSwitch
                              checked={Boolean(item.checked)}
                              onChange={item.onClick}
                              ariaLabel={item.label}
                            />
                          </div>
                        );
                      }

                      return (
                        <button
                          key={item.id}
                          onClick={item.onClick}
                          className="w-full min-h-[50px] px-5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-neutral-50 transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-3.5 min-w-0">
                            <Icon className="w-[19px] h-[19px] text-neutral-900 shrink-0 stroke-[1.75]" />
                            <span className="text-[14px] font-medium text-black truncate">
                              {item.label}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {item.value && (
                              <span className="text-xs text-neutral-900 capitalize">
                                {item.value}
                              </span>
                            )}
                            <ChevronRight className="w-4 h-4 text-neutral-900" />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto bg-white px-5 py-3">{renderSubScreen()}</div>
        )}

        {/* Log Out Confirmation Modal */}
        {confirmLogoutOpen && (
          <div className="absolute inset-0 z-30 bg-black/45 flex items-center justify-center p-5">
            <div className="w-full max-w-xs bg-white rounded-2xl p-5 shadow-2xl border border-neutral-200 space-y-4">
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-black">Log out of Creator X?</h3>
                <p className="text-xs text-neutral-900">
                  @{currentUser?.username || 'creator_x'}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setConfirmLogoutOpen(false)}
                  className="flex-1 py-2.5 bg-neutral-100 hover:bg-neutral-200 rounded-xl text-xs font-semibold text-black cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    logout();
                    setConfirmLogoutOpen(false);
                    onClose();
                  }}
                  className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Log out
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
