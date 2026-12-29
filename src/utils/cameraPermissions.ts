export type CameraPermissionStatus =
  | 'checking'
  | 'granted'
  | 'prompt'
  | 'denied'
  | 'unavailable'
  | 'iframe_blocked'
  | 'insecure_context';

export interface CameraEnvironmentInfo {
  isSecureContext: boolean;
  hasMediaDevices: boolean;
  isEmbedded: boolean;
  isPermissionsPolicyBlocked: boolean;
  isAndroidChrome: boolean;
  currentOrigin: string;
}

export interface CameraStreamResult {
  stream: MediaStream | null;
  status: CameraPermissionStatus;
  errorTitle?: string;
  errorMessage?: string;
  activeDeviceId?: string;
  activeFacingMode?: 'user' | 'environment';
}

export interface MicStreamResult {
  stream: MediaStream | null;
  status: 'granted' | 'denied' | 'unavailable';
  warning?: string;
}

export function detectCameraEnvironment(): CameraEnvironmentInfo {
  const hasWindow = typeof window !== 'undefined';
  const hasDoc = typeof document !== 'undefined';
  const hasNav = typeof navigator !== 'undefined';

  const isSecureContext = hasWindow ? Boolean(window.isSecureContext) : true;
  const hasMediaDevices = Boolean(
    hasNav && navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function'
  );

  let isEmbedded = false;
  if (hasWindow) {
    try {
      isEmbedded = window.self !== window.top;
    } catch {
      isEmbedded = true;
    }
  }

  let isPermissionsPolicyBlocked = false;
  if (hasDoc) {
    try {
      const policy = (document as any).permissionsPolicy || (document as any).featurePolicy;
      if (policy && typeof policy.allowsFeature === 'function') {
        if (policy.allowsFeature('camera') === false) {
          isPermissionsPolicyBlocked = true;
        }
      }
    } catch {
      // Ignore partial PermissionsPolicy implementations
    }
  }

  const ua = hasNav ? navigator.userAgent || '' : '';
  const isAndroidChrome = /android/i.test(ua) && /chrome|crios/i.test(ua);

  return {
    isSecureContext,
    hasMediaDevices,
    isEmbedded,
    isPermissionsPolicyBlocked,
    isAndroidChrome,
    currentOrigin: hasWindow ? window.location.origin : ''
  };
}

export async function queryBrowserPermission(
  name: 'camera' | 'microphone'
): Promise<{ state: 'granted' | 'prompt' | 'denied' | 'unsupported'; statusObj?: PermissionStatus }> {
  if (typeof navigator === 'undefined' || !navigator.permissions || !navigator.permissions.query) {
    return { state: 'unsupported' };
  }
  try {
    const statusObj = await navigator.permissions.query({ name: name as PermissionName });
    if (statusObj.state === 'granted' || statusObj.state === 'prompt' || statusObj.state === 'denied') {
      return { state: statusObj.state, statusObj };
    }
    return { state: 'unsupported', statusObj };
  } catch {
    return { state: 'unsupported' };
  }
}

export function stopMediaStreamTracks(stream: MediaStream | null | undefined): null {
  if (!stream) return null;
  try {
    stream.getTracks().forEach((track) => {
      try {
        track.stop();
      } catch {
        // Ignore already stopped tracks
      }
    });
  } catch {
    // Ignore cleanup errors
  }
  return null;
}

export function delayMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function classifyCameraError(err: any, env: CameraEnvironmentInfo): {
  status: CameraPermissionStatus;
  errorTitle: string;
  errorMessage: string;
} {
  const errName = String(err?.name || '');
  const errMsg = String(err?.message || '').toLowerCase();

  if (!env.isSecureContext) {
    return {
      status: 'insecure_context',
      errorTitle: 'HTTPS Connection Required',
      errorMessage:
        'Browsers on Android and desktop require a secure HTTPS connection to open the camera. Open Creator X over HTTPS or upload media from your device gallery.'
    };
  }

  if (
    env.isPermissionsPolicyBlocked ||
    (env.isEmbedded &&
      (errMsg.includes('permissions policy') ||
        errMsg.includes('feature policy') ||
        errMsg.includes('disallowed') ||
        errMsg.includes('not allowed in this document')))
  ) {
    return {
      status: 'iframe_blocked',
      errorTitle: 'Camera Restricted in Preview Frame',
      errorMessage:
        'This embedded preview frame restricts camera access. Open Creator X directly in a full browser tab over HTTPS to use the camera, or choose media from your device gallery.'
    };
  }

  if (
    errName === 'NotAllowedError' ||
    errName === 'PermissionDeniedError' ||
    errName === 'SecurityError'
  ) {
    if (env.isEmbedded) {
      return {
        status: 'denied',
        errorTitle: 'Camera Access Blocked or Restricted',
        errorMessage:
          'Camera permission was declined or blocked by the embedded preview frame. Allow camera access in your browser site settings (and Android OS App Permissions for Chrome), or open Creator X in a full browser tab.'
      };
    }

    return {
      status: 'denied',
      errorTitle: 'Camera Permission Needed',
      errorMessage: env.isAndroidChrome
        ? 'Camera access is blocked. Tap the lock/settings icon in Chrome’s address bar -> Permissions -> Camera -> Allow, verify Android Settings -> Apps -> Chrome -> Permissions -> Camera, then tap Retry Camera.'
        : 'Camera access was denied in your browser. Allow Camera permission in site settings and tap Retry Camera, or upload from your Device Gallery.'
    };
  }

  if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
    return {
      status: 'unavailable',
      errorTitle: 'No Camera Detected',
      errorMessage:
        'No working camera was found on this device. You can still upload videos or photos from your Device Gallery.'
    };
  }

  if (errName === 'NotReadableError' || errName === 'TrackStartError' || errName === 'AbortError') {
    return {
      status: 'unavailable',
      errorTitle: 'Camera Busy or Unavailable',
      errorMessage:
        'Your camera could not be started because another app is using it or the hardware failed to respond. Close other apps using the camera and tap Retry Camera.'
    };
  }

  return {
    status: 'unavailable',
    errorTitle: 'Unable to Open Camera',
    errorMessage:
      err?.message ||
      'Camera initialization failed on this browser. Tap Retry Camera or upload media directly from your device.'
  };
}

export type CameraDeviceTier = 'low' | 'mid' | 'high';

export interface AdaptiveCameraProfile {
  tier: CameraDeviceTier;
  idealWidth: number;
  idealHeight: number;
  maxWidth: number;
  maxHeight: number;
  idealFrameRate: number;
  maxFrameRate: number;
  videoBitsPerSecond: number;
  audioBitsPerSecond: number;
  recorderTimesliceMs: number;
}

/**
 * Selects an adaptive camera capture & encoding profile tuned for device memory,
 * CPU core count, and mobile browsers so low-end Android phones open the camera
 * quickly and avoid frame drops, overheating, or memory pressure.
 */
export function getAdaptiveCameraProfile(hints?: {
  deviceMemory?: number;
  hardwareConcurrency?: number;
  userAgent?: string;
}): AdaptiveCameraProfile {
  const hasNav = typeof navigator !== 'undefined';
  const nav = hasNav ? (navigator as unknown as { deviceMemory?: number; hardwareConcurrency?: number; userAgent?: string }) : {};
  const deviceMemory = hints?.deviceMemory ?? nav.deviceMemory;
  const hardwareConcurrency = hints?.hardwareConcurrency ?? nav.hardwareConcurrency;
  const ua = hints?.userAgent ?? (nav.userAgent || '');
  const isMobile = /android|iphone|ipad|ipod|mobile/i.test(ua);

  // Conservative low-end tier: <= 2GB RAM, <= 4 cores on mobile, or very old Android WebView
  const isLowEnd =
    (typeof deviceMemory === 'number' && deviceMemory <= 2) ||
    (isMobile && typeof hardwareConcurrency === 'number' && hardwareConcurrency <= 4) ||
    /android\s+[4-8]\./i.test(ua);

  if (isLowEnd) {
    return {
      tier: 'low',
      idealWidth: 640,
      idealHeight: 480,
      maxWidth: 854,
      maxHeight: 480,
      idealFrameRate: 24,
      maxFrameRate: 24,
      videoBitsPerSecond: 900_000,
      audioBitsPerSecond: 96_000,
      recorderTimesliceMs: 1000
    };
  }

  // Mid tier: <= 4GB RAM or standard mobile devices
  const isMidTier =
    (typeof deviceMemory === 'number' && deviceMemory <= 4) ||
    isMobile ||
    (typeof hardwareConcurrency === 'number' && hardwareConcurrency <= 6);

  if (isMidTier) {
    return {
      tier: 'mid',
      idealWidth: 1280,
      idealHeight: 720,
      maxWidth: 1280,
      maxHeight: 720,
      idealFrameRate: 24,
      maxFrameRate: 30,
      videoBitsPerSecond: 1_800_000,
      audioBitsPerSecond: 128_000,
      recorderTimesliceMs: 1000
    };
  }

  // High tier: desktop or high-RAM modern phones
  return {
    tier: 'high',
    idealWidth: 1280,
    idealHeight: 720,
    maxWidth: 1920,
    maxHeight: 1080,
    idealFrameRate: 30,
    maxFrameRate: 30,
    videoBitsPerSecond: 2_500_000,
    audioBitsPerSecond: 128_000,
    recorderTimesliceMs: 1000
  };
}

/**
 * Builds MediaRecorder options with supported MIME type and adaptive bitrate caps.
 */
export function getAdaptiveRecorderOptions(
  hasAudio: boolean,
  profile: AdaptiveCameraProfile = getAdaptiveCameraProfile()
): { mimeType?: string; videoBitsPerSecond: number; audioBitsPerSecond?: number } {
  const mimeCandidates = hasAudio
    ? ['video/webm;codecs=vp8,opus', 'video/webm;codecs=vp9,opus', 'video/webm', 'video/mp4']
    : ['video/webm;codecs=vp8', 'video/webm', 'video/mp4'];

  let mimeType: string | undefined;
  if (typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function') {
    mimeType = mimeCandidates.find((type) => {
      try {
        return MediaRecorder.isTypeSupported(type);
      } catch {
        return false;
      }
    });
  }

  const options: { mimeType?: string; videoBitsPerSecond: number; audioBitsPerSecond?: number } = {
    videoBitsPerSecond: profile.videoBitsPerSecond
  };
  if (mimeType) {
    options.mimeType = mimeType;
  }
  if (hasAudio) {
    options.audioBitsPerSecond = profile.audioBitsPerSecond;
  }
  return options;
}

/**
 * Requests VIDEO-ONLY camera stream for live viewfinder preview & Photo capture.
 * Uses adaptive resolution/frame-rate settings for fast startup on low-end devices.
 * Microphone permission is intentionally NOT requested until video recording starts.
 */
export async function requestCameraVideoOnlyStream(options: {
  facingMode: 'user' | 'environment';
  preferExactFacing?: boolean;
  preferredDeviceId?: string;
}): Promise<CameraStreamResult> {
  const env = detectCameraEnvironment();

  if (!env.isSecureContext) {
    return {
      stream: null,
      ...classifyCameraError(null, env)
    };
  }

  if (!env.hasMediaDevices) {
    return {
      stream: null,
      status: 'unavailable',
      errorTitle: 'Camera API Unsupported',
      errorMessage:
        'This browser does not support in-app camera capture. Please use the Device Gallery upload option.'
    };
  }

  if (env.isPermissionsPolicyBlocked) {
    return {
      stream: null,
      ...classifyCameraError({ name: 'NotAllowedError', message: 'permissions policy' }, env)
    };
  }

  const { facingMode, preferExactFacing, preferredDeviceId } = options;
  const profile = getAdaptiveCameraProfile();
  const adaptiveVideoConstraints: MediaTrackConstraints = {
    width: { ideal: profile.idealWidth, max: profile.maxWidth },
    height: { ideal: profile.idealHeight, max: profile.maxHeight },
    frameRate: { ideal: profile.idealFrameRate, max: profile.maxFrameRate }
  };

  const attempts: MediaStreamConstraints[] = [];

  if (preferredDeviceId) {
    attempts.push({
      video: {
        deviceId: { exact: preferredDeviceId },
        ...adaptiveVideoConstraints
      },
      audio: false
    });
    attempts.push({
      video: { deviceId: { exact: preferredDeviceId } },
      audio: false
    });
  }

  if (preferExactFacing) {
    attempts.push({
      video: {
        facingMode: { exact: facingMode },
        ...adaptiveVideoConstraints
      },
      audio: false
    });
    attempts.push({
      video: { facingMode: { exact: facingMode } },
      audio: false
    });
  }

  attempts.push({
    video: {
      facingMode: { ideal: facingMode },
      ...adaptiveVideoConstraints
    },
    audio: false
  });

  attempts.push({
    video: { facingMode: { ideal: facingMode } },
    audio: false
  });

  attempts.push({
    video: true,
    audio: false
  });

  let lastError: any = null;

  for (const constraints of attempts) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      const track = stream.getVideoTracks()[0];
      const settings = track?.getSettings?.();
      const resolvedFacing =
        settings?.facingMode === 'environment'
          ? 'environment'
          : settings?.facingMode === 'user'
          ? 'user'
          : facingMode;

      return {
        stream,
        status: 'granted',
        activeDeviceId: settings?.deviceId,
        activeFacingMode: resolvedFacing
      };
    } catch (err: any) {
      lastError = err;
      const errName = String(err?.name || '');
      // Stop retrying constraint fallbacks immediately on genuine permission denial or missing hardware
      if (
        errName === 'NotAllowedError' ||
        errName === 'PermissionDeniedError' ||
        errName === 'SecurityError' ||
        errName === 'NotFoundError' ||
        errName === 'DevicesNotFoundError'
      ) {
        break;
      }
      // Continue trying simpler constraints on OverconstrainedError / NotReadableError
    }
  }

  return {
    stream: null,
    ...classifyCameraError(lastError, env)
  };
}

/**
 * Independently requests MICROPHONE audio stream only when starting video recording.
 */
export async function requestMicrophoneAudioOnlyStream(): Promise<MicStreamResult> {
  const env = detectCameraEnvironment();
  if (!env.isSecureContext || !env.hasMediaDevices) {
    return {
      stream: null,
      status: 'unavailable',
      warning: 'Microphone unavailable — recording video without audio.'
    };
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true
      }
    });
    return { stream, status: 'granted' };
  } catch (err: any) {
    const errName = String(err?.name || '');
    if (errName === 'OverconstrainedError') {
      try {
        const simpleStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        return { stream: simpleStream, status: 'granted' };
      } catch {
        // Fall through
      }
    }

    const isDenied =
      errName === 'NotAllowedError' ||
      errName === 'PermissionDeniedError' ||
      errName === 'SecurityError';

    return {
      stream: null,
      status: isDenied ? 'denied' : 'unavailable',
      warning: isDenied
        ? 'Microphone permission declined — recording video without mic audio.'
        : 'No microphone detected — recording video without mic audio.'
    };
  }
}

export type GalleryPermissionStatus =
  | 'prompt'
  | 'granted'
  | 'limited'
  | 'denied'
  | 'unavailable';

export interface GalleryPermissionResult {
  status: GalleryPermissionStatus;
  isLimited?: boolean;
  hasNativeLibraryBridge?: boolean;
  errorTitle?: string;
  errorMessage?: string;
  canOpenNativeSettings?: boolean;
}

function hasAndroidNativeMediaBridge(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as any;
  return Boolean(
    w.Capacitor?.Plugins?.Media ||
      w.Capacitor?.Plugins?.MediaLibrary ||
      w.AndroidBridge?.getDeviceMedia ||
      w.AndroidBridge?.getRecentMedia ||
      w.AndroidBridge?.getGalleryMedia
  );
}

/**
 * Checks the current Android / Capacitor media permission state without forcing an unwanted prompt.
 */
export async function queryDeviceMediaLibraryPermission(): Promise<GalleryPermissionResult> {
  const hasNative = hasAndroidNativeMediaBridge();
  if (typeof window === 'undefined') {
    return { status: 'granted', hasNativeLibraryBridge: hasNative };
  }

  const w = window as any;

  try {
    const capCamera = w.Capacitor?.Plugins?.Camera;
    if (capCamera && typeof capCamera.checkPermissions === 'function') {
      const current = await capCamera.checkPermissions();
      const photosState = String(current?.photos || '').toLowerCase();
      if (photosState === 'limited') {
        return { status: 'limited', isLimited: true, hasNativeLibraryBridge: hasNative };
      }
      if (photosState === 'granted') {
        return { status: 'granted', hasNativeLibraryBridge: hasNative };
      }
      if (photosState === 'denied') {
        return {
          status: 'denied',
          hasNativeLibraryBridge: hasNative,
          canOpenNativeSettings: Boolean(w.Capacitor?.Plugins?.App || w.AndroidBridge?.openAppSettings),
          errorTitle: 'Photos & Videos Permission Needed',
          errorMessage:
            'Allow Photos and Videos access in Android Settings -> Apps -> Creator X -> Permissions to load your gallery.'
        };
      }
      return { status: 'prompt', hasNativeLibraryBridge: hasNative };
    }

    if (w.AndroidBridge && typeof w.AndroidBridge.getMediaPermissionStatus === 'function') {
      const state = String(await Promise.resolve(w.AndroidBridge.getMediaPermissionStatus())).toLowerCase();
      if (state === 'limited') {
        return { status: 'limited', isLimited: true, hasNativeLibraryBridge: hasNative };
      }
      if (state === 'granted') {
        return { status: 'granted', hasNativeLibraryBridge: hasNative };
      }
      if (state === 'denied') {
        return {
          status: 'denied',
          hasNativeLibraryBridge: hasNative,
          canOpenNativeSettings: typeof w.AndroidBridge.openAppSettings === 'function',
          errorTitle: 'Storage / Media Access Blocked',
          errorMessage:
            'Grant Photos & Videos permission in Android App Settings, then tap Retry.'
        };
      }
      return { status: 'prompt', hasNativeLibraryBridge: hasNative };
    }
  } catch {
    // Fall back safely
  }

  return { status: 'prompt', hasNativeLibraryBridge: hasNative };
}

/**
 * Requests Android / native container media library permissions (supporting Full & Limited access).
 * Standard web browsers & Android Chrome use the OS File/Directory Picker safely.
 */
export async function requestDeviceMediaLibraryPermission(): Promise<GalleryPermissionResult> {
  const hasNative = hasAndroidNativeMediaBridge();
  if (typeof window === 'undefined') {
    return { status: 'granted', hasNativeLibraryBridge: hasNative };
  }

  const w = window as any;

  try {
    const capCamera = w.Capacitor?.Plugins?.Camera;
    if (capCamera && typeof capCamera.checkPermissions === 'function') {
      const current = await capCamera.checkPermissions();
      const photosState = String(current?.photos || '').toLowerCase();
      if (photosState === 'limited') {
        return { status: 'limited', isLimited: true, hasNativeLibraryBridge: hasNative };
      }
      if (photosState === 'granted') {
        return { status: 'granted', hasNativeLibraryBridge: hasNative };
      }
      if (typeof capCamera.requestPermissions === 'function') {
        const requested = await capCamera.requestPermissions({ permissions: ['photos'] });
        const nextState = String(requested?.photos || '').toLowerCase();
        if (nextState === 'limited') {
          return { status: 'limited', isLimited: true, hasNativeLibraryBridge: hasNative };
        }
        if (nextState === 'granted') {
          return { status: 'granted', hasNativeLibraryBridge: hasNative };
        }
        return {
          status: 'denied',
          hasNativeLibraryBridge: hasNative,
          canOpenNativeSettings: Boolean(w.Capacitor?.Plugins?.App || w.AndroidBridge?.openAppSettings),
          errorTitle: 'Photos & Videos Permission Needed',
          errorMessage:
            'Allow Photos and Videos access in Android Settings -> Apps -> Creator X -> Permissions to choose media from your gallery.'
        };
      }
    }

    if (w.AndroidBridge && typeof w.AndroidBridge.requestMediaPermission === 'function') {
      const result = await Promise.resolve(w.AndroidBridge.requestMediaPermission());
      const str = String(result).toLowerCase();
      if (str === 'limited') {
        return { status: 'limited', isLimited: true, hasNativeLibraryBridge: hasNative };
      }
      if (result === true || str === 'granted') {
        return { status: 'granted', hasNativeLibraryBridge: hasNative };
      }
      return {
        status: 'denied',
        hasNativeLibraryBridge: hasNative,
        canOpenNativeSettings: typeof w.AndroidBridge.openAppSettings === 'function',
        errorTitle: 'Storage / Media Access Blocked',
        errorMessage:
          'Grant Photos & Videos permission in Android App Settings, then tap Retry.'
      };
    }
  } catch {
    return {
      status: 'denied',
      hasNativeLibraryBridge: hasNative,
      canOpenNativeSettings: Boolean(w.AndroidBridge?.openAppSettings || w.Capacitor?.Plugins?.App),
      errorTitle: 'Media Library Access Blocked',
      errorMessage:
        'Creator X could not access your device media library. Enable Photos & Videos permission in Settings and retry.'
    };
  }

  return { status: 'granted', hasNativeLibraryBridge: hasNative };
}

export function openDeviceMediaSettingsGuidance(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as any;
  try {
    if (w.AndroidBridge && typeof w.AndroidBridge.openAppSettings === 'function') {
      w.AndroidBridge.openAppSettings();
      return true;
    }
    if (w.Capacitor?.Plugins?.NativeSettings && typeof w.Capacitor.Plugins.NativeSettings.openAndroid === 'function') {
      w.Capacitor.Plugins.NativeSettings.openAndroid({ option: 'application_details' });
      return true;
    }
  } catch {
    // Ignore native bridge exceptions and fall back to UI guidance
  }
  return false;
}

