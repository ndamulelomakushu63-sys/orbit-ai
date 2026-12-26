import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  AdConsentState,
  countWords,
  evaluateAdEligibility,
  MIN_GUIDE_WORDS
} from '../src/services/adEligibility';
import { CREATOR_GUIDES } from '../src/data/guidesData';

const GRANTED_NON_CMP_CONSENT: AdConsentState = {
  decision: 'granted',
  personalizedAds: false,
  cmpRequiredRegion: false,
  hasCertifiedCmpConsent: false
};

const GRANTED_PERSONALIZED_CONSENT: AdConsentState = {
  decision: 'granted',
  personalizedAds: true,
  cmpRequiredRegion: false,
  hasCertifiedCmpConsent: false
};

const DENIED_CONSENT: AdConsentState = {
  decision: 'essential',
  personalizedAds: false,
  cmpRequiredRegion: false,
  hasCertifiedCmpConsent: false
};

const UNSET_CONSENT: AdConsentState = {
  decision: 'unset',
  personalizedAds: false,
  cmpRequiredRegion: false,
  hasCertifiedCmpConsent: false
};

const CMP_REQUIRED_NO_CERTIFIED_CMP: AdConsentState = {
  decision: 'granted',
  personalizedAds: true,
  cmpRequiredRegion: true,
  hasCertifiedCmpConsent: false
};

const sampleGuide = CREATOR_GUIDES[0];
const sampleGuideWords = countWords(
  [
    sampleGuide.title,
    sampleGuide.subtitle,
    sampleGuide.summary,
    ...sampleGuide.sections.flatMap((s) => [s.heading, ...s.paragraphs, ...(s.listItems || [])]),
    ...sampleGuide.keyTakeaways
  ].join(' ')
);

test('1. Homepage with no published content: no advertising', () => {
  const decision = evaluateAdEligibility({
    pathname: '/',
    currentTab: 'home',
    publicVideosCount: 0,
    consentState: GRANTED_PERSONALIZED_CONSENT
  });
  assert.equal(decision.eligible, false);
  assert.equal(decision.allowAdScriptLoad, false);
  assert.equal(decision.allowPersonalizedAds, false);
  assert.equal(decision.reason, 'blocked_empty_feed');
});

test('2. Homepage with genuine eligible publisher content: eligibility evaluated correctly', () => {
  const decision = evaluateAdEligibility({
    pathname: '/',
    currentTab: 'home',
    publicVideosCount: 12,
    isContentLoading: false,
    contentError: null,
    consentState: GRANTED_PERSONALIZED_CONSENT
  });
  assert.equal(decision.eligible, true);
  assert.equal(decision.contentEligible, true);
  assert.equal(decision.consentEligible, true);
  assert.equal(decision.allowAdScriptLoad, true);
  assert.equal(decision.allowPersonalizedAds, true);
  assert.equal(decision.reason, 'eligible_home_feed');

  // Non-personalized consent keeps allowPersonalizedAds strictly false
  const npaDecision = evaluateAdEligibility({
    pathname: '/',
    currentTab: 'home',
    publicVideosCount: 12,
    consentState: GRANTED_NON_CMP_CONSENT
  });
  assert.equal(npaDecision.eligible, true);
  assert.equal(npaDecision.allowAdScriptLoad, true);
  assert.equal(npaDecision.allowPersonalizedAds, false);
});

test('3. Public editorial guide: eligibility evaluated correctly (and rejects thin guides)', () => {
  assert.ok(sampleGuideWords >= MIN_GUIDE_WORDS, `Expected sample guide >= ${MIN_GUIDE_WORDS} words`);
  const decision = evaluateAdEligibility({
    pathname: `/guides/${sampleGuide.slug}`,
    currentTab: 'guides',
    selectedGuide: {
      slug: sampleGuide.slug,
      sectionsCount: sampleGuide.sections.length,
      wordCount: sampleGuideWords
    },
    consentState: GRANTED_PERSONALIZED_CONSENT
  });
  assert.equal(decision.eligible, true);
  assert.equal(decision.routeCategory, 'editorial');
  assert.equal(decision.allowAdScriptLoad, true);
  assert.equal(decision.reason, 'eligible_guide_article');

  const thinGuide = evaluateAdEligibility({
    pathname: '/guides/thin-stub',
    currentTab: 'guides',
    selectedGuide: { slug: 'thin-stub', sectionsCount: 1, wordCount: 40 },
    consentState: GRANTED_PERSONALIZED_CONSENT
  });
  assert.equal(thinGuide.eligible, false);
  assert.equal(thinGuide.reason, 'blocked_insufficient_guide_content');
});

test('4. Login & password recovery: no advertising', () => {
  for (const route of ['/login', '/signin', '/forgot-password', '/reset-password', '/auth/callback']) {
    const decision = evaluateAdEligibility({
      pathname: route,
      consentState: GRANTED_PERSONALIZED_CONSENT
    });
    assert.equal(decision.eligible, false, route);
    assert.equal(decision.allowAdScriptLoad, false, route);
  }
  const modalDecision = evaluateAdEligibility({
    pathname: `/guides/${sampleGuide.slug}`,
    currentTab: 'guides',
    isAuthModalOpen: true,
    selectedGuide: {
      slug: sampleGuide.slug,
      sectionsCount: sampleGuide.sections.length,
      wordCount: sampleGuideWords
    },
    consentState: GRANTED_PERSONALIZED_CONSENT
  });
  assert.equal(modalDecision.eligible, false);
  assert.equal(modalDecision.reason, 'blocked_auth_modal_open');
});

test('5. Registration: no advertising', () => {
  for (const route of ['/register', '/signup']) {
    const decision = evaluateAdEligibility({
      pathname: route,
      consentState: GRANTED_PERSONALIZED_CONSENT
    });
    assert.equal(decision.eligible, false, route);
    assert.equal(decision.allowAdScriptLoad, false, route);
  }
});

test('6. Inbox, messages, notifications & private profiles: no advertising', () => {
  for (const route of ['/inbox', '/messages', '/notifications', '/profile', '/settings']) {
    const decision = evaluateAdEligibility({
      pathname: route,
      consentState: GRANTED_PERSONALIZED_CONSENT
    });
    assert.equal(decision.eligible, false, route);
    assert.equal(decision.allowAdScriptLoad, false, route);
  }
  const privateProfile = evaluateAdEligibility({
    pathname: '/@someone',
    currentTab: 'profile',
    isPrivateProfile: true,
    consentState: GRANTED_PERSONALIZED_CONSENT
  });
  assert.equal(privateProfile.eligible, false);
  assert.equal(privateProfile.allowAdScriptLoad, false);
});

test('7. Video creation, camera, upload & wallet/checkout: no advertising', () => {
  for (const route of ['/create', '/upload', '/camera', '/studio', '/wallet', '/earnings', '/mobile', '/checkout']) {
    const decision = evaluateAdEligibility({
      pathname: route,
      consentState: GRANTED_PERSONALIZED_CONSENT
    });
    assert.equal(decision.eligible, false, route);
    assert.equal(decision.allowAdScriptLoad, false, route);
  }
});

test('8. Admin dashboard: no advertising', () => {
  for (const route of ['/admin', '/admin/mobile', '/mobile/admin', '/dashboard']) {
    const decision = evaluateAdEligibility({
      pathname: route,
      currentTab: 'mobile_admin',
      consentState: GRANTED_PERSONALIZED_CONSENT
    });
    assert.equal(decision.eligible, false, route);
    assert.equal(decision.allowAdScriptLoad, false, route);
  }
});

test('9. Empty search, empty community, empty arena & upcoming competitions: no advertising', () => {
  const search = evaluateAdEligibility({
    pathname: '/search',
    currentTab: 'search',
    publicVideosCount: 10,
    consentState: GRANTED_PERSONALIZED_CONSENT
  });
  assert.equal(search.eligible, false);

  const emptyCommunity = evaluateAdEligibility({
    pathname: '/community',
    currentTab: 'community',
    communityItemsCount: 0,
    consentState: GRANTED_PERSONALIZED_CONSENT
  });
  assert.equal(emptyCommunity.eligible, false);
  assert.equal(emptyCommunity.reason, 'blocked_empty_community');

  const emptyArena = evaluateAdEligibility({
    pathname: '/arena',
    currentTab: 'arena',
    activeCompetitionsCount: 0,
    consentState: GRANTED_PERSONALIZED_CONSENT
  });
  assert.equal(emptyArena.eligible, false);
  assert.equal(emptyArena.reason, 'blocked_empty_arena');

  const upcomingComp = evaluateAdEligibility({
    pathname: '/arena/dance-clash-championship',
    currentTab: 'arena',
    selectedCompetitionStatus: 'upcoming',
    selectedCompetitionHasEntries: false,
    consentState: GRANTED_PERSONALIZED_CONSENT
  });
  assert.equal(upcomingComp.eligible, false);
  assert.equal(upcomingComp.reason, 'blocked_upcoming_competition');
});

test('10. Nonexistent routes, 404, utility/policy pages, loading & error states: no advertising', () => {
  for (const route of ['/nonexistent-page-xyz', '/404', '/error', '/privacy', '/terms', '/cookies', '/contact']) {
    const decision = evaluateAdEligibility({
      pathname: route,
      consentState: GRANTED_PERSONALIZED_CONSENT
    });
    assert.equal(decision.eligible, false, route);
    assert.equal(decision.allowAdScriptLoad, false, route);
  }

  const http404 = evaluateAdEligibility({
    pathname: `/guides/${sampleGuide.slug}`,
    httpStatus: 404,
    selectedGuide: { slug: sampleGuide.slug, sectionsCount: 3, wordCount: 500 },
    consentState: GRANTED_PERSONALIZED_CONSENT
  });
  assert.equal(http404.eligible, false);
  assert.equal(http404.reason, 'blocked_http_error');

  const loading = evaluateAdEligibility({
    pathname: '/',
    currentTab: 'home',
    isContentLoading: true,
    publicVideosCount: 10,
    consentState: GRANTED_PERSONALIZED_CONSENT
  });
  assert.equal(loading.eligible, false);
  assert.equal(loading.reason, 'blocked_content_loading');

  const errored = evaluateAdEligibility({
    pathname: '/',
    currentTab: 'home',
    contentError: 'Network request failed',
    publicVideosCount: 10,
    consentState: GRANTED_PERSONALIZED_CONSENT
  });
  assert.equal(errored.eligible, false);
  assert.equal(errored.reason, 'blocked_content_error');
});

test('11. SPA navigation from eligible page to ineligible page pauses ad requests immediately', async () => {
  const { applyAdSenseRoutePolicy } = await import('../src/services/adSenseManager');

  // Minimal DOM stub verifying no duplicate scripts and immediate pauseAdRequests=1 on ineligible nav
  const appended: Array<{ src: string; onload?: () => void; setAttribute: (k: string, v: string) => void; attrs: Record<string, string> }> = [];
  const docEl = { dataset: {} as Record<string, string> };
  const fakeDoc = {
    documentElement: docEl,
    head: {
      appendChild: (el: any) => appended.push(el)
    },
    querySelector: (sel: string) => {
      if (sel.includes('adsbygoogle.js') || sel.includes('data-creatorx-adsense')) {
        return appended.length > 0 ? appended[0] : null;
      }
      return null;
    },
    createElement: () => {
      const attrs: Record<string, string> = {};
      return {
        attrs,
        async: false,
        crossOrigin: '',
        src: '',
        setAttribute(k: string, v: string) { attrs[k] = v; }
      };
    }
  };
  const fakeWin: any = {
    dataLayer: [],
    gtag: () => {},
    adsbygoogle: []
  };
  const prevWin = (globalThis as any).window;
  const prevDoc = (globalThis as any).document;
  (globalThis as any).window = fakeWin;
  (globalThis as any).document = fakeDoc;

  try {
    // Visit eligible guide article with consent granted
    const d1 = applyAdSenseRoutePolicy({
      pathname: `/guides/${sampleGuide.slug}`,
      currentTab: 'guides',
      selectedGuide: {
        slug: sampleGuide.slug,
        sectionsCount: sampleGuide.sections.length,
        wordCount: sampleGuideWords
      },
      consentState: GRANTED_PERSONALIZED_CONSENT
    });
    assert.equal(d1.allowAdScriptLoad, true);
    assert.equal(appended.length, 1);
    assert.equal(fakeWin.adsbygoogle.pauseAdRequests, 0);
    assert.equal(docEl.dataset.adsenseEligible, 'true');

    // Re-evaluate eligible page: MUST NOT inject duplicate script
    applyAdSenseRoutePolicy({
      pathname: `/guides/${sampleGuide.slug}`,
      currentTab: 'guides',
      selectedGuide: {
        slug: sampleGuide.slug,
        sectionsCount: sampleGuide.sections.length,
        wordCount: sampleGuideWords
      },
      consentState: GRANTED_PERSONALIZED_CONSENT
    });
    assert.equal(appended.length, 1);

    // Navigate to restricted route (/login)
    const d2 = applyAdSenseRoutePolicy({
      pathname: '/login',
      currentTab: 'login',
      consentState: GRANTED_PERSONALIZED_CONSENT
    });
    assert.equal(d2.eligible, false);
    assert.equal(d2.allowAdScriptLoad, false);
    assert.equal(appended.length, 1);
    assert.equal(fakeWin.adsbygoogle.pauseAdRequests, 1);
    assert.equal(docEl.dataset.adsenseEligible, 'false');
  } finally {
    (globalThis as any).window = prevWin;
    (globalThis as any).document = prevDoc;
  }
});

test('12. Consent not granted or CMP-required region without certified CMP: advertising disabled', () => {
  const base = {
    pathname: `/guides/${sampleGuide.slug}`,
    currentTab: 'guides',
    selectedGuide: {
      slug: sampleGuide.slug,
      sectionsCount: sampleGuide.sections.length,
      wordCount: sampleGuideWords
    }
  };

  const unset = evaluateAdEligibility({ ...base, consentState: UNSET_CONSENT });
  assert.equal(unset.eligible, false);
  assert.equal(unset.contentEligible, true);
  assert.equal(unset.consentEligible, false);
  assert.equal(unset.reason, 'blocked_consent_unset');

  const denied = evaluateAdEligibility({ ...base, consentState: DENIED_CONSENT });
  assert.equal(denied.eligible, false);
  assert.equal(denied.reason, 'blocked_consent_denied');

  const cmpBlocked = evaluateAdEligibility({ ...base, consentState: CMP_REQUIRED_NO_CERTIFIED_CMP });
  assert.equal(cmpBlocked.eligible, false);
  assert.equal(cmpBlocked.reason, 'blocked_cmp_required');

  const missingConsent = evaluateAdEligibility({ ...base, consentState: null });
  assert.equal(missingConsent.eligible, false);
  assert.equal(missingConsent.reason, 'blocked_consent_unavailable');
});

test('index.html contains zero unconditional adsbygoogle.js script tags and defaults Consent Mode to denied', () => {
  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  assert.equal(/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/i.test(html), false);
  assert.ok(html.includes("ad_storage: 'denied'"));
  assert.ok(html.includes("ad_user_data: 'denied'"));
  assert.ok(html.includes("ad_personalization: 'denied'"));
  assert.ok(html.includes('window.adsbygoogle.pauseAdRequests = 1'));
});
