import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Search,
  Play,
  Pause,
  Bookmark,
  Upload,
  Music,
  Check,
  Volume2,
  AlertCircle,
  Loader2,
  Sliders,
  Disc3,
  Image as ImageIcon,
  Clock,
  CheckCircle2,
  XCircle,
  RefreshCw
} from 'lucide-react';
import { useCreatorX } from '../../../services/creatorxState';
import { CreatorSound } from '../../../types';
import {
  MUSIC_GENRE_OPTIONS,
  fetchMusicCatalogue,
  fetchMyMusicSubmissions,
  readAudioDurationSeconds,
  searchEpidemicMusic,
  submitCreatorTrack,
  uploadMusicAssetFile,
  validateAudioFileClient,
  validateCoverFileClient
} from '../../../services/musicApi';

interface MusicLibraryDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  selectedSound: CreatorSound | null;
  onSelectSound: (sound: CreatorSound | null) => void;
  musicTrimStart: number;
  onChangeMusicTrimStart: (seconds: number) => void;
  originalVolume: number;
  onChangeOriginalVolume: (vol: number) => void;
  musicVolume: number;
  onChangeMusicVolume: (vol: number) => void;
  showVolumeMixer?: boolean;
}

type LibraryTab = 'popular' | 'recent' | 'recommended' | 'epidemic' | 'genres' | 'saved' | 'submit';

function formatDuration(sec: number): string {
  const safe = Math.max(0, Math.round(sec || 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export const MusicLibraryDrawer: React.FC<MusicLibraryDrawerProps> = ({
  isOpen,
  onClose,
  selectedSound,
  onSelectSound,
  musicTrimStart,
  onChangeMusicTrimStart,
  originalVolume,
  onChangeOriginalVolume,
  musicVolume,
  onChangeMusicVolume,
  showVolumeMixer = true
}) => {
  const {
    videos,
    rememberSound,
    savedSoundIds,
    toggleSaveSound,
    currentUser,
    authSessionToken,
    openAuthModal
  } = useCreatorX();

  const [tab, setTab] = useState<LibraryTab>('popular');
  const [selectedGenre, setSelectedGenre] = useState<string>('all');
  const [sourceScope, setSourceScope] = useState<'all' | 'epidemic' | 'catalogue' | 'original'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [reloadNonce, setReloadNonce] = useState(0);

  // Catalogue tracks from backend DB / local store
  const [isLoadingCatalogue, setIsLoadingCatalogue] = useState(false);
  const [catalogueTracks, setCatalogueTracks] = useState<CreatorSound[]>([]);
  const [availableGenres, setAvailableGenres] = useState<{ genre: string; count: number }[]>([]);
  const [catalogueError, setCatalogueError] = useState<string | null>(null);

  // Official Epidemic Sound tracks & pagination
  const [isLoadingEpidemic, setIsLoadingEpidemic] = useState(false);
  const [isLoadingMoreEpidemic, setIsLoadingMoreEpidemic] = useState(false);
  const [epidemicTracks, setEpidemicTracks] = useState<CreatorSound[]>([]);
  const [epidemicGenres, setEpidemicGenres] = useState<{ genre: string; slug: string; count: number }[]>([]);
  const [epidemicNextOffset, setEpidemicNextOffset] = useState<number | null>(null);
  const [epidemicError, setEpidemicError] = useState<string | null>(null);

  // Playback preview state
  const [playingSoundId, setPlayingSoundId] = useState<string | null>(null);
  const [previewProgress, setPreviewProgress] = useState(0);
  const [previewDuration, setPreviewDuration] = useState(0);
  const [audioError, setAudioError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const searchDebounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Creator Original Submission State
  const [subTitle, setSubTitle] = useState('');
  const [subArtist, setSubArtist] = useState(currentUser?.name || '');
  const [subGenre, setSubGenre] = useState<string>(MUSIC_GENRE_OPTIONS[0]);
  const [subDescription, setSubDescription] = useState('');
  const [subDuration, setSubDuration] = useState(30);
  const [subAudioFile, setSubAudioFile] = useState<File | null>(null);
  const [subAudioPreviewUrl, setSubAudioPreviewUrl] = useState<string | null>(null);
  const [subCoverFile, setSubCoverFile] = useState<File | null>(null);
  const [subCoverPreviewUrl, setSubCoverPreviewUrl] = useState<string | null>(null);
  const [subRightsConfirmed, setSubRightsConfirmed] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitPct, setSubmitPct] = useState(0);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [mySubmissions, setMySubmissions] = useState<CreatorSound[]>([]);
  const [loadingSubmissions, setLoadingSubmissions] = useState(false);

  const subAudioInputRef = useRef<HTMLInputElement>(null);
  const subCoverInputRef = useRef<HTMLInputElement>(null);

  const stopPreviewAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute('src');
      audioRef.current.load();
    }
    setPlayingSoundId(null);
    setPreviewProgress(0);
  };

  useEffect(() => {
    if (!subArtist && currentUser?.name) {
      setSubArtist(currentUser.name);
    }
  }, [currentUser?.name]);

  useEffect(() => {
    if (!isOpen) {
      stopPreviewAudio();
      setAudioError(null);
      setSubmitError(null);
      setSubmitSuccess(null);
    }
    return () => {
      stopPreviewAudio();
    };
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (subAudioPreviewUrl?.startsWith('blob:')) URL.revokeObjectURL(subAudioPreviewUrl);
      if (subCoverPreviewUrl?.startsWith('blob:')) URL.revokeObjectURL(subCoverPreviewUrl);
    };
  }, [subAudioPreviewUrl, subCoverPreviewUrl]);

  // Query Creator X music catalogue + official Epidemic Sound API on open / search / filter change
  useEffect(() => {
    if (!isOpen || tab === 'submit') return;

    if (searchDebounceTimer.current) {
      clearTimeout(searchDebounceTimer.current);
    }

    let cancelled = false;
    searchDebounceTimer.current = setTimeout(async () => {
      const qVal = searchQuery.trim() || undefined;
      const genreVal = selectedGenre !== 'all' ? selectedGenre : undefined;

      const shouldFetchCatalogue = tab !== 'epidemic' && sourceScope !== 'epidemic' && sourceScope !== 'original';
      const shouldFetchEpidemic =
        tab !== 'saved' && sourceScope !== 'catalogue' && sourceScope !== 'original';

      if (shouldFetchCatalogue) {
        setIsLoadingCatalogue(true);
        setCatalogueError(null);
      }
      if (shouldFetchEpidemic) {
        setIsLoadingEpidemic(true);
        setEpidemicError(null);
      } else {
        setEpidemicError(null);
      }

      await Promise.all([
        shouldFetchCatalogue
          ? fetchMusicCatalogue({
              q: qVal,
              tab: tab === 'saved' ? 'all' : tab,
              genre: genreVal
            })
              .then((res) => {
                if (cancelled) return;
                setCatalogueTracks(res.tracks);
                setAvailableGenres(res.genres);
              })
              .catch((err: any) => {
                if (cancelled) return;
                setCatalogueError(err?.message || 'Could not load Creator X music catalogue.');
              })
              .finally(() => {
                if (!cancelled) setIsLoadingCatalogue(false);
              })
          : Promise.resolve(),

        shouldFetchEpidemic
          ? searchEpidemicMusic({
              q: qVal,
              genre: genreVal,
              sort: tab === 'recent' ? 'date' : qVal ? 'relevance' : 'popularity',
              limit: 24,
              offset: 0,
              authToken: authSessionToken
            })
              .then((res) => {
                if (cancelled) return;
                setEpidemicTracks(res.tracks);
                if (res.genres.length > 0) setEpidemicGenres(res.genres);
                setEpidemicNextOffset(res.nextOffset);
              })
              .catch((err: any) => {
                if (cancelled) return;
                setEpidemicTracks([]);
                setEpidemicNextOffset(null);
                setEpidemicError(
                  err?.message || 'Unable to fetch Epidemic Sound tracks. Please check API access.'
                );
              })
              .finally(() => {
                if (!cancelled) setIsLoadingEpidemic(false);
              })
          : Promise.resolve()
      ]);
    }, searchQuery ? 280 : 0);

    return () => {
      cancelled = true;
      if (searchDebounceTimer.current) clearTimeout(searchDebounceTimer.current);
    };
  }, [isOpen, tab, selectedGenre, searchQuery, sourceScope, reloadNonce, authSessionToken]);

  const handleLoadMoreEpidemic = async () => {
    if (epidemicNextOffset === null || isLoadingMoreEpidemic) return;
    setIsLoadingMoreEpidemic(true);
    setEpidemicError(null);
    try {
      const qVal = searchQuery.trim() || undefined;
      const genreVal = selectedGenre !== 'all' ? selectedGenre : undefined;
      const res = await searchEpidemicMusic({
        q: qVal,
        genre: genreVal,
        sort: tab === 'recent' ? 'date' : qVal ? 'relevance' : 'popularity',
        limit: 24,
        offset: epidemicNextOffset,
        authToken: authSessionToken
      });
      setEpidemicTracks((prev) => {
        const seen = new Set(prev.map((t) => t.id));
        const next = [...prev];
        for (const t of res.tracks) {
          if (!seen.has(t.id)) next.push(t);
        }
        return next;
      });
      setEpidemicNextOffset(res.nextOffset);
    } catch (err: any) {
      setEpidemicError(err?.message || 'Failed to load additional Epidemic Sound tracks.');
    } finally {
      setIsLoadingMoreEpidemic(false);
    }
  };

  // Load creator's own music submissions when viewing Submit tab
  const loadMySubmissions = async () => {
    if (!currentUser || currentUser.uid.startsWith('guest_')) return;
    setLoadingSubmissions(true);
    try {
      const list = await fetchMyMusicSubmissions(authSessionToken);
      setMySubmissions(list);
    } catch {
      // non-fatal
    } finally {
      setLoadingSubmissions(false);
    }
  };

  useEffect(() => {
    if (isOpen && tab === 'submit' && currentUser && !currentUser.uid.startsWith('guest_')) {
      loadMySubmissions();
    }
  }, [isOpen, tab, currentUser?.uid]);

  // Derive real Creator X Original Audio entries strictly from non-sample user videos
  const creatorOriginalTracks = useMemo<CreatorSound[]>(() => {
    const map = new Map<string, CreatorSound>();
    for (const v of videos) {
      if (v.isSample || !v.isOriginalAudio || !v.videoUrl) continue;
      const sid = v.soundId || `orig_${v.id}`;
      if (map.has(sid)) continue;
      map.set(sid, {
        id: sid,
        title: v.soundTitle || `Original Audio · @${v.creatorUsername}`,
        artist: v.soundArtist || v.creatorName,
        genre: v.category || 'Original',
        creatorId: v.creatorId,
        creatorUsername: v.creatorUsername,
        coverUrl: v.soundCoverUrl || v.thumbnailUrl || v.creatorAvatar,
        audioUrl: v.soundAudioUrl || v.videoUrl,
        sourceType: 'original_audio',
        status: 'approved',
        isOriginalAudio: true,
        usageCount: 1,
        durationSeconds: v.durationSeconds || 15,
        createdAt: v.createdAt
      });
    }
    return Array.from(map.values());
  }, [videos]);

  const displayedTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const map = new Map<string, CreatorSound>();

    const includeEpidemic =
      tab !== 'recommended' &&
      (tab === 'epidemic' || sourceScope === 'all' || sourceScope === 'epidemic');
    const includeCatalogue =
      tab !== 'epidemic' && (sourceScope === 'all' || sourceScope === 'catalogue');
    const includeOriginal =
      tab !== 'epidemic' && (sourceScope === 'all' || sourceScope === 'original');

    if (includeCatalogue) {
      for (const t of catalogueTracks) {
        if (t?.id) map.set(t.id, t);
      }
    }
    if (includeEpidemic) {
      for (const t of epidemicTracks) {
        if (t?.id && !map.has(t.id)) map.set(t.id, t);
      }
    }
    if (includeOriginal) {
      for (const orig of creatorOriginalTracks) {
        if (!map.has(orig.id)) map.set(orig.id, orig);
      }
    }

    let list = Array.from(map.values());

    if (tab === 'saved') {
      list = list.filter((s) => savedSoundIds.includes(s.id));
    } else if (tab === 'recommended') {
      list = list.filter((s) => s.isRecommended || s.sourceType === 'admin_catalogue');
    } else if (tab === 'epidemic') {
      list = list.filter((s) => s.sourceType === 'epidemic_sound');
    }

    if (selectedGenre !== 'all') {
      const gLow = selectedGenre.toLowerCase();
      list = list.filter(
        (s) =>
          (s.genre || '').toLowerCase() === gLow ||
          (s.category || '').toLowerCase() === gLow ||
          (s.genres || []).some((g) => g.toLowerCase() === gLow) ||
          (s.moods || []).some((m) => m.toLowerCase() === gLow)
      );
    }

    if (q) {
      list = list.filter(
        (s) =>
          (s.title || '').toLowerCase().includes(q) ||
          (s.artist || '').toLowerCase().includes(q) ||
          (s.genre || '').toLowerCase().includes(q) ||
          (s.description || '').toLowerCase().includes(q) ||
          (s.genres || []).some((g) => g.toLowerCase().includes(q)) ||
          (s.moods || []).some((m) => m.toLowerCase().includes(q))
      );
    }

    if (tab === 'popular') {
      list.sort((a, b) => {
        // Keep Epidemic Sound tracks mixed in naturally while surfacing higher usage items first
        const usageDiff = (b.usageCount || 0) - (a.usageCount || 0);
        if (usageDiff !== 0) return usageDiff;
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      });
    } else if (tab === 'recent') {
      list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    } else if (tab === 'recommended') {
      list.sort((a, b) => {
        if (Boolean(a.isRecommended) !== Boolean(b.isRecommended)) return a.isRecommended ? -1 : 1;
        return (b.usageCount || 0) - (a.usageCount || 0);
      });
    }

    return list;
  }, [
    catalogueTracks,
    epidemicTracks,
    creatorOriginalTracks,
    sourceScope,
    tab,
    selectedGenre,
    searchQuery,
    savedSoundIds
  ]);

  const handleTogglePreview = async (sound: CreatorSound, e: React.MouseEvent) => {
    e.stopPropagation();
    setAudioError(null);

    if (playingSoundId === sound.id) {
      stopPreviewAudio();
      return;
    }

    if (!sound.audioUrl) {
      setAudioError(`No audio file is attached to "${sound.title}".`);
      return;
    }

    try {
      if (!audioRef.current) {
        audioRef.current = new Audio();
      }
      const el = audioRef.current;
      el.pause();
      el.crossOrigin = 'anonymous';
      el.src = sound.audioUrl;
      el.currentTime =
        sound.id === selectedSound?.id
          ? Math.min(musicTrimStart, Math.max(0, (sound.durationSeconds || 30) - 2))
          : 0;
      el.volume = Math.max(0.2, Math.min(1, musicVolume / 100));
      el.onloadedmetadata = () => {
        if (el.duration && isFinite(el.duration)) setPreviewDuration(el.duration);
      };
      el.ontimeupdate = () => {
        setPreviewProgress(el.currentTime);
        if (el.duration && isFinite(el.duration)) setPreviewDuration(el.duration);
      };
      el.onended = () => {
        setPlayingSoundId(null);
        setPreviewProgress(0);
      };
      el.onerror = async () => {
        setPlayingSoundId(null);
        if (sound.audioUrl?.startsWith('/api/music/epidemic/audio/')) {
          try {
            const probe = await fetch(sound.audioUrl, {
              headers: { Range: 'bytes=0-1' },
              credentials: 'same-origin'
            });
            const ct = (probe.headers.get('content-type') || '').toLowerCase();
            if (!probe.ok || ct.includes('application/json')) {
              const errData = await probe.json().catch(() => ({}));
              setAudioError(errData?.error || `Epidemic Sound playback failed (${probe.status}).`);
              return;
            }
          } catch {
            // fallback to generic message below
          }
        }
        setAudioError(`Unable to stream "${sound.title}".`);
      };
      setPlayingSoundId(sound.id);
      setPreviewDuration(sound.durationSeconds || 30);
      await el.play();
    } catch {
      setPlayingSoundId(null);
      setAudioError(`Audio playback blocked for "${sound.title}". Tap Play again.`);
    }
  };

  const handleSubAudioPicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (subAudioInputRef.current) subAudioInputRef.current.value = '';
    if (!file) return;

    const err = validateAudioFileClient(file);
    if (err) {
      setSubmitError(err);
      return;
    }

    stopPreviewAudio();
    if (subAudioPreviewUrl?.startsWith('blob:')) URL.revokeObjectURL(subAudioPreviewUrl);
    const objUrl = URL.createObjectURL(file);
    setSubmitError(null);
    setSubAudioFile(file);
    setSubAudioPreviewUrl(objUrl);

    if (!subTitle.trim()) {
      setSubTitle(file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim());
    }
    const dur = await readAudioDurationSeconds(objUrl);
    setSubDuration(dur);
  };

  const handleSubCoverPicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (subCoverInputRef.current) subCoverInputRef.current.value = '';
    if (!file) return;

    const err = validateCoverFileClient(file);
    if (err) {
      setSubmitError(err);
      return;
    }

    if (subCoverPreviewUrl?.startsWith('blob:')) URL.revokeObjectURL(subCoverPreviewUrl);
    setSubmitError(null);
    setSubCoverFile(file);
    setSubCoverPreviewUrl(URL.createObjectURL(file));
  };

  const handleSubmitOriginalMusic = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmitSuccess(null);

    if (!currentUser || currentUser.uid.startsWith('guest_')) {
      openAuthModal('login');
      return;
    }
    if (!subAudioFile) {
      setSubmitError('Please select your MP3, WAV, M4A, or OGG audio file.');
      return;
    }
    if (!subTitle.trim() || !subArtist.trim()) {
      setSubmitError('Song title and artist name are required.');
      return;
    }
    if (!subRightsConfirmed) {
      setSubmitError('You must confirm rights ownership before submitting music for review.');
      return;
    }

    setIsSubmitting(true);
    setSubmitPct(8);
    stopPreviewAudio();

    try {
      const uploadedAudio = await uploadMusicAssetFile(subAudioFile, 'audio', {
        authToken: authSessionToken,
        onProgress: (pct) => setSubmitPct(Math.round(pct * 0.75))
      });

      let uploadedCoverUrl: string | undefined;
      if (subCoverFile) {
        const uploadedCover = await uploadMusicAssetFile(subCoverFile, 'cover', {
          authToken: authSessionToken,
          onProgress: (pct) => setSubmitPct(75 + Math.round(pct * 0.15))
        });
        uploadedCoverUrl = uploadedCover.url;
      }

      setSubmitPct(92);
      const res = await submitCreatorTrack(
        {
          title: subTitle.trim(),
          artist: subArtist.trim(),
          genre: subGenre,
          description: subDescription.trim(),
          durationSeconds: subDuration,
          audioUrl: uploadedAudio.url,
          coverUrl: uploadedCoverUrl,
          mimeType: uploadedAudio.mimeType,
          fileSizeBytes: uploadedAudio.size,
          rightsConfirmed: true
        },
        authSessionToken
      );

      setSubmitPct(100);
      setSubmitSuccess(res.message);
      setSubTitle('');
      setSubDescription('');
      setSubRightsConfirmed(false);
      if (subAudioPreviewUrl?.startsWith('blob:')) URL.revokeObjectURL(subAudioPreviewUrl);
      if (subCoverPreviewUrl?.startsWith('blob:')) URL.revokeObjectURL(subCoverPreviewUrl);
      setSubAudioFile(null);
      setSubAudioPreviewUrl(null);
      setSubCoverFile(null);
      setSubCoverPreviewUrl(null);

      await loadMySubmissions();
    } catch (err: any) {
      setSubmitError(err?.message || 'Submission failed. Please try again.');
    } finally {
      setIsSubmitting(false);
      setSubmitPct(0);
    }
  };

  if (!isOpen) return null;

  const maxTrimStart = selectedSound ? Math.max(0, Math.floor((selectedSound.durationSeconds || 15) - 3)) : 0;
  const mergedGenresMap = new Map<string, string>();
  for (const g of availableGenres) {
    if (g.genre) mergedGenresMap.set(g.genre.toLowerCase(), g.genre);
  }
  for (const g of epidemicGenres) {
    if (g.genre && !mergedGenresMap.has(g.genre.toLowerCase())) {
      mergedGenresMap.set(g.genre.toLowerCase(), g.genre);
    }
  }
  const genreChips =
    mergedGenresMap.size > 0
      ? Array.from(mergedGenresMap.values())
      : [...MUSIC_GENRE_OPTIONS];
  const isBusySearching = isLoadingCatalogue || isLoadingEpidemic;

  return (
    <div
      className="fixed inset-0 z-70 bg-black/65 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 select-none"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white text-[#090A0D] rounded-t-2xl sm:rounded-2xl sm:border sm:border-neutral-200/80 shadow-2xl flex flex-col max-h-[90vh] overflow-hidden font-sans animate-cx-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-9 h-1 rounded-full bg-neutral-200 sm:hidden mx-auto mt-2.5 shrink-0" />

        {/* Header */}
        <div className="px-5 py-3.5 border-b border-neutral-100 flex items-center justify-between shrink-0 bg-white">
          <div className="flex items-center gap-2">
            <Music className="w-4 h-4 text-[#2463EB] stroke-[1.75]" />
            <h3 className="text-[15px] font-semibold text-[#090A0D] tracking-[-0.015em]">
              Music &amp; Sounds
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab(tab === 'submit' ? 'popular' : 'submit')}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                tab === 'submit'
                  ? 'bg-[#090A0D] text-white hover:bg-neutral-800'
                  : 'border border-neutral-200 bg-white hover:bg-neutral-50 text-[#090A0D]'
              }`}
            >
              <Upload className="w-3.5 h-3.5 stroke-[1.75]" />
              <span>{tab === 'submit' ? 'Browse Music' : 'Submit Audio'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 flex items-center justify-center text-neutral-500 hover:text-[#090A0D] rounded-lg hover:bg-neutral-100 transition-colors cursor-pointer"
              aria-label="Close music library"
            >
              <X className="w-4 h-4 stroke-[1.75]" />
            </button>
          </div>
        </div>

        {/* Discovery Header (Search + Tabs + Genres) */}
        <div className="px-5 pt-3 pb-2 space-y-2.5 border-b border-neutral-100 shrink-0 bg-white">
          {tab !== 'submit' && (
            <div className="relative flex items-center gap-2 bg-neutral-100/80 focus-within:bg-white border border-transparent focus-within:border-[#2463EB]/70 rounded-lg px-3 py-1.5 transition-colors">
              <Search className="w-3.5 h-3.5 text-neutral-400 shrink-0 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search songs, artists, or genres..."
                className="w-full py-0.5 bg-transparent text-[13px] text-[#090A0D] placeholder:text-neutral-400 outline-none"
              />
              {isBusySearching ? (
                <Loader2 className="w-3.5 h-3.5 text-[#2463EB] animate-spin shrink-0" />
              ) : searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-neutral-400 hover:text-[#090A0D] cursor-pointer p-0.5"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : null}
            </div>
          )}

          {/* Discovery Navigation Tabs */}
          <div className="flex items-center gap-4 border-b border-neutral-100 overflow-x-auto no-scrollbar pt-0.5">
            {([
              { id: 'popular', label: 'Popular' },
              { id: 'epidemic', label: 'Epidemic Sound' },
              { id: 'recent', label: 'Recently Added' },
              { id: 'recommended', label: 'Recommended' },
              { id: 'genres', label: 'Genres' },
              { id: 'saved', label: `Saved (${savedSoundIds.length})` },
              { id: 'submit', label: 'Submit Music' }
            ] as const).map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setTab(t.id);
                    if (t.id === 'epidemic') {
                      setSourceScope('epidemic');
                    } else if (sourceScope === 'epidemic') {
                      setSourceScope('all');
                    }
                  }}
                  className={`pb-2 border-b-2 transition-colors cursor-pointer whitespace-nowrap text-[12px] ${
                    active
                      ? 'border-[#2463EB] text-[#090A0D] font-semibold'
                      : 'border-transparent text-neutral-500 hover:text-[#090A0D] font-medium'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* Genre Filter Row & Source Toggle */}
          {tab !== 'submit' && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              <button
                type="button"
                onClick={() => {
                  setSelectedGenre('all');
                  if (tab === 'epidemic') setTab('popular');
                  setSourceScope('all');
                }}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  selectedGenre === 'all' && sourceScope === 'all'
                    ? 'bg-[#090A0D] text-white'
                    : 'bg-neutral-100/80 text-neutral-600 hover:text-[#090A0D] hover:bg-neutral-200/70'
                }`}
              >
                All
              </button>
              {tab !== 'epidemic' && (
                <button
                  type="button"
                  onClick={() => setSourceScope(sourceScope === 'original' ? 'all' : 'original')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    sourceScope === 'original'
                      ? 'bg-[#090A0D] text-white'
                      : 'bg-neutral-100/80 text-neutral-600 hover:text-[#090A0D] hover:bg-neutral-200/70'
                  }`}
                >
                  Creator Original
                </button>
              )}
              {genreChips.map((g) => {
                const active = selectedGenre.toLowerCase() === g.toLowerCase();
                return (
                  <button
                    key={g}
                    type="button"
                    onClick={() => {
                      if (sourceScope === 'original') setSourceScope('all');
                      setSelectedGenre(active ? 'all' : g);
                    }}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#090A0D] text-white'
                        : 'bg-neutral-100/80 text-neutral-600 hover:text-[#090A0D] hover:bg-neutral-200/70'
                    }`}
                  >
                    {g}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Inline Error Banners (Playback / Catalogue / Epidemic Sound API) */}
        {(audioError || catalogueError || epidemicError) && tab !== 'submit' && (
          <div className="px-5 pt-2.5 space-y-1.5 shrink-0">
            {(audioError || catalogueError) && (
              <div className="p-2.5 rounded-lg bg-red-50/80 border border-red-200/70 text-[11px] text-red-700 flex items-center gap-2">
                <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                <span className="flex-1">{audioError || catalogueError}</span>
              </div>
            )}
            {epidemicError && (
              <div className="p-2.5 rounded-lg bg-red-50/80 border border-red-200/70 text-[11px] text-red-700 flex items-center gap-2">
                <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                <span className="flex-1">{epidemicError}</span>
                <button
                  type="button"
                  onClick={() => setReloadNonce((n) => n + 1)}
                  className="px-2 py-1 rounded-md bg-white border border-red-200 text-red-700 hover:bg-red-100 text-[10px] font-medium flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Retry</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* BODY: Either Discovery Track List OR Creator Submit View */}
        {tab === 'submit' ? (
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
            <input
              ref={subAudioInputRef}
              type="file"
              accept=".mp3,.wav,.m4a,.ogg,audio/mpeg,audio/wav,audio/mp4,audio/ogg"
              onChange={handleSubAudioPicked}
              className="hidden"
            />
            <input
              ref={subCoverInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleSubCoverPicked}
              className="hidden"
            />

            <div className="space-y-1">
              <h4 className="text-[14px] font-semibold text-[#090A0D] tracking-[-0.01em]">
                Submit Original Music for Review
              </h4>
              <p className="text-[12px] text-neutral-500 leading-relaxed">
                Creators may submit original or properly licensed tracks. Submissions enter moderation and appear in Music Discovery once approved.
              </p>
            </div>

            {!currentUser || currentUser.uid.startsWith('guest_') ? (
              <div className="py-6 border-y border-neutral-100 space-y-3">
                <p className="text-[12px] text-neutral-600">
                  Sign in to your Creator X account to submit original audio and track approval status.
                </p>
                <button
                  type="button"
                  onClick={() => openAuthModal('login')}
                  className="px-4 py-2 bg-[#2463EB] hover:bg-[#1D4ED8] text-white text-[12px] font-medium rounded-lg cursor-pointer transition-colors"
                >
                  Log in to Submit
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmitOriginalMusic} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-neutral-600 mb-1">
                      Audio File (MP3, WAV, M4A, OGG) *
                    </label>
                    <button
                      type="button"
                      onClick={() => subAudioInputRef.current?.click()}
                      className="w-full px-3.5 py-2.5 border border-dashed border-neutral-300 hover:border-[#2463EB] rounded-lg text-left flex items-center gap-3 cursor-pointer transition-colors bg-neutral-50/50"
                    >
                      <Upload className="w-4 h-4 text-[#2463EB] shrink-0 stroke-[1.75]" />
                      <div className="min-w-0 flex-1">
                        <p className="text-[12px] font-medium text-[#090A0D] truncate">
                          {subAudioFile ? subAudioFile.name : 'Choose audio file'}
                        </p>
                        <p className="text-[11px] text-neutral-500 tabular-nums">
                          {subAudioFile ? formatDuration(subDuration) : 'Max 25 MB'}
                        </p>
                      </div>
                    </button>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-neutral-600 mb-1">Artwork (Optional)</label>
                    <button
                      type="button"
                      onClick={() => subCoverInputRef.current?.click()}
                      className="w-full h-[54px] rounded-lg border border-dashed border-neutral-300 hover:border-[#2463EB] flex items-center justify-center overflow-hidden bg-neutral-50/60 cursor-pointer transition-colors"
                    >
                      {subCoverPreviewUrl ? (
                        <img src={subCoverPreviewUrl} alt="Artwork" className="w-full h-full object-cover" />
                      ) : (
                        <div className="flex items-center gap-1.5 text-neutral-500 text-[11px] font-medium">
                          <ImageIcon className="w-3.5 h-3.5 stroke-[1.75]" />
                          <span>Cover Art</span>
                        </div>
                      )}
                    </button>
                  </div>
                </div>

                {subAudioPreviewUrl && (
                  <div className="py-1">
                    <audio controls src={subAudioPreviewUrl} className="w-full h-9" />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-neutral-600 mb-1">Song Title *</label>
                    <input
                      type="text"
                      required
                      value={subTitle}
                      onChange={(e) => setSubTitle(e.target.value)}
                      placeholder="Track title"
                      className="w-full px-3 py-2 text-[12px] border border-neutral-200 rounded-lg outline-none focus:border-[#2463EB] text-[#090A0D] placeholder:text-neutral-400 transition-colors"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-neutral-600 mb-1">Artist Name *</label>
                    <input
                      type="text"
                      required
                      value={subArtist}
                      onChange={(e) => setSubArtist(e.target.value)}
                      placeholder="Your artist name"
                      className="w-full px-3 py-2 text-[12px] border border-neutral-200 rounded-lg outline-none focus:border-[#2463EB] text-[#090A0D] placeholder:text-neutral-400 transition-colors"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-neutral-600 mb-1">Genre *</label>
                    <select
                      value={subGenre}
                      onChange={(e) => setSubGenre(e.target.value)}
                      className="w-full px-3 py-2 text-[12px] border border-neutral-200 rounded-lg bg-white text-[#090A0D] outline-none focus:border-[#2463EB] transition-colors"
                    >
                      {MUSIC_GENRE_OPTIONS.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-neutral-600 mb-1">Description</label>
                    <input
                      type="text"
                      value={subDescription}
                      onChange={(e) => setSubDescription(e.target.value)}
                      placeholder="Original beat, vocals, mood..."
                      className="w-full px-3 py-2 text-[12px] border border-neutral-200 rounded-lg outline-none focus:border-[#2463EB] text-[#090A0D] placeholder:text-neutral-400 transition-colors"
                    />
                  </div>
                </div>

                {/* Mandatory Rights Ownership Confirmation */}
                <label className="flex items-start gap-2.5 p-3 rounded-lg bg-neutral-50 border border-neutral-200/80 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={subRightsConfirmed}
                    onChange={(e) => setSubRightsConfirmed(e.target.checked)}
                    className="w-4 h-4 accent-[#2463EB] mt-0.5 shrink-0"
                  />
                  <span className="text-[11px] text-neutral-600 leading-relaxed">
                    I confirm that I am the creator or hold full legal distribution rights to this audio track and authorize Creator X creators to use it in videos.
                  </span>
                </label>

                {submitError && (
                  <div className="p-2.5 rounded-lg bg-red-50/80 border border-red-200/70 text-[11px] text-red-700 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{submitError}</span>
                  </div>
                )}

                {submitSuccess && (
                  <div className="p-2.5 rounded-lg bg-blue-50/80 border border-blue-200/70 text-[11px] text-[#1D4ED8] flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#2463EB] shrink-0" />
                    <span>{submitSuccess}</span>
                  </div>
                )}

                {isSubmitting && (
                  <div className="w-full h-1 bg-neutral-100 rounded-full overflow-hidden">
                    <div className="h-full bg-[#2463EB] transition-all" style={{ width: `${submitPct}%` }} />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-2.5 bg-[#2463EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white text-[12px] font-medium rounded-lg cursor-pointer flex items-center justify-center gap-2 transition-colors"
                >
                  {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4 stroke-[1.75]" />}
                  <span>Submit for Moderation Review</span>
                </button>
              </form>
            )}

            {/* Creator's Submissions Status Tracker */}
            {currentUser && !currentUser.uid.startsWith('guest_') && (
              <div className="pt-4 border-t border-neutral-100 space-y-2">
                <h5 className="text-[12px] font-semibold text-[#090A0D]">My Submissions</h5>
                {loadingSubmissions ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#2463EB]" />
                ) : mySubmissions.length === 0 ? (
                  <p className="text-[11px] text-neutral-500">You have not submitted any original music tracks yet.</p>
                ) : (
                  <div className="divide-y divide-neutral-100">
                    {mySubmissions.map((s) => (
                      <div key={s.id} className="py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[12px] font-medium text-[#090A0D] truncate">{s.title}</p>
                          <p className="text-[11px] text-neutral-500 truncate">
                            {s.artist} · {s.genre}
                            {s.moderationNote ? ` · Note: ${s.moderationNote}` : ''}
                          </p>
                        </div>
                        <span
                          className={`text-[11px] font-medium flex items-center gap-1 shrink-0 ${
                            s.status === 'approved'
                              ? 'text-[#2463EB]'
                              : s.status === 'rejected'
                              ? 'text-red-600'
                              : 'text-neutral-500'
                          }`}
                        >
                          {s.status === 'approved' ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Approved</span>
                            </>
                          ) : s.status === 'rejected' ? (
                            <>
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Rejected</span>
                            </>
                          ) : (
                            <>
                              <Clock className="w-3.5 h-3.5" />
                              <span>Pending</span>
                            </>
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto px-5 py-1.5 divide-y divide-neutral-100">
            {/* Option for Original Video Audio */}
            <div
              onClick={() => {
                stopPreviewAudio();
                onSelectSound(null);
              }}
              className="py-3 flex items-center justify-between gap-3 cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-lg bg-neutral-100 text-neutral-700 flex items-center justify-center shrink-0">
                  <Volume2 className="w-4 h-4 stroke-[1.75]" />
                </div>
                <div className="min-w-0">
                  <p
                    className={`text-[13px] truncate ${
                      !selectedSound ? 'text-[#2463EB] font-semibold' : 'text-[#090A0D] font-medium'
                    }`}
                  >
                    Original Video / Mic Audio Only
                  </p>
                  <p className="text-[11px] text-neutral-500 truncate mt-0.5">No background music added</p>
                </div>
              </div>
              {!selectedSound ? (
                <span className="px-3 py-1.5 rounded-md bg-[#2463EB] text-white text-[11px] font-medium flex items-center gap-1 shrink-0">
                  <Check className="w-3.5 h-3.5" />
                  <span>Selected</span>
                </span>
              ) : (
                <span className="px-3 py-1.5 rounded-md border border-neutral-200 bg-white hover:bg-neutral-50 text-[#090A0D] text-[11px] font-medium shrink-0 transition-colors">
                  Use
                </span>
              )}
            </div>

            {displayedTracks.length === 0 ? (
              <div className="py-12 text-center space-y-2.5">
                {isBusySearching ? (
                  <>
                    <Loader2 className="w-6 h-6 animate-spin text-[#2463EB] mx-auto" />
                    <p className="text-[12px] font-medium text-neutral-700">
                      Searching licensed music...
                    </p>
                  </>
                ) : (
                  <>
                    <Music className="w-7 h-7 stroke-[1.5] text-neutral-300 mx-auto" />
                    <p className="text-[13px] font-medium text-[#090A0D]">
                      {tab === 'saved'
                        ? 'No saved sounds yet'
                        : searchQuery.trim()
                        ? 'No matching tracks found'
                        : tab === 'epidemic'
                        ? 'No Epidemic Sound tracks available'
                        : 'No published tracks in this section yet'}
                    </p>
                    <p className="text-[11px] text-neutral-500 max-w-xs mx-auto leading-relaxed">
                      {tab === 'saved'
                        ? 'Bookmark tracks while browsing to access them quickly here.'
                        : epidemicError
                        ? epidemicError
                        : 'Only licensed tracks appear in Music Discovery. You can submit original audio for review or record with your video sound.'}
                    </p>
                    {tab !== 'saved' && tab !== 'epidemic' && (
                      <button
                        type="button"
                        onClick={() => setTab('submit')}
                        className="px-4 py-2 bg-[#090A0D] hover:bg-neutral-800 text-white text-[12px] font-medium rounded-lg cursor-pointer transition-colors"
                      >
                        Submit Original Music
                      </button>
                    )}
                  </>
                )}
              </div>
            ) : (
              <>
                {displayedTracks.map((sound) => {
                  const isSelected = selectedSound?.id === sound.id;
                  const isPlaying = playingSoundId === sound.id;
                  const isSaved = savedSoundIds.includes(sound.id);

                  return (
                    <div
                      key={sound.id}
                      onClick={() => {
                        rememberSound(sound);
                        onSelectSound(sound);
                        onChangeMusicTrimStart(0);
                      }}
                      className="py-3 space-y-2 cursor-pointer group"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={(e) => handleTogglePreview(sound, e)}
                            className={`w-11 h-11 rounded-lg relative overflow-hidden flex items-center justify-center shrink-0 transition-transform active:scale-95 cursor-pointer bg-neutral-100 ${
                              isPlaying ? 'ring-1 ring-[#2463EB]' : ''
                            }`}
                            aria-label={isPlaying ? `Pause ${sound.title}` : `Preview ${sound.title}`}
                          >
                            {sound.coverUrl ? (
                              <>
                                <img
                                  src={sound.coverUrl}
                                  alt={sound.title}
                                  className="absolute inset-0 w-full h-full object-cover"
                                />
                                <div
                                  className={`absolute inset-0 flex items-center justify-center transition-colors ${
                                    isPlaying ? 'bg-black/50' : 'bg-black/25 group-hover:bg-black/35'
                                  }`}
                                >
                                  {isPlaying ? (
                                    <Pause className="w-3.5 h-3.5 fill-white text-white" />
                                  ) : (
                                    <Play className="w-3.5 h-3.5 fill-white text-white ml-0.5" />
                                  )}
                                </div>
                              </>
                            ) : isPlaying ? (
                              <div className="absolute inset-0 bg-[#090A0D] flex items-center justify-center">
                                <Pause className="w-3.5 h-3.5 fill-white text-white" />
                              </div>
                            ) : (
                              <Disc3 className="w-5 h-5 text-neutral-500 stroke-[1.6]" />
                            )}
                          </button>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <p
                                className={`text-[13px] truncate ${
                                  isSelected ? 'text-[#2463EB] font-semibold' : 'text-[#090A0D] font-medium'
                                }`}
                              >
                                {sound.title}
                              </p>
                              {sound.isRecommended && (
                                <span className="text-[10px] font-medium text-[#2463EB] shrink-0">
                                  · Recommended
                                </span>
                              )}
                              {sound.sourceType === 'original_audio' && (
                                <span className="text-[10px] font-medium text-neutral-500 shrink-0">
                                  · Original
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-neutral-500 truncate mt-0.5 tabular-nums">
                              {sound.artist} · {sound.genre || 'Music'} · {formatDuration(sound.durationSeconds || 30)}
                              {sound.bpm ? ` · ${sound.bpm} BPM` : ''}
                              {sound.sourceType === 'epidemic_sound' ? ' · Epidemic Sound' : ''}
                              {sound.usageCount > 0 ? ` · ${sound.usageCount.toLocaleString()} uses` : ''}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleSaveSound(sound.id, sound);
                            }}
                            className={`p-2 rounded-lg transition-colors cursor-pointer ${
                              isSaved ? 'text-[#2463EB]' : 'text-neutral-300 hover:text-[#090A0D]'
                            }`}
                            aria-label={isSaved ? 'Remove from saved sounds' : 'Save sound'}
                          >
                            <Bookmark className={`w-4 h-4 stroke-[1.75] ${isSaved ? 'fill-[#2463EB]' : ''}`} />
                          </button>

                          <span
                            className={`px-3 py-1.5 rounded-md text-[11px] font-medium transition-colors ${
                              isSelected
                                ? 'bg-[#2463EB] text-white'
                                : 'border border-neutral-200 bg-white text-[#090A0D] group-hover:bg-neutral-50'
                            }`}
                          >
                            {isSelected ? 'Selected' : 'Use'}
                          </span>
                        </div>
                      </div>

                      {/* Live Preview Scrub Progress Bar */}
                      {isPlaying && (
                        <div
                          className="pl-14 pr-1 flex items-center gap-2.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span className="text-[11px] tabular-nums text-neutral-500 w-7">
                            {formatDuration(previewProgress)}
                          </span>
                          <input
                            type="range"
                            min={0}
                            max={Math.max(1, previewDuration || sound.durationSeconds || 30)}
                            step={0.5}
                            value={previewProgress}
                            onChange={(e) => {
                              const next = Number(e.target.value);
                              setPreviewProgress(next);
                              if (audioRef.current) audioRef.current.currentTime = next;
                            }}
                            className="flex-1 studio-range-light"
                          />
                          <span className="text-[11px] tabular-nums text-neutral-500 w-7 text-right">
                            {formatDuration(previewDuration || sound.durationSeconds || 30)}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}

                {epidemicNextOffset !== null &&
                  tab !== 'saved' &&
                  tab !== 'recommended' &&
                  sourceScope !== 'catalogue' &&
                  sourceScope !== 'original' && (
                    <div className="py-3.5 flex justify-center">
                      <button
                        type="button"
                        onClick={handleLoadMoreEpidemic}
                        disabled={isLoadingMoreEpidemic}
                        className="px-4 py-2 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 disabled:opacity-50 text-[12px] font-medium text-[#090A0D] flex items-center gap-2 cursor-pointer transition-colors"
                      >
                        {isLoadingMoreEpidemic && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2463EB]" />}
                        <span>{isLoadingMoreEpidemic ? 'Loading more tracks...' : 'Load more Epidemic Sound tracks'}</span>
                      </button>
                    </div>
                  )}
              </>
            )}
          </div>
        )}

        {/* Active Audio Mixer Footer */}
        {selectedSound && showVolumeMixer && tab !== 'submit' && (
          <div className="px-5 py-3.5 border-t border-neutral-200/80 bg-neutral-50/80 space-y-2.5 shrink-0">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <Sliders className="w-3.5 h-3.5 text-[#2463EB] shrink-0 stroke-[1.75]" />
                <span className="text-[12px] font-medium text-[#090A0D] truncate">
                  Active: {selectedSound.title}
                </span>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-1.5 rounded-lg bg-[#2463EB] hover:bg-[#1D4ED8] text-white text-[12px] font-medium cursor-pointer transition-colors shrink-0"
              >
                Done
              </button>
            </div>

            {maxTrimStart > 0 && (
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-neutral-500">
                  <span>Track Start Offset</span>
                  <span className="font-medium tabular-nums text-[#090A0D]">{formatDuration(musicTrimStart)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={maxTrimStart}
                  step={1}
                  value={musicTrimStart}
                  onChange={(e) => onChangeMusicTrimStart(Number(e.target.value))}
                  className="studio-range-light"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-neutral-500">
                  <span>Original Audio</span>
                  <span className="font-medium tabular-nums text-[#090A0D]">{originalVolume}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={originalVolume}
                  onChange={(e) => onChangeOriginalVolume(Number(e.target.value))}
                  className="studio-range-light"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-neutral-500">
                  <span>Music Volume</span>
                  <span className="font-medium tabular-nums text-[#090A0D]">{musicVolume}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={musicVolume}
                  onChange={(e) => onChangeMusicVolume(Number(e.target.value))}
                  className="studio-range-light"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
