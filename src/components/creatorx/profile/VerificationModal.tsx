import React, { useState, useRef } from 'react';
import {
  X,
  CheckCircle2,
  ShieldCheck,
  Clock,
  Upload,
  Lock,
  Check
} from 'lucide-react';
import { useCreatorX } from '../../../services/creatorxState';
import { VerifiedBadge } from '../VerifiedBadge';
import { CreatorVideo } from '../../../types';

interface VerificationModalProps {
  isOpen: boolean;
  onClose: () => void;
  creatorVideos: CreatorVideo[];
  followersCount: number;
}

export const VerificationModal: React.FC<VerificationModalProps> = ({
  isOpen,
  onClose,
  creatorVideos,
  followersCount
}) => {
  const {
    currentUser,
    verificationData,
    submitVerificationApplication,
    cancelPaidVerification
  } = useCreatorX();

  // Active route tab: 'organic' | 'paid'
  const [activeRoute, setActiveRoute] = useState<'organic' | 'paid'>('organic');

  // Application form fields
  const [legalName, setLegalName] = useState(currentUser?.name || '');
  const [documentType, setDocumentType] = useState<'id_card' | 'passport' | 'drivers_license'>('id_card');
  const [documentNumber, setDocumentNumber] = useState('');
  const [notabilityCategory, setNotabilityCategory] = useState('Creator / Entertainer');
  const [notabilityLink, setNotabilityLink] = useState('');
  const [documentUploaded, setDocumentUploaded] = useState(false);
  const [documentFileName, setDocumentFileName] = useState('');
  const [documentFile, setDocumentFile] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Paid verification options
  const [paymentMethod, setPaymentMethod] = useState<'card' | 'payfast'>('payfast');
  const [agreedTerms, setAgreedTerms] = useState(false);

  if (!isOpen) return null;

  // Real account metrics for organic route
  const organicTargetFollowers = 5000;
  const organicTargetVideos = 5;
  const actualVideosCount = creatorVideos.filter((v) => !v.isSample).length;
  const followersProgress = Math.min(100, Math.round((followersCount / organicTargetFollowers) * 100));
  const videosProgress = Math.min(100, Math.round((actualVideosCount / organicTargetVideos) * 100));

  const hasUploadedAvatar = Boolean(
    currentUser?.avatarUrl &&
    currentUser.avatarUrl.trim() !== '' &&
    currentUser.avatarUrl.trim() !== '/avatar-default.svg'
  );
  const isProfileComplete = Boolean(currentUser?.bio?.trim() && currentUser?.username?.trim() && hasUploadedAvatar);
  const isOrganicEligible = followersCount >= organicTargetFollowers && actualVideosCount >= organicTargetVideos && isProfileComplete;

  const handleDocumentSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    if (!allowed.includes(file.type.toLowerCase())) {
      setFeedback('Unsupported file type. Please upload a JPG, PNG, WebP, or PDF.');
      e.target.value = '';
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setFeedback('Document file exceeds the 10 MB limit.');
      e.target.value = '';
      return;
    }
    setFeedback(null);
    setDocumentFile(file);
    setDocumentUploaded(true);
    setDocumentFileName(file.name);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!documentUploaded || !documentFile) {
      setFeedback('Please attach a secure government-issued identity document.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await submitVerificationApplication({
        route: activeRoute,
        fullName: legalName.trim(),
        documentType,
        documentNumber: documentNumber.trim(),
        notabilityCategory,
        notabilityLinks: notabilityLink ? [notabilityLink.trim()] : [],
        documentFile
      });
      setFeedback(res.message);
    } finally {
      setIsSubmitting(false);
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
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-lg font-semibold text-black tracking-tight">
                Creator Verification
              </h2>
              <VerifiedBadge size="sm" />
            </div>
            <p className="text-xs text-neutral-900 mt-0.5 truncate">
              Authentic identity badge and trusted creator status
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
            onClick={() => {
              setActiveRoute('organic');
              setFeedback(null);
            }}
            className={`py-3 min-h-[44px] cursor-pointer transition-colors whitespace-nowrap border-b-2 ${
              activeRoute === 'organic'
                ? 'text-blue-600 border-blue-600 font-semibold'
                : 'text-neutral-900 border-transparent hover:text-black font-medium'
            }`}
          >
            Organic Application
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveRoute('paid');
              setFeedback(null);
            }}
            className={`py-3 min-h-[44px] cursor-pointer transition-colors whitespace-nowrap border-b-2 ${
              activeRoute === 'paid'
                ? 'text-blue-600 border-blue-600 font-semibold'
                : 'text-neutral-900 border-transparent hover:text-black font-medium'
            }`}
          >
            Paid Verification
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden bg-white px-4 sm:px-6 py-5 space-y-6">

          {/* Feedback Banner */}
          {feedback && (
            <div className="py-3 border-b border-neutral-100 text-xs text-blue-700 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
              <p className="font-medium">{feedback}</p>
            </div>
          )}

          {/* SECTION 1: ORGANIC APPLICATION */}
          {activeRoute === 'organic' && (
            <div className="space-y-6">
              {/* 1. Application status */}
              <section className="space-y-2 pb-5 border-b border-neutral-100">
                <span className="text-xs font-medium text-neutral-900 block">
                  Application status
                </span>
                <div className="py-1 flex items-start gap-3">
                  {verificationData.status === 'approved' ? (
                    <CheckCircle2 className="w-5 h-5 text-blue-600 stroke-[1.75] shrink-0 mt-0.5" />
                  ) : verificationData.status === 'under_review' ? (
                    <Clock className="w-5 h-5 text-blue-600 stroke-[1.75] shrink-0 mt-0.5" />
                  ) : (
                    <ShieldCheck className="w-5 h-5 text-neutral-900 stroke-[1.75] shrink-0 mt-0.5" />
                  )}
                  <div>
                    <p className="text-[13px] font-semibold text-black">
                      {verificationData.status === 'approved'
                        ? 'Verified Account'
                        : verificationData.status === 'under_review'
                        ? 'Application Under Review'
                        : verificationData.status === 'rejected'
                        ? 'Application Declined'
                        : 'Not Applied'}
                    </p>
                    <p className="text-xs text-neutral-900 mt-0.5 leading-relaxed">
                      {verificationData.status === 'approved'
                        ? 'Your identity is verified. The blue verification badge is displayed on your profile.'
                        : verificationData.status === 'under_review'
                        ? 'Your identity credentials and profile are being evaluated by our trust and safety team.'
                        : 'Meet the organic requirements below and submit your government ID to apply.'}
                    </p>
                  </div>
                </div>
              </section>

              {/* Eligibility progress */}
              <section className="space-y-1 pb-5 border-b border-neutral-100">
                <span className="text-xs font-medium text-neutral-900 block">
                  Eligibility progress
                </span>

                <div className="divide-y divide-neutral-100">
                  {/* Follower progress */}
                  <div className="py-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-medium text-black">
                        Followers
                      </span>
                      <span className="tabular-nums font-semibold text-black shrink-0">
                        {followersCount.toLocaleString()} / {organicTargetFollowers.toLocaleString()}
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-neutral-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-600 rounded-full transition-all duration-300"
                        style={{ width: `${followersProgress}%` }}
                      />
                    </div>
                  </div>

                  {/* Original published video progress */}
                  <div className="py-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-medium text-black">
                        Original videos
                      </span>
                      <span className="tabular-nums font-semibold text-black shrink-0">
                        {actualVideosCount.toLocaleString()} / {organicTargetVideos.toLocaleString()}
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-neutral-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-600 rounded-full transition-all duration-300"
                        style={{ width: `${videosProgress}%` }}
                      />
                    </div>
                  </div>

                  {/* Profile completeness */}
                  <div className="flex items-center justify-between py-3.5 text-xs gap-3">
                    <span className="font-medium text-black">Profile completeness</span>
                    <span className={`text-xs font-semibold shrink-0 ${isProfileComplete ? 'text-blue-600' : 'text-neutral-900'}`}>
                      {isProfileComplete ? 'Complete' : 'Incomplete'}
                    </span>
                  </div>

                  {/* Account standing */}
                  <div className="flex items-center justify-between py-3.5 text-xs gap-3">
                    <span className="font-medium text-black">Account standing</span>
                    <span className="text-xs font-semibold text-blue-600 flex items-center gap-1 shrink-0">
                      <ShieldCheck className="w-3.5 h-3.5 stroke-[1.75]" />
                      <span>Good standing</span>
                    </span>
                  </div>
                </div>
              </section>

              {/* Identity credential submission */}
              {verificationData.status !== 'under_review' && verificationData.status !== 'approved' && (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="space-y-1">
                    <span className="text-xs font-semibold text-black block">
                      Identity credential submission
                    </span>
                    <p className="text-xs text-neutral-900">
                      Provide your official legal details and attach a government-issued ID document.
                    </p>
                  </div>

                  <div className="space-y-3.5 text-xs">
                    {/* Legal Full Name */}
                    <div className="space-y-1">
                      <label className="font-medium text-neutral-900">Legal Full Name (as shown on official ID)</label>
                      <input
                        type="text"
                        required
                        value={legalName}
                        onChange={(e) => setLegalName(e.target.value)}
                        placeholder="e.g. Ndamulelo Makushu"
                        className="w-full px-3.5 py-2.5 border border-neutral-200 rounded-lg text-black text-xs placeholder:text-neutral-900 focus:outline-none focus:border-blue-600 bg-white"
                      />
                    </div>

                    {/* Document Type & Number */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="font-medium text-neutral-900">Document Type</label>
                        <select
                          value={documentType}
                          onChange={(e) => setDocumentType(e.target.value as 'id_card' | 'passport' | 'drivers_license')}
                          className="w-full px-3.5 py-2.5 border border-neutral-200 rounded-lg text-black text-xs focus:outline-none focus:border-blue-600 bg-white"
                        >
                          <option value="id_card">South African Smart ID Card</option>
                          <option value="passport">Passport</option>
                          <option value="drivers_license">Driver&apos;s License</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="font-medium text-neutral-900">Document / ID Number</label>
                        <input
                          type="text"
                          required
                          value={documentNumber}
                          onChange={(e) => setDocumentNumber(e.target.value)}
                          placeholder="e.g. 9508120000085"
                          className="w-full px-3.5 py-2.5 border border-neutral-200 rounded-lg text-black tabular-nums text-xs focus:outline-none focus:border-blue-600 bg-white"
                        />
                      </div>
                    </div>

                    {/* Category & Link */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="font-medium text-neutral-900">Creator Category</label>
                        <select
                          value={notabilityCategory}
                          onChange={(e) => setNotabilityCategory(e.target.value)}
                          className="w-full px-3.5 py-2.5 border border-neutral-200 rounded-lg text-black text-xs focus:outline-none focus:border-blue-600 bg-white"
                        >
                          <option value="Creator / Entertainer">Creator / Entertainer</option>
                          <option value="Musician / Performing Artist">Musician / Performing Artist</option>
                          <option value="Athlete / Sports">Athlete / Sports</option>
                          <option value="Journalist / Media">Journalist / Media</option>
                          <option value="Brand / Business">Brand / Business</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="font-medium text-neutral-900">Public Profile / Press Link (Optional)</label>
                        <input
                          type="url"
                          value={notabilityLink}
                          onChange={(e) => setNotabilityLink(e.target.value)}
                          placeholder="https://instagram.com/... or article"
                          className="w-full px-3.5 py-2.5 border border-neutral-200 rounded-lg text-black text-xs focus:outline-none focus:border-blue-600 bg-white"
                        />
                      </div>
                    </div>

                    {/* Secure File Upload */}
                    <div className="space-y-1.5 pt-1">
                      <label className="font-medium text-neutral-900 flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-blue-600 stroke-[1.75]" />
                        <span>Secure Government ID Document Upload</span>
                      </label>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp,application/pdf"
                        onChange={handleDocumentSelect}
                        className="hidden"
                      />
                      <div className="flex items-center gap-3 flex-wrap">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className={`px-4 min-h-[40px] py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-2 ${
                            documentUploaded
                              ? 'bg-blue-50 text-blue-700 border border-blue-200'
                              : 'bg-neutral-100 hover:bg-neutral-200 text-black'
                          }`}
                        >
                          <Upload className="w-3.5 h-3.5 stroke-[1.75]" />
                          <span className="truncate max-w-[220px]">
                            {documentUploaded ? `Selected: ${documentFileName}` : 'Select ID File'}
                          </span>
                        </button>
                        {documentUploaded && (
                          <span className="text-xs font-semibold text-blue-600 flex items-center gap-1">
                            <Check className="w-3.5 h-3.5" />
                            <span>Document attached</span>
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-neutral-900">
                        Accepted: JPG, PNG, WebP, or PDF up to 10 MB. Encrypted and strictly confidential.
                      </p>
                    </div>
                  </div>

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={!isOrganicEligible || isSubmitting}
                      className="w-full min-h-[44px] py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs sm:text-[13px] font-semibold rounded-xl transition-colors cursor-pointer text-center"
                    >
                      {isSubmitting
                        ? 'Uploading & Submitting...'
                        : isOrganicEligible
                        ? 'Submit Verification Request'
                        : 'Complete Requirements to Submit'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* SECTION 2: PAID VERIFICATION */}
          {activeRoute === 'paid' && (
            <div className="space-y-6">
              {/* 1. Clear Pricing Information */}
              <section className="space-y-2 pb-5 border-b border-neutral-100">
                <span className="text-xs font-medium text-neutral-900 block">
                  Paid verification subscription
                </span>
                <div className="py-1 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold text-black">Creator X Premium Verification</p>
                      <VerifiedBadge size="xs" />
                    </div>
                    <p className="text-xs text-neutral-900 mt-0.5">
                      Direct verification path with prioritized review &amp; impersonation protection
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-lg font-semibold tabular-nums tracking-tight text-black">R 180.00</span>
                    <span className="text-[11px] text-neutral-900 block">per month</span>
                  </div>
                </div>
              </section>

              {/* 2. Requirements & Terms */}
              <section className="space-y-1 pb-5 border-b border-neutral-100 text-xs">
                <span className="text-xs font-medium text-neutral-900 block">
                  Requirements &amp; verification terms
                </span>
                <div className="divide-y divide-neutral-100">
                  <div className="py-3.5">
                    <p className="font-semibold text-black">Identity Authentication</p>
                    <p className="text-xs text-neutral-900 mt-1 leading-relaxed">
                      Payment does not bypass identity authentication. A legitimate government ID is required.
                    </p>
                  </div>
                  <div className="py-3.5">
                    <p className="font-semibold text-black">Active Protection</p>
                    <p className="text-xs text-neutral-900 mt-1 leading-relaxed">
                      Proactive impersonation monitoring, priority support, and verified badge display.
                    </p>
                  </div>
                </div>
              </section>

              {/* 3. Payment Method */}
              <section className="space-y-1 pb-5 border-b border-neutral-100 text-xs">
                <span className="text-xs font-medium text-neutral-900 block">
                  Payment method
                </span>
                <div className="divide-y divide-neutral-100">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('payfast')}
                    className="w-full py-3.5 text-left hover:bg-neutral-50/70 transition-colors cursor-pointer flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className={`text-xs font-semibold ${paymentMethod === 'payfast' ? 'text-blue-600' : 'text-black'}`}>
                        PayFast Instant EFT
                      </p>
                      <p className="text-xs text-neutral-900 mt-0.5">
                        FNB, Capitec, Nedbank, Standard Bank
                      </p>
                    </div>
                    <span
                      className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                        paymentMethod === 'payfast' ? 'border-blue-600' : 'border-neutral-300'
                      }`}
                    >
                      {paymentMethod === 'payfast' && <span className="w-2 h-2 rounded-full bg-blue-600" />}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('card')}
                    className="w-full py-3.5 text-left hover:bg-neutral-50/70 transition-colors cursor-pointer flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className={`text-xs font-semibold ${paymentMethod === 'card' ? 'text-blue-600' : 'text-black'}`}>
                        Credit / Debit Card
                      </p>
                      <p className="text-xs text-neutral-900 mt-0.5">
                        Visa and Mastercard secure checkout
                      </p>
                    </div>
                    <span
                      className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                        paymentMethod === 'card' ? 'border-blue-600' : 'border-neutral-300'
                      }`}
                    >
                      {paymentMethod === 'card' && <span className="w-2 h-2 rounded-full bg-blue-600" />}
                    </span>
                  </button>
                </div>
              </section>

              {/* 4. Verification Status after Submission */}
              {verificationData.paidSubscription && (
                <div className="py-3 border-b border-neutral-100 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-semibold text-black">
                      {verificationData.paidSubscription.status === 'active'
                        ? 'Active Paid Subscription'
                        : verificationData.paidSubscription.status === 'payment_pending'
                        ? 'Pending Review & Payment Setup'
                        : 'Paid Verification Subscription'}
                    </p>
                    <p className="text-xs text-neutral-900 tabular-nums mt-0.5">
                      Status: {verificationData.paidSubscription.status.replace(/_/g, ' ')} · Next Renewal: {verificationData.paidSubscription.nextRenewal}
                    </p>
                  </div>
                  {(verificationData.paidSubscription.status === 'active' || verificationData.paidSubscription.status === 'payment_pending') && (
                    <button
                      type="button"
                      onClick={() => void cancelPaidVerification()}
                      className="text-xs font-semibold text-red-600 hover:underline cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              )}

              {/* Application Form for Paid Tier */}
              {verificationData.status !== 'under_review' && verificationData.status !== 'approved' && (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="space-y-1">
                    <span className="text-xs font-semibold text-black block">
                      Identity credentials for paid verification
                    </span>
                    <p className="text-xs text-neutral-900">
                      Submit your identity documents to activate your monthly verified badge.
                    </p>
                  </div>

                  <div className="space-y-3.5 text-xs">
                    <div className="space-y-1">
                      <label className="font-medium text-neutral-900">Legal Full Name</label>
                      <input
                        type="text"
                        required
                        value={legalName}
                        onChange={(e) => setLegalName(e.target.value)}
                        placeholder="Full legal name"
                        className="w-full px-3.5 py-2.5 border border-neutral-200 rounded-lg text-black text-xs focus:outline-none focus:border-blue-600 bg-white"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="font-medium text-neutral-900">Government Document Type</label>
                        <select
                          value={documentType}
                          onChange={(e) => setDocumentType(e.target.value as 'id_card' | 'passport' | 'drivers_license')}
                          className="w-full px-3.5 py-2.5 border border-neutral-200 rounded-lg text-black text-xs focus:outline-none focus:border-blue-600 bg-white"
                        >
                          <option value="id_card">South African Smart ID Card</option>
                          <option value="passport">Passport</option>
                          <option value="drivers_license">Driver&apos;s License</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="font-medium text-neutral-900">Document / ID Number</label>
                        <input
                          type="text"
                          required
                          value={documentNumber}
                          onChange={(e) => setDocumentNumber(e.target.value)}
                          placeholder="e.g. 9508120000085"
                          className="w-full px-3.5 py-2.5 border border-neutral-200 rounded-lg text-black tabular-nums text-xs focus:outline-none focus:border-blue-600 bg-white"
                        />
                      </div>
                    </div>

                    {/* Secure File Upload */}
                    <div className="space-y-1.5 pt-1">
                      <label className="font-medium text-neutral-900 flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-blue-600 stroke-[1.75]" />
                        <span>Upload Identity Document (Confidential)</span>
                      </label>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp,application/pdf"
                        onChange={handleDocumentSelect}
                        className="hidden"
                      />
                      <div className="flex items-center gap-3 flex-wrap">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className={`px-4 min-h-[40px] py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-2 ${
                            documentUploaded
                              ? 'bg-blue-50 text-blue-700 border border-blue-200'
                              : 'bg-neutral-100 hover:bg-neutral-200 text-black'
                          }`}
                        >
                          <Upload className="w-3.5 h-3.5 stroke-[1.75]" />
                          <span className="truncate max-w-[220px]">
                            {documentUploaded ? `Selected: ${documentFileName}` : 'Select ID File'}
                          </span>
                        </button>
                        {documentUploaded && (
                          <span className="text-xs font-semibold text-blue-600 flex items-center gap-1">
                            <Check className="w-3.5 h-3.5" />
                            <span>Document attached</span>
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Terms Agreement Checkbox */}
                    <div className="pt-2 flex items-start gap-2.5">
                      <input
                        type="checkbox"
                        id="paid_terms_agreement"
                        checked={agreedTerms}
                        onChange={(e) => setAgreedTerms(e.target.checked)}
                        className="mt-0.5 rounded text-blue-600 focus:ring-blue-600 cursor-pointer"
                      />
                      <label htmlFor="paid_terms_agreement" className="text-xs text-neutral-900 cursor-pointer leading-relaxed">
                        I acknowledge the monthly rate of R 180.00/month. Identity verification review is completed first; no card charge occurs until your application is approved and you complete payment setup.
                      </label>
                    </div>
                  </div>

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={!agreedTerms || !documentUploaded || isSubmitting}
                      className="w-full min-h-[44px] py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs sm:text-[13px] font-semibold rounded-xl transition-colors cursor-pointer text-center"
                    >
                      {isSubmitting ? 'Uploading & Submitting...' : 'Submit Verification Application'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

        </div>
      </div>
    </div>
  );
};
