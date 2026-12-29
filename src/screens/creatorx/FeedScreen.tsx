import React, { useRef, useEffect, useMemo, useState, useCallback } from 'react';
import { ChevronUp, ChevronDown, RefreshCw, Film } from 'lucide-react';
import { useCreatorX } from '../../services/creatorxState';
import { VideoItem } from '../../components/creatorx/VideoItem';
import { HomeTopBar } from '../../components/creatorx/HomeTopBar';
import { SoundDetailModal } from '../../components/creatorx/SoundDetailModal';
import { CreatorXLoader } from '../../components/creatorx/CreatorXLoader';
import { HomeFeedAdCard } from '../../components/creatorx/HomeFeedAdCard';
import { CREATOR_GUIDES } from '../../data/guidesData';
import {
  AdEligibilityInput,
  evaluateAdEligibility,
  evaluatePartnerAdEligibility
} from '../../services/adEligibility';
import {
  CONSENT_UPDATED_EVENT,
  getCurrentConsentState,
  openCookieSettings
} from '../../services/adSenseManager';
import {
  ResolvedPlacementAssignment,
  getAdsterraZoneUnitKey,
  resolveAdNetworkConfig,
  resolvePlacementAssignment
} from '../../services/adNetworkConfig';
import {
  HOME_FEED_ORGANIC_AD_INTERVAL,
  buildHomeFeedSequence,
  getNearestOrganicIndexForFeedItem,
  resolveFeedIndexForOrganicIndex
} from '../../services/homeFeedAds';

export const FeedScreen: React.FC = () => {
  const {
    videos,
    competitions,
    competitionEntries,
    sounds,
    activeVideoIndex,
    setActiveVideoIndex,
    feedFilter,
    setFeedFilter,
    activeSound,
    setActiveSound,
    feedLoading,
    feedError,
    feedHasMore,
    loadingMoreVideos,
    refreshFeed,
    loadMoreVideos,
    requestedVideoId,
    clearRequestedVideo,
    currentTab,
    viewingCreatorId,
    authModalOpen,
    isAppInitializing,
    privacySettings,
    setCurrentTab
  } = useCreatorX();

  const touchStartX = useRef<number>(0);
  const touchStartY = useRef<number>(0);
  const touchEndX = useRef<number>(0);
  const touchEndY = useRef<number>(0);
  const isScrollingRef = useRef<boolean>(false);
  const lastNavDirectionRef = useRef<'next' | 'prev'>('next');
  const lastSyncedOrganicRef = useRef<number>(activeVideoIndex);

  const [consentRevision, setConsentRevision] = useState<number>(0);
  const [activeFeedKey, setActiveFeedKey] = useState<string | null>(null);
  const [unavailableSlotKeys, setUnavailableSlotKeys] = useState<Set<string>>(() => new Set());
  const [unavailableUnitKeys, setUnavailableUnitKeys] = useState<Set<string>>(() => new Set());
  const [visitedAdSlotKeys, setVisitedAdSlotKeys] = useState<Set<string>>(() => new Set());
  const [activeNativeSlotKey, setActiveNativeSlotKey] = useState<string | null>(null);
  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return typeof window.matchMedia === 'function'
        ? window.matchMedia('(min-width: 820px)').matches
        : window.innerWidth >= 820;
    } catch {
      return false;
    }
  });

  // Listen to consent changes so granting or revoking advertising updates Home Feed immediately
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPolicyChange = () => {
      setConsentRevision((n) => n + 1);
    };
    window.addEventListener(CONSENT_UPDATED_EVENT, onPolicyChange);
    window.addEventListener('storage', onPolicyChange);

    let mql: MediaQueryList | null = null;
    const updateViewport = () => {
      try {
        setIsDesktopViewport(mql ? mql.matches : window.innerWidth >= 820);
      } catch {
        // Ignore viewport read failure
      }
    };
    if (typeof window.matchMedia === 'function') {
      mql = window.matchMedia('(min-width: 820px)');
      setIsDesktopViewport(mql.matches);
      mql.addEventListener?.('change', updateViewport);
    }
    window.addEventListener('resize', updateViewport);

    return () => {
      window.removeEventListener(CONSENT_UPDATED_EVENT, onPolicyChange);
      window.removeEventListener('storage', onPolicyChange);
      window.removeEventListener('resize', updateViewport);
      mql?.removeEventListener?.('change', updateViewport);
    };
  }, []);

  // Keep Home directly on the main short-video feed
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

  // Evaluate Home Feed advertising eligibility & network config
  const { adsenseDecision, partnerDecision, networkConfig, adsEnabled } = useMemo(() => {
    const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
    let reportedIds: string[] = [];
    try {
      const raw = typeof window !== 'undefined' ? window.localStorage.getItem('creatorx_reports') : null;
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          reportedIds = parsed
            .map((r: any) => (typeof r?.targetId === 'string' ? r.targetId : ''))
            .filter(Boolean);
        }
      }
    } catch {
      reportedIds = [];
    }

    const activeCompetitionsCount = competitions.filter(
      (c) => c.status === 'live' || c.status === 'completed'
    ).length;

    const input: AdEligibilityInput = {
      pathname,
      currentTab: currentTab || 'home',
      isAuthModalOpen: authModalOpen,
      isAppInitializing,
      isContentLoading: feedLoading,
      contentError: feedError,
      isPrivateProfile: currentTab === 'profile' && !viewingCreatorId,
      publicVideosCount: displayedVideos.length,
      communityItemsCount: displayedVideos.length + sounds.length,
      activeCompetitionsCount,
      guidesCount: CREATOR_GUIDES.length,
      reportedContentIds: reportedIds,
      consentState: getCurrentConsentState(Boolean(privacySettings.personalizedAds))
    };

    const strictAdsense = evaluateAdEligibility(input);
    const partner = evaluatePartnerAdEligibility(input, strictAdsense);
    const cfg = resolveAdNetworkConfig();

    const probeAssign = resolvePlacementAssignment(
      'home_feed_infeed',
      cfg,
      strictAdsense,
      {
        isDesktopViewport,
        slotNumber: 1,
        unavailableUnitKeys
      },
      partner
    );

    const canShowInFeedAds =
      displayedVideos.length >= HOME_FEED_ORGANIC_AD_INTERVAL &&
      !hasMissingRequestedVideo &&
      !feedLoading &&
      !feedError &&
      probeAssign.activeNetwork !== null;

    return {
      adsenseDecision: strictAdsense,
      partnerDecision: partner,
      networkConfig: cfg,
      adsEnabled: canShowInFeedAds
    };
  }, [
    currentTab,
    authModalOpen,
    isAppInitializing,
    feedLoading,
    feedError,
    viewingCreatorId,
    displayedVideos.length,
    sounds.length,
    competitions,
    competitionEntries.length,
    privacySettings.personalizedAds,
    consentRevision,
    isDesktopViewport,
    unavailableUnitKeys,
    hasMissingRequestedVideo
  ]);

  // Reset slot state whenever consent/eligibility is revoked
  useEffect(() => {
    if (!adsEnabled) {
      setVisitedAdSlotKeys((prev) => (prev.size === 0 ? prev : new Set()));
      setActiveNativeSlotKey(null);
    } else {
      // Allow re-trying units if consent was newly refreshed
      setUnavailableSlotKeys((prev) => (prev.size === 0 ? prev : new Set()));
      setUnavailableUnitKeys((prev) => (prev.size === 0 ? prev : new Set()));
    }
  }, [adsEnabled, consentRevision]);

  const feedSequence = useMemo(
    () =>
      buildHomeFeedSequence(displayedVideos, {
        interval: HOME_FEED_ORGANIC_AD_INTERVAL,
        adsEnabled,
        unavailableSlotKeys
      }),
    [displayedVideos, adsEnabled, unavailableSlotKeys]
  );

  // Resolve deterministic placement assignment per ad slot
  const adAssignmentsByKey = useMemo(() => {
    const map = new Map<string, ResolvedPlacementAssignment>();
    let reportedSet = new Set<string>();
    try {
      const raw = typeof window !== 'undefined' ? window.localStorage.getItem('creatorx_reports') : null;
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          reportedSet = new Set(
            parsed.map((r: any) => (typeof r?.targetId === 'string' ? r.targetId : '')).filter(Boolean)
          );
        }
      }
    } catch {
      reportedSet = new Set<string>();
    }

    let previousUnitKey: string | null = null;
    for (const item of feedSequence) {
      if (item.kind !== 'ad') continue;
      if (reportedSet.has(item.afterVideoId)) {
        map.set(item.key, {
          placement: 'home_feed_infeed',
          activeNetwork: null,
          reason: 'blocked_prohibited_or_reported_content'
        });
        continue;
      }
      const assign = resolvePlacementAssignment(
        'home_feed_infeed',
        networkConfig,
        adsenseDecision,
        {
          isDesktopViewport,
          slotNumber: item.slotNumber,
          unavailableUnitKeys,
          previousUnitKey
        },
        partnerDecision
      );
      map.set(item.key, assign);
      if (assign.adsterraZone) {
        previousUnitKey = getAdsterraZoneUnitKey(assign.adsterraZone);
      } else if (assign.adsenseSlot) {
        previousUnitKey = assign.adsenseSlot.slotId;
      }
    }
    return map;
  }, [
    feedSequence,
    networkConfig,
    adsenseDecision,
    partnerDecision,
    isDesktopViewport,
    unavailableUnitKeys
  ]);

  // Determine current sequence index cleanly from activeFeedKey (or fallback to activeVideoIndex)
  const safeFeedIndex = useMemo(() => {
    if (feedSequence.length === 0) return 0;
    if (activeFeedKey) {
      const idx = feedSequence.findIndex((item) => item.key === activeFeedKey);
      if (idx !== -1) return idx;
    }
    return resolveFeedIndexForOrganicIndex(feedSequence, activeVideoIndex);
  }, [feedSequence, activeFeedKey, activeVideoIndex]);

  const currentItem = feedSequence[safeFeedIndex] || null;

  // Sync external activeVideoIndex changes (e.g. ?video= deep-link, profile click, search click)
  useEffect(() => {
    if (displayedVideos.length === 0) return;
    if (activeVideoIndex !== lastSyncedOrganicRef.current) {
      lastSyncedOrganicRef.current = activeVideoIndex;
      const targetIdx = resolveFeedIndexForOrganicIndex(feedSequence, activeVideoIndex);
      const targetItem = feedSequence[targetIdx];
      if (targetItem) {
        setActiveFeedKey(targetItem.key);
      }
    } else if (!activeFeedKey && feedSequence.length > 0) {
      const initialIdx = resolveFeedIndexForOrganicIndex(feedSequence, activeVideoIndex);
      const initialItem = feedSequence[initialIdx];
      if (initialItem) {
        setActiveFeedKey(initialItem.key);
      }
    }
  }, [activeVideoIndex, displayedVideos.length, feedSequence, activeFeedKey]);

  const navigateToFeedIndex = useCallback(
    (targetIdx: number) => {
      if (feedSequence.length === 0) return;
      const clamped = Math.max(0, Math.min(targetIdx, feedSequence.length - 1));
      lastNavDirectionRef.current = clamped >= safeFeedIndex ? 'next' : 'prev';
      const nextItem = feedSequence[clamped];
      if (!nextItem) return;

      setActiveFeedKey(nextItem.key);
      const nearestOrganic = getNearestOrganicIndexForFeedItem(feedSequence, clamped);
      lastSyncedOrganicRef.current = nearestOrganic;
      if (nearestOrganic !== activeVideoIndex) {
        setActiveVideoIndex(nearestOrganic);
      }
    },
    [feedSequence, safeFeedIndex, activeVideoIndex, setActiveVideoIndex]
  );

  // Record visited ad slots ONLY when user actively reaches them (prevents unviewed background loads)
  useEffect(() => {
    if (!currentItem || currentItem.kind !== 'ad') return;
    setVisitedAdSlotKeys((prev) => {
      if (prev.has(currentItem.key)) return prev;
      const next = new Set(prev);
      next.add(currentItem.key);
      return next;
    });
    const assign = adAssignmentsByKey.get(currentItem.key);
    if (assign?.activeNetwork === 'adsterra' && assign.adsterraZone?.format === 'native') {
      setActiveNativeSlotKey(currentItem.key);
    }
  }, [currentItem, adAssignmentsByKey]);

  // Infinite scroll trigger when approaching end of loaded organic videos
  useEffect(() => {
    if (displayedVideos.length === 0 || !feedHasMore || loadingMoreVideos) return;
    const nearestOrganic = getNearestOrganicIndexForFeedItem(feedSequence, safeFeedIndex);
    if (displayedVideos.length - 1 - nearestOrganic <= 3) {
      void loadMoreVideos();
    }
  }, [
    displayedVideos.length,
    feedHasMore,
    loadingMoreVideos,
    feedSequence,
    safeFeedIndex,
    loadMoreVideos
  ]);

  const handleAdSlotUnavailable = useCallback(
    (slotKey: string, unitKey: string) => {
      setUnavailableSlotKeys((prev) => {
        if (prev.has(slotKey)) return prev;
        const next = new Set(prev);
        next.add(slotKey);
        return next;
      });
      // Only rotate unit key out if multiple Home Feed zones exist; never permanently wipe out a single-zone setup on one transient failure
      if (unitKey && networkConfig.adsterra.homeFeedZones.length > 1) {
        setUnavailableUnitKeys((prev) => {
          if (prev.has(unitKey)) return prev;
          const next = new Set(prev);
          next.add(unitKey);
          return next;
        });
      }

      if (currentItem?.kind === 'ad' && currentItem.key === slotKey) {
        const moveForward = lastNavDirectionRef.current !== 'prev';
        const fallbackIdx =
          moveForward && safeFeedIndex + 1 < feedSequence.length
            ? safeFeedIndex + 1
            : safeFeedIndex > 0
            ? safeFeedIndex - 1
            : safeFeedIndex + 1;
        const target = feedSequence[fallbackIdx];
        if (target && target.key !== slotKey) {
          setActiveFeedKey(target.key);
          const nearestOrganic = getNearestOrganicIndexForFeedItem(feedSequence, fallbackIdx);
          lastSyncedOrganicRef.current = nearestOrganic;
          if (nearestOrganic !== activeVideoIndex) {
            setActiveVideoIndex(nearestOrganic);
          }
        }
      }
    },
    [
      currentItem,
      safeFeedIndex,
      feedSequence,
      activeVideoIndex,
      setActiveVideoIndex,
      networkConfig.adsterra.homeFeedZones.length
    ]
  );

  // Wheel listener for desktop vertical video scrolling
  useEffect(() => {
    if (feedSequence.length === 0 || hasMissingRequestedVideo) return;

    const handleWheel = (e: WheelEvent) => {
      if (activeSound) return;

      // Let desktop users scroll inside tall ad cards before advancing slides
      const targetEl = e.target as HTMLElement | null;
      const adScrollEl = targetEl?.closest?.('[data-home-feed-ad-scroll="true"]') as HTMLElement | null;
      if (adScrollEl && adScrollEl.scrollHeight > adScrollEl.clientHeight + 2) {
        const atTop = adScrollEl.scrollTop <= 0;
        const atBottom = adScrollEl.scrollTop + adScrollEl.clientHeight >= adScrollEl.scrollHeight - 2;
        if ((e.deltaY > 0 && !atBottom) || (e.deltaY < 0 && !atTop)) {
          return;
        }
      }

      e.preventDefault();
      if (isScrollingRef.current) return;

      if (e.deltaY > 25) {
        if (safeFeedIndex < feedSequence.length - 1) {
          isScrollingRef.current = true;
          navigateToFeedIndex(safeFeedIndex + 1);
          setTimeout(() => {
            isScrollingRef.current = false;
          }, 350);
        }
      } else if (e.deltaY < -25) {
        if (safeFeedIndex > 0) {
          isScrollingRef.current = true;
          navigateToFeedIndex(safeFeedIndex - 1);
          setTimeout(() => {
            isScrollingRef.current = false;
          }, 350);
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
  }, [
    safeFeedIndex,
    feedSequence.length,
    navigateToFeedIndex,
    activeSound,
    hasMissingRequestedVideo
  ]);

  // Keyboard navigation (Vertical Arrow keys)
  useEffect(() => {
    if (feedSequence.length === 0 || hasMissingRequestedVideo) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (activeSound) return;

      if (e.key === 'ArrowDown') {
        if (safeFeedIndex < feedSequence.length - 1) {
          navigateToFeedIndex(safeFeedIndex + 1);
        }
      } else if (e.key === 'ArrowUp') {
        if (safeFeedIndex > 0) {
          navigateToFeedIndex(safeFeedIndex - 1);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    safeFeedIndex,
    feedSequence.length,
    navigateToFeedIndex,
    activeSound,
    hasMissingRequestedVideo
  ]);

  // Touch handlers for vertical feed swipe
  const handleTouchStart = (e: React.TouchEvent) => {
    if (feedSequence.length === 0 || hasMissingRequestedVideo) return;
    touchStartX.current = e.touches[0].clientX;
    touchStartY.current = e.touches[0].clientY;
    touchEndX.current = e.touches[0].clientX;
    touchEndY.current = e.touches[0].clientY;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (feedSequence.length === 0 || hasMissingRequestedVideo) return;
    touchEndX.current = e.touches[0].clientX;
    touchEndY.current = e.touches[0].clientY;
  };

  const handleTouchEnd = () => {
    if (feedSequence.length === 0 || hasMissingRequestedVideo) return;
    const distanceX = touchStartX.current - touchEndX.current;
    const distanceY = touchStartY.current - touchEndY.current;
    const absX = Math.abs(distanceX);
    const absY = Math.abs(distanceY);

    const minVerticalSwipeDistance = 40;

    if (absY > absX && absY > minVerticalSwipeDistance) {
      if (distanceY > 0) {
        if (safeFeedIndex < feedSequence.length - 1) {
          navigateToFeedIndex(safeFeedIndex + 1);
        }
      } else {
        if (safeFeedIndex > 0) {
          navigateToFeedIndex(safeFeedIndex - 1);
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
      {/* Full-Height 9:16 Short-Video Viewport */}
      <div className="w-full h-full mx-auto relative bg-black shadow-2xl overflow-hidden md:max-w-[480px] lg:max-w-[500px]">
        {/* Top Navigation Bar: CREATOR X + LIVE */}
        <HomeTopBar variant="dark" />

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
        ) : displayedVideos.length === 0 ? (
          <div className="h-full w-full bg-neutral-950 text-white flex flex-col items-center justify-center text-center px-6 pb-16 space-y-3.5">
            <div className="w-12 h-12 rounded-full bg-neutral-900 border border-neutral-800 flex items-center justify-center text-neutral-300">
              <Film className="w-5 h-5" aria-hidden="true" />
            </div>

            <h1 className="text-sm font-semibold text-white">
              No short videos available yet
            </h1>
            <p className="text-xs text-neutral-400 leading-relaxed max-w-[28ch]">
              Published public creator videos appear directly in this feed.
            </p>
            <button
              type="button"
              onClick={() => refreshFeed()}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-full bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-white text-xs font-medium transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Refresh</span>
            </button>
          </div>
        ) : (
          /* VERTICAL FEED VIEWPORT: ORGANIC VIDEOS + NATIVE IN-FEED ADS AFTER EVERY 6 VIDEOS */
          <div className="w-full h-full relative">
            {currentItem?.kind === 'organic' && (
              <VideoItem
                key={currentItem.video.id}
                video={currentItem.video}
                isActive={!activeSound}
              />
            )}

            {feedSequence.map((item, idx) => {
              const isCurrentSlot = currentItem?.key === item.key;
              if (item.kind !== 'ad' || (!isCurrentSlot && !visitedAdSlotKeys.has(item.key))) {
                return null;
              }
              const assign = adAssignmentsByKey.get(item.key);
              if (!assign || !assign.activeNetwork) return null;

              const currentAssign =
                currentItem?.kind === 'ad' ? adAssignmentsByKey.get(currentItem.key) : null;
              const currentIsNative =
                currentItem?.kind === 'ad' &&
                currentAssign?.activeNetwork === 'adsterra' &&
                currentAssign.adsterraZone?.format === 'native';
              const effectiveNativeSlotKey = currentIsNative
                ? currentItem.key
                : activeNativeSlotKey;

              const isNativeZone =
                assign.activeNetwork === 'adsterra' && assign.adsterraZone?.format === 'native';
              if (isNativeZone && effectiveNativeSlotKey && effectiveNativeSlotKey !== item.key) {
                return null;
              }

              return (
                <HomeFeedAdCard
                  key={item.key}
                  slotKey={item.key}
                  slotNumber={item.slotNumber}
                  afterOrganicCount={item.afterOrganicCount}
                  isActive={currentItem?.key === item.key && !activeSound}
                  assignment={assign}
                  adsenseDecision={adsenseDecision}
                  partnerDecision={partnerDecision}
                  adsterraEnabled={networkConfig.adsterra.enabled}
                  hasPrevious={idx > 0}
                  hasNext={idx < feedSequence.length - 1}
                  onPrevious={() => idx > 0 && navigateToFeedIndex(idx - 1)}
                  onNext={() => idx < feedSequence.length - 1 && navigateToFeedIndex(idx + 1)}
                  onUnavailable={handleAdSlotUnavailable}
                  onOpenCookieSettings={() => openCookieSettings()}
                />
              );
            })}
          </div>
        )}
      </div>

      {/* Desktop Navigation Floating Arrows */}
      {feedSequence.length > 1 && !hasMissingRequestedVideo && (
        <div className="hidden md:flex flex-col gap-3 absolute right-6 lg:right-10 top-1/2 -translate-y-1/2 z-30">
          <button
            onClick={() => safeFeedIndex > 0 && navigateToFeedIndex(safeFeedIndex - 1)}
            disabled={safeFeedIndex === 0}
            className="p-3 rounded-full bg-neutral-900/90 text-white hover:bg-neutral-800 disabled:opacity-20 disabled:cursor-not-allowed transition-all cursor-pointer shadow-2xl backdrop-blur-md border border-neutral-800"
            aria-label="Previous item"
            title="Previous"
          >
            <ChevronUp className="w-5 h-5" />
          </button>
          <span className="text-xs font-medium tabular-nums text-center text-neutral-200 select-none">
            {currentItem?.kind === 'ad'
              ? 'Ad'
              : `${currentItem?.organicNumber ?? 1} / ${displayedVideos.length}`}
          </span>
          <button
            onClick={() =>
              safeFeedIndex < feedSequence.length - 1 && navigateToFeedIndex(safeFeedIndex + 1)
            }
            disabled={safeFeedIndex === feedSequence.length - 1}
            className="p-3 rounded-full bg-neutral-900/90 text-white hover:bg-neutral-800 disabled:opacity-20 disabled:cursor-not-allowed transition-all cursor-pointer shadow-2xl backdrop-blur-md border border-neutral-800"
            aria-label="Next item"
            title="Next"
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
