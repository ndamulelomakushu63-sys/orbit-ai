import React from 'react';

interface EpicFailArenaBannerProps {
  className?: string;
  title?: string;
  subtitle?: string;
  isLive?: boolean;
  entriesCount?: number;
  totalVotes?: number;
  compact?: boolean;
}

/**
 * Legacy banner export kept prop-driven with zero hardcoded mock competition copy.
 */
export const EpicFailArenaBanner: React.FC<EpicFailArenaBannerProps> = ({
  className = '',
  title = 'Creator X Arena',
  subtitle = 'Official Creator Competitions',
  isLive = false,
  entriesCount = 0,
  totalVotes = 0,
  compact = false
}) => {
  return (
    <div
      className={`relative w-full overflow-hidden bg-neutral-950 text-white rounded-2xl border border-neutral-800 shadow-sm ${className}`}
    >
      <div className={`relative z-10 flex flex-col justify-between h-full ${compact ? 'p-4' : 'p-5 sm:p-6'}`}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-neutral-300">
              CREATOR <span className="text-red-600">X</span>
            </span>
            <span className="text-neutral-500 text-xs">/</span>
            <span className="text-[11px] font-medium text-neutral-300">
              Official Arena
            </span>
          </div>

          <span
            className={`text-[11px] font-medium px-2.5 py-0.5 rounded-lg ${
              isLive ? 'bg-red-600 text-white' : 'bg-neutral-800 text-neutral-300'
            }`}
          >
            {isLive ? 'Voting Open' : 'Coming Soon'}
          </span>
        </div>

        <div className={`my-auto text-center ${compact ? 'py-3' : 'py-5 sm:py-6'}`}>
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white leading-tight">
            {title}
          </h2>
          <p className="text-xs sm:text-sm font-normal text-neutral-300 mt-2 max-w-md mx-auto leading-snug">
            {subtitle}
          </p>
        </div>

        <div className="pt-2.5 border-t border-neutral-800/80 flex items-center justify-between text-[11px] text-neutral-300">
          <span className="truncate">
            Verified Voting · {entriesCount} {entriesCount === 1 ? 'Entry' : 'Entries'}
            {totalVotes > 0 ? ` · ${totalVotes} Votes` : ''}
          </span>
          <span className="text-white font-medium shrink-0 ml-2">
            Watch &amp; Vote
          </span>
        </div>
      </div>
    </div>
  );
};
