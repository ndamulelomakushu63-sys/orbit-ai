export async function captureVideoThumbnail(videoUrl: string): Promise<string | undefined> {
  if (!videoUrl || typeof document === 'undefined') return undefined;
  if (videoUrl.startsWith('data:image/')) return videoUrl;

  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.crossOrigin = 'anonymous';
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';

    let settled = false;
    const cleanup = () => {
      video.removeAttribute('src');
      video.load();
    };
    const finish = (result: string | undefined) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      cleanup();
      resolve(result);
    };

    const timeoutId = setTimeout(() => finish(undefined), 3500);

    video.onloadeddata = () => {
      try {
        const seekTarget = video.duration && isFinite(video.duration)
          ? Math.min(0.5, video.duration * 0.15)
          : 0;
        video.currentTime = seekTarget;
      } catch {
        drawFrame();
      }
    };

    const drawFrame = () => {
      try {
        const w = video.videoWidth || 360;
        const h = video.videoHeight || 640;
        const maxDim = 480;
        const scale = Math.min(1, maxDim / Math.max(w, h));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish(undefined);
          return;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
        finish(dataUrl);
      } catch {
        finish(undefined);
      }
    };

    video.onseeked = drawFrame;
    video.onerror = () => finish(undefined);
    video.src = videoUrl;
  });
}
