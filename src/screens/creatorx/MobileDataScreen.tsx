import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, ChevronRight, RefreshCw } from 'lucide-react';
import { useCreatorX } from '../../services/creatorxState';
import {
  MOBILE_NETWORK_OPTIONS,
  MOBILE_OFFER_CATEGORIES,
  MobileApiError,
  MobileDataBundle,
  MobileDataOrder,
  MobileNetwork,
  MobileOfferCategory,
  MobileServiceStatus,
  RecipientType,
  fetchMobileDataBundles,
  fetchMobileServiceStatus,
  fetchMyMobileOrders,
  formatMobileNetworkLabel,
  formatMobileOrderStatusLabel,
  formatOfferCategoryLabel,
  formatZarCurrency,
  initiateMobileDataPurchase,
  validateSouthAfricanMobileInput,
  verifyMobileOrder
} from '../../services/mobileApi';

type MobileScreenTab = 'buy' | 'history';
type PurchaseStage = 'select' | 'review' | 'confirmation';
type CategoryFilter = 'all' | MobileOfferCategory;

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
      return 'text-black font-semibold';
    case 'processing':
      return 'text-blue-600 font-semibold';
    case 'failed':
      return 'text-red-600 font-semibold';
    default:
      return 'text-neutral-700 font-medium';
  }
}

export const MobileDataScreen: React.FC = () => {
  const { currentUser, authSessionToken, openAuthModal, setCurrentTab } = useCreatorX();
  const isAuthenticated = Boolean(currentUser && !currentUser.uid.startsWith('guest_'));

  const [activeTab, setActiveTab] = useState<MobileScreenTab>('buy');
  const [stage, setStage] = useState<PurchaseStage>('select');

  // Step 1 & 2: Buying for & recipient cellphone number
  const [recipientType, setRecipientType] = useState<RecipientType>('myself');
  const [myNumber, setMyNumber] = useState<string>(() => currentUser?.phone || '');
  const [otherNumber, setOtherNumber] = useState<string>('');
  const [phoneTouched, setPhoneTouched] = useState<boolean>(false);

  // Sync user's saved phone into "Myself" field if user signs in and has not typed yet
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
  const [selectedNetwork, setSelectedNetwork] = useState<MobileNetwork>('VODACOM');
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('all');
  const [offers, setOffers] = useState<MobileDataBundle[]>([]);
  const [dealsOfTheDay, setDealsOfTheDay] = useState<MobileDataBundle[]>([]);
  const [supportedCategories, setSupportedCategories] = useState<MobileOfferCategory[]>([]);
  const [offersLoading, setOffersLoading] = useState<boolean>(true);
  const [offersError, setOffersError] = useState<{ message: string; code?: string } | null>(null);
  const [selectedOffer, setSelectedOffer] = useState<MobileDataBundle | null>(null);

  // Step 5-8: Checkout & confirmation
  const [checkoutBusy, setCheckoutBusy] = useState<boolean>(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [confirmationOrder, setConfirmationOrder] = useState<MobileDataOrder | null>(null);

  // Step 9: Transaction history
  const [orders, setOrders] = useState<MobileDataOrder[]>([]);
  const [ordersLoading, setOrdersLoading] = useState<boolean>(false);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [historyFilter, setHistoryFilter] = useState<string>('all');
  const [selectedHistoryOrder, setSelectedHistoryOrder] = useState<MobileDataOrder | null>(null);
  const [verifyBusyRef, setVerifyBusyRef] = useState<string | null>(null);
  const [verifyMessage, setVerifyMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const loadNetworkCatalogue = useCallback(async (network: MobileNetwork) => {
    setOffersLoading(true);
    setOffersError(null);
    setSelectedOffer(null);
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
      setSelectedCategory((prev) =>
        prev === 'all' || catalogue.supportedCategories.includes(prev) ? prev : 'all'
      );
    } catch (err: any) {
      const message =
        err instanceof MobileApiError
          ? err.message
          : 'Unable to load live data and airtime offers right now.';
      const code = err instanceof MobileApiError ? err.code : undefined;
      setOffers([]);
      setDealsOfTheDay([]);
      setSupportedCategories([]);
      setOffersError({ message, code });
      fetchMobileServiceStatus()
        .then((s) => setServiceStatus(s))
        .catch(() => undefined);
    } finally {
      setOffersLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNetworkCatalogue(selectedNetwork);
  }, [selectedNetwork, loadNetworkCatalogue]);

  const loadOrderHistory = useCallback(async () => {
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
  }, [isAuthenticated, authSessionToken, historyFilter]);

  useEffect(() => {
    if (activeTab === 'history') {
      loadOrderHistory();
    }
  }, [activeTab, loadOrderHistory]);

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
    setCheckoutError(null);
  };

  const handlePickOffer = (offer: MobileDataBundle) => {
    setSelectedOffer(offer);
    setCheckoutError(null);
  };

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
    setStage('review');
  };

  const handleConfirmPayment = async () => {
    if (!selectedOffer || !phoneValidation.valid || !phoneValidation.e164) return;
    if (!isAuthenticated) {
      openAuthModal('login');
      return;
    }
    setCheckoutBusy(true);
    setCheckoutError(null);
    try {
      const order = await initiateMobileDataPurchase(
        {
          network: selectedNetwork,
          bundleCode: selectedOffer.bundleCode,
          recipientNumber: phoneValidation.e164,
          recipientType
        },
        authSessionToken
      );
      setConfirmationOrder(order);
      setStage('confirmation');
      loadOrderHistory();
    } catch (err: any) {
      if (err instanceof MobileApiError && err.order) {
        setConfirmationOrder(err.order);
        setStage('confirmation');
        loadOrderHistory();
      } else {
        setCheckoutError(
          err instanceof MobileApiError
            ? err.message
            : 'Unable to process your payment. No charge was made.'
        );
      }
    } finally {
      setCheckoutBusy(false);
    }
  };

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
        text: `Status updated: ${formatMobileOrderStatusLabel(updated.status)}.`
      });
    } catch (err: any) {
      setVerifyMessage({
        kind: 'error',
        text:
          err instanceof MobileApiError
            ? err.message
            : 'Unable to verify status with the mobile supplier.'
      });
    } finally {
      setVerifyBusyRef(null);
    }
  };

  const handleResetPurchase = () => {
    setStage('select');
    setSelectedOffer(null);
    setCheckoutError(null);
    setConfirmationOrder(null);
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

  return (
    <div className="w-full h-full overflow-y-auto overflow-x-hidden bg-white text-black pb-24">
      {/* Sticky Top Navigation Bar — Creator X Logo + Creator X Mobile */}
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-xs border-b border-neutral-200">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setCurrentTab('profile')}
              className="w-11 h-11 min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center text-black hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer shrink-0"
              aria-label="Back to Creator X"
            >
              <ArrowLeft className="w-5 h-5 stroke-[1.75]" />
            </button>
            <img
              src="/favicon.svg"
              alt="Creator X logo"
              className="w-7 h-7 rounded-md shrink-0"
            />
            <div className="flex items-baseline gap-2 min-w-0">
              <span className="text-[14px] font-bold tracking-[0.06em] uppercase text-black whitespace-nowrap shrink-0">
                CREATOR <span className="text-red-600">X</span>
              </span>
              <span className="text-[13px] font-semibold text-blue-600 whitespace-nowrap truncate">
                Creator X Mobile
              </span>
            </div>
          </div>

          <nav className="flex items-center gap-5 shrink-0" aria-label="Creator X Mobile navigation">
            <button
              type="button"
              onClick={() => {
                setActiveTab('buy');
                setSelectedHistoryOrder(null);
                setVerifyMessage(null);
              }}
              className={`min-h-[44px] px-1 text-[13px] border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'buy'
                  ? 'border-blue-600 text-black font-semibold'
                  : 'border-transparent text-neutral-500 hover:text-black font-medium'
              }`}
            >
              Buy Data & Airtime
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('history');
                setVerifyMessage(null);
              }}
              className={`min-h-[44px] px-1 text-[13px] border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'history'
                  ? 'border-blue-600 text-black font-semibold'
                  : 'border-transparent text-neutral-500 hover:text-black font-medium'
              }`}
            >
              History
            </button>
          </nav>
        </div>
      </header>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-6 pb-10">
        {activeTab === 'buy' ? (
          <>
            {/* Service Header */}
            <div className="pb-5 border-b border-neutral-200 flex flex-col sm:flex-row sm:items-end justify-between gap-2">
              <div>
                <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-blue-600">
                  Creator X Mobile
                </p>
                <h1 className="mt-1 text-[24px] sm:text-[28px] font-bold tracking-tight text-black leading-tight">
                  Prepaid Data & Airtime
                </h1>
              </div>
              <p className="text-[13px] text-neutral-600">
                Fast top-ups across Vodacom, MTN, Cell C, and Telkom
              </p>
            </div>

            {stage === 'select' && (
              <div className="pt-6 space-y-7">
                {/* Deals of the Day Section */}
                <section aria-labelledby="deals-heading">
                  <div className="flex items-center justify-between mb-3">
                    <h2 id="deals-heading" className="text-[15px] font-bold text-black">
                      Deals of the Day
                    </h2>
                    <span className="text-[12px] text-neutral-500">
                      {formatMobileNetworkLabel(selectedNetwork)} offers
                    </span>
                  </div>

                  {offersLoading ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {[1, 2, 3].map((idx) => (
                        <div
                          key={idx}
                          className="h-[74px] border border-neutral-200 rounded-lg p-3 animate-pulse bg-neutral-50/60"
                        />
                      ))}
                    </div>
                  ) : dealsOfTheDay.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {dealsOfTheDay.map((deal) => {
                        const isPicked = selectedOffer?.bundleCode === deal.bundleCode;
                        return (
                          <button
                            key={`deal-${deal.bundleCode}`}
                            type="button"
                            onClick={() => handlePickOffer(deal)}
                            aria-pressed={isPicked}
                            className={`text-left rounded-lg border p-3.5 transition-colors cursor-pointer min-h-[76px] flex flex-col justify-between gap-2 ${
                              isPicked
                                ? 'border-blue-600 bg-blue-50/50'
                                : 'border-neutral-200 bg-white hover:border-blue-600'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="text-[15px] font-bold text-black truncate">
                                  {deal.dataAllowance}
                                </p>
                                <p className="text-[12px] text-neutral-600 mt-0.5 truncate">
                                  {deal.validity}
                                  {deal.dealLabel ? ` · ${deal.dealLabel}` : ''}
                                </p>
                              </div>
                              <div className="text-right shrink-0">
                                <p className="text-[15px] font-bold text-black tabular-nums">
                                  {formatZarCurrency(deal.priceZar)}
                                </p>
                                {deal.originalPriceZar && (
                                  <p className="text-[11px] text-neutral-400 line-through tabular-nums">
                                    {formatZarCurrency(deal.originalPriceZar)}
                                  </p>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center justify-between text-[12px]">
                              <span className="text-neutral-500">
                                {formatOfferCategoryLabel(deal.category)}
                              </span>
                              <span className="font-semibold text-blue-600">
                                {isPicked ? 'Selected' : 'Select'}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="border border-neutral-200 rounded-lg px-4 py-3.5 bg-white">
                      <p className="text-[13px] font-medium text-black">
                        {supplierDisconnected
                          ? 'Live supplier catalogue not connected yet'
                          : `No active Deals of the Day on ${formatMobileNetworkLabel(selectedNetwork)}`}
                      </p>
                      <p className="text-[12px] text-neutral-600 mt-0.5">
                        {supplierDisconnected
                          ? 'Verified daily deals and promotional bundles appear here once connected to our live mobile supplier.'
                          : 'Genuine carrier promotions appear here automatically whenever active for this network.'}
                      </p>
                    </div>
                  )}
                </section>

                {/* Step 1 & Step 2: Who are you buying for? + Cellphone Number */}
                <section className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2 border-t border-neutral-200">
                  <div>
                    <p className="text-[13px] font-semibold text-black mb-2.5">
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
                        className={`min-h-[48px] px-4 rounded-lg border text-[14px] font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2 ${
                          recipientType === 'myself'
                            ? 'border-blue-600 bg-blue-50/50 text-blue-600'
                            : 'border-neutral-200 bg-white text-black hover:border-neutral-400'
                        }`}
                      >
                        {recipientType === 'myself' && <Check className="w-4 h-4 shrink-0" />}
                        <span>Myself</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRecipientType('someone_else');
                          setCheckoutError(null);
                        }}
                        aria-pressed={recipientType === 'someone_else'}
                        className={`min-h-[48px] px-4 rounded-lg border text-[14px] font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2 ${
                          recipientType === 'someone_else'
                            ? 'border-blue-600 bg-blue-50/50 text-blue-600'
                            : 'border-neutral-200 bg-white text-black hover:border-neutral-400'
                        }`}
                      >
                        {recipientType === 'someone_else' && <Check className="w-4 h-4 shrink-0" />}
                        <span>Someone else</span>
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="creatorx-mobile-phone"
                      className="block text-[13px] font-semibold text-black mb-2.5"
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
                      className={`w-full min-h-[48px] px-3.5 py-2.5 rounded-lg text-[15px] text-black bg-white border transition-colors focus:outline-none tabular-nums ${
                        phoneTouched && !phoneValidation.valid
                          ? 'border-red-600'
                          : 'border-neutral-300 focus:border-blue-600'
                      }`}
                    />
                    {phoneTouched && !phoneValidation.valid ? (
                      <p className="mt-1.5 text-[12px] text-red-600">{phoneValidation.error}</p>
                    ) : phoneValidation.valid ? (
                      <p className="mt-1.5 text-[12px] text-neutral-600 tabular-nums">
                        Verified SA number: {phoneValidation.formattedLocal} · {phoneValidation.e164}
                      </p>
                    ) : (
                      <p className="mt-1.5 text-[12px] text-neutral-500">
                        Enter a 10-digit South African number (06, 07, 08) or +27.
                      </p>
                    )}
                  </div>
                </section>

                {/* Step 3: Network Selection */}
                <section className="pt-2 border-t border-neutral-200" aria-labelledby="network-select-heading">
                  <div className="flex items-center justify-between mb-2.5">
                    <h2 id="network-select-heading" className="text-[13px] font-semibold text-black">
                      3. Select a network
                    </h2>
                    <button
                      type="button"
                      onClick={() => loadNetworkCatalogue(selectedNetwork)}
                      disabled={offersLoading}
                      className="min-h-[40px] inline-flex items-center gap-1.5 text-[12px] font-semibold text-blue-600 hover:text-blue-700 disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${offersLoading ? 'animate-spin' : ''}`} />
                      <span>Refresh catalogue</span>
                    </button>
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
                          className={`min-h-[48px] px-4 rounded-lg border text-[14px] font-semibold transition-colors cursor-pointer flex items-center justify-between ${
                            isSelected
                              ? 'border-blue-600 bg-blue-50/50 text-blue-600'
                              : 'border-neutral-200 bg-white text-black hover:border-neutral-400'
                          }`}
                        >
                          <span>{net.name}</span>
                          {isSelected && <Check className="w-4 h-4 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Step 4: Data & Airtime Offers Organized by Category & Validity */}
                <section className="pt-2 border-t border-neutral-200" aria-labelledby="offers-heading">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                    <h2 id="offers-heading" className="text-[13px] font-semibold text-black">
                      4. Select a {formatMobileNetworkLabel(selectedNetwork)} bundle or airtime amount
                    </h2>
                  </div>

                  {/* Category Selector Bar — only shows supported categories once catalogue loads */}
                  {visibleCategoriesToShow.length > 0 && (
                    <div
                      className="flex items-center gap-2 overflow-x-auto pb-3"
                      role="tablist"
                      aria-label="Offer categories"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={selectedCategory === 'all'}
                        onClick={() => setSelectedCategory('all')}
                        className={`min-h-[40px] px-3.5 rounded-lg border text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                          selectedCategory === 'all'
                            ? 'border-blue-600 bg-blue-600 text-white'
                            : 'border-neutral-200 bg-white text-black hover:border-neutral-400'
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
                          className={`min-h-[40px] px-3.5 rounded-lg border text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                            selectedCategory === cat.id
                              ? 'border-blue-600 bg-blue-600 text-white'
                              : 'border-neutral-200 bg-white text-black hover:border-neutral-400'
                          }`}
                        >
                          {cat.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {offersLoading ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {[1, 2, 3, 4, 5, 6].map((idx) => (
                        <div
                          key={idx}
                          className="h-[74px] border border-neutral-200 rounded-lg p-3 animate-pulse bg-neutral-50/60"
                        />
                      ))}
                    </div>
                  ) : supplierDisconnected ? (
                    <div className="border border-neutral-200 rounded-lg p-4 bg-white">
                      <p className="text-[14px] font-semibold text-black">
                        {formatMobileNetworkLabel(selectedNetwork)} offers are awaiting supplier API connection
                      </p>
                      <p className="mt-1 text-[13px] text-neutral-600 leading-relaxed">
                        Creator X Mobile loads live Daily, Weekly, Monthly, Social data bundles, and
                        Airtime directly from our connected supplier catalogue. No placeholder prices
                        or invented products are shown.
                      </p>
                    </div>
                  ) : offersError ? (
                    <div className="border border-neutral-200 rounded-lg p-4 bg-white">
                      <p className="text-[13px] font-medium text-red-600">{offersError.message}</p>
                      <button
                        type="button"
                        onClick={() => loadNetworkCatalogue(selectedNetwork)}
                        className="mt-2 min-h-[40px] text-[13px] font-semibold text-blue-600 hover:underline cursor-pointer"
                      >
                        Retry loading offers
                      </button>
                    </div>
                  ) : groupedOffers.length === 0 ? (
                    <div className="border border-neutral-200 rounded-lg p-4 bg-white">
                      <p className="text-[13px] text-neutral-700">
                        No {formatMobileNetworkLabel(selectedNetwork)} products are currently
                        available from the supplier.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-6">
                      {groupedOffers.map((group) => (
                        <div key={group.category.id}>
                          <div className="flex items-baseline justify-between mb-2">
                            <h3 className="text-[13px] font-bold text-black">
                              {group.category.label}
                            </h3>
                            <span className="text-[12px] text-neutral-500 tabular-nums">
                              {group.items.length} {group.items.length === 1 ? 'offer' : 'offers'}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                            {group.items.map((offer) => {
                              const isPicked = selectedOffer?.bundleCode === offer.bundleCode;
                              return (
                                <button
                                  key={offer.bundleCode}
                                  type="button"
                                  onClick={() => handlePickOffer(offer)}
                                  aria-pressed={isPicked}
                                  className={`text-left rounded-lg border p-3 transition-colors cursor-pointer min-h-[72px] flex flex-col justify-between gap-1.5 ${
                                    isPicked
                                      ? 'border-blue-600 bg-blue-50/50'
                                      : 'border-neutral-200 bg-white hover:border-blue-600'
                                  }`}
                                >
                                  <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                      <p className="text-[14px] font-bold text-black truncate">
                                        {offer.dataAllowance}
                                      </p>
                                      <p className="text-[12px] text-neutral-600 mt-0.5 truncate">
                                        {offer.validity}
                                      </p>
                                    </div>
                                    <p className="text-[14px] font-bold text-black tabular-nums shrink-0">
                                      {formatZarCurrency(offer.priceZar)}
                                    </p>
                                  </div>
                                  <div className="flex items-center justify-between text-[12px] pt-0.5">
                                    <span className="text-neutral-500 truncate">{offer.name}</span>
                                    <span className="font-semibold text-blue-600 shrink-0 ml-2">
                                      {isPicked ? 'Selected' : 'Select'}
                                    </span>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {checkoutError && (
                  <p className="text-[13px] font-medium text-red-600">{checkoutError}</p>
                )}

                {/* Order Summary Action Bar */}
                <div className="pt-4 border-t border-neutral-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="text-[12px] text-neutral-500">
                      {selectedOffer
                        ? `${formatMobileNetworkLabel(selectedNetwork)} · ${selectedOffer.validity}`
                        : 'Order summary'}
                    </p>
                    <p className="text-[16px] font-bold text-black tabular-nums mt-0.5">
                      {selectedOffer
                        ? `${selectedOffer.dataAllowance} — ${formatZarCurrency(selectedOffer.priceZar)}`
                        : 'Select an offer above'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleReviewOrder}
                    disabled={!selectedOffer}
                    className="min-h-[48px] px-6 py-3 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-neutral-200 disabled:text-neutral-500 text-white text-[14px] font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    Review Order
                  </button>
                </div>
              </div>
            )}

            {/* Step 5 & 6: Review Order & Confirm Payment */}
            {stage === 'review' && selectedOffer && (
              <div className="pt-6 space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-[18px] font-bold text-black">Review your order</h2>
                    <p className="text-[13px] text-neutral-600 mt-0.5">
                      Confirm the recipient number, network, and Rand total before paying.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setStage('select');
                      setCheckoutError(null);
                    }}
                    className="min-h-[44px] text-[13px] font-semibold text-blue-600 hover:underline cursor-pointer"
                  >
                    Change
                  </button>
                </div>

                <dl className="border border-neutral-200 rounded-lg divide-y divide-neutral-200 px-4">
                  <div className="py-3.5 flex items-center justify-between gap-4">
                    <dt className="text-[13px] text-neutral-600">Buying for</dt>
                    <dd className="text-[14px] font-semibold text-black">
                      {recipientType === 'myself' ? 'Myself' : 'Someone else'}
                    </dd>
                  </div>
                  <div className="py-3.5 flex items-center justify-between gap-4">
                    <dt className="text-[13px] text-neutral-600">Cellphone number</dt>
                    <dd className="text-[14px] font-semibold text-black tabular-nums text-right">
                      {phoneValidation.formattedLocal} · {phoneValidation.e164}
                    </dd>
                  </div>
                  <div className="py-3.5 flex items-center justify-between gap-4">
                    <dt className="text-[13px] text-neutral-600">Network</dt>
                    <dd className="text-[14px] font-semibold text-black">
                      {formatMobileNetworkLabel(selectedNetwork)}
                    </dd>
                  </div>
                  <div className="py-3.5 flex items-center justify-between gap-4">
                    <dt className="text-[13px] text-neutral-600">Category</dt>
                    <dd className="text-[14px] font-medium text-black">
                      {formatOfferCategoryLabel(selectedOffer.category)}
                    </dd>
                  </div>
                  <div className="py-3.5 flex items-center justify-between gap-4">
                    <dt className="text-[13px] text-neutral-600">Offer & validity</dt>
                    <dd className="text-[14px] font-semibold text-black text-right">
                      {selectedOffer.name} · {selectedOffer.validity}
                    </dd>
                  </div>
                  <div className="py-4 flex items-center justify-between gap-4">
                    <dt className="text-[15px] font-bold text-black">Total price</dt>
                    <dd className="text-[20px] font-bold text-black tabular-nums">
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
                  <p className="text-[13px] font-medium text-red-600">{checkoutError}</p>
                )}

                <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setStage('select');
                      setCheckoutError(null);
                    }}
                    className="min-h-[48px] px-5 py-3 rounded-lg border border-neutral-300 text-black text-[14px] font-semibold hover:bg-neutral-50 transition-colors cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmPayment}
                    disabled={checkoutBusy}
                    className="min-h-[48px] px-6 py-3 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-[14px] font-semibold transition-colors cursor-pointer"
                  >
                    {checkoutBusy
                      ? 'Processing purchase...'
                      : isAuthenticated
                      ? `Confirm & Pay ${formatZarCurrency(selectedOffer.priceZar)}`
                      : 'Sign in to Confirm Payment'}
                  </button>
                </div>
              </div>
            )}

            {/* Step 8 & 9: Transaction Confirmation */}
            {stage === 'confirmation' && confirmationOrder && (
              <div className="pt-6 space-y-6">
                <div className="pb-4 border-b border-neutral-200">
                  <p className={`text-[13px] ${getStatusTextClass(confirmationOrder.status)}`}>
                    Transaction {formatMobileOrderStatusLabel(confirmationOrder.status)}
                  </p>
                  <h2 className="mt-1 text-[22px] font-bold text-black">
                    {confirmationOrder.bundleName}
                  </h2>
                  <p className="mt-1 text-[13px] text-neutral-600 tabular-nums">
                    Reference: {confirmationOrder.reference}
                  </p>
                </div>

                {confirmationOrder.failureReason && (
                  <p className="text-[13px] text-red-600 font-medium">
                    {confirmationOrder.failureReason}
                  </p>
                )}

                {verifyMessage && (
                  <p
                    className={`text-[13px] font-medium ${
                      verifyMessage.kind === 'error' ? 'text-red-600' : 'text-blue-600'
                    }`}
                  >
                    {verifyMessage.text}
                  </p>
                )}

                <dl className="border border-neutral-200 rounded-lg divide-y divide-neutral-200 px-4">
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-[13px] text-neutral-600">Network</dt>
                    <dd className="text-[14px] font-medium text-black">
                      {formatMobileNetworkLabel(confirmationOrder.network)}
                    </dd>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-[13px] text-neutral-600">Recipient</dt>
                    <dd className="text-[14px] font-medium text-black tabular-nums">
                      {confirmationOrder.recipientLocal} · {confirmationOrder.recipientMsisdn}
                    </dd>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-[13px] text-neutral-600">Amount</dt>
                    <dd className="text-[14px] font-bold text-black tabular-nums">
                      {formatZarCurrency(confirmationOrder.amountZar)}
                    </dd>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-[13px] text-neutral-600">Supplier reference</dt>
                    <dd className="text-[14px] font-medium text-black tabular-nums">
                      {confirmationOrder.providerTransactionRef || 'Pending assignment'}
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
                      className="min-h-[44px] px-4 py-2.5 rounded-lg border border-neutral-300 text-black text-[13px] font-semibold hover:bg-neutral-50 transition-colors cursor-pointer disabled:opacity-50"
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
                    className="min-h-[44px] px-4 py-2.5 rounded-lg border border-neutral-300 text-black text-[13px] font-semibold hover:bg-neutral-50 transition-colors cursor-pointer"
                  >
                    View Transaction History
                  </button>
                  <button
                    type="button"
                    onClick={handleResetPurchase}
                    className="min-h-[44px] px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[13px] font-semibold transition-colors cursor-pointer"
                  >
                    Buy Again
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          /* Transaction History Tab */
          <div className="space-y-6">
            <div className="pb-5 border-b border-neutral-200 flex items-end justify-between gap-4">
              <div>
                <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-blue-600">
                  Creator X Mobile
                </p>
                <h1 className="mt-1 text-[24px] font-bold tracking-tight text-black leading-tight">
                  Transaction History
                </h1>
              </div>
              {isAuthenticated && !selectedHistoryOrder && (
                <button
                  type="button"
                  onClick={loadOrderHistory}
                  disabled={ordersLoading}
                  className="min-h-[44px] inline-flex items-center gap-1.5 text-[13px] font-semibold text-blue-600 hover:text-blue-700 disabled:opacity-50 cursor-pointer shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${ordersLoading ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              )}
            </div>

            {!isAuthenticated ? (
              <div className="py-6 border border-neutral-200 rounded-lg p-5">
                <p className="text-[15px] font-semibold text-black">
                  Sign in to view your Creator X Mobile purchases
                </p>
                <p className="mt-1 text-[13px] text-neutral-600">
                  Receipts, transaction references, and delivery statuses are saved to your Creator X
                  account.
                </p>
                <button
                  type="button"
                  onClick={() => openAuthModal('login')}
                  className="mt-4 min-h-[44px] px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[13px] font-semibold transition-colors cursor-pointer"
                >
                  Sign In
                </button>
              </div>
            ) : selectedHistoryOrder ? (
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedHistoryOrder(null);
                      setVerifyMessage(null);
                    }}
                    className="min-h-[44px] inline-flex items-center gap-1.5 text-[13px] font-semibold text-blue-600 hover:underline cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>All Transactions</span>
                  </button>
                  <span className={`text-[13px] ${getStatusTextClass(selectedHistoryOrder.status)}`}>
                    {formatMobileOrderStatusLabel(selectedHistoryOrder.status)}
                  </span>
                </div>

                <div>
                  <h2 className="text-[20px] font-bold text-black">
                    {selectedHistoryOrder.bundleName}
                  </h2>
                  <p className="mt-1 text-[13px] text-neutral-600 tabular-nums">
                    Reference: {selectedHistoryOrder.reference}
                  </p>
                </div>

                {selectedHistoryOrder.failureReason && (
                  <p className="text-[13px] text-red-600 font-medium">
                    {selectedHistoryOrder.failureReason}
                  </p>
                )}

                {verifyMessage && (
                  <p
                    className={`text-[13px] font-medium ${
                      verifyMessage.kind === 'error' ? 'text-red-600' : 'text-blue-600'
                    }`}
                  >
                    {verifyMessage.text}
                  </p>
                )}

                <dl className="border border-neutral-200 rounded-lg divide-y divide-neutral-200 px-4">
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-[13px] text-neutral-600">Network</dt>
                    <dd className="text-[14px] font-medium text-black">
                      {formatMobileNetworkLabel(selectedHistoryOrder.network)}
                    </dd>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-[13px] text-neutral-600">Cellphone number</dt>
                    <dd className="text-[14px] font-medium text-black tabular-nums">
                      {selectedHistoryOrder.recipientLocal} · {selectedHistoryOrder.recipientMsisdn}
                    </dd>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-[13px] text-neutral-600">Amount</dt>
                    <dd className="text-[14px] font-bold text-black tabular-nums">
                      {formatZarCurrency(selectedHistoryOrder.amountZar)}
                    </dd>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-[13px] text-neutral-600">Supplier reference</dt>
                    <dd className="text-[14px] font-medium text-black tabular-nums">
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
                    className="min-h-[44px] px-5 py-2.5 rounded-lg border border-neutral-300 text-black text-[13px] font-semibold hover:bg-neutral-50 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {verifyBusyRef === selectedHistoryOrder.reference
                      ? 'Checking delivery status...'
                      : 'Check Delivery Status'}
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="flex items-center gap-5 overflow-x-auto border-b border-neutral-200">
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
                          ? 'border-blue-600 text-black font-semibold'
                          : 'border-transparent text-neutral-500 hover:text-black font-medium'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {ordersLoading ? (
                  <div className="divide-y divide-neutral-200 border-b border-neutral-200">
                    {[1, 2, 3].map((row) => (
                      <div key={row} className="py-4 flex items-center justify-between animate-pulse">
                        <div className="space-y-2">
                          <div className="h-4 w-40 bg-neutral-100" />
                          <div className="h-3 w-28 bg-neutral-100" />
                        </div>
                        <div className="h-4 w-20 bg-neutral-100" />
                      </div>
                    ))}
                  </div>
                ) : ordersError ? (
                  <div className="py-6 border-b border-neutral-200">
                    <p className="text-[13px] text-red-600 font-medium">{ordersError}</p>
                    <button
                      type="button"
                      onClick={loadOrderHistory}
                      className="mt-3 min-h-[44px] text-[13px] font-semibold text-blue-600 hover:underline cursor-pointer"
                    >
                      Retry
                    </button>
                  </div>
                ) : orders.length === 0 ? (
                  <div className="py-8 border-b border-neutral-200">
                    <p className="text-[15px] font-semibold text-black">
                      No mobile purchases yet
                    </p>
                    <p className="mt-1 text-[13px] text-neutral-600">
                      Every data bundle and airtime purchase completed on Creator X Mobile is
                      saved here with your receipt reference.
                    </p>
                    <button
                      type="button"
                      onClick={handleResetPurchase}
                      className="mt-4 min-h-[44px] px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[13px] font-semibold transition-colors cursor-pointer"
                    >
                      Buy Data or Airtime
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-neutral-200 border-b border-neutral-200">
                    {orders.map((order) => (
                      <button
                        key={order.id}
                        type="button"
                        onClick={() => {
                          setSelectedHistoryOrder(order);
                          setVerifyMessage(null);
                        }}
                        className="w-full min-h-[64px] py-3.5 flex items-center justify-between gap-4 text-left hover:bg-neutral-50 transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="text-[14px] font-semibold text-black truncate">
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
                            <p className="text-[14px] font-bold text-black tabular-nums">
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
        )}
      </div>
    </div>
  );
};
