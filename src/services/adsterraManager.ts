/**
 * Browser-safe Adsterra Ad Delivery Controller.
 *
 * Guarantees:
 * - Separate, modular runtime isolation from Google AdSense (adSenseManager.ts).
 * - Respects route, content-sufficiency, reported-content, and explicit opt-in consent.
 * - Rejects untrusted, non-HTTPS, or malformed zone script URLs.
 * - Executes `atOptions` iframe banner units (300x250, 320x50, 728x90) inside
 *   isolated same-origin friendly iframes via doc.open/write/close so document.write()
 *   works natively across Chrome, Opera, Safari, and Android without global atOptions collisions.
 * - Mounts Unit 1 (Container Ad) cleanly alongside its dedicated #container-... element so
 *   SPA route revisits re-populate cleanly without ever duplicating active <script> tags.
 * - Keeps empty/blocked placements visually collapsed (0px height) via creative readiness callback.
 */

import { AdEligibilityDecision } from './adEligibility';
import { AdPlacementId, AdsterraZoneConfig, isValidAdsterraScriptUrl } from './adNetworkConfig';

const ADSTERRA_SCRIPT_ATTR = 'data-creatorx-adsterra';
const ADSTERRA_FRAME_ATTR = 'data-creatorx-adsterra-frame';
const AT_OPTIONS_LOCK_TIMEOUT_MS = 4000;

// Official Adsterra Global Formats (Popunder & Social Bar — exact supplied script URLs)
export const REAL_ADSTERRA_POPUNDER_SCRIPT_URL =
  'https://afders.org/1/cf9f61312542c87df895f5c24f3ed4e4';
export const REAL_ADSTERRA_SOCIAL_BAR_SCRIPT_URL =
  'https://bicea.org/14/874199586f18cc8fbdd8b6456ea1b730';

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
    __creatorxAdsterraGlobalLoaded?: Record<string, true>;
  }
}

const inFlightZoneScripts = new Map<string, Promise<boolean>>();
const loadedGlobalScripts = new Set<string>();
let atOptionsLockChain: Promise<void> = Promise.resolve();

export function resetAdsterraLoaderStateForTests(): void {
  inFlightZoneScripts.clear();
  loadedGlobalScripts.clear();
  atOptionsLockChain = Promise.resolve();
  if (typeof window !== 'undefined' && window.__creatorxAdsterraGlobalLoaded) {
    delete window.__creatorxAdsterraGlobalLoaded;
  }
}

export function isAdsterraScriptPresent(
  scriptUrl: string,
  containerEl?: HTMLElement | null
): boolean {
  if (typeof document === 'undefined' || !scriptUrl) return false;
  try {
    const selector = `script[src="${scriptUrl}"], script[${ADSTERRA_SCRIPT_ATTR}="true"][src="${scriptUrl}"]`;
    if (containerEl && typeof containerEl.querySelector === 'function') {
      const localMatch = containerEl.querySelector(selector) as { isConnected?: boolean } | null;
      return Boolean(localMatch && localMatch.isConnected !== false);
    }
    const match = document.querySelector(selector) as { isConnected?: boolean } | null;
    return Boolean(match && match.isConnected !== false);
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

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function hasVisibleFrameCreative(frameDoc: Document): boolean {
  const body = frameDoc.body;
  if (!body) return false;
  try {
    const candidates = body.querySelectorAll('iframe, img, a, svg, canvas, video, ins, div, span');
    for (const el of Array.from(candidates)) {
      const tag = el.tagName.toLowerCase();
      if (tag === 'iframe' || tag === 'img' || tag === 'canvas' || tag === 'video' || tag === 'svg') {
        const rect = typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect() : null;
        if (!rect || rect.height > 10 || rect.width > 10) return true;
      }
      if (tag === 'a' || tag === 'ins' || tag === 'div' || tag === 'span') {
        if ((el.children?.length || 0) > 0 || (el.textContent || '').trim().length > 0) {
          return true;
        }
      }
    }
  } catch {
    // Ignore query failure in partial environments
  }
  return false;
}

export interface MountAdsterraOptions {
  containerEl: HTMLElement | null;
  placement: AdPlacementId;
  zone: AdsterraZoneConfig;
  decision: AdEligibilityDecision;
  enabled: boolean;
  onCreativeState?: (hasCreative: boolean) => void;
}

/**
 * Safely mounts an approved Adsterra Container Ad (native) or Banner Ad (atOptions iframe).
 * Never duplicates active scripts, prevents atOptions collisions across units,
 * and avoids Chrome/Opera document.write() blocking by running iframe banners in
 * isolated same-origin friendly iframes.
 */
export function mountAdsterraPlacement(options: MountAdsterraOptions): Promise<boolean> {
  const { containerEl, placement, zone, decision, enabled, onCreativeState } = options;

  if (
    typeof window === 'undefined' ||
    typeof document === 'undefined' ||
    !containerEl ||
    !enabled ||
    !decision.eligible ||
    !decision.contentEligible ||
    !decision.consentEligible
  ) {
    onCreativeState?.(false);
    clearAdsterraContainer(containerEl);
    return Promise.resolve(false);
  }

  if (!zone || !isValidAdsterraScriptUrl(zone.scriptUrl)) {
    onCreativeState?.(false);
    clearAdsterraContainer(containerEl);
    return Promise.resolve(false);
  }

  // Ensure exact Adsterra container element exists cleanly without duplicating IDs
  const containerAlreadyHasExactId = containerEl.id === zone.containerId;
  let targetHost: HTMLElement = containerEl;
  const fallbackMinHeight = zone.format === 'native' ? 90 : zone.height || 50;
  if (!containerAlreadyHasExactId) {
    clearAdsterraContainer(containerEl);
    if (zone.containerId) {
      const targetDiv = document.createElement('div');
      targetDiv.id = zone.containerId;
      targetDiv.setAttribute('data-adsterra-placement', placement);
      if (targetDiv.style) {
        targetDiv.style.width = '100%';
        targetDiv.style.minHeight = `${fallbackMinHeight}px`;
      }
      containerEl.appendChild(targetDiv);
      targetHost = targetDiv;
    }
  } else {
    containerEl.setAttribute('data-adsterra-placement', placement);
    if (containerEl.style) {
      containerEl.style.width = '100%';
      containerEl.style.minHeight = `${fallbackMinHeight}px`;
    }
  }

  // UNIT 1 (Container / Native script): mount once per active container instance
  if (zone.format === 'native') {
    if (isAdsterraScriptPresent(zone.scriptUrl, containerEl)) {
      const existingInFlight = inFlightZoneScripts.get(zone.scriptUrl);
      if (existingInFlight) {
        return existingInFlight.then((ok) => {
          onCreativeState?.(ok);
          return ok;
        });
      }
      onCreativeState?.(true);
      return Promise.resolve(true);
    }
    // Previous container was unmounted before onload finished; clear stale promise so the new container mounts cleanly.
    inFlightZoneScripts.delete(zone.scriptUrl);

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
          onCreativeState?.(true);
          resolve(true);
        };
        script.onerror = () => {
          inFlightZoneScripts.delete(zone.scriptUrl);
          onCreativeState?.(false);
          resolve(false);
        };

        // Mount script alongside the container inside containerEl so clearAdsterraContainer removes it cleanly
        // on unmount and revisiting Guides always re-populates the newly mounted #container-... element.
        containerEl.appendChild(script);
      } catch {
        inFlightZoneScripts.delete(zone.scriptUrl);
        onCreativeState?.(false);
        resolve(false);
      }
    });

    inFlightZoneScripts.set(zone.scriptUrl, loadPromise);
    return loadPromise;
  }

  // UNITS 2, 3, 4 (atOptions iframe banners)
  if (!zone.atOptionsKey || !zone.width || !zone.height) {
    onCreativeState?.(false);
    return Promise.resolve(false);
  }

  const bannerKey = zone.atOptionsKey;
  const bannerWidth = zone.width;
  const bannerHeight = zone.height;

  // Avoid duplicate iframe / script inside the active host element
  try {
    const existingFrame = targetHost.querySelector?.(
      `iframe[${ADSTERRA_FRAME_ATTR}="${bannerKey}"]`
    );
    if (existingFrame) {
      return Promise.resolve(true);
    }
  } catch {
    // Ignore querySelector failure in minimal mock DOMs
  }

  // Path A: Friendly same-origin iframe (allows document.write() natively in Chrome/Opera/Android
  // and completely isolates atOptions per unit with zero global race conditions).
  try {
    const testFrame = document.createElement('iframe') as HTMLIFrameElement;
    if (testFrame && testFrame.tagName === 'IFRAME') {
      testFrame.title = 'Advertisement';
      testFrame.width = String(bannerWidth);
      testFrame.height = String(bannerHeight);
      testFrame.referrerPolicy = 'strict-origin-when-cross-origin';
      testFrame.setAttribute('scrolling', 'no');
      testFrame.setAttribute('frameBorder', '0');
      testFrame.setAttribute(ADSTERRA_FRAME_ATTR, bannerKey);
      testFrame.setAttribute('data-adsterra-placement', placement);
      testFrame.style.cssText = `width:${bannerWidth}px;max-width:100%;height:${bannerHeight}px;border:0;overflow:hidden;display:block;margin:0 auto;background:transparent;`;

      targetHost.replaceChildren();
      targetHost.appendChild(testFrame);

      const frameDoc = testFrame.contentDocument || testFrame.contentWindow?.document;
      if (frameDoc && typeof frameDoc.open === 'function' && typeof frameDoc.write === 'function') {
        const atOptionsPayload = JSON.stringify({
          key: bannerKey,
          format: 'iframe',
          height: bannerHeight,
          width: bannerWidth,
          params: {}
        });

        frameDoc.open();
        frameDoc.write(
          '<!DOCTYPE html><html><head><base target="_top" /></head>' +
            '<body style="margin:0;padding:0;overflow:hidden;background:transparent;text-align:center;">' +
            `<script>var atOptions = ${atOptionsPayload};</script>` +
            `<script type="text/javascript" data-cfasync="false" src="${escapeHtmlAttr(zone.scriptUrl)}"></script>` +
            '</body></html>'
        );
        frameDoc.close();

        try {
          const innerScript = frameDoc.querySelector(`script[src="${zone.scriptUrl}"]`) as HTMLScriptElement | null;
          if (innerScript) {
            innerScript.addEventListener('load', () => {
              if ((testFrame as { isConnected?: boolean }).isConnected === false) return;
              onCreativeState?.(true);
            });
            innerScript.addEventListener('error', () => {
              if ((testFrame as { isConnected?: boolean }).isConnected === false) return;
              onCreativeState?.(false);
            });
          } else if (hasVisibleFrameCreative(frameDoc)) {
            onCreativeState?.(true);
          }
        } catch {
          // Keep visible container unless explicit script error fires
        }

        return Promise.resolve(true);
      }
      // If mock DOM created an iframe stub without contentDocument, clean up before fallback
      targetHost.replaceChildren();
    }
  } catch {
    // Fallback below if iframe creation isn't supported in current environment
  }

  // Path B: Serialized fallback (used in environments without HTMLIFrameElement.contentDocument)
  if (isAdsterraScriptPresent(zone.scriptUrl)) {
    return inFlightZoneScripts.get(zone.scriptUrl) || Promise.resolve(true);
  }
  const existingInFlight = inFlightZoneScripts.get(zone.scriptUrl);
  if (existingInFlight) {
    return existingInFlight;
  }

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
          script.onerror = () => {
            onCreativeState?.(false);
            finish(false);
          };

          targetHost.appendChild(script);
        } catch {
          finish(false);
        }
      })
  );

  inFlightZoneScripts.set(zone.scriptUrl, serializedBannerPromise);
  return serializedBannerPromise;
}

export type AdsterraGlobalFormat = 'popunder' | 'social_bar';

/**
 * Loads a global Adsterra format script (Popunder or Social Bar) strictly once
 * across React StrictMode double-mounts, re-renders, SPA navigation, and HMR.
 * Preserves the exact supplied URL and data-cfasync="false" attribute.
 * Respects existing consent and route-eligibility decisions without altering them.
 */
export function ensureAdsterraGlobalFormatLoaded(
  scriptUrl: string,
  format: AdsterraGlobalFormat,
  decision: AdEligibilityDecision,
  enabled: boolean
): boolean {
  if (
    typeof window === 'undefined' ||
    typeof document === 'undefined' ||
    !document.head ||
    !enabled ||
    !decision.eligible ||
    !decision.contentEligible ||
    !decision.consentEligible ||
    !isValidAdsterraScriptUrl(scriptUrl)
  ) {
    return false;
  }

  if (loadedGlobalScripts.has(scriptUrl)) {
    return false;
  }
  if (window.__creatorxAdsterraGlobalLoaded?.[scriptUrl]) {
    loadedGlobalScripts.add(scriptUrl);
    return false;
  }
  if (isAdsterraScriptPresent(scriptUrl)) {
    loadedGlobalScripts.add(scriptUrl);
    window.__creatorxAdsterraGlobalLoaded = window.__creatorxAdsterraGlobalLoaded || {};
    window.__creatorxAdsterraGlobalLoaded[scriptUrl] = true;
    return false;
  }

  try {
    const script = document.createElement('script');
    script.setAttribute('data-cfasync', 'false');
    script.setAttribute(ADSTERRA_SCRIPT_ATTR, 'true');
    script.setAttribute('data-adsterra-format', format);
    script.async = true;
    script.src = scriptUrl;

    document.head.appendChild(script);

    loadedGlobalScripts.add(scriptUrl);
    window.__creatorxAdsterraGlobalLoaded = window.__creatorxAdsterraGlobalLoaded || {};
    window.__creatorxAdsterraGlobalLoaded[scriptUrl] = true;
    return true;
  } catch {
    return false;
  }
}

export function ensureAdsterraGlobalFormats(
  decision: AdEligibilityDecision,
  enabled: boolean
): { popunder: boolean; socialBar: boolean } {
  return {
    popunder: ensureAdsterraGlobalFormatLoaded(
      REAL_ADSTERRA_POPUNDER_SCRIPT_URL,
      'popunder',
      decision,
      enabled
    ),
    socialBar: ensureAdsterraGlobalFormatLoaded(
      REAL_ADSTERRA_SOCIAL_BAR_SCRIPT_URL,
      'social_bar',
      decision,
      enabled
    )
  };
}

