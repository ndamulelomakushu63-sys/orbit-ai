import React, { useState, useEffect } from 'react';
import {
  X,
  ArrowRight,
  CheckCircle2,
  Clock,
  AlertCircle,
  ShieldCheck,
  Landmark
} from 'lucide-react';
import { useCreatorX } from '../../../services/creatorxState';
import { CreatorVideo } from '../../../types';
import {
  MONETIZATION_TIERS,
  MonetizationTierConfig,
  DEFAULT_MONETIZATION_TIER_ID
} from '../../../config/monetizationConfig';
import { formatCurrency } from '../../../utils/formatCurrency';

interface MonetizationModalProps {
  isOpen: boolean;
  onClose: () => void;
  creatorVideos: CreatorVideo[];
  followersCount: number;
  initialTab?: 'eligibility' | 'earnings' | 'rewards';
}

export const MonetizationModal: React.FC<MonetizationModalProps> = ({
  isOpen,
  onClose,
  creatorVideos,
  followersCount,
  initialTab = 'eligibility'
}) => {
  const {
    currentUser,
    competitions,
    competitionEntries,
    monetizationData,
    applyForMonetization,
    requestMonetizationPayout,
    setCurrentTab
  } = useCreatorX();

  const [activeTab, setActiveTab] = useState<'eligibility' | 'earnings' | 'rewards'>(initialTab);
  const [selectedTierId, setSelectedTierId] = useState<string>(DEFAULT_MONETIZATION_TIER_ID);
  const activeTier: MonetizationTierConfig =
    MONETIZATION_TIERS[selectedTierId] || MONETIZATION_TIERS[DEFAULT_MONETIZATION_TIER_ID];

  const [isAgeVerified, setIsAgeVerified] = useState<boolean>(true);
  const [accountStanding] = useState<'good' | 'warning'>('good');

  const [isSubmittingApp, setIsSubmittingApp] = useState<boolean>(false);
  const [applicationMessage, setApplicationMessage] = useState<string | null>(null);

  // Withdrawal form state
  const [showWithdrawalForm, setShowWithdrawalForm] = useState<boolean>(false);
  const [withdrawAmount, setWithdrawAmount] = useState<string>('');
  const [payoutMethod, setPayoutMethod] = useState<'bank_transfer' | 'payfast' | 'paypal'>('bank_transfer');
  const [bankName, setBankName] = useState<string>('');
  const [accountNumber, setAccountNumber] = useState<string>('');
  const [isSubmittingWithdrawal, setIsSubmittingWithdrawal] = useState<boolean>(false);
  const [withdrawalSuccess, setWithdrawalSuccess] = useState<string | null>(null);
  const [withdrawalError, setWithdrawalError] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, isOpen]);

  if (!isOpen) return null;

  const realCreatorVideos = creatorVideos.filter((v) => !v.isSample);
  const actual30DayViews = realCreatorVideos.reduce((acc, v) => acc + (v.viewsCount || 0), 0);
  const actualOriginalVideos = realCreatorVideos.length;
  const actualFollowers = followersCount;

  const followersProgress = Math.min(100, Math.round((actualFollowers / activeTier.minFollowers) * 100));
  const viewsProgress = Math.min(100, Math.round((actual30DayViews / activeTier.minViews30Days) * 100));
  const videosProgress = Math.min(100, Math.round((actualOriginalVideos / activeTier.minOriginalVideos) * 100));

  const hasMetFollowers = actualFollowers >= activeTier.minFollowers;
  const hasMetViews = actual30DayViews >= activeTier.minViews30Days;
  const hasMetVideos = actualOriginalVideos >= activeTier.minOriginalVideos;
  const isFullyEligible = hasMetFollowers && hasMetViews && hasMetVideos && isAgeVerified && accountStanding === 'good';

  const availableBalance = monetizationData.verifiedEarnings;
  const pendingEarnings = monetizationData.earningsHistory
    .filter((item) => item.status === 'processing' && item.amount > 0)
    .reduce((sum, item) => sum + item.amount, 0);
  const lifetimeWithdrawn = monetizationData.earningsHistory
    .filter((item) => item.amount < 0)
    .reduce((sum, item) => sum + Math.abs(item.amount), 0);
  const totalLifetimeEarnings = availableBalance + pendingEarnings + lifetimeWithdrawn;
  const withdrawableBalance = Math.max(0, availableBalance);

  const tournamentPrizesWon = monetizationData.earningsHistory
    .filter((tx) => tx.amount > 0 && tx.source.toLowerCase().includes('arena'))
    .reduce((sum, tx) => sum + tx.amount, 0);

  const ownEntries = currentUser
    ? competitionEntries.filter(
        (e) => e.creatorId === currentUser.uid || (currentUser.username && e.creatorUsername === currentUser.username)
      )
    : [];

  const isAppSubmitted = monetizationData.status === 'application_pending' || monetizationData.status === 'approved';

  const handleWithdrawalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setWithdrawalError(null);
    setWithdrawalSuccess(null);

    const amt = parseFloat(withdrawAmount);
    if (isNaN(amt) || amt <= 0) {
      setWithdrawalError('Enter a valid payout amount.');
      return;
    }
    if (amt < activeTier.minWithdrawalAmount) {
      setWithdrawalError(`Minimum withdrawal is ${formatCurrency(activeTier.minWithdrawalAmount, activeTier.currencySymbol)}.`);
      return;
    }
    if (amt > availableBalance) {
      setWithdrawalError('Insufficient available balance.');
      return;
    }

    setIsSubmittingWithdrawal(true);
    try {
      const res = await requestMonetizationPayout(amt, payoutMethod, `${bankName.trim()} • ${accountNumber.trim()}`);
      if (!res.success) {
        setWithdrawalError(res.message);
        return;
      }

      setWithdrawalSuccess(res.message);
      setWithdrawAmount('');
      setShowWithdrawalForm(false);
    } finally {
      setIsSubmittingWithdrawal(false);
    }
  };

  const handleApply = async () => {
    setIsSubmittingApp(true);
    try {
      const res = await applyForMonetization();
      setApplicationMessage(
        isFullyEligible
          ? res.message
          : res.success
          ? 'Review request submitted. Keep publishing original content to meet all requirements.'
          : res.message
      );
    } finally {
      setIsSubmittingApp(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs p-0 sm:p-4 select-none animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white rounded-t-2xl sm:rounded-2xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden border border-neutral-200 font-sans"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-neutral-100 bg-white shrink-0">
          <div className="min-w-0 pr-2">
            <h2 className="text-base sm:text-lg font-semibold text-black tracking-tight">
              Creator Monetization
            </h2>
            <p className="text-xs text-neutral-900 mt-0.5 truncate">
              Partner Program, creator earnings &amp; tournament rewards
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-11 h-11 min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-full text-black hover:bg-neutral-100 transition-colors cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5 stroke-[1.75]" />
          </button>
        </div>

        {/* Sub-Navigation Tabs */}
        <div className="flex items-center gap-6 px-4 sm:px-6 pt-1 bg-white border-b border-neutral-100 shrink-0 text-xs overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setActiveTab('eligibility')}
            className={`py-3 min-h-[44px] cursor-pointer transition-colors whitespace-nowrap border-b-2 ${
              activeTab === 'eligibility'
                ? 'text-blue-600 border-blue-600 font-semibold'
                : 'text-neutral-900 border-transparent hover:text-black font-medium'
            }`}
          >
            Eligibility Tracker
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('earnings')}
            className={`py-3 min-h-[44px] cursor-pointer transition-colors whitespace-nowrap border-b-2 ${
              activeTab === 'earnings'
                ? 'text-blue-600 border-blue-600 font-semibold'
                : 'text-neutral-900 border-transparent hover:text-black font-medium'
            }`}
          >
            Creator Earnings
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('rewards')}
            className={`py-3 min-h-[44px] cursor-pointer transition-colors whitespace-nowrap border-b-2 ${
              activeTab === 'rewards'
                ? 'text-blue-600 border-blue-600 font-semibold'
                : 'text-neutral-900 border-transparent hover:text-black font-medium'
            }`}
          >
            Rewards &amp; Tournaments
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden bg-white px-4 sm:px-6 py-5 divide-y divide-neutral-100">
          {/* SECTION 1: ELIGIBILITY TRACKER */}
          {activeTab === 'eligibility' && (
            <div className="space-y-6">
              {/* Region */}
              <section className="space-y-2 pb-5 border-b border-neutral-100">
                <span className="text-xs font-medium text-neutral-900 block">
                  Region
                </span>
                <div className="divide-y divide-neutral-100">
                  {Object.values(MONETIZATION_TIERS).map((tier) => {
                    const isSelected = selectedTierId === tier.id;
                    return (
                      <button
                        key={tier.id}
                        type="button"
                        onClick={() => setSelectedTierId(tier.id)}
                        className="w-full py-3.5 text-left hover:bg-neutral-50/70 transition-colors cursor-pointer flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className={`text-[13px] font-semibold truncate ${isSelected ? 'text-blue-600' : 'text-black'}`}>
                            {tier.name}
                          </p>
                          <p className="text-xs text-neutral-900 mt-0.5 line-clamp-1">
                            {tier.description}
                          </p>
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0">
                          <span className="text-xs font-medium tabular-nums text-neutral-900">
                            {tier.currency}
                          </span>
                          <span
                            className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                              isSelected ? 'border-blue-600' : 'border-neutral-300'
                            }`}
                          >
                            {isSelected && <span className="w-2 h-2 rounded-full bg-blue-600" />}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Standing */}
              <section className="space-y-2 pb-5 border-b border-neutral-100">
                <span className="text-xs font-medium text-neutral-900 block">
                  Standing
                </span>
                <div className="py-1 flex items-start gap-3">
                  {monetizationData.status === 'approved' ? (
                    <CheckCircle2 className="w-5 h-5 text-blue-600 stroke-[1.75] shrink-0 mt-0.5" />
                  ) : monetizationData.status === 'application_pending' ? (
                    <Clock className="w-5 h-5 text-blue-600 stroke-[1.75] shrink-0 mt-0.5" />
                  ) : isFullyEligible ? (
                    <ShieldCheck className="w-5 h-5 text-blue-600 stroke-[1.75] shrink-0 mt-0.5" />
                  ) : (
                    <Clock className="w-5 h-5 text-neutral-900 stroke-[1.75] shrink-0 mt-0.5" />
                  )}
                  <div>
                    <p className="text-[13px] font-semibold text-black">
                      {monetizationData.status === 'approved'
                        ? 'Partner Program Active'
                        : monetizationData.status === 'application_pending'
                        ? 'Application Under Review'
                        : isFullyEligible
                        ? 'Qualified for Partner Program'
                        : 'In progress — Complete milestones below'}
                    </p>
                    <p className="text-xs text-neutral-900 mt-0.5 leading-relaxed">
                      {monetizationData.status === 'approved'
                        ? 'Your account is actively earning from verified qualified views.'
                        : monetizationData.status === 'application_pending'
                        ? 'Your application is being reviewed by the Creator X Trust team.'
                        : isFullyEligible
                        ? 'All eligibility milestones met. Submit your application below.'
                        : 'Publish original content and grow your audience to unlock creator payouts.'}
                    </p>
                  </div>
                </div>
              </section>

              {applicationMessage && (
                <div className="py-3 border-b border-neutral-100 text-xs text-blue-700 flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-blue-600 stroke-[1.75] shrink-0" />
                  <p className="font-medium">{applicationMessage}</p>
                </div>
              )}

              {/* Milestones */}
              <section className="space-y-1">
                <span className="text-xs font-medium text-neutral-900 block">
                  Milestones
                </span>
                <div className="divide-y divide-neutral-100">
                  <div className="py-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-medium text-black">Followers</span>
                      <span className="font-semibold tabular-nums text-black shrink-0">
                        {actualFollowers.toLocaleString()} / {activeTier.minFollowers.toLocaleString()}
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-neutral-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-600 rounded-full transition-all duration-300"
                        style={{ width: `${followersProgress}%` }}
                      />
                    </div>
                  </div>

                  <div className="py-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-medium text-black">30-day views</span>
                      <span className="font-semibold tabular-nums text-black shrink-0">
                        {actual30DayViews.toLocaleString()} / {activeTier.minViews30Days.toLocaleString()}
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-neutral-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-600 rounded-full transition-all duration-300"
                        style={{ width: `${viewsProgress}%` }}
                      />
                    </div>
                  </div>

                  <div className="py-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-medium text-black">Original videos</span>
                      <span className="font-semibold tabular-nums text-black shrink-0">
                        {actualOriginalVideos.toLocaleString()} / {activeTier.minOriginalVideos.toLocaleString()}
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-neutral-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-600 rounded-full transition-all duration-300"
                        style={{ width: `${videosProgress}%` }}
                      />
                    </div>
                  </div>

                  <div className="py-3.5 flex items-center justify-between text-xs gap-3">
                    <span className="font-medium text-black">Age verification (18+)</span>
                    <button
                      type="button"
                      onClick={() => setIsAgeVerified(!isAgeVerified)}
                      className={`px-3 min-h-[34px] rounded-lg text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                        isAgeVerified
                          ? 'text-blue-600 bg-blue-50'
                          : 'bg-neutral-100 text-neutral-900 hover:bg-neutral-200'
                      }`}
                    >
                      {isAgeVerified ? 'Verified (18+)' : 'Verify Age'}
                    </button>
                  </div>

                  <div className="py-3.5 flex items-center justify-between text-xs gap-3">
                    <span className="font-medium text-black">Account standing</span>
                    <span className="text-xs font-semibold text-blue-600 flex items-center gap-1 shrink-0">
                      <ShieldCheck className="w-3.5 h-3.5 stroke-[1.75]" />
                      <span>Good standing</span>
                    </span>
                  </div>
                </div>
              </section>

              <button
                type="button"
                onClick={handleApply}
                disabled={isSubmittingApp || isAppSubmitted}
                className="w-full min-h-[44px] py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs sm:text-[13px] font-semibold rounded-xl transition-colors cursor-pointer text-center"
              >
                {isSubmittingApp
                  ? 'Submitting...'
                  : isAppSubmitted
                  ? 'Application Submitted'
                  : isFullyEligible
                  ? 'Submit Partner Program Application'
                  : 'Request Review'}
              </button>
            </div>
          )}

          {/* SECTION 2: CREATOR EARNINGS */}
          {activeTab === 'earnings' && (
            <div className="space-y-6">
              <section className="space-y-4 pb-5 border-b border-neutral-100">
                <span className="text-xs font-medium text-neutral-900 block">
                  Earnings overview
                </span>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-y-4 gap-x-4">
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-neutral-900 truncate">Total earnings</p>
                    <p className="text-base sm:text-lg font-semibold tabular-nums tracking-tight text-black mt-1 truncate">
                      {formatCurrency(totalLifetimeEarnings, activeTier.currencySymbol)}
                    </p>
                  </div>

                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-neutral-900 truncate">Available balance</p>
                    <p className="text-base sm:text-lg font-semibold tabular-nums tracking-tight text-blue-600 mt-1 truncate">
                      {formatCurrency(availableBalance, activeTier.currencySymbol)}
                    </p>
                  </div>

                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-neutral-900 truncate">Pending earnings</p>
                    <p className="text-base sm:text-lg font-semibold tabular-nums tracking-tight text-neutral-900 mt-1 truncate">
                      {formatCurrency(pendingEarnings, activeTier.currencySymbol)}
                    </p>
                  </div>

                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-neutral-900 truncate">Withdrawable</p>
                    <p className="text-base sm:text-lg font-semibold tabular-nums tracking-tight text-black mt-1 truncate">
                      {formatCurrency(withdrawableBalance, activeTier.currencySymbol)}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setShowWithdrawalForm(!showWithdrawalForm);
                    setWithdrawalSuccess(null);
                    setWithdrawalError(null);
                  }}
                  className="w-full min-h-[44px] py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-[13px] font-semibold rounded-xl transition-colors cursor-pointer text-center"
                >
                  {showWithdrawalForm ? 'Close payout form' : 'Request EFT withdrawal'}
                </button>
              </section>

              {withdrawalSuccess && (
                <div className="py-3 border-b border-neutral-100 text-xs text-blue-700 flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-blue-600 stroke-[1.75] shrink-0" />
                  <p className="font-medium">{withdrawalSuccess}</p>
                </div>
              )}
              {withdrawalError && (
                <div className="py-3 border-b border-neutral-100 text-xs text-red-600 flex items-center gap-2.5">
                  <AlertCircle className="w-4 h-4 text-red-600 stroke-[1.75] shrink-0" />
                  <p className="font-medium">{withdrawalError}</p>
                </div>
              )}

              {showWithdrawalForm && (
                <form onSubmit={handleWithdrawalSubmit} className="pb-5 border-b border-neutral-100 space-y-4">
                  <div className="flex items-center justify-between pb-2">
                    <h4 className="text-xs font-semibold text-black flex items-center gap-2">
                      <Landmark className="w-4 h-4 text-neutral-900 stroke-[1.75]" />
                      <span>EFT withdrawal details</span>
                    </h4>
                    <span className="text-xs font-medium tabular-nums text-neutral-900">
                      Min. {formatCurrency(activeTier.minWithdrawalAmount, activeTier.currencySymbol)}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="space-y-1">
                      <label className="font-medium text-neutral-900">Payout amount ({activeTier.currencySymbol})</label>
                      <input
                        type="number"
                        min={activeTier.minWithdrawalAmount}
                        max={availableBalance}
                        step="10"
                        value={withdrawAmount}
                        onChange={(e) => setWithdrawAmount(e.target.value)}
                        placeholder={String(activeTier.minWithdrawalAmount)}
                        className="w-full px-3.5 py-2.5 border border-neutral-200 rounded-lg text-black tabular-nums text-xs focus:outline-none focus:border-blue-600 bg-white"
                        required
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="font-medium text-neutral-900">Payout method</label>
                      <select
                        value={payoutMethod}
                        onChange={(e) => setPayoutMethod(e.target.value as 'bank_transfer' | 'payfast' | 'paypal')}
                        className="w-full px-3.5 py-2.5 border border-neutral-200 rounded-lg text-black text-xs focus:outline-none focus:border-blue-600 bg-white"
                      >
                        <option value="bank_transfer">South Africa Bank Transfer (EFT)</option>
                        <option value="payfast">PayFast Instant EFT</option>
                        <option value="paypal">PayPal</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="font-medium text-neutral-900">Bank / Institution</label>
                      <input
                        type="text"
                        value={bankName}
                        onChange={(e) => setBankName(e.target.value)}
                        placeholder="e.g. Standard Bank, FNB, Capitec"
                        className="w-full px-3.5 py-2.5 border border-neutral-200 rounded-lg text-black text-xs focus:outline-none focus:border-blue-600 bg-white"
                        required
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="font-medium text-neutral-900">Account number</label>
                      <input
                        type="text"
                        value={accountNumber}
                        onChange={(e) => setAccountNumber(e.target.value)}
                        placeholder="Enter bank account number"
                        className="w-full px-3.5 py-2.5 border border-neutral-200 rounded-lg text-black tabular-nums text-xs focus:outline-none focus:border-blue-600 bg-white"
                        required
                      />
                    </div>
                  </div>

                  <p className="text-xs text-neutral-900">
                    Submitted payout requests undergo identity and anti-fraud review prior to EFT settlement.
                  </p>

                  <div className="pt-1 flex gap-2">
                    <button
                      type="submit"
                      disabled={availableBalance < activeTier.minWithdrawalAmount || isSubmittingWithdrawal}
                      className="flex-1 min-h-[44px] py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs sm:text-[13px] font-semibold tabular-nums rounded-xl transition-colors cursor-pointer"
                    >
                      {isSubmittingWithdrawal
                        ? 'Submitting Payout...'
                        : `Request Payout (${formatCurrency(parseFloat(withdrawAmount || '0') || 0, activeTier.currencySymbol)})`}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowWithdrawalForm(false)}
                      className="min-h-[44px] px-4 py-2.5 bg-neutral-100 hover:bg-neutral-200 text-black text-xs font-semibold rounded-xl cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              {/* Transactions Ledger */}
              <section className="space-y-1">
                <div className="flex items-center justify-between pb-1">
                  <span className="text-xs font-medium text-neutral-900">
                    Transaction history
                  </span>
                  <span className="text-xs tabular-nums text-neutral-900">
                    {monetizationData.earningsHistory.length} records
                  </span>
                </div>

                {monetizationData.earningsHistory.length === 0 ? (
                  <div className="py-10 text-center text-xs text-neutral-900">
                    No earnings or payout transactions recorded yet.
                  </div>
                ) : (
                  <div className="divide-y divide-neutral-100">
                    {monetizationData.earningsHistory.map((tx) => (
                      <div key={tx.id} className="py-3.5 flex items-center justify-between gap-3 text-xs">
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-black truncate">{tx.source}</p>
                          <p className="text-xs text-neutral-900 tabular-nums mt-0.5 truncate">
                            {tx.date} · {tx.id.toUpperCase()}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-semibold tabular-nums text-black">
                            {tx.amount >= 0 ? '+' : '-'} {formatCurrency(Math.abs(tx.amount), activeTier.currencySymbol)}
                          </p>
                          <span
                            className={`text-[11px] capitalize font-medium ${
                              tx.status === 'completed' ? 'text-blue-600' : 'text-neutral-900'
                            }`}
                          >
                            {tx.status}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* SECTION 3: REWARDS & TOURNAMENTS */}
          {activeTab === 'rewards' && (
            <div className="space-y-6">
              {/* Rewards Rules */}
              <section className="space-y-1 pb-5 border-b border-neutral-100">
                <span className="text-xs font-medium text-neutral-900 block">
                  Rewards program rules
                </span>
                <div className="divide-y divide-neutral-100 text-xs">
                  <div className="py-3.5">
                    <p className="font-semibold text-black">Qualified Views</p>
                    <p className="text-xs text-neutral-900 mt-1 leading-relaxed">
                      Views of at least 5 seconds without skipping, from real community accounts.
                    </p>
                  </div>
                  <div className="py-3.5">
                    <p className="font-semibold text-black">100% Original</p>
                    <p className="text-xs text-neutral-900 mt-1 leading-relaxed">
                      Content filmed, recorded or produced directly by you. No duplicate re-uploads.
                    </p>
                  </div>
                  <div className="py-3.5">
                    <p className="font-semibold text-black">RPM Calculation</p>
                    <p className="text-xs text-neutral-900 mt-1 leading-relaxed">
                      Dynamic reward rates adjusted for viewer retention, comments and shares.
                    </p>
                  </div>
                </div>
              </section>

              {/* Available Competitions */}
              <section className="space-y-1 pb-5 border-b border-neutral-100">
                <div className="flex items-center justify-between pb-1">
                  <span className="text-xs font-medium text-neutral-900">
                    Available competitions
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      setCurrentTab('arena');
                    }}
                    className="text-xs font-semibold text-blue-600 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <span>Enter Arena</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="divide-y divide-neutral-100">
                  {competitions.map((comp) => (
                    <div
                      key={comp.id}
                      className="py-3.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <p className="font-medium text-black truncate">{comp.title}</p>
                          <span
                            className={`text-xs font-medium capitalize shrink-0 ${
                              comp.status === 'live' ? 'text-blue-600' : 'text-neutral-900'
                            }`}
                          >
                            · {comp.status}
                          </span>
                        </div>
                        <p className="text-xs text-neutral-900 mt-0.5 line-clamp-1">
                          {comp.description}
                        </p>
                      </div>
                      <div className="text-right shrink-0 max-w-[140px]">
                        <span className="font-semibold text-black text-xs block truncate">
                          {comp.prizePool || 'Community Showcase'}
                        </span>
                        <span className="text-xs text-neutral-900 tabular-nums">
                          {comp.entriesCount || 0} entries
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Active Participation */}
              <section className="space-y-1 pb-5 border-b border-neutral-100">
                <div className="flex items-center justify-between pb-1">
                  <span className="text-xs font-medium text-neutral-900">
                    Active participation
                  </span>
                  <span className="text-xs tabular-nums text-neutral-900">
                    {ownEntries.length} entries submitted
                  </span>
                </div>

                {ownEntries.length === 0 ? (
                  <div className="py-6 text-center text-xs text-neutral-900">
                    No active tournament entries. Visit the Arena to enter your video and compete for community prizes.
                  </div>
                ) : (
                  <div className="divide-y divide-neutral-100">
                    {ownEntries.map((entry) => (
                      <div
                        key={entry.id}
                        className="py-3.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-black truncate">{entry.title || 'Competition Entry'}</p>
                          <p className="text-xs text-neutral-900 tabular-nums mt-0.5">
                            Status: {entry.status} · {entry.votesCount || 0} votes
                          </p>
                        </div>
                        <span className="text-xs font-semibold text-blue-600 shrink-0">
                          Active Entry
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Rewards Earned */}
              <section className="space-y-1">
                <div className="flex items-center justify-between gap-2 pb-1">
                  <span className="text-xs font-medium text-neutral-900">
                    Rewards earned &amp; tournament tiers
                  </span>
                  <span className="text-xs tabular-nums font-semibold text-blue-600 shrink-0">
                    {formatCurrency(tournamentPrizesWon, activeTier.currencySymbol)} Total Won
                  </span>
                </div>

                <div className="divide-y divide-neutral-100 text-xs">
                  {competitions
                    .filter((c) => c.status === 'live' || c.status === 'upcoming')
                    .slice(0, 3)
                    .map((comp) => (
                      <div key={`tier_${comp.id}`} className="py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-medium text-black truncate">{comp.title}</p>
                          <p className="text-xs text-neutral-900 truncate">
                            {comp.prizePool || comp.subtitle}
                          </p>
                        </div>
                        <span className="font-medium text-neutral-900 shrink-0 capitalize text-xs">
                          {comp.status}
                        </span>
                      </div>
                    ))}
                </div>
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
