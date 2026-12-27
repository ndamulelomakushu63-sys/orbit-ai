/**
 * Browser-safe Adsterra Ad Delivery Controller.
 *
 * Guarantees:
 * - Separate, modular runtime isolation from Google AdSense (adSenseManager.ts).
 * - Respects route, content-sufficiency, reported-content, and consent exclusions.
 * - Rejects untrusted, non-HTTPS, or malformed zone script URLs.
 * - Serializes global `window.atOptions` via FIFO mutex so concurrent banner units
 *   (300x250, 320x50, 728x90) never overwrite each other's configuration.
 * - Prevents duplicate script injections per zone URL across React re-renders & SPA navigation
 *   while allowing cleanly unmounted iframe banners to re-attach when revisiting a screen.
 * - Never injects popunder scripts or forced redirects unless explicitly opted in.
 * - Never breaks app navigation if an ad blocker blocks an external script.
 */

import { AdEligibilityDecision } from './adEligibility';
import { AdPlacementId, AdsterraZoneConfig, isValidAdsterraScriptUrl } from './adNetworkConfig';

const ADSTERRA_SCRIPT_ATTR = 'data-creatorx-adsterra';
const AT_OPTIONS_LOCK_TIMEOUT_MS = 4000;

export interface AdsterraAtOptions {
  key: string;
  format: 'iframe';
  height: number;
  width: number;
  params: Record<string, unknown>;
}

declare global {
  interface Window {
    atOptions?: AdsterraAtOptions;
  }
}

const inFlightZoneScripts = new Map<string, Promise<boolean>>();
let atOptionsLockChain: Promise<void> = Promise.resolve();

export function resetAdsterraLoaderStateForTests(): void {
  inFlightZoneScripts.clear();
  atOptionsLockChain = Promise.resolve();
}

export function isAdsterraScriptPresent(scriptUrl: string): boolean {
  if (typeof document === 'undefined' || !scriptUrl) return false;
  try {
    return Boolean(
      document.querySelector(
        `script[src="${scriptUrl}"], script[${ADSTERRA_SCRIPT_ATTR}="true"][src="${scriptUrl}"]`
      )
    );
  } catch {
    return false;
  }
}

export function clearAdsterraContainer(containerEl: HTMLElement | null): void {
  if (!containerEl) return;
  try {
    containerEl.replaceChildren();
  } catch {
    // Ignore DOM cleanup failure in partial environments
  }
}

function enqueueAtOptionsExecution<T>(task: () => Promise<T>): Promise<T> {
  const run = atOptionsLockChain.then(task, task);
  atOptionsLockChain = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

export interface MountAdsterraOptions {
  containerEl: HTMLElement | null;
  placement: AdPlacementId;
  zone: AdsterraZoneConfig;
  decision: AdEligibilityDecision;
  enabled: boolean;
}

/**
 * Safely mounts an approved Adsterra Container Ad (native) or Banner Ad (atOptions iframe).
 * Never duplicates active scripts, never lets atOptions collide across units, and never uses raw HTML injection.
 */
export function mountAdsterraPlacement(options: MountAdsterraOptions): Promise<boolean> {
  const { containerEl, placement, zone, decision, enabled } = options;

  if (
    typeof window === 'undefined' ||
    typeof document === 'undefined' ||
    !containerEl ||
    !enabled ||
    !decision.eligible ||
    !decision.contentEligible ||
    !decision.consentEligible
  ) {
    clearAdsterraContainer(containerEl);
    return Promise.resolve(false);
  }

  if (!zone || !isValidAdsterraScriptUrl(zone.scriptUrl)) {
    clearAdsterraContainer(containerEl);
    return Promise.resolve(false);
  }

  // Ensure exact Adsterra container element ID exists cleanly without duplicating IDs
  const containerAlreadyHasExactId = containerEl.id === zone.containerId;
  if (!containerAlreadyHasExactId) {
    clearAdsterraContainer(containerEl);
    if (zone.containerId) {
      const targetDiv = document.createElement('div');
      targetDiv.id = zone.containerId;
      targetDiv.setAttribute('data-adsterra-placement', placement);
      containerEl.appendChild(targetDiv);
    }
  } else {
    containerEl.setAttribute('data-adsterra-placement', placement);
  }

  // Prevent duplicate <script> tags while active in DOM or currently loading in-flight
  if (isAdsterraScriptPresent(zone.scriptUrl)) {
    return inFlightZoneScripts.get(zone.scriptUrl) || Promise.resolve(true);
  }
  const existingInFlight = inFlightZoneScripts.get(zone.scriptUrl);
  if (existingInFlight) {
    return existingInFlight;
  }

  // UNIT 1 (Container / Native script): loads once in document.head with exact attributes
  if (zone.format === 'native') {
    const loadPromise = new Promise<boolean>((resolve) => {
      try {
        const script = document.createElement('script');
        script.async = true;
        script.setAttribute('fetchpriority', 'high');
        script.setAttribute('data-cfasync', 'false');
        script.referrerPolicy = 'strict-origin-when-cross-origin';
        script.setAttribute(ADSTERRA_SCRIPT_ATTR, 'true');
        script.setAttribute('data-adsterra-placement', placement);
        script.src = zone.scriptUrl;

        script.onload = () => {
          inFlightZoneScripts.delete(zone.scriptUrl);
          resolve(true);
        };
        script.onerror = () => {
          inFlightZoneScripts.delete(zone.scriptUrl);
          resolve(false);
        };

        const targetParent = document.head || containerEl;
        targetParent.appendChild(script);
      } catch {
        inFlightZoneScripts.delete(zone.scriptUrl);
        resolve(false);
      }
    });

    inFlightZoneScripts.set(zone.scriptUrl, loadPromise);
    return loadPromise;
  }

  // UNITS 2, 3, 4 (atOptions iframe banners): serialize window.atOptions immediately before script executes
  if (!zone.atOptionsKey || !zone.width || !zone.height) {
    return Promise.resolve(false);
  }

  const bannerKey = zone.atOptionsKey;
  const bannerWidth = zone.width;
  const bannerHeight = zone.height;

  const serializedBannerPromise = enqueueAtOptionsExecution<boolean>(
    () =>
      new Promise<boolean>((resolve) => {
        if (isAdsterraScriptPresent(zone.scriptUrl)) {
          inFlightZoneScripts.delete(zone.scriptUrl);
          resolve(true);
          return;
        }
        if ((containerEl as { isConnected?: boolean }).isConnected === false) {
          inFlightZoneScripts.delete(zone.scriptUrl);
          resolve(false);
          return;
        }

        let settled = false;
        let timer: ReturnType<typeof setTimeout> | null = null;
        const finish = (ok: boolean) => {
          if (settled) return;
          settled = true;
          if (timer) clearTimeout(timer);
          inFlightZoneScripts.delete(zone.scriptUrl);
          resolve(ok);
        };

        try {
          // Configure dedicated global atOptions immediately before script execution inside mutex
          window.atOptions = {
            key: bannerKey,
            format: 'iframe',
            height: bannerHeight,
            width: bannerWidth,
            params: {}
          };

          const script = document.createElement('script');
          script.setAttribute('data-cfasync', 'false');
          script.referrerPolicy = 'strict-origin-when-cross-origin';
          script.setAttribute(ADSTERRA_SCRIPT_ATTR, 'true');
          script.setAttribute('data-adsterra-placement', placement);
          script.setAttribute('data-adsterra-key', bannerKey);
          script.src = zone.scriptUrl;

          timer = setTimeout(() => finish(true), AT_OPTIONS_LOCK_TIMEOUT_MS);

          script.onload = () => finish(true);
          script.onerror = () => finish(false);

          const hostNode =
            containerEl.id === zone.containerId
              ? containerEl
              : containerEl.querySelector?.(`#${zone.containerId}`) || containerEl;
          hostNode.appendChild(script);
        } catch {
          finish(false);
        }
      })
  );

  inFlightZoneScripts.set(zone.scriptUrl, serializedBannerPromise);
  return serializedBannerPromise;
}
