import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  X,
  RotateCcw,
  ArrowLeft,
  Music,
  Check,
  Zap,
  ZapOff,
  Image as ImageIcon,
  Film,
  Camera as CameraIcon,
  Plus,
  Globe,
  AlertCircle,
  MicOff,
  RefreshCw,
  Trash2,
  BookmarkCheck,
  Sliders,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  Upload,
  Radio,
  Mic,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Sparkles,
  Timer,
  Grid3x3,
  FolderOpen,
  Users,
  Lock
} from 'lucide-react';
import { PendingCreateMediaItem, useCreatorX } from '../../services/creatorxState';
import { VideoCategory, CreatorSound, VideoDraft } from '../../types';
import { captureVideoThumbnail } from '../../utils/mediaThumbnail';
import {
  DEFAULT_MEDIA_EDIT_STATE,
  MediaEditState,
  captureFrameDataUrl
} from '../../utils/mediaProcessor';
import {
  CameraPermissionStatus,
  delayMs,
  detectCameraEnvironment,
  queryBrowserPermission,
  requestCameraVideoOnlyStream,
  requestMicrophoneAudioOnlyStream,
  stopMediaStreamTracks
} from '../../utils/cameraPermissions';
import { MediaEditor, MediaExportResult } from '../../components/creatorx/studio/MediaEditor';
import { MusicLibraryDrawer } from '../../components/creatorx/studio/MusicLibraryDrawer';
import { CreatorXLoader } from '../../components/creatorx/CreatorXLoader';
import { SignedOutWelcomeView } from '../../components/creatorx/SignedOutWelcomeView';

type CreateStage = 'gallery' | 'camera' | 'live' | 'selected_media' | 'edit' | 'publish';
type CameraCaptureMode = '15s' | '60s' | 'photo';
type GalleryFilter = 'all' | 'photos' | 'videos' | 'drafts' | 'uploads';
type CameraFilterId = 'natural' | 'vivid' | 'cinema' | 'bw' | 'warm' | 'cool';
type DeviceMediaItem = PendingCreateMediaItem;

interface GalleryGridItem {
  id: string;
  kind: 'device' | 'draft' | 'upload';
  url: string;
  thumbnailUrl?: string;
  type: 'video' | 'image';
  name: string;
  duration?: number;
  mediaItem?: DeviceMediaItem;
  draft?: VideoDraft;
}

const CAMERA_FILTERS: { id: CameraFilterId; label: string; css: string }[] = [
  { id: 'natural', label: 'Natural', css: 'none' },
  { id: 'vivid', label: 'Vivid', css: 'saturate(1.32) contrast(1.08)' },
  { id: 'cinema', label: 'Cinema', css: 'contrast(1.18) saturate(0.92) brightness(0.96)' },
  { id: 'warm', label: 'Warm', css: 'sepia(0.18) saturate(1.18) brightness(1.03)' },
  { id: 'cool', label: 'Cool', css: 'hue-rotate(12deg) saturate(1.08) contrast(1.05)' },
  { id: 'bw', label: 'B&W', css: 'grayscale(1) contrast(1.16)' }
];

function formatDurationBadge(seconds?: number): string {
  const s = Math.max(0, Math.round(seconds || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

export const CreateVideoScreen: React.FC = () => {
  const {
    publishVideo,
    setCurrentTab,
    createInitialStage,
    competitions,
    targetCompetitionForCreate,
    setTargetCompetitionForCreate,
    saveVideoAsDraft,
    saveVideoAsPrivate,
    editingDraft,
    setEditingDraft,
    deleteDraft,
    selectedSoundForCreate,
    setSelectedSoundForCreate,
    drafts,
    videos,
    privateVideos,
    getSoundById,
    currentUser,
    openAuthModal,
    recentAccounts,
    removeRecentAccount,
    privacySettings,
    updatePrivacySettings,
    deviceMediaLibrary,
    setDeviceMediaLibrary,
    pendingCreateMedia,
    setPendingCreateMedia,
    createPickerError,
    setCreatePickerError,
    openCreatePicker,
    clearPendingCreateMedia
  } = useCreatorX();

  const isAuthenticated = Boolean(currentUser && !currentUser.uid.startsWith('guest_'));

  const initialHasPending =
    !editingDraft && createInitialStage !== 'live' && pendingCreateMedia.length > 0;
  const initialAllImages =
    initialHasPending && pendingCreateMedia.every((i) => i.type === 'image');
  const initialFirst = initialHasPending ? pendingCreateMedia[0] : null;

  const [stage, setStage] = useState<CreateStage>(
    editingDraft
      ? 'edit'
      : createInitialStage === 'live'
      ? 'live'
      : createInitialStage === 'camera'
      ? 'camera'
      : initialHasPending
      ? 'selected_media'
      : 'gallery'
  );
  const [selectionOrigin, setSelectionOrigin] = useState<'gallery' | 'camera' | 'draft'>(
    editingDraft ? 'draft' : createInitialStage === 'camera' ? 'camera' : 'gallery'
  );

  // Entry & Gallery Hub States
  const [galleryFilter, setGalleryFilter] = useState<GalleryFilter>('all');
  const [isCameraGalleryOpen, setIsCameraGalleryOpen] = useState(false);

  // Camera & Capability States
  const videoPreviewRef = useRef<HTMLVideoElement>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const timerIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const countdownIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const liveTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordingSecondsRef = useRef(0);
  const activeDeviceIdRef = useRef<string | undefined>(undefined);
  const videoDevicesRef = useRef<MediaDeviceInfo[]>([]);

  const [activeCameraStream, setActiveCameraStream] = useState<MediaStream | null>(null);
  const [cameraMode, setCameraMode] = useState<CameraCaptureMode>('15s');
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [isRecording, setIsRecording] = useState(false);
  const [isSwitchingCamera, setIsSwitchingCamera] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [cameraPermissionState, setCameraPermissionState] =
    useState<CameraPermissionStatus>('checking');
  const [cameraError, setCameraError] = useState<{ title: string; message: string } | null>(null);
  const [micMutedNotice, setMicMutedNotice] = useState<string | null>(null);
  const [supportsFlip, setSupportsFlip] = useState(false);
  const [supportsTorch, setSupportsTorch] = useState(false);
  const [isFlashOn, setIsFlashOn] = useState(false);
  const [showGridOverlay, setShowGridOverlay] = useState(false);
  const [timerDelaySec, setTimerDelaySec] = useState<0 | 3 | 10>(0);
  const [countdownRemaining, setCountdownRemaining] = useState<number | null>(null);
  const [cameraFilterId, setCameraFilterId] = useState<CameraFilterId>('natural');
  const [showCameraEffectsBar, setShowCameraEffectsBar] = useState(false);

  // LIVE Broadcast States
  const [liveTitle, setLiveTitle] = useState('');
  const [isLiveBroadcasting, setIsLiveBroadcasting] = useState(false);
  const [isLiveMicMuted, setIsLiveMicMuted] = useState(false);
  const [liveElapsedSeconds, setLiveElapsedSeconds] = useState(0);
  const [liveSetupNotice, setLiveSetupNotice] = useState<string | null>(null);

  const coverFileInputRef = useRef<HTMLInputElement>(null);
  const previewVideoRef = useRef<HTMLVideoElement>(null);
  const lastSyncedPendingKeyRef = useRef<string>(
    initialHasPending ? pendingCreateMedia.map((i) => i.id).join('|') : ''
  );

  // Selected / Edited media state
  const [previewItems, setPreviewItems] = useState<DeviceMediaItem[]>(() =>
    initialHasPending ? pendingCreateMedia : []
  );
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(true);
  const [isPreviewMuted, setIsPreviewMuted] = useState(false);
  const [rawMediaUrl, setRawMediaUrl] = useState<string | null>(
    editingDraft?.videoUrl || initialFirst?.url || null
  );
  const [multiImageUrls, setMultiImageUrls] = useState<string[] | undefined>(
    initialHasPending && pendingCreateMedia.length > 1 && initialAllImages
      ? pendingCreateMedia.map((i) => i.url)
      : undefined
  );
  const [activeSelectedPreviewIdx, setActiveSelectedPreviewIdx] = useState(0);
  const [originalImageBackupUrl, setOriginalImageBackupUrl] = useState<string | null>(
    editingDraft?.mediaType === 'image'
      ? editingDraft.videoUrl
      : initialFirst?.type === 'image'
      ? initialFirst.url
      : null
  );
  const [hasAcceptedRestyle, setHasAcceptedRestyle] = useState(false);
  const [mediaType, setMediaType] = useState<'video' | 'image'>(
    editingDraft?.mediaType || initialFirst?.type || 'video'
  );
  const [mediaDurationHint, setMediaDurationHint] = useState<number>(
    editingDraft?.durationSeconds ||
      (initialHasPending
        ? initialAllImages && pendingCreateMedia.length > 1
          ? pendingCreateMedia.length * 3
          : initialFirst?.duration || (initialFirst?.type === 'image' ? 5 : 15)
        : 15)
  );

  const [editState, setEditState] = useState<MediaEditState>(() => ({
    ...DEFAULT_MEDIA_EDIT_STATE,
    aspectRatio: editingDraft?.aspectRatio || '9:16',
    musicTrimStart: editingDraft?.soundTrimStart || 0,
    originalVolume: editingDraft?.originalAudioVolume ?? 100,
    musicVolume: editingDraft?.musicVolume ?? 70
  }));

  // Final exported media ready for Screen 4 Publish
  const [exportedResult, setExportedResult] = useState<MediaExportResult | null>(
    editingDraft
      ? {
          mediaUrl: editingDraft.videoUrl,
          thumbnailDataUrl: editingDraft.thumbnailUrl,
          durationSeconds: editingDraft.durationSeconds || 15,
          mediaType: editingDraft.mediaType || 'video'
        }
      : null
  );

  // Cover Image Selection State
  const [customCoverUrl, setCustomCoverUrl] = useState<string | undefined>(
    editingDraft?.thumbnailUrl
  );
  const [showCoverPicker, setShowCoverPicker] = useState(false);
  const [coverScrubSec, setCoverScrubSec] = useState(0.5);
  const [coverCandidatePreview, setCoverCandidatePreview] = useState<string | undefined>(undefined);
  const [isCapturingCover, setIsCapturingCover] = useState(false);

  // Selected Sound & Library Drawer
  const initialDraftSound = editingDraft?.soundId ? getSoundById(editingDraft.soundId) : null;
  const [selectedSound, setSelectedSound] = useState<CreatorSound | null>(
    selectedSoundForCreate || initialDraftSound || null
  );
  const [showMusicDrawer, setShowMusicDrawer] = useState(false);

  // Post Metadata Fields
  const [caption, setCaption] = useState(editingDraft?.caption || '');
  const [hashtags, setHashtags] = useState<string[]>(
    editingDraft?.hashtags && editingDraft.hashtags.length > 0 ? editingDraft.hashtags : ['CreatorX']
  );
  const [customTagInput, setCustomTagInput] = useState('');
  const [category, setCategory] = useState<VideoCategory>(editingDraft?.category || 'comedy');
  const [selectedCompetitionId, setSelectedCompetitionId] = useState<string | null>(
    editingDraft?.competitionId || targetCompetitionForCreate || null
  );
  const [visibility, setVisibility] = useState<'public' | 'followers' | 'private'>('public');
  const [allowComments, setAllowComments] = useState(editingDraft?.allowComments !== false);

  // Publish / Upload Progress States
  const [isPublishing, setIsPublishing] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);

  const publishMusicAudioRef = useRef<HTMLAudioElement>(null);

  const activeCameraFilterCss = useMemo(
    () => CAMERA_FILTERS.find((f) => f.id === cameraFilterId)?.css || 'none',
    [cameraFilterId]
  );

  // Real user uploads (from videos & privateVideos belonging to the signed-in user)
  const myUploadItems = useMemo<GalleryGridItem[]>(() => {
    if (!currentUser || currentUser.uid.startsWith('guest_')) return [];
    const seen = new Set<string>();
    const combined = [...videos, ...privateVideos].filter((v) => {
      if (!v?.id || !v.videoUrl) return false;
      if (v.creatorId !== currentUser.uid) return false;
      if (seen.has(v.id)) return false;
      seen.add(v.id);
      return true;
    });
    return combined.map((v) => ({
      id: `upload-${v.id}`,
      kind: 'upload',
      url: v.videoUrl,
      thumbnailUrl: v.thumbnailUrl || (v.mediaType === 'image' ? v.videoUrl : undefined),
      type: v.mediaType === 'image' ? 'image' : 'video',
      name: v.caption || 'Creator X upload',
      duration: v.durationSeconds,
      mediaItem: {
        id: `upload-${v.id}`,
        file: new File([], `upload-${v.id}.${v.mediaType === 'image' ? 'jpg' : 'mp4'}`, {
          type: v.mediaType === 'image' ? 'image/jpeg' : 'video/mp4'
        }),
        url: v.videoUrl,
        type: v.mediaType === 'image' ? 'image' : 'video',
        name: v.caption || 'Creator X upload',
        duration: v.durationSeconds
      }
    }));
  }, [videos, privateVideos, currentUser]);

  // Unified real gallery items (Device session picks + Drafts + User uploads) — ZERO mock assets
  const filteredGalleryItems = useMemo<GalleryGridItem[]>(() => {
    const deviceEntries: GalleryGridItem[] = deviceMediaLibrary.map((m) => ({
      id: m.id,
      kind: 'device',
      url: m.url,
      thumbnailUrl: m.type === 'image' ? m.url : undefined,
      type: m.type,
      name: m.name,
      duration: m.duration,
      mediaItem: m
    }));

    const draftEntries: GalleryGridItem[] = drafts.map((d) => ({
      id: `draft-${d.id}`,
      kind: 'draft',
      url: d.videoUrl,
      thumbnailUrl: d.thumbnailUrl || (d.mediaType === 'image' ? d.videoUrl : undefined),
      type: d.mediaType === 'image' ? 'image' : 'video',
      name: d.caption || 'Saved Draft',
      duration: d.durationSeconds,
      draft: d
    }));

    if (galleryFilter === 'photos') {
      return [...deviceEntries, ...myUploadItems].filter((item) => item.type === 'image');
    }
    if (galleryFilter === 'videos') {
      return [...deviceEntries, ...myUploadItems].filter((item) => item.type === 'video');
    }
    if (galleryFilter === 'drafts') {
      return draftEntries;
    }
    if (galleryFilter === 'uploads') {
      return myUploadItems;
    }
    return [...deviceEntries, ...draftEntries, ...myUploadItems];
  }, [deviceMediaLibrary, drafts, myUploadItems, galleryFilter]);

  const stopCameraStream = () => {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
    setCountdownRemaining(null);
    if (liveTimerRef.current) {
      clearInterval(liveTimerRef.current);
      liveTimerRef.current = null;
    }
    setIsLiveBroadcasting(false);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {}
    }
    mediaStreamRef.current = stopMediaStreamTracks(mediaStreamRef.current);
    micStreamRef.current = stopMediaStreamTracks(micStreamRef.current);
    setActiveCameraStream(null);
    if (videoPreviewRef.current) {
      videoPreviewRef.current.srcObject = null;
    }
    setSupportsTorch(false);
    setIsFlashOn(false);
  };

  const inspectCapabilities = async (stream: MediaStream) => {
    try {
      const videoTrack = stream.getVideoTracks()[0];
      const caps =
        videoTrack && typeof videoTrack.getCapabilities === 'function'
          ? (videoTrack.getCapabilities() as any)
          : null;

      setSupportsTorch(Boolean(caps?.torch));

      const facingModesCap = Array.isArray(caps?.facingMode) ? caps.facingMode : [];
      let cameras: MediaDeviceInfo[] = [];
      if (navigator.mediaDevices?.enumerateDevices) {
        const devices = await navigator.mediaDevices.enumerateDevices();
        cameras = devices.filter((d) => d.kind === 'videoinput');
        videoDevicesRef.current = cameras;
      }

      setSupportsFlip(cameras.length > 1 || facingModesCap.length > 1);
    } catch {
      setSupportsTorch(false);
      setSupportsFlip(false);
    }
  };

  const startCameraStream = async (options?: {
    facing?: 'user' | 'environment';
    preferExactFacing?: boolean;
    preferredDeviceId?: string;
  }) => {
    const targetFacing = options?.facing ?? facingMode;
    setCameraError(null);
    setCameraPermissionState((prev) => (prev === 'granted' ? 'granted' : 'checking'));

    mediaStreamRef.current = stopMediaStreamTracks(mediaStreamRef.current);
    micStreamRef.current = stopMediaStreamTracks(micStreamRef.current);
    setActiveCameraStream(null);

    if (options?.preferExactFacing) {
      await delayMs(140);
    }

    const result = await requestCameraVideoOnlyStream({
      facingMode: targetFacing,
      preferExactFacing: options?.preferExactFacing,
      preferredDeviceId: options?.preferredDeviceId
    });

    if (result.stream) {
      mediaStreamRef.current = result.stream;
      activeDeviceIdRef.current = result.activeDeviceId;
      setActiveCameraStream(result.stream);
      if (result.activeFacingMode) {
        setFacingMode(result.activeFacingMode);
      }
      setCameraPermissionState('granted');
      setCameraError(null);
      await inspectCapabilities(result.stream);
    } else {
      setCameraPermissionState(result.status);
      setCameraError({
        title: result.errorTitle || 'Camera Unavailable',
        message:
          result.errorMessage ||
          'Unable to access camera. You can still select photos or videos from your Gallery.'
      });
    }
  };

  useEffect(() => {
    if (createInitialStage === 'live' && !editingDraft) {
      setStage('live');
    } else if (createInitialStage === 'camera' && !editingDraft) {
      setStage('camera');
    }
  }, [createInitialStage, editingDraft]);

  useEffect(() => {
    if (createPickerError) {
      setErrorMessage(createPickerError);
    }
  }, [createPickerError]);

  // Sync device-picked files directly into Selected Media Preview (fixing the Back/Add/Next loop)
  useEffect(() => {
    if (editingDraft || createInitialStage === 'live') return;
    const key = pendingCreateMedia.map((i) => i.id).join('|');
    if (!key || key === lastSyncedPendingKeyRef.current) return;

    const prevCount = lastSyncedPendingKeyRef.current
      ? lastSyncedPendingKeyRef.current.split('|').filter(Boolean).length
      : 0;
    lastSyncedPendingKeyRef.current = key;

    setPreviewItems(pendingCreateMedia);
    setIsPreviewPlaying(true);
    setIsPreviewMuted(false);
    setIsCameraGalleryOpen(false);

    const first = pendingCreateMedia[0];
    const allPhotos = pendingCreateMedia.every((i) => i.type === 'image');
    const targetIdx =
      pendingCreateMedia.length > prevCount && prevCount > 0 ? prevCount : 0;

    if (pendingCreateMedia.length > 1 && allPhotos) {
      resetStudioForNewMedia(
        first.url,
        'image',
        pendingCreateMedia.length * 3,
        'selected_media',
        'gallery',
        pendingCreateMedia.map((i) => i.url)
      );
    } else {
      const displayItem = pendingCreateMedia[Math.min(targetIdx, pendingCreateMedia.length - 1)];
      resetStudioForNewMedia(
        displayItem.url,
        displayItem.type,
        displayItem.duration || (displayItem.type === 'image' ? 5 : 15),
        'selected_media',
        'gallery',
        undefined
      );
      setActiveSelectedPreviewIdx(Math.min(targetIdx, pendingCreateMedia.length - 1));
    }
  }, [pendingCreateMedia, createInitialStage, editingDraft]);

  useEffect(() => {
    if (currentUser && !currentUser.uid.startsWith('guest_')) {
      setLiveSetupNotice(null);
    }
  }, [currentUser]);

  useEffect(() => {
    const videoEl = videoPreviewRef.current;
    if ((stage === 'camera' || stage === 'live') && videoEl && activeCameraStream) {
      if (videoEl.srcObject !== activeCameraStream) {
        videoEl.srcObject = activeCameraStream;
      }
      videoEl.play().catch(() => {});
    }
  }, [stage, activeCameraStream]);

  // Initialize camera ONLY when entering Camera or Live stage; clean up when leaving
  useEffect(() => {
    let active = true;
    let permStatusObj: PermissionStatus | undefined;

    const init = async () => {
      if (!isAuthenticated || (stage !== 'camera' && stage !== 'live')) {
        stopCameraStream();
        return;
      }

      const env = detectCameraEnvironment();
      if (!env.isSecureContext) {
        setCameraPermissionState('insecure_context');
        setCameraError({
          title: 'HTTPS Required for Camera',
          message:
            'Camera access requires a secure HTTPS connection on mobile and desktop browsers. Open Creator X over HTTPS or choose media from your Gallery.'
        });
        return;
      }

      if (!env.hasMediaDevices) {
        setCameraPermissionState('unavailable');
        setCameraError({
          title: 'Camera API Unavailable',
          message:
            'In-app camera capture is unsupported in this browser. Choose media from your Gallery instead.'
        });
        return;
      }

      if (env.isPermissionsPolicyBlocked) {
        setCameraPermissionState('iframe_blocked');
        setCameraError({
          title: 'Camera Restricted in Embedded Preview',
          message:
            'The embedded preview frame disables camera access. Open Creator X in a full HTTPS tab or choose media from your Gallery.'
        });
        return;
      }

      const perm = await queryBrowserPermission('camera');
      if (!active) return;

      if (perm.statusObj) {
        permStatusObj = perm.statusObj;
        permStatusObj.onchange = () => {
          if (!active || (stage !== 'camera' && stage !== 'live')) return;
          if (permStatusObj?.state === 'granted' && !mediaStreamRef.current) {
            startCameraStream({ facing: facingMode });
          } else if (permStatusObj?.state === 'denied') {
            stopCameraStream();
            setCameraPermissionState('denied');
            setCameraError({
              title: 'Camera Permission Needed',
              message:
                'Camera permission is blocked in browser settings. Enable Camera access and tap Retry Camera.'
            });
          }
        };
      }

      await startCameraStream({ facing: facingMode });
    };

    init();

    return () => {
      active = false;
      if (permStatusObj) {
        permStatusObj.onchange = null;
      }
      stopCameraStream();
    };
  }, [stage]);

  // Sync optional background soundtrack when viewing final publish preview
  useEffect(() => {
    const audio = publishMusicAudioRef.current;
    if (!audio) return;
    if (
      stage !== 'publish' ||
      !selectedSound?.audioUrl ||
      (exportedResult?.mediaType === 'video' && exportedResult?.editorBakedAudio)
    ) {
      audio.pause();
      return;
    }
    audio.src = selectedSound.audioUrl;
    audio.currentTime = Math.max(0, editState.musicTrimStart || 0);
    audio.volume = Math.max(0, Math.min(1, editState.musicVolume / 100));
    audio.loop = true;
    audio.play().catch(() => {});
    return () => {
      audio.pause();
    };
  }, [stage, selectedSound?.audioUrl, exportedResult?.mediaType, exportedResult?.editorBakedAudio]);

  const handleFlipCamera = async (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!supportsFlip || isRecording || isSwitchingCamera) return;
    setIsSwitchingCamera(true);

    const nextFacing: 'user' | 'environment' = facingMode === 'user' ? 'environment' : 'user';
    const cameras = videoDevicesRef.current;

    let candidateDeviceId: string | undefined;
    if (cameras.length > 1) {
      const targetRegex =
        nextFacing === 'environment' ? /back|rear|environment/i : /front|user|selfie/i;
      const labelMatch = cameras.find(
        (d) => targetRegex.test(d.label) && d.deviceId !== activeDeviceIdRef.current
      );
      if (labelMatch) {
        candidateDeviceId = labelMatch.deviceId;
      } else {
        const currentIdx = cameras.findIndex((d) => d.deviceId === activeDeviceIdRef.current);
        if (currentIdx !== -1) {
          candidateDeviceId = cameras[(currentIdx + 1) % cameras.length].deviceId;
        }
      }
    }

    setFacingMode(nextFacing);
    await startCameraStream({
      facing: nextFacing,
      preferExactFacing: true,
      preferredDeviceId: candidateDeviceId
    });
    setIsSwitchingCamera(false);
  };

  const handleToggleFlash = async (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!supportsTorch) return;
    const track = mediaStreamRef.current?.getVideoTracks()[0];
    if (track && 'applyConstraints' in track) {
      try {
        const nextState = !isFlashOn;
        await (track as any).applyConstraints({ advanced: [{ torch: nextState }] });
        setIsFlashOn(nextState);
      } catch {
        setSupportsTorch(false);
        setIsFlashOn(false);
      }
    }
  };

  const resetStudioForNewMedia = (
    url: string,
    type: 'video' | 'image',
    durationSec: number,
    nextStage: CreateStage,
    origin: 'gallery' | 'camera' | 'draft',
    extraImageUrls?: string[]
  ) => {
    setRawMediaUrl(url);
    setMultiImageUrls(extraImageUrls);
    setActiveSelectedPreviewIdx(0);
    setOriginalImageBackupUrl(type === 'image' ? url : null);
    setHasAcceptedRestyle(false);
    setMediaType(type);
    setMediaDurationHint(durationSec);
    setExportedResult(null);
    setCustomCoverUrl(undefined);
    setSelectionOrigin(origin);
    setEditState({
      ...DEFAULT_MEDIA_EDIT_STATE,
      trimStart: 0,
      trimEnd: type === 'video' ? Number(durationSec.toFixed(1)) : 0
    });
    setStage(nextStage);
  };

  const handleStartRecording = async () => {
    if (!mediaStreamRef.current || isRecording) return;
    recordedChunksRef.current = [];
    setMicMutedNotice(null);
    const maxSeconds = cameraMode === '15s' ? 15 : 60;

    let combinedTracks: MediaStreamTrack[] = [...mediaStreamRef.current.getVideoTracks()];
    micStreamRef.current = stopMediaStreamTracks(micStreamRef.current);

    const micResult = await requestMicrophoneAudioOnlyStream();
    if (micResult.stream) {
      micStreamRef.current = micResult.stream;
      combinedTracks = [...combinedTracks, ...micResult.stream.getAudioTracks()];
    } else if (micResult.warning) {
      setMicMutedNotice(micResult.warning);
    }

    try {
      const recordStream = new MediaStream(combinedTracks);
      const hasAudio = recordStream.getAudioTracks().length > 0;
      const mimeTypes = hasAudio
        ? ['video/webm;codecs=vp8,opus', 'video/webm;codecs=vp9,opus', 'video/webm', 'video/mp4']
        : ['video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
      const selectedMime = mimeTypes.find((type) => MediaRecorder.isTypeSupported(type)) || '';
      const recorder = selectedMime
        ? new MediaRecorder(recordStream, { mimeType: selectedMime })
        : new MediaRecorder(recordStream);

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          recordedChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const mime = recorder.mimeType || 'video/webm';
        const blob = new Blob(recordedChunksRef.current, { type: mime });
        const url = URL.createObjectURL(blob);
        const dur = Math.max(1, recordingSecondsRef.current || 3);
        const capturedItem: DeviceMediaItem = {
          id: `cam-${Date.now()}`,
          file: new File([blob], `camera_${Date.now()}.webm`, { type: mime }),
          url,
          type: 'video',
          name: 'Camera recording',
          duration: dur
        };
        setDeviceMediaLibrary((prev) => [capturedItem, ...prev].slice(0, 60));
        lastSyncedPendingKeyRef.current = capturedItem.id;
        setPendingCreateMedia([capturedItem]);
        setPreviewItems([capturedItem]);
        setIsPreviewPlaying(true);
        setIsPreviewMuted(false);
        micStreamRef.current = stopMediaStreamTracks(micStreamRef.current);
        stopCameraStream();
        resetStudioForNewMedia(url, 'video', dur, 'selected_media', 'camera');
      };

      recorder.start(150);
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      setRecordingSeconds(0);
      recordingSecondsRef.current = 0;

      timerIntervalRef.current = setInterval(() => {
        recordingSecondsRef.current += 1;
        const nextSec = recordingSecondsRef.current;
        setRecordingSeconds(nextSec);
        if (nextSec >= maxSeconds) {
          handleStopRecording();
        }
      }, 1000);
    } catch {
      micStreamRef.current = stopMediaStreamTracks(micStreamRef.current);
      setCameraError({
        title: 'Recording Unsupported',
        message: 'Video recording could not start on this browser. Try Photo capture or choose from Gallery.'
      });
    }
  };

  const handleStopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    setIsRecording(false);
  };

  const handleCapturePhoto = () => {
    const video = videoPreviewRef.current;
    if (!video) return;

    try {
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth || 720;
      canvas.height = video.videoHeight || 1280;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      if (activeCameraFilterCss !== 'none') {
        ctx.filter = activeCameraFilterCss;
      }
      if (facingMode === 'user') {
        ctx.translate(canvas.width, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      canvas.toBlob(
        (blob) => {
          if (!blob) return;
          const url = URL.createObjectURL(blob);
          const capturedItem: DeviceMediaItem = {
            id: `cam-img-${Date.now()}`,
            file: new File([blob], `photo_${Date.now()}.jpg`, { type: 'image/jpeg' }),
            url,
            type: 'image',
            name: 'Camera photo'
          };
          setDeviceMediaLibrary((prev) => [capturedItem, ...prev].slice(0, 60));
          lastSyncedPendingKeyRef.current = capturedItem.id;
          setPendingCreateMedia([capturedItem]);
          setPreviewItems([capturedItem]);
          stopCameraStream();
          resetStudioForNewMedia(url, 'image', 5, 'selected_media', 'camera');
        },
        'image/jpeg',
        0.92
      );
    } catch {
      setCameraError({
        title: 'Snapshot Failed',
        message: 'Failed to capture snapshot photo.'
      });
    }
  };

  const executeShutterAction = () => {
    if (cameraMode === 'photo') {
      handleCapturePhoto();
    } else if (isRecording) {
      handleStopRecording();
    } else {
      handleStartRecording();
    }
  };

  const handleShutterTap = () => {
    if (countdownRemaining !== null) {
      if (countdownIntervalRef.current) {
        clearInterval(countdownIntervalRef.current);
        countdownIntervalRef.current = null;
      }
      setCountdownRemaining(null);
      return;
    }
    if (isRecording) {
      handleStopRecording();
      return;
    }
    if (timerDelaySec > 0) {
      let rem: number = timerDelaySec;
      setCountdownRemaining(rem);
      countdownIntervalRef.current = setInterval(() => {
        rem -= 1;
        if (rem <= 0) {
          if (countdownIntervalRef.current) {
            clearInterval(countdownIntervalRef.current);
            countdownIntervalRef.current = null;
          }
          setCountdownRemaining(null);
          executeShutterAction();
        } else {
          setCountdownRemaining(rem);
        }
      }, 1000);
      return;
    }
    executeShutterAction();
  };

  const handleToggleGallerySelection = (entry: GalleryGridItem) => {
    if (entry.kind === 'draft' && entry.draft) {
      const d = entry.draft;
      setEditingDraft(d);
      setCaption(d.caption);
      setHashtags(d.hashtags || ['CreatorX']);
      setCategory(d.category);
      setIsCameraGalleryOpen(false);
      stopCameraStream();
      resetStudioForNewMedia(
        d.videoUrl,
        d.mediaType || 'video',
        d.durationSeconds || 15,
        'edit',
        'draft'
      );
      return;
    }

    if (!entry.mediaItem) return;
    const item = entry.mediaItem;
    const exists = pendingCreateMedia.some((p) => p.id === item.id);
    const next = exists
      ? pendingCreateMedia.filter((p) => p.id !== item.id)
      : [...pendingCreateMedia, item].slice(0, 10);

    lastSyncedPendingKeyRef.current = next.map((i) => i.id).join('|');
    setPendingCreateMedia(next);
    setPreviewItems(next);
  };

  const handleProceedFromGallerySelection = (targetStage: 'selected_media' | 'edit') => {
    const items = pendingCreateMedia.length > 0 ? pendingCreateMedia : previewItems;
    if (items.length === 0) {
      openCreatePicker({ immediatePicker: true, acceptMode: 'all', append: false });
      return;
    }
    setIsCameraGalleryOpen(false);
    stopCameraStream();
    lastSyncedPendingKeyRef.current = items.map((i) => i.id).join('|');
    setPreviewItems(items);
    const allPhotos = items.every((i) => i.type === 'image');
    if (items.length > 1 && allPhotos) {
      resetStudioForNewMedia(
        items[0].url,
        'image',
        items.length * 3,
        targetStage,
        'gallery',
        items.map((i) => i.url)
      );
    } else {
      resetStudioForNewMedia(
        items[0].url,
        items[0].type,
        items[0].duration || (items[0].type === 'image' ? 5 : 15),
        targetStage,
        'gallery',
        undefined
      );
    }
  };

  const handleProceedFromSelectedToEditor = () => {
    const items = previewItems.length > 0 ? previewItems : pendingCreateMedia;
    if (items.length === 0) {
      setStage('gallery');
      return;
    }
    const allPhotos = items.every((i) => i.type === 'image');
    if (items.length > 1 && allPhotos) {
      resetStudioForNewMedia(
        items[0].url,
        'image',
        items.length * 3,
        'edit',
        selectionOrigin,
        items.map((i) => i.url)
      );
    } else {
      const safeIdx = Math.min(activeSelectedPreviewIdx, items.length - 1);
      const activeItem = items[Math.max(0, safeIdx)];
      resetStudioForNewMedia(
        activeItem.url,
        activeItem.type,
        activeItem.duration || (activeItem.type === 'image' ? 5 : 15),
        'edit',
        selectionOrigin,
        undefined
      );
    }
  };

  const handleRemovePreviewItem = (itemId: string) => {
    const next = previewItems.filter((item) => item.id !== itemId);

    lastSyncedPendingKeyRef.current = next.map((i) => i.id).join('|');
    setPreviewItems(next);
    setPendingCreateMedia(next);

    if (next.length === 0) {
      setRawMediaUrl(null);
      setMultiImageUrls(undefined);
      setStage(selectionOrigin === 'camera' ? 'camera' : 'gallery');
      return;
    }

    const nextIdx = Math.min(activeSelectedPreviewIdx, next.length - 1);
    setActiveSelectedPreviewIdx(nextIdx);
    const active = next[nextIdx];
    setRawMediaUrl(active.url);
    setMediaType(active.type);
    const allPhotos = next.every((i) => i.type === 'image');
    if (next.length > 1 && allPhotos) {
      setMultiImageUrls(next.map((i) => i.url));
      setMediaDurationHint(next.length * 3);
    } else {
      setMultiImageUrls(undefined);
      setOriginalImageBackupUrl(active.type === 'image' ? active.url : null);
      setMediaDurationHint(active.duration || (active.type === 'image' ? 5 : 15));
    }
  };

  const handleAddHashtag = (tag: string) => {
    const clean = tag.replace(/^#/, '').trim();
    if (clean && !hashtags.includes(clean)) {
      setHashtags((prev) => [...prev, clean]);
    }
    setCustomTagInput('');
  };

  const handleRemoveHashtag = (tag: string) => {
    setHashtags((prev) => prev.filter((t) => t !== tag));
  };

  // Cover Image Scrubber & Custom Cover Upload
  const handleScrubCoverFrame = async (sec: number) => {
    setCoverScrubSec(sec);
    const activeUrl = exportedResult?.mediaUrl || rawMediaUrl;
    const activeType = exportedResult?.mediaType || mediaType;
    if (!activeUrl || activeType !== 'video') return;
    setIsCapturingCover(true);
    try {
      const frame = await captureFrameDataUrl(activeUrl, 'video', sec);
      setCoverCandidatePreview(frame);
    } catch {
      // keep previous frame preview if decode fails
    } finally {
      setIsCapturingCover(false);
    }
  };

  const handleCustomCoverFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (coverFileInputRef.current) coverFileInputRef.current.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCoverCandidatePreview(reader.result);
        setCustomCoverUrl(reader.result);
        setShowCoverPicker(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveDraft = async (overrideExport?: MediaExportResult) => {
    const finalMediaUrl = overrideExport?.mediaUrl || exportedResult?.mediaUrl || rawMediaUrl;
    const finalType = overrideExport?.mediaType || exportedResult?.mediaType || mediaType;
    const finalDuration =
      overrideExport?.durationSeconds || exportedResult?.durationSeconds || mediaDurationHint;

    if (!finalMediaUrl) return;

    setIsPublishing(true);
    setStatusMessage('Saving draft...');
    setErrorMessage(null);

    try {
      const activeComp = competitions.find((c) => c.id === selectedCompetitionId);
      const thumbnailUrl =
        customCoverUrl ||
        overrideExport?.thumbnailDataUrl ||
        exportedResult?.thumbnailDataUrl ||
        (finalType === 'image' ? finalMediaUrl : await captureVideoThumbnail(finalMediaUrl));

      await saveVideoAsDraft({
        videoUrl: finalMediaUrl,
        thumbnailUrl,
        mediaType: finalType,
        caption: caption.trim() || 'Untitled Draft',
        hashtags,
        category,
        competitionId: selectedCompetitionId,
        arenaCategory: activeComp?.category || null,
        durationSeconds: finalDuration,
        aspectRatio: editState.aspectRatio,
        soundId: selectedSound?.id,
        soundTitle: selectedSound?.title,
        soundArtist: selectedSound?.artist,
        soundCoverUrl: selectedSound?.coverUrl,
        soundAudioUrl: selectedSound?.audioUrl,
        soundTrimStart: editState.musicTrimStart,
        originalAudioVolume: editState.originalVolume,
        musicVolume: editState.musicVolume,
        editorPreset: editState.filterPreset,
        editorBakedAudio: Boolean(
          overrideExport?.editorBakedAudio ?? exportedResult?.editorBakedAudio
        ),
        allowComments
      });

      if (editingDraft) {
        deleteDraft(editingDraft.id);
        setEditingDraft(null);
      }

      setStatusMessage('Draft saved!');
      setTimeout(() => {
        setIsPublishing(false);
        clearPendingCreateMedia(true);
        setTargetCompetitionForCreate(null);
        setSelectedSoundForCreate(null);
        setCurrentTab('profile');
      }, 450);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to save draft.');
      setIsPublishing(false);
    }
  };

  const handlePublishPost = async () => {
    if (isPublishing) return;
    const activeMediaUrl = exportedResult?.mediaUrl || rawMediaUrl;
    const activeType = exportedResult?.mediaType || mediaType;
    const activeDuration = exportedResult?.durationSeconds || mediaDurationHint;

    if (!activeMediaUrl) {
      setErrorMessage('Please capture or select media before publishing.');
      return;
    }

    if (!currentUser || currentUser.uid.startsWith('guest_')) {
      openAuthModal('login');
      setErrorMessage(
        'Sign in or create a free Creator X account to publish. Your edits remain ready.'
      );
      return;
    }

    setIsPublishing(true);
    setUploadProgress(5);
    setStatusMessage('Uploading media to Creator X...');
    setErrorMessage(null);

    try {
      const activeComp = competitions.find((c) => c.id === selectedCompetitionId);
      const thumbnailUrl =
        customCoverUrl ||
        exportedResult?.thumbnailDataUrl ||
        (activeType === 'image' ? activeMediaUrl : await captureVideoThumbnail(activeMediaUrl));

      const payload = {
        videoUrl: activeMediaUrl,
        thumbnailUrl,
        mediaType: activeType,
        caption: caption.trim() || 'Creator X drop',
        hashtags,
        category,
        competitionId: selectedCompetitionId,
        arenaCategory: activeComp?.category || null,
        durationSeconds: activeDuration,
        aspectRatio: editState.aspectRatio,
        soundId: selectedSound?.id,
        soundTitle: selectedSound?.title,
        soundArtist: selectedSound?.artist,
        soundCoverUrl: selectedSound?.coverUrl,
        soundAudioUrl: selectedSound?.audioUrl,
        soundTrimStart: editState.musicTrimStart,
        originalAudioVolume: editState.originalVolume,
        musicVolume: editState.musicVolume,
        editorPreset: editState.filterPreset,
        editorBakedAudio: Boolean(exportedResult?.editorBakedAudio),
        visibility,
        allowComments,
        onUploadProgress: (pct: number) => setUploadProgress(pct)
      };

      const publishResult =
        visibility === 'private'
          ? await saveVideoAsPrivate({
              ...payload,
              competitionId: null,
              arenaCategory: null
            })
          : await publishVideo(payload);

      if (!publishResult?.success) {
        setErrorMessage(
          publishResult?.message || 'Could not publish right now. Please sign in and retry.'
        );
        setIsPublishing(false);
        return;
      }

      setUploadProgress(100);
      setStatusMessage(visibility === 'private' ? 'Saved to Private!' : 'Published to Creator X!');

      if (editingDraft) {
        deleteDraft(editingDraft.id);
        setEditingDraft(null);
      }

      setTimeout(() => {
        setIsPublishing(false);
        clearPendingCreateMedia(true);
        setTargetCompetitionForCreate(null);
        setSelectedSoundForCreate(null);
        setCurrentTab(visibility === 'private' ? 'profile' : 'home');
      }, 500);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Upload failed. Check your connection and retry.');
      setIsPublishing(false);
    }
  };

  const handleCloseCreate = () => {
    stopCameraStream();
    clearPendingCreateMedia(true);
    lastSyncedPendingKeyRef.current = '';
    setPreviewItems([]);
    setIsCameraGalleryOpen(false);
    setTargetCompetitionForCreate(null);
    setSelectedSoundForCreate(null);
    setEditingDraft(null);
    setCurrentTab('home');
  };

  const activePreviewItem: DeviceMediaItem | null =
    previewItems.length > 0
      ? previewItems[Math.min(activeSelectedPreviewIdx, previewItems.length - 1)]
      : rawMediaUrl
      ? {
          id: 'active-preview',
          file: new File([], 'media'),
          url: rawMediaUrl,
          type: mediaType,
          name: mediaType === 'video' ? 'Selected Video' : 'Selected Photo',
          duration: mediaDurationHint
        }
      : null;

  const finalPublishMediaUrl = exportedResult?.mediaUrl || rawMediaUrl;
  const finalPublishMediaType = exportedResult?.mediaType || mediaType;
  const finalPublishDuration = exportedResult?.durationSeconds || mediaDurationHint || 15;
  const effectiveCoverThumbnail =
    customCoverUrl ||
    exportedResult?.thumbnailDataUrl ||
    (finalPublishMediaType === 'image' ? finalPublishMediaUrl || undefined : undefined);

  const visiblePickerError = errorMessage || createPickerError;
  const latestThumb = deviceMediaLibrary[0] || myUploadItems[0] || drafts[0] || null;

  const renderGalleryGridContent = (inCameraOverlay: boolean) => {
    const filterTabs: { id: GalleryFilter; label: string }[] = [
      { id: 'all', label: 'All' },
      { id: 'photos', label: 'Photos' },
      { id: 'videos', label: 'Videos' },
      { id: 'drafts', label: `Drafts${drafts.length > 0 ? ` (${drafts.length})` : ''}` },
      { id: 'uploads', label: `Uploads${myUploadItems.length > 0 ? ` (${myUploadItems.length})` : ''}` }
    ];

    return (
      <div className="flex flex-col flex-1 min-h-0">
        {/* Filter Tabs */}
        <div className="px-4 pb-2.5 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {filterTabs.map((tab) => {
              const active = galleryFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setGalleryFilter(tab.id)}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'bg-white/8 text-neutral-300 hover:bg-white/15 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() =>
              openCreatePicker({
                immediatePicker: true,
                acceptMode:
                  galleryFilter === 'photos'
                    ? 'image'
                    : galleryFilter === 'videos'
                    ? 'video'
                    : 'all',
                append: pendingCreateMedia.length > 0
              })
            }
            className="min-h-[34px] px-3 rounded-lg bg-white/12 hover:bg-white/20 text-white text-xs font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-blue-400" />
            <span>Add</span>
          </button>
        </div>

        {/* Scrollable 4-Column Edge-to-Edge Real Media Grid */}
        <div className="flex-1 overflow-y-auto px-1 pb-3">
          {filteredGalleryItems.length === 0 ? (
            <div className="h-full min-h-[220px] flex flex-col items-center justify-center text-center px-6 py-8 gap-3">
              <div className="w-12 h-12 rounded-2xl bg-white/8 border border-white/10 flex items-center justify-center">
                {galleryFilter === 'drafts' ? (
                  <BookmarkCheck className="w-6 h-6 text-blue-400" />
                ) : (
                  <FolderOpen className="w-6 h-6 text-blue-400" />
                )}
              </div>
              <div className="space-y-1 max-w-xs">
                <p className="text-sm font-semibold text-white">
                  {galleryFilter === 'drafts'
                    ? 'No saved drafts yet'
                    : galleryFilter === 'uploads'
                    ? 'No Creator X uploads yet'
                    : 'Select photos or videos from your device'}
                </p>
                <p className="text-xs text-neutral-400">
                  {galleryFilter === 'drafts'
                    ? 'Drafts you save in the Studio appear here automatically.'
                    : galleryFilter === 'uploads'
                    ? 'Videos and photos you publish will appear here for quick reuse.'
                    : 'Choose photos or clips from your phone or computer to preview, edit, and publish.'}
                </p>
              </div>
              {galleryFilter !== 'drafts' && galleryFilter !== 'uploads' && (
                <div className="flex items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      openCreatePicker({
                        immediatePicker: true,
                        acceptMode:
                          galleryFilter === 'photos'
                            ? 'image'
                            : galleryFilter === 'videos'
                            ? 'video'
                            : 'all',
                        append: pendingCreateMedia.length > 0
                      })
                    }
                    className="min-h-[44px] px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-lg cursor-pointer"
                  >
                    <ImageIcon className="w-4 h-4" />
                    <span>Browse Device Media</span>
                  </button>
                  {!inCameraOverlay && (
                    <button
                      type="button"
                      onClick={() => setStage('camera')}
                      className="min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <CameraIcon className="w-4 h-4" />
                      <span>Camera</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-4 gap-0.5 sm:gap-1">
              {filteredGalleryItems.map((entry) => {
                const selectedIdx =
                  entry.kind === 'draft'
                    ? -1
                    : pendingCreateMedia.findIndex((p) => p.id === entry.id);
                const isSelected = selectedIdx !== -1;

                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => handleToggleGallerySelection(entry)}
                    className={`relative aspect-[3/4] bg-neutral-900 overflow-hidden group cursor-pointer focus:outline-none ${
                      isSelected ? 'ring-2 ring-blue-500 ring-inset' : ''
                    }`}
                  >
                    {entry.type === 'video' && !entry.thumbnailUrl ? (
                      <video
                        src={entry.url}
                        muted
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <img
                        src={entry.thumbnailUrl || entry.url}
                        alt={entry.name}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                      />
                    )}

                    {/* Subtle vignette */}
                    <div
                      className={`absolute inset-0 transition-colors ${
                        isSelected ? 'bg-blue-600/20' : 'bg-gradient-to-b from-black/25 via-transparent to-black/40'
                      }`}
                    />

                    {/* Selection checkbox / Draft badge top-right */}
                    {entry.kind === 'draft' ? (
                      <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-blue-600/90 text-white text-[10px] font-semibold">
                        Draft
                      </span>
                    ) : (
                      <span
                        className={`absolute top-1.5 right-1.5 w-6 h-6 rounded-full border text-[11px] font-bold flex items-center justify-center transition-all ${
                          isSelected
                            ? 'bg-blue-600 border-white text-white shadow'
                            : 'bg-black/45 border-white/75 text-transparent'
                        }`}
                      >
                        {isSelected ? selectedIdx + 1 : ''}
                      </span>
                    )}

                    {/* Video duration badge bottom-right */}
                    {entry.type === 'video' && (
                      <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/75 text-white text-[10px] font-semibold tabular-nums flex items-center gap-0.5">
                        <Film className="w-2.5 h-2.5" />
                        <span>{formatDurationBadge(entry.duration || 15)}</span>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Sticky Selection Footer when items are picked */}
        {pendingCreateMedia.length > 0 && (
          <div className="px-4 py-2.5 bg-[#0A0B0F] border-t border-white/10 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-7 h-7 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                {pendingCreateMedia.length}
              </span>
              <span className="text-xs font-semibold text-white truncate">
                {pendingCreateMedia.length === 1
                  ? '1 item selected'
                  : `${pendingCreateMedia.length} items selected`}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  openCreatePicker({
                    immediatePicker: true,
                    acceptMode: 'all',
                    append: true
                  })
                }
                className="min-h-[40px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
              <button
                type="button"
                onClick={() => handleProceedFromGallerySelection('selected_media')}
                className="min-h-[40px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-lg cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderBottomModeDock = (activeDock: 'hub' | 'photo' | 'camera' | 'video' | 'gallery') => (
    <nav
      aria-label="Create Studio Navigation"
      className="px-3 pb-safe py-2 bg-[#08090D] border-t border-white/10 flex items-center justify-around shrink-0 z-30"
    >
      <button
        type="button"
        onClick={() => {
          setIsCameraGalleryOpen(false);
          stopCameraStream();
          setGalleryFilter('all');
          setStage('gallery');
        }}
        className={`min-w-[48px] min-h-[44px] flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
          activeDock === 'hub' ? 'text-white' : 'text-neutral-400 hover:text-white'
        }`}
      >
        <Sliders className="w-5 h-5" />
        <span className="text-[10px] font-medium">Studio</span>
      </button>

      <button
        type="button"
        onClick={() => {
          setGalleryFilter('photos');
          openCreatePicker({
            immediatePicker: true,
            acceptMode: 'image',
            append: pendingCreateMedia.length > 0
          });
        }}
        className={`min-w-[48px] min-h-[44px] flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
          activeDock === 'photo' ? 'text-blue-400' : 'text-neutral-400 hover:text-white'
        }`}
      >
        <ImageIcon className="w-5 h-5" />
        <span className="text-[10px] font-medium">Photo</span>
      </button>

      <button
        type="button"
        onClick={() => {
          setIsCameraGalleryOpen(false);
          setStage('camera');
        }}
        className="relative -mt-2 min-w-[54px] min-h-[54px] flex items-center justify-center cursor-pointer group"
        aria-label="Open Camera"
      >
        <div
          className={`w-12 h-12 rounded-full flex items-center justify-center border-2 transition-all shadow-lg ${
            activeDock === 'camera'
              ? 'bg-blue-600 border-blue-400 text-white shadow-blue-600/40'
              : 'bg-[#121622] border-blue-500 text-white group-hover:bg-blue-600'
          }`}
        >
          <CameraIcon className="w-5 h-5" />
        </div>
      </button>

      <button
        type="button"
        onClick={() => {
          setGalleryFilter('videos');
          openCreatePicker({
            immediatePicker: true,
            acceptMode: 'video',
            append: pendingCreateMedia.length > 0
          });
        }}
        className={`min-w-[48px] min-h-[44px] flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
          activeDock === 'video' ? 'text-blue-400' : 'text-neutral-400 hover:text-white'
        }`}
      >
        <Film className="w-5 h-5" />
        <span className="text-[10px] font-medium">Video</span>
      </button>

      <button
        type="button"
        onClick={() => {
          if (stage === 'camera') {
            setIsCameraGalleryOpen((v) => !v);
          } else {
            setGalleryFilter('all');
            openCreatePicker({
              immediatePicker: true,
              acceptMode: 'all',
              append: pendingCreateMedia.length > 0
            });
          }
        }}
        className={`min-w-[48px] min-h-[44px] flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
          activeDock === 'gallery' ? 'text-blue-400' : 'text-neutral-400 hover:text-white'
        }`}
      >
        <FolderOpen className="w-5 h-5" />
        <span className="text-[10px] font-medium">Gallery</span>
      </button>
    </nav>
  );

  if (!isAuthenticated) {
    return (
      <div className="fixed inset-0 z-50 bg-white text-black flex flex-col overflow-y-auto">
        <header className="px-4 pt-safe pt-2.5 pb-2 border-b border-neutral-100 flex items-center justify-between shrink-0 max-w-lg w-full mx-auto">
          <button
            type="button"
            onClick={handleCloseCreate}
            className="min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center text-black hover:opacity-75 cursor-pointer"
            aria-label="Close Create"
          >
            <X className="w-6 h-6 stroke-[1.75]" />
          </button>
          <span className="text-sm font-semibold text-black tracking-tight">Creator Studio</span>
          <div className="w-10" />
        </header>

        <div className="max-w-lg w-full mx-auto flex-1 flex flex-col">
          <SignedOutWelcomeView
            recentAccounts={recentAccounts}
            onLogin={(prefillEmail) =>
              openAuthModal('login', prefillEmail !== undefined ? { email: prefillEmail } : undefined)
            }
            onSignup={() => openAuthModal('signup')}
            onRemoveRecentAccount={removeRecentAccount}
            title="Creator Studio requires an account"
            subtitle="Sign in or create a Creator X account to record or upload videos, mix audio, save drafts, or host a LIVE broadcast."
          />
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-[#0A0B0F] text-white flex flex-col justify-between overflow-hidden select-none font-sans">
      <input
        ref={coverFileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleCustomCoverFilePicked}
        className="hidden"
      />

      <audio ref={publishMusicAudioRef} crossOrigin="anonymous" className="hidden" />

      {/* ========================================================== */}
      {/* SCREEN 1: CREATE ENTRY STUDIO & RAISED GALLERY HUB         */}
      {/* Matches Reference Middle Panel + Raised Gallery Sheet      */}
      {/* ========================================================== */}
      {stage === 'gallery' && (
        <div className="fixed inset-0 z-50 bg-[#0A0B0F] text-white flex flex-col overflow-hidden">
          <div className="flex-1 flex flex-col max-w-2xl w-full mx-auto min-h-0">
            {/* Top Studio Header Bar */}
            <header className="px-4 pt-safe pt-2.5 pb-2 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={handleCloseCreate}
                  className="min-w-[44px] min-h-[44px] -ml-2 rounded-full hover:bg-white/10 flex items-center justify-center text-white cursor-pointer"
                  aria-label="Close Create"
                >
                  <X className="w-6 h-6 stroke-[1.75]" />
                </button>
                <div className="flex items-center gap-2 min-w-0">
                  {currentUser?.avatarUrl ? (
                    <img
                      src={currentUser.avatarUrl}
                      alt={currentUser.name || 'Creator'}
                      className="w-7 h-7 rounded-full object-cover border border-white/20 shrink-0"
                    />
                  ) : null}
                  <span className="text-sm font-bold tracking-tight text-white truncate">
                    CREATOR <span className="text-red-500">X</span> Studio
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowMusicDrawer(true)}
                  className="min-h-[38px] px-3 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer max-w-[140px]"
                >
                  <Music className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                  <span className="truncate">{selectedSound ? selectedSound.title : 'Sound'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStage('live')}
                  className="min-h-[38px] px-3 rounded-full bg-red-600/90 hover:bg-red-600 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Radio className="w-3.5 h-3.5" />
                  <span>LIVE</span>
                </button>
              </div>
            </header>

            {visiblePickerError && (
              <div className="mx-4 mb-2 p-2.5 bg-red-950/90 border border-red-500/40 rounded-xl text-xs text-red-100 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                  <span className="break-words">{visiblePickerError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMessage(null);
                    setCreatePickerError(null);
                  }}
                  className="min-w-[32px] min-h-[32px] flex items-center justify-center text-red-300 hover:text-white cursor-pointer shrink-0"
                  aria-label="Dismiss error"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Top Creation Option Cards (Camera, Photo, Video, Gallery) */}
            <section className="px-4 pb-3 shrink-0">
              <div className="grid grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectionOrigin('camera');
                    setStage('camera');
                  }}
                  className="group rounded-2xl bg-gradient-to-b from-blue-600/25 to-[#141925] border border-blue-500/35 hover:border-blue-400 p-2.5 flex flex-col items-start justify-between min-h-[92px] text-left transition-all cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-md shadow-blue-600/30">
                    <CameraIcon className="w-4.5 h-4.5" />
                  </div>
                  <div className="pt-2">
                    <p className="text-xs font-semibold text-white leading-tight">Camera</p>
                    <p className="text-[10px] text-neutral-300 leading-tight mt-0.5">Record & snap</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setGalleryFilter('photos');
                    openCreatePicker({
                      immediatePicker: true,
                      acceptMode: 'image',
                      append: pendingCreateMedia.length > 0
                    });
                  }}
                  className="group rounded-2xl bg-gradient-to-b from-white/10 to-[#141720] border border-white/12 hover:border-white/30 p-2.5 flex flex-col items-start justify-between min-h-[92px] text-left transition-all cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-xl bg-white/15 text-white flex items-center justify-center">
                    <ImageIcon className="w-4.5 h-4.5 text-blue-400" />
                  </div>
                  <div className="pt-2">
                    <p className="text-xs font-semibold text-white leading-tight">Photo</p>
                    <p className="text-[10px] text-neutral-300 leading-tight mt-0.5">Pick images</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setGalleryFilter('videos');
                    openCreatePicker({
                      immediatePicker: true,
                      acceptMode: 'video',
                      append: pendingCreateMedia.length > 0
                    });
                  }}
                  className="group rounded-2xl bg-gradient-to-b from-white/10 to-[#141720] border border-white/12 hover:border-white/30 p-2.5 flex flex-col items-start justify-between min-h-[92px] text-left transition-all cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-xl bg-white/15 text-white flex items-center justify-center">
                    <Film className="w-4.5 h-4.5 text-red-500" />
                  </div>
                  <div className="pt-2">
                    <p className="text-xs font-semibold text-white leading-tight">Video</p>
                    <p className="text-[10px] text-neutral-300 leading-tight mt-0.5">Pick clips</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setGalleryFilter('all');
                    openCreatePicker({
                      immediatePicker: true,
                      acceptMode: 'all',
                      append: pendingCreateMedia.length > 0
                    });
                  }}
                  className="group rounded-2xl bg-gradient-to-b from-white/10 to-[#141720] border border-white/12 hover:border-white/30 p-2.5 flex flex-col items-start justify-between min-h-[92px] text-left transition-all cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-xl bg-white/15 text-white flex items-center justify-center">
                    <FolderOpen className="w-4.5 h-4.5 text-white" />
                  </div>
                  <div className="pt-2">
                    <p className="text-xs font-semibold text-white leading-tight">Gallery</p>
                    <p className="text-[10px] text-neutral-300 leading-tight mt-0.5">All media</p>
                  </div>
                </button>
              </div>
            </section>

            {/* Raised Dark Rounded Gallery Sheet */}
            <section className="flex-1 min-h-0 flex flex-col rounded-t-3xl bg-[#111319] border-t border-white/12 shadow-2xl overflow-hidden">
              <div className="w-10 h-1 rounded-full bg-white/25 mx-auto mt-2.5 mb-2 shrink-0" />
              <div className="px-4 pb-2 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold text-white tracking-tight">Gallery</h2>
                  {filteredGalleryItems.length > 0 && (
                    <span className="text-[11px] text-neutral-400 tabular-nums">
                      ({filteredGalleryItems.length})
                    </span>
                  )}
                </div>
                {pendingCreateMedia.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      lastSyncedPendingKeyRef.current = '';
                      setPendingCreateMedia([]);
                      setPreviewItems([]);
                    }}
                    className="text-xs font-semibold text-neutral-300 hover:text-white cursor-pointer"
                  >
                    Clear ({pendingCreateMedia.length})
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      openCreatePicker({
                        immediatePicker: true,
                        acceptMode: 'all',
                        append: false
                      })
                    }
                    className="text-xs font-semibold text-blue-400 hover:text-blue-300 cursor-pointer"
                  >
                    Select from Device
                  </button>
                )}
              </div>

              {renderGalleryGridContent(false)}
            </section>
          </div>

          {renderBottomModeDock('hub')}
        </div>
      )}

      {/* ========================================================== */}
      {/* STEP 2: FULL-SCREEN SELECTED MEDIA PREVIEW                 */}
      {/* Back preserves selection & returns cleanly to Gallery/Cam  */}
      {/* Add appends media without losing prior items               */}
      {/* ========================================================== */}
      {stage === 'selected_media' && activePreviewItem && (
        <div className="fixed inset-0 z-50 bg-[#0A0B0F] text-white flex flex-col justify-between overflow-hidden">
          <header className="px-4 pt-safe pt-2.5 pb-2 flex items-center justify-between gap-2 z-20 shrink-0 max-w-2xl w-full mx-auto">
            <button
              type="button"
              onClick={() => {
                if (selectionOrigin === 'camera') {
                  setStage('camera');
                } else {
                  setStage('gallery');
                }
              }}
              className="min-h-[44px] px-3.5 rounded-full bg-white/12 hover:bg-white/20 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{selectionOrigin === 'camera' ? 'Retake' : 'Back'}</span>
            </button>

            <span className="text-xs font-semibold text-white truncate">
              {previewItems.length > 1
                ? `${Math.min(activeSelectedPreviewIdx + 1, previewItems.length)} / ${previewItems.length} Selected`
                : activePreviewItem.type === 'image'
                ? 'Selected Photo'
                : 'Selected Video'}
            </span>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() =>
                  openCreatePicker({
                    immediatePicker: true,
                    acceptMode: 'all',
                    append: true
                  })
                }
                className="min-h-[44px] px-3.5 rounded-full bg-white/12 hover:bg-white/20 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                aria-label="Add more photos or videos"
              >
                <Plus className="w-3.5 h-3.5 text-blue-400" />
                <span>Add</span>
              </button>
              <button
                type="button"
                onClick={handleCloseCreate}
                className="min-w-[44px] min-h-[44px] rounded-full bg-white/12 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                aria-label="Close Create"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </header>

          {visiblePickerError && (
            <div className="mx-4 mt-1 p-2.5 bg-red-950/90 border border-red-500/40 rounded-xl text-xs text-red-100 flex items-center justify-between gap-2 shrink-0 max-w-2xl w-full self-center">
              <div className="flex items-center gap-2 min-w-0">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                <span className="truncate">{visiblePickerError}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setErrorMessage(null);
                  setCreatePickerError(null);
                }}
                className="min-w-[32px] min-h-[32px] flex items-center justify-center text-red-300 hover:text-white cursor-pointer shrink-0"
                aria-label="Dismiss error"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Dominant Full-Screen Preview Stage */}
          <div className="flex-1 flex flex-col items-center justify-center px-3 py-2 min-h-0 overflow-hidden gap-3">
            <div className="relative h-full max-h-[68vh] aspect-[9/16] max-w-full rounded-2xl overflow-hidden bg-black border border-white/15 shadow-2xl flex items-center justify-center">
              {activePreviewItem.type === 'video' ? (
                <>
                  <video
                    key={activePreviewItem.url}
                    ref={previewVideoRef}
                    src={activePreviewItem.url}
                    controls
                    autoPlay
                    loop
                    muted={isPreviewMuted}
                    playsInline
                    onPlay={() => setIsPreviewPlaying(true)}
                    onPause={() => setIsPreviewPlaying(false)}
                    className="w-full h-full object-contain bg-black"
                  />
                  <div className="absolute top-3 right-3 z-10 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const vid = previewVideoRef.current;
                        if (!vid) return;
                        if (vid.paused) {
                          vid.play().catch(() => {});
                        } else {
                          vid.pause();
                        }
                      }}
                      className="min-w-[44px] min-h-[44px] rounded-full bg-black/65 backdrop-blur-sm text-white flex items-center justify-center cursor-pointer"
                      aria-label={isPreviewPlaying ? 'Pause preview video' : 'Play preview video'}
                    >
                      {isPreviewPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsPreviewMuted((m) => !m)}
                      className="min-w-[44px] min-h-[44px] rounded-full bg-black/65 backdrop-blur-sm text-white flex items-center justify-center cursor-pointer"
                      aria-label={isPreviewMuted ? 'Unmute preview video' : 'Mute preview video'}
                    >
                      {isPreviewMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                    </button>
                  </div>
                </>
              ) : (
                <img
                  src={activePreviewItem.url}
                  alt={activePreviewItem.name || 'Selected photo preview'}
                  className="w-full h-full object-contain bg-black"
                />
              )}

              {previewItems.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setActiveSelectedPreviewIdx((idx) =>
                        idx > 0 ? idx - 1 : previewItems.length - 1
                      )
                    }
                    className="absolute left-2 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center cursor-pointer z-10"
                    aria-label="Previous selected item"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setActiveSelectedPreviewIdx((idx) =>
                        idx < previewItems.length - 1 ? idx + 1 : 0
                      )
                    }
                    className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center cursor-pointer z-10"
                    aria-label="Next selected item"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>

            {previewItems.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto max-w-full px-2 py-1">
                {previewItems.map((item, idx) => {
                  const isActive = Math.min(activeSelectedPreviewIdx, previewItems.length - 1) === idx;
                  return (
                    <div
                      key={item.id}
                      onClick={() => setActiveSelectedPreviewIdx(idx)}
                      className={`relative w-12 h-16 rounded-lg overflow-hidden shrink-0 cursor-pointer border-2 ${
                        isActive ? 'border-blue-500 scale-105' : 'border-white/25'
                      }`}
                    >
                      {item.type === 'video' ? (
                        <>
                          <video
                            src={item.url}
                            muted
                            playsInline
                            preload="metadata"
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute bottom-0.5 left-0.5 px-1 rounded bg-black/75 text-white text-[9px] font-semibold">
                            <Film className="w-2.5 h-2.5 inline" />
                          </div>
                        </>
                      ) : (
                        <img
                          src={item.url}
                          alt={item.name}
                          className="w-full h-full object-cover"
                        />
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemovePreviewItem(item.id);
                        }}
                        className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-black/85 text-white flex items-center justify-center cursor-pointer"
                        aria-label={`Remove ${item.name}`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <footer className="px-4 pb-safe pb-5 pt-2 flex items-center gap-3 max-w-md w-full mx-auto shrink-0">
            <button
              type="button"
              onClick={() => {
                if (selectionOrigin === 'camera') {
                  setStage('camera');
                } else {
                  setStage('gallery');
                }
              }}
              className="flex-1 min-h-[46px] py-3 rounded-xl bg-white/10 border border-white/15 text-white text-xs font-semibold hover:bg-white/15 cursor-pointer"
            >
              {selectionOrigin === 'camera' ? 'Retake' : 'Back to Gallery'}
            </button>
            <button
              type="button"
              onClick={handleProceedFromSelectedToEditor}
              className="flex-[1.5] min-h-[46px] py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer shadow-lg shadow-blue-600/25"
            >
              <Sliders className="w-4 h-4" />
              <span>
                {previewItems.length > 1 && previewItems.every((i) => i.type === 'image')
                  ? `Next (${previewItems.length} Photos)`
                  : 'Next'}
              </span>
            </button>
          </footer>
        </div>
      )}

      {/* ========================================================== */}
      {/* SCREEN 2: LIVE CAMERA VIEWFINDER + SLIDE-UP GALLERY SHEET  */}
      {/* Matches Reference Left & Right Panels                      */}
      {/* ========================================================== */}
      {stage === 'camera' && (
        <div className="relative w-full h-full flex flex-col justify-between bg-black overflow-hidden">
          <video
            ref={videoPreviewRef}
            playsInline
            muted
            autoPlay
            style={{
              transform: facingMode === 'user' ? 'scaleX(-1)' : undefined,
              filter: activeCameraFilterCss !== 'none' ? activeCameraFilterCss : undefined
            }}
            className="absolute inset-0 w-full h-full object-cover z-0"
          />

          {/* Composition 3x3 Rule-of-Thirds Grid Overlay */}
          {showGridOverlay && cameraPermissionState === 'granted' && (
            <div className="absolute inset-0 z-10 pointer-events-none grid grid-cols-3 grid-rows-3">
              {Array.from({ length: 9 }).map((_, idx) => (
                <div key={idx} className="border border-white/15" />
              ))}
            </div>
          )}

          {/* Top Bar */}
          <div className="relative z-20 px-4 pt-safe pt-3 flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                stopCameraStream();
                setIsCameraGalleryOpen(false);
                setStage('gallery');
              }}
              className="min-w-[44px] min-h-[44px] rounded-full bg-black/50 backdrop-blur-md flex items-center justify-center text-white hover:bg-black/75 cursor-pointer"
              aria-label="Back to Create Hub"
            >
              <X className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => setShowMusicDrawer(true)}
              className="min-h-[40px] px-4 py-1.5 rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-md border border-white/20 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer max-w-[200px]"
            >
              <Music className="w-3.5 h-3.5 shrink-0 text-blue-400" />
              <span className="truncate">{selectedSound ? selectedSound.title : 'Add Sound'}</span>
            </button>

            {supportsTorch ? (
              <button
                type="button"
                onClick={handleToggleFlash}
                className={`min-w-[44px] min-h-[44px] rounded-full backdrop-blur-md flex items-center justify-center cursor-pointer ${
                  isFlashOn ? 'bg-white text-black' : 'bg-black/50 text-white hover:bg-black/75'
                }`}
                aria-label="Toggle camera flash"
              >
                {isFlashOn ? <Zap className="w-5 h-5 fill-black" /> : <ZapOff className="w-5 h-5" />}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowGridOverlay((g) => !g)}
                className={`min-w-[44px] min-h-[44px] rounded-full backdrop-blur-md flex items-center justify-center cursor-pointer ${
                  showGridOverlay ? 'bg-blue-600 text-white' : 'bg-black/50 text-white hover:bg-black/75'
                }`}
                aria-label="Toggle camera grid"
              >
                <Grid3x3 className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Floating Right-Side Vertical Tool Rail (Effects, Timer, Grid, Flip) */}
          <div className="absolute right-3 top-20 z-20 flex flex-col items-center gap-3.5">
            <button
              type="button"
              onClick={() => setShowCameraEffectsBar((v) => !v)}
              className="flex flex-col items-center gap-0.5 text-white cursor-pointer"
              aria-label="Camera filters and effects"
            >
              <div
                className={`w-11 h-11 rounded-full backdrop-blur-md border flex items-center justify-center transition-colors ${
                  showCameraEffectsBar || cameraFilterId !== 'natural'
                    ? 'bg-blue-600 border-blue-400 text-white'
                    : 'bg-black/55 border-white/15 text-white hover:bg-black/75'
                }`}
              >
                <Sparkles className="w-4.5 h-4.5" />
              </div>
              <span className="text-[10px] font-semibold drop-shadow">Effects</span>
            </button>

            <button
              type="button"
              disabled={isRecording}
              onClick={() => setTimerDelaySec((t) => (t === 0 ? 3 : t === 3 ? 10 : 0))}
              className="flex flex-col items-center gap-0.5 text-white cursor-pointer disabled:opacity-40"
              aria-label="Cycle countdown timer"
            >
              <div
                className={`w-11 h-11 rounded-full backdrop-blur-md border flex items-center justify-center transition-colors ${
                  timerDelaySec > 0
                    ? 'bg-blue-600 border-blue-400 text-white'
                    : 'bg-black/55 border-white/15 text-white hover:bg-black/75'
                }`}
              >
                <Timer className="w-4.5 h-4.5" />
              </div>
              <span className="text-[10px] font-semibold drop-shadow">
                {timerDelaySec === 0 ? 'Timer' : `${timerDelaySec}s`}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowGridOverlay((g) => !g)}
              className="flex flex-col items-center gap-0.5 text-white cursor-pointer"
              aria-label="Toggle alignment grid"
            >
              <div
                className={`w-11 h-11 rounded-full backdrop-blur-md border flex items-center justify-center transition-colors ${
                  showGridOverlay
                    ? 'bg-blue-600 border-blue-400 text-white'
                    : 'bg-black/55 border-white/15 text-white hover:bg-black/75'
                }`}
              >
                <Grid3x3 className="w-4.5 h-4.5" />
              </div>
              <span className="text-[10px] font-semibold drop-shadow">Grid</span>
            </button>

            {supportsFlip && (
              <button
                type="button"
                onClick={() => handleFlipCamera()}
                disabled={isRecording}
                className="flex flex-col items-center gap-0.5 text-white cursor-pointer disabled:opacity-40"
                aria-label="Flip camera"
              >
                <div className="w-11 h-11 rounded-full bg-black/55 border border-white/15 backdrop-blur-md flex items-center justify-center hover:bg-black/75">
                  <RotateCcw className="w-4.5 h-4.5" />
                </div>
                <span className="text-[10px] font-semibold drop-shadow">Flip</span>
              </button>
            )}
          </div>

          {/* Recording / Countdown / Mic Status Pills */}
          <div className="absolute top-16 inset-x-0 z-20 flex flex-col items-center gap-2 pointer-events-none">
            {isRecording && (
              <div className="px-3.5 py-1 rounded-full bg-red-600 text-white text-xs font-semibold tabular-nums flex items-center gap-2 shadow-lg">
                <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                <span>
                  {`0:${recordingSeconds < 10 ? '0' : ''}${recordingSeconds}`} /{' '}
                  {cameraMode === '15s' ? '0:15' : '1:00'}
                </span>
              </div>
            )}

            {micMutedNotice && cameraPermissionState === 'granted' && (
              <div className="px-3 py-1 rounded-full bg-black/80 border border-white/15 text-neutral-200 text-[11px] flex items-center gap-1.5 pointer-events-auto max-w-[90vw]">
                <MicOff className="w-3.5 h-3.5 text-red-400 shrink-0" />
                <span className="truncate">{micMutedNotice}</span>
              </div>
            )}
          </div>

          {countdownRemaining !== null && (
            <div className="absolute inset-0 z-30 flex items-center justify-center pointer-events-none">
              <div className="w-28 h-28 rounded-full bg-black/60 backdrop-blur-md border-2 border-blue-500 flex items-center justify-center text-5xl font-bold text-white shadow-2xl">
                {countdownRemaining}
              </div>
            </div>
          )}

          {cameraPermissionState === 'checking' && !isCameraGalleryOpen && (
            <div className="absolute inset-0 z-25 bg-neutral-950/90 flex items-center justify-center">
              <CreatorXLoader
                variant="inline"
                theme="dark"
                label="Opening camera..."
                timeoutMs={8000}
                onRetry={() => startCameraStream({ facing: facingMode })}
              />
            </div>
          )}

          {(cameraPermissionState === 'denied' ||
            cameraPermissionState === 'unavailable' ||
            cameraPermissionState === 'iframe_blocked' ||
            cameraPermissionState === 'insecure_context') &&
            !isCameraGalleryOpen && (
              <div className="absolute inset-0 z-25 bg-neutral-950/95 p-6 flex flex-col items-center justify-center text-center space-y-5 overflow-y-auto">
                <CameraIcon className="w-8 h-8 stroke-[1.75] text-white shrink-0" />

                <div className="space-y-2 max-w-sm">
                  <h3 className="text-lg font-semibold text-white">
                    {cameraError?.title || 'Camera Permission Needed'}
                  </h3>
                  <p className="text-xs text-neutral-300 leading-relaxed">{cameraError?.message}</p>

                  {cameraPermissionState === 'denied' && (
                    <div className="mt-2 p-3 rounded-xl bg-neutral-900 border border-neutral-800 text-left text-[11px] text-neutral-300 space-y-1">
                      <p className="font-semibold text-white">Browser Camera Steps:</p>
                      <p>1. Tap the lock / settings icon beside the website URL.</p>
                      <p>2. Set Camera permission to Allow.</p>
                      <p>3. Tap Retry Camera below or open Gallery.</p>
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-2.5 w-full max-w-xs">
                  {cameraPermissionState !== 'insecure_context' && (
                    <button
                      type="button"
                      onClick={() => startCameraStream({ facing: facingMode })}
                      className="w-full min-h-[46px] py-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-xl flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span>Retry Camera</span>
                    </button>
                  )}

                  {(cameraPermissionState === 'iframe_blocked' ||
                    (detectCameraEnvironment().isEmbedded && cameraPermissionState === 'denied')) &&
                    typeof window !== 'undefined' && (
                      <a
                        href={window.location.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full min-h-[46px] py-3 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-white font-semibold text-xs rounded-xl flex items-center justify-center gap-2"
                      >
                        <ExternalLink className="w-4 h-4" />
                        <span>Open Full Browser Tab</span>
                      </a>
                    )}

                  <button
                    type="button"
                    onClick={() => setIsCameraGalleryOpen(true)}
                    className="w-full min-h-[46px] py-3 bg-white hover:bg-neutral-100 text-black font-semibold text-xs rounded-xl flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <ImageIcon className="w-4 h-4" />
                    <span>Open Gallery Sheet</span>
                  </button>
                </div>
              </div>
            )}

          {/* Bottom Capture Controls + Dock */}
          <div className="relative z-20 flex flex-col">
            {showCameraEffectsBar && (
              <div className="mx-auto mb-2 px-3 py-2 rounded-2xl bg-black/75 backdrop-blur-md border border-white/15 flex items-center gap-1.5 overflow-x-auto max-w-[92vw]">
                {CAMERA_FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setCameraFilterId(f.id)}
                    className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer ${
                      cameraFilterId === f.id
                        ? 'bg-blue-600 text-white'
                        : 'bg-white/10 text-neutral-200 hover:bg-white/20'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            )}

            <div className="pt-4 pb-3 flex flex-col items-center gap-3.5 bg-gradient-to-t from-black/90 via-black/45 to-transparent">
              <div className="flex items-center gap-6 text-xs font-semibold">
                {(['photo', '15s', '60s'] as const).map((mode) => {
                  const isActive = cameraMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      disabled={isRecording}
                      onClick={() => setCameraMode(mode)}
                      className={`min-h-[32px] py-1 cursor-pointer border-b-2 transition-colors ${
                        isActive
                          ? 'text-white font-semibold border-red-600'
                          : 'text-neutral-300 hover:text-white font-medium border-transparent'
                      }`}
                    >
                      {mode === 'photo' ? 'Photo' : mode}
                    </button>
                  );
                })}
              </div>

              <div className="w-full max-w-xs px-6 flex items-center justify-between">
                <button
                  type="button"
                  disabled={isRecording}
                  onClick={() => setIsCameraGalleryOpen(true)}
                  className="min-w-[48px] min-h-[48px] flex flex-col items-center justify-center text-white/95 hover:text-white cursor-pointer"
                  aria-label="Open slide-up gallery"
                >
                  <div className="w-10 h-10 rounded-xl bg-neutral-900/90 border border-white/30 overflow-hidden flex items-center justify-center">
                    {latestThumb && 'type' in latestThumb && latestThumb.type === 'image' ? (
                      <img
                        src={'thumbnailUrl' in latestThumb ? latestThumb.thumbnailUrl || latestThumb.url : latestThumb.url}
                        alt="Gallery"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <ImageIcon className="w-4 h-4 text-white" />
                    )}
                  </div>
                  <span className="text-[10px] font-medium pt-0.5">Gallery</span>
                </button>

                <button
                  type="button"
                  disabled={cameraPermissionState !== 'granted'}
                  onClick={handleShutterTap}
                  className={`w-20 h-20 rounded-full border-4 flex items-center justify-center transition-all cursor-pointer disabled:opacity-40 ${
                    countdownRemaining !== null
                      ? 'border-blue-500 bg-blue-600/20 scale-95'
                      : cameraMode === 'photo'
                      ? 'border-white bg-white/20 active:scale-95'
                      : isRecording
                      ? 'border-red-600 bg-red-600/20 scale-105'
                      : 'border-white bg-white/15 hover:scale-105 active:scale-95'
                  }`}
                  aria-label={
                    cameraMode === 'photo'
                      ? 'Take photo'
                      : isRecording
                      ? 'Stop recording'
                      : 'Start recording'
                  }
                >
                  <div
                    className={`transition-all ${
                      cameraMode === 'photo'
                        ? 'w-14 h-14 rounded-full bg-white'
                        : isRecording
                        ? 'w-7 h-7 rounded-md bg-red-600'
                        : 'w-14 h-14 rounded-full bg-red-600'
                    }`}
                  />
                </button>

                {supportsFlip ? (
                  <button
                    type="button"
                    disabled={isRecording || isSwitchingCamera}
                    onClick={() => handleFlipCamera()}
                    className="min-w-[48px] min-h-[48px] flex flex-col items-center justify-center text-white/95 hover:text-white cursor-pointer disabled:opacity-40"
                    aria-label="Switch camera"
                  >
                    <div className="w-10 h-10 rounded-full bg-black/55 border border-white/25 flex items-center justify-center">
                      <RotateCcw className="w-4 h-4 text-white" />
                    </div>
                    <span className="text-[10px] font-medium pt-0.5">Flip</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowMusicDrawer(true)}
                    className="min-w-[48px] min-h-[48px] flex flex-col items-center justify-center text-white/95 hover:text-white cursor-pointer"
                    aria-label="Open sounds"
                  >
                    <div className="w-10 h-10 rounded-full bg-black/55 border border-white/25 flex items-center justify-center">
                      <Music className="w-4 h-4 text-blue-400" />
                    </div>
                    <span className="text-[10px] font-medium pt-0.5">Sound</span>
                  </button>
                )}
              </div>
            </div>

            {renderBottomModeDock('camera')}
          </div>

          {/* Slide-Up Rounded Gallery Overlay Sheet inside Camera (Reference Right Panel) */}
          {isCameraGalleryOpen && (
            <div className="fixed inset-0 z-40 bg-black/55 backdrop-blur-[2px] flex flex-col justify-end">
              <div
                className="flex-1 min-h-[120px]"
                onClick={() => setIsCameraGalleryOpen(false)}
                aria-hidden="true"
              />

              {/* Floating Quick Controls Bar Directly Above Raised Sheet (Matches Right Screenshot) */}
              <div className="px-4 pb-2.5 flex justify-center shrink-0">
                <div className="px-3 py-1.5 rounded-full bg-[#111319]/95 border border-white/15 shadow-2xl flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setShowCameraEffectsBar((v) => !v)}
                    className="min-w-[40px] min-h-[40px] flex flex-col items-center justify-center text-white/85 hover:text-white cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span className="text-[9px] font-medium">Effects</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTimerDelaySec((t) => (t === 0 ? 3 : t === 3 ? 10 : 0))}
                    className="min-w-[40px] min-h-[40px] flex flex-col items-center justify-center text-white/85 hover:text-white cursor-pointer"
                  >
                    <Timer className="w-4 h-4" />
                    <span className="text-[9px] font-medium">
                      {timerDelaySec === 0 ? 'Timer' : `${timerDelaySec}s`}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsCameraGalleryOpen(false)}
                    className="w-11 h-11 rounded-full bg-blue-600 border-2 border-blue-400 text-white flex items-center justify-center shadow-lg cursor-pointer"
                    aria-label="Close Gallery Sheet"
                  >
                    <X className="w-5 h-5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleToggleFlash()}
                    disabled={!supportsTorch}
                    className="min-w-[40px] min-h-[40px] flex flex-col items-center justify-center text-white/85 hover:text-white cursor-pointer disabled:opacity-40"
                  >
                    <Zap className="w-4 h-4" />
                    <span className="text-[9px] font-medium">Flash</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleFlipCamera()}
                    disabled={!supportsFlip}
                    className="min-w-[40px] min-h-[40px] flex flex-col items-center justify-center text-white/85 hover:text-white cursor-pointer disabled:opacity-40"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span className="text-[9px] font-medium">Flip</span>
                  </button>
                </div>
              </div>

              {/* Raised Gallery Bottom Sheet */}
              <div className="h-[66vh] max-w-2xl w-full mx-auto rounded-t-3xl bg-[#111319] border-t border-white/15 flex flex-col overflow-hidden shadow-2xl">
                <div className="w-10 h-1 rounded-full bg-white/25 mx-auto mt-2.5 mb-2 shrink-0" />
                <div className="px-4 pb-2 flex items-center justify-between shrink-0">
                  <h2 className="text-sm font-bold text-white tracking-tight">Gallery</h2>
                  <button
                    type="button"
                    onClick={() =>
                      openCreatePicker({
                        immediatePicker: true,
                        acceptMode: 'all',
                        append: pendingCreateMedia.length > 0
                      })
                    }
                    className="text-xs font-semibold text-blue-400 hover:text-blue-300 cursor-pointer"
                  >
                    Browse Device
                  </button>
                </div>
                {renderGalleryGridContent(true)}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================== */}
      {/* LIVE BROADCAST STAGE (Opened from Home header LIVE button) */}
      {/* ========================================================== */}
      {stage === 'live' && (
        <div className="relative w-full h-full flex flex-col justify-between bg-black">
          <video
            ref={videoPreviewRef}
            playsInline
            muted
            autoPlay
            style={facingMode === 'user' ? { transform: 'scaleX(-1)' } : undefined}
            className="absolute inset-0 w-full h-full object-cover z-0"
          />

          <div className="relative z-20 px-4 pt-safe pt-3 flex items-center justify-between bg-gradient-to-b from-black/75 via-black/35 to-transparent pb-4">
            <button
              type="button"
              onClick={handleCloseCreate}
              className="w-11 h-11 rounded-full bg-black/50 backdrop-blur-md flex items-center justify-center text-white hover:bg-black/70 cursor-pointer"
              aria-label="Close LIVE broadcast"
            >
              <X className="w-5 h-5" />
            </button>

            {isLiveBroadcasting ? (
              <div className="px-3 py-1 rounded-full bg-red-600 text-white text-xs font-bold tabular-nums flex items-center gap-2 shadow-lg">
                <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                <span>
                  LIVE ·{' '}
                  {`${Math.floor(liveElapsedSeconds / 60) < 10 ? '0' : ''}${Math.floor(
                    liveElapsedSeconds / 60
                  )}:${liveElapsedSeconds % 60 < 10 ? '0' : ''}${liveElapsedSeconds % 60}`}
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]">
                <Radio className="w-4 h-4 text-red-600 stroke-[1.75]" />
                <span className="text-xs font-semibold">Go LIVE</span>
              </div>
            )}

            <div className="flex items-center gap-2">
              {supportsFlip && (
                <button
                  type="button"
                  onClick={() => handleFlipCamera()}
                  className="w-11 h-11 rounded-full bg-black/50 backdrop-blur-md flex items-center justify-center text-white hover:bg-black/70 cursor-pointer"
                  aria-label="Flip camera"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
              {supportsTorch && (
                <button
                  type="button"
                  onClick={() => handleToggleFlash()}
                  className={`w-11 h-11 rounded-full backdrop-blur-md flex items-center justify-center cursor-pointer ${
                    isFlashOn ? 'bg-white text-black' : 'bg-black/50 text-white hover:bg-black/70'
                  }`}
                  aria-label="Toggle camera flash"
                >
                  {isFlashOn ? <Zap className="w-4 h-4 fill-black" /> : <ZapOff className="w-4 h-4" />}
                </button>
              )}
              <button
                type="button"
                onClick={async () => {
                  if (isLiveMicMuted) {
                    setIsLiveMicMuted(false);
                    if (isLiveBroadcasting && !micStreamRef.current) {
                      const micRes = await requestMicrophoneAudioOnlyStream();
                      if (micRes.stream) {
                        micStreamRef.current = micRes.stream;
                        setMicMutedNotice(null);
                      } else if (micRes.warning) {
                        setMicMutedNotice(micRes.warning);
                        setIsLiveMicMuted(true);
                      }
                    } else if (micStreamRef.current) {
                      micStreamRef.current.getAudioTracks().forEach((t) => {
                        t.enabled = true;
                      });
                    }
                  } else {
                    setIsLiveMicMuted(true);
                    if (micStreamRef.current) {
                      micStreamRef.current.getAudioTracks().forEach((t) => {
                        t.enabled = false;
                      });
                    }
                  }
                }}
                className={`w-11 h-11 rounded-full backdrop-blur-md flex items-center justify-center cursor-pointer ${
                  isLiveMicMuted
                    ? 'bg-red-600/85 text-white'
                    : 'bg-black/50 text-white hover:bg-black/70'
                }`}
                aria-label={isLiveMicMuted ? 'Unmute microphone' : 'Mute microphone'}
              >
                {isLiveMicMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {cameraPermissionState === 'checking' && (
            <div className="absolute inset-0 z-30 bg-neutral-950/90 flex items-center justify-center">
              <CreatorXLoader
                variant="inline"
                theme="dark"
                label="Preparing live camera..."
                timeoutMs={8000}
                onRetry={() => startCameraStream({ facing: facingMode })}
              />
            </div>
          )}

          {(cameraPermissionState === 'denied' ||
            cameraPermissionState === 'unavailable' ||
            cameraPermissionState === 'iframe_blocked' ||
            cameraPermissionState === 'insecure_context') && (
            <div className="absolute inset-0 z-30 bg-neutral-950/95 p-6 flex flex-col items-center justify-center text-center space-y-5 overflow-y-auto">
              <Radio className="w-8 h-8 stroke-[1.75] text-red-600 shrink-0" />

              <div className="space-y-2 max-w-sm">
                <h3 className="text-lg font-semibold text-white">
                  {cameraError?.title || 'Camera Permission Needed for LIVE'}
                </h3>
                <p className="text-xs text-neutral-300 leading-relaxed">{cameraError?.message}</p>
              </div>

              <div className="flex flex-col gap-2.5 w-full max-w-xs">
                {cameraPermissionState !== 'insecure_context' && (
                  <button
                    type="button"
                    onClick={() => startCameraStream({ facing: facingMode })}
                    className="w-full min-h-[46px] py-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-xl flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>Retry Camera</span>
                  </button>
                )}

                {(cameraPermissionState === 'iframe_blocked' ||
                  (detectCameraEnvironment().isEmbedded && cameraPermissionState === 'denied')) &&
                  typeof window !== 'undefined' && (
                    <a
                      href={window.location.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full min-h-[46px] py-3 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-white font-semibold text-xs rounded-xl flex items-center justify-center gap-2"
                    >
                      <ExternalLink className="w-4 h-4" />
                      <span>Open Full Browser Tab</span>
                    </a>
                  )}

                <button
                  type="button"
                  onClick={handleCloseCreate}
                  className="w-full min-h-[46px] py-3 bg-white hover:bg-neutral-100 text-black font-semibold text-xs rounded-xl flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>Back to Home</span>
                </button>
              </div>
            </div>
          )}

          <div className="relative z-20 px-4 pb-safe pb-6 pt-8 bg-gradient-to-t from-black/95 via-black/75 to-transparent">
            <div className="max-w-md mx-auto space-y-3">
              {micMutedNotice && (
                <div className="px-3 py-1.5 rounded-xl bg-black/80 border border-white/15 text-neutral-200 text-[11px] flex items-center gap-2">
                  <MicOff className="w-3.5 h-3.5 text-red-400 shrink-0" />
                  <span>{micMutedNotice}</span>
                </div>
              )}

              {liveSetupNotice && (
                <div className="px-3 py-2 rounded-xl bg-black/85 border border-red-500/40 text-red-200 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
                  <span>{liveSetupNotice}</span>
                </div>
              )}

              {!isLiveBroadcasting ? (
                <>
                  <div className="bg-black/65 backdrop-blur-md border border-white/15 rounded-2xl p-3.5 space-y-3">
                    <input
                      type="text"
                      value={liveTitle}
                      onChange={(e) => setLiveTitle(e.target.value)}
                      placeholder="Add a title for your LIVE broadcast..."
                      maxLength={80}
                      className="w-full bg-transparent text-sm font-semibold text-white placeholder-neutral-400 outline-none border-b border-white/15 pb-2 focus:border-white/40"
                    />

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-neutral-300">Audience</span>
                      <div className="flex items-center gap-1">
                        {(
                          [
                            { id: 'everyone', label: 'Everyone' },
                            { id: 'followers', label: 'Followers' },
                            { id: 'subscribers', label: 'Subscribers' }
                          ] as const
                        ).map((opt) => {
                          const active = (privacySettings.livePermissions || 'everyone') === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => updatePrivacySettings({ livePermissions: opt.id })}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                                active
                                  ? 'bg-white text-black'
                                  : 'bg-white/10 text-neutral-300 hover:bg-white/20'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-0.5 text-[11px]">
                      <label className="flex items-center gap-2 text-neutral-200 font-medium cursor-pointer">
                        <input
                          type="checkbox"
                          checked={privacySettings.liveCommentFilter !== false}
                          onChange={() =>
                            updatePrivacySettings({
                              liveCommentFilter: privacySettings.liveCommentFilter === false
                            })
                          }
                          className="w-3.5 h-3.5 accent-red-600 rounded cursor-pointer"
                        />
                        <span>Filter comments</span>
                      </label>

                      <label className="flex items-center gap-2 text-neutral-200 font-medium cursor-pointer">
                        <input
                          type="checkbox"
                          checked={privacySettings.liveGiftsEnabled !== false}
                          onChange={() =>
                            updatePrivacySettings({
                              liveGiftsEnabled: privacySettings.liveGiftsEnabled === false
                            })
                          }
                          className="w-3.5 h-3.5 accent-red-600 rounded cursor-pointer"
                        />
                        <span>LIVE Gifts</span>
                      </label>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={cameraPermissionState !== 'granted'}
                    onClick={async () => {
                      setLiveSetupNotice(null);
                      if (!currentUser || currentUser.uid.startsWith('guest_')) {
                        openAuthModal('login');
                        setLiveSetupNotice('Sign in to your Creator X account to start a LIVE broadcast.');
                        return;
                      }
                      if (!isLiveMicMuted) {
                        const micResult = await requestMicrophoneAudioOnlyStream();
                        if (micResult.stream) {
                          micStreamRef.current = micResult.stream;
                          setMicMutedNotice(null);
                        } else if (micResult.warning) {
                          setMicMutedNotice(micResult.warning);
                          setIsLiveMicMuted(true);
                        }
                      }
                      setLiveElapsedSeconds(0);
                      setIsLiveBroadcasting(true);
                      if (liveTimerRef.current) clearInterval(liveTimerRef.current);
                      liveTimerRef.current = setInterval(() => {
                        setLiveElapsedSeconds((prev) => prev + 1);
                      }, 1000);
                    }}
                    className="w-full min-h-[48px] py-3.5 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-lg cursor-pointer"
                  >
                    <Radio className="w-4 h-4 stroke-[1.75]" />
                    <span>
                      {!currentUser || currentUser.uid.startsWith('guest_')
                        ? 'Sign in to Go LIVE'
                        : 'Go LIVE'}
                    </span>
                  </button>
                </>
              ) : (
                <>
                  <div className="bg-black/65 backdrop-blur-md border border-white/15 rounded-2xl px-4 py-3 space-y-1">
                    <p className="text-xs font-semibold text-white truncate">
                      {liveTitle.trim() || `${currentUser?.name || 'Creator'} is LIVE`}
                    </p>
                    <p className="text-[11px] text-neutral-300">
                      Audience:{' '}
                      {privacySettings.livePermissions === 'followers'
                        ? 'Followers only'
                        : privacySettings.livePermissions === 'subscribers'
                        ? 'Subscribers'
                        : 'Everyone'}{' '}
                      · {isLiveMicMuted ? 'Mic muted' : 'Audio active'} ·{' '}
                      {privacySettings.liveGiftsEnabled !== false ? 'Gifts on' : 'Gifts off'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleCloseCreate}
                    className="w-full min-h-[46px] py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold text-xs tracking-wide cursor-pointer"
                  >
                    End LIVE Broadcast
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================== */}
      {/* SCREEN 3: CREATOR X EDITING STUDIO                         */}
      {/* ========================================================== */}
      {stage === 'edit' && rawMediaUrl && (
        <MediaEditor
          sourceUrl={rawMediaUrl}
          originalBackupUrl={originalImageBackupUrl || rawMediaUrl}
          mediaType={mediaType}
          multiImageUrls={multiImageUrls}
          editState={editState}
          onChangeEditState={setEditState}
          selectedSound={selectedSound}
          onOpenMusicLibrary={() => setShowMusicDrawer(true)}
          onClearSound={() => {
            setSelectedSound(null);
            setSelectedSoundForCreate(null);
          }}
          onApplyAiCaptionAndTags={(aiCaption, aiTags) => {
            if (aiCaption) setCaption(aiCaption);
            if (aiTags && aiTags.length > 0) {
              setHashtags(aiTags.map((t) => t.replace(/^#/, '').trim()).filter(Boolean));
            }
          }}
          onAcceptRestyledImage={(newImageDataUrl) => {
            if (!originalImageBackupUrl) setOriginalImageBackupUrl(rawMediaUrl);
            setRawMediaUrl(newImageDataUrl);
            if (multiImageUrls && multiImageUrls.length > 0) {
              setMultiImageUrls([newImageDataUrl, ...multiImageUrls.slice(1)]);
            }
            setHasAcceptedRestyle(true);
          }}
          onRevertRestyledImage={() => {
            if (originalImageBackupUrl) {
              setRawMediaUrl(originalImageBackupUrl);
            }
            setHasAcceptedRestyle(false);
          }}
          hasAcceptedRestyle={hasAcceptedRestyle}
          onBack={() =>
            setStage(
              previewItems.length > 0
                ? 'selected_media'
                : editingDraft
                ? 'gallery'
                : 'gallery'
            )
          }
          onSaveDraft={handleSaveDraft}
          onContinueToPublish={(result) => {
            setExportedResult(result);
            setCustomCoverUrl(result.thumbnailDataUrl);
            setCoverCandidatePreview(result.thumbnailDataUrl);
            setStage('publish');
          }}
          initialDurationHint={mediaDurationHint}
        />
      )}

      {/* ========================================================== */}
      {/* SCREEN 4: PUBLISHING SCREEN + COVER IMAGE SELECTION        */}
      {/* ========================================================== */}
      {stage === 'publish' && (
        <div className="fixed inset-0 z-50 bg-white text-black flex flex-col justify-between overflow-y-auto">
          <header className="px-4 pt-safe pt-3 pb-2.5 flex items-center justify-between border-b border-neutral-100 bg-white shrink-0 sticky top-0 z-30">
            <button
              type="button"
              onClick={() => setStage('edit')}
              disabled={isPublishing}
              className="min-h-[44px] flex items-center gap-1.5 text-xs font-semibold text-black hover:text-neutral-700 cursor-pointer disabled:opacity-50"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Edit</span>
            </button>

            <span className="text-sm font-bold text-black tracking-tight">Publish Post</span>

            <button
              type="button"
              onClick={() => setShowDiscardConfirm(true)}
              disabled={isPublishing}
              className="min-h-[44px] text-xs font-semibold text-red-600 hover:text-red-700 cursor-pointer disabled:opacity-50"
            >
              Discard
            </button>
          </header>

          <div className="flex-1 max-w-lg w-full mx-auto px-5 py-4 space-y-5">
            {/* Cover Preview + Caption */}
            <div className="flex gap-3.5 pb-4 border-b border-neutral-100">
              <div className="flex flex-col items-center gap-1.5 shrink-0">
                <div className="relative w-28 h-44 rounded-2xl overflow-hidden bg-black shadow-md border border-neutral-200">
                  {effectiveCoverThumbnail ? (
                    <img
                      src={effectiveCoverThumbnail}
                      alt="Post cover preview"
                      className="w-full h-full object-cover"
                    />
                  ) : finalPublishMediaType === 'video' ? (
                    <video
                      src={finalPublishMediaUrl || ''}
                      muted
                      playsInline
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <img
                      src={finalPublishMediaUrl || ''}
                      alt="Final exported preview"
                      className="w-full h-full object-cover"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setCoverCandidatePreview(effectiveCoverThumbnail);
                      setShowCoverPicker(true);
                    }}
                    className="absolute inset-x-0 bottom-0 min-h-[32px] py-1.5 bg-black/75 text-white text-[11px] font-semibold text-center cursor-pointer hover:bg-black"
                  >
                    Select Cover
                  </button>
                </div>
              </div>

              <div className="flex-1 flex flex-col justify-between">
                <textarea
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Write a caption and add #hashtags..."
                  className="w-full h-36 text-xs sm:text-sm text-black placeholder-neutral-400 py-1 bg-transparent outline-none resize-none"
                  maxLength={500}
                />
                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={() => setStage('edit')}
                    className="text-[11px] font-semibold text-blue-600 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <ChevronLeft className="w-3 h-3" />
                    <span>Edit media</span>
                  </button>
                  <span className="text-[11px] text-neutral-600 tabular-nums">{caption.length} / 500</span>
                </div>
              </div>
            </div>

            {/* Hashtags */}
            <div className="space-y-2.5 pb-4 border-b border-neutral-100">
              <span className="text-xs font-semibold text-neutral-900">Hashtags</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {['CreatorX', 'EpicFailArena', 'StarSearch', 'Comedy', 'Music'].map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => handleAddHashtag(tag)}
                    className={`min-h-[32px] px-2.5 py-1 text-xs rounded-lg cursor-pointer transition-colors ${
                      hashtags.includes(tag)
                        ? 'bg-black text-white font-semibold'
                        : 'bg-neutral-100 text-neutral-900 hover:bg-neutral-200 font-medium'
                    }`}
                  >
                    #{tag}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 border-b border-neutral-200 focus-within:border-blue-600 pb-1.5 transition-colors">
                <input
                  type="text"
                  value={customTagInput}
                  onChange={(e) => setCustomTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddHashtag(customTagInput);
                    }
                  }}
                  placeholder="Add custom hashtag..."
                  className="flex-1 text-xs py-1 bg-transparent outline-none text-black placeholder-neutral-400"
                />
                <button
                  type="button"
                  onClick={() => handleAddHashtag(customTagInput)}
                  className="min-h-[32px] px-3 py-1 bg-neutral-100 hover:bg-neutral-200 text-black text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Add
                </button>
              </div>

              {hashtags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {hashtags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold bg-neutral-100 text-black px-2 py-0.5 rounded-md"
                    >
                      #{tag}
                      <button
                        type="button"
                        onClick={() => handleRemoveHashtag(tag)}
                        className="text-neutral-700 hover:text-black cursor-pointer"
                        aria-label={`Remove ${tag}`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Soundtrack Summary */}
            <div className="pb-4 border-b border-neutral-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <Music className="w-4 h-4 text-blue-600 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-black truncate">
                    {selectedSound ? selectedSound.title : 'Original Audio'}
                  </p>
                  <p className="text-[11px] text-neutral-700 truncate">
                    {selectedSound
                      ? `${selectedSound.artist} · Mixed at ${editState.musicVolume}%`
                      : editState.voiceoverUrl
                      ? 'Includes Creator Voiceover narration'
                      : 'Recorded device audio'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowMusicDrawer(true)}
                className="min-h-[36px] px-2 text-xs font-semibold text-blue-600 hover:underline cursor-pointer shrink-0 ml-2"
              >
                Change
              </button>
            </div>

            {/* Arena Competition Entry */}
            <div className="flex items-center justify-between gap-3 pb-4 border-b border-neutral-100">
              <span className="text-xs font-semibold text-black shrink-0">Arena Competition</span>
              <select
                value={selectedCompetitionId || ''}
                onChange={(e) => setSelectedCompetitionId(e.target.value || null)}
                className="max-w-[220px] min-h-[38px] text-xs py-1.5 px-2.5 bg-neutral-100 rounded-lg outline-none text-black font-semibold cursor-pointer"
              >
                <option value="">None (Standard Feed)</option>
                {competitions
                  .filter((c) => c.status === 'live')
                  .map((comp) => (
                    <option key={comp.id} value={comp.id}>
                      {comp.title} ({comp.category})
                    </option>
                  ))}
              </select>
            </div>

            {/* Category */}
            <div className="space-y-2 pb-4 border-b border-neutral-100">
              <span className="text-xs font-semibold text-neutral-900">Category</span>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                {(['comedy', 'music', 'dance', 'talent', 'general'] as VideoCategory[]).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`min-h-[38px] py-2 text-xs rounded-lg font-semibold capitalize cursor-pointer transition-colors ${
                      category === cat
                        ? 'bg-blue-600 text-white'
                        : 'bg-neutral-100 text-neutral-900 hover:bg-neutral-200'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {/* Visibility & Comments */}
            <div className="space-y-3">
              <span className="text-xs font-semibold text-neutral-900 block">
                Who can view this post
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'public', label: 'Everyone', icon: Globe },
                    { id: 'followers', label: 'Followers', icon: Users },
                    { id: 'private', label: 'Only Me', icon: Lock }
                  ] as const
                ).map((opt) => {
                  const Icon = opt.icon;
                  const active = visibility === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setVisibility(opt.id)}
                      className={`min-h-[44px] px-2.5 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        active
                          ? 'bg-blue-600 border-blue-600 text-white shadow-sm'
                          : 'bg-neutral-50 border-neutral-200 text-black hover:bg-neutral-100'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              <label className="flex items-center justify-between py-2 cursor-pointer">
                <span className="text-xs font-semibold text-black">Allow comments</span>
                <input
                  type="checkbox"
                  checked={allowComments}
                  onChange={(e) => setAllowComments(e.target.checked)}
                  className="w-4 h-4 rounded cursor-pointer accent-blue-600"
                />
              </label>
            </div>

            {/* Error with Explicit Retry */}
            {errorMessage && (
              <div className="py-2.5 px-3 bg-red-50 rounded-lg text-xs text-red-700 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
                <button
                  type="button"
                  onClick={handlePublishPost}
                  className="px-2.5 py-1 rounded-lg bg-red-600 text-white font-semibold text-[11px] shrink-0 cursor-pointer"
                >
                  Retry
                </button>
              </div>
            )}
          </div>

          <footer className="px-4 pb-safe py-3 bg-white border-t border-neutral-100 flex items-center gap-2.5 max-w-lg w-full mx-auto shrink-0 sticky bottom-0 z-30">
            <button
              type="button"
              onClick={() => handleSaveDraft()}
              disabled={isPublishing}
              className="flex-1 min-h-[46px] py-3 bg-neutral-100 hover:bg-neutral-200 text-black font-semibold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <BookmarkCheck className="w-4 h-4" />
              <span>Save Draft</span>
            </button>

            <button
              type="button"
              onClick={handlePublishPost}
              disabled={isPublishing}
              className="flex-[1.5] min-h-[46px] py-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-xl shadow-md cursor-pointer disabled:opacity-50"
            >
              {isPublishing
                ? `Uploading ${uploadProgress}%`
                : !currentUser || currentUser.uid.startsWith('guest_')
                ? 'Sign in to Post'
                : visibility === 'private'
                ? 'Save Private'
                : 'Post'}
            </button>
          </footer>

          {/* Cover Image Selection Sheet */}
          {showCoverPicker && (
            <div className="fixed inset-0 z-70 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4">
              <div className="w-full max-w-md bg-white text-black rounded-t-3xl sm:rounded-2xl p-5 space-y-4 shadow-2xl">
                <div className="w-10 h-1 rounded-full bg-neutral-300 mx-auto sm:hidden" />
                <div className="flex items-center justify-between">
                  <h3 className="text-[15px] font-semibold text-black">Select Cover Image</h3>
                  <button
                    type="button"
                    onClick={() => setShowCoverPicker(false)}
                    className="w-10 h-10 -mr-2 rounded-full text-neutral-900 hover:text-black hover:bg-neutral-100 flex items-center justify-center cursor-pointer"
                    aria-label="Close"
                  >
                    <X className="w-5 h-5 stroke-[1.75]" />
                  </button>
                </div>

                <div className="flex justify-center">
                  <div className="w-36 h-56 rounded-xl overflow-hidden bg-black border border-neutral-200 relative flex items-center justify-center">
                    {coverCandidatePreview ? (
                      <img
                        src={coverCandidatePreview}
                        alt="Cover frame preview"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-[11px] text-neutral-300 px-3 text-center">
                        Scrub video or upload a cover photo
                      </span>
                    )}
                    {isCapturingCover && (
                      <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                        <CreatorXLoader variant="inline" theme="dark" size="sm" timeoutMs={0} />
                      </div>
                    )}
                  </div>
                </div>

                {finalPublishMediaType === 'video' && (
                  <div className="space-y-2">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold text-neutral-900">Choose Frame from Video</span>
                      <span className="font-semibold tabular-nums text-black">
                        {coverScrubSec.toFixed(1)}s
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(1, finalPublishDuration - 0.1)}
                      step={0.3}
                      value={coverScrubSec}
                      onChange={(e) => handleScrubCoverFrame(Number(e.target.value))}
                      className="w-full accent-blue-600 cursor-pointer"
                    />
                  </div>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => coverFileInputRef.current?.click()}
                    className="flex-1 min-h-[44px] py-2.5 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-black text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    <span>Upload Cover</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (coverCandidatePreview) {
                        setCustomCoverUrl(coverCandidatePreview);
                      }
                      setShowCoverPicker(false);
                    }}
                    className="flex-1 min-h-[44px] py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    Use Cover
                  </button>
                </div>
              </div>
            </div>
          )}

          {isPublishing && (
            <CreatorXLoader
              variant="overlay"
              theme="light"
              showWordmark
              label={`${statusMessage || 'Publishing...'} (${uploadProgress}%)`}
              timeoutMs={45000}
              onRetry={handlePublishPost}
              onSkip={() => setIsPublishing(false)}
              skipLabel="Cancel"
            />
          )}

          {showDiscardConfirm && (
            <div className="fixed inset-0 z-70 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
              <div className="w-full max-w-xs bg-white rounded-2xl p-5 space-y-4 text-center shadow-2xl">
                <Trash2 className="w-7 h-7 text-red-600 mx-auto" />
                <div className="space-y-1">
                  <h4 className="text-sm font-semibold text-black">Discard this creation?</h4>
                  <p className="text-xs text-neutral-700">
                    Unsaved edits will be removed unless you save as a draft first.
                  </p>
                </div>
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowDiscardConfirm(false);
                      handleSaveDraft();
                    }}
                    className="w-full min-h-[42px] py-2.5 rounded-xl bg-blue-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    Save as Draft Instead
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowDiscardConfirm(false);
                      handleCloseCreate();
                    }}
                    className="w-full min-h-[42px] py-2.5 rounded-xl bg-red-50 text-red-600 text-xs font-semibold cursor-pointer"
                  >
                    Discard & Exit
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowDiscardConfirm(false)}
                    className="w-full min-h-[40px] py-2 text-xs font-semibold text-neutral-900 cursor-pointer"
                  >
                    Keep Editing
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================== */}
      {/* MUSIC LIBRARY DRAWER (Accessible from Entry/Camera/Edit/Pub) */}
      {/* ========================================================== */}
      <MusicLibraryDrawer
        isOpen={showMusicDrawer}
        onClose={() => setShowMusicDrawer(false)}
        selectedSound={selectedSound}
        onSelectSound={(s) => {
          setSelectedSound(s);
          setSelectedSoundForCreate(s);
        }}
        musicTrimStart={editState.musicTrimStart}
        onChangeMusicTrimStart={(sec) =>
          setEditState((p) => ({ ...p, musicTrimStart: sec }))
        }
        originalVolume={editState.originalVolume}
        onChangeOriginalVolume={(vol) =>
          setEditState((p) => ({ ...p, originalVolume: vol }))
        }
        musicVolume={editState.musicVolume}
        onChangeMusicVolume={(vol) =>
          setEditState((p) => ({ ...p, musicVolume: vol }))
        }
        showVolumeMixer={stage === 'edit' || stage === 'publish'}
      />
    </div>
  );
};
