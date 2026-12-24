import type { MusicAuthIdentity } from "./music-backend";

export type CampaignProviderId = "ugc_africa" | "dali" | "outloud" | "tiktok_one";

export type ProviderReadinessStatus = "ready" | "not_ready";

export type ProviderAuthMethod =
  | "bearer_api_key"
  | "oauth2_access_token"
  | "unavailable";

export interface ProviderStatusEntry {
  id: CampaignProviderId;
  name: string;
  status: ProviderReadinessStatus;
  configured: boolean;
  readyForLiveUse: boolean;
  supportsDiscovery: boolean;
  supportsApply: boolean;
  supportsStatusSync: boolean;
  authMethod: ProviderAuthMethod;
  requiredEnvVars: string[];
  diagnosticState: string;
  upstreamStatus?: number;
  upstreamCode?: string;
  requiredScopes?: string[];
  grantedScopes?: string[];
  rawCampaignCount?: number;
  parsedCampaignCount?: number;
  totalAvailable?: number;
  documentationUrl?: string;
  missingRequirements?: string[];
  message: string;
}

export interface NormalizedMultiProviderCampaign {
  id: string;
  provider: CampaignProviderId;
  providerName: string;
  providerCampaignId: string;
  supportsApply: boolean;
  title: string;
  brandName: string;
  brandLogoUrl?: string;
  coverImageUrl?: string;
  description: string;
  campaignType: string;
  campaignMode?: string;
  payoutType: string;
  rateAmount: number | null;
  currency: string;
  flatPayoutTiers: Array<{ minViews: number; payoutPercent: number }>;
  totalBudget: number | null;
  remainingBudget: number | null;
  maxSlots: number | null;
  remainingSlots: number | null;
  claimedSlots: number | null;
  targetPlatforms: string[];
  countryAllowlist: string[];
  targetNiches: string[];
  minKycTier: number | null;
  minCreatorLevel: number | null;
  requiredHashtags: string[];
  captionTemplate?: string;
  adDisclosureRequired: boolean;
  assets: Array<{ url: string; label?: string; type?: string }>;
  status: string;
  expiresAt?: string;
  createdAt?: string;
  featured: boolean;
}

export interface ProviderDiscoverParams {
  search?: string;
  platform?: string;
  payoutType?: string;
  campaignType?: string;
  country?: string;
  sort?: string;
  page?: number;
  limit?: number;
}

export interface ProviderDiscoverResult {
  status: number;
  success: boolean;
  configured: boolean;
  code?: string;
  error?: string;
  campaigns: NormalizedMultiProviderCampaign[];
  page?: number;
  limit?: number;
  total?: number;
  hasMore?: boolean;
}

export interface CampaignProviderAdapter {
  id: CampaignProviderId;
  name: string;
  status: ProviderReadinessStatus;
  authMethod: ProviderAuthMethod;
  supportsDiscovery: boolean;
  supportsApply: boolean;
  supportsStatusSync: boolean;
  requiredEnvVars: string[];
  documentationUrl?: string;
  missingRequirements?: string[];
  isConfigured: () => boolean;
  getStatus: (options?: { liveProbe?: boolean }) => Promise<ProviderStatusEntry>;
  discover: (params: ProviderDiscoverParams) => Promise<ProviderDiscoverResult>;
  reserve?: (
    providerCampaignId: string,
    body: { deviceFingerprint?: string; campaignSnapshot?: Partial<NormalizedMultiProviderCampaign> },
    auth: MusicAuthIdentity & { bearerToken?: string }
  ) => Promise<any>;
  submit?: (
    slotId: string,
    body: {
      platform?: string;
      postUrl?: string;
      postProofUrls?: string[];
      originalAssetUrl?: string;
      adDisclosureIncluded?: boolean;
    },
    auth: MusicAuthIdentity & { bearerToken?: string }
  ) => Promise<any>;
  getSlotEarnings?: (
    slotId: string,
    auth: MusicAuthIdentity & { bearerToken?: string }
  ) => Promise<any>;
}

export function sanitizeProviderEnvValue(val: unknown): string {
  return String(val || "")
    .trim()
    .replace(/^["']+|["']+$/g, "")
    .trim();
}

export function normalizeProviderId(raw?: unknown): CampaignProviderId | null {
  const val = String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  if (val === "ugc_africa" || val === "ugcafrica" || val === "ugc") return "ugc_africa";
  if (val === "dali" || val === "dali_africa") return "dali";
  if (val === "outloud" || val === "out_loud") return "outloud";
  if (val === "tiktok_one" || val === "tiktokone" || val === "tiktok" || val === "tto") {
    return "tiktok_one";
  }
  return null;
}

/**
 * Deduplicates campaigns across providers without dropping genuinely distinct campaigns:
 * 1. Exact key: provider + providerCampaignId
 * 2. Cross-provider overlap fingerprint: normalized(brandName) + normalized(title) + currency + rateAmount
 *    (only applied when two different providers return an identical campaign brief/title/rate)
 */
export function deduplicateMultiProviderCampaigns(
  campaigns: NormalizedMultiProviderCampaign[]
): { campaigns: NormalizedMultiProviderCampaign[]; deduplicatedCount: number } {
  const seenExact = new Set<string>();
  const seenCrossProvider = new Map<string, CampaignProviderId>();
  const result: NormalizedMultiProviderCampaign[] = [];
  let deduplicatedCount = 0;

  for (const c of campaigns) {
    const exactKey = `${c.provider}:${c.providerCampaignId}`;
    if (seenExact.has(exactKey)) {
      deduplicatedCount++;
      continue;
    }

    const normBrand = c.brandName.toLowerCase().replace(/[^a-z0-9]+/g, "");
    const normTitle = c.title.toLowerCase().replace(/[^a-z0-9]+/g, "");
    const rateKey = c.rateAmount !== null ? String(c.rateAmount) : "";
    const crossKey =
      normBrand && normTitle ? `${normBrand}::${normTitle}::${c.currency}::${rateKey}` : "";

    if (crossKey) {
      const existingProvider = seenCrossProvider.get(crossKey);
      if (existingProvider && existingProvider !== c.provider) {
        deduplicatedCount++;
        continue;
      }
      seenCrossProvider.set(crossKey, c.provider);
    }

    seenExact.add(exactKey);
    result.push(c);
  }

  return { campaigns: result, deduplicatedCount };
}

function buildNotReadyAdapter(config: {
  id: CampaignProviderId;
  name: string;
  authMethod: ProviderAuthMethod;
  requiredEnvVars: string[];
  documentationUrl?: string;
  missingRequirements: string[];
  isConfigured: () => boolean;
  message: string;
}): CampaignProviderAdapter {
  const notReadyPayload = {
    status: 501,
    success: false,
    configured: false,
    code: "PROVIDER_NOT_READY",
    error: config.message
  };

  return {
    id: config.id,
    name: config.name,
    status: "not_ready",
    authMethod: config.authMethod,
    supportsDiscovery: false,
    supportsApply: false,
    supportsStatusSync: false,
    requiredEnvVars: config.requiredEnvVars,
    documentationUrl: config.documentationUrl,
    missingRequirements: config.missingRequirements,
    isConfigured: config.isConfigured,
    async getStatus(): Promise<ProviderStatusEntry> {
      const configured = config.isConfigured();
      return {
        id: config.id,
        name: config.name,
        status: "not_ready",
        configured,
        readyForLiveUse: false,
        supportsDiscovery: false,
        supportsApply: false,
        supportsStatusSync: false,
        authMethod: config.authMethod,
        requiredEnvVars: config.requiredEnvVars,
        diagnosticState: "provider_not_ready",
        documentationUrl: config.documentationUrl,
        missingRequirements: config.missingRequirements,
        message: configured
          ? `${config.name} credentials are present, but this integration is marked NOT READY until official API documentation/partner endpoints are approved and wired.`
          : config.message
      };
    },
    async discover(): Promise<ProviderDiscoverResult> {
      return {
        ...notReadyPayload,
        configured: config.isConfigured(),
        campaigns: []
      };
    },
    async reserve() {
      return notReadyPayload;
    },
    async submit() {
      return notReadyPayload;
    },
    async getSlotEarnings() {
      return notReadyPayload;
    }
  };
}

export const daliProviderAdapter = buildNotReadyAdapter({
  id: "dali",
  name: "DALI",
  authMethod: "unavailable",
  requiredEnvVars: ["DALI_API_KEY"],
  documentationUrl: "https://dali.africa",
  missingRequirements: [
    "No public REST API, OpenAPI schema, or developer portal is published by DALI (dali.africa).",
    "Requires direct private partner agreement and official endpoint/auth documentation from DALI before live requests can be enabled."
  ],
  isConfigured: () => sanitizeProviderEnvValue(process.env.DALI_API_KEY).length >= 8,
  message:
    "DALI (dali.africa) is NOT READY: no public developer API, authentication spec, or campaign discovery/application endpoints are published. Direct partner documentation from DALI is required."
});

export const outloudProviderAdapter = buildNotReadyAdapter({
  id: "outloud",
  name: "OutLoud",
  authMethod: "unavailable",
  requiredEnvVars: ["OUTLOUD_API_KEY"],
  documentationUrl: "https://outloud.co.za",
  missingRequirements: [
    "No public REST API, developer console, or webhook specification is published by OutLoud (outloud.co.za).",
    "Requires an official OutLoud partner API specification and server credentials before live requests can be enabled."
  ],
  isConfigured: () => sanitizeProviderEnvValue(process.env.OUTLOUD_API_KEY).length >= 8,
  message:
    "OutLoud (outloud.co.za) is NOT READY: no public developer API, authentication spec, or campaign discovery/application endpoints are published. Direct partner documentation from OutLoud is required."
});

export const tiktokOneProviderAdapter = buildNotReadyAdapter({
  id: "tiktok_one",
  name: "TikTok One",
  authMethod: "oauth2_access_token",
  requiredEnvVars: [
    "TIKTOK_ONE_APP_ID",
    "TIKTOK_ONE_APP_SECRET",
    "TIKTOK_ONE_ACCESS_TOKEN"
  ],
  documentationUrl: "https://business-api.tiktok.com/",
  missingRequirements: [
    "Requires an approved TikTok for Business Marketing Partner / Organic API developer app on https://business-api.tiktok.com/.",
    "Requires TikTok One (TTO) / TikTok Creator Marketplace (TCM) API scopes granted via portal app review and OAuth 2.0 Access-Token flow (Open API v1.3 uses Access-Token header, not a static API key).",
    "Requires verified TTO/TCM creator campaign discovery & application schemas from the authenticated TikTok Business Developer Portal."
  ],
  isConfigured: () =>
    sanitizeProviderEnvValue(process.env.TIKTOK_ONE_ACCESS_TOKEN).length >= 8 ||
    (sanitizeProviderEnvValue(process.env.TIKTOK_ONE_APP_ID).length >= 4 &&
      sanitizeProviderEnvValue(process.env.TIKTOK_ONE_APP_SECRET).length >= 8),
  message:
    "TikTok One is NOT READY: TikTok API for Business v1.3 (/open_api/v1.3/) requires TikTok Marketing Partner / Organic API app approval, TTO/TCM scopes, OAuth 2.0 Access-Token credentials, and verified TTO campaign endpoint schemas."
});

const providerRegistry = new Map<CampaignProviderId, CampaignProviderAdapter>();

export function registerCampaignProvider(adapter: CampaignProviderAdapter) {
  providerRegistry.set(adapter.id, adapter);
}

export function getRegisteredCampaignProviders(): CampaignProviderAdapter[] {
  return Array.from(providerRegistry.values());
}

export function getCampaignProviderAdapter(
  providerId: CampaignProviderId
): CampaignProviderAdapter | undefined {
  return providerRegistry.get(providerId);
}

// Register non-ready placeholders immediately; ready adapters (ugc_africa) register when backend service initializes
registerCampaignProvider(daliProviderAdapter);
registerCampaignProvider(outloudProviderAdapter);
registerCampaignProvider(tiktokOneProviderAdapter);
