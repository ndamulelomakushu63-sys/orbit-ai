/**
 * Camera Audio Mixer — Web Audio API mixer for recording selected music
 * together with live microphone audio into the recorded video blob.
 *
 * Design goals for low-end smartphones & mobile browsers:
 * - Never routes the microphone to AudioContext.destination (prevents acoustic feedback/echo).
 * - Routes selected music to BOTH the recording destination AND AudioContext.destination
 *   so the creator hears the track while singing/recording AND it is baked into the video.
 * - Handles CORS-tainted remote audio URLs gracefully: if capture fails, playback monitoring
 *   still runs and the caller receives `musicBakedIntoRecording: false` with a clear notice
 *   so the app never silently pretends music was baked in.
 * - Cleans up AudioContext, nodes, media listeners, and timers on stop() to prevent leaks.
 */

export interface CameraAudioMixerOptions {
  audioUrl?: string | null;
  micStream?: MediaStream | null;
  musicVolume?: number; // 0..100
  micVolume?: number; // 0..100
  startOffsetSec?: number;
  onMusicEnded?: () => void;
  onMusicTimeUpdate?: (currentSec: number, durationSec: number) => void;
  onError?: (message: string) => void;
}

export interface CameraAudioMixerHandle {
  /** Combined audio stream suitable for attaching tracks to MediaRecorder. */
  outputStream: MediaStream;
  /** True when the selected music track is genuinely routed into outputStream. */
  musicBakedIntoRecording: boolean;
  /** True when the microphone stream is routed into outputStream. */
  micIncluded: boolean;
  /** Non-fatal notice explaining any fallback (e.g., CORS blocked music capture). */
  notice: string | null;
  start: () => Promise<void>;
  restart: () => Promise<void>;
  pauseMusic: () => void;
  resumeMusic: () => Promise<void>;
  setMusicVolume: (percent: number) => void;
  setMicVolume: (percent: number) => void;
  getCurrentTime: () => number;
  stop: () => void;
}

/** Clamp a UI volume percentage strictly into [0, 100]. */
export function clampVolumePercent(value: number | undefined | null, fallback = 100): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(100, Math.max(0, Math.round(value)));
}

/** Convert a 0..100 UI percentage to a linear Web Audio gain value [0, 1]. */
export function mixLevelToGain(percent: number | undefined | null, fallback = 1): number {
  if (typeof percent !== 'number' || !Number.isFinite(percent)) {
    return Math.min(1, Math.max(0, fallback));
  }
  const clamped = clampVolumePercent(percent, Math.round(fallback * 100));
  return clamped / 100;
}

type AudioContextConstructor = typeof AudioContext;

function getAudioContextConstructor(): AudioContextConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    AudioContext?: AudioContextConstructor;
    webkitAudioContext?: AudioContextConstructor;
  };
  return win.AudioContext || win.webkitAudioContext || null;
}

function isSameOriginOrLocalUrl(rawUrl: string): boolean {
  if (!rawUrl) return false;
  if (rawUrl.startsWith('blob:') || rawUrl.startsWith('data:') || rawUrl.startsWith('/')) {
    return true;
  }
  try {
    if (typeof window === 'undefined') return false;
    const parsed = new URL(rawUrl, window.location.href);
    return parsed.origin === window.location.origin;
  } catch {
    return false;
  }
}

/**
 * Create a live camera audio mixer combining microphone input and an optional music track.
 * Safe to call without music (mic-only passthrough) or without mic (music-only).
 */
export async function createCameraAudioMixer(
  options: CameraAudioMixerOptions
): Promise<CameraAudioMixerHandle> {
  const {
    audioUrl,
    micStream,
    musicVolume = 80,
    micVolume = 100,
    startOffsetSec = 0,
    onMusicEnded,
    onMusicTimeUpdate,
    onError,
  } = options;

  const hasAudioUrl = Boolean(audioUrl && audioUrl.trim().length > 0);
  const micTracks = micStream ? micStream.getAudioTracks().filter((t) => t.readyState === 'live') : [];
  const hasMic = micTracks.length > 0;

  let currentMusicPercent = clampVolumePercent(musicVolume, 80);
  let currentMicPercent = clampVolumePercent(micVolume, 100);
  let stopped = false;

  const AudioCtx = getAudioContextConstructor();

  // If Web Audio API is unavailable, fall back directly to the raw mic stream (if any)
  // and play music via a standalone audio element for monitoring only.
  if (!AudioCtx) {
    let fallbackAudio: HTMLAudioElement | null = null;
    if (hasAudioUrl && audioUrl) {
      fallbackAudio = new Audio(audioUrl);
      fallbackAudio.preload = 'auto';
      fallbackAudio.volume = mixLevelToGain(currentMusicPercent, 0.8);
      if (onMusicEnded) fallbackAudio.addEventListener('ended', onMusicEnded);
    }
    const outputStream = new MediaStream(hasMic ? micTracks : []);
    const notice = hasAudioUrl
      ? 'This browser does not support in-recording audio mixing. The track will play for reference while recording.'
      : null;

    return {
      outputStream,
      musicBakedIntoRecording: false,
      micIncluded: hasMic,
      notice,
      start: async () => {
        if (!fallbackAudio || stopped) return;
        try {
          fallbackAudio.currentTime = Math.max(0, startOffsetSec);
          await fallbackAudio.play();
        } catch (err) {
          onError?.(err instanceof Error ? err.message : 'Unable to start music playback.');
        }
      },
      restart: async () => {
        if (!fallbackAudio || stopped) return;
        try {
          fallbackAudio.currentTime = Math.max(0, startOffsetSec);
          await fallbackAudio.play();
        } catch {
          // Ignore autoplay/restart failure
        }
      },
      pauseMusic: () => {
        fallbackAudio?.pause();
      },
      resumeMusic: async () => {
        if (!fallbackAudio || stopped) return;
        try {
          await fallbackAudio.play();
        } catch {
          // Ignore
        }
      },
      setMusicVolume: (percent: number) => {
        currentMusicPercent = clampVolumePercent(percent, currentMusicPercent);
        if (fallbackAudio) fallbackAudio.volume = mixLevelToGain(currentMusicPercent, 0.8);
      },
      setMicVolume: (percent: number) => {
        currentMicPercent = clampVolumePercent(percent, currentMicPercent);
      },
      getCurrentTime: () => fallbackAudio?.currentTime ?? 0,
      stop: () => {
        if (stopped) return;
        stopped = true;
        if (fallbackAudio) {
          fallbackAudio.pause();
          if (onMusicEnded) fallbackAudio.removeEventListener('ended', onMusicEnded);
          fallbackAudio.src = '';
          fallbackAudio = null;
        }
      },
    };
  }

  const ctx = new AudioCtx();
  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      // Resume may require user gesture; will retry on start()
    }
  }

  const destination = ctx.createMediaStreamDestination();
  let micSource: MediaStreamAudioSourceNode | null = null;
  let micGain: GainNode | null = null;

  if (hasMic && micStream) {
    try {
      micSource = ctx.createMediaStreamSource(micStream);
      micGain = ctx.createGain();
      micGain.gain.value = mixLevelToGain(currentMicPercent, 1);
      // Connect mic ONLY to the recording destination — never to ctx.destination
      // so the creator does not hear acoustic feedback/echo while recording.
      micSource.connect(micGain);
      micGain.connect(destination);
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Unable to attach microphone to audio mixer.');
    }
  }

  let musicElement: HTMLAudioElement | null = null;
  let musicElementSource: MediaElementAudioSourceNode | null = null;
  let musicBufferSource: AudioBufferSourceNode | null = null;
  let decodedBuffer: AudioBuffer | null = null;
  let musicGain: GainNode | null = null;
  let musicMonitorGain: GainNode | null = null;
  let musicBakedIntoRecording = false;
  let notice: string | null = null;
  let bufferStartedAtCtxTime = 0;
  let bufferPausedOffset = Math.max(0, startOffsetSec);
  let isBufferPlaying = false;
  let timeUpdateTimer: number | null = null;

  const cleanupTimeTimer = () => {
    if (timeUpdateTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(timeUpdateTimer);
      timeUpdateTimer = null;
    }
  };

  if (hasAudioUrl && audioUrl) {
    const trimmedUrl = audioUrl.trim();
    const canTryCorsDecode = isSameOriginOrLocalUrl(trimmedUrl);

    // Strategy 1: Try fetching & decoding to AudioBuffer for crisp sync and guaranteed Web Audio mixing
    // on same-origin proxies (/api/music/epidemic/audio/...), blob URLs, and CORS-enabled CDNs.
    if (canTryCorsDecode || /^https?:\/\//i.test(trimmedUrl)) {
      try {
        const controller = new AbortController();
        const timeoutId = window.setTimeout(() => controller.abort(), 8000);
        const res = await fetch(trimmedUrl, {
          mode: canTryCorsDecode ? 'same-origin' : 'cors',
          credentials: canTryCorsDecode ? 'same-origin' : 'omit',
          signal: controller.signal,
        });
        window.clearTimeout(timeoutId);
        if (res.ok) {
          const arrayBuf = await res.arrayBuffer();
          decodedBuffer = await ctx.decodeAudioData(arrayBuf.slice(0));
          musicGain = ctx.createGain();
          musicGain.gain.value = mixLevelToGain(currentMusicPercent, 0.8);
          musicGain.connect(destination);
          musicMonitorGain = ctx.createGain();
          musicMonitorGain.gain.value = mixLevelToGain(currentMusicPercent, 0.8);
          musicMonitorGain.connect(ctx.destination);
          musicBakedIntoRecording = true;
        }
      } catch {
        decodedBuffer = null;
      }
    }

    // Strategy 2: HTMLAudioElement with crossOrigin="anonymous" routed into MediaElementAudioSourceNode
    if (!musicBakedIntoRecording) {
      try {
        const el = new Audio();
        el.crossOrigin = 'anonymous';
        el.preload = 'auto';
        el.src = trimmedUrl;
        el.volume = 1; // Volume controlled via gain nodes below
        const srcNode = ctx.createMediaElementSource(el);
        const gainNode = ctx.createGain();
        gainNode.gain.value = mixLevelToGain(currentMusicPercent, 0.8);
        srcNode.connect(gainNode);
        gainNode.connect(destination);
        gainNode.connect(ctx.destination);

        musicElement = el;
        musicElementSource = srcNode;
        musicGain = gainNode;
        musicBakedIntoRecording = true;
      } catch {
        // Strategy 3: Monitoring-only HTMLAudioElement (explicitly flags musicBakedIntoRecording = false)
        const el = new Audio(trimmedUrl);
        el.preload = 'auto';
        el.volume = mixLevelToGain(currentMusicPercent, 0.8);
        musicElement = el;
        musicBakedIntoRecording = false;
        notice =
          'This track cannot be mixed directly due to browser audio restrictions. It will play for reference while your microphone records.';
      }
    }

    if (musicElement && onMusicEnded) {
      musicElement.addEventListener('ended', onMusicEnded);
    }
    if (musicElement && onMusicTimeUpdate) {
      const handleTime = () => {
        if (!stopped && musicElement) {
          onMusicTimeUpdate(musicElement.currentTime, Number.isFinite(musicElement.duration) ? musicElement.duration : 0);
        }
      };
      musicElement.addEventListener('timeupdate', handleTime);
    }
  }

  const startBufferPlayback = (offset: number) => {
    if (!decodedBuffer || !musicGain || !musicMonitorGain || stopped) return;
    if (musicBufferSource) {
      try {
        musicBufferSource.onended = null;
        musicBufferSource.stop();
        musicBufferSource.disconnect();
      } catch {
        // Ignore already-stopped source
      }
      musicBufferSource = null;
    }

    const safeOffset = Math.min(Math.max(0, offset), Math.max(0, decodedBuffer.duration - 0.05));
    const src = ctx.createBufferSource();
    src.buffer = decodedBuffer;
    src.connect(musicGain);
    src.connect(musicMonitorGain);
    src.onended = () => {
      if (!stopped && isBufferPlaying) {
        isBufferPlaying = false;
        cleanupTimeTimer();
        onMusicEnded?.();
      }
    };
    bufferStartedAtCtxTime = ctx.currentTime;
    bufferPausedOffset = safeOffset;
    isBufferPlaying = true;
    src.start(0, safeOffset);
    musicBufferSource = src;

    cleanupTimeTimer();
    if (onMusicTimeUpdate) {
      timeUpdateTimer = window.setInterval(() => {
        if (!stopped && isBufferPlaying && decodedBuffer) {
          const elapsed = bufferPausedOffset + (ctx.currentTime - bufferStartedAtCtxTime);
          onMusicTimeUpdate(Math.min(elapsed, decodedBuffer.duration), decodedBuffer.duration);
        }
      }, 250);
    }
  };

  const getCurrentTime = (): number => {
    if (decodedBuffer) {
      if (!isBufferPlaying) return bufferPausedOffset;
      return Math.min(
        bufferPausedOffset + Math.max(0, ctx.currentTime - bufferStartedAtCtxTime),
        decodedBuffer.duration
      );
    }
    if (musicElement) {
      return Number.isFinite(musicElement.currentTime) ? musicElement.currentTime : 0;
    }
    return 0;
  };

  const pauseMusic = () => {
    if (decodedBuffer) {
      if (isBufferPlaying) {
        bufferPausedOffset = getCurrentTime();
        isBufferPlaying = false;
        cleanupTimeTimer();
        if (musicBufferSource) {
          try {
            musicBufferSource.onended = null;
            musicBufferSource.stop();
            musicBufferSource.disconnect();
          } catch {
            // Ignore
          }
          musicBufferSource = null;
        }
      }
      return;
    }
    musicElement?.pause();
  };

  const start = async () => {
    if (stopped) return;
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        // Continue
      }
    }
    if (decodedBuffer) {
      startBufferPlayback(Math.max(0, startOffsetSec));
      return;
    }
    if (musicElement) {
      try {
        if (startOffsetSec > 0 && Number.isFinite(musicElement.duration)) {
          musicElement.currentTime = Math.min(startOffsetSec, Math.max(0, musicElement.duration - 0.1));
        } else {
          musicElement.currentTime = 0;
        }
      } catch {
        // Ignore seek failure before metadata loads
      }
      try {
        await musicElement.play();
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to start music playback.';
        onError?.(msg);
      }
    }
  };

  const restart = async () => {
    if (stopped) return;
    if (decodedBuffer) {
      startBufferPlayback(Math.max(0, startOffsetSec));
      return;
    }
    if (musicElement) {
      try {
        musicElement.currentTime = Math.max(0, startOffsetSec);
        await musicElement.play();
      } catch {
        // Ignore
      }
    }
  };

  const resumeMusic = async () => {
    if (stopped) return;
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        // Continue
      }
    }
    if (decodedBuffer) {
      if (!isBufferPlaying) startBufferPlayback(bufferPausedOffset);
      return;
    }
    if (musicElement) {
      try {
        await musicElement.play();
      } catch {
        // Ignore
      }
    }
  };

  const setMusicVolume = (percent: number) => {
    currentMusicPercent = clampVolumePercent(percent, currentMusicPercent);
    const gainValue = mixLevelToGain(currentMusicPercent, 0.8);
    if (musicGain) {
      musicGain.gain.setTargetAtTime(gainValue, ctx.currentTime, 0.02);
    }
    if (musicMonitorGain) {
      musicMonitorGain.gain.setTargetAtTime(gainValue, ctx.currentTime, 0.02);
    }
    if (musicElement && !musicElementSource) {
      musicElement.volume = gainValue;
    }
  };

  const setMicVolume = (percent: number) => {
    currentMicPercent = clampVolumePercent(percent, currentMicPercent);
    if (micGain) {
      micGain.gain.setTargetAtTime(mixLevelToGain(currentMicPercent, 1), ctx.currentTime, 0.02);
    }
  };

  const stop = () => {
    if (stopped) return;
    stopped = true;
    cleanupTimeTimer();

    if (musicBufferSource) {
      try {
        musicBufferSource.onended = null;
        musicBufferSource.stop();
        musicBufferSource.disconnect();
      } catch {
        // Ignore
      }
      musicBufferSource = null;
    }
    isBufferPlaying = false;

    if (musicElement) {
      try {
        musicElement.pause();
        if (onMusicEnded) musicElement.removeEventListener('ended', onMusicEnded);
        musicElement.src = '';
      } catch {
        // Ignore
      }
      musicElement = null;
    }

    try {
      musicElementSource?.disconnect();
    } catch {
      // Ignore
    }
    try {
      musicGain?.disconnect();
    } catch {
      // Ignore
    }
    try {
      musicMonitorGain?.disconnect();
    } catch {
      // Ignore
    }
    try {
      micSource?.disconnect();
    } catch {
      // Ignore
    }
    try {
      micGain?.disconnect();
    } catch {
      // Ignore
    }
    try {
      destination.disconnect();
    } catch {
      // Ignore
    }
    try {
      void ctx.close();
    } catch {
      // Ignore
    }
  };

  return {
    outputStream: destination.stream,
    musicBakedIntoRecording,
    micIncluded: Boolean(micSource && micGain),
    notice,
    start,
    restart,
    pauseMusic,
    resumeMusic,
    setMusicVolume,
    setMicVolume,
    getCurrentTime,
    stop,
  };
}
