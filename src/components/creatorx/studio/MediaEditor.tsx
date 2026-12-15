import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Sliders,
  Crop,
  Scissors,
  Type as TypeIcon,
  Music,
  Sparkles,
  Play,
  Pause,
  Volume2,
  VolumeX,
  RotateCw,
  FlipHorizontal2,
  FlipVertical2,
  RotateCcw,
  Trash2,
  Plus,
  AlertCircle,
  BookmarkCheck,
  Mic,
  Square,
  Sticker,
  Eye,
  EyeOff,
  ChevronDown,
  SlidersHorizontal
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
  onSaveDraft: (exported?: MediaExportResult) => Promise<void> | void;
  onContinueToPublish: (result: MediaExportResult) => void;
  initialDurationHint?: number;
}

type EditorTab =
  | 'music'
  | 'text'
  | 'stickers'
  | 'filters'
  | 'crop'
  | 'trim'
  | 'voiceover'
  | 'volume'
  | 'ai';

const TEXT_COLORS = ['#FFFFFF', '#000000', '#2563EB', '#DC2626', '#FACC15'];
const FONT_OPTIONS: { id: StudioOverlayFont; label: string }[] = [
  { id: 'sans', label: 'Sans' },
  { id: 'display', label: 'Bold Display' },
  { id: 'serif', label: 'Serif' },
  { id: 'mono', label: 'Mono' }
];

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec || 0));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem < 10 ? '0' : ''}${rem}`;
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
  onSaveDraft,
  onContinueToPublish,
  initialDurationHint = 15
}) => {
  const isMultiSlideshow = Boolean(multiImageUrls && multiImageUrls.length > 1);
  const isTimedMedia = mediaType === 'video' || isMultiSlideshow;

  const [activeTab, setActiveTab] = useState<EditorTab | null>(null);
  const [isPreviewOnly, setIsPreviewOnly] = useState(false);
  const [isPlayingPreview, setIsPlayingPreview] = useState(true);
  const [isPreviewMuted, setIsPreviewMuted] = useState(false);

  // Media duration / slideshow playback state
  const [mediaDuration, setMediaDuration] = useState<number>(
    isMultiSlideshow ? (multiImageUrls!.length * 3) : initialDurationHint
  );
  const [currentTime, setCurrentTime] = useState<number>(0);

  // Text overlay composer state
  const [newOverlayText, setNewOverlayText] = useState('');
  const [newOverlayColor, setNewOverlayColor] = useState('#FFFFFF');
  const [newOverlaySize, setNewOverlaySize] = useState(26);
  const [newOverlayFont, setNewOverlayFont] = useState<StudioOverlayFont>('sans');
  const [selectedOverlayId, setSelectedOverlayId] = useState<string | null>(null);

  // Sticker overlay selection state
  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(null);

  // Voiceover recording state (requested lazily on Record tap)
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

  const handleVideoTimeUpdate = () => {
    const video = videoRef.current;
    if (!video) return;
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
        onChangeEditState((prev) => ({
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
    if (isPreviewOnly) return;
    if (activeTab !== 'crop') {
      setSelectedOverlayId(null);
      setSelectedStickerId(null);
      return;
    }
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
    if (isPreviewOnly) return;
    e.stopPropagation();
    setSelectedOverlayId(overlayId);
    setSelectedStickerId(null);
    setActiveTab('text');
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    dragStateRef.current = { kind: 'overlay', overlayId };
  };

  const handleStickerPointerDown = (stickerId: string, e: React.PointerEvent) => {
    if (isPreviewOnly) return;
    e.stopPropagation();
    setSelectedStickerId(stickerId);
    setSelectedOverlayId(null);
    setActiveTab('stickers');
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
    dragStateRef.current = null;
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
    onChangeEditState((prev) => ({
      ...prev,
      textOverlays: [...prev.textOverlays, newOverlay]
    }));
    setSelectedOverlayId(newOverlay.id);
    setNewOverlayText('');
  };

  const handleRemoveOverlay = (id: string) => {
    onChangeEditState((prev) => ({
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
    onChangeEditState((prev) => ({
      ...prev,
      stickerOverlays: [...(prev.stickerOverlays || []), nextSticker]
    }));
    setSelectedStickerId(nextSticker.id);
  };

  const handleRemoveSticker = (id: string) => {
    onChangeEditState((prev) => ({
      ...prev,
      stickerOverlays: (prev.stickerOverlays || []).filter((s) => s.id !== id)
    }));
    if (selectedStickerId === id) setSelectedStickerId(null);
  };

  const runExport = async (): Promise<MediaExportResult> => {
    // Multi-photo slideshow compilation -> video reel
    if (isMultiSlideshow && multiImageUrls && multiImageUrls.length > 1) {
      setExportStatus('Compiling multi-photo reel...');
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
      // If voiceover or music was added onto a single still image, compile as short timed clip if audio present, else crisp JPEG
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

    // Video export (fast-path automatically returned if untouched)
    setExportStatus(
      hasNonTrivialEdits(editState, Boolean(selectedSound?.audioUrl), mediaDuration)
        ? 'Rendering filters, overlays & audio...'
        : 'Preparing video clip...'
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
    setExportError(null);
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

  const handleQuickDraft = async () => {
    setExportError(null);
    setIsExporting(true);
    setExportPct(10);
    videoRef.current?.pause();
    musicAudioRef.current?.pause();
    voiceoverAudioRef.current?.pause();

    try {
      const result = await runExport();
      await onSaveDraft(result);
      setIsExporting(false);
    } catch (err: any) {
      setIsExporting(false);
      setExportError(err?.message || 'Failed to save draft.');
    }
  };

  const previewCssFilter = computeCanvasFilterString(editState);
  const previewCssTransform = [
    `translate(${editState.panX * 20}%, ${editState.panY * 20}%)`,
    `scale(${editState.zoom})`,
    `rotate(${editState.rotation}deg)`,
    `scaleX(${editState.flipH ? -1 : 1})`,
    `scaleY(${editState.flipV ? -1 : 1})`
  ].join(' ');

  const aspectClass =
    editState.aspectRatio === '1:1'
      ? 'aspect-square w-full max-w-[360px] max-h-full'
      : editState.aspectRatio === '16:9'
      ? 'aspect-video w-full max-w-[480px]'
      : 'aspect-[9/16] h-full max-h-full w-auto max-w-full';

  const currentSlideIdx = isMultiSlideshow
    ? Math.min(multiImageUrls!.length - 1, Math.floor(currentTime / 3))
    : 0;
  const activeVisualUrl = isMultiSlideshow ? multiImageUrls![currentSlideIdx] : sourceUrl;

  const rightRailTools: { id: EditorTab; label: string; icon: React.ReactNode; badge?: boolean }[] = [
    { id: 'music', label: 'Sound', icon: <Music className="w-[18px] h-[18px]" />, badge: Boolean(selectedSound) },
    { id: 'text', label: 'Text', icon: <TypeIcon className="w-[18px] h-[18px]" />, badge: editState.textOverlays.length > 0 },
    { id: 'stickers', label: 'Stickers', icon: <Sticker className="w-[18px] h-[18px]" />, badge: (editState.stickerOverlays?.length || 0) > 0 },
    { id: 'filters', label: 'Filters', icon: <Sliders className="w-[18px] h-[18px]" />, badge: editState.filterPreset !== 'natural' },
    { id: 'crop', label: 'Crop', icon: <Crop className="w-[18px] h-[18px]" />, badge: editState.aspectRatio !== '9:16' || editState.zoom > 1 || editState.rotation !== 0 },
    { id: 'trim', label: 'Trim', icon: <Scissors className="w-[18px] h-[18px]" /> },
    { id: 'voiceover', label: 'Voiceover', icon: <Mic className="w-[18px] h-[18px]" />, badge: Boolean(editState.voiceoverUrl) },
    { id: 'volume', label: 'Volume', icon: <SlidersHorizontal className="w-[18px] h-[18px]" /> },
    { id: 'ai', label: 'AI', icon: <Sparkles className="w-[18px] h-[18px]" /> }
  ];

  const selectedOverlay = editState.textOverlays.find((o) => o.id === selectedOverlayId) || null;
  const selectedSticker = (editState.stickerOverlays || []).find((s) => s.id === selectedStickerId) || null;

  return (
    <div className="fixed inset-0 z-50 bg-black text-white flex flex-col overflow-hidden select-none">
      <audio ref={musicAudioRef} crossOrigin="anonymous" className="hidden" />
      <audio ref={voiceoverAudioRef} className="hidden" />

      {/* Minimal Top Overlay Bar */}
      <header className="px-4 pt-safe py-2.5 bg-black/90 border-b border-white/10 flex items-center justify-between shrink-0 z-30">
        <button
          type="button"
          onClick={onBack}
          disabled={isExporting}
          className="min-h-[40px] flex items-center gap-1.5 text-xs font-semibold text-white hover:text-neutral-300 cursor-pointer disabled:opacity-50"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>

        {selectedSound && !isPreviewOnly ? (
          <button
            type="button"
            onClick={() => setActiveTab('music')}
            className="px-3 py-1 rounded-full bg-white/10 hover:bg-white/15 text-white text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer max-w-[175px]"
          >
            <Music className="w-3 h-3 text-blue-400 shrink-0" />
            <span className="truncate">{selectedSound.title}</span>
          </button>
        ) : (
          <span className="text-xs font-bold tracking-[0.08em] uppercase text-white">
            CREATOR <span className="text-red-600">X</span>
          </span>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setIsPreviewOnly((p) => !p);
              setSelectedOverlayId(null);
              setSelectedStickerId(null);
            }}
            className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer ${
              isPreviewOnly ? 'bg-blue-600 text-white' : 'bg-white/10 hover:bg-white/15 text-white'
            }`}
            title={isPreviewOnly ? 'Exit Preview' : 'Preview Fullscreen'}
          >
            {isPreviewOnly ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{isPreviewOnly ? 'Edit' : 'Preview'}</span>
          </button>

          {!isPreviewOnly && (
            <button
              type="button"
              onClick={handleQuickDraft}
              disabled={isExporting}
              className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
              title="Save Draft"
            >
              <BookmarkCheck className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Draft</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleNext}
            disabled={isExporting}
            className="min-h-[40px] px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50 shadow-sm"
          >
            Next
          </button>
        </div>
      </header>

      {/* Main Studio Stage + Compact Tool Rail / Drawer */}
      <div className="flex-1 relative flex flex-col lg:flex-row min-h-0 overflow-hidden bg-neutral-950">
        {/* Dominant Dark Stage */}
        <div className="relative flex-1 min-h-0 flex flex-col items-center justify-center p-2.5 sm:p-4 overflow-hidden">
          {exportError && !activeTab && (
            <div className="absolute top-3 inset-x-4 z-30 mx-auto max-w-md py-2 px-3 rounded-xl bg-red-950/95 border border-red-500/40 text-xs text-red-100 flex items-center gap-2 shadow-xl">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
              <span className="flex-1">{exportError}</span>
              <button
                type="button"
                onClick={() => setExportError(null)}
                className="min-w-[32px] min-h-[32px] flex items-center justify-center text-red-200 hover:text-white cursor-pointer"
                aria-label="Dismiss export error"
              >
                ×
              </button>
            </div>
          )}

          {/* Top-left Playback / Slideshow Indicator */}
          <div className="absolute top-3 left-3 z-20 flex items-center gap-2">
            {(isTimedMedia || Boolean(selectedSound?.audioUrl) || Boolean(editState.voiceoverUrl)) && (
              <>
                <button
                  type="button"
                  onClick={() => setIsPlayingPreview((p) => !p)}
                  className="w-9 h-9 rounded-full bg-black/70 border border-white/15 text-white flex items-center justify-center hover:bg-black cursor-pointer"
                  aria-label={isPlayingPreview ? 'Pause preview' : 'Play preview'}
                >
                  {isPlayingPreview ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => setIsPreviewMuted((m) => !m)}
                  className="w-9 h-9 rounded-full bg-black/70 border border-white/15 text-white flex items-center justify-center hover:bg-black cursor-pointer"
                  aria-label={isPreviewMuted ? 'Unmute preview' : 'Mute preview'}
                >
                  {isPreviewMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
              </>
            )}

            {isMultiSlideshow && (
              <span className="px-2.5 py-1 rounded-full bg-black/70 border border-white/15 text-[11px] font-semibold tabular-nums text-white">
                Slide {currentSlideIdx + 1} / {multiImageUrls!.length}
              </span>
            )}
          </div>

          {/* Aspect-Ratio Preview Canvas */}
          <div
            ref={stageFrameRef}
            onPointerDown={handleStagePointerDown}
            onPointerMove={handleStagePointerMove}
            onPointerUp={handleStagePointerUp}
            onPointerCancel={handleStagePointerUp}
            className={`relative overflow-hidden rounded-xl bg-black border border-white/15 shadow-2xl flex items-center justify-center touch-none ${aspectClass}`}
          >
            {mediaType === 'video' && !isMultiSlideshow ? (
              <video
                ref={videoRef}
                src={sourceUrl}
                playsInline
                autoPlay
                loop={false}
                onLoadedMetadata={(e) => {
                  const dur = e.currentTarget.duration;
                  if (dur && isFinite(dur)) {
                    setMediaDuration(Number(dur.toFixed(1)));
                  }
                }}
                onTimeUpdate={handleVideoTimeUpdate}
                style={{
                  filter: previewCssFilter,
                  transform: previewCssTransform
                }}
                className="w-full h-full object-cover pointer-events-none transition-transform duration-75"
              />
            ) : (
              <img
                src={activeVisualUrl}
                alt="Studio preview"
                style={{
                  filter: previewCssFilter,
                  transform: previewCssTransform
                }}
                className="w-full h-full object-cover pointer-events-none transition-transform duration-75"
              />
            )}

            {/* Sticker Overlays */}
            {(editState.stickerOverlays || []).map((st) => {
              if (!isOverlayActiveAtTime(st, currentTime, isTimedMedia)) return null;
              const preset =
                STUDIO_STICKER_PRESETS.find((p) => p.id === st.stickerId) || STUDIO_STICKER_PRESETS[0];
              const isSelected = !isPreviewOnly && selectedStickerId === st.id;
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
                  className={`absolute px-3 py-1.5 rounded-lg font-bold text-[11px] tracking-wider uppercase shadow-lg flex items-center gap-1.5 whitespace-nowrap cursor-grab active:cursor-grabbing touch-none ${
                    isSelected ? 'ring-2 ring-blue-500 ring-offset-2 ring-offset-black' : ''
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
              const isSelected = !isPreviewOnly && selectedOverlayId === ov.id;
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
                  className={`absolute -translate-x-1/2 -translate-y-1/2 font-bold whitespace-nowrap cursor-grab active:cursor-grabbing px-2 py-0.5 rounded-md touch-none ${
                    isSelected ? 'ring-2 ring-blue-500 bg-black/25' : ''
                  }`}
                >
                  {ov.text}
                </div>
              );
            })}

            {!isPreviewOnly && activeTab === 'crop' && (
              <div className="absolute inset-0 pointer-events-none border-2 border-dashed border-white/40 flex items-end justify-center pb-2">
                <span className="px-2 py-0.5 rounded bg-black/65 text-white text-[11px] font-medium">
                  Drag to pan · {editState.aspectRatio}
                </span>
              </div>
            )}
          </div>

          {isTimedMedia && (
            <div className="mt-2 px-2.5 py-0.5 rounded-full bg-white/10 text-[11px] font-medium tabular-nums text-white/90">
              {formatTime(currentTime)} /{' '}
              {formatTime(isMultiSlideshow ? mediaDuration : effectiveTrimEnd - effectiveTrimStart)}
            </div>
          )}

          {/* Compact Vertical Right-Side Studio Rail (Hidden in clean Preview Mode) */}
          {!isPreviewOnly && (
            <aside className="absolute right-2.5 top-1/2 -translate-y-1/2 z-20 flex flex-col items-center gap-2 max-h-[84%] overflow-y-auto no-scrollbar py-1">
              {rightRailTools.map((tool) => {
                const isActive = activeTab === tool.id;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => setActiveTab((prev) => (prev === tool.id ? null : tool.id))}
                    className="relative min-w-[44px] min-h-[44px] flex flex-col items-center justify-center gap-0.5 cursor-pointer group"
                    aria-label={tool.label}
                  >
                    <div
                      className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors backdrop-blur-md border ${
                        isActive
                          ? 'bg-blue-600 border-blue-400 text-white shadow-lg shadow-blue-600/30'
                          : 'bg-black/70 border-white/20 text-white group-hover:bg-black/90'
                      }`}
                    >
                      {tool.icon}
                    </div>
                    {tool.badge && !isActive && (
                      <span className="absolute top-0.5 right-0.5 w-2.5 h-2.5 rounded-full bg-red-600 ring-2 ring-black" />
                    )}
                    <span className="text-[11px] font-medium text-white/95 drop-shadow">
                      {tool.label}
                    </span>
                  </button>
                );
              })}
            </aside>
          )}

          {/* Floating Preview Mode Exit Pill */}
          {isPreviewOnly && (
            <button
              type="button"
              onClick={() => setIsPreviewOnly(false)}
              className="absolute bottom-5 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-full bg-black/80 border border-white/20 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-xl"
            >
              <EyeOff className="w-3.5 h-3.5" />
              <span>Exit Preview</span>
            </button>
          )}
        </div>

        {/* Active Tool Adjustment Drawer (Slides open when a right-rail tool is selected) */}
        {!isPreviewOnly && activeTab && (
          <div className="bg-white text-black border-t lg:border-t-0 lg:border-l border-neutral-200 w-full lg:w-[410px] max-h-[45vh] lg:max-h-full lg:h-full flex flex-col shrink-0 z-30">
            <div className="px-4 py-2.5 border-b border-neutral-100 flex items-center justify-between shrink-0">
              <span className="text-xs font-semibold text-black">
                {rightRailTools.find((t) => t.id === activeTab)?.label}
              </span>
              <button
                type="button"
                onClick={() => setActiveTab(null)}
                className="min-h-[32px] px-2.5 py-1 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-[11px] font-semibold text-black flex items-center gap-1 cursor-pointer"
              >
                <ChevronDown className="w-3.5 h-3.5" />
                <span>Done</span>
              </button>
            </div>

            {exportError && (
              <div className="mx-4 mt-2 py-2 px-3 rounded-lg bg-red-50 text-xs text-red-700 flex items-center gap-2 shrink-0">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                <span className="flex-1">{exportError}</span>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {/* 1. ADD SOUND */}
              {activeTab === 'music' && (
                <div className="space-y-4">
                  <div className="pb-3 border-b border-neutral-100 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Music className="w-5 h-5 text-neutral-900 stroke-[1.75] shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-black truncate">
                          {selectedSound ? selectedSound.title : 'No Background Track'}
                        </p>
                        <p className="text-[11px] text-neutral-900 truncate">
                          {selectedSound
                            ? `${selectedSound.artist} · ${formatTime(selectedSound.durationSeconds)}`
                            : 'Select licensed or original Creator X audio'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {selectedSound && (
                        <button
                          type="button"
                          onClick={onClearSound}
                          className="px-2.5 py-1.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-xs font-semibold text-black cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={onOpenMusicLibrary}
                        className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        {selectedSound ? 'Change' : 'Browse Sounds'}
                      </button>
                    </div>
                  </div>

                  {selectedSound && (selectedSound.durationSeconds || 0) > 5 && (
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-semibold text-neutral-900">Sound Start Offset</span>
                        <span className="font-semibold tabular-nums text-black">
                          {formatTime(editState.musicTrimStart)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={Math.max(0, Math.floor((selectedSound.durationSeconds || 30) - 3))}
                        step={1}
                        value={editState.musicTrimStart}
                        onChange={(e) =>
                          onChangeEditState((p) => ({ ...p, musicTrimStart: Number(e.target.value) }))
                        }
                        className="w-full accent-blue-600 cursor-pointer"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* 2. TEXT OVERLAYS + INLINE EDIT + FONTS + TIMING */}
              {activeTab === 'text' && (
                <div className="space-y-4">
                  <div className="flex items-center gap-2 border-b border-neutral-200 focus-within:border-blue-600 pb-1.5">
                    <input
                      type="text"
                      value={selectedOverlay ? selectedOverlay.text : newOverlayText}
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
                      className="flex-1 py-1.5 bg-transparent text-xs text-black placeholder-neutral-400 outline-none"
                    />
                    {selectedOverlay ? (
                      <button
                        type="button"
                        onClick={() => setSelectedOverlayId(null)}
                        className="px-3 py-1.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-black text-xs font-semibold cursor-pointer"
                      >
                        New
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleAddTextOverlay}
                        disabled={!newOverlayText.trim()}
                        className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-40"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add</span>
                      </button>
                    )}
                  </div>

                  {/* Font Style Selector */}
                  <div className="grid grid-cols-4 gap-1.5">
                    {FONT_OPTIONS.map((f) => {
                      const activeFont = (selectedOverlay?.fontFamily || newOverlayFont) === f.id;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => {
                            if (selectedOverlay) {
                              onChangeEditState((p) => ({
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
                          className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold cursor-pointer ${
                            activeFont ? 'bg-black text-white' : 'bg-neutral-100 text-black hover:bg-neutral-200'
                          }`}
                        >
                          {f.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Color & Size */}
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2">
                      {TEXT_COLORS.map((c) => {
                        const activeColor = (selectedOverlay ? selectedOverlay.color : newOverlayColor) === c;
                        return (
                          <button
                            key={c}
                            type="button"
                            onClick={() => {
                              if (selectedOverlay) {
                                onChangeEditState((p) => ({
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
                            className={`w-6 h-6 rounded-full border cursor-pointer ${
                              activeColor ? 'ring-2 ring-blue-600 ring-offset-2 border-black' : 'border-neutral-300'
                            }`}
                            aria-label={`Color ${c}`}
                          />
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-2 flex-1 max-w-[160px]">
                      <span className="text-[11px] font-semibold text-neutral-900">Size</span>
                      <input
                        type="range"
                        min={18}
                        max={44}
                        value={selectedOverlay ? selectedOverlay.size : newOverlaySize}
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
                        className="w-full accent-blue-600 cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* Timing Controls for selected text on timed media */}
                  {selectedOverlay && isTimedMedia && (
                    <div className="pt-2 border-t border-neutral-100 grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="font-semibold text-neutral-900">Appear From</span>
                          <span className="font-semibold tabular-nums text-black">
                            {(selectedOverlay.startTime ?? 0).toFixed(1)}s
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={Math.max(0.5, (selectedOverlay.endTime || mediaDuration) - 0.5)}
                          step={0.5}
                          value={selectedOverlay.startTime ?? 0}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            onChangeEditState((p) => ({
                              ...p,
                              textOverlays: p.textOverlays.map((o) =>
                                o.id === selectedOverlay.id ? { ...o, startTime: val } : o
                              )
                            }));
                          }}
                          className="w-full accent-blue-600 cursor-pointer"
                        />
                      </div>
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="font-semibold text-neutral-900">Hide At</span>
                          <span className="font-semibold tabular-nums text-black">
                            {(selectedOverlay.endTime || mediaDuration).toFixed(1)}s
                          </span>
                        </div>
                        <input
                          type="range"
                          min={Math.min(mediaDuration, (selectedOverlay.startTime ?? 0) + 0.5)}
                          max={Math.max(1, mediaDuration)}
                          step={0.5}
                          value={selectedOverlay.endTime || mediaDuration}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            onChangeEditState((p) => ({
                              ...p,
                              textOverlays: p.textOverlays.map((o) =>
                                o.id === selectedOverlay.id ? { ...o, endTime: val } : o
                              )
                            }));
                          }}
                          className="w-full accent-red-600 cursor-pointer"
                        />
                      </div>
                    </div>
                  )}

                  {editState.textOverlays.length === 0 ? (
                    <p className="text-xs text-neutral-900">
                      Add text and drag it anywhere on your media above.
                    </p>
                  ) : (
                    <div className="divide-y divide-neutral-100 border-t border-neutral-100">
                      {editState.textOverlays.map((ov) => (
                        <div
                          key={ov.id}
                          onClick={() => setSelectedOverlayId(ov.id)}
                          className={`py-2 flex items-center justify-between cursor-pointer ${
                            selectedOverlayId === ov.id ? 'text-blue-600' : 'text-black'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-3 h-3 rounded-full border border-neutral-300 shrink-0"
                              style={{ backgroundColor: ov.color }}
                            />
                            <span className="text-xs font-bold truncate">{ov.text}</span>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveOverlay(ov.id);
                            }}
                            className="p-1 text-neutral-900 hover:text-red-600 cursor-pointer"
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

              {/* 3. STICKERS & GRAPHIC STAMPS */}
              {activeTab === 'stickers' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {STUDIO_STICKER_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleAddSticker(preset.id)}
                        style={{ backgroundColor: preset.bgColor, color: preset.textColor }}
                        className="py-2 px-2.5 rounded-lg text-[11px] font-bold tracking-wider uppercase border border-neutral-200 flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-90"
                      >
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: preset.accentColor }}
                        />
                        <span className="truncate">{preset.label}</span>
                      </button>
                    ))}
                  </div>

                  {selectedSticker && (
                    <div className="pt-3 border-t border-neutral-100 space-y-3">
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <div className="flex justify-between text-[11px]">
                            <span className="font-semibold text-neutral-900">Scale</span>
                            <span className="font-semibold tabular-nums text-black">
                              {(selectedSticker.size || 1).toFixed(2)}x
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0.7}
                            max={1.8}
                            step={0.05}
                            value={selectedSticker.size || 1}
                            onChange={(e) => {
                              const sz = Number(e.target.value);
                              onChangeEditState((p) => ({
                                ...p,
                                stickerOverlays: (p.stickerOverlays || []).map((s) =>
                                  s.id === selectedSticker.id ? { ...s, size: sz } : s
                                )
                              }));
                            }}
                            className="w-full accent-blue-600 cursor-pointer"
                          />
                        </div>
                        <div className="space-y-1">
                          <div className="flex justify-between text-[11px]">
                            <span className="font-semibold text-neutral-900">Tilt</span>
                            <span className="font-semibold tabular-nums text-black">
                              {selectedSticker.rotation || 0}°
                            </span>
                          </div>
                          <input
                            type="range"
                            min={-25}
                            max={25}
                            step={1}
                            value={selectedSticker.rotation || 0}
                            onChange={(e) => {
                              const rot = Number(e.target.value);
                              onChangeEditState((p) => ({
                                ...p,
                                stickerOverlays: (p.stickerOverlays || []).map((s) =>
                                  s.id === selectedSticker.id ? { ...s, rotation: rot } : s
                                )
                              }));
                            }}
                            className="w-full accent-black cursor-pointer"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {(editState.stickerOverlays || []).length > 0 && (
                    <div className="divide-y divide-neutral-100 border-t border-neutral-100">
                      {(editState.stickerOverlays || []).map((st) => (
                        <div
                          key={st.id}
                          onClick={() => setSelectedStickerId(st.id)}
                          className={`py-2 flex items-center justify-between cursor-pointer ${
                            selectedStickerId === st.id ? 'text-blue-600' : 'text-black'
                          }`}
                        >
                          <span className="text-xs font-bold">{st.label}</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveSticker(st.id);
                            }}
                            className="p-1 text-neutral-900 hover:text-red-600 cursor-pointer"
                            aria-label="Remove sticker"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* 4. FILTERS & VISUAL ADJUSTMENTS */}
              {activeTab === 'filters' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-black">Filter Presets</span>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeEditState((prev) => ({
                          ...prev,
                          filterPreset: DEFAULT_MEDIA_EDIT_STATE.filterPreset,
                          filterIntensity: DEFAULT_MEDIA_EDIT_STATE.filterIntensity,
                          brightness: DEFAULT_MEDIA_EDIT_STATE.brightness,
                          contrast: DEFAULT_MEDIA_EDIT_STATE.contrast,
                          saturation: DEFAULT_MEDIA_EDIT_STATE.saturation
                        }))
                      }
                      className="text-[11px] font-semibold text-blue-600 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset Look</span>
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
                            onChangeEditState((prev) => ({
                              ...prev,
                              filterPreset: preset.id as StudioFilterPreset
                            }))
                          }
                          className={`py-2 px-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                            active
                              ? 'bg-blue-600 text-white'
                              : 'bg-neutral-100 text-black hover:bg-neutral-200'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="space-y-3 pt-1">
                    {editState.filterPreset !== 'natural' && (
                      <div className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-semibold text-neutral-900">Intensity</span>
                          <span className="font-semibold tabular-nums text-black">{editState.filterIntensity}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={editState.filterIntensity}
                          onChange={(e) =>
                            onChangeEditState((p) => ({ ...p, filterIntensity: Number(e.target.value) }))
                          }
                          className="w-full accent-blue-600 cursor-pointer"
                        />
                      </div>
                    )}

                    <div className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-semibold text-neutral-900">Brightness</span>
                        <span className="font-semibold tabular-nums text-black">{editState.brightness}%</span>
                      </div>
                      <input
                        type="range"
                        min={60}
                        max={145}
                        value={editState.brightness}
                        onChange={(e) =>
                          onChangeEditState((p) => ({ ...p, brightness: Number(e.target.value) }))
                        }
                        className="w-full accent-black cursor-pointer"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-semibold text-neutral-900">Contrast</span>
                        <span className="font-semibold tabular-nums text-black">{editState.contrast}%</span>
                      </div>
                      <input
                        type="range"
                        min={60}
                        max={150}
                        value={editState.contrast}
                        onChange={(e) =>
                          onChangeEditState((p) => ({ ...p, contrast: Number(e.target.value) }))
                        }
                        className="w-full accent-black cursor-pointer"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-semibold text-neutral-900">Saturation</span>
                        <span className="font-semibold tabular-nums text-black">{editState.saturation}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={180}
                        value={editState.saturation}
                        onChange={(e) =>
                          onChangeEditState((p) => ({ ...p, saturation: Number(e.target.value) }))
                        }
                        className="w-full accent-black cursor-pointer"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* 5. CROP, ASPECT RATIO, ROTATE, FLIP */}
              {activeTab === 'crop' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-black">Aspect Ratio & Framing</span>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeEditState((p) => ({
                          ...p,
                          aspectRatio: '9:16',
                          zoom: 1,
                          panX: 0,
                          panY: 0,
                          rotation: 0,
                          flipH: false,
                          flipV: false
                        }))
                      }
                      className="text-[11px] font-semibold text-blue-600 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {([
                      { id: '9:16', label: '9:16 Vertical' },
                      { id: '1:1', label: '1:1 Square' },
                      { id: '16:9', label: '16:9 Wide' }
                    ] as const).map((ratio) => (
                      <button
                        key={ratio.id}
                        type="button"
                        onClick={() =>
                          onChangeEditState((p) => ({
                            ...p,
                            aspectRatio: ratio.id as StudioAspectRatio
                          }))
                        }
                        className={`py-2 px-2 rounded-lg text-xs font-semibold cursor-pointer ${
                          editState.aspectRatio === ratio.id
                            ? 'bg-blue-600 text-white'
                            : 'bg-neutral-100 text-black hover:bg-neutral-200'
                        }`}
                      >
                        {ratio.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onChangeEditState((p) => ({
                          ...p,
                          rotation: (((p.rotation + 90) % 360) as 0 | 90 | 180 | 270)
                        }))
                      }
                      className="py-2 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-xs font-semibold tabular-nums text-black flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      <span>{editState.rotation}°</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeEditState((p) => ({ ...p, flipH: !p.flipH }))}
                      className={`py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                        editState.flipH ? 'bg-black text-white' : 'bg-neutral-100 hover:bg-neutral-200 text-black'
                      }`}
                    >
                      <FlipHorizontal2 className="w-3.5 h-3.5" />
                      <span>Flip H</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeEditState((p) => ({ ...p, flipV: !p.flipV }))}
                      className={`py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                        editState.flipV ? 'bg-black text-white' : 'bg-neutral-100 hover:bg-neutral-200 text-black'
                      }`}
                    >
                      <FlipVertical2 className="w-3.5 h-3.5" />
                      <span>Flip V</span>
                    </button>
                  </div>

                  <div className="space-y-3">
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-semibold text-neutral-900">Zoom</span>
                        <span className="font-semibold tabular-nums text-black">{editState.zoom.toFixed(2)}x</span>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={2.5}
                        step={0.05}
                        value={editState.zoom}
                        onChange={(e) =>
                          onChangeEditState((p) => ({ ...p, zoom: Number(e.target.value) }))
                        }
                        className="w-full accent-blue-600 cursor-pointer"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px] text-neutral-900">
                          <span>Pan X</span>
                          <span className="font-semibold tabular-nums text-black">{Math.round(editState.panX * 100)}%</span>
                        </div>
                        <input
                          type="range"
                          min={-1}
                          max={1}
                          step={0.05}
                          value={editState.panX}
                          onChange={(e) =>
                            onChangeEditState((p) => ({ ...p, panX: Number(e.target.value) }))
                          }
                          className="w-full accent-black cursor-pointer"
                        />
                      </div>
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px] text-neutral-900">
                          <span>Pan Y</span>
                          <span className="font-semibold tabular-nums text-black">{Math.round(editState.panY * 100)}%</span>
                        </div>
                        <input
                          type="range"
                          min={-1}
                          max={1}
                          step={0.05}
                          value={editState.panY}
                          onChange={(e) =>
                            onChangeEditState((p) => ({ ...p, panY: Number(e.target.value) }))
                          }
                          className="w-full accent-black cursor-pointer"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* 6. VIDEO TRIM */}
              {activeTab === 'trim' && (
                mediaType === 'video' && !isMultiSlideshow ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold tabular-nums text-black">
                        Clip Duration: {formatTime(effectiveTrimEnd - effectiveTrimStart)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onChangeEditState((p) => ({
                            ...p,
                            trimStart: 0,
                            trimEnd: Number(mediaDuration.toFixed(1))
                          }))
                        }
                        className="text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer"
                      >
                        Reset Full Clip
                      </button>
                    </div>

                    <div className="space-y-3">
                      <div className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-semibold text-neutral-900">Start Time</span>
                          <span className="font-semibold tabular-nums text-black">{effectiveTrimStart.toFixed(1)}s</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={Math.max(0, effectiveTrimEnd - 0.5)}
                          step={0.1}
                          value={effectiveTrimStart}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            onChangeEditState((p) => ({ ...p, trimStart: val }));
                            if (videoRef.current) videoRef.current.currentTime = val;
                          }}
                          className="w-full accent-blue-600 cursor-pointer"
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-semibold text-neutral-900">End Time</span>
                          <span className="font-semibold tabular-nums text-black">{effectiveTrimEnd.toFixed(1)}s</span>
                        </div>
                        <input
                          type="range"
                          min={Math.min(mediaDuration, effectiveTrimStart + 0.5)}
                          max={Math.max(1, mediaDuration)}
                          step={0.1}
                          value={effectiveTrimEnd}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            onChangeEditState((p) => ({ ...p, trimEnd: val }));
                          }}
                          className="w-full accent-red-600 cursor-pointer"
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
                        className="w-full py-2.5 rounded-lg bg-black hover:bg-neutral-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>Preview Trimmed Clip</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="py-4 text-center space-y-1.5">
                    <Scissors className="w-5 h-5 text-neutral-900 mx-auto" />
                    <p className="text-xs font-bold text-black">Trim unavailable for photos</p>
                    <p className="text-[11px] text-neutral-900">
                      Trimming applies when editing video clips.
                    </p>
                  </div>
                )
              )}

              {/* 7. VOICEOVER NARRATION */}
              {activeTab === 'voiceover' && (
                <div className="space-y-4">
                  {voiceoverError && (
                    <div className="py-2 px-3 rounded-lg bg-red-50 text-xs text-red-700 flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                      <span>{voiceoverError}</span>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold text-black">
                        {isRecordingVoiceover
                          ? `Recording Voiceover (${formatTime(voiceoverSeconds)})`
                          : editState.voiceoverUrl
                          ? 'Voiceover Track Ready'
                          : 'Record Narration'}
                      </p>
                      <p className="text-[11px] text-neutral-900">
                        {isRecordingVoiceover
                          ? 'Speak clearly while your media plays'
                          : 'Tap Record to add your voice over the video or photo'}
                      </p>
                    </div>

                    {editState.voiceoverUrl && !isRecordingVoiceover && (
                      <button
                        type="button"
                        onClick={() =>
                          onChangeEditState((p) => ({ ...p, voiceoverUrl: undefined }))
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-neutral-100 hover:bg-red-50 text-red-600 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={isRecordingVoiceover ? handleStopVoiceover : handleStartVoiceover}
                    className={`w-full min-h-[44px] py-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer ${
                      isRecordingVoiceover
                        ? 'bg-red-600 hover:bg-red-700 text-white'
                        : 'bg-blue-600 hover:bg-blue-700 text-white'
                    }`}
                  >
                    {isRecordingVoiceover ? (
                      <>
                        <Square className="w-3.5 h-3.5 fill-white" />
                        <span>Stop Recording ({formatTime(voiceoverSeconds)})</span>
                      </>
                    ) : (
                      <>
                        <Mic className="w-4 h-4" />
                        <span>{editState.voiceoverUrl ? 'Re-record Voiceover' : 'Start Recording'}</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              {/* 8. VOLUME MIXER */}
              {activeTab === 'volume' && (
                <div className="space-y-4">
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold text-neutral-900">Original Video Audio</span>
                      <span className="font-semibold tabular-nums text-black">
                        {mediaType === 'video' && !isMultiSlideshow ? `${editState.originalVolume}%` : 'N/A'}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      disabled={mediaType !== 'video' || isMultiSlideshow}
                      value={editState.originalVolume}
                      onChange={(e) =>
                        onChangeEditState((p) => ({ ...p, originalVolume: Number(e.target.value) }))
                      }
                      className="w-full accent-black cursor-pointer disabled:opacity-40"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold text-neutral-900">
                        Added Sound {selectedSound ? `(${selectedSound.title})` : ''}
                      </span>
                      <span className="font-semibold tabular-nums text-black">
                        {selectedSound ? `${editState.musicVolume}%` : 'None added'}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      disabled={!selectedSound}
                      value={editState.musicVolume}
                      onChange={(e) =>
                        onChangeEditState((p) => ({ ...p, musicVolume: Number(e.target.value) }))
                      }
                      className="w-full accent-blue-600 cursor-pointer disabled:opacity-40"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold text-neutral-900">Voiceover Volume</span>
                      <span className="font-semibold tabular-nums text-black">
                        {editState.voiceoverUrl ? `${editState.voiceoverVolume ?? 100}%` : 'None recorded'}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      disabled={!editState.voiceoverUrl}
                      value={editState.voiceoverVolume ?? 100}
                      onChange={(e) =>
                        onChangeEditState((p) => ({ ...p, voiceoverVolume: Number(e.target.value) }))
                      }
                      className="w-full accent-red-600 cursor-pointer disabled:opacity-40"
                    />
                  </div>
                </div>
              )}

              {/* 9. GEMINI AI STUDIO */}
              {activeTab === 'ai' && (
                <AiRestylePanel
                  sourceUrl={sourceUrl}
                  originalBackupUrl={originalBackupUrl}
                  mediaType={mediaType}
                  editState={editState}
                  onApplyLookSuggestion={(s) => {
                    onChangeEditState((prev) => ({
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
          </div>
        )}
      </div>

      {/* Creator X Signature Export Loader */}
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
