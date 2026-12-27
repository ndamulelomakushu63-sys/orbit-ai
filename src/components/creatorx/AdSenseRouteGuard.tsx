import React, { useEffect, useState } from 'react';
import { useCreatorX } from '../../services/creatorxState';
import { CREATOR_GUIDES } from '../../data/guidesData';
import { countWords } from '../../services/adEligibility';
import {
  CONSENT_UPDATED_EVENT,
  applyAdSenseRoutePolicy,
  getCurrentConsentState
} from '../../services/adSenseManager';

/**
 * Headless SPA route & content guard for Google AdSense.
 *
 * Recalculates route eligibility, genuine publisher content sufficiency, and
 * Consent Mode v2 / CMP state on every navigation, data update, or consent change.
 * Never renders visible UI or manipulates crawler visibility.
 */
export const AdSenseRouteGuard: React.FC = () => {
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

  const [consentRevision, setConsentRevision] = useState(0);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePolicyRefresh = () => setConsentRevision((n) => n + 1);
    window.addEventListener(CONSENT_UPDATED_EVENT, handlePolicyRefresh);
    window.addEventListener('creatorx:route-synced', handlePolicyRefresh);
    window.addEventListener('popstate', handlePolicyRefresh);
    return () => {
      window.removeEventListener(CONSENT_UPDATED_EVENT, handlePolicyRefresh);
      window.removeEventListener('creatorx:route-synced', handlePolicyRefresh);
      window.removeEventListener('popstate', handlePolicyRefresh);
    };
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      const { resolveAdNetworkConfig, shouldLoadAdSenseForPage } = await import(
        '../../services/adNetworkConfig'
      );
      if (!active) return;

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

      let reportedContentIds: string[] = [];
      try {
        const raw = typeof window !== 'undefined' ? window.localStorage.getItem('creatorx_reports') : null;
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

      const communityItemsCount = videos.length + sounds.length;
      const consentState = getCurrentConsentState(Boolean(privacySettings.personalizedAds));
      const networkConfig = resolveAdNetworkConfig();
      const adsenseActive = shouldLoadAdSenseForPage(networkConfig);

      if (!adsenseActive) {
        if (typeof window !== 'undefined' && typeof document !== 'undefined') {
          window.adsbygoogle = window.adsbygoogle || [];
          window.adsbygoogle.pauseAdRequests = 1;
          document.documentElement.dataset.adsenseEligible = 'false';
          document.documentElement.dataset.adsenseReason = 'disabled_by_ad_network_config';
        }
        return;
      }

      applyAdSenseRoutePolicy(
        {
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
          communityItemsCount,
          activeCompetitionsCount,
          selectedCompetitionStatus: matchedComp?.status || null,
          selectedCompetitionHasEntries,
          guidesCount: CREATOR_GUIDES.length,
          selectedGuide: guideSummary,
          hasGenuinePublisherContent: currentTab === 'about' ? true : undefined,
          consentState
        },
        { clientId: networkConfig.adsense.clientId }
      );
    })();
    return () => {
      active = false;
    };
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
    consentRevision
  ]);

  return null;
};
