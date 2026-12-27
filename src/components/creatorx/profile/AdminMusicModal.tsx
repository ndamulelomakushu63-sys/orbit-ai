import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Upload,
  Music,
  Play,
  Pause,
  Check,
  Trash2,
  Edit3,
  Eye,
  EyeOff,
  Star,
  AlertCircle,
  Loader2,
  ShieldCheck,
  Image as ImageIcon,
  Search,
  CheckCircle2,
  XCircle,
  Flag,
  ShieldAlert
} from 'lucide-react';
import { CreatorSound } from '../../../types';
import { useCreatorX } from '../../../services/creatorxState';
import {
  AdminModerationReportRow,
  AdminSupportTicketRow,
  MUSIC_GENRE_OPTIONS,
  adminCreateMusicTrack,
  adminDeleteMusicTrack,
  adminUpdateMusicTrack,
  checkAdminMusicAuth,
  fetchAdminModerationQueue,
  fetchAdminMusicTracks,
  performAdminModerationAction,
  readAudioDurationSeconds,
  uploadMusicAssetFile,
  validateAudioFileClient,
  validateCoverFileClient
} from '../../../services/musicApi';

interface AdminMusicModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type StudioTab = 'upload' | 'catalogue' | 'submissions' | 'moderation';

function formatTime(sec: number): string {
  const safe = Math.max(0, Math.round(sec || 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export const AdminMusicModal: React.FC<AdminMusicModalProps> = ({ isOpen, onClose }) => {
  const { authSessionToken, refreshMusicCatalogue } = useCreatorX();

  const [tab, setTab] = useState<StudioTab>('upload');
  const [adminAuthorized, setAdminAuthorized] = useState<boolean | null>(null);
  const [adminEmail, setAdminEmail] = useState<string | null>(null);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [activePasscode, setActivePasscode] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  // Catalogue & queue state
  const [tracks, setTracks] = useState<CreatorSound[]>([]);
  const [counts, setCounts] = useState({ total: 0, approved: 0, pending: 0, unpublished: 0, rejected: 0 });
  const [loadingTracks, setLoadingTracks] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | 'approved' | 'unpublished' | 'rejected'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [globalSuccess, setGlobalSuccess] = useState<string | null>(null);

  // Content moderation queue state
  const [reports, setReports] = useState<AdminModerationReportRow[]>([]);
  const [supportTickets, setSupportTickets] = useState<AdminSupportTicketRow[]>([]);
  const [moderationWarning, setModerationWarning] = useState<string | null>(null);
  const [loadingModeration, setLoadingModeration] = useState(false);

  // Upload form state
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [genre, setGenre] = useState<string>(MUSIC_GENRE_OPTIONS[0]);
  const [durationSeconds, setDurationSeconds] = useState<number>(30);
  const [description, setDescription] = useState('');
  const [isRecommended, setIsRecommended] = useState(false);
  const [publishImmediately, setPublishImmediately] = useState(true);

  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null);
  const [audioMimeType, setAudioMimeType] = useState<string>('');
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState<string | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [formError, setFormError] = useState<string | null>(null);

  // Pre-publish preview player state
  const [isDraftPlaying, setIsDraftPlaying] = useState(false);
  const [draftCurrentTime, setDraftCurrentTime] = useState(0);
  const [draftDuration, setDraftDuration] = useState(0);
  const draftAudioRef = useRef<HTMLAudioElement | null>(null);

  // Catalogue list audio preview state
  const [playingTrackId, setPlayingTrackId] = useState<string | null>(null);
  const listAudioRef = useRef<HTMLAudioElement | null>(null);

  // Edit track state
  const [editingTrack, setEditingTrack] = useState<CreatorSound | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editArtist, setEditArtist] = useState('');
  const [editGenre, setEditGenre] = useState('');
  const [editDuration, setEditDuration] = useState(30);
  const [editDescription, setEditDescription] = useState('');
  const [editRecommended, setEditRecommended] = useState(false);

  // Reject note prompt state
  const [rejectingTrackId, setRejectingTrackId] = useState<string | null>(null);
  const [rejectNote, setRejectNote] = useState('');

  const audioInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);

  const stopAllAudio = () => {
    if (draftAudioRef.current) {
      draftAudioRef.current.pause();
    }
    if (listAudioRef.current) {
      listAudioRef.current.pause();
    }
    setIsDraftPlaying(false);
    setPlayingTrackId(null);
  };

  useEffect(() => {
    if (!isOpen) {
      stopAllAudio();
      return;
    }
    verifyAndLoad();
    return () => {
      stopAllAudio();
    };
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (audioPreviewUrl && audioPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(audioPreviewUrl);
      }
      if (coverPreviewUrl && coverPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(coverPreviewUrl);
      }
    };
  }, [audioPreviewUrl, coverPreviewUrl]);

  const verifyAndLoad = async (overridePasscode?: string | null) => {
    setAuthError(null);
    const code = overridePasscode !== undefined ? overridePasscode : activePasscode;
    try {
      const status = await checkAdminMusicAuth({
        authToken: authSessionToken,
        adminPasscode: code
      });
      setAdminAuthorized(status.isAdmin);
      setAdminEmail(status.email);
      if (status.isAdmin) {
        await Promise.all([loadAdminTracks(code), loadModerationQueue(code)]);
      }
    } catch {
      setAdminAuthorized(false);
    }
  };

  const loadModerationQueue = async (overridePasscode?: string | null) => {
    setLoadingModeration(true);
    try {
      const code = overridePasscode !== undefined ? overridePasscode : activePasscode;
      const res = await fetchAdminModerationQueue({
        authToken: authSessionToken,
        adminPasscode: code
      });
      setReports(res.reports);
      setSupportTickets(res.supportTickets);
      setModerationWarning(res.warning);
    } catch {
      // Keep non-blocking if music tabs remain accessible
    } finally {
      setLoadingModeration(false);
    }
  };

  const loadAdminTracks = async (overridePasscode?: string | null) => {
    setLoadingTracks(true);
    setGlobalError(null);
    try {
      const code = overridePasscode !== undefined ? overridePasscode : activePasscode;
      const res = await fetchAdminMusicTracks({
        authToken: authSessionToken,
        adminPasscode: code
      });
      setTracks(res.tracks);
      setCounts(res.counts);
    } catch (err: any) {
      setGlobalError(err?.message || 'Could not load music catalogue.');
    } finally {
      setLoadingTracks(false);
    }
  };

  const handlePasscodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = passcodeInput.trim();
    if (!trimmed) return;
    setActivePasscode(trimmed);
    const status = await checkAdminMusicAuth({
      authToken: authSessionToken,
      adminPasscode: trimmed
    });
    if (!status.isAdmin) {
      setActivePasscode(null);
      setAuthError('Invalid administrator authorization passcode.');
      return;
    }
    setAdminAuthorized(true);
    await Promise.all([loadAdminTracks(trimmed), loadModerationQueue(trimmed)]);
  };

  const handleAudioPicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (audioInputRef.current) audioInputRef.current.value = '';
    if (!file) return;

    const validationErr = validateAudioFileClient(file);
    if (validationErr) {
      setFormError(validationErr);
      return;
    }

    stopAllAudio();
    if (audioPreviewUrl?.startsWith('blob:')) URL.revokeObjectURL(audioPreviewUrl);

    const objUrl = URL.createObjectURL(file);
    setFormError(null);
    setAudioFile(file);
    setAudioPreviewUrl(objUrl);
    setAudioMimeType(file.type || '');
    setDraftCurrentTime(0);

    if (!title.trim()) {
      const cleanName = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
      if (cleanName) setTitle(cleanName);
    }

    const detectedDur = await readAudioDurationSeconds(objUrl);
    setDurationSeconds(detectedDur);
    setDraftDuration(detectedDur);
  };

  const handleCoverPicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (coverInputRef.current) coverInputRef.current.value = '';
    if (!file) return;

    const validationErr = validateCoverFileClient(file);
    if (validationErr) {
      setFormError(validationErr);
      return;
    }

    if (coverPreviewUrl?.startsWith('blob:')) URL.revokeObjectURL(coverPreviewUrl);
    setFormError(null);
    setCoverFile(file);
    setCoverPreviewUrl(URL.createObjectURL(file));
  };

  const toggleDraftPreview = async () => {
    if (!audioPreviewUrl || !draftAudioRef.current) return;
    setFormError(null);
    if (listAudioRef.current) {
      listAudioRef.current.pause();
      setPlayingTrackId(null);
    }
    const el = draftAudioRef.current;
    if (isDraftPlaying) {
      el.pause();
      setIsDraftPlaying(false);
    } else {
      try {
        await el.play();
        setIsDraftPlaying(true);
      } catch {
        setFormError('Could not play audio preview in this browser.');
      }
    }
  };

  const handlePublishTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setGlobalSuccess(null);

    if (!audioFile) {
      setFormError('Please select an MP3, WAV, M4A, or OGG audio file.');
      return;
    }
    if (!title.trim()) {
      setFormError('Please enter a song title.');
      return;
    }
    if (!artist.trim()) {
      setFormError('Please enter an artist name.');
      return;
    }

    setIsSubmitting(true);
    setUploadPct(5);
    stopAllAudio();

    try {
      const uploadedAudio = await uploadMusicAssetFile(audioFile, 'audio', {
        authToken: authSessionToken,
        adminPasscode: activePasscode,
        onProgress: (pct) => setUploadPct(Math.round(pct * 0.75))
      });

      let uploadedCoverUrl: string | undefined;
      if (coverFile) {
        const uploadedCover = await uploadMusicAssetFile(coverFile, 'cover', {
          authToken: authSessionToken,
          adminPasscode: activePasscode,
          onProgress: (pct) => setUploadPct(75 + Math.round(pct * 0.15))
        });
        uploadedCoverUrl = uploadedCover.url;
      }

      setUploadPct(92);
      const created = await adminCreateMusicTrack(
        {
          title: title.trim(),
          artist: artist.trim(),
          genre,
          description: description.trim(),
          durationSeconds: Math.max(1, Math.round(Number(durationSeconds || 30))),
          audioUrl: uploadedAudio.url,
          coverUrl: uploadedCoverUrl,
          mimeType: uploadedAudio.mimeType || audioMimeType,
          fileSizeBytes: uploadedAudio.size || audioFile.size,
          isRecommended,
          publishImmediately
        },
        { authToken: authSessionToken, adminPasscode: activePasscode }
      );

      setUploadPct(100);
      setGlobalSuccess(
        publishImmediately
          ? `"${created.title}" published to Creator X Music Discovery.`
          : `"${created.title}" saved as unpublished draft.`
      );

      // Reset form cleanly
      setTitle('');
      setArtist('');
      setDescription('');
      setDurationSeconds(30);
      setIsRecommended(false);
      setPublishImmediately(true);
      if (audioPreviewUrl?.startsWith('blob:')) URL.revokeObjectURL(audioPreviewUrl);
      if (coverPreviewUrl?.startsWith('blob:')) URL.revokeObjectURL(coverPreviewUrl);
      setAudioFile(null);
      setAudioPreviewUrl(null);
      setCoverFile(null);
      setCoverPreviewUrl(null);

      await loadAdminTracks();
      await refreshMusicCatalogue();
      setTab('catalogue');
    } catch (err: any) {
      setFormError(err?.message || 'Failed to upload music track.');
    } finally {
      setIsSubmitting(false);
      setUploadPct(0);
    }
  };

  const toggleListTrackPreview = async (track: CreatorSound) => {
    setGlobalError(null);
    if (draftAudioRef.current) {
      draftAudioRef.current.pause();
      setIsDraftPlaying(false);
    }
    if (!track.audioUrl) return;
    if (playingTrackId === track.id) {
      listAudioRef.current?.pause();
      setPlayingTrackId(null);
      return;
    }

    if (!listAudioRef.current) {
      listAudioRef.current = new Audio();
    }
    const el = listAudioRef.current;
    el.pause();
    el.src = track.audioUrl;
    el.currentTime = 0;
    el.onended = () => setPlayingTrackId(null);
    el.onerror = () => {
      setPlayingTrackId(null);
      setGlobalError(`Unable to stream "${track.title}".`);
    };
    setPlayingTrackId(track.id);
    try {
      await el.play();
    } catch {
      setPlayingTrackId(null);
    }
  };

  const handleStatusChange = async (
    track: CreatorSound,
    status: 'approved' | 'unpublished' | 'rejected',
    moderationNote?: string
  ) => {
    setActionBusyId(track.id);
    setGlobalError(null);
    setGlobalSuccess(null);
    try {
      await adminUpdateMusicTrack(
        track.id,
        { status, ...(moderationNote !== undefined ? { moderationNote } : {}) },
        { authToken: authSessionToken, adminPasscode: activePasscode }
      );
      setRejectingTrackId(null);
      setRejectNote('');
      await loadAdminTracks();
      await refreshMusicCatalogue();
      setGlobalSuccess(
        status === 'approved'
          ? `"${track.title}" is now live in Creator X Music Discovery.`
          : status === 'unpublished'
          ? `"${track.title}" has been unpublished.`
          : `"${track.title}" submission was rejected.`
      );
    } catch (err: any) {
      setGlobalError(err?.message || 'Action failed.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleToggleRecommended = async (track: CreatorSound) => {
    setActionBusyId(track.id);
    setGlobalError(null);
    try {
      await adminUpdateMusicTrack(
        track.id,
        { isRecommended: !track.isRecommended },
        { authToken: authSessionToken, adminPasscode: activePasscode }
      );
      await loadAdminTracks();
      await refreshMusicCatalogue();
    } catch (err: any) {
      setGlobalError(err?.message || 'Could not update recommendation flag.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleDeleteTrack = async (track: CreatorSound) => {
    setActionBusyId(track.id);
    setGlobalError(null);
    setGlobalSuccess(null);
    try {
      if (playingTrackId === track.id) {
        listAudioRef.current?.pause();
        setPlayingTrackId(null);
      }
      await adminDeleteMusicTrack(track.id, {
        authToken: authSessionToken,
        adminPasscode: activePasscode
      });
      await loadAdminTracks();
      await refreshMusicCatalogue();
      setGlobalSuccess(`Removed "${track.title}" permanently.`);
    } catch (err: any) {
      setGlobalError(err?.message || 'Failed to delete track.');
    } finally {
      setActionBusyId(null);
    }
  };

  const openEditTrack = (track: CreatorSound) => {
    setEditingTrack(track);
    setEditTitle(track.title);
    setEditArtist(track.artist);
    setEditGenre(track.genre || 'Other');
    setEditDuration(track.durationSeconds || 30);
    setEditDescription(track.description || '');
    setEditRecommended(Boolean(track.isRecommended));
  };

  const handleSaveEditTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTrack) return;
    setActionBusyId(editingTrack.id);
    setGlobalError(null);
    try {
      await adminUpdateMusicTrack(
        editingTrack.id,
        {
          title: editTitle.trim(),
          artist: editArtist.trim(),
          genre: editGenre,
          durationSeconds: Math.max(1, Math.round(Number(editDuration || 30))),
          description: editDescription.trim(),
          isRecommended: editRecommended
        },
        { authToken: authSessionToken, adminPasscode: activePasscode }
      );
      setEditingTrack(null);
      await loadAdminTracks();
      await refreshMusicCatalogue();
      setGlobalSuccess('Track metadata updated.');
    } catch (err: any) {
      setGlobalError(err?.message || 'Failed to save track changes.');
    } finally {
      setActionBusyId(null);
    }
  };

  if (!isOpen) return null;

  const catalogueItems = tracks.filter((t) => {
    if (t.status === 'pending') return false;
    if (statusFilter !== 'all' && t.status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      return (
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        (t.genre || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const pendingSubmissions = tracks.filter((t) => t.status === 'pending');
  const pendingReportsCount = reports.filter((r) => (r.status || 'pending') === 'pending').length;

  const handleModerationAction = async (payload: {
    action: 'resolve_report' | 'dismiss_report' | 'remove_video' | 'delete_comment' | 'resolve_ticket';
    reportId?: string;
    targetType?: string;
    targetId?: string;
    ticketId?: string;
  }) => {
    const busyKey = payload.reportId || payload.targetId || payload.ticketId || 'mod';
    setActionBusyId(busyKey);
    setGlobalError(null);
    setGlobalSuccess(null);
    try {
      const msg = await performAdminModerationAction(payload, {
        authToken: authSessionToken,
        adminPasscode: activePasscode
      });
      setGlobalSuccess(msg);
      await loadModerationQueue();
    } catch (err: any) {
      setGlobalError(err?.message || 'Moderation action failed.');
    } finally {
      setActionBusyId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 select-none"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white text-black rounded-t-2xl sm:rounded-2xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden font-sans"
        onClick={(e) => e.stopPropagation()}
      >
        <input
          ref={audioInputRef}
          type="file"
          accept=".mp3,.wav,.m4a,.ogg,audio/mpeg,audio/wav,audio/mp4,audio/ogg"
          onChange={handleAudioPicked}
          className="hidden"
        />
        <input
          ref={coverInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handleCoverPicked}
          className="hidden"
        />

        {/* Header */}
        <div className="px-6 py-4 border-b border-neutral-100 flex items-center justify-between shrink-0 bg-white">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-neutral-900 stroke-[1.75] shrink-0" />
            <div>
              <h2 className="text-base sm:text-lg font-semibold tracking-tight text-black">
                CREATOR <span className="text-red-600">X</span> Music Studio
              </h2>
              <p className="text-xs font-normal text-neutral-900 mt-0.5">
                {adminEmail ? `Admin · ${adminEmail}` : 'Official Catalogue & Moderation'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-11 h-11 min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-neutral-900 hover:text-black rounded-full hover:bg-neutral-100 transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Admin Authorization Gate (Only shown if not yet verified server-side) */}
        {adminAuthorized === null ? (
          <div className="py-16 flex flex-col items-center justify-center gap-2 text-neutral-900">
            <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
            <span className="text-xs">Verifying administrator permissions...</span>
          </div>
        ) : !adminAuthorized ? (
          <form onSubmit={handlePasscodeSubmit} className="p-6 max-w-md mx-auto w-full space-y-5">
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-black">Administrator Authorization Required</h3>
              <p className="text-xs text-neutral-900 leading-relaxed">
                Sign in with an authorized Creator X administrator account or enter the server admin passcode.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-black mb-1.5">Admin Passcode</label>
              <input
                type="password"
                required
                value={passcodeInput}
                onChange={(e) => setPasscodeInput(e.target.value)}
                placeholder="Enter administrator passcode"
                className="w-full px-3.5 py-2.5 text-sm border border-neutral-200 rounded-xl focus:outline-none focus:border-blue-600"
              />
            </div>

            {authError && (
              <div className="p-3 rounded-xl bg-red-50 text-xs text-red-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{authError}</span>
              </div>
            )}

            <button
              type="submit"
              className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl cursor-pointer transition-colors"
            >
              Verify Administrator Access
            </button>
          </form>
        ) : (
          <>
            {/* Navigation Tabs */}
            <div className="px-6 border-b border-neutral-100 flex items-center gap-6 shrink-0 bg-white overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => setTab('upload')}
                className={`py-3 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  tab === 'upload' ? 'border-blue-600 text-blue-600' : 'border-transparent text-neutral-900 hover:text-black font-medium'
                }`}
              >
                Upload Music
              </button>
              <button
                type="button"
                onClick={() => setTab('catalogue')}
                className={`py-3 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  tab === 'catalogue' ? 'border-blue-600 text-blue-600' : 'border-transparent text-neutral-900 hover:text-black font-medium'
                }`}
              >
                Manage Catalogue ({counts.approved + counts.unpublished + counts.rejected})
              </button>
              <button
                type="button"
                onClick={() => setTab('submissions')}
                className={`py-3 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                  tab === 'submissions' ? 'border-blue-600 text-blue-600' : 'border-transparent text-neutral-900 hover:text-black font-medium'
                }`}
              >
                <span>Creator Submissions</span>
                {counts.pending > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-blue-600 text-white text-[11px] font-semibold tabular-nums">
                    {counts.pending}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setTab('moderation')}
                className={`py-3 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                  tab === 'moderation' ? 'border-blue-600 text-blue-600' : 'border-transparent text-neutral-900 hover:text-black font-medium'
                }`}
              >
                <span>Safety &amp; Reports</span>
                {pendingReportsCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[11px] font-semibold tabular-nums">
                    {pendingReportsCount}
                  </span>
                )}
              </button>
            </div>

            {/* Feedback Banner */}
            {(globalError || globalSuccess) && (
              <div className="px-6 pt-3 shrink-0">
                {globalError && (
                  <div className="p-3 rounded-xl bg-red-50 text-xs text-red-700 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span className="flex-1">{globalError}</span>
                  </div>
                )}
                {globalSuccess && (
                  <div className="p-3 rounded-xl bg-blue-50 text-xs text-blue-800 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                    <span className="flex-1">{globalSuccess}</span>
                  </div>
                )}
              </div>
            )}

            {/* Main Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-6 py-5">
              {/* TAB 1: UPLOAD TRACK */}
              {tab === 'upload' && (
                <form onSubmit={handlePublishTrack} className="space-y-5">
                  {/* Audio File & Artwork Row */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-black mb-1.5">
                        Audio File (MP3, WAV, M4A, OGG) *
                      </label>
                      <button
                        type="button"
                        onClick={() => audioInputRef.current?.click()}
                        className="w-full px-4 py-4 border border-dashed border-neutral-300 hover:border-blue-600 rounded-xl text-left flex items-center gap-3.5 transition-colors cursor-pointer bg-white"
                      >
                        <Upload className="w-5 h-5 text-neutral-900 stroke-[1.75] shrink-0" />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-black truncate">
                            {audioFile ? audioFile.name : 'Choose audio file from device'}
                          </p>
                          <p className="text-[11px] text-neutral-900 mt-0.5 tabular-nums">
                            {audioFile
                              ? `${(audioFile.size / (1024 * 1024)).toFixed(2)} MB · ${formatTime(durationSeconds)}`
                              : 'Max 25 MB · MP3, WAV, M4A, OGG'}
                          </p>
                        </div>
                      </button>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-black mb-1.5">
                        Cover Artwork
                      </label>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => coverInputRef.current?.click()}
                          className="w-[74px] h-[74px] rounded-xl border border-dashed border-neutral-300 hover:border-blue-600 overflow-hidden flex flex-col items-center justify-center bg-neutral-50 shrink-0 cursor-pointer"
                        >
                          {coverPreviewUrl ? (
                            <img src={coverPreviewUrl} alt="Cover preview" className="w-full h-full object-cover" />
                          ) : (
                            <>
                              <ImageIcon className="w-5 h-5 text-neutral-900" />
                              <span className="text-[11px] text-neutral-900 mt-1 font-medium">Add Art</span>
                            </>
                          )}
                        </button>
                        {coverPreviewUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              if (coverPreviewUrl.startsWith('blob:')) URL.revokeObjectURL(coverPreviewUrl);
                              setCoverPreviewUrl(null);
                              setCoverFile(null);
                            }}
                            className="text-xs font-semibold text-neutral-900 hover:text-red-600 cursor-pointer"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Pre-publish Audio Preview Player */}
                  {audioPreviewUrl && (
                    <div className="py-3 border-y border-neutral-100 space-y-2">
                      <audio
                        ref={draftAudioRef}
                        src={audioPreviewUrl}
                        onLoadedMetadata={(e) => {
                          const d = (e.currentTarget as HTMLAudioElement).duration;
                          if (d && isFinite(d)) {
                            const rounded = Math.max(1, Math.round(d));
                            setDraftDuration(rounded);
                            setDurationSeconds(rounded);
                          }
                        }}
                        onTimeUpdate={(e) => {
                          setDraftCurrentTime((e.currentTarget as HTMLAudioElement).currentTime);
                        }}
                        onEnded={() => setIsDraftPlaying(false)}
                      />
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={toggleDraftPreview}
                          className="w-10 h-10 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white flex items-center justify-center shrink-0 cursor-pointer"
                          aria-label={isDraftPlaying ? 'Pause preview' : 'Play preview'}
                        >
                          {isDraftPlaying ? (
                            <Pause className="w-4 h-4 fill-white" />
                          ) : (
                            <Play className="w-4 h-4 fill-white ml-0.5" />
                          )}
                        </button>
                        <div className="flex-1 space-y-1">
                          <div className="flex items-center justify-between text-[11px] font-medium text-neutral-900">
                            <span>Pre-publish Audio Preview</span>
                            <span className="tabular-nums">
                              {formatTime(draftCurrentTime)} / {formatTime(draftDuration || durationSeconds)}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={Math.max(1, draftDuration || durationSeconds)}
                            step={0.5}
                            value={draftCurrentTime}
                            onChange={(e) => {
                              const next = Number(e.target.value);
                              setDraftCurrentTime(next);
                              if (draftAudioRef.current) {
                                draftAudioRef.current.currentTime = next;
                              }
                            }}
                            className="w-full accent-blue-600 cursor-pointer"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Metadata Fields */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-black mb-1">Song Title *</label>
                      <input
                        type="text"
                        required
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="e.g. Midnight Groove"
                        className="w-full px-3.5 py-2.5 text-xs border border-neutral-200 rounded-xl focus:outline-none focus:border-blue-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-black mb-1">Artist Name *</label>
                      <input
                        type="text"
                        required
                        value={artist}
                        onChange={(e) => setArtist(e.target.value)}
                        placeholder="e.g. DJ Maphorisa"
                        className="w-full px-3.5 py-2.5 text-xs border border-neutral-200 rounded-xl focus:outline-none focus:border-blue-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-black mb-1">Genre *</label>
                      <select
                        value={genre}
                        onChange={(e) => setGenre(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-xs border border-neutral-200 rounded-xl bg-white focus:outline-none focus:border-blue-600"
                      >
                        {MUSIC_GENRE_OPTIONS.map((g) => (
                          <option key={g} value={g}>
                            {g}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-black mb-1">Duration (seconds)</label>
                      <input
                        type="number"
                        min={1}
                        max={900}
                        value={durationSeconds}
                        onChange={(e) => setDurationSeconds(Math.max(1, Number(e.target.value || 1)))}
                        className="w-full px-3.5 py-2.5 text-xs border border-neutral-200 rounded-xl focus:outline-none focus:border-blue-600 tabular-nums"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-black mb-1">Description / Licensing Note</label>
                    <textarea
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      rows={2}
                      maxLength={400}
                      placeholder="Mood, BPM, or creator usage notes..."
                      className="w-full px-3.5 py-2.5 text-xs border border-neutral-200 rounded-xl focus:outline-none focus:border-blue-600"
                    />
                  </div>

                  {/* Publishing Controls */}
                  <div className="flex flex-wrap items-center gap-6 pt-1">
                    <label className="flex items-center gap-2 text-xs font-medium text-black cursor-pointer">
                      <input
                        type="checkbox"
                        checked={publishImmediately}
                        onChange={(e) => setPublishImmediately(e.target.checked)}
                        className="w-4 h-4 accent-blue-600 rounded"
                      />
                      <span>Publish immediately to Creator X Music Discovery</span>
                    </label>
                    <label className="flex items-center gap-2 text-xs font-medium text-black cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isRecommended}
                        onChange={(e) => setIsRecommended(e.target.checked)}
                        className="w-4 h-4 accent-blue-600 rounded"
                      />
                      <span>Feature in Recommended</span>
                    </label>
                  </div>

                  {formError && (
                    <div className="p-3 rounded-xl bg-red-50 text-xs text-red-700 flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{formError}</span>
                    </div>
                  )}

                  {isSubmitting && (
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-[11px] font-medium text-neutral-900">
                        <span>Uploading audio & registering track...</span>
                        <span className="tabular-nums">{uploadPct}%</span>
                      </div>
                      <div className="w-full h-1.5 bg-neutral-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-blue-600 transition-all duration-200"
                          style={{ width: `${uploadPct}%` }}
                        />
                      </div>
                    </div>
                  )}

                  <div className="pt-2 flex justify-end">
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer flex items-center gap-2"
                    >
                      {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                      <span>{publishImmediately ? 'Upload & Publish Track' : 'Save Unpublished Track'}</span>
                    </button>
                  </div>
                </form>
              )}

              {/* TAB 2: MANAGE CATALOGUE */}
              {tab === 'catalogue' && (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
                    <div className="relative flex-1 border-b border-neutral-200 focus-within:border-blue-600">
                      <Search className="w-4 h-4 text-neutral-900 absolute left-0 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Filter catalogue by title, artist, or genre..."
                        className="w-full pl-6 pr-2 py-2 text-xs outline-none bg-transparent"
                      />
                    </div>
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value as any)}
                      className="px-3 py-2 text-xs font-semibold border border-neutral-200 rounded-xl bg-white outline-none focus:border-blue-600"
                    >
                      <option value="all">All Statuses</option>
                      <option value="approved">Published ({counts.approved})</option>
                      <option value="unpublished">Unpublished ({counts.unpublished})</option>
                      <option value="rejected">Rejected ({counts.rejected})</option>
                    </select>
                  </div>

                  {loadingTracks ? (
                    <div className="py-12 flex justify-center">
                      <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
                    </div>
                  ) : catalogueItems.length === 0 ? (
                    <div className="py-12 text-center space-y-1.5">
                      <Music className="w-8 h-8 text-neutral-300 mx-auto" />
                      <p className="text-xs font-semibold text-neutral-900">No tracks match this filter</p>
                      <p className="text-xs text-neutral-900">
                        Upload an official track from the Upload Music tab to activate discovery.
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-neutral-100">
                      {catalogueItems.map((track) => {
                        const isPlaying = playingTrackId === track.id;
                        const busy = actionBusyId === track.id;

                        return (
                          <div key={track.id} className="py-3.5 space-y-2">
                            <div className="flex items-center justify-between gap-3">
                              <div className="flex items-center gap-3 min-w-0 flex-1">
                                <button
                                  type="button"
                                  onClick={() => toggleListTrackPreview(track)}
                                  className={`w-10 h-10 rounded-lg overflow-hidden relative flex items-center justify-center shrink-0 cursor-pointer ${
                                    isPlaying ? 'bg-blue-600 text-white' : 'bg-neutral-100 text-black'
                                  }`}
                                >
                                  {track.coverUrl && !isPlaying ? (
                                    <>
                                      <img src={track.coverUrl} alt={track.title} className="w-full h-full object-cover" />
                                      <div className="absolute inset-0 bg-black/35 flex items-center justify-center">
                                        <Play className="w-3.5 h-3.5 fill-white text-white ml-0.5" />
                                      </div>
                                    </>
                                  ) : isPlaying ? (
                                    <Pause className="w-4 h-4 fill-white" />
                                  ) : (
                                    <Play className="w-4 h-4 fill-neutral-800 ml-0.5" />
                                  )}
                                </button>

                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-2">
                                    <p className="text-xs font-semibold text-black truncate">{track.title}</p>
                                    <span
                                      className={`text-[11px] font-semibold ${
                                        track.status === 'approved'
                                          ? 'text-blue-600'
                                          : track.status === 'rejected'
                                          ? 'text-red-600'
                                          : 'text-neutral-900'
                                      }`}
                                    >
                                      · {track.status === 'approved' ? 'Live' : track.status}
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-neutral-900 truncate mt-0.5 tabular-nums">
                                    {track.artist} · {track.genre || 'Other'} · {formatTime(track.durationSeconds || 30)} · {track.usageCount || 0} uses
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleToggleRecommended(track)}
                                  title={track.isRecommended ? 'Remove from Recommended' : 'Feature in Recommended'}
                                  className={`p-2 rounded-lg transition-colors cursor-pointer ${
                                    track.isRecommended ? 'text-blue-600 bg-blue-50' : 'text-neutral-900 hover:text-black hover:bg-neutral-100'
                                  }`}
                                >
                                  <Star className={`w-4 h-4 ${track.isRecommended ? 'fill-blue-600' : ''}`} />
                                </button>

                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => openEditTrack(track)}
                                  title="Edit track metadata"
                                  className="p-2 rounded-lg text-neutral-900 hover:text-black hover:bg-neutral-100 transition-colors cursor-pointer"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>

                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    handleStatusChange(track, track.status === 'approved' ? 'unpublished' : 'approved')
                                  }
                                  title={track.status === 'approved' ? 'Unpublish' : 'Publish'}
                                  className="p-2 rounded-lg text-neutral-900 hover:text-blue-600 hover:bg-neutral-100 transition-colors cursor-pointer"
                                >
                                  {track.status === 'approved' ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                </button>

                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleDeleteTrack(track)}
                                  title="Delete track"
                                  className="p-2 rounded-lg text-neutral-900 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: CREATOR SUBMISSIONS MODERATION QUEUE */}
              {tab === 'submissions' && (
                <div className="space-y-4">
                  {loadingTracks ? (
                    <div className="py-12 flex justify-center">
                      <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
                    </div>
                  ) : pendingSubmissions.length === 0 ? (
                    <div className="py-12 text-center space-y-1.5">
                      <CheckCircle2 className="w-8 h-8 text-neutral-300 mx-auto" />
                      <p className="text-xs font-semibold text-neutral-900">No pending creator submissions</p>
                      <p className="text-xs text-neutral-900">
                        Creator-submitted original tracks with confirmed rights appear here for review before going live.
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-neutral-100">
                      {pendingSubmissions.map((track) => {
                        const isPlaying = playingTrackId === track.id;
                        const busy = actionBusyId === track.id;

                        return (
                          <div key={track.id} className="py-4 space-y-3">
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-center gap-3 min-w-0 flex-1">
                                <button
                                  type="button"
                                  onClick={() => toggleListTrackPreview(track)}
                                  className={`w-11 h-11 rounded-xl overflow-hidden relative flex items-center justify-center shrink-0 cursor-pointer ${
                                    isPlaying ? 'bg-blue-600 text-white' : 'bg-neutral-100 text-black'
                                  }`}
                                >
                                  {track.coverUrl && !isPlaying ? (
                                    <img src={track.coverUrl} alt={track.title} className="w-full h-full object-cover" />
                                  ) : isPlaying ? (
                                    <Pause className="w-4 h-4 fill-white" />
                                  ) : (
                                    <Play className="w-4 h-4 fill-neutral-800 ml-0.5" />
                                  )}
                                </button>
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs font-semibold text-black truncate">{track.title}</p>
                                  <p className="text-[11px] text-neutral-900 truncate mt-0.5 tabular-nums">
                                    {track.artist} · {track.genre} · {formatTime(track.durationSeconds || 30)}
                                  </p>
                                  <p className="text-[11px] text-neutral-900 truncate mt-0.5">
                                    Submitted by {track.uploaderEmail || 'creator'} · {track.rightsConfirmed ? 'Rights confirmed' : 'Rights unconfirmed'}
                                  </p>
                                </div>
                              </div>
                            </div>

                            {track.description && (
                              <p className="text-xs text-neutral-900 leading-relaxed">{track.description}</p>
                            )}

                            {rejectingTrackId === track.id ? (
                              <div className="space-y-2 pt-1">
                                <input
                                  type="text"
                                  value={rejectNote}
                                  onChange={(e) => setRejectNote(e.target.value)}
                                  placeholder="Optional reason shown to creator (e.g. Missing ownership verification)"
                                  className="w-full px-3 py-2 text-xs border border-neutral-200 rounded-xl outline-none focus:border-red-600"
                                />
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleStatusChange(track, 'rejected', rejectNote.trim())}
                                    className="px-3.5 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
                                  >
                                    Confirm Reject
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRejectingTrackId(null);
                                      setRejectNote('');
                                    }}
                                    className="px-3 py-1.5 text-xs font-semibold text-neutral-900 cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleStatusChange(track, 'approved')}
                                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl cursor-pointer flex items-center gap-1.5"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>Approve &amp; Publish</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => setRejectingTrackId(track.id)}
                                  className="px-4 py-2 bg-neutral-100 hover:bg-red-50 text-black hover:text-red-600 text-xs font-semibold rounded-xl cursor-pointer flex items-center gap-1.5"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  <span>Reject</span>
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: SAFETY & CONTENT MODERATION QUEUE */}
              {tab === 'moderation' && (
                <div className="space-y-5">
                  {moderationWarning && (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <span>{moderationWarning}</span>
                    </div>
                  )}

                  {loadingModeration ? (
                    <div className="py-12 flex justify-center">
                      <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
                    </div>
                  ) : (
                    <>
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <h3 className="text-xs font-semibold text-black flex items-center gap-1.5">
                            <Flag className="w-3.5 h-3.5 text-red-600" />
                            <span>Reported Content Queue ({reports.length})</span>
                          </h3>
                          <button
                            type="button"
                            onClick={() => loadModerationQueue()}
                            className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                          >
                            Refresh
                          </button>
                        </div>

                        {reports.length === 0 ? (
                          <div className="py-8 text-center border border-neutral-100 rounded-xl space-y-1">
                            <ShieldCheck className="w-7 h-7 text-neutral-300 mx-auto" />
                            <p className="text-xs font-semibold text-neutral-900">No content reports in queue</p>
                            <p className="text-[11px] text-neutral-900">
                              Community flags submitted on videos, comments, or accounts appear here.
                            </p>
                          </div>
                        ) : (
                          <div className="divide-y divide-neutral-100 border border-neutral-100 rounded-xl px-4">
                            {reports.map((report) => {
                              const status = (report.status || 'pending').toLowerCase();
                              const busy = actionBusyId === report.id || actionBusyId === report.target_id;
                              return (
                                <div key={report.id} className="py-3.5 space-y-2">
                                  <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <span className="px-2 py-0.5 rounded bg-neutral-100 text-[11px] font-semibold text-black uppercase">
                                          {report.target_type}
                                        </span>
                                        <span className="text-xs font-semibold text-black truncate">
                                          {report.reason}
                                        </span>
                                        <span
                                          className={`text-[11px] font-semibold ${
                                            status === 'pending'
                                              ? 'text-red-600'
                                              : status === 'resolved'
                                              ? 'text-blue-600'
                                              : 'text-neutral-600'
                                          }`}
                                        >
                                          · {status}
                                        </span>
                                      </div>
                                      <p className="text-[11px] text-neutral-900 mt-1 break-all">
                                        Target: {report.target_title || report.target_id} (ID: {report.target_id})
                                      </p>
                                      {report.details && (
                                        <p className="text-xs text-neutral-900 mt-1 leading-relaxed">
                                          {report.details}
                                        </p>
                                      )}
                                    </div>
                                  </div>

                                  {status === 'pending' && (
                                    <div className="flex flex-wrap items-center gap-2 pt-1">
                                      {report.target_type === 'video' && (
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() =>
                                            handleModerationAction({
                                              action: 'remove_video',
                                              reportId: report.id,
                                              targetType: 'video',
                                              targetId: report.target_id
                                            })
                                          }
                                          className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold cursor-pointer flex items-center gap-1"
                                        >
                                          <ShieldAlert className="w-3.5 h-3.5" />
                                          <span>Remove Video</span>
                                        </button>
                                      )}
                                      {report.target_type === 'comment' && (
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() =>
                                            handleModerationAction({
                                              action: 'delete_comment',
                                              reportId: report.id,
                                              targetType: 'comment',
                                              targetId: report.target_id
                                            })
                                          }
                                          className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold cursor-pointer flex items-center gap-1"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                          <span>Delete Comment</span>
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() =>
                                          handleModerationAction({
                                            action: 'resolve_report',
                                            reportId: report.id
                                          })
                                        }
                                        className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold cursor-pointer"
                                      >
                                        Mark Resolved
                                      </button>
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() =>
                                          handleModerationAction({
                                            action: 'dismiss_report',
                                            reportId: report.id
                                          })
                                        }
                                        className="px-3 py-1.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-black text-[11px] font-semibold cursor-pointer"
                                      >
                                        Dismiss
                                      </button>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {supportTickets.length > 0 && (
                        <div className="space-y-2.5 pt-2">
                          <h3 className="text-xs font-semibold text-black">
                            Recent Contact &amp; Takedown Tickets ({supportTickets.length})
                          </h3>
                          <div className="divide-y divide-neutral-100 border border-neutral-100 rounded-xl px-4">
                            {supportTickets.slice(0, 15).map((ticket) => (
                              <div key={ticket.id} className="py-3 flex items-start justify-between gap-3">
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs font-semibold text-black truncate">
                                    {ticket.subject}
                                  </p>
                                  <p className="text-[11px] text-neutral-900 mt-0.5 line-clamp-2">
                                    {ticket.message}
                                  </p>
                                </div>
                                {ticket.status !== 'Resolved' ? (
                                  <button
                                    type="button"
                                    disabled={actionBusyId === ticket.id}
                                    onClick={() =>
                                      handleModerationAction({
                                        action: 'resolve_ticket',
                                        ticketId: ticket.id
                                      })
                                    }
                                    className="px-2.5 py-1.5 rounded-lg bg-neutral-100 hover:bg-blue-50 text-black hover:text-blue-700 text-[11px] font-semibold shrink-0 cursor-pointer"
                                  >
                                    Resolve
                                  </button>
                                ) : (
                                  <span className="text-[11px] font-semibold text-blue-600 shrink-0">
                                    Resolved
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          </>
        )}

        {/* Inline Edit Metadata Overlay */}
        {editingTrack && (
          <div className="absolute inset-0 z-20 bg-black/50 flex items-center justify-center p-4">
            <form
              onSubmit={handleSaveEditTrack}
              className="w-full max-w-md bg-white rounded-2xl p-5 shadow-2xl border border-neutral-200 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-black">Edit Track Details</h3>
                <button
                  type="button"
                  onClick={() => setEditingTrack(null)}
                  className="text-neutral-900 hover:text-black cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-black mb-1">Song Title</label>
                  <input
                    type="text"
                    required
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-neutral-200 rounded-xl outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-black mb-1">Artist Name</label>
                  <input
                    type="text"
                    required
                    value={editArtist}
                    onChange={(e) => setEditArtist(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-neutral-200 rounded-xl outline-none focus:border-blue-600"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-black mb-1">Genre</label>
                    <select
                      value={editGenre}
                      onChange={(e) => setEditGenre(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-neutral-200 rounded-xl bg-white outline-none focus:border-blue-600"
                    >
                      {MUSIC_GENRE_OPTIONS.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-black mb-1">Duration (sec)</label>
                    <input
                      type="number"
                      min={1}
                      max={900}
                      value={editDuration}
                      onChange={(e) => setEditDuration(Math.max(1, Number(e.target.value || 1)))}
                      className="w-full px-3 py-2 text-xs border border-neutral-200 rounded-xl outline-none focus:border-blue-600 tabular-nums"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-black mb-1">Description</label>
                  <textarea
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    rows={2}
                    className="w-full px-3 py-2 text-xs border border-neutral-200 rounded-xl outline-none focus:border-blue-600"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs font-medium text-black cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editRecommended}
                    onChange={(e) => setEditRecommended(e.target.checked)}
                    className="w-4 h-4 accent-blue-600 rounded"
                  />
                  <span>Feature in Recommended</span>
                </label>
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingTrack(null)}
                  className="flex-1 py-2.5 bg-neutral-100 hover:bg-neutral-200 rounded-xl text-xs font-semibold text-black cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionBusyId === editingTrack.id}
                  className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
