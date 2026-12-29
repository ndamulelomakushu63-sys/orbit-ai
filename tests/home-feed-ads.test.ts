import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { CreatorVideo } from '../src/types';
import { AdConsentState, evaluateAdEligibility, evaluatePartnerAdEligibility } from '../src/services/adEligibility';
import {
  REAL_ADSTERRA_BANNER_300X250_KEY,
  REAL_ADSTERRA_BANNER_300X250_SCRIPT_URL,
  REAL_ADSTERRA_BANNER_320X50_KEY,
  REAL_ADSTERRA_BANNER_320X50_SCRIPT_URL,
  REAL_ADSTERRA_BANNER_728X90_KEY,
  REAL_ADSTERRA_BANNER_728X90_SCRIPT_URL,
  REAL_ADSTERRA_NATIVE_CONTAINER_ID,
  REAL_ADSTERRA_NATIVE_SCRIPT_URL,
  getAdsterraZoneUnitKey,
  resolveAdNetworkConfig,
  resolvePlacementAssignment
} from '../src/services/adNetworkConfig';
import {
  HOME_FEED_ORGANIC_AD_INTERVAL,
  buildHomeFeedAdSlotKey,
  buildHomeFeedSequence,
  getNearestOrganicIndexForFeedItem,
  resolveFeedIndexForOrganicIndex
} from '../src/services/homeFeedAds';

function makeVideos(count: number, startIndex = 1): CreatorVideo[] {
  return Array.from({ length: count }, (_, idx) => {
    const num = startIndex + idx;
    return {
      id: `vid_${num}`,
      creatorId: `creator_${num}`,
      creatorName: `Creator ${num}`,
      creatorUsername: `creator${num}`,
      creatorAvatar: '',
      videoUrl: `https://cdn.example.com/v${num}.mp4`,
      thumbnailUrl: `https://cdn.example.com/t${num}.jpg`,
      caption: `Video #${num}`,
      hashtags: ['creatorx'],
      category: 'general',
      visibility: 'public',
      likesCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      viewsCount: 0,
      durationSeconds: 15,
      createdAt: new Date(1700000000000 + num * 1000).toISOString(),
      isSample: false
    };
  });
}

const GRANTED_CONSENT: AdConsentState = {
  decision: 'granted',
  personalizedAds: true,
  cmpRequiredRegion: false,
  hasCertifiedCmpConsent: false
};

const ESSENTIAL_CONSENT: AdConsentState = {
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

const CMP_RESTRICTED_CONSENT: AdConsentState = {
  decision: 'granted',
  personalizedAds: true,
  cmpRequiredRegion: true,
  hasCertifiedCmpConsent: false
};

test('1. Home Feed shows 0 ads when fewer than 6 organic videos exist', () => {
  assert.equal(HOME_FEED_ORGANIC_AD_INTERVAL, 6);

  for (const count of [0, 1, 3, 5]) {
    const seq = buildHomeFeedSequence(makeVideos(count), { adsEnabled: true });
    assert.equal(seq.length, count);
    assert.equal(
      seq.filter((item) => item.kind === 'ad').length,
      0,
      `Expected 0 ads for ${count} organic videos`
    );
  }
});

test('2. Home Feed inserts ads strictly after every 6th organic video (6, 12, 18) and never counts ads toward interval', () => {
  // Exactly 6 organic videos -> 6 organic followed by 1 ad at index 6
  const seq6 = buildHomeFeedSequence(makeVideos(6), { adsEnabled: true });
  assert.equal(seq6.length, 7);
  assert.deepEqual(
    seq6.map((item) => (item.kind === 'organic' ? item.video.id : item.key)),
    ['vid_1', 'vid_2', 'vid_3', 'vid_4', 'vid_5', 'vid_6', 'home-infeed-ad-after-6']
  );

  // 12 organic videos -> ads strictly after 6th and 12th organic video
  const seq12 = buildHomeFeedSequence(makeVideos(12), { adsEnabled: true });
  assert.equal(seq12.length, 14);
  assert.equal(seq12[6].kind, 'ad');
  assert.equal(seq12[6].kind === 'ad' ? seq12[6].slotNumber : 0, 1);
  assert.equal(seq12[6].kind === 'ad' ? seq12[6].afterOrganicCount : 0, 6);

  // Items 7..12 (indices 7..12) must be organic vid_7..vid_12 because ads do NOT count as organic videos
  for (let offset = 0; offset < 6; offset += 1) {
    const entry = seq12[7 + offset];
    assert.equal(entry.kind, 'organic');
    if (entry.kind === 'organic') {
      assert.equal(entry.video.id, `vid_${7 + offset}`);
      assert.equal(entry.organicIndex, 6 + offset);
    }
  }
  assert.equal(seq12[13].kind, 'ad');
  assert.equal(seq12[13].kind === 'ad' ? seq12[13].slotNumber : 0, 2);
  assert.equal(seq12[13].kind === 'ad' ? seq12[13].afterOrganicCount : 0, 12);

  // 19 organic videos -> ads strictly at 6, 12, and 18 (not 17 or 19)
  const seq19 = buildHomeFeedSequence(makeVideos(19), { adsEnabled: true });
  const adPositions = seq19
    .map((item, seqIdx) => ({ item, seqIdx }))
    .filter((x) => x.item.kind === 'ad');
  assert.equal(adPositions.length, 3);
  assert.deepEqual(
    adPositions.map((x) => ({
      seqIdx: x.seqIdx,
      afterOrganicCount: x.item.kind === 'ad' ? x.item.afterOrganicCount : 0
    })),
    [
      { seqIdx: 6, afterOrganicCount: 6 },
      { seqIdx: 13, afterOrganicCount: 12 },
      { seqIdx: 20, afterOrganicCount: 18 }
    ]
  );
});

test('3. Scrolling backwards/forwards and appending paginated videos preserve stable slot keys without duplicate ads', () => {
  const page1 = makeVideos(8, 1);
  const seqPage1 = buildHomeFeedSequence(page1, { adsEnabled: true });

  // Simulate scrolling to video #7 (index 7 in sequence), back to ad1 (index 6), down to video #8 (index 8)
  assert.equal(seqPage1[6].key, buildHomeFeedAdSlotKey(6));
  assert.equal(getNearestOrganicIndexForFeedItem(seqPage1, 6), 5);
  assert.equal(resolveFeedIndexForOrganicIndex(seqPage1, 6), 7);

  // Append page 2 via infinite scroll (+10 more organic videos -> 18 total)
  const combined = [...page1, ...makeVideos(10, 9)];
  const seqPage2 = buildHomeFeedSequence(combined, { adsEnabled: true });

  // First 9 sequence items (including first ad at index 6) MUST be 100% identical in key and position
  for (let i = 0; i < seqPage1.length; i += 1) {
    assert.equal(seqPage2[i].key, seqPage1[i].key);
    assert.equal(seqPage2[i].kind, seqPage1[i].kind);
  }

  // Unique slot keys: zero duplicates anywhere in the sequence
  const keys = seqPage2.map((x) => x.key);
  assert.equal(new Set(keys).size, keys.length);
  assert.deepEqual(
    seqPage2.filter((x) => x.kind === 'ad').map((x) => x.key),
    ['home-infeed-ad-after-6', 'home-infeed-ad-after-12', 'home-infeed-ad-after-18']
  );
});

test('4. Home Feed placement enforces native-only Adsterra placement (no banner substitution) and supports manual AdSense slot', () => {
  const cfg = resolveAdNetworkConfig({});
  const homeAdsense = evaluateAdEligibility({
    pathname: '/',
    currentTab: 'home',
    publicVideosCount: 18,
    consentState: GRANTED_CONSENT
  });
  const homePartner = evaluatePartnerAdEligibility(
    {
      pathname: '/',
      currentTab: 'home',
      publicVideosCount: 18,
      consentState: GRANTED_CONSENT
    },
    homeAdsense
  );

  // Home feed slots must strictly use Adsterra Native Container Ad (never 300x250/320x50/728x90 banners)
  for (const slotNumber of [1, 2, 3]) {
    const assign = resolvePlacementAssignment(
      'home_feed_infeed',
      cfg,
      homeAdsense,
      { slotNumber, previousUnitKey: null },
      homePartner
    );
    assert.equal(assign.activeNetwork, 'adsterra');
    assert.equal(assign.adsterraZone?.format, 'native');
    assert.equal(assign.adsterraZone?.scriptUrl, REAL_ADSTERRA_NATIVE_SCRIPT_URL);
    assert.equal(assign.adsterraZone?.containerId, REAL_ADSTERRA_NATIVE_CONTAINER_ID);
  }

  // Dedicated native Home Feed zone via env vars is supported alongside Unit 1
  const multiNativeCfg = resolveAdNetworkConfig({
    VITE_ADSTERRA_HOME_FEED_SCRIPT_URL: 'https://bicea.org/21/nativefeedzone999',
    VITE_ADSTERRA_HOME_FEED_CONTAINER_ID: 'container-nativefeedzone999'
  });
  assert.equal(multiNativeCfg.adsterra.homeFeedZones.length, 2);
  assert.ok(multiNativeCfg.adsterra.homeFeedZones.every((z) => z.format === 'native'));

  // When manual AdSense Home Feed slot is configured and consent clears CMP, AdSense takes priority
  const adsenseCfg = resolveAdNetworkConfig({
    VITE_ADSENSE_SLOT_HOME_FEED: '7766554433'
  });
  const adsenseAssign = resolvePlacementAssignment(
    'home_feed_infeed',
    adsenseCfg,
    homeAdsense,
    { slotNumber: 1 },
    homePartner
  );
  assert.equal(adsenseAssign.activeNetwork, 'adsense');
  assert.equal(adsenseAssign.adsenseSlot?.slotId, '7766554433');
});

test('5. Consent enforcement, CMP checks, and unavailable-ad collapsing keep blocked/denied sessions clean', () => {
  const cfg = resolveAdNetworkConfig({});

  for (const consent of [UNSET_CONSENT, ESSENTIAL_CONSENT]) {
    const strict = evaluateAdEligibility({
      pathname: '/',
      currentTab: 'home',
      publicVideosCount: 12,
      consentState: consent
    });
    const partner = evaluatePartnerAdEligibility(
      {
        pathname: '/',
        currentTab: 'home',
        publicVideosCount: 12,
        consentState: consent
      },
      strict
    );
    assert.equal(strict.eligible, false);
    assert.equal(partner.eligible, false);

    const assign = resolvePlacementAssignment(
      'home_feed_infeed',
      cfg,
      strict,
      { slotNumber: 1 },
      partner
    );
    assert.equal(assign.activeNetwork, null);

    const seqNoAds = buildHomeFeedSequence(makeVideos(12), {
      adsEnabled: assign.activeNetwork !== null
    });
    assert.equal(seqNoAds.length, 12);
    assert.equal(seqNoAds.filter((i) => i.kind === 'ad').length, 0);
  }

  // EEA/UK/privacy-masked region without TCF CMP blocks Google AdSense while keeping non-personalized partner rules intact
  const cmpAdsense = evaluateAdEligibility({
    pathname: '/',
    currentTab: 'home',
    publicVideosCount: 12,
    consentState: CMP_RESTRICTED_CONSENT
  });
  const cmpPartner = evaluatePartnerAdEligibility(
    {
      pathname: '/',
      currentTab: 'home',
      publicVideosCount: 12,
      consentState: CMP_RESTRICTED_CONSENT
    },
    cmpAdsense
  );
  assert.equal(cmpAdsense.eligible, false);
  assert.equal(cmpAdsense.reason, 'blocked_cmp_required');
  assert.equal(cmpPartner.eligible, true);
  assert.equal(cmpPartner.allowPersonalizedAds, false);

  // Blocked / unavailable ad slots collapse smoothly without leaving broken empty slots
  const seqCollapsed = buildHomeFeedSequence(makeVideos(12), {
    adsEnabled: true,
    unavailableSlotKeys: new Set(['home-infeed-ad-after-6'])
  });
  assert.equal(seqCollapsed.length, 13);
  assert.deepEqual(
    seqCollapsed.filter((x) => x.kind === 'ad').map((x) => x.key),
    ['home-infeed-ad-after-12']
  );

  // If the native Home Feed zone is blocked by an ad blocker, assignment cleanly returns null (no banner fallback)
  const allBlockedAssign = resolvePlacementAssignment(
    'home_feed_infeed',
    cfg,
    evaluateAdEligibility({
      pathname: '/',
      currentTab: 'home',
      publicVideosCount: 12,
      consentState: GRANTED_CONSENT
    }),
    {
      slotNumber: 1,
      unavailableUnitKeys: new Set([REAL_ADSTERRA_NATIVE_CONTAINER_ID])
    }
  );
  assert.equal(allBlockedAssign.activeNetwork, null);
  assert.equal(allBlockedAssign.reason, 'adsterra_zone_not_configured');
});

test('6. CRITICAL PROTECTION: Arena banner ads (320x50 mobile & 728x90 desktop) remain 100% untouched', () => {
  const cfg = resolveAdNetworkConfig({});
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

  // Arena discovery banner placement in ArenaScreen.tsx must remain intact
  const arenaSource = fs.readFileSync(
    path.join(process.cwd(), 'src', 'screens', 'creatorx', 'ArenaScreen.tsx'),
    'utf8'
  );
  assert.ok(arenaSource.includes('<AdSlot placement="arena_discovery_banner" />'));

  // Home Feed pool must never include any banner unit (300x250, 320x50, 728x90)
  const homePoolKeys = new Set(cfg.adsterra.homeFeedZones.map((z) => getAdsterraZoneUnitKey(z)));
  assert.equal(homePoolKeys.has(REAL_ADSTERRA_BANNER_300X250_KEY), false);
  assert.equal(homePoolKeys.has(REAL_ADSTERRA_BANNER_320X50_KEY), false);
  assert.equal(homePoolKeys.has(REAL_ADSTERRA_BANNER_728X90_KEY), false);
});

test('7. Restored Home Feed UI preserves original CREATOR X + single LIVE header, standalone + Create button, and no extra nav tabs', () => {
  const feedSource = fs.readFileSync(
    path.join(process.cwd(), 'src', 'screens', 'creatorx', 'FeedScreen.tsx'),
    'utf8'
  );
  const topBarSource = fs.readFileSync(
    path.join(process.cwd(), 'src', 'components', 'creatorx', 'HomeTopBar.tsx'),
    'utf8'
  );
  const bottomNavSource = fs.readFileSync(
    path.join(process.cwd(), 'src', 'components', 'creatorx', 'BottomNav.tsx'),
    'utf8'
  );

  // Marketing landing presentation must NOT exist on Home FeedScreen
  assert.equal(feedSource.includes('Short-video platform'), false);
  assert.equal(feedSource.includes('Open Creator Studio'), false);
  assert.equal(feedSource.includes('Read Creator Handbook'), false);

  // FeedScreen opens directly into main creator feed without embedded Community or removed tab switches
  assert.equal(feedSource.includes("feedFilter === 'following'"), false);
  assert.equal(feedSource.includes("feedFilter === 'live'"), false);
  assert.equal(feedSource.includes("feedFilter === 'community'"), false);

  // HomeTopBar must display CREATOR X logo and ONE LIVE indicator, with NO Live | Following | For You | Community nav row
  assert.ok(topBarSource.includes('CREATOR'));
  assert.equal((topBarSource.match(/id="creatorx_home_live_btn"/g) || []).length, 1);
  assert.equal(topBarSource.includes("label: 'Live'"), false);
  assert.equal(topBarSource.includes("label: 'Following'"), false);
  assert.equal(topBarSource.includes("label: 'For You'"), false);
  assert.equal(topBarSource.includes("label: 'Community'"), false);
  assert.equal(topBarSource.includes('creatorx_feed_tab_'), false);

  // BottomNav Create button must be a clean standalone Plus icon without TikTok-style box or red borders
  assert.equal(bottomNavSource.includes('border-x-red-600'), false);
  assert.equal(bottomNavSource.includes('w-11 h-7 rounded-lg'), false);
  assert.ok(bottomNavSource.includes("{ id: 'create', label: 'Create', Icon: Plus }"));

  // BottomNav must preserve exact 5 destinations in order: Home, Search, Create, Arena, Profile
  const orderIndices = [
    bottomNavSource.indexOf("id: 'home'"),
    bottomNavSource.indexOf("id: 'search'"),
    bottomNavSource.indexOf("id: 'create'"),
    bottomNavSource.indexOf("id: 'arena'"),
    bottomNavSource.indexOf("id: 'profile'")
  ];
  assert.ok(orderIndices.every((idx) => idx !== -1));
  for (let i = 1; i < orderIndices.length; i += 1) {
    assert.ok(orderIndices[i] > orderIndices[i - 1]);
  }
});

test('8. HomeFeedAdCard supports Shadow DOM creatives, never self-blacklists Unit 1 on slow async loads, and FeedScreen renders current ad slot immediately', () => {
  const adCardSource = fs.readFileSync(
    path.join(process.cwd(), 'src', 'components', 'creatorx', 'HomeFeedAdCard.tsx'),
    'utf8'
  );
  const feedSource = fs.readFileSync(
    path.join(process.cwd(), 'src', 'screens', 'creatorx', 'FeedScreen.tsx'),
    'utf8'
  );

  // Must support Shadow DOM inspection inside #container-...
  assert.ok(adCardSource.includes('innerHost.shadowRoot'));
  // Must NOT call reportUnavailableOnce() after a 3200ms timer when script loaded cleanly
  assert.equal(adCardSource.includes('3200);\n          }\n        } else {\n          verifyTimer = setTimeout(() => {\n            if (cancelled) return;\n            if (hasRenderedCreativeDom(el)) {\n              setCreativeStatus(\'ready\');\n            } else {\n              reportUnavailableOnce();'), false);
  // Central card wrapper must allow vertical scroll on compact mobile devices so Previous/Next stay reachable
  assert.ok(adCardSource.includes('overflow-y-auto'));

  // FeedScreen renders current ad slot immediately without waiting 1 render cycle and never permanently blacklists single-zone setup
  assert.ok(feedSource.includes('const isCurrentSlot = currentItem?.key === item.key'));
  assert.ok(feedSource.includes('networkConfig.adsterra.homeFeedZones.length > 1'));
});

test('9. Container-scoped native script check prevents empty Home Feed slots, empty no-fill cards collapse, and tall ad cards scroll on desktop', async () => {
  const { mountAdsterraPlacement, isAdsterraScriptPresent, resetAdsterraLoaderStateForTests } = await import(
    '../src/services/adsterraManager'
  );
  resetAdsterraLoaderStateForTests();

  const makeQueryableContainer = (initialId = '') => {
    const children: any[] = [];
    const attrs: Record<string, string> = {};
    return {
      id: initialId,
      children,
      style: {},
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
      },
      querySelector(selector: string) {
        for (const child of children) {
          if (child.tagName === 'SCRIPT' && child.src && selector.includes(child.src)) {
            return child;
          }
        }
        return null;
      }
    } as unknown as HTMLElement & { children: any[] };
  };

  const createdScripts: any[] = [];
  const guidesContainer = makeQueryableContainer(REAL_ADSTERRA_NATIVE_CONTAINER_ID);
  const homeContainer = makeQueryableContainer(REAL_ADSTERRA_NATIVE_CONTAINER_ID);
  const allContainers = [guidesContainer, homeContainer];

  const prevWin = (globalThis as any).window;
  const prevDoc = (globalThis as any).document;
  (globalThis as any).window = {};
  (globalThis as any).document = {
    createElement(tag: string) {
      const attrs: Record<string, string> = {};
      const node: any = {
        tagName: tag.toUpperCase(),
        id: '',
        src: '',
        async: false,
        referrerPolicy: '',
        style: {},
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
      for (const c of allContainers) {
        const hit = (c as any).querySelector(selector);
        if (hit) return hit;
      }
      return null;
    }
  };

  try {
    const decision = evaluateAdEligibility({
      pathname: '/',
      currentTab: 'home',
      publicVideosCount: 12,
      consentState: GRANTED_CONSENT
    });
    const zone = {
      scriptUrl: REAL_ADSTERRA_NATIVE_SCRIPT_URL,
      containerId: REAL_ADSTERRA_NATIVE_CONTAINER_ID,
      format: 'native' as const
    };

    // Mount Unit 1 inside Guides container first
    const pGuides = mountAdsterraPlacement({
      containerEl: guidesContainer,
      placement: 'guides_article_inline',
      zone,
      decision,
      enabled: true
    });
    assert.equal(createdScripts.length, 1);
    createdScripts[0].onload();
    assert.equal(await pGuides, true);

    // Home Feed container has NO script yet -> MUST NOT falsely match Guides' global script
    assert.equal(isAdsterraScriptPresent(REAL_ADSTERRA_NATIVE_SCRIPT_URL, guidesContainer), true);
    assert.equal(isAdsterraScriptPresent(REAL_ADSTERRA_NATIVE_SCRIPT_URL, homeContainer), false);

    const pHome = mountAdsterraPlacement({
      containerEl: homeContainer,
      placement: 'home_feed_infeed',
      zone,
      decision,
      enabled: true
    });
    assert.equal(createdScripts.length, 2);
    assert.equal(homeContainer.children.length, 1);
    createdScripts[1].onload();
    assert.equal(await pHome, true);
  } finally {
    (globalThis as any).window = prevWin;
    (globalThis as any).document = prevDoc;
  }

  const adCardSource = fs.readFileSync(
    path.join(process.cwd(), 'src', 'components', 'creatorx', 'HomeFeedAdCard.tsx'),
    'utf8'
  );
  const feedSource = fs.readFileSync(
    path.join(process.cwd(), 'src', 'screens', 'creatorx', 'FeedScreen.tsx'),
    'utf8'
  );

  assert.ok(adCardSource.includes('NATIVE_NO_FILL_TIMEOUT_MS'));
  assert.ok(adCardSource.includes('NATIVE_CLOSED_SHADOW_HEIGHT_THRESHOLD'));
  assert.ok(adCardSource.includes('attachShadowObserverIfPresent'));
  assert.ok(adCardSource.includes('data-home-feed-ad-scroll="true"'));
  assert.ok(feedSource.includes('[data-home-feed-ad-scroll="true"]'));
});

