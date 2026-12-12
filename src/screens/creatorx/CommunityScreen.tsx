import React, { useState, useMemo } from 'react';
import { X, Play } from 'lucide-react';
import { useCreatorX } from '../../services/creatorxState';
import { CreatorVideo, VideoCategory } from '../../types';
import { VerifiedBadge } from '../../components/creatorx/VerifiedBadge';
import { TopInboxButton } from '../../components/creatorx/TopInboxButton';
import { CreatorXPublicFooter } from './PublicPagesScreen';

export const CommunityScreen: React.FC = () => {
  const { 
    videos, 
    creators, 
    playVideoById, 
    followCreator, 
    followedCreatorIds, 
    setViewingCreatorId, 
    setCurrentTab,
    blockedUsers
  } = useCreatorX();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFilter, setSelectedFilter] = useState<'all' | 'comedy' | 'music' | 'dance' | 'talent'>('all');

  // Simple text discovery filters
  const discoveryFilters = [
    { id: 'all' as const, label: 'All' },
    { id: 'comedy' as const, label: 'Comedy' },
    { id: 'music' as const, label: 'Music' },
    { id: 'dance' as const, label: 'Dance' },
    { id: 'talent' as const, label: 'Talent' },
  ];

  const visibleCreators = useMemo(
    () => creators.filter(c => !blockedUsers.includes(c.id) && !blockedUsers.includes(c.username)),
    [creators, blockedUsers]
  );

  // Matching creators based on search
  const searchedCreators = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const q = searchQuery.toLowerCase().trim().replace(/^@/, '');
    return visibleCreators.filter(c => 
      c.username.toLowerCase().includes(q) || 
      c.displayName.toLowerCase().includes(q)
    );
  }, [visibleCreators, searchQuery]);

  // Filtered videos based on category and search query
  const filteredVideos = useMemo(() => {
    let list = [...videos];

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim().replace(/^#/, '');
      list = list.filter(v => 
        v.caption.toLowerCase().includes(q) ||
        v.creatorUsername.toLowerCase().includes(q) ||
        v.creatorName.toLowerCase().includes(q) ||
        v.hashtags.some(tag => tag.toLowerCase().includes(q))
      );
    }

    if (selectedFilter !== 'all') {
      list = list.filter(v => v.category === selectedFilter);
    }

    return list;
  }, [videos, searchQuery, selectedFilter]);

  return (
    <div className="h-full w-full bg-white text-neutral-900 overflow-y-auto overflow-x-hidden pb-24 select-none">
      {/* Top Header */}
      <div className="max-w-3xl mx-auto px-4 pt-4 pb-3 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-lg font-semibold text-black tracking-tight min-w-0 truncate">
            Community
          </h1>
          <div className="flex items-center gap-2 shrink-0">
            {/* Subtle text link to Arena */}
            <a
              href="/arena"
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                e.preventDefault();
                setCurrentTab('arena');
              }}
              className="text-xs font-medium text-blue-600 hover:underline transition-colors"
            >
              Visit Arena &rarr;
            </a>
            <TopInboxButton variant="light" />
          </div>
        </div>

        {/* Clean Search Field */}
        <div className="relative flex items-center">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search creators, videos, topics..."
            className="w-full min-w-0 min-h-[42px] bg-neutral-100 text-sm text-neutral-900 placeholder-neutral-400 rounded-xl pl-3.5 pr-10 py-2 border border-transparent focus:bg-white focus:border-blue-600 focus:outline-none transition-colors"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-1.5 w-9 h-9 flex items-center justify-center rounded-full text-neutral-900 hover:text-neutral-900 cursor-pointer"
              aria-label="Clear"
            >
              <X className="w-4 h-4 stroke-[1.75]" />
            </button>
          )}
        </div>

        {/* Simple text-based discovery filters */}
        <div className="flex items-center gap-5 text-xs pt-1 border-b border-neutral-100 no-scrollbar overflow-x-auto">
          {discoveryFilters.map((f) => {
            const isActive = selectedFilter === f.id;
            return (
              <button
                key={f.id}
                onClick={() => setSelectedFilter(f.id)}
                className={`py-2 border-b-2 whitespace-nowrap cursor-pointer transition-colors ${
                  isActive 
                    ? 'border-blue-600 text-blue-600 font-semibold' 
                    : 'border-transparent text-neutral-900 hover:text-black font-medium'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4 py-2 space-y-6">
        {/* Creator Search Results (if searching) */}
        {searchedCreators.length > 0 && (
          <div className="space-y-2">
            <h2 className="text-xs font-medium text-neutral-900">
              Creators ({searchedCreators.length})
            </h2>
            <div className="space-y-1">
              {searchedCreators.map((creator) => {
                const isFollowing = followedCreatorIds.includes(creator.id) || followedCreatorIds.includes(creator.username);
                return (
                  <div
                    key={creator.id}
                    className="flex items-center justify-between py-2"
                  >
                    <div
                      onClick={() => {
                        setViewingCreatorId(creator.id);
                        setCurrentTab('profile');
                      }}
                      className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer"
                    >
                      <img
                        src={creator.avatar}
                        alt={creator.displayName}
                        className="w-10 h-10 rounded-full object-cover shrink-0"
                      />
                      <div className="flex-1 min-w-0 pr-2">
                        <div className="flex items-center gap-1.5">
                          <p className="text-sm font-semibold text-black truncate">{creator.displayName}</p>
                          {creator.isVerified && <VerifiedBadge size="xs" />}
                        </div>
                        <p className="text-xs text-neutral-900 truncate">@{creator.username}</p>
                      </div>
                    </div>
                    <button
                      onClick={() => followCreator(creator.id)}
                      className={`px-3.5 py-1.5 text-xs font-semibold rounded-xl cursor-pointer transition-colors ${
                        isFollowing
                          ? 'text-neutral-900 bg-neutral-100 hover:bg-neutral-200'
                          : 'text-white bg-blue-600 hover:bg-blue-700'
                      }`}
                    >
                      {isFollowing ? 'Following' : 'Follow'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Real Creators to Follow (When not searching) */}
        {!searchQuery && visibleCreators.length > 0 && (
          <div className="space-y-3">
            <h2 className="text-xs font-medium text-neutral-900">
              Creators
            </h2>
            <div className="flex gap-4 overflow-x-auto pb-2 no-scrollbar">
              {visibleCreators.map((c) => {
                const isFollowing = followedCreatorIds.includes(c.id) || followedCreatorIds.includes(c.username);
                return (
                  <div
                    key={c.id}
                    onClick={() => {
                      setViewingCreatorId(c.id);
                      setCurrentTab('profile');
                    }}
                    className="w-24 flex flex-col items-center text-center shrink-0 cursor-pointer group"
                  >
                    {c.avatar ? (
                      <img
                        src={c.avatar}
                        alt={c.displayName}
                        className="w-12 h-12 rounded-full object-cover mb-1.5"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-full bg-neutral-900 text-white flex items-center justify-center text-sm font-semibold mb-1.5">
                        {(c.displayName || c.username || 'C').charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="flex items-center justify-center gap-1 w-full px-1">
                      <p className="text-xs font-semibold text-black truncate">{c.displayName}</p>
                      {c.isVerified && <VerifiedBadge size="xs" />}
                    </div>
                    <p className="text-[11px] text-neutral-900 truncate w-full mb-2">@{c.username}</p>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        followCreator(c.id);
                      }}
                      className={`w-full py-1.5 text-[11px] font-semibold rounded-xl transition-colors cursor-pointer ${
                        isFollowing
                          ? 'text-neutral-900 bg-neutral-100 hover:bg-neutral-200'
                          : 'text-white bg-blue-600 hover:bg-blue-700'
                      }`}
                    >
                      {isFollowing ? 'Following' : 'Follow'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Community Videos Feed */}
        <div className="space-y-3">
          <h2 className="text-xs font-medium text-neutral-900">
            {selectedFilter === 'all' ? 'Videos' : `${selectedFilter.charAt(0).toUpperCase() + selectedFilter.slice(1)} Videos`}
          </h2>

          {filteredVideos.length === 0 ? (
            <div className="py-16 text-center space-y-1">
              <p className="text-sm font-semibold text-neutral-900">No videos available</p>
              <p className="text-xs text-neutral-900">Try selecting another filter or clear your search.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {filteredVideos.map((vid) => (
                <div
                  key={vid.id}
                  onClick={() => playVideoById(vid.id)}
                  className="relative rounded-xl overflow-hidden bg-neutral-100 aspect-9/16 cursor-pointer group"
                >
                  <img
                    src={vid.thumbnailUrl || "/og-creatorx.svg"}
                    alt={vid.caption}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent flex flex-col justify-end p-2">
                    <p className="text-xs font-medium text-white line-clamp-2 leading-tight">
                      {vid.caption}
                    </p>
                    <p className="text-[11px] text-neutral-300 truncate pt-0.5">
                      @{vid.creatorUsername}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4">
        <CreatorXPublicFooter compact />
      </div>
    </div>
  );
};
