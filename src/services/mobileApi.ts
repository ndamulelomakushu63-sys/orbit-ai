import { isSupabaseConfigured, supabase } from './supabase';

export type MobileNetwork = 'VODACOM' | 'MTN' | 'CELL_C' | 'TELKOM';

export type MobileOrderStatus = 'pending' | 'processing' | 'successful' | 'failed';
export type MobileOfferCategory = 'daily' | 'weekly' | 'monthly' | 'social' | 'airtime';
export type MobileProductType = 'data' | 'airtime';
export type RecipientType = 'myself' | 'someone_else';

export interface MobileNetworkOption {
  id: MobileNetwork;
  name: string;
}

export const MOBILE_NETWORK_OPTIONS: MobileNetworkOption[] = [
  { id: 'VODACOM', name: 'Vodacom' },
  { id: 'MTN', name: 'MTN' },
  { id: 'CELL_C', name: 'Cell C' },
  { id: 'TELKOM', name: 'Telkom' }
];

export const MOBILE_OFFER_CATEGORIES: Array<{ id: MobileOfferCategory; label: string }> = [
  { id: 'daily', label: 'Daily data bundles' },
  { id: 'weekly', label: 'Weekly data bundles' },
  { id: 'monthly', label: 'Monthly data bundles' },
  { id: 'social', label: 'Social bundles' },
  { id: 'airtime', label: 'Airtime' }
];

export interface MobileDataBundle {
  bundleCode: string;
  network: MobileNetwork;
  name: string;
  dataAllowance: string;
  additionalData?: string;
  validity: string;
  priceZar: number;
  currency: 'ZAR';
  category: MobileOfferCategory;
  productType: MobileProductType;
  isDealOfTheDay: boolean;
  originalPriceZar?: number;
  dealLabel?: string;
  description?: string;
}

export interface MobileCatalogueResponse {
  bundles: MobileDataBundle[];
  dealsOfTheDay: MobileDataBundle[];
  supportedCategories: MobileOfferCategory[];
  dataAvailable?: boolean;
  airtimeAvailable?: boolean;
  dataError?: string;
  airtimeConfig?: {
    minAmountZar: number;
    maxAmountZar: number;
    marginPercent: number;
    markupZar: number;
  };
}

export interface MobileDataOrder {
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
  recipientType?: RecipientType;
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

export interface AdminMobileOrder extends MobileDataOrder {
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

export interface AdminMobileLedgerResponse {
  wallet: SimcloudWalletBalance | null;
  walletError: string | null;
  summary: {
    totalOrders: number;
    successfulCount: number;
    processingCount: number;
    failedCount: number;
    uncertainCount: number;
    awaitingPaymentCount: number;
    refundEscalationCount?: number;
    totalSellingRevenueZar: number;
    totalSupplierCostZar: number;
    totalGrossMarginZar: number;
    totalPayfastFeesZar?: number;
    totalNetContributionZar?: number;
  };
  alerts?: Array<{
    code: string;
    severity: 'warning' | 'critical';
    message: string;
    reference?: string;
  }>;
  orders: AdminMobileOrder[];
}

export interface MobileCheckoutResponse {
  order: MobileDataOrder;
  payfastEndpoint?: string;
  payfast?: Record<string, string>;
}

export interface MobileServiceStatus {
  provider: string;
  providerConfigured: boolean;
  simcloudConfigured: boolean;
  payfastConfigured: boolean;
  payfastSandbox?: boolean;
  pricingMarginConfigured?: boolean;
  dataMarginConfigured?: boolean;
  airtimeMarginConfigured?: boolean;
  catalogueEndpointConfigured: boolean;
  purchaseEndpointConfigured: boolean;
  statusEndpointConfigured: boolean;
  webhookConfigured: boolean;
  cronConfigured?: boolean;
  supabaseConfigured: boolean;
  paymentReady: boolean;
  supportedNetworks: MobileNetworkOption[];
}

export interface SaPhoneValidation {
  valid: boolean;
  local?: string;
  e164?: string;
  formattedLocal?: string;
  error?: string;
}

export class MobileApiError extends Error {
  status: number;
  code: string;
  order?: MobileDataOrder;

  constructor(message: string, status: number, code: string, order?: MobileDataOrder) {
    super(message);
    this.name = 'MobileApiError';
    this.status = status;
    this.code = code;
    this.order = order;
  }
}

function authHeaders(token?: string | null): Record<string, string> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
}

export async function resolveLiveMobileAuthToken(
  explicitToken?: string | null,
  forceRefresh = false
): Promise<string | null> {
  if (isSupabaseConfigured) {
    try {
      if (forceRefresh) {
        const { data: refreshed } = await supabase.auth.refreshSession();
        if (refreshed?.session?.access_token) {
          return refreshed.session.access_token;
        }
      }
      const { data } = await supabase.auth.getSession();
      const session = data?.session;
      if (session?.access_token) {
        const isExpiringSoon =
          typeof session.expires_at === 'number' && session.expires_at * 1000 <= Date.now() + 45_000;
        if (isExpiringSoon && !forceRefresh) {
          const { data: refreshed } = await supabase.auth.refreshSession().catch(() => ({
            data: { session: null }
          }));
          if (refreshed?.session?.access_token) {
            return refreshed.session.access_token;
          }
        }
        return session.access_token;
      }
    } catch {
      // Fallback to explicit session token below if Supabase browser storage is unavailable
    }
  }
  return explicitToken || null;
}

async function fetchMobileWithAuth(
  url: string,
  init: Omit<RequestInit, 'headers'> & { headers?: Record<string, string> },
  explicitToken?: string | null
): Promise<{ res: Response; data: any }> {
  const token = await resolveLiveMobileAuthToken(explicitToken, false);
  let res = await fetch(url, {
    ...init,
    credentials: 'same-origin',
    cache: 'no-store',
    headers: {
      ...authHeaders(token),
      ...(init.headers || {})
    }
  });

  if (res.status === 401 && isSupabaseConfigured) {
    const refreshedToken = await resolveLiveMobileAuthToken(explicitToken, true);
    if (refreshedToken && refreshedToken !== token) {
      res = await fetch(url, {
        ...init,
        credentials: 'same-origin',
        cache: 'no-store',
        headers: {
          ...authHeaders(refreshedToken),
          ...(init.headers || {})
        }
      });
    }
  }

  const data = await res.json().catch(() => ({}));
  return { res, data };
}

export function formatMobileNetworkLabel(network?: string): string {
  switch ((network || '').toUpperCase()) {
    case 'VODACOM':
      return 'Vodacom';
    case 'MTN':
      return 'MTN';
    case 'CELL_C':
      return 'Cell C';
    case 'TELKOM':
      return 'Telkom';
    default:
      return network || 'Mobile';
  }
}

export function formatOfferCategoryLabel(category?: string): string {
  switch ((category || '').toLowerCase()) {
    case 'daily':
      return 'Daily data bundles';
    case 'weekly':
      return 'Weekly data bundles';
    case 'monthly':
      return 'Monthly data bundles';
    case 'social':
      return 'Social bundles';
    case 'airtime':
      return 'Airtime';
    default:
      return 'Data bundles';
  }
}

export function formatMobileOrderStatusLabel(status?: string): 'Pending' | 'Processing' | 'Successful' | 'Failed' {
  switch ((status || '').toLowerCase()) {
    case 'successful':
      return 'Successful';
    case 'processing':
      return 'Processing';
    case 'failed':
      return 'Failed';
    default:
      return 'Pending';
  }
}

export function formatZarCurrency(amount?: number | null): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return '—';
  return `R ${amount.toLocaleString('en-ZA', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

export function formatTelecomPriceZar(amount?: number | null): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return '—';
  const rounded = Math.round(amount * 100) / 100;
  if (Math.abs(rounded % 1) < 0.001) {
    return `R${Math.round(rounded).toLocaleString('en-ZA')}`;
  }
  return `R${rounded.toFixed(2)}`;
}

/**
 * Client-side South African mobile number validator (mirrors server validation).
 * Supports 06x, 07x, 08x (excluding 080/086/087/088/089) in local or +27/27 formats.
 */
export function validateSouthAfricanMobileInput(input: string): SaPhoneValidation {
  const raw = String(input || '').trim();
  if (!raw) {
    return { valid: false, error: 'Enter a South African cellphone number.' };
  }

  if (/[^0-9+\s\-().]/.test(raw)) {
    return {
      valid: false,
      error: 'Use digits only (e.g. 082 123 4567 or +27 82 123 4567).'
    };
  }

  let digits = raw.replace(/[\s\-().]/g, '');
  if (digits.startsWith('+')) {
    if (!digits.startsWith('+27')) {
      return {
        valid: false,
        error: 'Only South African cellphone numbers (+27 or 06/07/08) are supported.'
      };
    }
    digits = digits.slice(1);
  }

  let local = '';
  if (digits.startsWith('27')) {
    if (digits.length !== 11) {
      return {
        valid: false,
        error: 'Numbers starting with +27 require 9 digits after +27.'
      };
    }
    local = `0${digits.slice(2)}`;
  } else if (digits.startsWith('0')) {
    if (digits.length !== 10) {
      return {
        valid: false,
        error: 'South African cellphone numbers must be 10 digits (e.g. 082 123 4567).'
      };
    }
    local = digits;
  } else {
    return {
      valid: false,
      error: 'Start with 06, 07, 08, or +27.'
    };
  }

  if (!/^0[678]\d{8}$/.test(local)) {
    return {
      valid: false,
      error: 'Enter a valid South African mobile prefix (06x, 07x, or 08x).'
    };
  }

  if (/^080|^086|^087|^088|^089/.test(local)) {
    return {
      valid: false,
      error: 'Special service numbers (080/086/087/088/089) cannot receive data or airtime.'
    };
  }

  return {
    valid: true,
    local,
    e164: `+27${local.slice(1)}`,
    formattedLocal: `${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}`
  };
}

export async function fetchMobileServiceStatus(): Promise<MobileServiceStatus> {
  const res = await fetch('/api/mobile/status', {
    method: 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { Accept: 'application/json' }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new MobileApiError(
      data?.error || 'Unable to verify Creator X Mobile availability.',
      res.status,
      data?.code || `HTTP_${res.status}`
    );
  }
  return {
    provider: String(data.provider || 'simcloud'),
    providerConfigured: Boolean(data.providerConfigured),
    simcloudConfigured: Boolean(data.simcloudConfigured ?? data.providerConfigured),
    payfastConfigured: Boolean(data.payfastConfigured),
    payfastSandbox: Boolean(data.payfastSandbox),
    pricingMarginConfigured: data.pricingMarginConfigured !== undefined ? Boolean(data.pricingMarginConfigured) : undefined,
    dataMarginConfigured: data.dataMarginConfigured !== undefined ? Boolean(data.dataMarginConfigured) : undefined,
    airtimeMarginConfigured: data.airtimeMarginConfigured !== undefined ? Boolean(data.airtimeMarginConfigured) : undefined,
    catalogueEndpointConfigured: Boolean(data.catalogueEndpointConfigured),
    purchaseEndpointConfigured: Boolean(data.purchaseEndpointConfigured),
    statusEndpointConfigured: Boolean(data.statusEndpointConfigured),
    webhookConfigured: Boolean(data.webhookConfigured),
    cronConfigured: data.cronConfigured !== undefined ? Boolean(data.cronConfigured) : undefined,
    supabaseConfigured: Boolean(data.supabaseConfigured),
    paymentReady: Boolean(data.paymentReady),
    supportedNetworks: Array.isArray(data.supportedNetworks)
      ? data.supportedNetworks
      : MOBILE_NETWORK_OPTIONS
  };
}

export async function fetchMobileDataBundles(network: MobileNetwork): Promise<MobileCatalogueResponse> {
  const qs = new URLSearchParams({ network });
  const res = await fetch(`/api/mobile/bundles?${qs.toString()}`, {
    method: 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { Accept: 'application/json' }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new MobileApiError(
      data?.error || 'Live mobile data and airtime offers are not available right now.',
      res.status,
      data?.code || `HTTP_${res.status}`
    );
  }
  const bundles: MobileDataBundle[] = Array.isArray(data.bundles) ? data.bundles : [];
  const dealsOfTheDay: MobileDataBundle[] = Array.isArray(data.dealsOfTheDay)
    ? data.dealsOfTheDay
    : bundles.filter((b) => b.isDealOfTheDay);
  const supportedCategories = Array.isArray(data.supportedCategories)
    ? data.supportedCategories
    : (['daily', 'weekly', 'monthly', 'social', 'airtime'] as MobileOfferCategory[]).filter((cat) =>
        bundles.some((b) => b.category === cat)
      );
  return {
    bundles,
    dealsOfTheDay,
    supportedCategories,
    dataAvailable: data.dataAvailable !== undefined ? Boolean(data.dataAvailable) : undefined,
    airtimeAvailable: data.airtimeAvailable !== undefined ? Boolean(data.airtimeAvailable) : undefined,
    dataError: typeof data.dataError === 'string' ? data.dataError : undefined,
    airtimeConfig: data.airtimeConfig
  };
}

export async function initiateMobileDataPurchase(
  payload: {
    network: MobileNetwork;
    bundleCode: string;
    serviceType?: MobileProductType;
    airtimeAmountZar?: number;
    recipientNumber: string;
    recipientType?: RecipientType;
  },
  authToken?: string | null
): Promise<MobileCheckoutResponse> {
  const { res, data } = await fetchMobileWithAuth(
    '/api/mobile/checkout',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    },
    authToken
  );
  if (!res.ok || !data?.success || !data?.order) {
    throw new MobileApiError(
      data?.error || 'Unable to start mobile purchase checkout.',
      res.status,
      data?.code || `HTTP_${res.status}`,
      data?.order
    );
  }
  return {
    order: data.order,
    payfastEndpoint: data.payfastEndpoint,
    payfast: data.payfast
  };
}

export function submitPayfastMobileCheckout(
  payfastEndpoint: string,
  payfastFields: Record<string, string>
): void {
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = payfastEndpoint;
  Object.keys(payfastFields).forEach((key) => {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = key;
    input.value = String(payfastFields[key]);
    form.appendChild(input);
  });
  document.body.appendChild(form);
  form.submit();
}

export async function fetchMyMobileOrders(
  authToken?: string | null,
  statusFilter?: string
): Promise<MobileDataOrder[]> {
  const qs = new URLSearchParams();
  if (statusFilter && statusFilter !== 'all') {
    qs.set('status', statusFilter);
  }
  const query = qs.toString();
  const { res, data } = await fetchMobileWithAuth(
    `/api/mobile/orders${query ? `?${query}` : ''}`,
    { method: 'GET' },
    authToken
  );
  if (!res.ok || !data?.success) {
    throw new MobileApiError(
      data?.error || 'Unable to load purchase history.',
      res.status,
      data?.code || `HTTP_${res.status}`
    );
  }
  return Array.isArray(data.orders) ? data.orders : [];
}

export async function fetchMobileOrderDetail(
  reference: string,
  authToken?: string | null
): Promise<MobileDataOrder> {
  const { res, data } = await fetchMobileWithAuth(
    `/api/mobile/orders/${encodeURIComponent(reference)}`,
    { method: 'GET' },
    authToken
  );
  if (!res.ok || !data?.success || !data?.order) {
    throw new MobileApiError(
      data?.error || 'Unable to load transaction details.',
      res.status,
      data?.code || `HTTP_${res.status}`
    );
  }
  return data.order;
}

export async function verifyMobileOrder(
  reference: string,
  authToken?: string | null
): Promise<MobileDataOrder> {
  const { res, data } = await fetchMobileWithAuth(
    `/api/mobile/orders/${encodeURIComponent(reference)}/verify`,
    { method: 'POST' },
    authToken
  );
  if (!res.ok || !data?.success || !data?.order) {
    throw new MobileApiError(
      data?.error || 'Unable to verify order status.',
      res.status,
      data?.code || `HTTP_${res.status}`,
      data?.order
    );
  }
  return data.order;
}

export async function fetchAdminMobileLedger(
  authToken?: string | null,
  filters?: {
    status?: string;
    serviceType?: string;
    uncertainOnly?: boolean;
    search?: string;
  }
): Promise<AdminMobileLedgerResponse> {
  const qs = new URLSearchParams();
  if (filters?.status && filters.status !== 'all') qs.set('status', filters.status);
  if (filters?.serviceType && filters.serviceType !== 'all') qs.set('serviceType', filters.serviceType);
  if (filters?.uncertainOnly) qs.set('uncertainOnly', 'true');
  if (filters?.search?.trim()) qs.set('search', filters.search.trim());
  const query = qs.toString();

  const { res, data } = await fetchMobileWithAuth(
    `/api/mobile/admin/orders${query ? `?${query}` : ''}`,
    { method: 'GET' },
    authToken
  );
  if (!res.ok || !data?.success) {
    throw new MobileApiError(
      data?.error || 'Unable to load admin mobile ledger.',
      res.status,
      data?.code || `HTTP_${res.status}`
    );
  }
  return {
    wallet: data.wallet || null,
    walletError: data.walletError || null,
    summary: data.summary,
    alerts: Array.isArray(data.alerts) ? data.alerts : [],
    orders: Array.isArray(data.orders) ? data.orders : []
  };
}

export async function reconcileAdminMobileOrder(
  reference: string,
  options: { retryFulfillment?: boolean },
  authToken?: string | null
): Promise<AdminMobileOrder> {
  const { res, data } = await fetchMobileWithAuth(
    `/api/mobile/admin/orders/${encodeURIComponent(reference)}/reconcile`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ retryFulfillment: Boolean(options?.retryFulfillment) })
    },
    authToken
  );
  if (!res.ok || !data?.success || !data?.order) {
    throw new MobileApiError(
      data?.error || 'Unable to reconcile order with SIMcloud.',
      res.status,
      data?.code || `HTTP_${res.status}`,
      data?.order
    );
  }
  return data.order;
}
