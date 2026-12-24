export const SUPPORTED_CAMPAIGN_PLATFORMS = [
  { id: 'TIKTOK', label: 'TikTok' },
  { id: 'INSTAGRAM_REELS', label: 'Instagram Reels' },
  { id: 'YOUTUBE_SHORTS', label: 'YouTube Shorts' },
  { id: 'X_TWITTER', label: 'X (Twitter)' },
  { id: 'WHATSAPP_STATUS', label: 'WhatsApp Status' },
  { id: 'FACEBOOK_REELS', label: 'Facebook Reels' },
  { id: 'LINKEDIN', label: 'LinkedIn' },
  { id: 'PINTEREST', label: 'Pinterest' },
  { id: 'TELEGRAM_CHANNEL', label: 'Telegram' },
  { id: 'SNAPCHAT_SPOTLIGHT', label: 'Snapchat Spotlight' }
] as const;

export const SCREENSHOT_ONLY_PLATFORM_IDS = new Set<string>([
  'SNAPCHAT_SPOTLIGHT',
  'WHATSAPP_STATUS'
]);

export function formatPlatformLabel(platform?: string): string {
  if (!platform) return 'Unknown';
  const normalized = platform.trim().toUpperCase();
  const match = SUPPORTED_CAMPAIGN_PLATFORMS.find(
    (p) => p.id === normalized || p.id.toLowerCase() === platform.trim().toLowerCase()
  );
  if (match) return match.label;
  return platform
    .replace(/[_-]+/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function formatCampaignTypeLabel(type?: string): string {
  if (!type) return 'Standard Video';
  switch (type.toUpperCase()) {
    case 'STANDARD_VIDEO':
      return 'Standard Video';
    case 'MUSIC_PROMO':
      return 'Music Promotion';
    case 'MUSIC_PROMO_PRERELEASE':
      return 'Music Pre-Release';
    case 'FIXED_FEE':
      return 'Fixed Fee';
    case 'TEXT_DISTRIBUTION':
      return 'Text Distribution';
    case 'PRODUCT_PLACEMENT':
      return 'Product Placement';
    case 'CLIP_CAMPAIGN':
      return 'Clip Campaign';
    case 'CREATOR_ORIGINAL':
      return 'Creator Original';
    default:
      return type
        .replace(/[_-]+/g, ' ')
        .toLowerCase()
        .replace(/\b\w/g, (c) => c.toUpperCase());
  }
}

export function formatPayoutTypeLabel(payoutType?: string): string {
  if (!payoutType) return 'Standard';
  switch (payoutType.toUpperCase()) {
    case 'FLAT':
      return 'Flat per post';
    case 'CPM_SOCIAL':
      return 'Per 1,000 social views';
    case 'CPM_STREAMING':
      return 'Per 1,000 streaming views';
    default:
      return payoutType.replace(/[_-]+/g, ' ');
  }
}

export function formatMoney(amount: number | null | undefined, currency = 'USD'): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return '—';
  const code = (currency || 'USD').toUpperCase();
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: code,
      minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2
    }).format(amount);
  } catch {
    return `${code} ${amount.toFixed(2)}`;
  }
}

export function formatSlotStatusLabel(status?: string): string {
  switch ((status || '').toLowerCase()) {
    case 'reserved':
      return 'Reserved';
    case 'submitted':
      return 'Pending verification';
    case 'pending':
      return 'Pending';
    case 'approved':
      return 'Approved';
    case 'rejected':
      return 'Rejected';
    case 'expired':
      return 'Expired';
    default:
      return status
        ? status.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
        : 'Pending';
  }
}

export interface ProviderSummary {
  id: string;
  name: string;
  status: 'ready' | 'not_ready';
  configured: boolean;
  readyForLiveUse: boolean;
  supportsDiscovery: boolean;
  supportsApply: boolean;
  message?: string;
  requiredEnvVars?: string[];
  missingRequirements?: string[];
}

export interface BrandCampaign {
  id: string;
  provider?: string;
  providerName?: string;
  providerCampaignId?: string;
  supportsApply?: boolean;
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

export interface BrandCampaignSlot {
  id: string;
  campaignId: string;
  provider?: string;
  providerName?: string;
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
  source: 'ugc_africa' | 'synced';
}

export interface BrandCampaignEarningsSummary {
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
  source?: 'creator_scoped' | 'ugc_africa';
}

export class CampaignApiError extends Error {
  status: number;
  code: string;
  configured?: boolean;
  providers?: ProviderSummary[];

  constructor(
    message: string,
    status: number,
    code: string,
    configured?: boolean,
    providers?: ProviderSummary[]
  ) {
    super(message);
    this.name = 'CampaignApiError';
    this.status = status;
    this.code = code;
    this.configured = configured;
    this.providers = providers;
  }
}

function authHeaders(token?: string | null): Record<string, string> {
  const h: Record<string, string> = { Accept: 'application/json' };
  if (token) h['Authorization'] = `Bearer ${token}`;
  return h;
}

export async function fetchDiscoverCampaigns(params: {
  provider?: string;
  search?: string;
  platform?: string;
  payoutType?: string;
  campaignType?: string;
  country?: string;
  sort?: string;
  page?: number;
  limit?: number;
} = {}): Promise<{
  campaigns: BrandCampaign[];
  page: number;
  limit: number;
  total: number;
  hasMore: boolean;
  configured: boolean;
  deduplicatedCount: number;
  providers: ProviderSummary[];
}> {
  const qs = new URLSearchParams();
  if (params.provider) qs.set('provider', params.provider);
  if (params.search) qs.set('search', params.search);
  if (params.platform) qs.set('platform', params.platform);
  if (params.payoutType) qs.set('payoutType', params.payoutType);
  if (params.campaignType) qs.set('campaignType', params.campaignType);
  if (params.country) qs.set('country', params.country);
  if (params.sort) qs.set('sort', params.sort);
  if (params.page) qs.set('page', String(params.page));
  if (params.limit) qs.set('limit', String(params.limit));

  const res = await fetch(`/api/campaigns/discover?${qs.toString()}`, {
    method: 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { Accept: 'application/json' }
  });
  const data = await res.json().catch(() => ({}));
  const providers: ProviderSummary[] = Array.isArray(data?.providers) ? data.providers : [];
  if (!res.ok || !data?.success) {
    throw new CampaignApiError(
      data?.error || 'Unable to load brand campaigns right now.',
      res.status,
      data?.code || `HTTP_${res.status}`,
      data?.configured,
      providers
    );
  }
  const campaigns = Array.isArray(data.campaigns) ? data.campaigns : [];
  const total = Math.max(campaigns.length, Number(data.total || 0));
  const page = Number(data.page || 1);
  const limit = Number(data.limit || 20);
  return {
    campaigns,
    page,
    limit,
    total,
    hasMore: typeof data.hasMore === 'boolean' ? data.hasMore : page * limit < total,
    configured: Boolean(data.configured),
    deduplicatedCount: Number(data.deduplicatedCount || 0),
    providers
  };
}

export async function fetchMyCampaignSlots(
  authToken?: string | null,
  status?: string
): Promise<{ slots: BrandCampaignSlot[]; configured: boolean; warning?: string }> {
  const qs = new URLSearchParams();
  if (status && status !== 'all') qs.set('status', status);

  const res = await fetch(`/api/campaigns/slots/mine?${qs.toString()}`, {
    method: 'GET',
    credentials: 'same-origin',
    headers: authHeaders(authToken)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new CampaignApiError(
      data?.error || 'Unable to load your campaign applications.',
      res.status,
      data?.code || `HTTP_${res.status}`,
      data?.configured
    );
  }
  return {
    slots: Array.isArray(data.slots) ? data.slots : [],
    configured: Boolean(data.configured),
    warning: data.warning
  };
}

export async function reserveBrandCampaignSlot(
  campaign: BrandCampaign,
  authToken?: string | null
): Promise<{ slot: BrandCampaignSlot | null; message: string; persisted?: boolean; warning?: string }> {
  const res = await fetch(`/api/campaigns/${encodeURIComponent(campaign.id)}/reserve`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      ...authHeaders(authToken),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      provider: campaign.provider || 'ugc_africa',
      campaignSnapshot: {
        id: campaign.id,
        provider: campaign.provider || 'ugc_africa',
        providerCampaignId: campaign.providerCampaignId || campaign.id,
        title: campaign.title,
        brandName: campaign.brandName,
        description: campaign.description,
        campaignType: campaign.campaignType,
        payoutType: campaign.payoutType,
        rateAmount: campaign.rateAmount,
        currency: campaign.currency,
        targetPlatforms: campaign.targetPlatforms,
        requiredHashtags: campaign.requiredHashtags,
        captionTemplate: campaign.captionTemplate,
        assets: campaign.assets,
        expiresAt: campaign.expiresAt
      }
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new CampaignApiError(
      data?.error || 'Unable to reserve a slot for this campaign.',
      res.status,
      data?.code || `HTTP_${res.status}`
    );
  }
  return {
    slot: data.slot || null,
    message: data.message || 'Slot reserved successfully.',
    persisted: typeof data.persisted === 'boolean' ? data.persisted : undefined,
    warning: typeof data.warning === 'string' ? data.warning : undefined
  };
}

export async function submitBrandCampaignPost(
  slotId: string,
  payload: {
    platform: string;
    postUrl?: string;
    postProofUrls?: string[];
    originalAssetUrl?: string;
    adDisclosureIncluded: boolean;
  },
  authToken?: string | null
): Promise<{ slot: BrandCampaignSlot | null; message: string }> {
  const res = await fetch(`/api/campaigns/slots/${encodeURIComponent(slotId)}/submit`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      ...authHeaders(authToken),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new CampaignApiError(
      data?.error || 'Unable to submit your published content link.',
      res.status,
      data?.code || `HTTP_${res.status}`
    );
  }
  return {
    slot: data.slot || null,
    message: data.message || 'Submitted for verification.'
  };
}

export async function fetchBrandCampaignEarnings(
  authToken?: string | null
): Promise<{ summary: BrandCampaignEarningsSummary; configured: boolean }> {
  const res = await fetch('/api/campaigns/earnings', {
    method: 'GET',
    credentials: 'same-origin',
    headers: authHeaders(authToken)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new CampaignApiError(
      data?.error || 'Unable to load campaign earnings.',
      res.status,
      data?.code || `HTTP_${res.status}`,
      data?.configured
    );
  }
  return {
    summary: data.summary,
    configured: Boolean(data.configured)
  };
}
