export interface GuideArticle {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  category: string;
  publishedDate: string;
  updatedDate: string;
  author: {
    name: string;
    role: string;
  };
  readTime: string;
  summary: string;
  sections: {
    heading: string;
    subheading?: string;
    paragraphs: string[];
    callout?: {
      title: string;
      content: string;
      type: 'tip' | 'warning' | 'framework';
    };
    listItems?: string[];
  }[];
  keyTakeaways: string[];
}

export const CREATOR_GUIDES: GuideArticle[] = [
  {
    id: 'guide-vertical-filming',
    slug: 'mobile-filming-vertical-composition-guide',
    title: 'Framing, Lighting & Pacing 9:16 Short Videos on Any Phone',
    subtitle: 'Practical production techniques to keep viewers watching past the three-second hook without expensive studio gear.',
    description: 'Learn reliable framing rules, window-light positioning, and vertical aspect-ratio composition for Creator X short-form videos.',
    category: 'Video Craft',
    publishedDate: 'December 1, 2026',
    updatedDate: 'December 11, 2026',
    author: {
      name: 'Ndamulelo Makushu',
      role: 'Founder, Creator X'
    },
    readTime: '6 min read',
    summary: 'Audience retention in vertical feeds is decided in the first three seconds. This guide walks through camera height, natural window lighting, clean visual backgrounds, and intentional pacing that translate cleanly to mobile viewers.',
    sections: [
      {
        heading: '1. Respect Safe Zones in 9:16 Vertical Framing',
        paragraphs: [
          'Every short-form player reserves screen space along the bottom edge for captions and creator attribution, and along the right margin for reaction buttons. If key action or on-screen text sits too low or too far right, viewers lose context on smaller mobile screens.',
          'Aim to place faces, musical instruments, or comedy props inside the upper-middle two-thirds of the frame. Keep a clean two-finger margin above the head so headroom feels natural rather than cramped.'
        ],
        callout: {
          title: 'Quick Composition Check',
          content: 'Before pressing record or uploading, picture the bottom 20% of the screen covered by your caption and sound title. Keep subtitles and focal points clearly above that boundary.',
          type: 'tip'
        }
      },
      {
        heading: '2. Consistent Light Beats Expensive Cameras',
        paragraphs: [
          'Modern smartphone sensors drop shutter speed in dim rooms, creating motion blur and grain. Facing a shaded daytime window or stepping outside into open shade immediately sharpens edges and preserves natural skin tones.',
          'Avoid standing directly beneath harsh overhead fluorescent bulbs or keeping a bright window behind you. When backlit, auto-exposure darkens your face while blowing out the background.'
        ],
        listItems: [
          'Position natural light roughly 45 degrees in front of the subject for depth.',
          'Lock exposure on your phone camera before recording so brightness never flickers mid-take.',
          'Wipe the rear and front camera lenses with a clean cloth before every shoot.'
        ]
      },
      {
        heading: '3. Open With Motion or Visual Contrast',
        paragraphs: [
          'Skip long greetings or silent pauses at the start of a clip. Trim dead air cleanly in Creator X Studio before publishing so the opening frame delivers energy, curiosity, or clear musical tempo immediately.'
        ]
      }
    ],
    keyTakeaways: [
      'Keep focal subjects inside the upper-middle safe zone above captions and controls.',
      'Face soft window light or open shade instead of shooting with bright windows behind you.',
      'Trim silent lead-ins in Creator X Studio so viewers see immediate value in the first two seconds.'
    ]
  },
  {
    id: 'guide-audio-mixing',
    slug: 'audio-mixing-music-licensing-creatorx',
    title: 'Audio Mixing, Spoken Clarity & Music Rights on Creator X',
    subtitle: 'How to balance original microphone audio with approved Creator X backing tracks and avoid takedowns.',
    description: 'Understand Creator X sound mixing sliders, moderation rules for music submissions, and copyright responsibility.',
    category: 'Audio & Music',
    publishedDate: 'December 3, 2026',
    updatedDate: 'December 11, 2026',
    author: {
      name: 'Creator X Editorial Team',
      role: 'Audio & Rights Standards'
    },
    readTime: '5 min read',
    summary: 'Viewers forgive slight camera shake far more readily than harsh distortion or unintelligible dialogue. Here is how to balance voice and music levels cleanly while respecting copyright laws.',
    sections: [
      {
        heading: '1. Balancing Voice Against Backing Music',
        paragraphs: [
          'When combining spoken commentary or comedy skits with a backing beat inside Creator X Studio, keep your original voice track dominant (typically 85%–100%) and dial background music down between 25% and 45%.',
          'For dance routines or music showcases where the instrumental leads the clip, invert the balance—set the backing sound cleanly near 80%–100% and mute ambient room noise.'
        ]
      },
      {
        heading: '2. Uploading Tracks to the Creator X Sound Library',
        paragraphs: [
          'Every track submitted by a creator to the Creator X Sound Library requires explicit rights ownership confirmation and goes through moderation approval before appearing publicly. This keeps our catalog clean for creators and compliant with the South African Copyright Act.',
          'If you record an original instrumental, acapella hook, or comedy sound effect, list accurate title and artist credits so anyone using your sound in future clips attributes your profile.'
        ],
        callout: {
          title: 'Rights & Clearance Rule',
          content: 'Never upload commercial radio singles, movie soundtracks, or unlicensed beats under false titles. Confirmed copyright violations lead to track removal and account strikes.',
          type: 'warning'
        }
      }
    ],
    keyTakeaways: [
      'Keep backing music subtle (25%–45%) whenever spoken commentary carries the video.',
      'Submit only original or properly cleared audio tracks to the Sound Library.',
      'Verify sound trim start points in Studio preview before exporting your post.'
    ]
  },
  {
    id: 'guide-arena-fairness',
    slug: 'arena-tournaments-fair-voting-guide',
    title: 'Arena Tournaments: Entry Standards & Fair Voting Rules',
    subtitle: 'Everything creators and voters need to know about Epic Fail Arena, Star Search, and verified leaderboard rankings.',
    description: 'Discover how Creator X Arena rounds work, single-vote integrity enforcement, and how winners are ranked.',
    category: 'Arena Tournaments',
    publishedDate: 'December 5, 2026',
    updatedDate: 'December 11, 2026',
    author: {
      name: 'Creator X Arena Operations',
      role: 'Competition Integrity'
    },
    readTime: '5 min read',
    summary: 'Creator X Arena connects original short-form performers with community-driven tournaments. Fair standings depend on clear submission criteria, physical safety, and strict one-vote-per-round enforcement.',
    sections: [
      {
        heading: '1. Submitting an Eligible Entry',
        paragraphs: [
          'You can enter an Arena competition directly while creating a new clip or by selecting an eligible public video from your library. Pick the competition that fits your work—such as lighthearted comedy timing in Epic Fail Arena or live vocal and performance clips in Creator X Star Search.',
          'Before your video appears in voting brackets, ensure it is genuinely filmed or performed by you and avoids dangerous stunts or copyrighted third-party re-uploads.'
        ]
      },
      {
        heading: '2. One Verified Vote Per Competition Round',
        paragraphs: [
          'Creator X restricts voting to one verified vote per competition round per voter and blocks creators from voting on their own submissions. Leaderboard positions reflect authentic community vote counts stored on our backend rather than unverified client counters.'
        ],
        listItems: [
          'Do not offer incentives or coordinate bulk duplicate accounts to sway standings.',
          'Always double-check audio clarity and framing before locking in your entry.',
          'Use the in-app Report button if you spot re-uploaded clips or hazardous stunts.'
        ]
      }
    ],
    keyTakeaways: [
      'Each voter receives one verified vote per Arena competition round.',
      'Self-voting, duplicate account rings, and unsafe stunts are automatically disqualified.',
      'Choose clean titles and matching categories so Arena audiences discover your entry.'
    ]
  },
  {
    id: 'guide-monetization-readiness',
    slug: 'creator-monetization-partner-program-readiness',
    title: 'Understanding Creator X Monetization, Milestones & Payouts',
    subtitle: 'How Creator X evaluates original publishing consistency, audience thresholds, and verified EFT withdrawal requests.',
    description: 'A transparent overview of Partner Program milestones, identity verification, and payout processing.',
    category: 'Monetization',
    publishedDate: 'December 7, 2026',
    updatedDate: 'December 11, 2026',
    author: {
      name: 'Ndamulelo Makushu',
      role: 'Founder, Creator X'
    },
    readTime: '6 min read',
    summary: 'Creator X monetization rewards sustained originality, genuine audience growth, and verified community standing. This guide breaks down milestones, identity checks, and payout reviews.',
    sections: [
      {
        heading: '1. Partner Program Milestones',
        paragraphs: [
          'To qualify for creator revenue sharing under the South Africa Partner tier, creators work toward clear public milestones: 1,000+ followers, 10,000+ qualified 30-day views, at least 3 original published videos, 18+ age eligibility, and zero unresolved guideline strikes.',
          'Views count only when real viewers watch genuinely without automated loops or artificial engagement spikes.'
        ]
      },
      {
        heading: '2. Identity Verification & Withdrawals',
        paragraphs: [
          'Before EFT or PayFast payouts settle, creators configure payout details and pass identity checks so earnings go strictly to verified account holders. Minimum withdrawal thresholds start at R 100.00 (ZAR tier) or $ 10.00 (International tier).'
        ],
        callout: {
          title: 'Stay Audit-Ready',
          content: 'Keep your display name, legal verification identity, and bank account holder details consistent to prevent payout holds during routine trust review.',
          type: 'framework'
        }
      }
    ],
    keyTakeaways: [
      'Qualified monetization tracks genuine originality, followers, and 30-day authentic views.',
      'Payout requests require a verified creator account and valid settlement details.',
      'Keep your channel free of copyright strikes or vote-manipulation flags.'
    ]
  },
  {
    id: 'guide-popia-creator-safety',
    slug: 'creator-privacy-popia-safety-best-practices',
    title: 'Creator Privacy, POPIA & Account Security Essentials',
    subtitle: 'Practical steps under South African privacy standards to protect personal data, manage DMs, and safeguard your studio account.',
    description: 'How creators can use Creator X privacy controls, reporting tools, and strong credentials safely.',
    category: 'Safety & Privacy',
    publishedDate: 'December 9, 2026',
    updatedDate: 'December 11, 2026',
    author: {
      name: 'Creator X Trust & Safety',
      role: 'Compliance & Security'
    },
    readTime: '5 min read',
    summary: 'Building a public creator presence does not require exposing private personal information. Learn how Creator X privacy controls and POPIA principles protect creators and viewers.',
    sections: [
      {
        heading: '1. Lock Down Filming Locations & Personal Metadata',
        paragraphs: [
          'Before uploading clips recorded near your home, workplace, or school, check background frames for street signs, house numbers, number plates, or printed mail. When in doubt, save the video to Private or Drafts first to review it cleanly.',
          'In Settings & Privacy, creators can adjust who can send Direct Messages, disable contact syncing, filter comment spam, or block abusive accounts immediately.'
        ]
      },
      {
        heading: '2. Advertising Transparency & Cookie Controls',
        paragraphs: [
          'If advertising is enabled on public Creator X discovery and editorial pages, visitors can inspect our Cookie Policy and toggle personalized advertising preferences at any time. No third-party advertising cookies are currently active, and private messaging screens never display advertisements.'
        ]
      }
    ],
    keyTakeaways: [
      'Inspect filming backgrounds for personal addresses, IDs, or license plates before posting publicly.',
      'Configure DM permissions, comment filters, and private drafts directly in Settings & Privacy.',
      'Manage advertising cookie preferences anytime from the Creator X Cookie Policy.'
    ]
  }
];
