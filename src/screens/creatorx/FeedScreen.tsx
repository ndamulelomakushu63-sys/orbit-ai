import React, { useRef, useEffect } from 'react';
import { ChevronUp, ChevronDown, PlusCircle } from 'lucide-react';
import { useCreatorX, CreatorXTab } from '../../services/creatorxState';
import { VideoItem } from '../../components/creatorx/VideoItem';
import { HomeTopBar } from '../../components/creatorx/HomeTopBar';
import { SoundDetailModal } from '../../components/creatorx/SoundDetailModal';
import { CreatorXLoader } from '../../components/creatorx/CreatorXLoader';

export const FeedScreen: React.FC = () => {
  const { 
    videos, 
    activeVideoIndex, 
    setActiveVideoIndex, 
    setCurrentTab,
    feedFilter,
    setFeedFilter,
    activeSound,
    setActiveSound,
    feedLoading,
    feedError,
    refreshFeed,
    openCreatePicker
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

  // Safe active video index bounds
  const safeIndex = Math.min(activeVideoIndex, Math.max(0, displayedVideos.length - 1));

  // Wheel listener for desktop scrolling (vertical video feed only)
  useEffect(() => {
    if (displayedVideos.length === 0) return;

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
  }, [safeIndex, displayedVideos.length, setActiveVideoIndex, activeSound]);

  // Keyboard navigation (Vertical Arrow keys)
  useEffect(() => {
    if (displayedVideos.length === 0) return;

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
  }, [safeIndex, displayedVideos.length, setActiveVideoIndex, activeSound]);

  // Touch handlers for vertical video swipe
  const handleTouchStart = (e: React.TouchEvent) => {
    if (displayedVideos.length === 0) return;
    touchStartX.current = e.touches[0].clientX;
    touchStartY.current = e.touches[0].clientY;
    touchEndX.current = e.touches[0].clientX;
    touchEndY.current = e.touches[0].clientY;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (displayedVideos.length === 0) return;
    touchEndX.current = e.touches[0].clientX;
    touchEndY.current = e.touches[0].clientY;
  };

  const handleTouchEnd = () => {
    if (displayedVideos.length === 0) return;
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

  const handleSpaNav = (e: React.MouseEvent<HTMLAnchorElement>, tab: CreatorXTab) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    setCurrentTab(tab);
  };

  const isEmptyOverview = !feedLoading && !feedError && displayedVideos.length === 0;

  return (
    <div 
      id="creatorx_feed_container"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className={`relative w-full h-full bg-black overflow-hidden flex items-center justify-center ${
        isEmptyOverview ? 'select-text' : 'select-none'
      }`}
    >
      {/* Immersive Video / Overview Viewport */}
      <div
        className={`w-full h-full mx-auto relative bg-black shadow-2xl overflow-hidden flex flex-col ${
          isEmptyOverview ? 'md:max-w-2xl' : 'md:max-w-[480px] lg:max-w-[500px]'
        }`}
      >
        {/* Top Navigation Bar with CREATOR X logo on Left and LIVE broadcast button on Right */}
        <HomeTopBar variant="dark" />

        {/* ============================================================ */}
        {/* VIEWPORT CONTENT                                             */}
        {/* ============================================================ */}
        {(feedLoading || feedError) && displayedVideos.length === 0 ? (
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
        ) : displayedVideos.length === 0 ? (
          /* PUBLIC PLATFORM OVERVIEW & FEED LAUNCHPAD */
          <main className="h-full w-full bg-black text-white overflow-y-auto pt-16 pb-24 px-5 sm:px-8">
            <div className="max-w-xl mx-auto space-y-7">
              <section className="space-y-3 pt-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-blue-400">
                  Short-Form Video &amp; Competition Platform
                </p>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white leading-tight">
                  Create, compete, and get discovered on Creator X
                </h1>
                <p className="text-sm text-neutral-300 leading-relaxed">
                  Creator X connects independent short-form video creators, musicians, comedians, dancers, and everyday viewers. Publish original 9:16 clips, mix licensed tracks, enter fair-voted Arena tournaments, and explore creator handbooks with zero paywalls.
                </p>

                <div className="flex flex-wrap items-center gap-2.5 pt-2">
                  <a
                    href="/community"
                    onClick={(e) => handleSpaNav(e, 'community')}
                    className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
                  >
                    Explore Community
                  </a>
                  <a
                    href="/arena"
                    onClick={(e) => handleSpaNav(e, 'arena')}
                    className="px-4 py-2.5 rounded-xl bg-neutral-900 border border-neutral-700 hover:border-white text-white text-xs font-semibold transition-colors"
                  >
                    Browse Arena
                  </a>
                  <a
                    href="/guides"
                    onClick={(e) => handleSpaNav(e, 'guides')}
                    className="px-4 py-2.5 rounded-xl bg-neutral-900 border border-neutral-700 hover:border-white text-white text-xs font-semibold transition-colors"
                  >
                    Creator Handbook
                  </a>
                  <button
                    type="button"
                    onClick={() => openCreatePicker()}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white text-neutral-900 hover:bg-neutral-200 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <PlusCircle className="w-3.5 h-3.5" />
                    <span>Upload Clip</span>
                  </button>
                </div>
              </section>

              <section className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-neutral-800">
                <div className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-1.5">
                  <h2 className="text-sm font-semibold text-white">Creator Studio &amp; Audio Mixing</h2>
                  <p className="text-xs text-neutral-300 leading-relaxed">
                    Capture or upload vertical video and photo carousels, trim timelines, apply visual color profiles, and sync music tracks from the Creator X library.
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-1.5">
                  <h2 className="text-sm font-semibold text-white">Fair-Voted Arena Tournaments</h2>
                  <p className="text-xs text-neutral-300 leading-relaxed">
                    Submit entries into themed competitions such as Epic Fail Arena and Creator X Star Search with one verified vote per round and published prize tiers.
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-1.5">
                  <h2 className="text-sm font-semibold text-white">Open Public Discovery</h2>
                  <p className="text-xs text-neutral-300 leading-relaxed">
                    Visitors can watch public clips, search hashtags and creators, read Arena leaderboards, and inspect community guides without creating an account.
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-1.5">
                  <h2 className="text-sm font-semibold text-white">Creator Safety &amp; POPIA Compliance</h2>
                  <p className="text-xs text-neutral-300 leading-relaxed">
                    Transparent Community Guidelines, Copyright takedown workflows, content reporting tools, and South African POPIA privacy protections built in.
                  </p>
                </div>
              </section>

              <section className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-2.5">
                <h2 className="text-sm font-semibold text-white">How Creator X Works</h2>
                <ol className="space-y-1.5 text-xs text-neutral-300 leading-relaxed list-decimal list-inside">
                  <li>Browse public Community clips, Search categories, and active Arena brackets with no sign-up required.</li>
                  <li>Create a free Creator X account when you are ready to publish videos, enter competitions, or cast verified votes.</li>
                  <li>Track views, follower milestones, and monetization eligibility directly from your private Creator Studio profile.</li>
                </ol>
              </section>

              <nav
                aria-label="Creator X Information and Policies"
                className="pt-4 border-t border-neutral-800 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-neutral-300"
              >
                <a href="/about" onClick={(e) => handleSpaNav(e, 'about')} className="hover:text-white underline-offset-4 hover:underline">About Us</a>
                <a href="/contact" onClick={(e) => handleSpaNav(e, 'contact')} className="hover:text-white underline-offset-4 hover:underline">Contact</a>
                <a href="/guides" onClick={(e) => handleSpaNav(e, 'guides')} className="hover:text-white underline-offset-4 hover:underline">Guides</a>
                <a href="/privacy" onClick={(e) => handleSpaNav(e, 'privacy')} className="hover:text-white underline-offset-4 hover:underline">Privacy Policy</a>
                <a href="/terms" onClick={(e) => handleSpaNav(e, 'terms')} className="hover:text-white underline-offset-4 hover:underline">Terms</a>
                <a href="/guidelines" onClick={(e) => handleSpaNav(e, 'guidelines')} className="hover:text-white underline-offset-4 hover:underline">Guidelines</a>
                <a href="/copyright" onClick={(e) => handleSpaNav(e, 'copyright')} className="hover:text-white underline-offset-4 hover:underline">Copyright</a>
                <a href="/reporting" onClick={(e) => handleSpaNav(e, 'reporting')} className="hover:text-white underline-offset-4 hover:underline">Report Content</a>
                <a href="/cookies" onClick={(e) => handleSpaNav(e, 'cookies')} className="hover:text-white underline-offset-4 hover:underline">Cookies &amp; Ads</a>
              </nav>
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

      {/* Desktop-only discreet public info links in dark backdrop */}
      <nav
        aria-label="Creator X Public Information"
        className="hidden lg:flex flex-col gap-1.5 absolute left-6 bottom-6 z-20 text-[11px] font-semibold text-neutral-300"
      >
        {(
          [
            { id: 'guides', label: 'Creator Handbook', href: '/guides' },
            { id: 'community', label: 'Community', href: '/community' },
            { id: 'arena', label: 'Arena', href: '/arena' },
            { id: 'about', label: 'About', href: '/about' },
            { id: 'contact', label: 'Contact', href: '/contact' },
            { id: 'privacy', label: 'Privacy Policy', href: '/privacy' },
            { id: 'terms', label: 'Terms', href: '/terms' },
            { id: 'guidelines', label: 'Guidelines', href: '/guidelines' },
            { id: 'copyright', label: 'Copyright', href: '/copyright' },
            { id: 'reporting', label: 'Report Content', href: '/reporting' },
            { id: 'cookies', label: 'Cookies & Ads', href: '/cookies' }
          ] as Array<{ id: CreatorXTab; label: string; href: string }>
        ).map((item) => (
          <a
            key={item.id}
            href={item.href}
            onClick={(e) => handleSpaNav(e, item.id)}
            className="hover:text-white transition-colors"
          >
            {item.label}
          </a>
        ))}
      </nav>

      {/* Interactive Sound Detail Modal */}
      <SoundDetailModal
        sound={activeSound}
        isOpen={!!activeSound}
        onClose={() => setActiveSound(null)}
      />
    </div>
  );
};
