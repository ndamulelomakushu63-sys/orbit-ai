import { CreatorVideo, ArenaCompetition, CompetitionEntry, VideoComment, CreatorProfileData, CreatorSound } from '../types';

export const INITIAL_ARENA_COMPETITIONS: ArenaCompetition[] = [
  {
    id: "arena-epic-fail-2026",
    slug: "epic-fail-arena",
    title: "Epic Fail Arena",
    subtitle: "Weekly cash prizes & R 5,000 Monthly Grand Prize",
    category: "epic-fail",
    status: "live",
    description: "Everyone has a moment when things don't go according to plan. Upload your funniest genuine fail, entertain the community, and compete for exciting cash prizes.",
    coverImage: "/og-creatorx.svg",
    startDate: "2026-12-01T00:00:00Z",
    endDate: "2026-12-31T23:59:59Z",
    eligibility: "Open to registered Creator X creators aged 18+ submitting original, safe fail clips.",
    rules: [
      "Participants must submit original and entertaining fail videos.",
      "All submissions must be safe, respectful and appropriate.",
      "Each viewer is allowed one verified vote per competition.",
      "Fake votes, manipulated engagement and duplicate accounts are prohibited."
    ],
    judgingCriteria: [
      "Verified community votes"
    ],
    prizePool: "Weekly: R 500 (1st) & R 200 (2nd) | Monthly Grand Prize: R 5,000",
    prizeDetails: [
      {
        place: "Monthly Grand Competition — First Prize",
        reward: "R 5,000",
        description: "Grand monthly competition winner."
      },
      {
        place: "Weekly Competition — First Prize",
        reward: "R 500",
        description: "Weekly first-place cash prize."
      },
      {
        place: "Weekly Competition — Second Prize",
        reward: "R 200",
        description: "Weekly second-place cash prize."
      }
    ],
    entryInstructions: [
      "Select Enter Arena.",
      "Upload your Epic Fail video.",
      "Read and accept the competition rules.",
      "Submit your entry and allow the community to vote."
    ],
    entriesCount: 0,
    totalVotes: 0,
    isSample: false
  },
  {
    id: "arena-star-search-2026",
    slug: "creator-x-star-search",
    title: "Creator X Star Search",
    subtitle: "The ultimate talent competition for singers, vocalists & musicians",
    category: "star-search",
    status: "live",
    description: "Step into the spotlight! Creator X Star Search is dedicated to finding the next breakthrough musical talent. Whether you belt out soulful acoustics, rap original bars, sing live acapella, or play multi-instrumental tracks, showcase your sound to an international community.",
    coverImage: "/og-creatorx.svg",
    startDate: "2026-12-01T00:00:00Z",
    endDate: "2026-12-31T23:59:59Z",
    eligibility: "Open to solo vocalists, duos, and musical performers. Live or studio audio recorded by the performer. Original songs or licensed covers accepted.",
    rules: [
      "Live vocal or instrumental performance required: no lip-syncing without original audio stems.",
      "Performances can be acoustic, studio-recorded, or raw phone camera audio.",
      "Video length between 30 and 90 seconds.",
      "Must include #StarSearch in your caption.",
      "Judged on musicality, stage presence, and audience engagement."
    ],
    judgingCriteria: [
      "Vocal / Musical Ability & Technique (40%)",
      "Presence & Creative Expression (30%)",
      "Audience Community Votes (30%)"
    ],
    prizePool: "Studio Recording Session + Creator X Showcase",
    prizeDetails: [
      {
        place: "1st Place Winner",
        reward: "Studio Master Session + Headline Showcase",
        description: "Professional studio session sponsorship and lead feature on Creator X Music Hub."
      },
      {
        place: "Runner Up",
        reward: "Pro Audio Equipment Grant + Spotlight",
        description: "Professional microphone setup and front-page Discover placement."
      },
      {
        place: "Community Choice",
        reward: "Creator X Rising Star Award",
        description: "Special recognition badge awarded to the entry with highest verified audience votes."
      }
    ],
    entryInstructions: [
      "1. Tap 'Create' and record your vocal or instrumental performance.",
      "2. Select 'Creator X Star Search' in the competition field.",
      "3. Add your song title, genre, and #StarSearch in your caption.",
      "4. Publish to enter the official leaderboard."
    ],
    entriesCount: 0,
    totalVotes: 0,
    isSample: false
  },
  {
    id: "arena-dance-clash-2026",
    slug: "dance-clash-championship",
    title: "Creator X Dance Clash",
    subtitle: "Choreography, street dance & freestyle battles",
    category: "general",
    status: "upcoming",
    description: "Get ready for the biggest dance battle on Creator X. From afro-house and hip-hop to contemporary and shuffle, dancers from around the globe will battle it out in a bracket showdown.",
    coverImage: "/og-creatorx.svg",
    startDate: "2027-01-05T00:00:00Z",
    endDate: "2027-01-31T23:59:59Z",
    eligibility: "Open to dancers of all styles and backgrounds. Solo and crew routines welcome.",
    rules: [
      "Full body framing recommended for fair choreography evaluation.",
      "Video duration: 30 to 60 seconds.",
      "Include #DanceClash in caption once entries open."
    ],
    judgingCriteria: [
      "Choreography & Musicality (40%)",
      "Execution & Energy (35%)",
      "Community Voting (25%)"
    ],
    prizePool: "Dance Residency Grant & Creator Showcase",
    prizeDetails: [
      {
        place: "Champion",
        reward: "Dance Residency Grant + Feature Tour",
        description: "Top billing across all social channels and platform homepage."
      }
    ],
    entryInstructions: [
      "Registration opens January 5, 2027. Prepare your routine and follow @CreatorX for the sound drop!"
    ],
    entriesCount: 0,
    totalVotes: 0,
    isSample: false
  }
];

export const INITIAL_CREATOR_VIDEOS: CreatorVideo[] = [];

export const INITIAL_CREATOR_SOUNDS: CreatorSound[] = [];

export const INITIAL_COMPETITION_ENTRIES: CompetitionEntry[] = [];

export const INITIAL_VIDEO_COMMENTS: Record<string, VideoComment[]> = {};

export const INITIAL_POPULAR_CREATORS: CreatorProfileData[] = [];
