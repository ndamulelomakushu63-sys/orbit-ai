import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  X,
  ArrowLeft,
  Music,
  Zap,
  ZapOff,
  Image as ImageIcon,
  Play,
  Camera as CameraIcon,
  SwitchCamera,
  Plus,
  Globe,
  AlertCircle,
  MicOff,
  RefreshCw,
  Trash2,
  BookmarkCheck,
  ExternalLink,
  ChevronRight,
  Check,
  Upload,
  Radio,
  Mic,
  FolderOpen,
  Users,
  Lock,
  Eye,
  Loader2,
  ChevronDown,
  Layers,
  Pause,
  RotateCcw,
  Volume2,
  SlidersHorizontal
} from 'lucide-react';
import { PendingCreateMediaItem, useCreatorX } from '../../services/creatorxState';
import { VideoCategory, CreatorSound, VideoDraft } from '../../types';
import { inferVideoCategory } from '../../utils/publicContent';
import { captureVideoThumbnail, captureVideoThumbnailQueued } from '../../utils/mediaThumbnail';
import {
  DEFAULT_MEDIA_EDIT_STATE,
  MediaEditState,
  captureFrameDataUrl
} from '../../utils/mediaProcessor';
import {
  loadCachedDeviceMediaItems,
  loadNativeAndroidDeviceMedia,
  loadPersistedDirectoryMedia,
  pickDirectoryAlbumMediaFiles,
  requestPersistedDirectoryPermissions,
  supportsDirectoryAlbumPicker
} from '../../utils/deviceMediaCache';
import {
  CameraPermissionStatus,
  GalleryPermissionResult,
  GalleryPermissionStatus,
  detectCameraEnvironment,
  getAdaptiveCameraProfile,
  getAdaptiveRecorderOptions,
  openDeviceMediaSettingsGuidance,
  queryBrowserPermission,
  queryDeviceMediaLibraryPermission,
  requestCameraVideoOnlyStream,
  requestDeviceMediaLibraryPermission,
  requestMicrophoneAudioOnlyStream,
  stopMediaStreamTracks
} from '../../utils/cameraPermissions';
import {
  CameraAudioMixerHandle,
  createCameraAudioMixer
} from '../../utils/cameraAudioMixer';
import { fetchMusicCatalogue, searchEpidemicMusic } from '../../services/musicApi';
import { MediaEditor, MediaExportResult } from '../../components/creatorx/studio/MediaEditor';
import { MusicLibraryDrawer } from '../../components/creatorx/studio/MusicLibraryDrawer';
import { CreatorXLoader } from '../../components/creatorx/CreatorXLoader';

type CreateStage = 'gallery' | 'camera' | 'live' | 'edit' | 'publish';
type CameraCaptureMode = 'photo' | '15s' | '60s';
type GalleryTab = 'all' | 'videos' | 'photos';
type DeviceMediaItem = PendingCreateMediaItem;

interface GalleryGridItem {
  id: string;
  kind: 'device' | 'draft' | 'upload';
  url: string;
  thumbnailUrl?: string;
  type: 'video' | 'image';
  name: string;
  duration?: number;
  albumName?: string;
  timestamp: number;
  mediaItem?: DeviceMediaItem;
  draft?: VideoDraft;
}

function formatDurationBadge(seconds?: number): string {
  const s = Math.max(0, Math.round(seconds || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m < 10 ? '0' : ''}${m}:${rem < 10 ? '0' : ''}${rem}`;
}

function extractItemTimestamp(
  id: string,
  fileLastModified?: number,
  createdAt?: string | number
): number {
  if (typeof fileLastModified === 'number' && fileLastModified > 0) {
    return fileLastModified;
  }
  const match = id.match(/(?:media|cam|cam-img)-(\d{10,15})/);
  if (match && match[1]) {
    const parsed = Number(match[1]);
    if (Number.isFinite(parsed)) return parsed;
  }
  if (typeof createdAt === 'number' && createdAt > 0) return createdAt;
  if (typeof createdAt === 'string' && createdAt) {
    const parsed = Date.parse(createdAt);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

const MAX_GALLERY_SELECTED_ITEMS = 10;

function buildPendingSyncKey(items: Pick<DeviceMediaItem, 'id' | 'duration' | 'thumbnailUrl'>[]): string {
  return items
    .map((i) => `${i.id}:${i.duration || ''}:${i.thumbnailUrl ? 1 : 0}`)
    .join('|');
}

function getFileExtLabel(name?: string): string {
  const ext = (name || '').split('.').pop()?.toUpperCase() || '';
  if (ext && ext.length <= 5 && /^[A-Z0-9]+$/.test(ext)) return ext;
  return '';
}

interface GalleryMediaThumbProps {
  id: string;
  url: string;
  thumbnailUrl?: string;
  type: 'image' | 'video';
  name: string;
  compact?: boolean;
  onVideoThumbnailCaptured?: (id: string, dataUrl: string) => void;
}

const GalleryMediaThumb: React.FC<GalleryMediaThumbProps> = ({
  id,
  url,
  thumbnailUrl,
  type,
  name,
  compact = false,
  onVideoThumbnailCaptured
}) => {
  const [failedSrcs, setFailedSrcs] = useState<string[]>([]);
  const [capturedThumb, setCapturedThumb] = useState<string | undefined>(undefined);
  const [captureExhausted, setCaptureExhausted] = useState(false);

  // Reset fallback tracking when item identity/URL changes
  useEffect(() => {
    setFailedSrcs([]);
    setCapturedThumb(undefined);
    setCaptureExhausted(false);
  }, [id, url, thumbnailUrl]);

  const candidates = useMemo(() => {
    const raw: string[] = [];
    if (thumbnailUrl && !failedSrcs.includes(thumbnailUrl)) raw.push(thumbnailUrl);
    if (capturedThumb && !failedSrcs.includes(capturedThumb) && !raw.includes(capturedThumb)) {
      raw.push(capturedThumb);
    }
    if (type === 'image' && url && !failedSrcs.includes(url) && !raw.includes(url)) {
      raw.push(url);
    }
    return raw;
  }, [thumbnailUrl, capturedThumb, type, url, failedSrcs]);

  const activeSrc = candidates[0];

  // Queued background thumbnail extraction for videos lacking a working image thumbnail
  useEffect(() => {
    if (type !== 'video' || activeSrc || captureExhausted || !url) return;
    let cancelled = false;
    captureVideoThumbnailQueued(url)
      .then((thumb) => {
        if (cancelled) return;
        if (thumb) {
          setCapturedThumb(thumb);
          onVideoThumbnailCaptured?.(id, thumb);
        } else {
          setCaptureExhausted(true);
        }
      })
      .catch(() => {
        if (!cancelled) setCaptureExhausted(true);
      });
    return () => {
      cancelled = true;
    };
  }, [type, activeSrc, captureExhausted, url, id, onVideoThumbnailCaptured]);

  if (activeSrc) {
    return (
      <img
        src={activeSrc}
        alt={name}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => {
          setFailedSrcs((prev) => (prev.includes(activeSrc) ? prev : [...prev, activeSrc]));
        }}
        className="w-full h-full object-cover"
      />
    );
  }

  const extLabel = !compact ? getFileExtLabel(name) : '';
  return (
    <div className="w-full h-full bg-[#1C1E26] flex flex-col items-center justify-center gap-1 text-[#A0A2AA]">
      {type === 'video' ? (
        <Play className={compact ? 'w-3.5 h-3.5 fill-white/70 text-white/70' : 'w-6 h-6 fill-white/70 text-white/70 ml-0.5'} />
      ) : (
        <ImageIcon className={compact ? 'w-3.5 h-3.5 text-[#A0A2AA]' : 'w-6 h-6 text-[#A0A2AA]'} />
      )}
      {!compact && extLabel && (
        <span className="text-[10px] font-semibold tracking-wider text-[#A0A2AA]/80">
          {extLabel}
        </span>
      )}
    </div>
  );
};

export const CreateVideoScreen: React.FC = () => {
  const {
    publishVideo,
    setCurrentTab,
    closeCreateFlow,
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
    privacySettings,
    updatePrivacySettings,
    deviceMediaLibrary,
    setDeviceMediaLibrary,
    pendingCreateMedia,
    setPendingCreateMedia,
    createPickerError,
    setCreatePickerError,
    openCreatePicker,
    addMediaFilesToCreate,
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
      : 'gallery'
  );
  const stageRef = useRef<CreateStage>(stage);
  stageRef.current = stage;

  const [selectionOrigin, setSelectionOrigin] = useState<'gallery' | 'camera' | 'draft'>(
    editingDraft ? 'draft' : createInitialStage === 'camera' ? 'camera' : 'gallery'
  );

  // Gallery Tab, Album Dropdown, Multi-Select & AutoCut States
  const [galleryTab, setGalleryTab] = useState<GalleryTab>('all');
  const [selectedAlbumId, setSelectedAlbumId] = useState<string>('Recents');
  const [showAlbumDropdown, setShowAlbumDropdown] = useState(false);
  const [isSelectMode, setIsSelectMode] = useState<boolean>(initialHasPending);
  const [isLoadingAlbumFolder, setIsLoadingAlbumFolder] = useState(false);
  const [isAutoLoadingGallery, setIsAutoLoadingGallery] = useState(false);
  const [pendingFolderAlbums, setPendingFolderAlbums] = useState<string[]>([]);
  const [isRunningAutoCut, setIsRunningAutoCut] = useState(false);
  const [autoCutNotice, setAutoCutNotice] = useState<string | null>(null);
  const [galleryPermissionState, setGalleryPermissionState] =
    useState<GalleryPermissionStatus>('prompt');
  const [galleryPermissionInfo, setGalleryPermissionInfo] = useState<{
    title: string;
    message: string;
    canOpenNativeSettings?: boolean;
  } | null>(null);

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
  const cameraRequestGenRef = useRef(0);
  const cameraAudioMixerRef = useRef<CameraAudioMixerHandle | null>(null);
  const cameraPreviewAudioRef = useRef<HTMLAudioElement | null>(null);
  const cameraBakedMusicRef = useRef(false);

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
  const [cameraMusicNotice, setCameraMusicNotice] = useState<string | null>(null);
  const [cameraMusicVolume, setCameraMusicVolume] = useState(75);
  const [cameraMicVolume, setCameraMicVolume] = useState(100);
  const [isCameraPreviewingMusic, setIsCameraPreviewingMusic] = useState(false);
  const [showCameraVolumeMixer, setShowCameraVolumeMixer] = useState(false);
  const [cameraBakedMusic, setCameraBakedMusic] = useState(false);
  const [supportsFlip, setSupportsFlip] = useState(false);
  const [supportsTorch, setSupportsTorch] = useState(false);
  const [isFlashOn, setIsFlashOn] = useState(false);
  const [capturedReviewItem, setCapturedReviewItem] = useState<DeviceMediaItem | null>(null);

  // LIVE Broadcast States
  const [liveTitle, setLiveTitle] = useState('');
  const [isLiveBroadcasting, setIsLiveBroadcasting] = useState(false);
  const [isLiveMicMuted, setIsLiveMicMuted] = useState(false);
  const [liveElapsedSeconds, setLiveElapsedSeconds] = useState(0);
  const [liveSetupNotice, setLiveSetupNotice] = useState<string | null>(null);

  const coverFileInputRef = useRef<HTMLInputElement>(null);
  const lastSyncedPendingKeyRef = useRef<string>(
    initialHasPending ? buildPendingSyncKey(pendingCreateMedia) : ''
  );

  // Active Studio Media State
  const [previewItems, setPreviewItems] = useState<DeviceMediaItem[]>(() =>
    initialHasPending ? pendingCreateMedia : []
  );
  const [rawMediaUrl, setRawMediaUrl] = useState<string | null>(
    editingDraft?.videoUrl || initialFirst?.url || null
  );
  const [multiImageUrls, setMultiImageUrls] = useState<string[] | undefined>(
    initialHasPending && pendingCreateMedia.length > 1 && initialAllImages
      ? pendingCreateMedia.map((i) => i.url)
      : undefined
  );
  const [activeSelectedClipIdx, setActiveSelectedClipIdx] = useState(0);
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

  // Exported Media Result for Publish Screen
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

  // Cover Selection & Publish Fullscreen Preview States
  const [customCoverUrl, setCustomCoverUrl] = useState<string | undefined>(
    editingDraft?.thumbnailUrl
  );
  const [showCoverPicker, setShowCoverPicker] = useState(false);
  const [coverScrubSec, setCoverScrubSec] = useState(0.5);
  const [coverCandidatePreview, setCoverCandidatePreview] = useState<string | undefined>(undefined);
  const [isCapturingCover, setIsCapturingCover] = useState(false);
  const [showPublishPreviewModal, setShowPublishPreviewModal] = useState(false);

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
  const [category, setCategory] = useState<VideoCategory>(editingDraft?.category || 'general');
  const [hasManualCategory, setHasManualCategory] = useState<boolean>(Boolean(editingDraft?.category));
  const [selectedCompetitionId, setSelectedCompetitionId] = useState<string | null>(
    editingDraft?.competitionId || targetCompetitionForCreate || null
  );
  const [visibility, setVisibility] = useState<'public' | 'followers' | 'private'>('public');
  const [allowComments, setAllowComments] = useState(editingDraft?.allowComments !== false);

  // Publish Progress & Dialog States
  const [isPublishing, setIsPublishing] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);

  const publishMusicAudioRef = useRef<HTMLAudioElement>(null);
  const publishInFlightRef = useRef(false);
  const pendingPublishAttemptRef = useRef<{
    mediaKey: string;
    videoId: string;
    uploadedVideoUrl?: string;
    uploadedThumbnailUrl?: string;
  } | null>(null);

  // Real user uploads (from videos & privateVideos belonging to signed-in user)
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
    return combined
      .map((v) => {
        const ts = extractItemTimestamp(`upload-${v.id}`, undefined, v.createdAt);
        return {
          id: `upload-${v.id}`,
          kind: 'upload' as const,
          url: v.videoUrl,
          thumbnailUrl: v.thumbnailUrl || (v.mediaType === 'image' ? v.videoUrl : undefined),
          type: (v.mediaType === 'image' ? 'image' : 'video') as 'image' | 'video',
          name: v.caption || 'Creator X upload',
          duration: v.durationSeconds,
          albumName: 'Recents',
          timestamp: ts,
          mediaItem: {
            id: `upload-${v.id}`,
            file: new File([], `upload-${v.id}.${v.mediaType === 'image' ? 'jpg' : 'mp4'}`, {
              type: v.mediaType === 'image' ? 'image/jpeg' : 'video/mp4',
              lastModified: ts || Date.now()
            }),
            url: v.videoUrl,
            type: (v.mediaType === 'image' ? 'image' : 'video') as 'image' | 'video',
            name: v.caption || 'Creator X upload',
            duration: v.durationSeconds,
            thumbnailUrl: v.thumbnailUrl
          }
        };
      })
      .sort((a, b) => b.timestamp - a.timestamp);
  }, [videos, privateVideos, currentUser]);

  // Distinct folder album names from imported device folders
  const customAlbumNames = useMemo(() => {
    const set = new Set<string>();
    deviceMediaLibrary.forEach((m) => {
      if (m.albumName && m.albumName !== 'Recent Media') {
        set.add(m.albumName);
      }
    });
    return Array.from(set);
  }, [deviceMediaLibrary]);

  // Unified real gallery items sorted chronologically newest-first — ZERO mock items
  const allDeviceAndUploadItems = useMemo<GalleryGridItem[]>(() => {
    const deviceEntries: GalleryGridItem[] = deviceMediaLibrary.map((m) => ({
      id: m.id,
      kind: 'device',
      url: m.url,
      thumbnailUrl: m.thumbnailUrl || (m.type === 'image' ? m.url : undefined),
      type: m.type,
      name: m.name,
      duration: m.duration,
      albumName: m.albumName || 'Recent Media',
      timestamp: extractItemTimestamp(m.id, m.file?.lastModified),
      mediaItem: m
    }));
    return [...deviceEntries, ...myUploadItems].sort((a, b) => b.timestamp - a.timestamp);
  }, [deviceMediaLibrary, myUploadItems]);

  const draftGalleryItems = useMemo<GalleryGridItem[]>(
    () =>
      drafts
        .map((d) => ({
          id: `draft-${d.id}`,
          kind: 'draft' as const,
          url: d.videoUrl,
          thumbnailUrl: d.thumbnailUrl || (d.mediaType === 'image' ? d.videoUrl : undefined),
          type: (d.mediaType === 'image' ? 'image' : 'video') as 'image' | 'video',
          name: d.caption || 'Saved Draft',
          duration: d.durationSeconds,
          albumName: 'Drafts',
          timestamp: extractItemTimestamp(`draft-${d.id}`, undefined, d.savedAt),
          draft: d
        }))
        .sort((a, b) => b.timestamp - a.timestamp),
    [drafts]
  );

  // Real album collections shown in the Recents dropdown
  const realAlbumsList = useMemo<
    {
      id: string;
      title: string;
      count: number;
      coverUrl?: string;
      coverType?: 'image' | 'video';
      items: GalleryGridItem[];
    }[]
  >(() => {
    const list: {
      id: string;
      title: string;
      count: number;
      coverUrl?: string;
      coverType?: 'image' | 'video';
      items: GalleryGridItem[];
    }[] = [
      {
        id: 'Recents',
        title: 'Recents',
        count: allDeviceAndUploadItems.length,
        coverUrl: allDeviceAndUploadItems[0]?.thumbnailUrl || allDeviceAndUploadItems[0]?.url,
        coverType: allDeviceAndUploadItems[0]?.type,
        items: allDeviceAndUploadItems
      }
    ];

    for (const folderName of customAlbumNames) {
      const folderItems = allDeviceAndUploadItems.filter((i) => i.albumName === folderName);
      if (folderItems.length > 0) {
        list.push({
          id: folderName,
          title: folderName,
          count: folderItems.length,
          coverUrl: folderItems[0]?.thumbnailUrl || folderItems[0]?.url,
          coverType: folderItems[0]?.type,
          items: folderItems
        });
      }
    }

    list.push({
      id: 'Drafts',
      title: 'Drafts',
      count: draftGalleryItems.length,
      coverUrl: draftGalleryItems[0]?.thumbnailUrl || draftGalleryItems[0]?.url,
      coverType: draftGalleryItems[0]?.type,
      items: draftGalleryItems
    });

    if (myUploadItems.length > 0) {
      list.push({
        id: 'My Uploads',
        title: 'My Uploads',
        count: myUploadItems.length,
        coverUrl: myUploadItems[0]?.thumbnailUrl || myUploadItems[0]?.url,
        coverType: myUploadItems[0]?.type,
        items: myUploadItems
      });
    }

    return list;
  }, [allDeviceAndUploadItems, customAlbumNames, draftGalleryItems, myUploadItems]);

  const filteredGalleryItems = useMemo<GalleryGridItem[]>(() => {
    const albumEntry = realAlbumsList.find((a) => a.id === selectedAlbumId);
    const baseItems = albumEntry ? albumEntry.items : allDeviceAndUploadItems;
    if (galleryTab === 'videos') {
      return baseItems.filter((item) => item.type === 'video');
    }
    if (galleryTab === 'photos') {
      return baseItems.filter((item) => item.type === 'image');
    }
    return baseItems;
  }, [realAlbumsList, selectedAlbumId, allDeviceAndUploadItems, galleryTab]);

  const stopCameraMusicPreview = () => {
    const previewEl = cameraPreviewAudioRef.current;
    if (previewEl) {
      try {
        previewEl.pause();
        previewEl.currentTime = 0;
      } catch {}
    }
    setIsCameraPreviewingMusic(false);
  };

  const stopCameraAudioMixer = () => {
    if (cameraAudioMixerRef.current) {
      try {
        cameraAudioMixerRef.current.stop();
      } catch {}
      cameraAudioMixerRef.current = null;
    }
  };

  const stopCameraStream = () => {
    // Invalidate any in-flight getUserMedia request so late streams are immediately stopped.
    cameraRequestGenRef.current += 1;
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (liveTimerRef.current) {
      clearInterval(liveTimerRef.current);
      liveTimerRef.current = null;
    }
    setIsLiveBroadcasting(false);
    stopCameraMusicPreview();
    stopCameraAudioMixer();
    if (mediaRecorderRef.current) {
      mediaRecorderRef.current.onstop = null;
      if (mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {}
      }
      mediaRecorderRef.current = null;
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

  const inspectCapabilities = (stream: MediaStream, reqId: number) => {
    try {
      const videoTrack = stream.getVideoTracks()[0];
      const caps =
        videoTrack && typeof videoTrack.getCapabilities === 'function'
          ? (videoTrack.getCapabilities() as any)
          : null;

      setSupportsTorch(Boolean(caps?.torch));
      const facingModesCap = Array.isArray(caps?.facingMode) ? caps.facingMode : [];
      if (facingModesCap.length > 1) {
        setSupportsFlip(true);
      }

      // Run enumerateDevices asynchronously so it never blocks camera preview display.
      if (navigator.mediaDevices?.enumerateDevices) {
        navigator.mediaDevices
          .enumerateDevices()
          .then((devices) => {
            if (reqId !== cameraRequestGenRef.current) return;
            const cameras = devices.filter((d) => d.kind === 'videoinput');
            videoDevicesRef.current = cameras;
            setSupportsFlip(cameras.length > 1 || facingModesCap.length > 1);
          })
          .catch(() => {});
      }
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

    const reqId = ++cameraRequestGenRef.current;

    const result = await requestCameraVideoOnlyStream({
      facingMode: targetFacing,
      preferExactFacing: options?.preferExactFacing,
      preferredDeviceId: options?.preferredDeviceId
    });

    // If user left the camera or initiated another request while awaiting permission/hardware,
    // immediately release this late-resolving stream to prevent leaks and camera-LED staying on.
    if (reqId !== cameraRequestGenRef.current) {
      stopMediaStreamTracks(result.stream);
      return;
    }

    if (result.stream) {
      mediaStreamRef.current = result.stream;
      activeDeviceIdRef.current = result.activeDeviceId;
      setActiveCameraStream(result.stream);
      if (result.activeFacingMode) {
        setFacingMode(result.activeFacingMode);
      }
      setCameraPermissionState('granted');
      setCameraError(null);
      inspectCapabilities(result.stream, reqId);
    } else {
      setCameraPermissionState(result.status);
      setCameraError({
        title: result.errorTitle || 'Camera Unavailable',
        message:
          result.errorMessage ||
          'Unable to access camera. You can still select photos or videos from your device.'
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

  // Sync device-picked files & background thumbnail enrichment cleanly without losing selection
  useEffect(() => {
    if (editingDraft || createInitialStage === 'live') return;
    const key = buildPendingSyncKey(pendingCreateMedia);
    if (key === lastSyncedPendingKeyRef.current) return;

    const prevCount = lastSyncedPendingKeyRef.current
      ? lastSyncedPendingKeyRef.current.split('|').filter(Boolean).length
      : 0;
    lastSyncedPendingKeyRef.current = key;
    setPreviewItems(pendingCreateMedia);

    if (pendingCreateMedia.length === 0) {
      return;
    }

    if (stageRef.current === 'gallery' && pendingCreateMedia.length > prevCount) {
      setIsSelectMode(true);
    }

    if (stageRef.current === 'edit') {
      const allPhotos = pendingCreateMedia.every((i) => i.type === 'image');
      if (pendingCreateMedia.length > 1 && allPhotos) {
        const urls = pendingCreateMedia.map((i) => i.url);
        setRawMediaUrl(urls[0]);
        setMediaType('image');
        setMultiImageUrls(urls);
        setMediaDurationHint(urls.length * 3);
        setActiveSelectedClipIdx(Math.max(0, pendingCreateMedia.length - 1));
      } else {
        const targetIdx =
          pendingCreateMedia.length > prevCount && prevCount > 0
            ? pendingCreateMedia.length - 1
            : 0;
        const targetItem = pendingCreateMedia[Math.min(targetIdx, pendingCreateMedia.length - 1)];
        setMultiImageUrls(undefined);
        setRawMediaUrl(targetItem.url);
        setMediaType(targetItem.type);
        setOriginalImageBackupUrl(targetItem.type === 'image' ? targetItem.url : null);
        setMediaDurationHint(targetItem.duration || (targetItem.type === 'image' ? 5 : 15));
        setActiveSelectedClipIdx(targetIdx);
      }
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

  // Automatically load cached media, persisted device folders, and native Android MediaStore library when Gallery opens
  useEffect(() => {
    if (stage !== 'gallery') return;
    let active = true;

    const mergeLibraryItems = (incoming: PendingCreateMediaItem[]) => {
      if (!active || incoming.length === 0) return;
      setDeviceMediaLibrary((prev) => {
        const existingKeys = new Set(
          prev.map((m) => `${m.id}|${m.name}:${m.file?.size || 0}:${m.file?.lastModified || 0}`)
        );
        const fresh = incoming.filter((m) => {
          const key = `${m.id}|${m.name}:${m.file?.size || 0}:${m.file?.lastModified || 0}`;
          const byId = prev.some((p) => p.id === m.id);
          return !existingKeys.has(key) && !byId;
        });
        if (fresh.length === 0) return prev;
        return [...fresh, ...prev].slice(0, 60);
      });
    };

    const loadGalleryAutomatically = async () => {
      setIsAutoLoadingGallery(true);
      try {
        const scopeUid =
          currentUser?.uid && !currentUser.uid.startsWith('guest_')
            ? currentUser.uid
            : 'guest_local';

        const [cachedItems, dirResult, initialPerm] = await Promise.all([
          loadCachedDeviceMediaItems(scopeUid).catch(() => []),
          loadPersistedDirectoryMedia().catch(() => ({ items: [], pendingPermissionAlbums: [] })),
          queryDeviceMediaLibraryPermission().catch(
            (): GalleryPermissionResult => ({
              status: 'prompt',
              hasNativeLibraryBridge: false
            })
          )
        ]);

        if (!active) return;
        mergeLibraryItems(cachedItems);
        mergeLibraryItems(dirResult.items);
        setPendingFolderAlbums(dirResult.pendingPermissionAlbums);

        if (initialPerm.hasNativeLibraryBridge) {
          let resolvedPerm = initialPerm;
          if (resolvedPerm.status === 'prompt') {
            resolvedPerm = await requestDeviceMediaLibraryPermission();
          }
          if (!active) return;

          setGalleryPermissionState(resolvedPerm.status);
          if (resolvedPerm.status === 'denied') {
            setGalleryPermissionInfo({
              title: resolvedPerm.errorTitle || 'Photos & Videos Permission Needed',
              message:
                resolvedPerm.errorMessage ||
                'Allow Photos and Videos access in Android Settings to display your recent photos and videos.',
              canOpenNativeSettings: resolvedPerm.canOpenNativeSettings
            });
          } else if (resolvedPerm.status === 'granted' || resolvedPerm.status === 'limited') {
            setGalleryPermissionInfo(null);
            const nativeItems = await loadNativeAndroidDeviceMedia(60);
            if (!active) return;
            mergeLibraryItems(nativeItems);
          }
        }
      } finally {
        if (active) {
          setIsAutoLoadingGallery(false);
        }
      }
    };

    loadGalleryAutomatically();
    return () => {
      active = false;
    };
  }, [stage, currentUser?.uid]);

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
            'Camera access requires a secure HTTPS connection. Open Creator X over HTTPS or choose media from your device.'
        });
        return;
      }

      if (!env.hasMediaDevices) {
        setCameraPermissionState('unavailable');
        setCameraError({
          title: 'Camera API Unavailable',
          message:
            'In-app camera capture is unsupported in this browser. Choose media from your gallery instead.'
        });
        return;
      }

      if (env.isPermissionsPolicyBlocked) {
        setCameraPermissionState('iframe_blocked');
        setCameraError({
          title: 'Camera Restricted in Embedded Preview',
          message:
            'The embedded preview frame disables camera access. Open Creator X in a full HTTPS tab or choose from your gallery.'
        });
        return;
      }

      // Attach permission change listener in the background without blocking camera startup.
      queryBrowserPermission('camera')
        .then((perm) => {
          if (!active || !perm.statusObj) return;
          permStatusObj = perm.statusObj;
          permStatusObj.onchange = () => {
            if (!active || (stageRef.current !== 'camera' && stageRef.current !== 'live')) return;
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
        })
        .catch(() => {});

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
      (exportedResult?.mediaType === 'video' && (exportedResult?.editorBakedAudio || cameraBakedMusic)) ||
      (finalPublishMediaTypeRef.current === 'video' && cameraBakedMusic)
    ) {
      audio.pause();
      if (!selectedSound?.audioUrl) {
        audio.removeAttribute('src');
        audio.load();
      }
      return;
    }
    audio.crossOrigin = 'anonymous';
    audio.src = selectedSound.audioUrl;
    audio.volume = Math.max(0, Math.min(1, editState.musicVolume / 100));
    audio.loop = true;
    const seekStart = Math.max(0, editState.musicTrimStart || 0);
    if (seekStart > 0) {
      try {
        audio.currentTime = seekStart;
      } catch {
        // will be handled on loadedmetadata if not yet ready
      }
    }
    const handleLoaded = () => {
      if (seekStart > 0 && Math.abs(audio.currentTime - seekStart) > 0.4) {
        try {
          audio.currentTime = seekStart;
        } catch {}
      }
    };
    audio.addEventListener('loadedmetadata', handleLoaded, { once: true });
    audio.play().catch(() => {});
    return () => {
      audio.removeEventListener('loadedmetadata', handleLoaded);
      audio.pause();
    };
  }, [stage, selectedSound?.audioUrl, exportedResult?.mediaType, exportedResult?.editorBakedAudio, cameraBakedMusic]);

  // Keep camera preview audio volume in sync while user adjusts Music slider
  useEffect(() => {
    if (cameraPreviewAudioRef.current) {
      cameraPreviewAudioRef.current.volume = Math.max(0, Math.min(1, cameraMusicVolume / 100));
    }
    if (cameraAudioMixerRef.current) {
      cameraAudioMixerRef.current.setMusicVolume(cameraMusicVolume);
    }
  }, [cameraMusicVolume]);

  // Keep active recording mixer mic gain in sync while user adjusts Mic slider
  useEffect(() => {
    if (cameraAudioMixerRef.current) {
      cameraAudioMixerRef.current.setMicVolume(cameraMicVolume);
    }
  }, [cameraMicVolume]);

  // Stop camera music preview if the track changes or user leaves camera stage
  useEffect(() => {
    if (stage !== 'camera') {
      stopCameraMusicPreview();
    }
  }, [stage, selectedSound?.audioUrl]);

  const handleToggleCameraMusicPreview = async () => {
    if (!selectedSound?.audioUrl) return;
    const audio = cameraPreviewAudioRef.current;
    if (!audio) return;
    if (isCameraPreviewingMusic) {
      audio.pause();
      setIsCameraPreviewingMusic(false);
      return;
    }
    try {
      if (audio.src !== selectedSound.audioUrl) {
        audio.src = selectedSound.audioUrl;
      }
      audio.volume = Math.max(0, Math.min(1, cameraMusicVolume / 100));
      const seekStart = Math.max(0, editState.musicTrimStart || 0);
      if (audio.currentTime < seekStart) {
        try { audio.currentTime = seekStart; } catch {}
      }
      await audio.play();
      setIsCameraPreviewingMusic(true);
      setCameraMusicNotice(null);
    } catch {
      setIsCameraPreviewingMusic(false);
      setCameraMusicNotice('Could not play this track preview right now.');
    }
  };

  const handleRestartCameraMusicPreview = async () => {
    const audio = cameraPreviewAudioRef.current;
    if (!audio || !selectedSound?.audioUrl) return;
    try {
      if (audio.src !== selectedSound.audioUrl) {
        audio.src = selectedSound.audioUrl;
      }
      audio.currentTime = Math.max(0, editState.musicTrimStart || 0);
      audio.volume = Math.max(0, Math.min(1, cameraMusicVolume / 100));
      await audio.play();
      setIsCameraPreviewingMusic(true);
    } catch {
      setIsCameraPreviewingMusic(false);
    }
  };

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

  const enterEditingStudio = (
    url: string,
    type: 'video' | 'image',
    durationSec: number,
    origin: 'gallery' | 'camera' | 'draft',
    extraImageUrls?: string[]
  ) => {
    setRawMediaUrl(url);
    setMultiImageUrls(extraImageUrls);
    setActiveSelectedClipIdx(0);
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
    setStage('edit');
  };

  const handleStartRecording = async () => {
    if (!mediaStreamRef.current || isRecording) return;
    recordedChunksRef.current = [];
    setMicMutedNotice(null);
    setCameraMusicNotice(null);
    cameraBakedMusicRef.current = false;
    setCameraBakedMusic(false);
    stopCameraMusicPreview();
    stopCameraAudioMixer();

    const maxSeconds = cameraMode === '15s' ? 15 : 60;
    const profile = getAdaptiveCameraProfile();

    const videoTracks: MediaStreamTrack[] = [...mediaStreamRef.current.getVideoTracks()];
    micStreamRef.current = stopMediaStreamTracks(micStreamRef.current);

    const micResult = await requestMicrophoneAudioOnlyStream();
    if (micResult.stream) {
      micStreamRef.current = micResult.stream;
    } else if (micResult.warning) {
      setMicMutedNotice(micResult.warning);
    }

    let audioTracks: MediaStreamTrack[] = micResult.stream
      ? [...micResult.stream.getAudioTracks()]
      : [];

    // If a music track is selected in Camera, mix it live with the microphone into the
    // recorded video stream via Web Audio API (no acoustic mic feedback).
    if (selectedSound?.audioUrl) {
      try {
        const mixer = await createCameraAudioMixer({
          audioUrl: selectedSound.audioUrl,
          micStream: micResult.stream,
          musicVolume: cameraMusicVolume,
          micVolume: cameraMicVolume,
          startOffsetSec: editState.musicTrimStart || 0,
          onError: (msg) => setCameraMusicNotice(msg)
        });
        cameraAudioMixerRef.current = mixer;
        if (mixer.notice) {
          setCameraMusicNotice(mixer.notice);
        }
        const mixedTracks = mixer.outputStream.getAudioTracks();
        if (mixedTracks.length > 0 && (mixer.musicBakedIntoRecording || mixer.micIncluded)) {
          audioTracks = mixedTracks;
        }
        cameraBakedMusicRef.current = mixer.musicBakedIntoRecording;
        setCameraBakedMusic(mixer.musicBakedIntoRecording);
      } catch {
        setCameraMusicNotice('Could not mix the selected track into recording. Recording microphone audio only.');
      }
    }

    try {
      const recordStream = new MediaStream([...videoTracks, ...audioTracks]);
      const hasAudio = recordStream.getAudioTracks().length > 0;
      const recorderOpts = getAdaptiveRecorderOptions(hasAudio, profile);
      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(recordStream, recorderOpts);
      } catch {
        recorder = recorderOpts.mimeType
          ? new MediaRecorder(recordStream, { mimeType: recorderOpts.mimeType })
          : new MediaRecorder(recordStream);
      }

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          recordedChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const mime = recorder.mimeType || 'video/webm';
        const blob = new Blob(recordedChunksRef.current, { type: mime });
        recordedChunksRef.current = [];
        const url = URL.createObjectURL(blob);
        const dur = Math.max(1, recordingSecondsRef.current || 3);
        const capturedId = `cam-${Date.now()}`;
        const capturedItem: DeviceMediaItem = {
          id: capturedId,
          file: new File([blob], `camera_${Date.now()}.webm`, { type: mime }),
          url,
          type: 'video',
          name: 'Camera recording',
          duration: dur,
          albumName: 'Recent Media'
        };
        stopCameraAudioMixer();
        micStreamRef.current = stopMediaStreamTracks(micStreamRef.current);
        stopCameraStream();
        // Show review immediately on low-end devices; generate thumbnail in background.
        setCapturedReviewItem(capturedItem);
        captureVideoThumbnail(url)
          .then((thumb) => {
            if (!thumb) return;
            setCapturedReviewItem((prev) =>
              prev && prev.id === capturedId ? { ...prev, thumbnailUrl: thumb } : prev
            );
          })
          .catch(() => {});
      };

      recorder.start(profile.recorderTimesliceMs);
      if (cameraAudioMixerRef.current) {
        void cameraAudioMixerRef.current.start();
      }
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
      stopCameraAudioMixer();
      micStreamRef.current = stopMediaStreamTracks(micStreamRef.current);
      setCameraError({
        title: 'Recording Unsupported',
        message: 'Video recording could not start on this browser. Try Photo capture or choose from your gallery.'
      });
    }
  };

  const handleStopRecording = () => {
    stopCameraAudioMixer();
    stopCameraMusicPreview();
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
            name: 'Camera photo',
            thumbnailUrl: url,
            albumName: 'Recent Media'
          };
          stopCameraStream();
          setCapturedReviewItem(capturedItem);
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

  const handleRetakeCapturedMedia = async () => {
    if (capturedReviewItem?.url.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(capturedReviewItem.url);
      } catch {}
    }
    setCapturedReviewItem(null);
    await startCameraStream({ facing: facingMode });
  };

  const handleAcceptCapturedMedia = () => {
    if (!capturedReviewItem) return;
    const item = capturedReviewItem;
    setDeviceMediaLibrary((prev) => [item, ...prev].slice(0, 60));
    lastSyncedPendingKeyRef.current = buildPendingSyncKey([item]);
    setPendingCreateMedia([item]);
    setPreviewItems([item]);
    setCapturedReviewItem(null);
    enterEditingStudio(item.url, item.type, item.duration || 5, 'camera');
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

  const handleTriggerDevicePicker = async (
    acceptMode: 'all' | 'image' | 'video' = 'all',
    append = pendingCreateMedia.length > 0,
    autoSelect = true
  ) => {
    setGalleryPermissionInfo(null);
    setErrorMessage(null);

    const w = typeof window !== 'undefined' ? (window as any) : null;
    const hasNativeBridge = Boolean(
      w?.Capacitor?.Plugins?.Media ||
        w?.Capacitor?.Plugins?.MediaLibrary ||
        w?.Capacitor?.Plugins?.Camera?.requestPermissions ||
        w?.AndroidBridge?.getDeviceMedia ||
        w?.AndroidBridge?.getRecentMedia ||
        w?.AndroidBridge?.getGalleryMedia ||
        w?.AndroidBridge?.requestMediaPermission
    );

    // Fast synchronous path for standard browsers / Android Chrome so input.click() runs
    // inside the exact user-tap call stack frame without losing transient user activation.
    if (!hasNativeBridge && pendingFolderAlbums.length === 0) {
      setGalleryPermissionState('granted');
      openCreatePicker({
        immediatePicker: true,
        acceptMode,
        append,
        autoSelect
      });
      return;
    }

    const perm = await requestDeviceMediaLibraryPermission();
    if (perm.status === 'denied') {
      setGalleryPermissionState('denied');
      setGalleryPermissionInfo({
        title: perm.errorTitle || 'Photos & Videos Permission Needed',
        message:
          perm.errorMessage ||
          'Allow Photos and Videos access in Android Settings -> Apps -> Creator X -> Permissions to choose media.',
        canOpenNativeSettings: perm.canOpenNativeSettings
      });
      return;
    }

    setGalleryPermissionState(perm.status);

    if (perm.hasNativeLibraryBridge && (perm.status === 'granted' || perm.status === 'limited')) {
      const nativeItems = await loadNativeAndroidDeviceMedia(60);
      if (nativeItems.length > 0) {
        setDeviceMediaLibrary((prev) => {
          const existingIds = new Set(prev.map((p) => p.id));
          const fresh = nativeItems.filter((m) => !existingIds.has(m.id));
          return fresh.length > 0 ? [...fresh, ...prev].slice(0, 60) : prev;
        });
        return;
      }
    }

    if (pendingFolderAlbums.length > 0) {
      const folderLoaded = await requestPersistedDirectoryPermissions();
      if (folderLoaded.length > 0) {
        setPendingFolderAlbums([]);
        setDeviceMediaLibrary((prev) => {
          const existingIds = new Set(prev.map((p) => p.id));
          const fresh = folderLoaded.filter((m) => !existingIds.has(m.id));
          return fresh.length > 0 ? [...fresh, ...prev].slice(0, 60) : prev;
        });
        return;
      }
    }

    openCreatePicker({
      immediatePicker: true,
      acceptMode,
      append,
      autoSelect
    });
  };

  const handlePersistCapturedVideoThumbnail = (itemId: string, dataUrl: string) => {
    setDeviceMediaLibrary((prev) =>
      prev.map((m) => (m.id === itemId && !m.thumbnailUrl ? { ...m, thumbnailUrl: dataUrl } : m))
    );
    setPendingCreateMedia((prev) =>
      prev.map((m) => (m.id === itemId && !m.thumbnailUrl ? { ...m, thumbnailUrl: dataUrl } : m))
    );
  };

  const handleToggleGallerySelection = (entry: GalleryGridItem) => {
    if (entry.kind === 'draft' && entry.draft) {
      const d = entry.draft;
      setEditingDraft(d);
      setCaption(d.caption);
      setHashtags(d.hashtags || ['CreatorX']);
      setCategory(d.category || 'general');
      setHasManualCategory(Boolean(d.category));
      stopCameraStream();
      setAutoCutNotice(null);
      enterEditingStudio(
        d.videoUrl,
        d.mediaType || 'video',
        d.durationSeconds || 15,
        'draft'
      );
      return;
    }

    if (!entry.mediaItem) return;
    const item = entry.mediaItem;
    const exists = pendingCreateMedia.some((p) => p.id === item.id);
    if (!exists && pendingCreateMedia.length >= MAX_GALLERY_SELECTED_ITEMS) {
      setErrorMessage(
        `You can select up to ${MAX_GALLERY_SELECTED_ITEMS} photos & videos per post.`
      );
      return;
    }

    setErrorMessage(null);
    const next = exists
      ? pendingCreateMedia.filter((p) => p.id !== item.id)
      : [...pendingCreateMedia, item];

    lastSyncedPendingKeyRef.current = buildPendingSyncKey(next);
    setPendingCreateMedia(next);
    setPreviewItems(next);
    setIsSelectMode(next.length > 0);
  };

  const handleRemovePendingItem = (itemId: string) => {
    const next = pendingCreateMedia.filter((p) => p.id !== itemId);
    lastSyncedPendingKeyRef.current = buildPendingSyncKey(next);
    setPendingCreateMedia(next);
    setPreviewItems(next);
    setErrorMessage(null);
    if (next.length === 0) {
      setIsSelectMode(false);
    }
  };

  const handleToggleSelectMode = () => {
    if (pendingCreateMedia.length > 0) {
      handleRunAutoCut();
      return;
    }
    setIsSelectMode((prev) => !prev);
  };

  const handleOpenSelectedInStudio = () => {
    const items = (pendingCreateMedia.length > 0 ? pendingCreateMedia : previewItems).filter(
      (i) => Boolean(i?.url)
    );
    if (items.length === 0) {
      setErrorMessage('Please select a valid photo or video before continuing.');
      return;
    }

    setErrorMessage(null);
    setAutoCutNotice(null);
    stopCameraStream();
    lastSyncedPendingKeyRef.current = buildPendingSyncKey(items);
    setPreviewItems(items);
    const allPhotos = items.every((i) => i.type === 'image');
    if (items.length > 1 && allPhotos) {
      enterEditingStudio(
        items[0].url,
        'image',
        items.length * 3,
        'gallery',
        items.map((i) => i.url)
      );
    } else {
      enterEditingStudio(
        items[0].url,
        items[0].type,
        items[0].duration || (items[0].type === 'image' ? 5 : 15),
        'gallery',
        undefined
      );
    }
  };

  const handleRunAutoCut = async () => {
    const items = (pendingCreateMedia.length > 0 ? pendingCreateMedia : previewItems).filter(
      (i) => Boolean(i?.url)
    );
    if (items.length === 0 || isRunningAutoCut) return;

    setIsRunningAutoCut(true);
    setErrorMessage(null);
    stopCameraStream();

    let autoTrack: CreatorSound | null = selectedSound;
    if (!autoTrack) {
      try {
        const res = await fetchMusicCatalogue({ tab: 'recommended' });
        if (res.tracks.length > 0) {
          autoTrack = res.tracks[0];
        } else {
          const allRes = await fetchMusicCatalogue({});
          if (allRes.tracks.length > 0) {
            autoTrack = allRes.tracks[0];
          }
        }
      } catch {
        // Proceed to Epidemic Sound fallback if configured
      }
      if (!autoTrack) {
        try {
          const epRes = await searchEpidemicMusic({ sort: 'popularity', limit: 1 });
          if (epRes.tracks.length > 0) {
            autoTrack = epRes.tracks[0];
          }
        } catch {
          // Proceed without soundtrack when neither catalogue nor Epidemic Sound is available
        }
      }
    }

    if (autoTrack) {
      setSelectedSound(autoTrack);
      setSelectedSoundForCreate(autoTrack);
    }

    lastSyncedPendingKeyRef.current = buildPendingSyncKey(items);
    setPreviewItems(items);

    const allPhotos = items.every((i) => i.type === 'image');
    const primary = items[0];
    const primaryType: 'video' | 'image' = allPhotos && items.length > 1 ? 'image' : primary.type;
    const rawDuration =
      allPhotos && items.length > 1
        ? items.length * 3
        : primary.duration || (primary.type === 'image' ? 5 : 15);
    const smartTrimEnd =
      primaryType === 'video' ? Number(Math.min(rawDuration, 15).toFixed(1)) : 0;

    setRawMediaUrl(primary.url);
    setMultiImageUrls(items.length > 1 && allPhotos ? items.map((i) => i.url) : undefined);
    setActiveSelectedClipIdx(0);
    setOriginalImageBackupUrl(primaryType === 'image' ? primary.url : null);
    setHasAcceptedRestyle(false);
    setMediaType(primaryType);
    setMediaDurationHint(rawDuration);
    setExportedResult(null);
    setCustomCoverUrl(undefined);
    setSelectionOrigin('gallery');
    setEditState({
      ...DEFAULT_MEDIA_EDIT_STATE,
      aspectRatio: '9:16',
      filterPreset: 'cinematic',
      filterIntensity: 65,
      contrast: 108,
      saturation: 112,
      trimStart: 0,
      trimEnd: smartTrimEnd,
      originalVolume: autoTrack && primaryType === 'video' ? 65 : 100,
      musicVolume: autoTrack ? 75 : 70
    });
    setAutoCutNotice(
      autoTrack
        ? `AutoCut applied (${autoTrack.title}) · edit freely or tap Next`
        : 'AutoCut applied (9:16 smart framing & grade) · edit freely or tap Next'
    );
    setIsRunningAutoCut(false);
    setStage('edit');
  };

  const handleOpenDeviceFolderAlbum = async () => {
    setErrorMessage(null);
    setShowAlbumDropdown(false);
    setIsLoadingAlbumFolder(true);
    try {
      const result = await pickDirectoryAlbumMediaFiles();
      if (result.cancelled) return;
      if (result.files.length === 0) {
        setErrorMessage(`No supported photos or videos found inside "${result.albumName}".`);
        return;
      }
      await addMediaFilesToCreate(result.files, {
        append: false,
        albumName: result.albumName,
        autoSelect: false
      });
      setSelectedAlbumId(result.albumName);
      setGalleryTab('all');
    } catch (err: any) {
      setErrorMessage(err?.message || 'Could not read folder album on this browser.');
    } finally {
      setIsLoadingAlbumFolder(false);
    }
  };

  const handleSelectStudioClip = (index: number) => {
    if (index < 0 || index >= previewItems.length) return;
    setActiveSelectedClipIdx(index);
    const item = previewItems[index];
    if (multiImageUrls && multiImageUrls.length > 1) {
      setRawMediaUrl(item.url);
    } else {
      setRawMediaUrl(item.url);
      setMediaType(item.type);
      setOriginalImageBackupUrl(item.type === 'image' ? item.url : null);
      setMediaDurationHint(item.duration || (item.type === 'image' ? 5 : 15));
    }
  };

  const handleRemoveStudioClip = (itemId: string) => {
    const next = previewItems.filter((item) => item.id !== itemId);
    lastSyncedPendingKeyRef.current = buildPendingSyncKey(next);
    setPreviewItems(next);
    setPendingCreateMedia(next);

    if (next.length === 0) {
      setRawMediaUrl(null);
      setMultiImageUrls(undefined);
      setStage(selectionOrigin === 'camera' ? 'camera' : 'gallery');
      return;
    }

    const nextIdx = Math.min(activeSelectedClipIdx, next.length - 1);
    setActiveSelectedClipIdx(nextIdx);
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
      // keep previous preview
    } finally {
      setIsCapturingCover(false);
    }
  };

  const openCoverSelectorWithPreview = () => {
    const existingPreview =
      customCoverUrl ||
      exportedResult?.thumbnailDataUrl ||
      (finalPublishMediaType === 'image' ? finalPublishMediaUrl || undefined : undefined);
    setCoverCandidatePreview(existingPreview);
    setShowCoverPicker(true);
    if (!existingPreview && finalPublishMediaType === 'video' && finalPublishMediaUrl) {
      handleScrubCoverFrame(coverScrubSec || 0.5);
    }
  };

  const handleCustomCoverFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const pickedFile = e.target.files?.[0] ?? null;
    e.target.value = '';
    if (coverFileInputRef.current) coverFileInputRef.current.value = '';
    if (!pickedFile) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCoverCandidatePreview(reader.result);
        setCustomCoverUrl(reader.result);
        setShowCoverPicker(false);
      }
    };
    reader.readAsDataURL(pickedFile);
  };

  const handleSaveDraft = async () => {
    if (isPublishing) return;
    const finalMediaUrl = exportedResult?.mediaUrl || rawMediaUrl;
    const finalType = exportedResult?.mediaType || mediaType;
    const finalDuration = exportedResult?.durationSeconds || mediaDurationHint;

    if (!finalMediaUrl) return;

    if (!isAuthenticated) {
      openAuthModal('login');
      setErrorMessage('Sign in or create a Creator X account to save drafts. Your edits stay ready.');
      return;
    }

    setIsPublishing(true);
    setStatusMessage('Saving draft...');
    setErrorMessage(null);

    try {
      const activeComp = competitions.find((c) => c.id === selectedCompetitionId);
      const thumbnailUrl =
        customCoverUrl ||
        exportedResult?.thumbnailDataUrl ||
        (finalType === 'image' ? finalMediaUrl : await captureVideoThumbnail(finalMediaUrl));

      const draftResult = await saveVideoAsDraft({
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
        editorBakedAudio: Boolean(exportedResult?.editorBakedAudio),
        allowComments
      });

      if (!draftResult?.success) {
        setErrorMessage('Could not save draft right now. Please sign in and retry.');
        setIsPublishing(false);
        return;
      }

      if (editingDraft) {
        deleteDraft(editingDraft.id);
        setEditingDraft(null);
      }

      setStatusMessage('Draft saved!');
      setTimeout(() => {
        setIsPublishing(false);
        clearPendingCreateMedia(false);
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
    if (publishInFlightRef.current || isPublishing) return;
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

    publishInFlightRef.current = true;
    setIsPublishing(true);
    setUploadProgress(5);
    setStatusMessage('Preparing post...');
    setErrorMessage(null);

    try {
      const attemptKey = `${activeMediaUrl}|${visibility}|${selectedCompetitionId || ''}`;
      if (!pendingPublishAttemptRef.current || pendingPublishAttemptRef.current.mediaKey !== attemptKey) {
        const prefix = visibility === 'private' ? 'vid_priv' : 'vid_cx';
        pendingPublishAttemptRef.current = {
          mediaKey: attemptKey,
          videoId: `${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`
        };
      }
      const attempt = pendingPublishAttemptRef.current;

      const activeComp = competitions.find((c) => c.id === selectedCompetitionId);
      const resolvedCategory: VideoCategory = hasManualCategory
        ? category
        : inferVideoCategory({
            caption,
            hashtags,
            soundGenre: selectedSound?.genre,
            soundTitle: selectedSound?.title,
            arenaCategory: activeComp?.category || null
          });
      const thumbnailUrl = attempt.uploadedThumbnailUrl
        ? attempt.uploadedThumbnailUrl
        : customCoverUrl ||
          exportedResult?.thumbnailDataUrl ||
          (activeType === 'image' ? activeMediaUrl : await captureVideoThumbnail(activeMediaUrl));

      const payload = {
        videoUrl: activeMediaUrl,
        thumbnailUrl,
        mediaType: activeType,
        caption: caption.trim() || 'Creator X post',
        hashtags,
        category: resolvedCategory,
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
        idempotencyId: attempt.videoId,
        existingVideoUrl: attempt.uploadedVideoUrl,
        existingThumbnailUrl: attempt.uploadedThumbnailUrl,
        onUploadProgress: (pct: number) => setUploadProgress(pct),
        onStatusChange: (msg: string) => setStatusMessage(msg)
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
        if (publishResult?.uploadedVideoUrl) {
          attempt.uploadedVideoUrl = publishResult.uploadedVideoUrl;
        }
        if (publishResult?.uploadedThumbnailUrl) {
          attempt.uploadedThumbnailUrl = publishResult.uploadedThumbnailUrl;
        }
        setErrorMessage(
          publishResult?.message || 'Could not publish right now. Please sign in and retry.'
        );
        setStatusMessage(null);
        setIsPublishing(false);
        publishInFlightRef.current = false;
        return;
      }

      pendingPublishAttemptRef.current = null;
      setUploadProgress(100);
      setStatusMessage(visibility === 'private' ? 'Saved to Private!' : 'Published!');

      if (editingDraft) {
        deleteDraft(editingDraft.id);
        setEditingDraft(null);
      }

      setTimeout(() => {
        setIsPublishing(false);
        publishInFlightRef.current = false;
        clearPendingCreateMedia(false);
        setTargetCompetitionForCreate(null);
        setSelectedSoundForCreate(null);
        setCurrentTab(visibility === 'private' ? 'profile' : 'home');
      }, 450);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Upload failed. Check your connection and retry.');
      setStatusMessage(null);
      setIsPublishing(false);
      publishInFlightRef.current = false;
    }
  };

  const handlePublishToStory = async (result: MediaExportResult) => {
    if (publishInFlightRef.current || isPublishing) return;
    setExportedResult(result);
    if (!customCoverUrl && result.thumbnailDataUrl) {
      setCustomCoverUrl(result.thumbnailDataUrl);
      setCoverCandidatePreview(result.thumbnailDataUrl);
    }

    const activeMediaUrl = result.mediaUrl || rawMediaUrl;
    const activeType = result.mediaType || mediaType;
    const activeDuration = result.durationSeconds || mediaDurationHint;

    if (!activeMediaUrl) {
      setErrorMessage('Please capture or select media before sharing Your Story.');
      return;
    }

    if (!currentUser || currentUser.uid.startsWith('guest_')) {
      openAuthModal('login');
      setErrorMessage(
        'Sign in or create a free Creator X account to share Your Story. Your edits remain ready.'
      );
      return;
    }

    publishInFlightRef.current = true;
    setIsPublishing(true);
    setUploadProgress(5);
    setStatusMessage('Sharing Your Story...');
    setErrorMessage(null);

    try {
      const attemptKey = `story|${activeMediaUrl}`;
      if (!pendingPublishAttemptRef.current || pendingPublishAttemptRef.current.mediaKey !== attemptKey) {
        pendingPublishAttemptRef.current = {
          mediaKey: attemptKey,
          videoId: `vid_cx_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`
        };
      }
      const attempt = pendingPublishAttemptRef.current;

      const thumbnailUrl = attempt.uploadedThumbnailUrl
        ? attempt.uploadedThumbnailUrl
        : customCoverUrl ||
          result.thumbnailDataUrl ||
          (activeType === 'image' ? activeMediaUrl : await captureVideoThumbnail(activeMediaUrl));

      const storyHashtags = Array.from(new Set([...hashtags.filter(Boolean), 'Story']));
      const resolvedCategory: VideoCategory = hasManualCategory
        ? category
        : inferVideoCategory({
            caption,
            hashtags: storyHashtags,
            soundGenre: selectedSound?.genre,
            soundTitle: selectedSound?.title
          });

      const publishResult = await publishVideo({
        videoUrl: activeMediaUrl,
        thumbnailUrl,
        mediaType: activeType,
        caption: caption.trim() || 'My Story',
        hashtags: storyHashtags,
        category: resolvedCategory,
        competitionId: null,
        arenaCategory: null,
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
        editorBakedAudio: Boolean(result.editorBakedAudio),
        visibility: 'public',
        allowComments,
        idempotencyId: attempt.videoId,
        existingVideoUrl: attempt.uploadedVideoUrl,
        existingThumbnailUrl: attempt.uploadedThumbnailUrl,
        onUploadProgress: (pct: number) => setUploadProgress(pct),
        onStatusChange: (msg: string) => setStatusMessage(msg)
      });

      if (!publishResult?.success) {
        if (publishResult?.uploadedVideoUrl) {
          attempt.uploadedVideoUrl = publishResult.uploadedVideoUrl;
        }
        if (publishResult?.uploadedThumbnailUrl) {
          attempt.uploadedThumbnailUrl = publishResult.uploadedThumbnailUrl;
        }
        setErrorMessage(
          publishResult?.message || 'Could not share Your Story right now. Please sign in and retry.'
        );
        setStatusMessage(null);
        setIsPublishing(false);
        publishInFlightRef.current = false;
        return;
      }

      pendingPublishAttemptRef.current = null;
      setUploadProgress(100);
      setStatusMessage('Shared to Your Story!');

      if (editingDraft) {
        deleteDraft(editingDraft.id);
        setEditingDraft(null);
      }

      setTimeout(() => {
        setIsPublishing(false);
        publishInFlightRef.current = false;
        clearPendingCreateMedia(false);
        setTargetCompetitionForCreate(null);
        setSelectedSoundForCreate(null);
        setCurrentTab('home');
      }, 450);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Story upload failed. Check your connection and retry.');
      setStatusMessage(null);
      setIsPublishing(false);
      publishInFlightRef.current = false;
    }
  };

  const handleCloseCreate = () => {
    stopCameraStream();
    clearPendingCreateMedia(false);
    pendingPublishAttemptRef.current = null;
    publishInFlightRef.current = false;
    lastSyncedPendingKeyRef.current = '';
    setPreviewItems([]);
    setTargetCompetitionForCreate(null);
    setSelectedSoundForCreate(null);
    setEditingDraft(null);
    closeCreateFlow();
  };

  const finalPublishMediaUrl = exportedResult?.mediaUrl || rawMediaUrl;
  const finalPublishMediaType = exportedResult?.mediaType || mediaType;
  const finalPublishMediaTypeRef = useRef<'video' | 'image'>(finalPublishMediaType);
  finalPublishMediaTypeRef.current = finalPublishMediaType;
  const finalPublishDuration = exportedResult?.durationSeconds || mediaDurationHint || 15;
  const effectiveCoverThumbnail =
    customCoverUrl ||
    exportedResult?.thumbnailDataUrl ||
    (finalPublishMediaType === 'image' ? finalPublishMediaUrl || undefined : undefined);

  const visiblePickerError = errorMessage || createPickerError;
  const latestDeviceOrUpload = deviceMediaLibrary[0] || myUploadItems[0] || null;
  const latestDraftThumb = drafts[0];

  return (
    <div className="fixed inset-0 z-50 bg-[#090A0D] text-[#FFFFFF] flex flex-col overflow-hidden select-none font-sans">
      <input
        ref={coverFileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleCustomCoverFilePicked}
        className="hidden"
      />

      <audio ref={publishMusicAudioRef} crossOrigin="anonymous" className="hidden" />
      <audio
        ref={cameraPreviewAudioRef}
        preload="metadata"
        onEnded={() => setIsCameraPreviewingMusic(false)}
        className="hidden"
      />

      {/* ================================================================= */}
      {/* 1. MEDIA SELECTION GALLERY (TIKTOK REFERENCE STRUCTURE)           */}
      {/* ================================================================= */}
      {stage === 'gallery' && (
        <div className="fixed inset-0 z-50 bg-[#090A0D] text-[#FFFFFF] flex flex-col overflow-hidden">
          {/* TOP HEADER: X (Close) | Recents ▾ (Album Dropdown) | Select pill */}
          <header className="relative z-40 px-3 pt-safe py-2 bg-[#090A0D] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-1 min-w-0">
              <button
                type="button"
                onClick={handleCloseCreate}
                className="min-w-[42px] min-h-[42px] -ml-1 rounded-full hover:bg-[#17181D] flex items-center justify-center text-[#FFFFFF] cursor-pointer shrink-0"
                aria-label="Close Create"
              >
                <X className="w-6 h-6 stroke-[2]" />
              </button>

              <button
                type="button"
                onClick={() => setShowAlbumDropdown((prev) => !prev)}
                className="min-h-[40px] px-2 rounded-lg hover:bg-[#17181D] flex items-center gap-1 text-[#FFFFFF] cursor-pointer min-w-0"
                aria-expanded={showAlbumDropdown}
                aria-label="Select media album"
              >
                <span className="text-[17px] font-bold tracking-tight truncate max-w-[160px]">
                  {selectedAlbumId}
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-[#FFFFFF] shrink-0 transition-transform duration-150 ${
                    showAlbumDropdown ? 'rotate-180' : ''
                  }`}
                />
              </button>
            </div>

            <button
              type="button"
              onClick={handleToggleSelectMode}
              className={`min-h-[34px] px-3.5 rounded-full text-[13px] font-semibold flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors ${
                pendingCreateMedia.length > 0 || isSelectMode
                  ? 'bg-[#2463EB] text-[#FFFFFF]'
                  : 'bg-[#232429] hover:bg-[#2E3038] text-[#FFFFFF]'
              }`}
              aria-pressed={isSelectMode || pendingCreateMedia.length > 0}
            >
              <span
                className={`w-4 h-4 rounded-full flex items-center justify-center ${
                  pendingCreateMedia.length > 0 || isSelectMode
                    ? 'bg-[#FFFFFF] text-[#2463EB]'
                    : 'bg-[#FFFFFF] text-[#090A0D]'
                }`}
              >
                {pendingCreateMedia.length > 0 ? (
                  <Layers className="w-2.5 h-2.5 stroke-[2.5]" />
                ) : (
                  <Check className="w-2.5 h-2.5 stroke-[3]" />
                )}
              </span>
              <span>{pendingCreateMedia.length > 0 ? 'Use layout' : 'Select'}</span>
            </button>

            {/* Album Dropdown Menu */}
            {showAlbumDropdown && (
              <>
                <div
                  className="fixed inset-0 z-30 bg-black/50"
                  onClick={() => setShowAlbumDropdown(false)}
                />
                <div className="absolute left-3 right-3 top-full mt-1 z-40 max-w-sm rounded-xl bg-[#17181D] border border-white/12 shadow-2xl overflow-hidden divide-y divide-white/10">
                  <div className="max-h-[55vh] overflow-y-auto divide-y divide-white/10">
                    {realAlbumsList.map((album) => {
                      const active = selectedAlbumId === album.id;
                      return (
                        <button
                          key={album.id}
                          type="button"
                          onClick={() => {
                            setSelectedAlbumId(album.id);
                            setShowAlbumDropdown(false);
                          }}
                          className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-white/5 transition-colors cursor-pointer text-left"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-10 h-10 rounded-lg bg-[#090A0D] border border-white/10 overflow-hidden flex items-center justify-center shrink-0">
                              {album.items[0] ? (
                                <GalleryMediaThumb
                                  id={album.items[0].id}
                                  url={album.items[0].url}
                                  thumbnailUrl={album.items[0].thumbnailUrl}
                                  type={album.items[0].type}
                                  name={album.title}
                                  compact
                                />
                              ) : album.id === 'Drafts' ? (
                                <BookmarkCheck className="w-4 h-4 text-[#A0A2AA]" />
                              ) : (
                                <FolderOpen className="w-4 h-4 text-[#A0A2AA]" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[#FFFFFF] truncate">
                                {album.title}
                              </p>
                              <p className="text-[11px] text-[#A0A2AA] tabular-nums">
                                {album.count} {album.count === 1 ? 'item' : 'items'}
                              </p>
                            </div>
                          </div>
                          {active && <Check className="w-4 h-4 text-[#2463EB] shrink-0" />}
                        </button>
                      );
                    })}
                  </div>

                  <div className="p-2.5 bg-[#090A0D]/50 flex flex-col gap-1.5">
                    {supportsDirectoryAlbumPicker() && (
                      <button
                        type="button"
                        onClick={handleOpenDeviceFolderAlbum}
                        className="w-full min-h-[38px] px-3 rounded-lg bg-[#2463EB] hover:bg-[#1d54d4] text-[#FFFFFF] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <FolderOpen className="w-3.5 h-3.5" />
                        <span>Browse device folder</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setShowAlbumDropdown(false);
                        handleTriggerDevicePicker(
                          galleryTab === 'videos'
                            ? 'video'
                            : galleryTab === 'photos'
                            ? 'image'
                            : 'all',
                          pendingCreateMedia.length > 0,
                          true
                        );
                      }}
                      className={`w-full min-h-[38px] px-3 rounded-lg text-[#FFFFFF] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                        supportsDirectoryAlbumPicker()
                          ? 'bg-[#232429] hover:bg-white/10'
                          : 'bg-[#2463EB] hover:bg-[#1d54d4]'
                      }`}
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>Select photos &amp; videos</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </header>

          {/* EXACT 3 NAVIGATION TABS: All | Videos | Photos */}
          <nav
            className="grid grid-cols-3 bg-[#090A0D] border-b border-white/10 shrink-0"
            aria-label="Media Filter Tabs"
          >
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'videos', label: 'Videos' },
                { id: 'photos', label: 'Photos' }
              ] as { id: GalleryTab; label: string }[]
            ).map((tab) => {
              const active = galleryTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setGalleryTab(tab.id)}
                  className={`relative min-h-[42px] text-[14px] font-semibold transition-colors cursor-pointer flex items-center justify-center ${
                    active ? 'text-[#FFFFFF]' : 'text-[#A0A2AA] hover:text-[#FFFFFF]'
                  }`}
                >
                  <span>{tab.label}</span>
                  {active && (
                    <span className="absolute bottom-0 inset-x-0 h-[2.5px] bg-[#2463EB]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Android Limited Photo & Video Access Strip (Requirement 12) */}
          {galleryPermissionState === 'limited' && (
            <div className="px-3.5 py-2 bg-[#17181D] border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
              <span className="text-[11px] text-[#A0A2AA] truncate">
                Showing photos &amp; videos you granted Creator X access to.
              </span>
              <button
                type="button"
                onClick={() => handleTriggerDevicePicker('all', pendingCreateMedia.length > 0, true)}
                className="text-[11px] font-semibold text-[#2463EB] hover:underline shrink-0 cursor-pointer"
              >
                Manage
              </button>
            </div>
          )}

          {/* Permission Denial Recovery Banner (Never loops, never blocks gallery) */}
          {galleryPermissionState === 'denied' && galleryPermissionInfo && (
            <div className="mx-3 mt-2.5 p-3 bg-[#17181D] border border-[#E32636]/50 rounded-xl text-xs text-[#FFFFFF] space-y-2 shrink-0">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2 min-w-0">
                  <AlertCircle className="w-4 h-4 text-[#E32636] shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <p className="font-semibold text-[#FFFFFF]">{galleryPermissionInfo.title}</p>
                    <p className="text-[11px] text-[#A0A2AA] leading-relaxed">
                      {galleryPermissionInfo.message}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setGalleryPermissionState('prompt');
                    setGalleryPermissionInfo(null);
                  }}
                  className="text-[#A0A2AA] hover:text-white p-1 cursor-pointer shrink-0"
                  aria-label="Dismiss permission message"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    handleTriggerDevicePicker(
                      galleryTab === 'videos' ? 'video' : galleryTab === 'photos' ? 'image' : 'all',
                      pendingCreateMedia.length > 0,
                      true
                    )
                  }
                  className="px-3 py-1.5 rounded-lg bg-[#2463EB] hover:bg-[#1d54d4] text-[#FFFFFF] text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Allow Access</span>
                </button>
                {galleryPermissionInfo.canOpenNativeSettings && (
                  <button
                    type="button"
                    onClick={() => openDeviceMediaSettingsGuidance()}
                    className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-[#FFFFFF] text-[11px] font-semibold cursor-pointer"
                  >
                    Open Settings
                  </button>
                )}
              </div>
            </div>
          )}

          {visiblePickerError && (
            <div className="mx-3 mt-2 p-2.5 bg-[#17181D] border border-[#E32636]/50 rounded-lg text-xs text-[#FFFFFF] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <AlertCircle className="w-4 h-4 text-[#E32636] shrink-0" />
                <span className="break-words">{visiblePickerError}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setErrorMessage(null);
                  setCreatePickerError(null);
                }}
                className="min-w-[32px] min-h-[32px] flex items-center justify-center text-[#A0A2AA] hover:text-white cursor-pointer shrink-0"
                aria-label="Dismiss error"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* MAIN EDGE-TO-EDGE 3-COLUMN MEDIA GRID */}
          <div className="flex-1 min-h-0 overflow-y-auto bg-[#090A0D]">
            {isLoadingAlbumFolder ? (
              <div className="h-full flex items-center justify-center">
                <CreatorXLoader
                  variant="inline"
                  theme="dark"
                  label="Loading album..."
                  timeoutMs={0}
                />
              </div>
            ) : (
              <>
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-[2px]">
                  {/* POSITION 1: Camera Tile (permanently first in grid) */}
                  {selectedAlbumId !== 'Drafts' && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectionOrigin('camera');
                        setStage('camera');
                      }}
                      className="aspect-square bg-[#232429] hover:bg-[#2C2D34] active:bg-[#17181D] flex flex-col items-center justify-center gap-2 text-[#FFFFFF] cursor-pointer transition-colors"
                      aria-label="Open Camera"
                    >
                      <CameraIcon className="w-7 h-7 stroke-[1.75] text-[#FFFFFF]" />
                      <span className="text-[13px] font-medium tracking-tight text-[#FFFFFF]">
                        Camera
                      </span>
                    </button>
                  )}

                  {/* Chronological Media Thumbnails Immediately Following Camera */}
                  {filteredGalleryItems.map((entry) => {
                    const selectedIdx =
                      entry.kind === 'draft'
                        ? -1
                        : pendingCreateMedia.findIndex((p) => p.id === entry.id);
                    const isSelected = selectedIdx !== -1;

                    return (
                      <div
                        key={entry.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => handleToggleGallerySelection(entry)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleToggleGallerySelection(entry);
                          }
                        }}
                        className={`relative aspect-square bg-[#17181D] overflow-hidden cursor-pointer focus:outline-none ${
                          isSelected ? 'ring-2 ring-[#2463EB] ring-inset' : ''
                        }`}
                      >
                        <GalleryMediaThumb
                          id={entry.id}
                          url={entry.url}
                          thumbnailUrl={entry.thumbnailUrl}
                          type={entry.type}
                          name={entry.name}
                          onVideoThumbnailCaptured={
                            entry.kind === 'device' ? handlePersistCapturedVideoThumbnail : undefined
                          }
                        />

                        {isSelected && <div className="absolute inset-0 bg-[#2463EB]/20" />}

                        {entry.kind === 'draft' ? (
                          <>
                            <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-[#2463EB] text-[#FFFFFF] text-[10px] font-semibold">
                              Draft
                            </span>
                            {entry.draft && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  deleteDraft(entry.draft!.id);
                                }}
                                className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-[#090A0D]/80 text-white hover:bg-[#E32636] flex items-center justify-center cursor-pointer"
                                aria-label="Delete draft"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </>
                        ) : (
                          <span
                            className={`absolute top-1.5 right-1.5 w-6 h-6 rounded-full border-[1.75px] text-[12px] font-bold flex items-center justify-center transition-all ${
                              isSelected
                                ? 'bg-[#2463EB] border-[#2463EB] text-[#FFFFFF] shadow-md'
                                : 'bg-black/25 border-white/85 text-transparent'
                            }`}
                          >
                            {isSelected ? selectedIdx + 1 : ''}
                          </span>
                        )}

                        {/* Video duration bottom-right MM:SS */}
                        {entry.type === 'video' && (
                          <span className="absolute bottom-1.5 right-1.5 px-1 py-0.5 rounded bg-black/55 text-[#FFFFFF] text-[11px] font-semibold tabular-nums leading-none">
                            {formatDurationBadge(entry.duration || 15)}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Loading / Permission Prompt below grid row (zero fake tiles inside the 3-column grid) */}
                {filteredGalleryItems.length === 0 && (
                  <div className="px-5 py-8 flex flex-col items-center justify-center text-center gap-3">
                    {isAutoLoadingGallery ? (
                      <div className="flex items-center gap-2 text-xs text-[#A0A2AA]">
                        <Loader2 className="w-4 h-4 animate-spin text-[#2463EB]" />
                        <span>Loading device photos &amp; videos...</span>
                      </div>
                    ) : selectedAlbumId === 'Drafts' ? (
                      <p className="text-xs text-[#A0A2AA]">No saved drafts yet.</p>
                    ) : galleryPermissionState !== 'denied' ? (
                      <>
                        <p className="text-sm font-semibold text-[#FFFFFF]">
                          {pendingFolderAlbums.length > 0
                            ? `Allow access to ${pendingFolderAlbums[0]}`
                            : galleryTab === 'videos'
                            ? 'Allow access to your videos'
                            : galleryTab === 'photos'
                            ? 'Allow access to your photos'
                            : 'Allow access to your photos & videos'}
                        </p>
                        <p className="text-xs text-[#A0A2AA] max-w-xs leading-relaxed">
                          {galleryTab === 'videos'
                            ? 'Grant access so your recent device videos appear here in chronological order.'
                            : galleryTab === 'photos'
                            ? 'Grant access so your recent device photos appear here in chronological order.'
                            : 'Grant access so your recent device photos and videos appear automatically in Recents.'}
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            handleTriggerDevicePicker(
                              galleryTab === 'videos'
                                ? 'video'
                                : galleryTab === 'photos'
                                ? 'image'
                                : 'all',
                              pendingCreateMedia.length > 0,
                              true
                            )
                          }
                          className="min-h-[40px] px-5 rounded-full bg-[#2463EB] hover:bg-[#1d54d4] text-[#FFFFFF] text-xs font-semibold cursor-pointer transition-colors"
                        >
                          Allow Access
                        </button>
                      </>
                    ) : null}
                  </div>
                )}
              </>
            )}
          </div>

          {/* BOTTOM SELECTED PREVIEW STRIP + AUTOCUT & NEXT (Shown when 1+ items selected) */}
          {pendingCreateMedia.length > 0 && (
            <footer className="bg-[#090A0D] border-t border-white/10 px-3.5 pt-2.5 pb-safe pb-3.5 space-y-2.5 shrink-0 z-30">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5 flex-1">
                  {pendingCreateMedia.map((item, idx) => (
                    <div
                      key={item.id}
                      className="relative w-14 h-14 rounded-lg overflow-hidden bg-[#17181D] border border-white/15 shrink-0"
                    >
                      <GalleryMediaThumb
                        id={item.id}
                        url={item.url}
                        thumbnailUrl={item.thumbnailUrl}
                        type={item.type}
                        name={item.name}
                        compact
                        onVideoThumbnailCaptured={handlePersistCapturedVideoThumbnail}
                      />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemovePendingItem(item.id);
                        }}
                        className="absolute top-1 right-1 w-4 h-4 rounded-full bg-black/75 hover:bg-[#E32636] text-[#FFFFFF] flex items-center justify-center cursor-pointer"
                        aria-label={`Remove selected item ${idx + 1}`}
                      >
                        <X className="w-2.5 h-2.5 stroke-[2.5]" />
                      </button>
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={() =>
                      handleTriggerDevicePicker(
                        galleryTab === 'videos'
                          ? 'video'
                          : galleryTab === 'photos'
                          ? 'image'
                          : 'all',
                        true
                      )
                    }
                    className="w-14 h-14 rounded-lg bg-[#17181D] hover:bg-[#232429] border border-white/15 flex items-center justify-center text-[#A0A2AA] hover:text-[#FFFFFF] shrink-0 cursor-pointer"
                    aria-label="Add more media"
                  >
                    <Plus className="w-5 h-5" />
                  </button>
                </div>

                <span className="text-[11px] font-semibold tabular-nums text-[#A0A2AA] shrink-0">
                  {pendingCreateMedia.length} selected
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleRunAutoCut}
                  disabled={isRunningAutoCut || pendingCreateMedia.length === 0}
                  className="min-h-[44px] rounded-full bg-[#232429] hover:bg-[#2E3038] disabled:opacity-50 text-[#FFFFFF] text-[14px] font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  {isRunningAutoCut ? (
                    <Loader2 className="w-4 h-4 animate-spin text-[#2463EB]" />
                  ) : (
                    <Layers className="w-4 h-4 text-[#FFFFFF]" />
                  )}
                  <span>AutoCut</span>
                </button>

                <button
                  type="button"
                  onClick={handleOpenSelectedInStudio}
                  disabled={isRunningAutoCut || pendingCreateMedia.length === 0}
                  className="min-h-[44px] rounded-full bg-[#2463EB] hover:bg-[#1d54d4] disabled:opacity-50 text-[#FFFFFF] text-[14px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <span>Next</span>
                </button>
              </div>
            </footer>
          )}

          {/* Subtle footer action to open device multi-select picker when items exist in grid and none are selected */}
          {pendingCreateMedia.length === 0 &&
            filteredGalleryItems.length > 0 &&
            selectedAlbumId !== 'Drafts' && (
              <footer className="bg-[#090A0D] border-t border-white/10 px-3.5 pt-2.5 pb-safe pb-3 shrink-0 z-30">
                <button
                  type="button"
                  onClick={() =>
                    handleTriggerDevicePicker(
                      galleryTab === 'videos'
                        ? 'video'
                        : galleryTab === 'photos'
                        ? 'image'
                        : 'all',
                      true,
                      true
                    )
                  }
                  className="w-full min-h-[42px] rounded-full bg-[#17181D] hover:bg-[#232429] border border-white/12 text-[#FFFFFF] text-[13px] font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Plus className="w-4 h-4 text-[#2463EB]" />
                  <span>
                    {galleryTab === 'videos'
                      ? 'Add videos from device'
                      : galleryTab === 'photos'
                      ? 'Add photos from device'
                      : 'Add photos & videos'}
                  </span>
                </button>
              </footer>
            )}
        </div>
      )}

      {/* ================================================================= */}
      {/* 2. CAMERA EXPERIENCE (BLOCK 7)                                    */}
      {/* ================================================================= */}
      {stage === 'camera' && (
        <div className="relative w-full h-full flex flex-col justify-between bg-[#090A0D] overflow-hidden">
          <video
            ref={videoPreviewRef}
            playsInline
            muted
            autoPlay
            style={{
              transform: facingMode === 'user' ? 'scaleX(-1)' : undefined
            }}
            className="absolute inset-0 w-full h-full object-cover z-0"
          />

          {/* Top Bar: Close (returns to gallery) | Flash & SwitchCamera */}
          <div className="relative z-20 px-3.5 pt-safe pt-3 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                stopCameraStream();
                setStage('gallery');
              }}
              className="w-11 h-11 rounded-full bg-[#090A0D]/60 hover:bg-[#090A0D]/80 backdrop-blur-md text-[#FFFFFF] flex items-center justify-center cursor-pointer"
              aria-label="Close camera"
            >
              <X className="w-6 h-6 stroke-[1.75]" />
            </button>

            {/* Recording Duration Indicator (#E32636) */}
            {isRecording ? (
              <div className="px-3.5 py-1 rounded-full bg-[#E32636] text-[#FFFFFF] text-xs font-semibold tabular-nums flex items-center gap-2 shadow-lg">
                <span className="w-2 h-2 rounded-full bg-[#FFFFFF] animate-pulse" />
                <span>
                  {`0:${recordingSeconds < 10 ? '0' : ''}${recordingSeconds}`} /{' '}
                  {cameraMode === '15s' ? '0:15' : '1:00'}
                </span>
              </div>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              {supportsTorch && (
                <button
                  type="button"
                  onClick={handleToggleFlash}
                  className={`w-11 h-11 rounded-full backdrop-blur-md flex items-center justify-center cursor-pointer ${
                    isFlashOn
                      ? 'bg-[#FFFFFF] text-[#090A0D]'
                      : 'bg-[#090A0D]/60 text-[#FFFFFF] hover:bg-[#090A0D]/80'
                  }`}
                  aria-label="Toggle flash"
                >
                  {isFlashOn ? <Zap className="w-5 h-5 fill-[#090A0D]" /> : <ZapOff className="w-5 h-5" />}
                </button>
              )}

              {supportsFlip && (
                <button
                  type="button"
                  onClick={() => handleFlipCamera()}
                  disabled={isRecording || isSwitchingCamera}
                  className="w-11 h-11 rounded-full bg-[#090A0D]/60 hover:bg-[#090A0D]/80 backdrop-blur-md text-[#FFFFFF] flex items-center justify-center cursor-pointer disabled:opacity-40"
                  aria-label="Switch camera"
                >
                  <SwitchCamera className="w-5 h-5" />
                </button>
              )}
            </div>
          </div>

          {/* Selected Music Control Bar & Independent Music/Mic Volume Controls */}
          {selectedSound && !capturedReviewItem && (
            <div className="relative z-20 mx-auto mt-1.5 px-2.5 py-1.5 rounded-2xl bg-[#090A0D]/75 backdrop-blur-md border border-white/15 max-w-[92vw] w-fit flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isRecording}
                  onClick={handleToggleCameraMusicPreview}
                  className="w-7 h-7 rounded-full bg-[#FFFFFF] text-[#090A0D] flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40"
                  aria-label={isCameraPreviewingMusic ? 'Pause preview' : 'Preview track'}
                  title={isCameraPreviewingMusic ? 'Pause preview' : 'Preview track'}
                >
                  {isCameraPreviewingMusic ? (
                    <Pause className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                  )}
                </button>

                <button
                  type="button"
                  disabled={isRecording}
                  onClick={() => setShowMusicDrawer(true)}
                  className="flex items-center gap-1.5 min-w-0 max-w-[160px] text-left cursor-pointer disabled:opacity-70"
                  title="Change selected track"
                >
                  <Music className="w-3.5 h-3.5 text-[#E32636] shrink-0" />
                  <span className="text-[11px] font-semibold text-[#FFFFFF] truncate">
                    {selectedSound.title}
                  </span>
                </button>

                {!isRecording && (
                  <button
                    type="button"
                    onClick={handleRestartCameraMusicPreview}
                    className="w-7 h-7 rounded-full hover:bg-white/15 text-[#FFFFFF] flex items-center justify-center shrink-0 cursor-pointer"
                    aria-label="Restart track"
                    title="Restart track"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowCameraVolumeMixer((v) => !v)}
                  className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 cursor-pointer ${
                    showCameraVolumeMixer ? 'bg-[#E32636] text-[#FFFFFF]' : 'hover:bg-white/15 text-[#FFFFFF]'
                  }`}
                  aria-label="Audio levels"
                  title="Music & Mic levels"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                </button>

                {!isRecording && (
                  <button
                    type="button"
                    onClick={() => {
                      stopCameraMusicPreview();
                      setSelectedSound(null);
                      setSelectedSoundForCreate(null);
                      cameraBakedMusicRef.current = false;
                      setCameraBakedMusic(false);
                      setCameraMusicNotice(null);
                      setShowCameraVolumeMixer(false);
                    }}
                    className="w-7 h-7 rounded-full hover:bg-white/15 text-neutral-300 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
                    aria-label="Remove track"
                    title="Remove track"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {showCameraVolumeMixer && (
                <div className="pt-1.5 border-t border-white/10 grid grid-cols-2 gap-3 min-w-[230px]">
                  <label className="space-y-1">
                    <span className="flex items-center justify-between text-[10px] font-semibold text-neutral-200">
                      <span className="flex items-center gap-1">
                        <Volume2 className="w-3 h-3 text-[#E32636]" /> Music
                      </span>
                      <span className="tabular-nums">{cameraMusicVolume}%</span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={cameraMusicVolume}
                      onChange={(e) => setCameraMusicVolume(Number(e.target.value))}
                      className="w-full accent-[#E32636] cursor-pointer h-1.5"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="flex items-center justify-between text-[10px] font-semibold text-neutral-200">
                      <span className="flex items-center gap-1">
                        <Mic className="w-3 h-3 text-white" /> Mic
                      </span>
                      <span className="tabular-nums">{cameraMicVolume}%</span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={cameraMicVolume}
                      onChange={(e) => setCameraMicVolume(Number(e.target.value))}
                      className="w-full accent-white cursor-pointer h-1.5"
                    />
                  </label>
                </div>
              )}
            </div>
          )}

          {cameraMusicNotice && cameraPermissionState === 'granted' && (
            <div className="relative z-20 mx-auto mt-1.5 px-3 py-1 rounded-full bg-[#090A0D]/80 border border-white/15 text-[#FFFFFF] text-[11px] flex items-center gap-1.5 max-w-[90vw]">
              <AlertCircle className="w-3.5 h-3.5 text-[#E32636] shrink-0" />
              <span className="truncate">{cameraMusicNotice}</span>
            </div>
          )}

          {micMutedNotice && cameraPermissionState === 'granted' && (
            <div className="relative z-20 mx-auto mt-2 px-3 py-1 rounded-full bg-[#090A0D]/80 border border-white/15 text-[#FFFFFF] text-[11px] flex items-center gap-1.5 max-w-[90vw]">
              <MicOff className="w-3.5 h-3.5 text-[#E32636] shrink-0" />
              <span className="truncate">{micMutedNotice}</span>
            </div>
          )}

          {cameraPermissionState === 'checking' && (
            <div className="absolute inset-0 z-25 bg-[#090A0D]/90 flex items-center justify-center">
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
            cameraPermissionState === 'insecure_context') && (
            <div className="absolute inset-0 z-25 bg-[#090A0D]/95 p-6 flex flex-col items-center justify-center text-center space-y-5 overflow-y-auto">
              <CameraIcon className="w-8 h-8 stroke-[1.75] text-[#FFFFFF] shrink-0" />

              <div className="space-y-1.5 max-w-sm">
                <h3 className="text-base font-semibold text-[#FFFFFF]">
                  {cameraError?.title || 'Camera Permission Needed'}
                </h3>
                <p className="text-xs text-[#A0A2AA] leading-relaxed">{cameraError?.message}</p>
              </div>

              <div className="flex flex-col gap-2.5 w-full max-w-xs">
                {cameraPermissionState !== 'insecure_context' && (
                  <button
                    type="button"
                    onClick={() => startCameraStream({ facing: facingMode })}
                    className="w-full min-h-[44px] py-2.5 bg-[#2463EB] hover:bg-[#1d54d4] text-[#FFFFFF] font-semibold text-xs rounded-lg flex items-center justify-center gap-2 cursor-pointer"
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
                      className="w-full min-h-[44px] py-2.5 bg-[#17181D] hover:bg-white/15 border border-white/12 text-[#FFFFFF] font-semibold text-xs rounded-lg flex items-center justify-center gap-2"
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
                  className="w-full min-h-[44px] py-2.5 bg-[#FFFFFF] hover:bg-neutral-100 text-[#090A0D] font-semibold text-xs rounded-lg flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ImageIcon className="w-4 h-4" />
                  <span>Choose from gallery</span>
                </button>
              </div>
            </div>
          )}

          {/* Bottom Capture Controls */}
          {!capturedReviewItem && (
            <div className="relative z-20 pt-4 pb-safe pb-6 flex flex-col items-center gap-4 bg-gradient-to-t from-[#090A0D] via-[#090A0D]/55 to-transparent">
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
                          ? 'text-[#FFFFFF] font-semibold border-[#E32636]'
                          : 'text-[#A0A2AA] hover:text-[#FFFFFF] font-medium border-transparent'
                      }`}
                    >
                      {mode === 'photo' ? 'Photo' : mode === '15s' ? 'Video 15s' : 'Video 60s'}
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
                  className="min-w-[48px] min-h-[48px] flex flex-col items-center justify-center text-[#FFFFFF] cursor-pointer disabled:opacity-40"
                  aria-label="Gallery"
                >
                  <div className="w-10 h-10 rounded-lg bg-[#17181D] border border-white/25 overflow-hidden flex items-center justify-center">
                    {latestDeviceOrUpload ? (
                      <GalleryMediaThumb
                        id={latestDeviceOrUpload.id}
                        url={latestDeviceOrUpload.url}
                        thumbnailUrl={latestDeviceOrUpload.thumbnailUrl}
                        type={latestDeviceOrUpload.type}
                        name="Gallery"
                        compact
                      />
                    ) : latestDraftThumb ? (
                      <GalleryMediaThumb
                        id={`draft-${latestDraftThumb.id}`}
                        url={latestDraftThumb.videoUrl}
                        thumbnailUrl={latestDraftThumb.thumbnailUrl}
                        type={latestDraftThumb.mediaType || 'video'}
                        name="Gallery"
                        compact
                      />
                    ) : (
                      <ImageIcon className="w-4 h-4 text-[#FFFFFF]" />
                    )}
                  </div>
                  <span className="text-[10px] text-[#A0A2AA] font-medium pt-0.5">Gallery</span>
                </button>

                <button
                  type="button"
                  disabled={cameraPermissionState !== 'granted'}
                  onClick={handleShutterTap}
                  className={`w-20 h-20 rounded-full border-4 flex items-center justify-center transition-all cursor-pointer disabled:opacity-40 ${
                    cameraMode === 'photo'
                      ? 'border-[#FFFFFF] bg-white/20 active:scale-95'
                      : isRecording
                      ? 'border-[#E32636] bg-[#E32636]/20 scale-105'
                      : 'border-[#FFFFFF] bg-white/15 hover:scale-105 active:scale-95'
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
                        ? 'w-14 h-14 rounded-full bg-[#FFFFFF]'
                        : isRecording
                        ? 'w-7 h-7 rounded-md bg-[#E32636]'
                        : 'w-14 h-14 rounded-full bg-[#E32636]'
                    }`}
                  />
                </button>

                <button
                  type="button"
                  onClick={() => setShowMusicDrawer(true)}
                  className="min-w-[48px] min-h-[48px] flex flex-col items-center justify-center text-[#FFFFFF] cursor-pointer"
                  aria-label="Music"
                >
                  <div className="w-10 h-10 rounded-lg bg-[#17181D] border border-white/25 flex items-center justify-center">
                    <Music className="w-4 h-4 text-[#2463EB]" />
                  </div>
                  <span className="text-[10px] text-[#A0A2AA] font-medium pt-0.5">Music</span>
                </button>
              </div>
            </div>
          )}

          {/* Captured Photo / Video Review Overlay (Retake or Accept into Studio) */}
          {capturedReviewItem && (
            <div className="absolute inset-0 z-30 bg-[#090A0D] flex flex-col justify-between">
              <div className="relative z-20 px-3.5 pt-safe pt-3 flex items-center justify-between">
                <button
                  type="button"
                  onClick={handleRetakeCapturedMedia}
                  className="w-11 h-11 rounded-full bg-[#090A0D]/70 hover:bg-[#17181D] text-[#FFFFFF] flex items-center justify-center cursor-pointer"
                  aria-label="Retake capture"
                >
                  <X className="w-6 h-6" />
                </button>
                <span className="text-xs font-semibold text-[#FFFFFF] bg-[#17181D]/80 px-3 py-1 rounded-full">
                  {capturedReviewItem.type === 'video' ? 'Review Video' : 'Review Photo'}
                </span>
                <div className="w-11" />
              </div>

              <div className="flex-1 min-h-0 flex items-center justify-center px-0 sm:p-4 overflow-hidden">
                {capturedReviewItem.type === 'video' ? (
                  <video
                    src={capturedReviewItem.url}
                    controls
                    autoPlay
                    loop
                    playsInline
                    className="w-full h-full max-h-full md:max-w-[540px] sm:rounded-xl object-contain"
                  />
                ) : (
                  <img
                    src={capturedReviewItem.url}
                    alt="Captured photo review"
                    className="w-full h-full max-h-full md:max-w-[540px] sm:rounded-xl object-contain"
                  />
                )}
              </div>

              <div className="px-4 pb-safe pb-6 pt-3 bg-[#090A0D]/90 border-t border-white/10 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={handleRetakeCapturedMedia}
                  className="min-h-[46px] rounded-full bg-[#232429] hover:bg-[#2E3038] text-[#FFFFFF] text-sm font-semibold cursor-pointer transition-colors"
                >
                  Retake
                </button>
                <button
                  type="button"
                  onClick={handleAcceptCapturedMedia}
                  className="min-h-[46px] rounded-full bg-[#2463EB] hover:bg-[#1d54d4] text-[#FFFFFF] text-sm font-semibold cursor-pointer transition-colors"
                >
                  Use {capturedReviewItem.type === 'video' ? 'Video' : 'Photo'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* 3. LIVE BROADCAST STAGE (Triggered from Home LIVE header)         */}
      {/* ================================================================= */}
      {stage === 'live' && (
        <div className="relative w-full h-full flex flex-col justify-between bg-[#090A0D]">
          <video
            ref={videoPreviewRef}
            playsInline
            muted
            autoPlay
            style={facingMode === 'user' ? { transform: 'scaleX(-1)' } : undefined}
            className="absolute inset-0 w-full h-full object-cover z-0"
          />

          <div className="relative z-20 px-4 pt-safe pt-3 flex items-center justify-between bg-gradient-to-b from-[#090A0D]/85 via-[#090A0D]/35 to-transparent pb-4">
            <button
              type="button"
              onClick={handleCloseCreate}
              className="w-11 h-11 rounded-full bg-[#090A0D]/60 backdrop-blur-md flex items-center justify-center text-[#FFFFFF] hover:bg-[#090A0D]/80 cursor-pointer"
              aria-label="Close LIVE"
            >
              <X className="w-5 h-5" />
            </button>

            {isLiveBroadcasting ? (
              <div className="px-3 py-1 rounded-full bg-[#E32636] text-[#FFFFFF] text-xs font-bold tabular-nums flex items-center gap-2 shadow-lg">
                <span className="w-2 h-2 rounded-full bg-[#FFFFFF] animate-pulse" />
                <span>
                  LIVE ·{' '}
                  {`${Math.floor(liveElapsedSeconds / 60) < 10 ? '0' : ''}${Math.floor(
                    liveElapsedSeconds / 60
                  )}:${liveElapsedSeconds % 60 < 10 ? '0' : ''}${liveElapsedSeconds % 60}`}
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 text-[#FFFFFF]">
                <Radio className="w-4 h-4 text-[#E32636]" />
                <span className="text-xs font-semibold">Go LIVE</span>
              </div>
            )}

            <div className="flex items-center gap-2">
              {supportsFlip && (
                <button
                  type="button"
                  onClick={() => handleFlipCamera()}
                  className="w-11 h-11 rounded-full bg-[#090A0D]/60 backdrop-blur-md flex items-center justify-center text-[#FFFFFF] hover:bg-[#090A0D]/80 cursor-pointer"
                  aria-label="Switch camera"
                >
                  <SwitchCamera className="w-4 h-4" />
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
                    ? 'bg-[#E32636] text-[#FFFFFF]'
                    : 'bg-[#090A0D]/60 text-[#FFFFFF] hover:bg-[#090A0D]/80'
                }`}
                aria-label={isLiveMicMuted ? 'Unmute microphone' : 'Mute microphone'}
              >
                {isLiveMicMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {cameraPermissionState === 'checking' && (
            <div className="absolute inset-0 z-30 bg-[#090A0D]/90 flex items-center justify-center">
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
            <div className="absolute inset-0 z-30 bg-[#090A0D]/95 p-6 flex flex-col items-center justify-center text-center space-y-5 overflow-y-auto">
              <Radio className="w-8 h-8 text-[#E32636] shrink-0" />
              <div className="space-y-1.5 max-w-sm">
                <h3 className="text-base font-semibold text-[#FFFFFF]">
                  {cameraError?.title || 'Camera Permission Needed for LIVE'}
                </h3>
                <p className="text-xs text-[#A0A2AA] leading-relaxed">{cameraError?.message}</p>
              </div>
              <div className="flex flex-col gap-2.5 w-full max-w-xs">
                {cameraPermissionState !== 'insecure_context' && (
                  <button
                    type="button"
                    onClick={() => startCameraStream({ facing: facingMode })}
                    className="w-full min-h-[44px] py-2.5 bg-[#2463EB] hover:bg-[#1d54d4] text-[#FFFFFF] font-semibold text-xs rounded-lg flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>Retry Camera</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setStage('gallery')}
                  className="w-full min-h-[44px] py-2.5 bg-[#FFFFFF] hover:bg-neutral-100 text-[#090A0D] font-semibold text-xs rounded-lg flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>Choose from gallery</span>
                </button>
              </div>
            </div>
          )}

          <div className="relative z-20 px-4 pb-safe pb-6 pt-8 bg-gradient-to-t from-[#090A0D] via-[#090A0D]/75 to-transparent">
            <div className="max-w-md mx-auto space-y-3">
              {liveSetupNotice && (
                <div className="px-3 py-2 rounded-lg bg-[#17181D] border border-[#E32636]/50 text-white text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-[#E32636] shrink-0" />
                  <span>{liveSetupNotice}</span>
                </div>
              )}

              {!isLiveBroadcasting ? (
                <>
                  <div className="bg-[#17181D]/90 border border-white/12 rounded-xl p-3.5 space-y-3">
                    <input
                      type="text"
                      value={liveTitle}
                      onChange={(e) => setLiveTitle(e.target.value)}
                      placeholder="Add a title for your LIVE broadcast..."
                      maxLength={80}
                      className="w-full bg-transparent text-sm font-semibold text-[#FFFFFF] placeholder-[#A0A2AA] outline-none border-b border-white/15 pb-2 focus:border-[#2463EB]"
                    />

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-[#A0A2AA]">Audience</span>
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
                              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                                active
                                  ? 'bg-[#2463EB] text-[#FFFFFF]'
                                  : 'bg-white/10 text-[#A0A2AA] hover:text-[#FFFFFF]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={cameraPermissionState !== 'granted'}
                    onClick={async () => {
                      if (!isAuthenticated) {
                        openAuthModal('login');
                        setLiveSetupNotice('Sign in or create a Creator X account to go LIVE.');
                        return;
                      }
                      setLiveSetupNotice(null);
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
                    className="w-full min-h-[46px] py-3 rounded-lg bg-[#E32636] hover:opacity-90 disabled:opacity-40 text-[#FFFFFF] font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Radio className="w-4 h-4" />
                    <span>Go LIVE</span>
                  </button>
                </>
              ) : (
                <>
                  <div className="bg-[#17181D]/90 border border-white/12 rounded-xl px-4 py-3 space-y-1">
                    <p className="text-xs font-semibold text-[#FFFFFF] truncate">
                      {liveTitle.trim() || `${currentUser?.name || 'Creator'} is LIVE`}
                    </p>
                    <p className="text-[11px] text-[#A0A2AA]">
                      {isLiveMicMuted ? 'Mic muted' : 'Audio active'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleCloseCreate}
                    className="w-full min-h-[44px] py-3 rounded-lg bg-[#E32636] text-[#FFFFFF] font-semibold text-xs cursor-pointer"
                  >
                    End LIVE Broadcast
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* 4. EDITING STUDIO (BLOCK 8)                                       */}
      {/* ================================================================= */}
      {stage === 'edit' && rawMediaUrl && (
        <MediaEditor
          sourceUrl={rawMediaUrl}
          originalBackupUrl={originalImageBackupUrl || rawMediaUrl}
          mediaType={mediaType}
          multiImageUrls={multiImageUrls}
          editState={editState}
          onChangeEditState={setEditState}
          selectedSound={cameraBakedMusic && selectionOrigin === 'camera' ? null : selectedSound}
          onOpenMusicLibrary={() => setShowMusicDrawer(true)}
          onClearSound={() => {
            setSelectedSound(null);
            setSelectedSoundForCreate(null);
            cameraBakedMusicRef.current = false;
            setCameraBakedMusic(false);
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
          onBack={() => {
            setCapturedReviewItem(null);
            setStage(selectionOrigin === 'camera' ? 'camera' : 'gallery');
          }}
          onContinueToPublish={(result) => {
            setExportedResult({
              ...result,
              editorBakedAudio: Boolean(result.editorBakedAudio || (cameraBakedMusic && selectionOrigin === 'camera'))
            });
            if (!customCoverUrl && result.thumbnailDataUrl) {
              setCustomCoverUrl(result.thumbnailDataUrl);
              setCoverCandidatePreview(result.thumbnailDataUrl);
            }
            setStage('publish');
          }}
          onPublishToStory={handlePublishToStory}
          initialDurationHint={mediaDurationHint}
          clipItems={previewItems}
          activeClipIndex={activeSelectedClipIdx}
          onSelectClipItem={handleSelectStudioClip}
          onRemoveClipItem={handleRemoveStudioClip}
          onAddMoreMedia={() =>
            handleTriggerDevicePicker('all', true, true)
          }
          onReplaceMedia={() => {
            setAutoCutNotice(null);
            setStage('gallery');
          }}
          onSaveDraft={handleSaveDraft}
          userAvatarUrl={currentUser?.avatarUrl || currentUser?.avatar_url}
          autoCutNotice={autoCutNotice}
          onDismissAutoCutNotice={() => setAutoCutNotice(null)}
        />
      )}

      {stage === 'edit' && errorMessage && (
        <div className="fixed top-16 inset-x-4 z-70 mx-auto max-w-md py-2.5 px-3.5 rounded-xl bg-[#17181D] border border-[#E32636]/60 text-xs text-white flex items-center gap-2 shadow-2xl">
          <AlertCircle className="w-4 h-4 text-[#E32636] shrink-0" />
          <span className="flex-1">{errorMessage}</span>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="min-w-[28px] min-h-[28px] flex items-center justify-center text-[#A0A2AA] hover:text-white cursor-pointer"
            aria-label="Dismiss error"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {stage === 'edit' && isPublishing && (
        <CreatorXLoader
          variant="overlay"
          theme="dark"
          showWordmark
          label={`${statusMessage || 'Sharing Your Story...'} (${uploadProgress}%)`}
          timeoutMs={180000}
          onSkip={() => {
            publishInFlightRef.current = false;
            setIsPublishing(false);
          }}
          skipLabel="Cancel"
        />
      )}

      {/* ================================================================= */}
      {/* 5. PUBLISHING SCREEN — "New post" (BLOCK 9 & BLOCK 10)            */}
      {/* ================================================================= */}
      {stage === 'publish' && (
        <div className="fixed inset-0 z-50 bg-[#FFFFFF] text-[#090A0D] flex flex-col overflow-y-auto">
          {/* BLOCK 9 TOP BAR: Back | New post | Publish */}
          <header className="px-4 pt-safe py-2.5 flex items-center justify-between border-b border-neutral-200 bg-[#FFFFFF] shrink-0 sticky top-0 z-30">
            <button
              type="button"
              onClick={() => setStage('edit')}
              disabled={isPublishing}
              className="min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center text-[#090A0D] hover:opacity-75 cursor-pointer disabled:opacity-40"
              aria-label="Back to editing"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            <h1 className="text-[17px] font-bold text-[#090A0D] tracking-tight">New post</h1>

            <button
              type="button"
              onClick={handlePublishPost}
              disabled={isPublishing}
              className="min-h-[38px] px-4 rounded-lg bg-[#2463EB] hover:bg-[#1d54d4] text-[#FFFFFF] text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {isPublishing ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>{uploadProgress}%</span>
                </>
              ) : (
                <span>Publish</span>
              )}
            </button>
          </header>

          <div className="flex-1 max-w-lg w-full mx-auto px-4 py-4 space-y-5">
            {/* Media Preview + Caption */}
            <div className="flex gap-3.5 pb-4 border-b border-neutral-200">
              <div className="relative w-24 h-36 rounded-lg overflow-hidden bg-[#090A0D] shrink-0 border border-neutral-200">
                {effectiveCoverThumbnail ? (
                  <img
                    src={effectiveCoverThumbnail}
                    alt="Post preview"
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
                    alt="Post preview"
                    className="w-full h-full object-cover"
                  />
                )}

                <button
                  type="button"
                  onClick={() => setShowPublishPreviewModal(true)}
                  className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-[#090A0D]/75 text-[#FFFFFF] flex items-center justify-center cursor-pointer"
                  aria-label="Preview full screen"
                >
                  <Eye className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={openCoverSelectorWithPreview}
                  className="absolute inset-x-0 bottom-0 py-1 bg-[#090A0D]/80 text-[#FFFFFF] text-[10px] font-semibold text-center cursor-pointer hover:bg-[#090A0D]"
                >
                  Change cover
                </button>
              </div>

              <div className="flex-1 flex flex-col justify-between min-w-0">
                <textarea
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Write a caption..."
                  className="w-full h-28 text-sm text-[#090A0D] placeholder-neutral-400 bg-transparent outline-none resize-none"
                  maxLength={500}
                />
                <span className="text-[11px] text-neutral-500 tabular-nums self-end">
                  {caption.length} / 500
                </span>
              </div>
            </div>

            {/* Hashtags */}
            <div className="space-y-2.5 pb-4 border-b border-neutral-200">
              <span className="text-xs font-semibold text-[#090A0D]">Hashtags</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {['CreatorX', 'Gwijo', 'Singing', 'Comedy', 'Music'].map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => handleAddHashtag(tag)}
                    className={`min-h-[30px] px-2.5 py-1 text-xs rounded-md cursor-pointer transition-colors ${
                      hashtags.includes(tag)
                        ? 'bg-[#2463EB] text-[#FFFFFF] font-semibold'
                        : 'bg-neutral-100 text-[#090A0D] hover:bg-neutral-200 font-medium'
                    }`}
                  >
                    #{tag}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 border-b border-neutral-200 focus-within:border-[#2463EB] pb-1.5">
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
                  placeholder="Add hashtag..."
                  className="flex-1 text-xs py-1 bg-transparent outline-none text-[#090A0D] placeholder-neutral-400"
                />
                <button
                  type="button"
                  onClick={() => handleAddHashtag(customTagInput)}
                  className="min-h-[30px] px-3 bg-neutral-100 hover:bg-neutral-200 text-[#090A0D] text-xs font-semibold rounded-md cursor-pointer"
                >
                  Add
                </button>
              </div>

              {hashtags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {hashtags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold bg-neutral-100 text-[#090A0D] px-2 py-0.5 rounded"
                    >
                      #{tag}
                      <button
                        type="button"
                        onClick={() => handleRemoveHashtag(tag)}
                        className="text-neutral-600 hover:text-[#E32636] cursor-pointer"
                        aria-label={`Remove ${tag}`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Audio Track */}
            <div className="pb-4 border-b border-neutral-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <Music className="w-4 h-4 text-[#2463EB] shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#090A0D] truncate">
                    {selectedSound ? selectedSound.title : 'Original Audio'}
                  </p>
                  <p className="text-[11px] text-neutral-600 truncate">
                    {selectedSound
                      ? `${selectedSound.artist} · ${editState.musicVolume}%`
                      : editState.voiceoverUrl
                      ? 'Includes voiceover'
                      : 'Original clip audio'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowMusicDrawer(true)}
                className="text-xs font-semibold text-[#2463EB] hover:underline cursor-pointer shrink-0"
              >
                Change
              </button>
            </div>

            {/* Visibility */}
            <div className="space-y-2.5 pb-4 border-b border-neutral-200">
              <span className="text-xs font-semibold text-[#090A0D] block">Visibility</span>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'public', label: 'Public', icon: Globe },
                    { id: 'followers', label: 'Followers', icon: Users },
                    { id: 'private', label: 'Private', icon: Lock }
                  ] as const
                ).map((opt) => {
                  const Icon = opt.icon;
                  const active = visibility === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setVisibility(opt.id)}
                      className={`min-h-[42px] px-2 py-2 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#2463EB] border-[#2463EB] text-[#FFFFFF]'
                          : 'bg-neutral-50 border-neutral-200 text-[#090A0D] hover:bg-neutral-100'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Sharing Settings */}
            <div className="space-y-3 pb-4 border-b border-neutral-200">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-[#090A0D] shrink-0">
                  Arena Competition
                </span>
                <select
                  value={selectedCompetitionId || ''}
                  onChange={(e) => setSelectedCompetitionId(e.target.value || null)}
                  className="max-w-[210px] min-h-[36px] text-xs py-1.5 px-2.5 bg-neutral-100 rounded-lg outline-none text-[#090A0D] font-semibold cursor-pointer"
                >
                  <option value="">None</option>
                  {competitions
                    .filter((c) => c.status === 'live')
                    .map((comp) => (
                      <option key={comp.id} value={comp.id}>
                        {comp.title}
                      </option>
                    ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#090A0D]">Category</span>
                  <span className="text-[11px] font-medium text-neutral-500">
                    {hasManualCategory ? 'Selected' : 'Optional · Auto-assigned'}
                  </span>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                  {(['comedy', 'music', 'dance', 'talent', 'general'] as VideoCategory[]).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setCategory(cat);
                        setHasManualCategory(true);
                      }}
                      className={`min-h-[34px] py-1.5 text-xs rounded-md font-semibold capitalize cursor-pointer transition-colors ${
                        category === cat
                          ? 'bg-[#2463EB] text-[#FFFFFF]'
                          : 'bg-neutral-100 text-[#090A0D] hover:bg-neutral-200'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center justify-between pt-1 cursor-pointer">
                <span className="text-xs font-semibold text-[#090A0D]">Allow comments</span>
                <input
                  type="checkbox"
                  checked={allowComments}
                  onChange={(e) => setAllowComments(e.target.checked)}
                  className="w-4 h-4 rounded cursor-pointer accent-[#2463EB]"
                />
              </label>
            </div>

            {/* Subtle Draft & Discard Links */}
            <div className="flex items-center justify-between pt-1 pb-6">
              <button
                type="button"
                onClick={handleSaveDraft}
                disabled={isPublishing}
                className="text-xs font-semibold text-[#090A0D] hover:text-[#2463EB] flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
              >
                <BookmarkCheck className="w-4 h-4" />
                <span>Save draft</span>
              </button>

              <button
                type="button"
                onClick={() => setShowDiscardConfirm(true)}
                disabled={isPublishing}
                className="text-xs font-semibold text-[#E32636] hover:underline cursor-pointer disabled:opacity-40"
              >
                Discard
              </button>
            </div>

            {errorMessage && (
              <div className="py-2.5 px-3 bg-red-50 border border-[#E32636]/30 rounded-lg text-xs text-[#E32636] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
                <button
                  type="button"
                  onClick={handlePublishPost}
                  className="px-2.5 py-1 rounded bg-[#E32636] text-[#FFFFFF] font-semibold text-[11px] shrink-0 cursor-pointer"
                >
                  Retry
                </button>
              </div>
            )}
          </div>

          {showPublishPreviewModal && finalPublishMediaUrl && (
            <div className="fixed inset-0 z-70 bg-[#090A0D] text-[#FFFFFF] flex flex-col">
              <header className="px-4 pt-safe py-3 flex items-center justify-between border-b border-white/10">
                <span className="text-xs font-semibold text-[#FFFFFF]">Preview</span>
                <button
                  type="button"
                  onClick={() => setShowPublishPreviewModal(false)}
                  className="min-w-[40px] min-h-[40px] rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-[#FFFFFF] cursor-pointer"
                  aria-label="Close preview"
                >
                  <X className="w-5 h-5" />
                </button>
              </header>
              <div className="flex-1 min-h-0 flex items-center justify-center px-0 sm:p-4 overflow-hidden">
                {finalPublishMediaType === 'video' ? (
                  <video
                    src={finalPublishMediaUrl}
                    controls
                    autoPlay
                    loop
                    playsInline
                    className="w-full h-full max-h-full md:max-w-[540px] sm:rounded-xl object-contain"
                  />
                ) : (
                  <img
                    src={finalPublishMediaUrl}
                    alt="Full preview"
                    className="w-full h-full max-h-full md:max-w-[540px] sm:rounded-xl object-contain"
                  />
                )}
              </div>
            </div>
          )}

          {isPublishing && (
            <CreatorXLoader
              variant="overlay"
              theme="light"
              showWordmark
              label={`${statusMessage || 'Uploading & processing...'} (${uploadProgress}%)`}
              timeoutMs={180000}
              onRetry={() => {
                publishInFlightRef.current = false;
                setIsPublishing(false);
                void handlePublishPost();
              }}
              onSkip={() => {
                publishInFlightRef.current = false;
                setIsPublishing(false);
              }}
              skipLabel="Cancel"
            />
          )}

          {showDiscardConfirm && (
            <div className="fixed inset-0 z-70 bg-black/60 flex items-center justify-center p-4">
              <div className="w-full max-w-xs bg-[#FFFFFF] rounded-xl p-5 space-y-4 text-center shadow-2xl">
                <Trash2 className="w-7 h-7 text-[#E32636] mx-auto" />
                <div className="space-y-1">
                  <h4 className="text-sm font-semibold text-[#090A0D]">Discard this post?</h4>
                  <p className="text-xs text-neutral-600">
                    Unsaved edits will be removed unless you save a draft first.
                  </p>
                </div>
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowDiscardConfirm(false);
                      handleSaveDraft();
                    }}
                    className="w-full min-h-[40px] py-2 rounded-lg bg-[#2463EB] text-[#FFFFFF] text-xs font-semibold cursor-pointer"
                  >
                    Save draft
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowDiscardConfirm(false);
                      handleCloseCreate();
                    }}
                    className="w-full min-h-[40px] py-2 rounded-lg bg-red-50 text-[#E32636] text-xs font-semibold cursor-pointer"
                  >
                    Discard
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowDiscardConfirm(false)}
                    className="w-full min-h-[38px] py-1.5 text-xs font-semibold text-neutral-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* COVER IMAGE SELECTION MODAL                                       */}
      {/* ================================================================= */}
      {showCoverPicker && (
        <div className="fixed inset-0 z-70 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-md bg-[#FFFFFF] text-[#090A0D] rounded-t-2xl sm:rounded-xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#090A0D]">Change cover</h3>
              <button
                type="button"
                onClick={() => setShowCoverPicker(false)}
                className="w-9 h-9 -mr-1.5 rounded-full text-neutral-700 hover:bg-neutral-100 flex items-center justify-center cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex justify-center">
              <div className="w-32 h-48 rounded-lg overflow-hidden bg-[#090A0D] border border-neutral-200 relative flex items-center justify-center">
                {coverCandidatePreview ? (
                  <img
                    src={coverCandidatePreview}
                    alt="Cover preview"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-[11px] text-[#A0A2AA] px-3 text-center">
                    Choose a frame or upload a cover photo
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
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="font-semibold text-[#090A0D]">Frame</span>
                  <span className="font-semibold tabular-nums text-[#090A0D]">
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
                  className="w-full accent-[#2463EB] cursor-pointer"
                />
              </div>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => coverFileInputRef.current?.click()}
                className="flex-1 min-h-[42px] py-2 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-[#090A0D] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>Upload</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (coverCandidatePreview) {
                    setCustomCoverUrl(coverCandidatePreview);
                  }
                  setShowCoverPicker(false);
                }}
                className="flex-1 min-h-[42px] py-2 rounded-lg bg-[#2463EB] hover:bg-[#1d54d4] text-[#FFFFFF] text-xs font-semibold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MUSIC LIBRARY DRAWER                                              */}
      {/* ================================================================= */}
      <MusicLibraryDrawer
        isOpen={showMusicDrawer}
        onClose={() => setShowMusicDrawer(false)}
        selectedSound={selectedSound}
        onSelectSound={(s) => {
          stopCameraMusicPreview();
          setSelectedSound(s);
          setSelectedSoundForCreate(s);
          setCameraMusicNotice(null);
          // Selecting a new track outside camera means the new track is not yet baked in.
          if (stage !== 'camera') {
            cameraBakedMusicRef.current = false;
            setCameraBakedMusic(false);
          }
        }}
        musicTrimStart={editState.musicTrimStart}
        onChangeMusicTrimStart={(sec) =>
          setEditState((p) => ({ ...p, musicTrimStart: sec }))
        }
        originalVolume={stage === 'camera' ? cameraMicVolume : editState.originalVolume}
        onChangeOriginalVolume={(vol) => {
          if (stage === 'camera') {
            setCameraMicVolume(vol);
          } else {
            setEditState((p) => ({ ...p, originalVolume: vol }));
          }
        }}
        musicVolume={stage === 'camera' ? cameraMusicVolume : editState.musicVolume}
        onChangeMusicVolume={(vol) => {
          if (stage === 'camera') {
            setCameraMusicVolume(vol);
          } else {
            setEditState((p) => ({ ...p, musicVolume: vol }));
          }
        }}
        showVolumeMixer={stage === 'camera' || stage === 'edit' || stage === 'publish'}
      />
    </div>
  );
};
