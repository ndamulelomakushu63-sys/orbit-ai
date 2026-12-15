import React from 'react';
import { Radio } from 'lucide-react';
import { useCreatorX } from '../../services/creatorxState';

interface HomeTopBarProps {
  variant?: 'dark' | 'light';
}

export const HomeTopBar: React.FC<HomeTopBarProps> = ({ variant = 'dark' }) => {
  const { openGoLive } = useCreatorX();
  const isDark = variant === 'dark';

  return (
    <header className="absolute top-0 left-0 right-0 z-30 pt-safe select-none pointer-events-none">
      {/* Top gradient overlay when over video to ensure clear contrast */}
      {isDark && (
        <div className="absolute inset-0 h-20 bg-gradient-to-b from-black/80 via-black/35 to-transparent pointer-events-none" />
      )}

      <div className="relative pointer-events-auto max-w-lg mx-auto">
        {/* Top Header Row: CREATOR X Logo on Left, LIVE Broadcast on Right */}
        <div className="px-4 pt-2.5 pb-2.5 flex items-center justify-between gap-2">
          {/* LEFT: CREATOR X Logo */}
          <div className="flex items-center shrink-0">
            <span
              className={`text-sm sm:text-base font-bold tracking-[0.08em] uppercase ${
                isDark ? 'text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]' : 'text-neutral-900'
              }`}
            >
              CREATOR <span className="text-red-600 text-base sm:text-lg">X</span>
            </span>
          </div>

          {/* RIGHT: LIVE Broadcast Button */}
          <button
            id="creatorx_home_live_btn"
            type="button"
            onClick={openGoLive}
            className={`relative h-10 px-2 -mr-2 flex items-center justify-center gap-1.5 rounded-full transition-colors cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-1 ${
              isDark
                ? 'text-white hover:bg-white/10 focus-visible:ring-white/40 drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]'
                : 'text-black hover:bg-neutral-100 focus-visible:ring-neutral-400'
            }`}
            aria-label="Go LIVE"
            title="Go LIVE"
          >
            <Radio className="w-[18px] h-[18px] text-red-600 shrink-0" aria-hidden="true" />
            <span className="text-xs sm:text-[13px] font-bold tracking-wider uppercase">
              LIVE
            </span>
          </button>
        </div>
      </div>
    </header>
  );
};
