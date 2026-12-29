/**
 * Centralized Google AdSense Route & Content Eligibility Service.
 *
 * Fail-closed design: if eligibility, content sufficiency, or consent cannot be
 * conclusively established, advertising remains disabled.
 *
 * IMPORTANT: Ordinary AdSense display advertisements must NEVER be used as
 * incentivized rewards or placed on private, authentication, creation, admin,
 * transactional, utility/policy, search, loading, empty, error, or 404 screens.
 */

export type AdConsentDecision = 'unset' | 'essential' | 'granted';

export interface AdConsentState {
  decision: AdConsentDecision;
  personalizedAds: boolean;
  /** True when visitor appears to be in EEA, UK, Switzerland, or region cannot be safely determined. */
  cmpRequiredRegion: boolean;
  /** True only when a Google-certified CMP (e.g., TCF v2.2 __tcfapi) confirms valid consent. */
  hasCertifiedCmpConsent: boolean;
}

export interface AdGuideSummary {
  slug: string;
  sectionsCount: number;
  wordCount: number;
}

export interface AdEligibilityInput {
  pathname: string;
  currentTab?: string | null;
  isAuthModalOpen?: boolean;
  isAppInitializing?: boolean;
  isContentLoading?: boolean;
  contentError?: string | null;
  httpStatus?: number;
  isPrivateProfile?: boolean;
  publicVideosCount?: number;
  communityItemsCount?: number;
  activeCompetitionsCount?: number;
  selectedCompetitionStatus?: string | null;
  selectedCompetitionHasEntries?: boolean;
  guidesCount?: number;
  selectedGuide?: AdGuideSummary | null;
  hasGenuinePublisherContent?: boolean;
  /** True if current view or media item is flagged as prohibited/moderated or reported. */
  hasProhibitedOrReportedContent?: boolean;
  /** Optional ID of the active video/content being evaluated. */
  activeVideoId?: string | null;
  /** List of locally or moderated reported content IDs excluded from monetization. */
  reportedContentIds?: string[];
  consentState?: AdConsentState | null;
}

export type AdRouteCategory = 'editorial' | 'discovery' | 'restricted' | 'utility' | 'error' | 'unknown';

export interface AdEligibilityDecision {
  eligible: boolean;
  contentEligible: boolean;
  consentEligible: boolean;
  allowAdScriptLoad: boolean;
  allowPersonalizedAds: boolean;
  routeCategory: AdRouteCategory;
  reason: string;
}

export const STRICT_BLOCKED_TABS = new Set<string>([
  'login',
  'signin',
  'signup',
  'register',
  'forgot_password',
  'reset_password',
  'auth',
  'inbox',
  'messages',
  'notifications',
  'create',
  'upload',
  'camera',
  'profile',
  'settings',
  'wallet',
  'earnings',
  'monetization',
  'rewards',
  'payouts',
  'admin',
  'mobile_admin',
  'mobile',
  'campaigns',
  'search',
  'error',
  'not_found'
]);

/** Utility, support, and legal pages kept ad-free to avoid ads on navigation/policy screens. */
export const UTILITY_POLICY_PATHS = new Set<string>([
  '/contact',
  '/privacy',
  '/terms',
  '/guidelines',
  '/copyright',
  '/reporting',
  '/cookies'
]);

export const UTILITY_POLICY_TABS = new Set<string>([
  'contact',
  'privacy',
  'terms',
  'guidelines',
  'copyright',
  'reporting',
  'cookies'
]);

export const STRICT_BLOCKED_PATH_PREFIXES: string[] = [
  '/login',
  '/signin',
  '/signup',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/auth',
  '/inbox',
  '/messages',
  '/chats',
  '/direct',
  '/dm',
  '/notifications',
  '/activity',
  '/create',
  '/upload',
  '/camera',
  '/edit',
  '/studio',
  '/creator-studio',
  '/profile',
  '/me',
  '/settings',
  '/account',
  '/privacy-settings',
  '/wallet',
  '/earnings',
  '/monetization',
  '/rewards',
  '/payouts',
  '/analytics',
  '/dashboard',
  '/admin',
  '/mobile',
  '/creator-x-mobile',
  '/checkout',
  '/payment',
  '/payment-success',
  '/payment-failed',
  '/campaigns',
  '/brand-campaigns',
  '/search',
  '/explore',
  '/error',
  '/404',
  '/api',
  // Dynamic user/video shells default to blocked unless dedicated verified publisher rendering is added
  '/@',
  '/u/',
  '/user/',
  '/creator/',
  '/creators/',
  '/video/',
  '/watch/',
  '/v/',
  '/post/'
];

export const MIN_GUIDE_WORDS = 150;

function blockedDecision(
  reason: string,
  routeCategory: AdRouteCategory,
  contentEligible = false,
  consentEligible = false
): AdEligibilityDecision {
  return {
    eligible: false,
    contentEligible,
    consentEligible,
    allowAdScriptLoad: false,
    allowPersonalizedAds: false,
    routeCategory,
    reason
  };
}

export function normalizeEligibilityPath(rawPath: string): string {
  const withoutQuery = String(rawPath || '/').split('?')[0].split('#')[0].trim();
  if (!withoutQuery) return '/';
  const withLeadingSlash = withoutQuery.startsWith('/') ? withoutQuery : `/${withoutQuery}`;
  const lower = withLeadingSlash.toLowerCase();
  if (lower.length > 1 && lower.endsWith('/')) {
    return lower.replace(/\/+$/, '') || '/';
  }
  return lower;
}

export function isStrictlyBlockedPath(pathname: string): boolean {
  const normalized = normalizeEligibilityPath(pathname);
  return STRICT_BLOCKED_PATH_PREFIXES.some(
    (prefix) =>
      normalized === prefix ||
      (prefix.endsWith('/') ? normalized.startsWith(prefix) : normalized.startsWith(`${prefix}/`)) ||
      (prefix === '/@' && normalized.startsWith('/@'))
  );
}

export function countWords(text: string): number {
  const trimmed = String(text || '').trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

export function evaluateConsentEligibility(consentState?: AdConsentState | null): {
  consentEligible: boolean;
  allowPersonalizedAds: boolean;
  reason: string;
} {
  if (!consentState || typeof consentState !== 'object') {
    return { consentEligible: false, allowPersonalizedAds: false, reason: 'blocked_consent_unavailable' };
  }

  // Google-certified CMP enforcement for EEA, UK, Switzerland (or unknown region):
  // A custom banner does NOT satisfy Google's certified CMP requirement.
  if (consentState.cmpRequiredRegion && !consentState.hasCertifiedCmpConsent) {
    return { consentEligible: false, allowPersonalizedAds: false, reason: 'blocked_cmp_required' };
  }

  if (consentState.decision === 'unset') {
    return { consentEligible: false, allowPersonalizedAds: false, reason: 'blocked_consent_unset' };
  }

  if (consentState.decision !== 'granted') {
    return { consentEligible: false, allowPersonalizedAds: false, reason: 'blocked_consent_denied' };
  }

  return {
    consentEligible: true,
    allowPersonalizedAds: Boolean(consentState.personalizedAds),
    reason: 'consent_granted'
  };
}

/**
 * Evaluate whether Google AdSense script loading and display ads are permitted
 * on the current route & content state. Always fails closed on uncertainty or error.
 */
export function evaluateAdEligibility(input: AdEligibilityInput): AdEligibilityDecision {
  try {
    if (!input || typeof input !== 'object') {
      return blockedDecision('blocked_invalid_input', 'unknown');
    }

    // 1. Hard error / loading / overlay gates
    if (typeof input.httpStatus === 'number' && input.httpStatus >= 400) {
      return blockedDecision('blocked_http_error', 'error');
    }
    if (input.isAppInitializing) {
      return blockedDecision('blocked_app_initializing', 'restricted');
    }
    if (input.isAuthModalOpen) {
      return blockedDecision('blocked_auth_modal_open', 'restricted');
    }
    if (input.isContentLoading) {
      return blockedDecision('blocked_content_loading', 'restricted');
    }
    if (input.contentError && String(input.contentError).trim().length > 0) {
      return blockedDecision('blocked_content_error', 'error');
    }
    if (input.isPrivateProfile) {
      return blockedDecision('blocked_private_profile', 'restricted');
    }
    if (
      input.hasProhibitedOrReportedContent === true ||
      (input.activeVideoId &&
        Array.isArray(input.reportedContentIds) &&
        input.reportedContentIds.includes(input.activeVideoId))
    ) {
      return blockedDecision('blocked_prohibited_or_reported_content', 'restricted');
    }

    const tab = String(input.currentTab || '').toLowerCase().trim();
    const pathname = normalizeEligibilityPath(input.pathname || '/');

    // 2. Hard route & tab exclusions
    if (tab && STRICT_BLOCKED_TABS.has(tab)) {
      const cat: AdRouteCategory = tab === 'not_found' || tab === 'error' ? 'error' : 'restricted';
      return blockedDecision(`blocked_tab_${tab}`, cat);
    }

    if (isStrictlyBlockedPath(pathname)) {
      const isErr = pathname === '/404' || pathname.startsWith('/error');
      return blockedDecision(`blocked_path_${pathname}`, isErr ? 'error' : 'restricted');
    }

    // 3. Utility, support, and policy pages (kept ad-free)
    if ((tab && UTILITY_POLICY_TABS.has(tab)) || UTILITY_POLICY_PATHS.has(pathname)) {
      return blockedDecision('blocked_utility_or_policy_page', 'utility');
    }

    // 4. Content-based eligibility verification on approved public routes
    let contentEligible = false;
    let routeCategory: AdRouteCategory = 'unknown';
    let contentReason = 'blocked_unknown_route';

    if (
      tab === 'home' ||
      (!tab &&
        (pathname === '/' ||
          pathname === '/home' ||
          pathname === '/feed' ||
          pathname === '/for-you' ||
          pathname === '/foryou' ||
          pathname === '/following' ||
          pathname === '/live'))
    ) {
      routeCategory = 'discovery';
      const videoCount = typeof input.publicVideosCount === 'number' ? input.publicVideosCount : 0;
      if (videoCount > 0 || input.hasGenuinePublisherContent === true) {
        contentEligible = true;
        contentReason = 'eligible_home_feed';
      } else {
        return blockedDecision('blocked_empty_feed', routeCategory);
      }
    } else if (
      (tab === 'guides' && !input.selectedGuide && (!pathname.startsWith('/guides/') || tab === 'guides')) ||
      (!tab && pathname === '/guides')
    ) {
      if (tab === 'guides' && input.selectedGuide) {
        const guide = input.selectedGuide;
        if (!guide || guide.sectionsCount < 1 || guide.wordCount < MIN_GUIDE_WORDS) {
          return blockedDecision('blocked_insufficient_guide_content', 'editorial');
        }
        routeCategory = 'editorial';
        contentEligible = true;
        contentReason = 'eligible_guide_article';
      } else {
        routeCategory = 'editorial';
        const count = typeof input.guidesCount === 'number' ? input.guidesCount : 0;
        if (count > 0) {
          contentEligible = true;
          contentReason = 'eligible_guides_hub';
        } else {
          return blockedDecision('blocked_empty_guides', routeCategory);
        }
      }
    } else if ((tab === 'guides' && input.selectedGuide) || (!tab && pathname.startsWith('/guides/'))) {
      routeCategory = 'editorial';
      const guide = input.selectedGuide;
      if (!guide || guide.sectionsCount < 1 || guide.wordCount < MIN_GUIDE_WORDS) {
        return blockedDecision('blocked_insufficient_guide_content', routeCategory);
      }
      contentEligible = true;
      contentReason = 'eligible_guide_article';
    } else if (tab === 'about' || (!tab && pathname === '/about')) {
      routeCategory = 'editorial';
      if (input.hasGenuinePublisherContent === false) {
        return blockedDecision('blocked_empty_about', routeCategory);
      }
      contentEligible = true;
      contentReason = 'eligible_about_editorial';
    } else if (
      tab === 'community' ||
      tab === 'discover' ||
      (!tab && (pathname === '/community' || pathname === '/discover'))
    ) {
      routeCategory = 'discovery';
      const items = typeof input.communityItemsCount === 'number' ? input.communityItemsCount : 0;
      if (items > 0) {
        contentEligible = true;
        contentReason = 'eligible_community_discovery';
      } else {
        return blockedDecision('blocked_empty_community', routeCategory);
      }
    } else if (
      ((tab === 'arena' && !input.selectedCompetitionStatus) ||
        (!tab && (pathname === '/arena' || pathname === '/competitions' || pathname === '/tournaments'))) &&
      (!tab ? !pathname.startsWith('/arena/') : true)
    ) {
      routeCategory = 'discovery';
      const activeCount =
        typeof input.activeCompetitionsCount === 'number' ? input.activeCompetitionsCount : 0;
      if (activeCount > 0) {
        contentEligible = true;
        contentReason = 'eligible_arena_hub';
      } else {
        return blockedDecision('blocked_empty_arena', routeCategory);
      }
    } else if (
      (tab === 'arena' && Boolean(input.selectedCompetitionStatus)) ||
      (!tab && pathname.startsWith('/arena/'))
    ) {
      routeCategory = 'discovery';
      const status = String(input.selectedCompetitionStatus || '').toLowerCase();
      if (status === 'upcoming') {
        return blockedDecision('blocked_upcoming_competition', routeCategory);
      }
      if ((status === 'live' || status === 'completed') && input.selectedCompetitionHasEntries === true) {
        contentEligible = true;
        contentReason = 'eligible_arena_detail';
      } else {
        return blockedDecision('blocked_empty_competition', routeCategory);
      }
    } else {
      return blockedDecision('blocked_unknown_route', 'unknown');
    }

    // 5. Consent & Google-certified CMP verification
    const consentResult = evaluateConsentEligibility(input.consentState);
    if (!consentResult.consentEligible) {
      return blockedDecision(consentResult.reason, routeCategory, contentEligible, false);
    }

    return {
      eligible: true,
      contentEligible: true,
      consentEligible: true,
      allowAdScriptLoad: true,
      allowPersonalizedAds: consentResult.allowPersonalizedAds,
      routeCategory,
      reason: contentReason
    };
  } catch {
    return blockedDecision('blocked_evaluation_error', 'error');
  }
}

/**
 * Evaluates eligibility for independent partner networks (e.g., Adsterra) without
 * letting Google-specific policy blocks (like Google's TCF v2.2 CMP requirement or
 * AdSense's empty-video directory rule when real Community editorial text exists)
 * suppress user-consented partner placements.
 *
 * Still strictly enforces:
 * - Hard blocks (loading, errors, auth modals, private profiles, reported content,
 *   login/register/search/inbox/create/profile/mobile/checkout/admin/policy routes)
 * - Explicit opt-in consent (`consentState.decision === 'granted'`)
 */
export function evaluatePartnerAdEligibility(
  input: AdEligibilityInput,
  baseDecision?: AdEligibilityDecision
): AdEligibilityDecision {
  try {
    const base = baseDecision || evaluateAdEligibility(input);

    // Never override hard non-content/restricted/error blocks or explicit user consent denial.
    const tab = String(input?.currentTab || '').toLowerCase().trim();
    const pathname = normalizeEligibilityPath(input?.pathname || '/');
    if (
      !input ||
      (typeof input.httpStatus === 'number' && input.httpStatus >= 400) ||
      input.isAppInitializing ||
      input.isAuthModalOpen ||
      input.isContentLoading ||
      (input.contentError && String(input.contentError).trim().length > 0) ||
      input.isPrivateProfile ||
      input.hasProhibitedOrReportedContent === true ||
      (input.activeVideoId &&
        Array.isArray(input.reportedContentIds) &&
        input.reportedContentIds.includes(input.activeVideoId)) ||
      (tab && STRICT_BLOCKED_TABS.has(tab)) ||
      isStrictlyBlockedPath(pathname) ||
      (tab && UTILITY_POLICY_TABS.has(tab)) ||
      UTILITY_POLICY_PATHS.has(pathname)
    ) {
      return base;
    }

    // Require explicit user opt-in consent ('granted') — never bypass 'unset' or 'essential'.
    const consent = input.consentState;
    if (!consent || consent.decision === 'unset') {
      return blockedDecision('blocked_consent_unset', base.routeCategory, base.contentEligible, false);
    }
    if (consent.decision !== 'granted') {
      return blockedDecision('blocked_consent_denied', base.routeCategory, base.contentEligible, false);
    }

    // Adsterra units (bicea.org) unconditionally set a 7-day co_*_77 cookie and request high-entropy
    // Client Hints (Accept-CH) without a documented non-personalized or cookieless flag.
    // Honor a visitor's explicit rejection of personalized advertising strictly.
    if (!consent.personalizedAds) {
      return blockedDecision('blocked_partner_no_non_personalized_mode', base.routeCategory, base.contentEligible, false);
    }

    // If strict AdSense evaluation already cleared everything with full consent, partner ads are eligible too.
    if (base.eligible) {
      return base;
    }

    // Check content sufficiency for partner network:
    // Reuse base.contentEligible, OR allow Community overview when real editorial content is shown.
    let partnerContentEligible = base.contentEligible;
    let reason = base.reason;
    let routeCategory = base.routeCategory;

    if (
      !partnerContentEligible &&
      (pathname === '/community' || pathname === '/discover' || tab === 'community' || tab === 'discover') &&
      input.hasGenuinePublisherContent === true
    ) {
      partnerContentEligible = true;
      routeCategory = 'discovery';
      reason = 'eligible_community_editorial';
    }

    if (!partnerContentEligible) {
      return blockedDecision(base.reason, routeCategory, false, true);
    }

    // In CMP-required regions without a certified CMP, keep personalizedAds strictly false.
    const allowPersonalizedAds =
      Boolean(consent.personalizedAds) && (!consent.cmpRequiredRegion || consent.hasCertifiedCmpConsent);

    return {
      eligible: true,
      contentEligible: true,
      consentEligible: true,
      allowAdScriptLoad: true,
      allowPersonalizedAds,
      routeCategory,
      reason: reason.startsWith('blocked_') ? 'eligible_partner_consented' : reason
    };
  } catch {
    return blockedDecision('blocked_evaluation_error', 'error');
  }
}
