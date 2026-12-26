import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  ExternalLink,
  RefreshCw,
  Search,
  X
} from 'lucide-react';
import { useCreatorX } from '../../services/creatorxState';
import {
  BrandCampaign,
  BrandCampaignEarningsSummary,
  BrandCampaignSlot,
  CampaignApiError,
  ProviderSummary,
  SCREENSHOT_ONLY_PLATFORM_IDS,
  SUPPORTED_CAMPAIGN_PLATFORMS,
  fetchBrandCampaignEarnings,
  fetchDiscoverCampaigns,
  fetchMyCampaignSlots,
  formatCampaignTypeLabel,
  formatMoney,
  formatPayoutTypeLabel,
  formatPlatformLabel,
  formatSlotStatusLabel,
  reserveBrandCampaignSlot,
  submitBrandCampaignPost
} from '../../services/campaignsApi';

const DEFAULT_PROVIDER_OPTIONS: Array<{ id: string; name: string; status: 'ready' | 'not_ready' }> = [
  { id: 'ugc_africa', name: 'UGC Africa', status: 'ready' },
  { id: 'dali', name: 'DALI', status: 'not_ready' },
  { id: 'outloud', name: 'OutLoud', status: 'not_ready' },
  { id: 'tiktok_one', name: 'TikTok One', status: 'not_ready' }
];

type CampaignsTab = 'discover' | 'applications' | 'earnings';

function formatShortDate(iso?: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function isSafeExternalHref(url?: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const BrandCampaignsScreen: React.FC = () => {
  const { currentUser, authSessionToken, openAuthModal, setCurrentTab } = useCreatorX();
  const isAuthenticated = Boolean(currentUser && !currentUser.uid.startsWith('guest_'));

  const [activeTab, setActiveTab] = useState<CampaignsTab>('discover');
  const [selectedCampaign, setSelectedCampaign] = useState<BrandCampaign | null>(null);

  // Discover state
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [providerFilter, setProviderFilter] = useState('');
  const [platformFilter, setPlatformFilter] = useState('');
  const [payoutFilter, setPayoutFilter] = useState('');
  const [providersMeta, setProvidersMeta] = useState<ProviderSummary[]>([]);
  const [campaigns, setCampaigns] = useState<BrandCampaign[]>([]);
  const [discoverPage, setDiscoverPage] = useState(1);
  const [discoverTotal, setDiscoverTotal] = useState(0);
  const [discoverHasMore, setDiscoverHasMore] = useState(false);
  const [discoverLoading, setDiscoverLoading] = useState(true);
  const [discoverError, setDiscoverError] = useState<{ message: string; code?: string } | null>(null);

  // Reserve / Apply state
  const [isApplying, setIsApplying] = useState(false);
  const [applyFeedback, setApplyFeedback] = useState<{ kind: 'ok' | 'error'; message: string } | null>(null);

  // Applications / Slots state
  const [slots, setSlots] = useState<BrandCampaignSlot[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [slotsWarning, setSlotsWarning] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('all');

  // Content link submission state
  const [submittingSlotId, setSubmittingSlotId] = useState<string | null>(null);
  const [submitPlatform, setSubmitPlatform] = useState<string>('TIKTOK');
  const [submitPostUrl, setSubmitPostUrl] = useState('');
  const [submitProofUrl, setSubmitProofUrl] = useState('');
  const [submitAssetUrl, setSubmitAssetUrl] = useState('');
  const [submitDisclosure, setSubmitDisclosure] = useState(false);
  const [submitBusy, setSubmitBusy] = useState(false);
  const [submitFeedback, setSubmitFeedback] = useState<{ kind: 'ok' | 'error'; message: string } | null>(null);

  // Earnings state
  const [earnings, setEarnings] = useState<BrandCampaignEarningsSummary | null>(null);
  const [earningsLoading, setEarningsLoading] = useState(false);
  const [earningsError, setEarningsError] = useState<string | null>(null);

  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Debounce search query
  useEffect(() => {
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    searchTimerRef.current = setTimeout(() => {
      setDiscoverPage(1);
      setAppliedSearch(searchInput.trim());
    }, 300);
    return () => {
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    };
  }, [searchInput]);

  const loadCampaigns = useCallback(async () => {
    setDiscoverLoading(true);
    setDiscoverError(null);
    try {
      const res = await fetchDiscoverCampaigns({
        provider: providerFilter || undefined,
        search: appliedSearch || undefined,
        platform: platformFilter || undefined,
        payoutType: payoutFilter || undefined,
        page: discoverPage,
        limit: 20
      });
      setCampaigns(res.campaigns);
      setDiscoverTotal(res.total);
      setDiscoverHasMore(res.hasMore);
      if (res.providers.length > 0) {
        setProvidersMeta(res.providers);
      }
    } catch (err: any) {
      const message =
        err instanceof CampaignApiError
          ? err.message
          : 'Unable to load brand campaigns right now. Please try again.';
      const code = err instanceof CampaignApiError ? err.code : undefined;
      if (err instanceof CampaignApiError && err.providers && err.providers.length > 0) {
        setProvidersMeta(err.providers);
      }
      setCampaigns([]);
      setDiscoverHasMore(false);
      setDiscoverError({ message, code });
    } finally {
      setDiscoverLoading(false);
    }
  }, [providerFilter, appliedSearch, platformFilter, payoutFilter, discoverPage]);

  const loadMySlots = useCallback(async () => {
    if (!isAuthenticated) {
      setSlots([]);
      setSlotsError(null);
      setSlotsWarning(null);
      return;
    }
    setSlotsLoading(true);
    setSlotsError(null);
    setSlotsWarning(null);
    try {
      const res = await fetchMyCampaignSlots(authSessionToken, statusFilter);
      setSlots(res.slots);
      if (res.warning) setSlotsWarning(res.warning);
    } catch (err: any) {
      setSlotsError(
        err instanceof CampaignApiError
          ? err.message
          : 'Unable to load your campaign applications.'
      );
    } finally {
      setSlotsLoading(false);
    }
  }, [isAuthenticated, authSessionToken, statusFilter]);

  const loadEarnings = useCallback(async () => {
    if (!isAuthenticated) {
      setEarnings(null);
      setEarningsError(null);
      return;
    }
    setEarningsLoading(true);
    setEarningsError(null);
    try {
      const res = await fetchBrandCampaignEarnings(authSessionToken);
      setEarnings(res.summary);
    } catch (err: any) {
      setEarningsError(
        err instanceof CampaignApiError
          ? err.message
          : 'Unable to load campaign earnings right now.'
      );
    } finally {
      setEarningsLoading(false);
    }
  }, [isAuthenticated, authSessionToken]);

  useEffect(() => {
    loadCampaigns();
  }, [loadCampaigns]);

  useEffect(() => {
    if (isAuthenticated && activeTab === 'discover') {
      fetchMyCampaignSlots(authSessionToken, 'all')
        .then((res) => setSlots(res.slots))
        .catch(() => {
          // Non-blocking preload for Discover tab status badges
        });
    }
  }, [isAuthenticated, authSessionToken, activeTab]);

  useEffect(() => {
    if (activeTab === 'applications') {
      loadMySlots();
    } else if (activeTab === 'earnings') {
      loadEarnings();
      loadMySlots();
    }
  }, [activeTab, loadMySlots, loadEarnings]);

  const slotByCampaignId = useMemo(() => {
    const map = new Map<string, BrandCampaignSlot>();
    for (const s of slots) {
      if (s.campaignId) map.set(s.campaignId, s);
    }
    return map;
  }, [slots]);

  const handleOpenCampaign = (campaign: BrandCampaign) => {
    setSelectedCampaign(campaign);
    setApplyFeedback(null);
  };

  const handleApplyToCampaign = async (campaign: BrandCampaign) => {
    if (!isAuthenticated) {
      openAuthModal('login', {
        success: 'Sign in to apply for this brand campaign.'
      });
      return;
    }
    setIsApplying(true);
    setApplyFeedback(null);
    try {
      const res = await reserveBrandCampaignSlot(campaign, authSessionToken);
      setApplyFeedback({
        kind: res.warning ? 'error' : 'ok',
        message: res.warning ? `${res.message} ${res.warning}` : res.message
      });
      await loadMySlots();
      await loadCampaigns();
    } catch (err: any) {
      const message =
        err instanceof CampaignApiError
          ? err.message
          : 'Unable to complete your application. Please try again.';
      setApplyFeedback({ kind: 'error', message });
    } finally {
      setIsApplying(false);
    }
  };

  const openSubmitForm = (slot: BrandCampaignSlot) => {
    setSubmittingSlotId(slot.id);
    const defaultPlatform =
      slot.platform ||
      (slot.targetPlatforms.length > 0 ? slot.targetPlatforms[0].toUpperCase() : 'TIKTOK');
    setSubmitPlatform(defaultPlatform);
    setSubmitPostUrl(slot.postUrl || '');
    setSubmitProofUrl(slot.postProofUrls[0] || '');
    setSubmitAssetUrl(slot.originalAssetUrl || '');
    setSubmitDisclosure(slot.adDisclosureIncluded);
    setSubmitFeedback(null);
  };

  const handleSubmitContent = async (e: React.FormEvent, slot: BrandCampaignSlot) => {
    e.preventDefault();
    setSubmitFeedback(null);

    const isScreenshotOnly = SCREENSHOT_ONLY_PLATFORM_IDS.has(submitPlatform);
    const cleanPostUrl = submitPostUrl.trim();
    const cleanProofUrl = submitProofUrl.trim();
    const cleanAssetUrl = submitAssetUrl.trim();

    if (!cleanPostUrl && !cleanProofUrl) {
      setSubmitFeedback({
        kind: 'error',
        message: isScreenshotOnly
          ? 'Enter a valid public screenshot proof link (https://...).'
          : 'Enter the public URL of your published post.'
      });
      return;
    }
    if (cleanPostUrl && !isSafeExternalHref(cleanPostUrl)) {
      setSubmitFeedback({
        kind: 'error',
        message: 'Your post link must start with https:// or http://.'
      });
      return;
    }
    if (cleanProofUrl && !isSafeExternalHref(cleanProofUrl)) {
      setSubmitFeedback({
        kind: 'error',
        message: 'Your proof URL must start with https:// or http://.'
      });
      return;
    }
    if (cleanAssetUrl && !isSafeExternalHref(cleanAssetUrl)) {
      setSubmitFeedback({
        kind: 'error',
        message: 'Your original video link must start with https:// or http://.'
      });
      return;
    }

    setSubmitBusy(true);
    try {
      const res = await submitBrandCampaignPost(
        slot.id,
        {
          platform: submitPlatform,
          postUrl: cleanPostUrl || undefined,
          postProofUrls: cleanProofUrl ? [cleanProofUrl] : undefined,
          originalAssetUrl: cleanAssetUrl || undefined,
          adDisclosureIncluded: submitDisclosure
        },
        authSessionToken
      );
      setSubmitFeedback({ kind: 'ok', message: res.message });
      await loadMySlots();
    } catch (err: any) {
      setSubmitFeedback({
        kind: 'error',
        message:
          err instanceof CampaignApiError
            ? err.message
            : 'Unable to submit your post link. Please try again.'
      });
    } finally {
      setSubmitBusy(false);
    }
  };

  const handleRefresh = () => {
    if (activeTab === 'discover') loadCampaigns();
    else if (activeTab === 'applications') loadMySlots();
    else {
      loadEarnings();
      loadMySlots();
    }
  };

  // =========================================================================
  // Campaign Detail View
  // =========================================================================
  if (selectedCampaign) {
    const existingSlot = slotByCampaignId.get(selectedCampaign.id);
    const isExpired =
      selectedCampaign.status === 'EXPIRED' ||
      selectedCampaign.status === 'COMPLETED' ||
      selectedCampaign.status === 'CANCELLED' ||
      Boolean(selectedCampaign.expiresAt && new Date(selectedCampaign.expiresAt).getTime() < Date.now());
    const isSoldOut =
      selectedCampaign.remainingSlots !== null && selectedCampaign.remainingSlots <= 0;
    const supportsApply = selectedCampaign.supportsApply !== false;
    const canApply = supportsApply && !existingSlot && !isExpired && !isSoldOut;
    const expiryLabel = formatShortDate(selectedCampaign.expiresAt);
    const providerLabel = selectedCampaign.providerName || 'UGC Africa';

    return (
      <div className="h-full w-full bg-white text-black overflow-y-auto overflow-x-hidden pb-24">
        <header className="sticky top-0 z-20 bg-white border-b border-neutral-200 pt-safe">
          <div className="max-w-3xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                setSelectedCampaign(null);
                setApplyFeedback(null);
              }}
              className="min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center text-black hover:bg-neutral-100 rounded-md transition-colors cursor-pointer"
              aria-label="Back to Brand Campaigns"
            >
              <ArrowLeft className="w-5 h-5 stroke-[1.75]" />
            </button>
            <h1 className="text-[15px] font-semibold tracking-tight text-black truncate flex-1">
              Campaign details
            </h1>
            <div className="w-8 shrink-0" />
          </div>
        </header>

        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 space-y-6">
          {/* Primary heading */}
          <div className="space-y-3 pb-6 border-b border-neutral-200">
            <div className="flex items-center gap-3">
              {selectedCampaign.brandLogoUrl && isSafeExternalHref(selectedCampaign.brandLogoUrl) && (
                <img
                  src={selectedCampaign.brandLogoUrl}
                  alt={selectedCampaign.brandName}
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                  className="w-10 h-10 object-cover border border-neutral-200 bg-neutral-50 shrink-0"
                />
              )}
              <div className="min-w-0">
                <p className="text-xs text-neutral-500">
                  {providerLabel}
                  <span aria-hidden="true"> · </span>
                  {selectedCampaign.brandName}
                  <span aria-hidden="true"> · </span>
                  {formatCampaignTypeLabel(selectedCampaign.campaignType)}
                  {selectedCampaign.featured ? (
                    <>
                      <span aria-hidden="true"> · </span>
                      Featured
                    </>
                  ) : null}
                </p>
                <p className="text-xs text-neutral-600 tabular-nums mt-0.5">
                  {isExpired
                    ? 'Closed'
                    : isSoldOut
                    ? 'No slots remaining'
                    : selectedCampaign.status === 'ACTIVE'
                    ? 'Open for creators'
                    : selectedCampaign.status}
                  {expiryLabel ? (
                    <>
                      <span aria-hidden="true"> · </span>
                      Ends {expiryLabel}
                    </>
                  ) : null}
                </p>
              </div>
            </div>
            <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-black leading-snug">
              {selectedCampaign.title}
            </h2>
            {selectedCampaign.coverImageUrl &&
              selectedCampaign.coverImageUrl !== selectedCampaign.brandLogoUrl &&
              isSafeExternalHref(selectedCampaign.coverImageUrl) && (
                <div className="pt-1">
                  <img
                    src={selectedCampaign.coverImageUrl}
                    alt={selectedCampaign.title}
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                    className="w-full max-h-64 object-cover border border-neutral-200 bg-neutral-50"
                  />
                </div>
              )}
          </div>

          {/* Key terms */}
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-y-5 gap-x-6 pb-6 border-b border-neutral-200">
            <div>
              <dt className="text-xs text-neutral-500">Reward rate</dt>
              <dd className="text-base font-semibold text-black tabular-nums mt-1">
                {formatMoney(selectedCampaign.rateAmount, selectedCampaign.currency)}
              </dd>
              <dd className="text-[11px] text-neutral-500 mt-0.5">
                {formatPayoutTypeLabel(selectedCampaign.payoutType)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-neutral-500">Remaining slots</dt>
              <dd className="text-base font-semibold text-black tabular-nums mt-1">
                {selectedCampaign.remainingSlots !== null
                  ? selectedCampaign.remainingSlots.toLocaleString()
                  : 'Open'}
              </dd>
              {selectedCampaign.maxSlots !== null && (
                <dd className="text-[11px] text-neutral-500 tabular-nums mt-0.5">
                  of {selectedCampaign.maxSlots.toLocaleString()} total
                </dd>
              )}
            </div>
            <div>
              <dt className="text-xs text-neutral-500">Campaign budget</dt>
              <dd className="text-base font-semibold text-black tabular-nums mt-1">
                {formatMoney(selectedCampaign.totalBudget, selectedCampaign.currency)}
              </dd>
              {selectedCampaign.remainingBudget !== null && (
                <dd className="text-[11px] text-neutral-500 tabular-nums mt-0.5">
                  {formatMoney(selectedCampaign.remainingBudget, selectedCampaign.currency)} left
                </dd>
              )}
            </div>
            <div>
              <dt className="text-xs text-neutral-500">Disclosure</dt>
              <dd className="text-base font-semibold text-black mt-1">
                {selectedCampaign.adDisclosureRequired ? 'Required' : 'Standard'}
              </dd>
              <dd className="text-[11px] text-neutral-500 mt-0.5">
                {selectedCampaign.adDisclosureRequired ? 'Include #ad tag' : 'Follow brief'}
              </dd>
            </div>
          </dl>

          {/* Description / Brief */}
          <section className="space-y-2 pb-6 border-b border-neutral-200">
            <h3 className="text-sm font-semibold text-black">Campaign brief</h3>
            <p className="text-[13px] text-neutral-700 leading-relaxed whitespace-pre-line">
              {selectedCampaign.description ||
                'No additional written brief was supplied by the advertiser. Check your slot instructions after reserving.'}
            </p>
          </section>

          {/* Flat payout performance tiers if supplied by UGC Africa */}
          {selectedCampaign.flatPayoutTiers.length > 0 && (
            <section className="space-y-3 pb-6 border-b border-neutral-200">
              <h3 className="text-sm font-semibold text-black">Performance payout tiers</h3>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-neutral-200 text-neutral-500">
                    <th className="py-2 font-medium">Minimum verified views</th>
                    <th className="py-2 font-medium text-right">Share of flat rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 tabular-nums text-black">
                  {selectedCampaign.flatPayoutTiers.map((tier, idx) => (
                    <tr key={`${tier.minViews}-${idx}`}>
                      <td className="py-2.5">{tier.minViews.toLocaleString()} views</td>
                      <td className="py-2.5 text-right font-medium">{tier.payoutPercent}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {/* Platforms & Eligibility */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-6 pb-6 border-b border-neutral-200">
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-black">Supported platforms</h3>
              <p className="text-[13px] text-neutral-700 leading-relaxed">
                {selectedCampaign.targetPlatforms.length > 0
                  ? selectedCampaign.targetPlatforms.map(formatPlatformLabel).join(' · ')
                  : 'All eligible UGC Africa platforms'}
              </p>
              <p className="text-xs text-neutral-500 leading-relaxed">
                Publish your promotional content on one of these external platforms, then submit the published post link here for verification.
              </p>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-black">Eligibility requirements</h3>
              <ul className="space-y-1.5 text-[13px] text-neutral-700 tabular-nums">
                <li>
                  Minimum KYC tier:{' '}
                  <span className="text-black font-medium">
                    {selectedCampaign.minKycTier !== null ? `Tier ${selectedCampaign.minKycTier}` : 'Standard'}
                  </span>
                </li>
                <li>
                  Minimum creator level:{' '}
                  <span className="text-black font-medium">
                    {selectedCampaign.minCreatorLevel !== null ? `Level ${selectedCampaign.minCreatorLevel}` : 'Any level'}
                  </span>
                </li>
                <li>
                  Eligible countries:{' '}
                  <span className="text-black font-medium">
                    {selectedCampaign.countryAllowlist.length > 0
                      ? selectedCampaign.countryAllowlist.join(', ')
                      : 'All eligible regions'}
                  </span>
                </li>
              </ul>
            </div>
          </section>

          {/* Hashtags, Caption template, Creative assets */}
          {(selectedCampaign.requiredHashtags.length > 0 ||
            selectedCampaign.captionTemplate ||
            selectedCampaign.assets.length > 0) && (
            <section className="space-y-4 pb-6 border-b border-neutral-200">
              <h3 className="text-sm font-semibold text-black">Requirements and assets</h3>

              {selectedCampaign.requiredHashtags.length > 0 && (
                <div className="space-y-1">
                  <p className="text-xs text-neutral-500">Required hashtags</p>
                  <p className="text-[13px] text-black">
                    {selectedCampaign.requiredHashtags
                      .map((h) => (h.startsWith('#') ? h : `#${h}`))
                      .join(' ')}
                  </p>
                </div>
              )}

              {selectedCampaign.captionTemplate && (
                <div className="space-y-1">
                  <p className="text-xs text-neutral-500">Suggested caption</p>
                  <p className="text-[13px] text-neutral-700 whitespace-pre-line border-t border-neutral-100 pt-2">
                    {selectedCampaign.captionTemplate}
                  </p>
                </div>
              )}

              {selectedCampaign.assets.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs text-neutral-500">Campaign assets</p>
                  <div className="divide-y divide-neutral-100 border-y border-neutral-200">
                    {selectedCampaign.assets.map((asset, i) => {
                      const isImageAsset =
                        Boolean(asset.type && /^image\//i.test(asset.type)) ||
                        /\.(png|jpe?g|webp|gif|avif)(\?|$)/i.test(asset.url);
                      return (
                        <a
                          key={`${asset.url}-${i}`}
                          href={asset.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="py-3 flex items-center justify-between gap-3 text-[13px] text-black hover:bg-neutral-50 transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {isImageAsset && isSafeExternalHref(asset.url) && (
                              <img
                                src={asset.url}
                                alt={asset.label || `Campaign asset ${i + 1}`}
                                onError={(e) => {
                                  e.currentTarget.style.display = 'none';
                                }}
                                className="w-10 h-10 object-cover border border-neutral-200 bg-neutral-50 shrink-0"
                              />
                            )}
                            <span className="truncate">{asset.label || `Campaign asset ${i + 1}`}</span>
                          </div>
                          <ExternalLink className="w-4 h-4 text-neutral-500 shrink-0" />
                        </a>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Feedback banner */}
          {applyFeedback && (
            <div className="py-3 px-4 border border-neutral-900 bg-neutral-50 text-[13px] text-black flex items-start justify-between gap-3">
              <p className="leading-relaxed">{applyFeedback.message}</p>
              {applyFeedback.kind === 'ok' && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCampaign(null);
                    setActiveTab('applications');
                  }}
                  className="text-xs font-semibold text-black underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  View slot
                </button>
              )}
            </div>
          )}

          {/* Primary Action */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
            <p className="text-xs text-neutral-500 max-w-md leading-relaxed">
              Participation, verification, and payouts are managed through {providerLabel}. Creator X does not deduct any unconfirmed commission from your payout.
            </p>

            {existingSlot ? (
              <button
                type="button"
                onClick={() => {
                  setSelectedCampaign(null);
                  setActiveTab('applications');
                }}
                className="min-h-[44px] px-6 bg-white border border-black text-black text-xs font-semibold hover:bg-neutral-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {formatSlotStatusLabel(existingSlot.status)} — View application
              </button>
            ) : (
              <button
                type="button"
                disabled={!canApply || isApplying}
                onClick={() => handleApplyToCampaign(selectedCampaign)}
                className="min-h-[44px] px-6 bg-black text-white text-xs font-semibold hover:bg-neutral-800 disabled:bg-neutral-200 disabled:text-neutral-500 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isApplying
                  ? 'Reserving slot...'
                  : !supportsApply
                  ? 'Applications unavailable'
                  : isExpired
                  ? 'Campaign closed'
                  : isSoldOut
                  ? 'All slots filled'
                  : 'Apply and reserve slot'}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // Main Brand Campaigns Screen (Discover / My Applications / Earnings)
  // =========================================================================
  return (
    <div className="h-full w-full bg-white text-black overflow-y-auto overflow-x-hidden pb-24">
      {/* Top Header */}
      <header className="sticky top-0 z-20 bg-white border-b border-neutral-200 pt-safe">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1 min-w-0">
            <button
              type="button"
              onClick={() => setCurrentTab('profile')}
              className="min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center text-black hover:bg-neutral-100 rounded-md transition-colors cursor-pointer shrink-0"
              aria-label="Back"
            >
              <ArrowLeft className="w-5 h-5 stroke-[1.75]" />
            </button>
            <h1 className="text-base sm:text-lg font-semibold tracking-tight text-black truncate">
              Brand Campaigns
            </h1>
          </div>

          <button
            type="button"
            onClick={handleRefresh}
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-black hover:bg-neutral-100 rounded-md transition-colors cursor-pointer shrink-0"
            aria-label="Refresh campaigns"
            title="Refresh"
          >
            <RefreshCw className="w-4 h-4 stroke-[1.75]" />
          </button>
        </div>

        {/* Minimal Underline Navigation Tabs */}
        <div className="max-w-4xl mx-auto px-4 sm:px-6 flex items-center gap-6 border-t border-neutral-100 overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'discover', label: 'Discover' },
              { id: 'applications', label: 'My Applications' },
              { id: 'earnings', label: 'Earnings' }
            ] as const
          ).map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`min-h-[44px] border-b-2 text-xs whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'border-black text-black font-semibold'
                    : 'border-transparent text-neutral-500 hover:text-black font-medium'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </header>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6">
        {/* =============================================================== */}
        {/* TAB 1: DISCOVER CAMPAIGNS                                       */}
        {/* =============================================================== */}
        {activeTab === 'discover' && (
          <div className="space-y-6">
            <div className="space-y-1">
              <p className="text-[13px] text-neutral-600 max-w-2xl leading-relaxed">
                Discover active brand campaigns, review requirements, reserve a slot, publish on supported external platforms, and submit your post link for verification.
              </p>
            </div>

            {/* Search & Filters */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 pb-4 border-b border-neutral-200">
              <div className="flex-1 flex items-center gap-2 border-b border-neutral-300 focus-within:border-black transition-colors py-1.5">
                <Search className="w-4 h-4 text-neutral-500 shrink-0" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search campaigns or brands"
                  className="w-full bg-transparent text-[13px] text-black placeholder:text-neutral-400 outline-none min-h-[28px]"
                />
                {searchInput && (
                  <button
                    type="button"
                    onClick={() => setSearchInput('')}
                    className="p-1 text-neutral-500 hover:text-black cursor-pointer"
                    aria-label="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <select
                  aria-label="Filter by provider"
                  value={providerFilter}
                  onChange={(e) => {
                    setDiscoverPage(1);
                    setProviderFilter(e.target.value);
                  }}
                  className="min-h-[40px] bg-white border border-neutral-300 focus:border-black px-2.5 text-xs text-black outline-none cursor-pointer"
                >
                  <option value="">All providers</option>
                  {(providersMeta.length > 0 ? providersMeta : DEFAULT_PROVIDER_OPTIONS).map((prov) => (
                    <option key={prov.id} value={prov.id}>
                      {prov.status === 'not_ready' ? `${prov.name} (Not ready)` : prov.name}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by platform"
                  value={platformFilter}
                  onChange={(e) => {
                    setDiscoverPage(1);
                    setPlatformFilter(e.target.value);
                  }}
                  className="min-h-[40px] bg-white border border-neutral-300 focus:border-black px-2.5 text-xs text-black outline-none cursor-pointer"
                >
                  <option value="">All platforms</option>
                  {SUPPORTED_CAMPAIGN_PLATFORMS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by payout model"
                  value={payoutFilter}
                  onChange={(e) => {
                    setDiscoverPage(1);
                    setPayoutFilter(e.target.value);
                  }}
                  className="min-h-[40px] bg-white border border-neutral-300 focus:border-black px-2.5 text-xs text-black outline-none cursor-pointer"
                >
                  <option value="">All payouts</option>
                  <option value="FLAT">Flat per post</option>
                  <option value="CPM_SOCIAL">Per 1K social views</option>
                  <option value="CPM_STREAMING">Per 1K streaming views</option>
                </select>
              </div>
            </div>

            {/* Results / States */}
            {discoverLoading ? (
              <div className="py-16 text-center text-xs text-neutral-500">
                Loading campaigns...
              </div>
            ) : discoverError ? (
              <div className="py-12 border-y border-neutral-200 space-y-3">
                <h2 className="text-sm font-semibold text-black">
                  {discoverError.code === 'UGC_NOT_CONFIGURED'
                    ? 'Campaign provider connection required'
                    : discoverError.code === 'PROVIDER_NOT_READY'
                    ? 'Provider integration not ready'
                    : 'Unable to load campaigns'}
                </h2>
                <p className="text-[13px] text-neutral-600 max-w-xl leading-relaxed">
                  {discoverError.message}
                </p>
                {discoverError.code === 'PROVIDER_NOT_READY' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setDiscoverPage(1);
                      setProviderFilter('');
                    }}
                    className="min-h-[40px] px-4 bg-black text-white text-xs font-semibold hover:bg-neutral-800 transition-colors cursor-pointer"
                  >
                    Show active providers
                  </button>
                ) : discoverError.code !== 'UGC_NOT_CONFIGURED' ? (
                  <button
                    type="button"
                    onClick={loadCampaigns}
                    className="min-h-[40px] px-4 bg-black text-white text-xs font-semibold hover:bg-neutral-800 transition-colors cursor-pointer"
                  >
                    Try again
                  </button>
                ) : (
                  <div className="pt-2 space-y-2 max-w-xl">
                    <p className="text-xs text-neutral-700 leading-relaxed">
                      Creator X lists live brand campaigns only when connected providers publish active briefs and verified payout terms. Brands interested in collaborating directly can reach us through the{' '}
                      <a href="/contact" className="text-blue-600 hover:underline">Contact page</a>.
                    </p>
                  </div>
                )}
              </div>
            ) : campaigns.length === 0 ? (
              <div className="py-12 px-2 border-y border-neutral-200 space-y-3">
                <h2 className="text-sm font-semibold text-black">
                  {appliedSearch || providerFilter || platformFilter || payoutFilter
                    ? 'No matching campaigns found'
                    : 'No open brand campaigns right now'}
                </h2>
                <p className="text-[13px] text-neutral-700 max-w-xl leading-relaxed">
                  {appliedSearch || providerFilter || platformFilter || payoutFilter
                    ? 'No live campaigns match your current filters. Try clearing your search or selecting all providers.'
                    : 'There are currently no open campaigns published by connected providers. Creator X only displays real, verified partnership briefs and never lists placeholder offers.'}
                </p>
                {!(appliedSearch || providerFilter || platformFilter || payoutFilter) && (
                  <div className="pt-2 space-y-1.5 text-xs text-neutral-700 max-w-xl leading-relaxed">
                    <p className="font-semibold text-black">How Creator X brand partnerships work</p>
                    <p>
                      1. Brands publish verified campaign briefs with deliverables, timelines, and payout terms.
                    </p>
                    <p>
                      2. Eligible creators review requirements, reserve an available slot, and submit original content for review.
                    </p>
                    <p>
                      3. Verified completions and earnings are tracked directly in your Applications and Earnings tabs.
                    </p>
                    <div className="pt-2 flex flex-wrap gap-4 font-medium">
                      <a href="/contact" className="text-blue-600 hover:underline">
                        Contact us about brand partnerships &rarr;
                      </a>
                      <a href="/guides" className="text-neutral-800 hover:text-black hover:underline">
                        Read monetization readiness guides
                      </a>
                    </div>
                  </div>
                )}
                {(appliedSearch || providerFilter || platformFilter || payoutFilter) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput('');
                      setAppliedSearch('');
                      setProviderFilter('');
                      setPlatformFilter('');
                      setPayoutFilter('');
                    }}
                    className="mt-2 min-h-[40px] px-4 border border-black text-black text-xs font-semibold hover:bg-neutral-100 transition-colors cursor-pointer"
                  >
                    Clear filters
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs text-neutral-500 tabular-nums">
                  <span>
                    {discoverTotal.toLocaleString()} {discoverTotal === 1 ? 'campaign' : 'campaigns'}
                  </span>
                  <span>Page {discoverPage}</span>
                </div>

                <div className="divide-y divide-neutral-200 border-y border-neutral-200">
                  {campaigns.map((campaign) => {
                    const existing = slotByCampaignId.get(campaign.id);
                    const slotsText =
                      campaign.remainingSlots !== null
                        ? `${campaign.remainingSlots.toLocaleString()} slots left`
                        : 'Open';
                    const platformsText =
                      campaign.targetPlatforms.length > 0
                        ? campaign.targetPlatforms.map(formatPlatformLabel).join(', ')
                        : 'Multiple platforms';
                    const thumbUrl =
                      (campaign.brandLogoUrl && isSafeExternalHref(campaign.brandLogoUrl)
                        ? campaign.brandLogoUrl
                        : undefined) ||
                      (campaign.coverImageUrl && isSafeExternalHref(campaign.coverImageUrl)
                        ? campaign.coverImageUrl
                        : undefined);
                    const payoutUpper = campaign.payoutType.toUpperCase();
                    const payoutUnitLabel =
                      payoutUpper === 'FLAT' || payoutUpper === 'FIXED_FEE'
                        ? 'per post'
                        : payoutUpper === 'CPM_SOCIAL' || payoutUpper === 'CPM_STREAMING'
                        ? 'per 1K views'
                        : formatPayoutTypeLabel(campaign.payoutType);

                    return (
                      <button
                        key={campaign.id}
                        type="button"
                        onClick={() => handleOpenCampaign(campaign)}
                        className="w-full py-5 text-left flex items-center justify-between gap-4 hover:bg-neutral-50 transition-colors cursor-pointer"
                      >
                        {thumbUrl && (
                          <img
                            src={thumbUrl}
                            alt={campaign.brandName}
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                            }}
                            className="w-12 h-12 object-cover border border-neutral-200 bg-neutral-50 shrink-0"
                          />
                        )}
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <p className="text-xs text-neutral-500 truncate">
                            {campaign.providerName || 'UGC Africa'}
                            <span aria-hidden="true"> · </span>
                            {campaign.brandName}
                            <span aria-hidden="true"> · </span>
                            {formatCampaignTypeLabel(campaign.campaignType)}
                            {existing ? (
                              <>
                                <span aria-hidden="true"> · </span>
                                {formatSlotStatusLabel(existing.status)}
                              </>
                            ) : null}
                          </p>
                          <h3 className="text-[15px] font-semibold text-black leading-snug">
                            {campaign.title}
                          </h3>
                          {campaign.description && (
                            <p className="text-[13px] text-neutral-600 line-clamp-2 leading-relaxed">
                              {campaign.description}
                            </p>
                          )}
                          <p className="text-xs text-neutral-500 tabular-nums pt-0.5 truncate">
                            {platformsText}
                            <span aria-hidden="true"> · </span>
                            {slotsText}
                            {campaign.minKycTier !== null ? (
                              <>
                                <span aria-hidden="true"> · </span>
                                KYC Tier {campaign.minKycTier}+
                              </>
                            ) : null}
                          </p>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <div className="text-right tabular-nums">
                            <p className="text-sm font-semibold text-black">
                              {formatMoney(campaign.rateAmount, campaign.currency)}
                            </p>
                            <p className="text-[11px] text-neutral-500 whitespace-nowrap">
                              {payoutUnitLabel}
                            </p>
                          </div>
                          <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Pagination */}
                {(discoverTotal > 20 || discoverHasMore || discoverPage > 1) && (
                  <div className="flex items-center justify-between pt-2">
                    <button
                      type="button"
                      disabled={discoverPage <= 1}
                      onClick={() => setDiscoverPage((p) => Math.max(1, p - 1))}
                      className="min-h-[40px] px-4 border border-neutral-300 text-xs font-medium text-black disabled:opacity-40 hover:border-black transition-colors cursor-pointer"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={!discoverHasMore && discoverPage * 20 >= discoverTotal}
                      onClick={() => setDiscoverPage((p) => p + 1)}
                      className="min-h-[40px] px-4 border border-neutral-300 text-xs font-medium text-black disabled:opacity-40 hover:border-black transition-colors cursor-pointer"
                    >
                      Next
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* =============================================================== */}
        {/* TAB 2: MY APPLICATIONS & CONTENT SUBMISSION                     */}
        {/* =============================================================== */}
        {activeTab === 'applications' && (
          <div className="space-y-6">
            {!isAuthenticated ? (
              <div className="py-12 border-y border-neutral-200 space-y-4">
                <h2 className="text-sm font-semibold text-black">Sign in required</h2>
                <p className="text-[13px] text-neutral-600 max-w-md leading-relaxed">
                  Log in to your Creator X account to view your reserved slots, read campaign instructions, and submit published social media links.
                </p>
                <button
                  type="button"
                  onClick={() => openAuthModal('login')}
                  className="min-h-[44px] px-6 bg-black text-white text-xs font-semibold hover:bg-neutral-800 transition-colors cursor-pointer"
                >
                  Log in
                </button>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-3 pb-3 border-b border-neutral-200">
                  <p className="text-xs text-neutral-500">Filter by status</p>
                  <select
                    aria-label="Filter applications by status"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="min-h-[40px] bg-white border border-neutral-300 focus:border-black px-2.5 text-xs text-black outline-none cursor-pointer"
                  >
                    <option value="all">All statuses</option>
                    <option value="reserved">Reserved</option>
                    <option value="submitted">Pending verification</option>
                    <option value="approved">Approved</option>
                    <option value="rejected">Rejected</option>
                    <option value="expired">Expired</option>
                  </select>
                </div>

                {slotsWarning && (
                  <p className="text-xs text-neutral-600 border-b border-neutral-200 pb-3">
                    {slotsWarning}
                  </p>
                )}

                {slotsLoading ? (
                  <div className="py-16 text-center text-xs text-neutral-500">
                    Loading your campaign applications...
                  </div>
                ) : slotsError ? (
                  <div className="py-12 border-y border-neutral-200 space-y-3">
                    <p className="text-[13px] text-black">{slotsError}</p>
                    <button
                      type="button"
                      onClick={loadMySlots}
                      className="min-h-[40px] px-4 bg-black text-white text-xs font-semibold hover:bg-neutral-800 cursor-pointer"
                    >
                      Try again
                    </button>
                  </div>
                ) : slots.length === 0 ? (
                  <div className="py-16 border-y border-neutral-200 text-center space-y-3">
                    <h2 className="text-sm font-semibold text-black">No applications yet</h2>
                    <p className="text-[13px] text-neutral-500 max-w-md mx-auto leading-relaxed">
                      Reserve a slot on an active brand campaign in Discover to get started.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('discover')}
                      className="min-h-[40px] px-5 bg-black text-white text-xs font-semibold hover:bg-neutral-800 cursor-pointer"
                    >
                      Browse campaigns
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-neutral-200 border-y border-neutral-200">
                    {slots.map((slot) => {
                      const isFormOpen = submittingSlotId === slot.id;
                      const canSubmit = slot.status === 'reserved' || slot.status === 'rejected';
                      const platformOptions =
                        slot.targetPlatforms.length > 0
                          ? slot.targetPlatforms.map((p) => p.toUpperCase())
                          : SUPPORTED_CAMPAIGN_PLATFORMS.map((p) => p.id);
                      const isScreenshotOnly = SCREENSHOT_ONLY_PLATFORM_IDS.has(submitPlatform);

                      return (
                        <div key={slot.id} className="py-5 space-y-4">
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                            <div className="min-w-0 space-y-1">
                              <p className="text-xs text-neutral-500">
                                {slot.providerName || 'UGC Africa'}
                                <span aria-hidden="true"> · </span>
                                {slot.brandName}
                                <span aria-hidden="true"> · </span>
                                <span className="text-black font-medium">
                                  {formatSlotStatusLabel(slot.status)}
                                </span>
                                {slot.platform ? (
                                  <>
                                    <span aria-hidden="true"> · </span>
                                    {formatPlatformLabel(slot.platform)}
                                  </>
                                ) : null}
                              </p>
                              <h3 className="text-[15px] font-semibold text-black">
                                {slot.campaignTitle}
                              </h3>
                              <p className="text-xs text-neutral-500 tabular-nums">
                                Verified views: {slot.verifiedViews.toLocaleString()}
                                <span aria-hidden="true"> · </span>
                                Pending: {formatMoney(slot.earningsPending, slot.currency)}
                                <span aria-hidden="true"> · </span>
                                Available: {formatMoney(slot.earningsAvailable, slot.currency)}
                              </p>
                            </div>

                            {canSubmit && (
                              <button
                                type="button"
                                onClick={() =>
                                  isFormOpen ? setSubmittingSlotId(null) : openSubmitForm(slot)
                                }
                                className="min-h-[40px] px-4 bg-black text-white text-xs font-semibold hover:bg-neutral-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                {isFormOpen ? 'Cancel' : slot.status === 'rejected' ? 'Resubmit link' : 'Submit post link'}
                              </button>
                            )}
                          </div>

                          {/* Instructions shown after slot reservation / approval */}
                          {(slot.instructions || slot.requiredHashtags.length > 0 || slot.captionTemplate) && (
                            <div className="pt-2 space-y-1.5 text-[13px] text-neutral-700 leading-relaxed">
                              {slot.instructions && <p className="line-clamp-4">{slot.instructions}</p>}
                              {slot.requiredHashtags.length > 0 && (
                                <p className="text-xs text-neutral-600">
                                  Hashtags:{' '}
                                  {slot.requiredHashtags
                                    .map((h) => (h.startsWith('#') ? h : `#${h}`))
                                    .join(' ')}
                                </p>
                              )}
                            </div>
                          )}

                          {slot.failureReason && (
                            <p className="text-xs text-black border-t border-neutral-100 pt-2">
                              Review note: {slot.failureReason}
                            </p>
                          )}

                          {(slot.postUrl && isSafeExternalHref(slot.postUrl)) || slot.postProofUrls.some(isSafeExternalHref) ? (
                            <div className="flex flex-wrap items-center gap-4">
                              {slot.postUrl && isSafeExternalHref(slot.postUrl) && (
                                <a
                                  href={slot.postUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 text-xs text-black underline underline-offset-4"
                                >
                                  <span>View submitted post</span>
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                              )}
                              {slot.postProofUrls
                                .filter(isSafeExternalHref)
                                .map((proofUrl, idx) => (
                                  <a
                                    key={`${proofUrl}-${idx}`}
                                    href={proofUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 text-xs text-black underline underline-offset-4"
                                  >
                                    <span>View proof link{slot.postProofUrls.length > 1 ? ` ${idx + 1}` : ''}</span>
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </a>
                                ))}
                            </div>
                          ) : null}

                          {/* Inline Published Content Submission Form */}
                          {isFormOpen && (
                            <form
                              onSubmit={(e) => handleSubmitContent(e, slot)}
                              className="pt-4 border-t border-neutral-200 space-y-4 max-w-xl"
                            >
                              <div className="space-y-1.5">
                                <label className="block text-xs font-medium text-black">
                                  Platform where you published
                                </label>
                                <select
                                  value={submitPlatform}
                                  onChange={(e) => setSubmitPlatform(e.target.value)}
                                  className="w-full min-h-[42px] bg-white border border-neutral-300 focus:border-black px-3 text-[13px] text-black outline-none"
                                >
                                  {platformOptions.map((pid) => (
                                    <option key={pid} value={pid}>
                                      {formatPlatformLabel(pid)}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              {!isScreenshotOnly && (
                                <div className="space-y-1.5">
                                  <label className="block text-xs font-medium text-black">
                                    Published post link
                                  </label>
                                  <input
                                    type="url"
                                    required
                                    value={submitPostUrl}
                                    onChange={(e) => setSubmitPostUrl(e.target.value)}
                                    placeholder="https://..."
                                    className="w-full min-h-[42px] bg-white border border-neutral-300 focus:border-black px-3 text-[13px] text-black placeholder:text-neutral-400 outline-none"
                                  />
                                </div>
                              )}

                              <div className="space-y-1.5">
                                <label className="block text-xs font-medium text-black">
                                  {isScreenshotOnly ? 'Proof screenshot URL' : 'Proof link (optional)'}
                                </label>
                                <input
                                  type="url"
                                  required={isScreenshotOnly}
                                  value={submitProofUrl}
                                  onChange={(e) => setSubmitProofUrl(e.target.value)}
                                  placeholder="https://..."
                                  className="w-full min-h-[42px] bg-white border border-neutral-300 focus:border-black px-3 text-[13px] text-black placeholder:text-neutral-400 outline-none"
                                />
                              </div>

                              {slot.campaignType === 'CREATOR_ORIGINAL' && (
                                <div className="space-y-1.5">
                                  <label className="block text-xs font-medium text-black">
                                    Original video asset URL
                                  </label>
                                  <input
                                    type="url"
                                    value={submitAssetUrl}
                                    onChange={(e) => setSubmitAssetUrl(e.target.value)}
                                    placeholder="https://..."
                                    className="w-full min-h-[42px] bg-white border border-neutral-300 focus:border-black px-3 text-[13px] text-black placeholder:text-neutral-400 outline-none"
                                  />
                                </div>
                              )}

                              <label className="flex items-start gap-2.5 text-xs text-neutral-700 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={submitDisclosure}
                                  onChange={(e) => setSubmitDisclosure(e.target.checked)}
                                  className="mt-0.5 w-4 h-4 accent-black shrink-0"
                                />
                                <span>
                                  I confirm this post includes the required disclosure hashtag (for example, #ad) where required by the campaign brief.
                                </span>
                              </label>

                              {submitFeedback && (
                                <p className="text-xs text-black border border-neutral-900 bg-neutral-50 px-3 py-2.5">
                                  {submitFeedback.message}
                                </p>
                              )}

                              <button
                                type="submit"
                                disabled={submitBusy}
                                className="min-h-[44px] px-6 bg-black text-white text-xs font-semibold hover:bg-neutral-800 disabled:bg-neutral-300 transition-colors cursor-pointer"
                              >
                                {submitBusy ? 'Submitting...' : 'Submit for verification'}
                              </button>
                            </form>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* =============================================================== */}
        {/* TAB 3: EARNINGS                                                 */}
        {/* =============================================================== */}
        {activeTab === 'earnings' && (
          <div className="space-y-6">
            {!isAuthenticated ? (
              <div className="py-12 border-y border-neutral-200 space-y-4">
                <h2 className="text-sm font-semibold text-black">Sign in required</h2>
                <p className="text-[13px] text-neutral-600 max-w-md leading-relaxed">
                  Log in to your Creator X account to view verified brand campaign earnings synced from UGC Africa.
                </p>
                <button
                  type="button"
                  onClick={() => openAuthModal('login')}
                  className="min-h-[44px] px-6 bg-black text-white text-xs font-semibold hover:bg-neutral-800 transition-colors cursor-pointer"
                >
                  Log in
                </button>
              </div>
            ) : earningsLoading ? (
              <div className="py-16 text-center text-xs text-neutral-500">
                Loading earnings from UGC Africa...
              </div>
            ) : earningsError ? (
              <div className="py-12 border-y border-neutral-200 space-y-3">
                <h2 className="text-sm font-semibold text-black">Earnings unavailable</h2>
                <p className="text-[13px] text-neutral-600 max-w-xl leading-relaxed">
                  {earningsError}
                </p>
                <button
                  type="button"
                  onClick={loadEarnings}
                  className="min-h-[40px] px-4 bg-black text-white text-xs font-semibold hover:bg-neutral-800 cursor-pointer"
                >
                  Try again
                </button>
              </div>
            ) : earnings ? (
              <>
                <dl className="grid grid-cols-2 sm:grid-cols-4 gap-y-5 gap-x-6 pb-6 border-b border-neutral-200">
                  <div>
                    <dt className="text-xs text-neutral-500">Pending earnings</dt>
                    <dd className="text-xl font-semibold text-black tabular-nums mt-1">
                      {formatMoney(earnings.pendingBalance, earnings.currency)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-neutral-500">Available balance</dt>
                    <dd className="text-xl font-semibold text-black tabular-nums mt-1">
                      {formatMoney(earnings.availableBalance, earnings.currency)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-neutral-500">Lifetime earned</dt>
                    <dd className="text-xl font-semibold text-black tabular-nums mt-1">
                      {formatMoney(earnings.lifetimeEarnings, earnings.currency)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-neutral-500">
                      {earnings.verifiedViews !== undefined ? 'Verified views' : 'Transfer minimum'}
                    </dt>
                    <dd className="text-xl font-semibold text-black tabular-nums mt-1">
                      {earnings.verifiedViews !== undefined
                        ? earnings.verifiedViews.toLocaleString()
                        : earnings.minimumTransfer !== null
                        ? formatMoney(earnings.minimumTransfer, earnings.currency)
                        : '—'}
                    </dd>
                  </div>
                </dl>

                <div className="space-y-2 text-[13px] text-neutral-600 leading-relaxed max-w-2xl">
                  <p>{earnings.holdWindowNote}</p>
                  {earnings.kycTier !== null && (
                    <p className="text-xs text-neutral-500 tabular-nums">
                      UGC Africa KYC tier: Tier {earnings.kycTier}
                      {earnings.preferredDestination ? (
                        <>
                          <span aria-hidden="true"> · </span>
                          Preferred destination: {earnings.preferredDestination}
                        </>
                      ) : null}
                    </p>
                  )}
                </div>

                {slots.length > 0 && (
                  <section className="pt-4 space-y-3">
                    <h3 className="text-sm font-semibold text-black">Earnings by campaign</h3>
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-neutral-200 text-neutral-500">
                          <th className="py-2 font-medium">Campaign</th>
                          <th className="py-2 font-medium hidden sm:table-cell">Status</th>
                          <th className="py-2 font-medium text-right hidden sm:table-cell">Views</th>
                          <th className="py-2 font-medium text-right">Pending</th>
                          <th className="py-2 font-medium text-right">Available</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-100 tabular-nums text-black">
                        {slots.map((s) => (
                          <tr key={s.id}>
                            <td className="py-3 pr-3 font-medium">{s.campaignTitle}</td>
                            <td className="py-3 pr-3 text-neutral-500 hidden sm:table-cell">
                              {formatSlotStatusLabel(s.status)}
                            </td>
                            <td className="py-3 pr-3 text-right hidden sm:table-cell">
                              {s.verifiedViews.toLocaleString()}
                            </td>
                            <td className="py-3 text-right">
                              {formatMoney(s.earningsPending, s.currency)}
                            </td>
                            <td className="py-3 text-right font-medium">
                              {formatMoney(s.earningsAvailable, s.currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </section>
                )}
              </>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
};
