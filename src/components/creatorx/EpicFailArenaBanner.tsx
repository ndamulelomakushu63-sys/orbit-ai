import React from 'react';

interface EpicFailArenaBannerProps {
  className?: string;
  isLive?: boolean;
  entriesCount?: number;
  totalVotes?: number;
  compact?: boolean;
}

export const EpicFailArenaBanner: React.FC<EpicFailArenaBannerProps> = ({
  className = '',
  isLive = true,
  entriesCount = 0,
  totalVotes = 0,
  compact = false
}) => {
  return (
    <div 
      className={`relative w-full overflow-hidden bg-neutral-950 text-white rounded-2xl border border-neutral-800 shadow-sm ${className}`}
      style={{
        background: 'linear-gradient(135deg, #09090b 0%, #171717 50%, #0a0a0a 100%)'
      }}
    >
      {/* Subtle lighting accent */}
      <div 
        className="absolute inset-0 pointer-events-none opacity-20"
        style={{
          backgroundImage: 'radial-gradient(circle at 20% 30%, rgba(37, 99, 235, 0.25) 0%, transparent 50%), radial-gradient(circle at 80% 70%, rgba(220, 38, 38, 0.2) 0%, transparent 45%)'
        }}
      />

      {/* Content Container */}
      <div className={`relative z-10 flex flex-col justify-between h-full ${compact ? 'p-4' : 'p-5 sm:p-6'}`}>
        
        {/* Top Bar: Brand Identifier & Status */}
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

          <span className={`text-[11px] font-medium px-2.5 py-0.5 rounded-lg ${
            isLive 
              ? 'bg-blue-600 text-white' 
              : 'bg-neutral-800 text-neutral-300'
          }`}>
            {isLive ? 'Voting Open' : 'Tournament Closed'}
          </span>
        </div>

        {/* Center: Clean Typographic Banner */}
        <div className={`my-auto text-center ${compact ? 'py-3' : 'py-5 sm:py-6'}`}>
          <div className="inline-block relative">
            <p className="text-[11px] font-medium text-neutral-400 mb-1">
              Annual Comedy Showdown
            </p>

            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white leading-tight">
              Epic Fail <span className="text-blue-500">Arena</span>
            </h2>

            <div className="flex items-center justify-center gap-2 mt-2">
              <span className="h-0.5 w-5 bg-red-600 rounded-full" />
              <span className="text-[11px] font-medium text-red-400 tabular-nums">
                2026 Edition
              </span>
              <span className="h-0.5 w-5 bg-blue-600 rounded-full" />
            </div>

            <p className="text-xs sm:text-sm font-normal text-neutral-300 mt-2 max-w-md mx-auto leading-snug">
              Hilarious Mishaps, Bloopers &amp; Accidental Comedy
            </p>
          </div>
        </div>

        {/* Bottom Metadata Bar */}
        <div className="pt-2.5 border-t border-neutral-800/80 flex items-center justify-between text-[11px] text-neutral-300">
          <span className="truncate">
            Audience Voting · {entriesCount} {entriesCount === 1 ? 'Entry' : 'Entries'}{totalVotes > 0 ? ` · ${totalVotes} Votes` : ''}
          </span>
          <span className="text-blue-400 font-medium shrink-0 ml-2">
            Watch &amp; Vote
          </span>
        </div>
      </div>
    </div>
  );
};
