import React, { useState } from 'react';
import {
  ArrowLeft,
  Mail,
  ShieldCheck,
  FileText,
  Cookie,
  Info,
  Send,
  CheckCircle2,
  AlertCircle,
  Trophy,
  Video,
  Users,
  Sliders,
  Music,
  Scale,
  BookOpen,
  Copyright,
  Flag,
  Briefcase,
  Coins,
  Compass
} from 'lucide-react';
import { useCreatorX, CreatorXTab } from '../../services/creatorxState';
import { CREATOR_GUIDES, GuideArticle } from '../../data/guidesData';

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

const PUBLIC_LINK_PATHS: Record<PublicPageId | 'home' | 'arena' | 'community' | 'search', string> = {
  home: '/',
  arena: '/arena',
  community: '/community',
  search: '/search',
  guides: '/guides',
  about: '/about',
  contact: '/contact',
  privacy: '/privacy',
  terms: '/terms',
  guidelines: '/guidelines',
  copyright: '/copyright',
  reporting: '/reporting',
  cookies: '/cookies'
};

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
    { id: 'terms', label: 'Terms & Conditions', href: '/terms' },
    { id: 'guidelines', label: 'Community Guidelines', href: '/guidelines' },
    { id: 'copyright', label: 'Copyright & IP', href: '/copyright' },
    { id: 'reporting', label: 'Content Removal', href: '/reporting' },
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
      className={`w-full border-t border-neutral-200 bg-white text-neutral-900 ${
        compact ? 'py-5 px-4 mt-6' : 'py-8 px-4 sm:px-6 mt-10'
      }`}
    >
      <div className="max-w-4xl mx-auto flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <a
              href="/"
              onClick={(e) => handleSpaNav(e, 'home')}
              className="text-sm font-bold tracking-[0.08em] uppercase text-black hover:opacity-80 transition-opacity"
            >
              CREATOR <span className="text-red-600">X</span>
            </a>
            <span className="text-xs text-neutral-900">&copy; 2026 Creator X &bull; South Africa</span>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs font-semibold">
            <a href="/" onClick={(e) => handleSpaNav(e, 'home')} className="text-neutral-900 hover:text-blue-600 transition-colors">
              Feed
            </a>
            <a href="/community" onClick={(e) => handleSpaNav(e, 'community')} className="text-neutral-900 hover:text-blue-600 transition-colors">
              Community
            </a>
            <a href="/arena" onClick={(e) => handleSpaNav(e, 'arena')} className="text-neutral-900 hover:text-blue-600 transition-colors">
              Arena
            </a>
            <a href="/campaigns" onClick={(e) => handleSpaNav(e, 'campaigns')} className="text-neutral-900 hover:text-black transition-colors">
              Brand Campaigns
            </a>
            <a href="/search" onClick={(e) => handleSpaNav(e, 'search')} className="text-neutral-900 hover:text-blue-600 transition-colors">
              Search
            </a>
          </div>
        </div>

        <nav
          aria-label="Legal and Public Information"
          className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-3 border-t border-neutral-100"
        >
          {links.map((item) => (
            <a
              key={item.id}
              href={item.href}
              onClick={(e) => handleSpaNav(e, item.id)}
              className="text-xs font-semibold text-neutral-900 hover:text-blue-600 transition-colors"
            >
              {item.label}
            </a>
          ))}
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
    <div className="h-full w-full bg-white text-black overflow-y-auto overflow-x-hidden flex flex-col justify-between">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-neutral-100">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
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
            className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
          >
            Back to Feed
          </a>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 sm:px-6 py-16 text-center space-y-5">
        <p className="text-xs font-semibold text-red-600">Error 404</p>
        <h1 className="text-2xl sm:text-3xl font-semibold text-black tracking-tight">
          Page not found
        </h1>
        <p className="text-sm text-neutral-900 leading-relaxed max-w-md mx-auto">
          The Creator X page or URL you requested does not exist or may have moved. Use the links below to browse public creator content, Arena tournaments, or platform information.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <a
            href="/"
            onClick={(e) => handleSpaNav(e, 'home')}
            className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
          >
            Go to Home Feed
          </a>
          <a
            href="/community"
            onClick={(e) => handleSpaNav(e, 'community')}
            className="px-4 py-2.5 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-black text-xs font-semibold transition-colors"
          >
            Browse Community
          </a>
          <a
            href="/arena"
            onClick={(e) => handleSpaNav(e, 'arena')}
            className="px-4 py-2.5 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-black text-xs font-semibold transition-colors"
          >
            Explore Arena
          </a>
          <a
            href="/about"
            onClick={(e) => handleSpaNav(e, 'about')}
            className="px-4 py-2.5 rounded-xl border border-neutral-300 hover:border-black text-black text-xs font-semibold transition-colors"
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

  // Contact form state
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
  const activeGuide: GuideArticle | null = selectedGuideSlug
    ? CREATOR_GUIDES.find((g) => g.slug === selectedGuideSlug) || null
    : null;
  const setActiveGuide = (guide: GuideArticle | null) => {
    setSelectedGuideSlug(guide ? guide.slug : null);
  };

  const guideCategories = ['All', ...Array.from(new Set(CREATOR_GUIDES.map((g) => g.category)))];
  const filteredGuides =
    selectedGuideCategory === 'All'
      ? CREATOR_GUIDES
      : CREATOR_GUIDES.filter((g) => g.category === selectedGuideCategory);

  const navTabs: Array<{
    id: PublicPageId;
    label: string;
    href: string;
    Icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'guides', label: 'Guides', href: '/guides', Icon: Compass },
    { id: 'about', label: 'About', href: '/about', Icon: Info },
    { id: 'contact', label: 'Contact', href: '/contact', Icon: Mail },
    { id: 'privacy', label: 'Privacy', href: '/privacy', Icon: ShieldCheck },
    { id: 'terms', label: 'Terms', href: '/terms', Icon: FileText },
    { id: 'guidelines', label: 'Guidelines', href: '/guidelines', Icon: BookOpen },
    { id: 'copyright', label: 'Copyright', href: '/copyright', Icon: Copyright },
    { id: 'reporting', label: 'Reporting', href: '/reporting', Icon: Flag },
    { id: 'cookies', label: 'Cookies', href: '/cookies', Icon: Cookie }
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
      setContactError('Network error while sending your message. You can also email ndamulelomakushu63@gmail.com directly.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="h-full w-full bg-white text-black overflow-y-auto overflow-x-hidden pb-16">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-neutral-100">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <a
              href="/"
              onClick={(e) => handleSpaNav(e, 'home')}
              className="w-11 h-11 min-w-[44px] min-h-[44px] -ml-2 rounded-full text-black hover:bg-neutral-100 flex items-center justify-center transition-colors shrink-0"
              aria-label="Back to Creator X Feed"
              title="Back to Home"
            >
              <ArrowLeft className="w-5 h-5 stroke-[1.75]" />
            </a>
            <a
              href="/"
              onClick={(e) => handleSpaNav(e, 'home')}
              className="text-[15px] sm:text-base font-bold tracking-[0.08em] uppercase text-black whitespace-nowrap"
            >
              CREATOR <span className="text-red-600">X</span>
            </a>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href={PUBLIC_LINK_PATHS.community}
              onClick={(e) => handleSpaNav(e, 'community')}
              className="hidden sm:inline-flex px-3 py-1.5 rounded-xl text-xs font-semibold text-neutral-900 hover:text-black hover:bg-neutral-100 transition-colors"
            >
              Community
            </a>
            <a
              href={PUBLIC_LINK_PATHS.arena}
              onClick={(e) => handleSpaNav(e, 'arena')}
              className="hidden sm:inline-flex px-3 py-1.5 rounded-xl text-xs font-semibold text-neutral-900 hover:text-black hover:bg-neutral-100 transition-colors"
            >
              Arena
            </a>
            {(!currentUser || currentUser.uid.startsWith('guest_')) ? (
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                Sign in
              </button>
            ) : (
              <a
                href="/profile"
                onClick={(e) => handleSpaNav(e, 'profile')}
                className="px-3.5 py-2 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-black text-xs font-semibold transition-colors"
              >
                @{currentUser.username || 'profile'}
              </a>
            )}
          </div>
        </div>

        {/* Sub-navigation across all public information pages */}
        <nav aria-label="Public Pages Navigation" className="max-w-4xl mx-auto px-4 sm:px-6 flex items-center gap-2 overflow-x-auto no-scrollbar pb-2.5 pt-1">
          {navTabs.map(({ id, label, href, Icon }) => {
            const active = page === id;
            return (
              <a
                key={id}
                href={href}
                onClick={(e) => handleSpaNav(e, id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'bg-neutral-100 text-neutral-900 hover:bg-neutral-200 hover:text-black'
                }`}
              >
                <Icon className="w-3.5 h-3.5 stroke-[1.75]" />
                <span>{label}</span>
              </a>
            );
          })}
        </nav>
      </header>

      {/* Main Content Container */}
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
        {/* ============================================================ */}
        {/* 1. ABOUT CREATOR X                                           */}
        {/* ============================================================ */}
        {page === 'about' && (
          <article className="space-y-9">
            <header className="space-y-3 border-b border-neutral-200 pb-6">
              <p className="text-xs font-medium text-blue-600">
                About Creator X
              </p>
              <h1 className="text-2xl sm:text-3xl font-semibold text-black tracking-tight">
                A dedicated platform for creator discovery, original media sharing, and transparent competitions.
              </h1>
              <p className="text-sm sm:text-base text-neutral-900 leading-relaxed max-w-3xl">
                Creator X is an independent digital media platform built in South Africa for video storytellers, musicians, comedians, dancers, and community audiences worldwide. Designed to run cleanly across mobile and desktop browsers, Creator X brings short-form publishing, original sound attribution, structured Arena competitions, and creator monetization workflows together in one accessible web experience.
              </p>
            </header>

            {/* Who Creator X Serves */}
            <section className="space-y-3">
              <h2 className="text-lg font-semibold text-black tracking-tight">
                Who Creator X Serves
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                <div className="p-5 rounded-2xl border border-neutral-200 bg-white space-y-2">
                  <Video className="w-6 h-6 text-blue-600" />
                  <h3 className="text-sm font-semibold text-black">Independent Creators</h3>
                  <p className="text-xs text-neutral-900 leading-relaxed">
                    Filmmakers, vocalists, comedians, and visual storytellers looking for an approachable publishing studio where original videos, photos, and music tracks receive clear attribution.
                  </p>
                </div>

                <div className="p-5 rounded-2xl border border-neutral-200 bg-white space-y-2">
                  <Users className="w-6 h-6 text-blue-600" />
                  <h3 className="text-sm font-semibold text-black">Community Audiences</h3>
                  <p className="text-xs text-neutral-900 leading-relaxed">
                    Viewers who want to watch curated comedy, music, dance, and talent clips, follow emerging performers, save favorite sounds, and vote fairly in live brackets without paywalls.
                  </p>
                </div>

                <div className="p-5 rounded-2xl border border-neutral-200 bg-white space-y-2">
                  <Briefcase className="w-6 h-6 text-blue-600" />
                  <h3 className="text-sm font-semibold text-black">Brands &amp; Sponsors</h3>
                  <p className="text-xs text-neutral-900 leading-relaxed">
                    Organizations and event partners seeking emerging digital talent across regional categories, transparent tournament sponsorship opportunities, and direct creator discovery.
                  </p>
                </div>
              </div>
            </section>

            {/* How Creators Use It & How Discovery Works */}
            <section className="space-y-4 border-t border-neutral-200 pt-6">
              <h2 className="text-lg font-semibold text-black tracking-tight">
                How Creators Publish &amp; How Discovery Works
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-xs sm:text-sm text-neutral-900 leading-relaxed">
                <div className="p-5 rounded-2xl border border-neutral-200 space-y-2">
                  <div className="flex items-center gap-2 font-semibold text-black">
                    <Sliders className="w-4 h-4 text-blue-600" />
                    <span>Studio Capture, Gallery Import &amp; Editing</span>
                  </div>
                  <p>
                    Creators can open the Creator Studio to capture video directly from their device camera, go live, or import existing videos and photos from their device gallery. Built-in controls support clip trimming, aspect ratio selection (9:16, 16:9, 1:1), color adjustments, custom cover frames, privacy controls (Public, Followers, or Private), and drafts saved to your account.
                  </p>
                </div>

                <div className="p-5 rounded-2xl border border-neutral-200 space-y-2">
                  <div className="flex items-center gap-2 font-semibold text-black">
                    <Compass className="w-4 h-4 text-blue-600" />
                    <span>Public Discovery &amp; Categorized Search</span>
                  </div>
                  <p>
                    Publicly shared posts appear on the main vertical feed and inside the Creator Community hub, where visitors can filter by category (Comedy, Music, Dance, Talent) or search by creator handle, caption, hashtag, sound title, or Arena competition without needing to register first.
                  </p>
                </div>

                <div className="p-5 rounded-2xl border border-neutral-200 space-y-2">
                  <div className="flex items-center gap-2 font-semibold text-black">
                    <Music className="w-4 h-4 text-red-600" />
                    <span>Music Library &amp; Original Audio Rights</span>
                  </div>
                  <p>
                    Creators can pair clips with approved tracks from the Creator X Sound Library or retain original microphone audio. Creators submitting original audio tracks (MP3, WAV, M4A, OGG) confirm rights ownership before moderation review so credit and licensing remain clear across all remixes and posts.
                  </p>
                </div>

                <div className="p-5 rounded-2xl border border-neutral-200 space-y-2">
                  <div className="flex items-center gap-2 font-semibold text-black">
                    <Trophy className="w-4 h-4 text-blue-600" />
                    <span>How Arena Competitions Operate</span>
                  </div>
                  <p>
                    The Creator X Arena hosts themed brackets such as Epic Fail Arena and Creator X Star Search with published eligibility criteria, deadlines, and prize tiers. Every tournament enforces one verified vote per participant round and blocks self-voting or automated vote manipulation so leaderboards stay credible.
                  </p>
                </div>
              </div>
            </section>

            {/* Monetization & Brand Discovery */}
            <section className="space-y-4 border-t border-neutral-200 pt-6">
              <h2 className="text-lg font-semibold text-black tracking-tight">
                Creator Monetization &amp; Brand Discovery
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-xs sm:text-sm text-neutral-900 leading-relaxed">
                <div className="p-5 rounded-2xl border border-neutral-200 space-y-2">
                  <div className="flex items-center gap-2 font-semibold text-black">
                    <Coins className="w-4 h-4 text-blue-600" />
                    <span>Transparent Monetization Milestones</span>
                  </div>
                  <p>
                    Creator X provides a Creator Monetization tracker inside user accounts where creators can monitor follower counts, 30-day video views, original content milestones, age confirmation (18+), and account standing before applying for partner review or requesting eligible ZAR EFT payouts.
                  </p>
                </div>

                <div className="p-5 rounded-2xl border border-neutral-200 space-y-2">
                  <div className="flex items-center gap-2 font-semibold text-black">
                    <Briefcase className="w-4 h-4 text-blue-600" />
                    <span>How Brands Discover Creators</span>
                  </div>
                  <p>
                    Brands and talent scouts can explore public creator profiles, view verified competition entries on Arena leaderboards, evaluate category alignment across music, comedy, and dance, and reach out for campaign partnerships or tournament sponsorships through our Contact page.
                  </p>
                </div>
              </div>
            </section>

            {/* Community Participation & Governance */}
            <section className="p-6 rounded-2xl bg-neutral-50 border border-neutral-200 space-y-3">
              <div className="flex items-center gap-2">
                <Scale className="w-5 h-5 text-blue-600" />
                <h2 className="text-base font-semibold text-black">Safe Community Participation &amp; Governance</h2>
              </div>
              <p className="text-xs sm:text-sm text-neutral-900 leading-relaxed">
                Every member of the Creator X community plays a role in keeping the platform respectful and safe. Viewers can comment responsibly, bookmark favorite clips, block unwanted accounts, and report abusive, dangerous, or copyright-infringing posts directly from the player or via our Content Removal policy. Platform policies comply with South Africa&apos;s POPIA framework, and our team can be reached directly at{' '}
                <a href="mailto:ndamulelomakushu63@gmail.com" className="text-blue-600 font-semibold hover:underline">
                  ndamulelomakushu63@gmail.com
                </a>.
              </p>
              <div className="flex flex-wrap gap-3 pt-1">
                <a
                  href="/arena"
                  onClick={(e) => handleSpaNav(e, 'arena')}
                  className="inline-flex items-center px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
                >
                  Explore Live Arena
                </a>
                <a
                  href="/guidelines"
                  onClick={(e) => handleSpaNav(e, 'guidelines')}
                  className="inline-flex items-center px-4 py-2 rounded-xl bg-white border border-neutral-300 hover:border-black text-black text-xs font-semibold transition-colors"
                >
                  Read Community Guidelines
                </a>
                <a
                  href="/contact"
                  onClick={(e) => handleSpaNav(e, 'contact')}
                  className="inline-flex items-center px-4 py-2 rounded-xl bg-white border border-neutral-300 hover:border-black text-black text-xs font-semibold transition-colors"
                >
                  Contact Support
                </a>
              </div>
            </section>

            {/* Creator FAQ */}
            <section className="space-y-4 border-t border-neutral-200 pt-6">
              <h2 className="text-lg font-semibold text-black tracking-tight">
                Frequently Asked Questions
              </h2>
              <div className="space-y-3">
                <div className="p-4 rounded-xl border border-neutral-200 space-y-1">
                  <h3 className="text-xs sm:text-sm font-semibold text-black">Do I need an account to watch videos or browse the Arena?</h3>
                  <p className="text-xs text-neutral-900 leading-relaxed">
                    No. Public video feeds, Community discovery, Search, Arena leaderboards, and all policy pages are openly accessible without logging in. A free account is required to publish clips, save private videos, upload music submissions, or sync your creator profile across devices.
                  </p>
                </div>
                <div className="p-4 rounded-xl border border-neutral-200 space-y-1">
                  <h3 className="text-xs sm:text-sm font-semibold text-black">How is fair voting enforced in Arena competitions?</h3>
                  <p className="text-xs text-neutral-900 leading-relaxed">
                    Each competition allows one verified vote per round, validated server-side against user accounts and anti-abuse identifiers. Creators cannot vote on their own entries, and duplicate vote attempts are blocked.
                  </p>
                </div>
                <div className="p-4 rounded-xl border border-neutral-200 space-y-1">
                  <h3 className="text-xs sm:text-sm font-semibold text-black">How can I request copyright takedowns, content removal, or POPIA data deletion?</h3>
                  <p className="text-xs text-neutral-900 leading-relaxed">
                    Review our{' '}
                    <a href="/copyright" onClick={(e) => handleSpaNav(e, 'copyright')} className="text-blue-600 font-semibold hover:underline">
                      Copyright &amp; IP Policy
                    </a>{' '}
                    and{' '}
                    <a href="/reporting" onClick={(e) => handleSpaNav(e, 'reporting')} className="text-blue-600 font-semibold hover:underline">
                      Content Removal Policy
                    </a>
                    , submit a notice via our{' '}
                    <a href="/contact" onClick={(e) => handleSpaNav(e, 'contact')} className="text-blue-600 font-semibold hover:underline">
                      Contact page
                    </a>
                    , or email <span className="font-semibold">ndamulelomakushu63@gmail.com</span>.
                  </p>
                </div>
              </div>
            </section>
          </article>
        )}

        {/* ============================================================ */}
        {/* 2. CONTACT US                                                */}
        {/* ============================================================ */}
        {page === 'contact' && (
          <div className="grid grid-cols-1 md:grid-cols-5 gap-8">
            <div className="md:col-span-2 space-y-5">
              <div className="space-y-2">
                <p className="text-xs font-medium text-blue-600">
                  Contact Creator X
                </p>
                <h1 className="text-2xl font-semibold text-black tracking-tight">
                  Get in touch with our team
                </h1>
                <p className="text-xs sm:text-sm text-neutral-900 leading-relaxed">
                  Reach out for creator account assistance, Arena competition inquiries, brand partnership opportunities, copyright notices, content removal reports, or POPIA privacy requests.
                </p>
              </div>

              <div className="p-4 rounded-2xl border border-neutral-200 space-y-3 text-xs text-neutral-900">
                <div>
                  <p className="font-semibold text-black">Official Support, Privacy &amp; Legal Email</p>
                  <a
                    href="mailto:ndamulelomakushu63@gmail.com"
                    className="text-blue-600 font-semibold hover:underline break-all"
                  >
                    ndamulelomakushu63@gmail.com
                  </a>
                </div>
                <div>
                  <p className="font-semibold text-black">Operating Jurisdiction</p>
                  <p>Republic of South Africa</p>
                </div>
                <div>
                  <p className="font-semibold text-black">Typical Response Time</p>
                  <p>Within 1 to 2 business days (24 hours for urgent safety or copyright notices)</p>
                </div>
                <div className="pt-2 border-t border-neutral-100 flex flex-col gap-1.5">
                  <a
                    href="/copyright"
                    onClick={(e) => handleSpaNav(e, 'copyright')}
                    className="text-blue-600 font-semibold hover:underline"
                  >
                    Read Copyright &amp; Takedown Requirements &rarr;
                  </a>
                  <a
                    href="/reporting"
                    onClick={(e) => handleSpaNav(e, 'reporting')}
                    className="text-blue-600 font-semibold hover:underline"
                  >
                    Read Content Removal &amp; Reporting Policy &rarr;
                  </a>
                </div>
              </div>
            </div>

            <div className="md:col-span-3">
              <form
                onSubmit={handleContactSubmit}
                className="p-6 rounded-2xl border border-neutral-200 bg-white space-y-4"
              >
                <h2 className="text-base font-semibold text-black">Send a Message</h2>

                {contactError && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{contactError}</span>
                  </div>
                )}

                {contactSuccessRef && (
                  <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-xs flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold">Message received (Ref: {contactSuccessRef})</p>
                      <p className="text-blue-800 mt-0.5">
                        Thank you for reaching out. Our team will reply to {contactEmail || 'your email'} shortly.
                      </p>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="cx_contact_name" className="block text-xs font-semibold text-black mb-1">
                      Full Name
                    </label>
                    <input
                      id="cx_contact_name"
                      type="text"
                      required
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      placeholder="Your name"
                      className="w-full px-3 py-2.5 text-xs rounded-xl border border-neutral-300 text-black focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label htmlFor="cx_contact_email" className="block text-xs font-semibold text-black mb-1">
                      Email Address
                    </label>
                    <input
                      id="cx_contact_email"
                      type="email"
                      required
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full px-3 py-2.5 text-xs rounded-xl border border-neutral-300 text-black focus:outline-none focus:border-blue-600"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="cx_contact_topic" className="block text-xs font-semibold text-black mb-1">
                    Topic
                  </label>
                  <select
                    id="cx_contact_topic"
                    value={contactTopic}
                    onChange={(e) => setContactTopic(e.target.value)}
                    className="w-full px-3 py-2.5 text-xs rounded-xl border border-neutral-300 text-black bg-white focus:outline-none focus:border-blue-600"
                  >
                    <option value="general">General Question</option>
                    <option value="arena">Arena Competition &amp; Voting</option>
                    <option value="account">Account, Verification &amp; Monetization</option>
                    <option value="privacy">Privacy &amp; Data Removal (POPIA)</option>
                    <option value="copyright">Copyright Takedown Notice (IP)</option>
                    <option value="reporting">Content Removal / Safety Report</option>
                    <option value="advertising">Brand Partnerships &amp; Advertising</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="cx_contact_message" className="block text-xs font-semibold text-black mb-1">
                    Message
                  </label>
                  <textarea
                    id="cx_contact_message"
                    required
                    rows={5}
                    maxLength={2000}
                    value={contactMessage}
                    onChange={(e) => setContactMessage(e.target.value)}
                    placeholder="Provide clear details, video links, or account handle so our team can assist quickly..."
                    className="w-full px-3 py-2.5 text-xs rounded-xl border border-neutral-300 text-black focus:outline-none focus:border-blue-600 resize-y"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{submitting ? 'Sending...' : 'Send Message'}</span>
                </button>
              </form>
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* 3. PRIVACY POLICY                                            */}
        {/* ============================================================ */}
        {page === 'privacy' && (
          <article className="space-y-6 text-sm text-neutral-900 leading-relaxed">
            <header className="space-y-2 border-b border-neutral-200 pb-5">
              <p className="text-xs font-medium text-blue-600">
                Legal &amp; Data Protection
              </p>
              <h1 className="text-2xl sm:text-3xl font-semibold text-black tracking-tight">
                Creator X Privacy Policy
              </h1>
              <p className="text-xs text-neutral-900">
                Last updated: December 9, 2026 &bull; Applies to creatorx.app and all Creator X web services
              </p>
            </header>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-black">1. Information We Collect</h2>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong>Registration Information:</strong> When you create an account, we collect your display name, chosen username, email address, encrypted password credentials, and optional phone number if supplied.
                </li>
                <li>
                  <strong>Account &amp; Profile Information:</strong> Profile biography, avatar image, privacy settings (comment, messaging, and discoverability controls), creator verification records, and payout/monetization eligibility status.
                </li>
                <li>
                  <strong>Uploaded Content (Videos, Photos &amp; Music):</strong> Short videos, still images, thumbnails, captions, hashtags, comments, Arena tournament submissions, and creator-uploaded audio tracks (MP3, WAV, OGG, M4A) together with artist attribution and rights confirmations.
                </li>
                <li>
                  <strong>Technical, Cookie &amp; Voting Integrity Data:</strong> Essential session identifiers, browser preferences, and hashed anti-abuse tokens used to keep you signed in and enforce one verified vote per Arena competition round.
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-black">2. How We Use Collected Information</h2>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>Provide core creator publishing, public video discovery, Community profiles, and Sound Library playback.</li>
                <li>Manage Arena tournament entries, enforce one-vote-per-round rules, and prevent automated voting or duplicate-account manipulation.</li>
                <li>Process verification applications, support inquiries, copyright notices, and content moderation reports.</li>
                <li>Maintain service reliability, abuse diagnostics, and legal compliance.</li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-black">3. Supabase Data Processing &amp; Storage</h2>
              <p>
                Creator X uses <strong>Supabase</strong> (PostgreSQL database, Supabase Authentication, and Supabase Storage buckets including <span className="text-xs font-medium bg-neutral-100 px-1.5 py-0.5 rounded">creator-videos</span>, <span className="text-xs font-medium bg-neutral-100 px-1.5 py-0.5 rounded">creator-avatars</span>, and <span className="text-xs font-medium bg-neutral-100 px-1.5 py-0.5 rounded">creator-music</span>) to authenticate accounts and securely persist public posts, drafts, private videos, music catalogues, and competition votes. Private videos and drafts are restricted by row-level access controls to your signed-in account, and all client-server communication is protected over HTTPS.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-black">4. Cookies, Analytics &amp; Third-Party Services</h2>
              <p>
                We use essential browser storage and HTTP cookies for authentication sessions, playback preferences, and Arena anti-fraud checks. Creator X may also interact with trusted third-party service providers to deliver specific features:
              </p>
              <ul className="list-disc pl-5 space-y-1.5">
                <li><strong>Hosting &amp; Infrastructure:</strong> Cloud hosting and serverless delivery providers (such as Vercel and Supabase) that process standard request headers and server logs.</li>
                <li><strong>Payment &amp; Payout Processors:</strong> When creators request verified payouts or verification payments where enabled, transaction metadata is processed through configured payment gateways (e.g., PayFast or EFT banking details).</li>
                <li><strong>Optional Studio Assist Tools:</strong> If a signed-in creator explicitly initiates AI-assisted framing, captioning, or image styling tools inside the Editor, the selected frame or prompt is transmitted securely server-side to generate that edit.</li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-black">5. Google AdSense &amp; Future Advertising Technologies</h2>
              <p>
                <strong>Current status:</strong> Third-party advertising scripts and Google AdSense / DoubleClick cookies are <strong>not currently active</strong> on Creator X while the platform prepares for AdSense review.
              </p>
              <p>
                If Google AdSense is approved and enabled on public editorial and discovery pages in the future, Google and its partners may use advertising cookies (including the DoubleClick cookie) and web technologies to serve ads based on a visitor&apos;s prior visits to Creator X or other websites, cap ad frequency, and measure performance.
              </p>
              <p>
                Visitors can manage or opt out of personalized advertising via{' '}
                <a
                  href="https://www.google.com/settings/ads"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-600 font-semibold hover:underline"
                >
                  Google Ads Settings
                </a>
                ,{' '}
                <a
                  href="https://www.aboutads.info/choices/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-600 font-semibold hover:underline"
                >
                  aboutads.info/choices
                </a>
                , or by adjusting the personalized advertising preference on our{' '}
                <a
                  href="/cookies"
                  onClick={(e) => handleSpaNav(e, 'cookies')}
                  className="text-blue-600 font-semibold hover:underline"
                >
                  Cookie Policy
                </a>{' '}
                page. Advertising is excluded from sign-in modals, private direct messages, and empty utility screens.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-black">6. Your Rights &amp; South African POPIA Compliance</h2>
              <p>
                Creator X operates in alignment with the <strong>Protection of Personal Information Act (POPIA, Act 4 of 2013)</strong> of the Republic of South Africa and recognized international privacy protections. You have the right to:
              </p>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>Request confirmation of whether we hold personal information about you and request access to a copy of that data (or export your archive directly in <em>Settings and privacy &rarr; Account</em>).</li>
                <li>Update or correct inaccurate account details, biography fields, or uploaded posts at any time.</li>
                <li>Request permanent deletion of your account, uploaded videos/photos/audio, and associated personal records, or object to specific processing where permitted by law.</li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-black">7. Privacy Contact &amp; Deletion Requests</h2>
              <p>
                To exercise access, correction, or deletion rights under POPIA, email our Information &amp; Privacy contact at{' '}
                <a
                  href="mailto:ndamulelomakushu63@gmail.com"
                  className="text-blue-600 font-semibold hover:underline"
                >
                  ndamulelomakushu63@gmail.com
                </a>{' '}
                or submit a Privacy &amp; Data Removal inquiry on our{' '}
                <a
                  href="/contact"
                  onClick={(e) => openContactWithTopic(e, 'privacy')}
                  className="text-blue-600 font-semibold hover:underline"
                >
                  Contact page
                </a>
                .
              </p>
            </section>
          </article>
        )}

        {/* ============================================================ */}
        {/* 4. TERMS & CONDITIONS                                        */}
        {/* ============================================================ */}
        {page === 'terms' && (
          <article className="space-y-6 text-sm text-neutral-900 leading-relaxed">
            <header className="space-y-2 border-b border-neutral-200 pb-5">
              <p className="text-xs font-medium text-blue-600">
                Platform Rules
              </p>
              <h1 className="text-2xl sm:text-3xl font-semibold text-black tracking-tight">
                Creator X Terms &amp; Conditions
              </h1>
              <p className="text-xs text-neutral-900">
                Effective: December 9, 2026 &bull; Governing access to Creator X
              </p>
            </header>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-black">1. Acceptance &amp; Eligibility</h2>
              <p>
                By accessing or using Creator X, you agree to be bound by these Terms &amp; Conditions, our{' '}
                <a href="/privacy" onClick={(e) => handleSpaNav(e, 'privacy')} className="text-blue-600 font-semibold hover:underline">
                  Privacy Policy
                </a>
                , and our{' '}
                <a href="/guidelines" onClick={(e) => handleSpaNav(e, 'guidelines')} className="text-blue-600 font-semibold hover:underline">
                  Community Guidelines
                </a>
                . You must be at least 13 years old (or the minimum digital consent age in your jurisdiction) to register an account, and 18 years or older to enter cash-prize competitions or apply for creator monetization payouts.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-black">2. Creator Content &amp; Licensing</h2>
              <p>
                You retain ownership of original videos, photos, captions, and audio tracks you upload to Creator X. When you publish content publicly or submit an entry to an Arena tournament, you grant Creator X a non-exclusive, worldwide, royalty-free license to host, transcode, stream, display, and attribute that content across Creator X feeds, search results, and competition pages until you delete the content or close your account.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-black">3. Audio &amp; Intellectual Property Warranties</h2>
              <p>
                You warrant that every video, photo, and music track you publish is original to you or used under valid written license. Unauthorized re-uploads of copyrighted music, broadcasts, or third-party creator work are strictly prohibited and subject to removal under our{' '}
                <a href="/copyright" onClick={(e) => handleSpaNav(e, 'copyright')} className="text-blue-600 font-semibold hover:underline">
                  Copyright &amp; IP Policy
                </a>
                .
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-black">4. Arena Competitions &amp; Fair Voting</h2>
              <p>
                Arena tournaments are governed by the rules, deadlines, and prize terms published on each competition page. Viewers may cast one (1) vote per competition round, and creators are prohibited from voting for their own entries. Automated voting, duplicate accounts, vote trading, or coordinated manipulation will result in immediate disqualification and account suspension.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-black">5. Monetization, Verification &amp; Payouts</h2>
              <p>
                Creator verification badges and Partner Program payouts require compliance with platform guidelines, identity checks, anti-fraud review, and minimum withdrawal thresholds. Creator X reserves the right to pause, withhold, or reverse rewards associated with invalid traffic, policy breaches, or disputed entries.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-black">6. Termination &amp; Disclaimers</h2>
              <p>
                You may stop using Creator X or delete your content at any time. Creator X may remove violating media or suspend accounts that breach these Terms, our Community Guidelines, or applicable laws. To the fullest extent permitted by law, the platform is provided on an &ldquo;as is&rdquo; and &ldquo;as available&rdquo; basis.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-black">7. Governing Law &amp; Contact</h2>
              <p>
                These Terms are governed by the laws of the Republic of South Africa. Questions regarding these Terms may be directed to{' '}
                <a
                  href="mailto:ndamulelomakushu63@gmail.com"
                  className="text-blue-600 font-semibold hover:underline"
                >
                  ndamulelomakushu63@gmail.com
                </a>{' '}
                or through our{' '}
                <a
                  href="/contact"
                  onClick={(e) => handleSpaNav(e, 'contact')}
                  className="text-blue-600 font-semibold hover:underline"
                >
                  Contact page
                </a>
                .
              </p>
            </section>
          </article>
        )}

        {/* ============================================================ */}
        {/* 5. COMMUNITY GUIDELINES                                      */}
        {/* ============================================================ */}
        {page === 'guidelines' && (
          <article className="space-y-6 text-sm text-neutral-900 leading-relaxed">
            <header className="space-y-2 border-b border-neutral-200 pb-5">
              <p className="text-xs font-medium text-blue-600">
                Community Standards
              </p>
              <h1 className="text-2xl sm:text-3xl font-semibold text-black tracking-tight">
                Creator X Community Guidelines
              </h1>
              <p className="text-xs text-neutral-900">
                Effective: December 9, 2026 &bull; Standards for safe creation, discovery, and Arena competition
              </p>
            </header>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-black">1. Publish Authentic &amp; Original Work</h2>
              <p>
                Creator X is built for authentic creativity. Only upload videos, photos, and audio recordings that you created yourself or hold permission to distribute. Impersonating another creator, brand, or public figure, or re-uploading someone else&apos;s Arena entry as your own, is prohibited.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-black">2. Respect Everyone in Feeds, Comments &amp; Messages</h2>
              <p>
                Constructive critique and friendly competition are encouraged, while harassment, targeted bullying, hate speech, threats of violence, doxxing, and sexually explicit or non-consensual imagery are strictly forbidden across videos, captions, comments, and direct messages.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-black">3. Physical Safety &amp; Dangerous Stunts</h2>
              <p>
                Especially in comedy and fail tournaments such as Epic Fail Arena, never stage or perform dangerous stunts, illegal acts, self-harm, or reckless activities that risk serious injury to yourself, bystanders, or animals. Submissions depicting graphic violence or severe physical harm are removed immediately.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-black">4. Fair Competition &amp; Zero Manipulation</h2>
              <p>
                Arena voting relies on community trust. Using multiple accounts, bots, vote exchanges, misleading clickbait thumbnails, or spam engagement to inflate views, likes, or tournament standings violates these Guidelines and results in entry disqualification.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-black">5. Music Rights &amp; Accurate Attribution</h2>
              <p>
                Creators submitting audio to the Creator X Sound Library must accurately disclose track title, artist credit, and ownership rights. Tracks remain pending moderation until verified against rights and quality rules.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-black">6. Reporting &amp; Enforcement</h2>
              <p>
                Violations may lead to content removal, competition disqualification, feature restrictions, or permanent account termination. If you encounter content that breaks these rules, use the in-app Report button or read our{' '}
                <a href="/reporting" onClick={(e) => handleSpaNav(e, 'reporting')} className="text-blue-600 font-semibold hover:underline">
                  Content Removal and Reporting Policy
                </a>
                .
              </p>
            </section>
          </article>
        )}

        {/* ============================================================ */}
        {/* 6. COPYRIGHT & INTELLECTUAL PROPERTY POLICY                  */}
        {/* ============================================================ */}
        {page === 'copyright' && (
          <article className="space-y-6 text-sm text-neutral-900 leading-relaxed">
            <header className="space-y-2 border-b border-neutral-200 pb-5">
              <p className="text-xs font-medium text-blue-600">
                Intellectual Property
              </p>
              <h1 className="text-2xl sm:text-3xl font-semibold text-black tracking-tight">
                Copyright &amp; Intellectual Property Policy
              </h1>
              <p className="text-xs text-neutral-900">
                Effective: December 9, 2026 &bull; Protecting original creators and rights holders on Creator X
              </p>
            </header>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-black">1. Respecting Copyright &amp; Trademark Rights</h2>
              <p>
                Creator X respects the intellectual property rights of musicians, filmmakers, photographers, brands, and creators worldwide, in compliance with the South African Copyright Act (Act 98 of 1978) and international takedown standards. Users may only upload videos, images, and music tracks for which they own the copyright or hold valid permission or license.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-black">2. Music Library &amp; Audio Submissions</h2>
              <p>
                All creator-submitted music files uploaded to Creator X enter moderation review prior to public catalog listing and require explicit rights confirmation by the uploader. Commercial recordings or unauthorized stems uploaded without rights clearance are rejected or unpublished immediately upon notice.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-black">3. How to Submit a Copyright Takedown Notice</h2>
              <p>
                If you believe content hosted on Creator X infringes your copyright or trademark, please submit a written notice containing:
              </p>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>Your full name, organization (if applicable), and verifiable email address.</li>
                <li>Identification of the copyrighted work or mark claimed to be infringed.</li>
                <li>The exact URL, video ID, creator handle, or sound title on Creator X where the material appears.</li>
                <li>A statement in good faith that the disputed use is not authorized by the rights holder, its agent, or the law, and that the information in your notice is accurate.</li>
              </ul>
              <p className="pt-1">
                Send copyright notices directly to{' '}
                <a href="mailto:ndamulelomakushu63@gmail.com" className="text-blue-600 font-semibold hover:underline">
                  ndamulelomakushu63@gmail.com
                </a>{' '}
                with the subject line <strong>&ldquo;Copyright Takedown Notice&rdquo;</strong>, submit via our{' '}
                <a href="/contact" onClick={(e) => openContactWithTopic(e, 'copyright')} className="text-blue-600 font-semibold hover:underline">
                  Contact form
                </a>
                , or select <em>Copyright / Intellectual Property Infringement</em> inside the video Report dialog.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-black">4. Counter-Notices &amp; Repeat Infringers</h2>
              <p>
                If your content was removed by mistake or misidentification, you may reply to our moderation email with evidence of ownership or written authorization for review. Accounts that repeatedly infringe third-party intellectual property rights will be permanently suspended.
              </p>
            </section>
          </article>
        )}

        {/* ============================================================ */}
        {/* 7. CONTENT REMOVAL & REPORTING POLICY                        */}
        {/* ============================================================ */}
        {page === 'reporting' && (
          <article className="space-y-6 text-sm text-neutral-900 leading-relaxed">
            <header className="space-y-2 border-b border-neutral-200 pb-5">
              <p className="text-xs font-medium text-blue-600">
                Trust &amp; Safety
              </p>
              <h1 className="text-2xl sm:text-3xl font-semibold text-black tracking-tight">
                Content Removal &amp; Reporting Policy
              </h1>
              <p className="text-xs text-neutral-900">
                Effective: December 9, 2026 &bull; How Creator X handles safety flags, takedowns, and account blocking
              </p>
            </header>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-black">1. How to Report Content In-App</h2>
              <p>
                Every video, competition entry, and creator interaction on Creator X includes a direct reporting workflow. Tap the Flag/Report action on any video in the feed or Arena viewer to report:
              </p>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>Prohibited, explicit, or harmful content</li>
                <li>Harassment, bullying, or hate speech</li>
                <li>Dangerous acts or physical harm</li>
                <li>Copyright or intellectual property infringement</li>
                <li>Spam, fraud, or misleading impersonation</li>
              </ul>
              <p>
                Users can also immediately <strong>Block User</strong> from the same modal to hide all content from that creator across their feeds.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-black">2. External &amp; Non-Account Removal Requests</h2>
              <p>
                Visitors, rights holders, parents, or external parties who do not wish to use an account can request content review or urgent removal by emailing{' '}
                <a href="mailto:ndamulelomakushu63@gmail.com" className="text-blue-600 font-semibold hover:underline">
                  ndamulelomakushu63@gmail.com
                </a>{' '}
                or submitting a{' '}
                <a href="/contact" onClick={(e) => openContactWithTopic(e, 'reporting')} className="text-blue-600 font-semibold hover:underline">
                  Content Removal / Safety Report
                </a>{' '}
                through our Contact page. Include the video URL, creator handle, and reason for removal.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-black">3. Review Process &amp; Removal Timelines</h2>
              <p>
                All submitted reports are logged in our moderation queue and evaluated against our{' '}
                <a href="/guidelines" onClick={(e) => handleSpaNav(e, 'guidelines')} className="text-blue-600 font-semibold hover:underline">
                  Community Guidelines
                </a>{' '}
                and{' '}
                <a href="/copyright" onClick={(e) => handleSpaNav(e, 'copyright')} className="text-blue-600 font-semibold hover:underline">
                  Copyright Policy
                </a>
                . Urgent safety, non-consensual imagery, or valid legal takedowns are prioritized within 24 hours; general moderation reports are typically reviewed within 1 to 2 business days.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-black">4. Creator Removal &amp; Appeal Rights</h2>
              <p>
                Signed-in creators can delete their own videos or drafts at any time from their Profile or <em>Settings and privacy &rarr; Manage posts</em>. If your video or sound was removed by moderation and you believe an error occurred, contact{' '}
                <a href="mailto:ndamulelomakushu63@gmail.com" className="text-blue-600 font-semibold hover:underline">
                  ndamulelomakushu63@gmail.com
                </a>{' '}
                referencing your handle and video ID to request a human appeal review.
              </p>
            </section>

            <div className="p-5 rounded-2xl bg-neutral-50 border border-neutral-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-black">Need to submit a takedown or safety report now?</h2>
                <p className="text-xs text-neutral-900">
                  Our reporting form logs a direct ticket with a reference ID for follow-up.
                </p>
              </div>
              <a
                href="/contact"
                onClick={(e) => openContactWithTopic(e, 'reporting')}
                className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold whitespace-nowrap text-center transition-colors"
              >
                Submit Removal Request
              </a>
            </div>
          </article>
        )}

        {/* ============================================================ */}
        {/* 8. COOKIE POLICY                                             */}
        {/* ============================================================ */}
        {page === 'cookies' && (
          <article className="space-y-6 text-sm text-neutral-900 leading-relaxed">
            <header className="space-y-2 border-b border-neutral-200 pb-5">
              <p className="text-xs font-medium text-blue-600">
                Transparency &amp; Choices
              </p>
              <h1 className="text-2xl sm:text-3xl font-semibold text-black tracking-tight">
                Creator X Cookie Policy
              </h1>
              <p className="text-xs text-neutral-900">
                Last updated: December 9, 2026 &bull; Essential storage, analytics, and advertising cookies on Creator X
              </p>
            </header>

            <section className="p-5 rounded-2xl border border-blue-200 bg-blue-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-black">Future Personalized Advertising Preference</h2>
                <p className="text-xs text-neutral-900">
                  No third-party advertising cookies are active yet. Save your preference in advance for when public-page advertising is enabled.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={privacySettings.personalizedAds !== false}
                onClick={() =>
                  updatePrivacySettings({ personalizedAds: privacySettings.personalizedAds === false })
                }
                className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                  privacySettings.personalizedAds !== false
                    ? 'bg-blue-600 text-white hover:bg-blue-700'
                    : 'bg-neutral-200 text-black hover:bg-neutral-300'
                }`}
              >
                {privacySettings.personalizedAds !== false ? 'Personalized Ads: On' : 'Personalized Ads: Off'}
              </button>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-black">1. Essential Cookies &amp; Browser Storage (Active)</h2>
              <p>
                Creator X currently uses essential browser storage and HTTP cookies to maintain your authenticated Supabase session, remember audio mute and accessibility settings, store draft studio edits locally before upload, and uphold single-vote-per-round integrity in Arena competitions. Disabling essential browser storage may prevent signing in or saving settings.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-black">2. Google AdSense &amp; Advertising Cookies (Not Yet Active)</h2>
              <p>
                Creator X does not currently load third-party Google AdSense scripts or DoubleClick advertising cookies. If Google AdSense is approved and enabled on public editorial or discovery pages in the future, Google may use cookies (including the DoubleClick cookie) and similar technologies to serve ads, cap frequency, measure ad effectiveness, and tailor advertisements based on your preference above and visits to other websites.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-black">3. Managing &amp; Clearing Cookies</h2>
              <p>
                You can block or delete cookies at any time through your web browser settings. To opt out of personalized Google advertising across websites, visit{' '}
                <a
                  href="https://adssettings.google.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-600 font-semibold hover:underline"
                >
                  adssettings.google.com
                </a>{' '}
                or{' '}
                <a
                  href="https://www.aboutads.info/choices/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-600 font-semibold hover:underline"
                >
                  aboutads.info/choices
                </a>
                . For further questions, review our{' '}
                <a href="/privacy" onClick={(e) => handleSpaNav(e, 'privacy')} className="text-blue-600 font-semibold hover:underline">
                  Privacy Policy
                </a>{' '}
                or email{' '}
                <a href="mailto:ndamulelomakushu63@gmail.com" className="text-blue-600 font-semibold hover:underline">
                  ndamulelomakushu63@gmail.com
                </a>
                .
              </p>
            </section>
          </article>
        )}

        {page === 'guides' && (
          <article className="space-y-8 text-sm text-neutral-900 leading-relaxed">
            {activeGuide ? (
              <div className="space-y-6">
                <button
                  type="button"
                  onClick={() => setActiveGuide(null)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Creator Handbook</span>
                </button>

                <header className="space-y-3 border-b border-neutral-200 pb-6">
                  <span className="text-xs font-medium text-blue-600">
                    {activeGuide.category}
                  </span>
                  <h1 className="text-2xl sm:text-3xl font-semibold text-black tracking-tight">
                    {activeGuide.title}
                  </h1>
                  <p className="text-sm sm:text-base text-neutral-900">
                    {activeGuide.subtitle}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-900 pt-1">
                    <span>By <strong className="text-neutral-900 font-semibold">{activeGuide.author.name}</strong> ({activeGuide.author.role})</span>
                    <span>&bull; {activeGuide.readTime}</span>
                    <span>&bull; Updated {activeGuide.updatedDate}</span>
                  </div>
                </header>

                <p className="text-sm text-neutral-900 bg-neutral-50 border border-neutral-200 rounded-xl p-4">
                  {activeGuide.summary}
                </p>

                <div className="space-y-6">
                  {activeGuide.sections.map((sec, sIdx) => (
                    <section key={sIdx} className="space-y-3">
                      <h2 className="text-base sm:text-lg font-semibold text-black">{sec.heading}</h2>
                      {sec.paragraphs.map((p, pIdx) => (
                        <p key={pIdx}>{p}</p>
                      ))}
                      {sec.listItems && sec.listItems.length > 0 && (
                        <ul className="list-disc pl-5 space-y-1.5 text-neutral-900">
                          {sec.listItems.map((li, lIdx) => (
                            <li key={lIdx}>{li}</li>
                          ))}
                        </ul>
                      )}
                      {sec.callout && (
                        <div className={`p-4 rounded-xl border text-xs space-y-1 ${
                          sec.callout.type === 'warning'
                            ? 'bg-red-50 border-red-200 text-red-900'
                            : 'bg-blue-50 border-blue-200 text-blue-950'
                        }`}>
                          <p className="font-semibold text-[11px]">
                            {sec.callout.title}
                          </p>
                          <p className="leading-relaxed">{sec.callout.content}</p>
                        </div>
                      )}
                    </section>
                  ))}
                </div>

                <section className="p-4 sm:p-5 bg-neutral-50 border border-neutral-200 rounded-xl space-y-2.5">
                  <h2 className="text-sm font-semibold text-black">Key Takeaways</h2>
                  <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm text-neutral-900">
                    {activeGuide.keyTakeaways.map((kt, kIdx) => (
                      <li key={kIdx}>{kt}</li>
                    ))}
                  </ul>
                </section>
              </div>
            ) : (
              <>
                <header className="space-y-3 border-b border-neutral-200 pb-6">
                  <p className="text-xs font-medium text-blue-600">
                    Creator Handbook &amp; Studio Guides
                  </p>
                  <h1 className="text-2xl sm:text-3xl font-semibold text-black tracking-tight">
                    Publish Better Clips, Mix Clean Audio &amp; Compete Fairly
                  </h1>
                  <p className="text-sm sm:text-base text-neutral-900 leading-relaxed">
                    Original production guides written by the Creator X team covering vertical video craft, sound rights, Arena tournament rules, creator monetization readiness, and POPIA safety.
                  </p>
                </header>

                <div className="flex flex-wrap items-center gap-2">
                  {guideCategories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedGuideCategory(cat)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                        selectedGuideCategory === cat
                          ? 'bg-blue-600 text-white'
                          : 'bg-neutral-100 text-neutral-900 hover:bg-neutral-200'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 gap-4">
                  {filteredGuides.map((guide) => (
                    <section
                      key={guide.id}
                      className="p-5 rounded-2xl border border-neutral-200 hover:border-blue-600 bg-white transition-colors space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-blue-600">
                          {guide.category}
                        </span>
                        <span className="text-neutral-900">
                          {guide.readTime} &bull; Updated {guide.updatedDate}
                        </span>
                      </div>

                      <h2 className="text-lg font-semibold text-black leading-snug">
                        {guide.title}
                      </h2>
                      <p className="text-xs sm:text-sm text-neutral-900 leading-relaxed">
                        {guide.summary}
                      </p>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <span className="text-xs text-neutral-900">
                          By <strong className="text-neutral-900">{guide.author.name}</strong>
                        </span>
                        <a
                          href={`/guides/${guide.slug}`}
                          onClick={(e) => {
                            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                            e.preventDefault();
                            setActiveGuide(guide);
                          }}
                          className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                        >
                          Read Full Guide
                        </a>
                      </div>
                    </section>
                  ))}
                </div>

                <section className="p-4 bg-neutral-50 border border-neutral-200 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs">
                  <span className="text-neutral-900 font-medium">
                    Ready to apply what you learned? Explore live competitions or review platform standards.
                  </span>
                  <div className="flex flex-wrap items-center gap-3 font-semibold">
                    <a href="/arena" onClick={(e) => handleSpaNav(e, 'arena')} className="text-blue-600 hover:underline">
                      Explore Arena
                    </a>
                    <a href="/community" onClick={(e) => handleSpaNav(e, 'community')} className="text-blue-600 hover:underline">
                      Browse Community
                    </a>
                    <a href="/guidelines" onClick={(e) => handleSpaNav(e, 'guidelines')} className="text-blue-600 hover:underline">
                      Community Guidelines
                    </a>
                  </div>
                </section>
              </>
            )}
          </article>
        )}
      </main>

      <CreatorXPublicFooter />
    </div>
  );
};
