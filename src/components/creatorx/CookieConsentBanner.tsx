import React, { useState, useEffect } from 'react';
import { Cookie, X } from 'lucide-react';
import { useCreatorX } from '../../services/creatorxState';
import {
  CONSENT_UPDATED_EVENT,
  OPEN_COOKIE_SETTINGS_EVENT,
  isCmpRequiredRegion,
  readStoredConsentDecision,
  readStoredPersonalizationDecision,
  saveConsentDecision
} from '../../services/adSenseManager';
import type { AdConsentDecision } from '../../services/adEligibility';

export const CookieConsentBanner: React.FC = () => {
  const { currentTab, authModalOpen, videos, updatePrivacySettings, setCurrentTab } = useCreatorX();
  const [visible, setVisible] = useState(false);
  const [openedManually, setOpenedManually] = useState(false);
  const [savedDecision, setSavedDecision] = useState<AdConsentDecision>('unset');
  const [savedPersonalized, setSavedPersonalized] = useState<boolean>(false);

  useEffect(() => {
    const syncInitial = () => {
      try {
        const saved = readStoredConsentDecision();
        setSavedDecision(saved);
        setSavedPersonalized(saved === 'granted' && readStoredPersonalizationDecision() === true);
        if (saved === 'unset') {
          setVisible(true);
        }
      } catch {
        setVisible(false);
      }
    };
    syncInitial();

    if (typeof window === 'undefined') return;
    const handleOpenSettings = () => {
      try {
        const saved = readStoredConsentDecision();
        setSavedDecision(saved);
        setSavedPersonalized(saved === 'granted' && readStoredPersonalizationDecision() === true);
      } catch {
        // Ignore storage read issue
      }
      setOpenedManually(true);
      setVisible(true);
    };
    const handleConsentUpdated = () => {
      try {
        const saved = readStoredConsentDecision();
        setSavedDecision(saved);
        setSavedPersonalized(saved === 'granted' && readStoredPersonalizationDecision() === true);
      } catch {
        // Ignore storage read issue
      }
      setOpenedManually(false);
      setVisible(false);
    };

    window.addEventListener(OPEN_COOKIE_SETTINGS_EVENT, handleOpenSettings);
    window.addEventListener(CONSENT_UPDATED_EVENT, handleConsentUpdated);
    return () => {
      window.removeEventListener(OPEN_COOKIE_SETTINGS_EVENT, handleOpenSettings);
      window.removeEventListener(CONSENT_UPDATED_EVENT, handleConsentUpdated);
    };
  }, []);

  const isAdminPath =
    typeof window !== 'undefined' && window.location.pathname.toLowerCase().startsWith('/admin');

  const hideOnHomeEmptyFeed = currentTab === 'home' && !openedManually && videos.length < 6;

  if (
    !visible ||
    authModalOpen ||
    hideOnHomeEmptyFeed ||
    currentTab === 'inbox' ||
    currentTab === 'create' ||
    isAdminPath ||
    currentTab === 'mobile_admin' ||
    currentTab === 'not_found'
  ) {
    return null;
  }

  const isPublicPage =
    currentTab === 'about' ||
    currentTab === 'contact' ||
    currentTab === 'privacy' ||
    currentTab === 'terms' ||
    currentTab === 'guidelines' ||
    currentTab === 'copyright' ||
    currentTab === 'reporting' ||
    currentTab === 'cookies' ||
    currentTab === 'guides';

  const cmpRestricted = isCmpRequiredRegion();

  const handleChoice = (mode: 'granted' | 'essential', personalized: boolean) => {
    const allowPersonalized = mode === 'granted' && personalized && !cmpRestricted;
    saveConsentDecision(mode, allowPersonalized);
    updatePrivacySettings({ personalizedAds: allowPersonalized });
    setSavedDecision(mode);
    setSavedPersonalized(allowPersonalized);
    setVisible(false);
  };

  const statusLabel =
    savedDecision === 'essential'
      ? 'Essential only'
      : savedDecision === 'granted' && savedPersonalized
      ? 'All advertising allowed'
      : savedDecision === 'granted'
      ? 'Non-personalized advertising'
      : null;

  return (
    <aside
      aria-label="Cookie and Advertising Preferences"
      className={`fixed left-3 right-3 z-40 max-w-3xl mx-auto ${
        isPublicPage ? 'bottom-4' : 'bottom-16 sm:bottom-5'
      }`}
    >
      <div className="bg-white text-black border border-neutral-200 rounded-2xl shadow-lg p-3.5 sm:p-4 flex flex-col gap-3 relative">
        {savedDecision !== 'unset' && (
          <button
            type="button"
            onClick={() => setVisible(false)}
            aria-label="Close cookie settings"
            className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full text-neutral-500 hover:text-black hover:bg-neutral-100 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        <div className="flex items-start gap-2.5 min-w-0 pr-8">
          <Cookie className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
          <p className="text-xs text-neutral-900 leading-relaxed">
            Creator X uses essential storage for sign-in, security, and Arena voting integrity. Advertising scripts are paused until you choose a preference.{' '}
            {cmpRestricted ? (
              <span>
                In EEA, UK, and Switzerland, both Google AdSense and tracking-based partner ads remain disabled until a certified CMP is active.{' '}
              </span>
            ) : (
              <span>
                Choose <strong>Non-Personalized</strong> to permit contextual Google AdSense ads while blocking Adsterra and profiling, or <strong>Allow All Ads</strong> to enable all eligible mainstream placements.{' '}
              </span>
            )}
            {statusLabel && (
              <span className="font-semibold text-neutral-950">Current: {statusLabel}. </span>
            )}
            <a
              href="/cookies"
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                e.preventDefault();
                setVisible(false);
                setCurrentTab('cookies');
              }}
              className="text-blue-600 font-semibold hover:underline"
            >
              Cookie policy
            </a>
            .
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 justify-end">
          <button
            type="button"
            onClick={() => handleChoice('essential', false)}
            className={`px-3 py-2 min-h-[36px] rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              savedDecision === 'essential'
                ? 'bg-neutral-900 text-white'
                : 'bg-neutral-100 hover:bg-neutral-200 text-black'
            }`}
          >
            Essential Only
          </button>
          {!cmpRestricted && (
            <>
              <button
                type="button"
                onClick={() => handleChoice('granted', false)}
                className={`px-3 py-2 min-h-[36px] rounded-xl text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                  savedDecision === 'granted' && !savedPersonalized
                    ? 'bg-neutral-900 text-white border-neutral-900'
                    : 'bg-white hover:bg-neutral-100 text-black border-neutral-300'
                }`}
              >
                Non-Personalized
              </button>
              <button
                type="button"
                onClick={() => handleChoice('granted', true)}
                className={`px-3.5 py-2 min-h-[36px] rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  savedDecision === 'granted' && savedPersonalized
                    ? 'bg-blue-700 text-white ring-2 ring-blue-300'
                    : 'bg-blue-600 hover:bg-blue-700 text-white'
                }`}
              >
                Allow All Ads
              </button>
            </>
          )}
        </div>
      </div>
    </aside>
  );
};
