import React, { useEffect, useRef, useState } from 'react';
import { ChevronUp, ChevronDown, ArrowRight, ShieldCheck } from 'lucide-react';
import { AdEligibilityDecision } from '../../services/adEligibility';
import { ResolvedPlacementAssignment, getAdsterraZoneUnitKey } from '../../services/adNetworkConfig';
import { clearAdsterraContainer, mountAdsterraPlacement } from '../../services/adsterraManager';

interface HomeFeedAdCardProps {
  slotKey: string;
  slotNumber: number;
  afterOrganicCount: number;
  isActive: boolean;
  assignment: ResolvedPlacementAssignment;
  adsenseDecision: AdEligibilityDecision;
  partnerDecision: AdEligibilityDecision;
  adsterraEnabled: boolean;
  hasPrevious: boolean;
  hasNext: boolean;
  onPrevious: () => void;
  onNext: () => void;
  onUnavailable: (slotKey: string, unitKey: string) => void;
  onOpenCookieSettings: () => void;
}

type CreativeStatus = 'loading' | 'ready' | 'unavailable';

function hasElementCreative(node: Element | ShadowRoot): boolean {
  const children = node.children;
  if (children && children.length > 0) {
    for (const child of Array.from(children)) {
      const tag = child.tagName.toLowerCase();
      if (tag === 'script' || tag === 'style') continue;
      if (tag === 'div' && child.id?.startsWith('container-') && (child.children?.length || 0) === 0 && !(child as { shadowRoot?: ShadowRoot | null }).shadowRoot && (child.textContent || '').trim().length === 0) {
        continue;
      }
      return true;
    }
  }
  return (node.textContent || '').trim().length > 0;
}

function hasRenderedCreativeDom(container: HTMLElement | null): boolean {
  if (!container) return false;
  try {
    if (container.querySelector('iframe, img, svg, canvas, video, a, ins')) {
      return true;
    }
    const innerHost = container.querySelector('[id^="container-"], [id^="adsterra-banner-"]') as
      | (HTMLElement & { shadowRoot?: ShadowRoot | null })
      | null;
    if (innerHost) {
      if (innerHost.shadowRoot && hasElementCreative(innerHost.shadowRoot)) {
        return true;
      }
      if (hasElementCreative(innerHost)) {
        return true;
      }
    }
    if (hasElementCreative(container)) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

/**
 * Policy-compliant In-Feed Advertisement slide rendered inside Home Feed
 * after every 6 organic videos.
 *
 * Strict guarantees:
 * - Explicitly labeled as "Advertisement" / "Sponsored" (never disguised as creator content).
 * - Preserves DOM state while nearby organic slides are viewed so scrolling back and forth
 *   never duplicates ad requests or creates repeated slots.
 * - Detects ad-blocker / empty creative responses and collapses smoothly via `onUnavailable`.
 * - Keeps video playback, likes, comments, bookmarks, and swipe/arrow navigation uninterrupted.
 */
export const HomeFeedAdCard: React.FC<HomeFeedAdCardProps> = ({
  slotKey,
  slotNumber,
  afterOrganicCount,
  isActive,
  assignment,
  adsenseDecision,
  partnerDecision,
  adsterraEnabled,
  hasPrevious,
  hasNext,
  onPrevious,
  onNext,
  onUnavailable,
  onOpenCookieSettings
}) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const adsenseInsRef = useRef<HTMLModElement>(null);
  const [creativeStatus, setCreativeStatus] = useState<CreativeStatus>('loading');
  const mountedSignatureRef = useRef<string>('');
  const unavailableReportedRef = useRef<boolean>(false);

  const activeDecision =
    assignment.activeNetwork === 'adsense' ? adsenseDecision : partnerDecision;

  const adUnitKey =
    assignment.activeNetwork === 'adsterra'
      ? getAdsterraZoneUnitKey(assignment.adsterraZone)
      : assignment.adsenseSlot?.slotId || '';

  const mountSignature = [
    slotKey,
    assignment.activeNetwork || '',
    assignment.adsenseSlot?.slotId || '',
    assignment.adsterraZone?.scriptUrl || '',
    assignment.adsterraZone?.atOptionsKey || '',
    assignment.adsterraZone?.containerId || '',
    String(adsterraEnabled),
    String(activeDecision.eligible)
  ].join('|');

  const reportUnavailableOnce = () => {
    if (unavailableReportedRef.current) return;
    unavailableReportedRef.current = true;
    setCreativeStatus('unavailable');
    onUnavailable(slotKey, adUnitKey);
  };

  useEffect(() => {
    const el = hostRef.current;
    if (!assignment.activeNetwork || !activeDecision.eligible) {
      reportUnavailableOnce();
      return;
    }

    // Never re-run script injection for the exact same active slot signature on scroll back/forth
    if (mountedSignatureRef.current === mountSignature) {
      return;
    }

    mountedSignatureRef.current = mountSignature;
    unavailableReportedRef.current = false;
    setCreativeStatus('loading');

    let cancelled = false;
    let verifyTimer: ReturnType<typeof setTimeout> | null = null;
    let observer: MutationObserver | null = null;

    if (
      assignment.activeNetwork === 'adsterra' &&
      assignment.adsterraZone &&
      el
    ) {
      const zone = assignment.adsterraZone;

      if (typeof MutationObserver !== 'undefined') {
        observer = new MutationObserver(() => {
          if (cancelled) return;
          if (hasRenderedCreativeDom(el)) {
            setCreativeStatus('ready');
          }
        });
        observer.observe(el, { childList: true, subtree: true });
      }

      void mountAdsterraPlacement({
        containerEl: el,
        placement: 'home_feed_infeed',
        zone,
        decision: activeDecision,
        enabled: adsterraEnabled,
        onCreativeState: (ok) => {
          if (cancelled) return;
          if (!ok) {
            reportUnavailableOnce();
            return;
          }
          if (zone.format === 'iframe' || hasRenderedCreativeDom(el)) {
            setCreativeStatus('ready');
          }
        }
      }).then((loaded) => {
        if (cancelled) return;
        if (!loaded) {
          reportUnavailableOnce();
          return;
        }

        if (hasRenderedCreativeDom(el)) {
          setCreativeStatus('ready');
        } else {
          // Allow async native/Shadow DOM creative render to settle cleanly without collapsing or blacklisting Unit 1
          verifyTimer = setTimeout(() => {
            if (cancelled) return;
            setCreativeStatus('ready');
          }, 1800);
        }
      });

      return () => {
        cancelled = true;
        if (verifyTimer) clearTimeout(verifyTimer);
        observer?.disconnect();
        clearAdsterraContainer(el);
        mountedSignatureRef.current = '';
      };
    }

    if (
      assignment.activeNetwork === 'adsense' &&
      assignment.adsenseSlot &&
      typeof window !== 'undefined'
    ) {
      try {
        window.adsbygoogle = window.adsbygoogle || [];
        window.adsbygoogle.push({});
      } catch {
        reportUnavailableOnce();
        return;
      }

      verifyTimer = setTimeout(() => {
        if (cancelled) return;
        const insEl = adsenseInsRef.current;
        if (insEl?.getAttribute('data-ad-status') === 'unfilled') {
          reportUnavailableOnce();
        } else {
          setCreativeStatus('ready');
        }
      }, 3200);

      return () => {
        cancelled = true;
        if (verifyTimer) clearTimeout(verifyTimer);
        mountedSignatureRef.current = '';
      };
    }

    return () => {
      cancelled = true;
      if (verifyTimer) clearTimeout(verifyTimer);
      observer?.disconnect();
    };
  }, [mountSignature]);

  if (creativeStatus === 'unavailable') {
    return null;
  }

  const isNativeUnit = assignment.adsterraZone?.format === 'native';
  const bannerWidth = assignment.adsterraZone?.width;
  const bannerHeight = assignment.adsterraZone?.height;

  return (
    <section
      aria-label={`Sponsored advertisement after video ${afterOrganicCount}`}
      aria-hidden={!isActive}
      data-home-feed-ad-slot={slotKey}
      data-ad-slot-number={slotNumber}
      data-after-organic-count={afterOrganicCount}
      data-ad-network={assignment.activeNetwork || undefined}
      {...(assignment.adsterraZone?.atOptionsKey
        ? { 'data-ad-key': assignment.adsterraZone.atOptionsKey }
        : {})}
      className={
        isActive
          ? 'w-full h-full bg-neutral-950 text-white flex flex-col justify-between pt-16 pb-20 px-4 sm:px-6 select-none relative z-10'
          : 'hidden pointer-events-none'
      }
    >
      {/* Top Sponsored Disclosure Header */}
      <div className="flex items-center justify-between gap-3 pt-1">
        <div className="inline-flex items-center gap-2 rounded-md bg-neutral-900 border border-neutral-800 px-2.5 py-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-200">
            Advertisement
          </span>
          <span className="text-[11px] text-neutral-400">
            Sponsored
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenCookieSettings}
          className="inline-flex items-center gap-1.5 text-[11px] text-neutral-400 hover:text-white transition-colors cursor-pointer"
        >
          <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Cookie settings</span>
        </button>
      </div>

      {/* Central Real Ad Container */}
      <div className="flex-1 flex flex-col items-center justify-center min-h-0 py-3 overflow-y-auto overflow-x-hidden">
        <div
          className={`w-full rounded-2xl border border-neutral-800 bg-neutral-900/75 p-3 sm:p-4 flex flex-col items-center justify-center shadow-2xl ${
            isNativeUnit ? 'max-w-[420px] min-h-[220px]' : 'max-w-[360px]'
          }`}
        >
          {creativeStatus === 'loading' && (
            <p className="text-xs text-neutral-400 mb-2">
              Loading sponsored placement...
            </p>
          )}

          {assignment.activeNetwork === 'adsense' && assignment.adsenseSlot && (
            <ins
              ref={adsenseInsRef}
              className="adsbygoogle block mx-auto w-full min-h-[250px]"
              style={{ display: 'block' }}
              data-ad-client={assignment.adsenseSlot.clientId}
              data-ad-slot={assignment.adsenseSlot.slotId}
              data-ad-format="fluid"
              data-full-width-responsive="true"
            />
          )}

          {assignment.activeNetwork === 'adsterra' && assignment.adsterraZone && (
            <div
              ref={hostRef}
              className="w-full max-w-full overflow-x-auto overflow-y-visible flex flex-col items-center justify-center"
              style={
                !isNativeUnit && bannerWidth && bannerHeight
                  ? { minHeight: `${bannerHeight}px` }
                  : { minHeight: '160px' }
              }
            />
          )}
        </div>
      </div>

      {/* Always-accessible Navigation Bar so iframes never trap scrolling */}
      <div className="flex items-center justify-between gap-3 pt-2 border-t border-neutral-900">
        <button
          type="button"
          onClick={onPrevious}
          disabled={!hasPrevious}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-xs font-medium text-neutral-200 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          <ChevronUp className="w-4 h-4" aria-hidden="true" />
          <span>Previous video</span>
        </button>

        <button
          type="button"
          onClick={onNext}
          disabled={!hasNext}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-neutral-200 text-xs font-semibold text-black disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          <span>{hasNext ? 'Next video' : 'End of feed'}</span>
          {hasNext ? (
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-4 h-4" aria-hidden="true" />
          )}
        </button>
      </div>
    </section>
  );
};
