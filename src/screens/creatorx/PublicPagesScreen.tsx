import React, { useEffect, useState } from 'react';
import { ArrowLeft, Send, CheckCircle2, AlertCircle } from 'lucide-react';
import { useCreatorX, CreatorXTab } from '../../services/creatorxState';
import { CREATOR_GUIDES, GuideArticle, getRelatedGuides } from '../../data/guidesData';
import { EDITORIAL_PAGES } from '../../data/editorialPagesData';
import {
  CONSENT_UPDATED_EVENT,
  isCmpRequiredRegion,
  openCookieSettings,
  readStoredConsentDecision,
  readStoredPersonalizationDecision,
  saveConsentDecision
} from '../../services/adSenseManager';
import {
  EditorialDocumentView,
  EditorialTableBlock
} from '../../components/creatorx/EditorialDocumentView';
import { AdSlot } from '../../components/creatorx/AdSlot';

export type PublicPageId =
  | 'about'
  | 'contact'
  | 'privacy'
  | 'terms'
  | 'guidelines'
  | 'copyright'
  | 'reporting'
  | 'cookies'
  | 'guides';

interface PublicPagesScreenProps {
  page: PublicPageId;
}

export const CreatorXPublicFooter: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { setCurrentTab } = useCreatorX();

  const links: Array<{ id: PublicPageId; label: string; href: string }> = [
    { id: 'guides', label: 'Creator Handbook', href: '/guides' },
    { id: 'about', label: 'About', href: '/about' },
    { id: 'contact', label: 'Contact', href: '/contact' },
    { id: 'privacy', label: 'Privacy Policy', href: '/privacy' },
    { id: 'terms', label: 'Terms of Service', href: '/terms' },
    { id: 'guidelines', label: 'Community Guidelines', href: '/guidelines' },
    { id: 'copyright', label: 'Copyright & IP', href: '/copyright' },
    { id: 'reporting', label: 'Reporting & Removal', href: '/reporting' },
    { id: 'cookies', label: 'Cookie Policy', href: '/cookies' }
  ];

  const handleSpaNav = (e: React.MouseEvent<HTMLAnchorElement>, tab: CreatorXTab) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    setCurrentTab(tab);
  };

  return (
    <footer
      aria-label="Creator X Site Footer"
      className={`w-full border-t border-neutral-200 bg-white text-neutral-800 ${
        compact ? 'py-5 px-4 mt-8' : 'py-10 px-4 sm:px-6 mt-14'
      }`}
    >
      <div className="max-w-[960px] mx-auto flex flex-col gap-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <a
              href="/"
              onClick={(e) => handleSpaNav(e, 'home')}
              className="text-sm font-bold tracking-[0.08em] uppercase text-black hover:opacity-80 transition-opacity focus:outline-none focus-visible:underline"
            >
              CREATOR <span className="text-red-600">X</span>
            </a>
            <span className="text-xs text-neutral-600">&copy; 2026 Creator X &bull; South Africa</span>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs font-medium">
            <a href="/" onClick={(e) => handleSpaNav(e, 'home')} className="text-neutral-700 hover:text-black transition-colors">
              Feed
            </a>
            <a href="/community" onClick={(e) => handleSpaNav(e, 'community')} className="text-neutral-700 hover:text-black transition-colors">
              Community
            </a>
            <a href="/arena" onClick={(e) => handleSpaNav(e, 'arena')} className="text-neutral-700 hover:text-black transition-colors">
              Arena
            </a>
            <a href="/campaigns" onClick={(e) => handleSpaNav(e, 'campaigns')} className="text-neutral-700 hover:text-black transition-colors">
              Brand Campaigns
            </a>
            <a href="/search" onClick={(e) => handleSpaNav(e, 'search')} className="text-neutral-700 hover:text-black transition-colors">
              Search
            </a>
          </div>
        </div>

        <nav
          aria-label="Legal and Public Information"
          className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-4 border-t border-neutral-100"
        >
          {links.map((item) => (
            <a
              key={item.id}
              href={item.href}
              onClick={(e) => handleSpaNav(e, item.id)}
              className="text-xs text-neutral-700 hover:text-black hover:underline transition-colors focus:outline-none focus-visible:underline"
            >
              {item.label}
            </a>
          ))}
          <button
            type="button"
            onClick={() => openCookieSettings()}
            className="text-xs font-medium text-neutral-800 hover:text-black underline underline-offset-4 transition-colors cursor-pointer focus:outline-none"
          >
            Cookie settings
          </button>
        </nav>
      </div>
    </footer>
  );
};

export const NotFoundScreen: React.FC = () => {
  const { setCurrentTab } = useCreatorX();

  const handleSpaNav = (e: React.MouseEvent<HTMLAnchorElement>, tab: CreatorXTab) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    setCurrentTab(tab);
  };

  return (
    <div className="h-full w-full bg-white text-neutral-950 overflow-y-auto overflow-x-hidden flex flex-col justify-between">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-neutral-200">
        <div className="max-w-[960px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <a
            href="/"
            onClick={(e) => handleSpaNav(e, 'home')}
            className="text-[15px] sm:text-base font-bold tracking-[0.08em] uppercase text-black"
          >
            CREATOR <span className="text-red-600">X</span>
          </a>
          <a
            href="/"
            onClick={(e) => handleSpaNav(e, 'home')}
            className="px-3.5 py-2 rounded-lg bg-neutral-900 hover:bg-black text-white text-xs font-medium transition-colors"
          >
            Back to Feed
          </a>
        </div>
      </header>

      <main className="max-w-[580px] mx-auto px-4 sm:px-6 py-16 text-center space-y-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-red-600">Error 404</p>
        <h1 className="text-2xl sm:text-3xl font-semibold text-neutral-950 tracking-tight">
          Page not found
        </h1>
        <p className="text-[15px] text-neutral-700 leading-relaxed">
          The Creator X page or URL you requested does not exist or may have moved. Use the links below to continue browsing.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <a
            href="/"
            onClick={(e) => handleSpaNav(e, 'home')}
            className="px-4 py-2 rounded-lg bg-neutral-900 hover:bg-black text-white text-xs font-medium transition-colors"
          >
            Go to Home Feed
          </a>
          <a
            href="/guides"
            onClick={(e) => handleSpaNav(e, 'guides')}
            className="px-4 py-2 rounded-lg border border-neutral-300 hover:border-neutral-900 text-neutral-900 text-xs font-medium transition-colors"
          >
            Creator Handbook
          </a>
          <a
            href="/about"
            onClick={(e) => handleSpaNav(e, 'about')}
            className="px-4 py-2 rounded-lg border border-neutral-300 hover:border-neutral-900 text-neutral-900 text-xs font-medium transition-colors"
          >
            About Creator X
          </a>
        </div>
      </main>

      <CreatorXPublicFooter />
    </div>
  );
};

export const PublicPagesScreen: React.FC<PublicPagesScreenProps> = ({ page }) => {
  const {
    setCurrentTab,
    currentUser,
    openAuthModal,
    privacySettings,
    updatePrivacySettings,
    selectedGuideSlug,
    setSelectedGuideSlug,
    authSessionToken
  } = useCreatorX();

  const [contactName, setContactName] = useState(
    currentUser?.name && !currentUser.uid.startsWith('guest_') ? currentUser.name : ''
  );
  const [contactEmail, setContactEmail] = useState(
    currentUser?.email && currentUser.email !== 'guest@creatorx.app' ? currentUser.email : ''
  );
  const [contactTopic, setContactTopic] = useState('general');
  const [contactMessage, setContactMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);
  const [contactSuccessRef, setContactSuccessRef] = useState<string | null>(null);

  const [selectedGuideCategory, setSelectedGuideCategory] = useState<string>('All');
  const [consentDecision, setConsentDecision] = useState(() => readStoredConsentDecision());
  const [consentPersonalized, setConsentPersonalized] = useState(
    () => readStoredConsentDecision() === 'granted' && readStoredPersonalizationDecision() === true
  );

  useEffect(() => {
    const syncConsent = () => {
      const next = readStoredConsentDecision();
      setConsentDecision(next);
      setConsentPersonalized(next === 'granted' && readStoredPersonalizationDecision() === true);
    };
    syncConsent();
    if (typeof window === 'undefined') return;
    window.addEventListener(CONSENT_UPDATED_EVENT, syncConsent);
    return () => window.removeEventListener(CONSENT_UPDATED_EVENT, syncConsent);
  }, []);
  const activeGuide: GuideArticle | null = selectedGuideSlug
    ? CREATOR_GUIDES.find((g) => g.slug === selectedGuideSlug) || null
    : null;
  const setActiveGuide = (guide: GuideArticle | null) => {
    setSelectedGuideSlug(guide ? guide.slug : null);
    if (typeof window !== 'undefined') {
      const scrollable = document.getElementById('public-pages-scroll-root');
      if (scrollable) scrollable.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const guideCategories = ['All', ...Array.from(new Set(CREATOR_GUIDES.map((g) => g.category)))];
  const filteredGuides =
    selectedGuideCategory === 'All'
      ? CREATOR_GUIDES
      : CREATOR_GUIDES.filter((g) => g.category === selectedGuideCategory);

  const navTabs: Array<{ id: PublicPageId; label: string; href: string }> = [
    { id: 'guides', label: 'Handbook', href: '/guides' },
    { id: 'about', label: 'About', href: '/about' },
    { id: 'contact', label: 'Contact', href: '/contact' },
    { id: 'privacy', label: 'Privacy', href: '/privacy' },
    { id: 'terms', label: 'Terms', href: '/terms' },
    { id: 'guidelines', label: 'Guidelines', href: '/guidelines' },
    { id: 'copyright', label: 'Copyright', href: '/copyright' },
    { id: 'reporting', label: 'Reporting', href: '/reporting' },
    { id: 'cookies', label: 'Cookies', href: '/cookies' }
  ];

  const handleSpaNav = (e: React.MouseEvent<HTMLAnchorElement>, tab: CreatorXTab) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    setCurrentTab(tab);
  };

  const openContactWithTopic = (e: React.MouseEvent<HTMLAnchorElement>, topic: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    setContactTopic(topic);
    setCurrentTab('contact');
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactError(null);
    setContactSuccessRef(null);

    if (!contactName.trim() || contactName.trim().length < 2) {
      setContactError('Please enter your full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail.trim())) {
      setContactError('Please enter a valid email address.');
      return;
    }
    if (!contactMessage.trim() || contactMessage.trim().length < 10) {
      setContactError('Please enter a message of at least 10 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authSessionToken ? { Authorization: `Bearer ${authSessionToken}` } : {})
        },
        body: JSON.stringify({
          name: contactName.trim(),
          email: contactEmail.trim(),
          topic: contactTopic,
          message: contactMessage.trim()
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setContactError(data?.error || 'Could not send your message. Please try again.');
      } else {
        setContactSuccessRef(data.referenceId || 'CX-RECEIVED');
        setContactMessage('');
      }
    } catch {
      setContactError(
        'Network error while sending your message. You can also email ndamulelomakushu63@gmail.com directly.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      id="public-pages-scroll-root"
      className="h-full w-full bg-white text-neutral-950 overflow-y-auto overflow-x-hidden pb-16"
    >
      {/* Clean Sticky Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-neutral-200">
        <div className="max-w-[960px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <a
              href="/"
              onClick={(e) => handleSpaNav(e, 'home')}
              className="w-9 h-9 -ml-2 rounded-full text-neutral-900 hover:bg-neutral-100 flex items-center justify-center transition-colors shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900"
              aria-label="Back to Creator X Feed"
              title="Back to Home"
            >
              <ArrowLeft className="w-4 h-4 stroke-[2]" />
            </a>
            <a
              href="/"
              onClick={(e) => handleSpaNav(e, 'home')}
              className="text-[15px] font-bold tracking-[0.08em] uppercase text-black whitespace-nowrap focus:outline-none focus-visible:underline"
            >
              CREATOR <span className="text-red-600">X</span>
            </a>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href="/community"
              onClick={(e) => handleSpaNav(e, 'community')}
              className="hidden sm:inline-flex px-2.5 py-1.5 text-xs font-medium text-neutral-700 hover:text-black transition-colors"
            >
              Community
            </a>
            <a
              href="/arena"
              onClick={(e) => handleSpaNav(e, 'arena')}
              className="hidden sm:inline-flex px-2.5 py-1.5 text-xs font-medium text-neutral-700 hover:text-black transition-colors"
            >
              Arena
            </a>
            {!currentUser || currentUser.uid.startsWith('guest_') ? (
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="px-3.5 py-1.5 rounded-lg bg-neutral-900 hover:bg-black text-white text-xs font-medium transition-colors cursor-pointer"
              >
                Sign in
              </button>
            ) : (
              <a
                href="/profile"
                onClick={(e) => handleSpaNav(e, 'profile')}
                className="px-3 py-1.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-950 text-xs font-medium transition-colors"
              >
                @{currentUser.username || 'profile'}
              </a>
            )}
          </div>
        </div>

        {/* Calm Underline Sub-Navigation */}
        <nav
          aria-label="Public Pages Navigation"
          className="max-w-[960px] mx-auto px-4 sm:px-6 flex items-center gap-5 overflow-x-auto no-scrollbar border-t border-neutral-100"
        >
          {navTabs.map(({ id, label, href }) => {
            const active = page === id;
            return (
              <a
                key={id}
                href={href}
                onClick={(e) => handleSpaNav(e, id)}
                className={`py-2.5 text-xs whitespace-nowrap border-b-2 transition-colors focus:outline-none focus-visible:text-black ${
                  active
                    ? 'border-neutral-950 text-neutral-950 font-semibold'
                    : 'border-transparent text-neutral-600 hover:text-neutral-950 font-medium'
                }`}
              >
                {label}
              </a>
            );
          })}
        </nav>
      </header>

      {/* Main Content */}
      <main className="max-w-[960px] mx-auto px-4 sm:px-6 py-10 sm:py-12">
        {/* EDITORIAL PAGES (/about, /privacy, /terms, /guidelines, /copyright, /reporting) */}
        {(page === 'about' ||
          page === 'privacy' ||
          page === 'terms' ||
          page === 'guidelines' ||
          page === 'copyright' ||
          page === 'reporting') && (
          <EditorialDocumentView
            doc={EDITORIAL_PAGES[page]}
            bottomSlot={
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[13.5px]">
                <a
                  href="/guides"
                  onClick={(e) => handleSpaNav(e, 'guides')}
                  className="font-medium text-neutral-950 underline underline-offset-4 hover:text-blue-700"
                >
                  Browse the Creator Handbook
                </a>
                <a
                  href="/contact"
                  onClick={(e) =>
                    openContactWithTopic(
                      e,
                      page === 'privacy'
                        ? 'privacy'
                        : page === 'copyright'
                        ? 'copyright'
                        : page === 'reporting'
                        ? 'reporting'
                        : 'general'
                    )
                  }
                  className="font-medium text-neutral-950 underline underline-offset-4 hover:text-blue-700"
                >
                  Contact Support
                </a>
                {page !== 'privacy' && (
                  <a
                    href="/privacy"
                    onClick={(e) => handleSpaNav(e, 'privacy')}
                    className="font-medium text-neutral-700 hover:text-neutral-950"
                  >
                    Privacy Policy
                  </a>
                )}
                {page !== 'guidelines' && (
                  <a
                    href="/guidelines"
                    onClick={(e) => handleSpaNav(e, 'guidelines')}
                    className="font-medium text-neutral-700 hover:text-neutral-950"
                  >
                    Community Guidelines
                  </a>
                )}
              </div>
            }
          />
        )}

        {/* COOKIE POLICY WITH LIVE CONSENT CONTROLS */}
        {page === 'cookies' && (
          <EditorialDocumentView
            doc={EDITORIAL_PAGES.cookies}
            topSlot={
              <section className="py-5 border-y border-neutral-200 flex flex-col gap-4">
                <div className="space-y-1 max-w-2xl">
                  <h2 className="text-[15px] font-semibold text-neutral-950">
                    Manage Advertising Preferences
                  </h2>
                  <p className="text-[13.5px] leading-relaxed text-neutral-700">
                    Default state is denied under Google Consent Mode v2. Choose <strong>Essential Only</strong> to block all advertising scripts, <strong>Non-Personalized Ads</strong> to permit contextual Google AdSense ads while blocking Adsterra and profiling (outside EEA/UK/Switzerland), or <strong>Allow All Ads</strong> to permit all eligible mainstream placements. In EEA, UK, and Switzerland, advertising remains paused until a certified CMP is active.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      saveConsentDecision('essential', false);
                      updatePrivacySettings({ personalizedAds: false });
                      setConsentDecision('essential');
                      setConsentPersonalized(false);
                    }}
                    className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      consentDecision !== 'granted'
                        ? 'bg-neutral-950 text-white'
                        : 'border border-neutral-300 text-neutral-900 hover:border-neutral-950'
                    }`}
                  >
                    Essential Only
                  </button>
                  {!isCmpRequiredRegion() && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          saveConsentDecision('granted', false);
                          updatePrivacySettings({ personalizedAds: false });
                          setConsentDecision('granted');
                          setConsentPersonalized(false);
                        }}
                        className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                          consentDecision === 'granted' && !consentPersonalized
                            ? 'bg-neutral-950 text-white'
                            : 'border border-neutral-300 text-neutral-900 hover:border-neutral-950'
                        }`}
                      >
                        Non-Personalized Ads
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          saveConsentDecision('granted', true);
                          updatePrivacySettings({ personalizedAds: true });
                          setConsentDecision('granted');
                          setConsentPersonalized(true);
                        }}
                        className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                          consentDecision === 'granted' && consentPersonalized
                            ? 'bg-blue-600 text-white hover:bg-blue-700'
                            : 'border border-neutral-300 text-neutral-900 hover:border-neutral-950'
                        }`}
                      >
                        Allow All Ads
                      </button>
                    </>
                  )}
                </div>
              </section>
            }
          />
        )}

        {/* CONTACT PAGE */}
        {page === 'contact' && (
          <div className="max-w-[740px] mx-auto space-y-10">
            <header className="pb-6 border-b border-neutral-200 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
                Contact Creator X
              </p>
              <h1 className="text-[28px] sm:text-[34px] font-semibold leading-[1.2] tracking-[-0.02em] text-neutral-950">
                Get in touch with our team
              </h1>
              <p className="text-[16px] leading-[1.6] text-neutral-700">
                Reach out for creator account help, Arena competition questions, partnership inquiries, copyright notices, content removal requests, or POPIA privacy requests.
              </p>
            </header>

            <section className="grid grid-cols-1 sm:grid-cols-3 gap-6 pb-8 border-b border-neutral-200 text-[14px]">
              <div className="space-y-1">
                <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Email</p>
                <a
                  href="mailto:ndamulelomakushu63@gmail.com"
                  className="font-medium text-neutral-950 underline underline-offset-4 hover:text-blue-700 break-all"
                >
                  ndamulelomakushu63@gmail.com
                </a>
              </div>
              <div className="space-y-1">
                <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Jurisdiction</p>
                <p className="text-neutral-900">Republic of South Africa</p>
              </div>
              <div className="space-y-1">
                <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Target Response</p>
                <p className="text-neutral-900">1–2 business days (24h urgent safety/IP)</p>
              </div>
            </section>

            <form onSubmit={handleContactSubmit} className="space-y-5">
              <h2 className="text-[20px] font-semibold text-neutral-950">Send a Message</h2>

              {contactError && (
                <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-[13.5px] flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{contactError}</span>
                </div>
              )}

              {contactSuccessRef && (
                <div className="p-3.5 rounded-lg bg-neutral-50 border border-neutral-300 text-neutral-900 text-[13.5px] flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-neutral-900 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Message received (Ref: {contactSuccessRef})</p>
                    <p className="text-neutral-700 mt-0.5">
                      Our team will reply to {contactEmail || 'your email'} as soon as possible.
                    </p>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="cx_contact_name" className="block text-xs font-semibold text-neutral-900 mb-1.5">
                    Full Name
                  </label>
                  <input
                    id="cx_contact_name"
                    type="text"
                    required
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Your name"
                    className="w-full px-3.5 py-2.5 text-[14px] rounded-lg border border-neutral-300 text-neutral-950 bg-white focus:outline-none focus:border-neutral-950"
                  />
                </div>
                <div>
                  <label htmlFor="cx_contact_email" className="block text-xs font-semibold text-neutral-900 mb-1.5">
                    Email Address
                  </label>
                  <input
                    id="cx_contact_email"
                    type="email"
                    required
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3.5 py-2.5 text-[14px] rounded-lg border border-neutral-300 text-neutral-950 bg-white focus:outline-none focus:border-neutral-950"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="cx_contact_topic" className="block text-xs font-semibold text-neutral-900 mb-1.5">
                  Topic
                </label>
                <select
                  id="cx_contact_topic"
                  value={contactTopic}
                  onChange={(e) => setContactTopic(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-[14px] rounded-lg border border-neutral-300 text-neutral-950 bg-white focus:outline-none focus:border-neutral-950"
                >
                  <option value="general">General Question</option>
                  <option value="arena">Arena Competition &amp; Voting</option>
                  <option value="account">Account, Verification &amp; Monetization</option>
                  <option value="privacy">Privacy &amp; Data Removal (POPIA)</option>
                  <option value="copyright">Copyright Takedown Notice (IP)</option>
                  <option value="reporting">Content Removal / Safety Report</option>
                  <option value="advertising">Brand Partnerships &amp; Inquiries</option>
                </select>
              </div>

              <div>
                <label htmlFor="cx_contact_message" className="block text-xs font-semibold text-neutral-900 mb-1.5">
                  Message
                </label>
                <textarea
                  id="cx_contact_message"
                  required
                  rows={6}
                  maxLength={2000}
                  value={contactMessage}
                  onChange={(e) => setContactMessage(e.target.value)}
                  placeholder="Share relevant details, URLs, or account handles so our team can assist accurately..."
                  className="w-full px-3.5 py-2.5 text-[14px] rounded-lg border border-neutral-300 text-neutral-950 bg-white focus:outline-none focus:border-neutral-950 resize-y"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-neutral-950 hover:bg-black disabled:opacity-50 text-white text-[13.5px] font-medium transition-colors cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{submitting ? 'Sending...' : 'Send Message'}</span>
              </button>
            </form>
          </div>
        )}

        {/* CREATOR HANDBOOK (/guides & /guides/:slug) */}
        {page === 'guides' && (
          <div className="max-w-[740px] mx-auto">
            {activeGuide ? (
              <article className="text-[15.5px] leading-[1.72] text-neutral-900">
                <a
                  href="/guides"
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                    e.preventDefault();
                    setActiveGuide(null);
                  }}
                  className="inline-flex items-center gap-1.5 text-[13px] font-medium text-neutral-600 hover:text-neutral-950 mb-6"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>All Creator Handbook Guides</span>
                </a>

                <header className="pb-6 mb-8 border-b border-neutral-200 space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
                    {activeGuide.category}
                  </p>
                  <h1 className="text-[28px] sm:text-[34px] font-semibold leading-[1.2] tracking-[-0.02em] text-neutral-950">
                    {activeGuide.title}
                  </h1>
                  <p className="text-[16px] leading-[1.6] text-neutral-700">
                    {activeGuide.subtitle}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-600 pt-1">
                    <span>
                      <strong className="font-semibold text-neutral-900">{activeGuide.author.name}</strong> ({activeGuide.author.role})
                    </span>
                    <span>&bull;</span>
                    <span>Published {activeGuide.publishedDate}</span>
                    {activeGuide.updatedDate !== activeGuide.publishedDate && (
                      <>
                        <span>&bull;</span>
                        <span>Updated {activeGuide.updatedDate}</span>
                      </>
                    )}
                    <span>&bull;</span>
                    <span>{activeGuide.readTime}</span>
                    <span>&bull;</span>
                    <span>{activeGuide.wordCount.toLocaleString()} words</span>
                  </div>
                </header>

                <p className="text-[16px] leading-[1.7] text-neutral-800 pb-7 mb-7 border-b border-neutral-200/70">
                  {activeGuide.summary}
                </p>

                <div className="space-y-9">
                  {activeGuide.sections.map((sec, sIdx) => (
                    <section key={sIdx} className="space-y-3.5">
                      <h2 className="text-[20px] sm:text-[22px] font-semibold leading-[1.3] tracking-[-0.015em] text-neutral-950">
                        {sec.heading}
                      </h2>
                      {sec.subheading && (
                        <h3 className="text-[16px] font-semibold text-neutral-900">
                          {sec.subheading}
                        </h3>
                      )}
                      {sec.paragraphs.map((p, pIdx) => (
                        <p key={pIdx}>{p}</p>
                      ))}
                      {sec.listItems && sec.listItems.length > 0 && (
                        <ul className="list-disc pl-5 space-y-2">
                          {sec.listItems.map((li, lIdx) => (
                            <li key={lIdx}>{li}</li>
                          ))}
                        </ul>
                      )}
                      {sec.orderedItems && sec.orderedItems.length > 0 && (
                        <ol className="list-decimal pl-5 space-y-2">
                          {sec.orderedItems.map((oi, oIdx) => (
                            <li key={oIdx}>{oi}</li>
                          ))}
                        </ol>
                      )}
                      {sec.table && <EditorialTableBlock table={sec.table} />}
                      {sec.callout && (
                        <aside
                          className={`pl-4 py-1 border-l-2 text-[14.5px] leading-[1.65] ${
                            sec.callout.type === 'warning'
                              ? 'border-red-600 text-neutral-900'
                              : 'border-neutral-900 text-neutral-800'
                          }`}
                        >
                          <strong className="text-neutral-950">{sec.callout.title}: </strong>
                          {sec.callout.content}
                        </aside>
                      )}
                    </section>
                  ))}
                </div>

                <section className="mt-10 pt-7 border-t border-neutral-200 space-y-3">
                  <h2 className="text-[20px] font-semibold text-neutral-950">Conclusion</h2>
                  <p>{activeGuide.conclusion}</p>
                </section>

                <section className="mt-8 pt-6 border-t border-neutral-200/70 space-y-3">
                  <h2 className="text-[16px] font-semibold text-neutral-950">Key Takeaways</h2>
                  <ul className="list-disc pl-5 space-y-1.5 text-[15px]">
                    {activeGuide.keyTakeaways.map((kt, kIdx) => (
                      <li key={kIdx}>{kt}</li>
                    ))}
                  </ul>
                </section>

                {activeGuide.disclaimer && (
                  <p className="mt-7 pl-4 py-1 border-l-2 border-neutral-300 text-[13px] leading-relaxed text-neutral-600">
                    <strong className="text-neutral-800">Note: </strong>
                    {activeGuide.disclaimer}
                  </p>
                )}

                <AdSlot placement="guides_article_inline" />

                <section className="mt-12 pt-8 border-t border-neutral-200 space-y-4">
                  <h2 className="text-[16px] font-semibold text-neutral-950">Related Guides</h2>
                  <div className="divide-y divide-neutral-200/80">
                    {getRelatedGuides(activeGuide, 3).map((rel) => (
                      <a
                        key={rel.id}
                        href={`/guides/${rel.slug}`}
                        onClick={(e) => {
                          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                          e.preventDefault();
                          setActiveGuide(rel);
                        }}
                        className="block py-3.5 group"
                      >
                        <p className="text-[15px] font-semibold text-neutral-950 group-hover:underline underline-offset-4">
                          {rel.title}
                        </p>
                        <p className="text-[13px] text-neutral-600 mt-0.5">
                          {rel.category} &bull; {rel.readTime}
                        </p>
                      </a>
                    ))}
                  </div>
                </section>
              </article>
            ) : (
              <div>
                <header className="pb-6 mb-8 border-b border-neutral-200 space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
                    Creator Handbook
                  </p>
                  <h1 className="text-[28px] sm:text-[34px] font-semibold leading-[1.2] tracking-[-0.02em] text-neutral-950">
                    Practical Guides for Independent Creators
                  </h1>
                  <p className="text-[16px] leading-[1.6] text-neutral-700">
                    {CREATOR_GUIDES.length} original guides covering mobile video craft, audio rights, Arena fairness, audience growth, brand professionalism, analytics, monetization readiness, and privacy.
                  </p>
                </header>

                <div className="flex flex-wrap items-center gap-4 pb-6 mb-2 border-b border-neutral-200/80">
                  {guideCategories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedGuideCategory(cat)}
                      className={`text-xs pb-1 border-b-2 transition-colors cursor-pointer ${
                        selectedGuideCategory === cat
                          ? 'border-neutral-950 text-neutral-950 font-semibold'
                          : 'border-transparent text-neutral-600 hover:text-neutral-950 font-medium'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <div className="divide-y divide-neutral-200">
                  {filteredGuides.map((guide) => (
                    <article key={guide.id} className="py-6 space-y-2">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-neutral-600">
                        <span className="font-semibold text-neutral-800">{guide.category}</span>
                        <span>&bull;</span>
                        <span>{guide.readTime}</span>
                        <span>&bull;</span>
                        <span>{guide.wordCount.toLocaleString()} words</span>
                        <span>&bull;</span>
                        <span>Updated {guide.updatedDate}</span>
                      </div>

                      <h2 className="text-[19px] sm:text-[21px] font-semibold leading-snug text-neutral-950">
                        <a
                          href={`/guides/${guide.slug}`}
                          onClick={(e) => {
                            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                            e.preventDefault();
                            setActiveGuide(guide);
                          }}
                          className="hover:underline underline-offset-4"
                        >
                          {guide.title}
                        </a>
                      </h2>

                      <p className="text-[14.5px] leading-[1.65] text-neutral-700">
                        {guide.summary}
                      </p>

                      <div className="pt-1">
                        <a
                          href={`/guides/${guide.slug}`}
                          onClick={(e) => {
                            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                            e.preventDefault();
                            setActiveGuide(guide);
                          }}
                          className="text-[13px] font-medium text-neutral-950 underline underline-offset-4 hover:text-blue-700"
                        >
                          Read guide &rarr;
                        </a>
                      </div>
                    </article>
                  ))}
                </div>

                <AdSlot placement="guides_article_inline" />
              </div>
            )}
          </div>
        )}
      </main>

      <CreatorXPublicFooter />
    </div>
  );
};
