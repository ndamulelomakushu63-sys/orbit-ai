import React, { useState, useMemo, useRef, useEffect } from 'react';
import { 
  ArrowLeft, 
  Play, 
  Volume2, 
  VolumeX, 
  ChevronUp, 
  ChevronDown, 
  Check, 
  X, 
  Settings, 
  Maximize2, 
  Heart, 
  MessageCircle, 
  Bookmark, 
  Share2, 
  AlertCircle,
  Plus
} from 'lucide-react';
import { useCreatorX } from '../../services/creatorxState';
import { ArenaCompetition, CompetitionEntry, CreatorVideo } from '../../types';
import { CompetitionEntryModal } from './CompetitionEntryModal';

interface CompetitionDashboardProps {
  competition: ArenaCompetition;
  onBackToArena: () => void;
}

export const CompetitionDashboard: React.FC<CompetitionDashboardProps> = ({
  competition,
  onBackToArena
}) => {
  const { 
    competitionEntries, 
    voteForCompetitionEntry, 
    votedEntryIds, 
    currentUser,
    followCreator,
    followedCreatorIds,
    setViewingCreatorId, 
    setCurrentTab,
    videos,
    likeVideo,
    likedVideoIds,
    toggleSaveVideo,
    savedVideoIds,
    setActiveCommentsVideoId,
    shareVideo
  } = useCreatorX();

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isEntryModalOpen, setIsEntryModalOpen] = useState(false);

  // Immersive Video Viewer state
  const [immersiveEntryIndex, setImmersiveEntryIndex] = useState<number | null>(null);
  const [isImmersivePlaying, setIsImmersivePlaying] = useState(true);
  const [isImmersiveMuted, setIsImmersiveMuted] = useState(false);

  // Video error tracking to prevent black rectangle issue
  const [videoErrors, setVideoErrors] = useState<Record<string, boolean>>({});

  // Voting feedback notice
  const [voteNotice, setVoteNotice] = useState<{ id: string; success: boolean; message: string } | null>(null);

  // Touch tracking for mobile swipe up/down
  const touchStartY = useRef<number>(0);
  const touchEndY = useRef<number>(0);
  const immersiveVideoRef = useRef<HTMLVideoElement>(null);

  // Entries for this competition
  const rawEntries = useMemo(() => {
    return competitionEntries.filter(e => e.competitionId === competition.id);
  }, [competitionEntries, competition.id]);

  // Order entries from highest vote count to lowest by default while keeping all accessible
  const sortedEntries = useMemo(() => {
    return [...rawEntries].sort((a, b) => b.votesCount - a.votesCount);
  }, [rawEntries]);

  const isLive = competition.status === 'live';

  const startDateStr = new Date(competition.startDate).toLocaleDateString(undefined, { 
    month: 'short', 
    day: 'numeric', 
    year: 'numeric' 
  });
  const endDateStr = new Date(competition.endDate).toLocaleDateString(undefined, { 
    month: 'short', 
    day: 'numeric', 
    year: 'numeric' 
  });

  // Check if current user has already voted in this competition round
  const hasVotedInThisCompetition = useMemo(() => {
    return votedEntryIds.includes(`comp_voted_${competition.id}`) || 
      sortedEntries.some(e => votedEntryIds.includes(`${competition.id}:${e.id}`) || e.hasVoted);
  }, [votedEntryIds, competition.id, sortedEntries]);

  // Active entry in immersive swipe viewer
  const activeImmersiveEntry = immersiveEntryIndex !== null && sortedEntries[immersiveEntryIndex] 
    ? sortedEntries[immersiveEntryIndex] 
    : null;

  useEffect(() => {
    if (activeImmersiveEntry && immersiveVideoRef.current) {
      immersiveVideoRef.current.currentTime = 0;
      if (isImmersivePlaying) {
        immersiveVideoRef.current.play().catch(() => {});
      }
    }
  }, [immersiveEntryIndex, isImmersivePlaying, activeImmersiveEntry]);

  // Resolve or create full CreatorVideo entity for Likes, Comments, Saves, Shares
  const getMatchingVideo = (entry: CompetitionEntry): CreatorVideo => {
    const found = videos.find(v => v.id === entry.videoId) || videos.find(v => v.caption === entry.title);
    if (found) return found;
    return {
      id: entry.videoId || entry.id,
      creatorId: entry.creatorId,
      creatorUsername: entry.creatorUsername,
      creatorName: entry.creatorName,
      creatorAvatar: entry.creatorAvatar,
      videoUrl: entry.videoUrl,
      thumbnailUrl: entry.thumbnailUrl || '',
      caption: entry.caption || entry.title,
      hashtags: ['EpicFailArena', 'CreatorX'],
      category: 'comedy',
      likesCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      viewsCount: 0,
      createdAt: entry.submittedAt,
      aspectRatio: '9:16'
    };
  };

  // Voting handler with strict self-voting prevention & duplicate voting prevention
  const handleVote = async (entry: CompetitionEntry) => {
    // Strictly prevent users from voting for their own entries
    if (
      (currentUser?.uid && entry.creatorId === currentUser.uid) ||
      (currentUser?.username && entry.creatorUsername.toLowerCase() === currentUser.username.toLowerCase())
    ) {
      setVoteNotice({
        id: entry.id,
        success: false,
        message: "You cannot vote for your own entry in this competition."
      });
      setTimeout(() => setVoteNotice(null), 4000);
      return;
    }

    const res = await voteForCompetitionEntry(entry.id, competition.id);
    setVoteNotice({
      id: entry.id,
      success: res.success,
      message: res.message
    });
    setTimeout(() => {
      setVoteNotice(null);
    }, 4500);
  };

  const handleNextImmersive = () => {
    if (immersiveEntryIndex !== null && immersiveEntryIndex < sortedEntries.length - 1) {
      setImmersiveEntryIndex(immersiveEntryIndex + 1);
    }
  };

  const handlePrevImmersive = () => {
    if (immersiveEntryIndex !== null && immersiveEntryIndex > 0) {
      setImmersiveEntryIndex(immersiveEntryIndex - 1);
    }
  };

  // Mobile Touch Swipe Handling (Swipe UP for next, Swipe DOWN for prev)
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartY.current = e.touches[0].clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    touchEndY.current = e.changedTouches[0].clientY;
    const deltaY = touchStartY.current - touchEndY.current;
    if (deltaY > 50) {
      handleNextImmersive();
    } else if (deltaY < -50) {
      handlePrevImmersive();
    }
  };

  // Keyboard navigation for immersive viewer
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (immersiveEntryIndex === null) return;
      if (e.key === 'ArrowDown' || e.key === 'PageDown') {
        e.preventDefault();
        handleNextImmersive();
      } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault();
        handlePrevImmersive();
      } else if (e.key === 'Escape') {
        setImmersiveEntryIndex(null);
      } else if (e.key === ' ') {
        e.preventDefault();
        setIsImmersivePlaying(prev => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [immersiveEntryIndex, sortedEntries.length]);

  const handleViewCreator = (creatorId: string, username: string) => {
    setViewingCreatorId(creatorId || username);
    setCurrentTab('profile');
  };

  return (
    <div className="min-h-full w-full bg-white text-black pb-28 select-none">
      {/* ============================================================== */}
      {/* 1. TOP HEADER: Back to Arena, Competition Name, Settings & (+) */}
      {/* ============================================================== */}
      <header className="sticky top-0 z-30 bg-white border-b border-neutral-100 px-4 h-14 max-w-xl mx-auto flex items-center justify-between">
        {/* Left: Back button to Arena */}
        <button
          onClick={onBackToArena}
          className="min-h-[44px] -ml-1 px-1 flex items-center gap-1.5 text-xs font-semibold text-black hover:text-blue-600 transition-colors cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-4 h-4 text-black stroke-[1.75]" />
          <span>Arena</span>
        </button>

        {/* Center: Competition Name */}
        <div className="text-center truncate px-2 min-w-0">
          <h1 className="text-sm font-semibold tracking-tight text-black truncate">
            {competition.title}
          </h1>
        </div>

        {/* Right: Two controls: Settings button and Plus */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => setIsSettingsOpen(true)}
            className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full text-neutral-900 hover:text-black hover:bg-neutral-100 transition-colors cursor-pointer flex items-center justify-center"
            title="Competition Rules, Eligibility & Settings"
            aria-label="Competition Settings"
          >
            <Settings className="w-5 h-5 stroke-[1.75]" />
          </button>

          <button
            onClick={() => setIsEntryModalOpen(true)}
            className="w-11 h-11 min-w-[44px] min-h-[44px] -mr-2 rounded-full text-neutral-900 hover:text-blue-600 hover:bg-neutral-100 transition-colors cursor-pointer flex items-center justify-center"
            title="Submit Video Entry"
            aria-label="Submit Video Entry"
          >
            <Plus className="w-5 h-5 stroke-[1.75]" />
          </button>
        </div>
      </header>

      {/* Vote Notice Notification Banner */}
      {voteNotice && (
        <div className="max-w-xl mx-auto px-4 pt-3">
          <div className="p-3 text-xs rounded-xl flex items-center justify-between gap-2 bg-neutral-900 text-white font-medium">
            <span>{voteNotice.message}</span>
            <button 
              onClick={() => setVoteNotice(null)} 
              className="text-white hover:opacity-70 p-1 cursor-pointer"
            >
              <X className="w-4 h-4 stroke-[1.75]" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="max-w-xl mx-auto px-4 py-4 space-y-4">
        <div className="space-y-1 pb-2 border-b border-neutral-100">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-black tracking-tight">
              {competition.title}
            </h2>
            <span className="text-xs font-medium text-neutral-900 tabular-nums shrink-0">
              {sortedEntries.length} {sortedEntries.length === 1 ? 'Entry' : 'Entries'}
            </span>
          </div>

          <p className="text-xs text-neutral-900 leading-normal">
            Discover submissions and vote for your favourites. Ranked by highest votes.
          </p>
        </div>

        <div className="divide-y divide-neutral-100">
          {sortedEntries.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <p className="text-sm font-semibold text-black">No entries yet</p>
              <p className="text-xs text-neutral-900 max-w-xs mx-auto leading-relaxed">
                Be the first creator to submit a video to {competition.title} and compete for community votes.
              </p>
              <button
                onClick={() => setIsEntryModalOpen(true)}
                className="min-h-[42px] py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl cursor-pointer transition-colors"
              >
                Submit Video Entry
              </button>
            </div>
          ) : (
            sortedEntries.map((entry, index) => {
              const isOwnEntry = (currentUser?.uid && entry.creatorId === currentUser.uid) ||
                (currentUser?.username && entry.creatorUsername.toLowerCase() === currentUser.username.toLowerCase());
              const isFollowingCreator = followedCreatorIds.includes(entry.creatorId);
              const hasVotedThisEntry = entry.hasVoted || votedEntryIds.includes(`${competition.id}:${entry.id}`);
              const hasError = videoErrors[entry.id];

              return (
                <article key={entry.id} className="py-4 space-y-2.5">
                  {/* Top Bar: Creator Info on Left, Clearly Labelled VOTE Button on Right */}
                  <div className="flex items-center justify-between gap-3">
                    {/* Left: Creator Avatar, Name, Handle, Follow */}
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={entry.creatorAvatar}
                        alt={entry.creatorName}
                        onClick={() => handleViewCreator(entry.creatorId, entry.creatorUsername)}
                        className="w-8 h-8 rounded-full object-cover cursor-pointer shrink-0 border border-black/10"
                      />

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span 
                            onClick={() => handleViewCreator(entry.creatorId, entry.creatorUsername)}
                            className="text-xs font-semibold text-black truncate cursor-pointer hover:text-blue-600 transition-colors"
                          >
                            {entry.creatorName}
                          </span>

                          {/* FOLLOW button where appropriate */}
                          {!isOwnEntry && (
                            <button
                              onClick={() => followCreator(entry.creatorId)}
                              className="text-[11px] font-semibold text-neutral-900 underline hover:text-black cursor-pointer"
                            >
                              {isFollowingCreator ? 'Following' : 'Follow'}
                            </button>
                          )}

                          {isOwnEntry && (
                            <span className="text-[11px] font-medium text-neutral-900">
                              (You)
                            </span>
                          )}
                        </div>

                        <p 
                          onClick={() => handleViewCreator(entry.creatorId, entry.creatorUsername)}
                          className="text-[11px] text-neutral-900 font-medium cursor-pointer"
                        >
                          @{entry.creatorUsername}
                        </p>
                      </div>
                    </div>

                    {/* Right: Clearly labelled VOTE action */}
                    <div className="shrink-0">
                      {isOwnEntry ? (
                        <span 
                          className="text-xs font-medium text-neutral-900 cursor-not-allowed"
                          title="You cannot vote for your own entry"
                        >
                          Your Entry
                        </span>
                      ) : hasVotedThisEntry || hasVotedInThisCompetition ? (
                        <span className="text-xs font-semibold text-blue-600 flex items-center gap-1 cursor-default tabular-nums">
                          <Check className="w-3.5 h-3.5 stroke-[2]" />
                          <span>Voted ({entry.votesCount})</span>
                        </span>
                      ) : isLive ? (
                        <button
                          onClick={() => handleVote(entry)}
                          className="py-1.5 px-3 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer tabular-nums"
                        >
                          Vote ({entry.votesCount})
                        </button>
                      ) : (
                        <span className="text-xs font-semibold text-neutral-900 tabular-nums">
                          {entry.votesCount} {entry.votesCount === 1 ? 'vote' : 'votes'}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Body: Small video preview with sensible dimensions + Title/Caption/Rank */}
                  <div className="flex flex-col sm:flex-row gap-3.5 items-start">
                    <div 
                      onClick={() => {
                        setImmersiveEntryIndex(index);
                        setIsImmersivePlaying(true);
                      }}
                      className="relative w-36 h-48 sm:w-40 sm:h-52 bg-neutral-900 rounded-xl overflow-hidden shrink-0 cursor-pointer group shadow-sm"
                    >
                      {!hasError ? (
                        <video
                          poster={entry.thumbnailUrl}
                          src={entry.videoUrl}
                          playsInline
                          muted
                          preload="metadata"
                          onError={() => setVideoErrors(prev => ({ ...prev, [entry.id]: true }))}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center bg-neutral-900 p-2 text-center text-white">
                          <Play className="w-6 h-6 text-white/80 mb-1 stroke-[1.75]" />
                          <span className="text-[11px] text-neutral-300">Tap to watch</span>
                        </div>
                      )}

                      {/* Play overlay button */}
                      <div className="absolute inset-0 bg-black/20 flex items-center justify-center group-hover:bg-black/10 transition-colors">
                        <div className="w-9 h-9 rounded-full bg-black/60 text-white flex items-center justify-center shadow">
                          <Play className="w-4 h-4 fill-current translate-x-0.5" />
                        </div>
                      </div>

                      <div className="absolute bottom-1.5 right-1.5 bg-black/75 text-white text-[10px] font-medium px-1.5 py-0.5 rounded-md">
                        Full Screen
                      </div>
                    </div>

                    {/* Metadata, Title, and Caption */}
                    <div className="min-w-0 flex-1 space-y-1.5 pt-0.5">
                      <div className="flex items-center gap-2 text-xs text-neutral-900 tabular-nums">
                        <span className="font-semibold text-neutral-900">
                          #{index + 1}
                        </span>
                        <span>·</span>
                        <span className="font-medium">
                          {entry.votesCount} {entry.votesCount === 1 ? 'vote' : 'votes'}
                        </span>
                      </div>

                      <h3 
                        onClick={() => {
                          setImmersiveEntryIndex(index);
                          setIsImmersivePlaying(true);
                        }}
                        className="text-sm font-semibold text-black hover:text-blue-600 transition-colors cursor-pointer leading-snug"
                      >
                        {entry.title}
                      </h3>

                      {entry.caption && (
                        <p className="text-xs text-neutral-900 line-clamp-2 leading-relaxed">
                          {entry.caption}
                        </p>
                      )}

                      <div className="pt-1 flex items-center gap-3">
                        <button
                          onClick={() => {
                            setImmersiveEntryIndex(index);
                            setIsImmersivePlaying(true);
                          }}
                          className="text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <Maximize2 className="w-3.5 h-3.5" />
                          <span>Watch Full Screen &amp; Vote</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </main>

      {/* ============================================================== */}
      {/* 4. IMMERSIVE FULL-SCREEN SWIPEABLE VIDEO VIEWER                */}
      {/* Swipe UP for next, swipe DOWN for previous, arrow keys,        */}
      {/* autoplay active, pause inactive, Like, Comment, Save, Share,   */}
      {/* and VOTE action (separate from Like; liking != voting).        */}
      {/* ============================================================== */}
      {activeImmersiveEntry && (
        <div 
          className="fixed inset-0 z-50 bg-black flex flex-col justify-between text-white select-none overflow-hidden"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          {/* Top Bar: Competition Name, Entry Counter, Mute, Close */}
          <div className="relative z-30 px-4 py-3 flex items-center justify-between bg-gradient-to-b from-black/80 to-transparent">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs sm:text-sm font-semibold tracking-tight text-white truncate">
                {competition.title}
              </span>
              <span className="text-xs text-white/75 tabular-nums shrink-0">
                · {immersiveEntryIndex !== null ? immersiveEntryIndex + 1 : 1} of {sortedEntries.length}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setIsImmersiveMuted(prev => !prev)}
                className="p-1.5 rounded-full bg-black/60 text-white hover:bg-black/80 transition-colors cursor-pointer"
                title={isImmersiveMuted ? "Unmute" : "Mute"}
              >
                {isImmersiveMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>

              <button
                onClick={() => setImmersiveEntryIndex(null)}
                className="p-1.5 text-white hover:opacity-70 cursor-pointer"
                title="Close viewer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Main Video Viewport */}
          <div 
            className="relative flex-1 flex items-center justify-center overflow-hidden cursor-pointer"
            onClick={() => setIsImmersivePlaying(prev => !prev)}
          >
            <video
              ref={immersiveVideoRef}
              src={activeImmersiveEntry.videoUrl}
              poster={activeImmersiveEntry.thumbnailUrl}
              loop
              playsInline
              autoPlay
              muted={isImmersiveMuted}
              onError={() => setVideoErrors(prev => ({ ...prev, [activeImmersiveEntry.id]: true }))}
              className="w-full h-full object-contain max-h-[82vh]"
            />

            {!isImmersivePlaying && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/40 z-10">
                <div className="w-14 h-14 rounded-full bg-black/70 flex items-center justify-center text-white shadow-xl">
                  <Play className="w-7 h-7 fill-current translate-x-0.5" />
                </div>
              </div>
            )}

            {/* Action Bar (Right Side): VOTE, LIKE, COMMENT, SAVE, SHARE */}
            {(() => {
              const matchingVideo = getMatchingVideo(activeImmersiveEntry);
              const isLiked = likedVideoIds.includes(matchingVideo.id);
              const isSaved = savedVideoIds.includes(matchingVideo.id);
              const isOwn = (currentUser?.uid && activeImmersiveEntry.creatorId === currentUser.uid) ||
                (currentUser?.username && activeImmersiveEntry.creatorUsername.toLowerCase() === currentUser.username.toLowerCase());
              const hasVotedThis = activeImmersiveEntry.hasVoted || votedEntryIds.includes(`${competition.id}:${activeImmersiveEntry.id}`);

              return (
                <div 
                  className="absolute right-3 bottom-16 z-20 flex flex-col items-center gap-3.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  {/* 1. VOTE Action (Strictly distinct from Like!) */}
                  <div className="flex flex-col items-center">
                    {isOwn ? (
                      <span className="text-[11px] font-semibold text-white bg-black/70 px-2 py-1 rounded cursor-not-allowed">
                        Own Entry
                      </span>
                    ) : hasVotedThis || hasVotedInThisCompetition ? (
                      <span className="text-xs font-semibold text-white bg-blue-600/90 px-2.5 py-1 rounded flex items-center gap-1 shadow">
                        <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                        <span>Voted</span>
                      </span>
                    ) : isLive ? (
                      <button
                        onClick={() => handleVote(activeImmersiveEntry)}
                        className="py-1.5 px-3.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-full transition-colors cursor-pointer shadow-lg"
                      >
                        Vote
                      </button>
                    ) : null}

                    <span className="text-[11px] font-semibold text-white mt-1 tabular-nums drop-shadow">
                      {activeImmersiveEntry.votesCount} {activeImmersiveEntry.votesCount === 1 ? 'vote' : 'votes'}
                    </span>
                  </div>

                  {/* 2. LIKE Action (Liking != Voting) */}
                  <button
                    onClick={() => likeVideo(matchingVideo.id)}
                    className="flex flex-col items-center gap-0.5 cursor-pointer group"
                    title="Like video"
                  >
                    <div className={`p-2 rounded-full transition-transform group-hover:scale-110 ${
                      isLiked ? 'bg-red-600 text-white' : 'bg-black/60 text-white hover:bg-black/80'
                    }`}>
                      <Heart className={`w-5 h-5 ${isLiked ? 'fill-current' : ''}`} />
                    </div>
                    <span className="text-[11px] font-semibold text-white drop-shadow">
                      {matchingVideo.likesCount}
                    </span>
                  </button>

                  {/* 3. COMMENT Action */}
                  <button
                    onClick={() => setActiveCommentsVideoId(matchingVideo.id)}
                    className="flex flex-col items-center gap-0.5 cursor-pointer group"
                    title="Comments"
                  >
                    <div className="p-2 rounded-full bg-black/60 text-white hover:bg-black/80 transition-transform group-hover:scale-110">
                      <MessageCircle className="w-5 h-5" />
                    </div>
                    <span className="text-[11px] font-semibold text-white drop-shadow">
                      {matchingVideo.commentsCount || 0}
                    </span>
                  </button>

                  {/* 4. SAVE / BOOKMARK Action */}
                  <button
                    onClick={() => toggleSaveVideo(matchingVideo.id)}
                    className="flex flex-col items-center gap-0.5 cursor-pointer group"
                    title="Save to bookmarks"
                  >
                    <div className={`p-2 rounded-full transition-transform group-hover:scale-110 ${
                      isSaved ? 'bg-blue-600 text-white' : 'bg-black/60 text-white hover:bg-black/80'
                    }`}>
                      <Bookmark className={`w-5 h-5 ${isSaved ? 'fill-current' : ''}`} />
                    </div>
                    <span className="text-[11px] font-semibold text-white drop-shadow">
                      {isSaved ? 'Saved' : 'Save'}
                    </span>
                  </button>

                  {/* 5. SHARE Action */}
                  <button
                    onClick={() => shareVideo(matchingVideo)}
                    className="flex flex-col items-center gap-0.5 cursor-pointer group"
                    title="Share video"
                  >
                    <div className="p-2 rounded-full bg-black/60 text-white hover:bg-black/80 transition-transform group-hover:scale-110">
                      <Share2 className="w-5 h-5" />
                    </div>
                    <span className="text-[11px] font-semibold text-white drop-shadow">
                      Share
                    </span>
                  </button>
                </div>
              );
            })()}

            {/* Bottom Overlay: Creator info, Title, Caption */}
            <div 
              className="absolute left-0 right-20 bottom-0 p-4 z-20 space-y-1.5 bg-gradient-to-t from-black/95 via-black/50 to-transparent"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Creator details + Follow */}
              <div className="flex items-center gap-2">
                <img
                  src={activeImmersiveEntry.creatorAvatar}
                  alt={activeImmersiveEntry.creatorName}
                  onClick={() => {
                    handleViewCreator(activeImmersiveEntry.creatorId, activeImmersiveEntry.creatorUsername);
                    setImmersiveEntryIndex(null);
                  }}
                  className="w-8 h-8 rounded-full object-cover border border-white cursor-pointer"
                />

                <span
                  onClick={() => {
                    handleViewCreator(activeImmersiveEntry.creatorId, activeImmersiveEntry.creatorUsername);
                    setImmersiveEntryIndex(null);
                  }}
                  className="font-semibold text-xs text-white hover:underline cursor-pointer"
                >
                  @{activeImmersiveEntry.creatorUsername}
                </span>

                {!((currentUser?.uid && activeImmersiveEntry.creatorId === currentUser.uid) ||
                  (currentUser?.username && activeImmersiveEntry.creatorUsername.toLowerCase() === currentUser.username.toLowerCase())) && (
                  <button
                    onClick={() => followCreator(activeImmersiveEntry.creatorId)}
                    className="text-[11px] font-semibold bg-white text-black px-2.5 py-0.5 rounded cursor-pointer hover:bg-neutral-200 transition-colors"
                  >
                    {followedCreatorIds.includes(activeImmersiveEntry.creatorId) ? 'Following' : 'Follow'}
                  </button>
                )}
              </div>

              {/* Title & Caption */}
              <h4 className="text-xs font-semibold text-white">
                {activeImmersiveEntry.title}
              </h4>
              {activeImmersiveEntry.caption && (
                <p className="text-xs text-white/90 line-clamp-2 leading-relaxed">
                  {activeImmersiveEntry.caption}
                </p>
              )}
            </div>
          </div>

          {/* Bottom Navigation & Swipe Indicator */}
          <div className="px-4 py-2.5 bg-black/90 border-t border-white/10 flex items-center justify-between text-xs text-white/80">
            <button
              onClick={handlePrevImmersive}
              disabled={immersiveEntryIndex === 0}
              className={`flex items-center gap-1 font-semibold cursor-pointer ${
                immersiveEntryIndex === 0 ? 'opacity-30 cursor-not-allowed' : 'hover:text-white'
              }`}
            >
              <ChevronUp className="w-4 h-4" />
              <span>Prev</span>
            </button>

            <span className="text-xs text-white/60">
              Swipe up or down for next video
            </span>

            <button
              onClick={handleNextImmersive}
              disabled={immersiveEntryIndex !== null && immersiveEntryIndex >= sortedEntries.length - 1}
              className={`flex items-center gap-1 font-semibold cursor-pointer ${
                immersiveEntryIndex !== null && immersiveEntryIndex >= sortedEntries.length - 1 ? 'opacity-30 cursor-not-allowed' : 'hover:text-white'
              }`}
            >
              <span>Next</span>
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 5. SETTINGS MODAL (Rules, Eligibility, Deadlines, Voting Rules) */}
      {/* ============================================================== */}
      {isSettingsOpen && (
        <div 
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 select-none"
          onClick={() => setIsSettingsOpen(false)}
        >
          <div 
            className="w-full max-w-lg bg-[#F6F7F9] rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden border border-neutral-200 text-black"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-5 h-14 border-b border-neutral-100 flex items-center justify-between shrink-0 bg-white">
              <div className="min-w-0 pr-2">
                <h2 className="text-[16px] font-semibold tracking-tight text-black truncate">
                  Competition Settings &amp; Rules
                </h2>
                <p className="text-xs font-normal text-neutral-900 truncate">
                  {competition.title}
                </p>
              </div>
              <button
                onClick={() => setIsSettingsOpen(false)}
                className="w-11 h-11 min-w-[44px] min-h-[44px] -mr-2 rounded-full text-neutral-900 hover:text-black hover:bg-neutral-100 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                aria-label="Close"
              >
                <X className="w-5 h-5 stroke-[1.75]" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="overflow-y-auto p-4 space-y-4 text-xs text-black leading-relaxed">
              {/* Competition Rules */}
              <section className="space-y-1.5">
                <h3 className="text-xs font-medium text-neutral-900 px-1">
                  Competition rules
                </h3>
                <ul className="bg-white rounded-2xl p-4 space-y-1.5 text-neutral-900 list-disc pl-8 font-normal">
                  {competition.rules.map((rule, idx) => (
                    <li key={idx}>{rule}</li>
                  ))}
                </ul>
              </section>

              {/* Eligibility Requirements */}
              <section className="space-y-1.5">
                <h3 className="text-xs font-medium text-neutral-900 px-1">
                  Eligibility requirements
                </h3>
                <div className="bg-white rounded-2xl p-4">
                  <p className="text-neutral-900 font-normal">
                    {competition.eligibility}
                  </p>
                </div>
              </section>

              {/* Deadlines */}
              <section className="space-y-1.5">
                <h3 className="text-xs font-medium text-neutral-900 px-1">
                  Deadlines &amp; schedule
                </h3>
                <div className="bg-white rounded-2xl p-4">
                  <p className="text-neutral-900 font-normal">
                    Submissions opened: {startDateStr}. Voting closes: {endDateStr} at 23:59 UTC.
                  </p>
                </div>
              </section>

              {/* Voting Rules */}
              <section className="space-y-1.5">
                <h3 className="text-xs font-medium text-neutral-900 px-1">
                  Voting rules &amp; fair play
                </h3>
                <ul className="bg-white rounded-2xl p-4 space-y-1.5 text-neutral-900 list-disc pl-8 font-normal">
                  <li>One official vote permitted per verified user account per competition round.</li>
                  <li>Creators are strictly prohibited from voting for their own submissions.</li>
                  <li>Automated or duplicate voting attempts are flagged and discarded.</li>
                  <li>Real-time vote totals directly determine the final Hall of Fame standings.</li>
                </ul>
              </section>

              {/* Prize Details */}
              <section className="space-y-1.5">
                <h3 className="text-xs font-medium text-neutral-900 px-1">
                  Prizes &amp; recognition
                </h3>
                <div className="bg-white rounded-2xl p-4 space-y-1.5">
                  <p className="text-neutral-900 font-normal">
                    {competition.description}
                  </p>
                  {competition.prizePool && (
                    <p className="text-black font-semibold">
                      Prize: {competition.prizePool}
                    </p>
                  )}
                </div>
              </section>

              <div className="pt-1">
                <button
                  onClick={() => setIsSettingsOpen(false)}
                  className="w-full min-h-[44px] py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer text-center"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 6. PLUS (+) SUBMIT VIDEO ENTRY MODAL                           */}
      {/* ============================================================== */}
      <CompetitionEntryModal
        competition={competition}
        isOpen={isEntryModalOpen}
        onClose={() => setIsEntryModalOpen(false)}
      />
    </div>
  );
};
