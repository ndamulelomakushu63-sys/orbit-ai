import React, { useState, useRef, useEffect, useCallback } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  X,
  Trash2,
  Camera,
  Image as ImageIcon,
  Wand2,
  ZoomIn,
  ZoomOut,
  RotateCw,
  RotateCcw,
  Check,
  Move,
  ArrowLeft,
  SwitchCamera,
  RefreshCw,
  ChevronRight
} from 'lucide-react';
import { useCreatorX } from '../../../services/creatorxState';
import {
  requestCameraVideoOnlyStream,
  requestDeviceMediaLibraryPermission,
  openDeviceMediaSettingsGuidance,
  stopMediaStreamTracks
} from '../../../utils/cameraPermissions';

export type AvatarDisplayShape = 'circle' | 'square';
type ModalView = 'sheet' | 'confirm_remove' | 'camera' | 'ai' | 'crop';

interface ProfilePhotoModalProps {
  isOpen: boolean;
  initialImageUrl?: string;
  initialShape?: AvatarDisplayShape;
  onClose: () => void;
  onSaved: (persistedUrl: string, shape: AvatarDisplayShape) => void;
  onRemoved?: () => void;
}

const CROP_BOX_SIZE = 264;
const MAX_SHIFT_RATIO = 0.45;

function sanitizePhotoSource(url?: string): string {
  const trimmed = (url || '').trim();
  if (!trimmed || trimmed === '/avatar-default.svg') return '';
  return trimmed;
}

export const ProfilePhotoModal: React.FC<ProfilePhotoModalProps> = ({
  isOpen,
  initialImageUrl,
  onClose,
  onSaved,
  onRemoved
}) => {
  const { uploadCreatorMedia, currentUser, authSessionToken, openAuthModal } = useCreatorX();
  const shouldReduceMotion = useReducedMotion();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement>(null);
  const cropBoxRef = useRef<HTMLDivElement>(null);
  const videoPreviewRef = useRef<HTMLVideoElement>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);

  const hasExistingPhoto = Boolean(sanitizePhotoSource(initialImageUrl));

  // Flow view state
  const [view, setView] = useState<ModalView>('sheet');
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [sheetDragY, setSheetDragY] = useState<number>(0);
  const sheetDragStartRef = useRef<number | null>(null);

  // Camera state
  const [cameraFacing, setCameraFacing] = useState<'user' | 'environment'>('user');
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraError, setCameraError] = useState<{ title: string; message: string } | null>(null);

  // AI portrait studio state
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiUseCurrentAsBase, setAiUseCurrentAsBase] = useState(false);
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiCandidates, setAiCandidates] = useState<string[]>([]);
  const [selectedAiImage, setSelectedAiImage] = useState<string>('');

  // Cropper state
  const [sourceUrl, setSourceUrl] = useState<string>('');
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({ w: 512, h: 512 });
  const [zoom, setZoom] = useState<number>(1.08);
  const [offsetX, setOffsetX] = useState<number>(0);
  const [offsetY, setOffsetY] = useState<number>(0);
  const [rotation, setRotation] = useState<number>(0);
  const [isSaving, setIsSaving] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [cropError, setCropError] = useState<string | null>(null);

  // Drag + pinch state for circular cropper
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchBaseRef = useRef<{ dist: number; zoom: number } | null>(null);
  const dragStateRef = useRef<{
    dragging: boolean;
    startX: number;
    startY: number;
    origOffsetX: number;
    origOffsetY: number;
  }>({ dragging: false, startX: 0, startY: 0, origOffsetX: 0, origOffsetY: 0 });

  const stopCamera = useCallback(() => {
    cameraStreamRef.current = stopMediaStreamTracks(cameraStreamRef.current);
    if (videoPreviewRef.current) {
      videoPreviewRef.current.srcObject = null;
    }
    setCameraReady(false);
    setCameraLoading(false);
  }, []);

  // Reset state whenever modal opens/closes
  useEffect(() => {
    if (isOpen) {
      setView('sheet');
      setSheetError(null);
      setSheetDragY(0);
      setCameraError(null);
      setAiError(null);
      setCropError(null);
      setIsSaving(false);
      setUploadProgress(0);
      setSourceUrl('');
    } else {
      stopCamera();
    }
  }, [isOpen, stopCamera]);

  // Cleanup camera on unmount
  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const enterCropWithSource = useCallback((imgUrl: string) => {
    stopCamera();
    setSourceUrl(imgUrl);
    setZoom(1.08);
    setOffsetX(0);
    setOffsetY(0);
    setRotation(0);
    setCropError(null);
    setIsSaving(false);
    setUploadProgress(0);
    setView('crop');
  }, [stopCamera]);

  // Load natural dimensions whenever sourceUrl enters cropper
  useEffect(() => {
    if (view !== 'crop' || !sourceUrl) return;
    let cancelled = false;
    const img = new Image();
    if (/^https?:\/\//i.test(sourceUrl)) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      if (cancelled) return;
      setNaturalSize({
        w: img.naturalWidth || 512,
        h: img.naturalHeight || 512
      });
    };
    img.src = sourceUrl;
    return () => {
      cancelled = true;
    };
  }, [view, sourceUrl]);

  // Camera stream startup
  const startCamera = useCallback(
    async (facing: 'user' | 'environment') => {
      stopCamera();
      setCameraError(null);
      setCameraLoading(true);

      const res = await requestCameraVideoOnlyStream({
        facingMode: facing,
        preferExactFacing: false
      });

      setCameraLoading(false);
      if (!res.stream) {
        setCameraError({
          title: res.errorTitle || 'Camera Unavailable',
          message: res.errorMessage || 'Could not access your camera.'
        });
        return;
      }

      cameraStreamRef.current = res.stream;
      setCameraReady(true);
      requestAnimationFrame(() => {
        if (videoPreviewRef.current && cameraStreamRef.current) {
          videoPreviewRef.current.srcObject = cameraStreamRef.current;
          videoPreviewRef.current.play().catch(() => {});
        }
      });
    },
    [stopCamera]
  );

  const handleSelectCamera = () => {
    setSheetError(null);
    setView('camera');
    startCamera(cameraFacing);
  };

  const handleCaptureCameraFrame = () => {
    const vid = videoPreviewRef.current;
    if (!vid || !vid.videoWidth || !vid.videoHeight) return;

    const canvas = document.createElement('canvas');
    canvas.width = vid.videoWidth;
    canvas.height = vid.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (cameraFacing === 'user') {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.94);
    enterCropWithSource(dataUrl);
  };

  const handleSelectGallery = async () => {
    setSheetError(null);
    const perm = await requestDeviceMediaLibraryPermission();
    if (perm.status === 'denied') {
      setSheetError(perm.errorMessage || 'Please allow Photos access in your device settings.');
      if (perm.canOpenNativeSettings) {
        openDeviceMediaSettingsGuidance();
      }
      return;
    }
    fileInputRef.current?.click();
  };

  const handleFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.toLowerCase().startsWith('image/')) {
      setSheetError('Please choose an image file (JPG, PNG, or WebP).');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setSheetError('Selected photo must be 15 MB or smaller.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        enterCropWithSource(reader.result);
      }
    };
    reader.onerror = () => {
      setSheetError('Could not read the selected image. Please try another file.');
    };
    reader.readAsDataURL(file);
  };

  const handleOpenAiImages = () => {
    setSheetError(null);
    if (!currentUser || currentUser.uid.startsWith('guest_')) {
      onClose();
      openAuthModal('login');
      return;
    }
    setAiError(null);
    setAiUseCurrentAsBase(false);
    setView('ai');
  };

  const handleGenerateAiAvatar = async () => {
    const trimmedPrompt = aiPrompt.trim();
    if (!trimmedPrompt && !aiUseCurrentAsBase) {
      setAiError('Please describe the image you want to create.');
      return;
    }

    setAiError(null);
    setAiGenerating(true);

    try {
      let referenceImageDataUrl: string | undefined;
      const existingAvatar = sanitizePhotoSource(initialImageUrl);

      if (aiUseCurrentAsBase && existingAvatar) {
        try {
          if (existingAvatar.startsWith('data:image/')) {
            referenceImageDataUrl = existingAvatar;
          } else {
            const resp = await fetch(existingAvatar);
            const blob = await resp.blob();
            referenceImageDataUrl = await new Promise<string>((resolve, reject) => {
              const r = new FileReader();
              r.onload = () => (typeof r.result === 'string' ? resolve(r.result) : reject(new Error('Read failed')));
              r.onerror = () => reject(new Error('Read failed'));
              r.readAsDataURL(blob);
            });
          }
        } catch {
          referenceImageDataUrl = undefined;
        }
      }

      if (!trimmedPrompt && !referenceImageDataUrl) {
        throw new Error('Please describe the image you want to create.');
      }

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authSessionToken) {
        headers['Authorization'] = `Bearer ${authSessionToken}`;
      }

      const res = await fetch('/api/profile/ai-avatar', {
        method: 'POST',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify({
          prompt: trimmedPrompt,
          referenceImageDataUrl
        })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.imageDataUrl) {
        throw new Error(data?.error || 'Could not generate AI profile picture. Please try again.');
      }

      setAiCandidates((prev) => [data.imageDataUrl, ...prev].slice(0, 8));
      setSelectedAiImage(data.imageDataUrl);
    } catch (err: any) {
      setAiError(err?.message || 'AI image generation failed.');
    } finally {
      setAiGenerating(false);
    }
  };

  // Cropper gesture handlers (single-finger pan + two-finger pinch zoom)
  const handlePointerDown = (e: React.PointerEvent) => {
    if (!sourceUrl) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchBaseRef.current = { dist: Math.max(10, dist), zoom };
      dragStateRef.current.dragging = false;
      return;
    }

    if (activePointersRef.current.size === 1) {
      pinchBaseRef.current = null;
      dragStateRef.current = {
        dragging: true,
        startX: e.clientX,
        startY: e.clientY,
        origOffsetX: offsetX,
        origOffsetY: offsetY
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (activePointersRef.current.size === 2 && pinchBaseRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const nextZoom = Math.max(1, Math.min(3, Number((pinchBaseRef.current.zoom * (dist / pinchBaseRef.current.dist)).toFixed(2))));
      setZoom(nextZoom);
      return;
    }

    if (!dragStateRef.current.dragging || !cropBoxRef.current) return;
    const rect = cropBoxRef.current.getBoundingClientRect();
    const scaleShift = Math.max(80, rect.width * MAX_SHIFT_RATIO);
    const dx = (e.clientX - dragStateRef.current.startX) / scaleShift;
    const dy = (e.clientY - dragStateRef.current.startY) / scaleShift;
    setOffsetX(Math.max(-1, Math.min(1, dragStateRef.current.origOffsetX + dx)));
    setOffsetY(Math.max(-1, Math.min(1, dragStateRef.current.origOffsetY + dy)));
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchBaseRef.current = null;
    }
    if (dragStateRef.current.dragging && activePointersRef.current.size === 0) {
      dragStateRef.current.dragging = false;
    }
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
  };

  const handleSaveCroppedPhoto = async () => {
    if (!sourceUrl) return;
    setIsSaving(true);
    setCropError(null);
    setUploadProgress(15);

    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        if (/^https?:\/\//i.test(sourceUrl)) {
          image.crossOrigin = 'anonymous';
        }
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error('Could not process selected photo. Try choosing another photo.'));
        image.src = sourceUrl;
      });

      const outSize = 512;
      const canvas = document.createElement('canvas');
      canvas.width = outSize;
      canvas.height = outSize;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Image processing unavailable.');

      drawCroppedAvatar(ctx, img, outSize, zoom, offsetX, offsetY, rotation);

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Failed to encode profile picture.'))),
          'image/jpeg',
          0.92
        );
      });

      const prefix = `avatar_${currentUser?.uid || 'user'}_${Date.now()}`;
      const persistedUrl = await uploadCreatorMedia(blob, prefix, 'jpg', (pct) => {
        setUploadProgress(pct);
      });

      setUploadProgress(100);
      onSaved(persistedUrl, 'circle');
      onClose();
    } catch (err: any) {
      setCropError(err?.message || 'Could not save profile picture. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmRemove = () => {
    onRemoved?.();
    onClose();
  };

  // Drag handle down-to-dismiss gesture for the bottom sheet
  const handleSheetHandlePointerDown = (e: React.PointerEvent) => {
    if (view !== 'sheet') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    sheetDragStartRef.current = e.clientY;
  };

  const handleSheetHandlePointerMove = (e: React.PointerEvent) => {
    if (sheetDragStartRef.current === null || view !== 'sheet') return;
    const dy = Math.max(0, e.clientY - sheetDragStartRef.current);
    setSheetDragY(dy);
  };

  const handleSheetHandlePointerUp = (e: React.PointerEvent) => {
    if (sheetDragStartRef.current === null) return;
    const dy = e.clientY - sheetDragStartRef.current;
    sheetDragStartRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
    if (dy > 90) {
      onClose();
    } else {
      setSheetDragY(0);
    }
  };

  const maxShiftCss = CROP_BOX_SIZE * MAX_SHIFT_RATIO;
  const baseScaleCss = Math.max(
    CROP_BOX_SIZE / Math.max(1, naturalSize.w),
    CROP_BOX_SIZE / Math.max(1, naturalSize.h)
  );
  const imgDisplayW = naturalSize.w * baseScaleCss;
  const imgDisplayH = naturalSize.h * baseScaleCss;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="creatorx-profile-photo-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.2 }}
          className="fixed inset-0 z-[70] bg-black/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 select-none"
          onClick={() => {
            stopCamera();
            onClose();
          }}
        >
          {/* Hidden device pickers */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/*"
            onChange={handleFilePicked}
            className="hidden"
          />
          <input
            ref={nativeCameraInputRef}
            type="file"
            accept="image/*"
            capture="user"
            onChange={handleFilePicked}
            className="hidden"
          />

          <motion.div
            key="creatorx-profile-photo-sheet"
            role="dialog"
            aria-modal="true"
            aria-label="Profile picture"
            initial={shouldReduceMotion ? { opacity: 0 } : { y: '100%' }}
            animate={shouldReduceMotion ? { opacity: 1 } : { y: sheetDragY }}
            exit={shouldReduceMotion ? { opacity: 0 } : { y: '100%' }}
            transition={{
              duration: shouldReduceMotion ? 0 : 0.28,
              ease: [0.16, 1, 0.3, 1]
            }}
            className="w-full max-w-md bg-white text-black rounded-t-[28px] sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            {/* ============================================================== */}
            {/* VIEW 1: PRIMARY BOTTOM SHEET (WhatsApp/TikTok inspired, CX DNA)*/}
            {/* ============================================================== */}
            {view === 'sheet' && (
              <div className="flex flex-col">
                {/* Drag Handle */}
                <div
                  onPointerDown={handleSheetHandlePointerDown}
                  onPointerMove={handleSheetHandlePointerMove}
                  onPointerUp={handleSheetHandlePointerUp}
                  onPointerCancel={handleSheetHandlePointerUp}
                  className="pt-3 pb-1 flex justify-center cursor-grab active:cursor-grabbing touch-none"
                >
                  <span className="w-10 h-1.5 rounded-full bg-neutral-300" />
                </div>

                {/* Sheet Header: Close (Left) | Title (Center) | Delete (Right) */}
                <header className="px-4 h-12 flex items-center justify-between gap-2 border-b border-neutral-100">
                  <button
                    type="button"
                    onClick={onClose}
                    className="w-11 h-11 min-w-[44px] min-h-[44px] -ml-1.5 rounded-full text-black hover:bg-neutral-100 flex items-center justify-center transition-colors cursor-pointer"
                    aria-label="Close"
                    title="Close"
                  >
                    <X className="w-5 h-5 stroke-[1.75]" />
                  </button>

                  <h2 className="text-[16px] font-semibold tracking-tight text-black">
                    Profile picture
                  </h2>

                  <button
                    type="button"
                    disabled={!hasExistingPhoto}
                    onClick={() => setView('confirm_remove')}
                    className={`w-11 h-11 min-w-[44px] min-h-[44px] -mr-1.5 rounded-full flex items-center justify-center transition-colors ${
                      hasExistingPhoto
                        ? 'text-red-600 hover:bg-red-50 cursor-pointer'
                        : 'text-neutral-300 cursor-not-allowed'
                    }`}
                    aria-label="Remove profile picture"
                    title={hasExistingPhoto ? 'Remove profile picture' : 'No custom photo to remove'}
                  >
                    <Trash2 className="w-[19px] h-[19px] stroke-[1.75]" />
                  </button>
                </header>

                {sheetError && (
                  <p className="mx-5 mt-3 text-xs font-medium text-red-600 bg-red-50 px-3 py-2 rounded-lg text-center">
                    {sheetError}
                  </p>
                )}

                {/* Clean Natural Menu Rows */}
                <div className="divide-y divide-neutral-100">
                  <button
                    type="button"
                    onClick={handleSelectCamera}
                    className="w-full min-h-[60px] px-5 py-3.5 flex items-center gap-4 text-left hover:bg-neutral-50 active:bg-neutral-100 transition-colors cursor-pointer"
                  >
                    <Camera className="w-5 h-5 text-neutral-900 stroke-[1.75] shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-[15px] font-medium text-black leading-tight">Camera</p>
                      <p className="text-[13px] text-neutral-900 mt-0.5 truncate">Take a new profile picture</p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-neutral-900 stroke-[1.75] shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={handleSelectGallery}
                    className="w-full min-h-[60px] px-5 py-3.5 flex items-center gap-4 text-left hover:bg-neutral-50 active:bg-neutral-100 transition-colors cursor-pointer"
                  >
                    <ImageIcon className="w-5 h-5 text-neutral-900 stroke-[1.75] shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-[15px] font-medium text-black leading-tight">Gallery</p>
                      <p className="text-[13px] text-neutral-900 mt-0.5 truncate">Choose a photo from your device</p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-neutral-900 stroke-[1.75] shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={handleOpenAiImages}
                    className="w-full min-h-[60px] px-5 py-3.5 flex items-center gap-4 text-left hover:bg-neutral-50 active:bg-neutral-100 transition-colors cursor-pointer"
                  >
                    <Wand2 className="w-5 h-5 text-neutral-900 stroke-[1.75] shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-[15px] font-medium text-black leading-tight">AI Images</p>
                      <p className="text-[13px] text-neutral-900 mt-0.5 truncate">Create a custom AI profile picture</p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-neutral-900 stroke-[1.75] shrink-0" />
                  </button>
                </div>

                {hasExistingPhoto ? (
                  <div className="border-t border-neutral-100 px-5 py-3 pb-5 flex justify-center">
                    <button
                      type="button"
                      onClick={() => enterCropWithSource(sanitizePhotoSource(initialImageUrl))}
                      className="min-h-[44px] px-4 text-[13px] font-medium text-blue-600 hover:text-blue-700 cursor-pointer"
                    >
                      Reposition current photo
                    </button>
                  </div>
                ) : (
                  <div className="h-3" />
                )}
              </div>
            )}

            {/* ============================================================== */}
            {/* VIEW 2: REMOVE CONFIRMATION STEP                               */}
            {/* ============================================================== */}
            {view === 'confirm_remove' && (
              <div className="flex flex-col">
                <div className="pt-3 pb-1 flex justify-center">
                  <span className="w-10 h-1.5 rounded-full bg-neutral-300" />
                </div>

                <header className="px-4 h-12 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setView('sheet')}
                    className="w-11 h-11 min-w-[44px] min-h-[44px] -ml-1.5 rounded-full text-black hover:bg-neutral-100 flex items-center justify-center cursor-pointer"
                    aria-label="Back"
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                  <h2 className="text-[16px] font-semibold tracking-tight text-black">Remove profile picture</h2>
                  <div className="w-11" />
                </header>

                <div className="px-6 pt-3 pb-6 flex flex-col items-center text-center space-y-4">
                  <img
                    src={sanitizePhotoSource(initialImageUrl) || '/avatar-default.svg'}
                    alt="Current profile picture"
                    className="w-20 h-20 rounded-full object-cover bg-neutral-100 border border-neutral-200"
                  />
                  <div className="space-y-1.5 max-w-xs">
                    <p className="text-sm font-semibold text-black">Remove your current photo?</p>
                    <p className="text-xs text-neutral-900 leading-relaxed">
                      Your Creator X profile will return to the default avatar across your videos, comments, and chats.
                    </p>
                  </div>
                  <div className="w-full flex items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setView('sheet')}
                      className="flex-1 min-h-[44px] rounded-xl bg-neutral-100 hover:bg-neutral-200 text-xs font-semibold text-black transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmRemove}
                      className="flex-1 min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 text-xs font-semibold text-white transition-colors cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* ============================================================== */}
            {/* VIEW 3: CAMERA CAPTURE VIEW                                    */}
            {/* ============================================================== */}
            {view === 'camera' && (
              <div className="flex flex-col">
                <header className="px-4 min-h-[56px] border-b border-neutral-100 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      stopCamera();
                      setView('sheet');
                    }}
                    className="w-11 h-11 min-w-[44px] min-h-[44px] -ml-1.5 rounded-full text-black hover:bg-neutral-100 flex items-center justify-center cursor-pointer"
                    aria-label="Back"
                  >
                    <ArrowLeft className="w-5 h-5 stroke-[1.75]" />
                  </button>
                  <h2 className="text-[16px] font-semibold tracking-tight text-black">Take photo</h2>
                  <button
                    type="button"
                    disabled={!cameraReady}
                    onClick={() => {
                      const nextFacing = cameraFacing === 'user' ? 'environment' : 'user';
                      setCameraFacing(nextFacing);
                      startCamera(nextFacing);
                    }}
                    className="w-11 h-11 min-w-[44px] min-h-[44px] -mr-1.5 rounded-full text-black hover:bg-neutral-100 disabled:opacity-35 flex items-center justify-center cursor-pointer"
                    aria-label="Flip camera"
                    title="Switch camera"
                  >
                    <SwitchCamera className="w-5 h-5 stroke-[1.75]" />
                  </button>
                </header>

                <div className="p-5 flex flex-col items-center space-y-5">
                  <div className="relative w-64 h-64 rounded-full overflow-hidden bg-neutral-950 flex items-center justify-center ring-4 ring-blue-600/15">
                    {cameraLoading && (
                      <div className="text-xs font-medium text-white/80">Opening camera...</div>
                    )}
                    {cameraError && (
                      <div className="p-5 text-center space-y-1.5">
                        <p className="text-xs font-semibold text-white">{cameraError.title}</p>
                        <p className="text-[11px] text-neutral-300 leading-relaxed">{cameraError.message}</p>
                      </div>
                    )}
                    <video
                      ref={videoPreviewRef}
                      autoPlay
                      playsInline
                      muted
                      className={`w-full h-full object-cover ${cameraReady ? 'block' : 'hidden'} ${
                        cameraFacing === 'user' ? '-scale-x-100' : ''
                      }`}
                    />
                  </div>

                  {cameraError ? (
                    <div className="w-full space-y-2">
                      <button
                        type="button"
                        onClick={() => startCamera(cameraFacing)}
                        className="w-full min-h-[44px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <RefreshCw className="w-4 h-4 stroke-[1.75]" />
                        <span>Retry camera</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => nativeCameraInputRef.current?.click()}
                        className="w-full min-h-[44px] rounded-xl bg-neutral-100 hover:bg-neutral-200 text-black text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Camera className="w-4 h-4 stroke-[1.75]" />
                        <span>Open device camera app</span>
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-2">
                      <button
                        type="button"
                        disabled={!cameraReady}
                        onClick={handleCaptureCameraFrame}
                        className="w-16 h-16 rounded-full border-4 border-blue-600 p-1 flex items-center justify-center disabled:opacity-40 cursor-pointer active:scale-95 transition-transform"
                        aria-label="Capture photo"
                      >
                        <span className="w-full h-full rounded-full bg-blue-600 block" />
                      </button>
                      <span className="text-[11px] text-neutral-900">Center your face inside the circle</span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ============================================================== */}
            {/* VIEW 4: AI PROFILE PICTURE STUDIO (Gemini image generation)    */}
            {/* ============================================================== */}
            {view === 'ai' && (
              <div className="flex flex-col max-h-[88vh]">
                <header className="px-4 min-h-[56px] border-b border-neutral-100 flex items-center justify-between gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setView('sheet')}
                    className="w-11 h-11 min-w-[44px] min-h-[44px] -ml-1.5 rounded-full text-black hover:bg-neutral-100 flex items-center justify-center cursor-pointer"
                    aria-label="Back"
                  >
                    <ArrowLeft className="w-5 h-5 stroke-[1.75]" />
                  </button>
                  <h2 className="text-[16px] font-semibold tracking-tight text-black">AI profile picture</h2>
                  <div className="w-11" />
                </header>

                <div className="px-5 py-5 space-y-5 overflow-y-auto overflow-x-hidden">
                  <div className="space-y-2">
                    <label htmlFor="cx_ai_avatar_prompt" className="block text-[13px] font-medium text-neutral-900">
                      Describe your portrait
                    </label>
                    <textarea
                      id="cx_ai_avatar_prompt"
                      rows={4}
                      maxLength={500}
                      value={aiPrompt}
                      onChange={(e) => setAiPrompt(e.target.value)}
                      placeholder="Describe the image you want to create..."
                      className="w-full px-0 py-2.5 text-[15px] leading-relaxed text-black placeholder-neutral-400 bg-transparent border-0 border-b border-neutral-200 rounded-none focus:outline-none focus:border-blue-600 resize-none transition-colors"
                    />
                  </div>

                  {hasExistingPhoto && (
                    <label className="flex items-center justify-between gap-3 py-2 border-b border-neutral-100 cursor-pointer min-h-[44px]">
                      <span className="text-[13px] font-medium text-neutral-900">
                        Restyle my current profile photo
                      </span>
                      <input
                        type="checkbox"
                        checked={aiUseCurrentAsBase}
                        onChange={(e) => setAiUseCurrentAsBase(e.target.checked)}
                        className="w-4 h-4 accent-blue-600 cursor-pointer shrink-0"
                      />
                    </label>
                  )}

                  <div className="pt-1">
                    <button
                      type="button"
                      disabled={aiGenerating}
                      onClick={handleGenerateAiAvatar}
                      className="w-full min-h-[44px] rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-[13px] font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                    >
                      <Wand2 className="w-4 h-4 stroke-[1.75]" />
                      <span>{aiGenerating ? 'Generating portrait...' : 'Generate AI picture'}</span>
                    </button>
                  </div>

                  {aiError && (
                    <p className="text-xs font-medium text-red-600 bg-red-50 px-3 py-2 rounded-lg leading-relaxed">
                      {aiError}
                    </p>
                  )}

                  {aiCandidates.length > 0 && (
                    <div className="space-y-3 pt-2 border-t border-neutral-100">
                      <div className="flex items-center justify-between">
                        <span className="text-[13px] font-medium text-neutral-900">Generated previews</span>
                        <span className="text-xs text-neutral-900">Tap to crop &amp; save</span>
                      </div>

                      <div className="grid grid-cols-3 gap-3.5">
                        {aiCandidates.map((imgUrl, idx) => {
                          const isSelected = selectedAiImage === imgUrl;
                          return (
                            <button
                              key={`${idx}-${imgUrl.slice(0, 32)}`}
                              type="button"
                              onClick={() => {
                                setSelectedAiImage(imgUrl);
                                enterCropWithSource(imgUrl);
                              }}
                              className={`relative aspect-square rounded-full overflow-hidden bg-neutral-100 cursor-pointer transition-transform active:scale-95 ${
                                isSelected ? 'ring-2 ring-blue-600 ring-offset-2' : 'ring-1 ring-neutral-200'
                              }`}
                            >
                              <img
                                src={imgUrl}
                                alt={`AI portrait option ${idx + 1}`}
                                className="w-full h-full object-cover"
                              />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ============================================================== */}
            {/* VIEW 5: CIRCULAR IMAGE CROP, REPOSITION & ZOOM EDITOR          */}
            {/* ============================================================== */}
            {view === 'crop' && (
              <div className="flex flex-col max-h-[92vh] bg-white">
                {/* Clean Header: Cancel | Move and Scale | Save */}
                <header className="px-4 h-14 border-b border-neutral-100 flex items-center justify-between gap-2 shrink-0 bg-white">
                  <button
                    type="button"
                    onClick={() => setView('sheet')}
                    disabled={isSaving}
                    className="w-11 h-11 min-w-[44px] min-h-[44px] -ml-1.5 flex items-center justify-center text-neutral-900 hover:text-black rounded-full transition-colors cursor-pointer disabled:opacity-40"
                    aria-label="Cancel"
                  >
                    <X className="w-5 h-5 stroke-[1.75]" />
                  </button>

                  <h2 className="text-[16px] font-semibold tracking-tight text-black truncate">
                    Move and scale
                  </h2>

                  <button
                    type="button"
                    onClick={handleSaveCroppedPhoto}
                    disabled={isSaving || !sourceUrl}
                    className="px-4 min-h-[36px] bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    <span>{isSaving ? 'Saving...' : 'Save'}</span>
                  </button>
                </header>

                <div className="p-6 space-y-6 overflow-y-auto overflow-x-hidden bg-white">
                  {/* Circular Crop Viewport (Clean White Surrounding, No Excessive Boxes) */}
                  <div className="flex flex-col items-center gap-3">
                    <div
                      ref={cropBoxRef}
                      onPointerDown={handlePointerDown}
                      onPointerMove={handlePointerMove}
                      onPointerUp={handlePointerUp}
                      onPointerCancel={handlePointerUp}
                      style={{ width: `${CROP_BOX_SIZE}px`, height: `${CROP_BOX_SIZE}px` }}
                      className="relative rounded-full overflow-hidden bg-black touch-none cursor-grab active:cursor-grabbing flex items-center justify-center shrink-0 shadow-sm"
                    >
                      {sourceUrl && (
                        <img
                          src={sourceUrl}
                          alt="Profile photo crop preview"
                          draggable={false}
                          crossOrigin={/^https?:\/\//i.test(sourceUrl) ? 'anonymous' : undefined}
                          className="pointer-events-none select-none max-w-none shrink-0"
                          style={{
                            width: `${imgDisplayW}px`,
                            height: `${imgDisplayH}px`,
                            transform: `translate(${offsetX * maxShiftCss}px, ${offsetY * maxShiftCss}px) rotate(${rotation}deg) scale(${zoom})`,
                            transformOrigin: 'center center'
                          }}
                        />
                      )}

                      {/* Circular Crop Guide (White Border Overlay with Dark Vignette) */}
                      <div
                        className="absolute inset-0 pointer-events-none rounded-full"
                        style={{
                          boxShadow: 'inset 0 0 0 999px rgba(0, 0, 0, 0.45)',
                          border: '2px solid rgba(255, 255, 255, 0.95)'
                        }}
                      />
                    </div>

                    <div className="flex items-center gap-1.5 text-[11px] text-neutral-900">
                      <Move className="w-3.5 h-3.5 stroke-[1.75] shrink-0" />
                      <span>Drag to reposition · Pinch or slide to zoom</span>
                    </div>
                  </div>

                  {/* Clean Professional Toolbar (No Gray Rounded Container Boxes) */}
                  <div className="flex items-center justify-between gap-3 px-2 py-1">
                    <button
                      type="button"
                      disabled={!sourceUrl || isSaving}
                      onClick={() => setZoom((z) => Math.max(1, Number((z - 0.15).toFixed(2))))}
                      className="w-10 h-10 min-w-[40px] min-h-[40px] flex items-center justify-center text-neutral-900 hover:text-black hover:bg-neutral-100 rounded-full transition-colors cursor-pointer disabled:opacity-40 shrink-0"
                      aria-label="Zoom out"
                      title="Zoom out"
                    >
                      <ZoomOut className="w-[18px] h-[18px] stroke-[1.75]" />
                    </button>

                    <div className="flex-1 px-2">
                      <input
                        type="range"
                        min={1}
                        max={3}
                        step={0.02}
                        disabled={!sourceUrl || isSaving}
                        value={zoom}
                        onChange={(e) => setZoom(parseFloat(e.target.value))}
                        className="w-full h-1 bg-neutral-200 rounded-full accent-blue-600 cursor-pointer disabled:opacity-40 appearance-none"
                        aria-label="Zoom level"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={!sourceUrl || isSaving}
                      onClick={() => setZoom((z) => Math.min(3, Number((z + 0.15).toFixed(2))))}
                      className="w-10 h-10 min-w-[40px] min-h-[40px] flex items-center justify-center text-neutral-900 hover:text-black hover:bg-neutral-100 rounded-full transition-colors cursor-pointer disabled:opacity-40 shrink-0"
                      aria-label="Zoom in"
                      title="Zoom in"
                    >
                      <ZoomIn className="w-[18px] h-[18px] stroke-[1.75]" />
                    </button>

                    <div className="w-px h-5 bg-neutral-200 shrink-0 mx-0.5" />

                    <button
                      type="button"
                      disabled={!sourceUrl || isSaving}
                      onClick={() => setRotation((r) => (r + 90) % 360)}
                      className="w-10 h-10 min-w-[40px] min-h-[40px] flex items-center justify-center text-neutral-900 hover:text-black hover:bg-neutral-100 rounded-full transition-colors cursor-pointer disabled:opacity-40 shrink-0"
                      title="Rotate 90°"
                      aria-label="Rotate 90 degrees"
                    >
                      <RotateCw className="w-[18px] h-[18px] stroke-[1.75]" />
                    </button>

                    <button
                      type="button"
                      disabled={!sourceUrl || isSaving}
                      onClick={() => {
                        setZoom(1.08);
                        setOffsetX(0);
                        setOffsetY(0);
                        setRotation(0);
                      }}
                      className="w-10 h-10 min-w-[40px] min-h-[40px] flex items-center justify-center text-neutral-900 hover:text-black hover:bg-neutral-100 rounded-full transition-colors cursor-pointer disabled:opacity-40 shrink-0"
                      title="Reset framing"
                      aria-label="Reset crop"
                    >
                      <RotateCcw className="w-[18px] h-[18px] stroke-[1.75]" />
                    </button>
                  </div>

                  {cropError && (
                    <p className="text-xs font-medium text-red-600 bg-red-50 px-3 py-2 rounded-xl text-center">
                      {cropError}
                    </p>
                  )}

                  {isSaving && (
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] font-semibold text-neutral-900 tabular-nums">
                        <span>Updating profile picture...</span>
                        <span>{uploadProgress}%</span>
                      </div>
                      <div className="w-full h-1.5 bg-neutral-200 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-blue-600 transition-all duration-200"
                          style={{ width: `${uploadProgress}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

function drawCroppedAvatar(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  outSize: number,
  zoom: number,
  offsetX: number,
  offsetY: number,
  rotationDeg: number
) {
  ctx.clearRect(0, 0, outSize, outSize);
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, outSize, outSize);

  const maxShift = outSize * MAX_SHIFT_RATIO;
  ctx.translate(outSize / 2 + offsetX * maxShift, outSize / 2 + offsetY * maxShift);
  ctx.rotate((rotationDeg * Math.PI) / 180);

  const srcW = img.naturalWidth || outSize;
  const srcH = img.naturalHeight || outSize;
  const baseScale = Math.max(outSize / Math.max(1, srcW), outSize / Math.max(1, srcH));
  const scale = baseScale * zoom;
  const drawW = srcW * scale;
  const drawH = srcH * scale;

  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();
}
