import React, { useState } from 'react';
import { X, Award, Trophy, Star, Flame, Users, Sparkles } from 'lucide-react';
import { useCreatorX } from '../../../services/creatorxState';

interface RewardsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface BadgeItem {
  id: string;
  title: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
  isUnlocked: boolean;
  progressText: string;
}

export const RewardsModal: React.FC<RewardsModalProps> = ({
  isOpen,
  onClose
}) => {
  const { currentUser, videos, competitionEntries, competitions, sounds, getCreatorById } = useCreatorX();
  const [activeFilter, setActiveFilter] = useState<'all' | 'unlocked' | 'in_progress'>('all');

  if (!isOpen) return null;

  const ownVideos = currentUser
    ? videos.filter((v) => !v.isSample && (v.creatorId === currentUser.uid || (currentUser.username && v.creatorUsername === currentUser.username)))
    : [];
  const ownEntries = currentUser
    ? competitionEntries.filter((e) => e.creatorId === currentUser.uid || (currentUser.username && e.creatorUsername === currentUser.username))
    : [];
  const topVideoViews = ownVideos.reduce((max, v) => Math.max(max, v.viewsCount || 0), 0);
  const selfProfile = currentUser ? getCreatorById(currentUser.uid) : null;
  const followersCount = selfProfile?.followersCount ?? 0;
  const hasWonTournament = competitions.some((c) =>
    (c.winners || []).some((w) => currentUser && (w.creatorUsername === currentUser.username || w.creatorName === currentUser.name))
  );
  const ownSoundsUsed = currentUser
    ? sounds.filter((s) => s.creatorId === currentUser.uid).reduce((sum, s) => sum + (s.usageCount || 0), 0)
    : 0;

  const badges: BadgeItem[] = [
    {
      id: 'b-1',
      title: 'Arena Contender',
      desc: 'Entered an official Creator X Arena tournament',
      icon: Trophy,
      isUnlocked: ownEntries.length > 0,
      progressText: ownEntries.length > 0 ? 'Unlocked' : '0 / 1 entry'
    },
    {
      id: 'b-2',
      title: 'Rising Star',
      desc: 'Published 3+ original video drops',
      icon: Star,
      isUnlocked: ownVideos.length >= 3,
      progressText: ownVideos.length >= 3 ? 'Unlocked' : `${ownVideos.length} / 3 videos`
    },
    {
      id: 'b-3',
      title: 'Viral Sensation',
      desc: 'Reached 1,000+ views on a single drop',
      icon: Flame,
      isUnlocked: topVideoViews >= 1000,
      progressText: topVideoViews >= 1000 ? 'Unlocked' : `${topVideoViews.toLocaleString()} / 1,000 views`
    },
    {
      id: 'b-4',
      title: 'Hall of Fame Champion',
      desc: '1st Place in a verified tournament finale',
      icon: Award,
      isUnlocked: hasWonTournament,
      progressText: hasWonTournament ? 'Unlocked' : 'Not yet won'
    },
    {
      id: 'b-5',
      title: 'Community Pillar',
      desc: 'Reach 1,000 creator followers',
      icon: Users,
      isUnlocked: followersCount >= 1000,
      progressText: followersCount >= 1000 ? 'Unlocked' : `${followersCount.toLocaleString()} / 1,000 followers`
    },
    {
      id: 'b-6',
      title: 'Original Sound Pioneer',
      desc: '5 creators use your original sound',
      icon: Sparkles,
      isUnlocked: ownSoundsUsed >= 5,
      progressText: ownSoundsUsed >= 5 ? 'Unlocked' : `${ownSoundsUsed} / 5 uses`
    }
  ];

  const filteredBadges = badges.filter(b => {
    if (activeFilter === 'unlocked') return b.isUnlocked;
    if (activeFilter === 'in_progress') return !b.isUnlocked;
    return true;
  });

  const unlockedCount = badges.filter(b => b.isUnlocked).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs p-0 sm:p-4 select-none animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white rounded-t-2xl sm:rounded-2xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden border border-neutral-200 font-sans"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-neutral-100 bg-white shrink-0">
          <div className="min-w-0 pr-2">
            <h2 className="text-base sm:text-lg font-semibold text-black tracking-tight">
              Creator Rewards &amp; Badges
            </h2>
            <p className="text-xs text-neutral-900 mt-0.5 tabular-nums">
              {unlockedCount} of {badges.length} unlocked achievements
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-11 h-11 min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-full text-black hover:bg-neutral-100 transition-colors cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5 stroke-[1.75]" />
          </button>
        </div>

        {/* Filter Tabs */}
        <div className="flex items-center gap-6 px-4 sm:px-6 pt-1 bg-white border-b border-neutral-100 shrink-0 text-xs overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setActiveFilter('all')}
            className={`py-3 min-h-[44px] cursor-pointer transition-colors whitespace-nowrap tabular-nums border-b-2 ${
              activeFilter === 'all'
                ? 'text-blue-600 border-blue-600 font-semibold'
                : 'text-neutral-900 border-transparent hover:text-black font-medium'
            }`}
          >
            All Badges ({badges.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveFilter('unlocked')}
            className={`py-3 min-h-[44px] cursor-pointer transition-colors whitespace-nowrap tabular-nums border-b-2 ${
              activeFilter === 'unlocked'
                ? 'text-blue-600 border-blue-600 font-semibold'
                : 'text-neutral-900 border-transparent hover:text-black font-medium'
            }`}
          >
            Unlocked ({unlockedCount})
          </button>
          <button
            type="button"
            onClick={() => setActiveFilter('in_progress')}
            className={`py-3 min-h-[44px] cursor-pointer transition-colors whitespace-nowrap tabular-nums border-b-2 ${
              activeFilter === 'in_progress'
                ? 'text-blue-600 border-blue-600 font-semibold'
                : 'text-neutral-900 border-transparent hover:text-black font-medium'
            }`}
          >
            In Progress ({badges.length - unlockedCount})
          </button>
        </div>

        {/* Scrollable Badge List */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden bg-white px-4 sm:px-6 py-2">
          <div className="divide-y divide-neutral-100">
            {filteredBadges.map((badge) => {
              const IconComponent = badge.icon;
              return (
                <div key={badge.id} className="py-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5 flex-1 min-w-0">
                    <IconComponent
                      className={`w-5 h-5 stroke-[1.75] shrink-0 ${
                        badge.isUnlocked ? 'text-blue-600' : 'text-neutral-900'
                      }`}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-[13px] font-semibold text-black truncate">{badge.title}</p>
                      <p className="text-xs text-neutral-900 mt-0.5 line-clamp-2">{badge.desc}</p>
                    </div>
                  </div>
                  <span className={`text-xs tabular-nums font-semibold shrink-0 ${
                    badge.isUnlocked ? 'text-blue-600' : 'text-neutral-900'
                  }`}>
                    {badge.progressText}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
