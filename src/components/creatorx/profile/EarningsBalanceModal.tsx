import React, { useState } from 'react';
import {
  X,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  AlertCircle,
  Landmark
} from 'lucide-react';
import { useCreatorX } from '../../../services/creatorxState';
import { formatCurrency } from '../../../utils/formatCurrency';

interface EarningsBalanceModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const EarningsBalanceModal: React.FC<EarningsBalanceModalProps> = ({
  isOpen,
  onClose
}) => {
  const { monetizationData, requestMonetizationPayout } = useCreatorX();

  const [isWithdrawing, setIsWithdrawing] = useState<boolean>(false);
  const [withdrawAmount, setWithdrawAmount] = useState<string>('');
  const [payoutMethod, setPayoutMethod] = useState<'payfast' | 'bank_transfer' | 'paypal'>('bank_transfer');
  const [bankName, setBankName] = useState<string>('');
  const [accountNumber, setAccountNumber] = useState<string>('');
  const [withdrawalSuccess, setWithdrawalSuccess] = useState<string | null>(null);
  const [withdrawalError, setWithdrawalError] = useState<string | null>(null);

  const [isSubmittingPayout, setIsSubmittingPayout] = useState<boolean>(false);

  if (!isOpen) return null;

  const balance = monetizationData.verifiedEarnings;
  const minThreshold = monetizationData.currency === 'USD' ? 10 : 100;
  const transactions = monetizationData.earningsHistory;
  const tournamentPrizes = transactions
    .filter((tx) => tx.amount > 0 && tx.source.toLowerCase().includes('arena'))
    .reduce((sum, tx) => sum + tx.amount, 0);
  const creatorFund = transactions
    .filter((tx) => tx.amount > 0 && !tx.source.toLowerCase().includes('arena'))
    .reduce((sum, tx) => sum + tx.amount, 0);

  const handleWithdrawalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setWithdrawalError(null);
    setWithdrawalSuccess(null);

    const amt = parseFloat(withdrawAmount);
    if (isNaN(amt) || amt <= 0) {
      setWithdrawalError('Please enter a valid amount to withdraw.');
      return;
    }
    if (amt < minThreshold) {
      setWithdrawalError(`Minimum payout withdrawal is ${formatCurrency(minThreshold)}.`);
      return;
    }
    if (amt > balance) {
      setWithdrawalError('Insufficient available balance.');
      return;
    }

    const destination =
      payoutMethod === 'bank_transfer'
        ? `${bankName.trim() || 'Bank'} • ${accountNumber.trim()}`
        : payoutMethod.toUpperCase();
    setIsSubmittingPayout(true);
    try {
      const res = await requestMonetizationPayout(amt, payoutMethod, destination);
      if (!res.success) {
        setWithdrawalError(res.message);
        return;
      }

      setWithdrawalSuccess(res.message);
      setWithdrawAmount('');
      setIsWithdrawing(false);
    } finally {
      setIsSubmittingPayout(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4 select-none animate-in fade-in duration-200"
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
              Earnings &amp; Balance
            </h2>
            <p className="text-xs text-neutral-900 mt-0.5 truncate">
              Verified funds, tournament payouts &amp; withdrawal ledger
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

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden bg-white px-4 sm:px-6 py-5 space-y-6">
          {/* Balance Overview */}
          <div className="space-y-4 pb-5 border-b border-neutral-100">
            <span className="text-xs font-medium text-neutral-900 block">
              Balance overview
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-y-4 gap-x-4">
              <div className="min-w-0">
                <span className="text-xs font-medium text-neutral-900">
                  Available balance
                </span>
                <p className="text-xl sm:text-2xl font-semibold tabular-nums tracking-tight text-blue-600 mt-1 truncate">
                  {formatCurrency(balance)}
                </p>
              </div>

              <div className="min-w-0">
                <span className="text-xs font-medium text-neutral-900">
                  Tournament prizes
                </span>
                <p className="text-xl sm:text-2xl font-semibold tabular-nums tracking-tight text-black mt-1 truncate">
                  {formatCurrency(tournamentPrizes)}
                </p>
              </div>

              <div className="min-w-0">
                <span className="text-xs font-medium text-neutral-900">
                  Creator fund
                </span>
                <p className="text-xl sm:text-2xl font-semibold tabular-nums tracking-tight text-black mt-1 truncate">
                  {formatCurrency(creatorFund)}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setIsWithdrawing(!isWithdrawing);
                setWithdrawalSuccess(null);
                setWithdrawalError(null);
              }}
              disabled={balance < minThreshold && !isWithdrawing}
              className="w-full min-h-[44px] py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs sm:text-[13px] font-semibold rounded-xl transition-colors cursor-pointer text-center"
            >
              {isWithdrawing ? 'Close payout form' : 'Request EFT withdrawal'}
            </button>
          </div>

          {/* Status Alerts */}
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

          {/* Interactive Withdrawal Form */}
          {isWithdrawing && (
            <form onSubmit={handleWithdrawalSubmit} className="pb-5 border-b border-neutral-100 space-y-4">
              <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
                <h3 className="text-xs font-semibold text-black flex items-center gap-2">
                  <Landmark className="w-4 h-4 text-neutral-900 stroke-[1.75]" />
                  <span>Request payout</span>
                </h3>
                <span className="text-xs text-neutral-900 tabular-nums">Min. {formatCurrency(minThreshold)}</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="space-y-1">
                  <label className="font-medium text-neutral-900">Withdrawal amount ({monetizationData.currency})</label>
                  <input
                    type="number"
                    step="10"
                    min={minThreshold}
                    max={balance}
                    value={withdrawAmount}
                    onChange={(e) => setWithdrawAmount(e.target.value)}
                    placeholder={String(minThreshold)}
                    className="w-full px-3.5 py-2.5 border border-neutral-200 rounded-xl text-black tabular-nums text-xs focus:outline-none focus:border-blue-600 bg-white"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-medium text-neutral-900">Payout method</label>
                  <select
                    value={payoutMethod}
                    onChange={(e) => setPayoutMethod(e.target.value as any)}
                    className="w-full px-3.5 py-2.5 border border-neutral-200 rounded-xl text-black text-xs focus:outline-none focus:border-blue-600 bg-white"
                  >
                    <option value="bank_transfer">South Africa Bank Transfer (EFT)</option>
                    <option value="payfast">PayFast Instant EFT</option>
                    <option value="paypal">PayPal</option>
                  </select>
                </div>

                {payoutMethod === 'bank_transfer' && (
                  <>
                    <div className="space-y-1">
                      <label className="font-medium text-neutral-900">Bank name</label>
                      <input
                        type="text"
                        value={bankName}
                        onChange={(e) => setBankName(e.target.value)}
                        placeholder="e.g. Standard Bank, FNB, Capitec"
                        className="w-full px-3.5 py-2.5 border border-neutral-200 rounded-xl text-black text-xs focus:outline-none focus:border-blue-600 bg-white"
                        required
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-medium text-neutral-900">Account number</label>
                      <input
                        type="text"
                        value={accountNumber}
                        onChange={(e) => setAccountNumber(e.target.value)}
                        placeholder="Enter account number"
                        className="w-full px-3.5 py-2.5 border border-neutral-200 rounded-xl text-black tabular-nums text-xs focus:outline-none focus:border-blue-600 bg-white"
                        required
                      />
                    </div>
                  </>
                )}
              </div>

              <div className="pt-1 flex gap-2">
                <button
                  type="submit"
                  disabled={isSubmittingPayout}
                  className="flex-1 min-h-[44px] py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white font-semibold text-xs sm:text-[13px] rounded-xl transition-colors cursor-pointer"
                >
                  {isSubmittingPayout ? 'Submitting...' : 'Confirm payout request'}
                </button>
                <button
                  type="button"
                  onClick={() => setIsWithdrawing(false)}
                  className="min-h-[44px] px-4 py-2.5 bg-neutral-100 hover:bg-neutral-200 text-black text-xs font-semibold rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {/* Transaction Ledger */}
          <div className="space-y-1">
            <div className="flex items-center justify-between pb-1">
              <span className="text-xs font-medium text-neutral-900">
                Transaction history
              </span>
              <span className="text-xs text-neutral-900 tabular-nums">
                {transactions.length} transactions
              </span>
            </div>

            {transactions.length === 0 ? (
              <div className="py-10 text-center text-xs text-neutral-900">
                No transactions recorded yet.
              </div>
            ) : (
              <div className="divide-y divide-neutral-100">
                {transactions.map((tx) => {
                  const isDeposit = tx.amount >= 0;
                  return (
                    <div key={tx.id} className="py-3.5 flex items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-3 flex-1 min-w-0">
                        {isDeposit ? (
                          <ArrowDownRight className="w-[18px] h-[18px] text-blue-600 stroke-[1.75] shrink-0" />
                        ) : (
                          <ArrowUpRight className="w-[18px] h-[18px] text-neutral-900 stroke-[1.75] shrink-0" />
                        )}
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-black truncate">
                            {tx.source}
                          </p>
                          <div className="flex items-center gap-1.5 text-xs text-neutral-900 tabular-nums truncate mt-0.5">
                            <span>{tx.date}</span>
                            <span>·</span>
                            <span className="truncate">{tx.id.toUpperCase()}</span>
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <p className="font-semibold tabular-nums text-black">
                          {isDeposit ? '+' : '-'} {formatCurrency(Math.abs(tx.amount))}
                        </p>
                        <span
                          className={`text-[11px] font-medium capitalize ${
                            tx.status === 'completed' ? 'text-blue-600' : 'text-neutral-900'
                          }`}
                        >
                          {tx.status}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
