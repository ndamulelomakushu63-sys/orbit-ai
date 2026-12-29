import React from 'react';
import {
  X,
  ArrowRight
} from 'lucide-react';
import { ArenaCompetition } from '../../types';

interface CompetitionInfoModalProps {
  competition: ArenaCompetition | null;
  isOpen: boolean;
  onClose: () => void;
  onEnterCompetition?: (competitionId: string) => void;
}

function formatConfiguredDate(dateValue?: string): string | null {
  if (!dateValue) return null;
  const parsed = new Date(dateValue);
  if (isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString(undefined, {
    month: 'long',
    day: 'numeric',
    year: 'numeric'
  });
}

export const CompetitionInfoModal: React.FC<CompetitionInfoModalProps> = ({
  competition,
  isOpen,
  onClose,
  onEnterCompetition
}) => {
  if (!isOpen || !competition) return null;

  const startDateStr = formatConfiguredDate(competition.startDate);
  const endDateStr = formatConfiguredDate(competition.endDate);

  const descriptionText = competition.description;

  const participationSteps: string[] =
    competition.entryInstructions && competition.entryInstructions.length > 0
      ? competition.entryInstructions
      : [
          'Open the Arena and select this competition once live.',
          'Record or upload your original video entry.',
          'Read and accept the competition rules and submit your entry.'
        ];

  const rulesList: string[] =
    competition.rules && competition.rules.length > 0
      ? competition.rules
      : [
          'Original content only.',
          'Must follow Creator X community guidelines.',
          'One verified vote per registered member per competition (no self-voting).',
          'Duplicate, automated, or manipulated votes are prohibited.'
        ];

  const votingDetails = {
    mechanism: 'Registered Creator X users watch competition entries and cast one verified vote per competition.',
    scoring: 'Leaderboard standings update from verified valid community votes.',
    integrity: 'No self-voting. Duplicate accounts, bots, and manipulated engagement are blocked and disqualified.'
  };

  const prizeItems =
    competition.prizeDetails && competition.prizeDetails.length > 0
      ? competition.prizeDetails
      : competition.prizePool
      ? [{ place: '1st Place Winner', reward: competition.prizePool, description: 'Awarded to the single winner with the highest number of verified valid votes.' }]
      : [];

  return (
    <div 
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs select-none transition-opacity"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="competition_info_title"
    >
      <div 
        className="w-full max-w-xl max-h-[90vh] bg-[#F6F7F9] rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-2xl flex flex-col text-neutral-900 border border-neutral-200 pointer-events-auto animate-in fade-in slide-in-from-bottom-4 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header: Title, Status & Close */}
        <div className="px-4 sm:px-5 h-14 bg-white border-b border-neutral-100 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0 flex-1 pr-2">
            <div className="flex items-center gap-2 min-w-0">
              <h2 id="competition_info_title" className="text-[16px] font-semibold tracking-tight text-black truncate">
                {competition.title}
              </h2>
              <span className={`text-[11px] font-medium capitalize shrink-0 ${
                competition.status === 'live'
                  ? 'text-blue-600'
                  : 'text-neutral-900'
              }`}>
                · {competition.status}
              </span>
            </div>
            {competition.subtitle && (
              <p className="text-xs text-neutral-900 font-normal truncate">
                {competition.subtitle}
              </p>
            )}
          </div>

          <button
            onClick={onClose}
            className="w-11 h-11 min-w-[44px] min-h-[44px] -mr-2 rounded-full text-neutral-900 hover:text-black hover:bg-neutral-100 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            aria-label="Close information"
            title="Close"
          >
            <X className="w-5 h-5 stroke-[1.75]" />
          </button>
        </div>

        {/* Scrollable Body Content */}
        <div className="overflow-y-auto px-4 sm:px-5 py-4 space-y-4 flex-1 text-xs sm:text-sm">
          {/* Section 1: Competition Description */}
          <section className="space-y-1.5">
            <h3 className="text-xs font-medium text-neutral-900 px-1">
              Competition description
            </h3>
            <div className="bg-white rounded-2xl p-4">
              <p className="text-neutral-900 leading-relaxed font-normal">
                {descriptionText}
              </p>
            </div>
          </section>

          {/* Section 2: Prizes */}
          {prizeItems.length > 0 && (
            <section className="space-y-1.5">
              <h3 className="text-xs font-medium text-neutral-900 px-1">
                Prize structure
              </h3>
              <div className="bg-white rounded-2xl px-4 divide-y divide-neutral-100">
                {prizeItems.map((tier, idx) => (
                  <div key={idx} className="py-3 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-black">{tier.place}</span>
                      <span className="font-semibold text-blue-600 text-right tabular-nums">{tier.reward}</span>
                    </div>
                    {tier.description && (
                      <p className="text-neutral-900 text-[11px] font-normal leading-normal">
                        {tier.description}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Section 3: Competition Rules */}
          <section className="space-y-1.5">
            <h3 className="text-xs font-medium text-neutral-900 px-1">
              Competition rules
            </h3>
            <ol className="bg-white rounded-2xl p-4 space-y-2.5 text-neutral-900">
              {rulesList.map((rule, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <span className="text-xs font-semibold text-neutral-900 tabular-nums shrink-0 mt-0.5">
                    {idx + 1}.
                  </span>
                  <span className="leading-relaxed flex-1">{rule}</span>
                </li>
              ))}
            </ol>
          </section>

          {/* Section 4: How to Enter */}
          <section className="space-y-1.5">
            <h3 className="text-xs font-medium text-neutral-900 px-1">
              How to enter
            </h3>
            <ol className="bg-white rounded-2xl p-4 space-y-2.5 text-neutral-900">
              {participationSteps.map((step, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <span className="text-xs font-semibold text-blue-600 tabular-nums shrink-0 mt-0.5">
                    {idx + 1}.
                  </span>
                  <span className="leading-relaxed flex-1">{step}</span>
                </li>
              ))}
            </ol>
          </section>

          {/* Section 5: Voting Process */}
          <section className="space-y-1.5">
            <h3 className="text-xs font-medium text-neutral-900 px-1">
              Voting process
            </h3>
            <div className="bg-white rounded-2xl p-4 space-y-2 text-neutral-900 leading-relaxed">
              <p><strong className="font-semibold text-black">How voting works:</strong> {votingDetails.mechanism}</p>
              <p><strong className="font-semibold text-black">Standings:</strong> {votingDetails.scoring}</p>
              <p><strong className="font-semibold text-black">Fair play:</strong> {votingDetails.integrity}</p>
            </div>
          </section>

          {/* Section 6: Winner Announcement & Schedule Info */}
          <section className="space-y-1.5">
            <h3 className="text-xs font-medium text-neutral-900 px-1">
              Winner announcement &amp; schedule
            </h3>
            <div className="bg-white rounded-2xl p-4 space-y-2 text-neutral-900 leading-relaxed">
              <p>
                <strong className="font-semibold text-black">Winner Announcement:</strong>{' '}
                Winners are confirmed once voting closes and verified valid votes pass anti-manipulation checks.
              </p>
              <div className="flex justify-between gap-4 py-1.5 border-t border-neutral-100">
                <span className="text-neutral-900 font-medium">Start Date</span>
                <span className="text-black font-semibold text-right">{startDateStr || 'To be announced'}</span>
              </div>
              <div className="flex justify-between gap-4 py-1.5 border-t border-neutral-100">
                <span className="text-neutral-900 font-medium">Closing Date</span>
                <span className="text-black font-semibold text-right">{endDateStr || 'To be announced'}</span>
              </div>
              <div className="flex justify-between gap-4 py-1.5 border-t border-neutral-100">
                <span className="text-neutral-900 font-medium">Eligibility</span>
                <span className="text-black font-medium text-right max-w-[65%]">
                  {competition.eligibility || 'Open to registered Creator X creators aged 18+.'}
                </span>
              </div>
            </div>
          </section>
        </div>

        {/* Footer Actions */}
        <div className="px-4 sm:px-5 py-3 border-t border-neutral-100 flex items-center justify-between gap-3 bg-white shrink-0">
          <button
            onClick={onClose}
            className="min-h-[40px] px-4 py-2 text-xs font-semibold text-neutral-900 hover:text-black rounded-xl transition-colors cursor-pointer"
          >
            Close
          </button>

          {competition.status === 'live' && (
            <button
              onClick={() => {
                onClose();
                onEnterCompetition?.(competition.id);
              }}
              className="min-h-[40px] px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
            >
              <span>Enter Competition</span>
              <ArrowRight className="w-3.5 h-3.5 stroke-[1.75]" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
