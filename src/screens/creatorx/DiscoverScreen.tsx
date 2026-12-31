import React, { useState, useMemo, useEffect } from 'react';
import { 
  Search, 
  X, 
  Flame, 
  Play, 
  UserPlus, 
  UserCheck, 
  Trophy, 
  Music, 
  Smile, 
  Activity, 
  Sparkles,
  TrendingUp,
  Filter
} from 'lucide-react';
import { useCreatorX } from '../../services/creatorxState';
import { CreatorVideo, CreatorProfileData, VideoCategory } from '../../types';
import { searchPublicCreators } from '../../utils/publicContent';

export const DiscoverScreen: React.FC = () => {
  const { 
    videos, 
    creators, 
    playVideoById, 
    followCreator, 
    followedCreatorIds, 
    setViewingCreatorId, 
    setCurrentTab,
    competitions,
    setSelectedCompetitionId,
    blockedUsers,
    searchCreatorsRemote
  } = useCreatorX();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'all' | 'trending' | VideoCategory | 'arena'>('all');
  const [remoteCreators, setRemoteCreators] = useState<CreatorProfileData[]>([]);

  useEffect(() => {
    const clean = searchQuery.trim().replace(/^@+/, '');
    if (!clean) {
      setRemoteCreators([]);
      return;
    }
    let cancelled = false;
    const t = setTimeout(() => {
      searchCreatorsRemote(clean)
        .then((list) => {
          if (!cancelled && Array.isArray(list)) setRemoteCreators(list);
        })
        .catch(() => {});
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [searchQuery]);

  // Categories filter list
  const categoryFilters = [
    { id: 'all' as const, label: 'All' },
    { id: 'trending' as const, label: 'Trending', icon: TrendingUp },
    { id: 'comedy' as const, label: 'Comedy', icon: Smile },
    { id: 'music' as const, label: 'Music & Singing', icon: Music },
    { id: 'dance' as const, label: 'Dance', icon: Activity },
    { id: 'talent' as const, label: 'Talent', icon: Sparkles },
    { id: 'challenges' as const, label: 'Challenges', icon: Flame },
    { id: 'arena' as const, label: 'Arena Entries', icon: Trophy },
  ];

  const visibleCreators = useMemo(
    () => creators.filter(c => !blockedUsers.includes(c.id) && !blockedUsers.includes(c.username)),
    [creators, blockedUsers]
  );

  // Filtered creators based on search query (strips @ prefix, merges remote matches)
  const searchedCreators = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const byId = new Map<string, CreatorProfileData>();
    for (const c of [...creators, ...remoteCreators]) {
      if (c?.id) byId.set(c.id, { ...(byId.get(c.id) || {}), ...c });
    }
    return searchPublicCreators(Array.from(byId.values()), searchQuery, blockedUsers);
  }, [creators, remoteCreators, searchQuery, blockedUsers]);

  // Filtered videos based on category and search query
  const filteredVideos = useMemo(() => {
    let list = [...videos];

    // Search query filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(v => 
        v.caption.toLowerCase().includes(q) ||
        v.creatorUsername.toLowerCase().includes(q) ||
        v.creatorName.toLowerCase().includes(q) ||
        v.hashtags.some(tag => tag.toLowerCase().includes(q))
      );
    }

    // Category filter
    if (selectedCategory === 'trending') {
      // Sort by viewsCount & likesCount descending
      list = list.sort((a, b) => (b.viewsCount + b.likesCount * 3) - (a.viewsCount + a.likesCount * 3));
    } else if (selectedCategory === 'arena') {
      list = list.filter(v => !!v.competitionId || !!v.arenaCategory);
    } else if (selectedCategory !== 'all') {
      list = list.filter(v => v.category === selectedCategory);
    }

    return list;
  }, [videos, searchQuery, selectedCategory]);

  const liveCompetitions = competitions.filter(c => c.status === 'live');

  return (
    <div className="h-full w-full bg-neutral-950 text-white overflow-y-auto overflow-x-hidden pb-24 overscroll-contain select-none">
      {/* Top Sticky Search Bar */}
      <div className="sticky top-0 z-30 bg-neutral-950/90 backdrop-blur-xl border-b border-neutral-900 px-4 py-3 max-w-3xl mx-auto">
        <div className="flex items-center justify-between pb-2.5">
          <span className="text-[15px] sm:text-base font-bold tracking-[0.08em] text-white uppercase">
            CREATOR <span className="text-red-600">X</span>
          </span>
          <h1 className="text-xs font-medium text-neutral-300">Discover</h1>
        </div>

        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 stroke-[1.75]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search creators, hashtags, videos, arena..."
            className="w-full min-w-0 bg-neutral-900 text-xs text-white placeholder-neutral-400 rounded-xl pl-9 pr-10 py-2.5 border border-neutral-800 focus:outline-none focus:border-blue-600 transition-colors"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-1.5 w-8 h-8 flex items-center justify-center rounded-full text-neutral-400 hover:text-white cursor-pointer"
              aria-label="Clear search"
            >
              <X className="w-4 h-4 stroke-[1.75]" />
            </button>
          )}
        </div>

        {/* Categories Tab Strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto pt-3 pb-1 no-scrollbar text-xs">
          {categoryFilters.map((cat) => {
            const isActive = selectedCategory === cat.id;
            const Icon = cat.icon;
            return (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs whitespace-nowrap cursor-pointer transition-all ${
                  isActive
                    ? 'bg-white text-black font-semibold shadow-md'
                    : 'bg-neutral-900/80 text-neutral-300 hover:text-white font-medium'
                }`}
              >
                {Icon && <Icon className="w-3.5 h-3.5" />}
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4 py-4 space-y-6">
        {/* Creator Search Results (if searching) */}
        {searchedCreators.length > 0 && (
          <div className="space-y-3">
            <h3 className="text-xs font-medium text-neutral-300">
              Creators ({searchedCreators.length})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {searchedCreators.map((creator) => {
                const isFollowing = followedCreatorIds.includes(creator.id) || followedCreatorIds.includes(creator.username);
                return (
                  <div
                    key={creator.id}
                    className="flex items-center justify-between p-3 rounded-2xl bg-neutral-900 border border-neutral-800"
                  >
                    <button
                      onClick={() => {
                        setViewingCreatorId(creator.username || creator.id);
                        setCurrentTab('profile');
                      }}
                      className="flex items-center gap-3 text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <img
                        src={creator.avatar || '/avatar-default.svg'}
                        alt={creator.displayName}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src = '/avatar-default.svg';
                        }}
                        className="w-10 h-10 rounded-full object-cover border border-neutral-700 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-[13px] font-semibold text-white truncate">
                          {creator.displayName}
                        </p>
                        <p className="text-[11px] text-neutral-400 truncate">
                          @{creator.username}
                        </p>
                      </div>
                    </button>
                    <button
                      onClick={() => followCreator(creator.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                        isFollowing
                          ? 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700'
                          : 'bg-blue-600 text-white hover:bg-blue-700'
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

        {/* Live Arena Spotlight Cards (when not actively searching) */}
        {!searchQuery && selectedCategory === 'all' && liveCompetitions.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Trophy className="w-4 h-4 text-blue-400 stroke-[1.75]" />
                <h3 className="text-xs font-medium text-neutral-300">
                  Creator X Arena Spotlight
                </h3>
              </div>
              <button
                onClick={() => setCurrentTab('arena')}
                className="text-xs font-medium text-neutral-300 hover:text-white transition-colors cursor-pointer"
              >
                View Arena →
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {liveCompetitions.slice(0, 2).map((comp) => (
                <div
                  key={comp.id}
                  onClick={() => {
                    setSelectedCompetitionId(comp.id);
                    setCurrentTab('arena');
                  }}
                  className="relative rounded-2xl overflow-hidden border border-neutral-800 bg-neutral-900 group cursor-pointer aspect-16/9 flex flex-col justify-end p-4 shadow-xl hover:border-neutral-700 transition-all"
                >
                  <img
                    src={comp.coverImage}
                    alt={comp.title}
                    className="absolute inset-0 w-full h-full object-cover opacity-40 group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-neutral-950 via-neutral-950/40 to-transparent" />
                  
                  <div className="relative z-10 space-y-1">
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-red-600 text-white inline-block">
                      Live Competition
                    </span>
                    <h4 className="text-sm font-semibold text-white group-hover:text-blue-400 transition-colors">
                      {comp.title}
                    </h4>
                    <p className="text-xs text-neutral-300 line-clamp-1">
                      {comp.subtitle}
                    </p>
                    <div className="flex items-center gap-2 text-[11px] text-neutral-300 pt-1 tabular-nums">
                      <span>{comp.entriesCount} Entries</span>
                      <span>·</span>
                      <span className="text-blue-400 font-semibold">{comp.prizePool}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Popular Creators Horizontal Carousel (when not searching) */}
        {!searchQuery && selectedCategory === 'all' && (
          <div className="space-y-3">
            <h3 className="text-xs font-medium text-neutral-300">
              Popular Creators
            </h3>
            <div className="flex gap-3 overflow-x-auto pb-2 no-scrollbar">
              {visibleCreators.map((c) => {
                const isFollowing = followedCreatorIds.includes(c.id) || followedCreatorIds.includes(c.username);
                return (
                  <div
                    key={c.id}
                    className="w-36 p-3.5 rounded-2xl bg-neutral-900 border border-neutral-800 flex flex-col items-center text-center shrink-0 space-y-2 group"
                  >
                    <button
                      onClick={() => {
                        setViewingCreatorId(c.id);
                        setCurrentTab('profile');
                      }}
                      className="cursor-pointer"
                    >
                      <img
                        src={c.avatar}
                        alt={c.displayName}
                        className="w-14 h-14 rounded-full object-cover border-2 border-neutral-700 group-hover:border-white transition-colors"
                      />
                    </button>
                    <div className="min-w-0 w-full">
                      <p className="text-xs font-semibold text-white truncate">
                        {c.displayName}
                      </p>
                      <p className="text-[11px] text-neutral-400 truncate">
                        @{c.username}
                      </p>
                    </div>
                    <button
                      onClick={() => followCreator(c.id)}
                      className={`w-full py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer transition-colors ${
                        isFollowing
                          ? 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700'
                          : 'bg-blue-600 text-white hover:bg-blue-700'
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

        {/* Video Grid Section */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-medium text-neutral-300">
              {selectedCategory === 'trending' ? 'Trending Videos' : selectedCategory === 'arena' ? 'Arena Competition Submissions' : 'Explore Videos'} ({filteredVideos.length})
            </h3>
            {selectedCategory === 'trending' && (
              <span className="text-[11px] text-neutral-400">
                Sorted by engagement
              </span>
            )}
          </div>

          {filteredVideos.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <Search className="w-8 h-8 text-neutral-400 mx-auto" />
              <p className="text-sm font-semibold text-neutral-300">No videos found</p>
              <p className="text-xs text-neutral-400 max-w-xs mx-auto">
                No videos match your search or filter. Try a different category or search term.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              {filteredVideos.map((vid) => (
                <div
                  key={vid.id}
                  onClick={() => playVideoById(vid.id)}
                  className="group relative rounded-2xl overflow-hidden bg-neutral-900 border border-neutral-800 aspect-9/16 cursor-pointer shadow-lg hover:border-neutral-600 transition-all"
                >
                  <img
                    src={vid.thumbnailUrl || "/og-creatorx.svg"}
                    alt={vid.caption}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />

                  {/* Top Category Badge */}
                  <div className="absolute top-2 left-2 z-10 flex items-center gap-1">
                    {vid.arenaCategory && (
                      <span className="text-[11px] font-semibold bg-red-600 text-white px-2 py-0.5 rounded-md shadow">
                        Arena
                      </span>
                    )}
                    {vid.isSample && (
                      <span className="text-[11px] bg-black/75 backdrop-blur-sm text-neutral-200 px-1.5 py-0.5 rounded">
                        Sample
                      </span>
                    )}
                  </div>

                  {/* Play Icon Overlay */}
                  <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                    <div className="w-10 h-10 rounded-full bg-black/60 backdrop-blur-md flex items-center justify-center text-white">
                      <Play className="w-5 h-5 fill-white ml-0.5" />
                    </div>
                  </div>

                  {/* Bottom Video Info */}
                  <div className="absolute bottom-2 left-2 right-2 z-10 space-y-1">
                    <p className="text-xs font-medium text-white line-clamp-2 leading-tight drop-shadow">
                      {vid.caption}
                    </p>
                    <div className="flex items-center justify-between text-[11px] text-neutral-300">
                      <span className="truncate">@{vid.creatorUsername}</span>
                      <span className="tabular-nums">
                        {vid.viewsCount} views
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
