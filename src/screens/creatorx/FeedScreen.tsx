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

  // Wheel listener for desktop scrolling (vertical only on video feed)
  useEffect(() => {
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
    touchStartX.current = e.touches[0].clientX;
    touchStartY.current = e.touches[0].clientY;
    touchEndX.current = e.touches[0].clientX;
    touchEndY.current = e.touches[0].clientY;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    touchEndX.current = e.touches[0].clientX;
    touchEndY.current = e.touches[0].clientY;
  };

  const handleTouchEnd = () => {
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
      {/* Immersive Video Viewport */}
      <div className="w-full h-full md:max-w-[480px] lg:max-w-[500px] md:h-full mx-auto relative bg-black shadow-2xl overflow-hidden flex flex-col">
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
          /* EMPTY FEED STATE */
          <div className="h-full w-full bg-black text-white flex flex-col items-center justify-center p-6 text-center space-y-4">
            <PlusCircle className="w-8 h-8 stroke-[1.75] text-neutral-300" />
            <div className="space-y-1">
              <h2 className="text-base font-semibold">No Videos Available</h2>
              <p className="text-xs text-neutral-400 max-w-xs mx-auto leading-relaxed">
                Be the very first creator to upload a video or submit an entry to Creator X!
              </p>
            </div>
            <button
              onClick={() => openCreatePicker()}
              className="px-6 py-3 bg-white text-neutral-900 hover:bg-neutral-100 font-semibold text-xs rounded-xl shadow-lg transition-colors cursor-pointer"
            >
              Create First Video
            </button>
          </div>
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
          <span className="text-xs font-medium tabular-nums text-center text-neutral-900 select-none">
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
        className="hidden lg:flex flex-col gap-1.5 absolute left-6 bottom-6 z-20 text-[11px] font-semibold text-neutral-900"
      >
        {(
          [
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
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
              e.preventDefault();
              setCurrentTab(item.id);
            }}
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
