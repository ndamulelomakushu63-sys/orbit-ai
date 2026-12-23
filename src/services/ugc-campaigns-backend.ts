import crypto from "crypto";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import type { MusicAuthIdentity } from "./music-backend";

/**
 * Official UGC Africa API integration (Server-Side Only).
 *
 * Verified against live official specs:
 * - OpenAPI catalog: https://api.ugc.africa/actions-gateway/openapi.json
 * - Developer docs:  https://developer.ugc.africa/en/docs/api/gateway
 * - Webhook spec:    https://developer.ugc.africa/en/docs/api/schemas/webhook
 *
 * Environment variables (server-side only; never expose to browser):
 * - UGC_AFRICA_API_KEY         (Bearer UGSK_live_... API key or OAuth token)
 * - UGC_AFRICA_BASE_URL        (Optional, defaults to https://api.ugc.africa)
 * - UGC_AFRICA_WEBHOOK_SECRET  (Optional, whsec_... from POST /automation/webhooks/subscribe)
 *
 * NOTE on authentication model from official docs:
 * A self-serve UGSK_live_... key acts as the account that owns the key.
 * For true per-creator UGC accounts, register an OAuth 2.1 PKCE app against
 * https://api.ugc.africa/automation/oauth/authorize & /token.
 *
 * NOTE on commission:
 * UGC Africa's documented Solution Partners program pays commission on UGC's earned
 * platform margin from referred advertiser accounts — NOT by deducting from creator
 * payouts. No deductions or payout alterations are performed here.
 */

export const SUPPORTED_UGC_PLATFORMS = [
  "TIKTOK",
  "INSTAGRAM_REELS",
  "YOUTUBE_SHORTS",
  "X_TWITTER",
  "WHATSAPP_STATUS",
  "FACEBOOK_REELS",
  "LINKEDIN",
  "PINTEREST",
  "TELEGRAM_CHANNEL",
  "SNAPCHAT_SPOTLIGHT"
] as const;

export type UgcPlatform = (typeof SUPPORTED_UGC_PLATFORMS)[number];

export const SCREENSHOT_ONLY_PLATFORMS = new Set<string>([
  "SNAPCHAT_SPOTLIGHT",
  "WHATSAPP_STATUS"
]);

export interface NormalizedBrandCampaign {
  id: string;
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

export interface NormalizedCreatorSlot {
  id: string;
  campaignId: string;
  campaignTitle: string;
  brandName: string;
  campaignType?: string;
  payoutType?: string;
  rateAmount: number | null;
  currency: string;
  status: string;
  rawStatus: string;
  platform?: string;
  postUrl?: string;
  postProofUrls: string[];
  originalAssetUrl?: string;
  adDisclosureIncluded: boolean;
  verifiedViews: number;
  earningsPending: number;
  earningsAvailable: number;
  resolvedFlatPayoutPercent?: number | null;
  instructions?: string;
  requiredHashtags: string[];
  targetPlatforms: string[];
  captionTemplate?: string;
  assets: Array<{ url: string; label?: string; type?: string }>;
  failureReason?: string;
  expiresAt?: string;
  submittedAt?: string;
  approvedAt?: string;
  createdAt?: string;
  updatedAt?: string;
  source: "ugc_africa" | "synced";
}

export interface NormalizedEarningsSummary {
  pendingBalance: number;
  availableBalance: number;
  lifetimeEarnings: number;
  verifiedViews?: number;
  totalWithdrawn: number | null;
  currency: string;
  minimumTransfer: number | null;
  kycTier: number | null;
  preferredDestination?: string;
  preferredCurrency?: string;
  holdWindowNote?: string;
  source?: "creator_scoped" | "ugc_africa";
}

const DEFAULT_BASE_URL = "https://api.ugc.africa";

function sanitizeEnvValue(val: unknown): string {
  return String(val || "")
    .trim()
    .replace(/^["']+|["']+$/g, "")
    .trim();
}

function getUgcBaseUrl(): string {
  const raw = sanitizeEnvValue(process.env.UGC_AFRICA_BASE_URL).replace(/\/+$/, "");
  if (!raw) return DEFAULT_BASE_URL;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return DEFAULT_BASE_URL;
    if (
      parsed.hostname === "localhost" ||
      parsed.hostname === "127.0.0.1" ||
      parsed.hostname === "169.254.169.254"
    ) {
      return DEFAULT_BASE_URL;
    }
    return parsed.origin;
  } catch {
    return DEFAULT_BASE_URL;
  }
}

function getUgcApiKey(): string {
  return sanitizeEnvValue(process.env.UGC_AFRICA_API_KEY);
}

export function isUgcAfricaConfigured(): boolean {
  return getUgcApiKey().length >= 8;
}

function getUgcWebhookSecret(): string {
  return sanitizeEnvValue(process.env.UGC_AFRICA_WEBHOOK_SECRET);
}

function getServiceSupabaseClient(): SupabaseClient | null {
  const url = sanitizeEnvValue(
    process.env.SUPABASE_URL ||
      process.env.NEXT_PUBLIC_SUPABASE_URL ||
      process.env.VITE_SUPABASE_URL
  ).replace(/\/+$/, "");
  const key = sanitizeEnvValue(process.env.SUPABASE_SERVICE_ROLE_KEY);
  if (!url || !key || url.includes("your-project-") || key.includes("your_supabase_")) {
    return null;
  }
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.hostname !== "localhost") return null;
    return createClient(parsed.origin, key, {
      auth: { autoRefreshToken: false, persistSession: false }
    });
  } catch {
    return null;
  }
}

function getUserSupabaseClient(bearerToken?: string): SupabaseClient | null {
  if (!bearerToken) return null;
  const url = sanitizeEnvValue(
    process.env.SUPABASE_URL ||
      process.env.NEXT_PUBLIC_SUPABASE_URL ||
      process.env.VITE_SUPABASE_URL
  ).replace(/\/+$/, "");
  const anon = sanitizeEnvValue(
    process.env.SUPABASE_ANON_KEY ||
      process.env.SUPABASE_PUBLISHABLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      process.env.VITE_SUPABASE_ANON_KEY ||
      process.env.VITE_SUPABASE_PUBLISHABLE_KEY
  );
  if (!url || !anon || url.includes("your-project-") || anon.includes("your_supabase_")) {
    return null;
  }
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.hostname !== "localhost") return null;
    return createClient(parsed.origin, anon, {
      auth: { autoRefreshToken: false, persistSession: false },
      global: { headers: { Authorization: `Bearer ${bearerToken}` } }
    });
  } catch {
    return null;
  }
}

export function isSafeHttpUrl(raw: unknown): raw is string {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "0.0.0.0" ||
      host === "169.254.169.254" ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host.endsWith(".local")
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function asNumber(val: unknown): number | null {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string" && val.trim() !== "") {
    const n = Number(val);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function asString(val: unknown, fallback = ""): string {
  return typeof val === "string" ? val.trim() : fallback;
}

function asStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .map((item) => {
      if (typeof item === "string") return item.trim();
      if (item && typeof item === "object") {
        const name = (item as any).slug || (item as any).name || (item as any).code || (item as any).tag;
        if (typeof name === "string") return name.trim();
      }
      return "";
    })
    .filter(Boolean);
}

function normalizeAssets(val: unknown): Array<{ url: string; label?: string; type?: string }> {
  const items = Array.isArray(val) ? val : val && typeof val === "object" ? [val] : typeof val === "string" ? [val] : [];
  const out: Array<{ url: string; label?: string; type?: string }> = [];
  const seen = new Set<string>();
  for (const item of items) {
    if (typeof item === "string" && isSafeHttpUrl(item)) {
      if (!seen.has(item)) {
        seen.add(item);
        out.push({ url: item });
      }
    } else if (item && typeof item === "object") {
      const url =
        (item as any).url ||
        (item as any).cdnUrl ||
        (item as any).src ||
        (item as any).href ||
        (item as any).fileUrl ||
        (item as any).downloadUrl ||
        (item as any).mediaUrl ||
        (item as any).assetUrl ||
        (item as any).previewUrl ||
        (item as any).thumbnailUrl;
      if (isSafeHttpUrl(url) && !seen.has(url)) {
        seen.add(url);
        out.push({
          url,
          label: asString((item as any).title || (item as any).label || (item as any).name) || undefined,
          type: asString((item as any).type || (item as any).mimeType || (item as any).contentType || (item as any).kind) || undefined
        });
      }
    }
  }
  return out;
}

function extractListPayload(raw: any): any[] {
  if (Array.isArray(raw)) return raw;
  if (!raw || typeof raw !== "object") return [];
  const candidates = [
    raw.data,
    raw.result,
    raw.payload,
    raw.items,
    raw.campaigns,
    raw.slots,
    raw.results,
    raw.records,
    raw.rows,
    raw.docs,
    raw.list,
    raw.entries
  ];
  for (const c of candidates) {
    if (Array.isArray(c)) return c;
    if (c && typeof c === "object") {
      if (Array.isArray(c.items)) return c.items;
      if (Array.isArray(c.campaigns)) return c.campaigns;
      if (Array.isArray(c.slots)) return c.slots;
      if (Array.isArray(c.results)) return c.results;
      if (Array.isArray(c.records)) return c.records;
      if (Array.isArray(c.rows)) return c.rows;
      if (Array.isArray(c.docs)) return c.docs;
      if (Array.isArray(c.list)) return c.list;
      if (Array.isArray(c.entries)) return c.entries;
      if (Array.isArray(c.data)) return c.data;
    }
  }
  return [];
}

function extractObjectPayload(raw: any): any {
  if (!raw || typeof raw !== "object") return {};
  if (raw.data && typeof raw.data === "object" && !Array.isArray(raw.data)) return raw.data;
  if (raw.campaign && typeof raw.campaign === "object") return raw.campaign;
  if (raw.slot && typeof raw.slot === "object") return raw.slot;
  return raw;
}

function normalizeCampaign(rawInput: any): NormalizedBrandCampaign | null {
  if (!rawInput || typeof rawInput !== "object") return null;
  const raw =
    rawInput.campaign && typeof rawInput.campaign === "object" && !rawInput.id && !rawInput.campaignId
      ? { ...rawInput.campaign, ...rawInput }
      : rawInput;
  const rawId = raw.id ?? raw.campaignId ?? raw._id;
  const id =
    typeof rawId === "string"
      ? rawId.trim()
      : typeof rawId === "number" && Number.isFinite(rawId)
      ? String(rawId)
      : "";
  if (!id) return null;

  const brandObj = raw.brand || raw.advertiser || raw.client || raw.agencyClient || raw.clientBrand || raw.company || raw.merchant || raw.owner || {};
  const brandName =
    asString(
      raw.brandName ||
        raw.advertiserName ||
        raw.clientName ||
        raw.companyName ||
        raw.advertiserDisplayName ||
        brandObj.name ||
        brandObj.brandName ||
        brandObj.businessName ||
        brandObj.companyName ||
        brandObj.displayName ||
        brandObj.username
    ) || "Brand Advertiser";

  const logoCandidate = asString(
    raw.brandLogoUrl ||
      raw.logoUrl ||
      raw.advertiserLogoUrl ||
      brandObj.logoUrl ||
      brandObj.imageUrl ||
      brandObj.avatarUrl
  );
  const assets = normalizeAssets(raw.assets || raw.mediaAssets || raw.creativeAssets);
  const coverCandidate = asString(
    raw.coverImageUrl ||
      raw.coverUrl ||
      raw.bannerUrl ||
      raw.thumbnailUrl ||
      raw.imageUrl ||
      raw.previewImageUrl
  );
  const firstImageAsset = assets.find(
    (a) =>
      (a.type && /^image\//i.test(a.type)) ||
      /\.(png|jpe?g|webp|gif|avif)(\?|$)/i.test(a.url)
  );
  const coverImageUrl = isSafeHttpUrl(coverCandidate)
    ? coverCandidate
    : firstImageAsset?.url;

  const rawTiers = Array.isArray(raw.flatPayoutTiers) ? raw.flatPayoutTiers : [];
  const flatPayoutTiers = rawTiers
    .map((t: any) => ({
      minViews: Number(t?.minViews ?? 0),
      payoutPercent: Number(t?.payoutPercent ?? 0)
    }))
    .filter((t: any) => Number.isFinite(t.minViews) && Number.isFinite(t.payoutPercent));

  const maxSlots = asNumber(raw.maxSlots ?? raw.totalSlots);
  const claimedSlots = asNumber(raw.claimedSlots ?? raw.reservedSlots ?? raw.filledSlots ?? raw._count?.slots);
  let remainingSlots = asNumber(raw.remainingSlots ?? raw.availableSlots ?? raw.slotsRemaining);
  if (remainingSlots === null && maxSlots !== null && claimedSlots !== null) {
    remainingSlots = Math.max(0, maxSlots - claimedSlots);
  }

  return {
    id,
    title: asString(raw.title || raw.name) || "Untitled Campaign",
    brandName,
    brandLogoUrl: isSafeHttpUrl(logoCandidate) ? logoCandidate : undefined,
    coverImageUrl,
    description: asString(
      raw.description || raw.brief || raw.creatorBrief || raw.instructions || raw.summary || raw.requirements || raw.details
    ),
    campaignType: asString(raw.campaignType || raw.type, "STANDARD_VIDEO"),
    campaignMode: asString(raw.campaignMode || raw.mode) || undefined,
    payoutType: asString(raw.payoutType, "CPM_SOCIAL"),
    rateAmount: asNumber(
      raw.creatorCpmRate ??
        raw.creatorRate ??
        raw.payoutRate ??
        raw.advertiserCpmRate ??
        raw.rate ??
        raw.cpmRate ??
        raw.flatRate ??
        raw.fixedFee ??
        raw.rewardAmount ??
        raw.payoutAmount ??
        raw.amount
    ),
    currency: asString(raw.currency, "USD").toUpperCase(),
    flatPayoutTiers,
    totalBudget: asNumber(raw.totalBudget ?? raw.budget),
    remainingBudget: asNumber(raw.remainingBudget ?? raw.budgetRemaining),
    maxSlots,
    remainingSlots,
    claimedSlots,
    targetPlatforms: asStringArray(raw.targetPlatforms || raw.platforms || raw.channels),
    countryAllowlist: asStringArray(raw.countryAllowlist || raw.countries || raw.targetCountries),
    targetNiches: asStringArray(raw.targetNiches || raw.niches || raw.categories),
    minKycTier: asNumber(raw.minKycTier),
    minCreatorLevel: asNumber(raw.minCreatorLevel),
    requiredHashtags: asStringArray(raw.requiredHashtags || raw.hashtags),
    captionTemplate: asString(raw.captionTemplate) || undefined,
    adDisclosureRequired: Boolean(
      raw.adDisclosureRequired ?? raw.requiresDisclosure ?? (Array.isArray(raw.requiredHashtags) && raw.requiredHashtags.some((h: string) => /#?ad\b/i.test(String(h))))
    ),
    assets,
    status: asString(raw.status, "ACTIVE").toUpperCase(),
    expiresAt: asString(raw.expiresAt || raw.endDate || raw.endsAt) || undefined,
    createdAt: asString(raw.createdAt) || undefined,
    featured: Boolean(raw.featured || raw.isFeatured || raw.sponsored)
  };
}

function mapSlotStatus(rawStatus: string): string {
  const s = (rawStatus || "").toUpperCase();
  if (!s) return "pending";
  if (["APPROVED", "VERIFIED", "COMPLETED", "PAID", "SETTLED"].includes(s)) return "approved";
  if (["REJECTED", "DECLINED", "DENIED", "DISQUALIFIED"].includes(s)) return "rejected";
  if (["EXPIRED", "CANCELLED", "CANCELED", "FORFEITED"].includes(s)) return "expired";
  if (["SUBMITTED", "IN_REVIEW", "UNDER_REVIEW", "PENDING_REVIEW", "PENDING_VERIFICATION", "PENDING"].includes(s)) {
    return "submitted";
  }
  if (["RESERVED", "ACTIVE", "CLAIMED", "OPEN"].includes(s)) return "reserved";
  return s.toLowerCase();
}

function normalizeSlot(raw: any): NormalizedCreatorSlot | null {
  if (!raw || typeof raw !== "object") return null;
  const id = asString(raw.id || raw.slotId || raw._id);
  const campaignObj = raw.campaign && typeof raw.campaign === "object" ? raw.campaign : {};
  const campaignId = asString(raw.campaignId || campaignObj.id);
  if (!id && !campaignId) return null;

  const rawStatus = asString(raw.status || "RESERVED").toUpperCase();
  const brandObj = campaignObj.brand || campaignObj.advertiser || raw.brand || {};

  const proofUrls = Array.isArray(raw.postProofUrls)
    ? raw.postProofUrls.filter((u: unknown) => isSafeHttpUrl(u))
    : [];

  return {
    id: id || campaignId,
    campaignId,
    campaignTitle: asString(raw.campaignTitle || campaignObj.title) || "Brand Campaign",
    brandName:
      asString(raw.brandName || campaignObj.brandName || campaignObj.advertiserName || brandObj.name) ||
      "Brand Advertiser",
    campaignType: asString(raw.campaignType || campaignObj.campaignType) || undefined,
    payoutType: asString(raw.payoutType || campaignObj.payoutType) || undefined,
    rateAmount: asNumber(
      raw.rateAmount ??
        raw.payoutRate ??
        campaignObj.creatorCpmRate ??
        campaignObj.advertiserCpmRate
    ),
    currency: asString(raw.currency || campaignObj.currency, "USD").toUpperCase(),
    status: mapSlotStatus(rawStatus),
    rawStatus,
    platform: asString(raw.platform) || undefined,
    postUrl: isSafeHttpUrl(raw.postUrl) ? raw.postUrl : undefined,
    postProofUrls: proofUrls,
    originalAssetUrl: isSafeHttpUrl(raw.originalAssetUrl) ? raw.originalAssetUrl : undefined,
    adDisclosureIncluded: Boolean(raw.adDisclosureIncluded),
    verifiedViews: asNumber(raw.totalViews ?? raw.verifiedViews ?? raw.views) ?? 0,
    earningsPending: asNumber(raw.pendingEarnings ?? raw.earningsPending ?? raw.accruedEarnings) ?? 0,
    earningsAvailable: asNumber(raw.availableEarnings ?? raw.earningsAvailable ?? raw.earnedAmount ?? raw.totalEarned) ?? 0,
    resolvedFlatPayoutPercent: asNumber(raw.resolvedFlatPayoutPercent),
    instructions: asString(raw.instructions || campaignObj.description || campaignObj.brief) || undefined,
    requiredHashtags: asStringArray(raw.requiredHashtags || campaignObj.requiredHashtags),
    targetPlatforms: asStringArray(raw.targetPlatforms || campaignObj.targetPlatforms),
    captionTemplate: asString(raw.captionTemplate || campaignObj.captionTemplate) || undefined,
    assets: normalizeAssets(raw.assets || campaignObj.assets),
    failureReason: asString(raw.rejectionReason || raw.failureReason || raw.reviewNote) || undefined,
    expiresAt: asString(raw.expiresAt || raw.deadline || campaignObj.endsAt) || undefined,
    submittedAt: asString(raw.submittedAt) || undefined,
    approvedAt: asString(raw.approvedAt) || undefined,
    createdAt: asString(raw.createdAt || raw.reservedAt) || undefined,
    updatedAt: asString(raw.updatedAt) || undefined,
    source: "ugc_africa"
  };
}

function humanizeUgcError(
  status: number,
  body: any,
  fallback: string
): { code: string; message: string; requiredScopes?: string[]; grantedScopes?: string[] } {
  const errObj = body?.error && typeof body.error === "object" ? body.error : {};
  const rawCode = String(errObj.code || body?.code || "").trim().toUpperCase();
  const rawMsg = String(errObj.message || (typeof body?.error === "string" ? body.error : "") || body?.message || "").trim();
  const requiredScopes = Array.isArray(errObj.requiredScopes)
    ? errObj.requiredScopes.map((s: unknown) => String(s || "").trim()).filter(Boolean)
    : Array.isArray(body?.requiredScopes)
    ? body.requiredScopes.map((s: unknown) => String(s || "").trim()).filter(Boolean)
    : undefined;
  const grantedScopes = Array.isArray(errObj.grantedScopes)
    ? errObj.grantedScopes.map((s: unknown) => String(s || "").trim()).filter(Boolean)
    : Array.isArray(body?.grantedScopes)
    ? body.grantedScopes.map((s: unknown) => String(s || "").trim()).filter(Boolean)
    : undefined;

  if (status === 401 || rawCode === "UNAUTHORIZED") {
    return {
      code: "UGC_UNAUTHORIZED",
      message: "Authentication with UGC Africa failed. Please verify that your server API key is valid and active."
    };
  }
  if (status === 403 || rawCode === "FORBIDDEN") {
    if (rawCode === "FEATURE_NOT_AVAILABLE") {
      return {
        code: "FEATURE_NOT_AVAILABLE",
        message: "This campaign feature is not currently enabled on the connected UGC Africa account.",
        requiredScopes,
        grantedScopes
      };
    }
    if ((requiredScopes && requiredScopes.length > 0) || /scope/i.test(rawMsg)) {
      const scopes = requiredScopes ? requiredScopes.join(", ") : "";
      return {
        code: "MISSING_SCOPE",
        message: scopes
          ? `The connected UGC Africa API key is missing required permissions: ${scopes}.`
          : "The connected UGC Africa API key does not have permission for this action.",
        requiredScopes,
        grantedScopes
      };
    }
    return {
      code: "UGC_FORBIDDEN",
      message: rawMsg || "This action is not permitted by UGC Africa for your current account tier or campaign rules.",
      requiredScopes,
      grantedScopes
    };
  }
  if (status === 404) {
    return {
      code: "NOT_FOUND",
      message: "This campaign or slot is no longer available on UGC Africa."
    };
  }
  if (status === 409) {
    if (/already|duplicate|reserved|exists/i.test(rawMsg)) {
      return {
        code: "DUPLICATE_APPLICATION",
        message: "You have already applied or reserved a slot for this campaign."
      };
    }
    return {
      code: "CONFLICT",
      message: rawMsg || "This action conflicted with an existing request. Please refresh and check your application status."
    };
  }
  if (status === 429 || rawCode === "RATE_LIMIT_EXCEEDED") {
    return {
      code: "RATE_LIMITED",
      message: "Too many requests were sent to UGC Africa. Please wait a moment and try again."
    };
  }
  if (/expired|ended|closed/i.test(rawMsg)) {
    return {
      code: "CAMPAIGN_EXPIRED",
      message: "This campaign has expired or is no longer accepting submissions."
    };
  }
  if (/slot.*full|no.*slot|sold out/i.test(rawMsg)) {
    return {
      code: "NO_SLOTS_AVAILABLE",
      message: "All available slots for this campaign have been claimed."
    };
  }
  if (/kyc|verification|eligib|country/i.test(rawMsg)) {
    return {
      code: "NOT_ELIGIBLE",
      message: rawMsg
    };
  }

  return {
    code: rawCode || `UGC_HTTP_${status}`,
    message: rawMsg || fallback,
    requiredScopes,
    grantedScopes
  };
}

type UgcGatewayResult = {
  ok: boolean;
  status: number;
  data?: any;
  code?: string;
  message?: string;
  requiredScopes?: string[];
  grantedScopes?: string[];
};

async function callUgcGateway(
  method: "GET" | "POST",
  endpointPath: string,
  options: {
    query?: Record<string, string | number | undefined>;
    body?: Record<string, unknown>;
    idempotencyKey?: string;
    timeoutMs?: number;
  } = {}
): Promise<UgcGatewayResult> {
  const apiKey = getUgcApiKey();
  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      code: "UGC_NOT_CONFIGURED",
      message:
        "Brand Campaigns is not connected to UGC Africa yet. Configure UGC_AFRICA_API_KEY in your server environment variables to load live campaigns."
    };
  }

  const base = getUgcBaseUrl();
  const url = new URL(`${base}${endpointPath}`);
  if (options.query) {
    for (const [k, v] of Object.entries(options.query)) {
      if (v !== undefined && String(v).trim() !== "") {
        url.searchParams.set(k, String(v).trim());
      }
    }
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    Accept: "application/json"
  };
  if (method === "POST") {
    headers["Content-Type"] = "application/json";
    if (options.idempotencyKey) {
      headers["Idempotency-Key"] = options.idempotencyKey;
    }
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeoutMs || 15000);
    const response = await fetch(url.toString(), {
      method,
      headers,
      body: method === "POST" ? JSON.stringify(options.body || {}) : undefined,
      signal: controller.signal
    });
    clearTimeout(timer);

    const text = await response.text();
    let parsed: any = null;
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = { message: text.slice(0, 300) };
      }
    }

    if (!response.ok || (parsed && typeof parsed === "object" && parsed.success === false)) {
      const effectiveStatus = response.ok ? 502 : response.status;
      const mapped = humanizeUgcError(
        effectiveStatus,
        parsed,
        "Unable to complete the request with UGC Africa right now."
      );
      return {
        ok: false,
        status: effectiveStatus >= 400 && effectiveStatus < 600 ? effectiveStatus : 502,
        code: mapped.code,
        message: mapped.message,
        requiredScopes: mapped.requiredScopes,
        grantedScopes: mapped.grantedScopes
      };
    }

    return { ok: true, status: response.status, data: parsed };
  } catch (err: any) {
    const isAbort = err?.name === "AbortError";
    console.error("[UGC Africa API Request Error]:", isAbort ? "timeout" : err?.message || err);
    return {
      ok: false,
      status: 502,
      code: isAbort ? "UGC_TIMEOUT" : "UGC_NETWORK_ERROR",
      message: isAbort
        ? "UGC Africa took too long to respond. Please try again."
        : "Unable to reach UGC Africa right now. Please try again in a moment."
    };
  }
}

export type UgcCampaignDiagnosticState =
  | "api_key_missing"
  | "api_key_rejected"
  | "insufficient_permissions"
  | "endpoint_or_request_error"
  | "provider_zero_campaigns"
  | "response_parsing_mismatch"
  | "campaigns_available";

function getTopLevelKeys(payload: any): string[] {
  if (Array.isArray(payload)) return ["<array>"];
  if (payload && typeof payload === "object") return Object.keys(payload).slice(0, 15);
  return payload === null || payload === undefined ? [] : [typeof payload];
}

// =========================================================================
// Public-facing Backend Service Methods
// =========================================================================

export async function getBrandCampaignsStatus(options?: { liveProbe?: boolean }) {
  const configured = isUgcAfricaConfigured();
  const baseUrl = getUgcBaseUrl();
  const endpoint = "/actions-gateway/campaigns/discover";
  const supabaseConfigured = Boolean(getServiceSupabaseClient());
  const webhookConfigured = Boolean(getUgcWebhookSecret());
  const shouldProbe = options?.liveProbe !== false;

  const baseStatus = {
    success: true,
    configured,
    webhookConfigured,
    supabaseConfigured,
    baseUrl,
    endpoint,
    requiredEnvVars: [
      "UGC_AFRICA_API_KEY",
      "UGC_AFRICA_BASE_URL",
      "UGC_AFRICA_WEBHOOK_SECRET"
    ],
    supportedPlatforms: [...SUPPORTED_UGC_PLATFORMS],
    commissionNote:
      "UGC Africa's documented Partner Program pays commission on UGC's earned platform margin from referred advertiser accounts rather than deducting from creator payouts. No deductions are applied."
  };

  if (!configured) {
    return {
      ...baseStatus,
      liveProbeExecuted: false,
      diagnosticState: "api_key_missing" as UgcCampaignDiagnosticState,
      upstreamStatus: 503,
      upstreamCode: "UGC_NOT_CONFIGURED",
      rawCampaignCount: 0,
      parsedCampaignCount: 0,
      totalAvailable: 0,
      responseTopLevelKeys: [] as string[],
      message: "UGC_AFRICA_API_KEY is missing or too short on the server."
    };
  }

  if (!shouldProbe) {
    return {
      ...baseStatus,
      liveProbeExecuted: false,
      message: "Server environment variables checked without probing UGC Africa upstream."
    };
  }

  const probe = await callUgcGateway("GET", endpoint, {
    query: { page: 1, limit: 5 },
    timeoutMs: 10000
  });

  if (!probe.ok) {
    let diagnosticState: UgcCampaignDiagnosticState = "endpoint_or_request_error";
    if (probe.status === 401 || probe.code === "UGC_UNAUTHORIZED") {
      diagnosticState = "api_key_rejected";
    } else if (
      probe.status === 403 ||
      probe.code === "MISSING_SCOPE" ||
      probe.code === "UGC_FORBIDDEN" ||
      probe.code === "FEATURE_NOT_AVAILABLE"
    ) {
      diagnosticState = "insufficient_permissions";
    }

    return {
      ...baseStatus,
      liveProbeExecuted: true,
      diagnosticState,
      upstreamStatus: probe.status,
      upstreamCode: probe.code || "UGC_ERROR",
      requiredScopes: probe.requiredScopes || [],
      grantedScopes: probe.grantedScopes || [],
      rawCampaignCount: 0,
      parsedCampaignCount: 0,
      totalAvailable: 0,
      responseTopLevelKeys: [] as string[],
      message: probe.message || "Unable to reach UGC Africa discover endpoint."
    };
  }

  const rawItems = extractListPayload(probe.data);
  const parsedCampaigns = rawItems
    .map(normalizeCampaign)
    .filter((c): c is NormalizedBrandCampaign => c !== null);
  const meta = probe.data?.meta || probe.data?.pagination || probe.data?.data?.meta || probe.data?.data?.pagination || {};
  const totalAvailable = Math.max(
    parsedCampaigns.length,
    asNumber(meta.total ?? meta.count ?? meta.totalCount ?? meta.totalItems ?? probe.data?.total ?? probe.data?.count) ??
      parsedCampaigns.length
  );
  const responseTopLevelKeys = getTopLevelKeys(probe.data);

  let diagnosticState: UgcCampaignDiagnosticState = "campaigns_available";
  let message = `Connected to UGC Africa. ${parsedCampaigns.length} sample campaign(s) parsed (${totalAvailable} total available).`;

  if (rawItems.length > 0 && parsedCampaigns.length === 0) {
    diagnosticState = "response_parsing_mismatch";
    message = `UGC Africa returned ${rawItems.length} item(s), but 0 could be parsed as valid campaigns.`;
  } else if (rawItems.length === 0) {
    diagnosticState = "provider_zero_campaigns";
    message =
      "Connected to UGC Africa (HTTP 200), and the API returned 0 open campaigns for this API key's creator eligibility/KYC/country filters.";
  }

  // Optional non-secret eligibility snapshot if key includes account:read
  let accountEligibility: Record<string, unknown> | undefined;
  if (diagnosticState === "provider_zero_campaigns") {
    const acctRes = await callUgcGateway("GET", "/actions-gateway/platform/account", {
      timeoutMs: 6000
    });
    if (acctRes.ok && acctRes.data && typeof acctRes.data === "object") {
      const a = extractObjectPayload(acctRes.data);
      accountEligibility = {
        accountType: asString(a.accountType || a.role || a.type) || undefined,
        kycTier: asNumber(a.kycTier ?? a.kycLevel),
        creatorLevel: asNumber(a.creatorLevel),
        country: asString(a.country) || undefined,
        verified: typeof a.verified === "boolean" ? a.verified : undefined
      };
    }
  }

  return {
    ...baseStatus,
    liveProbeExecuted: true,
    diagnosticState,
    upstreamStatus: probe.status,
    upstreamCode: "OK",
    rawCampaignCount: rawItems.length,
    parsedCampaignCount: parsedCampaigns.length,
    totalAvailable,
    responseTopLevelKeys,
    ...(accountEligibility ? { accountEligibility } : {}),
    message
  };
}

export async function discoverBrandCampaigns(params: {
  search?: string;
  platform?: string;
  payoutType?: string;
  campaignType?: string;
  country?: string;
  sort?: string;
  page?: number;
  limit?: number;
}) {
  const safeLimit = Math.min(50, Math.max(1, Number(params.limit) || 20));
  const safePage = Math.max(1, Number(params.page) || 1);

  const result = await callUgcGateway("GET", "/actions-gateway/campaigns/discover", {
    query: {
      search: params.search?.slice(0, 120),
      platform: params.platform?.slice(0, 40),
      payoutType: params.payoutType?.slice(0, 40),
      campaignType: params.campaignType?.slice(0, 40),
      country: params.country?.slice(0, 8),
      sort: params.sort?.slice(0, 32),
      page: safePage,
      limit: safeLimit
    }
  });

  if (!result.ok) {
    if (result.code !== "UGC_NOT_CONFIGURED") {
      console.warn("[UGC Campaigns Discover Failed]:", {
        status: result.status,
        code: result.code || "UNKNOWN",
        configured: isUgcAfricaConfigured()
      });
    }
    return {
      status: result.status,
      success: false,
      configured: isUgcAfricaConfigured(),
      code: result.code,
      error: result.message,
      campaigns: [] as NormalizedBrandCampaign[]
    };
  }

  const rawItems = extractListPayload(result.data);
  const campaigns = rawItems
    .map(normalizeCampaign)
    .filter(
      (c): c is NormalizedBrandCampaign =>
        c !== null &&
        !["DRAFT", "PAUSED", "CANCELLED", "CANCELED", "COMPLETED", "EXPIRED"].includes(c.status)
    );

  if (rawItems.length > 0 && campaigns.length === 0) {
    const topLevelKeys = getTopLevelKeys(result.data);
    console.error("[UGC Campaigns Parse Mismatch]:", {
      status: result.status,
      topLevelKeys,
      rawCount: rawItems.length,
      normalizedCount: 0
    });
    return {
      status: 502,
      success: false,
      configured: true,
      code: "RESPONSE_PARSING_MISMATCH",
      error: "UGC Africa returned campaign records, but Creator X could not parse them cleanly. Check /api/campaigns/status for diagnostics.",
      campaigns: [] as NormalizedBrandCampaign[]
    };
  }

  if (campaigns.length === 0) {
    const topLevelKeys = getTopLevelKeys(result.data);
    console.info("[UGC Campaigns Discover Empty]:", {
      status: result.status,
      topLevelKeys,
      rawCount: rawItems.length,
      normalizedCount: campaigns.length,
      page: safePage,
      limit: safeLimit
    });
  }

  const meta = result.data?.meta || result.data?.pagination || result.data?.data?.meta || result.data?.data?.pagination || {};
  const reportedTotal = asNumber(
    meta.total ?? meta.count ?? meta.totalCount ?? meta.totalItems ?? result.data?.total ?? result.data?.count
  );
  const totalPages = asNumber(meta.totalPages ?? meta.pages);
  const total = Math.max(campaigns.length, reportedTotal ?? campaigns.length);
  const hasMore = Boolean(
    meta.hasMore ??
      meta.hasNextPage ??
      (totalPages !== null ? safePage < totalPages : safePage * safeLimit < total || (reportedTotal === null && campaigns.length >= safeLimit))
  );

  return {
    status: 200,
    success: true,
    configured: true,
    campaigns,
    page: asNumber(meta.page) ?? safePage,
    limit: asNumber(meta.limit) ?? safeLimit,
    total,
    hasMore
  };
}

export async function listMyBrandCampaignSlots(
  auth: MusicAuthIdentity & { bearerToken?: string },
  statusFilter?: string
) {
  if (!auth.authenticated || !auth.uid) {
    return {
      status: 401,
      success: false,
      code: "AUTH_REQUIRED",
      error: "Please sign in to view your brand campaign applications.",
      slots: [] as NormalizedCreatorSlot[]
    };
  }

  const serviceSb = getServiceSupabaseClient();
  const readSb = serviceSb || getUserSupabaseClient(auth.bearerToken);
  let dbRows: any[] = [];
  if (readSb) {
    try {
      const { data, error } = await readSb
        .from("brand_campaign_applications")
        .select("*")
        .eq("user_id", auth.uid)
        .order("created_at", { ascending: false });
      if (error) {
        console.error("[UGC Campaigns DB Read Error]:", error.code || "", error.message || "");
      } else if (Array.isArray(data)) {
        dbRows = data;
      }
    } catch (err: any) {
      console.error("[UGC Campaigns DB Read Exception]:", err?.message || err);
    }
  }

  const ugcRes = isUgcAfricaConfigured()
    ? await callUgcGateway("GET", "/actions-gateway/slots/mine", {
        query: { status: statusFilter?.slice(0, 40) }
      })
    : null;

  const ugcSlots: NormalizedCreatorSlot[] = ugcRes?.ok
    ? extractListPayload(ugcRes.data)
        .map(normalizeSlot)
        .filter((s): s is NormalizedCreatorSlot => s !== null)
    : [];

  // Reconcile DB rows (scoped strictly to the signed-in Creator X user) with live UGC Africa slots
  const mergedMap = new Map<string, NormalizedCreatorSlot>();
  const ugcBySlotId = new Map<string, NormalizedCreatorSlot>();
  const ugcByCampaignId = new Map<string, NormalizedCreatorSlot>();

  for (const s of ugcSlots) {
    ugcBySlotId.set(s.id, s);
    if (s.campaignId) ugcByCampaignId.set(s.campaignId, s);
  }

  const syncUpdates: Array<Promise<void>> = [];

  for (const row of dbRows) {
    const live = (row.slot_id && ugcBySlotId.get(row.slot_id)) || ugcByCampaignId.get(row.campaign_id);
    const snap = row.campaign_snapshot && typeof row.campaign_snapshot === "object" ? row.campaign_snapshot : {};
    if (live) {
      mergedMap.set(live.id, {
        ...live,
        campaignTitle: live.campaignTitle || row.campaign_title || snap.title || "Brand Campaign",
        brandName: live.brandName || row.brand_name || snap.brandName || "Brand Advertiser",
        instructions: live.instructions || asString(snap.description) || undefined,
        requiredHashtags: live.requiredHashtags.length > 0 ? live.requiredHashtags : asStringArray(snap.requiredHashtags),
        targetPlatforms: live.targetPlatforms.length > 0 ? live.targetPlatforms : asStringArray(snap.targetPlatforms),
        captionTemplate: live.captionTemplate || asString(snap.captionTemplate) || undefined,
        assets: live.assets.length > 0 ? live.assets : normalizeAssets(snap.assets),
        expiresAt: live.expiresAt || asString(snap.expiresAt) || undefined
      });
      // Persist latest verified status back into Supabase exclusively via service_role (awaited for serverless safety)
      if (serviceSb) {
        syncUpdates.push(
          Promise.resolve(
            serviceSb
              .from("brand_campaign_applications")
              .update({
                slot_id: live.id,
                status: live.status,
                raw_status: live.rawStatus,
                payout_rate: live.rateAmount !== null && live.rateAmount >= 0 ? live.rateAmount : null,
                payout_currency: live.currency || "USD",
                verified_views: Math.max(0, Math.round(live.verifiedViews)),
                earnings_pending: Math.max(0, live.earningsPending),
                earnings_available: Math.max(0, live.earningsAvailable),
                approved_at: live.approvedAt || undefined,
                last_synced_at: new Date().toISOString(),
                updated_at: new Date().toISOString()
              })
              .eq("id", row.id)
              .eq("user_id", auth.uid)
          )
            .then(({ error }) => {
              if (error) {
                console.error("[UGC Campaigns Sync Update Error]:", error.code || "", error.message || "");
              }
            })
            .catch((err: any) => {
              console.error("[UGC Campaigns Sync Update Exception]:", err?.message || err);
            })
        );
      }
    } else {
      mergedMap.set(row.slot_id || row.campaign_id, {
        id: row.slot_id || row.campaign_id,
        campaignId: row.campaign_id,
        campaignTitle: row.campaign_title || snap.title || "Brand Campaign",
        brandName: row.brand_name || snap.brandName || "Brand Advertiser",
        campaignType: row.campaign_type || snap.campaignType || undefined,
        payoutType: row.payout_type || snap.payoutType || undefined,
        rateAmount: asNumber(row.payout_rate ?? snap.rateAmount),
        currency: asString(row.payout_currency || snap.currency, "USD").toUpperCase(),
        status: mapSlotStatus(row.status || "reserved"),
        rawStatus: String(row.raw_status || row.status || "RESERVED").toUpperCase(),
        platform: row.platform || undefined,
        postUrl: row.post_url || undefined,
        postProofUrls: Array.isArray(row.post_proof_urls) ? row.post_proof_urls : [],
        originalAssetUrl: row.original_asset_url || undefined,
        adDisclosureIncluded: Boolean(row.ad_disclosure_included),
        verifiedViews: asNumber(row.verified_views) ?? 0,
        earningsPending: asNumber(row.earnings_pending) ?? 0,
        earningsAvailable: asNumber(row.earnings_available) ?? 0,
        instructions: asString(snap.description) || undefined,
        requiredHashtags: asStringArray(snap.requiredHashtags),
        targetPlatforms: asStringArray(snap.targetPlatforms),
        captionTemplate: asString(snap.captionTemplate) || undefined,
        assets: normalizeAssets(snap.assets),
        failureReason: row.last_error || undefined,
        expiresAt: asString(snap.expiresAt) || undefined,
        submittedAt: row.submitted_at || undefined,
        approvedAt: row.approved_at || undefined,
        createdAt: row.created_at || undefined,
        updatedAt: row.updated_at || undefined,
        source: "synced"
      });
    }
  }

  if (syncUpdates.length > 0) {
    await Promise.all(syncUpdates);
  }

  // Security: do NOT expose unassigned slots from a shared API-key UGC Africa account
  // to creators who have no matching application record in brand_campaign_applications.
  const allSlots = Array.from(mergedMap.values());
  const filtered =
    statusFilter && statusFilter !== "all"
      ? allSlots.filter((s) => s.status.toLowerCase() === statusFilter.toLowerCase())
      : allSlots;

  const warningParts: string[] = [];
  if (ugcRes && !ugcRes.ok && ugcRes.message) {
    warningParts.push(ugcRes.message);
  }
  if (!serviceSb) {
    warningParts.push(
      "Server-side database syncing is unavailable until SUPABASE_SERVICE_ROLE_KEY is configured."
    );
  }

  return {
    status: ugcRes && !ugcRes.ok && filtered.length === 0 ? ugcRes.status : 200,
    success: true,
    configured: isUgcAfricaConfigured(),
    warning: warningParts.length > 0 ? warningParts.join(" ") : undefined,
    slots: filtered
  };
}

export async function reserveCampaignSlot(
  campaignIdRaw: string,
  body: {
    deviceFingerprint?: string;
    campaignSnapshot?: Partial<NormalizedBrandCampaign>;
  },
  auth: MusicAuthIdentity & { bearerToken?: string }
) {
  if (!auth.authenticated || !auth.uid) {
    return {
      status: 401,
      success: false,
      code: "AUTH_REQUIRED",
      error: "Please sign in to your Creator X account before applying to a brand campaign."
    };
  }

  const campaignId = String(campaignIdRaw || "").trim();
  if (!campaignId || campaignId.length > 160 || /\.\./.test(campaignId) || !/^[a-zA-Z0-9_.:-]+$/.test(campaignId)) {
    return {
      status: 400,
      success: false,
      code: "INVALID_CAMPAIGN_ID",
      error: "Invalid campaign identifier."
    };
  }

  const serviceSb = getServiceSupabaseClient();
  const readSb = serviceSb || getUserSupabaseClient(auth.bearerToken);

  // Prevent duplicate applications for the same user + campaign
  if (readSb) {
    try {
      const { data: existing } = await readSb
        .from("brand_campaign_applications")
        .select("id, slot_id, status")
        .eq("user_id", auth.uid)
        .eq("campaign_id", campaignId)
        .maybeSingle();
      if (existing && !["expired", "rejected"].includes(String(existing.status || "").toLowerCase())) {
        return {
          status: 409,
          success: false,
          code: "DUPLICATE_APPLICATION",
          error: "You have already applied or reserved a slot for this campaign."
        };
      }
    } catch {
      // continue if table doesn't exist yet
    }
  }

  const idempotencyKey = `cx_${auth.uid.slice(0, 12)}_${campaignId.slice(0, 24)}_${crypto
    .createHash("sha256")
    .update(`${auth.uid}:${campaignId}:reserve`)
    .digest("hex")
    .slice(0, 16)}`;

  const payload: Record<string, unknown> = { idempotencyKey };
  if (typeof body?.deviceFingerprint === "string" && body.deviceFingerprint.trim()) {
    payload.deviceFingerprint = body.deviceFingerprint.trim().slice(0, 256);
  }

  const result = await callUgcGateway(
    "POST",
    `/actions-gateway/campaigns/${encodeURIComponent(campaignId)}/slots/reserve`,
    { body: payload, idempotencyKey }
  );

  if (!result.ok) {
    return {
      status: result.status,
      success: false,
      code: result.code,
      error: result.message
    };
  }

  const rawSlot = extractObjectPayload(result.data);
  const slot = normalizeSlot({
    ...rawSlot,
    campaignId: rawSlot.campaignId || campaignId,
    campaignTitle: rawSlot.campaignTitle || body?.campaignSnapshot?.title,
    brandName: rawSlot.brandName || body?.campaignSnapshot?.brandName
  });

  const snap = body?.campaignSnapshot || {};
  // Persist authoritative financial & status values strictly from the UGC Africa API response
  // (never trust client-supplied payout rates or currencies for DB persistence).
  const authoritativeRate =
    slot?.rateAmount !== null && slot?.rateAmount !== undefined && slot.rateAmount >= 0
      ? slot.rateAmount
      : null;
  const authoritativeCurrency = asString(slot?.currency, "USD").toUpperCase();

  let persisted = false;
  let dbWarning: string | undefined;

  if (serviceSb) {
    try {
      const { error: upsertErr } = await serviceSb.from("brand_campaign_applications").upsert(
        {
          user_id: auth.uid,
          campaign_id: campaignId,
          slot_id: slot?.id || rawSlot?.id || null,
          provider: "ugc_africa",
          status: slot?.status || "reserved",
          raw_status: slot?.rawStatus || "RESERVED",
          brand_name: asString(slot?.brandName || snap.brandName) || null,
          campaign_title: asString(slot?.campaignTitle || snap.title) || "Brand Campaign",
          campaign_type: asString(slot?.campaignType || snap.campaignType) || null,
          payout_type: asString(slot?.payoutType) || null,
          payout_rate: authoritativeRate,
          payout_currency: authoritativeCurrency,
          campaign_snapshot: {
            id: campaignId,
            title: asString(slot?.campaignTitle || snap.title),
            brandName: asString(slot?.brandName || snap.brandName),
            description: asString(slot?.instructions || snap.description),
            campaignType: asString(slot?.campaignType || snap.campaignType),
            payoutType: asString(slot?.payoutType),
            rateAmount: authoritativeRate,
            currency: authoritativeCurrency,
            targetPlatforms: asStringArray(slot?.targetPlatforms?.length ? slot.targetPlatforms : snap.targetPlatforms),
            requiredHashtags: asStringArray(slot?.requiredHashtags?.length ? slot.requiredHashtags : snap.requiredHashtags),
            captionTemplate: asString(slot?.captionTemplate || snap.captionTemplate),
            assets: normalizeAssets(slot?.assets?.length ? slot.assets : snap.assets),
            expiresAt: asString(slot?.expiresAt || snap.expiresAt) || undefined
          },
          last_synced_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        },
        { onConflict: "user_id,campaign_id" }
      );
      if (upsertErr) {
        console.error("[UGC Campaigns Reserve DB Error]:", upsertErr.code || "", upsertErr.message || "");
        dbWarning = "Slot was reserved with UGC Africa, but saving the application record in Supabase failed. Please contact support before submitting.";
      } else {
        persisted = true;
      }
    } catch (err: any) {
      console.error("[UGC Campaigns Reserve DB Exception]:", err?.message || err);
      dbWarning = "Slot was reserved with UGC Africa, but saving the application record in Supabase failed. Please contact support before submitting.";
    }
  } else {
    console.warn("[UGC Campaigns]: SUPABASE_SERVICE_ROLE_KEY is unset; reservation was not persisted locally.");
    dbWarning = "Slot was reserved with UGC Africa, but SUPABASE_SERVICE_ROLE_KEY is not configured so the application was not saved in Supabase.";
  }

  return {
    status: 200,
    success: true,
    persisted,
    warning: dbWarning,
    slot,
    message: "Slot reserved with UGC Africa. Follow the campaign requirements, publish on the supported external platform, and submit your published post link."
  };
}

export async function submitCampaignSlotPost(
  slotIdRaw: string,
  body: {
    platform?: string;
    postUrl?: string;
    postProofUrls?: string[];
    originalAssetUrl?: string;
    adDisclosureIncluded?: boolean;
  },
  auth: MusicAuthIdentity & { bearerToken?: string }
) {
  if (!auth.authenticated || !auth.uid) {
    return {
      status: 401,
      success: false,
      code: "AUTH_REQUIRED",
      error: "Please sign in to submit your published content link."
    };
  }

  const slotId = String(slotIdRaw || "").trim();
  if (!slotId || slotId.length > 160 || /\.\./.test(slotId) || !/^[a-zA-Z0-9_.:-]+$/.test(slotId)) {
    return {
      status: 400,
      success: false,
      code: "INVALID_SLOT_ID",
      error: "Invalid slot identifier."
    };
  }

  const platform = String(body?.platform || "").trim().toUpperCase();
  if (!(SUPPORTED_UGC_PLATFORMS as readonly string[]).includes(platform)) {
    return {
      status: 400,
      success: false,
      code: "INVALID_PLATFORM",
      error: "Please select a supported external platform."
    };
  }

  const postUrl = typeof body?.postUrl === "string" ? body.postUrl.trim() : "";
  const rawProofUrls = Array.isArray(body?.postProofUrls) ? body.postProofUrls : [];
  const proofUrls = rawProofUrls
    .map((u) => (typeof u === "string" ? u.trim() : ""))
    .filter(Boolean);

  if (!postUrl && proofUrls.length === 0) {
    return {
      status: 400,
      success: false,
      code: "MISSING_POST_PROOF",
      error: SCREENSHOT_ONLY_PLATFORMS.has(platform)
        ? "Please provide at least one proof screenshot URL (https://...)."
        : "Please enter the public link (https://...) to your published post."
    };
  }

  if (postUrl && !isSafeHttpUrl(postUrl)) {
    return {
      status: 400,
      success: false,
      code: "INVALID_POST_URL",
      error: "The published post link must be a valid public http:// or https:// URL."
    };
  }

  for (const pUrl of proofUrls) {
    if (!isSafeHttpUrl(pUrl)) {
      return {
        status: 400,
        success: false,
        code: "INVALID_PROOF_URL",
        error: "All proof URLs must be valid public http:// or https:// links."
      };
    }
  }

  const originalAssetUrl = typeof body?.originalAssetUrl === "string" ? body.originalAssetUrl.trim() : "";
  if (originalAssetUrl && !isSafeHttpUrl(originalAssetUrl)) {
    return {
      status: 400,
      success: false,
      code: "INVALID_ASSET_URL",
      error: "The original asset URL must be a valid public http:// or https:// link."
    };
  }

  // Fail-closed slot ownership check against Supabase before forwarding to UGC Africa
  const serviceSb = getServiceSupabaseClient();
  const ownershipSb = serviceSb || getUserSupabaseClient(auth.bearerToken);
  if (!ownershipSb) {
    return {
      status: 503,
      success: false,
      code: "DB_UNAVAILABLE",
      error: "Database verification is unavailable. Configure Supabase environment variables before submitting post links."
    };
  }
  try {
    const { data: owned, error: ownedErr } = await ownershipSb
      .from("brand_campaign_applications")
      .select("id, user_id")
      .eq("slot_id", slotId)
      .maybeSingle();
    if (ownedErr) {
      console.error("[UGC Campaigns Submit Ownership Check Error]:", ownedErr.code || "", ownedErr.message || "");
      return {
        status: 500,
        success: false,
        code: "OWNERSHIP_CHECK_FAILED",
        error: "Unable to verify slot ownership right now. Please try again."
      };
    }
    if (!owned || owned.user_id !== auth.uid) {
      return {
        status: 403,
        success: false,
        code: "FORBIDDEN",
        error: "You do not have permission to submit content for this slot."
      };
    }
  } catch (err: any) {
    console.error("[UGC Campaigns Submit Ownership Check Exception]:", err?.message || err);
    return {
      status: 500,
      success: false,
      code: "OWNERSHIP_CHECK_FAILED",
      error: "Unable to verify slot ownership right now. Please try again."
    };
  }

  const idempotencyKey = `cxsub_${crypto
    .createHash("sha256")
    .update(`${auth.uid}:${slotId}:${platform}:${postUrl}:${proofUrls.join(",")}`)
    .digest("hex")
    .slice(0, 24)}`;

  const payload: Record<string, unknown> = {
    platform,
    idempotencyKey,
    adDisclosureIncluded: Boolean(body?.adDisclosureIncluded)
  };
  if (postUrl) payload.postUrl = postUrl;
  if (proofUrls.length > 0) payload.postProofUrls = proofUrls;
  if (originalAssetUrl) payload.originalAssetUrl = originalAssetUrl;

  const result = await callUgcGateway(
    "POST",
    `/actions-gateway/slots/${encodeURIComponent(slotId)}/submit`,
    { body: payload, idempotencyKey }
  );

  if (!result.ok) {
    return {
      status: result.status,
      success: false,
      code: result.code,
      error: result.message
    };
  }

  const rawSlot = extractObjectPayload(result.data);
  const slot = normalizeSlot({ ...rawSlot, id: rawSlot.id || slotId, platform, postUrl, postProofUrls: proofUrls });

  if (serviceSb) {
    try {
      const { error: updateErr } = await serviceSb
        .from("brand_campaign_applications")
        .update({
          status: slot?.status || "submitted",
          raw_status: slot?.rawStatus || "SUBMITTED",
          platform,
          post_url: postUrl || null,
          post_proof_urls: proofUrls,
          original_asset_url: originalAssetUrl || null,
          ad_disclosure_included: Boolean(body?.adDisclosureIncluded),
          submitted_at: new Date().toISOString(),
          last_synced_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .eq("slot_id", slotId)
        .eq("user_id", auth.uid);
      if (updateErr) {
        console.error("[UGC Campaigns Submit DB Error]:", updateErr.code || "", updateErr.message || "");
      }
    } catch (err: any) {
      console.error("[UGC Campaigns Submit DB Exception]:", err?.message || err);
    }
  }

  return {
    status: 200,
    success: true,
    slot,
    message: "Your published post has been submitted to UGC Africa for verification."
  };
}

export async function getBrandCampaignSlotEarnings(
  slotIdRaw: string,
  auth: MusicAuthIdentity & { bearerToken?: string }
) {
  if (!auth.authenticated || !auth.uid) {
    return {
      status: 401,
      success: false,
      code: "AUTH_REQUIRED",
      error: "Please sign in to view slot earnings."
    };
  }

  const slotId = String(slotIdRaw || "").trim();
  if (!slotId || slotId.length > 160 || /\.\./.test(slotId) || !/^[a-zA-Z0-9_.:-]+$/.test(slotId)) {
    return { status: 400, success: false, code: "INVALID_SLOT_ID", error: "Invalid slot identifier." };
  }

  // Fail-closed ownership check before querying slot earnings from UGC Africa
  const serviceSb = getServiceSupabaseClient();
  const ownershipSb = serviceSb || getUserSupabaseClient(auth.bearerToken);
  if (!ownershipSb) {
    return {
      status: 503,
      success: false,
      code: "DB_UNAVAILABLE",
      error: "Database verification is unavailable. Configure Supabase environment variables before viewing slot earnings."
    };
  }
  try {
    const { data: owned, error: ownedErr } = await ownershipSb
      .from("brand_campaign_applications")
      .select("id, user_id")
      .eq("slot_id", slotId)
      .maybeSingle();
    if (ownedErr) {
      console.error("[UGC Campaigns Earnings Ownership Check Error]:", ownedErr.code || "", ownedErr.message || "");
      return {
        status: 500,
        success: false,
        code: "OWNERSHIP_CHECK_FAILED",
        error: "Unable to verify slot ownership right now. Please try again."
      };
    }
    if (!owned || owned.user_id !== auth.uid) {
      return {
        status: 403,
        success: false,
        code: "FORBIDDEN",
        error: "You do not have permission to view earnings for this slot."
      };
    }
  } catch (err: any) {
    console.error("[UGC Campaigns Earnings Ownership Check Exception]:", err?.message || err);
    return {
      status: 500,
      success: false,
      code: "OWNERSHIP_CHECK_FAILED",
      error: "Unable to verify slot ownership right now. Please try again."
    };
  }

  const result = await callUgcGateway(
    "GET",
    `/actions-gateway/slots/${encodeURIComponent(slotId)}/earnings`
  );
  if (!result.ok) {
    return { status: result.status, success: false, code: result.code, error: result.message };
  }

  return {
    status: 200,
    success: true,
    earnings: extractObjectPayload(result.data)
  };
}

export async function getCreatorUgcEarningsSummary(
  auth: MusicAuthIdentity & { bearerToken?: string }
) {
  if (!auth.authenticated || !auth.uid) {
    return {
      status: 401,
      success: false,
      code: "AUTH_REQUIRED",
      error: "Please sign in to view your campaign earnings."
    };
  }

  // Scope earnings strictly to the authenticated Creator X user's own rows in
  // public.brand_campaign_applications so a shared server API key never leaks
  // account-level balances across different creators.
  const serviceSb = getServiceSupabaseClient();
  const readSb = serviceSb || getUserSupabaseClient(auth.bearerToken);
  if (!readSb) {
    return {
      status: 503,
      success: false,
      configured: isUgcAfricaConfigured(),
      code: "DB_UNAVAILABLE",
      error: "Campaign earnings cannot be verified until Supabase environment variables are configured."
    };
  }

  const { data: rows, error } = await readSb
    .from("brand_campaign_applications")
    .select("earnings_pending, earnings_available, verified_views, payout_currency")
    .eq("user_id", auth.uid);

  if (error) {
    console.error("[UGC Campaigns Earnings Summary DB Error]:", error.code || "", error.message || "");
    return {
      status: 500,
      success: false,
      configured: isUgcAfricaConfigured(),
      code: "EARNINGS_QUERY_FAILED",
      error: "Unable to load your campaign earnings right now."
    };
  }

  let pendingBalance = 0;
  let availableBalance = 0;
  let verifiedViews = 0;
  let currency = "USD";

  for (const row of rows || []) {
    const p = asNumber(row.earnings_pending);
    const a = asNumber(row.earnings_available);
    const v = asNumber(row.verified_views);
    if (p !== null && p >= 0) pendingBalance += p;
    if (a !== null && a >= 0) availableBalance += a;
    if (v !== null && v >= 0) verifiedViews += Math.round(v);
    if (typeof row.payout_currency === "string" && row.payout_currency.trim()) {
      currency = row.payout_currency.trim().toUpperCase();
    }
  }

  const summary: NormalizedEarningsSummary = {
    pendingBalance,
    availableBalance,
    lifetimeEarnings: pendingBalance + availableBalance,
    verifiedViews,
    totalWithdrawn: null,
    currency,
    minimumTransfer: null,
    kycTier: null,
    source: "creator_scoped",
    holdWindowNote:
      "Earnings shown here reflect only your verified Creator X campaign applications synced from UGC Africa. No unconfirmed commission deductions are applied by Creator X."
  };

  return {
    status: 200,
    success: true,
    configured: isUgcAfricaConfigured(),
    summary
  };
}

// =========================================================================
// Official Webhook Verification & Handler
// Header: X-UGC-Signature = raw hex HMAC-SHA256 of raw JSON body
// Header: X-UGC-Event-Id  = unique event ID for idempotency
// =========================================================================

export function verifyUgcWebhookSignature(
  signatureHeader: string | undefined,
  rawBody: Buffer | string,
  secret: string
): boolean {
  if (!signatureHeader || !secret) return false;
  const provided = String(signatureHeader).trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(provided)) return false;

  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  const bufA = Buffer.from(provided, "utf8");
  const bufB = Buffer.from(expected, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

const processedWebhookIds = new Set<string>();

export async function processUgcWebhookEvent(options: {
  rawBody: Buffer;
  signatureHeader?: string;
  eventIdHeader?: string;
}) {
  const secret = getUgcWebhookSecret();
  if (!secret) {
    return {
      status: 503,
      success: false,
      code: "WEBHOOK_SECRET_MISSING",
      error: "UGC_AFRICA_WEBHOOK_SECRET is not configured on the server."
    };
  }

  if (!verifyUgcWebhookSignature(options.signatureHeader, options.rawBody, secret)) {
    return {
      status: 401,
      success: false,
      code: "INVALID_SIGNATURE",
      error: "Invalid webhook signature."
    };
  }

  let event: any;
  try {
    event = JSON.parse(options.rawBody.toString("utf8"));
  } catch {
    return { status: 400, success: false, code: "INVALID_JSON", error: "Malformed JSON body." };
  }

  const eventId = String(options.eventIdHeader || event?.id || "").trim();
  const trigger = String(event?.trigger || "").trim();
  const data = event?.data && typeof event.data === "object" ? event.data : {};

  if (!eventId || !trigger) {
    return { status: 400, success: false, code: "INVALID_ENVELOPE", error: "Missing event id or trigger." };
  }

  if (processedWebhookIds.has(eventId)) {
    return { status: 200, success: true, duplicate: true };
  }

  const sb = getServiceSupabaseClient();
  if (!sb) {
    console.warn("[UGC Webhook]: SUPABASE_SERVICE_ROLE_KEY is unset; returning 503 so UGC Africa retries.");
    return {
      status: 503,
      success: false,
      code: "DB_UNAVAILABLE",
      error: "SUPABASE_SERVICE_ROLE_KEY is not configured on the server."
    };
  }

  let processingError: string | null = null;
  try {
    const { error: insertErr } = await sb.from("ugc_webhook_events").insert({
      event_id: eventId,
      trigger,
      payload: event,
      received_at: new Date().toISOString()
    });
    if (insertErr) {
      if (insertErr.code === "23505") {
        processedWebhookIds.add(eventId);
        return { status: 200, success: true, duplicate: true };
      }
      console.error("[UGC Webhook DB Insert Error]:", insertErr.code || "", insertErr.message || "");
      return {
        status: 500,
        success: false,
        code: "WEBHOOK_PERSIST_FAILED",
        error: "Unable to record webhook event."
      };
    }

    const slotId = asString(data.slotId);
    const views = asNumber(data.totalViews ?? data.verifiedViews ?? data.views);
    const nowIso = new Date().toISOString();

    if (slotId) {
      const baseUpdate: Record<string, any> = {
        last_synced_at: nowIso,
        updated_at: nowIso
      };
      if (views !== null && views >= 0) {
        baseUpdate.verified_views = Math.round(views);
      }

      if (trigger === "slot_reserved") {
        const { error: updErr } = await sb
          .from("brand_campaign_applications")
          .update({
            ...baseUpdate,
            status: "reserved",
            raw_status: "RESERVED"
          })
          .eq("slot_id", slotId);
        if (updErr) processingError = String(updErr.message).slice(0, 300);
      } else if (trigger === "slot_approved") {
        const { error: updErr } = await sb
          .from("brand_campaign_applications")
          .update({
            ...baseUpdate,
            status: "approved",
            raw_status: "APPROVED",
            approved_at: typeof event?.timestamp === "string" && event.timestamp ? event.timestamp : nowIso
          })
          .eq("slot_id", slotId);
        if (updErr) processingError = String(updErr.message).slice(0, 300);
      } else if (trigger === "slot_rejected") {
        const reason = asString(data.rejectionReason || data.failureReason || data.reason);
        const { error: updErr } = await sb
          .from("brand_campaign_applications")
          .update({
            ...baseUpdate,
            status: "rejected",
            raw_status: "REJECTED",
            ...(reason ? { last_error: reason.slice(0, 500) } : {})
          })
          .eq("slot_id", slotId);
        if (updErr) processingError = String(updErr.message).slice(0, 300);
      } else if (trigger === "slot_submitted") {
        const { error: updErr } = await sb
          .from("brand_campaign_applications")
          .update({
            ...baseUpdate,
            status: "submitted",
            raw_status: "SUBMITTED"
          })
          .eq("slot_id", slotId);
        if (updErr) processingError = String(updErr.message).slice(0, 300);
      } else if (trigger === "earnings_credited" || trigger === "earnings_released") {
        const amount = asNumber(data.amount ?? data.earnings);
        if (amount !== null && amount >= 0) {
          if (trigger === "earnings_released") {
            baseUpdate.earnings_available = amount;
          } else {
            baseUpdate.earnings_pending = amount;
          }
        } else if (amount !== null && amount < 0) {
          processingError = "ignored_negative_earnings_amount";
        }
        const { error: updErr } = await sb
          .from("brand_campaign_applications")
          .update(baseUpdate)
          .eq("slot_id", slotId);
        if (updErr) processingError = String(updErr.message).slice(0, 300);
      }
    }

    const { error: markErr } = await sb
      .from("ugc_webhook_events")
      .update({
        processed_at: new Date().toISOString(),
        processing_error: processingError
      })
      .eq("event_id", eventId);
    if (markErr) {
      console.error("[UGC Webhook DB Mark Error]:", markErr.code || "", markErr.message || "");
    }
  } catch (err: any) {
    console.error("[UGC Webhook DB Error]:", err?.message || err);
    return {
      status: 500,
      success: false,
      code: "WEBHOOK_PROCESSING_FAILED",
      error: "Unable to process webhook event."
    };
  }

  processedWebhookIds.add(eventId);
  if (processedWebhookIds.size > 5000) {
    const first = processedWebhookIds.values().next().value;
    if (first) processedWebhookIds.delete(first);
  }

  return { status: 200, success: true, received: true, trigger, eventId };
}
