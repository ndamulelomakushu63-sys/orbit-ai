import React, { useRef, useEffect } from 'react';
import { ChevronUp, ChevronDown, RefreshCw, ArrowRight } from 'lucide-react';
import { useCreatorX, CreatorXTab } from '../../services/creatorxState';
import { VideoItem } from '../../components/creatorx/VideoItem';
import { HomeTopBar } from '../../components/creatorx/HomeTopBar';
import { SoundDetailModal } from '../../components/creatorx/SoundDetailModal';
import { CreatorXLoader } from '../../components/creatorx/CreatorXLoader';
import { CREATOR_GUIDES } from '../../data/guidesData';
import { openCookieSettings } from '../../services/adSenseManager';

export const FeedScreen: React.FC = () => {
  const { 
    videos, 
    competitions,
    activeVideoIndex, 
    setActiveVideoIndex, 
    feedFilter,
    setFeedFilter,
    activeSound,
    setActiveSound,
    feedLoading,
    feedError,
    refreshFeed,
    requestedVideoId,
    clearRequestedVideo,
    setCurrentTab,
    setSelectedCompetitionId,
    setSelectedGuideSlug,
    openCreateStudio
  } = useCreatorX();

  const touchStartX = useRef<number>(0);
  const touchStartY = useRef<number>(0);
  const touchEndX = useRef<number>(0);
  const touchEndY = useRef<number>(0);
  const isScrollingRef = useRef<boolean>(false);

  // Ensure feedFilter remains 'for_you' when on Home feed now that header tabs are removed
  useEffect(() => {
    if (feedFilter !== 'for_you') {
      setFeedFilter('for_you');
    }
  }, [feedFilter, setFeedFilter]);

  const displayedVideos = videos;
  const hasMissingRequestedVideo = Boolean(
    requestedVideoId &&
      !feedLoading &&
      !feedError &&
      !displayedVideos.some((v) => v.id === requestedVideoId)
  );
  const showEmptyIntro = !feedLoading && !feedError && displayedVideos.length === 0 && !hasMissingRequestedVideo;

  const liveCompetitions = competitions.filter((c) => c.status === 'live').slice(0, 2);
  const featuredGuides = CREATOR_GUIDES.slice(0, 3);

  const navigateTab = (e: React.MouseEvent<HTMLAnchorElement>, tab: CreatorXTab) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    setCurrentTab(tab);
  };

  // Safe active video index bounds
  const safeIndex = Math.min(activeVideoIndex, Math.max(0, displayedVideos.length - 1));

  // Wheel listener for desktop scrolling (vertical video feed only)
  useEffect(() => {
    if (displayedVideos.length === 0 || hasMissingRequestedVideo) return;

    const handleWheel = (e: WheelEvent) => {
      if (activeSound) return;
      e.preventDefault();
      if (isScrollingRef.current) return;

      if (e.deltaY > 25) {
        if (safeIndex < displayedVideos.length - 1) {
          isScrollingRef.current = true;
          setActiveVideoIndex(safeIndex + 1);
          setTimeout(() => { isScrollingRef.current = false; }, 350);
        }
      } else if (e.deltaY < -25) {
        if (safeIndex > 0) {
          isScrollingRef.current = true;
          setActiveVideoIndex(safeIndex - 1);
          setTimeout(() => { isScrollingRef.current = false; }, 350);
        }
      }
    };

    const container = document.getElementById('creatorx_feed_container');
    if (container) {
      container.addEventListener('wheel', handleWheel, { passive: false });
    }

    return () => {
      if (container) {
        container.removeEventListener('wheel', handleWheel);
      }
    };
  }, [safeIndex, displayedVideos.length, setActiveVideoIndex, activeSound, hasMissingRequestedVideo]);

  // Keyboard navigation (Vertical Arrow keys)
  useEffect(() => {
    if (displayedVideos.length === 0 || hasMissingRequestedVideo) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (activeSound) return;

      if (e.key === 'ArrowDown') {
        if (safeIndex < displayedVideos.length - 1) {
          setActiveVideoIndex(safeIndex + 1);
        }
      } else if (e.key === 'ArrowUp') {
        if (safeIndex > 0) {
          setActiveVideoIndex(safeIndex - 1);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [safeIndex, displayedVideos.length, setActiveVideoIndex, activeSound, hasMissingRequestedVideo]);

  // Touch handlers for vertical video swipe
  const handleTouchStart = (e: React.TouchEvent) => {
    if (displayedVideos.length === 0 || hasMissingRequestedVideo) return;
    touchStartX.current = e.touches[0].clientX;
    touchStartY.current = e.touches[0].clientY;
    touchEndX.current = e.touches[0].clientX;
    touchEndY.current = e.touches[0].clientY;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (displayedVideos.length === 0 || hasMissingRequestedVideo) return;
    touchEndX.current = e.touches[0].clientX;
    touchEndY.current = e.touches[0].clientY;
  };

  const handleTouchEnd = () => {
    if (displayedVideos.length === 0 || hasMissingRequestedVideo) return;
    const distanceX = touchStartX.current - touchEndX.current;
    const distanceY = touchStartY.current - touchEndY.current;
    const absX = Math.abs(distanceX);
    const absY = Math.abs(distanceY);

    const minVerticalSwipeDistance = 40;

    if (absY > absX && absY > minVerticalSwipeDistance) {
      if (distanceY > 0) {
        // Swiped up -> Next video
        if (safeIndex < displayedVideos.length - 1) {
          setActiveVideoIndex(safeIndex + 1);
        }
      } else {
        // Swiped down -> Previous video
        if (safeIndex > 0) {
          setActiveVideoIndex(safeIndex - 1);
        }
      }
    }
  };

  return (
    <div 
      id="creatorx_feed_container"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className="relative w-full h-full bg-black overflow-hidden flex items-center justify-center select-none"
    >
      {/* Immersive 9:16 Video Viewport (Expands cleanly for empty landing showcase) */}
      <div
        className={`w-full h-full mx-auto relative bg-black shadow-2xl overflow-hidden ${
          showEmptyIntro ? 'md:max-w-2xl' : 'md:max-w-[480px] lg:max-w-[500px]'
        }`}
      >
        {/* Top Navigation Bar with CREATOR X logo on Left and LIVE broadcast button on Right */}
        <HomeTopBar variant="dark" />

        {/* ============================================================ */}
        {/* VIEWPORT CONTENT                                             */}
        {/* ============================================================ */}
        {hasMissingRequestedVideo ? (
          <div className="h-full w-full bg-black text-white flex flex-col items-center justify-center text-center px-6 pb-16 space-y-3">
            <h1 className="text-base font-semibold text-white">
              Video not found
            </h1>
            <p className="text-xs text-neutral-400 leading-relaxed max-w-[30ch]">
              This video may have been deleted, set to private, or the link is unavailable.
            </p>
            <button
              type="button"
              onClick={() => {
                clearRequestedVideo();
                setCurrentTab('home');
              }}
              className="mt-1 px-4 py-2 rounded-full bg-white text-black text-xs font-semibold hover:bg-neutral-200 transition-colors cursor-pointer"
            >
              Return home
            </button>
          </div>
        ) : (feedLoading || feedError) && displayedVideos.length === 0 ? (
          <div className="h-full w-full bg-black text-white flex flex-col items-center justify-center p-6">
            <CreatorXLoader
              variant="inline"
              theme="dark"
              showWordmark
              label="Loading videos..."
              error={feedError}
              timeoutMs={8000}
              onRetry={() => refreshFeed()}
            />
          </div>
        ) : showEmptyIntro ? (
          <main className="h-full w-full overflow-y-auto overscroll-contain bg-black text-white pt-16 pb-24 px-5 sm:px-8 select-text">
            <div className="max-w-xl mx-auto space-y-8">
              {/* Platform Introduction */}
              <section className="space-y-3 pt-2">
                <p className="text-xs font-medium text-neutral-400">
                  Short-video platform &amp; creator academy
                </p>
                <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white leading-tight [text-wrap:balance]">
                  Create short videos, mix cleared audio, and compete in the Creator X Arena.
                </h1>
                <p className="text-sm text-neutral-300 leading-relaxed">
                  Creator X gives independent video creators a direct studio to record clips, pair original or cleared tracks, join community-voted talent rounds, and learn practical short-form production craft. Public videos published by creators appear right here in the feed.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => openCreateStudio({ initialStage: 'gallery' })}
                    className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Open Creator Studio
                  </button>
                  <a
                    href="/guides"
                    onClick={(e) => navigateTab(e, 'guides')}
                    className="px-4 py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                  >
                    Read Creator Handbook
                  </a>
                  <button
                    type="button"
                    onClick={() => refreshFeed()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-neutral-400 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Refresh feed</span>
                  </button>
                </div>
              </section>

              {/* Active Arena Competitions */}
              <section className="border-t border-neutral-800 pt-6 space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <h2 className="text-sm font-semibold text-white">
                    Live Arena competitions
                  </h2>
                  <a
                    href="/arena"
                    onClick={(e) => {
                      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                      e.preventDefault();
                      setSelectedCompetitionId(null);
                      setCurrentTab('arena');
                    }}
                    className="text-xs font-medium text-blue-400 hover:text-blue-300 inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <span>Explore Arena</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                </div>

                <div className="divide-y divide-neutral-800 border border-neutral-800 rounded-xl bg-neutral-950 px-4">
                  {liveCompetitions.map((comp) => (
                    <a
                      key={comp.id}
                      href={`/arena/${comp.slug}`}
                      onClick={(e) => {
                        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                        e.preventDefault();
                        setSelectedCompetitionId(comp.id);
                        setCurrentTab('arena');
                      }}
                      className="block py-3.5 group"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-sm font-semibold text-white group-hover:text-blue-400 transition-colors">
                          {comp.title}
                        </p>
                        <span className="text-xs text-neutral-400 shrink-0">
                          Open rules
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-neutral-400 leading-relaxed">
                        {comp.subtitle} — {comp.description}
                      </p>
                    </a>
                  ))}
                </div>
              </section>

              {/* Creator Handbook Highlights */}
              <section className="border-t border-neutral-800 pt-6 space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <h2 className="text-sm font-semibold text-white">
                    Featured Creator Handbook guides
                  </h2>
                  <a
                    href="/guides"
                    onClick={(e) => navigateTab(e, 'guides')}
                    className="text-xs font-medium text-blue-400 hover:text-blue-300 inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <span>All {CREATOR_GUIDES.length} guides</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                </div>

                <div className="divide-y divide-neutral-800 border border-neutral-800 rounded-xl bg-neutral-950 px-4">
                  {featuredGuides.map((guide) => (
                    <a
                      key={guide.slug}
                      href={`/guides/${guide.slug}`}
                      onClick={(e) => {
                        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                        e.preventDefault();
                        setSelectedGuideSlug(guide.slug);
                        setCurrentTab('guides');
                      }}
                      className="block py-3.5 group"
                    >
                      <p className="text-xs text-neutral-400">
                        {guide.category} · {guide.readTime}
                      </p>
                      <p className="mt-1 text-sm font-semibold text-white group-hover:text-blue-400 transition-colors leading-snug">
                        {guide.title}
                      </p>
                      <p className="mt-1 text-xs text-neutral-400 line-clamp-2 leading-relaxed">
                        {guide.summary}
                      </p>
                    </a>
                  ))}
                </div>
              </section>

              {/* Public Navigation & Legal Footer */}
              <footer className="border-t border-neutral-800 pt-6 space-y-4">
                <nav aria-label="Discover Creator X" className="flex flex-wrap gap-x-5 gap-y-2 text-xs font-medium text-neutral-300">
                  <a href="/community" onClick={(e) => navigateTab(e, 'community')} className="hover:text-white hover:underline">
                    Community
                  </a>
                  <a href="/arena" onClick={(e) => navigateTab(e, 'arena')} className="hover:text-white hover:underline">
                    Arena
                  </a>
                  <a href="/guides" onClick={(e) => navigateTab(e, 'guides')} className="hover:text-white hover:underline">
                    Creator Handbook
                  </a>
                  <a href="/search" onClick={(e) => navigateTab(e, 'search')} className="hover:text-white hover:underline">
                    Search
                  </a>
                </nav>

                <nav aria-label="Legal and support" className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-neutral-400">
                  <a href="/about" onClick={(e) => navigateTab(e, 'about')} className="hover:text-white hover:underline">
                    About Us
                  </a>
                  <a href="/contact" onClick={(e) => navigateTab(e, 'contact')} className="hover:text-white hover:underline">
                    Contact Us
                  </a>
                  <a href="/privacy" onClick={(e) => navigateTab(e, 'privacy')} className="hover:text-white hover:underline">
                    Privacy Policy
                  </a>
                  <a href="/terms" onClick={(e) => navigateTab(e, 'terms')} className="hover:text-white hover:underline">
                    Terms &amp; Conditions
                  </a>
                  <a href="/guidelines" onClick={(e) => navigateTab(e, 'guidelines')} className="hover:text-white hover:underline">
                    Community Guidelines
                  </a>
                  <a href="/copyright" onClick={(e) => navigateTab(e, 'copyright')} className="hover:text-white hover:underline">
                    Copyright &amp; IP
                  </a>
                  <a href="/reporting" onClick={(e) => navigateTab(e, 'reporting')} className="hover:text-white hover:underline">
                    Content Reporting
                  </a>
                  <a href="/cookies" onClick={(e) => navigateTab(e, 'cookies')} className="hover:text-white hover:underline">
                    Cookie Policy
                  </a>
                  <button
                    type="button"
                    onClick={() => openCookieSettings()}
                    className="hover:text-white underline underline-offset-2 cursor-pointer"
                  >
                    Cookie settings
                  </button>
                </nav>
              </footer>
            </div>
          </main>
        ) : (
          /* VERTICAL VIDEO PLAYER */
          <div className="w-full h-full relative">
            <VideoItem
              video={displayedVideos[safeIndex]}
              isActive={!activeSound}
            />
          </div>
        )}
      </div>

      {/* Desktop Navigation Floating Arrows */}
      {displayedVideos.length > 1 && (
        <div className="hidden md:flex flex-col gap-3 absolute right-6 lg:right-10 top-1/2 -translate-y-1/2 z-30">
          <button
            onClick={() => safeIndex > 0 && setActiveVideoIndex(safeIndex - 1)}
            disabled={safeIndex === 0}
            className="p-3 rounded-full bg-neutral-900/90 text-white hover:bg-neutral-800 disabled:opacity-20 disabled:cursor-not-allowed transition-all cursor-pointer shadow-2xl backdrop-blur-md border border-neutral-800"
            aria-label="Previous video"
            title="Previous video"
          >
            <ChevronUp className="w-5 h-5" />
          </button>
          <span className="text-xs font-medium tabular-nums text-center text-neutral-200 select-none">
            {safeIndex + 1} / {displayedVideos.length}
          </span>
          <button
            onClick={() => safeIndex < displayedVideos.length - 1 && setActiveVideoIndex(safeIndex + 1)}
            disabled={safeIndex === displayedVideos.length - 1}
            className="p-3 rounded-full bg-neutral-900/90 text-white hover:bg-neutral-800 disabled:opacity-20 disabled:cursor-not-allowed transition-all cursor-pointer shadow-2xl backdrop-blur-md border border-neutral-800"
            aria-label="Next video"
            title="Next video"
          >
            <ChevronDown className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* Interactive Sound Detail Modal */}
      <SoundDetailModal
        sound={activeSound}
        isOpen={!!activeSound}
        onClose={() => setActiveSound(null)}
      />
    </div>
  );
};
