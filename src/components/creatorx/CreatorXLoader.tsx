import React, { useEffect, useState } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

interface CreatorXLoaderProps {
  /** Presentation surface */
  variant?: 'fullscreen' | 'overlay' | 'inline';
  /** Light or dark canvas styling */
  theme?: 'light' | 'dark';
  /** Display CREATOR X wordmark above/below dots */
  showWordmark?: boolean;
  /** Optional status caption */
  label?: string;
  /** Hard timeout (ms) after which slow-load recovery controls appear instead of spinning endlessly */
  timeoutMs?: number;
  /** Controlled error state */
  error?: string | null;
  /** Optional retry action on timeout or error */
  onRetry?: () => void;
  /** Optional continue/skip action on timeout */
  onSkip?: () => void;
  skipLabel?: string;
  /** Size of each animated dot */
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const CreatorXLoader: React.FC<CreatorXLoaderProps> = ({
  variant = 'inline',
  theme = 'light',
  showWordmark = false,
  label,
  timeoutMs = 10000,
  error = null,
  onRetry,
  onSkip,
  skipLabel = 'Continue',
  size = 'md',
  className = ''
}) => {
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    setTimedOut(false);
    if (!timeoutMs || timeoutMs <= 0 || error) return;
    const t = setTimeout(() => {
      setTimedOut(true);
    }, timeoutMs);
    return () => clearTimeout(t);
  }, [timeoutMs, error, label]);

  const dotSizeClass =
    size === 'sm' ? 'w-2.5 h-2.5' : size === 'lg' ? 'w-4 h-4' : 'w-3.5 h-3.5';
  const trackWidthClass =
    size === 'sm' ? 'w-9 h-4' : size === 'lg' ? 'w-14 h-7' : 'w-12 h-6';

  const isDark = theme === 'dark';

  const containerClasses =
    variant === 'fullscreen'
      ? `fixed inset-0 z-70 flex flex-col items-center justify-center px-6 text-center select-none ${
          isDark ? 'bg-black text-white' : 'bg-white text-black'
        }`
      : variant === 'overlay'
      ? `fixed inset-0 z-70 flex flex-col items-center justify-center px-6 text-center backdrop-blur-sm select-none ${
          isDark ? 'bg-black/80 text-white' : 'bg-white/90 text-black'
        }`
      : `flex flex-col items-center justify-center text-center select-none ${
          isDark ? 'text-white' : 'text-black'
        }`;

  if (error || timedOut) {
    const displayError =
      error || 'Taking longer than expected. Check your connection or retry.';
    return (
      <div className={`${containerClasses} ${className}`} role="status" aria-live="polite">
        {showWordmark && (
          <div className="mb-4 text-lg font-bold tracking-[0.08em] uppercase whitespace-nowrap">
            <span className={isDark ? 'text-white' : 'text-black'}>CREATOR </span>
            <span className="text-red-600">X</span>
          </div>
        )}
        <div className="max-w-xs space-y-3">
          <AlertCircle className="w-6 h-6 text-red-600 stroke-[1.75] mx-auto" />
          <p className={`text-xs leading-relaxed ${isDark ? 'text-neutral-300' : 'text-neutral-900'}`}>
            {displayError}
          </p>
          <div className="flex items-center justify-center gap-2 pt-1">
            {onRetry && (
              <button
                type="button"
                onClick={() => {
                  setTimedOut(false);
                  onRetry();
                }}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
            )}
            {onSkip && (
              <button
                type="button"
                onClick={onSkip}
                className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                  isDark
                    ? 'bg-neutral-800 hover:bg-neutral-700 text-white'
                    : 'bg-neutral-100 hover:bg-neutral-200 text-black'
                }`}
              >
                {skipLabel}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`${containerClasses} ${className}`}
      role="status"
      aria-live="polite"
      aria-label={label || 'Loading Creator X'}
    >
      {showWordmark && (
        <div className="mb-5 text-[20px] font-bold tracking-[0.08em] uppercase whitespace-nowrap">
          <span className={isDark ? 'text-white' : 'text-black'}>CREATOR </span>
          <span className="text-red-600">X</span>
        </div>
      )}

      <div className={`relative flex items-center justify-center ${trackWidthClass}`}>
        <span
          aria-hidden="true"
          className={`absolute rounded-full bg-cyan-500 shadow-[0_0_12px_rgba(6,182,212,0.45)] animate-cx-dot-blue ${dotSizeClass}`}
          style={{ backgroundColor: '#0EA5E9' }}
        />
        <span
          aria-hidden="true"
          className={`absolute rounded-full bg-red-600 shadow-[0_0_12px_rgba(220,38,38,0.45)] animate-cx-dot-red ${dotSizeClass}`}
        />
      </div>

      {label && (
        <p
          className={`mt-3 text-xs font-medium tracking-tight max-w-[260px] ${
            isDark ? 'text-neutral-300' : 'text-neutral-900'
          }`}
        >
          {label}
        </p>
      )}
    </div>
  );
};
