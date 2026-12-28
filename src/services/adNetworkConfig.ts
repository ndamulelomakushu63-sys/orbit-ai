/**
 * Centralized Multi-Network Advertising Configuration & Mutual-Exclusion Arbiter.
 *
 * Supports:
 * - Google AdSense (primary preserved integration: ca-pub-4390078695601187)
 * - Adsterra Official Production Units:
 *   1. Container Ad (Guides Articles): aa466d7d801dc68de9433df1e9052b5e
 *   2. 300x250 Banner (Community Feed): cfba0089adcceae0530a53133fc6e6ed
 *   3. 320x50 Mobile Banner (Arena < 820px): 5a52205379b0ca42eeff5afbc61de9cf
 *   4. 728x90 Leaderboard Banner (Arena >= 820px): 13158d3c288f218a1f9b24dd8288e69b
 * - Future advertising networks via extensible registry
 *
 * Safety & Compliance Guarantees:
 * - Independent enable/disable controls per network (via VITE_* client env vars).
 * - Never loads two ad networks into the same placement simultaneously.
 * - Never generates fake ad boxes, placeholder units, or simulated impressions/clicks.
 * - Popunder / forced-redirect formats remain strictly disabled by default.
 * - Fails closed when eligibility, consent, or valid HTTPS configuration is absent.
 */

import { ADSENSE_CLIENT_ID } from '../data/seoConfig';
import { AdEligibilityDecision } from './adEligibility';

// Official Adsterra Unit 1 — Container Ad
export const REAL_ADSTERRA_NATIVE_SCRIPT_URL =
  'https://bicea.org/21/aa466d7d801dc68de9433df1e9052b5e';
export const REAL_ADSTERRA_NATIVE_CONTAINER_ID =
  'container-aa466d7d801dc68de9433df1e9052b5e';

// Official Adsterra Unit 2 — 300x250 Medium Rectangle Banner
export const REAL_ADSTERRA_BANNER_300X250_KEY =
  'cfba0089adcceae0530a53133fc6e6ed';
export const REAL_ADSTERRA_BANNER_300X250_SCRIPT_URL =
  'https://bicea.org/22/cfba0089adcceae0530a53133fc6e6ed';

// Official Adsterra Unit 3 — 320x50 Mobile Banner
export const REAL_ADSTERRA_BANNER_320X50_KEY =
  '5a52205379b0ca42eeff5afbc61de9cf';
export const REAL_ADSTERRA_BANNER_320X50_SCRIPT_URL =
  'https://bicea.org/22/5a52205379b0ca42eeff5afbc61de9cf';

// Official Adsterra Unit 4 — 728x90 Leaderboard Banner
export const REAL_ADSTERRA_BANNER_728X90_KEY =
  '13158d3c288f218a1f9b24dd8288e69b';
export const REAL_ADSTERRA_BANNER_728X90_SCRIPT_URL =
  'https://bicea.org/22/13158d3c288f218a1f9b24dd8288e69b';

export type AdNetworkId = 'adsense' | 'adsterra' | (string & {});

export type AdPlacementId =
  | 'home_feed_infeed'
  | 'community_between_sections'
  | 'guides_article_inline'
  | 'arena_discovery_banner';

export type AdPrimaryMode = 'adsense' | 'adsterra' | 'auto' | 'split_by_placement';

export type AdPlacementNetworkOverride = AdNetworkId | 'none';

export interface AdsterraZoneConfig {
  scriptUrl: string;
  containerId: string;
  format: 'native' | 'iframe';
  atOptionsKey?: string;
  width?: number;
  height?: number;
}

export interface FutureAdNetworkDefinition {
  id: AdNetworkId;
  label: string;
  enabled: boolean;
  scriptUrl?: string;
}

export interface MultiAdNetworkConfig {
  primaryMode: AdPrimaryMode;
  adsense: {
    enabled: boolean;
    clientId: string;
    slots: Partial<Record<AdPlacementId, string>>;
  };
  adsterra: {
    enabled: boolean;
    allowPopunder: boolean;
    placements: Partial<Record<AdPlacementId, AdsterraZoneConfig>>;
    homeFeedZones: AdsterraZoneConfig[];
    responsivePlacements: Partial<
      Record<
        AdPlacementId,
        {
          mobile?: AdsterraZoneConfig;
          desktop?: AdsterraZoneConfig;
        }
      >
    >;
  };
  placementOverrides: Partial<Record<AdPlacementId, AdPlacementNetworkOverride>>;
  futureNetworks: Record<string, FutureAdNetworkDefinition>;
}

export interface PlacementViewportContext {
  isDesktopViewport?: boolean;
  slotNumber?: number;
  unavailableUnitKeys?: ReadonlySet<string>;
  previousUnitKey?: string | null;
}

export interface ResolvedPlacementAssignment {
  placement: AdPlacementId;
  activeNetwork: AdNetworkId | null;
  reason: string;
  adsenseSlot?: {
    clientId: string;
    slotId: string;
  };
  adsterraZone?: AdsterraZoneConfig;
}

const futureNetworkRegistry = new Map<string, FutureAdNetworkDefinition>();

/**
 * Allows registering future ad networks without modifying core placement controllers.
 */
export function registerFutureAdNetwork(def: FutureAdNetworkDefinition): void {
  if (!def || !def.id || def.id === 'adsense' || def.id === 'adsterra') return;
  futureNetworkRegistry.set(def.id, { ...def });
}

export function clearRegisteredFutureAdNetworks(): void {
  futureNetworkRegistry.clear();
}

function readEnvMap(envOverride?: Record<string, string | undefined>): Record<string, string | undefined> {
  if (envOverride) return envOverride;
  const result: Record<string, string | undefined> = {};
  try {
    const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> })?.env;
    if (metaEnv) {
      for (const [k, v] of Object.entries(metaEnv)) {
        if (k.startsWith('VITE_')) result[k] = v;
      }
    }
  } catch {
    // Node/tsx runtime fallback below
  }
  if (typeof process !== 'undefined' && process.env) {
    for (const [k, v] of Object.entries(process.env)) {
      if (k.startsWith('VITE_') && result[k] === undefined) {
        result[k] = v;
      }
    }
  }
  return result;
}

function cleanStr(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function parseBoolDefaultTrue(value: string): boolean {
  if (!value) return true;
  const lower = value.toLowerCase();
  return lower !== 'false' && lower !== '0' && lower !== 'no' && lower !== 'off';
}

function parseBoolDefaultFalse(value: string): boolean {
  if (!value) return false;
  const lower = value.toLowerCase();
  return lower === 'true' || lower === '1' || lower === 'yes' || lower === 'on';
}

function isLocalOrPrivateHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower.endsWith('.local') ||
    lower === 'creator-x-eosin.vercel.app'
  ) {
    return true;
  }
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(lower)) return true;
  return false;
}

/**
 * Validates that an Adsterra zone script URL is a clean HTTPS external script URL.
 * Rejects javascript:, data:, http:, whitespace/markup injection, and placeholder strings.
 */
export function isValidAdsterraScriptUrl(rawUrl: string): boolean {
  const trimmed = cleanStr(rawUrl);
  if (!trimmed || /[\s<>"'`]/.test(trimmed)) return false;
  if (
    trimmed.includes('your_') ||
    trimmed.includes('placeholder') ||
    trimmed.includes('EXAMPLE')
  ) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    if (!parsed.hostname || !parsed.hostname.includes('.')) return false;
    if (isLocalOrPrivateHost(parsed.hostname)) return false;
    return true;
  } catch {
    return false;
  }
}

function cleanContainerId(raw: string): string {
  const trimmed = cleanStr(raw);
  if (!trimmed) return '';
  return /^[a-zA-Z0-9_-]{4,100}$/.test(trimmed) ? trimmed : '';
}

function cleanAtOptionsKey(raw: string): string {
  const trimmed = cleanStr(raw);
  return /^[a-zA-Z0-9_-]{8,80}$/.test(trimmed) ? trimmed : '';
}

function extractKeyFromUrl(url: string): string {
  const parts = url.split('/').filter(Boolean);
  const last = parts[parts.length - 1] || '';
  return cleanAtOptionsKey(last);
}

function buildNativeAdsterraZone(
  scriptUrlRaw: string,
  containerIdRaw: string
): AdsterraZoneConfig | undefined {
  const scriptUrl = cleanStr(scriptUrlRaw);
  if (!isValidAdsterraScriptUrl(scriptUrl)) return undefined;
  const containerId = cleanContainerId(containerIdRaw);
  return {
    scriptUrl,
    containerId,
    format: 'native'
  };
}

function buildIframeAdsterraZone(params: {
  scriptUrlRaw: string;
  keyRaw: string;
  width: number;
  height: number;
  containerIdRaw?: string;
}): AdsterraZoneConfig | undefined {
  const scriptUrl = cleanStr(params.scriptUrlRaw);
  if (!isValidAdsterraScriptUrl(scriptUrl)) return undefined;
  const atOptionsKey = cleanAtOptionsKey(params.keyRaw) || extractKeyFromUrl(scriptUrl);
  if (!atOptionsKey) return undefined;
  const containerId =
    cleanContainerId(params.containerIdRaw || '') || `adsterra-banner-${atOptionsKey}`;
  return {
    scriptUrl,
    containerId,
    format: 'iframe',
    atOptionsKey,
    width: params.width,
    height: params.height
  };
}

function parsePrimaryMode(raw: string): AdPrimaryMode {
  const lower = cleanStr(raw).toLowerCase();
  if (lower === 'adsense' || lower === 'adsterra' || lower === 'auto' || lower === 'split_by_placement') {
    return lower;
  }
  return 'auto';
}

function parsePlacementOverride(raw: string): AdPlacementNetworkOverride | undefined {
  const lower = cleanStr(raw).toLowerCase();
  if (!lower) return undefined;
  if (lower === 'none' || lower === 'off' || lower === 'disabled') return 'none';
  return lower as AdNetworkId;
}

export function resolveAdNetworkConfig(
  envOverride?: Record<string, string | undefined>
): MultiAdNetworkConfig {
  const env = readEnvMap(envOverride);

  const adsenseEnabled = parseBoolDefaultTrue(cleanStr(env.VITE_ADSENSE_ENABLED));
  const adsterraEnabled = parseBoolDefaultTrue(cleanStr(env.VITE_ADSTERRA_ENABLED));
  const allowPopunder = parseBoolDefaultFalse(cleanStr(env.VITE_ADSTERRA_ALLOW_POPUNDER));

  // Unit 1 — Official Container Ad (Guides Articles)
  const guidesZone = buildNativeAdsterraZone(
    cleanStr(env.VITE_ADSTERRA_GUIDES_SCRIPT_URL) ||
      cleanStr(env.VITE_ADSTERRA_NATIVE_SCRIPT_URL) ||
      REAL_ADSTERRA_NATIVE_SCRIPT_URL,
    cleanStr(env.VITE_ADSTERRA_GUIDES_CONTAINER_ID) ||
      cleanStr(env.VITE_ADSTERRA_NATIVE_CONTAINER_ID) ||
      REAL_ADSTERRA_NATIVE_CONTAINER_ID
  );

  // Unit 2 — Official 300x250 Medium Rectangle Banner (Community Discovery Feed)
  const explicitCommunityScript =
    cleanStr(env.VITE_ADSTERRA_COMMUNITY_SCRIPT_URL) ||
    cleanStr(env.VITE_ADSTERRA_300X250_SCRIPT_URL);
  const explicitCommunityContainer = cleanStr(env.VITE_ADSTERRA_COMMUNITY_CONTAINER_ID);
  const communityZone =
    cleanStr(env.VITE_ADSTERRA_COMMUNITY_SCRIPT_URL) && explicitCommunityContainer
      ? buildNativeAdsterraZone(cleanStr(env.VITE_ADSTERRA_COMMUNITY_SCRIPT_URL), explicitCommunityContainer)
      : buildIframeAdsterraZone({
          scriptUrlRaw: explicitCommunityScript || REAL_ADSTERRA_BANNER_300X250_SCRIPT_URL,
          keyRaw:
            cleanStr(env.VITE_ADSTERRA_300X250_KEY) || REAL_ADSTERRA_BANNER_300X250_KEY,
          width: 300,
          height: 250,
          containerIdRaw: explicitCommunityContainer
        });

  // Unit 3 — Official 320x50 Mobile Banner (Arena Discovery < 820px)
  const arenaMobileZone = buildIframeAdsterraZone({
    scriptUrlRaw:
      cleanStr(env.VITE_ADSTERRA_MOBILE_320X50_SCRIPT_URL) ||
      REAL_ADSTERRA_BANNER_320X50_SCRIPT_URL,
    keyRaw:
      cleanStr(env.VITE_ADSTERRA_MOBILE_320X50_KEY) || REAL_ADSTERRA_BANNER_320X50_KEY,
    width: 320,
    height: 50
  });

  // Unit 4 — Official 728x90 Leaderboard Banner (Arena Discovery >= 820px)
  const arenaDesktopZone = buildIframeAdsterraZone({
    scriptUrlRaw:
      cleanStr(env.VITE_ADSTERRA_ARENA_SCRIPT_URL) ||
      cleanStr(env.VITE_ADSTERRA_DESKTOP_728X90_SCRIPT_URL) ||
      REAL_ADSTERRA_BANNER_728X90_SCRIPT_URL,
    keyRaw:
      cleanStr(env.VITE_ADSTERRA_DESKTOP_728X90_KEY) || REAL_ADSTERRA_BANNER_728X90_KEY,
    width: 728,
    height: 90,
    containerIdRaw: cleanStr(env.VITE_ADSTERRA_ARENA_CONTAINER_ID)
  });

  // Home Feed In-Feed eligible Adsterra pool (strictly Native format only; never substitutes banner ads or touches Arena 320x50 / 728x90 banners)
  const explicitHomeScript = cleanStr(env.VITE_ADSTERRA_HOME_FEED_SCRIPT_URL);
  const explicitHomeContainer = cleanStr(env.VITE_ADSTERRA_HOME_FEED_CONTAINER_ID);
  const dedicatedHomeZone =
    explicitHomeScript && explicitHomeContainer
      ? buildNativeAdsterraZone(explicitHomeScript, explicitHomeContainer)
      : undefined;

  const homeFeedZones: AdsterraZoneConfig[] = [];
  const pushUniqueHomeZone = (candidate?: AdsterraZoneConfig) => {
    if (!candidate || candidate.format !== 'native') return;
    const candidateId = candidate.containerId || candidate.scriptUrl;
    if (
      !homeFeedZones.some(
        (z) => (z.containerId || z.scriptUrl) === candidateId
      )
    ) {
      homeFeedZones.push(candidate);
    }
  };
  pushUniqueHomeZone(dedicatedHomeZone);
  pushUniqueHomeZone(guidesZone); // Unit 1: Official Adsterra Native Container Ad (aa466d7d801dc68de9433df1e9052b5e)

  const adsterraPlacements: Partial<Record<AdPlacementId, AdsterraZoneConfig>> = {};
  if (homeFeedZones[0]) adsterraPlacements.home_feed_infeed = homeFeedZones[0];
  if (communityZone) adsterraPlacements.community_between_sections = communityZone;
  if (guidesZone) adsterraPlacements.guides_article_inline = guidesZone;
  if (arenaMobileZone) adsterraPlacements.arena_discovery_banner = arenaMobileZone;

  const responsivePlacements: MultiAdNetworkConfig['adsterra']['responsivePlacements'] = {};
  if (arenaMobileZone || arenaDesktopZone) {
    responsivePlacements.arena_discovery_banner = {
      ...(arenaMobileZone ? { mobile: arenaMobileZone } : {}),
      ...(arenaDesktopZone ? { desktop: arenaDesktopZone } : {})
    };
  }

  const adsenseSlots: Partial<Record<AdPlacementId, string>> = {};
  if (cleanStr(env.VITE_ADSENSE_SLOT_HOME_FEED)) {
    adsenseSlots.home_feed_infeed = cleanStr(env.VITE_ADSENSE_SLOT_HOME_FEED);
  }
  if (cleanStr(env.VITE_ADSENSE_SLOT_COMMUNITY)) {
    adsenseSlots.community_between_sections = cleanStr(env.VITE_ADSENSE_SLOT_COMMUNITY);
  }
  if (cleanStr(env.VITE_ADSENSE_SLOT_GUIDES)) {
    adsenseSlots.guides_article_inline = cleanStr(env.VITE_ADSENSE_SLOT_GUIDES);
  }
  if (cleanStr(env.VITE_ADSENSE_SLOT_ARENA)) {
    adsenseSlots.arena_discovery_banner = cleanStr(env.VITE_ADSENSE_SLOT_ARENA);
  }

  const placementOverrides: Partial<Record<AdPlacementId, AdPlacementNetworkOverride>> = {};
  const ovHome = parsePlacementOverride(cleanStr(env.VITE_AD_PLACEMENT_HOME_FEED));
  const ovComm = parsePlacementOverride(cleanStr(env.VITE_AD_PLACEMENT_COMMUNITY));
  const ovGuides = parsePlacementOverride(cleanStr(env.VITE_AD_PLACEMENT_GUIDES));
  const ovArena = parsePlacementOverride(cleanStr(env.VITE_AD_PLACEMENT_ARENA));
  if (ovHome) placementOverrides.home_feed_infeed = ovHome;
  if (ovComm) placementOverrides.community_between_sections = ovComm;
  if (ovGuides) placementOverrides.guides_article_inline = ovGuides;
  if (ovArena) placementOverrides.arena_discovery_banner = ovArena;

  const futureNetworks: Record<string, FutureAdNetworkDefinition> = {};
  for (const [id, def] of futureNetworkRegistry.entries()) {
    futureNetworks[id] = { ...def };
  }

  return {
    primaryMode: parsePrimaryMode(cleanStr(env.VITE_PRIMARY_AD_NETWORK)),
    adsense: {
      enabled: adsenseEnabled,
      clientId: cleanStr(env.VITE_ADSENSE_CLIENT_ID) || ADSENSE_CLIENT_ID,
      slots: adsenseSlots
    },
    adsterra: {
      enabled: adsterraEnabled,
      allowPopunder,
      placements: adsterraPlacements,
      homeFeedZones,
      responsivePlacements
    },
    placementOverrides,
    futureNetworks
  };
}

export function getAdsterraZoneUnitKey(zone?: AdsterraZoneConfig | null): string {
  if (!zone) return '';
  return zone.atOptionsKey || zone.containerId || zone.scriptUrl || '';
}

function selectAdsterraZoneForPlacement(
  placement: AdPlacementId,
  config: MultiAdNetworkConfig,
  viewport?: PlacementViewportContext
): AdsterraZoneConfig | undefined {
  if (placement === 'home_feed_infeed') {
    const pool = config.adsterra.homeFeedZones || [];
    const available = pool.filter((zone) => {
      const unitKey = getAdsterraZoneUnitKey(zone);
      return !viewport?.unavailableUnitKeys?.has(unitKey);
    });
    if (available.length === 0) return undefined;

    const slotNumber =
      typeof viewport?.slotNumber === 'number' && viewport.slotNumber >= 1
        ? Math.floor(viewport.slotNumber)
        : 1;
    let index = (slotNumber - 1) % available.length;
    if (
      available.length > 1 &&
      viewport?.previousUnitKey &&
      getAdsterraZoneUnitKey(available[index]) === viewport.previousUnitKey
    ) {
      index = (index + 1) % available.length;
    }

    const chosen = available[index];
    if (chosen.format === 'iframe') {
      return {
        ...chosen,
        containerId: `${chosen.containerId}-slot-${slotNumber}`
      };
    }
    return chosen;
  }

  const responsive = config.adsterra.responsivePlacements[placement];
  if (responsive) {
    if (viewport?.isDesktopViewport && responsive.desktop) {
      return responsive.desktop;
    }
    if (!viewport?.isDesktopViewport && responsive.mobile) {
      return responsive.mobile;
    }
  }
  return config.adsterra.placements[placement];
}

/**
 * Resolves AT MOST ONE active ad network for a given placement.
 * Guarantees two ad networks never load into the same placement simultaneously.
 */
export function resolvePlacementAssignment(
  placement: AdPlacementId,
  config: MultiAdNetworkConfig,
  decision: AdEligibilityDecision,
  viewport?: PlacementViewportContext,
  partnerDecision?: AdEligibilityDecision
): ResolvedPlacementAssignment {
  const effectivePartnerDecision = partnerDecision || decision;

  if (!decision.eligible && !effectivePartnerDecision.eligible) {
    return {
      placement,
      activeNetwork: null,
      reason: decision.reason || effectivePartnerDecision.reason || 'blocked_ineligible_route'
    };
  }

  const override = config.placementOverrides[placement];
  if (override === 'none') {
    return { placement, activeNetwork: null, reason: 'disabled_by_placement_override' };
  }

  const candidateOrder: AdNetworkId[] = [];

  if (config.primaryMode === 'split_by_placement' && override) {
    candidateOrder.push(override);
  } else if (config.primaryMode === 'adsense') {
    candidateOrder.push('adsense');
  } else if (config.primaryMode === 'adsterra') {
    candidateOrder.push('adsterra');
  } else if (config.primaryMode === 'auto') {
    if (override) {
      candidateOrder.push(override);
    } else {
      candidateOrder.push('adsense', 'adsterra');
    }
  } else if (override) {
    candidateOrder.push(override);
  }

  let lastReason = 'no_enabled_network_for_placement';

  for (const net of candidateOrder) {
    if (net === 'adsense') {
      if (!decision.eligible) {
        lastReason = decision.reason || 'adsense_ineligible';
        continue;
      }
      if (!config.adsense.enabled) {
        lastReason = 'adsense_disabled';
        continue;
      }
      const slotId = config.adsense.slots[placement];
      if (!slotId) {
        lastReason = 'adsense_auto_ads_only_no_manual_slot';
        continue;
      }
      return {
        placement,
        activeNetwork: 'adsense',
        reason: 'assigned_adsense_slot',
        adsenseSlot: {
          clientId: config.adsense.clientId,
          slotId
        }
      };
    }

    if (net === 'adsterra') {
      if (!effectivePartnerDecision.eligible) {
        lastReason = effectivePartnerDecision.reason || 'adsterra_ineligible';
        continue;
      }
      if (!config.adsterra.enabled) {
        lastReason = 'adsterra_disabled';
        continue;
      }
      const zone = selectAdsterraZoneForPlacement(placement, config, viewport);
      if (!zone) {
        lastReason = 'adsterra_zone_not_configured';
        continue;
      }
      return {
        placement,
        activeNetwork: 'adsterra',
        reason: 'assigned_adsterra_zone',
        adsterraZone: zone
      };
    }

    const future = config.futureNetworks[net];
    if (future && future.enabled && effectivePartnerDecision.eligible) {
      return {
        placement,
        activeNetwork: future.id,
        reason: `assigned_future_network_${future.id}`
      };
    }
  }

  return {
    placement,
    activeNetwork: null,
    reason: lastReason
  };
}

/**
 * Determines whether Google AdSense page-level script management should run on the current page.
 * Preserves existing AdSense verification/Auto Ads behavior unless AdSense is explicitly disabled
 * or primaryMode is locked exclusively to Adsterra with no AdSense split placements.
 */
export function shouldLoadAdSenseForPage(config: MultiAdNetworkConfig): boolean {
  if (!config.adsense.enabled) return false;
  if (config.primaryMode === 'adsterra') return false;
  if (config.primaryMode === 'split_by_placement') {
    const overrides = Object.values(config.placementOverrides);
    if (overrides.length > 0 && !overrides.includes('adsense')) {
      return false;
    }
  }
  return true;
}
