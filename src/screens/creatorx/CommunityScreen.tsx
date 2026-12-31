import React, { useState, useMemo, useEffect } from 'react';
import { X, ArrowRight } from 'lucide-react';
import { useCreatorX } from '../../services/creatorxState';
import { CreatorProfileData } from '../../types';
import { VerifiedBadge } from '../../components/creatorx/VerifiedBadge';
import { TopInboxButton } from '../../components/creatorx/TopInboxButton';
import {
  filterPublicCategoryVideos,
  searchPublicCreators
} from '../../utils/publicContent';
import { AdSlot } from '../../components/creatorx/AdSlot';
import { openCookieSettings } from '../../services/adSenseManager';

type DiscoveryCategory = 'all' | 'comedy' | 'music' | 'dance' | 'talent';

interface CommunityScreenProps {
  embeddedInHome?: boolean;
}

export const CommunityScreen: React.FC<CommunityScreenProps> = ({ embeddedInHome = false }) => {
  const { 
    videos, 
    creators, 
    playVideoById, 
    followCreator, 
    followedCreatorIds, 
    setViewingCreatorId, 
    setCurrentTab,
    openAuthModal,
    openCreatePicker,
    currentUser,
    blockedUsers,
    searchCreatorsRemote
  } = useCreatorX();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFilter, setSelectedFilter] = useState<DiscoveryCategory>('all');
  const [remoteCreators, setRemoteCreators] = useState<CreatorProfileData[]>([]);
  const isAuthenticated = Boolean(currentUser && !currentUser.uid.startsWith('guest_'));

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

  // Simple text discovery filters
  const discoveryFilters: Array<{ id: DiscoveryCategory; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'comedy', label: 'Comedy' },
    { id: 'music', label: 'Music' },
    { id: 'dance', label: 'Dance' },
    { id: 'talent', label: 'Talent' },
  ];

  const visibleCreators = useMemo(
    () => creators.filter(c => !blockedUsers.includes(c.id) && !blockedUsers.includes(c.username)),
    [creators, blockedUsers]
  );

  // Real-only counts per category (only shown when videos exist)
  const categoryCounts = useMemo(() => {
    const counts: Record<DiscoveryCategory, number> = {
      all: videos.length,
      comedy: 0,
      music: 0,
      dance: 0,
      talent: 0
    };
    for (const v of videos) {
      const cat = (v.category || '').toLowerCase();
      if (cat === 'comedy' || cat === 'music' || cat === 'dance' || cat === 'talent') {
        counts[cat] += 1;
      }
    }
    return counts;
  }, [videos]);

  // Matching creators based on search (local + remote server matches)
  const searchedCreators = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const byId = new Map<string, CreatorProfileData>();
    for (const c of [...creators, ...remoteCreators]) {
      if (c?.id) byId.set(c.id, { ...(byId.get(c.id) || {}), ...c });
    }
    return searchPublicCreators(Array.from(byId.values()), searchQuery, blockedUsers);
  }, [creators, remoteCreators, searchQuery, blockedUsers]);

  // Filtered videos based on category and search query
  const filteredVideos = useMemo(
    () => filterPublicCategoryVideos(videos, searchQuery, selectedFilter),
    [videos, searchQuery, selectedFilter]
  );

  const openCreatorProfile = (creatorIdOrHandle: string) => (
    e: React.MouseEvent<HTMLAnchorElement>
  ) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    setViewingCreatorId(creatorIdOrHandle);
    setCurrentTab('profile');
  };

  const openVideoLink = (videoId: string) => (
    e: React.MouseEvent<HTMLAnchorElement>
  ) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    playVideoById(videoId);
  };

  const navigateTab = (tab: 'arena' | 'guides' | 'guidelines' | 'reporting') => (
    e: React.MouseEvent<HTMLAnchorElement>
  ) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    setCurrentTab(tab);
  };

  const selectedFilterLabel =
    selectedFilter === 'all'
      ? 'All'
      : selectedFilter.charAt(0).toUpperCase() + selectedFilter.slice(1);

  return (
    <div className="h-full w-full bg-white text-neutral-900 overflow-y-auto overflow-x-hidden pb-24">
      {/* Top Header */}
      <div className={`max-w-3xl mx-auto px-4 pb-3 space-y-3 ${embeddedInHome ? 'pt-[96px]' : 'pt-4'}`}>
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-lg font-semibold text-black tracking-tight min-w-0 truncate">
            Community
          </h1>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href="/arena"
              onClick={navigateTab('arena')}
              className="text-xs font-medium text-blue-600 hover:underline transition-colors"
            >
              Visit Arena &rarr;
            </a>
            <TopInboxButton variant="light" />
          </div>
        </div>

        {/* Clean Search Field */}
        <div className="relative flex items-center">
          <label htmlFor="community_search_input" className="sr-only">
            Search creators, videos, and topics
          </label>
          <input
            id="community_search_input"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search creators, videos, topics..."
            className="w-full min-w-0 min-h-[42px] bg-neutral-100 text-sm text-neutral-900 placeholder-neutral-500 rounded-xl pl-3.5 pr-10 py-2 border border-transparent focus:bg-white focus:border-blue-600 focus:outline-none transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-1.5 w-9 h-9 flex items-center justify-center rounded-full text-neutral-700 hover:text-black cursor-pointer"
              aria-label="Clear search"
            >
              <X className="w-4 h-4 stroke-[1.75]" />
            </button>
          )}
        </div>

        {/* Simple text-based discovery filters */}
        <div className="flex items-center gap-5 text-xs pt-1 border-b border-neutral-100 no-scrollbar overflow-x-auto">
          {discoveryFilters.map((f) => {
            const isActive = selectedFilter === f.id;
            const count = categoryCounts[f.id];
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setSelectedFilter(f.id)}
                className={`py-2 border-b-2 whitespace-nowrap cursor-pointer transition-colors ${
                  isActive 
                    ? 'border-blue-600 text-blue-600 font-semibold' 
                    : 'border-transparent text-neutral-800 hover:text-black font-medium'
                }`}
              >
                {f.label}
                {videos.length > 0 && (
                  <span className="ml-1 text-[11px] font-normal text-neutral-500 tabular-nums">
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4 py-2 space-y-6">
        {/* Creator Search Results (if searching) */}
        {searchQuery.trim() && searchedCreators.length > 0 && (
          <section className="space-y-2">
            <h2 className="text-xs font-medium text-neutral-700">
              Creators ({searchedCreators.length})
            </h2>
            <div className="divide-y divide-neutral-100">
              {searchedCreators.map((creator) => {
                const isFollowing = followedCreatorIds.includes(creator.id) || followedCreatorIds.includes(creator.username);
                const profileHref = `/@${encodeURIComponent(creator.username)}`;
                return (
                  <div
                    key={creator.id}
                    className="flex items-center justify-between gap-3 py-2.5"
                  >
                    <a
                      href={profileHref}
                      onClick={openCreatorProfile(creator.username || creator.id)}
                      className="flex items-center gap-3 min-w-0 flex-1"
                    >
                      {creator.avatar ? (
                        <img
                          src={creator.avatar}
                          alt={`${creator.displayName} profile photo`}
                          className="w-10 h-10 rounded-full object-cover shrink-0 border border-neutral-200"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-neutral-900 text-white flex items-center justify-center text-xs font-semibold shrink-0">
                          {(creator.displayName || creator.username || 'C').charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="flex-1 min-w-0 pr-2">
                        <div className="flex items-center gap-1.5">
                          <p className="text-sm font-semibold text-black truncate">{creator.displayName}</p>
                          {creator.isVerified && <VerifiedBadge size="xs" />}
                        </div>
                        <p className="text-xs text-neutral-700 truncate">@{creator.username}</p>
                      </div>
                    </a>
                    <button
                      type="button"
                      onClick={() => followCreator(creator.id)}
                      className={`px-3.5 py-1.5 text-xs font-semibold rounded-xl cursor-pointer transition-colors shrink-0 ${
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
          </section>
        )}

        {/* Real Creators to Follow (When not searching) */}
        {!searchQuery && visibleCreators.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-xs font-medium text-neutral-700">
              Creators ({visibleCreators.length})
            </h2>
            <div className="flex gap-4 overflow-x-auto pb-2 no-scrollbar">
              {visibleCreators.map((c) => {
                const isFollowing = followedCreatorIds.includes(c.id) || followedCreatorIds.includes(c.username);
                const profileHref = `/@${encodeURIComponent(c.username)}`;
                return (
                  <div
                    key={c.id}
                    className="w-24 flex flex-col items-center text-center shrink-0"
                  >
                    <a
                      href={profileHref}
                      onClick={openCreatorProfile(c.username || c.id)}
                      className="flex flex-col items-center w-full group"
                    >
                      {c.avatar ? (
                        <img
                          src={c.avatar}
                          alt={`${c.displayName} profile photo`}
                          className="w-12 h-12 rounded-full object-cover mb-1.5 border border-neutral-200"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-full bg-neutral-900 text-white flex items-center justify-center text-sm font-semibold mb-1.5">
                          {(c.displayName || c.username || 'C').charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="flex items-center justify-center gap-1 w-full px-1">
                        <p className="text-xs font-semibold text-black group-hover:underline truncate">{c.displayName}</p>
                        {c.isVerified && <VerifiedBadge size="xs" />}
                      </div>
                      <p className="text-[11px] text-neutral-700 truncate w-full mb-2">@{c.username}</p>
                    </a>
                    <button
                      type="button"
                      onClick={() => followCreator(c.id)}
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
          </section>
        )}

        {/* Non-intrusive, consent-gated placement between sections when videos exist */}
        {!searchQuery && videos.length > 0 && <AdSlot placement="community_between_sections" />}

        {/* Community Videos Feed */}
        <section className="space-y-3">
          <h2 className="text-xs font-medium text-neutral-700">
            {selectedFilter === 'all' ? 'Public Videos' : `${selectedFilterLabel} Videos`}
          </h2>

          {filteredVideos.length === 0 ? (
            <div className="py-10 px-4 border-y border-neutral-200 space-y-3">
              {searchQuery.trim() ? (
                <>
                  <p className="text-sm font-semibold text-black">
                    No matching videos for &ldquo;{searchQuery.trim()}&rdquo;
                  </p>
                  <p className="text-xs text-neutral-700 leading-relaxed max-w-md">
                    {searchedCreators.length > 0
                      ? 'Matching creators are listed above. Try another keyword or clear your search to see all available posts.'
                      : 'No public creators or videos matched your search. Creator X only shows real published accounts and content.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedFilter('all');
                    }}
                    className="px-4 py-2 border border-black text-black text-xs font-semibold hover:bg-neutral-100 transition-colors cursor-pointer"
                  >
                    Clear search &amp; filters
                  </button>
                </>
              ) : selectedFilter !== 'all' ? (
                <>
                  <p className="text-sm font-semibold text-black">
                    No {selectedFilterLabel.toLowerCase()} videos published yet
                  </p>
                  <p className="text-xs text-neutral-700 leading-relaxed max-w-md">
                    Creators have not published public content in the {selectedFilterLabel} category yet.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSelectedFilter('all')}
                    className="px-4 py-2 border border-black text-black text-xs font-semibold hover:bg-neutral-100 transition-colors cursor-pointer"
                  >
                    View all categories
                  </button>
                </>
              ) : (
                <>
                  <p className="text-sm font-semibold text-black">
                    No public videos published yet
                  </p>
                  <p className="text-xs text-neutral-700 leading-relaxed max-w-lg">
                    Public videos uploaded by registered creators will appear here automatically. Creator X does not display placeholder videos or synthetic activity.
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    {isAuthenticated ? (
                      <button
                        type="button"
                        onClick={() => openCreatePicker()}
                        className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                      >
                        Publish a video
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openAuthModal('signup')}
                        className="px-4 py-2 bg-black hover:bg-neutral-800 text-white text-xs font-semibold transition-colors cursor-pointer"
                      >
                        Join as a creator
                      </button>
                    )}
                    <a
                      href="/guides"
                      onClick={navigateTab('guides')}
                      className="text-xs font-medium text-blue-600 hover:underline"
                    >
                      Read Creator Handbook
                    </a>
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {filteredVideos.map((vid) => (
                <a
                  key={vid.id}
                  href={`/video/${encodeURIComponent(vid.id)}`}
                  onClick={openVideoLink(vid.id)}
                  className="relative rounded-xl overflow-hidden bg-neutral-100 aspect-9/16 cursor-pointer group block"
                >
                  <img
                    src={vid.thumbnailUrl || '/og-creatorx.svg'}
                    alt={vid.caption ? `${vid.caption} by @${vid.creatorUsername}` : `Public video by @${vid.creatorUsername}`}
                    loading="lazy"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent flex flex-col justify-end p-2">
                    <p className="text-xs font-medium text-white line-clamp-2 leading-tight">
                      {vid.caption || 'Untitled video'}
                    </p>
                    <p className="text-[11px] text-neutral-300 truncate pt-0.5">
                      @{vid.creatorUsername}
                    </p>
                  </div>
                </a>
              ))}
            </div>
          )}
        </section>

        {/* Honest Community Participation Overview (shown when community directory or feed is still growing) */}
        {(visibleCreators.length === 0 || videos.length === 0) && !searchQuery.trim() && (
          <section className="pt-4 space-y-4">
            <h2 className="text-sm font-semibold text-black">
              Participating in the Creator X community
            </h2>
            <p className="text-xs sm:text-[13px] text-neutral-700 leading-relaxed max-w-2xl">
              Creator X connects viewers and independent creators around original short-form video, creator profiles, and fair Arena competitions. Real creators and their published videos appear in this directory as soon as they publish publicly.
            </p>
            <div className="divide-y divide-neutral-100 border-t border-neutral-100 text-xs sm:text-[13px]">
              <div className="py-3 space-y-1">
                <p className="font-semibold text-black">Public discovery without registration</p>
                <p className="text-neutral-700 leading-relaxed">
                  Anyone can browse public creator profiles, watch public videos, search categories, and review Arena rules without creating an account.
                </p>
              </div>
              <div className="py-3 space-y-1">
                <p className="font-semibold text-black">Authenticated participation</p>
                <p className="text-neutral-700 leading-relaxed">
                  Sign in to follow creators, like or save videos, publish public or private uploads, submit entries to Arena rounds, and cast verified votes.
                </p>
              </div>
              <div className="py-3 space-y-1">
                <p className="font-semibold text-black">Safety &amp; content standards</p>
                <p className="text-neutral-700 leading-relaxed">
                  All public uploads must follow our{' '}
                  <a href="/guidelines" onClick={navigateTab('guidelines')} className="text-blue-600 hover:underline">
                    Community Guidelines
                  </a>. Visitors can report policy concerns at any time through{' '}
                  <a href="/reporting" onClick={navigateTab('reporting')} className="text-blue-600 hover:underline">
                    Content Reporting
                  </a>.
                </p>
              </div>
            </div>
            <div className="pt-1 flex flex-wrap gap-4 text-xs font-medium">
              <a href="/arena" onClick={navigateTab('arena')} className="inline-flex items-center gap-1 text-blue-600 hover:underline">
                <span>Explore Arena competitions</span>
                <ArrowRight className="w-3.5 h-3.5 stroke-[1.75]" />
              </a>
              <a href="/guides" onClick={navigateTab('guides')} className="inline-flex items-center gap-1 text-neutral-800 hover:text-black hover:underline">
                <span>Creator Handbook</span>
                <ArrowRight className="w-3.5 h-3.5 stroke-[1.75]" />
              </a>
            </div>
            {videos.length === 0 && <AdSlot placement="community_between_sections" />}
          </section>
        )}

        <div className="pt-4 pb-2 border-t border-neutral-100 flex flex-wrap items-center justify-between gap-3 text-xs text-neutral-600">
          <button
            type="button"
            onClick={() => openCookieSettings()}
            className="font-medium text-neutral-800 hover:text-black underline underline-offset-4 cursor-pointer"
          >
            Cookie settings
          </button>
          <a
            href="/privacy"
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
              e.preventDefault();
              setCurrentTab('privacy');
            }}
            className="hover:text-black hover:underline"
          >
            Privacy Policy
          </a>
        </div>
      </div>
    </div>
  );
};
