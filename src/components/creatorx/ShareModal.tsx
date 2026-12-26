import React, { useState, useEffect } from 'react';
import { X, Check, Copy, Share2 } from 'lucide-react';
import { useCreatorX } from '../../services/creatorxState';

export const ShareModal: React.FC = () => {
  const { activeShareVideo, setActiveShareVideo, incrementShareCount } = useCreatorX();
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [nativeError, setNativeError] = useState<string | null>(null);

  useEffect(() => {
    setCopyStatus('idle');
    setNativeError(null);
  }, [activeShareVideo?.id]);

  if (!activeShareVideo) return null;

  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?video=${encodeURIComponent(activeShareVideo.id)}`
      : `https://creator-x-eosin.vercel.app/?video=${encodeURIComponent(activeShareVideo.id)}`;

  const shareTitle = activeShareVideo.caption
    ? `${activeShareVideo.caption.slice(0, 60)} — Creator X`
    : `Creator X — @${activeShareVideo.creatorUsername}`;
  const shareText = `Watch @${activeShareVideo.creatorUsername} on Creator X${
    activeShareVideo.caption ? `: ${activeShareVideo.caption}` : ''
  }`;

  const fallbackCopyText = (text: string): boolean => {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      return ok;
    } catch {
      return false;
    }
  };

  const handleCopy = async () => {
    setNativeError(null);
    let copied = false;

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(shareUrl);
        copied = true;
      } catch {
        copied = fallbackCopyText(shareUrl);
      }
    } else {
      copied = fallbackCopyText(shareUrl);
    }

    if (copied) {
      setCopyStatus('copied');
      incrementShareCount(activeShareVideo.id);
      setTimeout(() => setCopyStatus('idle'), 2500);
    } else {
      setCopyStatus('failed');
      setTimeout(() => setCopyStatus('idle'), 2500);
    }
  };

  const hasNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleNativeShare = async () => {
    if (!hasNativeShare) return;
    setNativeError(null);
    try {
      await navigator.share({
        title: shareTitle,
        text: shareText,
        url: shareUrl
      });
      incrementShareCount(activeShareVideo.id);
      setActiveShareVideo(null);
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      setNativeError(
        'Device share sheet is unavailable in this browser view. Copy the link below to share.'
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4 select-none animate-in fade-in duration-150"
      onClick={() => setActiveShareVideo(null)}
    >
      <div
        className="w-full max-w-sm bg-white text-black rounded-t-2xl sm:rounded-2xl px-5 py-4 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-2.5 border-b border-neutral-100">
          <h3 className="text-[16px] font-semibold tracking-tight text-black">
            Share video
          </h3>
          <button
            type="button"
            onClick={() => setActiveShareVideo(null)}
            className="w-11 h-11 min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-neutral-900 hover:text-black rounded-full hover:bg-neutral-100 transition-colors cursor-pointer"
            aria-label="Close share sheet"
          >
            <X className="w-5 h-5 stroke-[1.75]" />
          </button>
        </div>

        {/* Creator & Caption */}
        <div className="space-y-1">
          <p className="text-xs font-semibold text-black">@{activeShareVideo.creatorUsername}</p>
          <p className="text-xs text-neutral-900 line-clamp-2 leading-relaxed">
            {activeShareVideo.caption || 'Watch this video on Creator X.'}
          </p>
        </div>

        {/* Open Link Row + Copy Fallback */}
        <div className="flex items-center gap-2.5 pt-1 border-b border-neutral-100 pb-3">
          <input
            type="text"
            readOnly
            value={shareUrl}
            onFocus={(e) => e.currentTarget.select()}
            aria-label="Creator X share link"
            className="flex-1 bg-transparent text-xs text-neutral-900 focus:outline-none truncate"
          />
          <button
            type="button"
            onClick={handleCopy}
            className="px-3.5 min-h-[38px] bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer shrink-0 flex items-center gap-1.5"
          >
            {copyStatus === 'copied' ? (
              <>
                <Check className="w-3.5 h-3.5 stroke-[2]" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 stroke-[1.75]" />
                <span>{copyStatus === 'failed' ? 'Select & copy' : 'Copy link'}</span>
              </>
            )}
          </button>
        </div>

        {nativeError && (
          <p className="text-[11px] text-neutral-900 leading-relaxed">{nativeError}</p>
        )}

        {/* Native Share Retry (when browser supports Web Share API) */}
        {hasNativeShare && (
          <button
            type="button"
            onClick={handleNativeShare}
            className="w-full min-h-[44px] py-2.5 bg-neutral-100 hover:bg-neutral-200 text-black text-xs font-semibold rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-2"
          >
            <Share2 className="w-4 h-4 text-neutral-900 stroke-[1.75]" />
            <span>Share via device apps</span>
          </button>
        )}
      </div>
    </div>
  );
};
