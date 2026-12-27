import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useCreatorX } from '../../services/creatorxState';
import { CREATOR_GUIDES } from '../../data/guidesData';
import {
  AdEligibilityInput,
  countWords,
  evaluateAdEligibility,
  evaluatePartnerAdEligibility
} from '../../services/adEligibility';
import { CONSENT_UPDATED_EVENT, getCurrentConsentState } from '../../services/adSenseManager';
import {
  AdPlacementId,
  resolveAdNetworkConfig,
  resolvePlacementAssignment
} from '../../services/adNetworkConfig';
import { clearAdsterraContainer, mountAdsterraPlacement } from '../../services/adsterraManager';

interface AdSlotProps {
  placement: AdPlacementId;
  className?: string;
}

/**
 * Policy-conscious, restrained placement container shared by the modular ad system.
 *
 * Strictly guarantees:
 * - Renders null (zero empty boxes, zero placeholder ads) unless route, content,
 *   explicit consent, moderation standing, AND real network zone credentials are valid.
 * - Evaluates Google AdSense (strict CMP rules) and Adsterra (explicit opt-in consent)
 *   independently so one network's restriction never blocks the other.
 * - Never renders two ad networks into the same slot simultaneously.
 * - Collapses unfilled/blocked slots cleanly to 0px height until real creative DOM renders.
 */
export const AdSlot: React.FC<AdSlotProps> = ({ placement, className = '' }) => {
  const {
    currentTab,
    selectedGuideSlug,
    selectedCompetitionId,
    viewingCreatorId,
    authModalOpen,
    isAppInitializing,
    feedLoading,
    feedError,
    videos,
    competitions,
    competitionEntries,
    sounds,
    privacySettings
  } = useCreatorX();

  const [revision, setRevision] = useState(0);
  const [hasLiveCreative, setHasLiveCreative] = useState(false);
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
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onStateRevision = () => setRevision((n) => n + 1);
    window.addEventListener(CONSENT_UPDATED_EVENT, onStateRevision);
    window.addEventListener('creatorx:route-synced', onStateRevision);
    window.addEventListener('popstate', onStateRevision);

    let mql: MediaQueryList | null = null;
    const handleMediaChange = () => {
      try {
        setIsDesktopViewport(mql ? mql.matches : window.innerWidth >= 820);
      } catch {
        // Ignore viewport read error
      }
    };

    if (typeof window.matchMedia === 'function') {
      mql = window.matchMedia('(min-width: 820px)');
      setIsDesktopViewport(mql.matches);
      if (typeof mql.addEventListener === 'function') {
        mql.addEventListener('change', handleMediaChange);
      }
    }

    return () => {
      window.removeEventListener(CONSENT_UPDATED_EVENT, onStateRevision);
      window.removeEventListener('creatorx:route-synced', onStateRevision);
      window.removeEventListener('popstate', onStateRevision);
      if (mql && typeof mql.removeEventListener === 'function') {
        mql.removeEventListener('change', handleMediaChange);
      }
    };
  }, []);

  const { assignment, adsenseDecision, partnerDecision, config } = useMemo(() => {
    const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
    const matchedGuide = selectedGuideSlug
      ? CREATOR_GUIDES.find((g) => g.slug === selectedGuideSlug) || null
      : null;

    const guideSummary = matchedGuide
      ? {
          slug: matchedGuide.slug,
          sectionsCount: matchedGuide.sections.length,
          wordCount: countWords(
            [
              matchedGuide.title,
              matchedGuide.subtitle,
              matchedGuide.summary,
              ...matchedGuide.sections.flatMap((s) => [s.heading, ...s.paragraphs, ...(s.listItems || [])]),
              ...matchedGuide.keyTakeaways
            ].join(' ')
          )
        }
      : null;

    const matchedComp = selectedCompetitionId
      ? competitions.find((c) => c.id === selectedCompetitionId || c.slug === selectedCompetitionId) || null
      : null;

    const activeCompetitionsCount = competitions.filter(
      (c) => c.status === 'live' || c.status === 'completed'
    ).length;

    const selectedCompetitionHasEntries = matchedComp
      ? competitionEntries.some((entry) => entry.competitionId === matchedComp.id)
      : false;

    let reportedIds: string[] = [];
    try {
      const rawReports = typeof window !== 'undefined' ? window.localStorage.getItem('creatorx_reports') : null;
      if (rawReports) {
        const parsed = JSON.parse(rawReports);
        if (Array.isArray(parsed)) {
          reportedIds = parsed
            .map((r: any) => (typeof r?.targetId === 'string' ? r.targetId : ''))
            .filter(Boolean);
        }
      }
    } catch {
      reportedIds = [];
    }

    const evalInput: AdEligibilityInput = {
      pathname,
      currentTab,
      isAuthModalOpen: authModalOpen,
      isAppInitializing,
      isContentLoading: feedLoading,
      contentError: feedError,
      isPrivateProfile: currentTab === 'profile' && !viewingCreatorId,
      publicVideosCount: videos.length,
      communityItemsCount: videos.length + sounds.length,
      activeCompetitionsCount,
      selectedCompetitionStatus: matchedComp?.status || null,
      selectedCompetitionHasEntries,
      guidesCount: CREATOR_GUIDES.length,
      selectedGuide: guideSummary,
      hasGenuinePublisherContent:
        currentTab === 'about' || currentTab === 'community' || currentTab === 'discover'
          ? true
          : undefined,
      reportedContentIds: reportedIds,
      consentState: getCurrentConsentState(Boolean(privacySettings.personalizedAds))
    };

    const strictAdsenseDecision = evaluateAdEligibility(evalInput);
    const independentPartnerDecision = evaluatePartnerAdEligibility(evalInput, strictAdsenseDecision);

    const netConfig = resolveAdNetworkConfig();
    const slotAssignment = resolvePlacementAssignment(
      placement,
      netConfig,
      strictAdsenseDecision,
      { isDesktopViewport },
      independentPartnerDecision
    );

    return {
      assignment: slotAssignment,
      adsenseDecision: strictAdsenseDecision,
      partnerDecision: independentPartnerDecision,
      config: netConfig
    };
  }, [
    placement,
    currentTab,
    selectedGuideSlug,
    selectedCompetitionId,
    viewingCreatorId,
    authModalOpen,
    isAppInitializing,
    feedLoading,
    feedError,
    videos.length,
    competitions,
    competitionEntries,
    sounds.length,
    privacySettings.personalizedAds,
    revision,
    isDesktopViewport
  ]);

  const isSlotEligible =
    assignment.activeNetwork === 'adsense'
      ? adsenseDecision.eligible
      : partnerDecision.eligible;

  const adSignature =
    isSlotEligible && assignment.activeNetwork
      ? [
          assignment.activeNetwork,
          placement,
          placement === 'guides_article_inline' ? selectedGuideSlug || 'hub' : '',
          assignment.adsenseSlot?.slotId || '',
          assignment.adsterraZone?.scriptUrl || '',
          assignment.adsterraZone?.atOptionsKey || '',
          assignment.adsterraZone?.containerId || '',
          String(config.adsterra.enabled)
        ].join('|')
      : '';

  const latestContextRef = useRef({
    assignment,
    activeDecision: assignment.activeNetwork === 'adsense' ? adsenseDecision : partnerDecision,
    enabled: config.adsterra.enabled,
    placement
  });
  latestContextRef.current = {
    assignment,
    activeDecision: assignment.activeNetwork === 'adsense' ? adsenseDecision : partnerDecision,
    enabled: config.adsterra.enabled,
    placement
  };

  useEffect(() => {
    const el = containerRef.current;
    setHasLiveCreative(false);

    if (!adSignature) {
      if (el) clearAdsterraContainer(el);
      return;
    }

    const {
      assignment: currentAssignment,
      activeDecision: currentDecision,
      enabled: adsterraEnabled,
      placement: currentPlacement
    } = latestContextRef.current;

    if (
      currentAssignment.activeNetwork === 'adsterra' &&
      currentAssignment.adsterraZone &&
      currentDecision.eligible &&
      el
    ) {
      const checkPopulated = () => {
        const targetNode =
          (currentAssignment.adsterraZone?.containerId
            ? el.querySelector(`#${currentAssignment.adsterraZone.containerId}`)
            : null) || el;

        // For iframe-based banners, creative state is reported by the inner iframe observer.
        if (currentAssignment.adsterraZone?.format === 'iframe') {
          return;
        }

        const nonScriptChildren = Array.from(targetNode.children).filter(
          (node) => node.tagName.toLowerCase() !== 'script'
        );
        const rect = targetNode.getBoundingClientRect();
        const hasVisibleContent =
          nonScriptChildren.length > 0 &&
          (rect.height > 12 ||
            nonScriptChildren.some((node) => {
              const tag = node.tagName.toLowerCase();
              return tag === 'iframe' || tag === 'img' || (node.textContent || '').trim().length > 0;
            }));
        setHasLiveCreative(hasVisibleContent);
      };

      const observer =
        typeof MutationObserver !== 'undefined' ? new MutationObserver(checkPopulated) : null;
      observer?.observe(el, { childList: true, subtree: true, attributes: true });

      void mountAdsterraPlacement({
        containerEl: el,
        placement: currentPlacement,
        zone: currentAssignment.adsterraZone,
        decision: currentDecision,
        enabled: adsterraEnabled,
        onCreativeState: (rendered) => setHasLiveCreative(rendered)
      }).then(() => {
        checkPopulated();
      });

      return () => {
        observer?.disconnect();
        clearAdsterraContainer(el);
      };
    }

    if (el) {
      clearAdsterraContainer(el);
    }

    if (
      currentAssignment.activeNetwork === 'adsense' &&
      currentAssignment.adsenseSlot &&
      currentDecision.eligible &&
      typeof window !== 'undefined'
    ) {
      try {
        window.adsbygoogle = window.adsbygoogle || [];
        window.adsbygoogle.push({});
        setHasLiveCreative(true);
      } catch {
        // AdSense push blocked or deferred safely
      }
    }
  }, [adSignature]);

  if (!isSlotEligible || !assignment.activeNetwork) {
    return null;
  }

  const showChrome = assignment.activeNetwork === 'adsense' || hasLiveCreative;
  const activeKey = assignment.adsterraZone?.atOptionsKey;

  return (
    <aside
      aria-label="Advertisement"
      data-ad-network={assignment.activeNetwork}
      data-ad-placement={placement}
      {...(activeKey ? { 'data-ad-key': activeKey } : {})}
      className={
        showChrome
          ? `my-6 py-4 border-y border-neutral-200/80 bg-neutral-50/50 rounded-xl px-2 sm:px-3 text-center select-none overflow-hidden ${className}`
          : 'w-full h-0 m-0 p-0 border-0 bg-transparent opacity-0 pointer-events-none overflow-hidden'
      }
    >
      {showChrome && (
        <p className="text-[10px] font-medium uppercase tracking-wider text-neutral-500 mb-2">
          Advertisement
        </p>
      )}

      {assignment.activeNetwork === 'adsense' && assignment.adsenseSlot && (
        <ins
          className="adsbygoogle block mx-auto"
          style={{ display: 'block' }}
          data-ad-client={assignment.adsenseSlot.clientId}
          data-ad-slot={assignment.adsenseSlot.slotId}
          data-ad-format="auto"
          data-full-width-responsive="true"
        />
      )}

      {assignment.activeNetwork === 'adsterra' && assignment.adsterraZone && (
        <div
          ref={containerRef}
          className={`w-full max-w-full overflow-x-auto flex flex-col items-center justify-center ${
            hasLiveCreative ? 'min-h-[50px]' : 'min-h-0'
          }`}
        />
      )}
    </aside>
  );
};
