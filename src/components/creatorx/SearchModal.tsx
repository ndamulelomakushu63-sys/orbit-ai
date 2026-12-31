import React, { useState, useMemo, useEffect } from 'react';
import { ArrowLeft, Search, X, History, ChevronDown } from 'lucide-react';
import { useCreatorX } from '../../services/creatorxState';
import { CreatorProfileData, CreatorSound } from '../../types';
import { VerifiedBadge } from './VerifiedBadge';
import { searchPublicCreators } from '../../utils/publicContent';

interface SearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialQuery?: string;
  embedded?: boolean;
}

type SearchTab = 'top' | 'videos' | 'photos' | 'users' | 'sounds' | 'live' | 'arena';

export const SearchModal: React.FC<SearchModalProps> = ({ isOpen, onClose, initialQuery = '', embedded = false }) => {
  const { 
    videos, 
    creators, 
    competitions, 
    sounds,
    blockedUsers,
    recentSearches,
    addRecentSearch,
    removeRecentSearch,
    clearRecentSearches,
    playVideoById, 
    followCreator, 
    followedCreatorIds, 
    setViewingCreatorId, 
    setCurrentTab,
    setSelectedCompetitionId,
    setSelectedSoundForCreate,
    searchCreatorsRemote,
    openCreatePicker
  } = useCreatorX();

  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [activeTab, setActiveTab] = useState<SearchTab>('top');
  const [showAllRecent, setShowAllRecent] = useState<boolean>(false);
  const [hasSubmitted, setHasSubmitted] = useState<boolean>(Boolean(initialQuery.trim()));
  const [remoteCreators, setRemoteCreators] = useState<CreatorProfileData[]>([]);
  const [isSearchingCreators, setIsSearchingCreators] = useState<boolean>(false);

  const queryTrimmed = searchQuery.trim().toLowerCase();

  // Remote backend search for public creator profiles (covers accounts outside initial feed window)
  useEffect(() => {
    const rawClean = queryTrimmed.replace(/^@+/, '');
    if (!rawClean) {
      setRemoteCreators([]);
      setIsSearchingCreators(false);
      return;
    }
    let cancelled = false;
    setIsSearchingCreators(true);
    const t = setTimeout(() => {
      searchCreatorsRemote(rawClean)
        .then((list) => {
          if (!cancelled) {
            setRemoteCreators(Array.isArray(list) ? list : []);
            setIsSearchingCreators(false);
          }
        })
        .catch(() => {
          if (!cancelled) setIsSearchingCreators(false);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [queryTrimmed]);

  // Search Matching Creators (merged local + remote, ranked, excluding blocked users)
  const matchingCreators = useMemo(() => {
    if (!queryTrimmed) return [];
    const byId = new Map<string, CreatorProfileData>();
    for (const c of [...creators, ...remoteCreators]) {
      if (c?.id && !byId.has(c.id)) {
        byId.set(c.id, c);
      } else if (c?.id) {
        byId.set(c.id, { ...byId.get(c.id)!, ...c });
      }
    }
    return searchPublicCreators(Array.from(byId.values()), queryTrimmed, blockedUsers);
  }, [creators, remoteCreators, queryTrimmed, blockedUsers]);

  // Search Matching Videos (excluding blocked users)
  const matchingVideos = useMemo(() => {
    if (!queryTrimmed) return [];
    const cleanQ = queryTrimmed.replace(/^#/, '');
    return videos.filter(v => 
      !blockedUsers.includes(v.creatorId) &&
      !blockedUsers.includes(v.creatorUsername) &&
      (
        v.caption.toLowerCase().includes(cleanQ) ||
        v.creatorUsername.toLowerCase().includes(cleanQ) ||
        v.creatorName.toLowerCase().includes(cleanQ) ||
        v.hashtags.some(tag => tag.toLowerCase().includes(cleanQ))
      )
    );
  }, [videos, queryTrimmed, blockedUsers]);

  // Search Matching Photos / Video Stills
  const matchingPhotos = useMemo(() => {
    if (!queryTrimmed) return [];
    return matchingVideos.filter(v => !!v.thumbnailUrl);
  }, [matchingVideos, queryTrimmed]);

  // Search Matching Competitions
  const matchingCompetitions = useMemo(() => {
    if (!queryTrimmed) return [];
    return competitions.filter(c => 
      c.title.toLowerCase().includes(queryTrimmed) ||
      c.subtitle.toLowerCase().includes(queryTrimmed) ||
      c.description.toLowerCase().includes(queryTrimmed) ||
      c.category.toLowerCase().includes(queryTrimmed)
    );
  }, [competitions, queryTrimmed]);

  // Search Matching Sounds (global catalogue + state sounds)
  const [searchedCatalogueSounds, setSearchedCatalogueSounds] = useState<CreatorSound[]>([]);

  useEffect(() => {
    if (!queryTrimmed) {
      setSearchedCatalogueSounds([]);
      return;
    }
    let cancelled = false;
    const t = setTimeout(() => {
      fetch(`/api/music/catalogue?q=${encodeURIComponent(queryTrimmed)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!cancelled && data?.success && Array.isArray(data.tracks)) {
            setSearchedCatalogueSounds(data.tracks);
          }
        })
        .catch(() => {});
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [queryTrimmed]);

  const matchingSounds = useMemo(() => {
    if (!queryTrimmed) return [];
    const map = new Map<string, CreatorSound>();
    for (const s of [...searchedCatalogueSounds, ...(sounds || [])]) {
      if (!s?.id) continue;
      if (
        s.title.toLowerCase().includes(queryTrimmed) ||
        s.artist.toLowerCase().includes(queryTrimmed) ||
        (s.genre || '').toLowerCase().includes(queryTrimmed)
      ) {
        if (!map.has(s.id)) map.set(s.id, s);
      }
    }
    return Array.from(map.values());
  }, [sounds, searchedCatalogueSounds, queryTrimmed]);

  const handleSelectVideo = (videoId: string, searchContext?: string) => {
    if (searchContext) addRecentSearch(searchContext);
    else if (searchQuery) addRecentSearch(searchQuery);
    playVideoById(videoId);
    if (!embedded) onClose();
  };

  const handleSelectCreator = (creatorId: string, creatorName?: string) => {
    if (creatorName) addRecentSearch(creatorName);
    else if (searchQuery) addRecentSearch(searchQuery);
    setViewingCreatorId(creatorId);
    setCurrentTab('profile');
    if (!embedded) onClose();
  };

  const handleSelectCompetition = (compId: string, compTitle?: string) => {
    if (compTitle) addRecentSearch(compTitle);
    else if (searchQuery) addRecentSearch(searchQuery);
    setSelectedCompetitionId(compId);
    setCurrentTab('arena');
    if (!embedded) onClose();
  };

  const handleSelectSound = (sound: CreatorSound) => {
    addRecentSearch(sound.title);
    setSelectedSoundForCreate(sound);
    openCreatePicker();
    if (!embedded) onClose();
  };

  const handleSearchSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = searchQuery.trim();
    if (cleaned) {
      addRecentSearch(cleaned);
      setHasSubmitted(true);
      const handleQ = cleaned.replace(/^@+/, '');
      if (handleQ) {
        setIsSearchingCreators(true);
        searchCreatorsRemote(handleQ)
          .then((list) => setRemoteCreators(Array.isArray(list) ? list : []))
          .catch(() => {})
          .finally(() => setIsSearchingCreators(false));
      }
    }
  };

  const handleExecuteSearch = (term: string) => {
    setSearchQuery(term);
    addRecentSearch(term);
    setHasSubmitted(true);
  };

  const isPreSearch = !queryTrimmed;
  const totalResultsCount = matchingCreators.length + matchingVideos.length + matchingCompetitions.length + matchingSounds.length;

  const visibleRecentSearches = showAllRecent ? recentSearches : recentSearches.slice(0, 5);

  // Clean text tabs matching user's reference
  const searchCategories = [
    { id: 'top' as const, label: 'Top' },
    { id: 'videos' as const, label: 'Videos' },
    { id: 'photos' as const, label: 'Photos' },
    { id: 'users' as const, label: 'Users' },
    { id: 'sounds' as const, label: 'Sounds' },
    { id: 'live' as const, label: 'LIVE' },
    { id: 'arena' as const, label: 'Arena' },
  ];

  if (!isOpen) return null;

  return (
    <div className={embedded
      ? "h-full w-full bg-white text-black flex flex-col overflow-hidden select-none"
      : "fixed inset-0 z-50 bg-white text-black flex flex-col overflow-hidden select-none"
    }>
      {/* 1. SEARCH BAR */}
      <header className="w-full max-w-xl mx-auto px-3 sm:px-4 pt-3 pb-2.5 bg-white shrink-0 border-b border-neutral-100">
        <form onSubmit={handleSearchSubmit} className="w-full min-w-0 flex items-center gap-1.5 sm:gap-2">
          {/* Back arrow on the left */}
          <button
            type="button"
            onClick={onClose}
            className="text-black hover:text-neutral-900 transition-colors cursor-pointer shrink-0 w-11 h-11 min-w-[44px] min-h-[44px] -ml-1.5 flex items-center justify-center rounded-full hover:bg-neutral-100"
            aria-label="Back"
          >
            <ArrowLeft className="w-5 h-5 stroke-[1.75]" />
          </button>

          {/* Subtle light-grey search input with natural trailing search icon */}
          <div className="relative flex-1 min-w-0 flex items-center bg-neutral-100/90 rounded-lg pl-3.5 pr-1 min-h-[44px] gap-1 transition-colors focus-within:bg-neutral-100 focus-within:ring-1 focus-within:ring-neutral-300">
            <input
              type="text"
              autoFocus={!embedded}
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (!e.target.value.trim()) {
                  setHasSubmitted(false);
                }
              }}
              placeholder="Search"
              className="flex-1 min-w-0 w-full bg-transparent text-[15px] text-black placeholder-neutral-400 outline-none border-none p-0 focus:outline-none focus:ring-0 leading-tight"
            />

            {/* Clear X button when text has been entered */}
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setHasSubmitted(false);
                }}
                className="w-9 h-9 min-w-[36px] min-h-[36px] flex items-center justify-center text-neutral-900 hover:text-black cursor-pointer shrink-0 rounded-full transition-colors"
                aria-label="Clear search text"
              >
                <X className="w-4 h-4 stroke-[1.75]" />
              </button>
            )}

            {/* Clean independent outline Search icon at natural end of input */}
            <button
              type="submit"
              aria-label="Search"
              className="w-10 h-10 min-w-[40px] min-h-[40px] flex items-center justify-center text-neutral-900 hover:text-black active:text-blue-600 shrink-0 cursor-pointer rounded-full transition-colors"
            >
              <Search className="w-[18px] h-[18px] stroke-[1.75]" />
            </button>
          </div>
        </form>

        {/* Search Category Navigation Tabs (Only when in active search results) */}
        {!isPreSearch && (
          <nav className="flex items-center gap-5 overflow-x-auto pt-2 text-xs sm:text-[13px] no-scrollbar">
            {searchCategories.map((cat) => {
              const isActive = activeTab === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveTab(cat.id)}
                  className={`py-2 min-h-[40px] whitespace-nowrap cursor-pointer transition-colors border-b-2 ${
                    isActive
                      ? 'text-blue-600 border-blue-600 font-semibold'
                      : 'text-neutral-900 border-transparent hover:text-black font-medium'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </nav>
        )}
      </header>

      {/* MAIN CONTENT AREA */}
      <div className={`flex-1 w-full max-w-xl mx-auto px-3.5 sm:px-4 py-3 overflow-y-auto overflow-x-hidden overscroll-contain ${embedded ? 'pb-24' : 'pb-20'}`}>
        {isPreSearch ? (
          /* PRE-SEARCH: CLEAN EMPTY STATE OR RECENT SEARCHES ONLY */
          recentSearches.length > 0 ? (
            <section className="space-y-1">
              <div className="flex items-center justify-between pb-1">
                <h3 className="text-xs font-medium text-neutral-900">
                  Recent searches
                </h3>
                <button
                  type="button"
                  onClick={clearRecentSearches}
                  className="text-xs font-medium text-neutral-900 hover:text-black cursor-pointer transition-colors py-1"
                >
                  Clear all
                </button>
              </div>

              <div className="divide-y divide-neutral-100">
                {visibleRecentSearches.map((term) => (
                  <div
                    key={term}
                    onClick={() => handleExecuteSearch(term)}
                    className="flex items-center justify-between min-h-[44px] py-2 cursor-pointer group"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <History className="w-4 h-4 stroke-[1.75] text-neutral-900 shrink-0" />
                      <span className="text-[14px] text-black truncate group-hover:text-neutral-900 transition-colors">
                        {term}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeRecentSearch(term);
                      }}
                      className="w-9 h-9 min-w-[36px] min-h-[36px] flex items-center justify-center text-neutral-900 hover:text-black cursor-pointer shrink-0 rounded-full"
                      aria-label={`Remove ${term}`}
                    >
                      <X className="w-3.5 h-3.5 stroke-[1.75]" />
                    </button>
                  </div>
                ))}
              </div>

              {recentSearches.length > 5 && (
                <button
                  type="button"
                  onClick={() => setShowAllRecent(!showAllRecent)}
                  className="flex items-center gap-1 text-xs font-medium text-neutral-900 hover:text-black py-2 cursor-pointer transition-colors"
                >
                  <span>{showAllRecent ? "See less" : "See more"}</span>
                  <ChevronDown className={`w-3.5 h-3.5 stroke-[1.75] transition-transform ${showAllRecent ? 'rotate-180' : ''}`} />
                </button>
              )}
            </section>
          ) : (
            <div className="py-14 text-center space-y-4">
              <Search className="w-7 h-7 stroke-[1.5] text-neutral-400 mx-auto" />
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-black">
                  Search Creator X
                </h2>
                <p className="text-xs text-neutral-600 max-w-xs mx-auto leading-relaxed">
                  Find creators, short videos, sounds, and live Arena competitions, or browse public destinations below.
                </p>
              </div>
              <nav aria-label="Explore Creator X" className="flex flex-wrap items-center justify-center gap-3 pt-1 text-xs font-semibold text-blue-600">
                <a
                  href="/community"
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                    e.preventDefault();
                    setCurrentTab('community');
                    if (!embedded) onClose();
                  }}
                  className="hover:underline"
                >
                  Community
                </a>
                <span aria-hidden="true" className="text-neutral-300">·</span>
                <a
                  href="/arena"
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                    e.preventDefault();
                    setCurrentTab('arena');
                    if (!embedded) onClose();
                  }}
                  className="hover:underline"
                >
                  Arena Competitions
                </a>
                <span aria-hidden="true" className="text-neutral-300">·</span>
                <a
                  href="/guides"
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                    e.preventDefault();
                    setCurrentTab('guides');
                    if (!embedded) onClose();
                  }}
                  className="hover:underline"
                >
                  Creator Handbook
                </a>
              </nav>
            </div>
          )
        ) : (
          /* 4. SEARCH RESULTS STATE */
          <div className="space-y-5">
            {/* Empty Results / Searching State */}
            {totalResultsCount === 0 && (
              isSearchingCreators ? (
                <div className="py-16 text-center space-y-1">
                  <p className="text-sm font-medium text-neutral-700">Searching Creator X...</p>
                </div>
              ) : (
                <div className="py-16 text-center space-y-1">
                  <p className="text-sm sm:text-base font-semibold text-black">No results found</p>
                  <p className="text-xs text-neutral-900">
                    No matches found for "{searchQuery}". Try searching for another creator, video, or sound.
                  </p>
                </div>
              )
            )}

            {/* TOP TAB */}
            {activeTab === 'top' && totalResultsCount > 0 && (
              <div className="space-y-6">
                {/* Matched Users */}
                {matchingCreators.length > 0 && (
                  <section className="space-y-2">
                    <h4 className="text-xs font-medium text-neutral-900">
                      Users
                    </h4>
                    <div className="divide-y divide-neutral-100">
                      {matchingCreators.slice(0, 3).map((c) => {
                        const isFollowing = followedCreatorIds.includes(c.id) || followedCreatorIds.includes(c.username);
                        return (
                          <div key={c.id} className="flex items-center justify-between py-2">
                            <div
                              onClick={() => handleSelectCreator(c.username || c.id, c.displayName)}
                              className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer"
                            >
                              <img
                                src={c.avatar || '/avatar-default.svg'}
                                alt={c.displayName}
                                referrerPolicy="no-referrer"
                                onError={(e) => {
                                  (e.currentTarget as HTMLImageElement).src = '/avatar-default.svg';
                                }}
                                className="w-10 h-10 rounded-full object-cover shrink-0 bg-neutral-100"
                              />
                              <div className="min-w-0 flex-1 pr-2">
                                <div className="flex items-center gap-1 min-w-0">
                                  <p className="text-sm font-semibold text-black truncate">{c.displayName}</p>
                                  {c.isVerified && (
                                    <VerifiedBadge size="xs" />
                                  )}
                                </div>
                                <p className="text-xs text-neutral-900 truncate">@{c.username}</p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => followCreator(c.id)}
                              className={`px-4 py-2 min-h-[36px] text-xs font-semibold rounded-xl cursor-pointer transition-colors shrink-0 ${
                                isFollowing
                                  ? 'text-black bg-neutral-100 hover:bg-neutral-200'
                                  : 'text-white bg-blue-600 hover:bg-blue-700'
                              }`}
                            >
                              {isFollowing ? 'Following' : 'Follow'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* Matched Videos */}
                {matchingVideos.length > 0 && (
                  <section className="space-y-2">
                    <h4 className="text-xs font-medium text-neutral-900">
                      Videos
                    </h4>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {matchingVideos.slice(0, 6).map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => handleSelectVideo(v.id, v.caption)}
                          className="relative rounded-xl overflow-hidden bg-neutral-100 aspect-9/16 text-left cursor-pointer group"
                        >
                          <img
                            src={v.thumbnailUrl || "/og-creatorx.svg"}
                            alt={v.caption}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent flex flex-col justify-end p-2">
                            <p className="text-xs font-medium text-white line-clamp-2 leading-tight">
                              {v.caption}
                            </p>
                            <p className="text-[11px] text-neutral-300 truncate pt-0.5">
                              @{v.creatorUsername}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </section>
                )}

                {/* Matched Competitions */}
                {matchingCompetitions.length > 0 && (
                  <section className="space-y-2">
                    <h4 className="text-xs font-medium text-neutral-900">
                      Arena competitions
                    </h4>
                    <div className="divide-y divide-neutral-100">
                      {matchingCompetitions.map((comp) => (
                        <div key={comp.id} className="flex items-center justify-between gap-2 py-2.5">
                          <div
                            onClick={() => handleSelectCompetition(comp.id, comp.title)}
                            className="flex-1 min-w-0 pr-2 cursor-pointer"
                          >
                            <p className="text-sm font-semibold text-black truncate hover:text-neutral-900 transition-colors">
                              {comp.title}
                            </p>
                            <p className="text-xs text-neutral-900 truncate">
                              {comp.category} · {comp.status}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleSelectCompetition(comp.id, comp.title)}
                            className="px-3.5 py-2 min-h-[36px] text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl cursor-pointer transition-colors shrink-0"
                          >
                            View
                          </button>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            )}

            {/* VIDEOS TAB */}
            {activeTab === 'videos' && (
              <section className="space-y-2">
                {matchingVideos.length === 0 ? (
                  <p className="text-xs text-neutral-900 py-12 text-center">No videos found for this search.</p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {matchingVideos.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => handleSelectVideo(v.id, v.caption)}
                        className="relative rounded-lg overflow-hidden bg-neutral-100 aspect-9/16 text-left cursor-pointer group"
                      >
                        <img
                          src={v.thumbnailUrl || "/og-creatorx.svg"}
                          alt={v.caption}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent flex flex-col justify-end p-2">
                          <p className="text-xs font-medium text-white line-clamp-2 leading-tight">
                            {v.caption}
                          </p>
                          <p className="text-[11px] text-neutral-300 truncate pt-0.5">
                            @{v.creatorUsername}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* PHOTOS TAB */}
            {activeTab === 'photos' && (
              <section className="space-y-2">
                {matchingPhotos.length === 0 ? (
                  <p className="text-xs text-neutral-900 py-12 text-center">No photos found for this search.</p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {matchingPhotos.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleSelectVideo(p.id, p.caption)}
                        className="relative rounded-lg overflow-hidden bg-neutral-100 aspect-square text-left cursor-pointer group"
                      >
                        <img
                          src={p.thumbnailUrl}
                          alt={p.caption}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent flex flex-col justify-end p-2">
                          <p className="text-[11px] text-white truncate">
                            @{p.creatorUsername}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* USERS TAB */}
            {activeTab === 'users' && (
              <section className="space-y-1">
                {matchingCreators.length === 0 ? (
                  <p className="text-xs text-neutral-900 py-12 text-center">
                    {isSearchingCreators ? 'Searching creators...' : 'No users found for this search.'}
                  </p>
                ) : (
                  <div className="divide-y divide-neutral-100">
                    {matchingCreators.map((c) => {
                      const isFollowing = followedCreatorIds.includes(c.id) || followedCreatorIds.includes(c.username);
                      return (
                        <div key={c.id} className="flex items-center justify-between py-2.5">
                          <div
                            onClick={() => handleSelectCreator(c.username || c.id, c.displayName)}
                            className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer"
                          >
                            <img
                              src={c.avatar || '/avatar-default.svg'}
                              alt={c.displayName}
                              referrerPolicy="no-referrer"
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).src = '/avatar-default.svg';
                              }}
                              className="w-11 h-11 rounded-full object-cover shrink-0 bg-neutral-100"
                            />
                            <div className="min-w-0 flex-1 pr-2">
                              <div className="flex items-center gap-1 min-w-0">
                                <p className="text-sm font-semibold text-black truncate">{c.displayName}</p>
                                {c.isVerified && (
                                  <VerifiedBadge size="xs" />
                                )}
                              </div>
                              <p className="text-xs text-neutral-900 truncate">@{c.username}</p>
                              {c.bio && (
                                <p className="text-xs text-neutral-900 line-clamp-1 pt-0.5">{c.bio}</p>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => followCreator(c.id)}
                            className={`px-4 py-2 min-h-[36px] text-xs font-semibold rounded-xl cursor-pointer transition-colors shrink-0 ${
                              isFollowing
                                ? 'text-black bg-neutral-100 hover:bg-neutral-200'
                                : 'text-white bg-blue-600 hover:bg-blue-700'
                            }`}
                          >
                            {isFollowing ? 'Following' : 'Follow'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* SOUNDS TAB */}
            {activeTab === 'sounds' && (
              <section className="space-y-1">
                {matchingSounds.length === 0 ? (
                  <p className="text-xs text-neutral-900 py-12 text-center">No sounds found for this search.</p>
                ) : (
                  <div className="divide-y divide-neutral-100">
                    {matchingSounds.map((s) => (
                      <div key={s.id} className="flex items-center justify-between gap-2 py-2.5">
                        <div className="flex-1 min-w-0 pr-2">
                          <p className="text-sm font-semibold text-black truncate">{s.title}</p>
                          <p className="text-xs text-neutral-900 truncate">
                            {s.artist} {s.durationSeconds ? `· ${s.durationSeconds}s` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleSelectSound(s)}
                          className="px-3.5 py-2 min-h-[36px] text-xs font-semibold text-black bg-neutral-100 hover:bg-neutral-200 rounded-xl cursor-pointer transition-colors shrink-0"
                        >
                          Use sound
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* LIVE TAB */}
            {activeTab === 'live' && (
              <section className="py-14 text-center space-y-1">
                <p className="text-sm font-semibold text-black">No live broadcasts currently active</p>
                <p className="text-xs text-neutral-900">Live streams will appear here when verified creators go live.</p>
              </section>
            )}

            {/* ARENA TAB */}
            {activeTab === 'arena' && (
              <section className="space-y-1">
                {matchingCompetitions.length === 0 ? (
                  <p className="text-xs text-neutral-900 py-12 text-center">No competitions found for this search.</p>
                ) : (
                  <div className="divide-y divide-neutral-100">
                    {matchingCompetitions.map((comp) => (
                      <div key={comp.id} className="flex items-center justify-between gap-2 py-2.5">
                        <div
                          onClick={() => handleSelectCompetition(comp.id, comp.title)}
                          className="flex-1 min-w-0 pr-2 cursor-pointer"
                        >
                          <p className="text-sm font-semibold text-black truncate hover:text-neutral-900 transition-colors">
                            {comp.title}
                          </p>
                          <p className="text-xs text-neutral-900 truncate">
                            {comp.category} · {comp.status}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleSelectCompetition(comp.id, comp.title)}
                          className="px-3.5 py-2 min-h-[36px] text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl cursor-pointer transition-colors shrink-0"
                        >
                          View
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
