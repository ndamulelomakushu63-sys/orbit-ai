import React, { useState, useRef, useEffect, useMemo } from 'react';
import { 
  ThumbsUp, 
  Plus, 
  Check, 
  ArrowLeft, 
  Play, 
  X,
  AlertCircle
} from 'lucide-react';
import { useCreatorX } from '../../services/creatorxState';
import { CompetitionEntry, CreatorVideo } from '../../types';
import { VideoItem } from '../../components/creatorx/VideoItem';
import { CompetitionEntryModal } from '../../components/creatorx/CompetitionEntryModal';
import { CompetitionInfoModal } from '../../components/creatorx/CompetitionInfoModal';
import { TopInboxButton } from '../../components/creatorx/TopInboxButton';
import { AdSlot } from '../../components/creatorx/AdSlot';
import { openCookieSettings } from '../../services/adSenseManager';

type ArenaMainTab = 'live' | 'upcoming' | 'hall_of_fame';
type EpicFailTab = 'all' | 'leaderboard' | 'info';

export const ArenaScreen: React.FC = () => {
  const { 
    competitions,
    selectedCompetitionId,
    setSelectedCompetitionId,
    competitionEntries,
    competitionVotes,
    hasVotedInCompetition,
    voteParticipant,
    followCreator,
    followedCreatorIds,
    videos,
    creators,
    currentUser,
    setViewingCreatorId,
    setCurrentTab
  } = useCreatorX();

  // Navigation states
  const [mainTab, setMainTab] = useState<ArenaMainTab>('live');
  const [epicFailTab, setEpicFailTab] = useState<EpicFailTab>('all');
  const [viewerParticipantIndex, setViewerParticipantIndex] = useState<number | null>(null);
  const [voteFeedbackNotice, setVoteFeedbackNotice] = useState<string | null>(null);

  useEffect(() => {
    setEpicFailTab('all');
  }, [selectedCompetitionId]);

  // Modals & previews
  const [isEntryModalOpen, setIsEntryModalOpen] = useState(false);
  const [selectedInfoCompetition, setSelectedInfoCompetition] = useState<any>(null);
  const [playingWinnerVideo, setPlayingWinnerVideo] = useState<{
    title: string;
    creator: string;
    videoUrl: string;
    prize: string;
    competitionName: string;
    dateWon?: string;
  } | null>(null);

  // Touch tracking for continuous vertical swipe in video viewer
  const touchStartY = useRef<number>(0);
  const touchEndY = useRef<number>(0);
  const isSwipingRef = useRef<boolean>(false);

  // Helper to normalize competition ID
  const normalizeCompId = (id?: string | null): string => {
    if (!id) return '';
    if (id === 'epic-fail-arena' || id === 'arena-epic-fail-2026') return 'arena-epic-fail-2026';
    if (id === 'creator-x-star-search' || id === 'arena-star-search-2026') return 'arena-star-search-2026';
    return id;
  };

  // Selected competition data
  const selectedCompetition = useMemo(() => {
    return competitions.find(c => c.id === selectedCompetitionId || c.slug === selectedCompetitionId) || null;
  }, [competitions, selectedCompetitionId]);

  // Active competition participants
  const activeCompetitionParticipants = useMemo(() => {
    if (!selectedCompetition) {
      return competitionEntries.filter(e => 
        e.competitionId === 'arena-epic-fail-2026' || e.competitionId === 'epic-fail-arena'
      );
    }
    const entries = competitionEntries.filter(e => 
      e.competitionId === selectedCompetition.id || 
      e.competitionId === selectedCompetition.slug ||
      (selectedCompetition.slug === 'epic-fail-arena' && (e.competitionId === 'arena-epic-fail-2026' || e.competitionId === 'epic-fail-arena')) ||
      (selectedCompetition.slug === 'creator-x-star-search' && (e.competitionId === 'arena-star-search-2026' || e.competitionId === 'creator-x-star-search'))
    );
    return entries;
  }, [competitionEntries, selectedCompetition]);

  // Leaderboard ranking: sorted strictly by positive vote totals
  const rankedParticipants = useMemo(() => {
    return [...activeCompetitionParticipants].sort((a, b) => {
      const votesA = a.votesCount ?? a.upvotesCount ?? 0;
      const votesB = b.votesCount ?? b.upvotesCount ?? 0;
      return votesB - votesA;
    });
  }, [activeCompetitionParticipants]);

  // Displayed participants in competition (All vs Leaderboard)
  const currentParticipants = epicFailTab === 'leaderboard' 
    ? rankedParticipants 
    : activeCompetitionParticipants;

  // Active video participant for full-screen video viewer
  const activeViewerParticipant = viewerParticipantIndex !== null && currentParticipants[viewerParticipantIndex]
    ? currentParticipants[viewerParticipantIndex]
    : null;

  // Resolve matching CreatorVideo for active participant
  const activeVideo = useMemo<CreatorVideo | null>(() => {
    if (!activeViewerParticipant) return null;
    const match = videos.find(v => v.id === activeViewerParticipant.videoId) ||
      videos.find(v => v.creatorId === activeViewerParticipant.creatorId) ||
      videos.find(v => v.creatorUsername === activeViewerParticipant.creatorUsername);

    if (match) {
      return {
        ...match,
        videoUrl: activeViewerParticipant.videoUrl || match.videoUrl,
        caption: activeViewerParticipant.caption || match.caption,
        creatorName: activeViewerParticipant.creatorName,
        creatorUsername: activeViewerParticipant.creatorUsername,
        creatorAvatar: activeViewerParticipant.creatorAvatar
      };
    }

    return {
      id: activeViewerParticipant.videoId || activeViewerParticipant.id,
      creatorId: activeViewerParticipant.creatorId,
      creatorUsername: activeViewerParticipant.creatorUsername,
      creatorName: activeViewerParticipant.creatorName,
      creatorAvatar: activeViewerParticipant.creatorAvatar,
      videoUrl: activeViewerParticipant.videoUrl,
      thumbnailUrl: activeViewerParticipant.thumbnailUrl || '',
      caption: activeViewerParticipant.caption || activeViewerParticipant.title,
      hashtags: [],
      category: 'comedy',
      likesCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      viewsCount: activeViewerParticipant.upvotesCount || 0,
      createdAt: activeViewerParticipant.submittedAt,
      aspectRatio: '9:16'
    };
  }, [activeViewerParticipant, videos]);

  // Video viewer swipe handlers: Swipe UP to watch next, Swipe DOWN to watch prev
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartY.current = e.touches[0].clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    touchEndY.current = e.changedTouches[0].clientY;
    const deltaY = touchStartY.current - touchEndY.current;

    if (deltaY > 50) {
      // Swiped UP -> Next participant video
      if (viewerParticipantIndex !== null && viewerParticipantIndex < currentParticipants.length - 1) {
        setViewerParticipantIndex(viewerParticipantIndex + 1);
      }
    } else if (deltaY < -50) {
      // Swiped DOWN -> Previous participant video
      if (viewerParticipantIndex !== null && viewerParticipantIndex > 0) {
        setViewerParticipantIndex(viewerParticipantIndex - 1);
      }
    }
  };

  // Keyboard navigation for video viewer
  useEffect(() => {
    if (viewerParticipantIndex === null) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown' || e.key === 'PageDown') {
        e.preventDefault();
        if (viewerParticipantIndex < currentParticipants.length - 1) {
          setViewerParticipantIndex(viewerParticipantIndex + 1);
        }
      } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault();
        if (viewerParticipantIndex > 0) {
          setViewerParticipantIndex(viewerParticipantIndex - 1);
        }
      } else if (e.key === 'Escape') {
        setViewerParticipantIndex(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [viewerParticipantIndex, currentParticipants.length]);

  // Wheel listener for desktop scrolling inside video viewer
  useEffect(() => {
    if (viewerParticipantIndex === null) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (isSwipingRef.current) return;

      if (e.deltaY > 25) {
        if (viewerParticipantIndex < currentParticipants.length - 1) {
          isSwipingRef.current = true;
          setViewerParticipantIndex(viewerParticipantIndex + 1);
          setTimeout(() => { isSwipingRef.current = false; }, 350);
        }
      } else if (e.deltaY < -25) {
        if (viewerParticipantIndex > 0) {
          isSwipingRef.current = true;
          setViewerParticipantIndex(viewerParticipantIndex - 1);
          setTimeout(() => { isSwipingRef.current = false; }, 350);
        }
      }
    };

    const container = document.getElementById('arena_video_viewer_container');
    if (container) {
      container.addEventListener('wheel', handleWheel, { passive: false });
    }

    return () => {
      if (container) {
        container.removeEventListener('wheel', handleWheel);
      }
    };
  }, [viewerParticipantIndex, currentParticipants.length]);

  // Competitions categorized for Main Arena Landing Page
  const liveCompetitions = useMemo(() => {
    return competitions.filter(c => c.status === 'live');
  }, [competitions]);

  const upcomingCompetitions = useMemo(() => {
    return competitions.filter(c => c.status === 'upcoming');
  }, [competitions]);

  const completedCompetitions = useMemo(() => {
    return competitions.filter(c => c.status === 'completed');
  }, [competitions]);

  // =========================================================================
  // 3. FULL-SCREEN VIDEO VIEWING EXPERIENCE (When participant is opened)
  // Reuses the SAME VIDEO VIEWING INTERFACE used on Creator X HOME PAGE
  // =========================================================================
  if (viewerParticipantIndex !== null && activeVideo && activeViewerParticipant) {
    return (
      <div 
        id="arena_video_viewer_container"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="fixed inset-0 z-50 bg-black flex flex-col justify-between text-white select-none overflow-hidden"
      >
        <VideoItem
          video={activeVideo}
          isActive={true}
          isArenaMode={true}
          arenaParticipantId={activeViewerParticipant.id}
          onBackFromArena={() => setViewerParticipantIndex(null)}
        />
      </div>
    );
  }

  // =========================================================================
  // 2. COMPETITION DEDICATED SCREEN
  // Opened when user selects a competition from LIVE
  // =========================================================================
  if (selectedCompetition) {
    const isEpicFailSelected =
      selectedCompetition.slug === 'epic-fail-arena' ||
      selectedCompetition.id === 'arena-epic-fail-2026';

    return (
      <div className="h-full w-full bg-white text-black overflow-y-auto overflow-x-hidden pb-24 select-none">
        {/* Top Header: Back arrow + CREATOR X + Rules (?) & Enter Arena */}
        <header className="max-w-3xl mx-auto px-4 pt-3.5 pb-2 border-b border-neutral-100">
          <div className="flex items-center justify-between gap-2">
            <button
              onClick={() => setSelectedCompetitionId(null)}
              className="w-11 h-11 min-w-[44px] min-h-[44px] -ml-2 text-neutral-900 hover:text-black transition-colors cursor-pointer flex items-center justify-center shrink-0"
              title="Back to Arena"
              aria-label="Back to Arena"
            >
              <ArrowLeft className="w-5 h-5 stroke-[1.75]" />
            </button>

            <div className="flex items-center gap-1 font-bold text-[15px] sm:text-base tracking-[0.08em] uppercase text-black">
              <span>CREATOR</span>
              <span className="text-red-600">X</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setSelectedInfoCompetition(selectedCompetition)}
                className="px-3 min-h-[36px] rounded-xl border border-neutral-200 text-neutral-900 hover:text-black hover:border-neutral-400 flex items-center justify-center text-xs font-semibold transition-colors cursor-pointer"
                title={`Learn more about ${selectedCompetition.title}`}
                aria-label={`Learn more about ${selectedCompetition.title}`}
              >
                {isEpicFailSelected ? 'Rules' : '?'}
              </button>

              <button
                onClick={() => setIsEntryModalOpen(true)}
                className="flex items-center gap-1 px-3.5 min-h-[36px] bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer"
                title={isEpicFailSelected ? 'Enter Arena' : 'Submit entry'}
              >
                <Plus className="w-3.5 h-3.5 stroke-[2]" />
                <span>{isEpicFailSelected ? 'Enter Arena' : 'Enter'}</span>
              </button>
            </div>
          </div>

          {/* Competition Overview Strip for Epic Fail Arena */}
          {isEpicFailSelected && (
            <div className="pt-3 pb-3 space-y-3 border-b border-neutral-100">
              <div className="space-y-1">
                <h1 className="text-lg font-semibold tracking-tight text-black">
                  Epic Fail Arena
                </h1>
                <p className="text-xs sm:text-sm text-neutral-900 leading-relaxed">
                  Everyone has a moment when things don&apos;t go according to plan. Upload your funniest genuine fail, entertain the community, and compete for exciting cash prizes.
                </p>
              </div>

              {/* Clean Minimal Cash Prize Highlight */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-6">
                  <div className="py-0.5">
                    <span className="text-[11px] font-medium text-blue-600 block">
                      Monthly Grand Competition
                    </span>
                    <span className="text-base font-semibold text-black tabular-nums tracking-tight">
                      First Prize: R 5,000
                    </span>
                  </div>
                  <div className="py-0.5">
                    <span className="text-[11px] font-medium text-neutral-900 block">
                      Weekly Competition
                    </span>
                    <span className="text-xs sm:text-sm font-semibold text-black tabular-nums">
                      1st: R 500 · 2nd: R 200
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => setSelectedInfoCompetition(selectedCompetition)}
                    className="font-semibold text-blue-600 hover:underline cursor-pointer"
                  >
                    Learn More
                  </button>
                  <button
                    type="button"
                    onClick={() => setEpicFailTab('info')}
                    className="font-medium text-neutral-900 hover:text-black hover:underline cursor-pointer"
                  >
                    Rules &amp; How to Enter
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Navigation Options: All | Leaderboard | Rules & Info */}
          <div className="flex items-center gap-6 text-xs sm:text-[13px] pt-2 overflow-x-auto no-scrollbar">
            <button
              onClick={() => setEpicFailTab('all')}
              className={`py-2.5 border-b-2 cursor-pointer transition-colors ${
                epicFailTab === 'all'
                  ? 'text-blue-600 border-blue-600 font-semibold'
                  : 'text-neutral-900 border-transparent font-medium hover:text-black'
              }`}
            >
              All
            </button>
            <button
              onClick={() => setEpicFailTab('leaderboard')}
              className={`py-2.5 border-b-2 cursor-pointer transition-colors ${
                epicFailTab === 'leaderboard'
                  ? 'text-blue-600 border-blue-600 font-semibold'
                  : 'text-neutral-900 border-transparent font-medium hover:text-black'
              }`}
            >
              Leaderboard
            </button>
            <button
              onClick={() => setEpicFailTab('info')}
              className={`py-2.5 border-b-2 cursor-pointer transition-colors ${
                epicFailTab === 'info'
                  ? 'text-blue-600 border-blue-600 font-semibold'
                  : 'text-neutral-900 border-transparent font-medium hover:text-black'
              }`}
            >
              Rules &amp; Info
            </button>
          </div>
        </header>

        {/* Content Section: ALL, LEADERBOARD, or RULES & INFO */}
        <main className="max-w-3xl mx-auto px-4 pt-2">
          {/* Subtle feedback toast/notice for voting restrictions & confirmations */}
          {voteFeedbackNotice && (
            <div className="mb-3 px-3.5 py-2.5 bg-neutral-900 text-white text-xs rounded-xl flex items-center justify-between gap-2 shadow-sm animate-fade-in">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-neutral-300 shrink-0 stroke-[1.75]" />
                <span>{voteFeedbackNotice}</span>
              </div>
              <button 
                onClick={() => setVoteFeedbackNotice(null)}
                className="text-white/70 hover:text-white p-1 cursor-pointer"
                aria-label="Dismiss"
              >
                <X className="w-4 h-4 stroke-[1.75]" />
              </button>
            </div>
          )}

          {epicFailTab === 'all' ? (
            /* ============================================================== */
            /* ALL SCREEN: Compact horizontal rows with 1 VOTE PER COMP      */
            /* - Profile picture on the left                                  */
            /* - Small follow (+) button overlaying bottom-right of avatar    */
            /* - Creator's name next to profile picture                       */
            /* - Positive vote counter (+150 votes)                           */
            /* - UP THUMB voting button ONLY (Black/Neutral when submitted)   */
            /* - NO DOWN THUMB AT ALL                                         */
            /* ============================================================== */
            <div className="divide-y divide-neutral-100">
              {currentParticipants.length === 0 ? (
                <div className="py-12 px-2 space-y-3 border-b border-neutral-100">
                  <p className="text-sm font-semibold text-black">
                    No approved entries submitted yet
                  </p>
                  <p className="text-xs sm:text-[13px] text-neutral-700 leading-relaxed max-w-lg">
                    Approved creator submissions for {selectedCompetition.title} will appear here as soon as participants enter. Creator X does not display sample participants, mock votes, or fabricated standings.
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setIsEntryModalOpen(true)}
                      className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer"
                    >
                      {isEpicFailSelected ? 'Enter Arena' : 'Submit an entry'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEpicFailTab('info')}
                      className="px-4 py-2 border border-neutral-300 hover:border-black text-black text-xs font-semibold rounded-xl transition-colors cursor-pointer"
                    >
                      Read rules &amp; eligibility
                    </button>
                  </div>
                </div>
              ) : currentParticipants.map((participant, index) => {
                const compId = normalizeCompId(selectedCompetition?.id || participant.competitionId);
                const votedEntryIdInComp = competitionVotes[compId];
                const hasVotedInThisComp = Boolean(votedEntryIdInComp);
                const isVotedForThis = votedEntryIdInComp === participant.id || participant.userVote === 'up';

                const isFollowing = followedCreatorIds.includes(participant.creatorId);
                const isCurrentUser = (currentUser?.uid && participant.creatorId === currentUser.uid) ||
                  (currentUser?.username && participant.creatorUsername.toLowerCase() === currentUser.username.toLowerCase());

                const positiveVotes = participant.votesCount ?? participant.upvotesCount ?? 0;

                const handleVoteClick = async (e: React.MouseEvent) => {
                  e.stopPropagation();
                  if (isCurrentUser) {
                    setVoteFeedbackNotice("You cannot vote for your own entry.");
                    setTimeout(() => setVoteFeedbackNotice(null), 3000);
                    return;
                  }
                  if (hasVotedInThisComp) {
                    if (isVotedForThis) {
                      setVoteFeedbackNotice("Your 1 vote for this competition is already submitted.");
                    } else {
                      setVoteFeedbackNotice("You have already cast your 1 vote in this competition. Only 1 vote per competition is allowed.");
                    }
                    setTimeout(() => setVoteFeedbackNotice(null), 3500);
                    return;
                  }

                  const res = await voteParticipant(participant.id);
                  setVoteFeedbackNotice(res.message);
                  setTimeout(() => setVoteFeedbackNotice(null), 3500);
                };

                return (
                  <div
                    key={participant.id}
                    onClick={() => setViewerParticipantIndex(index)}
                    className="py-3 flex items-center justify-between gap-3 cursor-pointer hover:bg-neutral-50 transition-colors group"
                  >
                    {/* Left: Profile Picture + Creator Name, Follow link & Positive Votes */}
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      {participant.creatorAvatar ? (
                        <img
                          src={participant.creatorAvatar}
                          alt={`${participant.creatorName} profile photo`}
                          className="w-10 h-10 rounded-full object-cover border border-neutral-200 shrink-0"
                          loading="lazy"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-neutral-900 text-white flex items-center justify-center text-xs font-semibold shrink-0">
                          {(participant.creatorName || participant.creatorUsername || 'C').charAt(0).toUpperCase()}
                        </div>
                      )}

                      {/* Creator's Name & Positive Vote Count */}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <a
                            href={`/@${encodeURIComponent(participant.creatorUsername)}`}
                            onClick={(e) => {
                              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                              e.preventDefault();
                              e.stopPropagation();
                              setViewingCreatorId(participant.creatorUsername || participant.creatorId);
                              setCurrentTab('profile');
                            }}
                            className="text-xs sm:text-sm font-semibold text-neutral-900 hover:underline transition-colors truncate"
                          >
                            {participant.creatorName}
                          </a>
                          {!isCurrentUser && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                followCreator(participant.creatorId);
                              }}
                              className={`text-[11px] font-medium shrink-0 cursor-pointer ${
                                isFollowing
                                  ? 'text-neutral-900 hover:text-neutral-900'
                                  : 'text-blue-600 hover:underline font-semibold'
                              }`}
                            >
                              {isFollowing ? 'Following' : 'Follow'}
                            </button>
                          )}
                        </div>
                        <span className="text-[11px] text-neutral-900 font-medium tabular-nums block pt-0.5">
                          +{positiveVotes.toLocaleString()} votes
                        </span>
                      </div>
                    </div>

                    {/* Right: UP THUMB VOTING BUTTON ONLY (Strictly 1 vote per competition) */}
                    <div 
                      className="flex items-center gap-2 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {isVotedForThis ? (
                        <button
                          onClick={handleVoteClick}
                          className="px-3 py-1.5 rounded-xl bg-neutral-900 text-white flex items-center gap-1.5 text-xs font-semibold cursor-default"
                          title="Your 1 vote for this competition has been submitted"
                          aria-label="Vote submitted"
                        >
                          <ThumbsUp className="w-3.5 h-3.5 fill-current" />
                          <span className="text-[11px]">Voted</span>
                        </button>
                      ) : hasVotedInThisComp ? (
                        <button
                          onClick={handleVoteClick}
                          disabled={false}
                          className="w-10 h-10 min-w-[40px] min-h-[40px] flex items-center justify-center text-neutral-300 opacity-40 hover:opacity-75 transition-opacity cursor-pointer"
                          title="You have already cast your 1 vote in this competition"
                          aria-label="Voting disabled"
                        >
                          <ThumbsUp className="w-5 h-5 stroke-[1.75]" />
                        </button>
                      ) : isCurrentUser ? (
                        <div 
                          className="w-10 h-10 min-w-[40px] min-h-[40px] flex items-center justify-center text-neutral-300 opacity-30 cursor-not-allowed"
                          title="You cannot vote for your own entry"
                        >
                          <ThumbsUp className="w-5 h-5 stroke-[1.75]" />
                        </div>
                      ) : (
                        <button
                          onClick={handleVoteClick}
                          className="w-10 h-10 min-w-[40px] min-h-[40px] flex items-center justify-center text-neutral-900 hover:text-neutral-900 hover:bg-neutral-100 rounded-full transition-colors cursor-pointer active:scale-90"
                          title="Vote for this participant"
                          aria-label="Vote for this participant"
                        >
                          <ThumbsUp className="w-5 h-5 stroke-[1.75]" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : epicFailTab === 'info' ? (
            /* ============================================================== */
            /* RULES & INFO SCREEN: Complete Competition Information          */
            /* ============================================================== */
            <div className="py-4 space-y-6 text-xs sm:text-sm text-black">
              {isEpicFailSelected ? (
                <>
                  {/* Description */}
                  <section className="space-y-1.5 border-b border-neutral-100 pb-4">
                    <h2 className="text-xs font-medium text-neutral-900">
                      Competition description
                    </h2>
                    <p className="text-neutral-900 leading-relaxed">
                      Everyone has a moment when things don&apos;t go according to plan. Upload your funniest genuine fail, entertain the community, and compete for exciting cash prizes.
                    </p>
                  </section>

                  {/* Prize Structure */}
                  <section className="space-y-3 border-b border-neutral-100 pb-4">
                    <h2 className="text-xs font-medium text-neutral-900">
                      Prize structure
                    </h2>

                    <div className="pb-2 border-b border-neutral-100 space-y-0.5">
                      <p className="text-[11px] font-medium text-blue-600">
                        Monthly Grand Competition
                      </p>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-sm font-semibold text-black">First Prize</span>
                        <span className="text-xl font-semibold text-black tabular-nums tracking-tight">R 5,000</span>
                      </div>
                    </div>

                    <div className="space-y-1.5 pt-1">
                      <p className="text-[11px] font-medium text-neutral-900">
                        Weekly Competition
                      </p>
                      <div className="flex items-center justify-between py-1 border-b border-neutral-100">
                        <span className="font-medium text-black">First Prize</span>
                        <span className="font-semibold text-black tabular-nums">R 500</span>
                      </div>
                      <div className="flex items-center justify-between py-1">
                        <span className="font-medium text-black">Second Prize</span>
                        <span className="font-semibold text-black tabular-nums">R 200</span>
                      </div>
                    </div>
                  </section>

                  {/* Competition Rules */}
                  <section className="space-y-2 border-b border-neutral-100 pb-4">
                    <h2 className="text-xs font-medium text-neutral-900">
                      Competition rules
                    </h2>
                    <ol className="space-y-2 text-neutral-900">
                      <li className="flex items-start gap-2.5">
                        <span className="font-semibold text-black tabular-nums">1.</span>
                        <span>Participants must submit original and entertaining fail videos.</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <span className="font-semibold text-black tabular-nums">2.</span>
                        <span>All submissions must be safe, respectful and appropriate.</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <span className="font-semibold text-black tabular-nums">3.</span>
                        <span>Each registered user is allowed one vote per competition entry.</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <span className="font-semibold text-black tabular-nums">4.</span>
                        <span>Fake votes, manipulated engagement and duplicate accounts are prohibited.</span>
                      </li>
                    </ol>
                  </section>

                  {/* How to Enter */}
                  <section className="space-y-2.5 border-b border-neutral-100 pb-4">
                    <h2 className="text-xs font-medium text-neutral-900">
                      How to enter
                    </h2>
                    <ol className="space-y-2 text-neutral-900">
                      <li className="flex items-start gap-2.5">
                        <span className="font-semibold text-blue-600 tabular-nums">1.</span>
                        <span>Select Enter Arena.</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <span className="font-semibold text-blue-600 tabular-nums">2.</span>
                        <span>Upload your Epic Fail video.</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <span className="font-semibold text-blue-600 tabular-nums">3.</span>
                        <span>Read and accept the competition rules.</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <span className="font-semibold text-blue-600 tabular-nums">4.</span>
                        <span>Submit your entry and allow the community to vote.</span>
                      </li>
                    </ol>
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => setIsEntryModalOpen(true)}
                        className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer"
                      >
                        Enter Arena
                      </button>
                    </div>
                  </section>

                  {/* Voting Process */}
                  <section className="space-y-1.5 border-b border-neutral-100 pb-4">
                    <h2 className="text-xs font-medium text-neutral-900">
                      Voting process
                    </h2>
                    <p className="text-neutral-900 leading-relaxed">
                      Registered Creator X users watch Epic Fail Arena entries and cast verified votes in the Arena. Creators cannot vote on their own entries, and anti-abuse protections block duplicate accounts, automated voting, and manipulated engagement.
                    </p>
                  </section>

                  {/* Winner Announcement & Schedule */}
                  <section className="space-y-1.5">
                    <h2 className="text-xs font-medium text-neutral-900">
                      Winner announcement &amp; schedule
                    </h2>
                    <p className="text-neutral-900 leading-relaxed">
                      Round winners are confirmed after community voting closes and entries pass anti-abuse verification. Cash prizes are processed following winner eligibility confirmation.
                    </p>
                    <p className="text-xs text-neutral-900">
                      Eligibility: {selectedCompetition.eligibility || 'Registered Creator X users aged 18+ submitting original content.'}
                    </p>
                  </section>
                </>
              ) : (
                <>
                  <section className="space-y-1.5 border-b border-neutral-100 pb-4">
                    <h2 className="text-xs font-medium text-neutral-900">
                      Competition description
                    </h2>
                    <p className="text-neutral-900 leading-relaxed">{selectedCompetition.description}</p>
                  </section>
                  <section className="space-y-2 border-b border-neutral-100 pb-4">
                    <h2 className="text-xs font-medium text-neutral-900">
                      Competition rules
                    </h2>
                    <ol className="space-y-1.5 text-neutral-900">
                      {(selectedCompetition.rules || []).map((rule, idx) => (
                        <li key={idx}>{idx + 1}. {rule}</li>
                      ))}
                    </ol>
                  </section>
                  <button
                    type="button"
                    onClick={() => setSelectedInfoCompetition(selectedCompetition)}
                    className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl cursor-pointer transition-colors"
                  >
                    View Full Competition Details
                  </button>
                </>
              )}
            </div>
          ) : (
            <div className="divide-y divide-neutral-100">
              {rankedParticipants.length === 0 ? (
                <div className="py-12 px-2 space-y-3 border-b border-neutral-100">
                  <p className="text-sm font-semibold text-black">
                    No leaderboard standings yet
                  </p>
                  <p className="text-xs sm:text-[13px] text-neutral-700 leading-relaxed max-w-lg">
                    Rankings appear automatically once creators submit eligible entries and registered members cast verified votes (one vote per competition round, with anti-abuse checks).
                  </p>
                  <button
                    type="button"
                    onClick={() => setEpicFailTab('info')}
                    className="px-4 py-2 border border-neutral-300 hover:border-black text-black text-xs font-semibold rounded-xl transition-colors cursor-pointer"
                  >
                    Review voting rules
                  </button>
                </div>
              ) : rankedParticipants.map((participant, index) => {
                const isFirstPlace = index === 0;
                const positiveVotes = participant.votesCount ?? participant.upvotesCount ?? 0;
                const isFollowing = followedCreatorIds.includes(participant.creatorId);
                const isCurrentUser = (currentUser?.uid && participant.creatorId === currentUser.uid) ||
                  (currentUser?.username && participant.creatorUsername.toLowerCase() === currentUser.username.toLowerCase());

                return (
                  <div
                    key={participant.id}
                    onClick={() => {
                      const idx = currentParticipants.findIndex(p => p.id === participant.id);
                      setViewerParticipantIndex(idx >= 0 ? idx : 0);
                    }}
                    className="py-3 flex items-center justify-between gap-3 cursor-pointer hover:bg-neutral-50 transition-colors group"
                  >
                    {/* Left: Position, Avatar, Name & Handle */}
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <span 
                        className={`w-6 text-center text-xs tabular-nums shrink-0 font-semibold ${
                          isFirstPlace 
                            ? 'text-blue-600 text-sm' 
                            : 'text-neutral-900'
                        }`}
                      >
                        {index + 1}.
                      </span>

                      {participant.creatorAvatar ? (
                        <img
                          src={participant.creatorAvatar}
                          alt={`${participant.creatorName} profile photo`}
                          className={`w-10 h-10 rounded-full object-cover shrink-0 ${
                            isFirstPlace 
                              ? 'border-2 border-blue-600' 
                              : 'border border-neutral-200'
                          }`}
                          loading="lazy"
                        />
                      ) : (
                        <div className={`w-10 h-10 rounded-full bg-neutral-900 text-white flex items-center justify-center text-xs font-semibold shrink-0 ${
                          isFirstPlace ? 'border-2 border-blue-600' : 'border border-neutral-200'
                        }`}>
                          {(participant.creatorName || participant.creatorUsername || 'C').charAt(0).toUpperCase()}
                        </div>
                      )}

                      {/* Participant Name and Prestige Accent */}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-xs sm:text-sm font-semibold text-neutral-900 truncate block group-hover:text-neutral-900 transition-colors">
                            {participant.creatorName}
                          </span>
                          {isFirstPlace && (
                            <span className="text-[11px] font-semibold text-blue-600 shrink-0">
                              · 1st Place
                            </span>
                          )}
                          {!isCurrentUser && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                followCreator(participant.creatorId);
                              }}
                              className={`text-[11px] shrink-0 cursor-pointer ${
                                isFollowing
                                  ? 'font-medium text-neutral-900 hover:text-neutral-900'
                                  : 'font-semibold text-blue-600 hover:underline'
                              }`}
                            >
                              {isFollowing ? 'Following' : 'Follow'}
                            </button>
                          )}
                        </div>
                        <p className="text-[11px] text-neutral-900 font-normal truncate">
                          @{participant.creatorUsername}
                        </p>
                      </div>
                    </div>

                    {/* Right: Positive Vote Total ONLY (+150 votes) */}
                    <div className="shrink-0 text-right">
                      <span className="text-xs font-semibold text-neutral-900 tabular-nums block">
                        +{positiveVotes.toLocaleString()} votes
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="mt-6 pt-4 border-t border-neutral-100 flex flex-wrap items-center justify-between gap-3 text-xs text-neutral-600">
            <button
              type="button"
              onClick={() => openCookieSettings()}
              className="font-medium text-neutral-800 hover:text-black underline underline-offset-4 cursor-pointer"
            >
              Cookie settings
            </button>
            <a
              href="/cookies"
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                e.preventDefault();
                setCurrentTab('cookies');
              }}
              className="hover:text-black hover:underline"
            >
              Cookie Policy
            </a>
          </div>
        </main>

        {/* Entry modal */}
        <CompetitionEntryModal
          competition={selectedCompetition}
          isOpen={isEntryModalOpen}
          onClose={() => setIsEntryModalOpen(false)}
        />

        {/* Competition Specific Information Modal */}
        <CompetitionInfoModal
          competition={selectedInfoCompetition}
          isOpen={Boolean(selectedInfoCompetition)}
          onClose={() => setSelectedInfoCompetition(null)}
          onEnterCompetition={() => {
            setSelectedInfoCompetition(null);
            setIsEntryModalOpen(true);
          }}
        />
      </div>
    );
  }

  // =========================================================================
  // 1. ARENA MAIN LANDING PAGE (LIVE | UPCOMING | HALL OF FAME)
  // Opened when user presses ARENA on bottom navigation
  // =========================================================================
  return (
    <div className="h-full w-full bg-white text-black overflow-y-auto overflow-x-hidden pb-24 select-none">
      {/* Top Header: CREATOR X */}
      <header className="max-w-3xl mx-auto px-4 pt-4 pb-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 font-bold text-[15px] sm:text-base tracking-[0.08em] uppercase text-black shrink-0">
            <span>CREATOR</span>
            <span className="text-red-600">X</span>
          </div>
          <TopInboxButton variant="light" />
        </div>

        {/* Three Navigation Sections: Live | Upcoming | Hall of Fame */}
        <div className="flex items-center gap-6 text-xs sm:text-[13px] pt-2 border-b border-neutral-100 overflow-x-auto no-scrollbar">
          <button
            onClick={() => setMainTab('live')}
            className={`py-2.5 border-b-2 cursor-pointer transition-colors ${
              mainTab === 'live'
                ? 'text-blue-600 border-blue-600 font-semibold'
                : 'text-neutral-900 border-transparent font-medium hover:text-black'
            }`}
          >
            Live
          </button>
          <button
            onClick={() => setMainTab('upcoming')}
            className={`py-2.5 border-b-2 cursor-pointer transition-colors ${
              mainTab === 'upcoming'
                ? 'text-blue-600 border-blue-600 font-semibold'
                : 'text-neutral-900 border-transparent font-medium hover:text-black'
            }`}
          >
            Upcoming
          </button>
          <button
            onClick={() => setMainTab('hall_of_fame')}
            className={`py-2.5 border-b-2 cursor-pointer transition-colors ${
              mainTab === 'hall_of_fame'
                ? 'text-blue-600 border-blue-600 font-semibold'
                : 'text-neutral-900 border-transparent font-medium hover:text-black'
            }`}
          >
            Hall of Fame
          </button>
        </div>
      </header>

      {/* Main Section Content */}
      <main className="max-w-3xl mx-auto px-4 pt-2">
        {mainTab === 'live' && (
          <div className="divide-y divide-neutral-100">
            {liveCompetitions.length === 0 ? (
              <div className="py-12 px-2 space-y-2 border-b border-neutral-100">
                <p className="text-sm font-semibold text-black">No live competitions open right now</p>
                <p className="text-xs sm:text-[13px] text-neutral-700 leading-relaxed max-w-lg">
                  When a round opens for submissions and voting, its rules, eligibility requirements, submission format, and confirmed prize terms will be published here.
                </p>
              </div>
            ) : liveCompetitions.map((comp) => {
              const isEpicFail = comp.slug === 'epic-fail-arena' || comp.id === 'arena-epic-fail-2026';
              return (
                <div 
                  key={comp.id}
                  onClick={() => setSelectedCompetitionId(comp.id)}
                  className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 cursor-pointer hover:bg-neutral-50 transition-colors group"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm sm:text-base font-semibold tracking-tight text-black group-hover:text-neutral-900 transition-colors">
                        {comp.title}
                      </h3>
                      <span className="text-[11px] font-medium text-blue-600 capitalize">
                        · Live
                      </span>
                    </div>
                    <p className={`text-xs text-neutral-900 leading-relaxed ${isEpicFail ? '' : 'line-clamp-2'}`}>
                      {comp.description}
                    </p>
                    {isEpicFail && (
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-xs">
                        <span className="font-semibold text-blue-600 tabular-nums">
                          Published Grand Prize: R 5,000
                        </span>
                        <span className="font-medium text-neutral-900 tabular-nums">
                          Weekly round: 1st R 500 · 2nd R 200
                        </span>
                      </div>
                    )}
                    <p className="text-[11px] text-neutral-600">
                      Voting: 1 verified vote per registered member per competition · No self-voting
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedCompetitionId(comp.id);
                      }}
                      className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer"
                    >
                      {isEpicFail ? 'Enter Arena' : 'Enter Competition'}
                    </button>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedInfoCompetition(comp);
                      }}
                      className="px-3.5 py-2 border border-neutral-200 text-neutral-900 hover:bg-neutral-50 text-xs font-semibold rounded-xl transition-colors cursor-pointer"
                      title={`Learn more about ${comp.title}`}
                      aria-label={`Learn more about ${comp.title}`}
                    >
                      Learn More
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {mainTab === 'upcoming' && (
          <div className="divide-y divide-neutral-100">
            {upcomingCompetitions.length === 0 ? (
              <div className="py-12 px-2 space-y-2 border-b border-neutral-100">
                <p className="text-sm font-semibold text-black">No upcoming competitions scheduled</p>
                <p className="text-xs sm:text-[13px] text-neutral-700 leading-relaxed max-w-lg">
                  New competitions are listed here only after their schedule, eligibility rules, and judging procedures are confirmed.
                </p>
              </div>
            ) : (
              upcomingCompetitions.map((comp) => (
                <div key={comp.id} className="py-4 flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1 space-y-1">
                    <h3 className="text-sm sm:text-base font-semibold tracking-tight text-neutral-900">
                      {comp.title}
                    </h3>
                    <p className="text-xs text-neutral-900 font-medium">
                      Upcoming · Starts {new Date(comp.startDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                    </p>
                    <p className="text-xs text-neutral-900 line-clamp-2 pt-0.5 font-normal leading-relaxed">
                      {comp.description}
                    </p>
                  </div>

                  <div className="shrink-0 pt-0.5">
                    <button
                      onClick={() => setSelectedInfoCompetition(comp)}
                      className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-full border border-neutral-200 text-neutral-900 hover:text-black hover:border-neutral-400 flex items-center justify-center text-xs font-semibold transition-colors cursor-pointer"
                      title={`About ${comp.title}`}
                      aria-label={`About ${comp.title}`}
                    >
                      ?
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {mainTab === 'hall_of_fame' && (
          /* ============================================================== */
          /* HALL OF FAME: Confirmed 1ST PLACE WINNERS ONLY from completed  */
          /* - Profile picture of 1st place champion                        */
          /* - Winner's name & handle                                       */
          /* - Competition won                                              */
          /* - Winning date                                                 */
          /* - Action to watch winning video                                */
          /* - STRICTLY NO 2nd/3rd place participants                       */
          /* ============================================================== */
          <div className="divide-y divide-neutral-100">
            {completedCompetitions.length === 0 ? (
              <div className="py-12 px-2 space-y-2 border-b border-neutral-100">
                <p className="text-sm font-semibold text-black">No concluded competitions yet</p>
                <p className="text-xs sm:text-[13px] text-neutral-700 leading-relaxed max-w-lg">
                  Verified first-place winners are listed here only after a competition round closes and final votes pass anti-abuse review. No past winners or prize distributions are fabricated.
                </p>
              </div>
            ) : (
              completedCompetitions.map((comp) => {
                // Strictly 1st place winners only
                const firstPlaceWinners = (comp.winners || []).filter(w => 
                  w.place.toLowerCase().includes('1st') || w.place.toLowerCase().includes('champion')
                );

                if (firstPlaceWinners.length === 0) return null;

                const formattedEndDate = comp.endDate ? new Date(comp.endDate).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric'
                }) : 'Concluded';

                return (
                  <div key={comp.id} className="py-4 space-y-3">
                    <div className="space-y-0.5">
                      <h3 className="text-sm sm:text-base font-semibold tracking-tight text-neutral-900">
                        {comp.title}
                      </h3>
                      <p className="text-xs text-neutral-900 font-medium">
                        Tournament concluded • {formattedEndDate}
                      </p>
                    </div>

                    <div className="divide-y divide-neutral-100">
                      {firstPlaceWinners.map((winner, idx) => {
                        const matchedEntry = competitionEntries.find(
                          e => e.competitionId === comp.id && (e.creatorUsername === winner.creatorUsername || e.title === winner.videoTitle)
                        );
                        const matchedCreator = creators.find(c => c.username === winner.creatorUsername);
                        const winnerAvatar = matchedCreator?.avatar || matchedEntry?.creatorAvatar || '';
                        const winnerVideoUrl = matchedEntry?.videoUrl || '';

                        return (
                        <div 
                          key={idx}
                          className="py-3 flex items-center justify-between gap-3"
                        >
                          {/* Winner profile picture & credentials */}
                          <div className="flex items-center gap-3 min-w-0">
                            {winnerAvatar ? (
                              <img
                                src={winnerAvatar}
                                alt={winner.creatorName}
                                className="w-10 h-10 rounded-full object-cover border border-neutral-200 shrink-0"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-full bg-neutral-900 text-white flex items-center justify-center text-xs font-semibold border border-neutral-200 shrink-0">
                                {(winner.creatorName || 'C').charAt(0).toUpperCase()}
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="text-xs sm:text-sm font-semibold text-neutral-900 truncate">
                                  {winner.creatorName}
                                </span>
                                <span className="text-[11px] font-semibold text-blue-600 shrink-0">
                                  · 1st Place Champion
                                </span>
                              </div>
                              <p className="text-[11px] text-neutral-900 truncate pt-0.5 font-medium">
                                &ldquo;{winner.videoTitle}&rdquo;
                              </p>
                              {winner.prize && (
                                <p className="text-[11px] text-neutral-900 truncate tabular-nums">
                                  Prize: {winner.prize}
                                </p>
                              )}
                            </div>
                          </div>

                          {/* Action to watch winning video */}
                          {winnerVideoUrl && (
                            <button
                              onClick={() => {
                                setPlayingWinnerVideo({
                                  title: winner.videoTitle,
                                  creator: `${winner.creatorName} (@${winner.creatorUsername})`,
                                  videoUrl: winnerVideoUrl,
                                  prize: winner.prize,
                                  competitionName: comp.title,
                                  dateWon: formattedEndDate
                                });
                              }}
                              className="shrink-0 px-3.5 py-2 bg-neutral-900 hover:bg-black text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer active:scale-95"
                              title="Watch winning video"
                            >
                              <Play className="w-3 h-3 fill-current" />
                              <span>Watch</span>
                            </button>
                          )}
                        </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        <AdSlot placement="arena_discovery_banner" />

        <div className="mt-6 pt-4 border-t border-neutral-100 flex flex-wrap items-center justify-between gap-3 text-xs text-neutral-600">
          <button
            type="button"
            onClick={() => openCookieSettings()}
            className="font-medium text-neutral-800 hover:text-black underline underline-offset-4 cursor-pointer"
          >
            Cookie settings
          </button>
          <a
            href="/cookies"
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
              e.preventDefault();
              setCurrentTab('cookies');
            }}
            className="hover:text-black hover:underline"
          >
            Cookie Policy
          </a>
        </div>
      </main>

      {/* Hall of Fame Winner Video Modal */}
      {playingWinnerVideo && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 select-none"
          onClick={() => setPlayingWinnerVideo(null)}
        >
          <div 
            className="w-full max-w-sm bg-black rounded-2xl overflow-hidden shadow-2xl flex flex-col text-white border border-white/15"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
              <div className="min-w-0 pr-2">
                <p className="text-[11px] text-white/70 font-medium">
                  {playingWinnerVideo.competitionName}
                </p>
                <h4 className="text-xs font-semibold text-white truncate">
                  {playingWinnerVideo.title}
                </h4>
              </div>
              <button
                onClick={() => setPlayingWinnerVideo(null)}
                className="w-10 h-10 -mr-2 rounded-full text-white hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5 stroke-[1.75]" />
              </button>
            </div>

            <div className="relative aspect-9/16 max-h-[500px] bg-black">
              <video
                src={playingWinnerVideo.videoUrl}
                controls
                autoPlay
                playsInline
                className="w-full h-full object-contain"
              />
            </div>

            <div className="p-3 bg-black text-white text-xs space-y-0.5">
              <p className="font-semibold">{playingWinnerVideo.creator}</p>
              <p className="text-[11px] text-neutral-300">Prize: {playingWinnerVideo.prize}</p>
              {playingWinnerVideo.dateWon && (
                <p className="text-[11px] text-neutral-300 font-medium tabular-nums">{playingWinnerVideo.dateWon}</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Competition Specific Information Modal */}
      <CompetitionInfoModal
        competition={selectedInfoCompetition}
        isOpen={Boolean(selectedInfoCompetition)}
        onClose={() => setSelectedInfoCompetition(null)}
        onEnterCompetition={(compId) => {
          setSelectedInfoCompetition(null);
          setSelectedCompetitionId(compId);
        }}
      />
    </div>
  );
};
