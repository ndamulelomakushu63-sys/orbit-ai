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
  Disc3,
  Image as ImageIcon,
  Clock,
  CheckCircle2,
  XCircle,
  RefreshCw,
  ArrowRight,
  ArrowLeft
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

type CategoryTab = 'suggested' | 'mood' | 'genre';
type SubView = 'browse' | 'saved' | 'submit';

const FALLBACK_MOOD_OPTIONS = [
  'Happy',
  'Chill',
  'Energetic',
  'Upbeat',
  'Romantic',
  'Sad',
  'Inspirational',
  'Dark',
  'Dreamy',
  'Hopeful'
] as const;

function formatDuration(sec: number): string {
  const safe = Math.max(0, Math.round(sec || 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function normalizeFacet(value: string): string {
  return value.trim().toLowerCase().replace(/[\s_-]+/g, '');
}

export const MusicLibraryDrawer: React.FC<MusicLibraryDrawerProps> = ({
  isOpen,
  onClose,
  selectedSound,
  onSelectSound,
  musicTrimStart,
  onChangeMusicTrimStart,
  musicVolume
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

  const [category, setCategory] = useState<CategoryTab>('suggested');
  const [subView, setSubView] = useState<SubView>('browse');
  const [selectedGenre, setSelectedGenre] = useState<string>('all');
  const [selectedMood, setSelectedMood] = useState<string>('all');
  const [sourceScope, setSourceScope] = useState<'all' | 'original'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [reloadNonce, setReloadNonce] = useState(0);
  const [failedCoverIds, setFailedCoverIds] = useState<Set<string>>(() => new Set());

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
  const [epidemicMoods, setEpidemicMoods] = useState<{ mood: string; slug: string; count: number }[]>([]);
  const [epidemicQueryMeta, setEpidemicQueryMeta] = useState<{ genre: string; mood: string }>({
    genre: 'all',
    mood: 'all'
  });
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
      setSubView('browse');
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
    if (!isOpen || subView === 'submit') return;

    if (searchDebounceTimer.current) {
      clearTimeout(searchDebounceTimer.current);
    }

    let cancelled = false;
    searchDebounceTimer.current = setTimeout(async () => {
      const qVal = searchQuery.trim() || undefined;
      const activeGenre = category === 'genre' && selectedGenre !== 'all' ? selectedGenre : undefined;
      const activeMood = category === 'mood' && selectedMood !== 'all' ? selectedMood : undefined;

      const shouldFetchCatalogue = subView === 'saved' || sourceScope !== 'original';
      const shouldFetchEpidemic = subView === 'browse' && sourceScope !== 'original';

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
              tab: category === 'suggested' ? 'popular' : 'all',
              genre: activeGenre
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
              genre: activeGenre,
              mood: activeMood,
              sort: qVal ? 'relevance' : 'popularity',
              limit: 24,
              offset: 0,
              authToken: authSessionToken
            })
              .then((res) => {
                if (cancelled) return;
                setEpidemicTracks(res.tracks);
                if (res.genres.length > 0) setEpidemicGenres(res.genres);
                if (res.moods.length > 0) setEpidemicMoods(res.moods);
                setEpidemicQueryMeta({
                  genre: activeGenre || 'all',
                  mood: activeMood || 'all'
                });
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
  }, [isOpen, subView, category, selectedGenre, selectedMood, searchQuery, sourceScope, reloadNonce, authSessionToken]);

  const handleLoadMoreEpidemic = async () => {
    if (epidemicNextOffset === null || isLoadingMoreEpidemic) return;
    setIsLoadingMoreEpidemic(true);
    setEpidemicError(null);
    try {
      const qVal = searchQuery.trim() || undefined;
      const activeGenre = category === 'genre' && selectedGenre !== 'all' ? selectedGenre : undefined;
      const activeMood = category === 'mood' && selectedMood !== 'all' ? selectedMood : undefined;
      const res = await searchEpidemicMusic({
        q: qVal,
        genre: activeGenre,
        mood: activeMood,
        sort: qVal ? 'relevance' : 'popularity',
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

  // Load creator's own music submissions when viewing Submit view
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
    if (isOpen && subView === 'submit' && currentUser && !currentUser.uid.startsWith('guest_')) {
      loadMySubmissions();
    }
  }, [isOpen, subView, currentUser?.uid]);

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

    const includeCatalogue = subView === 'saved' || sourceScope === 'all';
    const includeEpidemic = subView === 'saved' || sourceScope === 'all';
    const includeOriginal = subView === 'saved' || sourceScope === 'all' || sourceScope === 'original';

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

    if (subView === 'saved') {
      list = list.filter((s) => savedSoundIds.includes(s.id));
    } else if (sourceScope === 'original') {
      list = list.filter((s) => s.sourceType === 'original_audio' || s.isOriginalAudio);
    }

    if (subView === 'browse' && category === 'genre' && selectedGenre !== 'all' && sourceScope !== 'original') {
      const target = normalizeFacet(selectedGenre);
      const apiMatchedGenre = normalizeFacet(epidemicQueryMeta.genre) === target;
      list = list.filter((s) => {
        if (s.sourceType === 'epidemic_sound' && apiMatchedGenre) return true;
        return (
          normalizeFacet(s.genre || '') === target ||
          normalizeFacet(s.category || '') === target ||
          (s.genres || []).some((g) => normalizeFacet(g) === target) ||
          (s.moods || []).some((m) => normalizeFacet(m) === target)
        );
      });
    }

    if (subView === 'browse' && category === 'mood' && selectedMood !== 'all' && sourceScope !== 'original') {
      const target = normalizeFacet(selectedMood);
      const apiMatchedMood = normalizeFacet(epidemicQueryMeta.mood) === target;
      list = list.filter((s) => {
        if (s.sourceType === 'epidemic_sound' && apiMatchedMood) return true;
        return (
          (s.moods || []).some((m) => normalizeFacet(m) === target) ||
          (s.description || '').toLowerCase().includes(selectedMood.toLowerCase()) ||
          normalizeFacet(s.category || '') === target
        );
      });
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

    if (category === 'suggested') {
      list.sort((a, b) => {
        if (Boolean(a.isRecommended) !== Boolean(b.isRecommended)) return a.isRecommended ? -1 : 1;
        const usageDiff = (b.usageCount || 0) - (a.usageCount || 0);
        if (usageDiff !== 0) return usageDiff;
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      });
    } else {
      list.sort((a, b) => {
        const usageDiff = (b.usageCount || 0) - (a.usageCount || 0);
        if (usageDiff !== 0) return usageDiff;
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      });
    }

    return list;
  }, [
    catalogueTracks,
    epidemicTracks,
    creatorOriginalTracks,
    sourceScope,
    subView,
    category,
    selectedGenre,
    selectedMood,
    epidemicQueryMeta,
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

  const handleConfirmSelectSound = (sound: CreatorSound, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    stopPreviewAudio();
    rememberSound(sound);
    onSelectSound(sound);
    onChangeMusicTrimStart(0);
    onClose();
  };

  const handleSelectOriginalAudio = () => {
    stopPreviewAudio();
    onSelectSound(null);
    onClose();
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

  const mergedMoodsMap = new Map<string, string>();
  for (const m of epidemicMoods) {
    if (m.mood) mergedMoodsMap.set(m.mood.toLowerCase(), m.mood);
  }
  for (const t of [...catalogueTracks, ...epidemicTracks]) {
    for (const m of t.moods || []) {
      if (m && !mergedMoodsMap.has(m.toLowerCase())) {
        mergedMoodsMap.set(m.toLowerCase(), m);
      }
    }
  }
  const moodChips =
    mergedMoodsMap.size > 0
      ? Array.from(mergedMoodsMap.values())
      : [...FALLBACK_MOOD_OPTIONS];

  const isBusySearching = isLoadingCatalogue || isLoadingEpidemic;

  return (
    <div
      className="fixed inset-0 z-70 bg-black/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 select-none"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white text-[#090A0D] rounded-t-[24px] sm:rounded-2xl sm:border sm:border-neutral-200/80 shadow-2xl flex flex-col max-h-[90vh] h-[88vh] sm:h-[680px] overflow-hidden font-sans animate-cx-sheet-up"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Music library"
      >
        {/* Top Grab Handle */}
        <div className="w-9 h-1 rounded-full bg-neutral-300 mx-auto mt-2.5 mb-2 shrink-0" />

        {/* Sub-view minimal back bar (Saved / Submit Audio only) */}
        {subView !== 'browse' ? (
          <div className="px-4 pt-1 pb-3 flex items-center justify-between gap-2 shrink-0 border-b border-neutral-100">
            <button
              type="button"
              onClick={() => {
                setSubView('browse');
                setSubmitError(null);
                setSubmitSuccess(null);
              }}
              className="flex items-center gap-2 text-[14px] font-medium text-[#090A0D] hover:text-[#2463EB] transition-colors cursor-pointer py-1 pr-2"
            >
              <ArrowLeft className="w-4 h-4 stroke-[2]" />
              <span>{subView === 'saved' ? 'Saved songs' : 'Submit original audio'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-full flex items-center justify-center text-neutral-500 hover:text-[#090A0D] hover:bg-neutral-100 transition-colors cursor-pointer shrink-0"
              aria-label="Close music library"
            >
              <X className="w-4.5 h-4.5 stroke-[1.9]" />
            </button>
          </div>
        ) : (
          <div className="shrink-0 bg-white">
            {/* Search Row */}
            <div className="px-4 pt-1 pb-3 flex items-center gap-2">
              <div className="flex-1 flex items-center gap-2.5 rounded-full bg-neutral-100 focus-within:ring-2 focus-within:ring-[#2463EB]/20 px-4 py-2.5 transition-shadow">
                <Search className="w-4.5 h-4.5 text-neutral-500 shrink-0 pointer-events-none stroke-[2]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search songs"
                  className="w-full bg-transparent text-[15px] text-[#090A0D] placeholder:text-neutral-500 outline-none leading-tight"
                />
                {isBusySearching ? (
                  <Loader2 className="w-4 h-4 text-[#2463EB] animate-spin shrink-0" />
                ) : searchQuery ? (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="text-neutral-400 hover:text-[#090A0D] cursor-pointer p-0.5 rounded-full"
                    aria-label="Clear search"
                  >
                    <X className="w-4 h-4" />
                  </button>
                ) : null}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-9 h-9 rounded-full flex items-center justify-center text-neutral-500 hover:text-[#090A0D] hover:bg-neutral-100 transition-colors cursor-pointer shrink-0"
                aria-label="Close music library"
              >
                <X className="w-4.5 h-4.5 stroke-[1.9]" />
              </button>
            </div>

            {/* 3-Category Horizontal Navigation (Suggested · Mood · Genre) */}
            <div className="px-4 pb-3 flex items-center gap-2.5">
              {([
                { id: 'suggested', label: 'Suggested' },
                { id: 'mood', label: 'Mood' },
                { id: 'genre', label: 'Genre' }
              ] as const).map((item) => {
                const active = category === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setCategory(item.id);
                      if (item.id === 'suggested') {
                        setSourceScope('all');
                      }
                    }}
                    className={`px-4 py-1.5 rounded-full text-[13.5px] whitespace-nowrap transition-colors cursor-pointer border ${
                      active
                        ? 'bg-blue-50 text-[#2463EB] border-blue-200/80 font-semibold'
                        : 'bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50 font-medium'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            {/* Contextual Mood Filter Strip (only shown when Mood tab is active) */}
            {category === 'mood' && (
              <div className="px-4 pb-2.5 flex items-center gap-2 overflow-x-auto no-scrollbar">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedMood('all');
                    setSourceScope('all');
                  }}
                  className={`px-3 py-1 rounded-full text-[12px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    selectedMood === 'all' && sourceScope === 'all'
                      ? 'bg-[#090A0D] text-white'
                      : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200/80'
                  }`}
                >
                  All moods
                </button>
                {moodChips.map((mood) => {
                  const active =
                    sourceScope !== 'original' && normalizeFacet(selectedMood) === normalizeFacet(mood);
                  return (
                    <button
                      key={mood}
                      type="button"
                      onClick={() => {
                        setSourceScope('all');
                        setSelectedMood(active ? 'all' : mood);
                      }}
                      className={`px-3 py-1 rounded-full text-[12px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#090A0D] text-white'
                          : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200/80'
                      }`}
                    >
                      {mood}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Contextual Genre Filter Strip (only shown when Genre tab is active) */}
            {category === 'genre' && (
              <div className="px-4 pb-2.5 flex items-center gap-2 overflow-x-auto no-scrollbar">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedGenre('all');
                    setSourceScope('all');
                  }}
                  className={`px-3 py-1 rounded-full text-[12px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    selectedGenre === 'all' && sourceScope === 'all'
                      ? 'bg-[#090A0D] text-white'
                      : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200/80'
                  }`}
                >
                  All genres
                </button>
                <button
                  type="button"
                  onClick={() => setSourceScope(sourceScope === 'original' ? 'all' : 'original')}
                  className={`px-3 py-1 rounded-full text-[12px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    sourceScope === 'original'
                      ? 'bg-[#090A0D] text-white'
                      : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200/80'
                  }`}
                >
                  Creator Original
                </button>
                {genreChips.map((genre) => {
                  const active =
                    sourceScope !== 'original' && normalizeFacet(selectedGenre) === normalizeFacet(genre);
                  return (
                    <button
                      key={genre}
                      type="button"
                      onClick={() => {
                        setSourceScope('all');
                        setSelectedGenre(active ? 'all' : genre);
                      }}
                      className={`px-3 py-1 rounded-full text-[12px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#090A0D] text-white'
                          : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200/80'
                      }`}
                    >
                      {genre}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Saved view quick search bar */}
        {subView === 'saved' && (
          <div className="px-4 py-2.5 shrink-0">
            <div className="flex items-center gap-2.5 rounded-full bg-neutral-100 px-4 py-2">
              <Search className="w-4 h-4 text-neutral-500 shrink-0 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search saved songs"
                className="w-full bg-transparent text-[14px] text-[#090A0D] placeholder:text-neutral-500 outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-neutral-400 hover:text-[#090A0D] cursor-pointer p-0.5"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Inline Error Banners (Playback / Catalogue / Epidemic Sound API) */}
        {(audioError || catalogueError || epidemicError) && subView !== 'submit' && (
          <div className="px-4 pt-1 pb-2 space-y-1.5 shrink-0">
            {(audioError || catalogueError) && (
              <div className="px-3 py-2 rounded-xl bg-red-50 border border-red-200/70 text-[12px] text-red-700 flex items-center gap-2">
                <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                <span className="flex-1 truncate">{audioError || catalogueError}</span>
              </div>
            )}
            {epidemicError && subView === 'browse' && (
              <div className="px-3 py-2 rounded-xl bg-red-50 border border-red-200/70 text-[12px] text-red-700 flex items-center gap-2">
                <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                <span className="flex-1">{epidemicError}</span>
                <button
                  type="button"
                  onClick={() => setReloadNonce((n) => n + 1)}
                  className="px-2.5 py-1 rounded-full bg-white border border-red-200 text-red-700 hover:bg-red-100 text-[11px] font-medium flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Retry</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* BODY: Track List OR Submit Original Audio View */}
        {subView === 'submit' ? (
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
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

            <p className="text-[13px] text-neutral-500 leading-relaxed">
              Submit original or properly licensed tracks. Approved audio appears in Creator X music search.
            </p>

            {!currentUser || currentUser.uid.startsWith('guest_') ? (
              <div className="py-6 border-y border-neutral-100 space-y-3">
                <p className="text-[13px] text-neutral-600">
                  Sign in to your Creator X account to submit original audio and track approval status.
                </p>
                <button
                  type="button"
                  onClick={() => openAuthModal('login')}
                  className="px-5 py-2.5 bg-[#2463EB] hover:bg-[#1D4ED8] text-white text-[13px] font-medium rounded-full cursor-pointer transition-colors"
                >
                  Log in to Submit
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmitOriginalMusic} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-[12px] font-medium text-neutral-600 mb-1">
                      Audio File (MP3, WAV, M4A, OGG) *
                    </label>
                    <button
                      type="button"
                      onClick={() => subAudioInputRef.current?.click()}
                      className="w-full px-3.5 py-2.5 border border-dashed border-neutral-300 hover:border-[#2463EB] rounded-xl text-left flex items-center gap-3 cursor-pointer transition-colors bg-neutral-50"
                    >
                      <Upload className="w-4 h-4 text-[#2463EB] shrink-0 stroke-[1.75]" />
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] font-medium text-[#090A0D] truncate">
                          {subAudioFile ? subAudioFile.name : 'Choose audio file'}
                        </p>
                        <p className="text-[11px] text-neutral-500 tabular-nums">
                          {subAudioFile ? formatDuration(subDuration) : 'Max 25 MB'}
                        </p>
                      </div>
                    </button>
                  </div>

                  <div>
                    <label className="block text-[12px] font-medium text-neutral-600 mb-1">
                      Artwork (Optional)
                    </label>
                    <button
                      type="button"
                      onClick={() => subCoverInputRef.current?.click()}
                      className="w-full h-[58px] rounded-xl border border-dashed border-neutral-300 hover:border-[#2463EB] flex items-center justify-center overflow-hidden bg-neutral-50 cursor-pointer transition-colors"
                    >
                      {subCoverPreviewUrl ? (
                        <img src={subCoverPreviewUrl} alt="Artwork" className="w-full h-full object-cover" />
                      ) : (
                        <div className="flex items-center gap-1.5 text-neutral-500 text-[12px] font-medium">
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
                    <label className="block text-[12px] font-medium text-neutral-600 mb-1">Song Title *</label>
                    <input
                      type="text"
                      required
                      value={subTitle}
                      onChange={(e) => setSubTitle(e.target.value)}
                      placeholder="Track title"
                      className="w-full px-3.5 py-2.5 text-[13px] border border-neutral-200 rounded-xl outline-none focus:border-[#2463EB] text-[#090A0D] placeholder:text-neutral-400 transition-colors"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-medium text-neutral-600 mb-1">Artist Name *</label>
                    <input
                      type="text"
                      required
                      value={subArtist}
                      onChange={(e) => setSubArtist(e.target.value)}
                      placeholder="Your artist name"
                      className="w-full px-3.5 py-2.5 text-[13px] border border-neutral-200 rounded-xl outline-none focus:border-[#2463EB] text-[#090A0D] placeholder:text-neutral-400 transition-colors"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[12px] font-medium text-neutral-600 mb-1">Genre *</label>
                    <select
                      value={subGenre}
                      onChange={(e) => setSubGenre(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-[13px] border border-neutral-200 rounded-xl bg-white text-[#090A0D] outline-none focus:border-[#2463EB] transition-colors"
                    >
                      {MUSIC_GENRE_OPTIONS.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[12px] font-medium text-neutral-600 mb-1">Description</label>
                    <input
                      type="text"
                      value={subDescription}
                      onChange={(e) => setSubDescription(e.target.value)}
                      placeholder="Original beat, vocals, mood..."
                      className="w-full px-3.5 py-2.5 text-[13px] border border-neutral-200 rounded-xl outline-none focus:border-[#2463EB] text-[#090A0D] placeholder:text-neutral-400 transition-colors"
                    />
                  </div>
                </div>

                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-neutral-50 border border-neutral-200/80 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={subRightsConfirmed}
                    onChange={(e) => setSubRightsConfirmed(e.target.checked)}
                    className="w-4 h-4 accent-[#2463EB] mt-0.5 shrink-0"
                  />
                  <span className="text-[12px] text-neutral-600 leading-relaxed">
                    I confirm that I am the creator or hold full legal distribution rights to this audio track and authorize Creator X creators to use it in videos.
                  </span>
                </label>

                {submitError && (
                  <div className="p-2.5 rounded-xl bg-red-50 border border-red-200/70 text-[12px] text-red-700 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{submitError}</span>
                  </div>
                )}

                {submitSuccess && (
                  <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200/70 text-[12px] text-[#1D4ED8] flex items-center gap-2">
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
                  className="w-full py-2.5 bg-[#2463EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white text-[13px] font-medium rounded-full cursor-pointer flex items-center justify-center gap-2 transition-colors"
                >
                  {isSubmitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4 stroke-[1.75]" />
                  )}
                  <span>Submit for Moderation Review</span>
                </button>
              </form>
            )}

            {/* Creator's Submissions Status Tracker */}
            {currentUser && !currentUser.uid.startsWith('guest_') && (
              <div className="pt-4 border-t border-neutral-100 space-y-2">
                <h5 className="text-[13px] font-semibold text-[#090A0D]">My Submissions</h5>
                {loadingSubmissions ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#2463EB]" />
                ) : mySubmissions.length === 0 ? (
                  <p className="text-[12px] text-neutral-500">
                    You have not submitted any original music tracks yet.
                  </p>
                ) : (
                  <div className="divide-y divide-neutral-100">
                    {mySubmissions.map((s) => (
                      <div key={s.id} className="py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[13px] font-medium text-[#090A0D] truncate">{s.title}</p>
                          <p className="text-[12px] text-neutral-500 truncate">
                            {s.artist} · {s.genre}
                            {s.moderationNote ? ` · Note: ${s.moderationNote}` : ''}
                          </p>
                        </div>
                        <span
                          className={`text-[12px] font-medium flex items-center gap-1 shrink-0 ${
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
          <div className="flex-1 overflow-y-auto px-4 pb-2 divide-y divide-neutral-100/80">
            {displayedTracks.length === 0 ? (
              <div className="py-16 text-center space-y-2.5">
                {isBusySearching ? (
                  <>
                    <Loader2 className="w-6 h-6 animate-spin text-[#2463EB] mx-auto" />
                    <p className="text-[13px] font-medium text-neutral-600">Searching songs...</p>
                  </>
                ) : (
                  <>
                    <Music className="w-7 h-7 stroke-[1.5] text-neutral-300 mx-auto" />
                    <p className="text-[14px] font-medium text-[#090A0D]">
                      {subView === 'saved'
                        ? 'No saved songs yet'
                        : searchQuery.trim()
                        ? 'No matching songs found'
                        : 'No songs available here yet'}
                    </p>
                    <p className="text-[12px] text-neutral-500 max-w-xs mx-auto leading-relaxed">
                      {subView === 'saved'
                        ? 'Preview a song and tap the bookmark icon to save it here.'
                        : epidemicError
                        ? epidemicError
                        : 'Try another search term, switch category, or submit your own original audio.'}
                    </p>
                  </>
                )}
              </div>
            ) : (
              <>
                {displayedTracks.map((sound) => {
                  const isSelected = selectedSound?.id === sound.id;
                  const isPlaying = playingSoundId === sound.id;
                  const isSaved = savedSoundIds.includes(sound.id);
                  const hasWorkingCover = Boolean(sound.coverUrl) && !failedCoverIds.has(sound.id);

                  return (
                    <div
                      key={sound.id}
                      onClick={(e) => handleTogglePreview(sound, e)}
                      className="py-2.5 cursor-pointer group"
                    >
                      <div className="flex items-center gap-3.5">
                        {/* Left: Square Album Artwork with Centered Play / Pause Overlay */}
                        <button
                          type="button"
                          onClick={(e) => handleTogglePreview(sound, e)}
                          className={`w-[52px] h-[52px] rounded-lg relative overflow-hidden flex items-center justify-center shrink-0 transition-transform active:scale-95 cursor-pointer bg-neutral-100 ${
                            isPlaying ? 'ring-2 ring-[#2463EB]/40' : ''
                          }`}
                          aria-label={isPlaying ? `Pause ${sound.title}` : `Preview ${sound.title}`}
                        >
                          {hasWorkingCover ? (
                            <>
                              <img
                                src={sound.coverUrl}
                                alt={sound.title}
                                referrerPolicy="no-referrer"
                                onError={() => {
                                  setFailedCoverIds((prev) => {
                                    const next = new Set(prev);
                                    next.add(sound.id);
                                    return next;
                                  });
                                }}
                                className="absolute inset-0 w-full h-full object-cover"
                              />
                              <div
                                className={`absolute inset-0 flex items-center justify-center transition-colors ${
                                  isPlaying ? 'bg-black/45' : 'bg-black/25 group-hover:bg-black/35'
                                }`}
                              >
                                {isPlaying ? (
                                  <Pause className="w-4.5 h-4.5 fill-white text-white" />
                                ) : (
                                  <Play className="w-4.5 h-4.5 fill-white text-white ml-0.5" />
                                )}
                              </div>
                            </>
                          ) : (
                            <div
                              className={`absolute inset-0 flex items-center justify-center transition-colors ${
                                isPlaying ? 'bg-[#090A0D]' : 'bg-neutral-100 group-hover:bg-neutral-200/80'
                              }`}
                            >
                              {isPlaying ? (
                                <Pause className="w-4.5 h-4.5 fill-white text-white" />
                              ) : (
                                <Disc3 className="w-5 h-5 text-neutral-400 stroke-[1.6]" />
                              )}
                            </div>
                          )}
                        </button>

                        {/* Middle: Title + Artist · Duration */}
                        <div className="min-w-0 flex-1">
                          <p
                            className={`text-[15px] leading-snug truncate ${
                              isSelected
                                ? 'text-[#2463EB] font-semibold'
                                : 'text-[#090A0D] font-medium'
                            }`}
                          >
                            {sound.title}
                          </p>
                          <p className="text-[13px] leading-snug text-neutral-500 truncate mt-0.5 tabular-nums">
                            {sound.artist} · {formatDuration(sound.durationSeconds || 30)}
                          </p>
                        </div>

                        {/* Right: Single Circular Right-Facing Arrow Selection Button */}
                        <button
                          type="button"
                          onClick={(e) => handleConfirmSelectSound(sound, e)}
                          className={`w-10 h-10 rounded-full shrink-0 flex items-center justify-center transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-blue-50 text-[#2463EB] ring-1 ring-blue-200 hover:bg-blue-100'
                              : 'bg-neutral-100 text-[#090A0D] hover:bg-neutral-200'
                          }`}
                          aria-label={`Select ${sound.title}`}
                        >
                          <ArrowRight className="w-4.5 h-4.5 stroke-[2]" />
                        </button>
                      </div>

                      {/* Slim Preview Progress & Save Control (revealed only while playing) */}
                      {isPlaying && (
                        <div
                          className="pl-[66px] pr-1 pt-2 flex items-center gap-2.5"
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
                            aria-label="Preview position"
                          />
                          <span className="text-[11px] tabular-nums text-neutral-500 w-7 text-right">
                            {formatDuration(previewDuration || sound.durationSeconds || 30)}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleSaveSound(sound.id, sound);
                            }}
                            className={`p-1 rounded-full transition-colors cursor-pointer shrink-0 ${
                              isSaved ? 'text-[#2463EB]' : 'text-neutral-400 hover:text-[#090A0D]'
                            }`}
                            aria-label={isSaved ? 'Remove from saved songs' : 'Save song'}
                          >
                            <Bookmark
                              className={`w-4 h-4 stroke-[1.8] ${isSaved ? 'fill-[#2463EB]' : ''}`}
                            />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}

                {epidemicNextOffset !== null && subView === 'browse' && sourceScope !== 'original' && (
                  <div className="py-4 flex justify-center">
                    <button
                      type="button"
                      onClick={handleLoadMoreEpidemic}
                      disabled={isLoadingMoreEpidemic}
                      className="px-4 py-2 rounded-full bg-neutral-100 hover:bg-neutral-200 disabled:opacity-50 text-[12.5px] font-medium text-[#090A0D] flex items-center gap-2 cursor-pointer transition-colors"
                    >
                      {isLoadingMoreEpidemic && (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2463EB]" />
                      )}
                      <span>{isLoadingMoreEpidemic ? 'Loading more...' : 'Load more songs'}</span>
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* Quiet Bottom Utility Strip (preserves Original Audio, Saved, and Submit Audio) */}
        {subView !== 'submit' && (
          <div className="px-4 py-2.5 border-t border-neutral-100 bg-white flex items-center justify-between gap-3 text-[12px] shrink-0">
            <button
              type="button"
              onClick={handleSelectOriginalAudio}
              className={`flex items-center gap-1.5 font-medium transition-colors cursor-pointer ${
                !selectedSound ? 'text-[#2463EB]' : 'text-neutral-500 hover:text-[#090A0D]'
              }`}
            >
              {!selectedSound ? (
                <Check className="w-3.5 h-3.5 stroke-[2.2]" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 stroke-[1.8]" />
              )}
              <span>Original audio only</span>
            </button>

            <div className="flex items-center gap-4">
              {subView !== 'saved' && (
                <button
                  type="button"
                  onClick={() => setSubView('saved')}
                  className="text-neutral-500 hover:text-[#090A0D] font-medium transition-colors cursor-pointer tabular-nums"
                >
                  {savedSoundIds.length > 0 ? `Saved (${savedSoundIds.length})` : 'Saved'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setSubView('submit')}
                className="text-neutral-500 hover:text-[#090A0D] font-medium transition-colors cursor-pointer"
              >
                Submit audio
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
