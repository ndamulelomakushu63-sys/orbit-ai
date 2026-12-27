/**
 * Centralized Multi-Network Advertising Configuration & Mutual-Exclusion Arbiter.
 *
 * Supports:
 * - Google AdSense (primary preserved integration: ca-pub-4390078695601187)
 * - Adsterra (optional display / native banner zones via verified HTTPS scripts)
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

export type AdNetworkId = 'adsense' | 'adsterra' | (string & {});

export type AdPlacementId =
  | 'community_between_sections'
  | 'guides_article_inline'
  | 'arena_discovery_banner';

export type AdPrimaryMode = 'adsense' | 'adsterra' | 'auto' | 'split_by_placement';

export type AdPlacementNetworkOverride = AdNetworkId | 'none';

export interface AdsterraZoneConfig {
  scriptUrl: string;
  containerId: string;
  format: 'banner' | 'native';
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
  };
  placementOverrides: Partial<Record<AdPlacementId, AdPlacementNetworkOverride>>;
  futureNetworks: Record<string, FutureAdNetworkDefinition>;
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

function buildAdsterraZone(
  scriptUrlRaw: string,
  containerIdRaw: string,
  format: 'banner' | 'native',
  width?: number,
  height?: number
): AdsterraZoneConfig | undefined {
  const scriptUrl = cleanStr(scriptUrlRaw);
  if (!isValidAdsterraScriptUrl(scriptUrl)) return undefined;
  const containerId = cleanContainerId(containerIdRaw);
  return {
    scriptUrl,
    containerId,
    format,
    ...(width ? { width } : {}),
    ...(height ? { height } : {})
  };
}

function parsePrimaryMode(raw: string): AdPrimaryMode {
  const lower = cleanStr(raw).toLowerCase();
  if (lower === 'adsense' || lower === 'adsterra' || lower === 'auto' || lower === 'split_by_placement') {
    return lower;
  }
  return 'adsense';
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
  const adsterraEnabled = parseBoolDefaultFalse(cleanStr(env.VITE_ADSTERRA_ENABLED));
  const allowPopunder = parseBoolDefaultFalse(cleanStr(env.VITE_ADSTERRA_ALLOW_POPUNDER));

  const sharedBannerScript = cleanStr(env.VITE_ADSTERRA_BANNER_SCRIPT_URL);
  const sharedBannerContainer = cleanStr(env.VITE_ADSTERRA_BANNER_CONTAINER_ID);
  const sharedNativeScript = cleanStr(env.VITE_ADSTERRA_NATIVE_SCRIPT_URL);
  const sharedNativeContainer = cleanStr(env.VITE_ADSTERRA_NATIVE_CONTAINER_ID);

  const communityZone = buildAdsterraZone(
    cleanStr(env.VITE_ADSTERRA_COMMUNITY_SCRIPT_URL) || sharedBannerScript,
    cleanStr(env.VITE_ADSTERRA_COMMUNITY_CONTAINER_ID) || sharedBannerContainer,
    'banner',
    728,
    90
  );

  const guidesZone = buildAdsterraZone(
    cleanStr(env.VITE_ADSTERRA_GUIDES_SCRIPT_URL) || sharedNativeScript || sharedBannerScript,
    cleanStr(env.VITE_ADSTERRA_GUIDES_CONTAINER_ID) || sharedNativeContainer || sharedBannerContainer,
    sharedNativeScript ? 'native' : 'banner',
    728,
    90
  );

  const arenaZone = buildAdsterraZone(
    cleanStr(env.VITE_ADSTERRA_ARENA_SCRIPT_URL) || sharedBannerScript,
    cleanStr(env.VITE_ADSTERRA_ARENA_CONTAINER_ID) || sharedBannerContainer,
    'banner',
    728,
    90
  );

  const adsterraPlacements: Partial<Record<AdPlacementId, AdsterraZoneConfig>> = {};
  if (communityZone) adsterraPlacements.community_between_sections = communityZone;
  if (guidesZone) adsterraPlacements.guides_article_inline = guidesZone;
  if (arenaZone) adsterraPlacements.arena_discovery_banner = arenaZone;

  const adsenseSlots: Partial<Record<AdPlacementId, string>> = {};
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
  const ovComm = parsePlacementOverride(cleanStr(env.VITE_AD_PLACEMENT_COMMUNITY));
  const ovGuides = parsePlacementOverride(cleanStr(env.VITE_AD_PLACEMENT_GUIDES));
  const ovArena = parsePlacementOverride(cleanStr(env.VITE_AD_PLACEMENT_ARENA));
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
      placements: adsterraPlacements
    },
    placementOverrides,
    futureNetworks
  };
}

/**
 * Resolves AT MOST ONE active ad network for a given placement.
 * Guarantees two ad networks never load into the same placement simultaneously.
 */
export function resolvePlacementAssignment(
  placement: AdPlacementId,
  config: MultiAdNetworkConfig,
  decision: AdEligibilityDecision
): ResolvedPlacementAssignment {
  if (!decision.eligible) {
    return {
      placement,
      activeNetwork: null,
      reason: decision.reason || 'blocked_ineligible_route'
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
      if (!config.adsterra.enabled) {
        lastReason = 'adsterra_disabled';
        continue;
      }
      const zone = config.adsterra.placements[placement];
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
    if (future && future.enabled) {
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
