import React, { useRef, useEffect, useState } from 'react';
import { 
  Heart, 
  MessageCircle, 
  Bookmark, 
  Share2, 
  Play, 
  Pause, 
  Plus, 
  Flag,
  Music,
  Disc3,
  ArrowLeft,
  ThumbsUp
} from 'lucide-react';
import { CreatorVideo, CreatorSound } from '../../types';
import { useCreatorX } from '../../services/creatorxState';
import { VerifiedBadge } from './VerifiedBadge';

interface VideoItemProps {
  video: CreatorVideo;
  isActive: boolean;
  isArenaMode?: boolean;
  arenaParticipantId?: string;
  onBackFromArena?: () => void;
}

export const VideoItem: React.FC<VideoItemProps> = ({ 
  video, 
  isActive, 
  isArenaMode = false,
  arenaParticipantId,
  onBackFromArena 
}) => {
  const { 
    isMuted, 
    likeVideo, 
    followCreator, 
    savedVideoIds,
    toggleSaveVideo,
    setActiveCommentsVideoId, 
    shareVideo, 
    setActiveReportTarget,
    setSelectedCompetitionId,
    setCurrentTab,
    setViewingCreatorId,
    likedVideoIds,
    followedCreatorIds,
    setActiveSound,
    sounds,
    currentUser,
    verificationData,
    creators,
    competitionEntries,
    hasVotedInCompetition,
    getVotedEntryForCompetition,
    voteParticipant,
    recordVideoView
  } = useCreatorX();

  const videoRef = useRef<HTMLVideoElement>(null);
  const photoAudioRef = useRef<HTMLAudioElement>(null);
  const recordedViewVideoIdRef = useRef<string | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isBuffering, setIsBuffering] = useState<boolean>(false);
  const [showPlayIcon, setShowPlayIcon] = useState<boolean>(false);
  const [videoError, setVideoError] = useState<boolean>(false);
  const [retryKey, setRetryKey] = useState<number>(0);
  const [progress, setProgress] = useState<number>(0);
  const [showHeartBurst, setShowHeartBurst] = useState<boolean>(false);
  const [voteNotice, setVoteNotice] = useState<string | null>(null);

  const isImagePost =
    video.mediaType === 'image' ||
    video.videoUrl.startsWith('data:image/') ||
    /\.(jpg|jpeg|png|webp)(\?.*)?$/i.test(video.videoUrl);

  const lastTapRef = useRef<number>(0);

  const isLiked = likedVideoIds.includes(video.id) || video.isLiked;
  const isFollowing = followedCreatorIds.includes(video.creatorId) || followedCreatorIds.includes(video.creatorUsername) || video.isFollowing;
  const isSaved = savedVideoIds.includes(video.id) || video.isSaved;
  const matchedCreator = creators.find(
    (c) => c.id === video.creatorId || c.username === video.creatorUsername
  );
  const isCreatorVerified = Boolean(
    video.isVerified ||
    matchedCreator?.isVerified ||
    (currentUser &&
      (video.creatorId === currentUser.uid || video.creatorUsername === currentUser.username) &&
      verificationData?.status === 'approved')
  );

  const arenaEntry = isArenaMode && arenaParticipantId
    ? competitionEntries.find((e) => e.id === arenaParticipantId)
    : undefined;
  const arenaVotes = arenaEntry ? (arenaEntry.votesCount ?? arenaEntry.upvotesCount ?? 0) : 0;
  const hasVotedInThisComp = arenaEntry ? hasVotedInCompetition(arenaEntry.competitionId) : false;
  const votedEntryId = arenaEntry ? getVotedEntryForCompetition(arenaEntry.competitionId) : null;
  const isVotedForThisEntry = Boolean(
    arenaEntry && (votedEntryId === arenaEntry.id || arenaEntry.userVote === 'up')
  );
  const isOwnArenaEntry = Boolean(
    arenaEntry &&
    ((currentUser?.uid && arenaEntry.creatorId === currentUser.uid) ||
      (currentUser?.username && arenaEntry.creatorUsername.toLowerCase() === currentUser.username.toLowerCase()))
  );

  const handleArenaVote = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!arenaEntry) return;
    if (isOwnArenaEntry) {
      setVoteNotice('You cannot vote for your own entry.');
      setTimeout(() => setVoteNotice(null), 3000);
      return;
    }
    const res = await voteParticipant(arenaEntry.id);
    setVoteNotice(res.message);
    setTimeout(() => setVoteNotice(null), 3200);
  };

  const handleVideoError = () => {
    setIsBuffering(false);
    setIsPlaying(false);
    setVideoError(true);
  };

  // Sound Metadata resolution
  const soundTitle = video.soundTitle || `Original Sound - @${video.creatorUsername}`;
  const soundArtist = video.soundArtist || video.creatorName;
  const soundCover = video.soundCoverUrl || video.creatorAvatar;

  // Handle Playback State
  useEffect(() => {
    if (isImagePost) {
      setIsBuffering(false);
      const audioEl = photoAudioRef.current;
      if (isActive) {
        setIsPlaying(true);
        if (audioEl && video.soundAudioUrl) {
          audioEl.currentTime = video.soundTrimStart || 0;
          audioEl.muted = isMuted;
          audioEl.volume = Math.max(0, Math.min(1, (video.musicVolume ?? 80) / 100));
          audioEl.play().catch(() => {});
        }
      } else {
        setIsPlaying(false);
        audioEl?.pause();
      }
      return;
    }

    const videoEl = videoRef.current;
    const bgAudioEl = photoAudioRef.current;
    if (!videoEl) return;

    const shouldPlayOverlayMusic = Boolean(video.soundAudioUrl && !video.editorBakedAudio);

    if (isActive) {
      setVideoError(false);
      setIsBuffering(true);
      videoEl.currentTime = 0;
      if (typeof video.originalAudioVolume === 'number' && !video.editorBakedAudio) {
        videoEl.volume = Math.max(0, Math.min(1, video.originalAudioVolume / 100));
      }
      const playPromise = videoEl.play();
      if (playPromise !== undefined) {
        playPromise
          .then(() => {
            setIsPlaying(true);
            setIsBuffering(false);
          })
          .catch((err) => {
            console.warn("[VideoItem] Autoplay prevented, retrying muted:", err);
            videoEl.muted = true;
            videoEl.play()
              .then(() => {
                setIsPlaying(true);
                setIsBuffering(false);
              })
              .catch(() => {
                setIsPlaying(false);
                setIsBuffering(false);
              });
          });
      }
      if (shouldPlayOverlayMusic && bgAudioEl) {
        bgAudioEl.currentTime = video.soundTrimStart || 0;
        bgAudioEl.muted = isMuted;
        bgAudioEl.volume = Math.max(0, Math.min(1, (video.musicVolume ?? 80) / 100));
        bgAudioEl.play().catch(() => {});
      }
    } else {
      videoEl.pause();
      bgAudioEl?.pause();
      setIsPlaying(false);
      setIsBuffering(false);
    }
  }, [isActive, retryKey, isImagePost, video.soundAudioUrl, video.editorBakedAudio]);

  // Sync muted property
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = isMuted;
    }
    if (photoAudioRef.current) {
      photoAudioRef.current.muted = isMuted;
    }
  }, [isMuted]);

  // Reset error state if video changes
  useEffect(() => {
    setVideoError(false);
    setIsBuffering(false);
  }, [video.id, video.videoUrl]);

  // Record genuine video view once per video session after 1.8s of active viewing
  useEffect(() => {
    if (!isActive || !video.id || video.isSample) return;
    if (recordedViewVideoIdRef.current === video.id) return;
    const timer = setTimeout(() => {
      recordedViewVideoIdRef.current = video.id;
      recordVideoView(video.id);
    }, 1800);
    return () => clearTimeout(timer);
  }, [isActive, video.id, video.isSample]);

  const handleTimeUpdate = () => {
    if (videoRef.current) {
      const current = videoRef.current.currentTime;
      const total = videoRef.current.duration || 1;
      setProgress((current / total) * 100);
    }
  };

  const togglePlayPause = () => {
    const now = Date.now();
    // Double tap to like
    if (now - lastTapRef.current < 300) {
      if (!isLiked) {
        likeVideo(video.id);
      }
      setShowHeartBurst(true);
      setTimeout(() => setShowHeartBurst(false), 800);
      lastTapRef.current = 0;
      return;
    }
    lastTapRef.current = now;

    if (isImagePost) {
      const bgAudioEl = photoAudioRef.current;
      if (bgAudioEl) {
        if (bgAudioEl.paused) {
          bgAudioEl.play().then(() => setIsPlaying(true)).catch(() => {});
        } else {
          bgAudioEl.pause();
          setIsPlaying(false);
        }
      } else {
        setIsPlaying((p) => !p);
      }
      setShowPlayIcon(true);
      setTimeout(() => setShowPlayIcon(false), 500);
      return;
    }

    const videoEl = videoRef.current;
    if (!videoEl) return;

    if (videoEl.paused) {
      videoEl.play().then(() => setIsPlaying(true)).catch(() => {});
      if (video.soundAudioUrl && !video.editorBakedAudio) {
        photoAudioRef.current?.play().catch(() => {});
      }
      setShowPlayIcon(true);
      setTimeout(() => setShowPlayIcon(false), 500);
    } else {
      videoEl.pause();
      photoAudioRef.current?.pause();
      setIsPlaying(false);
      setShowPlayIcon(true);
      setTimeout(() => setShowPlayIcon(false), 500);
    }
  };

  const handleOpenProfile = (e: React.MouseEvent) => {
    e.stopPropagation();
    setViewingCreatorId(video.creatorId || video.creatorUsername);
    setCurrentTab('profile');
  };

  const handleOpenCompetition = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (video.competitionId) {
      setSelectedCompetitionId(video.competitionId);
      setCurrentTab('arena');
    }
  };

  const handleOpenSound = (e: React.MouseEvent) => {
    e.stopPropagation();
    const matched = sounds.find(s => s.id === video.soundId || s.title.toLowerCase() === soundTitle.toLowerCase());
    const soundData: CreatorSound = matched || {
      id: video.soundId || `sound-${video.id}`,
      title: soundTitle,
      artist: soundArtist,
      creatorId: video.creatorId,
      creatorUsername: video.creatorUsername,
      coverUrl: soundCover,
      audioUrl: video.soundAudioUrl || (video.isOriginalAudio ? video.videoUrl : undefined),
      isOriginalAudio: video.isOriginalAudio ?? true,
      usageCount: 1,
      durationSeconds: video.durationSeconds || 15
    };
    setActiveSound(soundData);
  };

  return (
    <div 
      className="relative w-full h-full bg-black flex items-center justify-center select-none overflow-hidden"
      onClick={togglePlayPause}
    >
      {/* Arena Mode Dedicated Minimal Top Bar */}
      {isArenaMode && (
        <div 
          className="absolute top-0 left-0 right-0 z-30 px-4 pt-3 pb-2 flex items-center justify-between bg-gradient-to-b from-black/80 via-black/40 to-transparent pointer-events-auto"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            onClick={() => onBackFromArena?.()}
            className="p-1.5 rounded-full bg-black/40 hover:bg-black/70 text-white transition-colors cursor-pointer"
            aria-label="Back to competition list"
            title="Back to participants"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-1 font-bold text-base tracking-[0.08em] uppercase text-white drop-shadow">
            <span>CREATOR</span>
            <span className="text-red-600">X</span>
          </div>

          <div className="w-8" />
        </div>
      )}

      {isArenaMode && voteNotice && (
        <div
          className="absolute top-14 left-1/2 -translate-x-1/2 z-30 px-3.5 py-2 rounded-lg bg-black/85 border border-white/20 text-white text-xs font-semibold shadow-xl max-w-xs text-center pointer-events-auto"
          onClick={(e) => e.stopPropagation()}
        >
          {voteNotice}
        </div>
      )}

      {/* Background Gradient Ambience */}
      <div className="absolute inset-0 bg-neutral-950 flex items-center justify-center">
        {video.thumbnailUrl && (
          <img
            src={video.thumbnailUrl}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover blur-3xl opacity-20 scale-110 pointer-events-none"
          />
        )}
      </div>

      {/* Primary Video or Image Element */}
      {isImagePost ? (
        <>
          <img
            src={video.videoUrl}
            alt={video.caption}
            className="relative w-full h-full object-contain sm:object-cover max-h-full max-w-full z-10"
          />
          {video.soundAudioUrl && (
            <audio
              ref={photoAudioRef}
              src={video.soundAudioUrl}
              loop
              muted={isMuted}
              preload="metadata"
            />
          )}
        </>
      ) : !videoError ? (
        <>
          <video
            key={`${video.id}-${retryKey}`}
            ref={videoRef}
            src={video.videoUrl}
            poster={video.thumbnailUrl}
            playsInline
            loop
            preload="metadata"
            onLoadStart={() => setIsBuffering(true)}
            onWaiting={() => setIsBuffering(true)}
            onCanPlay={() => setIsBuffering(false)}
            onPlaying={() => {
              setIsBuffering(false);
              setIsPlaying(true);
            }}
            onTimeUpdate={handleTimeUpdate}
            onError={handleVideoError}
            className="relative w-full h-full object-cover max-h-full max-w-full cursor-pointer z-10"
          />
          {video.soundAudioUrl && !video.editorBakedAudio && (
            <audio
              ref={photoAudioRef}
              src={video.soundAudioUrl}
              loop
              muted={isMuted}
              preload="metadata"
            />
          )}
          {isBuffering && isActive && (
            <div className="absolute inset-0 z-20 flex items-center justify-center pointer-events-none">
              <div className="w-8 h-8 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            </div>
          )}
        </>
      ) : (
        <div className="relative z-20 text-center p-6 space-y-3 flex flex-col items-center justify-center max-w-xs">
          <p className="text-sm font-semibold text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]">
            Video unavailable
          </p>
          <p className="text-xs text-neutral-300 leading-relaxed drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]">
            Unable to load this video source. Check your connection or swipe to continue browsing.
          </p>
          <button
            onClick={(e) => {
              e.stopPropagation();
              setVideoError(false);
              setIsBuffering(true);
              setRetryKey(k => k + 1);
            }}
            className="px-5 py-2 bg-white hover:bg-neutral-200 text-black text-xs font-semibold rounded-full transition-all active:scale-95 cursor-pointer shadow-lg"
          >
            Retry Video
          </button>
        </div>
      )}

      {/* Heart Burst Animation on Double Tap */}
      {showHeartBurst && (
        <div className="absolute inset-0 z-30 flex items-center justify-center pointer-events-none animate-ping">
          <Heart className="w-24 h-24 text-red-600 fill-red-600 drop-shadow-2xl" />
        </div>
      )}

      {/* Subtle Play / Pause Indicator */}
      {showPlayIcon && (
        <div className="absolute inset-0 z-20 flex items-center justify-center pointer-events-none">
          <div className="w-16 h-16 rounded-full bg-black/50 backdrop-blur-md flex items-center justify-center text-white animate-scaleIn">
            {isPlaying ? <Play className="w-7 h-7 fill-white ml-0.5" /> : <Pause className="w-7 h-7 fill-white" />}
          </div>
        </div>
      )}

      {/* Right Vertical Action Stack */}
      <div className="absolute right-2.5 sm:right-3.5 bottom-20 z-20 flex flex-col items-center gap-3 select-none pointer-events-auto">
        {/* 1. Creator Avatar with Follow Trigger */}
        <div className="relative group mb-0.5">
          <button
            onClick={handleOpenProfile}
            className="w-10 h-10 rounded-full p-0.5 border border-white/60 shadow-xl cursor-pointer overflow-hidden"
            aria-label={`View ${video.creatorName}'s profile`}
          >
            {video.creatorAvatar ? (
              <img
                src={video.creatorAvatar}
                alt={video.creatorName}
                className="w-full h-full rounded-full object-cover bg-neutral-900"
              />
            ) : (
              <div className="w-full h-full rounded-full bg-neutral-900 text-white flex items-center justify-center text-xs font-bold">
                {(video.creatorName || video.creatorUsername || 'C').charAt(0).toUpperCase()}
              </div>
            )}
          </button>
          {!isFollowing && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                followCreator(video.creatorId);
              }}
              className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-4.5 h-4.5 rounded-full bg-red-600 text-white flex items-center justify-center shadow-lg hover:bg-red-500 transition-transform active:scale-90 cursor-pointer"
              aria-label="Follow creator"
              title="Follow creator"
            >
              <Plus className="w-3 h-3 stroke-[3]" />
            </button>
          )}
        </div>

        {/* 2. Like Button */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            likeVideo(video.id);
          }}
          className="flex flex-col items-center gap-0.5 cursor-pointer group active:scale-90 transition-transform"
          aria-label="Like video"
        >
          <div className="p-1">
            <Heart className={`w-6.5 h-6.5 transition-transform drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)] ${
              isLiked ? 'fill-red-600 text-red-600 scale-110' : 'text-white group-hover:scale-110'
            }`} />
          </div>
          <span className="text-[11px] font-semibold text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)] tabular-nums">
            {video.likesCount > 9999 ? `${(video.likesCount / 1000).toFixed(1)}k` : video.likesCount}
          </span>
        </button>

        {/* 3. Comment Button */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            setActiveCommentsVideoId(video.id);
          }}
          className="flex flex-col items-center gap-0.5 cursor-pointer group active:scale-90 transition-transform"
          aria-label="View comments"
        >
          <div className="p-1">
            <MessageCircle className="w-6.5 h-6.5 text-white group-hover:scale-110 transition-transform drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]" />
          </div>
          <span className="text-[11px] font-semibold text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)] tabular-nums">
            {video.commentsCount}
          </span>
        </button>

        {/* 4. Share Button */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            shareVideo(video);
          }}
          className="flex flex-col items-center gap-0.5 cursor-pointer group active:scale-90 transition-transform"
          aria-label="Share video"
        >
          <div className="p-1">
            <Share2 className="w-6 h-6 text-white group-hover:scale-110 transition-transform drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]" />
          </div>
          <span className="text-[11px] font-semibold text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)] tabular-nums">
            {video.sharesCount || 'Share'}
          </span>
        </button>

        {/* 5. Save Button */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            toggleSaveVideo(video.id);
          }}
          className="flex flex-col items-center gap-0.5 cursor-pointer group active:scale-90 transition-transform"
          aria-label={isSaved ? "Unsave video" : "Save video"}
          title={isSaved ? "Saved to your collection" : "Save video"}
        >
          <div className="p-1">
            <Bookmark className={`w-6 h-6 transition-transform drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)] ${
              isSaved ? 'fill-white text-white scale-110' : 'text-white group-hover:scale-110'
            }`} />
          </div>
          <span className="text-[11px] font-semibold text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)] tabular-nums">
            {isSaved ? 'Saved' : 'Save'}
          </span>
        </button>

        {/* 6. Report Video Button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setActiveReportTarget({
              type: 'video',
              id: video.id,
              title: video.caption || `@${video.creatorUsername}`,
              creatorId: video.creatorId,
              creatorUsername: video.creatorUsername
            });
          }}
          className="flex flex-col items-center gap-0.5 cursor-pointer group active:scale-90 transition-transform"
          aria-label="Report video"
          title="Report inappropriate or infringing content"
        >
          <div className="p-1">
            <Flag className="w-5 h-5 text-white/90 group-hover:text-red-400 group-hover:scale-110 transition-transform drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]" />
          </div>
          <span className="text-[10px] font-semibold text-white/90 drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]">
            Report
          </span>
        </button>

        {/* 7. Arena Vote Button (When viewing an Arena competition entry) */}
        {isArenaMode && arenaEntry && (
          <button
            onClick={handleArenaVote}
            className="flex flex-col items-center gap-0.5 cursor-pointer group active:scale-90 transition-transform"
            aria-label={isVotedForThisEntry ? 'Voted' : 'Vote for entry'}
            title={
              isOwnArenaEntry
                ? 'You cannot vote for your own entry'
                : isVotedForThisEntry
                ? 'Your vote is submitted'
                : hasVotedInThisComp
                ? 'You have already cast your 1 vote in this competition'
                : 'Vote for this entry'
            }
          >
            <div
              className={`p-1.5 rounded-full transition-colors ${
                isVotedForThisEntry
                  ? 'bg-blue-600 text-white'
                  : hasVotedInThisComp || isOwnArenaEntry
                  ? 'bg-black/40 text-white/50'
                  : 'bg-black/50 text-white group-hover:bg-blue-600'
              }`}
            >
              <ThumbsUp className={`w-5 h-5 ${isVotedForThisEntry ? 'fill-current' : ''}`} />
            </div>
            <span className="text-[11px] font-semibold text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)] tabular-nums">
              {isVotedForThisEntry ? `Voted (${arenaVotes})` : `Vote (${arenaVotes})`}
            </span>
          </button>
        )}

        {/* Rotating Music Disc - Lower-right */}
        <div className="relative pt-1">
          <button
            onClick={handleOpenSound}
            className={`relative w-10 h-10 rounded-full p-1 bg-neutral-950/90 border-2 border-neutral-800 shadow-2xl flex items-center justify-center cursor-pointer transition-transform active:scale-95 group ${
              isPlaying ? 'animate-spin [animation-duration:5s]' : ''
            }`}
            style={{ animationPlayState: isPlaying ? 'running' : 'paused' }}
            title={`Sound: ${soundTitle}`}
            aria-label={`Sound: ${soundTitle}`}
          >
            {/* Concentric vinyl groove rings */}
            <div className="absolute inset-1 rounded-full border border-neutral-700/60 pointer-events-none" />
            <div className="absolute inset-2 rounded-full border border-neutral-800/80 pointer-events-none" />

            {/* Inner Center Artwork */}
            <div className="w-5.5 h-5.5 rounded-full overflow-hidden bg-neutral-900 border border-neutral-600 flex items-center justify-center relative">
              {soundCover ? (
                <img
                  src={soundCover}
                  alt={soundTitle}
                  className="w-full h-full object-cover"
                />
              ) : (
                <Disc3 className="w-3.5 h-3.5 text-neutral-300" />
              )}
              {/* Spindle hole */}
              <div className="absolute inset-0 m-auto w-1 h-1 rounded-full bg-black border border-white/30" />
            </div>
          </button>
        </div>
      </div>

      {/* Bottom Creator & Audio Attribution Info */}
      <div className="absolute left-3.5 sm:left-4 right-16 sm:right-18 bottom-[68px] z-20 pb-1 flex flex-col space-y-1 pointer-events-auto">
        {/* Creator Handle & Verified Badge */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={handleOpenProfile}
            className="text-xs sm:text-sm font-semibold text-white hover:underline drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)] cursor-pointer flex items-center gap-1"
          >
            <span>@{video.creatorUsername}</span>
            {isCreatorVerified && (
              <VerifiedBadge size="xs" />
            )}
          </button>
        </div>

        {/* Video Caption / Description */}
        {video.caption && video.caption.trim().length > 0 && (
          <p className="text-xs sm:text-[13px] text-white/95 leading-snug line-clamp-2 drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] max-w-[280px] sm:max-w-[320px]">
            {video.caption.trim()}
          </p>
        )}

        {/* Original Audio / Song Attribution */}
        <button
          onClick={handleOpenSound}
          className="flex items-center gap-1.5 text-xs font-medium text-neutral-200 hover:text-white transition-colors cursor-pointer drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] truncate max-w-[240px] sm:max-w-[280px]"
        >
          <Music className="w-3.5 h-3.5 text-neutral-200 shrink-0" />
          <span className="truncate">
            {soundTitle} · {soundArtist}
          </span>
        </button>
      </div>

      {/* Scrub Line at bottom right above nav */}
      <div className="absolute bottom-[58px] left-0 right-0 h-0.5 bg-neutral-800/60 z-30 pointer-events-none">
        <div 
          className="h-full bg-white transition-all duration-100 ease-linear"
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
};
