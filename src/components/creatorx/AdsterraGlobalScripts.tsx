import React, { useEffect, useState } from 'react';
import { useCreatorX } from '../../services/creatorxState';
import { CREATOR_GUIDES } from '../../data/guidesData';
import {
  countWords,
  evaluateAdEligibility,
  evaluatePartnerAdEligibility
} from '../../services/adEligibility';
import {
  CONSENT_UPDATED_EVENT,
  getCurrentConsentState
} from '../../services/adSenseManager';
import { resolveAdNetworkConfig } from '../../services/adNetworkConfig';
import { ensureAdsterraGlobalFormats } from '../../services/adsterraManager';

/**
 * Headless single-load controller for Adsterra Popunder and Social Bar scripts.
 *
 * - Reads existing eligibility and consent decisions read-only (never alters
 *   Google AdSense route guards, consent management, or existing banner slots).
 * - Guarantees each exact script is injected into document.head at most once
 *   across React StrictMode, re-renders, SPA route changes, and HMR.
 * - Renders no visible UI.
 */
export const AdsterraGlobalScripts: React.FC = () => {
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
    activeVideoIndex,
    competitions,
    competitionEntries,
    sounds,
    privacySettings
  } = useCreatorX();

  const [policyRevision, setPolicyRevision] = useState(0);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const refresh = () => setPolicyRevision((n) => n + 1);
    window.addEventListener(CONSENT_UPDATED_EVENT, refresh);
    window.addEventListener('creatorx:route-synced', refresh);
    window.addEventListener('popstate', refresh);
    return () => {
      window.removeEventListener(CONSENT_UPDATED_EVENT, refresh);
      window.removeEventListener('creatorx:route-synced', refresh);
      window.removeEventListener('popstate', refresh);
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const pathname = window.location.pathname || '/';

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

    let reportedContentIds: string[] = [];
    try {
      const raw = window.localStorage.getItem('creatorx_reports');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          reportedContentIds = parsed
            .map((r: any) => (typeof r?.targetId === 'string' ? r.targetId : ''))
            .filter(Boolean);
        }
      }
    } catch {
      reportedContentIds = [];
    }

    const activeVideoId =
      currentTab === 'home' && videos[activeVideoIndex] ? videos[activeVideoIndex].id : null;

    const evalInput = {
      pathname,
      currentTab,
      isAuthModalOpen: authModalOpen,
      isAppInitializing,
      isContentLoading: feedLoading,
      contentError: feedError,
      isPrivateProfile: currentTab === 'profile' && !viewingCreatorId,
      publicVideosCount: videos.length,
      activeVideoId,
      reportedContentIds,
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
      consentState: getCurrentConsentState(Boolean(privacySettings.personalizedAds))
    };

    const baseDecision = evaluateAdEligibility(evalInput);
    const partnerDecision = evaluatePartnerAdEligibility(evalInput, baseDecision);
    const networkConfig = resolveAdNetworkConfig();

    ensureAdsterraGlobalFormats(partnerDecision, networkConfig.adsterra.enabled);
  }, [
    currentTab,
    selectedGuideSlug,
    selectedCompetitionId,
    viewingCreatorId,
    authModalOpen,
    isAppInitializing,
    feedLoading,
    feedError,
    videos.length,
    activeVideoIndex,
    competitions,
    competitionEntries,
    sounds.length,
    privacySettings.personalizedAds,
    policyRevision
  ]);

  return null;
};
