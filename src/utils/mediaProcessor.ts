export type StudioFilterPreset =
  | 'natural'
  | 'portrait'
  | 'cinematic'
  | 'warm'
  | 'cool'
  | 'bw'
  | 'vintage';

export type StudioAspectRatio = '9:16' | '1:1' | '16:9';
export type StudioOverlayFont = 'sans' | 'serif' | 'mono' | 'display';

export interface StudioTextOverlay {
  id: string;
  text: string;
  color: string;
  size: number; // 18 - 44
  fontFamily?: StudioOverlayFont;
  x: number; // 5 - 95 (%)
  y: number; // 8 - 92 (%)
  startTime?: number; // seconds (optional)
  endTime?: number; // seconds (optional; 0/undefined = full duration)
}

export type StudioStickerKind =
  | 'cx_live'
  | 'star_search'
  | 'epic_fail'
  | 'original_audio'
  | 'spotlight'
  | 'flame_drop'
  | 'sound_on'
  | 'replay';

export interface StudioStickerPreset {
  id: StudioStickerKind;
  label: string;
  bgColor: string;
  textColor: string;
  accentColor: string;
}

export const STUDIO_STICKER_PRESETS: StudioStickerPreset[] = [
  { id: 'cx_live', label: 'CREATOR X', bgColor: '#000000', textColor: '#FFFFFF', accentColor: '#DC2626' },
  { id: 'star_search', label: 'STAR SEARCH', bgColor: '#2563EB', textColor: '#FFFFFF', accentColor: '#FACC15' },
  { id: 'epic_fail', label: 'EPIC FAIL', bgColor: '#DC2626', textColor: '#FFFFFF', accentColor: '#FFFFFF' },
  { id: 'original_audio', label: '100% ORIGINAL', bgColor: '#FFFFFF', textColor: '#000000', accentColor: '#2563EB' },
  { id: 'spotlight', label: 'SPOTLIGHT', bgColor: '#111827', textColor: '#FFFFFF', accentColor: '#38BDF8' },
  { id: 'flame_drop', label: 'NEW DROP', bgColor: '#DC2626', textColor: '#FFFFFF', accentColor: '#FDE047' },
  { id: 'sound_on', label: 'SOUND ON', bgColor: '#2563EB', textColor: '#FFFFFF', accentColor: '#FFFFFF' },
  { id: 'replay', label: 'WATCH AGAIN', bgColor: '#0F172A', textColor: '#FFFFFF', accentColor: '#EF4444' }
];

export interface StudioStickerOverlay {
  id: string;
  stickerId: StudioStickerKind;
  label: string;
  x: number; // 8 - 92 (%)
  y: number; // 8 - 92 (%)
  size: number; // 0.7 - 1.8 scale factor
  rotation: number; // -25 to 25 degrees
  startTime?: number;
  endTime?: number;
}

export interface MediaEditState {
  filterPreset: StudioFilterPreset;
  filterIntensity: number; // 0 - 100
  brightness: number; // 50 - 150
  contrast: number; // 50 - 150
  saturation: number; // 0 - 200
  aspectRatio: StudioAspectRatio;
  zoom: number; // 1 - 2.5
  panX: number; // -1 - 1
  panY: number; // -1 - 1
  rotation: 0 | 90 | 180 | 270;
  flipH: boolean;
  flipV: boolean;
  trimStart: number; // seconds
  trimEnd: number; // seconds (0 = full duration)
  originalVolume: number; // 0 - 100
  musicVolume: number; // 0 - 100
  musicTrimStart: number; // seconds
  voiceoverUrl?: string;
  voiceoverVolume: number; // 0 - 100
  textOverlays: StudioTextOverlay[];
  stickerOverlays: StudioStickerOverlay[];
}

export const DEFAULT_MEDIA_EDIT_STATE: MediaEditState = {
  filterPreset: 'natural',
  filterIntensity: 85,
  brightness: 100,
  contrast: 100,
  saturation: 100,
  aspectRatio: '9:16',
  zoom: 1,
  panX: 0,
  panY: 0,
  rotation: 0,
  flipH: false,
  flipV: false,
  trimStart: 0,
  trimEnd: 0,
  originalVolume: 100,
  musicVolume: 70,
  musicTrimStart: 0,
  voiceoverUrl: undefined,
  voiceoverVolume: 100,
  textOverlays: [],
  stickerOverlays: []
};

export const FILTER_PRESET_LABELS: { id: StudioFilterPreset; label: string }[] = [
  { id: 'natural', label: 'Natural' },
  { id: 'portrait', label: 'Portrait' },
  { id: 'cinematic', label: 'Cinematic' },
  { id: 'warm', label: 'Warm' },
  { id: 'cool', label: 'Cool' },
  { id: 'bw', label: 'B&W' },
  { id: 'vintage', label: 'Vintage' }
];

export const OVERLAY_FONT_CSS: Record<StudioOverlayFont, string> = {
  sans: '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  mono: '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
  display: '"Impact", "Arial Black", sans-serif'
};

export function isOverlayActiveAtTime(
  overlay: { startTime?: number; endTime?: number },
  currentTimeSec: number,
  isVideo: boolean
): boolean {
  if (!isVideo) return true;
  const start = overlay.startTime ?? 0;
  const end = overlay.endTime ?? 0;
  if (start > 0 && currentTimeSec < start) return false;
  if (end > 0 && currentTimeSec > end) return false;
  return true;
}

export function computeCanvasFilterString(edit: MediaEditState): string {
  const t = Math.max(0, Math.min(1, edit.filterIntensity / 100));
  let b = edit.brightness;
  let c = edit.contrast;
  let s = edit.saturation;
  let sepia = 0;
  let grayscale = 0;
  let hue = 0;

  switch (edit.filterPreset) {
    case 'portrait':
      b += 6 * t;
      c += 4 * t;
      s += 6 * t;
      sepia += 8 * t;
      break;
    case 'cinematic':
      b -= 4 * t;
      c += 18 * t;
      s -= 12 * t;
      sepia += 10 * t;
      hue -= 6 * t;
      break;
    case 'warm':
      b += 4 * t;
      s += 12 * t;
      sepia += 28 * t;
      hue -= 6 * t;
      break;
    case 'cool':
      c += 8 * t;
      s -= 6 * t;
      hue += 14 * t;
      break;
    case 'bw':
      grayscale = 100 * t;
      c += 16 * t;
      break;
    case 'vintage':
      b += 2 * t;
      c -= 6 * t;
      s -= 18 * t;
      sepia += 48 * t;
      break;
    case 'natural':
    default:
      break;
  }

  const parts = [
    `brightness(${Math.max(20, Math.round(b))}%)`,
    `contrast(${Math.max(30, Math.round(c))}%)`,
    `saturate(${Math.max(0, Math.round(s))}%)`
  ];
  if (sepia > 0.5) parts.push(`sepia(${Math.min(100, Math.round(sepia))}%)`);
  if (grayscale > 0.5) parts.push(`grayscale(${Math.min(100, Math.round(grayscale))}%)`);
  if (Math.abs(hue) > 0.5) parts.push(`hue-rotate(${Math.round(hue)}deg)`);
  return parts.join(' ');
}

export function getExportDimensions(aspectRatio: StudioAspectRatio): { width: number; height: number } {
  switch (aspectRatio) {
    case '1:1':
      return { width: 1080, height: 1080 };
    case '16:9':
      return { width: 1280, height: 720 };
    case '9:16':
    default:
      return { width: 720, height: 1280 };
  }
}

export function hasNonTrivialEdits(edit: MediaEditState, hasMusicTrack: boolean, mediaDuration = 0): boolean {
  const trimmedEnd = edit.trimEnd > 0 && mediaDuration > 0 && Math.abs(edit.trimEnd - mediaDuration) > 0.35;
  return (
    edit.filterPreset !== 'natural' ||
    edit.brightness !== 100 ||
    edit.contrast !== 100 ||
    edit.saturation !== 100 ||
    edit.aspectRatio !== '9:16' ||
    Math.abs(edit.zoom - 1) > 0.02 ||
    Math.abs(edit.panX) > 0.02 ||
    Math.abs(edit.panY) > 0.02 ||
    edit.rotation !== 0 ||
    edit.flipH ||
    edit.flipV ||
    edit.trimStart > 0.2 ||
    trimmedEnd ||
    edit.originalVolume !== 100 ||
    edit.textOverlays.length > 0 ||
    (edit.stickerOverlays?.length || 0) > 0 ||
    Boolean(edit.voiceoverUrl) ||
    hasMusicTrack
  );
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawTransformedMedia(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  edit: MediaEditState,
  currentTimeSec = 0,
  isVideo = false
) {
  ctx.save();
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, dstW, dstH);

  ctx.filter = computeCanvasFilterString(edit);
  ctx.translate(dstW / 2, dstH / 2);
  ctx.rotate((edit.rotation * Math.PI) / 180);
  ctx.scale(edit.flipH ? -1 : 1, edit.flipV ? -1 : 1);

  const rotated = edit.rotation === 90 || edit.rotation === 270;
  const effDstW = rotated ? dstH : dstW;
  const effDstH = rotated ? dstW : dstH;

  // Cover scale * zoom without unintentional stretching
  const baseScale = Math.max(effDstW / Math.max(1, srcW), effDstH / Math.max(1, srcH));
  const scale = baseScale * Math.max(1, edit.zoom);
  const drawW = srcW * scale;
  const drawH = srcH * scale;

  const maxOffsetX = Math.max(0, (drawW - effDstW) / 2);
  const maxOffsetY = Math.max(0, (drawH - effDstH) / 2);
  const offsetX = edit.panX * Math.max(maxOffsetX, effDstW * 0.25);
  const offsetY = edit.panY * Math.max(maxOffsetY, effDstH * 0.25);

  ctx.drawImage(source, -drawW / 2 + offsetX, -drawH / 2 + offsetY, drawW, drawH);
  ctx.restore();

  // Render Sticker & Graphic Overlays
  const stickers = edit.stickerOverlays || [];
  if (stickers.length > 0) {
    for (const sticker of stickers) {
      if (!isOverlayActiveAtTime(sticker, currentTimeSec, isVideo)) continue;
      const preset = STUDIO_STICKER_PRESETS.find((p) => p.id === sticker.stickerId) || STUDIO_STICKER_PRESETS[0];
      const px = (sticker.x / 100) * dstW;
      const py = (sticker.y / 100) * dstH;
      const scaleFactor = sticker.size || 1;
      const baseFont = Math.round((20 / 360) * Math.min(dstW, dstH) * scaleFactor);

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(((sticker.rotation || 0) * Math.PI) / 180);
      ctx.font = `800 ${baseFont}px ${OVERLAY_FONT_CSS.sans}`;
      const metrics = ctx.measureText(sticker.label);
      const padX = Math.round(baseFont * 0.9);
      const boxW = metrics.width + padX * 2 + Math.round(baseFont * 0.65);
      const boxH = Math.round(baseFont * 1.9);

      ctx.shadowColor = 'rgba(0,0,0,0.4)';
      ctx.shadowBlur = 12;
      ctx.fillStyle = preset.bgColor;
      drawRoundedRectPath(ctx, -boxW / 2, -boxH / 2, boxW, boxH, Math.round(boxH * 0.28));
      ctx.fill();

      ctx.shadowBlur = 0;
      // Small accent indicator dot
      ctx.fillStyle = preset.accentColor;
      ctx.beginPath();
      ctx.arc(-boxW / 2 + padX * 0.8, 0, Math.max(3, Math.round(baseFont * 0.22)), 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = preset.textColor;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(sticker.label, -boxW / 2 + padX * 0.8 + Math.round(baseFont * 0.55), 0);
      ctx.restore();
    }
  }

  // Render crisp text overlays on top without filter distortion
  if (edit.textOverlays.length > 0) {
    ctx.save();
    for (const overlay of edit.textOverlays) {
      if (!overlay.text.trim()) continue;
      if (!isOverlayActiveAtTime(overlay, currentTimeSec, isVideo)) continue;
      const px = (overlay.x / 100) * dstW;
      const py = (overlay.y / 100) * dstH;
      const fontSize = Math.round((overlay.size / 360) * Math.min(dstW, dstH));
      const fontCss = OVERLAY_FONT_CSS[overlay.fontFamily || 'sans'];
      ctx.font = `800 ${fontSize}px ${fontCss}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = Math.max(3, Math.round(fontSize * 0.14));
      ctx.strokeStyle = overlay.color === '#000000' ? 'rgba(255,255,255,0.88)' : 'rgba(0,0,0,0.78)';
      ctx.strokeText(overlay.text, px, py);
      ctx.fillStyle = overlay.color;
      ctx.fillText(overlay.text, px, py);
    }
    ctx.restore();
  }
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Unable to load image for processing.'));
    img.src = src;
  });
}

export async function exportEditedImage(sourceUrl: string, edit: MediaEditState): Promise<Blob> {
  const img = await loadImageElement(sourceUrl);
  const { width, height } = getExportDimensions(edit.aspectRatio);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  drawTransformedMedia(
    ctx,
    img,
    img.naturalWidth || width,
    img.naturalHeight || height,
    width,
    height,
    edit,
    0,
    false
  );

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to encode edited image.'));
      },
      'image/jpeg',
      0.92
    );
  });
}

export async function captureFrameDataUrl(
  sourceUrl: string,
  mediaType: 'video' | 'image',
  timeSeconds = 0.25,
  edit?: MediaEditState
): Promise<string> {
  if (mediaType === 'image') {
    const img = await loadImageElement(sourceUrl);
    const dims = edit ? getExportDimensions(edit.aspectRatio) : { width: 720, height: 960 };
    const scale = Math.min(1, 720 / Math.max(dims.width, dims.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(dims.width * scale));
    canvas.height = Math.max(1, Math.round(dims.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable.');
    if (edit) {
      drawTransformedMedia(
        ctx,
        img,
        img.naturalWidth || canvas.width,
        img.naturalHeight || canvas.height,
        canvas.width,
        canvas.height,
        edit,
        0,
        false
      );
    } else {
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    }
    return canvas.toDataURL('image/jpeg', 0.88);
  }

  return new Promise<string>((resolve, reject) => {
    const video = document.createElement('video');
    video.crossOrigin = 'anonymous';
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';

    let done = false;
    const cleanup = () => {
      video.removeAttribute('src');
      video.load();
    };
    const timer = setTimeout(() => {
      if (!done) {
        done = true;
        cleanup();
        reject(new Error('Timed out capturing video frame.'));
      }
    }, 5000);

    const draw = () => {
      if (done) return;
      try {
        const vw = video.videoWidth || 720;
        const vh = video.videoHeight || 1280;
        const dims = edit ? getExportDimensions(edit.aspectRatio) : { width: vw, height: vh };
        const scale = Math.min(1, 720 / Math.max(dims.width, dims.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(dims.width * scale));
        canvas.height = Math.max(1, Math.round(dims.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas unavailable.');
        if (edit) {
          drawTransformedMedia(ctx, video, vw, vh, canvas.width, canvas.height, edit, timeSeconds, true);
        } else {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        }
        const url = canvas.toDataURL('image/jpeg', 0.86);
        done = true;
        clearTimeout(timer);
        cleanup();
        resolve(url);
      } catch (err) {
        done = true;
        clearTimeout(timer);
        cleanup();
        reject(err);
      }
    };

    video.onloadeddata = () => {
      const target =
        video.duration && isFinite(video.duration)
          ? Math.max(0, Math.min(video.duration - 0.05, timeSeconds))
          : 0;
      if (target > 0.02) {
        video.currentTime = target;
      } else {
        draw();
      }
    };
    video.onseeked = draw;
    video.onerror = () => {
      if (!done) {
        done = true;
        clearTimeout(timer);
        cleanup();
        reject(new Error('Could not decode video frame.'));
      }
    };
    video.src = sourceUrl;
  });
}

async function loadAudioForMixing(
  audioCtx: AudioContext,
  dest: MediaStreamAudioDestinationNode,
  url: string,
  volumePct: number,
  startSec = 0,
  loop = false
): Promise<HTMLAudioElement | null> {
  if (!url || volumePct <= 0) return null;
  try {
    const el = document.createElement('audio');
    el.crossOrigin = 'anonymous';
    el.src = url;
    el.loop = loop;
    await new Promise<void>((res) => {
      const tm = setTimeout(res, 2500);
      el.oncanplay = () => {
        clearTimeout(tm);
        res();
      };
      el.onerror = () => {
        clearTimeout(tm);
        res();
      };
    });
    if (el.readyState >= 2) {
      el.currentTime = Math.max(0, Math.min((el.duration || 30) - 0.25, startSec));
      const src = audioCtx.createMediaElementSource(el);
      const gain = audioCtx.createGain();
      gain.gain.value = Math.max(0, Math.min(1, volumePct / 100));
      src.connect(gain).connect(dest);
      return el;
    }
  } catch {
    // Ignore unmixable/CORS-blocked audio stream cleanly
  }
  return null;
}

export async function exportEditedVideo(
  sourceUrl: string,
  edit: MediaEditState,
  options: {
    musicUrl?: string;
    durationHint?: number;
    onProgress?: (pct: number) => void;
  } = {}
): Promise<{ blob: Blob; thumbnailDataUrl?: string; durationSeconds: number; bakedAudio: boolean }> {
  const { musicUrl, onProgress } = options;

  // Load source video metadata first
  const video = document.createElement('video');
  video.crossOrigin = 'anonymous';
  video.playsInline = true;
  video.preload = 'auto';
  video.src = sourceUrl;

  await new Promise<void>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('Timed out loading video for export.')), 10000);
    video.onloadedmetadata = () => {
      clearTimeout(t);
      resolve();
    };
    video.onerror = () => {
      clearTimeout(t);
      reject(new Error('Failed to load video for processing.'));
    };
  });

  const rawDuration = video.duration && isFinite(video.duration) ? video.duration : options.durationHint || 15;
  const startSec = Math.max(0, Math.min(rawDuration - 0.5, edit.trimStart || 0));
  const endSec =
    edit.trimEnd > startSec + 0.3 && edit.trimEnd <= rawDuration
      ? edit.trimEnd
      : rawDuration;
  const effectiveDuration = Math.max(0.5, endSec - startSec);

  // Fast path: unchanged video can be returned as-is without re-encoding overhead
  if (!hasNonTrivialEdits(edit, Boolean(musicUrl), rawDuration)) {
    onProgress?.(100);
    const resp = await fetch(sourceUrl);
    const blob = await resp.blob();
    const thumb = await captureFrameDataUrl(sourceUrl, 'video', Math.min(0.4, rawDuration * 0.15)).catch(() => undefined);
    return {
      blob,
      thumbnailDataUrl: thumb,
      durationSeconds: Math.round(rawDuration),
      bakedAudio: false
    };
  }

  const baseDims = getExportDimensions(edit.aspectRatio);
  const scaleDown = Math.min(1, 720 / Math.max(baseDims.width, baseDims.height));
  const width = Math.max(2, Math.round((baseDims.width * scaleDown) / 2) * 2);
  const height = Math.max(2, Math.round((baseDims.height * scaleDown) / 2) * 2);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  const canvasStream = canvas.captureStream(30);
  const combinedTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

  // Independent Web Audio mixing: Original Video Audio + Background Music + Voiceover Narration
  let audioCtx: AudioContext | null = null;
  let musicEl: HTMLAudioElement | null = null;
  let voiceoverEl: HTMLAudioElement | null = null;
  let musicBakedIntoStream = false;

  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (AudioCtx) {
      audioCtx = new AudioCtx();
      const dest = audioCtx.createMediaStreamDestination();

      if (edit.originalVolume > 0) {
        try {
          video.muted = false;
          video.volume = 1;
          const vidSource = audioCtx.createMediaElementSource(video);
          const vidGain = audioCtx.createGain();
          vidGain.gain.value = Math.max(0, Math.min(1, edit.originalVolume / 100));
          vidSource.connect(vidGain).connect(dest);
        } catch {
          video.muted = true;
        }
      } else {
        video.muted = true;
      }

      if (musicUrl && edit.musicVolume > 0) {
        musicEl = await loadAudioForMixing(
          audioCtx,
          dest,
          musicUrl,
          edit.musicVolume,
          edit.musicTrimStart || 0,
          true
        );
        if (musicEl) musicBakedIntoStream = true;
      }

      if (edit.voiceoverUrl && (edit.voiceoverVolume ?? 100) > 0) {
        voiceoverEl = await loadAudioForMixing(
          audioCtx,
          dest,
          edit.voiceoverUrl,
          edit.voiceoverVolume ?? 100,
          0,
          false
        );
      }

      if (dest.stream.getAudioTracks().length > 0) {
        combinedTracks.push(...dest.stream.getAudioTracks());
      } else {
        musicBakedIntoStream = false;
      }
    }
  } catch {
    video.muted = true;
    musicBakedIntoStream = false;
  }

  const outputStream = new MediaStream(combinedTracks);
  const mimeCandidates = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
  const chosenMime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
  const recorder = chosenMime
    ? new MediaRecorder(outputStream, { mimeType: chosenMime, videoBitsPerSecond: 2_500_000 })
    : new MediaRecorder(outputStream);

  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  video.currentTime = startSec;
  await new Promise<void>((res) => {
    const t = setTimeout(res, 1500);
    video.onseeked = () => {
      clearTimeout(t);
      res();
    };
  });

  drawTransformedMedia(ctx, video, video.videoWidth || width, video.videoHeight || height, width, height, edit, startSec, true);
  const thumbnailDataUrl = canvas.toDataURL('image/jpeg', 0.85);

  return new Promise((resolve, reject) => {
    let rafId = 0;
    let stopped = false;

    const cleanup = () => {
      stopped = true;
      cancelAnimationFrame(rafId);
      try {
        video.pause();
        video.removeAttribute('src');
        video.load();
      } catch {}
      try {
        if (musicEl) {
          musicEl.pause();
          musicEl.removeAttribute('src');
          musicEl.load();
        }
      } catch {}
      try {
        if (voiceoverEl) {
          voiceoverEl.pause();
          voiceoverEl.removeAttribute('src');
          voiceoverEl.load();
        }
      } catch {}
      try {
        audioCtx?.close();
      } catch {}
    };

    recorder.onerror = () => {
      cleanup();
      reject(new Error('MediaRecorder failed while exporting video.'));
    };

    recorder.onstop = () => {
      const finalMime = recorder.mimeType || 'video/webm';
      const blob = new Blob(chunks, { type: finalMime });
      cleanup();
      onProgress?.(100);
      resolve({
        blob,
        thumbnailDataUrl,
        durationSeconds: Math.max(1, Math.round(effectiveDuration)),
        bakedAudio: musicBakedIntoStream || Boolean(voiceoverEl)
      });
    };

    const renderTick = () => {
      if (stopped) return;
      const t = video.currentTime;
      drawTransformedMedia(
        ctx,
        video,
        video.videoWidth || width,
        video.videoHeight || height,
        width,
        height,
        edit,
        t,
        true
      );
      const elapsed = Math.max(0, t - startSec);
      const pct = Math.min(98, Math.round((elapsed / effectiveDuration) * 100));
      onProgress?.(pct);

      if (t >= endSec - 0.04 || video.ended) {
        if (recorder.state !== 'inactive') {
          recorder.stop();
        }
        return;
      }
      rafId = requestAnimationFrame(renderTick);
    };

    recorder.start(150);
    if (musicEl) musicEl.play().catch(() => {});
    if (voiceoverEl) voiceoverEl.play().catch(() => {});
    video.play().then(() => {
      rafId = requestAnimationFrame(renderTick);
    }).catch((err) => {
      if (recorder.state !== 'inactive') recorder.stop();
      cleanup();
      reject(err);
    });
  });
}

/**
 * Combines multiple selected photos into a timed video reel with Creator X edits, music, and voiceover.
 */
export async function exportMultiPhotoSlideshow(
  imageUrls: string[],
  edit: MediaEditState,
  options: {
    secondsPerSlide?: number;
    musicUrl?: string;
    onProgress?: (pct: number) => void;
  } = {}
): Promise<{ blob: Blob; thumbnailDataUrl?: string; durationSeconds: number; bakedAudio: boolean }> {
  const { secondsPerSlide = 3, musicUrl, onProgress } = options;
  const loadedImages = await Promise.all(imageUrls.map((u) => loadImageElement(u)));
  if (loadedImages.length === 0) {
    throw new Error('No images provided for slideshow export.');
  }

  const baseDims = getExportDimensions(edit.aspectRatio);
  const scaleDown = Math.min(1, 720 / Math.max(baseDims.width, baseDims.height));
  const width = Math.max(2, Math.round((baseDims.width * scaleDown) / 2) * 2);
  const height = Math.max(2, Math.round((baseDims.height * scaleDown) / 2) * 2);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  const totalSeconds = Math.max(3, loadedImages.length * secondsPerSlide);
  const canvasStream = canvas.captureStream(30);
  const combinedTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

  let audioCtx: AudioContext | null = null;
  let musicEl: HTMLAudioElement | null = null;
  let voiceoverEl: HTMLAudioElement | null = null;
  let bakedAudio = false;

  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (AudioCtx && (musicUrl || edit.voiceoverUrl)) {
      audioCtx = new AudioCtx();
      const dest = audioCtx.createMediaStreamDestination();
      if (musicUrl && edit.musicVolume > 0) {
        musicEl = await loadAudioForMixing(audioCtx, dest, musicUrl, edit.musicVolume, edit.musicTrimStart || 0, true);
        if (musicEl) bakedAudio = true;
      }
      if (edit.voiceoverUrl && (edit.voiceoverVolume ?? 100) > 0) {
        voiceoverEl = await loadAudioForMixing(audioCtx, dest, edit.voiceoverUrl, edit.voiceoverVolume ?? 100, 0, false);
        if (voiceoverEl) bakedAudio = true;
      }
      if (dest.stream.getAudioTracks().length > 0) {
        combinedTracks.push(...dest.stream.getAudioTracks());
      } else {
        bakedAudio = false;
      }
    }
  } catch {
    bakedAudio = false;
  }

  drawTransformedMedia(
    ctx,
    loadedImages[0],
    loadedImages[0].naturalWidth || width,
    loadedImages[0].naturalHeight || height,
    width,
    height,
    edit,
    0,
    true
  );
  const thumbnailDataUrl = canvas.toDataURL('image/jpeg', 0.85);

  const outputStream = new MediaStream(combinedTracks);
  const mimeCandidates = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
  const chosenMime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
  const recorder = chosenMime
    ? new MediaRecorder(outputStream, { mimeType: chosenMime, videoBitsPerSecond: 2_200_000 })
    : new MediaRecorder(outputStream);

  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  return new Promise((resolve, reject) => {
    let rafId = 0;
    let stopped = false;
    const startTs = performance.now();

    const cleanup = () => {
      stopped = true;
      cancelAnimationFrame(rafId);
      try {
        if (musicEl) {
          musicEl.pause();
          musicEl.removeAttribute('src');
        }
        if (voiceoverEl) {
          voiceoverEl.pause();
          voiceoverEl.removeAttribute('src');
        }
        audioCtx?.close();
      } catch {}
    };

    recorder.onerror = () => {
      cleanup();
      reject(new Error('Failed to export slideshow video.'));
    };

    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: recorder.mimeType || 'video/webm' });
      cleanup();
      onProgress?.(100);
      resolve({
        blob,
        thumbnailDataUrl,
        durationSeconds: totalSeconds,
        bakedAudio
      });
    };

    const tick = () => {
      if (stopped) return;
      const elapsedSec = (performance.now() - startTs) / 1000;
      const slideIdx = Math.min(loadedImages.length - 1, Math.floor(elapsedSec / secondsPerSlide));
      const img = loadedImages[slideIdx];
      drawTransformedMedia(
        ctx,
        img,
        img.naturalWidth || width,
        img.naturalHeight || height,
        width,
        height,
        edit,
        elapsedSec,
        true
      );
      onProgress?.(Math.min(98, Math.round((elapsedSec / totalSeconds) * 100)));

      if (elapsedSec >= totalSeconds) {
        if (recorder.state !== 'inactive') recorder.stop();
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    recorder.start(150);
    if (musicEl) musicEl.play().catch(() => {});
    if (voiceoverEl) voiceoverEl.play().catch(() => {});
    rafId = requestAnimationFrame(tick);
  });
}

export async function uploadMediaWithProgress(
  input: Blob | string,
  filePrefix: string,
  fallbackMime: string,
  onProgress?: (pct: number) => void,
  authToken?: string | null
): Promise<string> {
  if (typeof input === 'string' && !input.startsWith('blob:') && !input.startsWith('data:')) {
    onProgress?.(100);
    return input;
  }

  let blob: Blob;
  if (typeof input === 'string') {
    const resp = await fetch(input);
    blob = await resp.blob();
  } else {
    blob = input;
  }

  const rawMime = (blob.type || fallbackMime || 'application/octet-stream').split(';')[0].trim().toLowerCase();

  return new Promise<string>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/media/upload');
    xhr.withCredentials = true;
    xhr.setRequestHeader('Content-Type', rawMime);
    xhr.setRequestHeader('x-file-prefix', filePrefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32));
    if (authToken) {
      xhr.setRequestHeader('Authorization', `Bearer ${authToken}`);
    }

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        const pct = Math.min(99, Math.round((ev.loaded / ev.total) * 100));
        onProgress?.(pct);
      }
    };

    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300 && data?.success && data?.url) {
          onProgress?.(100);
          resolve(data.url);
        } else {
          reject(new Error(data?.error || `Media upload failed (${xhr.status}).`));
        }
      } catch {
        reject(new Error(`Media upload failed (${xhr.status}).`));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Network error while uploading media. Please retry.'));
    };

    xhr.send(blob);
  });
}
