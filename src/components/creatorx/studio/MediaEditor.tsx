import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  X,
  ChevronLeft,
  Undo2,
  Redo2,
  Music,
  SlidersHorizontal,
  WandSparkles,
  Crop,
  RotateCw,
  Type as TypeIcon,
  Scissors,
  Volume2,
  VolumeX,
  Play,
  Pause,
  FlipHorizontal2,
  FlipVertical2,
  RotateCcw,
  Trash2,
  Plus,
  AlertCircle,
  Mic,
  Square,
  ChevronDown,
  Sparkles,
  RefreshCw,
  Layers,
  LayoutGrid,
  BookmarkCheck,
  Settings,
  Download,
  Send
} from 'lucide-react';
import { CreatorSound } from '../../../types';
import {
  DEFAULT_MEDIA_EDIT_STATE,
  FILTER_PRESET_LABELS,
  MediaEditState,
  OVERLAY_FONT_CSS,
  STUDIO_STICKER_PRESETS,
  StudioAspectRatio,
  StudioFilterPreset,
  StudioOverlayFont,
  StudioStickerKind,
  StudioStickerOverlay,
  StudioTextOverlay,
  captureFrameDataUrl,
  computeCanvasFilterString,
  exportEditedImage,
  exportEditedVideo,
  exportMultiPhotoSlideshow,
  hasNonTrivialEdits,
  isOverlayActiveAtTime
} from '../../../utils/mediaProcessor';
import {
  requestMicrophoneAudioOnlyStream,
  stopMediaStreamTracks
} from '../../../utils/cameraPermissions';
import { AiRestylePanel } from './AiRestylePanel';
import { CreatorXLoader } from '../CreatorXLoader';

export interface MediaExportResult {
  mediaUrl: string;
  thumbnailDataUrl?: string;
  durationSeconds: number;
  mediaType: 'video' | 'image';
  editorBakedAudio?: boolean;
}

interface MediaEditorProps {
  sourceUrl: string;
  originalBackupUrl: string;
  mediaType: 'video' | 'image';
  multiImageUrls?: string[];
  editState: MediaEditState;
  onChangeEditState: React.Dispatch<React.SetStateAction<MediaEditState>>;
  selectedSound: CreatorSound | null;
  onOpenMusicLibrary: () => void;
  onClearSound: () => void;
  onApplyAiCaptionAndTags: (caption: string, hashtags: string[]) => void;
  onAcceptRestyledImage: (newUrl: string) => void;
  onRevertRestyledImage: () => void;
  hasAcceptedRestyle: boolean;
  onBack: () => void;
  onContinueToPublish: (result: MediaExportResult) => void;
  onPublishToStory?: (result: MediaExportResult) => Promise<void> | void;
  initialDurationHint?: number;
  clipItems?: {
    id: string;
    url: string;
    thumbnailUrl?: string;
    type: 'video' | 'image';
    name: string;
  }[];
  activeClipIndex?: number;
  onSelectClipItem?: (index: number) => void;
  onRemoveClipItem?: (id: string) => void;
  onAddMoreMedia?: () => void;
  onReplaceMedia?: () => void;
  onSaveDraft?: () => void;
  userAvatarUrl?: string;
  autoCutNotice?: string | null;
  onDismissAutoCutNotice?: () => void;
}

type EditorTool =
  | 'music'
  | 'studio'
  | 'filters'
  | 'ai'
  | 'effects'
  | 'crop'
  | 'rotate'
  | 'text'
  | 'trim'
  | 'volume';

const TEXT_COLORS = ['#FFFFFF', '#000000', '#2463EB', '#E32636', '#FACC15'];
const FONT_OPTIONS: { id: StudioOverlayFont; label: string }[] = [
  { id: 'sans', label: 'Sans' },
  { id: 'display', label: 'Bold' },
  { id: 'serif', label: 'Serif' },
  { id: 'mono', label: 'Mono' }
];

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec || 0));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem < 10 ? '0' : ''}${rem}`;
}

function cloneEditState(state: MediaEditState): MediaEditState {
  return {
    ...state,
    textOverlays: state.textOverlays.map((t) => ({ ...t })),
    stickerOverlays: (state.stickerOverlays || []).map((s) => ({ ...s }))
  };
}

export const MediaEditor: React.FC<MediaEditorProps> = ({
  sourceUrl,
  originalBackupUrl,
  mediaType,
  multiImageUrls,
  editState,
  onChangeEditState,
  selectedSound,
  onOpenMusicLibrary,
  onClearSound,
  onApplyAiCaptionAndTags,
  onAcceptRestyledImage,
  onRevertRestyledImage,
  hasAcceptedRestyle,
  onBack,
  onContinueToPublish,
  onPublishToStory,
  initialDurationHint = 15,
  clipItems,
  activeClipIndex = 0,
  onSelectClipItem,
  onRemoveClipItem,
  onAddMoreMedia,
  onReplaceMedia,
  onSaveDraft,
  userAvatarUrl,
  autoCutNotice,
  onDismissAutoCutNotice
}) => {
  const isMultiSlideshow = Boolean(multiImageUrls && multiImageUrls.length > 1);
  const isTimedMedia = mediaType === 'video' || isMultiSlideshow;

  const [activeTool, setActiveTool] = useState<EditorTool | null>(null);
  const [effectsSubTab, setEffectsSubTab] = useState<'stamps' | 'ai'>('stamps');
  const [studioSubTab, setStudioSubTab] = useState<'trim' | 'volume' | 'rotate' | 'ai'>(
    mediaType === 'video' && !isMultiSlideshow ? 'trim' : 'volume'
  );
  const [showSettingsSheet, setShowSettingsSheet] = useState(false);
  const [showShareSheet, setShowShareSheet] = useState(false);
  const [mediaNaturalAspect, setMediaNaturalAspect] = useState<number | null>(null);
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({ width: 0, height: 0 });
  const [isPlayingPreview, setIsPlayingPreview] = useState(true);
  const [isPreviewMuted, setIsPreviewMuted] = useState(false);
  const [isClipTrayCollapsed, setIsClipTrayCollapsed] = useState(false);

  // Undo / Redo History Stack
  const [pastHistory, setPastHistory] = useState<MediaEditState[]>([]);
  const [futureHistory, setFutureHistory] = useState<MediaEditState[]>([]);
  const latestEditStateRef = useRef<MediaEditState>(editState);
  latestEditStateRef.current = editState;
  const gestureSnapshotRef = useRef<MediaEditState | null>(null);

  const commitEditChange = useCallback(
    (updater: (prev: MediaEditState) => MediaEditState) => {
      const current = latestEditStateRef.current;
      const next = updater(current);
      if (JSON.stringify(current) === JSON.stringify(next)) return;
      setPastHistory((prev) => [...prev.slice(-24), cloneEditState(current)]);
      setFutureHistory([]);
      onChangeEditState(next);
    },
    [onChangeEditState]
  );

  const beginContinuousGesture = useCallback(() => {
    if (!gestureSnapshotRef.current) {
      gestureSnapshotRef.current = cloneEditState(latestEditStateRef.current);
    }
  }, []);

  const endContinuousGesture = useCallback(() => {
    const startSnap = gestureSnapshotRef.current;
    gestureSnapshotRef.current = null;
    if (!startSnap) return;
    const current = latestEditStateRef.current;
    if (JSON.stringify(startSnap) !== JSON.stringify(current)) {
      setPastHistory((prev) => [...prev.slice(-24), startSnap]);
      setFutureHistory([]);
    }
  }, []);

  const handleUndo = () => {
    if (pastHistory.length === 0) return;
    const previous = pastHistory[pastHistory.length - 1];
    const current = cloneEditState(latestEditStateRef.current);
    setPastHistory((prev) => prev.slice(0, -1));
    setFutureHistory((prev) => [current, ...prev.slice(0, 24)]);
    onChangeEditState(previous);
  };

  const handleRedo = () => {
    if (futureHistory.length === 0) return;
    const nextState = futureHistory[0];
    const current = cloneEditState(latestEditStateRef.current);
    setFutureHistory((prev) => prev.slice(1));
    setPastHistory((prev) => [...prev.slice(-24), current]);
    onChangeEditState(nextState);
  };

  // Media duration / slideshow playback state
  const [mediaDuration, setMediaDuration] = useState<number>(
    isMultiSlideshow ? multiImageUrls!.length * 3 : initialDurationHint
  );
  const [currentTime, setCurrentTime] = useState<number>(0);

  // Text overlay composer state
  const [newOverlayText, setNewOverlayText] = useState('');
  const [newOverlayColor, setNewOverlayColor] = useState('#FFFFFF');
  const [newOverlaySize, setNewOverlaySize] = useState(26);
  const [newOverlayFont, setNewOverlayFont] = useState<StudioOverlayFont>('sans');
  const [selectedOverlayId, setSelectedOverlayId] = useState<string | null>(null);

  // Sticker / stamp overlay state
  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(null);

  // Voiceover recording state (requested lazily inside Volume)
  const [isRecordingVoiceover, setIsRecordingVoiceover] = useState(false);
  const [voiceoverSeconds, setVoiceoverSeconds] = useState(0);
  const [voiceoverError, setVoiceoverError] = useState<string | null>(null);
  const voiceStreamRef = useRef<MediaStream | null>(null);
  const voiceRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceChunksRef = useRef<Blob[]>([]);
  const voiceTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Export progress state
  const [isExporting, setIsExporting] = useState(false);
  const [exportPct, setExportPct] = useState(0);
  const [exportStatus, setExportStatus] = useState('');
  const [exportError, setExportError] = useState<string | null>(null);

  const stageFrameRef = useRef<HTMLDivElement>(null);
  const textInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const musicAudioRef = useRef<HTMLAudioElement>(null);
  const voiceoverAudioRef = useRef<HTMLAudioElement>(null);

  const dragStateRef = useRef<
    | { kind: 'overlay'; overlayId: string }
    | { kind: 'sticker'; stickerId: string }
    | { kind: 'pan'; startX: number; startY: number; origPanX: number; origPanY: number }
    | null
  >(null);

  const effectiveTrimStart = Math.max(
    0,
    Math.min(editState.trimStart || 0, Math.max(0, mediaDuration - 0.5))
  );
  const effectiveTrimEnd =
    editState.trimEnd > effectiveTrimStart + 0.3 && editState.trimEnd <= mediaDuration
      ? editState.trimEnd
      : mediaDuration;

  // Multi-photo slideshow virtual clock in preview
  useEffect(() => {
    if (!isMultiSlideshow) return;
    const total = Math.max(3, (multiImageUrls?.length || 1) * 3);
    setMediaDuration(total);
    if (!isPlayingPreview) return;
    const interval = setInterval(() => {
      setCurrentTime((t) => {
        const next = t + 0.25;
        if (next >= total) {
          if (musicAudioRef.current && selectedSound?.audioUrl) {
            musicAudioRef.current.currentTime = Math.max(0, editState.musicTrimStart || 0);
          }
          if (voiceoverAudioRef.current && editState.voiceoverUrl) {
            voiceoverAudioRef.current.currentTime = 0;
          }
          return 0;
        }
        return next;
      });
    }, 250);
    return () => clearInterval(interval);
  }, [isMultiSlideshow, multiImageUrls?.length, isPlayingPreview]);

  // Initialize trimEnd when video duration loads
  useEffect(() => {
    if (mediaType === 'video' && mediaDuration > 0 && editState.trimEnd === 0) {
      onChangeEditState((prev) => ({
        ...prev,
        trimEnd: Number(mediaDuration.toFixed(1))
      }));
    }
  }, [mediaDuration, mediaType]);

  // Sync original video volume
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const vol = isPreviewMuted ? 0 : Math.max(0, Math.min(1, editState.originalVolume / 100));
    v.volume = vol;
    v.muted = vol === 0;
  }, [editState.originalVolume, isPreviewMuted, sourceUrl]);

  // Sync background music audio element
  useEffect(() => {
    const audio = musicAudioRef.current;
    if (!audio) return;

    if (!selectedSound?.audioUrl) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      return;
    }

    audio.src = selectedSound.audioUrl;
    audio.loop = true;
    audio.volume = isPreviewMuted ? 0 : Math.max(0, Math.min(1, editState.musicVolume / 100));
    audio.muted = isPreviewMuted || editState.musicVolume === 0;
    audio.currentTime = Math.max(0, editState.musicTrimStart || 0);

    if (isPlayingPreview) {
      audio.play().catch(() => {});
    }
  }, [selectedSound?.id, selectedSound?.audioUrl]);

  useEffect(() => {
    const audio = musicAudioRef.current;
    if (!audio || !selectedSound?.audioUrl) return;
    audio.volume = isPreviewMuted ? 0 : Math.max(0, Math.min(1, editState.musicVolume / 100));
    audio.muted = isPreviewMuted || editState.musicVolume === 0;
  }, [editState.musicVolume, isPreviewMuted, selectedSound?.audioUrl]);

  useEffect(() => {
    const audio = musicAudioRef.current;
    if (!audio || !selectedSound?.audioUrl) return;
    audio.currentTime = Math.max(0, editState.musicTrimStart || 0);
  }, [editState.musicTrimStart]);

  // Sync Voiceover audio element
  useEffect(() => {
    const vo = voiceoverAudioRef.current;
    if (!vo) return;
    if (!editState.voiceoverUrl) {
      vo.pause();
      vo.removeAttribute('src');
      vo.load();
      return;
    }
    vo.src = editState.voiceoverUrl;
    vo.loop = !isTimedMedia;
    vo.volume = isPreviewMuted ? 0 : Math.max(0, Math.min(1, (editState.voiceoverVolume ?? 100) / 100));
    vo.muted = isPreviewMuted || (editState.voiceoverVolume ?? 100) === 0;
    if (isPlayingPreview && !isRecordingVoiceover) {
      vo.play().catch(() => {});
    }
  }, [editState.voiceoverUrl]);

  useEffect(() => {
    const vo = voiceoverAudioRef.current;
    if (!vo || !editState.voiceoverUrl) return;
    vo.volume = isPreviewMuted ? 0 : Math.max(0, Math.min(1, (editState.voiceoverVolume ?? 100) / 100));
    vo.muted = isPreviewMuted || (editState.voiceoverVolume ?? 100) === 0;
  }, [editState.voiceoverVolume, isPreviewMuted, editState.voiceoverUrl]);

  useEffect(() => {
    const video = videoRef.current;
    const audio = musicAudioRef.current;
    const vo = voiceoverAudioRef.current;
    if (isPlayingPreview && !isRecordingVoiceover) {
      if (video && selectedSound?.audioUrl && audio) {
        const offsetInClip = Math.max(0, (video.currentTime || effectiveTrimStart) - effectiveTrimStart);
        const targetMusicTime = Math.max(0, (editState.musicTrimStart || 0) + offsetInClip);
        if (Math.abs(audio.currentTime - targetMusicTime) > 0.35) {
          audio.currentTime = targetMusicTime;
        }
      }
      video?.play().catch(() => {});
      if (selectedSound?.audioUrl) audio?.play().catch(() => {});
      if (editState.voiceoverUrl) vo?.play().catch(() => {});
    } else {
      video?.pause();
      audio?.pause();
      vo?.pause();
    }
  }, [isPlayingPreview, isRecordingVoiceover, selectedSound?.audioUrl, editState.voiceoverUrl]);

  // Cleanup audio and mic streams on unmount
  useEffect(() => {
    return () => {
      if (voiceTimerRef.current) clearInterval(voiceTimerRef.current);
      if (voiceRecorderRef.current && voiceRecorderRef.current.state !== 'inactive') {
        try {
          voiceRecorderRef.current.stop();
        } catch {}
      }
      voiceStreamRef.current = stopMediaStreamTracks(voiceStreamRef.current);
      musicAudioRef.current?.pause();
      voiceoverAudioRef.current?.pause();
      videoRef.current?.pause();
    };
  }, []);

  const syncVideoMetadata = useCallback((el: HTMLVideoElement | null) => {
    if (!el) return;
    const dur = el.duration;
    if (dur && isFinite(dur) && dur > 0) {
      setMediaDuration(Number(dur.toFixed(1)));
    }
    const vw = el.videoWidth;
    const vh = el.videoHeight;
    if (vw > 0 && vh > 0) {
      setMediaNaturalAspect(vw / vh);
    }
  }, []);

  useEffect(() => {
    setMediaNaturalAspect(null);
    const el = videoRef.current;
    if (el && mediaType === 'video' && !isMultiSlideshow) {
      if (el.readyState >= 1 || el.videoWidth > 0) {
        syncVideoMetadata(el);
      }
    }
  }, [sourceUrl, mediaType, isMultiSlideshow, syncVideoMetadata]);

  useEffect(() => {
    const el = stageFrameRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize((prev) =>
          Math.abs(prev.width - rect.width) < 1 && Math.abs(prev.height - rect.height) < 1
            ? prev
            : { width: rect.width, height: rect.height }
        );
      }
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(measure);
      observer.observe(el);
      return () => observer.disconnect();
    }
  }, [activeTool, editState.aspectRatio, isClipTrayCollapsed]);

  const handleVideoTimeUpdate = () => {
    const video = videoRef.current;
    if (!video) return;
    if (mediaNaturalAspect === null && video.videoWidth > 0 && video.videoHeight > 0) {
      syncVideoMetadata(video);
    }
    const t = video.currentTime;
    setCurrentTime(t);
    if (t < effectiveTrimStart) {
      video.currentTime = effectiveTrimStart;
    } else if (t >= effectiveTrimEnd) {
      video.currentTime = effectiveTrimStart;
      if (musicAudioRef.current && selectedSound?.audioUrl) {
        musicAudioRef.current.currentTime = Math.max(0, editState.musicTrimStart || 0);
      }
      if (voiceoverAudioRef.current && editState.voiceoverUrl) {
        voiceoverAudioRef.current.currentTime = 0;
        if (isPlayingPreview) voiceoverAudioRef.current.play().catch(() => {});
      }
      if (isPlayingPreview) {
        video.play().catch(() => {});
      }
    }
  };

  // Voiceover recording controls (lazy microphone prompt)
  const handleStartVoiceover = async () => {
    setVoiceoverError(null);
    if (isRecordingVoiceover) return;

    const micRes = await requestMicrophoneAudioOnlyStream();
    if (!micRes.stream) {
      setVoiceoverError(
        micRes.warning ||
          'Microphone permission is required to record voiceover narration.'
      );
      return;
    }

    voiceStreamRef.current = micRes.stream;
    voiceChunksRef.current = [];
    setIsPlayingPreview(true);
    if (videoRef.current) {
      videoRef.current.currentTime = effectiveTrimStart;
      videoRef.current.play().catch(() => {});
    }

    try {
      const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
      const mime = candidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
      const recorder = mime
        ? new MediaRecorder(micRes.stream, { mimeType: mime })
        : new MediaRecorder(micRes.stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) voiceChunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        const blob = new Blob(voiceChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const url = URL.createObjectURL(blob);
        voiceStreamRef.current = stopMediaStreamTracks(voiceStreamRef.current);
        if (voiceTimerRef.current) {
          clearInterval(voiceTimerRef.current);
          voiceTimerRef.current = null;
        }
        setIsRecordingVoiceover(false);
        commitEditChange((prev) => ({
          ...prev,
          voiceoverUrl: url,
          voiceoverVolume: prev.voiceoverVolume ?? 100
        }));
      };

      recorder.start(150);
      voiceRecorderRef.current = recorder;
      setVoiceoverSeconds(0);
      setIsRecordingVoiceover(true);
      voiceTimerRef.current = setInterval(() => {
        setVoiceoverSeconds((s) => {
          if (s >= 59) {
            handleStopVoiceover();
            return 60;
          }
          return s + 1;
        });
      }, 1000);
    } catch {
      voiceStreamRef.current = stopMediaStreamTracks(voiceStreamRef.current);
      setVoiceoverError('Audio recording is not supported in this browser.');
    }
  };

  const handleStopVoiceover = () => {
    if (voiceRecorderRef.current && voiceRecorderRef.current.state !== 'inactive') {
      try {
        voiceRecorderRef.current.stop();
      } catch {}
    } else {
      voiceStreamRef.current = stopMediaStreamTracks(voiceStreamRef.current);
      if (voiceTimerRef.current) {
        clearInterval(voiceTimerRef.current);
        voiceTimerRef.current = null;
      }
      setIsRecordingVoiceover(false);
    }
  };

  // Pointer drag handlers for text, stickers, and crop pan
  const handleStagePointerDown = (e: React.PointerEvent) => {
    if (activeTool !== 'crop') {
      setSelectedOverlayId(null);
      setSelectedStickerId(null);
      return;
    }
    beginContinuousGesture();
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    dragStateRef.current = {
      kind: 'pan',
      startX: e.clientX,
      startY: e.clientY,
      origPanX: editState.panX,
      origPanY: editState.panY
    };
  };

  const handleOverlayPointerDown = (overlayId: string, e: React.PointerEvent) => {
    e.stopPropagation();
    beginContinuousGesture();
    setSelectedOverlayId(overlayId);
    setSelectedStickerId(null);
    setActiveTool('text');
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    dragStateRef.current = { kind: 'overlay', overlayId };
  };

  const handleStickerPointerDown = (stickerId: string, e: React.PointerEvent) => {
    e.stopPropagation();
    beginContinuousGesture();
    setSelectedStickerId(stickerId);
    setSelectedOverlayId(null);
    setActiveTool('effects');
    setEffectsSubTab('stamps');
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    dragStateRef.current = { kind: 'sticker', stickerId };
  };

  const handleStagePointerMove = (e: React.PointerEvent) => {
    const drag = dragStateRef.current;
    const box = stageFrameRef.current;
    if (!drag || !box) return;
    const rect = box.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    if (drag.kind === 'overlay') {
      const nextX = Math.max(8, Math.min(92, ((e.clientX - rect.left) / rect.width) * 100));
      const nextY = Math.max(8, Math.min(92, ((e.clientY - rect.top) / rect.height) * 100));
      onChangeEditState((prev) => ({
        ...prev,
        textOverlays: prev.textOverlays.map((ov) =>
          ov.id === drag.overlayId ? { ...ov, x: Math.round(nextX), y: Math.round(nextY) } : ov
        )
      }));
    } else if (drag.kind === 'sticker') {
      const nextX = Math.max(10, Math.min(90, ((e.clientX - rect.left) / rect.width) * 100));
      const nextY = Math.max(10, Math.min(90, ((e.clientY - rect.top) / rect.height) * 100));
      onChangeEditState((prev) => ({
        ...prev,
        stickerOverlays: (prev.stickerOverlays || []).map((st) =>
          st.id === drag.stickerId ? { ...st, x: Math.round(nextX), y: Math.round(nextY) } : st
        )
      }));
    } else if (drag.kind === 'pan') {
      const dx = (e.clientX - drag.startX) / (rect.width * 0.5);
      const dy = (e.clientY - drag.startY) / (rect.height * 0.5);
      const panX = Math.max(-1, Math.min(1, Number((drag.origPanX + dx).toFixed(2))));
      const panY = Math.max(-1, Math.min(1, Number((drag.origPanY + dy).toFixed(2))));
      onChangeEditState((prev) => ({ ...prev, panX, panY }));
    }
  };

  const handleStagePointerUp = () => {
    if (dragStateRef.current) {
      dragStateRef.current = null;
      endContinuousGesture();
    }
  };

  const handleAddTextOverlay = () => {
    const clean = newOverlayText.trim();
    if (!clean) return;
    const newOverlay: StudioTextOverlay = {
      id: `txt_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      text: clean.slice(0, 60),
      color: newOverlayColor,
      size: newOverlaySize,
      fontFamily: newOverlayFont,
      x: 50,
      y: 26 + ((editState.textOverlays.length * 14) % 48),
      startTime: 0,
      endTime: isTimedMedia ? Number(mediaDuration.toFixed(1)) : 0
    };
    commitEditChange((prev) => ({
      ...prev,
      textOverlays: [...prev.textOverlays, newOverlay]
    }));
    setSelectedOverlayId(newOverlay.id);
    setNewOverlayText('');
  };

  const handleRemoveOverlay = (id: string) => {
    commitEditChange((prev) => ({
      ...prev,
      textOverlays: prev.textOverlays.filter((o) => o.id !== id)
    }));
    if (selectedOverlayId === id) setSelectedOverlayId(null);
  };

  const handleAddSticker = (stickerId: StudioStickerKind) => {
    const preset = STUDIO_STICKER_PRESETS.find((s) => s.id === stickerId);
    if (!preset) return;
    const nextSticker: StudioStickerOverlay = {
      id: `stk_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      stickerId: preset.id,
      label: preset.label,
      x: 50,
      y: 35 + (((editState.stickerOverlays?.length || 0) * 12) % 36),
      size: 1,
      rotation: -4 + (((editState.stickerOverlays?.length || 0) % 3) * 4),
      startTime: 0,
      endTime: isTimedMedia ? Number(mediaDuration.toFixed(1)) : 0
    };
    commitEditChange((prev) => ({
      ...prev,
      stickerOverlays: [...(prev.stickerOverlays || []), nextSticker]
    }));
    setSelectedStickerId(nextSticker.id);
  };

  const handleRemoveSticker = (id: string) => {
    commitEditChange((prev) => ({
      ...prev,
      stickerOverlays: (prev.stickerOverlays || []).filter((s) => s.id !== id)
    }));
    if (selectedStickerId === id) setSelectedStickerId(null);
  };

  const runExport = async (): Promise<MediaExportResult> => {
    if (isMultiSlideshow && multiImageUrls && multiImageUrls.length > 1) {
      setExportStatus('Compiling photo reel...');
      setExportPct(10);
      const exported = await exportMultiPhotoSlideshow(multiImageUrls, editState, {
        secondsPerSlide: 3,
        musicUrl: selectedSound?.audioUrl,
        onProgress: (pct) => setExportPct(pct)
      });
      const exportedUrl = URL.createObjectURL(exported.blob);
      return {
        mediaUrl: exportedUrl,
        thumbnailDataUrl: exported.thumbnailDataUrl,
        durationSeconds: exported.durationSeconds,
        mediaType: 'video',
        editorBakedAudio: Boolean(exported.bakedAudio)
      };
    }

    if (mediaType === 'image') {
      const needsImageBake = hasNonTrivialEdits(editState, false, 0);
      if (!needsImageBake && !editState.voiceoverUrl && !selectedSound?.audioUrl) {
        return {
          mediaUrl: sourceUrl,
          thumbnailDataUrl: sourceUrl,
          durationSeconds: 5,
          mediaType: 'image',
          editorBakedAudio: false
        };
      }
      if (editState.voiceoverUrl) {
        setExportStatus('Mixing photo & voiceover...');
        setExportPct(12);
        const exported = await exportMultiPhotoSlideshow([sourceUrl], editState, {
          secondsPerSlide: 5,
          musicUrl: selectedSound?.audioUrl,
          onProgress: (pct) => setExportPct(pct)
        });
        const exportedUrl = URL.createObjectURL(exported.blob);
        return {
          mediaUrl: exportedUrl,
          thumbnailDataUrl: exported.thumbnailDataUrl,
          durationSeconds: exported.durationSeconds,
          mediaType: 'video',
          editorBakedAudio: Boolean(exported.bakedAudio)
        };
      }

      setExportStatus('Rendering edited photo...');
      setExportPct(55);
      const blob = await exportEditedImage(sourceUrl, editState);
      const exportedUrl = URL.createObjectURL(blob);
      setExportPct(100);
      return {
        mediaUrl: exportedUrl,
        thumbnailDataUrl: exportedUrl,
        durationSeconds: 5,
        mediaType: 'image',
        editorBakedAudio: false
      };
    }

    setExportStatus(
      hasNonTrivialEdits(editState, Boolean(selectedSound?.audioUrl), mediaDuration)
        ? 'Applying edits...'
        : 'Preparing preview...'
    );
    setExportPct(8);

    const exported = await exportEditedVideo(sourceUrl, editState, {
      musicUrl: selectedSound?.audioUrl,
      durationHint: mediaDuration,
      onProgress: (pct) => setExportPct(pct)
    });

    const exportedUrl = URL.createObjectURL(exported.blob);
    let thumb = exported.thumbnailDataUrl;
    if (!thumb) {
      thumb = await captureFrameDataUrl(exportedUrl, 'video', 0.25).catch(() => undefined);
    }

    return {
      mediaUrl: exportedUrl,
      thumbnailDataUrl: thumb,
      durationSeconds: exported.durationSeconds,
      mediaType: 'video',
      editorBakedAudio: Boolean(exported.bakedAudio)
    };
  };

  const handleNext = async () => {
    if (isExporting) return;
    setExportError(null);
    setShowSettingsSheet(false);
    setShowShareSheet(false);
    setIsExporting(true);
    setExportPct(5);
    videoRef.current?.pause();
    musicAudioRef.current?.pause();
    voiceoverAudioRef.current?.pause();
    setIsPlayingPreview(false);

    try {
      const result = await runExport();
      setIsExporting(false);
      onContinueToPublish(result);
    } catch (err: any) {
      setIsExporting(false);
      setExportError(err?.message || 'Could not apply edits to media. Please try again.');
    }
  };

  const handleYourStory = async () => {
    setExportError(null);
    setShowSettingsSheet(false);
    setShowShareSheet(false);
    setIsExporting(true);
    setExportPct(5);
    videoRef.current?.pause();
    musicAudioRef.current?.pause();
    voiceoverAudioRef.current?.pause();
    setIsPlayingPreview(false);

    try {
      const result = await runExport();
      setIsExporting(false);
      if (onPublishToStory) {
        await onPublishToStory(result);
      } else {
        onContinueToPublish(result);
      }
    } catch (err: any) {
      setIsExporting(false);
      setExportError(err?.message || 'Could not prepare story media. Please try again.');
    }
  };

  const handleShareOrDownload = async (mode: 'share' | 'download') => {
    setExportError(null);
    setShowShareSheet(false);
    setIsExporting(true);
    setExportPct(5);
    videoRef.current?.pause();
    musicAudioRef.current?.pause();
    voiceoverAudioRef.current?.pause();
    setIsPlayingPreview(false);

    try {
      const result = await runExport();
      const resp = await fetch(result.mediaUrl);
      const blob = await resp.blob();
      const ext = result.mediaType === 'image' ? 'jpg' : 'webm';
      const fileName = `creatorx-edit-${Date.now()}.${ext}`;
      const mime = blob.type || (result.mediaType === 'image' ? 'image/jpeg' : 'video/webm');

      if (mode === 'share' && typeof navigator !== 'undefined' && navigator.share) {
        const file = new File([blob], fileName, { type: mime });
        const canShareFiles =
          typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });
        setIsExporting(false);
        if (canShareFiles) {
          await navigator.share({
            title: 'Creator X',
            files: [file]
          });
          return;
        }
      }

      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 2500);
      setIsExporting(false);
    } catch (err: any) {
      setIsExporting(false);
      if (err?.name !== 'AbortError') {
        setExportError(err?.message || 'Could not export media right now.');
      }
    }
  };

  const handleResetAllEdits = () => {
    commitEditChange(() => ({
      ...DEFAULT_MEDIA_EDIT_STATE,
      trimStart: 0,
      trimEnd: mediaType === 'video' ? Number(mediaDuration.toFixed(1)) : 0
    }));
    setSelectedOverlayId(null);
    setSelectedStickerId(null);
    setShowSettingsSheet(false);
  };

  const previewCssFilter = computeCanvasFilterString(editState);
  const previewCssTransform = [
    `translate(${editState.panX * 20}%, ${editState.panY * 20}%)`,
    `scale(${editState.zoom})`,
    `rotate(${editState.rotation}deg)`,
    `scaleX(${editState.flipH ? -1 : 1})`,
    `scaleY(${editState.flipV ? -1 : 1})`
  ].join(' ');

  const isDefaultFraming =
    editState.aspectRatio === '9:16' &&
    editState.zoom === 1 &&
    editState.panX === 0 &&
    editState.panY === 0;

  const aspectClass =
    editState.aspectRatio === '1:1'
      ? 'aspect-square w-full md:max-w-[460px] max-h-full'
      : editState.aspectRatio === '16:9'
      ? 'aspect-video w-full md:max-w-[560px] max-h-full'
      : 'w-full h-full md:max-w-[480px]';

  const stageAspect =
    stageSize.width > 0 && stageSize.height > 0
      ? stageSize.width / stageSize.height
      : editState.aspectRatio === '1:1'
      ? 1
      : editState.aspectRatio === '16:9'
      ? 16 / 9
      : 0.62;

  const isQuarterTurn = editState.rotation === 90 || editState.rotation === 270;
  const effectiveMediaAspect =
    mediaNaturalAspect !== null && mediaNaturalAspect > 0
      ? isQuarterTurn
        ? 1 / mediaNaturalAspect
        : mediaNaturalAspect
      : null;

  // Guarantee full preview width (zero horizontal letterboxing) across portrait & landscape videos without stretching
  const shouldCoverStage =
    !isDefaultFraming ||
    (effectiveMediaAspect !== null
      ? effectiveMediaAspect <= stageAspect + 0.02
      : mediaType === 'video' && !isMultiSlideshow);

  const mediaObjectFitClass = shouldCoverStage ? 'object-cover' : 'object-contain';

  const currentSlideIdx = isMultiSlideshow
    ? Math.min(multiImageUrls!.length - 1, Math.floor(currentTime / 3))
    : 0;
  const activeVisualUrl = isMultiSlideshow ? multiImageUrls![currentSlideIdx] : sourceUrl;

  const isStudioToolActive =
    activeTool === 'studio' ||
    activeTool === 'trim' ||
    activeTool === 'volume' ||
    activeTool === 'rotate' ||
    activeTool === 'ai';

  const hasStudioEdits =
    hasAcceptedRestyle ||
    editState.rotation !== 0 ||
    editState.flipH ||
    editState.flipV ||
    editState.trimStart > 0 ||
    (editState.trimEnd > 0 && editState.trimEnd < mediaDuration) ||
    Boolean(editState.voiceoverUrl) ||
    editState.originalVolume !== 100;

  // Exact 6 right-side tools in Screenshot 2 order:
  // 1. Share  2. Media/editing tool  3. Text (Aa)  4. Stickers  5. Filters/effects  6. Crop/resize
  const rightRailTools: {
    id: 'share' | 'studio' | 'text' | 'effects' | 'filters' | 'crop';
    label: string;
    icon: React.ReactNode;
    isActive: boolean;
    activeDot?: boolean;
    onClick: () => void;
  }[] = [
    {
      id: 'share',
      label: 'Share',
      isActive: showShareSheet,
      onClick: () => {
        setShowSettingsSheet(false);
        setShowShareSheet((prev) => !prev);
      },
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="w-[22px] h-[22px]">
          <path d="M14 5l7 7-7 7" />
          <path d="M21 12H10.5C6.36 12 3 15.1 3 19c.6-4.5 3.6-7.2 7.8-7.2H14V5z" />
        </svg>
      )
    },
    {
      id: 'studio',
      label: 'Edit tools',
      isActive: isStudioToolActive,
      activeDot: hasStudioEdits,
      onClick: () => {
        setShowShareSheet(false);
        setShowSettingsSheet(false);
        if (isStudioToolActive) {
          setActiveTool(null);
        } else {
          setStudioSubTab(mediaType === 'video' && !isMultiSlideshow ? 'trim' : 'volume');
          setActiveTool('studio');
        }
      },
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="w-[22px] h-[22px]">
          <rect x="6.5" y="4" width="13.5" height="13.5" rx="2.8" />
          <path d="M4 8.5v9.2A2.3 2.3 0 0 0 6.3 20h9.2" />
          <path d="M11.6 8.3l4.2 2.45-4.2 2.45V8.3z" fill="currentColor" stroke="none" />
        </svg>
      )
    },
    {
      id: 'text',
      label: 'Text',
      isActive: activeTool === 'text',
      activeDot: editState.textOverlays.length > 0,
      onClick: () => {
        setShowShareSheet(false);
        setShowSettingsSheet(false);
        setActiveTool((prev) => (prev === 'text' ? null : 'text'));
      },
      icon: <span className="text-[19px] font-semibold leading-none tracking-tight">Aa</span>
    },
    {
      id: 'effects',
      label: 'Stickers',
      isActive: activeTool === 'effects',
      activeDot: (editState.stickerOverlays?.length || 0) > 0,
      onClick: () => {
        setShowShareSheet(false);
        setShowSettingsSheet(false);
        setEffectsSubTab('stamps');
        setActiveTool((prev) => (prev === 'effects' ? null : 'effects'));
      },
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="w-[22px] h-[22px]">
          <path d="M14.5 20H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v7.5L14.5 20z" />
          <path d="M14.5 20v-4.5a1 1 0 0 1 1-1H20" />
          <circle cx="9.5" cy="10" r="1" fill="currentColor" stroke="none" />
          <circle cx="14.5" cy="10" r="1" fill="currentColor" stroke="none" />
          <path d="M9.5 13.5c.8 1 1.6 1.5 2.5 1.5s1.7-.5 2.5-1.5" />
        </svg>
      )
    },
    {
      id: 'filters',
      label: 'Filters',
      isActive: activeTool === 'filters',
      activeDot: editState.filterPreset !== 'natural',
      onClick: () => {
        setShowShareSheet(false);
        setShowSettingsSheet(false);
        setActiveTool((prev) => (prev === 'filters' ? null : 'filters'));
      },
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="w-[22px] h-[22px]">
          <circle cx="12" cy="8.2" r="4.4" />
          <circle cx="8.2" cy="14.9" r="4.4" />
          <circle cx="15.8" cy="14.9" r="4.4" />
        </svg>
      )
    },
    {
      id: 'crop',
      label: 'Crop',
      isActive: activeTool === 'crop',
      activeDot: editState.aspectRatio !== '9:16' || editState.zoom > 1,
      onClick: () => {
        setShowShareSheet(false);
        setShowSettingsSheet(false);
        setActiveTool((prev) => (prev === 'crop' ? null : 'crop'));
      },
      icon: <Crop className="w-[21px] h-[21px] stroke-[1.75]" />
    }
  ];

  const allToolLabels: Record<EditorTool, string> = {
    music: 'Add sound',
    studio: 'Studio Tools',
    filters: 'Filters',
    ai: 'AI Edit',
    effects: 'Stickers & Effects',
    crop: 'Crop & Framing',
    rotate: 'Rotate & Flip',
    text: 'Text Overlay',
    trim: 'Trim Clip',
    volume: 'Audio & Voiceover'
  };

  const selectedOverlay = editState.textOverlays.find((o) => o.id === selectedOverlayId) || null;
  const selectedSticker = (editState.stickerOverlays || []).find((s) => s.id === selectedStickerId) || null;

  const openTextComposerFromCanvas = () => {
    setActiveTool('text');
    setTimeout(() => textInputRef.current?.focus(), 60);
  };

  const activeStudioSection =
    activeTool === 'trim' || activeTool === 'volume' || activeTool === 'rotate' || activeTool === 'ai'
      ? activeTool
      : activeTool === 'studio'
      ? studioSubTab
      : null;

  return (
    <div className="fixed inset-0 z-50 bg-[#000000] text-[#FFFFFF] flex flex-col overflow-hidden select-none">
      <audio
        ref={musicAudioRef}
        crossOrigin="anonymous"
        preload="auto"
        onLoadedMetadata={(e) => {
          const trimStart = Math.max(0, editState.musicTrimStart || 0);
          if (trimStart > 0 && Math.abs(e.currentTarget.currentTime - trimStart) > 0.4) {
            try {
              e.currentTarget.currentTime = trimStart;
            } catch {
              // ignore unseekable state
            }
          }
        }}
        className="hidden"
      />
      <audio ref={voiceoverAudioRef} className="hidden" />

      {/* TOP NAVIGATION: Minimal Back | Refined Add Sound | Settings */}
      <header className="px-3 pt-safe py-2 bg-[#000000] flex items-center justify-between gap-2 shrink-0 z-30">
        <button
          type="button"
          onClick={onBack}
          disabled={isExporting}
          className="min-w-[44px] min-h-[44px] -ml-1.5 rounded-full hover:bg-white/[0.08] flex items-center justify-center text-white/90 hover:text-white cursor-pointer disabled:opacity-40 transition-colors"
          aria-label="Back to gallery"
        >
          <ChevronLeft className="w-6 h-6 stroke-[1.75]" />
        </button>

        {/* Centered Refined Add sound trigger */}
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={() => {
              if (selectedSound) {
                setActiveTool((prev) => (prev === 'music' ? null : 'music'));
              } else {
                onOpenMusicLibrary();
              }
            }}
            className={`min-h-[38px] px-4 rounded-full border text-[13.5px] font-medium tracking-[-0.01em] flex items-center gap-2 max-w-[230px] cursor-pointer transition-colors ${
              selectedSound
                ? 'bg-white/[0.11] border-[#2463EB]/60 text-white hover:bg-white/[0.16]'
                : 'bg-white/[0.07] border-white/[0.09] text-white/95 hover:bg-white/[0.13]'
            }`}
            aria-label={selectedSound ? `Sound: ${selectedSound.title}` : 'Add sound'}
          >
            <Music className={`w-3.5 h-3.5 shrink-0 ${selectedSound ? 'text-[#2463EB]' : 'text-white/85'}`} />
            <span className="truncate">
              {selectedSound ? selectedSound.title : 'Add sound'}
            </span>
          </button>
          {selectedSound && (
            <button
              type="button"
              onClick={onClearSound}
              className="w-8 h-8 rounded-full bg-white/[0.07] border border-white/[0.08] hover:bg-white/[0.15] text-white/80 hover:text-white flex items-center justify-center cursor-pointer shrink-0 transition-colors"
              aria-label="Remove sound"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            setShowShareSheet(false);
            setShowSettingsSheet((prev) => !prev);
          }}
          disabled={isExporting}
          className="min-w-[44px] min-h-[44px] -mr-1.5 rounded-full hover:bg-white/[0.08] flex items-center justify-center text-white/90 hover:text-white cursor-pointer disabled:opacity-40 transition-colors"
          aria-label="Editor settings"
        >
          <Settings className="w-[21px] h-[21px] stroke-[1.75]" />
        </button>
      </header>

      {/* CENTER: Full-Width Immersive Editing Canvas + Clean Right-Edge Tool Rail */}
      <div className="relative flex-1 min-h-0 w-full flex flex-col items-center justify-center px-0 bg-[#000000] overflow-hidden">
        {exportError && !activeTool && (
          <div className="absolute top-3 inset-x-4 z-30 mx-auto max-w-md py-2 px-3 rounded-lg bg-[#111216]/95 border border-[#E32636]/50 backdrop-blur-md text-xs text-white flex items-center gap-2 shadow-xl">
            <AlertCircle className="w-4 h-4 text-[#E32636] shrink-0" />
            <span className="flex-1">{exportError}</span>
            <button
              type="button"
              onClick={() => setExportError(null)}
              className="min-w-[32px] min-h-[32px] flex items-center justify-center text-white/60 hover:text-white cursor-pointer"
              aria-label="Dismiss error"
            >
              ×
            </button>
          </div>
        )}

        {autoCutNotice && !exportError && !activeTool && (
          <div className="absolute top-2.5 inset-x-14 z-20 mx-auto max-w-xs py-1 px-3 rounded-full bg-[#111216]/85 backdrop-blur-md border border-white/12 text-[11px] font-medium text-white flex items-center justify-between gap-2 shadow-lg">
            <div className="flex items-center gap-1.5 min-w-0">
              <Sparkles className="w-3.5 h-3.5 text-[#2463EB] shrink-0" />
              <span className="truncate">{autoCutNotice}</span>
            </div>
            {onDismissAutoCutNotice && (
              <button
                type="button"
                onClick={onDismissAutoCutNotice}
                className="text-white/60 hover:text-white px-1 cursor-pointer shrink-0"
                aria-label="Dismiss AutoCut notice"
              >
                ×
              </button>
            )}
          </div>
        )}

        {/* Playback & Mute Overlay Controls (top-left of canvas) */}
        {(isTimedMedia || Boolean(selectedSound?.audioUrl) || Boolean(editState.voiceoverUrl)) && (
          <div className="absolute top-3 left-3 z-20 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsPlayingPreview((p) => !p)}
              className="w-9 h-9 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-md text-white/90 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
              aria-label={isPlayingPreview ? 'Pause preview' : 'Play preview'}
            >
              {isPlayingPreview ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
            </button>
            <button
              type="button"
              onClick={() => setIsPreviewMuted((m) => !m)}
              className="w-9 h-9 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-md text-white/90 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
              aria-label={isPreviewMuted ? 'Unmute preview' : 'Mute preview'}
            >
              {isPreviewMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
            {isMultiSlideshow && (
              <span className="px-2 py-0.5 rounded-md bg-black/55 backdrop-blur-md text-[11px] font-medium tabular-nums text-white/90">
                {currentSlideIdx + 1}/{multiImageUrls!.length}
              </span>
            )}
          </div>
        )}

        {/* RIGHT-EDGE VERTICAL TOOL RAIL (Clean unboxed icons, consistent optical alignment) */}
        <aside
          className="absolute right-2 top-3 z-25 flex flex-col items-center gap-2 py-1"
          aria-label="Editing tools"
        >
          {rightRailTools.map((tool) => (
            <button
              key={tool.id}
              type="button"
              onClick={tool.onClick}
              className={`relative min-w-[44px] min-h-[44px] rounded-lg flex items-center justify-center cursor-pointer transition-all duration-150 drop-shadow-[0_1px_5px_rgba(0,0,0,0.85)] ${
                tool.isActive
                  ? 'text-[#2463EB]'
                  : 'bg-transparent text-white/90 hover:text-white'
              }`}
              aria-label={tool.label}
              aria-pressed={tool.isActive}
              title={tool.label}
            >
              {tool.icon}
              {tool.isActive && (
                <span className="absolute right-0.5 top-1/2 -translate-y-1/2 w-[2.5px] h-4 rounded-full bg-[#2463EB]" />
              )}
              {tool.activeDot && !tool.isActive && (
                <span className="absolute top-2 right-2 w-1.5 h-1.5 rounded-full bg-[#2463EB]" />
              )}
            </button>
          ))}
        </aside>

        <div
          ref={stageFrameRef}
          onPointerDown={handleStagePointerDown}
          onPointerMove={handleStagePointerMove}
          onPointerUp={handleStagePointerUp}
          onPointerCancel={handleStagePointerUp}
          className={`relative overflow-hidden rounded-xl md:rounded-2xl bg-black flex items-center justify-center touch-none ${aspectClass}`}
        >
          {mediaType === 'video' && !isMultiSlideshow ? (
            <video
              ref={videoRef}
              src={sourceUrl}
              playsInline
              autoPlay
              loop={false}
              preload="auto"
              onLoadedMetadata={(e) => syncVideoMetadata(e.currentTarget)}
              onLoadedData={(e) => syncVideoMetadata(e.currentTarget)}
              onCanPlay={(e) => syncVideoMetadata(e.currentTarget)}
              onResize={(e) => syncVideoMetadata(e.currentTarget)}
              onTimeUpdate={handleVideoTimeUpdate}
              style={{
                filter: previewCssFilter,
                transform: previewCssTransform
              }}
              className={`w-full h-full ${mediaObjectFitClass} pointer-events-none transition-transform duration-75`}
            />
          ) : (
            <img
              src={activeVisualUrl}
              alt="Editing studio preview"
              onLoad={(e) => {
                const nw = e.currentTarget.naturalWidth;
                const nh = e.currentTarget.naturalHeight;
                if (nw > 0 && nh > 0) {
                  setMediaNaturalAspect(nw / nh);
                }
              }}
              style={{
                filter: previewCssFilter,
                transform: previewCssTransform
              }}
              className={`w-full h-full ${mediaObjectFitClass} pointer-events-none transition-transform duration-75`}
            />
          )}

          {/* Centered "Tap to add text" Prompt */}
          {editState.textOverlays.length === 0 && !activeTool && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openTextComposerFromCanvas();
              }}
              className="absolute inset-0 z-10 flex items-center justify-center bg-transparent cursor-pointer focus:outline-none"
              aria-label="Tap to add text"
            >
              <span className="px-4 py-2 text-[15px] font-medium tracking-wide text-white/80 drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
                Tap to add text
              </span>
            </button>
          )}

          {/* Sticker / Visual Stamp Overlays */}
          {(editState.stickerOverlays || []).map((st) => {
            if (!isOverlayActiveAtTime(st, currentTime, isTimedMedia)) return null;
            const preset =
              STUDIO_STICKER_PRESETS.find((p) => p.id === st.stickerId) || STUDIO_STICKER_PRESETS[0];
            const isSelected = selectedStickerId === st.id;
            return (
              <div
                key={st.id}
                onPointerDown={(e) => handleStickerPointerDown(st.id, e)}
                style={{
                  left: `${st.x}%`,
                  top: `${st.y}%`,
                  backgroundColor: preset.bgColor,
                  color: preset.textColor,
                  transform: `translate(-50%, -50%) scale(${st.size || 1}) rotate(${st.rotation || 0}deg)`
                }}
                className={`absolute z-15 px-3 py-1.5 rounded-lg font-bold text-[11px] tracking-wider uppercase shadow-lg flex items-center gap-1.5 whitespace-nowrap cursor-grab active:cursor-grabbing touch-none ${
                  isSelected ? 'ring-1 ring-[#2463EB] ring-offset-2 ring-offset-black' : ''
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: preset.accentColor }}
                />
                <span>{st.label}</span>
              </div>
            );
          })}

          {/* Draggable Text Overlays */}
          {editState.textOverlays.map((ov) => {
            if (!isOverlayActiveAtTime(ov, currentTime, isTimedMedia)) return null;
            const isSelected = selectedOverlayId === ov.id;
            return (
              <div
                key={ov.id}
                onPointerDown={(e) => handleOverlayPointerDown(ov.id, e)}
                style={{
                  left: `${ov.x}%`,
                  top: `${ov.y}%`,
                  color: ov.color,
                  fontFamily: OVERLAY_FONT_CSS[ov.fontFamily || 'sans'],
                  fontSize: `${Math.max(14, Math.round(ov.size * 0.72))}px`,
                  textShadow:
                    ov.color === '#000000'
                      ? '0 1px 4px rgba(255,255,255,0.85)'
                      : '0 2px 6px rgba(0,0,0,0.8)'
                }}
                className={`absolute z-15 -translate-x-1/2 -translate-y-1/2 font-bold whitespace-nowrap cursor-grab active:cursor-grabbing px-2 py-0.5 rounded-md touch-none ${
                  isSelected ? 'ring-1 ring-[#2463EB]/90 bg-black/25 backdrop-blur-[1px]' : ''
                }`}
              >
                {ov.text}
              </div>
            );
          })}

          {activeTool === 'crop' && (
            <div className="absolute inset-0 pointer-events-none border border-white/45 flex items-end justify-center pb-2.5">
              <span className="px-2.5 py-0.5 rounded-md bg-black/65 backdrop-blur-sm text-white/90 text-[11px] font-medium tracking-tight">
                Drag to pan · {editState.aspectRatio}
              </span>
            </div>
          )}
        </div>

        {isTimedMedia && !activeTool && (
          <div className="absolute bottom-2 left-3 z-20 px-2 py-0.5 rounded bg-black/45 backdrop-blur-sm text-[11px] font-medium tabular-nums text-white/85">
            {formatTime(currentTime)} /{' '}
            {formatTime(isMultiSlideshow ? mediaDuration : effectiveTrimEnd - effectiveTrimStart)}
          </div>
        )}
      </div>

      {/* ACTIVE TOOL DRAWER (Minimalist studio drawer with hairline borders & smooth entrance) */}
      {activeTool && (
        <div className="bg-[#111216]/95 backdrop-blur-xl text-[#FFFFFF] border-t border-white/[0.08] rounded-t-2xl w-full max-h-[46vh] flex flex-col shrink-0 z-30 animate-cx-sheet-up">
          <div className="px-4 py-2.5 border-b border-white/[0.07] flex items-center justify-between gap-2 shrink-0">
            {activeStudioSection ? (
              <div className="flex items-center gap-5 overflow-x-auto no-scrollbar">
                {(
                  [
                    ...(mediaType === 'video' && !isMultiSlideshow
                      ? [{ id: 'trim' as const, label: 'Trim' }]
                      : []),
                    { id: 'volume' as const, label: 'Audio' },
                    { id: 'rotate' as const, label: 'Rotate' },
                    { id: 'ai' as const, label: 'AI Edit' }
                  ]
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setStudioSubTab(tab.id);
                      setActiveTool('studio');
                    }}
                    className={`pb-1.5 -mb-2.5 border-b-2 text-xs cursor-pointer whitespace-nowrap transition-colors ${
                      activeStudioSection === tab.id
                        ? 'border-[#2463EB] text-white font-semibold'
                        : 'border-transparent text-white/55 hover:text-white/90 font-medium'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            ) : (
              <span className="text-xs font-semibold tracking-[-0.01em] text-white">
                {allToolLabels[activeTool]}
              </span>
            )}
            <button
              type="button"
              onClick={() => setActiveTool(null)}
              className="min-h-[32px] px-2.5 py-1 rounded-md hover:bg-white/[0.08] text-xs font-medium text-white/85 hover:text-white flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
            >
              <ChevronDown className="w-3.5 h-3.5 text-white/65" />
              <span>Done</span>
            </button>
          </div>

          {exportError && (
            <div className="mx-4 mt-2.5 py-2 px-3 rounded-lg bg-[#E32636]/12 border border-[#E32636]/35 text-xs text-white flex items-center gap-2 shrink-0">
              <AlertCircle className="w-4 h-4 text-[#E32636] shrink-0" />
              <span className="flex-1">{exportError}</span>
            </div>
          )}

          <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-4">
            {/* 1. MUSIC */}
            {activeTool === 'music' && (
              <div className="space-y-4">
                <div className="pb-3 border-b border-white/[0.07] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Music className="w-4 h-4 text-[#2463EB] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-white truncate">
                        {selectedSound ? selectedSound.title : 'No Background Track'}
                      </p>
                      <p className="text-[11px] text-white/55 truncate mt-0.5 tabular-nums">
                        {selectedSound
                          ? `${selectedSound.artist} · ${formatTime(selectedSound.durationSeconds || 30)}${
                              selectedSound.sourceType === 'epidemic_sound' ? ' · Epidemic Sound' : ''
                            }`
                          : 'Choose music or original audio'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {selectedSound && (
                      <button
                        type="button"
                        onClick={onClearSound}
                        className="px-2.5 py-1.5 rounded-md border border-white/12 hover:bg-white/[0.08] text-xs font-medium text-white/80 hover:text-white cursor-pointer transition-colors"
                      >
                        Remove
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onOpenMusicLibrary}
                      className="px-3 py-1.5 rounded-md bg-[#2463EB] hover:bg-[#1d54d4] text-white text-xs font-medium cursor-pointer transition-colors"
                    >
                      {selectedSound ? 'Change' : 'Browse Sounds'}
                    </button>
                  </div>
                </div>

                {selectedSound && (selectedSound.durationSeconds || 0) > 5 && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-white/60">Sound Start Offset</span>
                      <span className="font-medium tabular-nums text-white">
                        {formatTime(editState.musicTrimStart)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(0, Math.floor((selectedSound.durationSeconds || 30) - 3))}
                      step={1}
                      value={editState.musicTrimStart}
                      onPointerDown={beginContinuousGesture}
                      onPointerUp={endContinuousGesture}
                      onBlur={endContinuousGesture}
                      onChange={(e) =>
                        onChangeEditState((p) => ({ ...p, musicTrimStart: Number(e.target.value) }))
                      }
                      className="studio-range"
                    />
                  </div>
                )}
              </div>
            )}

            {/* 2. FILTERS */}
            {activeTool === 'filters' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-white/85">Color Presets</span>
                  <button
                    type="button"
                    onClick={() =>
                      commitEditChange((prev) => ({
                        ...prev,
                        filterPreset: DEFAULT_MEDIA_EDIT_STATE.filterPreset,
                        filterIntensity: DEFAULT_MEDIA_EDIT_STATE.filterIntensity,
                        brightness: DEFAULT_MEDIA_EDIT_STATE.brightness,
                        contrast: DEFAULT_MEDIA_EDIT_STATE.contrast,
                        saturation: DEFAULT_MEDIA_EDIT_STATE.saturation
                      }))
                    }
                    className="text-[11px] font-medium text-white/55 hover:text-white flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                  {FILTER_PRESET_LABELS.map((preset) => {
                    const active = editState.filterPreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() =>
                          commitEditChange((prev) => ({
                            ...prev,
                            filterPreset: preset.id as StudioFilterPreset
                          }))
                        }
                        className={`py-2 px-2 rounded-md border text-[11px] transition-colors cursor-pointer ${
                          active
                            ? 'bg-white text-[#090A0D] border-white font-semibold'
                            : 'bg-white/[0.04] border-white/[0.07] text-white/75 hover:text-white hover:bg-white/[0.09] font-medium'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-2.5 pt-1">
                  {editState.filterPreset !== 'natural' && (
                    <div className="space-y-0.5">
                      <div className="flex justify-between text-xs">
                        <span className="text-white/60">Intensity</span>
                        <span className="font-medium tabular-nums text-white">{editState.filterIntensity}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={editState.filterIntensity}
                        onPointerDown={beginContinuousGesture}
                        onPointerUp={endContinuousGesture}
                        onBlur={endContinuousGesture}
                        onChange={(e) =>
                          onChangeEditState((p) => ({ ...p, filterIntensity: Number(e.target.value) }))
                        }
                        className="studio-range"
                      />
                    </div>
                  )}

                  <div className="space-y-0.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-white/60">Brightness</span>
                      <span className="font-medium tabular-nums text-white">{editState.brightness}%</span>
                    </div>
                    <input
                      type="range"
                      min={60}
                      max={145}
                      value={editState.brightness}
                      onPointerDown={beginContinuousGesture}
                      onPointerUp={endContinuousGesture}
                      onBlur={endContinuousGesture}
                      onChange={(e) =>
                        onChangeEditState((p) => ({ ...p, brightness: Number(e.target.value) }))
                      }
                      className="studio-range"
                    />
                  </div>

                  <div className="space-y-0.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-white/60">Contrast</span>
                      <span className="font-medium tabular-nums text-white">{editState.contrast}%</span>
                    </div>
                    <input
                      type="range"
                      min={60}
                      max={150}
                      value={editState.contrast}
                      onPointerDown={beginContinuousGesture}
                      onPointerUp={endContinuousGesture}
                      onBlur={endContinuousGesture}
                      onChange={(e) =>
                        onChangeEditState((p) => ({ ...p, contrast: Number(e.target.value) }))
                      }
                      className="studio-range"
                    />
                  </div>

                  <div className="space-y-0.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-white/60">Saturation</span>
                      <span className="font-medium tabular-nums text-white">{editState.saturation}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={180}
                      value={editState.saturation}
                      onPointerDown={beginContinuousGesture}
                      onPointerUp={endContinuousGesture}
                      onBlur={endContinuousGesture}
                      onChange={(e) =>
                        onChangeEditState((p) => ({ ...p, saturation: Number(e.target.value) }))
                      }
                      className="studio-range"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* 2B. AI EDIT (Gemini Look Assist & Pixel Image Restyle) */}
            {(activeTool === 'ai' || (activeTool === 'studio' && activeStudioSection === 'ai')) && (
              <AiRestylePanel
                sourceUrl={sourceUrl}
                originalBackupUrl={originalBackupUrl}
                mediaType={mediaType}
                editState={editState}
                onApplyLookSuggestion={(s) => {
                  commitEditChange((prev) => ({
                    ...prev,
                    filterPreset: s.filterPreset,
                    filterIntensity: s.filterIntensity,
                    brightness: s.brightness,
                    contrast: s.contrast,
                    saturation: s.saturation
                  }));
                  onApplyAiCaptionAndTags(s.caption, s.hashtags);
                }}
                onAcceptRestyledImage={onAcceptRestyledImage}
                onRevertRestyledImage={onRevertRestyledImage}
                hasAcceptedRestyle={hasAcceptedRestyle}
              />
            )}

            {/* 3. EFFECTS (Visual Stamps + Optional AI Style) */}
            {activeTool === 'effects' && (
              <div className="space-y-4">
                <div className="flex items-center gap-5 border-b border-white/[0.07]">
                  <button
                    type="button"
                    onClick={() => setEffectsSubTab('stamps')}
                    className={`pb-2 text-xs border-b-2 cursor-pointer transition-colors ${
                      effectsSubTab === 'stamps'
                        ? 'border-[#2463EB] text-white font-semibold'
                        : 'border-transparent text-white/55 hover:text-white/90 font-medium'
                    }`}
                  >
                    Visual Stamps
                  </button>
                  <button
                    type="button"
                    onClick={() => setEffectsSubTab('ai')}
                    className={`pb-2 text-xs border-b-2 cursor-pointer transition-colors ${
                      effectsSubTab === 'ai'
                        ? 'border-[#2463EB] text-white font-semibold'
                        : 'border-transparent text-white/55 hover:text-white/90 font-medium'
                    }`}
                  >
                    AI Style &amp; Caption
                  </button>
                </div>

                {effectsSubTab === 'stamps' ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      {STUDIO_STICKER_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => handleAddSticker(preset.id)}
                          className="py-2 px-2.5 rounded-md bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-white/90 text-[11px] font-medium tracking-wide flex items-center justify-start gap-2 cursor-pointer transition-colors"
                        >
                          <span
                            className="w-2 h-2 rounded-full shrink-0 border border-white/25"
                            style={{
                              backgroundColor:
                                preset.bgColor === '#000000' || preset.bgColor === '#0F172A' || preset.bgColor === '#111827'
                                  ? preset.accentColor
                                  : preset.bgColor
                            }}
                          />
                          <span className="truncate">{preset.label}</span>
                        </button>
                      ))}
                    </div>

                    {selectedSticker && (
                      <div className="pt-3 border-t border-white/[0.07] grid grid-cols-2 gap-4">
                        <div className="space-y-0.5">
                          <div className="flex justify-between text-[11px]">
                            <span className="text-white/60">Scale</span>
                            <span className="font-medium tabular-nums text-white">
                              {(selectedSticker.size || 1).toFixed(2)}x
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0.7}
                            max={1.8}
                            step={0.05}
                            value={selectedSticker.size || 1}
                            onPointerDown={beginContinuousGesture}
                            onPointerUp={endContinuousGesture}
                            onBlur={endContinuousGesture}
                            onChange={(e) => {
                              const sz = Number(e.target.value);
                              onChangeEditState((p) => ({
                                ...p,
                                stickerOverlays: (p.stickerOverlays || []).map((s) =>
                                  s.id === selectedSticker.id ? { ...s, size: sz } : s
                                )
                              }));
                            }}
                            className="studio-range"
                          />
                        </div>
                        <div className="space-y-0.5">
                          <div className="flex justify-between text-[11px]">
                            <span className="text-white/60">Tilt</span>
                            <span className="font-medium tabular-nums text-white">
                              {selectedSticker.rotation || 0}°
                            </span>
                          </div>
                          <input
                            type="range"
                            min={-25}
                            max={25}
                            step={1}
                            value={selectedSticker.rotation || 0}
                            onPointerDown={beginContinuousGesture}
                            onPointerUp={endContinuousGesture}
                            onBlur={endContinuousGesture}
                            onChange={(e) => {
                              const rot = Number(e.target.value);
                              onChangeEditState((p) => ({
                                ...p,
                                stickerOverlays: (p.stickerOverlays || []).map((s) =>
                                  s.id === selectedSticker.id ? { ...s, rotation: rot } : s
                                )
                              }));
                            }}
                            className="studio-range"
                          />
                        </div>
                      </div>
                    )}

                    {(editState.stickerOverlays || []).length > 0 && (
                      <div className="divide-y divide-white/[0.06] border-t border-white/[0.07]">
                        {(editState.stickerOverlays || []).map((st) => (
                          <div
                            key={st.id}
                            onClick={() => setSelectedStickerId(st.id)}
                            className={`py-2 flex items-center justify-between cursor-pointer transition-colors ${
                              selectedStickerId === st.id ? 'text-[#2463EB]' : 'text-white/90 hover:text-white'
                            }`}
                          >
                            <span className="text-xs font-medium">{st.label}</span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRemoveSticker(st.id);
                              }}
                              className="p-1 text-white/45 hover:text-[#E32636] cursor-pointer transition-colors"
                              aria-label="Remove stamp"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <AiRestylePanel
                    sourceUrl={sourceUrl}
                    originalBackupUrl={originalBackupUrl}
                    mediaType={mediaType}
                    editState={editState}
                    onApplyLookSuggestion={(s) => {
                      commitEditChange((prev) => ({
                        ...prev,
                        filterPreset: s.filterPreset,
                        filterIntensity: s.filterIntensity,
                        brightness: s.brightness,
                        contrast: s.contrast,
                        saturation: s.saturation
                      }));
                      onApplyAiCaptionAndTags(s.caption, s.hashtags);
                    }}
                    onAcceptRestyledImage={onAcceptRestyledImage}
                    onRevertRestyledImage={onRevertRestyledImage}
                    hasAcceptedRestyle={hasAcceptedRestyle}
                  />
                )}
              </div>
            )}

            {/* 4. CROP (Aspect Ratio, Zoom, Pan) */}
            {activeTool === 'crop' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-white/85">Aspect Ratio &amp; Framing</span>
                  <button
                    type="button"
                    onClick={() =>
                      commitEditChange((p) => ({
                        ...p,
                        aspectRatio: '9:16',
                        zoom: 1,
                        panX: 0,
                        panY: 0
                      }))
                    }
                    className="text-[11px] font-medium text-white/55 hover:text-white flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-white/[0.04] border border-white/[0.07]">
                  {(
                    [
                      { id: '9:16', label: '9:16 Vertical' },
                      { id: '1:1', label: '1:1 Square' },
                      { id: '16:9', label: '16:9 Wide' }
                    ] as const
                  ).map((ratio) => (
                    <button
                      key={ratio.id}
                      type="button"
                      onClick={() =>
                        commitEditChange((p) => ({
                          ...p,
                          aspectRatio: ratio.id as StudioAspectRatio
                        }))
                      }
                      className={`py-1.5 px-2 rounded-md text-[11px] transition-colors cursor-pointer ${
                        editState.aspectRatio === ratio.id
                          ? 'bg-white text-[#090A0D] font-semibold'
                          : 'text-white/65 hover:text-white font-medium'
                      }`}
                    >
                      {ratio.label}
                    </button>
                  ))}
                </div>

                <div className="space-y-2.5">
                  <div className="space-y-0.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-white/60">Zoom</span>
                      <span className="font-medium tabular-nums text-white">{editState.zoom.toFixed(2)}x</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={2.5}
                      step={0.05}
                      value={editState.zoom}
                      onPointerDown={beginContinuousGesture}
                      onPointerUp={endContinuousGesture}
                      onBlur={endContinuousGesture}
                      onChange={(e) =>
                        onChangeEditState((p) => ({ ...p, zoom: Number(e.target.value) }))
                      }
                      className="studio-range"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-0.5">
                      <div className="flex justify-between text-[11px] text-white/60">
                        <span>Pan X</span>
                        <span className="font-medium tabular-nums text-white">{Math.round(editState.panX * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={-1}
                        max={1}
                        step={0.05}
                        value={editState.panX}
                        onPointerDown={beginContinuousGesture}
                        onPointerUp={endContinuousGesture}
                        onBlur={endContinuousGesture}
                        onChange={(e) =>
                          onChangeEditState((p) => ({ ...p, panX: Number(e.target.value) }))
                        }
                        className="studio-range"
                      />
                    </div>
                    <div className="space-y-0.5">
                      <div className="flex justify-between text-[11px] text-white/60">
                        <span>Pan Y</span>
                        <span className="font-medium tabular-nums text-white">{Math.round(editState.panY * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={-1}
                        max={1}
                        step={0.05}
                        value={editState.panY}
                        onPointerDown={beginContinuousGesture}
                        onPointerUp={endContinuousGesture}
                        onBlur={endContinuousGesture}
                        onChange={(e) =>
                          onChangeEditState((p) => ({ ...p, panY: Number(e.target.value) }))
                        }
                        className="studio-range"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 5. ROTATE (Dedicated Orientation Controls) */}
            {(activeTool === 'rotate' || (activeTool === 'studio' && activeStudioSection === 'rotate')) && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-white/85 tabular-nums">
                    Orientation · {editState.rotation}°
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      commitEditChange((p) => ({
                        ...p,
                        rotation: 0,
                        flipH: false,
                        flipV: false
                      }))
                    }
                    className="text-[11px] font-medium text-white/55 hover:text-white flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      commitEditChange((p) => ({
                        ...p,
                        rotation: (((p.rotation + 90) % 360) as 0 | 90 | 180 | 270)
                      }))
                    }
                    className="py-2.5 rounded-md bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.09] text-xs font-medium tabular-nums text-white flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    <span>Rotate 90°</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => commitEditChange((p) => ({ ...p, flipH: !p.flipH }))}
                    className={`py-2.5 rounded-md border text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      editState.flipH
                        ? 'bg-white text-[#090A0D] border-white font-semibold'
                        : 'bg-white/[0.04] hover:bg-white/[0.1] border-white/[0.08] text-white/85 font-medium'
                    }`}
                  >
                    <FlipHorizontal2 className="w-3.5 h-3.5" />
                    <span>Flip H</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => commitEditChange((p) => ({ ...p, flipV: !p.flipV }))}
                    className={`py-2.5 rounded-md border text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      editState.flipV
                        ? 'bg-white text-[#090A0D] border-white font-semibold'
                        : 'bg-white/[0.04] hover:bg-white/[0.1] border-white/[0.08] text-white/85 font-medium'
                    }`}
                  >
                    <FlipVertical2 className="w-3.5 h-3.5" />
                    <span>Flip V</span>
                  </button>
                </div>
              </div>
            )}

            {/* 6. TEXT (Understated typography studio controls) */}
            {activeTool === 'text' && (
              <div className="space-y-3.5">
                <div className="flex items-center gap-2 border-b border-white/12 focus-within:border-[#2463EB] pb-1.5 transition-colors">
                  <input
                    ref={textInputRef}
                    type="text"
                    value={selectedOverlay ? selectedOverlay.text : newOverlayText}
                    onFocus={beginContinuousGesture}
                    onBlur={endContinuousGesture}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (selectedOverlay) {
                        onChangeEditState((p) => ({
                          ...p,
                          textOverlays: p.textOverlays.map((o) =>
                            o.id === selectedOverlay.id ? { ...o, text: val.slice(0, 60) } : o
                          )
                        }));
                      } else {
                        setNewOverlayText(val);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !selectedOverlay) {
                        e.preventDefault();
                        handleAddTextOverlay();
                      }
                    }}
                    placeholder={selectedOverlay ? 'Edit selected text...' : 'Type overlay text...'}
                    maxLength={60}
                    className="flex-1 py-1.5 bg-transparent text-[13px] text-white placeholder-white/40 outline-none"
                  />
                  {selectedOverlay ? (
                    <button
                      type="button"
                      onClick={() => setSelectedOverlayId(null)}
                      className="px-2.5 py-1 rounded-md border border-white/15 hover:bg-white/[0.08] text-white/90 text-xs font-medium cursor-pointer transition-colors"
                    >
                      New
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleAddTextOverlay}
                      disabled={!newOverlayText.trim()}
                      className="px-3 py-1 rounded-md bg-[#2463EB] hover:bg-[#1d54d4] text-white text-xs font-medium flex items-center gap-1 cursor-pointer disabled:opacity-35 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-4 gap-1 p-0.5 rounded-lg bg-white/[0.04] border border-white/[0.07]">
                  {FONT_OPTIONS.map((f) => {
                    const activeFont = (selectedOverlay?.fontFamily || newOverlayFont) === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => {
                          if (selectedOverlay) {
                            commitEditChange((p) => ({
                              ...p,
                              textOverlays: p.textOverlays.map((o) =>
                                o.id === selectedOverlay.id ? { ...o, fontFamily: f.id } : o
                              )
                            }));
                          } else {
                            setNewOverlayFont(f.id);
                          }
                        }}
                        style={{ fontFamily: OVERLAY_FONT_CSS[f.id] }}
                        className={`py-1.5 px-2 rounded-md text-[11px] transition-colors cursor-pointer ${
                          activeFont
                            ? 'bg-white text-[#090A0D] font-semibold'
                            : 'text-white/65 hover:text-white font-medium'
                        }`}
                      >
                        {f.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between gap-4 pt-0.5">
                  <div className="flex items-center gap-2.5">
                    {TEXT_COLORS.map((c) => {
                      const activeColor = (selectedOverlay ? selectedOverlay.color : newOverlayColor) === c;
                      return (
                        <button
                          key={c}
                          type="button"
                          onClick={() => {
                            if (selectedOverlay) {
                              commitEditChange((p) => ({
                                ...p,
                                textOverlays: p.textOverlays.map((o) =>
                                  o.id === selectedOverlay.id ? { ...o, color: c } : o
                                )
                              }));
                            } else {
                              setNewOverlayColor(c);
                            }
                          }}
                          style={{ backgroundColor: c }}
                          className={`w-[18px] h-[18px] rounded-full border cursor-pointer transition-transform ${
                            activeColor
                              ? 'ring-1 ring-white ring-offset-2 ring-offset-[#111216] border-white scale-105'
                              : 'border-white/25 hover:scale-105'
                          }`}
                          aria-label={`Color ${c}`}
                        />
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-2.5 flex-1 max-w-[180px]">
                    <span className="text-[11px] text-white/55 shrink-0">Size</span>
                    <input
                      type="range"
                      min={18}
                      max={44}
                      value={selectedOverlay ? selectedOverlay.size : newOverlaySize}
                      onPointerDown={beginContinuousGesture}
                      onPointerUp={endContinuousGesture}
                      onBlur={endContinuousGesture}
                      onChange={(e) => {
                        const sz = Number(e.target.value);
                        if (selectedOverlay) {
                          onChangeEditState((p) => ({
                            ...p,
                            textOverlays: p.textOverlays.map((o) =>
                              o.id === selectedOverlay.id ? { ...o, size: sz } : o
                            )
                          }));
                        } else {
                          setNewOverlaySize(sz);
                        }
                      }}
                      className="studio-range"
                    />
                    <span className="text-[11px] tabular-nums text-white/75 w-6 text-right shrink-0">
                      {selectedOverlay ? selectedOverlay.size : newOverlaySize}
                    </span>
                  </div>
                </div>

                {selectedOverlay && isTimedMedia && (
                  <div className="pt-2.5 border-t border-white/[0.07] grid grid-cols-2 gap-4">
                    <div className="space-y-0.5">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-white/60">Appear From</span>
                        <span className="font-medium tabular-nums text-white">
                          {(selectedOverlay.startTime ?? 0).toFixed(1)}s
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={Math.max(0.5, (selectedOverlay.endTime || mediaDuration) - 0.5)}
                        step={0.5}
                        value={selectedOverlay.startTime ?? 0}
                        onPointerDown={beginContinuousGesture}
                        onPointerUp={endContinuousGesture}
                        onBlur={endContinuousGesture}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          onChangeEditState((p) => ({
                            ...p,
                            textOverlays: p.textOverlays.map((o) =>
                              o.id === selectedOverlay.id ? { ...o, startTime: val } : o
                            )
                          }));
                        }}
                        className="studio-range"
                      />
                    </div>
                    <div className="space-y-0.5">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-white/60">Hide At</span>
                        <span className="font-medium tabular-nums text-white">
                          {(selectedOverlay.endTime || mediaDuration).toFixed(1)}s
                        </span>
                      </div>
                      <input
                        type="range"
                        min={Math.min(mediaDuration, (selectedOverlay.startTime ?? 0) + 0.5)}
                        max={Math.max(1, mediaDuration)}
                        step={0.5}
                        value={selectedOverlay.endTime || mediaDuration}
                        onPointerDown={beginContinuousGesture}
                        onPointerUp={endContinuousGesture}
                        onBlur={endContinuousGesture}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          onChangeEditState((p) => ({
                            ...p,
                            textOverlays: p.textOverlays.map((o) =>
                              o.id === selectedOverlay.id ? { ...o, endTime: val } : o
                            )
                          }));
                        }}
                        className="studio-range"
                      />
                    </div>
                  </div>
                )}

                {editState.textOverlays.length === 0 ? (
                  <p className="text-[11px] text-white/50">
                    Add text and drag it anywhere on the preview above.
                  </p>
                ) : (
                  <div className="divide-y divide-white/[0.06] border-t border-white/[0.07]">
                    {editState.textOverlays.map((ov) => (
                      <div
                        key={ov.id}
                        onClick={() => setSelectedOverlayId(ov.id)}
                        className={`py-2 flex items-center justify-between cursor-pointer transition-colors ${
                          selectedOverlayId === ov.id ? 'text-[#2463EB]' : 'text-white/90 hover:text-white'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-white/25 shrink-0"
                            style={{ backgroundColor: ov.color }}
                          />
                          <span className="text-xs font-medium truncate">{ov.text}</span>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemoveOverlay(ov.id);
                          }}
                          className="p-1 text-white/45 hover:text-[#E32636] cursor-pointer transition-colors"
                          aria-label="Delete text overlay"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 7. TRIM */}
            {(activeTool === 'trim' || (activeTool === 'studio' && activeStudioSection === 'trim')) && (
              mediaType === 'video' && !isMultiSlideshow ? (
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium tabular-nums text-white/85">
                      Clip Duration · {formatTime(effectiveTrimEnd - effectiveTrimStart)}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        commitEditChange((p) => ({
                          ...p,
                          trimStart: 0,
                          trimEnd: Number(mediaDuration.toFixed(1))
                        }))
                      }
                      className="text-[11px] font-medium text-white/55 hover:text-white cursor-pointer transition-colors"
                    >
                      Reset
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    <div className="space-y-0.5">
                      <div className="flex justify-between text-xs">
                        <span className="text-white/60">Start Time</span>
                        <span className="font-medium tabular-nums text-white">{effectiveTrimStart.toFixed(1)}s</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={Math.max(0, effectiveTrimEnd - 0.5)}
                        step={0.1}
                        value={effectiveTrimStart}
                        onPointerDown={beginContinuousGesture}
                        onPointerUp={endContinuousGesture}
                        onBlur={endContinuousGesture}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          onChangeEditState((p) => ({ ...p, trimStart: val }));
                          if (videoRef.current) videoRef.current.currentTime = val;
                        }}
                        className="studio-range"
                      />
                    </div>

                    <div className="space-y-0.5">
                      <div className="flex justify-between text-xs">
                        <span className="text-white/60">End Time</span>
                        <span className="font-medium tabular-nums text-white">{effectiveTrimEnd.toFixed(1)}s</span>
                      </div>
                      <input
                        type="range"
                        min={Math.min(mediaDuration, effectiveTrimStart + 0.5)}
                        max={Math.max(1, mediaDuration)}
                        step={0.1}
                        value={effectiveTrimEnd}
                        onPointerDown={beginContinuousGesture}
                        onPointerUp={endContinuousGesture}
                        onBlur={endContinuousGesture}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          onChangeEditState((p) => ({ ...p, trimEnd: val }));
                        }}
                        className="studio-range"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (videoRef.current) {
                          videoRef.current.currentTime = effectiveTrimStart;
                          videoRef.current.play().catch(() => {});
                          setIsPlayingPreview(true);
                        }
                      }}
                      className="w-full py-2.5 rounded-md bg-white/[0.07] hover:bg-white/[0.13] border border-white/[0.09] text-white text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Preview Trimmed Clip</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="py-4 text-center space-y-1.5">
                  <Scissors className="w-5 h-5 text-white/45 mx-auto" />
                  <p className="text-xs font-medium text-white">Trim unavailable for photos</p>
                  <p className="text-[11px] text-white/55">
                    Trimming applies when editing video clips.
                  </p>
                </div>
              )
            )}

            {/* 8. VOLUME & VOICEOVER */}
            {(activeTool === 'volume' || (activeTool === 'studio' && activeStudioSection === 'volume')) && (
              <div className="space-y-3.5">
                <div className="space-y-0.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-white/60">Original Audio</span>
                    <span className="font-medium tabular-nums text-white">
                      {mediaType === 'video' && !isMultiSlideshow ? `${editState.originalVolume}%` : 'N/A'}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    disabled={mediaType !== 'video' || isMultiSlideshow}
                    value={editState.originalVolume}
                    onPointerDown={beginContinuousGesture}
                    onPointerUp={endContinuousGesture}
                    onBlur={endContinuousGesture}
                    onChange={(e) =>
                      onChangeEditState((p) => ({ ...p, originalVolume: Number(e.target.value) }))
                    }
                    className="studio-range"
                  />
                </div>

                <div className="space-y-0.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-white/60 truncate pr-2">
                      Added Sound{selectedSound ? ` · ${selectedSound.title}` : ''}
                    </span>
                    <span className="font-medium tabular-nums text-white shrink-0">
                      {selectedSound ? `${editState.musicVolume}%` : 'None'}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    disabled={!selectedSound}
                    value={editState.musicVolume}
                    onPointerDown={beginContinuousGesture}
                    onPointerUp={endContinuousGesture}
                    onBlur={endContinuousGesture}
                    onChange={(e) =>
                      onChangeEditState((p) => ({ ...p, musicVolume: Number(e.target.value) }))
                    }
                    className="studio-range"
                  />
                </div>

                <div className="space-y-0.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-white/60">Voiceover Volume</span>
                    <span className="font-medium tabular-nums text-white">
                      {editState.voiceoverUrl ? `${editState.voiceoverVolume ?? 100}%` : 'None'}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    disabled={!editState.voiceoverUrl}
                    value={editState.voiceoverVolume ?? 100}
                    onPointerDown={beginContinuousGesture}
                    onPointerUp={endContinuousGesture}
                    onBlur={endContinuousGesture}
                    onChange={(e) =>
                      onChangeEditState((p) => ({ ...p, voiceoverVolume: Number(e.target.value) }))
                    }
                    className="studio-range"
                  />
                </div>

                {/* Voiceover Mic Control */}
                <div className="pt-2.5 border-t border-white/[0.07] space-y-2.5">
                  {voiceoverError && (
                    <div className="py-2 px-3 rounded-md bg-[#E32636]/12 border border-[#E32636]/35 text-xs text-white flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-[#E32636] shrink-0" />
                      <span>{voiceoverError}</span>
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={isRecordingVoiceover ? handleStopVoiceover : handleStartVoiceover}
                      className={`flex-1 min-h-[40px] py-2 rounded-md border text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        isRecordingVoiceover
                          ? 'bg-[#E32636] border-[#E32636] text-white'
                          : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/[0.09] text-white'
                      }`}
                    >
                      {isRecordingVoiceover ? (
                        <>
                          <Square className="w-3.5 h-3.5 fill-white" />
                          <span>Stop ({formatTime(voiceoverSeconds)})</span>
                        </>
                      ) : (
                        <>
                          <Mic className="w-3.5 h-3.5 text-[#2463EB]" />
                          <span>{editState.voiceoverUrl ? 'Re-record Voiceover' : 'Record Voiceover'}</span>
                        </>
                      )}
                    </button>

                    {editState.voiceoverUrl && !isRecordingVoiceover && (
                      <button
                        type="button"
                        onClick={() =>
                          commitEditChange((p) => ({ ...p, voiceoverUrl: undefined }))
                        }
                        className="min-h-[40px] px-3 rounded-md border border-white/[0.09] bg-white/[0.04] hover:bg-[#E32636]/15 text-[#E32636] text-xs font-medium flex items-center gap-1 cursor-pointer transition-colors"
                        aria-label="Remove voiceover"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* BOTTOM AREA: Minimal Clip Tray + Clean Your Story & Next CTAs */}
      <footer className="bg-[#000000] px-3.5 pt-1 pb-safe pb-3.5 shrink-0 z-30 space-y-2.5">
        {!activeTool && (
          <div className="flex flex-col items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsClipTrayCollapsed((c) => !c)}
              className="w-8 h-5 flex items-center justify-center text-white/60 hover:text-white cursor-pointer transition-colors"
              aria-label={isClipTrayCollapsed ? 'Show clips strip' : 'Collapse clips strip'}
            >
              <ChevronDown
                className={`w-4 h-4 transition-transform duration-200 ${isClipTrayCollapsed ? 'rotate-180' : ''}`}
              />
            </button>

            {!isClipTrayCollapsed && (
              <div className="w-full flex items-center justify-center gap-2 overflow-x-auto no-scrollbar py-0.5">
                <button
                  type="button"
                  onClick={() => setActiveTool('crop')}
                  className="h-10 px-3 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-white/75 hover:text-white text-xs font-medium flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                  aria-label="Collage and framing"
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>Collage</span>
                </button>

                {(clipItems || []).map((clip, idx) => {
                  const active = idx === activeClipIndex;
                  return (
                    <div key={clip.id} className="relative shrink-0">
                      <button
                        type="button"
                        onClick={() => onSelectClipItem?.(idx)}
                        className={`w-10 h-10 rounded-lg overflow-hidden border transition-all cursor-pointer block ${
                          active
                            ? 'border-white ring-1 ring-white/40'
                            : 'border-white/15 opacity-75 hover:opacity-100'
                        }`}
                      >
                        {clip.type === 'video' && !clip.thumbnailUrl ? (
                          <div className="w-full h-full bg-[#1C1E26] flex items-center justify-center text-white/75">
                            <Play className="w-3.5 h-3.5 fill-white/70" />
                          </div>
                        ) : (
                          <img
                            src={clip.thumbnailUrl || clip.url}
                            alt={clip.name}
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              const el = e.currentTarget;
                              if (clip.type === 'image' && clip.url && el.src !== clip.url) {
                                el.src = clip.url;
                              } else {
                                el.style.display = 'none';
                              }
                            }}
                            className="w-full h-full object-cover"
                          />
                        )}
                      </button>
                      {onRemoveClipItem && (clipItems?.length || 0) > 1 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRemoveClipItem(clip.id);
                          }}
                          className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-black border border-white/25 text-white flex items-center justify-center cursor-pointer hover:bg-[#E32636] transition-colors"
                          aria-label="Remove clip"
                        >
                          <X className="w-2.5 h-2.5" />
                        </button>
                      )}
                    </div>
                  );
                })}

                {onAddMoreMedia && (
                  <button
                    type="button"
                    onClick={onAddMoreMedia}
                    className="w-10 h-10 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-white/85 hover:text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                    aria-label="Add more media"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleYourStory}
            disabled={isExporting}
            className="min-h-[44px] px-4 rounded-xl bg-white hover:bg-neutral-100 text-[#090A0D] text-[13.5px] font-semibold tracking-[-0.01em] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-colors"
          >
            <img
              src={userAvatarUrl || '/avatar-default.svg'}
              alt=""
              className="w-6 h-6 rounded-full object-cover border border-black/10 shrink-0"
            />
            <span className="truncate">Your Story</span>
          </button>

          <button
            type="button"
            onClick={handleNext}
            disabled={isExporting}
            className="min-h-[44px] px-4 rounded-xl bg-[#2463EB] hover:bg-[#1d54d4] text-[#FFFFFF] text-[13.5px] font-semibold tracking-[-0.01em] flex items-center justify-center cursor-pointer disabled:opacity-50 transition-colors"
          >
            Next
          </button>
        </div>
      </footer>

      {/* EDITOR SETTINGS SHEET (Minimal hairline rows) */}
      {showSettingsSheet && (
        <div
          className="fixed inset-0 z-60 bg-black/65 backdrop-blur-[2px] flex items-end justify-center"
          onClick={() => setShowSettingsSheet(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[#111216] border-t border-white/[0.08] rounded-t-2xl px-4 pt-2.5 pb-safe pb-5 space-y-3 text-white shadow-2xl animate-cx-sheet-up"
          >
            <div className="w-9 h-1 rounded-full bg-white/15 mx-auto" />
            <div className="flex items-center justify-between pb-2 border-b border-white/[0.07]">
              <span className="text-[13px] font-semibold tracking-[-0.01em]">Editor Settings</span>
              <button
                type="button"
                onClick={() => setShowSettingsSheet(false)}
                className="w-8 h-8 rounded-full hover:bg-white/[0.08] text-white/70 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
                aria-label="Close settings"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleUndo}
                disabled={isExporting || pastHistory.length === 0}
                className="min-h-[40px] px-3 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.07] disabled:opacity-30 text-xs font-medium flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed transition-colors"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>Undo</span>
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={isExporting || futureHistory.length === 0}
                className="min-h-[40px] px-3 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.07] disabled:opacity-30 text-xs font-medium flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed transition-colors"
              >
                <Redo2 className="w-3.5 h-3.5" />
                <span>Redo</span>
              </button>
            </div>

            <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
              <button
                type="button"
                onClick={() => setIsPreviewMuted((m) => !m)}
                className="w-full min-h-[44px] px-1 hover:bg-white/[0.04] text-xs font-medium flex items-center justify-between cursor-pointer transition-colors"
              >
                <span className="flex items-center gap-2.5 text-white/90">
                  {isPreviewMuted ? <VolumeX className="w-4 h-4 text-white/60" /> : <Volume2 className="w-4 h-4 text-white/60" />}
                  <span>{isPreviewMuted ? 'Unmute preview audio' : 'Mute preview audio'}</span>
                </span>
                <span className="text-[11px] text-white/50">{isPreviewMuted ? 'Muted' : 'On'}</span>
              </button>

              {onSaveDraft && (
                <button
                  type="button"
                  onClick={() => {
                    setShowSettingsSheet(false);
                    onSaveDraft();
                  }}
                  className="w-full min-h-[44px] px-1 hover:bg-white/[0.04] text-xs font-medium flex items-center gap-2.5 text-white/90 cursor-pointer transition-colors"
                >
                  <BookmarkCheck className="w-4 h-4 text-[#2463EB]" />
                  <span>Save as draft</span>
                </button>
              )}

              {onReplaceMedia && (
                <button
                  type="button"
                  onClick={() => {
                    setShowSettingsSheet(false);
                    onReplaceMedia();
                  }}
                  className="w-full min-h-[44px] px-1 hover:bg-white/[0.04] text-xs font-medium flex items-center gap-2.5 text-white/90 cursor-pointer transition-colors"
                >
                  <RefreshCw className="w-4 h-4 text-white/60" />
                  <span>Replace media from gallery</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleResetAllEdits}
                className="w-full min-h-[44px] px-1 hover:bg-white/[0.04] text-[#E32636] text-xs font-medium flex items-center gap-2.5 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Reset all edits</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SHARE & EXPORT SHEET (Connected to Right Toolbar Share Icon) */}
      {showShareSheet && (
        <div
          className="fixed inset-0 z-60 bg-black/65 backdrop-blur-[2px] flex items-end justify-center"
          onClick={() => setShowShareSheet(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[#111216] border-t border-white/[0.08] rounded-t-2xl px-4 pt-2.5 pb-safe pb-5 space-y-3 text-white shadow-2xl animate-cx-sheet-up"
          >
            <div className="w-9 h-1 rounded-full bg-white/15 mx-auto" />
            <div className="flex items-center justify-between pb-2 border-b border-white/[0.07]">
              <span className="text-[13px] font-semibold tracking-[-0.01em]">Share &amp; Export</span>
              <button
                type="button"
                onClick={() => setShowShareSheet(false)}
                className="w-8 h-8 rounded-full hover:bg-white/[0.08] text-white/70 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
                aria-label="Close share sheet"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleShareOrDownload('share')}
              className="w-full min-h-[44px] px-4 rounded-xl bg-[#2463EB] hover:bg-[#1d54d4] text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Send className="w-4 h-4" />
              <span>Share edited media</span>
            </button>

            <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
              <button
                type="button"
                onClick={() => handleShareOrDownload('download')}
                className="w-full min-h-[44px] px-1 hover:bg-white/[0.04] text-xs font-medium flex items-center gap-2.5 text-white/90 cursor-pointer transition-colors"
              >
                <Download className="w-4 h-4 text-white/60" />
                <span>Save edited copy to device</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowShareSheet(false);
                  handleNext();
                }}
                className="w-full min-h-[44px] px-1 hover:bg-white/[0.04] text-xs font-medium flex items-center gap-2.5 text-white/90 cursor-pointer transition-colors"
              >
                <Sparkles className="w-4 h-4 text-[#2463EB]" />
                <span>Continue to New post</span>
              </button>

              {onSaveDraft && (
                <button
                  type="button"
                  onClick={() => {
                    setShowShareSheet(false);
                    onSaveDraft();
                  }}
                  className="w-full min-h-[44px] px-1 hover:bg-white/[0.04] text-xs font-medium flex items-center gap-2.5 text-white/90 cursor-pointer transition-colors"
                >
                  <BookmarkCheck className="w-4 h-4 text-white/60" />
                  <span>Save draft</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {isExporting && (
        <CreatorXLoader
          variant="overlay"
          theme="dark"
          showWordmark
          label={`${exportStatus || 'Processing media...'} (${exportPct}%)`}
          timeoutMs={45000}
          onRetry={handleNext}
          onSkip={() => setIsExporting(false)}
          skipLabel="Cancel"
        />
      )}
    </div>
  );
};
