import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, ChevronRight, RefreshCw } from 'lucide-react';
import { useCreatorX } from '../../services/creatorxState';
import { isAuthorizedAdminEmailClient } from '../../services/musicApi';
import {
  AdminMobileLedgerResponse,
  AdminMobileOrder,
  MOBILE_NETWORK_OPTIONS,
  MOBILE_OFFER_CATEGORIES,
  MobileApiError,
  MobileCatalogueResponse,
  MobileDataBundle,
  MobileDataOrder,
  MobileNetwork,
  MobileOfferCategory,
  MobileServiceStatus,
  PendingMobileCheckout,
  RecipientType,
  clearPendingMobileCheckout,
  createPendingCheckoutReference,
  fetchAdminMobileLedger,
  fetchMobileDataBundles,
  fetchMobileOrderDetail,
  fetchMobileServiceStatus,
  fetchMyMobileOrders,
  formatMobileNetworkLabel,
  formatMobileOrderStatusLabel,
  formatOfferCategoryLabel,
  formatTelecomPriceZar,
  formatZarCurrency,
  initiateMobileDataPurchase,
  loadPendingMobileCheckout,
  reconcileAdminMobileOrder,
  savePendingMobileCheckout,
  submitPayfastMobileCheckout,
  validateSouthAfricanMobileInput,
  verifyMobileOrder
} from '../../services/mobileApi';

type MobileScreenTab = 'buy' | 'history' | 'admin';
type PurchaseStage = 'select' | 'review' | 'confirmation';
type CategoryFilter = 'all' | MobileOfferCategory;

const NETWORK_MONOGRAMS: Record<MobileNetwork, string> = {
  VODACOM: 'VC',
  MTN: 'MTN',
  CELL_C: 'CC',
  TELKOM: 'TK'
};

function formatOrderTimestamp(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-ZA', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function getStatusTextClass(status?: string): string {
  switch ((status || '').toLowerCase()) {
    case 'successful':
      return 'text-[#0A0A0A] font-semibold';
    case 'processing':
      return 'text-[#2563EB] font-semibold';
    case 'failed':
      return 'text-[#DC2626] font-semibold';
    default:
      return 'text-neutral-700 font-medium';
  }
}

function getPromoStripClass(dealLabel?: string): string {
  const upper = String(dealLabel || '').trim().toUpperCase();
  if (!upper) return 'bg-transparent text-transparent';
  if (upper.includes('SUMMER') || upper.includes('PROMO')) {
    return 'bg-[#2563EB] text-white';
  }
  return 'bg-[#DC2626] text-white';
}

function resolveCardSublabel(offer: MobileDataBundle): string | null {
  if (offer.additionalData && offer.additionalData.trim()) {
    return offer.additionalData.trim();
  }
  const cleanName = String(offer.name || '').trim();
  const cleanAmount = String(offer.dataAllowance || '').trim();
  if (cleanName && cleanName.toUpperCase() !== cleanAmount.toUpperCase()) {
    const withoutAmount = cleanName
      .replace(cleanAmount, '')
      .replace(/^[\s\-·:]+/, '')
      .trim();
    if (withoutAmount && withoutAmount.length <= 24) {
      return withoutAmount;
    }
  }
  return null;
}

interface TelecomOfferCardProps {
  offer: MobileDataBundle;
  isSelected: boolean;
  onSelect: (offer: MobileDataBundle) => void;
}

const TelecomOfferCard: React.FC<TelecomOfferCardProps> = ({
  offer,
  isSelected,
  onSelect
}) => {
  const hasPromo = Boolean(offer.dealLabel && offer.dealLabel.trim());
  const subLabel = resolveCardSublabel(offer);
  const hasOriginalPrice =
    typeof offer.originalPriceZar === 'number' &&
    Number.isFinite(offer.originalPriceZar) &&
    offer.originalPriceZar > offer.priceZar;

  return (
    <button
      type="button"
      onClick={() => onSelect(offer)}
      aria-pressed={isSelected}
      data-offer-card={offer.bundleCode}
      className={`w-[138px] sm:w-[146px] h-[158px] shrink-0 rounded-[10px] bg-white overflow-hidden flex flex-col justify-between text-left transition-colors cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
        isSelected
          ? 'border-2 border-[#2563EB] shadow-[0_2px_10px_rgba(37,99,235,0.14)]'
          : 'border border-[#DDE3EE] hover:border-[#2563EB]'
      }`}
    >
      {/* Top Promotional Strip (fixed 22px height so card baselines align across mixed rows) */}
      <div
        className={`h-[22px] w-full shrink-0 px-2.5 flex items-center ${getPromoStripClass(
          offer.dealLabel
        )}`}
      >
        {hasPromo ? (
          <span className="text-[9.5px] font-bold uppercase tracking-[0.06em] leading-none truncate">
            {offer.dealLabel}
          </span>
        ) : (
          <span className="sr-only">Standard offer</span>
        )}
      </div>

      {/* Middle White Zone: Primary Data / Airtime Amount, Bonus Data, and Validity */}
      <div className="flex-1 min-h-0 w-full px-2.5 pt-1.5 pb-2 flex flex-col justify-between bg-white">
        <div className="min-w-0">
          <p className="text-[22px] font-bold tracking-[-0.025em] leading-[1.06] text-[#0A0A0A] tabular-nums truncate">
            {offer.dataAllowance}
          </p>
          {subLabel && (
            <p
              className={`mt-1 text-[11px] leading-[1.2] truncate ${
                offer.additionalData
                  ? 'font-semibold text-[#2563EB]'
                  : 'font-medium text-neutral-600'
              }`}
            >
              {subLabel}
            </p>
          )}
        </div>

        <p className="text-[10.5px] font-semibold uppercase tracking-[0.05em] leading-none text-neutral-500 truncate">
          {offer.validity}
        </p>
      </div>

      {/* Bottom Split-Tone Price Footer (44px) */}
      <div
        className={`h-[44px] w-full shrink-0 px-2.5 border-t flex items-center justify-between transition-colors ${
          isSelected
            ? 'bg-[#2563EB] border-[#2563EB] text-white'
            : 'bg-[#F3F5F9] border-[#E6EAF2] text-[#0A0A0A]'
        }`}
      >
        <div className="flex items-baseline min-w-0">
          <span className="text-[18px] font-bold tracking-[-0.02em] leading-none tabular-nums">
            {formatTelecomPriceZar(offer.priceZar)}
          </span>
          {hasOriginalPrice && (
            <span
              className={`ml-1.5 text-[11px] font-medium line-through leading-none tabular-nums truncate ${
                isSelected ? 'text-blue-100' : 'text-neutral-400'
              }`}
            >
              {formatTelecomPriceZar(offer.originalPriceZar)}
            </span>
          )}
        </div>
        {isSelected && <Check className="w-4 h-4 text-white shrink-0" strokeWidth={2.5} />}
      </div>
    </button>
  );
};

interface TelecomOfferCardSkeletonProps {
  loading?: boolean;
}

const TelecomOfferCardSkeleton: React.FC<TelecomOfferCardSkeletonProps> = ({
  loading = false
}) => {
  const pulseClass = loading ? 'animate-pulse' : '';
  return (
    <div
      aria-hidden="true"
      data-offer-card-empty="true"
      className="w-[138px] sm:w-[146px] h-[158px] shrink-0 rounded-[10px] border border-[#DDE3EE] bg-white overflow-hidden flex flex-col justify-between select-none"
    >
      {/* Top Promotional Zone (22px spacer matching live offer cards) */}
      <div className="h-[22px] w-full shrink-0 px-2.5 flex items-center bg-transparent" />

      {/* Middle White Zone: Amount, Sub-label & Validity placeholders */}
      <div className="flex-1 min-h-0 w-full px-2.5 pt-1.5 pb-2 flex flex-col justify-between bg-white">
        <div className="space-y-1.5">
          <div className={`h-[22px] w-14 rounded bg-[#F3F5F9] ${pulseClass}`} />
          <div className={`h-[12px] w-20 rounded bg-[#F3F5F9] ${pulseClass}`} />
        </div>
        <div className={`h-[10px] w-12 rounded bg-[#F3F5F9] ${pulseClass}`} />
      </div>

      {/* Bottom Split-Tone Price Footer (44px) */}
      <div className="h-[44px] w-full shrink-0 px-2.5 border-t border-[#E6EAF2] bg-[#F3F5F9] flex items-center justify-between">
        <div className={`h-[18px] w-12 rounded bg-[#E6EAF2] ${pulseClass}`} />
      </div>
    </div>
  );
};

export interface MobileDataScreenProps {
  adminMode?: boolean;
}

export const MobileDataScreen: React.FC<MobileDataScreenProps> = ({ adminMode = false }) => {
  const {
    currentUser,
    authSessionToken,
    setAuthSessionToken,
    authModalOpen,
    isAppInitializing,
    openAuthModal,
    setCurrentTab
  } = useCreatorX();
  const isAuthenticated = Boolean(currentUser && !currentUser.uid.startsWith('guest_'));
  const isAuthHydrating = isAppInitializing && (!isAuthenticated || !authSessionToken);
  const isAdminUser = isAuthenticated && isAuthorizedAdminEmailClient(currentUser?.email);

  const initialPendingRef = useRef<PendingMobileCheckout | null | undefined>(undefined);
  if (initialPendingRef.current === undefined) {
    const hasPayfastReturn =
      typeof window !== 'undefined' &&
      Boolean(new URLSearchParams(window.location.search).get('ref'));
    initialPendingRef.current = !adminMode && !hasPayfastReturn ? loadPendingMobileCheckout() : null;
  }
  const initialPending = initialPendingRef.current;

  const [activeTab, setActiveTab] = useState<MobileScreenTab>(adminMode ? 'admin' : 'buy');
  const [stage, setStage] = useState<PurchaseStage>(initialPending ? 'review' : 'select');

  // Step 1 & 2: Buying for & recipient cellphone number
  const [recipientType, setRecipientType] = useState<RecipientType>(
    initialPending?.recipientType || 'myself'
  );
  const [myNumber, setMyNumber] = useState<string>(() =>
    initialPending?.recipientType === 'myself'
      ? initialPending.recipientNumber
      : currentUser?.phone || ''
  );
  const [otherNumber, setOtherNumber] = useState<string>(() =>
    initialPending?.recipientType === 'someone_else' ? initialPending.recipientNumber : ''
  );
  const [phoneTouched, setPhoneTouched] = useState<boolean>(Boolean(initialPending));

  useEffect(() => {
    if (currentUser?.phone && !myNumber) {
      setMyNumber(currentUser.phone);
    }
  }, [currentUser?.phone, myNumber]);

  const activePhoneInput = recipientType === 'myself' ? myNumber : otherNumber;
  const phoneValidation = useMemo(
    () => validateSouthAfricanMobileInput(activePhoneInput),
    [activePhoneInput]
  );

  // Step 3 & 4: Network, category, Deals of the Day, and live offers
  const [serviceStatus, setServiceStatus] = useState<MobileServiceStatus | null>(null);
  const [selectedNetwork, setSelectedNetwork] = useState<MobileNetwork>(
    initialPending?.network || 'VODACOM'
  );
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('all');
  const [offers, setOffers] = useState<MobileDataBundle[]>([]);
  const [dealsOfTheDay, setDealsOfTheDay] = useState<MobileDataBundle[]>([]);
  const [supportedCategories, setSupportedCategories] = useState<MobileOfferCategory[]>([]);
  const [airtimeConfig, setAirtimeConfig] = useState<MobileCatalogueResponse['airtimeConfig']>(undefined);
  const [customAirtimeInput, setCustomAirtimeInput] = useState<string>('');
  const [offersLoading, setOffersLoading] = useState<boolean>(true);
  const [offersError, setOffersError] = useState<{ message: string; code?: string } | null>(null);
  const [dataCatalogueNotice, setDataCatalogueNotice] = useState<string | null>(null);
  const [selectedOffer, setSelectedOffer] = useState<MobileDataBundle | null>(
    initialPending?.bundle || null
  );

  // Step 5-8: Checkout & confirmation
  const [checkoutBusy, setCheckoutBusy] = useState<boolean>(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [checkoutReference, setCheckoutReference] = useState<string | null>(
    initialPending?.purchaseRef || null
  );
  const [awaitingAuthResume, setAwaitingAuthResume] = useState<boolean>(
    Boolean(initialPending?.continueAfterAuth)
  );
  const [confirmationOrder, setConfirmationOrder] = useState<MobileDataOrder | null>(null);
  const [returningRef, setReturningRef] = useState<string | null>(null);
  const [returningCancelled, setReturningCancelled] = useState<boolean>(false);
  const checkoutInFlightRef = useRef<boolean>(false);
  const autoResumedRef = useRef<string | null>(null);
  const authModalWasOpenForCheckoutRef = useRef<boolean>(false);

  // Step 9: Transaction history
  const [orders, setOrders] = useState<MobileDataOrder[]>([]);
  const [ordersLoading, setOrdersLoading] = useState<boolean>(false);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [historyFilter, setHistoryFilter] = useState<string>('all');
  const [selectedHistoryOrder, setSelectedHistoryOrder] = useState<MobileDataOrder | null>(null);
  const [verifyBusyRef, setVerifyBusyRef] = useState<string | null>(null);
  const [verifyMessage, setVerifyMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  // Admin: SIMcloud wallet, margin ledger & reconciliation (only reachable on protected admin route)
  const [adminLedger, setAdminLedger] = useState<AdminMobileLedgerResponse | null>(null);
  const [adminLoading, setAdminLoading] = useState<boolean>(false);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [adminForbidden, setAdminForbidden] = useState<boolean>(false);
  const [adminStatusFilter, setAdminStatusFilter] = useState<string>('all');
  const [adminTypeFilter, setAdminTypeFilter] = useState<string>('all');
  const [adminUncertainOnly, setAdminUncertainOnly] = useState<boolean>(false);
  const [adminSearch, setAdminSearch] = useState<string>('');
  const [adminBusyRef, setAdminBusyRef] = useState<string | null>(null);

  useEffect(() => {
    if (adminMode) {
      setActiveTab('admin');
      setAdminForbidden(false);
    } else {
      setActiveTab((prev) => (prev === 'admin' ? 'buy' : prev));
    }
  }, [adminMode]);

  const loadNetworkCatalogue = useCallback(async (network: MobileNetwork, clearSelection = false) => {
    setOffersLoading(true);
    setOffersError(null);
    setDataCatalogueNotice(null);
    if (clearSelection) {
      setSelectedOffer(null);
      setCustomAirtimeInput('');
    }
    try {
      const [statusData, catalogue] = await Promise.all([
        fetchMobileServiceStatus().catch(() => null),
        fetchMobileDataBundles(network)
      ]);
      if (statusData) {
        setServiceStatus(statusData);
      }
      setOffers(catalogue.bundles);
      setDealsOfTheDay(catalogue.dealsOfTheDay);
      setSupportedCategories(catalogue.supportedCategories);
      setAirtimeConfig(catalogue.airtimeConfig);
      setDataCatalogueNotice(
        catalogue.dataAvailable === false && catalogue.dataError ? catalogue.dataError : null
      );
      setSelectedCategory((prev) =>
        prev === 'all' || catalogue.supportedCategories.includes(prev) ? prev : 'all'
      );
      // Keep restored/selected offer synced with latest live catalogue price when available
      setSelectedOffer((prev) => {
        if (!prev || prev.network !== network || prev.productType === 'airtime') return prev;
        const freshMatch = catalogue.bundles.find((b) => b.bundleCode === prev.bundleCode);
        return freshMatch || prev;
      });
    } catch (err: any) {
      const message =
        err instanceof MobileApiError
          ? err.message
          : 'Unable to load live data and airtime offers right now.';
      const code = err instanceof MobileApiError ? err.code : undefined;
      setOffers([]);
      setDealsOfTheDay([]);
      setSupportedCategories([]);
      setAirtimeConfig(undefined);
      setDataCatalogueNotice(null);
      setOffersError({ message, code });
      fetchMobileServiceStatus()
        .then((s) => setServiceStatus(s))
        .catch(() => undefined);
    } finally {
      setOffersLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNetworkCatalogue(selectedNetwork, false);
  }, [selectedNetwork, loadNetworkCatalogue]);

  // Capture PayFast return URL parameters (?payment_status=...&ref=CXM-...)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const refParam = params.get('ref');
    const payStatusParam = params.get('payment_status');
    if (refParam) {
      clearPendingMobileCheckout();
      setAwaitingAuthResume(false);
      setReturningRef(refParam);
      setReturningCancelled(payStatusParam === 'cancelled');
      setActiveTab('buy');
      setStage('confirmation');
      try {
        window.history.replaceState({}, '', window.location.pathname || '/mobile');
      } catch {
        // ignore history error
      }
    }
  }, []);

  // Poll backend order verification when returning from PayFast or while processing
  useEffect(() => {
    if (!returningRef || isAuthHydrating || !isAuthenticated) return;
    let cancelled = false;
    let attempts = 0;

    const pollStatus = async () => {
      try {
        const detail = await fetchMobileOrderDetail(returningRef, authSessionToken);
        if (cancelled) return;
        setVerifyMessage(null);
        setConfirmationOrder(detail);

        if (detail.paymentStatus === 'paid' && (detail.status === 'processing' || detail.status === 'pending')) {
          const verified = await verifyMobileOrder(returningRef, authSessionToken).catch(() => detail);
          if (!cancelled) {
            setConfirmationOrder(verified);
          }
        }
      } catch (err: any) {
        if (!cancelled) {
          setVerifyMessage({
            kind: 'error',
            text: err instanceof MobileApiError ? err.message : 'Unable to check order status yet.'
          });
        }
      }
    };

    pollStatus();
    const timer = window.setInterval(() => {
      attempts += 1;
      if (attempts >= 6) {
        window.clearInterval(timer);
        return;
      }
      pollStatus();
    }, 4000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [returningRef, isAuthHydrating, isAuthenticated, authSessionToken]);

  const loadOrderHistory = useCallback(async () => {
    if (isAuthHydrating) return;
    if (!isAuthenticated) {
      setOrders([]);
      setOrdersError(null);
      return;
    }
    setOrdersLoading(true);
    setOrdersError(null);
    try {
      const list = await fetchMyMobileOrders(authSessionToken, historyFilter);
      setOrders(list);
    } catch (err: any) {
      const msg =
        err instanceof MobileApiError ? err.message : 'Unable to load transaction history.';
      setOrders([]);
      setOrdersError(msg);
    } finally {
      setOrdersLoading(false);
    }
  }, [isAuthHydrating, isAuthenticated, authSessionToken, historyFilter]);

  useEffect(() => {
    if (activeTab === 'history' && !isAuthHydrating) {
      loadOrderHistory();
    }
  }, [activeTab, isAuthHydrating, loadOrderHistory]);

  const loadAdminLedger = useCallback(async () => {
    if (!adminMode || isAuthHydrating || !isAuthenticated || !isAdminUser) {
      if (!isAuthHydrating) setAdminLedger(null);
      return;
    }
    setAdminLoading(true);
    setAdminError(null);
    setAdminForbidden(false);
    try {
      const ledger = await fetchAdminMobileLedger(authSessionToken, {
        status: adminStatusFilter,
        serviceType: adminTypeFilter,
        uncertainOnly: adminUncertainOnly,
        search: adminSearch
      });
      setAdminLedger(ledger);
    } catch (err: any) {
      if (err instanceof MobileApiError && (err.status === 401 || err.status === 403)) {
        setAdminForbidden(true);
        setAdminLedger(null);
        setAdminError(err.message);
      } else {
        setAdminError(err instanceof MobileApiError ? err.message : 'Unable to load admin ledger.');
      }
    } finally {
      setAdminLoading(false);
    }
  }, [adminMode, isAuthHydrating, isAuthenticated, isAdminUser, authSessionToken, adminStatusFilter, adminTypeFilter, adminUncertainOnly, adminSearch]);

  useEffect(() => {
    if (adminMode && activeTab === 'admin' && !isAuthHydrating && isAuthenticated && isAdminUser) {
      loadAdminLedger();
    }
  }, [adminMode, activeTab, isAuthHydrating, isAuthenticated, isAdminUser, loadAdminLedger]);

  const handleAdminReconcile = async (reference: string, retryFulfillment: boolean) => {
    if (!adminMode || !isAuthenticated || !isAdminUser) return;
    setAdminBusyRef(reference);
    setAdminError(null);
    try {
      const updated = await reconcileAdminMobileOrder(reference, { retryFulfillment }, authSessionToken);
      setAdminLedger((prev) =>
        prev
          ? {
              ...prev,
              orders: prev.orders.map((o) => (o.reference === updated.reference ? updated : o))
            }
          : prev
      );
      loadAdminLedger();
    } catch (err: any) {
      if (err instanceof MobileApiError && (err.status === 401 || err.status === 403)) {
        setAdminForbidden(true);
        setAdminLedger(null);
      }
      setAdminError(err instanceof MobileApiError ? err.message : 'Reconciliation failed.');
    } finally {
      setAdminBusyRef(null);
    }
  };

  const handlePhoneChange = (value: string) => {
    if (recipientType === 'myself') {
      setMyNumber(value);
    } else {
      setOtherNumber(value);
    }
    setCheckoutError(null);
  };

  const handleSelectNetwork = (network: MobileNetwork) => {
    if (network === selectedNetwork) return;
    setSelectedNetwork(network);
    setSelectedCategory('all');
    setSelectedOffer(null);
    setCustomAirtimeInput('');
    setCheckoutReference(null);
    clearPendingMobileCheckout();
    setCheckoutError(null);
  };

  const handlePickOffer = (offer: MobileDataBundle) => {
    setSelectedOffer(offer);
    setCheckoutReference(null);
    setCheckoutError(null);
  };

  const handleApplyCustomAirtime = () => {
    const min = airtimeConfig?.minAmountZar ?? 2;
    const max = airtimeConfig?.maxAmountZar ?? 999;
    const faceValue = Math.round(Number(customAirtimeInput) * 100) / 100;
    if (!Number.isFinite(faceValue) || faceValue < min || faceValue > max) {
      setCheckoutError(`Enter an airtime amount between R${min} and R${max}.`);
      return;
    }
    const marginPercent = airtimeConfig?.marginPercent ?? 0;
    const markupZar = airtimeConfig?.markupZar ?? 0;
    const selling = Math.max(
      faceValue,
      Math.round((faceValue * (1 + marginPercent / 100) + markupZar + Number.EPSILON) * 100) / 100
    );
    const labelAmt = faceValue % 1 === 0 ? `${faceValue}` : faceValue.toFixed(2);
    const customOffer: MobileDataBundle = {
      bundleCode: `airtime:${selectedNetwork}:${faceValue}`,
      network: selectedNetwork,
      name: `R${labelAmt} ${formatMobileNetworkLabel(selectedNetwork)} Airtime`,
      dataAllowance: `R${labelAmt}`,
      additionalData: `${formatMobileNetworkLabel(selectedNetwork)} Airtime`,
      validity: 'INSTANT',
      priceZar: selling,
      currency: 'ZAR',
      category: 'airtime',
      productType: 'airtime',
      isDealOfTheDay: false
    };
    setSelectedOffer(customOffer);
    setCheckoutReference(null);
    setCheckoutError(null);
  };

  const persistCurrentPendingCheckout = useCallback(
    (continueAfterAuth: boolean, refOverride?: string | null): PendingMobileCheckout | null => {
      if (!selectedOffer || !phoneValidation.valid || !phoneValidation.e164) return null;
      const purchaseRef = refOverride || checkoutReference || createPendingCheckoutReference();
      if (!checkoutReference) {
        setCheckoutReference(purchaseRef);
      }
      return savePendingMobileCheckout({
        purchaseRef,
        network: selectedNetwork,
        bundle: selectedOffer,
        recipientType,
        recipientNumber: phoneValidation.e164,
        amountZar: selectedOffer.priceZar,
        stage: 'review',
        continueAfterAuth,
        userId: currentUser?.uid && !currentUser.uid.startsWith('guest_') ? currentUser.uid : null
      });
    },
    [
      selectedOffer,
      phoneValidation.valid,
      phoneValidation.e164,
      checkoutReference,
      selectedNetwork,
      recipientType,
      currentUser?.uid
    ]
  );

  // Keep the review checkout preserved across refreshes until payment completes or user clears/backs out
  useEffect(() => {
    if (stage === 'review' && selectedOffer && phoneValidation.valid && phoneValidation.e164) {
      persistCurrentPendingCheckout(awaitingAuthResume);
    }
  }, [stage, selectedOffer, phoneValidation.valid, phoneValidation.e164, awaitingAuthResume, persistCurrentPendingCheckout]);

  const handleReviewOrder = () => {
    setPhoneTouched(true);
    setCheckoutError(null);
    if (!phoneValidation.valid) {
      setCheckoutError(phoneValidation.error || 'Enter a valid South African cellphone number.');
      return;
    }
    if (!selectedOffer) {
      setCheckoutError('Select a data bundle or airtime offer to continue.');
      return;
    }
    const nextRef = checkoutReference || createPendingCheckoutReference();
    setCheckoutReference(nextRef);
    persistCurrentPendingCheckout(false, nextRef);
    setStage('review');
  };

  const handleConfirmPayment = useCallback(async (fromAutoResume = false) => {
    if (!selectedOffer || !phoneValidation.valid || !phoneValidation.e164) return;
    if (isAuthHydrating) return;
    if (checkoutInFlightRef.current) return;

    const pendingRef = checkoutReference || createPendingCheckoutReference();
    if (!checkoutReference) {
      setCheckoutReference(pendingRef);
    }

    if (!isAuthenticated) {
      persistCurrentPendingCheckout(true, pendingRef);
      setAwaitingAuthResume(true);
      autoResumedRef.current = null;
      authModalWasOpenForCheckoutRef.current = true;
      openAuthModal('login');
      return;
    }

    // Check if preserved pending checkout belonged to a different signed-in account
    const existingPending = loadPendingMobileCheckout();
    let effectiveRef = pendingRef;
    if (
      existingPending?.userId &&
      currentUser?.uid &&
      existingPending.userId !== currentUser.uid
    ) {
      effectiveRef = createPendingCheckoutReference();
      setCheckoutReference(effectiveRef);
    }

    checkoutInFlightRef.current = true;
    setCheckoutBusy(true);
    setCheckoutError(null);
    // Clear auto-resume flag before dispatching so browser Back or retry cannot loop infinitely
    setAwaitingAuthResume(false);
    persistCurrentPendingCheckout(false, effectiveRef);

    try {
      const checkout = await initiateMobileDataPurchase(
        {
          network: selectedNetwork,
          bundleCode: selectedOffer.bundleCode,
          serviceType: selectedOffer.productType,
          airtimeAmountZar:
            selectedOffer.productType === 'airtime'
              ? Number(selectedOffer.bundleCode.split(':')[2]) || selectedOffer.priceZar
              : undefined,
          recipientNumber: phoneValidation.e164,
          recipientType,
          clientReference: effectiveRef
        },
        authSessionToken,
        (refreshedToken) => setAuthSessionToken(refreshedToken)
      );

      if (checkout.payfastEndpoint && checkout.payfast?.signature) {
        setConfirmationOrder(checkout.order);
        // Disable auto-resume right before leaving for PayFast hosted gateway
        savePendingMobileCheckout({
          purchaseRef: checkout.order.reference || effectiveRef,
          network: selectedNetwork,
          bundle: selectedOffer,
          recipientType,
          recipientNumber: phoneValidation.e164,
          amountZar: checkout.order.amountZar,
          stage: 'review',
          continueAfterAuth: false,
          userId: currentUser?.uid || null
        });
        submitPayfastMobileCheckout(checkout.payfastEndpoint, checkout.payfast);
        return;
      }

      clearPendingMobileCheckout();
      setConfirmationOrder(checkout.order);
      setStage('confirmation');
      loadOrderHistory();
    } catch (err: any) {
      if (err instanceof MobileApiError && (err.status === 401 || err.code === 'AUTH_REQUIRED')) {
        if (fromAutoResume) {
          // Break any potential checkout <-> sign-in loop
          setCheckoutError('Unable to verify your session for checkout. Please try signing in again.');
          persistCurrentPendingCheckout(false, effectiveRef);
        } else {
          persistCurrentPendingCheckout(true, effectiveRef);
          setAwaitingAuthResume(true);
          autoResumedRef.current = null;
          authModalWasOpenForCheckoutRef.current = true;
          setCheckoutError('Your session needs to be refreshed. Please sign in to continue.');
          openAuthModal('login', {
            error: 'Your Creator X session expired. Please sign in to continue to PayFast.'
          });
        }
      } else if (err instanceof MobileApiError && err.order) {
        clearPendingMobileCheckout();
        setConfirmationOrder(err.order);
        setStage('confirmation');
        loadOrderHistory();
      } else {
        setCheckoutError(
          err instanceof MobileApiError
            ? err.message
            : 'Unable to initiate PayFast checkout. No charge was made.'
        );
      }
    } finally {
      checkoutInFlightRef.current = false;
      setCheckoutBusy(false);
    }
  }, [
    selectedOffer,
    phoneValidation.valid,
    phoneValidation.e164,
    isAuthHydrating,
    checkoutReference,
    isAuthenticated,
    currentUser?.uid,
    persistCurrentPendingCheckout,
    openAuthModal,
    selectedNetwork,
    recipientType,
    authSessionToken,
    setAuthSessionToken,
    loadOrderHistory
  ]);

  // Automatically continue the preserved checkout to PayFast once right after successful authentication
  useEffect(() => {
    if (authModalOpen) {
      if (awaitingAuthResume) {
        authModalWasOpenForCheckoutRef.current = true;
      }
      return;
    }
    if (!awaitingAuthResume || isAuthHydrating || !isAuthenticated || stage !== 'review') return;
    if (!selectedOffer || !phoneValidation.valid || !phoneValidation.e164) return;
    if (!authSessionToken) return;

    const key = `${currentUser?.uid}:${checkoutReference || selectedOffer.bundleCode}`;
    if (autoResumedRef.current === key) return;
    autoResumedRef.current = key;
    authModalWasOpenForCheckoutRef.current = false;
    handleConfirmPayment(true);
  }, [
    authModalOpen,
    awaitingAuthResume,
    isAuthHydrating,
    isAuthenticated,
    stage,
    selectedOffer,
    phoneValidation.valid,
    phoneValidation.e164,
    authSessionToken,
    currentUser?.uid,
    checkoutReference,
    handleConfirmPayment
  ]);

  // If the customer dismissed the login modal without signing in, cancel auto-resume while keeping their review state
  useEffect(() => {
    if (!authModalOpen && authModalWasOpenForCheckoutRef.current && !isAuthenticated && awaitingAuthResume) {
      authModalWasOpenForCheckoutRef.current = false;
      setAwaitingAuthResume(false);
      persistCurrentPendingCheckout(false);
    }
  }, [authModalOpen, isAuthenticated, awaitingAuthResume, persistCurrentPendingCheckout]);

  const handleVerifyOrder = async (reference: string, isConfirmationContext: boolean) => {
    if (!isAuthenticated) {
      openAuthModal('login');
      return;
    }
    setVerifyBusyRef(reference);
    setVerifyMessage(null);
    try {
      const updated = await verifyMobileOrder(reference, authSessionToken);
      if (isConfirmationContext) {
        setConfirmationOrder(updated);
      } else {
        setSelectedHistoryOrder(updated);
        setOrders((prev) => prev.map((o) => (o.reference === updated.reference ? updated : o)));
      }
      setVerifyMessage({
        kind: 'ok',
        text:
          updated.paymentStatus !== 'paid'
            ? `Payment status: ${updated.paymentStatus.replace(/_/g, ' ')}. Delivery begins once PayFast confirms payment.`
            : `Delivery status: ${formatMobileOrderStatusLabel(updated.status)}.`
      });
    } catch (err: any) {
      setVerifyMessage({
        kind: 'error',
        text:
          err instanceof MobileApiError
            ? err.message
            : 'Unable to verify status with SIMcloud.'
      });
    } finally {
      setVerifyBusyRef(null);
    }
  };

  const handleResetPurchase = () => {
    clearPendingMobileCheckout();
    setStage('select');
    setSelectedOffer(null);
    setCheckoutReference(null);
    setAwaitingAuthResume(false);
    autoResumedRef.current = null;
    setCheckoutError(null);
    setConfirmationOrder(null);
    setReturningRef(null);
    setReturningCancelled(false);
    setVerifyMessage(null);
    setActiveTab('buy');
  };

  const visibleCategoriesToShow = useMemo(() => {
    if (offers.length === 0) return [];
    return MOBILE_OFFER_CATEGORIES.filter((c) => supportedCategories.includes(c.id));
  }, [offers.length, supportedCategories]);

  const groupedOffers = useMemo(() => {
    const categoriesToRender =
      selectedCategory === 'all'
        ? visibleCategoriesToShow
        : visibleCategoriesToShow.filter((c) => c.id === selectedCategory);

    return categoriesToRender
      .map((cat) => ({
        category: cat,
        items: offers.filter((o) => o.category === cat.id)
      }))
      .filter((group) => group.items.length > 0);
  }, [offers, selectedCategory, visibleCategoriesToShow]);

  const supplierDisconnected =
    offersError?.code === 'MOBILE_PROVIDER_NOT_CONFIGURED' ||
    offersError?.code === 'MOBILE_PROVIDER_MISCONFIGURED' ||
    (serviceStatus !== null && !serviceStatus.catalogueEndpointConfigured && offers.length === 0);

  const showStickyOrderBar = activeTab === 'buy' && stage === 'select' && selectedOffer !== null;

  return (
    <div className="w-full h-full flex flex-col bg-white text-[#0A0A0A] overflow-hidden">
      {/* Compact Sticky Top App Bar — Creator X CX Logo + Mobile Navigation (48px / 52px) */}
      <header className="shrink-0 z-20 bg-white border-b border-[#E6EAF2]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-[48px] sm:h-[52px] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setCurrentTab(adminMode ? 'mobile' : 'profile')}
              className="w-11 h-11 min-w-[44px] min-h-[44px] -ml-2.5 flex items-center justify-center text-[#0A0A0A] hover:bg-[#F3F5F9] rounded-lg transition-colors cursor-pointer shrink-0"
              aria-label={adminMode ? 'Back to Creator X Mobile' : 'Back to Creator X'}
            >
              <ArrowLeft className="w-5 h-5 stroke-[1.85]" />
            </button>
            <img
              src="/favicon.svg"
              alt="Creator X logo"
              className="w-6 h-6 sm:w-7 sm:h-7 rounded-md shrink-0"
            />
            <span className="text-[12px] sm:text-[13px] font-semibold text-[#2563EB] whitespace-nowrap truncate">
              Mobile
            </span>
          </div>

          <nav className="flex items-center gap-4 sm:gap-5 shrink-0" aria-label="Creator X Mobile navigation">
            <button
              type="button"
              onClick={() => {
                if (adminMode) {
                  setCurrentTab('mobile');
                  return;
                }
                setActiveTab('buy');
                setSelectedHistoryOrder(null);
                setVerifyMessage(null);
              }}
              className={`min-h-[44px] px-1 text-[13px] border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                !adminMode && activeTab === 'buy'
                  ? 'border-[#2563EB] text-[#0A0A0A] font-semibold'
                  : 'border-transparent text-neutral-500 hover:text-[#0A0A0A] font-medium'
              }`}
            >
              <span className="sm:hidden">Buy</span>
              <span className="hidden sm:inline">Buy Data & Airtime</span>
            </button>
            {!adminMode && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('history');
                  setVerifyMessage(null);
                }}
                className={`min-h-[44px] px-1 text-[13px] border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === 'history'
                    ? 'border-[#2563EB] text-[#0A0A0A] font-semibold'
                    : 'border-transparent text-neutral-500 hover:text-[#0A0A0A] font-medium'
                }`}
              >
                History
              </button>
            )}
          </nav>
        </div>
      </header>

      {/* Scrollable Storefront Canvas */}
      <div
        className={`flex-1 min-h-0 overflow-y-auto overflow-x-hidden ${
          showStickyOrderBar ? 'pb-6' : 'pb-[84px]'
        }`}
      >
        <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-5 pb-6">
          {activeTab === 'buy' ? (
            <>
              {/* Clean Commercial Service Header */}
              <div className="pb-4 border-b border-[#E6EAF2] flex flex-col sm:flex-row sm:items-end justify-between gap-1.5">
                <h1 className="text-[22px] sm:text-[26px] font-bold tracking-[-0.02em] text-[#0A0A0A] leading-tight">
                  Prepaid Data & Airtime
                </h1>
                <p className="text-[12.5px] sm:text-[13px] text-neutral-600">
                  Instant top-ups for Vodacom, MTN, Cell C, and Telkom
                </p>
              </div>

              {stage === 'select' && (
                <div className="pt-5 space-y-6">
                  {/* Step 1 & Step 2: Buying for & SA Cellphone Number */}
                  <section
                    className="grid grid-cols-1 md:grid-cols-2 gap-4 pb-5 border-b border-[#E6EAF2]"
                    aria-label="Recipient details"
                  >
                    <div>
                      <p className="text-[12.5px] font-bold uppercase tracking-[0.04em] text-[#0A0A0A] mb-2">
                        1. Who are you buying for?
                      </p>
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            setRecipientType('myself');
                            setCheckoutError(null);
                          }}
                          aria-pressed={recipientType === 'myself'}
                          className={`min-h-[46px] px-3.5 rounded-[10px] text-[13.5px] font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2 ${
                            recipientType === 'myself'
                              ? 'border-2 border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]'
                              : 'border border-[#DDE3EE] bg-white text-[#0A0A0A] hover:border-[#2563EB]'
                          }`}
                        >
                          {recipientType === 'myself' && (
                            <Check className="w-4 h-4 shrink-0" strokeWidth={2.5} />
                          )}
                          <span>Myself</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRecipientType('someone_else');
                            setCheckoutError(null);
                          }}
                          aria-pressed={recipientType === 'someone_else'}
                          className={`min-h-[46px] px-3.5 rounded-[10px] text-[13.5px] font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2 ${
                            recipientType === 'someone_else'
                              ? 'border-2 border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]'
                              : 'border border-[#DDE3EE] bg-white text-[#0A0A0A] hover:border-[#2563EB]'
                          }`}
                        >
                          {recipientType === 'someone_else' && (
                            <Check className="w-4 h-4 shrink-0" strokeWidth={2.5} />
                          )}
                          <span>Someone else</span>
                        </button>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="creatorx-mobile-phone"
                        className="block text-[12.5px] font-bold uppercase tracking-[0.04em] text-[#0A0A0A] mb-2"
                      >
                        2.{' '}
                        {recipientType === 'myself'
                          ? 'Your cellphone number'
                          : "Recipient's cellphone number"}
                      </label>
                      <input
                        id="creatorx-mobile-phone"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        value={activePhoneInput}
                        onChange={(e) => handlePhoneChange(e.target.value)}
                        onBlur={() => setPhoneTouched(true)}
                        placeholder="082 123 4567 or +27 82 123 4567"
                        className={`w-full min-h-[46px] px-3.5 py-2 rounded-[10px] text-[15px] text-[#0A0A0A] bg-white border transition-colors focus:outline-none tabular-nums ${
                          phoneTouched && !phoneValidation.valid
                            ? 'border-[#DC2626]'
                            : 'border-[#DDE3EE] focus:border-[#2563EB]'
                        }`}
                      />
                      {phoneTouched && !phoneValidation.valid ? (
                        <p className="mt-1.5 text-[12px] font-medium text-[#DC2626]">
                          {phoneValidation.error}
                        </p>
                      ) : phoneValidation.valid ? (
                        <p className="mt-1.5 text-[12px] text-[#2563EB] font-medium tabular-nums">
                          Verified SA number: {phoneValidation.formattedLocal} · {phoneValidation.e164}
                        </p>
                      ) : (
                        <p className="mt-1.5 text-[12px] text-neutral-500">
                          Enter a 10-digit South African number (06, 07, 08) or +27.
                        </p>
                      )}
                    </div>
                  </section>

                  {/* Step 3: Network Selector (Refresh button removed; catalogue updates automatically) */}
                  <section className="pb-5 border-b border-[#E6EAF2]" aria-labelledby="network-select-heading">
                    <div className="mb-2.5">
                      <h2
                        id="network-select-heading"
                        className="text-[12.5px] font-bold uppercase tracking-[0.04em] text-[#0A0A0A]"
                      >
                        3. Select a network
                      </h2>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {MOBILE_NETWORK_OPTIONS.map((net) => {
                        const isSelected = selectedNetwork === net.id;
                        return (
                          <button
                            key={net.id}
                            type="button"
                            onClick={() => handleSelectNetwork(net.id)}
                            aria-pressed={isSelected}
                            className={`min-h-[48px] px-3 rounded-[10px] text-[13.5px] font-semibold transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                              isSelected
                                ? 'border-2 border-[#2563EB] bg-[#EFF6FF] text-[#0A0A0A]'
                                : 'border border-[#DDE3EE] bg-white text-[#0A0A0A] hover:border-[#2563EB]'
                            }`}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <span
                                className={`w-7 h-7 rounded-md text-[10px] font-bold tracking-tight flex items-center justify-center shrink-0 ${
                                  isSelected
                                    ? 'bg-[#2563EB] text-white'
                                    : 'bg-[#F3F5F9] text-[#0A0A0A]'
                                }`}
                              >
                                {NETWORK_MONOGRAMS[net.id]}
                              </span>
                              <span className="truncate">{net.name}</span>
                            </span>
                            {isSelected && (
                              <Check className="w-4 h-4 text-[#2563EB] shrink-0" strokeWidth={2.5} />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  {/* Deals of the Day — Compact Commercial Offer Row (always keeps card layout visible) */}
                  <section aria-labelledby="deals-heading">
                    <div className="flex items-baseline justify-between mb-2.5">
                      <div className="flex items-baseline gap-2">
                        <h2 id="deals-heading" className="text-[15px] font-bold text-[#0A0A0A]">
                          Deals of the Day
                        </h2>
                        <span className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#DC2626]">
                          {formatMobileNetworkLabel(selectedNetwork)}
                        </span>
                      </div>
                      {dealsOfTheDay.length > 0 && (
                        <span className="text-[12px] text-neutral-500 tabular-nums">
                          {dealsOfTheDay.length}{' '}
                          {dealsOfTheDay.length === 1 ? 'deal' : 'deals'}
                        </span>
                      )}
                    </div>

                    {!offersLoading && dealsOfTheDay.length > 0 ? (
                      <div className="flex flex-nowrap gap-2.5 overflow-x-auto no-scrollbar -mx-4 px-4 pb-1 sm:mx-0 sm:px-0 md:flex-wrap">
                        {dealsOfTheDay.map((deal) => (
                          <TelecomOfferCard
                            key={`deal-${deal.bundleCode}`}
                            offer={deal}
                            isSelected={selectedOffer?.bundleCode === deal.bundleCode}
                            onSelect={handlePickOffer}
                          />
                        ))}
                      </div>
                    ) : (
                      <div className="flex flex-nowrap gap-2.5 overflow-x-auto no-scrollbar -mx-4 px-4 pb-1 sm:mx-0 sm:px-0 md:flex-wrap">
                        {[1, 2, 3].map((idx) => (
                          <TelecomOfferCardSkeleton key={`deal-empty-${idx}`} loading={offersLoading} />
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Step 4: Data & Airtime Offers — Permanently Preserves Card Layout Structure */}
                  <section className="pt-4 border-t border-[#E6EAF2]" aria-labelledby="offers-heading">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                      <h2
                        id="offers-heading"
                        className="text-[15px] font-bold text-[#0A0A0A]"
                      >
                        4. Select a {formatMobileNetworkLabel(selectedNetwork)} bundle or airtime amount
                      </h2>
                      {offers.length > 0 && (
                        <span className="text-[12px] text-neutral-500 tabular-nums">
                          {offers.length} live {offers.length === 1 ? 'offer' : 'offers'}
                        </span>
                      )}
                    </div>

                    {/* Category Filter Tabs (Rectangular 8px radius, zero pills) */}
                    {visibleCategoriesToShow.length > 0 && (
                      <div
                        className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-4 -mx-4 px-4 sm:mx-0 sm:px-0"
                        role="tablist"
                        aria-label="Offer categories"
                      >
                        <button
                          type="button"
                          role="tab"
                          aria-selected={selectedCategory === 'all'}
                          onClick={() => setSelectedCategory('all')}
                          className={`min-h-[40px] px-3.5 rounded-lg border text-[13px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                            selectedCategory === 'all'
                              ? 'border-[#2563EB] bg-[#2563EB] text-white'
                              : 'border-[#DDE3EE] bg-white text-[#0A0A0A] hover:border-[#2563EB]'
                          }`}
                        >
                          All offers
                        </button>
                        {visibleCategoriesToShow.map((cat) => (
                          <button
                            key={cat.id}
                            type="button"
                            role="tab"
                            aria-selected={selectedCategory === cat.id}
                            onClick={() => setSelectedCategory(cat.id)}
                            className={`min-h-[40px] px-3.5 rounded-lg border text-[13px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                              selectedCategory === cat.id
                                ? 'border-[#2563EB] bg-[#2563EB] text-white'
                                : 'border-[#DDE3EE] bg-white text-[#0A0A0A] hover:border-[#2563EB]'
                            }`}
                          >
                            {cat.label}
                          </button>
                        ))}
                      </div>
                    )}

                    {offersLoading || groupedOffers.length === 0 ? (
                      <div className="space-y-6">
                        <div>
                          <div className="flex items-baseline justify-between mb-2.5">
                            <h3 className="text-[13.5px] font-bold text-[#0A0A0A]">
                              Data bundles
                            </h3>
                          </div>
                          <div className="flex flex-nowrap gap-2.5 overflow-x-auto no-scrollbar -mx-4 px-4 pb-1 sm:mx-0 sm:px-0 md:flex-wrap">
                            {[1, 2, 3, 4].map((idx) => (
                              <TelecomOfferCardSkeleton
                                key={`data-empty-${idx}`}
                                loading={offersLoading}
                              />
                            ))}
                          </div>
                        </div>

                        <div>
                          <div className="flex items-baseline justify-between mb-2.5">
                            <h3 className="text-[13.5px] font-bold text-[#0A0A0A]">
                              Airtime
                            </h3>
                          </div>
                          <div className="flex flex-nowrap gap-2.5 overflow-x-auto no-scrollbar -mx-4 px-4 pb-1 sm:mx-0 sm:px-0 md:flex-wrap">
                            {[1, 2, 3, 4].map((idx) => (
                              <TelecomOfferCardSkeleton
                                key={`airtime-empty-${idx}`}
                                loading={offersLoading}
                              />
                            ))}
                          </div>
                        </div>

                        {offersError && !supplierDisconnected && (
                          <p className="text-[12px] font-medium text-[#DC2626]">
                            {offersError.message}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-6">
                        {dataCatalogueNotice && (
                          <p className="text-[12px] font-medium text-[#DC2626]">
                            Data bundles temporarily unavailable ({dataCatalogueNotice}). Airtime remains available below.
                          </p>
                        )}
                        {groupedOffers.map((group) => (
                          <div key={group.category.id}>
                            <div className="flex items-baseline justify-between mb-2.5">
                              <h3 className="text-[13.5px] font-bold text-[#0A0A0A]">
                                {group.category.label}
                              </h3>
                              <span className="text-[12px] text-neutral-500 tabular-nums">
                                {group.items.length} {group.items.length === 1 ? 'offer' : 'offers'}
                              </span>
                            </div>

                            {/* Horizontal Offer Card Row on Mobile / Clean Wrap on Desktop */}
                            <div className="flex flex-nowrap gap-2.5 overflow-x-auto no-scrollbar -mx-4 px-4 pb-1 sm:mx-0 sm:px-0 md:flex-wrap">
                              {group.items.map((offer) => (
                                <TelecomOfferCard
                                  key={offer.bundleCode}
                                  offer={offer}
                                  isSelected={selectedOffer?.bundleCode === offer.bundleCode}
                                  onSelect={handlePickOffer}
                                />
                              ))}
                            </div>

                            {/* Custom Airtime Input inside Airtime Category */}
                            {group.category.id === 'airtime' && airtimeConfig && (
                              <div className="mt-3.5 border border-[#DDE3EE] rounded-[10px] p-3.5 bg-[#F9FAFC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div className="min-w-0">
                                  <p className="text-[13px] font-semibold text-[#0A0A0A]">
                                    Custom {formatMobileNetworkLabel(selectedNetwork)} airtime amount
                                  </p>
                                  <p className="text-[12px] text-neutral-600">
                                    Enter any Rand value between R{airtimeConfig.minAmountZar} and R
                                    {airtimeConfig.maxAmountZar}
                                  </p>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <input
                                    type="number"
                                    min={airtimeConfig.minAmountZar}
                                    max={airtimeConfig.maxAmountZar}
                                    step="1"
                                    value={customAirtimeInput}
                                    onChange={(e) => {
                                      setCustomAirtimeInput(e.target.value);
                                      setCheckoutError(null);
                                    }}
                                    placeholder={`R${airtimeConfig.minAmountZar}–R${airtimeConfig.maxAmountZar}`}
                                    className="w-32 min-h-[44px] px-3 py-2 rounded-lg border border-[#DDE3EE] bg-white text-[14px] text-[#0A0A0A] tabular-nums focus:outline-none focus:border-[#2563EB]"
                                  />
                                  <button
                                    type="button"
                                    onClick={handleApplyCustomAirtime}
                                    className="min-h-[44px] px-4 rounded-lg border border-[#2563EB] text-[#2563EB] hover:bg-[#EFF6FF] text-[13px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                                  >
                                    Select Amount
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {checkoutError && (
                    <p className="text-[13px] font-medium text-[#DC2626]">{checkoutError}</p>
                  )}

                  {/* Inline prompt when no offer is selected yet */}
                  {!selectedOffer && (
                    <div className="pt-4 border-t border-[#E6EAF2] flex items-center justify-between gap-4">
                      <div>
                        <p className="text-[12px] text-neutral-500">Order summary</p>
                        <p className="text-[15px] font-bold text-[#0A0A0A] mt-0.5">
                          Select a data or airtime offer above
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled
                        className="min-h-[44px] px-5 rounded-lg bg-neutral-200 text-neutral-500 text-[13.5px] font-semibold cursor-not-allowed whitespace-nowrap"
                      >
                        Review Order
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Step 5 & 6: Review Order & Confirm Payment */}
              {stage === 'review' && selectedOffer && (
                <div className="pt-5 space-y-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-[18px] font-bold text-[#0A0A0A]">Review your order</h2>
                      <p className="text-[13px] text-neutral-600 mt-0.5">
                        Confirm the recipient number, network, and Rand total before paying.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAwaitingAuthResume(false);
                        persistCurrentPendingCheckout(false);
                        setStage('select');
                        setCheckoutError(null);
                      }}
                      className="min-h-[44px] px-2 text-[13px] font-semibold text-[#2563EB] hover:underline cursor-pointer"
                    >
                      Change
                    </button>
                  </div>

                  <dl className="border border-[#DDE3EE] rounded-[10px] divide-y divide-[#E6EAF2] px-4 bg-white">
                    <div className="py-3.5 flex items-center justify-between gap-4">
                      <dt className="text-[13px] text-neutral-600">Buying for</dt>
                      <dd className="text-[14px] font-semibold text-[#0A0A0A]">
                        {recipientType === 'myself' ? 'Myself' : 'Someone else'}
                      </dd>
                    </div>
                    <div className="py-3.5 flex items-center justify-between gap-4">
                      <dt className="text-[13px] text-neutral-600">Cellphone number</dt>
                      <dd className="text-[14px] font-semibold text-[#0A0A0A] tabular-nums text-right">
                        {phoneValidation.formattedLocal} · {phoneValidation.e164}
                      </dd>
                    </div>
                    <div className="py-3.5 flex items-center justify-between gap-4">
                      <dt className="text-[13px] text-neutral-600">Network</dt>
                      <dd className="text-[14px] font-semibold text-[#0A0A0A]">
                        {formatMobileNetworkLabel(selectedNetwork)}
                      </dd>
                    </div>
                    <div className="py-3.5 flex items-center justify-between gap-4">
                      <dt className="text-[13px] text-neutral-600">Category</dt>
                      <dd className="text-[14px] font-medium text-[#0A0A0A]">
                        {formatOfferCategoryLabel(selectedOffer.category)}
                      </dd>
                    </div>
                    <div className="py-3.5 flex items-center justify-between gap-4">
                      <dt className="text-[13px] text-neutral-600">Offer & validity</dt>
                      <dd className="text-[14px] font-semibold text-[#0A0A0A] text-right">
                        {selectedOffer.dataAllowance}
                        {selectedOffer.additionalData ? ` (${selectedOffer.additionalData})` : ''} ·{' '}
                        {selectedOffer.validity}
                      </dd>
                    </div>
                    <div className="py-4 flex items-center justify-between gap-4">
                      <dt className="text-[15px] font-bold text-[#0A0A0A]">Total price</dt>
                      <dd className="text-[20px] font-bold text-[#0A0A0A] tabular-nums">
                        {formatZarCurrency(selectedOffer.priceZar)}
                      </dd>
                    </div>
                  </dl>

                  {!isAuthenticated && (
                    <p className="text-[13px] text-neutral-700">
                      Sign in to your Creator X account to confirm payment and save this receipt in
                      your transaction history.
                    </p>
                  )}

                  {checkoutError && (
                    <p className="text-[13px] font-medium text-[#DC2626]">{checkoutError}</p>
                  )}

                  <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setAwaitingAuthResume(false);
                        persistCurrentPendingCheckout(false);
                        setStage('select');
                        setCheckoutError(null);
                      }}
                      className="min-h-[48px] px-5 py-3 rounded-lg border border-[#DDE3EE] text-[#0A0A0A] text-[14px] font-semibold hover:bg-[#F3F5F9] transition-colors cursor-pointer"
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      onClick={() => handleConfirmPayment(false)}
                      disabled={checkoutBusy || isAuthHydrating}
                      className="min-h-[48px] px-6 py-3 rounded-lg bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white text-[14px] font-semibold transition-colors cursor-pointer"
                    >
                      {checkoutBusy
                        ? 'Redirecting to PayFast...'
                        : isAuthHydrating
                        ? 'Verifying session...'
                        : isAuthenticated
                        ? `Confirm & Pay ${formatZarCurrency(selectedOffer.priceZar)}`
                        : 'Sign in to Confirm Payment'}
                    </button>
                  </div>
                </div>
              )}

              {/* Step 8 & 9: Transaction Confirmation (PayFast Return & SIMcloud Polling) */}
              {stage === 'confirmation' && (confirmationOrder || returningRef) && (
                <div className="pt-5 space-y-5">
                  {!confirmationOrder ? (
                    <div className="border border-[#DDE3EE] rounded-[10px] p-5 space-y-3 bg-white">
                      <p className="text-[14px] font-semibold text-[#0A0A0A]">
                        {returningCancelled
                          ? 'PayFast checkout was cancelled'
                          : `Checking order ${returningRef}...`}
                      </p>
                      <p className="text-[13px] text-neutral-600">
                        {isAuthHydrating
                          ? 'Restoring your Creator X session and checking your payment status.'
                          : !isAuthenticated
                          ? 'Sign in to view your live payment and SIMcloud delivery status.'
                          : returningCancelled
                          ? 'No mobile top-up was submitted because PayFast payment was not completed.'
                          : 'Confirming verified PayFast payment notification before dispatching your order.'}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {!isAuthHydrating && !isAuthenticated && (
                          <button
                            type="button"
                            onClick={() => openAuthModal('login')}
                            className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#2563EB] text-white text-[13px] font-semibold cursor-pointer"
                          >
                            Sign In
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleResetPurchase}
                          className="min-h-[44px] px-4 py-2.5 rounded-lg border border-[#DDE3EE] text-[#0A0A0A] text-[13px] font-semibold cursor-pointer"
                        >
                          Back to Creator X Mobile
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="pb-4 border-b border-[#E6EAF2]">
                        <p className={`text-[13px] ${getStatusTextClass(confirmationOrder.status)}`}>
                          {confirmationOrder.paymentStatus !== 'paid'
                            ? `Payment: ${confirmationOrder.paymentStatus.replace(/_/g, ' ')}`
                            : `Transaction ${formatMobileOrderStatusLabel(confirmationOrder.status)}`}
                        </p>
                        <h2 className="mt-1 text-[22px] font-bold text-[#0A0A0A]">
                          {confirmationOrder.bundleName}
                        </h2>
                        <p className="mt-1 text-[13px] text-neutral-600 tabular-nums">
                          Reference: {confirmationOrder.reference}
                        </p>
                      </div>

                      {confirmationOrder.paymentStatus === 'awaiting_payment' && (
                        <p className="text-[13px] text-[#2563EB] font-medium">
                          {returningCancelled
                            ? 'Checkout was cancelled on PayFast. No top-up was queued.'
                            : 'Waiting for PayFast ITN server confirmation before dispatching your recharge.'}
                        </p>
                      )}

                      {confirmationOrder.failureReason && (
                        <p className="text-[13px] text-[#DC2626] font-medium">
                          {confirmationOrder.failureReason}
                        </p>
                      )}

                      {verifyMessage && (
                        <p
                          className={`text-[13px] font-medium ${
                            verifyMessage.kind === 'error' ? 'text-[#DC2626]' : 'text-[#2563EB]'
                          }`}
                        >
                          {verifyMessage.text}
                        </p>
                      )}

                      <dl className="border border-[#DDE3EE] rounded-[10px] divide-y divide-[#E6EAF2] px-4 bg-white">
                        <div className="py-3 flex items-center justify-between gap-4">
                          <dt className="text-[13px] text-neutral-600">Network</dt>
                          <dd className="text-[14px] font-medium text-[#0A0A0A]">
                            {formatMobileNetworkLabel(confirmationOrder.network)}
                          </dd>
                        </div>
                        <div className="py-3 flex items-center justify-between gap-4">
                          <dt className="text-[13px] text-neutral-600">Recipient</dt>
                          <dd className="text-[14px] font-medium text-[#0A0A0A] tabular-nums">
                            {confirmationOrder.recipientLocal} · {confirmationOrder.recipientMsisdn}
                          </dd>
                        </div>
                        <div className="py-3 flex items-center justify-between gap-4">
                          <dt className="text-[13px] text-neutral-600">Amount</dt>
                          <dd className="text-[14px] font-bold text-[#0A0A0A] tabular-nums">
                            {formatZarCurrency(confirmationOrder.amountZar)}
                          </dd>
                        </div>
                        <div className="py-3 flex items-center justify-between gap-4">
                          <dt className="text-[13px] text-neutral-600">Payment status</dt>
                          <dd className="text-[14px] font-medium text-[#0A0A0A] capitalize">
                            {confirmationOrder.paymentStatus.replace(/_/g, ' ')}
                          </dd>
                        </div>
                        <div className="py-3 flex items-center justify-between gap-4">
                          <dt className="text-[13px] text-neutral-600">SIMcloud request ID</dt>
                          <dd className="text-[14px] font-medium text-[#0A0A0A] tabular-nums">
                            {confirmationOrder.simcloudRequestId ||
                              confirmationOrder.providerTransactionRef ||
                              'Pending verified payment'}
                          </dd>
                        </div>
                        <div className="py-3 flex items-center justify-between gap-4">
                          <dt className="text-[13px] text-neutral-600">Date</dt>
                          <dd className="text-[13px] text-neutral-800 tabular-nums">
                            {formatOrderTimestamp(confirmationOrder.createdAt)}
                          </dd>
                        </div>
                      </dl>

                      <div className="flex flex-wrap items-center gap-3">
                        {(confirmationOrder.status === 'pending' ||
                          confirmationOrder.status === 'processing') && (
                          <button
                            type="button"
                            onClick={() => handleVerifyOrder(confirmationOrder.reference, true)}
                            disabled={verifyBusyRef === confirmationOrder.reference}
                            className="min-h-[44px] px-4 py-2.5 rounded-lg border border-[#DDE3EE] text-[#0A0A0A] text-[13px] font-semibold hover:bg-[#F3F5F9] transition-colors cursor-pointer disabled:opacity-50"
                          >
                            {verifyBusyRef === confirmationOrder.reference
                              ? 'Checking status...'
                              : 'Check Status'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab('history');
                            setSelectedHistoryOrder(confirmationOrder);
                          }}
                          className="min-h-[44px] px-4 py-2.5 rounded-lg border border-[#DDE3EE] text-[#0A0A0A] text-[13px] font-semibold hover:bg-[#F3F5F9] transition-colors cursor-pointer"
                        >
                          View Transaction History
                        </button>
                        <button
                          type="button"
                          onClick={handleResetPurchase}
                          className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-[13px] font-semibold transition-colors cursor-pointer"
                        >
                          Buy Again
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </>
          ) : activeTab === 'history' ? (
            /* Transaction History Tab */
            <div className="space-y-6">
              <div className="pb-4 border-b border-[#E6EAF2] flex items-end justify-between gap-4">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#2563EB]">
                    Creator X Mobile
                  </p>
                  <h1 className="mt-0.5 text-[22px] sm:text-[24px] font-bold tracking-tight text-[#0A0A0A] leading-tight">
                    Transaction History
                  </h1>
                </div>
                {isAuthenticated && !selectedHistoryOrder && (
                  <button
                    type="button"
                    onClick={loadOrderHistory}
                    disabled={ordersLoading}
                    className="min-h-[44px] inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#2563EB] hover:text-blue-700 disabled:opacity-50 cursor-pointer shrink-0"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${ordersLoading ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                )}
              </div>

              {isAuthHydrating ? (
                <div className="border border-[#DDE3EE] rounded-[10px] p-5 bg-white">
                  <p className="text-[14px] font-medium text-neutral-700">
                    Loading your Creator X account session...
                  </p>
                </div>
              ) : !isAuthenticated ? (
                <div className="border border-[#DDE3EE] rounded-[10px] p-5 bg-white">
                  <p className="text-[15px] font-semibold text-[#0A0A0A]">
                    Sign in to view your Creator X Mobile purchases
                  </p>
                  <p className="mt-1 text-[13px] text-neutral-600">
                    Receipts, transaction references, and delivery statuses are saved to your Creator X
                    account.
                  </p>
                  <button
                    type="button"
                    onClick={() => openAuthModal('login')}
                    className="mt-4 min-h-[44px] px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-[13px] font-semibold transition-colors cursor-pointer"
                  >
                    Sign In
                  </button>
                </div>
              ) : selectedHistoryOrder ? (
                <div className="space-y-5">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedHistoryOrder(null);
                        setVerifyMessage(null);
                      }}
                      className="min-h-[44px] inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#2563EB] hover:underline cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>All Transactions</span>
                    </button>
                    <span className={`text-[13px] ${getStatusTextClass(selectedHistoryOrder.status)}`}>
                      {formatMobileOrderStatusLabel(selectedHistoryOrder.status)}
                    </span>
                  </div>

                  <div>
                    <h2 className="text-[20px] font-bold text-[#0A0A0A]">
                      {selectedHistoryOrder.bundleName}
                    </h2>
                    <p className="mt-1 text-[13px] text-neutral-600 tabular-nums">
                      Reference: {selectedHistoryOrder.reference}
                    </p>
                  </div>

                  {selectedHistoryOrder.failureReason && (
                    <p className="text-[13px] text-[#DC2626] font-medium">
                      {selectedHistoryOrder.failureReason}
                    </p>
                  )}

                  {verifyMessage && (
                    <p
                      className={`text-[13px] font-medium ${
                        verifyMessage.kind === 'error' ? 'text-[#DC2626]' : 'text-[#2563EB]'
                      }`}
                    >
                      {verifyMessage.text}
                    </p>
                  )}

                  <dl className="border border-[#DDE3EE] rounded-[10px] divide-y divide-[#E6EAF2] px-4 bg-white">
                    <div className="py-3 flex items-center justify-between gap-4">
                      <dt className="text-[13px] text-neutral-600">Network</dt>
                      <dd className="text-[14px] font-medium text-[#0A0A0A]">
                        {formatMobileNetworkLabel(selectedHistoryOrder.network)}
                      </dd>
                    </div>
                    <div className="py-3 flex items-center justify-between gap-4">
                      <dt className="text-[13px] text-neutral-600">Cellphone number</dt>
                      <dd className="text-[14px] font-medium text-[#0A0A0A] tabular-nums">
                        {selectedHistoryOrder.recipientLocal} · {selectedHistoryOrder.recipientMsisdn}
                      </dd>
                    </div>
                    <div className="py-3 flex items-center justify-between gap-4">
                      <dt className="text-[13px] text-neutral-600">Amount</dt>
                      <dd className="text-[14px] font-bold text-[#0A0A0A] tabular-nums">
                        {formatZarCurrency(selectedHistoryOrder.amountZar)}
                      </dd>
                    </div>
                    <div className="py-3 flex items-center justify-between gap-4">
                      <dt className="text-[13px] text-neutral-600">Supplier reference</dt>
                      <dd className="text-[14px] font-medium text-[#0A0A0A] tabular-nums">
                        {selectedHistoryOrder.providerTransactionRef || 'Not assigned yet'}
                      </dd>
                    </div>
                    <div className="py-3 flex items-center justify-between gap-4">
                      <dt className="text-[13px] text-neutral-600">Date</dt>
                      <dd className="text-[13px] text-neutral-800 tabular-nums">
                        {formatOrderTimestamp(selectedHistoryOrder.createdAt)}
                      </dd>
                    </div>
                  </dl>

                  {(selectedHistoryOrder.status === 'pending' ||
                    selectedHistoryOrder.status === 'processing') && (
                    <button
                      type="button"
                      onClick={() => handleVerifyOrder(selectedHistoryOrder.reference, false)}
                      disabled={verifyBusyRef === selectedHistoryOrder.reference}
                      className="min-h-[44px] px-5 py-2.5 rounded-lg border border-[#DDE3EE] text-[#0A0A0A] text-[13px] font-semibold hover:bg-[#F3F5F9] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {verifyBusyRef === selectedHistoryOrder.reference
                        ? 'Checking delivery status...'
                        : 'Check Delivery Status'}
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-5 overflow-x-auto no-scrollbar border-b border-[#E6EAF2]">
                    {[
                      { id: 'all', label: 'All' },
                      { id: 'pending', label: 'Pending' },
                      { id: 'processing', label: 'Processing' },
                      { id: 'successful', label: 'Successful' },
                      { id: 'failed', label: 'Failed' }
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setHistoryFilter(tab.id)}
                        className={`min-h-[44px] px-1 text-[13px] border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
                          historyFilter === tab.id
                            ? 'border-[#2563EB] text-[#0A0A0A] font-semibold'
                            : 'border-transparent text-neutral-500 hover:text-[#0A0A0A] font-medium'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {ordersLoading ? (
                    <div className="divide-y divide-[#E6EAF2] border-b border-[#E6EAF2]">
                      {[1, 2, 3].map((row) => (
                        <div key={row} className="py-4 flex items-center justify-between animate-pulse">
                          <div className="space-y-2">
                            <div className="h-4 w-40 bg-[#F3F5F9]" />
                            <div className="h-3 w-28 bg-[#F3F5F9]" />
                          </div>
                          <div className="h-4 w-20 bg-[#F3F5F9]" />
                        </div>
                      ))}
                    </div>
                  ) : ordersError ? (
                    <div className="py-6 border-b border-[#E6EAF2]">
                      <p className="text-[13px] text-[#DC2626] font-medium">{ordersError}</p>
                      <button
                        type="button"
                        onClick={loadOrderHistory}
                        className="mt-3 min-h-[44px] text-[13px] font-semibold text-[#2563EB] hover:underline cursor-pointer"
                      >
                        Retry
                      </button>
                    </div>
                  ) : orders.length === 0 ? (
                    <div className="py-8 border-b border-[#E6EAF2]">
                      <p className="text-[15px] font-semibold text-[#0A0A0A]">
                        No mobile purchases yet
                      </p>
                      <p className="mt-1 text-[13px] text-neutral-600">
                        Every data bundle and airtime purchase completed on Creator X Mobile is
                        saved here with your receipt reference.
                      </p>
                      <button
                        type="button"
                        onClick={handleResetPurchase}
                        className="mt-4 min-h-[44px] px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-[13px] font-semibold transition-colors cursor-pointer"
                      >
                        Buy Data or Airtime
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-[#E6EAF2] border-b border-[#E6EAF2]">
                      {orders.map((order) => (
                        <button
                          key={order.id}
                          type="button"
                          onClick={() => {
                            setSelectedHistoryOrder(order);
                            setVerifyMessage(null);
                          }}
                          className="w-full min-h-[64px] py-3.5 flex items-center justify-between gap-4 text-left hover:bg-[#F9FAFC] transition-colors cursor-pointer"
                        >
                          <div className="min-w-0">
                            <p className="text-[14px] font-semibold text-[#0A0A0A] truncate">
                              {formatMobileNetworkLabel(order.network)} · {order.bundleName}
                            </p>
                            <p className="mt-0.5 text-[12px] text-neutral-600 tabular-nums truncate">
                              {order.recipientLocal} · {order.reference}
                            </p>
                            <p className="mt-0.5 text-[12px] text-neutral-500 tabular-nums">
                              {formatOrderTimestamp(order.createdAt)}
                            </p>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <div className="text-right">
                              <p className="text-[14px] font-bold text-[#0A0A0A] tabular-nums">
                                {formatZarCurrency(order.amountZar)}
                              </p>
                              <p className={`text-[12px] mt-0.5 ${getStatusTextClass(order.status)}`}>
                                {formatMobileOrderStatusLabel(order.status)}
                              </p>
                            </div>
                            <ChevronRight className="w-4 h-4 text-neutral-400" />
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          ) : adminMode && activeTab === 'admin' ? (
            /* Protected Administrative Route (/admin/mobile): Strict Supabase Auth + Admin Verification */
            !isAuthenticated ? (
              <div className="border border-[#DDE3EE] rounded-[10px] p-6 bg-white space-y-3">
                <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#2563EB]">
                  Protected Administration
                </p>
                <h1 className="text-[20px] font-bold text-[#0A0A0A]">
                  Administrator Sign-In Required
                </h1>
                <p className="text-[13px] text-neutral-600">
                  Sign in with an authorized Creator X administrator account to view SIMcloud wallet balances, margin totals, and order reconciliation.
                </p>
                <div className="flex flex-wrap gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => openAuthModal('login')}
                    className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-[13px] font-semibold cursor-pointer"
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrentTab('mobile')}
                    className="min-h-[44px] px-4 py-2.5 rounded-lg border border-[#DDE3EE] text-[#0A0A0A] text-[13px] font-semibold hover:bg-[#F3F5F9] cursor-pointer"
                  >
                    Back to Creator X Mobile
                  </button>
                </div>
              </div>
            ) : !isAdminUser || adminForbidden ? (
              <div className="border border-[#DDE3EE] rounded-[10px] p-6 bg-white space-y-3">
                <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#DC2626]">
                  Access Denied
                </p>
                <h1 className="text-[20px] font-bold text-[#0A0A0A]">
                  Administrator Authorization Required
                </h1>
                <p className="text-[13px] text-neutral-600">
                  Your signed-in account does not have Creator X administrator permissions for this route.
                </p>
                <button
                  type="button"
                  onClick={() => setCurrentTab('mobile')}
                  className="min-h-[44px] px-4 py-2.5 rounded-lg border border-[#DDE3EE] text-[#0A0A0A] text-[13px] font-semibold hover:bg-[#F3F5F9] cursor-pointer"
                >
                  Back to Creator X Mobile
                </button>
              </div>
            ) : (
            <div className="space-y-6">
              <div className="pb-4 border-b border-[#E6EAF2] flex items-end justify-between gap-4">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#2563EB]">
                    Creator X Mobile · Admin
                  </p>
                  <h1 className="mt-0.5 text-[22px] sm:text-[24px] font-bold tracking-tight text-[#0A0A0A] leading-tight">
                    SIMcloud Wallet & Order Ledger
                  </h1>
                </div>
                <button
                  type="button"
                  onClick={loadAdminLedger}
                  disabled={adminLoading}
                  className="min-h-[44px] inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#2563EB] hover:text-blue-700 disabled:opacity-50 cursor-pointer shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${adminLoading ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              </div>

              {adminError && (
                <p className="text-[13px] font-medium text-[#DC2626]">{adminError}</p>
              )}

              {adminLedger?.alerts && adminLedger.alerts.length > 0 && (
                <div className="border border-[#FECACA] bg-[#FEF2F2] rounded-[10px] p-4 space-y-1.5">
                  <p className="text-[12px] font-bold uppercase tracking-[0.05em] text-[#DC2626]">
                    Action Required ({adminLedger.alerts.length})
                  </p>
                  {adminLedger.alerts.slice(0, 6).map((al, idx) => (
                    <p key={`${al.code}-${al.reference || idx}`} className="text-[12.5px] text-[#0A0A0A]">
                      {al.message}
                    </p>
                  ))}
                </div>
              )}

              {/* SIMcloud Wallet & Margin Overview */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="border border-[#DDE3EE] rounded-[10px] p-4 bg-white">
                  <p className="text-[12px] text-neutral-500">SIMcloud Wallet Float</p>
                  <p className="mt-1 text-[20px] font-bold text-[#0A0A0A] tabular-nums">
                    {adminLedger?.wallet
                      ? formatZarCurrency(adminLedger.wallet.balanceZar)
                      : 'Unavailable'}
                  </p>
                  <p className="mt-1 text-[11px] text-neutral-500 truncate">
                    {adminLedger?.wallet
                      ? `${adminLedger.wallet.name}${adminLedger.wallet.updatedAt ? ` · ${adminLedger.wallet.updatedAt}` : ''}`
                      : adminLedger?.walletError || 'Connecting...'}
                  </p>
                </div>
                <div className="border border-[#DDE3EE] rounded-[10px] p-4 bg-white">
                  <p className="text-[12px] text-neutral-500">Customer Revenue (Paid)</p>
                  <p className="mt-1 text-[20px] font-bold text-[#0A0A0A] tabular-nums">
                    {adminLedger ? formatZarCurrency(adminLedger.summary.totalSellingRevenueZar) : '—'}
                  </p>
                  <p className="mt-1 text-[11px] text-neutral-500 tabular-nums">
                    {adminLedger
                      ? `${adminLedger.summary.successfulCount} delivered · ${adminLedger.summary.processingCount} processing`
                      : '—'}
                  </p>
                </div>
                <div className="border border-[#DDE3EE] rounded-[10px] p-4 bg-white">
                  <p className="text-[12px] text-neutral-500">SIMcloud Supplier Cost</p>
                  <p className="mt-1 text-[20px] font-bold text-[#0A0A0A] tabular-nums">
                    {adminLedger ? formatZarCurrency(adminLedger.summary.totalSupplierCostZar) : '—'}
                  </p>
                  <p className="mt-1 text-[11px] text-neutral-500 tabular-nums">
                    Gross: {adminLedger ? formatZarCurrency(adminLedger.summary.totalGrossMarginZar) : '—'} · Net:{' '}
                    <span className="font-semibold text-[#2563EB]">
                      {adminLedger
                        ? formatZarCurrency(
                            adminLedger.summary.totalNetContributionZar ??
                              adminLedger.summary.totalGrossMarginZar
                          )
                        : '—'}
                    </span>
                  </p>
                </div>
                <div className="border border-[#DDE3EE] rounded-[10px] p-4 bg-white">
                  <p className="text-[12px] text-neutral-500">Exceptions & Pending</p>
                  <p className="mt-1 text-[20px] font-bold text-[#0A0A0A] tabular-nums">
                    {adminLedger
                      ? `${adminLedger.summary.failedCount} failed · ${adminLedger.summary.uncertainCount} uncertain`
                      : '—'}
                  </p>
                  <p className="mt-1 text-[11px] text-neutral-500 tabular-nums">
                    {adminLedger
                      ? `${adminLedger.summary.awaitingPaymentCount} awaiting PayFast${
                          adminLedger.summary.refundEscalationCount
                            ? ` · ${adminLedger.summary.refundEscalationCount} refund review`
                            : ''
                        }`
                      : '—'}
                  </p>
                </div>
              </div>

              {/* Admin Filters */}
              <div className="flex flex-wrap items-center gap-3 pb-2">
                <select
                  value={adminStatusFilter}
                  onChange={(e) => setAdminStatusFilter(e.target.value)}
                  aria-label="Filter admin orders by status"
                  className="min-h-[40px] px-3 rounded-lg border border-[#DDE3EE] bg-white text-[13px] text-[#0A0A0A]"
                >
                  <option value="all">All statuses</option>
                  <option value="pending">Pending</option>
                  <option value="processing">Processing</option>
                  <option value="successful">Successful</option>
                  <option value="failed">Failed</option>
                </select>
                <select
                  value={adminTypeFilter}
                  onChange={(e) => setAdminTypeFilter(e.target.value)}
                  aria-label="Filter admin orders by service type"
                  className="min-h-[40px] px-3 rounded-lg border border-[#DDE3EE] bg-white text-[13px] text-[#0A0A0A]"
                >
                  <option value="all">Data & Airtime</option>
                  <option value="data">Mobile Data</option>
                  <option value="airtime">Airtime</option>
                </select>
                <label className="inline-flex items-center gap-2 text-[13px] text-[#0A0A0A] cursor-pointer min-h-[40px]">
                  <input
                    type="checkbox"
                    checked={adminUncertainOnly}
                    onChange={(e) => setAdminUncertainOnly(e.target.checked)}
                  />
                  <span>Uncertain only</span>
                </label>
                <input
                  type="search"
                  value={adminSearch}
                  onChange={(e) => setAdminSearch(e.target.value)}
                  placeholder="Search ref, number, request ID..."
                  className="flex-1 min-w-[200px] min-h-[40px] px-3 rounded-lg border border-[#DDE3EE] bg-white text-[13px] text-[#0A0A0A] focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              {/* Admin Ledger Table */}
              {adminLoading && !adminLedger ? (
                <div className="border border-[#DDE3EE] rounded-[10px] p-6 text-[13px] text-neutral-600">
                  Loading SIMcloud ledger...
                </div>
              ) : !adminLedger || adminLedger.orders.length === 0 ? (
                <div className="border border-[#DDE3EE] rounded-[10px] p-6 text-[13px] text-neutral-600">
                  No mobile orders match your current filters.
                </div>
              ) : (
                <div className="divide-y divide-[#E6EAF2] border-t border-b border-[#E6EAF2]">
                  {adminLedger.orders.map((order: AdminMobileOrder) => {
                    const canRetry =
                      order.paymentStatus === 'paid' &&
                      !order.simcloudRequestId &&
                      !order.fulfillmentUncertain &&
                      order.status === 'failed';
                    return (
                      <div
                        key={order.id}
                        className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[14px] font-bold text-[#0A0A0A]">
                              {formatMobileNetworkLabel(order.network)} · {order.bundleName}
                            </span>
                            <span className={`text-[12px] ${getStatusTextClass(order.status)}`}>
                              {formatMobileOrderStatusLabel(order.status)}
                            </span>
                            {order.fulfillmentUncertain && (
                              <span className="text-[12px] font-semibold text-[#DC2626]">
                                · Reconcile required
                              </span>
                            )}
                          </div>
                          <p className="text-[12px] text-neutral-600 tabular-nums">
                            Ref: {order.reference} · Recipient: {order.recipientMsisdn} ·{' '}
                            {order.serviceType.toUpperCase()}
                          </p>
                          <p className="text-[12px] text-neutral-500 tabular-nums">
                            PayFast: {order.paymentStatus}
                            {order.payfastPaymentId ? ` (${order.payfastPaymentId})` : ''} · SIMcloud
                            req: {order.simcloudRequestId || '—'} ·{' '}
                            {formatOrderTimestamp(order.createdAt)}
                          </p>
                          {order.failureReason && (
                            <p className="text-[12px] text-[#DC2626]">{order.failureReason}</p>
                          )}
                        </div>

                        <div className="flex sm:flex-col items-start sm:items-end justify-between gap-2 shrink-0">
                          <div className="text-left sm:text-right tabular-nums">
                            <p className="text-[14px] font-bold text-[#0A0A0A]">
                              Sell: {formatZarCurrency(order.amountZar)}
                            </p>
                            <p className="text-[12px] text-neutral-600">
                              Cost: {formatZarCurrency(order.supplierCostZar)} · Margin:{' '}
                              <span className="font-semibold text-[#2563EB]">
                                {formatZarCurrency(order.grossMarginZar)}
                              </span>
                            </p>
                          </div>
                          {order.paymentStatus === 'paid' && (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleAdminReconcile(order.reference, false)}
                                disabled={adminBusyRef === order.reference}
                                className="min-h-[36px] px-3 rounded-lg border border-[#DDE3EE] text-[#0A0A0A] text-[12px] font-semibold hover:bg-[#F3F5F9] cursor-pointer disabled:opacity-50"
                              >
                                {adminBusyRef === order.reference ? 'Checking...' : 'Reconcile'}
                              </button>
                              {canRetry && (
                                <button
                                  type="button"
                                  onClick={() => handleAdminReconcile(order.reference, true)}
                                  disabled={adminBusyRef === order.reference}
                                  className="min-h-[36px] px-3 rounded-lg bg-[#2563EB] text-white text-[12px] font-semibold hover:bg-blue-700 cursor-pointer disabled:opacity-50"
                                >
                                  Retry
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            )
          ) : null}
        </div>
      </div>

      {/* Compact Sticky Order Summary Bar (sits cleanly above CreatorXBottomNav, only visible when an offer is selected) */}
      {showStickyOrderBar && selectedOffer && (
        <div className="shrink-0 z-30 border-t border-[#E6EAF2] bg-white pb-[calc(56px+env(safe-area-inset-bottom,0px))]">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 h-[58px] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#2563EB] truncate">
                {formatMobileNetworkLabel(selectedNetwork)} · {selectedOffer.validity}
              </p>
              <div className="flex items-baseline gap-2 min-w-0">
                <span className="text-[15px] font-bold text-[#0A0A0A] truncate">
                  {selectedOffer.dataAllowance}
                  {selectedOffer.additionalData ? ` ${selectedOffer.additionalData}` : ''}
                </span>
                <span className="text-[15px] font-bold text-[#0A0A0A] tabular-nums shrink-0">
                  · {formatTelecomPriceZar(selectedOffer.priceZar)}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={handleReviewOrder}
              className="min-h-[44px] px-5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-[13.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Review Order
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
