import React, { useState } from 'react';
import { X, ChevronDown } from 'lucide-react';
import { useCreatorX } from '../../../services/creatorxState';

interface HelpSupportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const HelpSupportModal: React.FC<HelpSupportModalProps> = ({
  isOpen,
  onClose
}) => {
  const { currentUser, setCurrentTab } = useCreatorX();
  const [activeTab, setActiveTab] = useState<'faq' | 'guidelines' | 'contact'>('faq');
  const [replyEmail, setReplyEmail] = useState(
    currentUser?.email && currentUser.email !== 'guest@creatorx.app' ? currentUser.email : ''
  );
  const [reportText, setReportText] = useState('');
  const [reportCategory, setReportCategory] = useState('question');
  const [reportTicket, setReportTicket] = useState<string | null>(null);
  const [reportError, setReportError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [openFaq, setOpenFaq] = useState<number | null>(0);

  if (!isOpen) return null;

  const faqs = [
    {
      q: "How do I enter an Arena tournament?",
      a: "Tap Arena in bottom navigation, select any live competition, and tap 'Enter Competition'. Upload or record your video clip."
    },
    {
      q: "How does Arena voting work?",
      a: "Users can vote for one participant per competition. Votes are registered live and recorded permanently for that round."
    },
    {
      q: "When can I withdraw my earnings?",
      a: "Once your balance reaches R 100.00, open Menu > Earnings & Balance and request an EFT transfer to your bank account."
    },
    {
      q: "How does verification work?",
      a: "Apply through Menu > Verification Program via organic qualification or paid identity verification."
    }
  ];

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setReportError(null);
    const resolvedEmail = (
      replyEmail.trim() ||
      (currentUser?.email && currentUser.email !== 'guest@creatorx.app' ? currentUser.email : '')
    ).trim();
    if (!resolvedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(resolvedEmail)) {
      setReportError('Please enter a valid email address so our team can reply.');
      return;
    }
    if (reportText.trim().length < 10) {
      setReportError('Please enter at least 10 characters.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: (currentUser?.name && !currentUser.uid.startsWith('guest_') ? currentUser.name : 'Creator X Visitor'),
          email: resolvedEmail,
          topic: reportCategory,
          message: reportText.trim()
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setReportError(data?.error || 'Could not submit request. Please try again.');
      } else {
        setReportTicket(data.referenceId || `CRX-${Math.floor(100000 + Math.random() * 900000)}`);
        setReportText('');
      }
    } catch {
      setReportError('Network error while submitting request.');
    } finally {
      setSubmitting(false);
    }
  };

  const openPublicPage = (
    page: 'about' | 'contact' | 'privacy' | 'terms' | 'guidelines' | 'copyright' | 'reporting' | 'cookies'
  ) => {
    onClose();
    setCurrentTab(page);
  };

  return (
    <div 
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4 select-none animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div 
        className="w-full max-w-xl bg-white rounded-t-2xl sm:rounded-2xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden border border-neutral-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-neutral-100 bg-white shrink-0">
          <div>
            <h2 className="text-base sm:text-lg font-semibold tracking-tight text-black">
              Help &amp; Support
            </h2>
            <p className="text-xs text-neutral-900 mt-0.5">
              Frequently asked questions &amp; direct support
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-11 h-11 min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-full text-black hover:bg-neutral-100 transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5 stroke-[1.75]" />
          </button>
        </div>

        {/* Clean Sub-Navigation Tabs */}
        <div className="flex items-center gap-6 px-6 pt-3 pb-2 border-b border-neutral-100 shrink-0 text-xs overflow-x-auto no-scrollbar">
          <button
            onClick={() => setActiveTab('faq')}
            className={`py-1.5 cursor-pointer transition-colors whitespace-nowrap ${
              activeTab === 'faq'
                ? 'font-semibold text-blue-600 border-b-2 border-blue-600'
                : 'font-medium text-neutral-900 hover:text-black'
            }`}
          >
            FAQs
          </button>
          <button
            onClick={() => setActiveTab('guidelines')}
            className={`py-1.5 cursor-pointer transition-colors whitespace-nowrap ${
              activeTab === 'guidelines'
                ? 'font-semibold text-blue-600 border-b-2 border-blue-600'
                : 'font-medium text-neutral-900 hover:text-black'
            }`}
          >
            Community Rules
          </button>
          <button
            onClick={() => setActiveTab('contact')}
            className={`py-1.5 cursor-pointer transition-colors whitespace-nowrap ${
              activeTab === 'contact'
                ? 'font-semibold text-blue-600 border-b-2 border-blue-600'
                : 'font-medium text-neutral-900 hover:text-black'
            }`}
          >
            Contact Us
          </button>
        </div>

        {/* Scrollable Content with Generous Breathing Room */}
        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">

          {/* TAB 1: FAQS */}
          {activeTab === 'faq' && (
            <div className="divide-y divide-neutral-100">
              {faqs.map((faq, idx) => (
                <div key={idx} className="py-4">
                  <button
                    onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                    className="w-full flex items-center justify-between text-left cursor-pointer group"
                  >
                    <span className="text-[13px] font-semibold text-black group-hover:underline pr-4">
                      {faq.q}
                    </span>
                    <ChevronDown className={`w-4 h-4 text-neutral-900 shrink-0 transition-transform ${openFaq === idx ? 'rotate-180' : ''}`} />
                  </button>
                  {openFaq === idx && (
                    <p className="text-xs text-neutral-900 mt-2 leading-relaxed">
                      {faq.a}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* TAB 2: GUIDELINES */}
          {activeTab === 'guidelines' && (
            <div className="space-y-4 text-xs text-neutral-900 leading-relaxed">
              <h3 className="text-xs font-medium text-neutral-900">
                Creator X community standards
              </h3>
              <div className="space-y-3">
                <p><span className="font-semibold text-black">1. Originality: </span>Post only content you own or have permission to broadcast.</p>
                <p><span className="font-semibold text-black">2. Fair Competition: </span>No vote buying, automated scripts, or fraudulent activity.</p>
                <p><span className="font-semibold text-black">3. Respectful Interaction: </span>Zero tolerance for harassment, abuse, or hate speech.</p>
                <p><span className="font-semibold text-black">4. Safety: </span>No dangerous stunts or prohibited content.</p>
              </div>
            </div>
          )}

          {/* TAB 3: CONTACT US */}
          {activeTab === 'contact' && (
            <div className="space-y-5">
              <h3 className="text-xs font-medium text-neutral-900">
                Submit support request
              </h3>

              {reportError && (
                <div className="py-2.5 px-3.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl font-medium">
                  {reportError}
                </div>
              )}

              {reportTicket && (
                <div className="py-2.5 px-3.5 text-xs text-black bg-blue-50 border border-blue-200 rounded-xl">
                  <p className="font-semibold tabular-nums">Ticket #{reportTicket} received. We will respond via email.</p>
                </div>
              )}

              <form onSubmit={handleReportSubmit} className="space-y-4 text-xs">
                <div className="space-y-1">
                  <label className="font-semibold text-neutral-900">Topic</label>
                  <select
                    value={reportCategory}
                    onChange={(e) => setReportCategory(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-neutral-200 rounded-xl text-black font-normal focus:outline-none focus:border-blue-600 bg-white"
                  >
                    <option value="question">General Question</option>
                    <option value="payout">Payout or Earnings</option>
                    <option value="verification">Verification Assistance</option>
                    <option value="bug">Bug Report</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-neutral-900">Your Email</label>
                  <input
                    type="email"
                    required
                    value={replyEmail}
                    onChange={(e) => setReplyEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3.5 py-2.5 border border-neutral-200 rounded-xl text-black font-normal focus:outline-none focus:border-blue-600 bg-white"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-neutral-900">Your Message</label>
                  <textarea
                    required
                    rows={4}
                    value={reportText}
                    onChange={(e) => setReportText(e.target.value)}
                    placeholder="Describe your issue or question..."
                    className="w-full px-3.5 py-2.5 border border-neutral-200 rounded-xl text-black font-normal focus:outline-none focus:border-blue-600 bg-white"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs sm:text-[13px] font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  {submitting ? 'Sending...' : 'Send Message'}
                </button>
              </form>
            </div>
          )}

          {/* Public Info & Policy Shortcuts */}
          <div className="pt-4 border-t border-neutral-100 flex flex-wrap items-center gap-4 text-xs">
            <button type="button" onClick={() => openPublicPage('about')} className="font-semibold text-neutral-900 hover:text-blue-600 cursor-pointer">
              About
            </button>
            <button type="button" onClick={() => openPublicPage('contact')} className="font-semibold text-neutral-900 hover:text-blue-600 cursor-pointer">
              Contact Page
            </button>
            <button type="button" onClick={() => openPublicPage('privacy')} className="font-semibold text-neutral-900 hover:text-blue-600 cursor-pointer">
              Privacy Policy
            </button>
            <button type="button" onClick={() => openPublicPage('terms')} className="font-semibold text-neutral-900 hover:text-blue-600 cursor-pointer">
              Terms
            </button>
            <button type="button" onClick={() => openPublicPage('guidelines')} className="font-semibold text-neutral-900 hover:text-blue-600 cursor-pointer">
              Community Guidelines
            </button>
            <button type="button" onClick={() => openPublicPage('copyright')} className="font-semibold text-neutral-900 hover:text-blue-600 cursor-pointer">
              Copyright &amp; IP
            </button>
            <button type="button" onClick={() => openPublicPage('reporting')} className="font-semibold text-neutral-900 hover:text-blue-600 cursor-pointer">
              Content Reporting
            </button>
            <button type="button" onClick={() => openPublicPage('cookies')} className="font-semibold text-neutral-900 hover:text-blue-600 cursor-pointer">
              Cookies &amp; Ads
            </button>
          </div>

        </div>
      </div>
    </div>
  );
};
