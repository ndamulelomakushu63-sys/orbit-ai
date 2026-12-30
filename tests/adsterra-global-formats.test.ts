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
  isValidAdsterraScriptUrl,
  resolveAdNetworkConfig
} from '../src/services/adNetworkConfig';
import {
  AdConsentState,
  evaluateAdEligibility,
  evaluatePartnerAdEligibility
} from '../src/services/adEligibility';
import {
  REAL_ADSTERRA_POPUNDER_SCRIPT_URL,
  REAL_ADSTERRA_SOCIAL_BAR_SCRIPT_URL,
  ensureAdsterraGlobalFormatLoaded,
  ensureAdsterraGlobalFormats,
  resetAdsterraLoaderStateForTests
} from '../src/services/adsterraManager';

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

const UNSET_CONSENT: AdConsentState = {
  decision: 'unset',
  personalizedAds: false,
  cmpRequiredRegion: false,
  hasCertifiedCmpConsent: false
};

const NON_PERSONALIZED_CONSENT: AdConsentState = {
  decision: 'granted',
  personalizedAds: false,
  cmpRequiredRegion: false,
  hasCertifiedCmpConsent: false
};

function createFakeDom() {
  const headScripts: Array<{
    tagName: string;
    src: string;
    async: boolean;
    attrs: Record<string, string>;
    setAttribute: (k: string, v: string) => void;
    getAttribute: (k: string) => string | undefined;
  }> = [];

  const fakeWindow: Record<string, any> = {};
  const fakeDoc = {
    head: {
      appendChild(node: any) {
        headScripts.push(node);
      }
    },
    createElement(tag: string) {
      const attrs: Record<string, string> = {};
      return {
        tagName: tag.toUpperCase(),
        src: '',
        async: false,
        attrs,
        setAttribute(k: string, v: string) {
          attrs[k] = v;
        },
        getAttribute(k: string) {
          return attrs[k];
        }
      };
    },
    querySelector(selector: string) {
      for (const s of headScripts) {
        if (s.src && selector.includes(`src="${s.src}"`)) {
          return s;
        }
      }
      return null;
    }
  };

  return { headScripts, fakeWindow, fakeDoc };
}

test('1. Exact Popunder and Social Bar script URLs are preserved and pass HTTPS validation', () => {
  assert.equal(
    REAL_ADSTERRA_POPUNDER_SCRIPT_URL,
    'https://afders.org/1/cf9f61312542c87df895f5c24f3ed4e4'
  );
  assert.equal(
    REAL_ADSTERRA_SOCIAL_BAR_SCRIPT_URL,
    'https://bicea.org/14/874199586f18cc8fbdd8b6456ea1b730'
  );
  assert.equal(isValidAdsterraScriptUrl(REAL_ADSTERRA_POPUNDER_SCRIPT_URL), true);
  assert.equal(isValidAdsterraScriptUrl(REAL_ADSTERRA_SOCIAL_BAR_SCRIPT_URL), true);
});

test('2. Popunder and Social Bar load with exact data-cfasync="false" strictly once across re-renders, navigation, and HMR', () => {
  const prevWin = (globalThis as any).window;
  const prevDoc = (globalThis as any).document;
  const { headScripts, fakeWindow, fakeDoc } = createFakeDom();
  (globalThis as any).window = fakeWindow;
  (globalThis as any).document = fakeDoc;

  try {
    resetAdsterraLoaderStateForTests();

    const eligibleInput = {
      pathname: '/community',
      currentTab: 'community',
      communityItemsCount: 10,
      hasGenuinePublisherContent: true,
      consentState: GRANTED_CONSENT
    };
    const partnerDecision = evaluatePartnerAdEligibility(
      eligibleInput,
      evaluateAdEligibility(eligibleInput)
    );
    assert.equal(partnerDecision.eligible, true);

    // First load injects exactly 1 Popunder and 1 Social Bar script
    const first = ensureAdsterraGlobalFormats(partnerDecision, true);
    assert.deepEqual(first, { popunder: true, socialBar: true });
    assert.equal(headScripts.length, 2);

    assert.equal(headScripts[0].src, 'https://afders.org/1/cf9f61312542c87df895f5c24f3ed4e4');
    assert.equal(headScripts[0].getAttribute('data-cfasync'), 'false');
    assert.equal(headScripts[0].getAttribute('data-adsterra-format'), 'popunder');
    assert.equal(headScripts[0].async, true);

    assert.equal(headScripts[1].src, 'https://bicea.org/14/874199586f18cc8fbdd8b6456ea1b730');
    assert.equal(headScripts[1].getAttribute('data-cfasync'), 'false');
    assert.equal(headScripts[1].getAttribute('data-adsterra-format'), 'social_bar');
    assert.equal(headScripts[1].async, true);

    // Repeated calls (React StrictMode double-mount / SPA navigation) inject nothing new
    const second = ensureAdsterraGlobalFormats(partnerDecision, true);
    assert.deepEqual(second, { popunder: false, socialBar: false });
    assert.equal(headScripts.length, 2);

    // Existing DOM script tag prevents duplicate even if called with fresh window registry
    delete fakeWindow.__creatorxAdsterraGlobalLoaded;
    const third = ensureAdsterraGlobalFormatLoaded(
      REAL_ADSTERRA_POPUNDER_SCRIPT_URL,
      'popunder',
      partnerDecision,
      true
    );
    assert.equal(third, false);
    assert.equal(headScripts.length, 2);
  } finally {
    resetAdsterraLoaderStateForTests();
    (globalThis as any).window = prevWin;
    (globalThis as any).document = prevDoc;
  }
});

test('3. Global Adsterra formats respect disabled flag, consent restrictions, and restricted routes', () => {
  const prevWin = (globalThis as any).window;
  const prevDoc = (globalThis as any).document;
  const { headScripts, fakeWindow, fakeDoc } = createFakeDom();
  (globalThis as any).window = fakeWindow;
  (globalThis as any).document = fakeDoc;

  try {
    resetAdsterraLoaderStateForTests();

    const blockedScenarios = [
      {
        label: 'unset consent',
        input: {
          pathname: '/arena',
          currentTab: 'arena',
          activeCompetitionsCount: 1,
          consentState: UNSET_CONSENT
        },
        enabled: true
      },
      {
        label: 'essential/denied consent',
        input: {
          pathname: '/arena',
          currentTab: 'arena',
          activeCompetitionsCount: 1,
          consentState: DENIED_CONSENT
        },
        enabled: true
      },
      {
        label: 'non-personalized only',
        input: {
          pathname: '/community',
          currentTab: 'community',
          communityItemsCount: 6,
          consentState: NON_PERSONALIZED_CONSENT
        },
        enabled: true
      },
      {
        label: 'adsterra disabled',
        input: {
          pathname: '/community',
          currentTab: 'community',
          communityItemsCount: 6,
          consentState: GRANTED_CONSENT
        },
        enabled: false
      },
      {
        label: 'login route',
        input: { pathname: '/login', consentState: GRANTED_CONSENT },
        enabled: true
      },
      {
        label: 'create route',
        input: { pathname: '/create', currentTab: 'create', consentState: GRANTED_CONSENT },
        enabled: true
      },
      {
        label: 'admin route',
        input: { pathname: '/admin', consentState: GRANTED_CONSENT },
        enabled: true
      },
      {
        label: 'mobile route',
        input: { pathname: '/mobile', currentTab: 'mobile', consentState: GRANTED_CONSENT },
        enabled: true
      },
      {
        label: 'privacy policy route',
        input: { pathname: '/privacy', currentTab: 'privacy', consentState: GRANTED_CONSENT },
        enabled: true
      }
    ];

    for (const scenario of blockedScenarios) {
      const partnerDecision = evaluatePartnerAdEligibility(
        scenario.input,
        evaluateAdEligibility(scenario.input)
      );
      const res = ensureAdsterraGlobalFormats(partnerDecision, scenario.enabled);
      assert.deepEqual(res, { popunder: false, socialBar: false }, scenario.label);
    }

    assert.equal(headScripts.length, 0);
  } finally {
    resetAdsterraLoaderStateForTests();
    (globalThis as any).window = prevWin;
    (globalThis as any).document = prevDoc;
  }
});

test('4. Existing 4 Adsterra units, allowPopunder default, and Google AdSense config remain preserved', () => {
  const cfg = resolveAdNetworkConfig({});
  assert.equal(cfg.adsense.enabled, true);
  assert.equal(cfg.adsense.clientId, 'ca-pub-4390078695601187');
  assert.equal(cfg.adsterra.enabled, true);
  assert.equal(cfg.adsterra.allowPopunder, false);

  assert.equal(
    REAL_ADSTERRA_NATIVE_SCRIPT_URL,
    'https://bicea.org/21/aa466d7d801dc68de9433df1e9052b5e'
  );
  assert.equal(
    REAL_ADSTERRA_NATIVE_CONTAINER_ID,
    'container-aa466d7d801dc68de9433df1e9052b5e'
  );
  assert.equal(REAL_ADSTERRA_BANNER_300X250_KEY, 'cfba0089adcceae0530a53133fc6e6ed');
  assert.equal(
    REAL_ADSTERRA_BANNER_300X250_SCRIPT_URL,
    'https://bicea.org/22/cfba0089adcceae0530a53133fc6e6ed'
  );
  assert.equal(REAL_ADSTERRA_BANNER_320X50_KEY, '5a52205379b0ca42eeff5afbc61de9cf');
  assert.equal(
    REAL_ADSTERRA_BANNER_320X50_SCRIPT_URL,
    'https://bicea.org/22/5a52205379b0ca42eeff5afbc61de9cf'
  );
  assert.equal(REAL_ADSTERRA_BANNER_728X90_KEY, '13158d3c288f218a1f9b24dd8288e69b');
  assert.equal(
    REAL_ADSTERRA_BANNER_728X90_SCRIPT_URL,
    'https://bicea.org/22/13158d3c288f218a1f9b24dd8288e69b'
  );
});
