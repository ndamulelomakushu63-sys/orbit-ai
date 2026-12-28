import React from 'react';
import { ArrowRight, Plus } from 'lucide-react';
import { RecentAccountHint, useCreatorX, CreatorXTab } from '../../services/creatorxState';

interface SignedOutWelcomeViewProps {
  recentAccounts: RecentAccountHint[];
  onLogin: (prefillEmail?: string) => void;
  onSignup: () => void;
  onRemoveRecentAccount?: (email: string) => void;
  title?: string;
  subtitle?: string;
}

export const SignedOutWelcomeView: React.FC<SignedOutWelcomeViewProps> = ({
  recentAccounts,
  onLogin,
  onSignup,
  onRemoveRecentAccount,
  title = 'Create, compete, and get discovered.',
  subtitle
}) => {
  const { setCurrentTab } = useCreatorX();
  const primarySavedAccount = recentAccounts[0] || null;

  const navigatePolicy = (e: React.MouseEvent<HTMLAnchorElement>, tab: CreatorXTab) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    setCurrentTab(tab);
  };

  return (
    <div className="flex-1 w-full bg-white text-black flex flex-col justify-between px-5 sm:px-8 pt-6 pb-8 min-h-[calc(100dvh-10rem)]">
      <div className="w-full max-w-[360px] mx-auto flex-1 flex flex-col justify-center">
        {/* Clean Creator X Visual Identity Mark */}
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="text-[22px] sm:text-[24px] font-bold tracking-[0.08em] uppercase text-black whitespace-nowrap">
            CREATOR <span className="text-red-600">X</span>
          </div>

          <h1 className="mt-3 text-[19px] sm:text-[21px] font-semibold tracking-tight text-black leading-snug [text-wrap:balance]">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-1.5 text-[12.5px] text-black max-w-[280px] leading-relaxed">
              {subtitle}
            </p>
          )}
        </div>

        {/* Saved Account Quick-Restore + Primary Auth Actions */}
        <div className="w-full space-y-2.5">
          {primarySavedAccount && (
            <div className="pb-1.5">
              <p className="text-[11.5px] font-medium text-black text-center mb-2">
                Saved on this device
              </p>
              <button
                type="button"
                onClick={() => onLogin(primarySavedAccount.email)}
                className="w-full min-h-[50px] px-3.5 py-2 rounded-xl border border-neutral-200 hover:border-blue-600 bg-white flex items-center justify-between gap-3 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0 text-left">
                  <img
                    src={primarySavedAccount.avatarUrl || '/avatar-default.svg'}
                    alt={primarySavedAccount.name}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-full object-cover bg-neutral-100 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-black truncate">
                      Continue as {primarySavedAccount.name}
                    </p>
                    <p className="text-[11.5px] text-black truncate">
                      @{primarySavedAccount.username}
                    </p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-blue-600 shrink-0" />
              </button>

              {onRemoveRecentAccount && (
                <div className="text-center mt-1">
                  <button
                    type="button"
                    onClick={() => onRemoveRecentAccount(primarySavedAccount.email)}
                    className="text-[11px] text-black hover:underline py-1 cursor-pointer"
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
            className="w-full h-[42px] rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white text-[13.5px] font-semibold transition-colors cursor-pointer"
          >
            Sign in
          </button>

          <button
            type="button"
            onClick={onSignup}
            className="w-full h-[42px] rounded-xl bg-neutral-100 hover:bg-neutral-200 active:scale-[0.99] text-black text-[13.5px] font-semibold transition-colors cursor-pointer"
          >
            Create account
          </button>

          {recentAccounts.length > 0 && (
            <button
              type="button"
              onClick={() => onLogin('')}
              className="w-full min-h-[38px] flex items-center justify-center gap-1.5 text-[12px] font-semibold text-black hover:text-blue-600 transition-colors cursor-pointer pt-0.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add another account</span>
            </button>
          )}
        </div>
      </div>

      {/* Subtle Bottom Helper + Legal Links */}
      <div className="pt-5 text-center space-y-2.5">
        <p className="text-[11px] text-black max-w-[290px] mx-auto">
          Your Creator X drafts, private posts, and Arena entries stay safely linked to your account.
        </p>
        <nav aria-label="Policies and information" className="flex flex-wrap items-center justify-center gap-x-3.5 gap-y-1 text-[11px] text-neutral-700">
          <a href="/about" onClick={(e) => navigatePolicy(e, 'about')} className="hover:text-black hover:underline">
            About
          </a>
          <a href="/guides" onClick={(e) => navigatePolicy(e, 'guides')} className="hover:text-black hover:underline">
            Handbook
          </a>
          <a href="/privacy" onClick={(e) => navigatePolicy(e, 'privacy')} className="hover:text-black hover:underline">
            Privacy
          </a>
          <a href="/terms" onClick={(e) => navigatePolicy(e, 'terms')} className="hover:text-black hover:underline">
            Terms
          </a>
          <a href="/guidelines" onClick={(e) => navigatePolicy(e, 'guidelines')} className="hover:text-black hover:underline">
            Guidelines
          </a>
          <a href="/contact" onClick={(e) => navigatePolicy(e, 'contact')} className="hover:text-black hover:underline">
            Contact
          </a>
        </nav>
      </div>
    </div>
  );
};
