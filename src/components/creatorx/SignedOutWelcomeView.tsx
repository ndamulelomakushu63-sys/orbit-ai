import React from 'react';
import { ArrowRight, Plus, Film, Trophy, Music } from 'lucide-react';
import { RecentAccountHint, useCreatorX, CreatorXTab } from '../../services/creatorxState';

interface SignedOutWelcomeViewProps {
  recentAccounts: RecentAccountHint[];
  onLogin: (prefillEmail?: string) => void;
  onSignup: () => void;
  onRemoveRecentAccount?: (email: string) => void;
}

export const SignedOutWelcomeView: React.FC<SignedOutWelcomeViewProps> = ({
  recentAccounts,
  onLogin,
  onSignup,
  onRemoveRecentAccount
}) => {
  const { setCurrentTab } = useCreatorX();
  const primarySavedAccount = recentAccounts[0] || null;

  const handlePublicLink = (e: React.MouseEvent<HTMLAnchorElement>, tab: CreatorXTab) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    setCurrentTab(tab);
  };

  return (
    <div className="flex-1 w-full bg-white text-black flex flex-col justify-between px-6 sm:px-8 pt-10 pb-10 min-h-[calc(100dvh-10rem)]">
      <div className="w-full max-w-[380px] mx-auto flex-1 flex flex-col justify-center">
        {/* Clean Creator X Visual Identity Mark */}
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="text-[28px] sm:text-[32px] font-bold tracking-[0.08em] uppercase text-black whitespace-nowrap">
            CREATOR <span className="text-red-600">X</span>
          </div>

          <h1 className="mt-4 text-2xl sm:text-[28px] font-semibold tracking-tight text-black leading-tight [text-wrap:balance]">
            Create, compete, and get discovered.
          </h1>
          <p className="mt-2.5 text-[14px] text-neutral-900 max-w-[300px] leading-relaxed">
            Sign in to publish videos and photos, enter live Arena competitions, and manage your creator profile.
          </p>

          {/* Minimal unboxed feature row with hairline icons */}
          <div className="mt-7 flex items-center justify-center gap-5 text-[12px] font-medium text-neutral-900">
            <span className="inline-flex items-center gap-1.5">
              <Film className="w-3.5 h-3.5 text-neutral-900 stroke-[1.75]" />
              <span>Studio</span>
            </span>
            <span aria-hidden="true" className="text-neutral-300">·</span>
            <span className="inline-flex items-center gap-1.5">
              <Music className="w-3.5 h-3.5 text-neutral-900 stroke-[1.75]" />
              <span>Music</span>
            </span>
            <span aria-hidden="true" className="text-neutral-300">·</span>
            <span className="inline-flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5 text-neutral-900 stroke-[1.75]" />
              <span>Arena</span>
            </span>
          </div>
        </div>

        {/* Saved Account Quick-Restore + Primary Auth Actions */}
        <div className="w-full space-y-3">
          {primarySavedAccount && (
            <div className="pb-2">
              <p className="text-xs font-medium text-neutral-900 text-center mb-2.5">
                Saved on this device
              </p>
              <button
                type="button"
                onClick={() => onLogin(primarySavedAccount.email)}
                className="w-full min-h-[56px] px-4 py-2.5 rounded-xl border border-neutral-200 hover:border-blue-600 bg-white flex items-center justify-between gap-3 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0 text-left">
                  <img
                    src={primarySavedAccount.avatarUrl || '/avatar-default.svg'}
                    alt={primarySavedAccount.name}
                    referrerPolicy="no-referrer"
                    className="w-9 h-9 rounded-full object-cover bg-neutral-100 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-black truncate">
                      Continue as {primarySavedAccount.name}
                    </p>
                    <p className="text-xs text-neutral-900 truncate">
                      @{primarySavedAccount.username}
                    </p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-blue-600 shrink-0" />
              </button>

              {onRemoveRecentAccount && (
                <div className="text-center mt-1.5">
                  <button
                    type="button"
                    onClick={() => onRemoveRecentAccount(primarySavedAccount.email)}
                    className="text-[11px] text-neutral-900 hover:text-neutral-900 py-1 cursor-pointer"
                  >
                    Remove saved account
                  </button>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => onLogin(undefined)}
            className="w-full min-h-[48px] rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white text-[15px] font-semibold transition-colors cursor-pointer"
          >
            Log in
          </button>

          <button
            type="button"
            onClick={onSignup}
            className="w-full min-h-[48px] rounded-xl bg-neutral-100 hover:bg-neutral-200 active:scale-[0.99] text-black text-[15px] font-semibold transition-colors cursor-pointer"
          >
            Sign up
          </button>

          {recentAccounts.length > 0 && (
            <button
              type="button"
              onClick={() => onLogin('')}
              className="w-full min-h-[44px] flex items-center justify-center gap-1.5 text-[13px] font-semibold text-neutral-900 hover:text-blue-600 transition-colors cursor-pointer pt-1"
            >
              <Plus className="w-4 h-4" />
              <span>Add another account</span>
            </button>
          )}
        </div>
      </div>

      {/* Subtle Bottom Helper + Legal Links */}
      <div className="pt-6 space-y-3 text-center">
        <p className="text-[11px] text-neutral-900 max-w-[300px] mx-auto">
          Your Creator X drafts, private posts, and Arena entries stay safely linked to your account.
        </p>
        <nav aria-label="Creator X Information Links" className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] font-semibold text-neutral-900">
          <a href="/guides" onClick={(e) => handlePublicLink(e, 'guides')} className="hover:text-blue-600">Guides</a>
          <a href="/about" onClick={(e) => handlePublicLink(e, 'about')} className="hover:text-blue-600">About</a>
          <a href="/contact" onClick={(e) => handlePublicLink(e, 'contact')} className="hover:text-blue-600">Contact</a>
          <a href="/privacy" onClick={(e) => handlePublicLink(e, 'privacy')} className="hover:text-blue-600">Privacy</a>
          <a href="/terms" onClick={(e) => handlePublicLink(e, 'terms')} className="hover:text-blue-600">Terms</a>
          <a href="/guidelines" onClick={(e) => handlePublicLink(e, 'guidelines')} className="hover:text-blue-600">Guidelines</a>
          <a href="/copyright" onClick={(e) => handlePublicLink(e, 'copyright')} className="hover:text-blue-600">Copyright</a>
          <a href="/reporting" onClick={(e) => handlePublicLink(e, 'reporting')} className="hover:text-blue-600">Reporting</a>
          <a href="/cookies" onClick={(e) => handlePublicLink(e, 'cookies')} className="hover:text-blue-600">Cookies &amp; Ads</a>
        </nav>
      </div>
    </div>
  );
};
