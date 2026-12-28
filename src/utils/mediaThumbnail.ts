// Limits concurrent video decoder instances so Android Chrome / Opera do not starve hardware decoders
const MAX_CONCURRENT_CAPTURES = 2;
let activeCaptures = 0;
const captureQueue: Array<() => void> = [];
const resolvedThumbnailCache = new Map<string, string | null>();

function shouldUseAnonymousCors(url: string): boolean {
  if (!url) return false;
  if (
    url.startsWith('blob:') ||
    url.startsWith('data:') ||
    url.startsWith('content:') ||
    url.startsWith('file:') ||
    url.startsWith('/')
  ) {
    return false;
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    try {
      const parsed = new URL(url, window.location.href);
      return parsed.origin !== window.location.origin;
    } catch {
      return false;
    }
  }
  return true;
}

function isCanvasMostlyBlack(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): boolean {
  try {
    const sampleW = Math.min(24, width);
    const sampleH = Math.min(24, height);
    const img = ctx.getImageData(0, 0, sampleW, sampleH).data;
    if (!img || img.length === 0) return false;
    let brightPixels = 0;
    const total = img.length / 4;
    for (let i = 0; i < img.length; i += 4) {
      const lum = img[i] * 0.299 + img[i + 1] * 0.587 + img[i + 2] * 0.114;
      if (lum > 14) brightPixels++;
    }
    return brightPixels / total < 0.04;
  } catch {
    return false;
  }
}

export async function captureVideoThumbnail(videoUrl: string): Promise<string | undefined> {
  if (!videoUrl || typeof document === 'undefined') return undefined;
  if (videoUrl.startsWith('data:image/')) return videoUrl;

  const cached = resolvedThumbnailCache.get(videoUrl);
  if (cached !== undefined) {
    return cached || undefined;
  }

  return new Promise((resolve) => {
    const video = document.createElement('video');
    if (shouldUseAnonymousCors(videoUrl)) {
      video.crossOrigin = 'anonymous';
    }
    video.muted = true;
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', '');
    video.preload = 'auto';

    let settled = false;
    let triedFallbackSeek = false;
    let didSeek = false;

    const cleanup = () => {
      video.onloadedmetadata = null;
      video.onloadeddata = null;
      video.onseeked = null;
      video.onerror = null;
      try {
        video.pause();
        video.removeAttribute('src');
        video.load();
      } catch {
        // Ignore teardown issues
      }
    };

    const finish = (result: string | undefined) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      cleanup();
      if (resolvedThumbnailCache.size > 150) {
        const firstKey = resolvedThumbnailCache.keys().next().value;
        if (firstKey) resolvedThumbnailCache.delete(firstKey);
      }
      resolvedThumbnailCache.set(videoUrl, result || null);
      resolve(result);
    };

    const timeoutId = setTimeout(() => {
      // Last-chance attempt if video has already decoded a frame before timing out
      if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
        drawFrame(true);
      } else {
        finish(undefined);
      }
    }, 6000);

    const drawFrame = (allowBlack = false) => {
      if (settled) return;
      try {
        const w = video.videoWidth;
        const h = video.videoHeight;
        if (!w || !h) {
          if (allowBlack) finish(undefined);
          return;
        }
        const maxDim = 480;
        const scale = Math.min(1, maxDim / Math.max(w, h));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          finish(undefined);
          return;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

        // If the first frame is a black fade-in, sample one slightly later timestamp
        if (
          !allowBlack &&
          !triedFallbackSeek &&
          video.duration &&
          isFinite(video.duration) &&
          video.duration > 1.2 &&
          isCanvasMostlyBlack(ctx, canvas.width, canvas.height)
        ) {
          triedFallbackSeek = true;
          try {
            video.currentTime = Math.min(video.duration * 0.35, 1.5);
            return;
          } catch {
            // Keep drawn frame
          }
        }

        const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
        finish(dataUrl);
      } catch {
        finish(undefined);
      }
    };

    const triggerInitialSeek = () => {
      if (settled || didSeek) return;
      didSeek = true;
      try {
        const dur = video.duration && isFinite(video.duration) ? video.duration : 0;
        const seekTarget = dur > 0.4 ? Math.min(0.35, dur * 0.15) : 0;
        if (seekTarget > 0) {
          video.currentTime = seekTarget;
        } else {
          drawFrame(false);
        }
      } catch {
        drawFrame(true);
      }
    };

    video.onloadedmetadata = () => {
      if (video.readyState >= 2) {
        triggerInitialSeek();
      }
    };
    video.onloadeddata = triggerInitialSeek;
    video.onseeked = () => drawFrame(triedFallbackSeek);
    video.onerror = () => finish(undefined);
    video.src = videoUrl;
    try {
      video.load();
    } catch {
      // Some browsers auto-load on src assignment
    }
  });
}

export function captureVideoThumbnailQueued(videoUrl: string): Promise<string | undefined> {
  if (!videoUrl || typeof document === 'undefined') return Promise.resolve(undefined);
  if (videoUrl.startsWith('data:image/')) return Promise.resolve(videoUrl);
  const cached = resolvedThumbnailCache.get(videoUrl);
  if (cached !== undefined) return Promise.resolve(cached || undefined);

  return new Promise((resolve) => {
    const run = () => {
      activeCaptures += 1;
      captureVideoThumbnail(videoUrl)
        .then(resolve)
        .catch(() => resolve(undefined))
        .finally(() => {
          activeCaptures = Math.max(0, activeCaptures - 1);
          const next = captureQueue.shift();
          if (next) next();
        });
    };

    if (activeCaptures < MAX_CONCURRENT_CAPTURES) {
      run();
    } else {
      captureQueue.push(run);
    }
  });
}
