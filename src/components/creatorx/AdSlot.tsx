import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useCreatorX } from '../../services/creatorxState';
import { CREATOR_GUIDES } from '../../data/guidesData';
import { countWords, evaluateAdEligibility } from '../../services/adEligibility';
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
 *   consent, moderation standing, AND real network zone credentials are all valid.
 * - Never renders two ad networks into the same slot simultaneously.
 * - Clear "Advertisement" labeling and generous separation from interactive content.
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

  const [consentRevision, setConsentRevision] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onConsentUpdate = () => setConsentRevision((n) => n + 1);
    window.addEventListener(CONSENT_UPDATED_EVENT, onConsentUpdate);
    return () => window.removeEventListener(CONSENT_UPDATED_EVENT, onConsentUpdate);
  }, []);

  const { assignment, decision, config } = useMemo(() => {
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

    const evalDecision = evaluateAdEligibility({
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
      hasGenuinePublisherContent: currentTab === 'about' ? true : undefined,
      reportedContentIds: reportedIds,
      consentState: getCurrentConsentState(Boolean(privacySettings.personalizedAds))
    });

    const netConfig = resolveAdNetworkConfig();
    const slotAssignment = resolvePlacementAssignment(placement, netConfig, evalDecision);

    return {
      assignment: slotAssignment,
      decision: evalDecision,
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
    consentRevision
  ]);

  useEffect(() => {
    const el = containerRef.current;
    if (
      assignment.activeNetwork === 'adsterra' &&
      assignment.adsterraZone &&
      decision.eligible &&
      el
    ) {
      void mountAdsterraPlacement({
        containerEl: el,
        placement,
        zone: assignment.adsterraZone,
        decision,
        enabled: config.adsterra.enabled
      });
      return () => {
        clearAdsterraContainer(el);
      };
    }

    if (el) {
      clearAdsterraContainer(el);
    }

    if (
      assignment.activeNetwork === 'adsense' &&
      assignment.adsenseSlot &&
      decision.eligible &&
      typeof window !== 'undefined'
    ) {
      try {
        window.adsbygoogle = window.adsbygoogle || [];
        window.adsbygoogle.push({});
      } catch {
        // AdSense push blocked or deferred safely
      }
    }
  }, [assignment, decision, config.adsterra.enabled, placement]);

  if (!decision.eligible || !assignment.activeNetwork) {
    return null;
  }

  return (
    <aside
      aria-label="Advertisement"
      data-ad-network={assignment.activeNetwork}
      data-ad-placement={placement}
      className={`my-6 py-4 border-y border-neutral-200/80 bg-neutral-50/50 rounded-xl px-3 text-center select-none ${className}`}
    >
      <p className="text-[10px] font-medium uppercase tracking-wider text-neutral-500 mb-2">
        Advertisement
      </p>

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
          className="min-h-[90px] w-full flex items-center justify-center overflow-hidden"
        />
      )}
    </aside>
  );
};
