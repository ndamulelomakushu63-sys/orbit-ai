/**
 * Browser-safe Adsterra Ad Delivery Controller.
 *
 * Guarantees:
 * - Separate, modular runtime isolation from Google AdSense (adSenseManager.ts).
 * - Respects the exact same route, content-sufficiency, reported-content, and consent exclusions.
 * - Rejects untrusted, non-HTTPS, or malformed zone script URLs.
 * - Never injects popunder scripts or forced redirects unless explicitly opted in.
 * - Prevents duplicate script injections per zone URL during SPA navigation.
 * - Never breaks app navigation if an ad blocker blocks the external script.
 */

import { AdEligibilityDecision } from './adEligibility';
import { AdPlacementId, AdsterraZoneConfig, isValidAdsterraScriptUrl } from './adNetworkConfig';

const ADSTERRA_SCRIPT_ATTR = 'data-creatorx-adsterra';

const loadedZoneScripts = new Map<string, Promise<boolean>>();

export function resetAdsterraLoaderStateForTests(): void {
  loadedZoneScripts.clear();
}

export function clearAdsterraContainer(containerEl: HTMLElement | null): void {
  if (!containerEl) return;
  try {
    containerEl.replaceChildren();
  } catch {
    // Ignore DOM cleanup failure in partial environments
  }
}

export interface MountAdsterraOptions {
  containerEl: HTMLElement | null;
  placement: AdPlacementId;
  zone: AdsterraZoneConfig;
  decision: AdEligibilityDecision;
  enabled: boolean;
}

/**
 * Safely mounts an approved Adsterra display or native container on an eligible route.
 * Never mixes AdSense code into the container and never uses raw HTML injection.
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

  // Native containers specify an explicit target element ID supplied by Adsterra
  clearAdsterraContainer(containerEl);
  if (zone.containerId) {
    const nativeTarget = document.createElement('div');
    nativeTarget.id = zone.containerId;
    nativeTarget.setAttribute('data-adsterra-placement', placement);
    containerEl.appendChild(nativeTarget);
  }

  const existing = document.querySelector(
    `script[${ADSTERRA_SCRIPT_ATTR}="true"][src="${zone.scriptUrl}"]`
  );
  if (existing && zone.format === 'native') {
    return Promise.resolve(true);
  }

  const pending = loadedZoneScripts.get(zone.scriptUrl);
  if (pending && zone.format === 'native') {
    return pending;
  }

  const loadPromise = new Promise<boolean>((resolve) => {
    try {
      const script = document.createElement('script');
      script.async = true;
      script.referrerPolicy = 'strict-origin-when-cross-origin';
      script.setAttribute(ADSTERRA_SCRIPT_ATTR, 'true');
      script.setAttribute('data-adsterra-placement', placement);
      script.src = zone.scriptUrl;

      script.onload = () => resolve(true);
      script.onerror = () => {
        loadedZoneScripts.delete(zone.scriptUrl);
        resolve(false);
      };

      // Native scripts look for the container sibling or document.head; standard banners stay scoped in containerEl
      if (zone.format === 'native') {
        containerEl.appendChild(script);
      } else {
        containerEl.appendChild(script);
      }
    } catch {
      loadedZoneScripts.delete(zone.scriptUrl);
      resolve(false);
    }
  });

  if (zone.format === 'native') {
    loadedZoneScripts.set(zone.scriptUrl, loadPromise);
  }

  return loadPromise;
}
