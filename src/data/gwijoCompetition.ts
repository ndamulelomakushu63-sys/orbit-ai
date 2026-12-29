import { ArenaCompetition } from '../types';

/**
 * GWIJO SONG COMPETITION — Official configuration awaiting owner-approved dates.
 *
 * IMPORTANT:
 * - Do NOT invent start/end dates or extra prizes (no 2nd/3rd prizes).
 * - Start/end dates remain intentionally blank until supplied and approved by the owner.
 * - Live activation, entries, and votes must be backed by the production database.
 */
export const GWIJO_COMPETITION_ID = 'gwijo-song-competition';

export const GWIJO_COMPETITION_NAME = 'GWIJO SONG COMPETITION';

export const GWIJO_COMPETITION_DESCRIPTION =
  'Sing your favourite Gwijo song, record yourself and upload your video to the Arena. People vote for their favourite performance. The contestant with the highest number of valid votes wins!';

export const GWIJO_COMPETITION_PRIZE_AMOUNT_ZAR = 300;

export const GWIJO_COMPETITION_PRIZE_LABEL = 'R300 (1st Place Winner Only)';

export const GWIJO_COMPETITION_RULES: string[] = [
  'Sing your favourite Gwijo song, record yourself, and upload your video entry to the Arena.',
  'Prize: R300 cash for the single 1st-place winner with the highest number of valid votes. There are no automatic 2nd or 3rd prizes.',
  'Voting: One verified vote per registered Creator X account for this competition.',
  'No self-voting: Contestants cannot vote for their own entry.',
  'Anti-manipulation: Duplicate, automated, bot, or suspicious votes may be disqualified during winner verification.',
  'Dates will be published here once approved by Creator X.',
];

export const GWIJO_COMPETITION_CONFIG: ArenaCompetition = {
  id: GWIJO_COMPETITION_ID,
  slug: GWIJO_COMPETITION_ID,
  title: GWIJO_COMPETITION_NAME,
  subtitle: 'Single R300 First Prize — One Winner Only',
  category: 'general',
  // Awaiting owner-supplied start/end dates before going live.
  status: 'upcoming',
  description: GWIJO_COMPETITION_DESCRIPTION,
  coverImage: '/og-creatorx.svg',
  // Intentionally blank — do NOT invent start or end dates before owner approval.
  startDate: '',
  endDate: '',
  eligibility: 'Open to registered Creator X creators submitting original live Gwijo singing performances.',
  rules: GWIJO_COMPETITION_RULES,
  judgingCriteria: ['Highest number of verified valid community votes'],
  prizePool: GWIJO_COMPETITION_PRIZE_LABEL,
  prizeDetails: [
    {
      place: '1st Place Winner',
      reward: 'R300',
      description:
        'Single winner only — awarded to the contestant with the highest number of verified valid votes. No automatic 2nd or 3rd prize.',
    },
  ],
  entryInstructions: [
    'Open the Arena and select GWIJO SONG COMPETITION once dates are confirmed and live.',
    'Record or upload your video singing your favourite Gwijo song.',
    'Read and accept the competition rules and submit your entry.',
    'Share your performance so registered viewers can cast their verified vote.',
  ],
  entriesCount: 0,
  totalVotes: 0,
  isSample: false,
};

export function hasApprovedCompetitionDates(
  competition: Pick<ArenaCompetition, 'startDate' | 'endDate'>
): boolean {
  return Boolean(competition.startDate?.trim() && competition.endDate?.trim());
}

/** Format a competition schedule string honestly without inventing placeholder dates. */
export function formatCompetitionSchedule(
  competition: Pick<ArenaCompetition, 'startDate' | 'endDate'>
): string {
  const start = competition.startDate?.trim();
  const end = competition.endDate?.trim();
  if (!start && !end) return 'Dates to be announced';
  if (start && !end) return `Starts ${start} · End date TBC`;
  if (!start && end) return `Ends ${end}`;
  return `${start} – ${end}`;
}

export const REMOVED_MOCK_COMPETITION_IDS = new Set([
  'arena-epic-fail-2026',
  'epic-fail-arena',
  'arena-star-search-2026',
  'creator-x-star-search',
  'arena-dance-clash-2026',
  'dance-clash-championship',
]);

export function isRemovedMockCompetitionId(id?: string | null): boolean {
  if (!id) return false;
  return REMOVED_MOCK_COMPETITION_IDS.has(id.trim().toLowerCase());
}
