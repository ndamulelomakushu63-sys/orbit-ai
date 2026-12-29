import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REAL_ADSTERRA_BANNER_300X250_KEY,
  REAL_ADSTERRA_BANNER_300X250_SCRIPT_URL,
  REAL_ADSTERRA_BANNER_320X50_KEY,
  REAL_ADSTERRA_BANNER_320X50_SCRIPT_URL,
  REAL_ADSTERRA_BANNER_728X90_KEY,
  REAL_ADSTERRA_BANNER_728X90_SCRIPT_URL,
  REAL_ADSTERRA_NATIVE_CONTAINER_ID,
  REAL_ADSTERRA_NATIVE_SCRIPT_URL,
  clearRegisteredFutureAdNetworks,
  isValidAdsterraScriptUrl,
  registerFutureAdNetwork,
  resolveAdNetworkConfig,
  resolvePlacementAssignment,
  shouldLoadAdSenseForPage
} from '../src/services/adNetworkConfig';
import { AdConsentState, evaluateAdEligibility, evaluatePartnerAdEligibility } from '../src/services/adEligibility';
import {
  CONSENT_UPDATED_EVENT,
  OPEN_COOKIE_SETTINGS_EVENT,
  applyAdSenseRoutePolicy,
  getCurrentConsentState,
  openCookieSettings,
  readStoredConsentDecision,
  saveConsentDecision
} from '../src/services/adSenseManager';
import {
  clearAdsterraContainer,
  mountAdsterraPlacement,
  resetAdsterraLoaderStateForTests
} from '../src/services/adsterraManager';
import creatorApiHandler from '../api/creator';

const GRANTED_CONSENT: AdConsentState = {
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

const ELIGIBLE_COMMUNITY = evaluateAdEligibility({
  pathname: '/community',
  currentTab: 'community',
  communityItemsCount: 8,
  consentState: GRANTED_CONSENT
});

test('1. Default configuration preserves AdSense and activates all 4 real Adsterra units safely', () => {
  clearRegisteredFutureAdNetworks();
  const cfg = resolveAdNetworkConfig({});
  assert.equal(cfg.primaryMode, 'auto');
  assert.equal(cfg.adsense.enabled, true);
  assert.equal(cfg.adsense.clientId, 'ca-pub-4390078695601187');
  assert.equal(cfg.adsterra.enabled, true);
  assert.equal(cfg.adsterra.allowPopunder, false);
  assert.equal(shouldLoadAdSenseForPage(cfg), true);

  // Unit 1: Container Ad on Guides articles
  assert.equal(
    cfg.adsterra.placements.guides_article_inline?.scriptUrl,
    'https://bicea.org/21/aa466d7d801dc68de9433df1e9052b5e'
  );
  assert.equal(
    cfg.adsterra.placements.guides_article_inline?.containerId,
    'container-aa466d7d801dc68de9433df1e9052b5e'
  );
  assert.equal(cfg.adsterra.placements.guides_article_inline?.format, 'native');

  const guidesAssign = resolvePlacementAssignment('guides_article_inline', cfg, ELIGIBLE_COMMUNITY);
  assert.equal(guidesAssign.activeNetwork, 'adsterra');
  assert.equal(guidesAssign.adsterraZone?.scriptUrl, REAL_ADSTERRA_NATIVE_SCRIPT_URL);
  assert.equal(guidesAssign.adsterraZone?.containerId, REAL_ADSTERRA_NATIVE_CONTAINER_ID);

  // Unit 2: 300x250 Medium Rectangle Banner on Community feed
  const commAssign = resolvePlacementAssignment('community_between_sections', cfg, ELIGIBLE_COMMUNITY);
  assert.equal(commAssign.activeNetwork, 'adsterra');
  assert.equal(commAssign.adsterraZone?.format, 'iframe');
  assert.equal(commAssign.adsterraZone?.atOptionsKey, REAL_ADSTERRA_BANNER_300X250_KEY);
  assert.equal(commAssign.adsterraZone?.scriptUrl, REAL_ADSTERRA_BANNER_300X250_SCRIPT_URL);
  assert.equal(commAssign.adsterraZone?.width, 300);
  assert.equal(commAssign.adsterraZone?.height, 250);

  // Unit 3 (mobile < 820px) & Unit 4 (desktop >= 820px) on Arena discovery banner
  const eligibleArena = evaluateAdEligibility({
    pathname: '/arena',
    currentTab: 'arena',
    activeCompetitionsCount: 1,
    consentState: GRANTED_CONSENT
  });
  const arenaMobile = resolvePlacementAssignment('arena_discovery_banner', cfg, eligibleArena, {
    isDesktopViewport: false
  });
  assert.equal(arenaMobile.activeNetwork, 'adsterra');
  assert.equal(arenaMobile.adsterraZone?.format, 'iframe');
  assert.equal(arenaMobile.adsterraZone?.atOptionsKey, REAL_ADSTERRA_BANNER_320X50_KEY);
  assert.equal(arenaMobile.adsterraZone?.scriptUrl, REAL_ADSTERRA_BANNER_320X50_SCRIPT_URL);
  assert.equal(arenaMobile.adsterraZone?.width, 320);
  assert.equal(arenaMobile.adsterraZone?.height, 50);

  const arenaDesktop = resolvePlacementAssignment('arena_discovery_banner', cfg, eligibleArena, {
    isDesktopViewport: true
  });
  assert.equal(arenaDesktop.activeNetwork, 'adsterra');
  assert.equal(arenaDesktop.adsterraZone?.format, 'iframe');
  assert.equal(arenaDesktop.adsterraZone?.atOptionsKey, REAL_ADSTERRA_BANNER_728X90_KEY);
  assert.equal(arenaDesktop.adsterraZone?.scriptUrl, REAL_ADSTERRA_BANNER_728X90_SCRIPT_URL);
  assert.equal(arenaDesktop.adsterraZone?.width, 728);
  assert.equal(arenaDesktop.adsterraZone?.height, 90);
});

test('2. Independent network switches and strict single-network mutual exclusion per placement', () => {
  clearRegisteredFutureAdNetworks();

  // Both enabled + configured -> split_by_placement assigns AT MOST ONE network per placement
  const splitCfg = resolveAdNetworkConfig({
    VITE_PRIMARY_AD_NETWORK: 'split_by_placement',
    VITE_ADSENSE_ENABLED: 'true',
    VITE_ADSENSE_SLOT_COMMUNITY: '1234567890',
    VITE_ADSENSE_SLOT_GUIDES: '9988776655',
    VITE_ADSTERRA_ENABLED: 'true',
    VITE_ADSTERRA_GUIDES_SCRIPT_URL: 'https://cdn.adsterra-example.com/native/invoke.js',
    VITE_ADSTERRA_GUIDES_CONTAINER_ID: 'container-guides-1',
    VITE_AD_PLACEMENT_COMMUNITY: 'adsense',
    VITE_AD_PLACEMENT_GUIDES: 'adsterra',
    VITE_AD_PLACEMENT_ARENA: 'none'
  });

  const commAssign = resolvePlacementAssignment('community_between_sections', splitCfg, ELIGIBLE_COMMUNITY);
  assert.equal(commAssign.activeNetwork, 'adsense');
  assert.equal(commAssign.adsterraZone, undefined);
  assert.equal(commAssign.adsenseSlot?.slotId, '1234567890');

  const guidesAssign = resolvePlacementAssignment('guides_article_inline', splitCfg, ELIGIBLE_COMMUNITY);
  assert.equal(guidesAssign.activeNetwork, 'adsterra');
  assert.equal(guidesAssign.adsenseSlot, undefined);
  assert.equal(guidesAssign.adsterraZone?.containerId, 'container-guides-1');

  const arenaAssign = resolvePlacementAssignment('arena_discovery_banner', splitCfg, ELIGIBLE_COMMUNITY);
  assert.equal(arenaAssign.activeNetwork, null);
  assert.equal(arenaAssign.reason, 'disabled_by_placement_override');

  // Auto mode prioritizes manual AdSense slot when present and falls back to Adsterra otherwise
  const autoCfg = resolveAdNetworkConfig({
    VITE_PRIMARY_AD_NETWORK: 'auto',
    VITE_ADSENSE_ENABLED: 'true',
    VITE_ADSENSE_SLOT_GUIDES: '5544332211',
    VITE_ADSTERRA_ENABLED: 'true'
  });
  const autoCommunity = resolvePlacementAssignment('community_between_sections', autoCfg, ELIGIBLE_COMMUNITY);
  assert.equal(autoCommunity.activeNetwork, 'adsterra');
  assert.equal(autoCommunity.adsenseSlot, undefined);
  const autoGuides = resolvePlacementAssignment('guides_article_inline', autoCfg, ELIGIBLE_COMMUNITY);
  assert.equal(autoGuides.activeNetwork, 'adsense');
  assert.equal(autoGuides.adsterraZone, undefined);

  // Explicit Adsterra disable switch keeps AdSense untouched
  const adsterraOffCfg = resolveAdNetworkConfig({ VITE_ADSTERRA_ENABLED: 'false' });
  assert.equal(adsterraOffCfg.adsterra.enabled, false);
  assert.equal(shouldLoadAdSenseForPage(adsterraOffCfg), true);

  // Future network registration works cleanly without modifying core arbiter
  registerFutureAdNetwork({ id: 'medianet', label: 'Media.net', enabled: true });
  const futureCfg = resolveAdNetworkConfig({
    VITE_PRIMARY_AD_NETWORK: 'split_by_placement',
    VITE_AD_PLACEMENT_ARENA: 'medianet'
  });
  const futureAssign = resolvePlacementAssignment('arena_discovery_banner', futureCfg, ELIGIBLE_COMMUNITY);
  assert.equal(futureAssign.activeNetwork, 'medianet');
  clearRegisteredFutureAdNetworks();
});

test('3. Adsterra script URL validation accepts all 4 real bicea.org units and rejects insecure/malformed URLs', () => {
  assert.equal(isValidAdsterraScriptUrl(REAL_ADSTERRA_NATIVE_SCRIPT_URL), true);
  assert.equal(isValidAdsterraScriptUrl(REAL_ADSTERRA_BANNER_300X250_SCRIPT_URL), true);
  assert.equal(isValidAdsterraScriptUrl(REAL_ADSTERRA_BANNER_320X50_SCRIPT_URL), true);
  assert.equal(isValidAdsterraScriptUrl(REAL_ADSTERRA_BANNER_728X90_SCRIPT_URL), true);
  assert.equal(isValidAdsterraScriptUrl('https://pl12345.highperformanceformat.com/abc/invoke.js'), true);
  assert.equal(isValidAdsterraScriptUrl('http://insecure.example.com/invoke.js'), false);
  assert.equal(isValidAdsterraScriptUrl('javascript:alert(1)'), false);
  assert.equal(isValidAdsterraScriptUrl('data:text/javascript,alert(1)'), false);
  assert.equal(isValidAdsterraScriptUrl('https://localhost/invoke.js'), false);
  assert.equal(isValidAdsterraScriptUrl('https://127.0.0.1/invoke.js'), false);
  assert.equal(isValidAdsterraScriptUrl('https://example.com/<script>'), false);
  assert.equal(isValidAdsterraScriptUrl('https://your_adsterra_domain.com/invoke.js'), false);
  assert.equal(isValidAdsterraScriptUrl(''), false);
});

test('4. shouldLoadAdSenseForPage respects explicit disable and exclusive Adsterra mode', () => {
  const disabledCfg = resolveAdNetworkConfig({ VITE_ADSENSE_ENABLED: 'false' });
  assert.equal(shouldLoadAdSenseForPage(disabledCfg), false);

  const adsterraOnlyCfg = resolveAdNetworkConfig({
    VITE_PRIMARY_AD_NETWORK: 'adsterra',
    VITE_ADSENSE_ENABLED: 'true',
    VITE_ADSTERRA_ENABLED: 'true'
  });
  assert.equal(shouldLoadAdSenseForPage(adsterraOnlyCfg), false);
});

test('5. Prohibited, auth, checkout/PayFast, admin, and reported content block both AdSense and Adsterra', () => {
  const blockedRoutes = ['/login', '/register', '/mobile', '/checkout', '/payment', '/admin'];
  const cfg = resolveAdNetworkConfig({});

  for (const route of blockedRoutes) {
    const d = evaluateAdEligibility({
      pathname: route,
      consentState: GRANTED_CONSENT
    });
    assert.equal(d.eligible, false, route);
    const assign = resolvePlacementAssignment('community_between_sections', cfg, d);
    assert.equal(assign.activeNetwork, null, route);
  }

  const reportedDecision = evaluateAdEligibility({
    pathname: '/',
    currentTab: 'home',
    publicVideosCount: 10,
    activeVideoId: 'vid-reported-99',
    reportedContentIds: ['vid-reported-99'],
    consentState: GRANTED_CONSENT
  });
  assert.equal(reportedDecision.eligible, false);
  assert.equal(reportedDecision.allowAdScriptLoad, false);
  assert.equal(reportedDecision.reason, 'blocked_prohibited_or_reported_content');

  const blockedAssign = resolvePlacementAssignment('community_between_sections', cfg, reportedDecision);
  assert.equal(blockedAssign.activeNetwork, null);
  assert.equal(blockedAssign.reason, 'blocked_prohibited_or_reported_content');
});

test('6. mountAdsterraPlacement uses exact attributes, reuses container ID, avoids active duplicates, and cleanly remounts on SPA revisit', async () => {
  resetAdsterraLoaderStateForTests();

  const activeContainers: any[] = [];
  const makeContainer = (initialId = '') => {
    const children: any[] = [];
    const attrs: Record<string, string> = {};
    const c = {
      id: initialId,
      children,
      setAttribute(k: string, v: string) {
        attrs[k] = v;
      },
      getAttribute(k: string) {
        return attrs[k];
      },
      appendChild(node: any) {
        children.push(node);
      },
      replaceChildren() {
        children.length = 0;
      }
    } as unknown as HTMLElement & { children: any[]; attrs?: Record<string, string> };
    activeContainers.push(c);
    return c;
  };

  const createdScripts: any[] = [];
  const fakeDoc = {
    head: {
      children: [] as any[],
      appendChild() {}
    },
    createElement(tag: string) {
      const attrs: Record<string, string> = {};
      const node: any = {
        tagName: tag.toUpperCase(),
        id: '',
        src: '',
        async: false,
        referrerPolicy: '',
        setAttribute(k: string, v: string) {
          attrs[k] = v;
        },
        getAttribute(k: string) {
          return attrs[k];
        }
      };
      if (tag === 'script') createdScripts.push(node);
      return node;
    },
    querySelector(selector: string) {
      for (const c of activeContainers) {
        for (const child of c.children) {
          if (child.tagName === 'SCRIPT' && child.src && selector.includes(child.src)) {
            return child;
          }
        }
      }
      return null;
    }
  };

  const prevWin = (globalThis as any).window;
  const prevDoc = (globalThis as any).document;
  (globalThis as any).window = {};
  (globalThis as any).document = fakeDoc;

  try {
    const container = makeContainer(REAL_ADSTERRA_NATIVE_CONTAINER_ID);
    const deniedDecision = evaluateAdEligibility({
      pathname: '/community',
      currentTab: 'community',
      communityItemsCount: 8,
      consentState: DENIED_CONSENT
    });

    const deniedMount = await mountAdsterraPlacement({
      containerEl: container,
      placement: 'community_between_sections',
      zone: {
        scriptUrl: REAL_ADSTERRA_NATIVE_SCRIPT_URL,
        containerId: REAL_ADSTERRA_NATIVE_CONTAINER_ID,
        format: 'native'
      },
      decision: deniedDecision,
      enabled: true
    });
    assert.equal(deniedMount, false);
    assert.equal(createdScripts.length, 0);

    // Valid eligible + consented mount places exact script inside containerEl alongside #container-...
    const p1 = mountAdsterraPlacement({
      containerEl: container,
      placement: 'guides_article_inline',
      zone: {
        scriptUrl: REAL_ADSTERRA_NATIVE_SCRIPT_URL,
        containerId: REAL_ADSTERRA_NATIVE_CONTAINER_ID,
        format: 'native'
      },
      decision: ELIGIBLE_COMMUNITY,
      enabled: true
    });
    assert.equal(createdScripts.length, 1);
    assert.equal(container.children.length, 1);
    assert.equal(createdScripts[0].async, true);
    assert.equal(createdScripts[0].src, 'https://bicea.org/21/aa466d7d801dc68de9433df1e9052b5e');
    assert.equal(createdScripts[0].getAttribute('fetchpriority'), 'high');
    assert.equal(createdScripts[0].getAttribute('data-cfasync'), 'false');

    createdScripts[0].onload();
    assert.equal(await p1, true);

    // Re-rendering while active MUST NOT inject a duplicate script tag AND still notifies onCreativeState(true)
    const reuseCreativeStates: boolean[] = [];
    const p2 = await mountAdsterraPlacement({
      containerEl: container,
      placement: 'guides_article_inline',
      zone: {
        scriptUrl: REAL_ADSTERRA_NATIVE_SCRIPT_URL,
        containerId: REAL_ADSTERRA_NATIVE_CONTAINER_ID,
        format: 'native'
      },
      decision: ELIGIBLE_COMMUNITY,
      enabled: true,
      onCreativeState: (ok) => reuseCreativeStates.push(ok)
    });
    assert.equal(p2, true);
    assert.equal(createdScripts.length, 1);
    assert.deepEqual(reuseCreativeStates, [true]);

    // Unmounting clears container children; revisiting Guides cleanly re-injects once
    clearAdsterraContainer(container);
    assert.equal(container.children.length, 0);
    const revisitContainer = makeContainer(REAL_ADSTERRA_NATIVE_CONTAINER_ID);
    const p3 = mountAdsterraPlacement({
      containerEl: revisitContainer,
      placement: 'guides_article_inline',
      zone: {
        scriptUrl: REAL_ADSTERRA_NATIVE_SCRIPT_URL,
        containerId: REAL_ADSTERRA_NATIVE_CONTAINER_ID,
        format: 'native'
      },
      decision: ELIGIBLE_COMMUNITY,
      enabled: true
    });
    assert.equal(createdScripts.length, 2);
    createdScripts[1].onload();
    assert.equal(await p3, true);
  } finally {
    (globalThis as any).window = prevWin;
    (globalThis as any).document = prevDoc;
  }
});

test('7. Admin moderation API denies unauthenticated / non-admin callers with HTTP 403', async () => {
  let capturedStatus = 200;
  let capturedBody: any = null;
  const mockReq: any = {
    method: 'GET',
    url: '/api/admin/moderation',
    query: { route: 'admin-moderation' },
    headers: {}
  };
  const mockRes: any = {
    setHeader() {},
    status(code: number) {
      capturedStatus = code;
      return this;
    },
    json(body: any) {
      capturedBody = body;
      return this;
    },
    end() {
      return this;
    }
  };

  await creatorApiHandler(mockReq, mockRes);
  assert.equal(capturedStatus, 403);
  assert.equal(capturedBody?.code, 'FORBIDDEN_ADMIN_ONLY');
});

test('8. Concurrent iframe banner mounts serialize window.atOptions cleanly without key collisions or duplicate scripts', async () => {
  resetAdsterraLoaderStateForTests();

  const observedAtOptionsPerScript: Array<{
    src: string;
    containerId: string;
    atOptions: Record<string, unknown>;
  }> = [];
  const createdScripts: any[] = [];

  const makeContainer = (id: string) => {
    const children: any[] = [];
    const attrs: Record<string, string> = {};
    return {
      id,
      isConnected: true,
      children,
      setAttribute(k: string, v: string) {
        attrs[k] = v;
      },
      getAttribute(k: string) {
        return attrs[k];
      },
      appendChild(node: any) {
        children.push(node);
        if (node.tagName === 'SCRIPT') {
          observedAtOptionsPerScript.push({
            src: node.src,
            containerId: id,
            atOptions: { ...((globalThis as any).window.atOptions || {}) }
          });
        }
      },
      replaceChildren() {
        children.length = 0;
      }
    } as unknown as HTMLElement;
  };

  const fakeDoc = {
    head: { appendChild() {} },
    createElement(tag: string) {
      const attrs: Record<string, string> = {};
      const node: any = {
        tagName: tag.toUpperCase(),
        id: '',
        src: '',
        referrerPolicy: '',
        setAttribute(k: string, v: string) {
          attrs[k] = v;
        },
        getAttribute(k: string) {
          return attrs[k];
        }
      };
      if (tag === 'script') createdScripts.push(node);
      return node;
    },
    querySelector(selector: string) {
      for (const s of createdScripts) {
        if (s.src && selector.includes(s.src)) return s;
      }
      return null;
    }
  };

  const prevWin = (globalThis as any).window;
  const prevDoc = (globalThis as any).document;
  (globalThis as any).window = {};
  (globalThis as any).document = fakeDoc;

  try {
    const cfg = resolveAdNetworkConfig({});
    const eligibleArena = evaluateAdEligibility({
      pathname: '/arena',
      currentTab: 'arena',
      activeCompetitionsCount: 1,
      consentState: GRANTED_CONSENT
    });

    const unit2 = resolvePlacementAssignment('community_between_sections', cfg, ELIGIBLE_COMMUNITY).adsterraZone!;
    const unit3 = resolvePlacementAssignment('arena_discovery_banner', cfg, eligibleArena, {
      isDesktopViewport: false
    }).adsterraZone!;
    const unit4 = resolvePlacementAssignment('arena_discovery_banner', cfg, eligibleArena, {
      isDesktopViewport: true
    }).adsterraZone!;

    const c2 = makeContainer(unit2.containerId);
    const c3 = makeContainer(unit3.containerId);
    const c4 = makeContainer(unit4.containerId);

    // Fire all 3 atOptions banner units concurrently
    const p2 = mountAdsterraPlacement({
      containerEl: c2,
      placement: 'community_between_sections',
      zone: unit2,
      decision: ELIGIBLE_COMMUNITY,
      enabled: true
    });
    const p3 = mountAdsterraPlacement({
      containerEl: c3,
      placement: 'arena_discovery_banner',
      zone: unit3,
      decision: eligibleArena,
      enabled: true
    });
    const p4 = mountAdsterraPlacement({
      containerEl: c4,
      placement: 'arena_discovery_banner',
      zone: unit4,
      decision: eligibleArena,
      enabled: true
    });

    // Wait a microtask tick for the first locked task to execute
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(createdScripts.length, 1);
    assert.equal(observedAtOptionsPerScript[0].atOptions.key, REAL_ADSTERRA_BANNER_300X250_KEY);
    assert.equal(observedAtOptionsPerScript[0].atOptions.width, 300);
    assert.equal(observedAtOptionsPerScript[0].atOptions.height, 250);

    // Complete script 1 -> mutex releases to script 2 (320x50)
    createdScripts[0].onload();
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(createdScripts.length, 2);
    assert.equal(observedAtOptionsPerScript[1].atOptions.key, REAL_ADSTERRA_BANNER_320X50_KEY);
    assert.equal(observedAtOptionsPerScript[1].atOptions.width, 320);
    assert.equal(observedAtOptionsPerScript[1].atOptions.height, 50);

    // Complete script 2 -> mutex releases to script 3 (728x90)
    createdScripts[1].onload();
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(createdScripts.length, 3);
    assert.equal(observedAtOptionsPerScript[2].atOptions.key, REAL_ADSTERRA_BANNER_728X90_KEY);
    assert.equal(observedAtOptionsPerScript[2].atOptions.width, 728);
    assert.equal(observedAtOptionsPerScript[2].atOptions.height, 90);

    // Complete script 3
    createdScripts[2].onload();
    const results = await Promise.all([p2, p3, p4]);
    assert.deepEqual(results, [true, true, true]);

    // Re-mounting Unit 2 must NOT inject a duplicate script tag
    const p2Dup = await mountAdsterraPlacement({
      containerEl: makeContainer(unit2.containerId),
      placement: 'community_between_sections',
      zone: unit2,
      decision: ELIGIBLE_COMMUNITY,
      enabled: true
    });
    assert.equal(p2Dup, true);
    assert.equal(createdScripts.length, 3);
  } finally {
    (globalThis as any).window = prevWin;
    (globalThis as any).document = prevDoc;
  }
});

test('9. SPA transition from Home to Arena Hub (pre-pushState) and Arena aliases resolve cleanly without blocked_unknown_route', () => {
  const prePushStateArena = evaluateAdEligibility({
    pathname: '/',
    currentTab: 'arena',
    activeCompetitionsCount: 2,
    consentState: GRANTED_CONSENT
  });
  assert.equal(prePushStateArena.eligible, true);
  assert.equal(prePushStateArena.reason, 'eligible_arena_hub');

  const compAlias = evaluateAdEligibility({
    pathname: '/competitions',
    currentTab: 'arena',
    activeCompetitionsCount: 2,
    consentState: GRANTED_CONSENT
  });
  assert.equal(compAlias.eligible, true);
  assert.equal(compAlias.reason, 'eligible_arena_hub');

  const upcomingDetail = evaluateAdEligibility({
    pathname: '/',
    currentTab: 'arena',
    activeCompetitionsCount: 2,
    selectedCompetitionStatus: 'upcoming',
    selectedCompetitionHasEntries: false,
    consentState: GRANTED_CONSENT
  });
  assert.equal(upcomingDetail.eligible, false);
  assert.equal(upcomingDetail.reason, 'blocked_upcoming_competition');
});

test('10. Allow Advertising activates Consent Mode + Adsterra/AdSense in non-CMP regions while preserving EEA/UK privacy denial', () => {
  const prevWin = (globalThis as any).window;
  const prevDoc = (globalThis as any).document;
  const prevTZ = Intl.DateTimeFormat;

  const storage = new Map<string, string>();
  const gtagCalls: unknown[][] = [];
  const dispatchedEvents: string[] = [];
  const headScripts: any[] = [];

  const mockWindow: any = {
    localStorage: {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => storage.set(k, v)
    },
    dataLayer: [],
    gtag: (...args: unknown[]) => gtagCalls.push(args),
    adsbygoogle: [],
    dispatchEvent: (ev: { type?: string }) => {
      dispatchedEvents.push(ev?.type || 'unknown');
      return true;
    }
  };
  const mockDoc: any = {
    documentElement: { dataset: {} },
    head: {
      appendChild: (node: any) => headScripts.push(node)
    },
    createElement: (tag: string) => {
      const attrs: Record<string, string> = {};
      return {
        tagName: tag.toUpperCase(),
        src: '',
        setAttribute: (k: string, v: string) => { attrs[k] = v; },
        getAttribute: (k: string) => attrs[k]
      };
    },
    querySelector: () => null
  };

  (globalThis as any).window = mockWindow;
  (globalThis as any).document = mockDoc;

  try {
    // A. Non-CMP region (Africa/Johannesburg): unset starts denied -> Allow Advertising activates ads
    (Intl as any).DateTimeFormat = () => ({ resolvedOptions: () => ({ timeZone: 'Africa/Johannesburg' }) });

    const beforeDecision = evaluateAdEligibility({
      pathname: '/arena',
      currentTab: 'arena',
      activeCompetitionsCount: 2,
      consentState: getCurrentConsentState(false)
    });
    assert.equal(beforeDecision.eligible, false);
    assert.equal(beforeDecision.reason, 'blocked_consent_unset');

    saveConsentDecision('granted', true);
    assert.equal(storage.get('creatorx_cookie_consent'), 'granted');
    assert.ok(dispatchedEvents.includes(CONSENT_UPDATED_EVENT));

    const lastConsentCall = gtagCalls[gtagCalls.length - 1] as [string, string, Record<string, string>];
    assert.equal(lastConsentCall[0], 'consent');
    assert.equal(lastConsentCall[1], 'update');
    assert.equal(lastConsentCall[2].ad_storage, 'granted');
    assert.equal(lastConsentCall[2].analytics_storage, 'denied');

    const afterAllowConsent = getCurrentConsentState(true);
    const afterArenaDecision = applyAdSenseRoutePolicy({
      pathname: '/arena',
      currentTab: 'arena',
      activeCompetitionsCount: 2,
      consentState: afterAllowConsent
    });
    assert.equal(afterArenaDecision.eligible, true);
    assert.equal(afterArenaDecision.allowAdScriptLoad, true);
    assert.equal(mockWindow.adsbygoogle.pauseAdRequests, 0);

    const cfg = resolveAdNetworkConfig({});
    const arenaAssign = resolvePlacementAssignment('arena_discovery_banner', cfg, afterArenaDecision, {
      isDesktopViewport: false
    });
    assert.equal(arenaAssign.activeNetwork, 'adsterra');
    assert.equal(arenaAssign.adsterraZone?.atOptionsKey, REAL_ADSTERRA_BANNER_320X50_KEY);

    // Essential Only revokes consent back to denied
    saveConsentDecision('essential', false);
    const essentialCall = gtagCalls[gtagCalls.length - 1] as [string, string, Record<string, string>];
    assert.equal(essentialCall[2].ad_storage, 'denied');
    const essentialDecision = evaluateAdEligibility({
      pathname: '/guides/getting-started',
      currentTab: 'guides',
      selectedGuide: { slug: 'getting-started', sectionsCount: 3, wordCount: 400 },
      consentState: getCurrentConsentState(false)
    });
    assert.equal(essentialDecision.eligible, false);
    assert.equal(essentialDecision.reason, 'blocked_consent_denied');

    // B. CMP-required region (Europe/London): Allow Advertising preserves privacy block without certified CMP
    (Intl as any).DateTimeFormat = () => ({ resolvedOptions: () => ({ timeZone: 'Europe/London' }) });
    saveConsentDecision('granted', false);
    const eeaConsentCall = gtagCalls[gtagCalls.length - 1] as [string, string, Record<string, string>];
    assert.equal(eeaConsentCall[2].ad_storage, 'denied');

    const eeaDecision = evaluateAdEligibility({
      pathname: '/arena',
      currentTab: 'arena',
      activeCompetitionsCount: 2,
      consentState: getCurrentConsentState(false)
    });
    assert.equal(eeaDecision.eligible, false);
    assert.equal(eeaDecision.reason, 'blocked_cmp_required');
  } finally {
    (Intl as any).DateTimeFormat = prevTZ;
    (globalThis as any).window = prevWin;
    (globalThis as any).document = prevDoc;
  }
});

test('11. Friendly iframe renders Units 2/3/4 cleanly and partner eligibility respects consent while decoupling Google CMP/empty-feed rules', async () => {
  resetAdsterraLoaderStateForTests();
  const cfg = resolveAdNetworkConfig({});

  // A. Consent denied/unset still blocks BOTH AdSense and Adsterra
  const eeaConsent: AdConsentState = {
    decision: 'granted',
    personalizedAds: true,
    cmpRequiredRegion: true,
    hasCertifiedCmpConsent: false
  };
  const unsetConsent: AdConsentState = {
    decision: 'unset',
    personalizedAds: false,
    cmpRequiredRegion: false,
    hasCertifiedCmpConsent: false
  };

  const unsetAdsense = evaluateAdEligibility({
    pathname: '/guides',
    currentTab: 'guides',
    hasGenuinePublisherContent: true,
    consentState: unsetConsent
  });
  const unsetPartner = evaluatePartnerAdEligibility(
    {
      pathname: '/guides',
      currentTab: 'guides',
      hasGenuinePublisherContent: true,
      consentState: unsetConsent
    },
    unsetAdsense
  );
  assert.equal(unsetAdsense.eligible, false);
  assert.equal(unsetPartner.eligible, false);
  assert.equal(unsetPartner.reason, 'blocked_consent_unset');
  assert.equal(
    resolvePlacementAssignment('guides_article_inline', cfg, unsetAdsense, undefined, unsetPartner).activeNetwork,
    null
  );

  // B. EEA/UK/privacy-masked timezone + explicit opt-in consent: AdSense stays blocked (no TCF CMP), Adsterra renders non-personalized
  const eeaArenaAdsense = evaluateAdEligibility({
    pathname: '/arena',
    currentTab: 'arena',
    activeCompetitionsCount: 1,
    consentState: eeaConsent
  });
  const eeaArenaPartner = evaluatePartnerAdEligibility(
    {
      pathname: '/arena',
      currentTab: 'arena',
      activeCompetitionsCount: 1,
      consentState: eeaConsent
    },
    eeaArenaAdsense
  );
  assert.equal(eeaArenaAdsense.eligible, false);
  assert.equal(eeaArenaAdsense.reason, 'blocked_cmp_required');
  assert.equal(eeaArenaPartner.eligible, true);
  assert.equal(eeaArenaPartner.allowPersonalizedAds, false);

  const arenaAssign = resolvePlacementAssignment(
    'arena_discovery_banner',
    cfg,
    eeaArenaAdsense,
    { isDesktopViewport: true },
    eeaArenaPartner
  );
  assert.equal(arenaAssign.activeNetwork, 'adsterra');
  assert.equal(arenaAssign.adsterraZone?.atOptionsKey, REAL_ADSTERRA_BANNER_728X90_KEY);

  // C. Community with videos=0 and editorial overview keeps AdSense blocked while enabling Adsterra Unit 2 (300x250)
  const emptyCommAdsense = evaluateAdEligibility({
    pathname: '/community',
    currentTab: 'community',
    communityItemsCount: 0,
    hasGenuinePublisherContent: true,
    consentState: GRANTED_CONSENT
  });
  const emptyCommPartner = evaluatePartnerAdEligibility(
    {
      pathname: '/community',
      currentTab: 'community',
      communityItemsCount: 0,
      hasGenuinePublisherContent: true,
      consentState: GRANTED_CONSENT
    },
    emptyCommAdsense
  );
  assert.equal(emptyCommAdsense.eligible, false);
  assert.equal(emptyCommAdsense.reason, 'blocked_empty_community');
  assert.equal(emptyCommPartner.eligible, true);
  assert.equal(emptyCommPartner.reason, 'eligible_community_editorial');

  const commAssign = resolvePlacementAssignment(
    'community_between_sections',
    cfg,
    emptyCommAdsense,
    undefined,
    emptyCommPartner
  );
  assert.equal(commAssign.activeNetwork, 'adsterra');
  assert.equal(commAssign.adsterraZone?.atOptionsKey, REAL_ADSTERRA_BANNER_300X250_KEY);

  // D. Friendly iframe writes isolated atOptions + exact script URL via doc.open/write/close & updates creative readiness
  const writtenFrames: Array<{ html: string; closed: boolean; attrs: Record<string, string> }> = [];
  const creativeStates: boolean[] = [];

  const prevWin = (globalThis as any).window;
  const prevDoc = (globalThis as any).document;
  (globalThis as any).window = {};
  (globalThis as any).document = {
    createElement(tag: string) {
      const attrs: Record<string, string> = {};
      if (tag === 'iframe') {
        const record = { html: '', closed: false, attrs };
        const listeners: Record<string, Array<() => void>> = {};
        const fakeScriptNode = {
          addEventListener(ev: string, fn: () => void) {
            listeners[ev] = listeners[ev] || [];
            listeners[ev].push(fn);
          }
        };
        const fakeBody = {
          querySelectorAll() {
            return [{ tagName: 'IMG', getBoundingClientRect: () => ({ width: 300, height: 250 }) }];
          }
        };
        const frameDoc: any = {
          body: fakeBody,
          open() {
            record.html = '';
          },
          write(chunk: string) {
            record.html += chunk;
          },
          close() {
            record.closed = true;
            writtenFrames.push(record);
          },
          querySelector() {
            return fakeScriptNode;
          },
          __triggerLoad() {
            (listeners.load || []).forEach((fn) => fn());
          }
        };
        return {
          tagName: 'IFRAME',
          style: { cssText: '' },
          setAttribute(k: string, v: string) {
            attrs[k] = v;
          },
          getAttribute(k: string) {
            return attrs[k];
          },
          contentDocument: frameDoc
        };
      }
      const divChildren: any[] = [];
      return {
        tagName: tag.toUpperCase(),
        children: divChildren,
        style: { cssText: '' },
        setAttribute(k: string, v: string) {
          attrs[k] = v;
        },
        replaceChildren() {
          divChildren.length = 0;
        },
        appendChild(node: any) {
          divChildren.push(node);
        },
        querySelector() {
          return null;
        }
      };
    }
  };

  try {
    const containerChildren: any[] = [];
    const hostContainer = {
      id: '',
      children: containerChildren,
      setAttribute() {},
      replaceChildren() {
        containerChildren.length = 0;
      },
      appendChild(node: any) {
        containerChildren.push(node);
      },
      querySelector() {
        return null;
      }
    } as unknown as HTMLElement;

    const ok = await mountAdsterraPlacement({
      containerEl: hostContainer,
      placement: 'community_between_sections',
      zone: commAssign.adsterraZone!,
      decision: emptyCommPartner,
      enabled: true,
      onCreativeState: (hasCreative) => creativeStates.push(hasCreative)
    });

    assert.equal(ok, true);
    assert.equal(writtenFrames.length, 1);
    assert.equal(writtenFrames[0].closed, true);
    assert.ok(writtenFrames[0].html.includes(`"key":"${REAL_ADSTERRA_BANNER_300X250_KEY}"`));
    assert.ok(writtenFrames[0].html.includes('"height":250'));
    assert.ok(writtenFrames[0].html.includes('"width":300'));
    assert.ok(writtenFrames[0].html.includes(`src="${REAL_ADSTERRA_BANNER_300X250_SCRIPT_URL}"`));

    // Trigger inner iframe script load to verify creative readiness callback fires true
    const targetDiv = containerChildren[0] as any;
    assert.equal(targetDiv.style.width, '100%');
    assert.equal(targetDiv.style.minHeight, '250px');
    const hostedIframe = targetDiv.tagName === 'IFRAME' ? targetDiv : targetDiv.children[0];
    hostedIframe.contentDocument.__triggerLoad();
    assert.ok(creativeStates.includes(true));
  } finally {
    (globalThis as any).window = prevWin;
    (globalThis as any).document = prevDoc;
  }
});

test('12. Returning visits persist choice via localStorage + cookie backup, openCookieSettings dispatches cleanly, and SPA tab transitions beat stale paths', () => {
  const prevWin = (globalThis as any).window;
  const prevDoc = (globalThis as any).document;

  let cookieJar = '';
  const storage = new Map<string, string>();
  const dispatched: string[] = [];

  (globalThis as any).window = {
    location: { protocol: 'https:' },
    localStorage: {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => storage.set(k, v)
    },
    dataLayer: [],
    gtag: () => {},
    dispatchEvent: (ev: { type?: string }) => {
      dispatched.push(ev?.type || '');
      return true;
    }
  };
  (globalThis as any).document = {
    get cookie() {
      return cookieJar;
    },
    set cookie(v: string) {
      cookieJar = String(v).split(';')[0];
    }
  };

  try {
    // Allow Advertising writes both localStorage & essential cookie backup
    saveConsentDecision('granted', true);
    assert.equal(storage.get('creatorx_cookie_consent'), 'granted');
    assert.equal(cookieJar, 'creatorx_cookie_consent=granted');
    assert.equal(readStoredConsentDecision(), 'granted');

    // Even if localStorage is cleared on a returning visit, cookie backup keeps choice
    storage.clear();
    assert.equal(readStoredConsentDecision(), 'granted');

    // Switching to Essential Only revokes both & blocks ad loading cleanly
    saveConsentDecision('essential', false);
    assert.equal(cookieJar, 'creatorx_cookie_consent=essential');
    assert.equal(readStoredConsentDecision(), 'essential');

    // Cookie settings link event fires cleanly
    openCookieSettings();
    assert.ok(dispatched.includes(OPEN_COOKIE_SETTINGS_EVENT));

    // Pre-pushState SPA transition from /guides/article -> Arena tab resolves Arena Hub immediately
    const guideToArena = evaluateAdEligibility({
      pathname: '/guides/getting-started',
      currentTab: 'arena',
      activeCompetitionsCount: 1,
      consentState: GRANTED_CONSENT
    });
    assert.equal(guideToArena.eligible, true);
    assert.equal(guideToArena.reason, 'eligible_arena_hub');

    // Decliners NEVER load ads on any page
    const declinedGuide = evaluateAdEligibility({
      pathname: '/guides',
      currentTab: 'guides',
      guidesCount: 5,
      consentState: DENIED_CONSENT
    });
    const declinedPartner = evaluatePartnerAdEligibility(
      {
        pathname: '/guides',
        currentTab: 'guides',
        guidesCount: 5,
        consentState: DENIED_CONSENT
      },
      declinedGuide
    );
    assert.equal(declinedGuide.eligible, false);
    assert.equal(declinedPartner.eligible, false);
    assert.equal(declinedPartner.reason, 'blocked_consent_denied');
  } finally {
    (globalThis as any).window = prevWin;
    (globalThis as any).document = prevDoc;
  }
});

test('13. All 4 consent scenarios enforce AdSense NPA vs Adsterra cookie requirements and persist personalization preference across reloads', async () => {
  const { readStoredPersonalizationDecision, PERSONALIZATION_STORAGE_KEY } = await import(
    '../src/services/adSenseManager'
  );

  const prevWin = (globalThis as any).window;
  const prevDoc = (globalThis as any).document;
  const prevTZ = Intl.DateTimeFormat;

  const storage = new Map<string, string>();
  const cookies = new Map<string, string>();
  const gtagCalls: unknown[][] = [];

  (globalThis as any).window = {
    location: { protocol: 'https:' },
    localStorage: {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => storage.set(k, v)
    },
    dataLayer: [],
    gtag: (...args: unknown[]) => gtagCalls.push(args),
    adsbygoogle: [],
    dispatchEvent: () => true
  };
  (globalThis as any).document = {
    get cookie() {
      return Array.from(cookies.entries())
        .map(([k, v]) => `${k}=${v}`)
        .join('; ');
    },
    set cookie(v: string) {
      const pair = String(v).split(';')[0];
      const eq = pair.indexOf('=');
      if (eq !== -1) cookies.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
    }
  };

  try {
    (Intl as any).DateTimeFormat = () => ({ resolvedOptions: () => ({ timeZone: 'Africa/Johannesburg' }) });

    const cfg = resolveAdNetworkConfig({
      VITE_ADSENSE_SLOT_GUIDES: '5544332211'
    });
    const baseInput = {
      pathname: '/guides',
      currentTab: 'guides',
      guidesCount: 5
    };

    // D. Unset — both AdSense and Adsterra blocked
    const stateD = getCurrentConsentState(false);
    assert.equal(stateD.decision, 'unset');
    const adsenseD = evaluateAdEligibility({ ...baseInput, consentState: stateD });
    const partnerD = evaluatePartnerAdEligibility({ ...baseInput, consentState: stateD }, adsenseD);
    assert.equal(adsenseD.eligible, false);
    assert.equal(partnerD.eligible, false);
    assert.equal(adsenseD.reason, 'blocked_consent_unset');
    assert.equal(partnerD.reason, 'blocked_consent_unset');

    // A. Accept All — persists BOTH keys; even if caller passes personalizedAdsPref=false after reload, stored 'granted' wins
    saveConsentDecision('granted', true);
    assert.equal(storage.get('creatorx_cookie_consent'), 'granted');
    assert.equal(storage.get(PERSONALIZATION_STORAGE_KEY), 'granted');
    assert.equal(readStoredPersonalizationDecision(), true);

    const stateAReloaded = getCurrentConsentState(false);
    assert.equal(stateAReloaded.decision, 'granted');
    assert.equal(stateAReloaded.personalizedAds, true);
    const adsenseA = evaluateAdEligibility({ ...baseInput, consentState: stateAReloaded });
    const partnerA = evaluatePartnerAdEligibility({ ...baseInput, consentState: stateAReloaded }, adsenseA);
    assert.equal(adsenseA.eligible, true);
    assert.equal(adsenseA.allowPersonalizedAds, true);
    assert.equal(partnerA.eligible, true);

    // B. Reject Personalized / Non-Personalized Only — AdSense serves contextual NPA; Adsterra stays blocked
    saveConsentDecision('granted', false);
    assert.equal(storage.get('creatorx_cookie_consent'), 'granted');
    assert.equal(storage.get(PERSONALIZATION_STORAGE_KEY), 'denied');
    assert.equal(readStoredPersonalizationDecision(), false);

    const lastCallB = gtagCalls[gtagCalls.length - 1] as [string, string, Record<string, string>];
    assert.equal(lastCallB[2].ad_storage, 'granted');
    assert.equal(lastCallB[2].ad_user_data, 'denied');
    assert.equal(lastCallB[2].ad_personalization, 'denied');

    const stateB = getCurrentConsentState(true);
    assert.equal(stateB.decision, 'granted');
    assert.equal(stateB.personalizedAds, false);
    const adsenseB = evaluateAdEligibility({ ...baseInput, consentState: stateB });
    const partnerB = evaluatePartnerAdEligibility({ ...baseInput, consentState: stateB }, adsenseB);
    assert.equal(adsenseB.eligible, true);
    assert.equal(adsenseB.allowPersonalizedAds, false);
    assert.equal(partnerB.eligible, false);
    assert.equal(partnerB.reason, 'blocked_partner_no_non_personalized_mode');
    const guidesAssignB = resolvePlacementAssignment('guides_article_inline', cfg, adsenseB, undefined, partnerB);
    assert.equal(guidesAssignB.activeNetwork, 'adsense');
    const commAssignB = resolvePlacementAssignment('community_between_sections', cfg, adsenseB, undefined, partnerB);
    assert.equal(commAssignB.activeNetwork, null);

    // C. Reject All Optional Advertising (Essential Only) — both AdSense and Adsterra blocked
    saveConsentDecision('essential', false);
    const stateC = getCurrentConsentState(false);
    const adsenseC = evaluateAdEligibility({ ...baseInput, consentState: stateC });
    const partnerC = evaluatePartnerAdEligibility({ ...baseInput, consentState: stateC }, adsenseC);
    assert.equal(adsenseC.eligible, false);
    assert.equal(partnerC.eligible, false);
    assert.equal(adsenseC.reason, 'blocked_consent_denied');
    assert.equal(partnerC.reason, 'blocked_consent_denied');

    // Cookie backup survives localStorage wipe
    storage.clear();
    assert.equal(readStoredConsentDecision(), 'essential');
    assert.equal(readStoredPersonalizationDecision(), false);

    // EEA/UK/CH without certified CMP — even attempting ('granted', true) keeps both AdSense and Adsterra blocked
    (Intl as any).DateTimeFormat = () => ({ resolvedOptions: () => ({ timeZone: 'Europe/London' }) });
    saveConsentDecision('granted', true);
    const stateEea = getCurrentConsentState(true);
    assert.equal(stateEea.cmpRequiredRegion, true);
    assert.equal(stateEea.personalizedAds, false);
    const adsenseEea = evaluateAdEligibility({ ...baseInput, consentState: stateEea });
    const partnerEea = evaluatePartnerAdEligibility({ ...baseInput, consentState: stateEea }, adsenseEea);
    assert.equal(adsenseEea.eligible, false);
    assert.equal(adsenseEea.reason, 'blocked_cmp_required');
    assert.equal(partnerEea.eligible, false);
    assert.equal(partnerEea.reason, 'blocked_partner_no_non_personalized_mode');
  } finally {
    (Intl as any).DateTimeFormat = prevTZ;
    (globalThis as any).window = prevWin;
    (globalThis as any).document = prevDoc;
  }
});


