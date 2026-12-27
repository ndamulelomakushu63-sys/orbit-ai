import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearRegisteredFutureAdNetworks,
  isValidAdsterraScriptUrl,
  registerFutureAdNetwork,
  resolveAdNetworkConfig,
  resolvePlacementAssignment,
  shouldLoadAdSenseForPage
} from '../src/services/adNetworkConfig';
import { AdConsentState, evaluateAdEligibility } from '../src/services/adEligibility';
import {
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

test('1. Default configuration preserves AdSense, keeps Adsterra & popunders disabled', () => {
  clearRegisteredFutureAdNetworks();
  const cfg = resolveAdNetworkConfig({});
  assert.equal(cfg.primaryMode, 'adsense');
  assert.equal(cfg.adsense.enabled, true);
  assert.equal(cfg.adsense.clientId, 'ca-pub-4390078695601187');
  assert.equal(cfg.adsterra.enabled, false);
  assert.equal(cfg.adsterra.allowPopunder, false);
  assert.equal(shouldLoadAdSenseForPage(cfg), true);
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

  // Auto mode falls back cleanly to Adsterra when no manual AdSense slot is configured
  const autoCfg = resolveAdNetworkConfig({
    VITE_PRIMARY_AD_NETWORK: 'auto',
    VITE_ADSENSE_ENABLED: 'true',
    VITE_ADSTERRA_ENABLED: 'true',
    VITE_ADSTERRA_BANNER_SCRIPT_URL: 'https://cdn.adsterra-example.com/banner/invoke.js'
  });
  const autoAssign = resolvePlacementAssignment('community_between_sections', autoCfg, ELIGIBLE_COMMUNITY);
  assert.equal(autoAssign.activeNetwork, 'adsterra');
  assert.equal(autoAssign.adsenseSlot, undefined);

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

test('3. Adsterra script URL validation rejects insecure, malformed, local, and placeholder URLs', () => {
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

test('5. Prohibited or reported content fails closed for both AdSense and Adsterra', () => {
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

  const cfg = resolveAdNetworkConfig({
    VITE_PRIMARY_AD_NETWORK: 'adsterra',
    VITE_ADSTERRA_ENABLED: 'true',
    VITE_ADSTERRA_BANNER_SCRIPT_URL: 'https://cdn.adsterra-example.com/banner/invoke.js'
  });
  const blockedAssign = resolvePlacementAssignment('community_between_sections', cfg, reportedDecision);
  assert.equal(blockedAssign.activeNetwork, null);
  assert.equal(blockedAssign.reason, 'blocked_prohibited_or_reported_content');
});

test('6. mountAdsterraPlacement enforces eligibility/consent and prevents duplicate native scripts', async () => {
  resetAdsterraLoaderStateForTests();

  const makeContainer = () => {
    const children: any[] = [];
    return {
      children,
      appendChild(node: any) {
        children.push(node);
      },
      replaceChildren() {
        children.length = 0;
      }
    } as unknown as HTMLElement & { children: any[] };
  };

  const createdScripts: any[] = [];
  const fakeDoc = {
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
      for (const s of createdScripts) {
        if (selector.includes(s.src) && s.getAttribute('data-creatorx-adsterra') === 'true') {
          return s;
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
    const container = makeContainer();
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
        scriptUrl: 'https://cdn.adsterra-example.com/native/invoke.js',
        containerId: 'container-native-1',
        format: 'native'
      },
      decision: deniedDecision,
      enabled: true
    });
    assert.equal(deniedMount, false);
    assert.equal(createdScripts.length, 0);

    // Valid eligible + consented native mount triggers onload cleanly once
    const p1 = mountAdsterraPlacement({
      containerEl: container,
      placement: 'guides_article_inline',
      zone: {
        scriptUrl: 'https://cdn.adsterra-example.com/native/invoke.js',
        containerId: 'container-native-1',
        format: 'native'
      },
      decision: ELIGIBLE_COMMUNITY,
      enabled: true
    });
    assert.equal(createdScripts.length, 1);
    createdScripts[0].onload();
    assert.equal(await p1, true);

    // Second mount for same native script must not inject duplicate script tag
    const p2 = await mountAdsterraPlacement({
      containerEl: container,
      placement: 'guides_article_inline',
      zone: {
        scriptUrl: 'https://cdn.adsterra-example.com/native/invoke.js',
        containerId: 'container-native-1',
        format: 'native'
      },
      decision: ELIGIBLE_COMMUNITY,
      enabled: true
    });
    assert.equal(p2, true);
    assert.equal(createdScripts.length, 1);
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
