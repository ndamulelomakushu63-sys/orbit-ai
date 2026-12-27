import React, { useState, useEffect } from 'react';
import { Cookie } from 'lucide-react';
import { useCreatorX } from '../../services/creatorxState';
import {
  isCmpRequiredRegion,
  readStoredConsentDecision,
  saveConsentDecision
} from '../../services/adSenseManager';

export const CookieConsentBanner: React.FC = () => {
  const { currentTab, authModalOpen, updatePrivacySettings, setCurrentTab } = useCreatorX();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      const saved = readStoredConsentDecision();
      if (saved === 'unset') {
        setVisible(true);
      }
    } catch {
      setVisible(false);
    }
  }, []);

  const isAdminPath =
    typeof window !== 'undefined' && window.location.pathname.toLowerCase().startsWith('/admin');

  if (
    !visible ||
    authModalOpen ||
    currentTab === 'home' ||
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

  const handleChoice = (mode: 'granted' | 'essential') => {
    const allowPersonalized = mode === 'granted' && !cmpRestricted;
    saveConsentDecision(mode, allowPersonalized);
    updatePrivacySettings({ personalizedAds: allowPersonalized });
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
            Creator X uses essential browser storage for sign-in, security, and Arena voting integrity. Advertising scripts are disabled by default and load on eligible public pages only after you choose Allow Advertising
            {cmpRestricted ? ' (Google AdSense additionally remains paused in EEA/UK/Switzerland until a certified CMP is active)' : ''}.{' '}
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
            onClick={() => handleChoice('granted')}
            className="px-3.5 py-2 min-h-[36px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            Allow Advertising
          </button>
        </div>
      </div>
    </aside>
  );
};
