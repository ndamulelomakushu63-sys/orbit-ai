import crypto from "crypto";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import type { MusicAuthIdentity } from "./music-backend.js";

/**
 * Creator X Mobile — Server-Side Prepaid Mobile Data Service (SIMcloud / Provider Ready)
 *
 * Security & Integrity Guarantees:
 * - Never invents data bundles, prices, endpoints, or fake transactions.
 * - Fails closed with 503 MOBILE_PROVIDER_NOT_CONFIGURED when external provider
 *   credentials or endpoints are not configured.
 * - Never trusts client-submitted pricing: validates bundle pricing directly from
 *   the live provider catalogue before creating an order or initiating checkout.
 * - Enforces South African mobile number normalization & strict validation.
 * - Guards outbound provider requests against SSRF (HTTPS only; rejects private/loopback hosts).
 * - Protects async delivery webhooks with raw-body constant-time HMAC-SHA256 verification
 *   and Supabase duplicate-event idempotency (`mobile_webhook_events`).
 */

export const MOBILE_NETWORKS = ["VODACOM", "MTN", "CELL_C", "TELKOM"] as const;
export type MobileNetwork = (typeof MOBILE_NETWORKS)[number];

export type MobileOrderStatus = "pending" | "processing" | "successful" | "failed";
export type MobileOfferCategory = "daily" | "weekly" | "monthly" | "social" | "airtime";
export type MobileProductType = "data" | "airtime";

export interface MobileNetworkInfo {
  id: MobileNetwork;
  name: string;
}

export const MOBILE_NETWORK_CATALOGUE: Record<MobileNetwork, MobileNetworkInfo> = {
  VODACOM: { id: "VODACOM", name: "Vodacom" },
  MTN: { id: "MTN", name: "MTN" },
  CELL_C: { id: "CELL_C", name: "Cell C" },
  TELKOM: { id: "TELKOM", name: "Telkom" }
};

export interface SaPhoneValidationResult {
  valid: boolean;
  local?: string;
  e164?: string;
  formattedLocal?: string;
  error?: string;
}

export interface MobileDataBundle {
  bundleCode: string;
  network: MobileNetwork;
  name: string;
  dataAllowance: string;
  validity: string;
  priceZar: number;
  currency: "ZAR";
  category: MobileOfferCategory;
  productType: MobileProductType;
  isDealOfTheDay: boolean;
  originalPriceZar?: number;
  dealLabel?: string;
  description?: string;
}

export interface MobileDataOrderRecord {
  id: string;
  reference: string;
  provider: string;
  providerTransactionRef: string | null;
  network: MobileNetwork;
  bundleCode: string;
  bundleName: string;
  dataAllowance: string | null;
  validity: string | null;
  productType?: MobileProductType;
  category?: MobileOfferCategory;
  recipientType?: "myself" | "someone_else";
  recipientMsisdn: string;
  recipientLocal: string;
  amountZar: number;
  currency: string;
  status: MobileOrderStatus;
  rawStatus: string | null;
  paymentStatus: string;
  paymentReference: string | null;
  failureReason: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MobileServiceStatusResponse {
  success: true;
  provider: string;
  providerConfigured: boolean;
  catalogueEndpointConfigured: boolean;
  purchaseEndpointConfigured: boolean;
  statusEndpointConfigured: boolean;
  webhookConfigured: boolean;
  supabaseConfigured: boolean;
  paymentReady: boolean;
  supportedNetworks: MobileNetworkInfo[];
  missingConfiguration: string[];
}

interface MobileProviderConfig {
  provider: string;
  baseUrl: string | null;
  baseUrlError?: string;
  apiKey: string | null;
  authScheme: string;
  bundlesPath: string | null;
  purchasePath: string | null;
  statusPath: string | null;
  webhookSecret: string | null;
}

// ---------------------------------------------------------------------------
// Environment Helpers & SSRF Guard
// ---------------------------------------------------------------------------

function cleanEnvValue(value?: string): string {
  return String(value || "")
    .trim()
    .replace(/^["']+|["']+$/g, "")
    .trim();
}

function isPlaceholderValue(raw: string): boolean {
  if (!raw) return true;
  const lower = raw.toLowerCase();
  return (
    lower.includes("your_") ||
    lower.includes("your-") ||
    lower.includes("paste_") ||
    lower === "placeholder" ||
    lower === "changeme"
  );
}

function isPrivateOrDisallowedHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host) return true;
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "0.0.0.0" ||
    host === "::1" ||
    host.startsWith("fe80:") ||
    host.startsWith("fc") ||
    host.startsWith("fd")
  ) {
    return true;
  }

  // Block private / loopback / link-local / carrier-grade NAT IPv4 addresses
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }

  return false;
}

function normalizeRelativeEndpointPath(raw: string): string | null {
  const cleaned = cleanEnvValue(raw);
  if (!cleaned || isPlaceholderValue(cleaned)) return null;
  // Require relative API path (never allow arbitrary external URL injection from path env)
  if (/^https?:\/\//i.test(cleaned)) return null;
  return cleaned.startsWith("/") ? cleaned : `/${cleaned}`;
}

export function getMobileProviderConfig(): MobileProviderConfig {
  const providerRaw = cleanEnvValue(process.env.MOBILE_DATA_PROVIDER);
  const provider = providerRaw && !isPlaceholderValue(providerRaw) ? providerRaw.toLowerCase() : "simcloud";

  const rawBaseUrl = cleanEnvValue(process.env.MOBILE_DATA_API_BASE_URL);
  let baseUrl: string | null = null;
  let baseUrlError: string | undefined;

  if (rawBaseUrl && !isPlaceholderValue(rawBaseUrl)) {
    try {
      const parsed = new URL(rawBaseUrl);
      if (parsed.protocol !== "https:") {
        baseUrlError = "MOBILE_DATA_API_BASE_URL must use HTTPS.";
      } else if (isPrivateOrDisallowedHost(parsed.hostname)) {
        baseUrlError = "MOBILE_DATA_API_BASE_URL host is not allowed.";
      } else {
        baseUrl = parsed.origin + parsed.pathname.replace(/\/+$/, "");
      }
    } catch {
      baseUrlError = "MOBILE_DATA_API_BASE_URL is not a valid URL.";
    }
  }

  const rawApiKey = cleanEnvValue(process.env.MOBILE_DATA_API_KEY);
  const apiKey = rawApiKey && !isPlaceholderValue(rawApiKey) ? rawApiKey : null;

  const rawAuthScheme = cleanEnvValue(process.env.MOBILE_DATA_AUTH_SCHEME);
  const authScheme = rawAuthScheme && !isPlaceholderValue(rawAuthScheme) ? rawAuthScheme : "Bearer";

  const bundlesPath = normalizeRelativeEndpointPath(process.env.MOBILE_DATA_BUNDLES_PATH || "");
  const purchasePath = normalizeRelativeEndpointPath(process.env.MOBILE_DATA_PURCHASE_PATH || "");
  const statusPath = normalizeRelativeEndpointPath(process.env.MOBILE_DATA_STATUS_PATH || "");

  const rawWebhookSecret = cleanEnvValue(process.env.MOBILE_DATA_WEBHOOK_SECRET);
  const webhookSecret = rawWebhookSecret && !isPlaceholderValue(rawWebhookSecret) ? rawWebhookSecret : null;

  return {
    provider,
    baseUrl,
    baseUrlError,
    apiKey,
    authScheme,
    bundlesPath,
    purchasePath,
    statusPath,
    webhookSecret
  };
}

function isServiceRoleJwt(key: string): boolean {
  if (!key) return false;
  if (key.startsWith("sb_secret_")) return true;
  const parts = key.split(".");
  if (parts.length !== 3) return false;
  try {
    const normalized = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
    const parsed = JSON.parse(Buffer.from(padded, "base64").toString("utf8"));
    return parsed?.role === "service_role";
  } catch {
    return false;
  }
}

function getMobileSupabaseAdmin(): SupabaseClient | null {
  const urlCandidates = [
    process.env.SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.VITE_SUPABASE_URL
  ];
  let resolvedUrl: string | null = null;
  for (const cand of urlCandidates) {
    const raw = cleanEnvValue(cand);
    if (!raw || isPlaceholderValue(raw) || raw.startsWith("sb_") || raw.startsWith("eyJ")) continue;
    try {
      const parsed = new URL(raw);
      if (parsed.protocol === "https:" || parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") {
        resolvedUrl = parsed.origin;
        break;
      }
    } catch {
      // skip
    }
  }

  const serviceKey = cleanEnvValue(process.env.SUPABASE_SERVICE_ROLE_KEY);
  if (!resolvedUrl || !serviceKey || isPlaceholderValue(serviceKey) || !isServiceRoleJwt(serviceKey)) {
    return null;
  }

  return createClient(resolvedUrl, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false
    }
  });
}

// ---------------------------------------------------------------------------
// Network & Phone Validation
// ---------------------------------------------------------------------------

export function normalizeMobileNetwork(raw?: string | null): MobileNetwork | null {
  if (!raw) return null;
  const cleaned = String(raw)
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
  if (cleaned === "MTN") return "MTN";
  if (cleaned === "VODACOM") return "VODACOM";
  if (cleaned === "CELL_C" || cleaned === "CELLC") return "CELL_C";
  if (cleaned === "TELKOM" || cleaned === "TELKOM_MOBILE") return "TELKOM";
  return null;
}

/**
 * Validates and normalizes South African mobile numbers (`06x`, `07x`, `08x`).
 * Accepts formats like:
 *   082 123 4567 | 0821234567 | +27 82 123 4567 | 27821234567
 * Rejects landlines (01x-05x), toll-free/premium numbers, and invalid lengths.
 */
export function validateAndNormalizeSaMobileNumber(input?: string | null): SaPhoneValidationResult {
  const raw = String(input || "").trim();
  if (!raw) {
    return { valid: false, error: "Enter a South African mobile number." };
  }

  if (/[^0-9+\s\-().]/.test(raw)) {
    return {
      valid: false,
      error: "Mobile number may only contain digits, spaces, hyphens, or a leading +27."
    };
  }

  let digits = raw.replace(/[\s\-().]/g, "");
  if (digits.startsWith("+")) {
    if (!digits.startsWith("+27")) {
      return {
        valid: false,
        error: "Only South African mobile numbers (+27 or 06/07/08) are supported."
      };
    }
    digits = digits.slice(1);
  }

  let local = "";
  if (digits.startsWith("27")) {
    if (digits.length !== 11) {
      return {
        valid: false,
        error: "South African numbers starting with +27 must have 9 digits after the country code."
      };
    }
    local = `0${digits.slice(2)}`;
  } else if (digits.startsWith("0")) {
    if (digits.length !== 10) {
      return {
        valid: false,
        error: "South African mobile numbers must be 10 digits (e.g. 082 123 4567)."
      };
    }
    local = digits;
  } else {
    return {
      valid: false,
      error: "Enter a valid South African mobile number starting with 06, 07, 08, or +27."
    };
  }

  // SA mobile prefixes start with 06, 07, or 08 (excluding 0800/086/089 special service prefixes)
  if (!/^0[678]\d{8}$/.test(local)) {
    return {
      valid: false,
      error: "Enter a valid South African mobile prefix (06x, 07x, or 08x)."
    };
  }

  if (/^080|^086|^087|^088|^089/.test(local)) {
    return {
      valid: false,
      error: "Toll-free, share-call, VoIP, and premium numbers cannot receive mobile data bundles."
    };
  }

  const e164 = `+27${local.slice(1)}`;
  const formattedLocal = `${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}`;

  return {
    valid: true,
    local,
    e164,
    formattedLocal
  };
}

export function mapProviderOrderStatus(rawStatus?: string | null): MobileOrderStatus {
  const s = String(rawStatus || "")
    .trim()
    .toLowerCase();
  if (
    s === "successful" ||
    s === "success" ||
    s === "completed" ||
    s === "complete" ||
    s === "delivered" ||
    s === "fulfilled" ||
    s === "ok"
  ) {
    return "successful";
  }
  if (
    s === "failed" ||
    s === "failure" ||
    s === "error" ||
    s === "declined" ||
    s === "rejected" ||
    s === "cancelled" ||
    s === "canceled" ||
    s === "reversed"
  ) {
    return "failed";
  }
  if (
    s === "processing" ||
    s === "in_progress" ||
    s === "submitted" ||
    s === "dispatched" ||
    s === "queued"
  ) {
    return "processing";
  }
  return "pending";
}

// ---------------------------------------------------------------------------
// Upstream Provider HTTP Helpers
// ---------------------------------------------------------------------------

function buildProviderAuthHeaders(cfg: MobileProviderConfig): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    "Content-Type": "application/json",
    "User-Agent": "CreatorX-Mobile/1.0"
  };

  if (cfg.apiKey) {
    if (cfg.authScheme.toLowerCase() === "x-api-key") {
      headers["X-API-Key"] = cfg.apiKey;
    } else if (cfg.authScheme.toLowerCase() === "raw") {
      headers["Authorization"] = cfg.apiKey;
    } else {
      headers["Authorization"] = `${cfg.authScheme} ${cfg.apiKey}`;
    }
  }

  return headers;
}

function buildMissingConfigList(cfg: MobileProviderConfig, supabaseConfigured: boolean): string[] {
  const missing: string[] = [];
  if (!cfg.baseUrl) missing.push("MOBILE_DATA_API_BASE_URL");
  if (!cfg.apiKey) missing.push("MOBILE_DATA_API_KEY");
  if (!cfg.bundlesPath) missing.push("MOBILE_DATA_BUNDLES_PATH");
  if (!cfg.purchasePath) missing.push("MOBILE_DATA_PURCHASE_PATH");
  if (!supabaseConfigured) missing.push("SUPABASE_SERVICE_ROLE_KEY");
  return missing;
}

function resolveOfferCategoryAndType(
  item: any,
  name: string,
  validity: string,
  description?: string
): { category: MobileOfferCategory; productType: MobileProductType } {
  const rawType = String(item.productType ?? item.product_type ?? item.type ?? "").trim().toLowerCase();
  const rawCategory = String(item.category ?? item.bundleType ?? item.bundle_type ?? "").trim().toLowerCase();
  const combined = `${rawType} ${rawCategory} ${name} ${validity} ${description || ""}`.toLowerCase();

  if (rawType === "airtime" || rawCategory === "airtime" || /\b(airtime|talktime|voucher)\b/i.test(`${rawCategory} ${name}`)) {
    return { category: "airtime", productType: "airtime" };
  }

  if (
    rawCategory === "social" ||
    /\b(social|whatsapp|tiktok|instagram|facebook|youtube|twitter|chat)\b/i.test(`${rawCategory} ${name} ${description || ""}`)
  ) {
    return { category: "social", productType: "data" };
  }

  if (
    rawCategory === "daily" ||
    /\b(1\s*day|2\s*day|3\s*day|24\s*h|24\s*hour|1\s*hour|daily|night|midnight)\b/i.test(combined)
  ) {
    return { category: "daily", productType: "data" };
  }

  if (
    rawCategory === "weekly" ||
    /\b(7\s*day|14\s*day|1\s*week|2\s*week|weekly)\b/i.test(combined)
  ) {
    return { category: "weekly", productType: "data" };
  }

  return { category: "monthly", productType: "data" };
}

function normalizeProviderBundle(item: any, fallbackNetwork: MobileNetwork): MobileDataBundle | null {
  if (!item || typeof item !== "object") return null;

  const bundleCode = String(
    item.bundleCode ??
      item.bundle_code ??
      item.productCode ??
      item.product_code ??
      item.code ??
      item.id ??
      ""
  ).trim();

  const name = String(item.name ?? item.bundleName ?? item.bundle_name ?? item.title ?? "").trim();

  const rawPrice =
    item.priceZar ??
    item.price_zar ??
    item.sellingPrice ??
    item.selling_price ??
    item.amountZar ??
    item.amount_zar ??
    item.price ??
    item.amount;
  const numericPrice = typeof rawPrice === "number" ? rawPrice : Number(String(rawPrice ?? "").replace(/[^0-9.]/g, ""));

  if (!bundleCode || !name || !Number.isFinite(numericPrice) || numericPrice <= 0) {
    return null;
  }

  const parsedNetwork = normalizeMobileNetwork(item.network ?? item.operator ?? item.carrier) || fallbackNetwork;
  const dataAllowance = String(
    item.dataAllowance ?? item.data_allowance ?? item.allowance ?? item.size ?? item.volume ?? name
  ).trim();
  const validity = String(item.validity ?? item.expiry ?? item.duration ?? "30 Days").trim();
  const description = typeof item.description === "string" && item.description.trim() ? item.description.trim() : undefined;

  const { category, productType } = resolveOfferCategoryAndType(item, name, validity, description);

  const rawOrigPrice =
    item.originalPriceZar ??
    item.original_price_zar ??
    item.compareAtPrice ??
    item.compare_at_price ??
    item.wasPrice ??
    item.was_price;
  const parsedOrigPrice =
    typeof rawOrigPrice === "number"
      ? rawOrigPrice
      : Number(String(rawOrigPrice ?? "").replace(/[^0-9.]/g, ""));
  const roundedPrice = Math.round(numericPrice * 100) / 100;
  const originalPriceZar =
    Number.isFinite(parsedOrigPrice) && parsedOrigPrice > roundedPrice
      ? Math.round(parsedOrigPrice * 100) / 100
      : undefined;

  const isDealOfTheDay = Boolean(
    item.isDealOfTheDay ??
      item.deal_of_the_day ??
      item.isDeal ??
      item.is_deal ??
      item.isPromo ??
      item.is_promo ??
      item.featured ??
      originalPriceZar
  );

  const dealLabelRaw = item.dealLabel ?? item.deal_label ?? item.promoLabel ?? item.promo_label;
  const dealLabel =
    typeof dealLabelRaw === "string" && dealLabelRaw.trim() ? dealLabelRaw.trim() : undefined;

  return {
    bundleCode,
    network: parsedNetwork,
    name,
    dataAllowance,
    validity,
    priceZar: roundedPrice,
    currency: "ZAR",
    category,
    productType,
    isDealOfTheDay,
    originalPriceZar,
    dealLabel,
    description
  };
}

function mapOrderRow(row: any): MobileDataOrderRecord {
  const network = normalizeMobileNetwork(row.network) || "VODACOM";
  const payload =
    row.provider_payload && typeof row.provider_payload === "object" && !Array.isArray(row.provider_payload)
      ? row.provider_payload
      : {};
  const meta = payload._creatorxMeta && typeof payload._creatorxMeta === "object" ? payload._creatorxMeta : {};

  return {
    id: String(row.id),
    reference: String(row.reference),
    provider: String(row.provider || "simcloud"),
    providerTransactionRef: row.provider_transaction_ref ? String(row.provider_transaction_ref) : null,
    network,
    bundleCode: String(row.bundle_code),
    bundleName: String(row.bundle_name),
    dataAllowance: row.data_allowance ? String(row.data_allowance) : null,
    validity: row.validity ? String(row.validity) : null,
    productType: meta.productType === "airtime" || meta.productType === "data" ? meta.productType : undefined,
    category:
      typeof meta.category === "string" &&
      ["daily", "weekly", "monthly", "social", "airtime"].includes(meta.category)
        ? (meta.category as MobileOfferCategory)
        : undefined,
    recipientType:
      meta.recipientType === "myself" || meta.recipientType === "someone_else"
        ? meta.recipientType
        : undefined,
    recipientMsisdn: String(row.recipient_msisdn),
    recipientLocal: String(row.recipient_local),
    amountZar: Number(row.amount_zar),
    currency: String(row.currency || "ZAR"),
    status: mapProviderOrderStatus(row.status),
    rawStatus: row.raw_status ? String(row.raw_status) : null,
    paymentStatus: String(row.payment_status || "pending"),
    paymentReference: row.payment_reference ? String(row.payment_reference) : null,
    failureReason: row.failure_reason ? String(row.failure_reason) : null,
    completedAt: row.completed_at ? String(row.completed_at) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at)
  };
}

async function fetchJsonWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 15000
): Promise<{ ok: boolean; status: number; data: any; rawText: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      ...init,
      signal: controller.signal
    });
    const rawText = await response.text();
    let data: any = null;
    try {
      data = rawText ? JSON.parse(rawText) : null;
    } catch {
      data = null;
    }
    return { ok: response.ok, status: response.status, data, rawText };
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------------------
// Public Service Functions
// ---------------------------------------------------------------------------

export function getMobileDataStatus(): MobileServiceStatusResponse {
  const cfg = getMobileProviderConfig();
  const dbReady = Boolean(getMobileSupabaseAdmin());
  const providerConfigured = Boolean(cfg.baseUrl && cfg.apiKey);
  const catalogueEndpointConfigured = Boolean(providerConfigured && cfg.bundlesPath);
  const purchaseEndpointConfigured = Boolean(providerConfigured && cfg.purchasePath);
  const statusEndpointConfigured = Boolean(providerConfigured && cfg.statusPath);
  const paymentReady = Boolean(catalogueEndpointConfigured && purchaseEndpointConfigured && dbReady);

  return {
    success: true,
    provider: cfg.provider,
    providerConfigured,
    catalogueEndpointConfigured,
    purchaseEndpointConfigured,
    statusEndpointConfigured,
    webhookConfigured: Boolean(cfg.webhookSecret),
    supabaseConfigured: dbReady,
    paymentReady,
    supportedNetworks: MOBILE_NETWORKS.map((id) => MOBILE_NETWORK_CATALOGUE[id]),
    missingConfiguration: buildMissingConfigList(cfg, dbReady)
  };
}

export async function listMobileDataBundles(networkRaw?: string | null): Promise<{
  status: number;
  success: boolean;
  code?: string;
  provider?: string;
  network?: MobileNetwork;
  bundles?: MobileDataBundle[];
  dealsOfTheDay?: MobileDataBundle[];
  supportedCategories?: MobileOfferCategory[];
  error?: string;
  missingConfiguration?: string[];
}> {
  const network = normalizeMobileNetwork(networkRaw || "VODACOM");
  if (!network) {
    return {
      status: 400,
      success: false,
      code: "INVALID_NETWORK",
      error: "Select a supported South African network: Vodacom, MTN, Cell C, or Telkom."
    };
  }

  const cfg = getMobileProviderConfig();
  if (cfg.baseUrlError) {
    return {
      status: 503,
      success: false,
      code: "MOBILE_PROVIDER_MISCONFIGURED",
      provider: cfg.provider,
      network,
      error: cfg.baseUrlError
    };
  }

  if (!cfg.baseUrl || !cfg.apiKey || !cfg.bundlesPath) {
    return {
      status: 503,
      success: false,
      code: "MOBILE_PROVIDER_NOT_CONFIGURED",
      provider: cfg.provider,
      network,
      error:
        "Mobile data provider credentials and bundle catalogue endpoint are not connected yet. Live bundles and pricing will appear automatically once connected.",
      missingConfiguration: buildMissingConfigList(cfg, Boolean(getMobileSupabaseAdmin()))
    };
  }

  const targetUrl = new URL(`${cfg.baseUrl}${cfg.bundlesPath}`);
  targetUrl.searchParams.set("network", network);

  try {
    const upstream = await fetchJsonWithTimeout(targetUrl.toString(), {
      method: "GET",
      headers: buildProviderAuthHeaders(cfg)
    });

    if (!upstream.ok) {
      return {
        status: upstream.status >= 400 && upstream.status < 500 ? 502 : 503,
        success: false,
        code: "MOBILE_PROVIDER_UPSTREAM_ERROR",
        provider: cfg.provider,
        network,
        error:
          upstream.data?.message ||
          upstream.data?.error ||
          "Unable to load live data bundles from the provider right now."
      };
    }

    const rawItems = Array.isArray(upstream.data)
      ? upstream.data
      : Array.isArray(upstream.data?.bundles)
      ? upstream.data.bundles
      : Array.isArray(upstream.data?.data)
      ? upstream.data.data
      : Array.isArray(upstream.data?.products)
      ? upstream.data.products
      : [];

    const bundles = rawItems
      .map((item: any) => normalizeProviderBundle(item, network))
      .filter((b: MobileDataBundle | null): b is MobileDataBundle => Boolean(b))
      .filter((b: MobileDataBundle) => b.network === network)
      .sort((a: MobileDataBundle, b: MobileDataBundle) => a.priceZar - b.priceZar);

    const dealsOfTheDay = bundles.filter((b: MobileDataBundle) => b.isDealOfTheDay);
    const categoryOrder: MobileOfferCategory[] = ["daily", "weekly", "monthly", "social", "airtime"];
    const supportedCategories = categoryOrder.filter((cat) =>
      bundles.some((b: MobileDataBundle) => b.category === cat)
    );

    return {
      status: 200,
      success: true,
      provider: cfg.provider,
      network,
      bundles,
      dealsOfTheDay,
      supportedCategories
    };
  } catch (err: any) {
    console.error("[Creator X Mobile] Bundle lookup error:", err?.message || err);
    return {
      status: 503,
      success: false,
      code: "MOBILE_PROVIDER_UNREACHABLE",
      provider: cfg.provider,
      network,
      error: "The mobile data provider is temporarily unreachable. Please try again shortly."
    };
  }
}

export async function listMyMobileOrders(
  auth: MusicAuthIdentity,
  statusFilter?: string | null
): Promise<{
  status: number;
  success: boolean;
  code?: string;
  orders?: MobileDataOrderRecord[];
  error?: string;
}> {
  if (!auth.authenticated || !auth.uid) {
    return {
      status: 401,
      success: false,
      code: "AUTH_REQUIRED",
      error: "Sign in to view your Creator X Mobile purchase history."
    };
  }

  const admin = getMobileSupabaseAdmin();
  if (!admin) {
    return {
      status: 503,
      success: false,
      code: "DB_UNAVAILABLE",
      error: "Order history storage is not configured on the server yet."
    };
  }

  let query = admin
    .from("mobile_data_orders")
    .select("*")
    .eq("user_id", auth.uid)
    .order("created_at", { ascending: false })
    .limit(50);

  const normalizedFilter = statusFilter ? String(statusFilter).trim().toLowerCase() : "";
  if (
    normalizedFilter &&
    normalizedFilter !== "all" &&
    ["pending", "processing", "successful", "failed"].includes(normalizedFilter)
  ) {
    query = query.eq("status", normalizedFilter);
  }

  const { data, error } = await query;
  if (error) {
    console.error("[Creator X Mobile] Orders query failed:", error.message);
    return {
      status: 500,
      success: false,
      code: "ORDER_QUERY_FAILED",
      error: "Unable to load your mobile data orders right now."
    };
  }

  return {
    status: 200,
    success: true,
    orders: Array.isArray(data) ? data.map(mapOrderRow) : []
  };
}

export async function getMobileOrderByReference(
  reference: string,
  auth: MusicAuthIdentity
): Promise<{
  status: number;
  success: boolean;
  code?: string;
  order?: MobileDataOrderRecord;
  error?: string;
}> {
  if (!auth.authenticated || !auth.uid) {
    return {
      status: 401,
      success: false,
      code: "AUTH_REQUIRED",
      error: "Sign in to view order details."
    };
  }

  const cleanRef = String(reference || "").trim();
  if (!cleanRef || cleanRef.length > 100) {
    return {
      status: 400,
      success: false,
      code: "INVALID_REFERENCE",
      error: "Invalid transaction reference."
    };
  }

  const admin = getMobileSupabaseAdmin();
  if (!admin) {
    return {
      status: 503,
      success: false,
      code: "DB_UNAVAILABLE",
      error: "Order storage is not configured on the server yet."
    };
  }

  const { data, error } = await admin
    .from("mobile_data_orders")
    .select("*")
    .eq("reference", cleanRef)
    .eq("user_id", auth.uid)
    .maybeSingle();

  if (error) {
    return {
      status: 500,
      success: false,
      code: "ORDER_LOOKUP_FAILED",
      error: "Unable to retrieve transaction details."
    };
  }

  if (!data) {
    return {
      status: 404,
      success: false,
      code: "ORDER_NOT_FOUND",
      error: "Mobile data order not found."
    };
  }

  return {
    status: 200,
    success: true,
    order: mapOrderRow(data)
  };
}

export async function initiateMobileDataPurchase(
  body: {
    network?: string;
    bundleCode?: string;
    recipientNumber?: string;
    recipientType?: string;
  },
  auth: MusicAuthIdentity
): Promise<{
  status: number;
  success: boolean;
  code?: string;
  order?: MobileDataOrderRecord;
  error?: string;
  missingConfiguration?: string[];
}> {
  if (!auth.authenticated || !auth.uid) {
    return {
      status: 401,
      success: false,
      code: "AUTH_REQUIRED",
      error: "Sign in to purchase mobile data or airtime."
    };
  }

  const network = normalizeMobileNetwork(body?.network);
  if (!network) {
    return {
      status: 400,
      success: false,
      code: "INVALID_NETWORK",
      error: "Select a supported network: Vodacom, MTN, Cell C, or Telkom."
    };
  }

  const bundleCode = String(body?.bundleCode || "").trim();
  if (!bundleCode || bundleCode.length > 120) {
    return {
      status: 400,
      success: false,
      code: "INVALID_BUNDLE",
      error: "Select a valid data bundle or airtime offer."
    };
  }

  const phoneCheck = validateAndNormalizeSaMobileNumber(body?.recipientNumber);
  if (!phoneCheck.valid || !phoneCheck.e164 || !phoneCheck.local) {
    return {
      status: 400,
      success: false,
      code: "INVALID_SA_PHONE",
      error: phoneCheck.error || "Enter a valid South African mobile number."
    };
  }

  const recipientType: "myself" | "someone_else" =
    body?.recipientType === "someone_else" ? "someone_else" : "myself";

  const cfg = getMobileProviderConfig();
  const admin = getMobileSupabaseAdmin();

  if (cfg.baseUrlError) {
    return {
      status: 503,
      success: false,
      code: "MOBILE_PROVIDER_MISCONFIGURED",
      error: cfg.baseUrlError
    };
  }

  if (!cfg.baseUrl || !cfg.apiKey || !cfg.bundlesPath || !cfg.purchasePath) {
    return {
      status: 503,
      success: false,
      code: "MOBILE_PROVIDER_NOT_CONFIGURED",
      error:
        "Mobile data and airtime purchases cannot be processed until the mobile supplier API and purchase endpoint are configured.",
      missingConfiguration: buildMissingConfigList(cfg, Boolean(admin))
    };
  }

  if (!admin) {
    return {
      status: 503,
      success: false,
      code: "DB_UNAVAILABLE",
      error: "Order persistence is not configured on the server yet.",
      missingConfiguration: buildMissingConfigList(cfg, false)
    };
  }

  // Server-side authoritative bundle price verification (never trust client price)
  const catalogue = await listMobileDataBundles(network);
  if (!catalogue.success || !catalogue.bundles) {
    return {
      status: catalogue.status,
      success: false,
      code: catalogue.code || "CATALOGUE_UNAVAILABLE",
      error: catalogue.error || "Unable to verify live offer pricing with the provider."
    };
  }

  const matchedBundle = catalogue.bundles.find((b) => b.bundleCode === bundleCode);
  if (!matchedBundle) {
    return {
      status: 404,
      success: false,
      code: "BUNDLE_NOT_FOUND",
      error: "The selected offer is no longer available. Refresh offers and try again."
    };
  }

  const reference = `CXM-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
  const creatorxMeta = {
    category: matchedBundle.category,
    productType: matchedBundle.productType,
    recipientType
  };

  const { data: insertedRow, error: insertError } = await admin
    .from("mobile_data_orders")
    .insert({
      user_id: auth.uid,
      reference,
      provider: cfg.provider,
      network,
      bundle_code: matchedBundle.bundleCode,
      bundle_name: matchedBundle.name,
      data_allowance: matchedBundle.dataAllowance,
      validity: matchedBundle.validity,
      recipient_msisdn: phoneCheck.e164,
      recipient_local: phoneCheck.local,
      amount_zar: matchedBundle.priceZar,
      currency: "ZAR",
      status: "pending",
      payment_status: "initiated",
      provider_payload: { _creatorxMeta: creatorxMeta }
    })
    .select("*")
    .single();

  if (insertError || !insertedRow) {
    console.error("[Creator X Mobile] Failed to create order row:", insertError?.message);
    return {
      status: 500,
      success: false,
      code: "ORDER_CREATE_FAILED",
      error: "Unable to create your mobile order. No charge was made."
    };
  }

  // Dispatch purchase to configured mobile supplier
  const purchaseUrl = `${cfg.baseUrl}${cfg.purchasePath}`;
  try {
    const upstream = await fetchJsonWithTimeout(
      purchaseUrl,
      {
        method: "POST",
        headers: buildProviderAuthHeaders(cfg),
        body: JSON.stringify({
          reference,
          network,
          bundleCode: matchedBundle.bundleCode,
          productType: matchedBundle.productType,
          category: matchedBundle.category,
          msisdn: phoneCheck.e164,
          localNumber: phoneCheck.local,
          amountZar: matchedBundle.priceZar,
          currency: "ZAR"
        })
      },
      25000
    );

    const payloadObj =
      upstream.data && typeof upstream.data === "object" && !Array.isArray(upstream.data)
        ? { ...upstream.data, _creatorxMeta: creatorxMeta }
        : { _creatorxMeta: creatorxMeta };
    const providerTxRef =
      String(
        payloadObj.transactionRef ??
          payloadObj.transaction_ref ??
          payloadObj.providerTransactionRef ??
          payloadObj.provider_transaction_ref ??
          payloadObj.transactionId ??
          payloadObj.id ??
          ""
      ).trim() || null;
    const rawStatus =
      String(payloadObj.status ?? payloadObj.state ?? (upstream.ok ? "processing" : "failed")).trim() || null;
    const mappedStatus: MobileOrderStatus = upstream.ok
      ? mapProviderOrderStatus(rawStatus || "processing")
      : "failed";
    const failureReason = !upstream.ok
      ? String(payloadObj.message || payloadObj.error || "Provider rejected the purchase.")
      : mappedStatus === "failed"
      ? String(payloadObj.message || payloadObj.error || "Delivery failed.")
      : null;

    const { data: updatedRow, error: updateError } = await admin
      .from("mobile_data_orders")
      .update({
        provider_transaction_ref: providerTxRef,
        status: mappedStatus,
        raw_status: rawStatus,
        payment_status: upstream.ok ? "paid" : "failed",
        failure_reason: failureReason,
        provider_payload: payloadObj,
        completed_at: mappedStatus === "successful" || mappedStatus === "failed" ? new Date().toISOString() : null
      })
      .eq("id", insertedRow.id)
      .select("*")
      .single();

    const finalOrder = mapOrderRow(updatedRow || insertedRow);
    if (updateError) {
      console.error("[Creator X Mobile] Order post-dispatch update warning:", updateError.message);
    }

    if (!upstream.ok || mappedStatus === "failed") {
      return {
        status: upstream.ok ? 422 : 502,
        success: false,
        code: "PROVIDER_PURCHASE_FAILED",
        order: finalOrder,
        error: failureReason || "The data bundle purchase could not be completed."
      };
    }

    return {
      status: 201,
      success: true,
      order: finalOrder
    };
  } catch (err: any) {
    console.error("[Creator X Mobile] Provider purchase dispatch error:", err?.message || err);
    const { data: failedRow } = await admin
      .from("mobile_data_orders")
      .update({
        status: "failed",
        raw_status: "network_error",
        payment_status: "failed",
        failure_reason: "Connection to the mobile data provider timed out. Please verify order history before retrying.",
        completed_at: new Date().toISOString()
      })
      .eq("id", insertedRow.id)
      .select("*")
      .single();

    return {
      status: 503,
      success: false,
      code: "MOBILE_PROVIDER_UNREACHABLE",
      order: mapOrderRow(failedRow || insertedRow),
      error: "Connection to the mobile data provider timed out. Check Purchase History before retrying."
    };
  }
}

export async function verifyMobileOrderStatus(
  reference: string,
  auth: MusicAuthIdentity
): Promise<{
  status: number;
  success: boolean;
  code?: string;
  order?: MobileDataOrderRecord;
  error?: string;
}> {
  const existing = await getMobileOrderByReference(reference, auth);
  if (!existing.success || !existing.order) {
    return existing;
  }

  const cfg = getMobileProviderConfig();
  const admin = getMobileSupabaseAdmin();
  if (cfg.baseUrlError || !cfg.baseUrl || !cfg.apiKey || !cfg.statusPath || !admin) {
    return {
      status: 503,
      success: false,
      code: "MOBILE_STATUS_ENDPOINT_NOT_CONFIGURED",
      order: existing.order,
      error: "Live provider delivery status lookup endpoint is not configured yet."
    };
  }

  const statusUrl = new URL(`${cfg.baseUrl}${cfg.statusPath}`);
  statusUrl.searchParams.set("reference", existing.order.reference);
  if (existing.order.providerTransactionRef) {
    statusUrl.searchParams.set("providerTransactionRef", existing.order.providerTransactionRef);
  }

  try {
    const upstream = await fetchJsonWithTimeout(statusUrl.toString(), {
      method: "GET",
      headers: buildProviderAuthHeaders(cfg)
    });

    if (!upstream.ok) {
      return {
        status: 502,
        success: false,
        code: "PROVIDER_STATUS_CHECK_FAILED",
        order: existing.order,
        error: upstream.data?.message || upstream.data?.error || "Unable to verify status with provider."
      };
    }

    const payloadObj =
      upstream.data && typeof upstream.data === "object" && !Array.isArray(upstream.data)
        ? upstream.data
        : {};
    const rawStatus = String(payloadObj.status ?? payloadObj.state ?? existing.order.status).trim();
    const mappedStatus = mapProviderOrderStatus(rawStatus);
    const providerTxRef =
      String(
        payloadObj.transactionRef ??
          payloadObj.transaction_ref ??
          payloadObj.providerTransactionRef ??
          existing.order.providerTransactionRef ??
          ""
      ).trim() || null;

    const { data: updatedRow } = await admin
      .from("mobile_data_orders")
      .update({
        status: mappedStatus,
        raw_status: rawStatus,
        provider_transaction_ref: providerTxRef,
        failure_reason:
          mappedStatus === "failed"
            ? String(payloadObj.message || payloadObj.error || existing.order.failureReason || "Delivery failed.")
            : null,
        completed_at:
          mappedStatus === "successful" || mappedStatus === "failed"
            ? existing.order.completedAt || new Date().toISOString()
            : null,
        provider_payload: payloadObj
      })
      .eq("reference", existing.order.reference)
      .select("*")
      .single();

    return {
      status: 200,
      success: true,
      order: mapOrderRow(updatedRow || existing.order)
    };
  } catch (err: any) {
    console.error("[Creator X Mobile] Verify status error:", err?.message || err);
    return {
      status: 503,
      success: false,
      code: "MOBILE_PROVIDER_UNREACHABLE",
      order: existing.order,
      error: "Provider status verification timed out."
    };
  }
}

// ---------------------------------------------------------------------------
// Webhook Verification & Processing (HMAC-SHA256 + Idempotency)
// ---------------------------------------------------------------------------

export function verifyMobileWebhookSignature(rawBody: Buffer, signatureHeader?: string): boolean {
  const cfg = getMobileProviderConfig();
  if (!cfg.webhookSecret || !signatureHeader) return false;

  const cleanSig = signatureHeader
    .trim()
    .replace(/^sha256=/i, "")
    .trim();
  if (!/^[a-f0-9]{64}$/i.test(cleanSig)) return false;

  const expectedHex = crypto.createHmac("sha256", cfg.webhookSecret).update(rawBody).digest("hex");
  const sigBuf = Buffer.from(cleanSig.toLowerCase(), "utf8");
  const expBuf = Buffer.from(expectedHex.toLowerCase(), "utf8");

  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

export async function processMobileWebhookEvent(params: {
  rawBody: Buffer;
  signatureHeader?: string;
  eventIdHeader?: string;
}): Promise<{
  status: number;
  success: boolean;
  code?: string;
  duplicate?: boolean;
  error?: string;
}> {
  const cfg = getMobileProviderConfig();
  if (!cfg.webhookSecret) {
    return {
      status: 503,
      success: false,
      code: "WEBHOOK_NOT_CONFIGURED",
      error: "MOBILE_DATA_WEBHOOK_SECRET is not configured."
    };
  }

  if (!verifyMobileWebhookSignature(params.rawBody, params.signatureHeader)) {
    return {
      status: 401,
      success: false,
      code: "INVALID_WEBHOOK_SIGNATURE",
      error: "Invalid webhook signature."
    };
  }

  let payload: any = {};
  try {
    payload = params.rawBody.length ? JSON.parse(params.rawBody.toString("utf8")) : {};
  } catch {
    return {
      status: 400,
      success: false,
      code: "INVALID_JSON",
      error: "Malformed webhook JSON body."
    };
  }

  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return {
      status: 400,
      success: false,
      code: "INVALID_PAYLOAD",
      error: "Webhook payload must be a JSON object."
    };
  }

  const eventId = String(
    params.eventIdHeader ||
      payload.eventId ||
      payload.event_id ||
      payload.id ||
      crypto.createHash("sha256").update(params.rawBody).digest("hex")
  ).trim();
  const eventType = String(payload.eventType || payload.event_type || payload.type || "delivery.update").trim();
  const orderReference = String(payload.reference || payload.orderReference || payload.order_reference || "").trim() || null;

  const admin = getMobileSupabaseAdmin();
  if (!admin) {
    return {
      status: 503,
      success: false,
      code: "DB_UNAVAILABLE",
      error: "Database not configured for webhook persistence."
    };
  }

  // Deduplicate event ID via unique PK
  const { error: insertEventErr } = await admin.from("mobile_webhook_events").insert({
    event_id: eventId,
    provider: cfg.provider,
    event_type: eventType,
    order_reference: orderReference,
    payload
  });

  if (insertEventErr) {
    if (insertEventErr.code === "23505") {
      return {
        status: 200,
        success: true,
        duplicate: true
      };
    }
    console.error("[Creator X Mobile] Webhook audit insert failed:", insertEventErr.message);
    return {
      status: 500,
      success: false,
      code: "WEBHOOK_LOG_FAILED",
      error: "Unable to record webhook event."
    };
  }

  const providerTxRef = String(
    payload.transactionRef || payload.transaction_ref || payload.providerTransactionRef || ""
  ).trim();
  const mappedStatus = mapProviderOrderStatus(payload.status || payload.state);
  const rawStatus = payload.status ? String(payload.status) : null;

  let processingError: string | null = null;
  if (orderReference || providerTxRef) {
    let updateQuery = admin.from("mobile_data_orders").update({
      status: mappedStatus,
      raw_status: rawStatus,
      provider_transaction_ref: providerTxRef || undefined,
      failure_reason:
        mappedStatus === "failed"
          ? String(payload.message || payload.error || "Delivery failed by provider.")
          : null,
      completed_at:
        mappedStatus === "successful" || mappedStatus === "failed" ? new Date().toISOString() : null,
      provider_payload: payload
    });

    if (orderReference) {
      updateQuery = updateQuery.eq("reference", orderReference);
    } else {
      updateQuery = updateQuery.eq("provider_transaction_ref", providerTxRef);
    }

    const { error: updateOrderErr } = await updateQuery;
    if (updateOrderErr) {
      processingError = updateOrderErr.message;
    }
  } else {
    processingError = "Missing order reference or provider transaction reference in webhook payload.";
  }

  await admin
    .from("mobile_webhook_events")
    .update({
      processed_at: new Date().toISOString(),
      processing_error: processingError
    })
    .eq("event_id", eventId);

  return {
    status: 200,
    success: true
  };
}
