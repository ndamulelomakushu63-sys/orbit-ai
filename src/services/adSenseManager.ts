/**
 * Browser-safe Google AdSense Script & Consent Mode v2 Controller.
 *
 * Guarantees:
 * - Never injects adsbygoogle.js unconditionally on startup.
 * - Single-flight script injection prevents duplicate <script> tags during SPA navigation.
 * - Pauses ad requests immediately when navigating onto any ineligible route.
 * - Defaults Consent Mode v2 to "denied" until explicit user consent is recorded.
 * - Fails closed if a Google-certified CMP is required (EEA/UK/Switzerland) and absent.
 * - Never breaks the app if AdSense fails to load or is blocked by an ad blocker.
 */

import { ADSENSE_CLIENT_ID } from '../data/seoConfig';
import {
  AdConsentDecision,
  AdConsentState,
  AdEligibilityDecision,
  AdEligibilityInput,
  evaluateAdEligibility
} from './adEligibility';

export const CONSENT_STORAGE_KEY = 'creatorx_cookie_consent';
export const PERSONALIZATION_STORAGE_KEY = 'creatorx_ad_personalization';
export const CONSENT_UPDATED_EVENT = 'creatorx:consent-updated';
export const OPEN_COOKIE_SETTINGS_EVENT = 'creatorx:open-cookie-settings';

const ADSENSE_SCRIPT_ATTR = 'data-creatorx-adsense';

const CMP_TIMEZONE_PREFIXES = ['Europe/'];
const CMP_EXTRA_TIMEZONES = new Set<string>([
  'Atlantic/Reykjavik',
  'Atlantic/Canary',
  'Atlantic/Azores',
  'Atlantic/Madeira',
  'Atlantic/Faroe',
  'Arctic/Longyearbyen'
]);

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    adsbygoogle?: unknown[] & {
      pauseAdRequests?: number;
      requestNonPersonalizedAds?: number;
    };
    __tcfapi?: (
      command: string,
      version: number,
      callback: (tcData: { eventStatus?: string; gdprApplies?: boolean; tcString?: string } | null, success: boolean) => void
    ) => void;
  }
}

let scriptLoadPromise: Promise<boolean> | null = null;
let scriptLoadFailed = false;
let lastDecision: AdEligibilityDecision | null = null;
let memoryConsentDecision: AdConsentDecision = 'unset';
let memoryPersonalizationDecision: boolean | null = null;

function ensureGtagStub(): void {
  if (typeof window === 'undefined') return;
  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag !== 'function') {
    window.gtag = function (...args: unknown[]) {
      window.dataLayer?.push(args);
    };
  }
}

/**
 * Conservative regional heuristic for Google-certified CMP requirement (EEA / UK / Switzerland).
 * If timezone cannot be read, fail closed by returning true.
 */
export function isCmpRequiredRegion(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!tz) return true;
    if (CMP_EXTRA_TIMEZONES.has(tz)) return true;
    return CMP_TIMEZONE_PREFIXES.some((prefix) => tz.startsWith(prefix));
  } catch {
    return true;
  }
}

/**
 * Checks whether a real Google-certified CMP (TCF v2.2) is present and has recorded consent.
 * Creator X's custom CookieConsentBanner NEVER sets this to true.
 */
export function detectCertifiedCmpConsent(): boolean {
  if (typeof window === 'undefined' || typeof window.__tcfapi !== 'function') {
    return false;
  }
  let hasConsent = false;
  try {
    window.__tcfapi('getTCData', 2, (tcData, success) => {
      if (
        success &&
        tcData &&
        (tcData.eventStatus === 'tcloaded' || tcData.eventStatus === 'useractioncomplete') &&
        Boolean(tcData.tcString)
      ) {
        hasConsent = true;
      }
    });
  } catch {
    return false;
  }
  return hasConsent;
}

function readCookieValue(name: string): string | null {
  if (typeof document === 'undefined' || typeof document.cookie !== 'string') return null;
  try {
    const pairs = document.cookie.split(';');
    for (const part of pairs) {
      const idx = part.indexOf('=');
      if (idx === -1) continue;
      const key = part.slice(0, idx).trim();
      if (key !== name) continue;
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  } catch {
    // Ignore cookie parse failure
  }
  return null;
}

function writeCookieValue(name: string, value: string): void {
  if (typeof document === 'undefined' || typeof document.cookie !== 'string') return;
  try {
    const secureFlag =
      typeof window !== 'undefined' && window.location?.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${name}=${encodeURIComponent(
      value
    )}; path=/; max-age=15552000; SameSite=Lax${secureFlag}`;
  } catch {
    // Ignore cookie write failure in restricted contexts
  }
}

function readConsentFromCookie(): AdConsentDecision | null {
  const raw = readCookieValue(CONSENT_STORAGE_KEY);
  if (raw === 'granted' || raw === 'all') return 'granted';
  if (raw === 'essential' || raw === 'denied') return 'essential';
  return null;
}

function readPersonalizationFromCookie(): boolean | null {
  const raw = readCookieValue(PERSONALIZATION_STORAGE_KEY);
  if (raw === 'granted' || raw === 'true') return true;
  if (raw === 'denied' || raw === 'false') return false;
  return null;
}

export function readStoredConsentDecision(): AdConsentDecision {
  if (typeof window === 'undefined') return 'unset';
  try {
    const raw = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (raw === 'granted' || raw === 'all') return 'granted';
    if (raw === 'essential' || raw === 'denied') return 'essential';
    const cookieDecision = readConsentFromCookie();
    return cookieDecision || 'unset';
  } catch {
    return readConsentFromCookie() || memoryConsentDecision;
  }
}

export function readStoredPersonalizationDecision(): boolean | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PERSONALIZATION_STORAGE_KEY);
    if (raw === 'granted' || raw === 'true') return true;
    if (raw === 'denied' || raw === 'false') return false;
    const cookieVal = readPersonalizationFromCookie();
    return cookieVal !== null ? cookieVal : memoryPersonalizationDecision;
  } catch {
    const cookieVal = readPersonalizationFromCookie();
    return cookieVal !== null ? cookieVal : memoryPersonalizationDecision;
  }
}

export function getCurrentConsentState(personalizedAdsPref?: boolean): AdConsentState {
  const decision = readStoredConsentDecision();
  const storedPersonalization = readStoredPersonalizationDecision();
  const cmpRequiredRegion = isCmpRequiredRegion();
  const hasCertifiedCmpConsent = cmpRequiredRegion ? detectCertifiedCmpConsent() : false;

  const resolvedPersonalization =
    decision === 'granted' &&
    (!cmpRequiredRegion || hasCertifiedCmpConsent) &&
    (storedPersonalization !== null ? storedPersonalization : Boolean(personalizedAdsPref));

  return {
    decision,
    personalizedAds: resolvedPersonalization,
    cmpRequiredRegion,
    hasCertifiedCmpConsent
  };
}

export function updateGoogleConsentMode(consent: AdConsentState): void {
  if (typeof window === 'undefined') return;
  try {
    ensureGtagStub();
    const adAllowed =
      consent.decision === 'granted' && (!consent.cmpRequiredRegion || consent.hasCertifiedCmpConsent);
    const adPersonalizationAllowed = adAllowed && consent.personalizedAds;

    window.gtag?.('consent', 'update', {
      ad_storage: adAllowed ? 'granted' : 'denied',
      ad_user_data: adPersonalizationAllowed ? 'granted' : 'denied',
      ad_personalization: adPersonalizationAllowed ? 'granted' : 'denied',
      analytics_storage: 'denied'
    });
  } catch {
    // Fail safely without disrupting UI
  }
}

export function saveConsentDecision(decision: Exclude<AdConsentDecision, 'unset'>, personalizedAds: boolean): void {
  if (typeof window === 'undefined') return;
  const cmpRequiredRegion = isCmpRequiredRegion();
  const hasCertifiedCmpConsent = cmpRequiredRegion ? detectCertifiedCmpConsent() : false;
  const effectivePersonalized =
    decision === 'granted' && personalizedAds && (!cmpRequiredRegion || hasCertifiedCmpConsent);

  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, decision);
    window.localStorage.setItem(PERSONALIZATION_STORAGE_KEY, effectivePersonalized ? 'granted' : 'denied');
  } catch {
    // Storage may be blocked in strict private browsing modes; retain session decision in memory
  }
  memoryConsentDecision = decision;
  memoryPersonalizationDecision = effectivePersonalized;
  writeCookieValue(PERSONALIZATION_STORAGE_KEY, effectivePersonalized ? 'granted' : 'denied');
  writeCookieValue(CONSENT_STORAGE_KEY, decision);

  const state: AdConsentState = {
    decision,
    personalizedAds: effectivePersonalized,
    cmpRequiredRegion,
    hasCertifiedCmpConsent
  };
  updateGoogleConsentMode(state);
  try {
    window.dispatchEvent(new CustomEvent(CONSENT_UPDATED_EVENT, { detail: state }));
  } catch {
    // Ignore event dispatch failure
  }
}

export function openCookieSettings(): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(OPEN_COOKIE_SETTINGS_EVENT));
  } catch {
    // Ignore event dispatch failure
  }
}

export function isAdSenseScriptPresent(): boolean {
  if (typeof document === 'undefined') return false;
  return Boolean(
    document.querySelector(
      `script[${ADSENSE_SCRIPT_ATTR}="true"], script[src*="pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]`
    )
  );
}

export function loadAdSenseScriptOnce(clientId: string = ADSENSE_CLIENT_ID): Promise<boolean> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(false);
  }
  if (scriptLoadFailed) {
    return Promise.resolve(false);
  }
  if (isAdSenseScriptPresent()) {
    return Promise.resolve(true);
  }
  if (scriptLoadPromise) {
    return scriptLoadPromise;
  }

  scriptLoadPromise = new Promise<boolean>((resolve) => {
    try {
      const script = document.createElement('script');
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(
        clientId
      )}`;
      script.setAttribute(ADSENSE_SCRIPT_ATTR, 'true');

      script.onload = () => {
        resolve(true);
      };
      script.onerror = () => {
        scriptLoadFailed = true;
        scriptLoadPromise = null;
        try {
          window.adsbygoogle = window.adsbygoogle || [];
          window.adsbygoogle.pauseAdRequests = 1;
        } catch {}
        resolve(false);
      };

      document.head.appendChild(script);
    } catch {
      scriptLoadFailed = true;
      scriptLoadPromise = null;
      resolve(false);
    }
  });

  return scriptLoadPromise;
}

export function getLastAdEligibilityDecision(): AdEligibilityDecision | null {
  return lastDecision;
}

export function applyAdSenseRoutePolicy(
  input: AdEligibilityInput,
  options?: { clientId?: string }
): AdEligibilityDecision {
  const decision = evaluateAdEligibility(input);
  lastDecision = decision;

  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return decision;
  }

  try {
    document.documentElement.dataset.adsenseEligible = decision.eligible ? 'true' : 'false';
    document.documentElement.dataset.adsenseReason = decision.reason;

    if (input.consentState) {
      updateGoogleConsentMode(input.consentState);
    }

    // Always configure pauseAdRequests safely so navigating from an eligible page
    // to an ineligible page immediately halts new ad requests without reloading.
    window.adsbygoogle = window.adsbygoogle || [];
    window.adsbygoogle.requestNonPersonalizedAds = decision.allowPersonalizedAds ? 0 : 1;
    window.adsbygoogle.pauseAdRequests = decision.allowAdScriptLoad ? 0 : 1;

    if (decision.allowAdScriptLoad && !scriptLoadFailed) {
      void loadAdSenseScriptOnce(options?.clientId || ADSENSE_CLIENT_ID);
    }
  } catch {
    // Fail closed silently
    return {
      eligible: false,
      contentEligible: false,
      consentEligible: false,
      allowAdScriptLoad: false,
      allowPersonalizedAds: false,
      routeCategory: 'error',
      reason: 'blocked_runtime_error'
    };
  }

  return decision;
}
