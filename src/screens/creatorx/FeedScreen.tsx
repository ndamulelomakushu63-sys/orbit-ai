import React, { useRef, useEffect } from 'react';
import { ChevronUp, ChevronDown, RefreshCw } from 'lucide-react';
import { useCreatorX } from '../../services/creatorxState';
import { VideoItem } from '../../components/creatorx/VideoItem';
import { HomeTopBar } from '../../components/creatorx/HomeTopBar';
import { SoundDetailModal } from '../../components/creatorx/SoundDetailModal';
import { CreatorXLoader } from '../../components/creatorx/CreatorXLoader';

export const FeedScreen: React.FC = () => {
  const { 
    videos, 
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
    setCurrentTab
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
      {/* Immersive 9:16 Video Viewport (Centered on desktop, full screen on mobile) */}
      <div className="w-full h-full md:max-w-[480px] lg:max-w-[500px] mx-auto relative bg-black shadow-2xl overflow-hidden">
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
          <div className="h-full w-full bg-black text-white flex flex-col items-center justify-center text-center px-6 pb-16">
            <p className="text-sm font-medium text-white/90">
              No public videos yet
            </p>
            <p className="mt-1.5 text-xs text-neutral-400 max-w-[28ch] leading-relaxed">
              Published videos will appear here automatically.
            </p>
            <button
              type="button"
              onClick={() => refreshFeed()}
              className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-neutral-400 hover:text-white transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Refresh</span>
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
