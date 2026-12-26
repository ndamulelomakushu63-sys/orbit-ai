import "./env-sanitizer.js";
import crypto from "crypto";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import type { MusicAuthIdentity } from "./music-backend.js";

/**
 * Creator X Mobile — Official SIMcloud Prepaid Data & Airtime Backend Service
 *
 * Security & Transaction Integrity Guarantees:
 * - Reads SIMcloud Bearer token exclusively from process.env.SIMCLOUD_API_TOKEN (server-only).
 * - Never exposes API keys, tokens, or wholesale margin internals in frontend/public responses or logs.
 * - Never invents data bundles, promotions, or fake transactions.
 * - Strictly gates SIMcloud fulfillment behind verified PayFast ITN COMPLETE notifications
 *   (MD5 signature + merchant_id + PayFast VALID postback + exact amount_gross check).
 * - Never automatically resubmits uncertain (500/503/timeout) SIMcloud POST orders;
 *   marks them uncertain and reconciles via SIMcloud request_id / transactions.php first.
 * - Enforces SIMcloud's 5-minute duplicate-order window (same MSISDN + cost amount).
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

export const SIMCLOUD_DEFAULT_BASE_URL = "https://simcloud.co.za/api";
export const AIRTIME_MIN_AMOUNT_ZAR = 2;
export const AIRTIME_MAX_AMOUNT_ZAR = 999;
export const STANDARD_AIRTIME_DENOMINATIONS_ZAR = [5, 10, 15, 29, 55, 100, 200] as const;
export const DUPLICATE_WINDOW_MS = 5 * 60 * 1000;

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
  additionalData?: string;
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
  simcloudRequestId: number | null;
  serviceType: MobileProductType;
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
  payfastPaymentId: string | null;
  fulfillmentUncertain: boolean;
  lastReconciledAt: string | null;
  failureReason: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminMobileOrderRecord extends MobileDataOrderRecord {
  userId: string;
  supplierNetworkCode: string | null;
  supplierCostZar: number | null;
  grossMarginZar: number;
  payfastAmountGross: number | null;
  payfastAmountFee: number | null;
  payfastAmountNet: number | null;
  paymentVerifiedAt: string | null;
}

export interface SimcloudWalletBalance {
  userId: number;
  username: string | null;
  name: string;
  balanceZar: number;
  updatedAt: string | null;
}

export interface MobileFinancialBreakdown {
  supplierCostZar: number;
  sellingPriceZar: number;
  grossMarginZar: number;
  estimatedPayfastFeeZar: number;
  expectedNetContributionZar: number;
  isFinanciallySustainable: boolean;
}

export interface MobileServiceStatusResponse {
  success: true;
  provider: string;
  providerConfigured: boolean;
  simcloudConfigured: boolean;
  payfastConfigured: boolean;
  payfastSandbox: boolean;
  pricingMarginConfigured: boolean;
  dataMarginConfigured: boolean;
  airtimeMarginConfigured: boolean;
  catalogueEndpointConfigured: boolean;
  purchaseEndpointConfigured: boolean;
  statusEndpointConfigured: boolean;
  webhookConfigured: boolean;
  cronConfigured: boolean;
  supabaseConfigured: boolean;
  paymentReady: boolean;
  supportedNetworks: MobileNetworkInfo[];
  missingConfiguration: string[];
}

export interface MobileServiceDeps {
  fetchFn?: typeof fetch;
  supabaseAdmin?: SupabaseClient | null;
  now?: () => Date;
}

interface SimcloudConfig {
  provider: "simcloud";
  baseUrl: string;
  baseUrlError?: string;
  token: string | null;
  webhookSecret: string | null;
  dataMarginPercent: number;
  dataMarkupZar: number;
  airtimeMarginPercent: number;
  airtimeMarkupZar: number;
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

function parseBoundedNumber(raw: string | undefined, fallback: number, min: number, max: number): number {
  const cleaned = cleanEnvValue(raw);
  if (!cleaned) return fallback;
  const n = Number(cleaned);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function roundCents(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function getSimcloudConfig(): SimcloudConfig {
  const rawBase =
    cleanEnvValue(process.env.SIMCLOUD_API_BASE_URL) ||
    cleanEnvValue(process.env.MOBILE_DATA_API_BASE_URL);

  let baseUrl = SIMCLOUD_DEFAULT_BASE_URL;
  let baseUrlError: string | undefined;

  if (rawBase && !isPlaceholderValue(rawBase)) {
    try {
      const parsed = new URL(rawBase);
      if (parsed.protocol !== "https:") {
        baseUrlError = "SIMCLOUD_API_BASE_URL must use HTTPS.";
      } else if (isPrivateOrDisallowedHost(parsed.hostname)) {
        baseUrlError = "SIMCLOUD_API_BASE_URL host is not allowed.";
      } else {
        baseUrl = parsed.origin + parsed.pathname.replace(/\/+$/, "");
      }
    } catch {
      baseUrlError = "SIMCLOUD_API_BASE_URL is not a valid URL.";
    }
  }

  const rawToken =
    cleanEnvValue(process.env.SIMCLOUD_API_TOKEN) ||
    cleanEnvValue(process.env.MOBILE_DATA_API_KEY);
  const token = rawToken && !isPlaceholderValue(rawToken) ? rawToken : null;

  const rawWebhookSecret = cleanEnvValue(process.env.MOBILE_DATA_WEBHOOK_SECRET);
  const webhookSecret =
    rawWebhookSecret && !isPlaceholderValue(rawWebhookSecret) ? rawWebhookSecret : null;

  return {
    provider: "simcloud",
    baseUrl,
    baseUrlError,
    token,
    webhookSecret,
    dataMarginPercent: parseBoundedNumber(process.env.MOBILE_DATA_MARGIN_PERCENT, 0, 0, 200),
    dataMarkupZar: parseBoundedNumber(process.env.MOBILE_DATA_MARKUP_ZAR, 0, 0, 500),
    airtimeMarginPercent: parseBoundedNumber(process.env.MOBILE_AIRTIME_MARGIN_PERCENT, 0, 0, 200),
    airtimeMarkupZar: parseBoundedNumber(process.env.MOBILE_AIRTIME_MARKUP_ZAR, 0, 0, 500)
  };
}

function getPayfastConfig(): {
  merchantId: string | null;
  merchantKey: string | null;
  passphrase: string;
  isSandbox: boolean;
  checkoutEndpoint: string;
} {
  const merchantId = cleanEnvValue(process.env.PAYFAST_MERCHANT_ID) || null;
  const merchantKey = cleanEnvValue(process.env.PAYFAST_MERCHANT_KEY) || null;
  const passphrase = cleanEnvValue(process.env.PAYFAST_PASSPHRASE);
  const isSandbox =
    cleanEnvValue(process.env.PAYFAST_SANDBOX).toLowerCase() === "true" ||
    merchantId === "10000100";

  return {
    merchantId,
    merchantKey,
    passphrase,
    isSandbox,
    checkoutEndpoint: isSandbox
      ? "https://sandbox.payfast.co.za/eng/process"
      : "https://www.payfast.co.za/eng/process"
  };
}

export function encodePayfastValue(value: unknown): string {
  return encodeURIComponent(String(value ?? "").trim())
    .replace(/!/g, "%21")
    .replace(/'/g, "%27")
    .replace(/\(/g, "%28")
    .replace(/\)/g, "%29")
    .replace(/\*/g, "%2A")
    .replace(/%20/g, "+");
}

export function generatePayfastSignature(
  data: Record<string, any>,
  passphrase?: string
): { pfParamString: string; signature: string } {
  let pfOutput = "";
  for (const key in data) {
    if (Object.prototype.hasOwnProperty.call(data, key) && key !== "signature") {
      const val = data[key];
      if (val !== undefined && val !== null && String(val).trim() !== "") {
        pfOutput += `${key}=${encodePayfastValue(val)}&`;
      }
    }
  }

  let pfParamString = pfOutput.slice(0, -1);

  const cleanPass = cleanEnvValue(passphrase);
  if (cleanPass && cleanPass !== "null" && cleanPass !== "undefined") {
    pfParamString += `&passphrase=${encodePayfastValue(cleanPass)}`;
  }

  const signature = crypto.createHash("md5").update(pfParamString).digest("hex");
  return { pfParamString, signature };
}

export function verifyPayfastSignature(
  data: Record<string, any>,
  receivedSignature?: string | null,
  passphrase?: string
): { valid: boolean; calculatedSignature: string } {
  const cleanSig = String(receivedSignature || "").trim().toLowerCase();
  const { signature: calculatedSignature } = generatePayfastSignature(data, passphrase);
  if (!/^[a-f0-9]{32}$/.test(cleanSig)) {
    return { valid: false, calculatedSignature };
  }
  const valid = crypto.timingSafeEqual(
    Buffer.from(cleanSig, "utf8"),
    Buffer.from(calculatedSignature.toLowerCase(), "utf8")
  );
  return { valid, calculatedSignature };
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

export function getMobileSupabaseAdmin(deps?: MobileServiceDeps): SupabaseClient | null {
  if (deps?.supabaseAdmin !== undefined) {
    return deps.supabaseAdmin;
  }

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
      // skip invalid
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
  if (cleaned === "MTN" || cleaned === "PD_MTN" || cleaned === "P_MTN") return "MTN";
  if (cleaned === "VODACOM" || cleaned === "PD_VODACOM" || cleaned === "P_VODACOM") return "VODACOM";
  if (
    cleaned === "CELL_C" ||
    cleaned === "CELLC" ||
    cleaned === "PD_CELLC" ||
    cleaned === "P_CELLC" ||
    cleaned === "PD_CELL_C" ||
    cleaned === "P_CELL_C"
  ) {
    return "CELL_C";
  }
  if (
    cleaned === "TELKOM" ||
    cleaned === "TELKOM_MOBILE" ||
    cleaned === "HEITA" ||
    cleaned === "PD_HEITA" ||
    cleaned === "P_HEITA"
  ) {
    return "TELKOM";
  }
  return null;
}

export function getSimcloudNetworkParam(network: MobileNetwork, serviceType: MobileProductType): string {
  if (serviceType === "airtime") {
    switch (network) {
      case "VODACOM":
        return "p-vodacom";
      case "MTN":
        return "p-mtn";
      case "CELL_C":
        return "p-cellc";
      case "TELKOM":
        return "p-heita";
    }
  }
  switch (network) {
    case "VODACOM":
      return "vodacom";
    case "MTN":
      return "mtn";
    case "CELL_C":
      return "cellc";
    case "TELKOM":
      return "heita";
  }
}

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

  if (!/^0[678]\d{8}$/.test(local)) {
    return {
      valid: false,
      error: "Enter a valid South African mobile prefix (06x, 07x, or 08x)."
    };
  }

  if (/^080|^086|^087|^088|^089/.test(local)) {
    return {
      valid: false,
      error: "Toll-free, share-call, VoIP, and premium numbers cannot receive mobile data or airtime."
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
// Pricing & Margin Calculation
// ---------------------------------------------------------------------------

export function calculateSellingPriceZar(
  supplierCostZar: number,
  serviceType: MobileProductType,
  cfg: SimcloudConfig = getSimcloudConfig()
): number {
  const marginPercent = serviceType === "airtime" ? cfg.airtimeMarginPercent : cfg.dataMarginPercent;
  const markupZar = serviceType === "airtime" ? cfg.airtimeMarkupZar : cfg.dataMarkupZar;
  const selling = roundCents(supplierCostZar * (1 + marginPercent / 100) + markupZar);
  return Math.max(roundCents(supplierCostZar), selling);
}

/**
 * Computes wholesale cost, selling price, estimated PayFast South Africa fee
 * (standard 3.5% + R2.00 + 15% VAT unless overridden), and expected net contribution.
 */
export function calculateMobileFinancialBreakdown(
  supplierCostZar: number,
  sellingPriceZar: number
): MobileFinancialBreakdown {
  const feePercent = parseBoundedNumber(process.env.PAYFAST_ESTIMATED_FEE_PERCENT, 3.5, 0, 25);
  const flatFeeZar = parseBoundedNumber(process.env.PAYFAST_ESTIMATED_FLAT_FEE_ZAR, 2.0, 0, 50);
  const vatMultiplier = 1.15;

  const cleanCost = roundCents(supplierCostZar);
  const cleanSelling = roundCents(sellingPriceZar);
  const grossMarginZar = roundCents(cleanSelling - cleanCost);
  const estimatedPayfastFeeZar = roundCents(
    (cleanSelling * (feePercent / 100) + flatFeeZar) * vatMultiplier
  );
  const expectedNetContributionZar = roundCents(grossMarginZar - estimatedPayfastFeeZar);

  return {
    supplierCostZar: cleanCost,
    sellingPriceZar: cleanSelling,
    grossMarginZar,
    estimatedPayfastFeeZar,
    expectedNetContributionZar,
    isFinanciallySustainable: expectedNetContributionZar > 0
  };
}

function isPricingMarginConfigured(cfg: SimcloudConfig): {
  dataMarginConfigured: boolean;
  airtimeMarginConfigured: boolean;
  anyConfigured: boolean;
} {
  const allowLossOverride = cleanEnvValue(process.env.MOBILE_ALLOW_LOSS_PRICING).toLowerCase() === "true";
  if (allowLossOverride) {
    return { dataMarginConfigured: true, airtimeMarginConfigured: true, anyConfigured: true };
  }
  const dataMarginConfigured = cfg.dataMarginPercent > 0 || cfg.dataMarkupZar > 0;
  const airtimeMarginConfigured = cfg.airtimeMarginPercent > 0 || cfg.airtimeMarkupZar > 0;
  return {
    dataMarginConfigured,
    airtimeMarginConfigured,
    anyConfigured: dataMarginConfigured && airtimeMarginConfigured
  };
}

// ---------------------------------------------------------------------------
// Upstream SIMcloud HTTP Helpers (Never log Authorization header)
// ---------------------------------------------------------------------------

function buildSimcloudHeaders(token: string): Record<string, string> {
  return {
    Accept: "application/json",
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
    "User-Agent": "CreatorX-Mobile/2.0"
  };
}

function buildMissingConfigList(
  cfg: SimcloudConfig,
  supabaseConfigured: boolean,
  payfastConfigured: boolean
): string[] {
  const missing: string[] = [];
  if (!cfg.token) missing.push("SIMCLOUD_API_TOKEN");
  if (!supabaseConfigured) missing.push("SUPABASE_SERVICE_ROLE_KEY");
  if (!payfastConfigured) missing.push("PAYFAST_MERCHANT_ID", "PAYFAST_MERCHANT_KEY");
  const marginState = isPricingMarginConfigured(cfg);
  if (!marginState.dataMarginConfigured) missing.push("MOBILE_DATA_MARGIN_PERCENT / MOBILE_DATA_MARKUP_ZAR");
  if (!marginState.airtimeMarginConfigured) missing.push("MOBILE_AIRTIME_MARGIN_PERCENT / MOBILE_AIRTIME_MARKUP_ZAR");
  if (!cleanEnvValue(process.env.CRON_SECRET)) missing.push("CRON_SECRET");
  return missing;
}

async function fetchJsonWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 15000,
  fetchImpl: typeof fetch = fetch
): Promise<{ ok: boolean; status: number; data: any; rawText: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(url, {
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
// Catalogue Normalization
// ---------------------------------------------------------------------------

interface InternalSimcloudDataOffer {
  bundle: MobileDataBundle;
  supplierCostZar: number;
  supplierNetworkCode: string;
}

function extractDataAllowanceFromDescription(description: string): string {
  const sizeMatch = description.match(/(\d+(?:\.\d+)?\s*(?:MB|GB|TB|Mins?|SMS))/i);
  if (sizeMatch) {
    return sizeMatch[1].replace(/\s+/g, "").toUpperCase();
  }
  return description;
}

function extractAdditionalDataFromDescription(description: string): string | undefined {
  const plusMatch = description.match(
    /\+\s*(\d+(?:\.\d+)?\s*(?:MB|GB|TB|Mins?|SMS)(?:\s+(?:Night(?:\s+Owl|\s+Express|\s+Surfer)?|Anytime|All-?Net|Off-?Peak|Social|WhatsApp|YouTube|Streaming|Bonus))?)/i
  );
  if (!plusMatch) return undefined;
  const raw = plusMatch[1].trim().replace(/\s+/g, " ");
  const normalizedUnit = raw.replace(/(\d+(?:\.\d+)?)\s*(MB|GB|TB)/i, (_m, n, u) => `${n}${u.toUpperCase()}`);
  return `+${normalizedUnit}`;
}

function extractValidityFromText(description: string, groupname: string): string {
  const combined = `${description} ${groupname}`;
  const explicitDurationMatch = combined.match(
    /\b(\d+\s*(?:Hour|Hours|Hr|Hrs|Day|Days|Week|Weeks|Month|Months))\b/i
  );
  if (explicitDurationMatch) {
    return explicitDurationMatch[1].replace(/\s+/g, " ").toUpperCase();
  }
  const keywordMatch = combined.match(
    /\b(Daily|Weekly|Monthly|Hourly|Midnight|Night)\b/i
  );
  if (keywordMatch) {
    return keywordMatch[1].replace(/\s+/g, " ").toUpperCase();
  }
  if (groupname && groupname.trim()) {
    return groupname.trim().toUpperCase();
  }
  return "STANDARD";
}

function resolveGenuineDealLabel(item: any, description: string, groupname: string): string | undefined {
  const explicit = cleanEnvValue(
    item.dealLabel ?? item.deal_label ?? item.promoLabel ?? item.promo_label ?? item.badge ?? ""
  );
  if (explicit) return explicit.toUpperCase().slice(0, 24);

  const combined = `${groupname} ${description}`;
  if (/limited\s*deal/i.test(combined)) return "LIMITED DEAL";
  if (/summer\s*deal/i.test(combined)) return "SUMMER DEALS";
  if (/red\s*hot/i.test(combined)) return "RED HOT";
  if (/flash\s*(?:deal|sale)/i.test(combined)) return "FLASH DEAL";
  if (/\b(?:deal|promo|special|offer)\b/i.test(combined)) {
    const cleanGroup = groupname.trim();
    if (cleanGroup && cleanGroup.length <= 20) return cleanGroup.toUpperCase();
    return "PROMO DEAL";
  }
  return undefined;
}

function resolveOfferCategory(description: string, validity: string, groupname: string): MobileOfferCategory {
  const combined = `${description} ${validity} ${groupname}`.toLowerCase();
  if (/\b(social|whatsapp|tiktok|instagram|facebook|youtube|twitter|chat)\b/i.test(combined)) {
    return "social";
  }
  if (/\b(1\s*days?|2\s*days?|3\s*days?|24\s*h|24\s*hours?|1\s*hours?|daily|hourly)\b/i.test(combined)) {
    return "daily";
  }
  if (/\b(7\s*days?|14\s*days?|1\s*weeks?|2\s*weeks?|weekly)\b/i.test(combined)) {
    return "weekly";
  }
  if (/\b(28\s*days?|30\s*days?|31\s*days?|1\s*months?|monthly)\b/i.test(combined)) {
    return "monthly";
  }
  if (/\b(night|midnight)\b/i.test(combined)) {
    return "daily";
  }
  return "monthly";
}

function normalizeSimcloudDataProduct(
  item: any,
  fallbackNetwork: MobileNetwork,
  cfg: SimcloudConfig
): InternalSimcloudDataOffer | null {
  if (!item || typeof item !== "object") return null;

  const productId = item.product_id ?? item.bundleCode ?? item.id;
  const bundleCode = productId !== undefined && productId !== null ? String(productId).trim() : "";
  const description = String(item.description ?? item.name ?? "").trim();
  const groupname = String(item.groupname ?? "").trim();

  const rawCost = item.sellvalue ?? item.amount ?? item.priceZar ?? item.price;
  const supplierCostZar =
    typeof rawCost === "number" ? rawCost : Number(String(rawCost ?? "").replace(/[^0-9.]/g, ""));

  if (!bundleCode || !description || !Number.isFinite(supplierCostZar) || supplierCostZar <= 0) {
    return null;
  }

  const rawSupplierNetwork = String(item.network ?? item.network_name ?? "").trim();
  const parsedNetwork = normalizeMobileNetwork(rawSupplierNetwork) || fallbackNetwork;
  const canonicalNetworkSlug = rawSupplierNetwork.toLowerCase().replace(/[\s_]+/g, "-");
  const isKnownSimcloudSlug = /^(?:p-|pd-)?(?:vodacom|mtn|cellc|cell-c|heita|telkom)$/.test(
    canonicalNetworkSlug
  );
  const supplierNetworkCode = isKnownSimcloudSlug
    ? canonicalNetworkSlug
    : getSimcloudNetworkParam(parsedNetwork, "data");

  const dataAllowance = extractDataAllowanceFromDescription(description);
  const additionalData = extractAdditionalDataFromDescription(description);
  const validity = extractValidityFromText(description, groupname);
  const category = resolveOfferCategory(description, validity, groupname);
  const roundedCost = roundCents(supplierCostZar);
  const sellingPriceZar = calculateSellingPriceZar(roundedCost, "data", cfg);

  const rawOrig =
    item.originalPriceZar ??
    item.original_price_zar ??
    item.original_price ??
    item.was_price ??
    item.wasPrice ??
    item.compare_at_price ??
    item.rrp;
  const parsedOrig =
    typeof rawOrig === "number" ? rawOrig : Number(String(rawOrig ?? "").replace(/[^0-9.]/g, ""));
  const originalPriceZar =
    Number.isFinite(parsedOrig) && parsedOrig > sellingPriceZar
      ? roundCents(parsedOrig)
      : undefined;

  const dealLabel = resolveGenuineDealLabel(item, description, groupname);
  const isDealOfTheDay = Boolean(dealLabel || originalPriceZar);

  return {
    bundle: {
      bundleCode,
      network: parsedNetwork,
      name: description,
      dataAllowance,
      additionalData,
      validity,
      priceZar: sellingPriceZar,
      currency: "ZAR",
      category,
      productType: "data",
      isDealOfTheDay,
      originalPriceZar,
      dealLabel,
      description: groupname || undefined
    },
    supplierCostZar: roundedCost,
    supplierNetworkCode
  };
}

export function buildAirtimeOffersForNetwork(
  network: MobileNetwork,
  cfg: SimcloudConfig = getSimcloudConfig()
): MobileDataBundle[] {
  return STANDARD_AIRTIME_DENOMINATIONS_ZAR.map((faceValue) => {
    const sellingPrice = calculateSellingPriceZar(faceValue, "airtime", cfg);
    return {
      bundleCode: `airtime:${network}:${faceValue}`,
      network,
      name: `R${faceValue} ${MOBILE_NETWORK_CATALOGUE[network].name} Airtime`,
      dataAllowance: `R${faceValue}`,
      additionalData: `${MOBILE_NETWORK_CATALOGUE[network].name} Airtime`,
      validity: "INSTANT",
      priceZar: sellingPrice,
      currency: "ZAR",
      category: "airtime",
      productType: "airtime",
      isDealOfTheDay: false,
      description: `Prepaid ${MOBILE_NETWORK_CATALOGUE[network].name} airtime`
    };
  });
}

// ---------------------------------------------------------------------------
// Order Row Mappers
// ---------------------------------------------------------------------------

function mapOrderRow(row: any): MobileDataOrderRecord {
  const network = normalizeMobileNetwork(row.network) || "VODACOM";
  const payload =
    row.provider_payload && typeof row.provider_payload === "object" && !Array.isArray(row.provider_payload)
      ? row.provider_payload
      : {};
  const meta = payload._creatorxMeta && typeof payload._creatorxMeta === "object" ? payload._creatorxMeta : {};
  const serviceType: MobileProductType =
    row.service_type === "airtime" || meta.productType === "airtime" ? "airtime" : "data";

  return {
    id: String(row.id),
    reference: String(row.reference),
    provider: String(row.provider || "simcloud"),
    providerTransactionRef: row.provider_transaction_ref ? String(row.provider_transaction_ref) : null,
    simcloudRequestId:
      row.simcloud_request_id !== null && row.simcloud_request_id !== undefined
        ? Number(row.simcloud_request_id)
        : null,
    serviceType,
    network,
    bundleCode: String(row.bundle_code),
    bundleName: String(row.bundle_name),
    dataAllowance: row.data_allowance ? String(row.data_allowance) : null,
    validity: row.validity ? String(row.validity) : null,
    productType: serviceType,
    category:
      typeof meta.category === "string" &&
      ["daily", "weekly", "monthly", "social", "airtime"].includes(meta.category)
        ? (meta.category as MobileOfferCategory)
        : serviceType === "airtime"
        ? "airtime"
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
    payfastPaymentId: row.payfast_payment_id ? String(row.payfast_payment_id) : null,
    fulfillmentUncertain: Boolean(row.fulfillment_uncertain),
    lastReconciledAt: row.last_reconciled_at ? String(row.last_reconciled_at) : null,
    failureReason: row.failure_reason ? String(row.failure_reason) : null,
    completedAt: row.completed_at ? String(row.completed_at) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at)
  };
}

function mapAdminOrderRow(row: any): AdminMobileOrderRecord {
  const base = mapOrderRow(row);
  const cost =
    row.supplier_cost_zar !== null && row.supplier_cost_zar !== undefined
      ? Number(row.supplier_cost_zar)
      : null;
  const grossMargin =
    row.gross_margin_zar !== null && row.gross_margin_zar !== undefined
      ? Number(row.gross_margin_zar)
      : cost !== null
      ? roundCents(base.amountZar - cost)
      : 0;

  return {
    ...base,
    userId: String(row.user_id || ""),
    supplierNetworkCode: row.supplier_network_code ? String(row.supplier_network_code) : null,
    supplierCostZar: cost,
    grossMarginZar: grossMargin,
    payfastAmountGross:
      row.payfast_amount_gross !== null && row.payfast_amount_gross !== undefined
        ? Number(row.payfast_amount_gross)
        : null,
    payfastAmountFee:
      row.payfast_amount_fee !== null && row.payfast_amount_fee !== undefined
        ? Number(row.payfast_amount_fee)
        : null,
    payfastAmountNet:
      row.payfast_amount_net !== null && row.payfast_amount_net !== undefined
        ? Number(row.payfast_amount_net)
        : null,
    paymentVerifiedAt: row.payment_verified_at ? String(row.payment_verified_at) : null
  };
}

// ---------------------------------------------------------------------------
// Public & Read-Only SIMcloud Services
// ---------------------------------------------------------------------------

export function getMobileDataStatus(): MobileServiceStatusResponse {
  const cfg = getSimcloudConfig();
  const pf = getPayfastConfig();
  const dbReady = Boolean(getMobileSupabaseAdmin());
  const simcloudConfigured = Boolean(cfg.token && !cfg.baseUrlError);
  const payfastConfigured = Boolean(pf.merchantId && pf.merchantKey);
  const marginState = isPricingMarginConfigured(cfg);
  const cronConfigured = Boolean(
    cleanEnvValue(process.env.CRON_SECRET) && !isPlaceholderValue(cleanEnvValue(process.env.CRON_SECRET))
  );
  const paymentReady = Boolean(
    simcloudConfigured && payfastConfigured && dbReady && marginState.anyConfigured
  );

  return {
    success: true,
    provider: "simcloud",
    providerConfigured: simcloudConfigured,
    simcloudConfigured,
    payfastConfigured,
    payfastSandbox: pf.isSandbox,
    pricingMarginConfigured: marginState.anyConfigured,
    dataMarginConfigured: marginState.dataMarginConfigured,
    airtimeMarginConfigured: marginState.airtimeMarginConfigured,
    catalogueEndpointConfigured: simcloudConfigured,
    purchaseEndpointConfigured: simcloudConfigured,
    statusEndpointConfigured: simcloudConfigured,
    webhookConfigured: Boolean(cfg.webhookSecret || payfastConfigured),
    cronConfigured,
    supabaseConfigured: dbReady,
    paymentReady,
    supportedNetworks: MOBILE_NETWORKS.map((id) => MOBILE_NETWORK_CATALOGUE[id]),
    missingConfiguration: buildMissingConfigList(cfg, dbReady, payfastConfigured)
  };
}

export async function getSimcloudWalletBalance(deps?: MobileServiceDeps): Promise<{
  status: number;
  success: boolean;
  code?: string;
  wallet?: SimcloudWalletBalance;
  error?: string;
}> {
  const cfg = getSimcloudConfig();
  if (cfg.baseUrlError) {
    return {
      status: 503,
      success: false,
      code: "MOBILE_PROVIDER_MISCONFIGURED",
      error: cfg.baseUrlError
    };
  }
  if (!cfg.token) {
    return {
      status: 503,
      success: false,
      code: "MOBILE_PROVIDER_NOT_CONFIGURED",
      error: "SIMCLOUD_API_TOKEN is not configured on the server."
    };
  }

  try {
    const upstream = await fetchJsonWithTimeout(
      `${cfg.baseUrl}/balance.php`,
      {
        method: "GET",
        headers: buildSimcloudHeaders(cfg.token)
      },
      12000,
      deps?.fetchFn
    );

    if (!upstream.ok || upstream.data?.status !== "success") {
      return {
        status: upstream.status === 401 ? 502 : 503,
        success: false,
        code: "SIMCLOUD_BALANCE_ERROR",
        error: upstream.data?.message || "Unable to read SIMcloud wallet balance."
      };
    }

    return {
      status: 200,
      success: true,
      wallet: {
        userId: Number(upstream.data.user_id || 0),
        username: upstream.data.username ? String(upstream.data.username) : null,
        name: String(upstream.data.name || "SIMcloud Wallet"),
        balanceZar: roundCents(Number(upstream.data.balance || 0)),
        updatedAt: upstream.data.updated_at ? String(upstream.data.updated_at) : null
      }
    };
  } catch (err: any) {
    console.error("[Creator X Mobile] SIMcloud balance check error:", err?.message || err);
    return {
      status: 503,
      success: false,
      code: "MOBILE_PROVIDER_UNREACHABLE",
      error: "SIMcloud wallet balance endpoint is temporarily unreachable."
    };
  }
}

async function fetchSimcloudDataOffersInternal(
  network: MobileNetwork,
  deps?: MobileServiceDeps
): Promise<{
  status: number;
  upstreamHttpStatus?: number;
  success: boolean;
  code?: string;
  offers?: InternalSimcloudDataOffer[];
  error?: string;
  missingConfiguration?: string[];
}> {
  const cfg = getSimcloudConfig();
  if (cfg.baseUrlError) {
    return {
      status: 503,
      success: false,
      code: "MOBILE_PROVIDER_MISCONFIGURED",
      error: cfg.baseUrlError
    };
  }

  if (!cfg.token) {
    const pf = getPayfastConfig();
    return {
      status: 503,
      success: false,
      code: "MOBILE_PROVIDER_NOT_CONFIGURED",
      error:
        "SIMcloud API token is not configured yet. Live bundles and pricing will appear automatically once connected.",
      missingConfiguration: buildMissingConfigList(
        cfg,
        Boolean(getMobileSupabaseAdmin(deps)),
        Boolean(pf.merchantId && pf.merchantKey)
      )
    };
  }

  const targetUrl = new URL(`${cfg.baseUrl}/data.php`);
  targetUrl.searchParams.set("products", "1");
  targetUrl.searchParams.set("network", getSimcloudNetworkParam(network, "data"));

  try {
    const upstream = await fetchJsonWithTimeout(
      targetUrl.toString(),
      {
        method: "GET",
        headers: buildSimcloudHeaders(cfg.token)
      },
      15000,
      deps?.fetchFn
    );

    if (!upstream.ok || upstream.data?.status === "error") {
      return {
        status: upstream.status >= 400 && upstream.status < 500 ? 502 : 503,
        upstreamHttpStatus: upstream.status,
        success: false,
        code:
          upstream.status === 401 || upstream.status === 403
            ? "SIMCLOUD_UNAUTHORIZED"
            : "MOBILE_PROVIDER_UPSTREAM_ERROR",
        error:
          upstream.data?.message ||
          upstream.data?.error ||
          "Unable to load live data bundles from SIMcloud right now."
      };
    }

    const rawItems = Array.isArray(upstream.data?.products)
      ? upstream.data.products
      : Array.isArray(upstream.data?.data)
      ? upstream.data.data
      : Array.isArray(upstream.data)
      ? upstream.data
      : [];

    const offers = rawItems
      .map((item: any) => normalizeSimcloudDataProduct(item, network, cfg))
      .filter((o: InternalSimcloudDataOffer | null): o is InternalSimcloudDataOffer => Boolean(o))
      .filter((o: InternalSimcloudDataOffer) => o.bundle.network === network)
      .sort((a: InternalSimcloudDataOffer, b: InternalSimcloudDataOffer) => a.bundle.priceZar - b.bundle.priceZar);

    return {
      status: 200,
      success: true,
      offers
    };
  } catch (err: any) {
    console.error("[Creator X Mobile] SIMcloud data catalogue error:", err?.message || err);
    return {
      status: 503,
      success: false,
      code: "MOBILE_PROVIDER_UNREACHABLE",
      error: "SIMcloud data catalogue is temporarily unreachable."
    };
  }
}

export async function listMobileDataBundles(
  networkRaw?: string | null,
  deps?: MobileServiceDeps
): Promise<{
  status: number;
  success: boolean;
  code?: string;
  provider?: string;
  network?: MobileNetwork;
  bundles?: MobileDataBundle[];
  dealsOfTheDay?: MobileDataBundle[];
  supportedCategories?: MobileOfferCategory[];
  dataAvailable?: boolean;
  airtimeAvailable?: boolean;
  dataError?: string;
  airtimeConfig?: {
    minAmountZar: number;
    maxAmountZar: number;
    marginPercent: number;
    markupZar: number;
  };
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

  const cfg = getSimcloudConfig();
  if (cfg.baseUrlError) {
    return {
      status: 503,
      success: false,
      code: "MOBILE_PROVIDER_MISCONFIGURED",
      provider: "simcloud",
      network,
      error: cfg.baseUrlError
    };
  }
  if (!cfg.token) {
    const pf = getPayfastConfig();
    return {
      status: 503,
      success: false,
      code: "MOBILE_PROVIDER_NOT_CONFIGURED",
      provider: "simcloud",
      network,
      error:
        "SIMcloud API token is not configured yet. Live bundles and pricing will appear automatically once connected.",
      missingConfiguration: buildMissingConfigList(
        cfg,
        Boolean(getMobileSupabaseAdmin(deps)),
        Boolean(pf.merchantId && pf.merchantKey)
      )
    };
  }

  const dataResult = await fetchSimcloudDataOffersInternal(network, deps);
  // Fail hard only on authentication/token rejection (401/403). For data.php downtime, keep airtime independent!
  if (!dataResult.success && dataResult.code === "SIMCLOUD_UNAUTHORIZED") {
    return {
      status: dataResult.status,
      success: false,
      code: dataResult.code,
      provider: "simcloud",
      network,
      error: dataResult.error
    };
  }

  const dataAvailable = Boolean(dataResult.success && dataResult.offers);
  const dataBundles = dataAvailable && dataResult.offers ? dataResult.offers.map((o) => o.bundle) : [];
  const airtimeBundles = buildAirtimeOffersForNetwork(network, cfg);
  const bundles = [...dataBundles, ...airtimeBundles];
  const dealsOfTheDay = dataBundles.filter((b) => b.isDealOfTheDay);
  const categoryOrder: MobileOfferCategory[] = ["daily", "weekly", "monthly", "social", "airtime"];
  const supportedCategories = categoryOrder.filter((cat) =>
    bundles.some((b) => b.category === cat)
  );

  return {
    status: 200,
    success: true,
    provider: "simcloud",
    network,
    bundles,
    dealsOfTheDay,
    supportedCategories,
    dataAvailable,
    airtimeAvailable: true,
    dataError: dataAvailable ? undefined : dataResult.error,
    airtimeConfig: {
      minAmountZar: AIRTIME_MIN_AMOUNT_ZAR,
      maxAmountZar: AIRTIME_MAX_AMOUNT_ZAR,
      marginPercent: cfg.airtimeMarginPercent,
      markupZar: cfg.airtimeMarkupZar
    }
  };
}

export function getSimcloudAirtimeCatalogue(networkRaw?: string | null): {
  status: number;
  success: boolean;
  code?: string;
  network?: MobileNetwork;
  configured?: boolean;
  minAmountZar?: number;
  maxAmountZar?: number;
  marginPercent?: number;
  markupZar?: number;
  offers?: MobileDataBundle[];
  error?: string;
} {
  const network = normalizeMobileNetwork(networkRaw || "VODACOM");
  if (!network) {
    return {
      status: 400,
      success: false,
      code: "INVALID_NETWORK",
      error: "Select a supported South African network: Vodacom, MTN, Cell C, or Telkom."
    };
  }

  const cfg = getSimcloudConfig();
  if (!cfg.token || cfg.baseUrlError) {
    return {
      status: 503,
      success: false,
      code: "MOBILE_PROVIDER_NOT_CONFIGURED",
      network,
      configured: false,
      error: cfg.baseUrlError || "SIMCLOUD_API_TOKEN is not configured on the server yet."
    };
  }

  return {
    status: 200,
    success: true,
    network,
    configured: true,
    minAmountZar: AIRTIME_MIN_AMOUNT_ZAR,
    maxAmountZar: AIRTIME_MAX_AMOUNT_ZAR,
    marginPercent: cfg.airtimeMarginPercent,
    markupZar: cfg.airtimeMarkupZar,
    offers: buildAirtimeOffersForNetwork(network, cfg)
  };
}

// ---------------------------------------------------------------------------
// Customer Order History & Details
// ---------------------------------------------------------------------------

export async function listMyMobileOrders(
  auth: MusicAuthIdentity,
  statusFilter?: string | null,
  deps?: MobileServiceDeps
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

  const admin = getMobileSupabaseAdmin(deps);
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
      error: "Unable to load your mobile data and airtime orders right now."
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
  auth: MusicAuthIdentity,
  deps?: MobileServiceDeps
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

  const admin = getMobileSupabaseAdmin(deps);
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
      error: "Mobile order not found."
    };
  }

  return {
    status: 200,
    success: true,
    order: mapOrderRow(data)
  };
}

// ---------------------------------------------------------------------------
// PayFast-Gated Purchase Checkout (Creates Pending Order + Signed PayFast Form)
// ---------------------------------------------------------------------------

async function checkLocalDuplicateWindow(
  admin: SupabaseClient,
  recipientE164: string,
  supplierCostZar: number,
  nowMs: number
): Promise<{ blocked: boolean; reason?: string }> {
  const fiveMinutesAgoIso = new Date(nowMs - DUPLICATE_WINDOW_MS).toISOString();
  const fifteenSecondsAgoIso = new Date(nowMs - 15000).toISOString();

  const { data, error } = await admin
    .from("mobile_data_orders")
    .select("id, reference, status, payment_status, fulfillment_uncertain, created_at, supplier_cost_zar")
    .eq("recipient_msisdn", recipientE164)
    .gte("created_at", fiveMinutesAgoIso)
    .order("created_at", { ascending: false })
    .limit(10);

  if (error || !Array.isArray(data)) {
    return { blocked: false };
  }

  for (const row of data) {
    const rowCost =
      row.supplier_cost_zar !== null && row.supplier_cost_zar !== undefined
        ? Number(row.supplier_cost_zar)
        : null;
    if (rowCost === null || Math.abs(rowCost - supplierCostZar) > 0.005) continue;

    const paymentStatus = String(row.payment_status || "").toLowerCase();
    const orderStatus = String(row.status || "").toLowerCase();
    const isPaidOrDispatched =
      paymentStatus === "paid" ||
      orderStatus === "processing" ||
      orderStatus === "successful" ||
      Boolean(row.fulfillment_uncertain);

    if (isPaidOrDispatched && orderStatus !== "failed") {
      return {
        blocked: true,
        reason: `A recharge of R${supplierCostZar.toFixed(2)} for this number was already processed within the last 5 minutes (Ref: ${row.reference}). Please wait 5 minutes before repeating the same recharge.`
      };
    }

    if (
      paymentStatus === "awaiting_payment" &&
      String(row.created_at || "") >= fifteenSecondsAgoIso
    ) {
      return {
        blocked: true,
        reason: "A checkout for this exact recharge was just initiated. Please complete PayFast checkout or wait a moment before retrying."
      };
    }
  }

  return { blocked: false };
}

export async function initiateMobileDataPurchase(
  body: {
    network?: string;
    bundleCode?: string;
    serviceType?: string;
    airtimeAmountZar?: number | string;
    recipientNumber?: string;
    recipientType?: string;
    clientReference?: string;
    origin?: string;
  },
  auth: MusicAuthIdentity,
  deps?: MobileServiceDeps
): Promise<{
  status: number;
  success: boolean;
  code?: string;
  order?: MobileDataOrderRecord;
  payfastEndpoint?: string;
  payfast?: Record<string, string>;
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

  const phoneCheck = validateAndNormalizeSaMobileNumber(body?.recipientNumber);
  if (!phoneCheck.valid || !phoneCheck.e164 || !phoneCheck.local) {
    return {
      status: 400,
      success: false,
      code: "INVALID_SA_PHONE",
      error: phoneCheck.error || "Enter a valid South African mobile number."
    };
  }

  const bundleCodeRaw = String(body?.bundleCode || "").trim();
  const isAirtimeRequest =
    String(body?.serviceType || "").toLowerCase() === "airtime" ||
    bundleCodeRaw.startsWith("airtime:");

  const cfg = getSimcloudConfig();
  const pf = getPayfastConfig();
  const admin = getMobileSupabaseAdmin(deps);

  if (cfg.baseUrlError) {
    return {
      status: 503,
      success: false,
      code: "MOBILE_PROVIDER_MISCONFIGURED",
      error: cfg.baseUrlError
    };
  }

  if (!cfg.token) {
    return {
      status: 503,
      success: false,
      code: "MOBILE_PROVIDER_NOT_CONFIGURED",
      error: "SIMcloud API credentials are not configured on the server yet.",
      missingConfiguration: buildMissingConfigList(
        cfg,
        Boolean(admin),
        Boolean(pf.merchantId && pf.merchantKey)
      )
    };
  }

  if (!pf.merchantId || !pf.merchantKey) {
    return {
      status: 503,
      success: false,
      code: "PAYFAST_NOT_CONFIGURED",
      error:
        "PayFast payment gateway credentials are required before mobile purchases can be paid for.",
      missingConfiguration: buildMissingConfigList(cfg, Boolean(admin), false)
    };
  }

  if (!admin) {
    return {
      status: 503,
      success: false,
      code: "DB_UNAVAILABLE",
      error: "Order persistence is not configured on the server yet.",
      missingConfiguration: buildMissingConfigList(cfg, false, true)
    };
  }

  let matchedBundle: MobileDataBundle;
  let supplierCostZar: number;
  let supplierNetworkCode: string;
  let serviceType: MobileProductType;

  if (isAirtimeRequest) {
    serviceType = "airtime";
    let requestedAmount = Number(body?.airtimeAmountZar);
    if (!Number.isFinite(requestedAmount) && bundleCodeRaw.startsWith("airtime:")) {
      const parts = bundleCodeRaw.split(":");
      requestedAmount = Number(parts[2]);
    }
    requestedAmount = roundCents(requestedAmount);
    if (
      !Number.isFinite(requestedAmount) ||
      requestedAmount < AIRTIME_MIN_AMOUNT_ZAR ||
      requestedAmount > AIRTIME_MAX_AMOUNT_ZAR
    ) {
      return {
        status: 400,
        success: false,
        code: "INVALID_AIRTIME_AMOUNT",
        error: `Airtime amount must be between R${AIRTIME_MIN_AMOUNT_ZAR} and R${AIRTIME_MAX_AMOUNT_ZAR}.`
      };
    }

    supplierCostZar = requestedAmount;
    supplierNetworkCode = getSimcloudNetworkParam(network, "airtime");
    const sellingPrice = calculateSellingPriceZar(supplierCostZar, "airtime", cfg);
    matchedBundle = {
      bundleCode: `airtime:${network}:${supplierCostZar}`,
      network,
      name: `R${supplierCostZar % 1 === 0 ? supplierCostZar : supplierCostZar.toFixed(2)} ${MOBILE_NETWORK_CATALOGUE[network].name} Airtime`,
      dataAllowance: `R${supplierCostZar % 1 === 0 ? supplierCostZar : supplierCostZar.toFixed(2)} Airtime`,
      validity: "Instant top-up",
      priceZar: sellingPrice,
      currency: "ZAR",
      category: "airtime",
      productType: "airtime",
      isDealOfTheDay: false
    };
  } else {
    serviceType = "data";
    if (!bundleCodeRaw || bundleCodeRaw.length > 120) {
      return {
        status: 400,
        success: false,
        code: "INVALID_BUNDLE",
        error: "Select a valid data bundle."
      };
    }

    // Server-side authoritative live SIMcloud catalogue price verification
    const catalogue = await fetchSimcloudDataOffersInternal(network, deps);
    if (!catalogue.success || !catalogue.offers) {
      return {
        status: catalogue.status,
        success: false,
        code: catalogue.code || "CATALOGUE_UNAVAILABLE",
        error: catalogue.error || "Unable to verify live SIMcloud bundle pricing."
      };
    }

    const found = catalogue.offers.find((o) => o.bundle.bundleCode === bundleCodeRaw);
    if (!found) {
      return {
        status: 404,
        success: false,
        code: "BUNDLE_NOT_FOUND",
        error: "The selected data bundle is no longer available. Refresh offers and try again."
      };
    }

    matchedBundle = found.bundle;
    supplierCostZar = found.supplierCostZar;
    supplierNetworkCode = found.supplierNetworkCode;
  }

  // Financial safety: prevent transactions that would silently generate losses (0 margin minus PayFast fees)
  const financials = calculateMobileFinancialBreakdown(supplierCostZar, matchedBundle.priceZar);
  const allowLossPricing =
    cleanEnvValue(process.env.MOBILE_ALLOW_LOSS_PRICING).toLowerCase() === "true";
  if (!financials.isFinanciallySustainable && !allowLossPricing) {
    return {
      status: 503,
      success: false,
      code: "PRICING_MARGIN_NOT_CONFIGURED",
      error:
        "Checkout is temporarily paused until Creator X Mobile retail margins are configured above payment processing fees. No payment was taken."
    };
  }

  const rawClientRef = cleanEnvValue(body?.clientReference).toUpperCase();
  const requestedClientRef =
    rawClientRef && /^CXM-[A-Z0-9-]{4,40}$/.test(rawClientRef) ? rawClientRef : "";

  const nowMs = (deps?.now ? deps.now() : new Date()).getTime();
  let reusedExistingRow: any = null;

  if (requestedClientRef) {
    const { data: existingByRef } = await admin
      .from("mobile_data_orders")
      .select("*")
      .eq("reference", requestedClientRef)
      .maybeSingle();

    if (existingByRef) {
      // Never allow a customer to pay for or access another user's order
      if (existingByRef.user_id !== auth.uid) {
        return {
          status: 403,
          success: false,
          code: "ORDER_OWNERSHIP_MISMATCH",
          error: "This order reference belongs to another account."
        };
      }

      const existingPayStatus = String(existingByRef.payment_status || "").toLowerCase();
      const existingOrderStatus = String(existingByRef.status || "").toLowerCase();
      if (
        existingPayStatus === "paid" ||
        existingOrderStatus === "processing" ||
        existingOrderStatus === "successful"
      ) {
        return {
          status: 409,
          success: false,
          code: "DUPLICATE_ORDER_WINDOW",
          error: `This order (${requestedClientRef}) has already been submitted for payment or fulfillment.`
        };
      }

      const sameDetails =
        existingByRef.network === network &&
        existingByRef.bundle_code === matchedBundle.bundleCode &&
        existingByRef.recipient_msisdn === phoneCheck.e164 &&
        Math.abs(Number(existingByRef.amount_zar) - matchedBundle.priceZar) <= 0.01;

      if (
        existingPayStatus === "awaiting_payment" &&
        existingOrderStatus === "pending" &&
        sameDetails
      ) {
        reusedExistingRow = existingByRef;
      }
    }
  }

  if (!reusedExistingRow) {
    const dupGuard = await checkLocalDuplicateWindow(admin, phoneCheck.e164, supplierCostZar, nowMs);
    if (dupGuard.blocked) {
      return {
        status: 409,
        success: false,
        code: "DUPLICATE_ORDER_WINDOW",
        error: dupGuard.reason
      };
    }
  }

  // Float pre-check: avoid accepting PayFast payment if SIMcloud wallet float is too low or token unauthorized
  const walletCheck = await getSimcloudWalletBalance(deps);
  if (!walletCheck.success) {
    return {
      status: walletCheck.status || 503,
      success: false,
      code: walletCheck.code || "SIMCLOUD_BALANCE_ERROR",
      error: walletCheck.error || "Unable to verify supplier wallet balance right now. No payment was taken."
    };
  }
  if (walletCheck.wallet && walletCheck.wallet.balanceZar < supplierCostZar) {
    return {
      status: 503,
      success: false,
      code: "SUPPLIER_INSUFFICIENT_BALANCE",
      error:
        "Mobile top-up service wallet float is currently being replenished. Please try again shortly—no payment was taken."
    };
  }

  const recipientType: "myself" | "someone_else" =
    body?.recipientType === "someone_else" ? "someone_else" : "myself";

  let insertedRow: any = reusedExistingRow;
  let reference: string = reusedExistingRow?.reference || "";

  if (!insertedRow) {
    reference =
      requestedClientRef && !reusedExistingRow
        ? requestedClientRef
        : `CXM-${Date.now().toString(36).toUpperCase()}-${crypto
            .randomBytes(3)
            .toString("hex")
            .toUpperCase()}`;

    const grossMarginZar = financials.grossMarginZar;
    const creatorxMeta = {
      category: matchedBundle.category,
      productType: serviceType,
      recipientType,
      estimatedPayfastFeeZar: financials.estimatedPayfastFeeZar,
      expectedNetContributionZar: financials.expectedNetContributionZar
    };

    const { data: createdRow, error: insertError } = await admin
      .from("mobile_data_orders")
      .insert({
        user_id: auth.uid,
        reference,
        provider: "simcloud",
        service_type: serviceType,
        network,
        supplier_network_code: supplierNetworkCode,
        bundle_code: matchedBundle.bundleCode,
        bundle_name: matchedBundle.name,
        data_allowance: matchedBundle.dataAllowance,
        validity: matchedBundle.validity,
        recipient_msisdn: phoneCheck.e164,
        recipient_local: phoneCheck.local,
        supplier_cost_zar: supplierCostZar,
        amount_zar: matchedBundle.priceZar,
        gross_margin_zar: grossMarginZar,
        currency: "ZAR",
        status: "pending",
        raw_status: "awaiting_payment",
        payment_status: "awaiting_payment",
        simcloud_request_id: null,
        payment_verified_at: null,
        fulfillment_uncertain: false,
        provider_payload: { _creatorxMeta: creatorxMeta }
      })
      .select("*")
      .single();

    if (insertError?.code === "23505" && requestedClientRef) {
      const { data: raceRow } = await admin
        .from("mobile_data_orders")
        .select("*")
        .eq("reference", requestedClientRef)
        .maybeSingle();
      if (raceRow && raceRow.user_id !== auth.uid) {
        return {
          status: 403,
          success: false,
          code: "ORDER_OWNERSHIP_MISMATCH",
          error: "This order reference belongs to another account."
        };
      }
      if (
        raceRow &&
        raceRow.payment_status === "awaiting_payment" &&
        raceRow.status === "pending" &&
        raceRow.network === network &&
        raceRow.bundle_code === matchedBundle.bundleCode &&
        raceRow.recipient_msisdn === phoneCheck.e164
      ) {
        insertedRow = raceRow;
        reference = raceRow.reference;
      } else {
        return {
          status: 409,
          success: false,
          code: "DUPLICATE_ORDER_WINDOW",
          error: "A checkout for this exact recharge was just initiated. Please complete PayFast checkout or wait a moment before retrying."
        };
      }
    } else if (insertError || !createdRow) {
      console.error("[Creator X Mobile] Failed to create pending order:", insertError?.message);
      return {
        status: 500,
        success: false,
        code: "ORDER_CREATE_FAILED",
        error: "Unable to create your mobile order. No charge was made."
      };
    } else {
      insertedRow = createdRow;
    }
  }

  // Construct signed PayFast checkout payload — SIMcloud fulfillment will ONLY execute after ITN verification!
  const siteOrigin = cleanEnvValue(
    body?.origin || process.env.PUBLIC_SITE_URL || process.env.APP_URL || "https://creator-x-eosin.vercel.app"
  ).replace(/\/+$/, "");

  const pfData: Record<string, string> = {
    merchant_id: pf.merchantId,
    merchant_key: pf.merchantKey,
    return_url: `${siteOrigin}/mobile?payment_status=returned&ref=${encodeURIComponent(reference)}`,
    cancel_url: `${siteOrigin}/mobile?payment_status=cancelled&ref=${encodeURIComponent(reference)}`,
    notify_url: `${siteOrigin}/api/payfast/notify`,
    name_first: "Creator",
    name_last: "Customer",
    email_address:
      auth.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(auth.email)
        ? auth.email.trim()
        : "customer@creatorx.app",
    cell_number: phoneCheck.local,
    m_payment_id: reference,
    amount: matchedBundle.priceZar.toFixed(2),
    item_name: `Creator X Mobile - ${matchedBundle.dataAllowance}`.slice(0, 100),
    item_description: `${MOBILE_NETWORK_CATALOGUE[network].name} ${matchedBundle.name} for ${phoneCheck.local}`.slice(
      0,
      250
    ),
    custom_str1: "mobile-order",
    custom_str2: String(insertedRow.id),
    custom_str3: reference
  };

  const { signature } = generatePayfastSignature(pfData, pf.passphrase);
  pfData.signature = signature;

  return {
    status: 201,
    success: true,
    order: mapOrderRow(insertedRow),
    payfastEndpoint: pf.checkoutEndpoint,
    payfast: pfData
  };
}

// ---------------------------------------------------------------------------
// Verified PayFast ITN Fulfillment (Authoritative Gate Before SIMcloud POST)
// ---------------------------------------------------------------------------

async function dispatchSimcloudOrder(
  orderRow: any,
  admin: SupabaseClient,
  deps?: MobileServiceDeps
): Promise<{
  dispatched: boolean;
  uncertain: boolean;
  order: AdminMobileOrderRecord;
  error?: string;
}> {
  const cfg = getSimcloudConfig();
  const nowIso = (deps?.now ? deps.now() : new Date()).toISOString();
  const existingPayload =
    orderRow.provider_payload && typeof orderRow.provider_payload === "object"
      ? orderRow.provider_payload
      : {};

  if (!cfg.token || cfg.baseUrlError) {
    const failureReason = cfg.baseUrlError || "SIMCLOUD_API_TOKEN missing during post-payment fulfillment.";
    const { data: errRow } = await admin
      .from("mobile_data_orders")
      .update({
        status: "failed",
        raw_status: "provider_not_configured",
        failure_reason: failureReason,
        completed_at: nowIso
      })
      .eq("id", orderRow.id)
      .select("*")
      .single();
    return {
      dispatched: false,
      uncertain: false,
      order: mapAdminOrderRow(errRow || orderRow),
      error: failureReason
    };
  }

  const serviceType: MobileProductType = orderRow.service_type === "airtime" ? "airtime" : "data";
  const endpoint = serviceType === "airtime" ? `${cfg.baseUrl}/airtime.php` : `${cfg.baseUrl}/data.php`;
  const networkParam =
    orderRow.supplier_network_code ||
    getSimcloudNetworkParam(normalizeMobileNetwork(orderRow.network) || "VODACOM", serviceType);
  const costAmount = Number(orderRow.supplier_cost_zar ?? orderRow.amount_zar);
  // Official SIMcloud curl examples for both airtime.php and data.php use 10-digit local SA numbers (e.g. 0821234567)
  const localMsisdn =
    cleanEnvValue(orderRow.recipient_local) ||
    validateAndNormalizeSaMobileNumber(orderRow.recipient_msisdn).local ||
    String(orderRow.recipient_msisdn);

  const requestBody = {
    msisdn: localMsisdn,
    network: String(networkParam),
    amount: costAmount,
    reference: String(orderRow.reference)
  };

  try {
    const upstream = await fetchJsonWithTimeout(
      endpoint,
      {
        method: "POST",
        headers: buildSimcloudHeaders(cfg.token),
        body: JSON.stringify(requestBody)
      },
      25000,
      deps?.fetchFn
    );

    const dataObj =
      upstream.data && typeof upstream.data === "object" && !Array.isArray(upstream.data)
        ? upstream.data
        : {};

    // Uncertain server/gateway responses -> DO NOT auto-retry POST!
    if (upstream.status === 500 || upstream.status === 503 || upstream.status === 502 || upstream.status === 504) {
      const uncertainMsg = `SIMcloud returned HTTP ${upstream.status}. Marked pending reconciliation; automatic retry blocked to prevent duplicate fulfillment.`;
      const { data: uncertRow } = await admin
        .from("mobile_data_orders")
        .update({
          status: "processing",
          raw_status: `uncertain_http_${upstream.status}`,
          fulfillment_uncertain: true,
          failure_reason: uncertainMsg,
          provider_payload: {
            ...existingPayload,
            _lastDispatchError: { status: upstream.status, data: dataObj }
          }
        })
        .eq("id", orderRow.id)
        .select("*")
        .single();
      return {
        dispatched: false,
        uncertain: true,
        order: mapAdminOrderRow(uncertRow || orderRow),
        error: uncertainMsg
      };
    }

    if (!upstream.ok || dataObj.status === "error" || !dataObj.request_id) {
      let reason = String(dataObj.message || dataObj.error || "SIMcloud rejected the order.");
      if (upstream.status === 400 && (dataObj.required_balance !== undefined || dataObj.available_balance !== undefined)) {
        reason = `Insufficient SIMcloud balance (required: R${Number(dataObj.required_balance || costAmount).toFixed(2)}, available: R${Number(dataObj.available_balance || 0).toFixed(2)}). Customer paid via PayFast — refund or replenish wallet and reconcile.`;
      } else if (upstream.status === 409) {
        reason = `SIMcloud duplicate-order guard triggered (HTTP 409): ${reason}`;
      }

      const { data: failedRow } = await admin
        .from("mobile_data_orders")
        .update({
          status: "failed",
          raw_status: `rejected_${upstream.status}`,
          fulfillment_uncertain: false,
          failure_reason: reason,
          completed_at: nowIso,
          provider_payload: {
            ...existingPayload,
            _dispatchRejection: { status: upstream.status, data: dataObj },
            _refundEscalation: {
              required: true,
              status: "pending_admin_review",
              reason,
              payfastPaymentId: orderRow.payfast_payment_id || null,
              payfastAmountGross: orderRow.payfast_amount_gross ?? orderRow.amount_zar,
              detectedAt: nowIso
            }
          }
        })
        .eq("id", orderRow.id)
        .select("*")
        .single();
      return {
        dispatched: false,
        uncertain: false,
        order: mapAdminOrderRow(failedRow || orderRow),
        error: reason
      };
    }

    const requestId = Number(dataObj.request_id);
    const queueStatus = String(dataObj.queue_status || "queued");
    const { data: queuedRow } = await admin
      .from("mobile_data_orders")
      .update({
        simcloud_request_id: requestId,
        provider_transaction_ref: String(requestId),
        status: "processing",
        raw_status: queueStatus,
        fulfillment_uncertain: false,
        failure_reason: null,
        provider_payload: {
          ...existingPayload,
          _queuedResponse: dataObj
        }
      })
      .eq("id", orderRow.id)
      .select("*")
      .single();

    return {
      dispatched: true,
      uncertain: false,
      order: mapAdminOrderRow(queuedRow || orderRow)
    };
  } catch (err: any) {
    // Network timeout / aborted fetch -> uncertain POST outcome: NEVER auto-resubmit!
    console.error("[Creator X Mobile] Uncertain SIMcloud dispatch error:", err?.message || err);
    const uncertainMsg =
      "Connection to SIMcloud timed out after PayFast payment. Reconcile via SIMcloud transaction history before any retry.";
    const { data: uncertRow } = await admin
      .from("mobile_data_orders")
      .update({
        status: "processing",
        raw_status: "uncertain_timeout",
        fulfillment_uncertain: true,
        failure_reason: uncertainMsg
      })
      .eq("id", orderRow.id)
      .select("*")
      .single();

    return {
      dispatched: false,
      uncertain: true,
      order: mapAdminOrderRow(uncertRow || orderRow),
      error: uncertainMsg
    };
  }
}

export async function handleMobileOrderPayfastItn(
  pfData: Record<string, any>,
  deps?: MobileServiceDeps
): Promise<{
  httpStatus: number;
  body: string;
  order?: AdminMobileOrderRecord;
}> {
  const admin = getMobileSupabaseAdmin(deps);
  if (!admin) {
    return { httpStatus: 503, body: "Mobile database not configured" };
  }

  const rawOrderId = cleanEnvValue(pfData.custom_str2);
  const rawOrderRef = cleanEnvValue(pfData.custom_str3) || cleanEnvValue(pfData.m_payment_id);
  const orderId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawOrderId)
    ? rawOrderId
    : "";
  const orderRef = /^[A-Za-z0-9_-]{4,80}$/.test(rawOrderRef) ? rawOrderRef : "";

  if (!orderId && !orderRef) {
    return { httpStatus: 400, body: "Missing or invalid mobile order identifier" };
  }

  let orderRow: any = null;
  let fetchErr: any = null;
  if (orderId) {
    const resById = await admin.from("mobile_data_orders").select("*").eq("id", orderId).maybeSingle();
    orderRow = resById.data;
    fetchErr = resById.error;
  }
  if (!orderRow && !fetchErr && orderRef) {
    const resByRef = await admin
      .from("mobile_data_orders")
      .select("*")
      .eq("reference", orderRef)
      .maybeSingle();
    orderRow = resByRef.data;
    fetchErr = resByRef.error;
  }

  if (fetchErr || !orderRow) {
    console.error("[PayFast ITN Mobile] Mobile order not found:", orderId || orderRef, fetchErr?.message);
    return { httpStatus: 404, body: "Mobile order not found" };
  }

  // Idempotency: ignore repeated PayFast ITNs if payment already verified / processed
  if (
    orderRow.payment_status === "paid" ||
    Boolean(orderRow.payment_verified_at) ||
    (orderRow.simcloud_request_id !== null && orderRow.simcloud_request_id !== undefined)
  ) {
    return { httpStatus: 200, body: "OK", order: mapAdminOrderRow(orderRow) };
  }

  const paymentStatus = cleanEnvValue(pfData.payment_status).toUpperCase();
  const pfPaymentId = cleanEnvValue(pfData.pf_payment_id) || null;
  const amountGross = Number(pfData.amount_gross || 0);
  const amountFee = Number(pfData.amount_fee || 0);
  const amountNet = Number(
    pfData.amount_net !== undefined && pfData.amount_net !== ""
      ? pfData.amount_net
      : amountGross - amountFee
  );
  const nowIso = (deps?.now ? deps.now() : new Date()).toISOString();

  if (paymentStatus !== "COMPLETE") {
    const mappedPayStatus = paymentStatus ? paymentStatus.toLowerCase() : "failed";
    const isTerminalNonComplete = mappedPayStatus === "cancelled" || mappedPayStatus === "failed";
    await admin
      .from("mobile_data_orders")
      .update({
        payment_status: mappedPayStatus,
        payfast_payment_id: pfPaymentId,
        status: isTerminalNonComplete ? "failed" : orderRow.status,
        raw_status: `payfast_${mappedPayStatus}`,
        failure_reason: `PayFast payment status: ${paymentStatus || "incomplete"}.`,
        ...(isTerminalNonComplete ? { completed_at: nowIso } : {})
      })
      .eq("id", orderRow.id);

    return { httpStatus: 200, body: "OK" };
  }

  // Strict server-side gross amount verification (tolerance R0.01)
  const expectedAmount = Number(orderRow.amount_zar);
  if (!Number.isFinite(amountGross) || Math.abs(expectedAmount - amountGross) > 0.01) {
    const mismatchMsg = `PayFast amount mismatch: expected R${expectedAmount.toFixed(2)}, received R${Number.isFinite(amountGross) ? amountGross.toFixed(2) : "0.00"}.`;
    console.error("[PayFast ITN Mobile]", mismatchMsg);
    await admin
      .from("mobile_data_orders")
      .update({
        payment_status: "amount_mismatch",
        payfast_payment_id: pfPaymentId,
        payfast_amount_gross: Number.isFinite(amountGross) ? amountGross : null,
        status: "failed",
        raw_status: "amount_mismatch",
        failure_reason: mismatchMsg,
        completed_at: nowIso
      })
      .eq("id", orderRow.id);

    return { httpStatus: 400, body: "Payment amount mismatch" };
  }

  // Atomic conditional lock so concurrent ITN retries cannot double-dispatch SIMcloud
  const { data: lockedRow, error: lockErr } = await admin
    .from("mobile_data_orders")
    .update({
      payment_status: "paid",
      payment_reference: pfPaymentId || orderRow.reference,
      payfast_payment_id: pfPaymentId,
      payfast_amount_gross: roundCents(amountGross),
      payfast_amount_fee: Number.isFinite(amountFee) ? roundCents(amountFee) : null,
      payfast_amount_net: Number.isFinite(amountNet) ? roundCents(amountNet) : null,
      payment_verified_at: nowIso,
      status: "processing",
      raw_status: "payment_verified"
    })
    .eq("id", orderRow.id)
    .neq("payment_status", "paid")
    .select("*")
    .maybeSingle();

  if (lockErr || !lockedRow) {
    // Another ITN instance already claimed this payment
    return { httpStatus: 200, body: "OK" };
  }

  const dispatchResult = await dispatchSimcloudOrder(lockedRow, admin, deps);
  return {
    httpStatus: 200,
    body: "OK",
    order: dispatchResult.order
  };
}

// ---------------------------------------------------------------------------
// Order Status Verification & SIMcloud Reconciliation
// ---------------------------------------------------------------------------

async function reconcileOrderAgainstSimcloud(
  orderRow: any,
  admin: SupabaseClient,
  deps?: MobileServiceDeps
): Promise<{
  status: number;
  success: boolean;
  code?: string;
  order: AdminMobileOrderRecord;
  error?: string;
}> {
  const cfg = getSimcloudConfig();
  const nowDate = deps?.now ? deps.now() : new Date();
  const nowIso = nowDate.toISOString();

  if (orderRow.payment_status !== "paid") {
    return {
      status: 200,
      success: true,
      order: mapAdminOrderRow(orderRow)
    };
  }

  if (cfg.baseUrlError || !cfg.token) {
    return {
      status: 503,
      success: false,
      code: "MOBILE_PROVIDER_NOT_CONFIGURED",
      order: mapAdminOrderRow(orderRow),
      error: cfg.baseUrlError || "SIMCLOUD_API_TOKEN is not configured yet."
    };
  }

  const serviceType: MobileProductType = orderRow.service_type === "airtime" ? "airtime" : "data";
  const endpointBase = serviceType === "airtime" ? `${cfg.baseUrl}/airtime.php` : `${cfg.baseUrl}/data.php`;
  const existingPayload =
    orderRow.provider_payload && typeof orderRow.provider_payload === "object"
      ? orderRow.provider_payload
      : {};

  // Case A: We have a SIMcloud request_id -> query GET data.php?request_id=... or airtime.php?request_id=...
  if (orderRow.simcloud_request_id) {
    const statusUrl = new URL(endpointBase);
    statusUrl.searchParams.set("request_id", String(orderRow.simcloud_request_id));

    try {
      const upstream = await fetchJsonWithTimeout(
        statusUrl.toString(),
        {
          method: "GET",
          headers: buildSimcloudHeaders(cfg.token)
        },
        15000,
        deps?.fetchFn
      );

      if (!upstream.ok || !upstream.data || upstream.data.status === "error") {
        return {
          status: 502,
          success: false,
          code: "PROVIDER_STATUS_CHECK_FAILED",
          order: mapAdminOrderRow(orderRow),
          error: upstream.data?.message || upstream.data?.error || "Unable to verify status with SIMcloud."
        };
      }

      const rawStatus = String(upstream.data.status || upstream.data.queue_status || "queued");
      const mappedStatus = mapProviderOrderStatus(rawStatus);
      const failureReason =
        mappedStatus === "failed"
          ? String(upstream.data.error || upstream.data.message || orderRow.failure_reason || "SIMcloud delivery failed.")
          : null;

      const { data: updatedRow } = await admin
        .from("mobile_data_orders")
        .update({
          status: mappedStatus,
          raw_status: rawStatus,
          fulfillment_uncertain: false,
          last_reconciled_at: nowIso,
          failure_reason: failureReason,
          completed_at:
            mappedStatus === "successful" || mappedStatus === "failed"
              ? orderRow.completed_at || nowIso
              : null,
          provider_payload: {
            ...existingPayload,
            _latestStatus: upstream.data
          }
        })
        .eq("id", orderRow.id)
        .select("*")
        .single();

      return {
        status: 200,
        success: true,
        order: mapAdminOrderRow(updatedRow || orderRow)
      };
    } catch (err: any) {
      console.error("[Creator X Mobile] SIMcloud request_id status check failed:", err?.message || err);
      return {
        status: 503,
        success: false,
        code: "MOBILE_PROVIDER_UNREACHABLE",
        order: mapAdminOrderRow(orderRow),
        error: "SIMcloud status lookup timed out."
      };
    }
  }

  // Case B: No simcloud_request_id yet (e.g., uncertain 500/503/timeout dispatch) -> reconcile via transactions.php
  // Respect SIMcloud's Africa/Johannesburg (UTC+2) date interpretation and 90-day maximum window
  const saOffsetMs = 2 * 60 * 60 * 1000;
  const createdMs = orderRow.created_at ? new Date(orderRow.created_at).getTime() : nowDate.getTime();
  const minWindowStart = nowDate.getTime() - 88 * 24 * 60 * 60 * 1000;
  const clampedStartMs = Math.max(createdMs - 24 * 60 * 60 * 1000, minWindowStart);
  const fromDate = new Date(clampedStartMs + saOffsetMs).toISOString().slice(0, 10);
  const toDate = new Date(nowDate.getTime() + 24 * 60 * 60 * 1000 + saOffsetMs).toISOString().slice(0, 10);

  try {
    let matchedTx: any = null;
    let cursor: string | null = null;
    for (let page = 0; page < 5; page++) {
      const txUrl = new URL(`${cfg.baseUrl}/transactions.php`);
      txUrl.searchParams.set("date_from", fromDate);
      txUrl.searchParams.set("date_to", toDate);
      txUrl.searchParams.set("type", serviceType);
      txUrl.searchParams.set("limit", "100");
      if (cursor) {
        txUrl.searchParams.set("cursor", cursor);
      }

      const txRes = await fetchJsonWithTimeout(
        txUrl.toString(),
        {
          method: "GET",
          headers: buildSimcloudHeaders(cfg.token)
        },
        15000,
        deps?.fetchFn
      );

      if (!txRes.ok || txRes.data?.status === "error") {
        return {
          status: 502,
          success: false,
          code: "SIMCLOUD_HISTORY_UNAVAILABLE",
          order: mapAdminOrderRow(orderRow),
          error: txRes.data?.message || "Unable to reconcile against SIMcloud transaction history."
        };
      }

      const txs = Array.isArray(txRes.data?.transactions) ? txRes.data.transactions : [];
      matchedTx = txs.find(
        (t: any) =>
          t &&
          (String(t.reference || "").trim() === String(orderRow.reference).trim() ||
            (orderRow.provider_transaction_ref &&
              String(t.request_id || t.id || "").trim() === String(orderRow.provider_transaction_ref).trim()))
      );
      if (matchedTx) break;

      const nextCursor = txRes.data?.pagination?.next_cursor;
      if (!nextCursor || typeof nextCursor !== "string") break;
      cursor = nextCursor;
    }

    if (matchedTx) {
      const foundRequestId = matchedTx.request_id ? Number(matchedTx.request_id) : null;
      const txStatusRaw = String(matchedTx.status || matchedTx.final_order_status || "processing");
      const mappedStatus = mapProviderOrderStatus(txStatusRaw);
      const failureReason =
        mappedStatus === "failed"
          ? String(matchedTx.error || matchedTx.message || "SIMcloud recorded failure during reconciliation.")
          : null;

      const { data: updatedRow } = await admin
        .from("mobile_data_orders")
        .update({
          simcloud_request_id: foundRequestId || orderRow.simcloud_request_id,
          provider_transaction_ref: foundRequestId ? String(foundRequestId) : orderRow.provider_transaction_ref,
          status: mappedStatus,
          raw_status: txStatusRaw,
          fulfillment_uncertain: false,
          last_reconciled_at: nowIso,
          failure_reason: failureReason,
          completed_at:
            mappedStatus === "successful" || mappedStatus === "failed" ? nowIso : null,
          provider_payload: {
            ...existingPayload,
            _reconciledTx: matchedTx,
            ...(mappedStatus === "failed"
              ? {
                  _refundEscalation: {
                    required: true,
                    status: "pending_admin_review",
                    reason: failureReason,
                    payfastPaymentId: orderRow.payfast_payment_id || null,
                    payfastAmountGross: orderRow.payfast_amount_gross ?? orderRow.amount_zar,
                    detectedAt: nowIso
                  }
                }
              : {})
          }
        })
        .eq("id", orderRow.id)
        .select("*")
        .single();

      return {
        status: 200,
        success: true,
        order: mapAdminOrderRow(updatedRow || orderRow)
      };
    }

    // Confirmed absent from SIMcloud transactions history -> clear uncertain flag safely
    const absentMsg =
      "Reconciled with SIMcloud transaction history: no supplier order was created for this payment. Safe for manual retry or refund.";
    const { data: reconciledAbsentRow } = await admin
      .from("mobile_data_orders")
      .update({
        fulfillment_uncertain: false,
        last_reconciled_at: nowIso,
        status: orderRow.status === "processing" || orderRow.status === "pending" ? "failed" : orderRow.status,
        raw_status: "reconciled_not_queued",
        failure_reason: absentMsg,
        provider_payload: {
          ...existingPayload,
          _refundEscalation: {
            required: true,
            status: "pending_admin_review",
            reason: absentMsg,
            payfastPaymentId: orderRow.payfast_payment_id || null,
            payfastAmountGross: orderRow.payfast_amount_gross ?? orderRow.amount_zar,
            detectedAt: nowIso
          }
        }
      })
      .eq("id", orderRow.id)
      .select("*")
      .single();

    return {
      status: 200,
      success: true,
      order: mapAdminOrderRow(reconciledAbsentRow || orderRow)
    };
  } catch (err: any) {
    console.error("[Creator X Mobile] SIMcloud transaction history reconcile error:", err?.message || err);
    return {
      status: 503,
      success: false,
      code: "MOBILE_PROVIDER_UNREACHABLE",
      order: mapAdminOrderRow(orderRow),
      error: "SIMcloud transaction history check timed out."
    };
  }
}

export async function verifyMobileOrderStatus(
  reference: string,
  auth: MusicAuthIdentity,
  deps?: MobileServiceDeps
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
      error: "Sign in to verify mobile order status."
    };
  }

  const cleanRef = String(reference || "").trim();
  const admin = getMobileSupabaseAdmin(deps);
  if (!admin) {
    return {
      status: 503,
      success: false,
      code: "DB_UNAVAILABLE",
      error: "Order storage is not configured on the server yet."
    };
  }

  const { data: orderRow, error } = await admin
    .from("mobile_data_orders")
    .select("*")
    .eq("reference", cleanRef)
    .eq("user_id", auth.uid)
    .maybeSingle();

  if (error || !orderRow) {
    return {
      status: error ? 500 : 404,
      success: false,
      code: error ? "ORDER_LOOKUP_FAILED" : "ORDER_NOT_FOUND",
      error: error ? "Unable to retrieve mobile order." : "Mobile order not found."
    };
  }

  if (orderRow.payment_status !== "paid") {
    return {
      status: 200,
      success: true,
      order: mapOrderRow(orderRow)
    };
  }

  const reconciled = await reconcileOrderAgainstSimcloud(orderRow, admin, deps);
  return {
    status: reconciled.status,
    success: reconciled.success,
    code: reconciled.code,
    order: mapOrderRow(reconciled.order),
    error: reconciled.error
  };
}

// ---------------------------------------------------------------------------
// Admin Ledger, Wallet Monitoring & Manual Reconciliation / Safe Retry
// ---------------------------------------------------------------------------

export async function getAdminMobileLedger(
  auth: MusicAuthIdentity,
  filters?: {
    status?: string | null;
    serviceType?: string | null;
    uncertainOnly?: boolean;
    search?: string | null;
  },
  deps?: MobileServiceDeps
): Promise<{
  status: number;
  success: boolean;
  code?: string;
  wallet?: SimcloudWalletBalance | null;
  walletError?: string | null;
  summary?: {
    totalOrders: number;
    successfulCount: number;
    processingCount: number;
    failedCount: number;
    uncertainCount: number;
    awaitingPaymentCount: number;
    refundEscalationCount: number;
    totalSellingRevenueZar: number;
    totalSupplierCostZar: number;
    totalGrossMarginZar: number;
    totalPayfastFeesZar: number;
    totalNetContributionZar: number;
  };
  alerts?: Array<{
    code: string;
    severity: "warning" | "critical";
    message: string;
    reference?: string;
  }>;
  orders?: AdminMobileOrderRecord[];
  error?: string;
}> {
  if (!auth.authenticated) {
    return {
      status: 401,
      success: false,
      code: "AUTH_REQUIRED",
      error: "Authentication required."
    };
  }
  if (!auth.isAdmin) {
    return {
      status: 403,
      success: false,
      code: "ADMIN_REQUIRED",
      error: "Administrator access required."
    };
  }

  const admin = getMobileSupabaseAdmin(deps);
  if (!admin) {
    return {
      status: 503,
      success: false,
      code: "DB_UNAVAILABLE",
      error: "Supabase service role storage is not configured."
    };
  }

  const cfg = getSimcloudConfig();
  const marginState = isPricingMarginConfigured(cfg);

  const [walletRes, ordersRes] = await Promise.all([
    getSimcloudWalletBalance(deps),
    admin
      .from("mobile_data_orders")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200)
  ]);

  if (ordersRes.error) {
    return {
      status: 500,
      success: false,
      code: "ADMIN_ORDERS_QUERY_FAILED",
      error: "Unable to query Creator X Mobile ledger."
    };
  }

  const allOrders = Array.isArray(ordersRes.data) ? ordersRes.data.map(mapAdminOrderRow) : [];

  let successfulCount = 0;
  let processingCount = 0;
  let failedCount = 0;
  let uncertainCount = 0;
  let awaitingPaymentCount = 0;
  let refundEscalationCount = 0;
  let totalSellingRevenueZar = 0;
  let totalSupplierCostZar = 0;
  let totalGrossMarginZar = 0;
  let totalPayfastFeesZar = 0;

  const alerts: Array<{
    code: string;
    severity: "warning" | "critical";
    message: string;
    reference?: string;
  }> = [];

  if (!marginState.dataMarginConfigured || !marginState.airtimeMarginConfigured) {
    alerts.push({
      code: "ZERO_MARGIN_CONFIGURED",
      severity: "critical",
      message:
        "Retail pricing margins default to 0. Configure MOBILE_DATA_MARGIN_PERCENT/MARKUP and MOBILE_AIRTIME_MARGIN_PERCENT/MARKUP above PayFast fees to prevent losses."
    });
  }

  for (const o of allOrders) {
    if (o.status === "successful") successfulCount++;
    else if (o.status === "processing") processingCount++;
    else if (o.status === "failed") failedCount++;
    if (o.fulfillmentUncertain) {
      uncertainCount++;
      alerts.push({
        code: "UNCERTAIN_FULFILLMENT",
        severity: "warning",
        reference: o.reference,
        message: `Order ${o.reference} (${o.recipientLocal}) requires SIMcloud reconciliation.`
      });
    }
    if (o.paymentStatus === "awaiting_payment" || o.paymentStatus === "pending") awaitingPaymentCount++;
    if (o.paymentStatus === "paid" && o.status === "failed") {
      refundEscalationCount++;
      alerts.push({
        code: "REFUND_OR_RETRY_REQUIRED",
        severity: "critical",
        reference: o.reference,
        message: `Paid order ${o.reference} (R${o.amountZar.toFixed(2)}) failed SIMcloud fulfillment and requires admin review/refund.`
      });
    }

    if (o.paymentStatus === "paid" && o.status !== "failed") {
      totalSellingRevenueZar += o.amountZar;
      if (o.supplierCostZar !== null) {
        totalSupplierCostZar += o.supplierCostZar;
      }
      totalGrossMarginZar += o.grossMarginZar;
      const actualOrEstFee =
        o.payfastAmountFee !== null
          ? o.payfastAmountFee
          : calculateMobileFinancialBreakdown(o.supplierCostZar ?? o.amountZar, o.amountZar)
              .estimatedPayfastFeeZar;
      totalPayfastFeesZar += actualOrEstFee;
    }
  }

  let filtered = allOrders;
  const statusFilter = filters?.status ? String(filters.status).trim().toLowerCase() : "";
  if (statusFilter && statusFilter !== "all") {
    filtered = filtered.filter((o) => o.status === statusFilter);
  }
  const typeFilter = filters?.serviceType ? String(filters.serviceType).trim().toLowerCase() : "";
  if (typeFilter === "data" || typeFilter === "airtime") {
    filtered = filtered.filter((o) => o.serviceType === typeFilter);
  }
  if (filters?.uncertainOnly) {
    filtered = filtered.filter((o) => o.fulfillmentUncertain);
  }
  const search = filters?.search ? String(filters.search).trim().toLowerCase() : "";
  if (search) {
    filtered = filtered.filter(
      (o) =>
        o.reference.toLowerCase().includes(search) ||
        o.recipientLocal.toLowerCase().includes(search) ||
        o.recipientMsisdn.toLowerCase().includes(search) ||
        String(o.simcloudRequestId || "").includes(search) ||
        String(o.payfastPaymentId || "").toLowerCase().includes(search)
    );
  }

  const totalNetContributionZar = roundCents(
    totalSellingRevenueZar - totalSupplierCostZar - totalPayfastFeesZar
  );

  return {
    status: 200,
    success: true,
    wallet: walletRes.success ? walletRes.wallet || null : null,
    walletError: walletRes.success ? null : walletRes.error || "Wallet balance unavailable.",
    summary: {
      totalOrders: allOrders.length,
      successfulCount,
      processingCount,
      failedCount,
      uncertainCount,
      awaitingPaymentCount,
      refundEscalationCount,
      totalSellingRevenueZar: roundCents(totalSellingRevenueZar),
      totalSupplierCostZar: roundCents(totalSupplierCostZar),
      totalGrossMarginZar: roundCents(totalGrossMarginZar),
      totalPayfastFeesZar: roundCents(totalPayfastFeesZar),
      totalNetContributionZar
    },
    alerts,
    orders: filtered
  };
}

export async function adminReconcileMobileOrder(
  reference: string,
  options: { retryFulfillment?: boolean },
  auth: MusicAuthIdentity,
  deps?: MobileServiceDeps
): Promise<{
  status: number;
  success: boolean;
  code?: string;
  order?: AdminMobileOrderRecord;
  error?: string;
}> {
  if (!auth.authenticated) {
    return { status: 401, success: false, code: "AUTH_REQUIRED", error: "Authentication required." };
  }
  if (!auth.isAdmin) {
    return { status: 403, success: false, code: "ADMIN_REQUIRED", error: "Administrator access required." };
  }

  const admin = getMobileSupabaseAdmin(deps);
  if (!admin) {
    return { status: 503, success: false, code: "DB_UNAVAILABLE", error: "Database unavailable." };
  }

  const cleanRef = String(reference || "").trim();
  const { data: orderRow, error } = await admin
    .from("mobile_data_orders")
    .select("*")
    .eq("reference", cleanRef)
    .maybeSingle();

  if (error || !orderRow) {
    return {
      status: error ? 500 : 404,
      success: false,
      code: error ? "ORDER_LOOKUP_FAILED" : "ORDER_NOT_FOUND",
      error: error ? "Unable to look up order." : "Order not found."
    };
  }

  if (orderRow.payment_status !== "paid") {
    return {
      status: 400,
      success: false,
      code: "PAYMENT_NOT_VERIFIED",
      order: mapAdminOrderRow(orderRow),
      error: "Cannot dispatch or reconcile with SIMcloud because PayFast payment has not completed."
    };
  }

  // Always reconcile first — never blindly retry a potentially queued order!
  const reconciled = await reconcileOrderAgainstSimcloud(orderRow, admin, deps);
  if (!reconciled.success) {
    return reconciled;
  }

  const afterReconcile = reconciled.order;
  if (
    options?.retryFulfillment &&
    !afterReconcile.simcloudRequestId &&
    !afterReconcile.fulfillmentUncertain &&
    afterReconcile.status === "failed"
  ) {
    const { data: freshRow } = await admin
      .from("mobile_data_orders")
      .select("*")
      .eq("id", afterReconcile.id)
      .single();

    const freshPayload =
      freshRow?.provider_payload && typeof freshRow.provider_payload === "object"
        ? freshRow.provider_payload
        : {};
    const alreadyRefunded = Boolean(freshPayload?._refundEscalation?.refundIssued);

    if (freshRow && !alreadyRefunded) {
      const retryRes = await dispatchSimcloudOrder(freshRow, admin, deps);
      return {
        status: retryRes.dispatched ? 200 : retryRes.uncertain ? 503 : 422,
        success: retryRes.dispatched,
        order: retryRes.order,
        error: retryRes.error
      };
    }
  }

  return {
    status: 200,
    success: true,
    order: afterReconcile
  };
}

// ---------------------------------------------------------------------------
// Scheduled Automatic Order Reconciliation (Vercel Cron + CRON_SECRET)
// ---------------------------------------------------------------------------

export function verifyCronSecretAuthorization(req: {
  headers?: Record<string, any>;
}): { configured: boolean; authorized: boolean } {
  const secret = cleanEnvValue(process.env.CRON_SECRET);
  if (!secret || isPlaceholderValue(secret)) {
    return { configured: false, authorized: false };
  }

  const authHeader =
    typeof req?.headers?.authorization === "string" ? req.headers.authorization.trim() : "";
  const bearer = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : "";
  const headerSecret =
    typeof req?.headers?.["x-cron-secret"] === "string"
      ? req.headers["x-cron-secret"].trim()
      : "";
  const candidate = bearer || headerSecret;

  if (!candidate) {
    return { configured: true, authorized: false };
  }

  const bufA = Buffer.from(candidate, "utf8");
  const bufB = Buffer.from(secret, "utf8");
  if (bufA.length !== bufB.length) {
    return { configured: true, authorized: false };
  }

  return {
    configured: true,
    authorized: crypto.timingSafeEqual(bufA, bufB)
  };
}

export async function runMobileOrdersCronReconciliation(
  options?: { allowSafeRetry?: boolean; limit?: number },
  deps?: MobileServiceDeps
): Promise<{
  status: number;
  success: boolean;
  code?: string;
  checkedCount: number;
  updatedToSuccessful: number;
  updatedToFailed: number;
  stillProcessing: number;
  safeRetriedCount: number;
  alerts: Array<{
    code: string;
    severity: "warning" | "critical";
    reference: string;
    message: string;
  }>;
  error?: string;
}> {
  const admin = getMobileSupabaseAdmin(deps);
  if (!admin) {
    return {
      status: 503,
      success: false,
      code: "DB_UNAVAILABLE",
      checkedCount: 0,
      updatedToSuccessful: 0,
      updatedToFailed: 0,
      stillProcessing: 0,
      safeRetriedCount: 0,
      alerts: [],
      error: "Database storage is not configured on the server."
    };
  }

  const cfg = getSimcloudConfig();
  if (!cfg.token || cfg.baseUrlError) {
    return {
      status: 503,
      success: false,
      code: "MOBILE_PROVIDER_NOT_CONFIGURED",
      checkedCount: 0,
      updatedToSuccessful: 0,
      updatedToFailed: 0,
      stillProcessing: 0,
      safeRetriedCount: 0,
      alerts: [],
      error: cfg.baseUrlError || "SIMCLOUD_API_TOKEN is not configured on the server."
    };
  }

  const maxLimit = Math.min(50, Math.max(1, Number(options?.limit || 25)));
  const nowDate = deps?.now ? deps.now() : new Date();
  const nowMs = nowDate.getTime();
  const nowIso = nowDate.toISOString();
  const minCooldownMs = 30 * 1000;

  // Only inspect paid orders that are still processing/pending or flagged uncertain
  const { data: rows, error: queryErr } = await admin
    .from("mobile_data_orders")
    .select("*")
    .eq("payment_status", "paid")
    .or("status.in.(processing,pending),fulfillment_uncertain.eq.true")
    .order("created_at", { ascending: true })
    .limit(maxLimit);

  if (queryErr) {
    return {
      status: 500,
      success: false,
      code: "RECONCILE_QUERY_FAILED",
      checkedCount: 0,
      updatedToSuccessful: 0,
      updatedToFailed: 0,
      stillProcessing: 0,
      safeRetriedCount: 0,
      alerts: [],
      error: "Failed to query paid orders pending reconciliation."
    };
  }

  const candidates = Array.isArray(rows) ? rows : [];
  let checkedCount = 0;
  let updatedToSuccessful = 0;
  let updatedToFailed = 0;
  let stillProcessing = 0;
  let safeRetriedCount = 0;
  const alerts: Array<{
    code: string;
    severity: "warning" | "critical";
    reference: string;
    message: string;
  }> = [];

  for (const row of candidates) {
    const lastRecMs = row.last_reconciled_at ? new Date(row.last_reconciled_at).getTime() : 0;
    if (lastRecMs && nowMs - lastRecMs < minCooldownMs) {
      continue;
    }

    checkedCount++;
    const reconciled = await reconcileOrderAgainstSimcloud(row, admin, deps);
    if (!reconciled.success) {
      stillProcessing++;
      alerts.push({
        code: "RECONCILE_UPSTREAM_ERROR",
        severity: "warning",
        reference: String(row.reference),
        message: reconciled.error || `Unable to reconcile ${row.reference} with SIMcloud.`
      });
      continue;
    }

    let finalOrder = reconciled.order;

    // Safe Retry Gate: ONLY if explicitly confirmed absent from SIMcloud transactions.php,
    // never retried before, no simcloud_request_id exists, not refunded, outside 5-min duplicate window,
    // and sufficient wallet balance.
    if (
      options?.allowSafeRetry !== false &&
      finalOrder.status === "failed" &&
      finalOrder.rawStatus === "reconciled_not_queued" &&
      !finalOrder.simcloudRequestId &&
      !finalOrder.fulfillmentUncertain
    ) {
      const { data: freshRow } = await admin
        .from("mobile_data_orders")
        .select("*")
        .eq("id", finalOrder.id)
        .single();

      const freshPayload =
        freshRow?.provider_payload && typeof freshRow.provider_payload === "object"
          ? freshRow.provider_payload
          : {};
      const alreadyRetried = Boolean(freshPayload?._creatorxMeta?.safeRetryAttempted);
      const alreadyRefunded = Boolean(freshPayload?._refundEscalation?.refundIssued);
      const costZar = Number(freshRow?.supplier_cost_zar ?? freshRow?.amount_zar ?? 0);
      const createdMs = freshRow?.created_at ? new Date(freshRow.created_at).getTime() : 0;
      const outsideDuplicateWindow = createdMs > 0 && nowMs - createdMs > DUPLICATE_WINDOW_MS;

      if (freshRow && !alreadyRetried && !alreadyRefunded && outsideDuplicateWindow) {
        const walletRes = await getSimcloudWalletBalance(deps);
        if (walletRes.success && walletRes.wallet && walletRes.wallet.balanceZar >= costZar) {
          // Persist retry marker BEFORE dispatching to guarantee at-most-once safe retry
          await admin
            .from("mobile_data_orders")
            .update({
              provider_payload: {
                ...freshPayload,
                _creatorxMeta: {
                  ...(freshPayload._creatorxMeta || {}),
                  safeRetryAttempted: true,
                  safeRetryAttemptedAt: nowIso
                }
              }
            })
            .eq("id", freshRow.id);

          const retryRes = await dispatchSimcloudOrder(freshRow, admin, deps);
          safeRetriedCount++;
          finalOrder = retryRes.order;
        }
      }
    }

    if (finalOrder.status === "successful") {
      updatedToSuccessful++;
    } else if (finalOrder.status === "failed") {
      updatedToFailed++;
      alerts.push({
        code: "REFUND_ESCALATION_REQUIRED",
        severity: "critical",
        reference: finalOrder.reference,
        message: `Paid order ${finalOrder.reference} (${finalOrder.recipientLocal}, R${finalOrder.amountZar.toFixed(2)}) failed supplier fulfillment and requires administrator refund/review.`
      });
    } else {
      stillProcessing++;
      const ageMinutes = finalOrder.createdAt
        ? (nowMs - new Date(finalOrder.createdAt).getTime()) / 60000
        : 0;
      if (ageMinutes >= 15 || finalOrder.fulfillmentUncertain) {
        alerts.push({
          code: "STALE_PROCESSING_ORDER",
          severity: "warning",
          reference: finalOrder.reference,
          message: `Paid order ${finalOrder.reference} has remained in ${finalOrder.status} for ${Math.round(ageMinutes)}m.`
        });
      }
    }
  }

  if (alerts.length > 0) {
    console.warn(
      `[Creator X Mobile Cron] Reconciliation completed with ${alerts.length} admin alert(s).`
    );
  }

  return {
    status: 200,
    success: true,
    checkedCount,
    updatedToSuccessful,
    updatedToFailed,
    stillProcessing,
    safeRetriedCount,
    alerts
  };
}

// ---------------------------------------------------------------------------
// Optional Generic Webhook Verification & Processing (Preserved)
// ---------------------------------------------------------------------------

export function verifyMobileWebhookSignature(rawBody: Buffer, signatureHeader?: string): boolean {
  const cfg = getSimcloudConfig();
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

export async function processMobileWebhookEvent(
  params: {
    rawBody: Buffer;
    signatureHeader?: string;
    eventIdHeader?: string;
  },
  deps?: MobileServiceDeps
): Promise<{
  status: number;
  success: boolean;
  code?: string;
  duplicate?: boolean;
  error?: string;
}> {
  const cfg = getSimcloudConfig();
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
  const orderReference =
    String(payload.reference || payload.orderReference || payload.order_reference || "").trim() || null;

  const admin = getMobileSupabaseAdmin(deps);
  if (!admin) {
    return {
      status: 503,
      success: false,
      code: "DB_UNAVAILABLE",
      error: "Database not configured for webhook persistence."
    };
  }

  const { error: insertEventErr } = await admin.from("mobile_webhook_events").insert({
    event_id: eventId,
    provider: "simcloud",
    event_type: eventType,
    order_reference: orderReference,
    payload
  });

  if (insertEventErr) {
    if (insertEventErr.code === "23505") {
      return { status: 200, success: true, duplicate: true };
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
    payload.request_id || payload.transactionRef || payload.transaction_ref || payload.providerTransactionRef || ""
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
          ? String(payload.message || payload.error || "Delivery failed by SIMcloud.")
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

  return { status: 200, success: true };
}
