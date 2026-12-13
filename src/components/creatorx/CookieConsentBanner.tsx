import React, { useState, useEffect } from 'react';
import { Cookie } from 'lucide-react';
import { useCreatorX } from '../../services/creatorxState';

const CONSENT_STORAGE_KEY = 'creatorx_cookie_consent';

export const CookieConsentBanner: React.FC = () => {
  const { currentTab, authModalOpen, updatePrivacySettings, setCurrentTab } = useCreatorX();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(CONSENT_STORAGE_KEY);
      if (!saved) {
        setVisible(true);
      }
    } catch {
      setVisible(false);
    }
  }, []);

  if (
    !visible ||
    authModalOpen ||
    currentTab === 'home' ||
    currentTab === 'inbox' ||
    currentTab === 'create' ||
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

  const handleChoice = (mode: 'all' | 'essential') => {
    try {
      localStorage.setItem(CONSENT_STORAGE_KEY, mode);
    } catch {}
    updatePrivacySettings({ personalizedAds: mode === 'all' });
    setVisible(false);
  };

  return (
    <aside
      aria-label="Cookie and Advertising Preferences"
      className={`fixed left-3 right-3 z-40 max-w-2xl mx-auto ${
        isPublicPage ? 'bottom-4' : 'bottom-16 sm:bottom-5'
      }`}
    >
      <div className="bg-white text-black border border-neutral-200 rounded-2xl shadow-lg p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <Cookie className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
          <p className="text-xs text-neutral-900 leading-relaxed">
            Creator X currently uses only essential browser storage and cookies for sign-in, security, and Arena voting integrity. No third-party advertising cookies are active right now; you can pre-select your preference for future public-page ads.{' '}
            <a
              href="/cookies"
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                e.preventDefault();
                setCurrentTab('cookies');
              }}
              className="text-blue-600 font-semibold hover:underline"
            >
              Cookie Policy
            </a>
            .
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 justify-end">
          <button
            type="button"
            onClick={() => handleChoice('essential')}
            className="px-3 py-2 min-h-[36px] rounded-xl bg-neutral-100 hover:bg-neutral-200 text-black text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            Essential Only
          </button>
          <button
            type="button"
            onClick={() => handleChoice('all')}
            className="px-3.5 py-2 min-h-[36px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            Save Preferences
          </button>
        </div>
      </div>
    </aside>
  );
};
