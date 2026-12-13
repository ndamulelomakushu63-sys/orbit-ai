import React, { useState, useRef, useEffect } from 'react';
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
  Layers,
  ChevronLeft,
  ChevronRight,
  Upload,
  FolderOpen,
  Settings,
  Radio,
  Mic,
  ChevronDown,
  Play,
  Pause,
  Volume2,
  VolumeX
} from 'lucide-react';
import { useCreatorX } from '../../services/creatorxState';
import { VideoCategory, CreatorSound } from '../../types';
import { captureVideoThumbnail } from '../../utils/mediaThumbnail';
import {
  DEFAULT_MEDIA_EDIT_STATE,
  MediaEditState,
  captureFrameDataUrl
} from '../../utils/mediaProcessor';
import {
  CameraPermissionStatus,
  GalleryPermissionStatus,
  delayMs,
  detectCameraEnvironment,
  openDeviceMediaSettingsGuidance,
  queryBrowserPermission,
  requestCameraVideoOnlyStream,
  requestDeviceMediaLibraryPermission,
  requestMicrophoneAudioOnlyStream,
  stopMediaStreamTracks
} from '../../utils/cameraPermissions';
import { MediaEditor, MediaExportResult } from '../../components/creatorx/studio/MediaEditor';
import { MusicLibraryDrawer } from '../../components/creatorx/studio/MusicLibraryDrawer';
import { CreatorXLoader } from '../../components/creatorx/CreatorXLoader';

type CreateStage = 'gallery' | 'camera' | 'live' | 'selected_media' | 'edit' | 'publish';
type CameraCaptureMode = '15s' | '60s' | 'photo';

interface DeviceMediaItem {
  id: string;
  file: File;
  url: string;
  type: 'video' | 'image';
  name: string;
  duration?: number;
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
    getSoundById,
    currentUser,
    openAuthModal,
    privacySettings,
    updatePrivacySettings
  } = useCreatorX();

  // Default Create (+) flow starts on Media Gallery (or Live when triggered from Home LIVE button, or Edit if resuming draft)
  const [stage, setStage] = useState<CreateStage>(
    editingDraft ? 'edit' : createInitialStage === 'live' ? 'live' : 'gallery'
  );
  const [selectionOrigin, setSelectionOrigin] = useState<'gallery' | 'camera' | 'draft'>(
    editingDraft ? 'draft' : 'gallery'
  );

  // Camera & Capability States
  const videoPreviewRef = useRef<HTMLVideoElement>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const timerIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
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
  const [cameraPermissionState, setCameraPermissionState] = useState<CameraPermissionStatus>('checking');
  const [cameraError, setCameraError] = useState<{ title: string; message: string } | null>(null);
  const [micMutedNotice, setMicMutedNotice] = useState<string | null>(null);
  const [supportsFlip, setSupportsFlip] = useState(false);
  const [supportsTorch, setSupportsTorch] = useState(false);
  const [isFlashOn, setIsFlashOn] = useState(false);

  // LIVE Broadcast States (reuses camera/mic streams & Creator X privacySettings)
  const [liveTitle, setLiveTitle] = useState('');
  const [isLiveBroadcasting, setIsLiveBroadcasting] = useState(false);
  const [isLiveMicMuted, setIsLiveMicMuted] = useState(false);
  const [liveElapsedSeconds, setLiveElapsedSeconds] = useState(0);
  const [liveSetupNotice, setLiveSetupNotice] = useState<string | null>(null);

  // Screen 1 — Media Gallery States (zero mock items)
  const fileInputRef = useRef<HTMLInputElement>(null);
  const coverFileInputRef = useRef<HTMLInputElement>(null);
  const previewVideoRef = useRef<HTMLVideoElement>(null);
  const [deviceMediaList, setDeviceMediaList] = useState<DeviceMediaItem[]>([]);
  const [selectedMediaIds, setSelectedMediaIds] = useState<string[]>([]);
  const [isMultiSelectMode, setIsMultiSelectMode] = useState(false);
  const [galleryTab, setGalleryTab] = useState<'all' | 'videos' | 'photos'>('all');
  const [selectedAlbum, setSelectedAlbum] = useState<'recents' | 'videos' | 'photos'>('recents');
  const [showAlbumDropdown, setShowAlbumDropdown] = useState(false);
  const [galleryPermissionState, setGalleryPermissionState] =
    useState<GalleryPermissionStatus>('prompt');
  const [galleryPermissionMessage, setGalleryPermissionMessage] = useState<string | null>(null);
  const [settingsGuideText, setSettingsGuideText] = useState<string | null>(null);

  // Selected / Edited media state
  const [previewItems, setPreviewItems] = useState<DeviceMediaItem[]>([]);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(true);
  const [isPreviewMuted, setIsPreviewMuted] = useState(false);
  const [rawMediaUrl, setRawMediaUrl] = useState<string | null>(editingDraft?.videoUrl || null);
  const [multiImageUrls, setMultiImageUrls] = useState<string[] | undefined>(undefined);
  const [activeSelectedPreviewIdx, setActiveSelectedPreviewIdx] = useState(0);
  const [originalImageBackupUrl, setOriginalImageBackupUrl] = useState<string | null>(
    editingDraft?.mediaType === 'image' ? editingDraft.videoUrl : null
  );
  const [hasAcceptedRestyle, setHasAcceptedRestyle] = useState(false);
  const [mediaType, setMediaType] = useState<'video' | 'image'>(editingDraft?.mediaType || 'video');
  const [mediaDurationHint, setMediaDurationHint] = useState<number>(
    editingDraft?.durationSeconds || 15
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

  // Cover Image Selection State (Screen 4)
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

  // Post Metadata Fields (Screen 4)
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

  const stopCameraStream = () => {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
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
          'Unable to access camera. You can still choose videos or photos from your Media Gallery.'
      });
    }
  };

  useEffect(() => {
    if (createInitialStage === 'live' && !editingDraft) {
      setStage('live');
    }
  }, [createInitialStage, editingDraft]);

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
      if (stage !== 'camera' && stage !== 'live') {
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

  const handleFlipCamera = async (e: React.MouseEvent) => {
    e.stopPropagation();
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

  const handleToggleFlash = async (e: React.MouseEvent) => {
    e.stopPropagation();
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

  const handleShutterTap = () => {
    if (cameraMode === 'photo') {
      handleCapturePhoto();
    } else if (isRecording) {
      handleStopRecording();
    } else {
      handleStartRecording();
    }
  };

  const readVideoDuration = (url: string): Promise<number> => {
    return new Promise((resolve) => {
      const v = document.createElement('video');
      v.preload = 'metadata';
      const tm = setTimeout(() => {
        v.removeAttribute('src');
        resolve(15);
      }, 2500);
      v.onloadedmetadata = () => {
        clearTimeout(tm);
        const dur = v.duration && isFinite(v.duration) ? Math.max(1, Math.round(v.duration)) : 15;
        v.removeAttribute('src');
        resolve(dur);
      };
      v.onerror = () => {
        clearTimeout(tm);
        resolve(15);
      };
      v.src = url;
    });
  };

  // Request Android/Device Media permission lazily ONLY when user taps to access device media
  const handleRequestGalleryAccess = async () => {
    setGalleryPermissionMessage(null);
    setSettingsGuideText(null);
    const perm = await requestDeviceMediaLibraryPermission();
    setGalleryPermissionState(perm.status);
    if (perm.status === 'denied') {
      setGalleryPermissionMessage(
        perm.errorMessage ||
          'Media gallery access was denied. Enable Photos & Videos permission in Settings.'
      );
      return;
    }
    fileInputRef.current?.click();
  };

  const handleOpenDeviceSettings = () => {
    const openedNativeSettings = openDeviceMediaSettingsGuidance();
    if (!openedNativeSettings) {
      setSettingsGuideText(
        'Open your device Settings -> Apps -> Browser (or Creator X) -> Permissions -> Photos & Videos -> Allow, then return and tap Retry Access.'
      );
    }
  };

  const handleDeviceFilesPicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (!files || files.length === 0) return;

    setGalleryPermissionState('granted');
    setGalleryPermissionMessage(null);

    const ALLOWED_VIDEO_MIMES = new Set(['video/mp4', 'video/webm', 'video/quicktime']);
    const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
    const MAX_VIDEO_BYTES = 100 * 1024 * 1024;
    const MAX_IMAGE_BYTES = 15 * 1024 * 1024;

    const newItems: DeviceMediaItem[] = [];
    const rejectedMessages: string[] = [];

    for (const file of Array.from(files)) {
      const mime = file.type.toLowerCase();
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      const isVideo = ALLOWED_VIDEO_MIMES.has(mime) || ['mp4', 'webm', 'mov'].includes(ext);
      const isImage = ALLOWED_IMAGE_MIMES.has(mime) || ['jpg', 'jpeg', 'png', 'webp'].includes(ext);

      if (!isVideo && !isImage) {
        rejectedMessages.push(
          `Unsupported format (${file.name}). Use MP4, WebM, MOV, JPG, PNG, or WebP.`
        );
        continue;
      }
      if (isVideo && file.size > MAX_VIDEO_BYTES) {
        rejectedMessages.push(`${file.name} exceeds the 100 MB video limit.`);
        continue;
      }
      if (isImage && file.size > MAX_IMAGE_BYTES) {
        rejectedMessages.push(`${file.name} exceeds the 15 MB image limit.`);
        continue;
      }

      const url = URL.createObjectURL(file);
      const duration = isVideo ? await readVideoDuration(url) : undefined;
      newItems.push({
        id: `media-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        url,
        type: isVideo ? 'video' : 'image',
        name: file.name,
        duration
      });
    }

    setErrorMessage(rejectedMessages.length > 0 ? rejectedMessages[0] : null);

    if (newItems.length > 0) {
      setDeviceMediaList((prev) => [...newItems, ...prev]);
      if (newItems.length > 1) {
        setIsMultiSelectMode(true);
        setSelectedMediaIds((prev) => [...prev, ...newItems.map((i) => i.id)].slice(0, 10));
      } else if (isMultiSelectMode) {
        setSelectedMediaIds((prev) => [...prev, newItems[0].id].slice(0, 10));
      } else {
        setSelectedMediaIds([newItems[0].id]);
      }
    }
  };

  const handleToggleGallerySelection = (item: DeviceMediaItem) => {
    if (!isMultiSelectMode) {
      setSelectedMediaIds((prev) => (prev.includes(item.id) ? [] : [item.id]));
      return;
    }

    setSelectedMediaIds((prev) => {
      if (prev.includes(item.id)) {
        return prev.filter((id) => id !== item.id);
      }
      if (prev.length >= 10) return prev;
      return [...prev, item.id];
    });
  };

  const selectedGalleryItems = selectedMediaIds
    .map((id) => deviceMediaList.find((m) => m.id === id))
    .filter((m): m is DeviceMediaItem => Boolean(m));

  const handleProceedFromGalleryToSelectedScreen = () => {
    if (selectedGalleryItems.length === 0) return;
    setPreviewItems(selectedGalleryItems);
    setIsPreviewPlaying(true);
    setIsPreviewMuted(false);

    const first = selectedGalleryItems[0];
    const allPhotos = selectedGalleryItems.every((i) => i.type === 'image');
    if (selectedGalleryItems.length > 1 && allPhotos) {
      resetStudioForNewMedia(
        first.url,
        'image',
        selectedGalleryItems.length * 3,
        'selected_media',
        'gallery',
        selectedGalleryItems.map((i) => i.url)
      );
    } else {
      resetStudioForNewMedia(
        first.url,
        first.type,
        first.duration || (first.type === 'image' ? 5 : 15),
        'selected_media',
        'gallery',
        undefined
      );
    }
  };

  const handleProceedFromSelectedToEditor = () => {
    const items = previewItems.length > 0 ? previewItems : selectedGalleryItems;
    if (items.length === 0) {
      setStage('edit');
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
    setSelectedMediaIds((prev) => prev.filter((id) => id !== itemId));
    setPreviewItems((prev) => {
      const next = prev.filter((item) => item.id !== itemId);
      if (next.length === 0) {
        setStage(selectionOrigin === 'camera' ? 'camera' : 'gallery');
        return [];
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
      return next;
    });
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
    const activeMediaUrl = exportedResult?.mediaUrl || rawMediaUrl;
    const activeType = exportedResult?.mediaType || mediaType;
    const activeDuration = exportedResult?.durationSeconds || mediaDurationHint;

    if (!activeMediaUrl) {
      setErrorMessage('Please capture or select media before publishing.');
      return;
    }

    if (!currentUser || currentUser.uid.startsWith('guest_')) {
      openAuthModal('login');
      setErrorMessage('Sign in or create a free Creator X account to publish. Your edits remain ready.');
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
        setErrorMessage(publishResult?.message || 'Could not publish right now. Please sign in and retry.');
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
    deviceMediaList.forEach((item) => {
      if (item.url.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(item.url);
        } catch {}
      }
    });
    setTargetCompetitionForCreate(null);
    setSelectedSoundForCreate(null);
    setEditingDraft(null);
    setCurrentTab('home');
  };

  const filteredGalleryMedia = deviceMediaList.filter((item) => {
    if (galleryTab === 'videos') return item.type === 'video';
    if (galleryTab === 'photos') return item.type === 'image';
    return true;
  });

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

  const albumLabel =
    selectedAlbum === 'videos' ? 'Videos' : selectedAlbum === 'photos' ? 'Photos' : 'Recents';

  const finalPublishMediaUrl = exportedResult?.mediaUrl || rawMediaUrl;
  const finalPublishMediaType = exportedResult?.mediaType || mediaType;
  const finalPublishDuration = exportedResult?.durationSeconds || mediaDurationHint || 15;
  const effectiveCoverThumbnail =
    customCoverUrl ||
    exportedResult?.thumbnailDataUrl ||
    (finalPublishMediaType === 'image' ? finalPublishMediaUrl || undefined : undefined);

  return (
    <div className="fixed inset-0 z-50 bg-black text-white flex flex-col justify-between overflow-hidden select-none font-sans">
      <input
        ref={fileInputRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime,image/jpeg,image/png,image/webp"
        multiple
        onChange={handleDeviceFilesPicked}
        className="hidden"
      />
      <input
        ref={coverFileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleCustomCoverFilePicked}
        className="hidden"
      />

      <audio ref={publishMusicAudioRef} crossOrigin="anonymous" className="hidden" />

      {/* ========================================================== */}
      {/* STEP A: TIKTOK-STYLE MEDIA PICKER (REAL DEVICE FILES ONLY) */}
      {/* ========================================================== */}
      {stage === 'gallery' && (
        <div className="fixed inset-0 z-50 bg-white text-black flex flex-col justify-between overflow-hidden">
          <header className="relative px-4 pt-safe pt-2.5 pb-2 flex items-center justify-between border-b border-neutral-200 bg-white shrink-0">
            <button
              type="button"
              onClick={handleCloseCreate}
              className="min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center text-black hover:opacity-70 cursor-pointer"
              aria-label="Close Create"
            >
              <X className="w-6 h-6 stroke-[1.75]" />
            </button>

            {/* Recents Album / Source Selector */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowAlbumDropdown((prev) => !prev)}
                className="min-h-[44px] px-3 flex items-center gap-1.5 text-[16px] font-semibold text-black tracking-tight cursor-pointer"
                aria-expanded={showAlbumDropdown}
                aria-haspopup="menu"
              >
                <span>{albumLabel}</span>
                <ChevronDown
                  className={`w-4 h-4 transition-transform ${showAlbumDropdown ? 'rotate-180' : ''}`}
                />
              </button>

              {showAlbumDropdown && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setShowAlbumDropdown(false)}
                    aria-hidden="true"
                  />
                  <div
                    role="menu"
                    className="absolute left-1/2 -translate-x-1/2 top-full mt-1 w-52 bg-white border border-neutral-200 rounded-xl shadow-xl py-1.5 z-40 text-left"
                  >
                    {(
                      [
                        { id: 'recents', tab: 'all', label: 'Recents', count: deviceMediaList.length },
                        {
                          id: 'videos',
                          tab: 'videos',
                          label: 'Videos',
                          count: deviceMediaList.filter((m) => m.type === 'video').length
                        },
                        {
                          id: 'photos',
                          tab: 'photos',
                          label: 'Photos',
                          count: deviceMediaList.filter((m) => m.type === 'image').length
                        }
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setSelectedAlbum(opt.id);
                          setGalleryTab(opt.tab);
                          setShowAlbumDropdown(false);
                        }}
                        className="w-full min-h-[44px] px-4 flex items-center justify-between text-xs font-semibold text-black hover:bg-neutral-100 cursor-pointer"
                      >
                        <span>{opt.label}</span>
                        <span className="text-[11px] text-neutral-600 tabular-nums">{opt.count}</span>
                      </button>
                    ))}
                    <div className="my-1 border-t border-neutral-100" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setShowAlbumDropdown(false);
                        handleRequestGalleryAccess();
                      }}
                      className="w-full min-h-[44px] px-4 flex items-center gap-2 text-xs font-semibold text-blue-600 hover:bg-blue-50 cursor-pointer"
                    >
                      <FolderOpen className="w-4 h-4" />
                      <span>Browse Device Files...</span>
                    </button>
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setStage('camera')}
              className="min-h-[44px] px-3.5 rounded-xl bg-black hover:bg-neutral-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <CameraIcon className="w-4 h-4 stroke-[1.75]" />
              <span>Camera</span>
            </button>
          </header>

          {/* All / Videos / Photos Filter Tabs + Multi-Select Toggle */}
          <div className="flex items-center justify-between px-4 border-b border-neutral-200 bg-white shrink-0">
            <div className="flex items-center gap-5 text-xs font-semibold">
              {(
                [
                  { id: 'all', album: 'recents', label: 'All' },
                  { id: 'videos', album: 'videos', label: 'Videos' },
                  { id: 'photos', album: 'photos', label: 'Photos' }
                ] as const
              ).map((tab) => {
                const isActive = galleryTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setGalleryTab(tab.id);
                      setSelectedAlbum(tab.album);
                    }}
                    className={`min-h-[44px] px-1 border-b-2 cursor-pointer transition-colors ${
                      isActive
                        ? 'border-black text-black font-semibold'
                        : 'border-transparent text-neutral-600 hover:text-black font-medium'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                setIsMultiSelectMode((prev) => {
                  const next = !prev;
                  if (!next && selectedMediaIds.length > 1) {
                    setSelectedMediaIds([selectedMediaIds[0]]);
                  }
                  return next;
                });
              }}
              className={`min-h-[36px] px-3 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer ${
                isMultiSelectMode
                  ? 'bg-blue-600 text-white'
                  : 'bg-neutral-100 hover:bg-neutral-200 text-black'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>{isMultiSelectMode ? 'Multi-select On' : 'Select multiple'}</span>
            </button>
          </div>

          {/* Denied Gallery Permission Banner (Only shown after genuine user request denied) */}
          {galleryPermissionState === 'denied' && (
            <div className="mx-4 mt-3 p-3.5 rounded-xl bg-neutral-50 border border-neutral-200 space-y-2.5 shrink-0">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-black">Media Library Permission Needed</p>
                  <p className="text-[11px] text-neutral-900 leading-relaxed">
                    {galleryPermissionMessage ||
                      'Creator X needs access to your Photos & Videos when you select files.'}
                  </p>
                </div>
              </div>
              {settingsGuideText && (
                <p className="text-[11px] text-neutral-900 bg-white p-2.5 rounded-lg border border-neutral-200 leading-relaxed">
                  {settingsGuideText}
                </p>
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleOpenDeviceSettings}
                  className="flex-1 min-h-[44px] px-3 py-1.5 rounded-lg bg-black text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span>Open Settings</span>
                </button>
                <button
                  type="button"
                  onClick={handleRequestGalleryAccess}
                  className="flex-1 min-h-[44px] px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer"
                >
                  Try Again
                </button>
              </div>
            </div>
          )}

          {errorMessage && (
            <div className="mx-4 mt-2.5 p-2.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                <span className="truncate">{errorMessage}</span>
              </div>
              <button
                type="button"
                onClick={() => setErrorMessage(null)}
                className="min-w-[32px] min-h-[32px] flex items-center justify-center text-red-600 hover:text-red-800 cursor-pointer"
                aria-label="Dismiss error"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Media Grid (Strictly real picked device media — zero mock/sample placeholders) */}
          <div className="flex-1 overflow-y-auto p-1.5 bg-white">
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-1">
              {/* Camera Shortcut */}
              <button
                type="button"
                onClick={() => setStage('camera')}
                className="aspect-[3/4] bg-black text-white flex flex-col items-center justify-center rounded-md cursor-pointer hover:bg-neutral-900"
              >
                <CameraIcon className="w-7 h-7 mb-1.5" />
                <span className="text-[11px] font-semibold">Camera</span>
              </button>

              {/* Native Device Picker Trigger */}
              <button
                type="button"
                onClick={handleRequestGalleryAccess}
                className="aspect-[3/4] bg-neutral-100 border border-dashed border-neutral-400 hover:border-blue-600 text-black flex flex-col items-center justify-center rounded-md cursor-pointer p-2 text-center"
              >
                <Plus className="w-6 h-6 text-blue-600 mb-1" />
                <span className="text-[11px] font-semibold leading-tight">Add Media</span>
                <span className="text-[10px] text-neutral-700 mt-0.5">From Device</span>
              </button>

              {/* Real Device Thumbnails */}
              {filteredGalleryMedia.map((item) => {
                const selIdx = selectedMediaIds.indexOf(item.id);
                const isSelected = selIdx !== -1;
                const mins = item.duration ? Math.floor(item.duration / 60) : 0;
                const secs = item.duration ? item.duration % 60 : 0;
                const durLabel = item.duration ? `${mins}:${secs < 10 ? '0' : ''}${secs}` : 'Video';
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleToggleGallerySelection(item)}
                    aria-pressed={isSelected}
                    aria-label={`Select ${item.type} ${item.name}`}
                    className={`relative aspect-[3/4] overflow-hidden bg-neutral-200 rounded-md cursor-pointer text-left ${
                      isSelected ? 'ring-2 ring-blue-600 ring-inset' : ''
                    }`}
                  >
                    {item.type === 'video' ? (
                      <video
                        src={item.url}
                        muted
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <img src={item.url} alt={item.name} className="w-full h-full object-cover" />
                    )}

                    {isSelected && (
                      <div className="absolute inset-0 bg-blue-600/15 pointer-events-none" />
                    )}

                    {item.type === 'video' && (
                      <div className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/75 text-white text-[10px] font-semibold tabular-nums flex items-center gap-1">
                        <Film className="w-2.5 h-2.5" />
                        <span>{durLabel}</span>
                      </div>
                    )}

                    <div className="absolute top-1.5 right-1.5">
                      <div
                        className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold tabular-nums ${
                          isSelected
                            ? 'bg-blue-600 text-white shadow-md'
                            : 'border-2 border-white bg-black/40 text-transparent'
                        }`}
                      >
                        {isSelected ? (
                          isMultiSelectMode ? (
                            selIdx + 1
                          ) : (
                            <Check className="w-3.5 h-3.5 stroke-[3]" />
                          )
                        ) : null}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {filteredGalleryMedia.length === 0 && (
              <div className="mt-8 px-6 text-center space-y-2.5">
                <FolderOpen className="w-9 h-9 stroke-[1.75] text-neutral-400 mx-auto" />
                <p className="text-sm font-semibold text-black">
                  {galleryTab === 'videos'
                    ? 'No device videos picked yet'
                    : galleryTab === 'photos'
                    ? 'No device photos picked yet'
                    : 'Choose photos or videos from your device'}
                </p>
                <p className="text-xs text-neutral-800 max-w-xs mx-auto leading-relaxed">
                  Tap Choose from Device to select your real photos or clips, or tap Camera to record now.
                </p>
                <button
                  type="button"
                  onClick={handleRequestGalleryAccess}
                  className="mt-1 min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Choose from Device
                </button>
              </div>
            )}
          </div>

          <footer className="px-4 pb-safe py-3 bg-white border-t border-neutral-200 flex items-center justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <span className="text-xs font-semibold text-black block truncate">
                {selectedGalleryItems.length === 0
                  ? 'Select photo or video'
                  : selectedGalleryItems.length === 1
                  ? `1 ${selectedGalleryItems[0].type === 'image' ? 'photo' : 'video'} selected`
                  : selectedGalleryItems.every((i) => i.type === 'image')
                  ? `${selectedGalleryItems.length} photos selected`
                  : `${selectedGalleryItems.length} items selected`}
              </span>
              {drafts.length > 0 && selectedGalleryItems.length === 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const d = drafts[0];
                    setEditingDraft(d);
                    setCaption(d.caption);
                    setHashtags(d.hashtags || ['CreatorX']);
                    setCategory(d.category);
                    resetStudioForNewMedia(
                      d.videoUrl,
                      d.mediaType || 'video',
                      d.durationSeconds || 15,
                      'edit',
                      'draft'
                    );
                  }}
                  className="text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer"
                >
                  Resume saved draft ({drafts.length})
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handleProceedFromGalleryToSelectedScreen}
              disabled={selectedGalleryItems.length === 0}
              className="min-h-[44px] px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:bg-neutral-200 disabled:text-neutral-600 cursor-pointer disabled:cursor-not-allowed shrink-0"
            >
              Next{selectedGalleryItems.length > 0 ? ` (${selectedGalleryItems.length})` : ''}
            </button>
          </footer>
        </div>
      )}

      {/* ========================================================== */}
      {/* STEP B: FULL-SCREEN SELECTED MEDIA PREVIEW                 */}
      {/* ========================================================== */}
      {stage === 'selected_media' && activePreviewItem && (
        <div className="fixed inset-0 z-50 bg-black text-white flex flex-col justify-between overflow-hidden">
          <header className="px-4 pt-safe pt-2.5 pb-2 flex items-center justify-between z-20 shrink-0">
            <button
              type="button"
              onClick={() => setStage(selectionOrigin === 'camera' ? 'camera' : 'gallery')}
              className="min-h-[44px] px-3.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{selectionOrigin === 'camera' ? 'Retake' : 'Back'}</span>
            </button>

            <span className="text-xs font-semibold text-white">
              {previewItems.length > 1
                ? `${Math.min(activeSelectedPreviewIdx + 1, previewItems.length)} / ${previewItems.length} Selected`
                : activePreviewItem.type === 'image'
                ? 'Selected Photo'
                : 'Selected Video'}
            </span>

            <button
              type="button"
              onClick={handleCloseCreate}
              className="min-w-[44px] min-h-[44px] rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
              aria-label="Close Create"
            >
              <X className="w-5 h-5" />
            </button>
          </header>

          {/* Dominant Full-Screen Preview Stage */}
          <div className="flex-1 flex flex-col items-center justify-center px-3 py-2 min-h-0 overflow-hidden gap-3">
            <div className="relative h-full max-h-[68vh] aspect-[9/16] max-w-full rounded-2xl overflow-hidden bg-neutral-950 border border-white/15 shadow-2xl flex items-center justify-center">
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
                      className="min-w-[40px] min-h-[40px] rounded-full bg-black/65 backdrop-blur-sm text-white flex items-center justify-center cursor-pointer"
                      aria-label={isPreviewPlaying ? 'Pause preview video' : 'Play preview video'}
                    >
                      {isPreviewPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsPreviewMuted((m) => !m)}
                      className="min-w-[40px] min-h-[40px] rounded-full bg-black/65 backdrop-blur-sm text-white flex items-center justify-center cursor-pointer"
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

              {/* Prev/Next Navigation Arrows when multiple items selected */}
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

            {/* Multi-Item Thumbnail Switcher Strip (Photos and/or Videos) */}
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
                        className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/80 text-white flex items-center justify-center cursor-pointer"
                        aria-label={`Remove ${item.name}`}
                      >
                        <X className="w-2.5 h-2.5" />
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
              onClick={() => setStage(selectionOrigin === 'camera' ? 'camera' : 'gallery')}
              className="flex-1 min-h-[46px] py-3 rounded-xl bg-neutral-900 border border-white/20 text-white text-xs font-semibold hover:bg-neutral-800 cursor-pointer"
            >
              {selectionOrigin === 'camera' ? 'Retake' : 'Back to Gallery'}
            </button>
            <button
              type="button"
              onClick={handleProceedFromSelectedToEditor}
              className="flex-[1.5] min-h-[46px] py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer shadow-lg"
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
      {/* CAMERA CAPTURE STAGE (Accessible from Gallery Camera btn)  */}
      {/* ========================================================== */}
      {stage === 'camera' && (
        <div className="relative w-full h-full flex flex-col justify-between bg-black">
          <video
            ref={videoPreviewRef}
            playsInline
            muted
            autoPlay
            style={facingMode === 'user' ? { transform: 'scaleX(-1)' } : undefined}
            className="absolute inset-0 w-full h-full object-cover z-0"
          />

          <div className="relative z-20 px-4 pt-safe pt-3 flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                stopCameraStream();
                setStage('gallery');
              }}
              className="w-10 h-10 rounded-full bg-black/50 backdrop-blur-md flex items-center justify-center text-white hover:bg-black/70 cursor-pointer"
              aria-label="Back to Media Gallery"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => setShowMusicDrawer(true)}
              className="px-3.5 py-1.5 rounded-full bg-black/50 hover:bg-black/70 backdrop-blur-md border border-white/20 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer max-w-[200px]"
            >
              <Music className="w-3.5 h-3.5 shrink-0 text-blue-400" />
              <span className="truncate">{selectedSound ? selectedSound.title : 'Add Sound'}</span>
            </button>

            {supportsTorch ? (
              <button
                type="button"
                onClick={handleToggleFlash}
                className={`w-10 h-10 rounded-full backdrop-blur-md flex items-center justify-center cursor-pointer ${
                  isFlashOn ? 'bg-white text-black' : 'bg-black/50 text-white hover:bg-black/70'
                }`}
                aria-label="Toggle camera flash"
              >
                {isFlashOn ? <Zap className="w-5 h-5 fill-black" /> : <ZapOff className="w-5 h-5" />}
              </button>
            ) : (
              <div className="w-10 h-10" aria-hidden="true" />
            )}
          </div>

          <div className="absolute right-3.5 top-20 z-20 flex flex-col items-center gap-4">
            {supportsFlip && (
              <button
                type="button"
                onClick={handleFlipCamera}
                disabled={isRecording}
                className="flex flex-col items-center gap-1 text-white active:scale-90 transition-transform cursor-pointer disabled:opacity-40"
              >
                <div className="w-10 h-10 rounded-full bg-black/50 backdrop-blur-md flex items-center justify-center">
                  <RotateCcw className="w-5 h-5" />
                </div>
                <span className="text-[11px] font-semibold">Flip</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowMusicDrawer(true)}
              className="flex flex-col items-center gap-1 text-white active:scale-90 transition-transform cursor-pointer"
            >
              <div className="w-10 h-10 rounded-full bg-black/50 backdrop-blur-md flex items-center justify-center">
                <Music className="w-5 h-5 text-blue-400" />
              </div>
              <span className="text-[11px] font-semibold">Sound</span>
            </button>
          </div>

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

          {cameraPermissionState === 'checking' && (
            <div className="absolute inset-0 z-30 bg-neutral-950/90 flex items-center justify-center">
              <CreatorXLoader variant="inline" theme="dark" label="Opening camera..." timeoutMs={8000} onRetry={() => startCameraStream({ facing: facingMode })} />
            </div>
          )}

          {(cameraPermissionState === 'denied' ||
            cameraPermissionState === 'unavailable' ||
            cameraPermissionState === 'iframe_blocked' ||
            cameraPermissionState === 'insecure_context') && (
            <div className="absolute inset-0 z-30 bg-neutral-950/95 p-6 flex flex-col items-center justify-center text-center space-y-5 overflow-y-auto">
              <CameraIcon className="w-8 h-8 stroke-[1.75] text-white shrink-0" />

              <div className="space-y-2 max-w-sm">
                <h3 className="text-lg font-semibold text-white">
                  {cameraError?.title || 'Camera Permission Needed'}
                </h3>
                <p className="text-xs text-neutral-300 leading-relaxed">{cameraError?.message}</p>

                {cameraPermissionState === 'denied' && (
                  <div className="mt-2 p-3 rounded-xl bg-neutral-900 border border-neutral-800 text-left text-[11px] text-neutral-300 space-y-1">
                    <p className="font-semibold text-white">Android Chrome & Browser Steps:</p>
                    <p>1. Tap the lock / settings icon beside the website URL.</p>
                    <p>2. Tap Permissions and set Camera to Allow.</p>
                    <p>3. On Android, ensure Settings → Apps → Chrome → Permissions → Camera is Allowed.</p>
                    <p>4. Tap Retry Camera below.</p>
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-2.5 w-full max-w-xs">
                {cameraPermissionState !== 'insecure_context' && (
                  <button
                    type="button"
                    onClick={() => startCameraStream({ facing: facingMode })}
                    className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-xl flex items-center justify-center gap-2 cursor-pointer"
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
                      className="w-full py-3 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-white font-semibold text-xs rounded-xl flex items-center justify-center gap-2"
                    >
                      <ExternalLink className="w-4 h-4" />
                      <span>Open Full Browser Tab</span>
                    </a>
                  )}

                <button
                  type="button"
                  onClick={() => {
                    stopCameraStream();
                    setStage('gallery');
                  }}
                  className="w-full py-3 bg-white hover:bg-neutral-100 text-black font-semibold text-xs rounded-xl flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ImageIcon className="w-4 h-4" />
                  <span>Back to Media Gallery</span>
                </button>
              </div>
            </div>
          )}

          <div className="relative z-20 pb-safe pb-6 pt-4 flex flex-col items-center gap-4 bg-gradient-to-t from-black/85 via-black/40 to-transparent">
            <div className="flex items-center gap-6 text-xs font-semibold">
              {(['15s', '60s', 'photo'] as const).map((mode) => {
                const isActive = cameraMode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    disabled={isRecording}
                    onClick={() => setCameraMode(mode)}
                    className={`py-1 cursor-pointer border-b-2 transition-colors ${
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
                onClick={() => {
                  stopCameraStream();
                  setStage('gallery');
                }}
                className="w-12 h-12 flex flex-col items-center justify-center text-white/90 hover:text-white cursor-pointer"
              >
                <div className="w-9 h-9 rounded-xl bg-neutral-900/80 border border-white/20 flex items-center justify-center">
                  <ImageIcon className="w-4 h-4 text-white" />
                </div>
                <span className="text-[11px] font-medium pt-0.5">Gallery</span>
              </button>

              <button
                type="button"
                disabled={cameraPermissionState !== 'granted'}
                onClick={handleShutterTap}
                className={`w-20 h-20 rounded-full border-4 flex items-center justify-center transition-all cursor-pointer disabled:opacity-40 ${
                  cameraMode === 'photo'
                    ? 'border-white bg-white/20 active:scale-95'
                    : isRecording
                    ? 'border-red-600 bg-red-600/20 scale-105'
                    : 'border-white bg-white/10 hover:scale-105 active:scale-95'
                }`}
                aria-label={
                  cameraMode === 'photo' ? 'Take photo' : isRecording ? 'Stop recording' : 'Start recording'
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

              <div className="w-12 h-12" aria-hidden="true" />
            </div>
          </div>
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

          {/* Top Bar */}
          <div className="relative z-20 px-4 pt-safe pt-3 flex items-center justify-between bg-gradient-to-b from-black/75 via-black/35 to-transparent pb-4">
            <button
              type="button"
              onClick={handleCloseCreate}
              className="w-10 h-10 rounded-full bg-black/50 backdrop-blur-md flex items-center justify-center text-white hover:bg-black/70 cursor-pointer"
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
                  onClick={handleFlipCamera}
                  className="w-10 h-10 rounded-full bg-black/50 backdrop-blur-md flex items-center justify-center text-white hover:bg-black/70 cursor-pointer"
                  aria-label="Flip camera"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
              {supportsTorch && (
                <button
                  type="button"
                  onClick={handleToggleFlash}
                  className={`w-10 h-10 rounded-full backdrop-blur-md flex items-center justify-center cursor-pointer ${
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
                className={`w-10 h-10 rounded-full backdrop-blur-md flex items-center justify-center cursor-pointer ${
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

                {cameraPermissionState === 'denied' && (
                  <div className="mt-2 p-3 rounded-xl bg-neutral-900 border border-neutral-800 text-left text-[11px] text-neutral-300 space-y-1">
                    <p className="font-semibold text-white">Android Chrome & Browser Steps:</p>
                    <p>1. Tap the lock / settings icon beside the website URL.</p>
                    <p>2. Tap Permissions and set Camera to Allow.</p>
                    <p>3. On Android, ensure Settings → Apps → Chrome → Permissions → Camera is Allowed.</p>
                    <p>4. Tap Retry Camera below.</p>
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-2.5 w-full max-w-xs">
                {cameraPermissionState !== 'insecure_context' && (
                  <button
                    type="button"
                    onClick={() => startCameraStream({ facing: facingMode })}
                    className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-xl flex items-center justify-center gap-2 cursor-pointer"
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
                      className="w-full py-3 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-white font-semibold text-xs rounded-xl flex items-center justify-center gap-2"
                    >
                      <ExternalLink className="w-4 h-4" />
                      <span>Open Full Browser Tab</span>
                    </a>
                  )}

                <button
                  type="button"
                  onClick={handleCloseCreate}
                  className="w-full py-3 bg-white hover:bg-neutral-100 text-black font-semibold text-xs rounded-xl flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>Back to Home</span>
                </button>
              </div>
            </div>
          )}

          {/* Bottom Setup or Active LIVE Broadcast Controls */}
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

                    {/* Audience setting synced with Creator X AccountSettings LIVE preferences */}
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
            setStage(selectionOrigin === 'draft' ? 'gallery' : 'selected_media')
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
              className="min-h-[40px] flex items-center gap-1 text-xs font-semibold text-black hover:text-neutral-900 cursor-pointer disabled:opacity-50"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Edit</span>
            </button>

            <span className="text-sm font-semibold text-black tracking-tight">Publish Post</span>

            <button
              type="button"
              onClick={() => setShowDiscardConfirm(true)}
              disabled={isPublishing}
              className="min-h-[40px] text-xs font-semibold text-red-600 hover:text-red-700 cursor-pointer disabled:opacity-50"
            >
              Discard
            </button>
          </header>

          <div className="flex-1 max-w-lg w-full mx-auto px-5 py-4 space-y-5">
            {/* Final Preview + Cover Picker Trigger + Caption */}
            <div className="flex gap-3.5 pb-4 border-b border-neutral-100">
              <div className="flex flex-col items-center gap-1.5 shrink-0">
                <div className="relative w-28 h-44 rounded-xl overflow-hidden bg-black shadow-sm">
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
                    className="absolute inset-x-0 bottom-0 py-1.5 bg-black/75 text-white text-[11px] font-semibold text-center cursor-pointer hover:bg-black"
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
                  <span className="text-[11px] text-neutral-900 tabular-nums">{caption.length} / 500</span>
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
                    className={`px-2.5 py-1 text-xs rounded-lg cursor-pointer transition-colors ${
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
                  className="px-3 py-1 bg-neutral-100 hover:bg-neutral-200 text-black text-xs font-semibold rounded-lg cursor-pointer"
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
                        className="text-neutral-900 hover:text-black cursor-pointer"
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
                  <p className="text-[11px] text-neutral-900 truncate">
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
                className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer shrink-0 ml-2"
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
                className="max-w-[220px] text-xs py-1.5 px-2.5 bg-neutral-100 rounded-lg outline-none text-black font-semibold cursor-pointer"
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
                    className={`py-2 text-xs rounded-lg font-semibold capitalize cursor-pointer transition-colors ${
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

            {/* Privacy & Comments */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between py-1">
                <div className="flex items-center gap-2">
                  <Globe className="w-4 h-4 text-neutral-900" />
                  <span className="text-xs font-semibold text-black">Who can view this post</span>
                </div>
                <select
                  value={visibility}
                  onChange={(e) =>
                    setVisibility(e.target.value as 'public' | 'followers' | 'private')
                  }
                  className="text-xs bg-neutral-100 rounded-lg px-2.5 py-1.5 outline-none text-black font-semibold cursor-pointer"
                >
                  <option value="public">Everyone</option>
                  <option value="followers">Followers</option>
                  <option value="private">Only me (Private)</option>
                </select>
              </div>

              <div className="flex items-center justify-between py-1">
                <span className="text-xs font-semibold text-black">Allow comments</span>
                <input
                  type="checkbox"
                  checked={allowComments}
                  onChange={(e) => setAllowComments(e.target.checked)}
                  className="w-4 h-4 rounded cursor-pointer accent-blue-600"
                />
              </div>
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
              className="flex-1 min-h-[44px] py-3 bg-neutral-100 hover:bg-neutral-200 text-black font-semibold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <BookmarkCheck className="w-4 h-4" />
              <span>Save Draft</span>
            </button>

            <button
              type="button"
              onClick={handlePublishPost}
              disabled={isPublishing}
              className="flex-[1.5] min-h-[44px] py-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-xl shadow-md cursor-pointer disabled:opacity-50"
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
              <div className="w-full max-w-md bg-white text-black rounded-t-2xl sm:rounded-2xl p-5 space-y-4 shadow-2xl">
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
                    className="flex-1 min-h-[42px] py-2.5 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-black text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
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
                    className="flex-1 min-h-[42px] py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    Use Cover
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Upload / Publish Creator X Loader */}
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

          {/* Discard Post Confirmation */}
          {showDiscardConfirm && (
            <div className="fixed inset-0 z-70 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
              <div className="w-full max-w-xs bg-white rounded-2xl p-5 space-y-4 text-center shadow-2xl">
                <Trash2 className="w-7 h-7 text-red-600 mx-auto" />
                <div className="space-y-1">
                  <h4 className="text-sm font-semibold text-black">Discard this creation?</h4>
                  <p className="text-xs text-neutral-900">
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
                    className="w-full py-2.5 rounded-xl bg-blue-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    Save as Draft Instead
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowDiscardConfirm(false);
                      handleCloseCreate();
                    }}
                    className="w-full py-2.5 rounded-xl bg-red-50 text-red-600 text-xs font-semibold cursor-pointer"
                  >
                    Discard & Exit
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowDiscardConfirm(false)}
                    className="w-full py-2 text-xs font-semibold text-neutral-900 cursor-pointer"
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
      {/* MUSIC LIBRARY DRAWER (Accessible from Camera/Edit/Publish) */}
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
