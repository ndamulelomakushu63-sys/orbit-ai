import React from 'react';
import { X, Trophy, Award, ChevronRight } from 'lucide-react';
import { useCreatorX } from '../../../services/creatorxState';

interface CompetitionHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CompetitionHistoryModal: React.FC<CompetitionHistoryModalProps> = ({
  isOpen,
  onClose
}) => {
  const { currentUser, competitionEntries, competitions, setCurrentTab, setSelectedCompetitionId } = useCreatorX();

  if (!isOpen) return null;

  const userEntries = currentUser
    ? competitionEntries.filter(
        (e) =>
          e.creatorId === currentUser.uid ||
          (currentUser.username && e.creatorUsername.toLowerCase() === currentUser.username.toLowerCase())
      )
    : [];

  const historyList = userEntries.map((entry) => {
    const comp = competitions.find((c) => c.id === entry.competitionId || c.slug === entry.competitionId);
    const sameCompEntries = competitionEntries
      .filter((e) => e.competitionId === entry.competitionId)
      .sort((a, b) => (b.votesCount ?? b.upvotesCount ?? 0) - (a.votesCount ?? a.upvotesCount ?? 0));
    const rankIdx = sameCompEntries.findIndex((e) => e.id === entry.id);
    const rankLabel = rankIdx >= 0 ? `Rank #${rankIdx + 1}` : 'Submitted';
    const votes = entry.votesCount ?? entry.upvotesCount ?? 0;

    return {
      id: entry.id,
      competitionId: comp?.id || entry.competitionId,
      title: comp?.title || entry.title || 'Arena Competition',
      entryTitle: entry.title,
      entryThumbnail: entry.thumbnailUrl,
      rank: rankLabel,
      votesCount: votes,
      status: comp?.status === 'completed' ? 'Completed' : 'Live Voting',
      date: new Date(entry.submittedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
    };
  });

  return (
    <div 
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4 select-none animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div 
        className="w-full max-w-xl bg-white rounded-t-2xl sm:rounded-2xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden border border-neutral-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-neutral-100 bg-white shrink-0">
          <div>
            <h2 className="text-base sm:text-lg font-semibold tracking-tight text-black">
              Tournament History
            </h2>
            <p className="text-xs text-neutral-900 mt-0.5">
              Your Arena competition entries and rankings
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-11 h-11 min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-full text-black hover:bg-neutral-100 transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5 stroke-[1.75]" />
          </button>
        </div>

        {/* Scrollable Tournament List */}
        <div className="flex-1 overflow-y-auto px-6 py-6 divide-y divide-neutral-100">
          {historyList.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <Trophy className="w-8 h-8 text-neutral-300 mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-black">No tournament entries yet</p>
                <p className="text-xs text-neutral-900 max-w-xs mx-auto leading-relaxed">
                  Enter a live competition in the Creator X Arena to track your ranking and votes here.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  setCurrentTab('arena');
                }}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl cursor-pointer transition-colors"
              >
                Explore Arena
              </button>
            </div>
          ) : (
            historyList.map((item) => (
              <div 
                key={item.id} 
                onClick={() => {
                  setSelectedCompetitionId(item.competitionId);
                  setCurrentTab('arena');
                  onClose();
                }}
                className="py-4 flex items-center justify-between gap-4 cursor-pointer group"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  {item.entryThumbnail ? (
                    <img
                      src={item.entryThumbnail}
                      alt={item.title}
                      className="w-12 h-14 rounded object-cover shrink-0 bg-neutral-100"
                    />
                  ) : (
                    <div className="w-12 h-14 rounded bg-neutral-100 flex items-center justify-center shrink-0">
                      <Award className="w-5 h-5 text-neutral-900" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-black group-hover:underline truncate">
                      {item.title}
                    </p>
                    <p className="text-xs font-medium text-neutral-900 mt-0.5 tabular-nums">
                      {item.rank} · {item.status}
                    </p>
                    <p className="text-xs text-neutral-900 tabular-nums mt-0.5">
                      {item.votesCount} votes · {item.date}
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-neutral-900 group-hover:text-black shrink-0 transition-colors" />
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
