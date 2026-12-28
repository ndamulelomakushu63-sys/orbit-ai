import React, { useState } from 'react';
import {
  X,
  MessageCircle,
  Video,
  BarChart3,
  DollarSign,
  Wallet,
  Award,
  Trophy,
  Settings,
  HelpCircle,
  LogOut,
  ChevronRight,
  BadgeCheck,
  ArrowLeftRight,
  Music,
  Info,
  ShieldCheck,
  FileText,
  Scale,
  Mail,
  Copyright,
  Flag,
  Cookie,
  BookOpen,
  Briefcase,
  Smartphone
} from 'lucide-react';
import { useCreatorX, CreatorXTab } from '../../../services/creatorxState';
import { VerifiedBadge } from '../VerifiedBadge';
import { isAuthorizedAdminEmailClient } from '../../../services/musicApi';
import { formatCurrency } from '../../../utils/formatCurrency';

export type MenuModalType =
  | 'inbox'
  | 'studio'
  | 'admin_music'
  | 'analytics'
  | 'monetization'
  | 'earnings'
  | 'verification'
  | 'rewards'
  | 'competitions'
  | 'privacy'
  | 'account'
  | 'security'
  | 'notifications'
  | 'help'
  | null;

interface CreatorMenuDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenModal: (type: MenuModalType) => void;
}

export const CreatorMenuDrawer: React.FC<CreatorMenuDrawerProps> = ({
  isOpen,
  onClose,
  onOpenModal
}) => {
  const {
    currentUser,
    logout,
    monetizationData,
    verificationData,
    directMessages,
    openAuthModal,
    setCurrentTab
  } = useCreatorX();

  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);

  if (!isOpen) return null;

  const isAuthenticated = Boolean(currentUser && !currentUser.uid.startsWith('guest_'));

  const handleOpenInfoPage = (tab: CreatorXTab) => {
    onClose();
    setCurrentTab(tab);
  };

  const unreadMessagesCount = directMessages.filter((m) => !m.read).length;

  const verificationLabel =
    verificationData.status === 'approved'
      ? 'Verified'
      : verificationData.status === 'under_review'
      ? 'In review'
      : undefined;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-xs select-none transition-opacity animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[340px] sm:max-w-sm bg-white h-full shadow-2xl flex flex-col border-l border-neutral-100 overflow-hidden relative animate-in slide-in-from-right duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between px-5 h-14 bg-white border-b border-neutral-100 shrink-0">
          <span className="text-[15px] font-bold tracking-[0.08em] text-black uppercase whitespace-nowrap">
            CREATOR <span className="text-red-600">X</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="w-11 h-11 min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-full text-black hover:bg-neutral-100 transition-colors cursor-pointer"
            aria-label="Close menu"
          >
            <X className="w-5 h-5 stroke-[1.75]" />
          </button>
        </div>

        {/* Drawer Scrollable Content */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden bg-white pb-6">
          {/* Compact User Identity Row */}
          <div className="px-5 py-4 border-b border-neutral-100 flex items-center gap-3">
            {currentUser?.avatarUrl ? (
              <img
                src={currentUser.avatarUrl}
                alt={currentUser.name || 'Creator'}
                className="w-11 h-11 rounded-full object-cover border border-neutral-200 shrink-0"
              />
            ) : (
              <div className="w-11 h-11 rounded-full bg-neutral-100 border border-neutral-200 flex items-center justify-center shrink-0 text-sm font-semibold text-black">
                CX
              </div>
            )}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="text-sm font-semibold text-black truncate">
                  {currentUser ? currentUser.name : 'Welcome to Creator X'}
                </p>
                {currentUser && verificationData.status === 'approved' && (
                  <VerifiedBadge size="xs" />
                )}
              </div>
              <p className="text-xs text-neutral-900 truncate mt-0.5">
                {currentUser ? `@${currentUser.username || 'creator'}` : 'Sign up or log in to sync'}
              </p>
            </div>
          </div>

          {/* Brand Campaigns & Creator X Mobile Destinations (visible to all users) */}
          <div className="border-b border-neutral-100 divide-y divide-neutral-100">
            <a
              href="/campaigns"
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                e.preventDefault();
                handleOpenInfoPage('campaigns');
              }}
              className="w-full min-h-[52px] px-5 flex items-center justify-between text-left hover:bg-neutral-50 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <Briefcase className="w-[19px] h-[19px] text-black shrink-0 stroke-[1.75]" />
                <span className="text-[14px] font-medium text-black truncate">Brand Campaigns</span>
              </div>
              <ChevronRight className="w-4 h-4 text-black shrink-0" />
            </a>
            <a
              href="/mobile"
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                e.preventDefault();
                handleOpenInfoPage('mobile');
              }}
              className="w-full min-h-[52px] px-5 flex items-center justify-between text-left hover:bg-neutral-50 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <Smartphone className="w-[19px] h-[19px] text-black shrink-0 stroke-[1.75]" />
                <span className="text-[14px] font-medium text-black truncate">Creator X Mobile</span>
              </div>
              <ChevronRight className="w-4 h-4 text-black shrink-0" />
            </a>
          </div>

          {/* Primary Communication: Chats / Inbox */}
          {isAuthenticated && (
            <>
              <div className="border-b border-neutral-100">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenModal('inbox');
                  }}
                  className="w-full min-h-[52px] px-5 flex items-center justify-between text-left hover:bg-neutral-50 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <MessageCircle className="w-[19px] h-[19px] text-neutral-900 shrink-0 stroke-[1.75]" />
                    <span className="text-[14px] font-medium text-black truncate">Chats / Inbox</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {unreadMessagesCount > 0 && (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold tabular-nums text-blue-600">
                        <span className="w-1.5 h-1.5 rounded-full bg-blue-600 shrink-0" />
                        <span>{unreadMessagesCount > 99 ? '99+' : unreadMessagesCount}</span>
                      </span>
                    )}
                    <ChevronRight className="w-4 h-4 text-neutral-900" />
                  </div>
                </button>
              </div>

              {/* Section 1: Creator Tools */}
              <div className="pt-4 pb-1 border-b border-neutral-100">
                <p className="text-xs font-medium text-neutral-900 px-5 pb-1.5">
                  Creator tools
                </p>
            <div className="divide-y divide-neutral-100">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenModal('studio');
                }}
                className="w-full min-h-[48px] px-5 flex items-center justify-between text-left hover:bg-neutral-50 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <Video className="w-[19px] h-[19px] text-neutral-900 shrink-0 stroke-[1.75]" />
                  <span className="text-[14px] font-medium text-black truncate">Creator Studio</span>
                </div>
                <ChevronRight className="w-4 h-4 text-neutral-900 shrink-0" />
              </button>

              {isAuthorizedAdminEmailClient(currentUser?.email) && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenModal('admin_music');
                  }}
                  className="w-full min-h-[48px] px-5 flex items-center justify-between text-left hover:bg-neutral-50 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <Music className="w-[19px] h-[19px] text-neutral-900 shrink-0 stroke-[1.75]" />
                    <span className="text-[14px] font-medium text-black truncate">Admin Music &amp; Moderation</span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-neutral-900 shrink-0" />
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenModal('analytics');
                }}
                className="w-full min-h-[48px] px-5 flex items-center justify-between text-left hover:bg-neutral-50 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <BarChart3 className="w-[19px] h-[19px] text-neutral-900 shrink-0 stroke-[1.75]" />
                  <span className="text-[14px] font-medium text-black truncate">Creator Analytics</span>
                </div>
                <ChevronRight className="w-4 h-4 text-neutral-900 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenModal('verification');
                }}
                className="w-full min-h-[48px] px-5 flex items-center justify-between text-left hover:bg-neutral-50 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <BadgeCheck className="w-[19px] h-[19px] text-neutral-900 shrink-0 stroke-[1.75]" />
                  <span className="text-[14px] font-medium text-black truncate">Verification</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {verificationLabel && (
                    <span className="text-xs font-medium text-blue-600">{verificationLabel}</span>
                  )}
                  <ChevronRight className="w-4 h-4 text-neutral-900" />
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenModal('monetization');
                }}
                className="w-full min-h-[48px] px-5 flex items-center justify-between text-left hover:bg-neutral-50 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <DollarSign className="w-[19px] h-[19px] text-neutral-900 shrink-0 stroke-[1.75]" />
                  <span className="text-[14px] font-medium text-black truncate">Monetization</span>
                </div>
                <ChevronRight className="w-4 h-4 text-neutral-900 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenModal('earnings');
                }}
                className="w-full min-h-[48px] px-5 flex items-center justify-between text-left hover:bg-neutral-50 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <Wallet className="w-[19px] h-[19px] text-neutral-900 shrink-0 stroke-[1.75]" />
                  <span className="text-[14px] font-medium text-black truncate">Earnings &amp; Balance</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-xs font-semibold tabular-nums text-blue-600">
                    {formatCurrency(monetizationData.verifiedEarnings)}
                  </span>
                  <ChevronRight className="w-4 h-4 text-neutral-900" />
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenModal('rewards');
                }}
                className="w-full min-h-[48px] px-5 flex items-center justify-between text-left hover:bg-neutral-50 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <Award className="w-[19px] h-[19px] text-neutral-900 shrink-0 stroke-[1.75]" />
                  <span className="text-[14px] font-medium text-black truncate">Creator Rewards</span>
                </div>
                <ChevronRight className="w-4 h-4 text-neutral-900 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenModal('competitions');
                }}
                className="w-full min-h-[48px] px-5 flex items-center justify-between text-left hover:bg-neutral-50 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <Trophy className="w-[19px] h-[19px] text-neutral-900 shrink-0 stroke-[1.75]" />
                  <span className="text-[14px] font-medium text-black truncate">Tournament History</span>
                </div>
                <ChevronRight className="w-4 h-4 text-neutral-900 shrink-0" />
              </button>
            </div>
          </div>
            </>
          )}

          {/* Section 2: Settings & Support */}
          {isAuthenticated && (
            <div className="pt-4 pb-1 border-b border-neutral-100">
              <p className="text-xs font-medium text-neutral-900 px-5 pb-1.5">
                Settings &amp; support
              </p>
              <div className="divide-y divide-neutral-100">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenModal('privacy');
                  }}
                  className="w-full min-h-[48px] px-5 flex items-center justify-between text-left hover:bg-neutral-50 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <Settings className="w-[19px] h-[19px] text-neutral-900 shrink-0 stroke-[1.75]" />
                    <span className="text-[14px] font-medium text-black truncate">Settings &amp; Privacy</span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-neutral-900 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenModal('help');
                  }}
                  className="w-full min-h-[48px] px-5 flex items-center justify-between text-left hover:bg-neutral-50 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <HelpCircle className="w-[19px] h-[19px] text-neutral-900 shrink-0 stroke-[1.75]" />
                    <span className="text-[14px] font-medium text-black truncate">Help &amp; Support</span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-neutral-900 shrink-0" />
                </button>
              </div>
            </div>
          )}

          {/* Section 3: Information & Legal Pages */}
          <div className="pt-4 pb-1 border-b border-neutral-100">
            <p className="text-xs font-medium text-neutral-900 px-5 pb-1.5">
              Information &amp; legal
            </p>
            <nav aria-label="Information and legal" className="divide-y divide-neutral-100">
              {(
                [
                  { id: 'about', label: 'About Us', Icon: Info },
                  { id: 'privacy', label: 'Privacy Policy', Icon: ShieldCheck },
                  { id: 'terms', label: 'Terms & Conditions', Icon: FileText },
                  { id: 'guidelines', label: 'Community Guidelines', Icon: Scale },
                  { id: 'contact', label: 'Contact Us', Icon: Mail },
                  { id: 'copyright', label: 'Copyright & IP', Icon: Copyright },
                  { id: 'reporting', label: 'Content Reporting', Icon: Flag },
                  { id: 'cookies', label: 'Cookie Policy', Icon: Cookie },
                  { id: 'guides', label: 'Creator Handbook', Icon: BookOpen }
                ] as const
              ).map(({ id, label, Icon }) => (
                <a
                  key={id}
                  href={`/${id}`}
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                    e.preventDefault();
                    handleOpenInfoPage(id);
                  }}
                  className="w-full min-h-[46px] px-5 flex items-center justify-between text-left hover:bg-neutral-50 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <Icon className="w-[19px] h-[19px] text-neutral-900 shrink-0 stroke-[1.75]" />
                    <span className="text-[14px] font-medium text-black truncate">{label}</span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-neutral-900 shrink-0" />
                </a>
              ))}
            </nav>
          </div>

          {/* Section 4: Account */}
          <div className="pt-4">
            <p className="text-xs font-medium text-neutral-900 px-5 pb-1.5">
              Account
            </p>
            <div className="divide-y divide-neutral-100">
              {!isAuthenticated && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    openAuthModal('signup');
                  }}
                  className="w-full min-h-[48px] px-5 flex items-center justify-between text-left hover:bg-neutral-50 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <ArrowLeftRight className="w-[19px] h-[19px] text-blue-600 shrink-0 stroke-[1.75]" />
                    <span className="text-[14px] font-semibold text-blue-600 truncate">
                      Sign Up
                    </span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-neutral-900 shrink-0" />
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  onClose();
                  openAuthModal('login');
                }}
                className="w-full min-h-[48px] px-5 flex items-center justify-between text-left hover:bg-neutral-50 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <ArrowLeftRight className="w-[19px] h-[19px] text-neutral-900 shrink-0 stroke-[1.75]" />
                  <span className="text-[14px] font-medium text-black truncate">
                    {isAuthenticated ? 'Switch Account' : 'Log In'}
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 text-neutral-900 shrink-0" />
              </button>

              {isAuthenticated && (
                <button
                  type="button"
                  onClick={() => setConfirmLogoutOpen(true)}
                  className="w-full min-h-[48px] px-5 flex items-center justify-between text-left hover:bg-neutral-50 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <LogOut className="w-[19px] h-[19px] text-neutral-900 shrink-0 stroke-[1.75]" />
                    <span className="text-[14px] font-medium text-black truncate">Log Out</span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-neutral-900 shrink-0" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Log Out Confirmation Modal */}
        {confirmLogoutOpen && (
          <div className="absolute inset-0 z-20 bg-black/45 flex items-center justify-center p-5">
            <div className="w-full max-w-xs bg-white rounded-2xl p-5 shadow-2xl border border-neutral-200 space-y-4">
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-black">Log out of Creator X?</h3>
                <p className="text-xs text-neutral-900">
                  @{currentUser?.username || 'creator_x'}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmLogoutOpen(false)}
                  className="flex-1 py-2.5 bg-neutral-100 hover:bg-neutral-200 rounded-xl text-xs font-semibold text-black cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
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
