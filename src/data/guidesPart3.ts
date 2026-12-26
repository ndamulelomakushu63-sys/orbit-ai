import { GuideArticleInput } from './guideHelpers';

export const GUIDES_PART_3: GuideArticleInput[] = [
  {
    id: 'guide-creator-business',
    slug: 'building-a-sustainable-creator-business',
    title: 'Building a Sustainable Creator Business',
    subtitle: 'Practical habits for managing income streams, budgeting production costs, setting realistic goals, and thinking long-term.',
    description: 'Educational guidance on separating personal and creator finances, diversifying income, budgeting realistically, and tracking tax basics.',
    category: 'Monetization',
    publishedDate: 'December 26, 2026',
    updatedDate: 'December 26, 2026',
    author: {
      name: 'Creator X Editorial',
      role: 'Creator Education'
    },
    summary: 'Creative talent opens doors, while basic business discipline keeps those doors open during quiet months. Treating your channel with steady budgeting, clear recordkeeping, and diversified skills reduces financial stress and helps creative decisions stay independent.',
    sections: [
      {
        heading: '1. Treat Content as a Portfolio of Value, Not a Lottery Ticket',
        paragraphs: [
          'Viral spikes are unpredictable, which makes relying on sudden windfalls risky. Sustainable creators separate income into calm, understandable layers—building an audience through free public content while offering reliable value such as services, workshops, music licensing, or vetted collaborations once trust is established.'
        ],
        table: {
          caption: 'Illustrative creator income resilience overview',
          headers: ['Revenue Layer', 'Predictability', 'Key Prerequisite'],
          rows: [
            ['Platform programs / payouts', 'Variable; tied to policy & volume', 'Eligibility, verified account, genuine watch interest'],
            ['Brand collaborations', 'Moderate; project-based', 'Clear niche fit, trust, professional communication'],
            ['Direct services (editing, audio, coaching)', 'Higher; client-scoped', 'Visible portfolio demonstrating real skill'],
            ['Digital products / templates', 'Gradual; builds over time', 'Solving a specific recurring audience problem']
          ]
        }
      },
      {
        heading: '2. Budget Modestly and Track Every Rand',
        paragraphs: [
          'Resist upgrading cameras, lights, or subscriptions before your existing tools actually bottleneck your work. Record every direct expense—mobile data bundles, props, transport, domain fees, or software—alongside every payment received in a simple monthly sheet. Separating business money from personal spending helps prevent confusing cash flow during irregular months.'
        ]
      },
      {
        heading: '3. Tax, Invoicing, and Reserve Habits',
        paragraphs: [
          'Whenever independent earnings arrive without automatic withholding, remember that the gross amount received is not always spendable profit. Setting aside a cautious reserve for taxes and future equipment renewals protects you from surprise bills later. Keep copies of invoices, receipts, and written agreements for clear recordkeeping.'
        ],
        callout: {
          title: 'Plan for Uneven Months',
          content: 'Keep essential personal bills funded independently while your creator project matures. Creative quality improves noticeably when you are not pressured to accept low-trust deals just to cover immediate expenses.',
          type: 'note'
        }
      }
    ],
    conclusion: 'A durable creator business grows steadily through honest bookkeeping, modest overhead, and multiple skill-based opportunities rather than chasing overnight payouts.',
    disclaimer: 'This guide offers general educational information only and is not financial, legal, or tax advice. Consult a registered South African tax practitioner or accountant regarding SARS registration, provisional tax, or business structure decisions.',
    keyTakeaways: [
      'Avoid relying solely on unpredictable ad impressions—develop direct skill-based options over time.',
      'Track every production expense and income payment in a clean monthly sheet.',
      'Only upgrade equipment once your current tools genuinely hold back quality or speed.',
      'Consult a qualified tax practitioner as soon as independent creator income becomes regular.'
    ],
    relatedSlugs: [
      'creator-monetization-partner-program-readiness',
      'working-with-brands-professionally',
      'understanding-creator-analytics'
    ]
  },
  {
    id: 'guide-creator-analytics',
    slug: 'understanding-creator-analytics',
    title: 'Understanding Creator Analytics Clearly',
    subtitle: 'How to read views, retention, engagement, and repeat viewership without obsessing over noisy day-to-day swings.',
    description: 'Learn what core short-form metrics actually reveal about your hooks, pacing, topic choice, and audience loyalty—and how to act calmly on patterns.',
    category: 'Strategy & Growth',
    publishedDate: 'December 26, 2026',
    updatedDate: 'December 26, 2026',
    author: {
      name: 'Creator X Editorial',
      role: 'Creator Education'
    },
    summary: 'Metrics are helpful feedback tools when read calmly over ten or twenty videos—and distracting noise when checked every five minutes. This guide translates common creator numbers into practical editing and topic decisions.',
    sections: [
      {
        heading: '1. Focus on Patterns, Not Single-Post Spikes',
        paragraphs: [
          'A single video can underperform simply because of timing, a slightly weak cover frame, or normal audience fluctuation. Comparing groups of videos (for instance, five tutorial clips against five behind-the-scenes clips) reveals far more trustworthy signals than reacting emotionally to one upload.'
        ]
      },
      {
        heading: '2. What Each Common Metric Tells You',
        paragraphs: [
          'Instead of treating total views as the sole measure of success, match each metric to the specific creative question it helps answer:'
        ],
        table: {
          caption: 'Reading core creator metrics practically',
          headers: ['Metric', 'Creative Question It Answers', 'Actionable Adjustment'],
          rows: [
            ['Views / impressions', 'Did the topic and opening frame earn initial interest?', 'Test clearer titles, brighter opening frames, sharper hooks'],
            ['Watch duration / completion', 'Did pacing and payoff fulfill the opening promise?', 'Trim slow intros, remove filler, cut cleanly after payoff'],
            ['Likes & reactions', 'Did viewers enjoy the emotional or entertaining beat?', 'Keep the energy and tone authentic to your strongest clips'],
            ['Shares & saves', 'Was it useful or relatable enough to revisit or pass on?', 'Produce more clear tutorials, frameworks, or relatable moments'],
            ['Meaningful comments', 'Did the clip invite conversation or questions?', 'Turn recurring reader questions into your next video topic']
          ]
        }
      },
      {
        heading: '3. Running One Clean Experiment at a Time',
        paragraphs: [
          'If you change your topic, lighting, music style, caption length, and posting day all at once, you will never know which adjustment helped. Pick one variable to test across four consecutive clips—such as shortening intros by three seconds—and note whether viewers respond more strongly.'
        ],
        callout: {
          title: 'Healthy Review Cadence',
          content: 'Check analytics once a week for fifteen minutes with a notebook. Spend the rest of your week observing real life, writing clear hooks, and improving your actual craft.',
          type: 'tip'
        }
      }
    ],
    conclusion: 'Numbers serve creators best as quiet signposts rather than scorecards of personal worth. Look for calm multi-video patterns, run small focused experiments, and use real audience questions to guide what you film next.',
    keyTakeaways: [
      'Evaluate trends across groups of uploads instead of reacting to one quiet clip.',
      'Pair metrics with specific creative questions: hooks, pacing, usefulness, and conversation.',
      'Adjust one filming or editing variable at a time so lessons stay clear.',
      'Limit analytics check-ins to a calm weekly review so creating remains the priority.'
    ],
    relatedSlugs: [
      'developing-a-content-strategy',
      'growing-an-authentic-audience',
      'building-a-sustainable-creator-business'
    ]
  },
  {
    id: 'guide-protecting-work',
    slug: 'protecting-original-creative-work',
    title: 'Protecting Your Original Creative Work',
    subtitle: 'Practical steps for documenting ownership, crediting collaborators clearly, handling re-uploads, and responding to copyright notices.',
    description: 'Understand practical copyright hygiene, project backups, collaboration agreements, watermarking trade-offs, and takedown procedures on Creator X.',
    category: 'Safety & Privacy',
    publishedDate: 'December 26, 2026',
    updatedDate: 'December 26, 2026',
    author: {
      name: 'Creator X Editorial',
      role: 'Trust & Safety'
    },
    summary: 'Original short videos, music stems, and scripts take genuine effort to create. While no online system prevents copying entirely, keeping clean source files, clear collaborator agreements, and knowing how takedown requests work puts you on solid footing to protect your work.',
    sections: [
      {
        heading: '1. Keep Original Project Files and Creation Proof',
        paragraphs: [
          'Always retain unedited raw camera clips, audio project sessions, lyric drafts, and original export files separately from the final uploaded version. Those uncropped source files—and timestamps showing when drafts were recorded—provide straightforward evidence of authorship if anyone disputes who created a video or track.'
        ]
      },
      {
        heading: '2. Clarify Ownership With Collaborators Early',
        paragraphs: [
          'When filming a skit with friends, sampling a producer’s beat, or hiring a freelance editor, settle simple questions in writing before publishing: who owns the finished recording, where may each person publish it, how will credits appear, and what happens if one party wants the post removed later? A brief email confirming those points avoids awkward disputes months down the line.'
        ]
      },
      {
        heading: '3. Subtle Attribution vs. Distracting Watermarks',
        paragraphs: [
          'Adding your clean @handle subtly in a corner or woven naturally into an opening visual can preserve credit if viewers share a clip legitimately. Avoid giant flashing logos across the center of the screen—they hurt viewing comfort without reliably stopping determined copycats.'
        ]
      },
      {
        heading: '4. Submitting a Good-Faith Takedown Notice',
        paragraphs: [
          'If someone re-uploads your original video or music track to Creator X without permission, submit a written notice matching our Copyright & IP Policy. Include your contact information, clear identification of your original work, the exact infringing URL or handle on Creator X, and a good-faith statement confirming the use is unauthorized. False or retaliatory notices undermine fair moderation and are not permitted.'
        ],
        callout: {
          title: 'Where to Send Notices',
          content: 'Use the in-app Report option directly on the post (selecting Copyright / IP Infringement), submit a notice via our Contact page, or email ndamulelomakushu63@gmail.com with subject “Copyright Takedown Notice”.',
          type: 'note'
        }
      }
    ],
    conclusion: 'Protection begins before upload day. Archive raw source files, put collaborator permissions in writing, keep attribution tasteful, and use documented takedown channels calmly if unauthorized copies appear.',
    disclaimer: 'This guide provides general educational information on copyright hygiene and platform takedown steps. It is not legal advice; consult an intellectual property lawyer for formal disputes or commercial licensing.',
    keyTakeaways: [
      'Back up unedited raw clips, audio stems, and draft timestamps as authorship evidence.',
      'Confirm credit, usage rights, and removal expectations with collaborators in writing.',
      'Keep visual handle attribution subtle so viewing quality remains sharp.',
      'Provide exact URLs, proof of ownership, and good-faith statements when filing takedown notices.'
    ],
    relatedSlugs: [
      'audio-mixing-music-licensing-creatorx',
      'creator-privacy-popia-safety-best-practices',
      'arena-tournaments-fair-voting-guide'
    ]
  },
  {
    id: 'guide-publishing-routine',
    slug: 'consistent-publishing-routine-creators',
    title: 'Developing a Consistent Publishing Routine',
    subtitle: 'How batching, lightweight workflows, and realistic pacing keep creators publishing steadily around work, study, and rest.',
    description: 'Build a sustainable weekly content workflow using realistic cadences, batch filming, draft buffers, and burnout prevention habits.',
    category: 'Video Craft',
    publishedDate: 'December 26, 2026',
    updatedDate: 'December 26, 2026',
    author: {
      name: 'Creator X Editorial',
      role: 'Creator Education'
    },
    summary: 'Daily posting schedules look impressive on paper, yet quickly collapse alongside jobs, classes, or family commitments. A realistic rhythm you can maintain for six months outperforms an exhausting sprint that ends after two weeks.',
    sections: [
      {
        heading: '1. Choose a Minimum Sustainable Cadence',
        paragraphs: [
          'Start with the smallest weekly commitment you feel confident meeting even during a busy week—whether that is one thoughtful video a week or three shorter clips. You can always publish extra clips when energy is high; breaking an ambitious daily promise to yourself is what triggers guilt and abandonment.'
        ]
      },
      {
        heading: '2. Separate Thinking, Filming, and Editing',
        paragraphs: [
          'Switching constantly between brainstorming, setting up lighting, recording, trimming, and writing captions drains focus. Grouping similar tasks together—known as batching—lets you finish more cleanly in less total time.'
        ],
        table: {
          caption: 'Example lightweight weekly workflow (roughly 3–4 hours total)',
          headers: ['Block', 'Estimated Time', 'Task Focus'],
          rows: [
            ['Plan & Outline', '30–45 minutes', 'Pick 2–3 ideas from your notes list; write simple opening hooks'],
            ['Batch Film', '60–90 minutes', 'Set light once, wipe lens, record all planned clips in one session'],
            ['Edit & Check', '60–90 minutes', 'Trim dead air, balance audio, inspect framing and backgrounds'],
            ['Publish & Reply', '15 min per upload', 'Write clear caption, post calmly, reply to early comments']
          ]
        }
      },
      {
        heading: '3. Keep a Small Draft Buffer',
        paragraphs: [
          'Keeping even two finished videos saved privately in Drafts removes panic during exam weeks, power outages, or sudden travel. Use drafts as breathing room rather than pressure to hoard unpublished work indefinitely.'
        ],
        callout: {
          title: 'Progress Over Endless Tinkering',
          content: 'Once lighting is clear, dialogue is intelligible, and your hook delivers real value, publish and move forward. Watching ten finished uploads teaches far more than polishing one clip for a month.',
          type: 'tip'
        }
      }
    ],
    conclusion: 'Consistency is a system, not sheer willpower. Commit to a modest schedule, batch your filming setup, save a small draft buffer, and let steady weeks compound into meaningful skill and audience trust.',
    keyTakeaways: [
      'Pick a realistic minimum cadence that fits comfortably around real-life responsibilities.',
      'Separate outlining, filming, and editing into distinct blocks to save setup time.',
      'Keep 1–2 polished videos in Drafts to absorb busy or disruptive weeks calmly.',
      'Aim for clear, honest completion rather than endless perfectionism.'
    ],
    relatedSlugs: [
      'developing-a-content-strategy',
      'mobile-filming-vertical-composition-guide',
      'building-a-creator-identity'
    ]
  },
  {
    id: 'guide-engaged-community',
    slug: 'building-an-engaged-creator-community',
    title: 'Building an Engaged Creator Community',
    subtitle: 'How thoughtful replies, respectful norms, and shared participation turn passive viewers into a welcoming community.',
    description: 'Practical ways to foster genuine discussion, manage comment boundaries fairly, handle criticism calmly, and reward community input.',
    category: 'Strategy & Growth',
    publishedDate: 'December 26, 2026',
    updatedDate: 'December 26, 2026',
    author: {
      name: 'Creator X Editorial',
      role: 'Trust & Safety'
    },
    summary: 'Audience size measures how many people watched once; community strength measures how many feel welcomed enough to return, discuss, and support each other. Healthy creator communities are built deliberately through active listening, clear norms, and consistent respect.',
    sections: [
      {
        heading: '1. Invite Specific Responses Instead of Generic Prompts',
        paragraphs: [
          'Broad requests like “comment below” rarely spark interesting conversation. Ending a clip with a genuine, specific question—such as asking which song transition worked better or what challenge viewers face with indoor lighting—gives people an effortless reason to share real perspectives.'
        ]
      },
      {
        heading: '2. Acknowledge Thoughtful Contributions',
        paragraphs: [
          'When viewers take time to ask a sincere question, offer a helpful tip, or cheer on your Arena entry, reply with real warmth rather than copy-pasted emojis. Occasionally turning a thoughtful viewer question into a follow-up video (while respecting their privacy if they prefer anonymity) shows your audience that their voices shape what you make.'
        ]
      },
      {
        heading: '3. Set Healthy Norms and Handle Criticism Calmly',
        paragraphs: [
          'Every public creator eventually receives both constructive feedback and unhelpful negativity. Separate the two quickly: consider polite critiques that point out audio distortion or unclear phrasing, and quietly ignore, mute, or block harassment and spam instead of feeding public arguments.'
        ],
        listItems: [
          'Use comment filters and reporting tools promptly when hate speech, threats, or doxxing appear.',
          'Model the tone you want in your comment section—stay grounded even when disagreeing.',
          'Support fellow creators generously without turning every comment into self-promotion.'
        ],
        callout: {
          title: 'Protecting Yourself From Burnout',
          content: 'You do not owe instant replies to every message at midnight. Setting dedicated windows to check comments keeps community care joyful rather than overwhelming.',
          type: 'framework'
        }
      }
    ],
    conclusion: 'Communities grow from small, consistent acts of respect. Ask genuine questions, credit helpful audience ideas, moderate abusive behavior calmly, and protect your own energy so your corner of Creator X stays welcoming over time.',
    keyTakeaways: [
      'Ask concrete, genuine questions connected to your topic rather than generic engagement bait.',
      'Reply thoughtfully to early supporters and turn real questions into future videos.',
      'Separate useful constructive feedback from abusive comments—block or report harassment promptly.',
      'Set calm daily reply boundaries to keep community engagement sustainable.'
    ],
    relatedSlugs: [
      'growing-an-authentic-audience',
      'creator-privacy-popia-safety-best-practices',
      'arena-tournaments-fair-voting-guide'
    ]
  }
];
