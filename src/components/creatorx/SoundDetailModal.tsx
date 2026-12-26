import React, { useEffect, useRef, useState } from 'react';
import { 
  X, 
  Disc3, 
  Music, 
  Bookmark, 
  Play, 
  Pause,
  Plus, 
  Share2
} from 'lucide-react';
import { CreatorSound } from '../../types';
import { useCreatorX } from '../../services/creatorxState';

interface SoundDetailModalProps {
  sound: CreatorSound | null;
  isOpen: boolean;
  onClose: () => void;
}

export const SoundDetailModal: React.FC<SoundDetailModalProps> = ({ sound, isOpen, onClose }) => {
  const { 
    videos, 
    playVideoById, 
    setCurrentTab, 
    savedSoundIds, 
    toggleSaveSound,
    setSelectedSoundForCreate,
    openCreatePicker
  } = useCreatorX();

  const [isPlayingPreview, setIsPlayingPreview] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (!isOpen) {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.removeAttribute('src');
        audioRef.current.load();
      }
      setIsPlayingPreview(false);
    }
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      setIsPlayingPreview(false);
    };
  }, [isOpen, sound?.id]);

  if (!isOpen || !sound) return null;

  const isSaved = savedSoundIds.includes(sound.id);

  // Filter videos that use this sound
  const matchingVideos = videos.filter(v => 
    v.soundId === sound.id || 
    (v.soundTitle && sound.title && v.soundTitle.toLowerCase() === sound.title.toLowerCase())
  );

  const playableAudioUrl = sound.audioUrl || matchingVideos.find((v) => v.soundAudioUrl || v.videoUrl)?.soundAudioUrl;

  const handleTogglePreview = async () => {
    if (!playableAudioUrl) return;
    if (isPlayingPreview) {
      audioRef.current?.pause();
      setIsPlayingPreview(false);
      return;
    }
    if (!audioRef.current) {
      audioRef.current = new Audio();
    }
    const el = audioRef.current;
    el.pause();
    el.src = playableAudioUrl;
    el.onended = () => setIsPlayingPreview(false);
    el.onerror = () => setIsPlayingPreview(false);
    setIsPlayingPreview(true);
    try {
      await el.play();
    } catch {
      setIsPlayingPreview(false);
    }
  };

  const handleUseSound = () => {
    if (audioRef.current) audioRef.current.pause();
    setIsPlayingPreview(false);
    setSelectedSoundForCreate(sound);
    openCreatePicker();
    onClose();
  };

  const handleShareSound = async () => {
    const soundUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}/?sound=${encodeURIComponent(sound.id)}`
        : `https://creator-x-eosin.vercel.app/?sound=${encodeURIComponent(sound.id)}`;

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${sound.title} — Creator X`,
          text: `Listen to ${sound.title} by ${sound.artist} on Creator X`,
          url: soundUrl
        });
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
      }
    }

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(soundUrl).catch(() => {});
    }
  };

  return (
    <div 
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 select-none animate-fadeIn"
      onClick={onClose}
    >
      <div 
        className="w-full sm:max-w-md bg-[#F6F7F9] border border-neutral-200 rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[85vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Top Bar */}
        <div className="flex items-center justify-between px-5 h-14 border-b border-neutral-100 bg-white shrink-0">
          <div className="flex items-center gap-2.5">
            <Music className="w-5 h-5 text-neutral-900 stroke-[1.75]" />
            <span className="text-[16px] font-semibold text-black tracking-tight">
              Sound
            </span>
          </div>
          <div className="flex items-center gap-0.5 -mr-2">
            <button
              onClick={handleShareSound}
              className="w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center text-neutral-900 hover:text-black rounded-full hover:bg-neutral-100 transition-colors cursor-pointer"
              title="Share sound link"
              aria-label="Share sound link"
            >
              <Share2 className="w-[18px] h-[18px] stroke-[1.75]" />
            </button>
            <button
              onClick={onClose}
              className="w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center text-neutral-900 hover:text-black rounded-full hover:bg-neutral-100 transition-colors cursor-pointer"
              aria-label="Close"
            >
              <X className="w-5 h-5 stroke-[1.75]" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Sound Hero Card */}
          <div className="flex items-center gap-4 p-4 rounded-2xl bg-white">
            {/* Artwork Record with Play Toggle */}
            <button
              type="button"
              onClick={handleTogglePreview}
              disabled={!playableAudioUrl}
              className="relative w-20 h-20 rounded-2xl bg-neutral-100 overflow-hidden shrink-0 border border-neutral-200 flex items-center justify-center cursor-pointer disabled:cursor-default group"
              aria-label={isPlayingPreview ? 'Pause sound' : 'Preview sound'}
            >
              {sound.coverUrl ? (
                <img 
                  src={sound.coverUrl} 
                  alt={sound.title} 
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-neutral-100 flex items-center justify-center">
                  <Disc3 className="w-9 h-9 text-neutral-900 stroke-[1.5]" />
                </div>
              )}
              {playableAudioUrl && (
                <div className="absolute inset-0 bg-black/25 flex items-center justify-center">
                  <div className="w-8 h-8 rounded-full bg-white text-black flex items-center justify-center shadow">
                    {isPlayingPreview ? (
                      <Pause className="w-4 h-4 fill-black" />
                    ) : (
                      <Play className="w-4 h-4 fill-black ml-0.5" />
                    )}
                  </div>
                </div>
              )}
            </button>

            {/* Sound Info */}
            <div className="flex-1 min-w-0 space-y-1">
              <h2 className="text-[15px] font-semibold text-black tracking-tight truncate">
                {sound.title}
              </h2>
              <p className="text-xs text-neutral-900 truncate">
                {sound.artist || "Original audio"}
              </p>
              <div className="flex items-center gap-1.5 pt-1 text-xs text-neutral-900 tabular-nums flex-wrap">
                <span className="text-black font-medium tabular-nums">
                  {matchingVideos.length > 0 ? matchingVideos.length : sound.usageCount} {(matchingVideos.length > 0 ? matchingVideos.length : sound.usageCount) === 1 ? 'video' : 'videos'}
                </span>
                {sound.genre && (
                  <>
                    <span>·</span>
                    <span>{sound.genre}</span>
                  </>
                )}
                {sound.isOriginalAudio && (
                  <>
                    <span>·</span>
                    <span>Original</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Action Row: Use Sound & Save Sound */}
          <div className="flex gap-2">
            <button
              onClick={handleUseSound}
              className="flex-1 min-h-[44px] py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2"
            >
              <Plus className="w-4 h-4 stroke-[2]" />
              <span>Use this sound</span>
            </button>

            <button
              onClick={() => toggleSaveSound(sound.id, sound)}
              className={`min-w-[44px] min-h-[44px] px-3.5 rounded-xl border transition-colors cursor-pointer flex items-center justify-center ${
                isSaved 
                  ? 'bg-white border-blue-200 text-blue-600' 
                  : 'bg-white border-neutral-200 text-neutral-900 hover:text-black'
              }`}
              title={isSaved ? "Saved in collection" : "Save sound"}
              aria-label={isSaved ? "Saved" : "Save"}
            >
              <Bookmark className={`w-4 h-4 stroke-[1.75] ${isSaved ? 'fill-blue-600 text-blue-600' : ''}`} />
            </button>
          </div>

          {/* Videos Using This Sound */}
          <div className="space-y-2.5 pt-1">
            <h3 className="text-xs font-medium text-neutral-900 px-1">
              Videos using this sound ({matchingVideos.length})
            </h3>

            {matchingVideos.length === 0 ? (
              <div className="py-10 text-center space-y-2 bg-white rounded-2xl p-4">
                <Disc3 className="w-8 h-8 text-neutral-300 stroke-[1.5] mx-auto" />
                <p className="text-xs font-semibold text-black">Be the first to create with this sound</p>
                <p className="text-[11px] text-neutral-900">
                  Tap "Use this sound" to record or upload a video with this track.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {matchingVideos.map((vid) => (
                  <div
                    key={vid.id}
                    onClick={() => {
                      playVideoById(vid.id);
                      onClose();
                    }}
                    className="relative rounded-xl overflow-hidden bg-neutral-200 aspect-9/16 cursor-pointer group"
                  >
                    <img
                      src={vid.thumbnailUrl || "/og-creatorx.svg"}
                      alt={vid.caption}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent flex items-end p-2">
                      <span className="text-[11px] font-semibold tabular-nums text-white flex items-center gap-1">
                        <Play className="w-3 h-3 fill-white" />
                        <span>{vid.viewsCount}</span>
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
