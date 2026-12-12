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

  const isEpicFail =
    competition.slug === 'epic-fail-arena' ||
    competition.id === 'arena-epic-fail-2026';
  const isStarSearch =
    competition.slug === 'creator-x-star-search' ||
    competition.id === 'arena-star-search-2026';
  const isDanceClash =
    competition.slug === 'dance-clash-championship' ||
    competition.id === 'arena-dance-clash-2026';

  // 1. Description
  const descriptionText = isEpicFail
    ? "Everyone has a moment when things don't go according to plan. Upload your funniest genuine fail, entertain the community, and compete for exciting cash prizes."
    : competition.description;

  // 2. How to Enter
  const participationSteps: string[] = isEpicFail ? [
    "Select Enter Arena.",
    "Upload your Epic Fail video.",
    "Read and accept the competition rules.",
    "Submit your entry and allow the community to vote."
  ] : isStarSearch ? [
    "Record a live vocal, rap, or instrumental musical performance.",
    "Go to Create in Creator X, upload your performance video, and select 'Creator X Star Search'.",
    "Add your song title, musical genre, and include #StarSearch in your caption.",
    "Publish your entry to join the music leaderboard and have your sound featured."
  ] : isDanceClash ? [
    "Choreograph or freestyle a 30-60 second routine to any trending Creator X sound.",
    "Go to Create in Creator X, upload your full-body dance video, and select 'Creator X Dance Clash'.",
    "Tag your dance style (e.g., #AfroHouse, #Amapiano, #HipHop, #Popping) and include #DanceClash.",
    "Publish your submission before registration closes to qualify for the bracket rounds."
  ] : (competition.entryInstructions && competition.entryInstructions.length > 0) ? competition.entryInstructions : [
    "Upload your original video using the Creator X Create tool.",
    `Select '${competition.title}' from the competition options.`,
    "Add your title and submit to participate."
  ];

  // 3. Competition Rules
  const rulesList: string[] = isEpicFail ? [
    "Participants must submit original and entertaining fail videos.",
    "All submissions must be safe, respectful and appropriate.",
    "Each registered user is allowed one vote per competition entry.",
    "Fake votes, manipulated engagement and duplicate accounts are prohibited."
  ] : isStarSearch ? [
    "Live performance required: Lip-syncing to commercial studio tracks is prohibited; authentic live vocals or instrumentation must be heard.",
    "Original compositions or cleared covers: If submitting a cover, credit the original songwriter.",
    "Soloists or duos only: Maximum two performers per submission.",
    "Performers must be active Creator X account holders.",
    "Zero audio theft: Using another creator's uncredited audio will lead to entry removal."
  ] : isDanceClash ? [
    "Full-body framing required throughout so the entire choreography and footwork are visible.",
    "Solo dancers or crews of up to 4 members are permitted.",
    "Original performances only: Television broadcast clips or re-uploaded music videos are not accepted.",
    "Safe dance environments: No hazardous acrobatics on elevated or unprotected surfaces.",
    "Respect copyright: Use official Creator X sounds or royalty-free audio stems."
  ] : (competition.rules && competition.rules.length > 0) ? competition.rules : [
    "Original content only.",
    "Must follow Creator X community guidelines.",
    "One entry per participant."
  ];

  // 4. Voting Process
  const votingDetails = isEpicFail ? {
    mechanism: "Registered Creator X users review Epic Fail Arena submissions and cast verified votes directly in the Arena.",
    scoring: "Live leaderboard standings update as verified community votes are recorded.",
    integrity: "Creators cannot vote for their own entries. Fake votes, manipulated engagement, and duplicate accounts are prohibited and filtered."
  } : isStarSearch ? {
    mechanism: "50% Community Audience Votes + 50% Creator X Music Industry Jury",
    scoring: "Audience votes rank the top 10 finalists. The expert jury evaluates vocal range, pitch accuracy, musical technique, and emotional delivery.",
    integrity: "Only verified Creator X members with authenticated accounts may submit votes."
  } : isDanceClash ? {
    mechanism: "Community Audience Voting in Qualifying Round + 1-on-1 Fan Duels",
    scoring: "Top 16 highest voted routines advance to a single-elimination tournament bracket decided by 48-hour fan head-to-head polls.",
    integrity: "One vote per member per bracket matchup."
  } : {
    mechanism: "Audience Community Votes",
    scoring: "Ranked by verified votes on the official leaderboard.",
    integrity: "Verified Creator X member voting only."
  };

  // 5. Prizes (for non-Epic-Fail competitions)
  const prizeItems = (competition.prizeDetails && competition.prizeDetails.length > 0) ? competition.prizeDetails : [
    { place: "1st Place", reward: competition.prizePool || "Creator Feature & Recognition", description: "Top placement and feature on Creator X." }
  ];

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
          {isEpicFail ? (
            <section className="space-y-1.5">
              <h3 className="text-xs font-medium text-neutral-900 px-1">
                Prize structure
              </h3>

              <div className="bg-white rounded-2xl p-4 space-y-3">
                {/* Monthly Grand Competition */}
                <div className="space-y-0.5">
                  <p className="text-[11px] font-medium text-blue-600">
                    Monthly Grand Competition
                  </p>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-semibold text-black">First Prize</span>
                    <span className="text-lg sm:text-xl font-semibold text-black tabular-nums tracking-tight">R 5,000</span>
                  </div>
                </div>

                {/* Weekly Competition */}
                <div className="pt-2 border-t border-neutral-100 space-y-1.5">
                  <p className="text-[11px] font-medium text-neutral-900">
                    Weekly Competition
                  </p>
                  <div className="flex items-center justify-between py-1">
                    <span className="font-medium text-black">First Prize</span>
                    <span className="font-semibold text-black tabular-nums">R 500</span>
                  </div>
                  <div className="flex items-center justify-between py-1 border-t border-neutral-100">
                    <span className="font-medium text-black">Second Prize</span>
                    <span className="font-semibold text-black tabular-nums">R 200</span>
                  </div>
                </div>
              </div>
            </section>
          ) : (
            <section className="space-y-1.5">
              <h3 className="text-xs font-medium text-neutral-900 px-1">
                Prizes &amp; rewards
              </h3>
              <div className="bg-white rounded-2xl px-4 divide-y divide-neutral-100">
                {prizeItems.map((tier, idx) => (
                  <div key={idx} className="py-3 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-black">{tier.place}</span>
                      <span className="font-semibold text-blue-600 text-right">{tier.reward}</span>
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
                {isEpicFail
                  ? 'Results are confirmed once each round closes and verified community votes are audited.'
                  : 'Winners are announced following verification of final competition standings.'}
              </p>
              <div className="flex justify-between gap-4 py-1.5 border-t border-neutral-100">
                <span className="text-neutral-900 font-medium">Start Date</span>
                <span className="text-black font-semibold text-right">{startDateStr || 'Open Rolling Round'}</span>
              </div>
              <div className="flex justify-between gap-4 py-1.5 border-t border-neutral-100">
                <span className="text-neutral-900 font-medium">Closing Date</span>
                <span className="text-black font-semibold text-right">{endDateStr || 'Monthly Cycle Close'}</span>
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
              <span>{isEpicFail ? 'Enter Arena' : 'Enter Competition'}</span>
              <ArrowRight className="w-3.5 h-3.5 stroke-[1.75]" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
