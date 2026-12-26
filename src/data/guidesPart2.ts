import { GuideArticleInput } from './guideHelpers';

export const GUIDES_PART_2: GuideArticleInput[] = [
  {
    id: 'guide-creator-identity',
    slug: 'building-a-creator-identity',
    title: 'Building a Clear, Authentic Creator Identity',
    subtitle: 'How to define your point of view, choose a memorable handle, and stay recognizable without copying louder trends.',
    description: 'A practical framework for defining your niche, tone, visual consistency, bio clarity, and sustainable creative voice.',
    category: 'Strategy & Growth',
    publishedDate: 'December 26, 2026',
    updatedDate: 'December 26, 2026',
    author: {
      name: 'Creator X Editorial',
      role: 'Creator Education'
    },
    summary: 'Audiences follow creators they immediately recognize and trust. Strong identity does not require a costly brand designer or invented persona—it comes from clarifying who you serve, what perspective you bring, and how your work feels consistent from one video to the next.',
    sections: [
      {
        heading: '1. Start With the Intersection of Interest and Proof',
        paragraphs: [
          'New creators often stall by trying to chase every trending category at once. Posting a cooking tip on Monday, a random meme on Wednesday, and a football reaction on Friday confuses viewers who visit your profile expecting consistency.',
          'A more durable starting point sits where three honest things overlap: topics you genuinely enjoy discussing repeatedly, skills or everyday experiences you actually possess, and questions or entertainment needs a specific group of viewers cares about.'
        ],
        listItems: [
          'Write down five topics you could comfortably talk about for ten minutes without a script.',
          'Circle the two or three that allow you to film real demonstrations, stories, or performances each week.',
          'Test those themes across ten short uploads before locking your bio forever—clarity comes from making, not just brainstorming.'
        ]
      },
      {
        heading: '2. Crafting a Clear Profile Handle, Avatar, and Bio',
        paragraphs: [
          'Your profile page answers a stranger’s quiet question in roughly three seconds: “Why should I follow this person?” Simple, readable handles beat cluttered strings of random digits or symbols because viewers remember them easily when searching later.',
          'Pair your handle with a clean, well-lit portrait or recognizable symbol that stays legible even inside a tiny circular avatar. Keep your bio plain and specific—state what kind of videos people can expect and, if relevant, your posting focus or location.'
        ],
        table: {
          caption: 'Vague creator bio vs. clear reader-focused bio',
          headers: ['Approach', 'Example Bio', 'Why It Works or Fails'],
          rows: [
            ['Too vague', 'Living life • Dreams • Follow for more', 'Gives no reason to return or remember the niche'],
            ['Overloaded', 'Actor | Singer | Coach | Trader | Foodie | DM for promos', 'Confuses viewers about what you actually publish'],
            ['Clear & honest', '60-second township recipes & budget kitchen tips. New clips Tuesdays & Fridays.', 'Communicates topic, format, and expectation clearly']
          ]
        }
      },
      {
        heading: '3. Visual and Verbal Consistency Without Rigidity',
        paragraphs: [
          'Consistency helps returning viewers spot your videos mid-scroll before reading your name. Choose one or two recurring habits—such as filming in the same well-lit corner, opening with a direct question, or using a simple, readable subtitle style—so your catalog feels cohesive over time.',
          'You do not need identical templates forever. As your skills evolve, adjust formats gradually while keeping the underlying personality and promise to your audience steady.'
        ],
        callout: {
          title: 'Avoiding Persona Burnout',
          content: 'Playing an exaggerated character you dislike quickly becomes exhausting. Base your on-camera voice on an energetic, clear version of your real personality so recording stays sustainable for months.',
          type: 'tip'
        }
      }
    ],
    conclusion: 'A trustworthy creator identity grows out of honest focus, clear communication, and recognizable habits. Pick a realistic theme you enjoy exploring, write a straightforward profile bio, and let consistent publishing refine your voice naturally.',
    keyTakeaways: [
      'Choose a theme rooted in genuine interest, real experience, and repeatable filming access.',
      'Keep your handle simple, your avatar well-lit, and your bio focused on what viewers gain.',
      'Use light visual or opening-hook consistency so returning audiences recognize your work quickly.',
      'Refine your identity through real uploads rather than waiting for a flawless plan.'
    ],
    relatedSlugs: [
      'developing-a-content-strategy',
      'growing-an-authentic-audience',
      'consistent-publishing-routine-creators'
    ]
  },
  {
    id: 'guide-content-strategy',
    slug: 'developing-a-content-strategy',
    title: 'Developing a Practical Content Strategy',
    subtitle: 'How to organize content pillars, generate repeatable video ideas, and publish intentionally without burning out.',
    description: 'Learn how to build 3 core content pillars, turn audience questions into scripts, and balance discovery clips with deeper trust-building posts.',
    category: 'Strategy & Growth',
    publishedDate: 'December 26, 2026',
    updatedDate: 'December 26, 2026',
    author: {
      name: 'Creator X Editorial',
      role: 'Creator Education'
    },
    summary: 'Posting whenever inspiration strikes works occasionally, yet leaves most creators staring at a blank camera screen on busy weeks. A practical content strategy replaces guesswork with a lightweight structure built around clear content pillars and repeatable formats.',
    sections: [
      {
        heading: '1. Organize Your Channel Around Three Content Pillars',
        paragraphs: [
          'Content pillars are the three recurring subject areas or purposes your videos serve. Together, they keep your feed focused enough to earn loyal followers while giving you enough variety to stay creatively engaged.'
        ],
        table: {
          caption: 'Example three-pillar plan for a music creator',
          headers: ['Pillar', 'Goal', 'Example Video Ideas'],
          rows: [
            ['Discovery / Hook Clips', 'Reach first-time viewers cleanly', '20-second acoustic chorus, quick beat breakdown'],
            ['Process & Education', 'Build credibility and saves', 'How I layered harmonies on a phone, simple mic setup'],
            ['Story & Community', 'Turn viewers into loyal supporters', 'Behind-the-scenes writing session, answering lyric questions']
          ]
        }
      },
      {
        heading: '2. Build an Idea Bank From Real Everyday Signals',
        paragraphs: [
          'Strong video ideas rarely appear out of thin air right before filming. Maintain a single notes file on your phone and capture questions friends ask you, common mistakes beginners make in your field, comments left under earlier clips, or small frustrations you solved yourself this week.',
          'Whenever an idea feels too broad—such as “how to edit videos”—split it into five specific micro-topics, such as trimming dead air, balancing dialogue volume, picking legible caption placement, choosing natural cover frames, and checking lighting before export.'
        ]
      },
      {
        heading: '3. Series Formats Multiply Creative Efficiency',
        paragraphs: [
          'Creating a recurring mini-series lowers mental friction dramatically. Once viewers recognize a named format (for example, a weekly phone-filming fix or a recurring Friday acoustic session), you skip reinventing structure every shoot and give audiences a reason to check back.',
          'Review your past ten uploads monthly: note which format felt easiest to produce, which drew thoughtful comments, and which fell flat. Adjust the mix gradually instead of abandoning your entire strategy after one quiet video.'
        ],
        callout: {
          title: 'Simple Strategy Ratio',
          content: 'Many independent creators balance roughly 60% familiar core-pillar clips, 30% deeper community or tutorial pieces, and 10% experimental ideas that test new formats safely.',
          type: 'framework'
        }
      }
    ],
    conclusion: 'Good strategy feels like relief, not bureaucracy. Three clear pillars, a steady notes list of real questions, and one or two repeatable series keep your publishing calendar full and aligned with the audience you want to serve.',
    keyTakeaways: [
      'Anchor your uploads on three distinct content pillars balancing discovery, value, and connection.',
      'Capture real questions, mistakes, and everyday observations inside a dedicated idea bank.',
      'Break broad subjects into specific single-idea clips tailored to short-form viewing.',
      'Dedicate a small slice of uploads to testing new ideas without abandoning your core direction.'
    ],
    relatedSlugs: [
      'building-a-creator-identity',
      'consistent-publishing-routine-creators',
      'understanding-creator-analytics'
    ]
  },
  {
    id: 'guide-audience-growth',
    slug: 'growing-an-authentic-audience',
    title: 'Growing an Authentic Audience Without Shortcuts',
    subtitle: 'Why genuine discovery, retention, and meaningful replies outlast follow-for-follow schemes and artificial engagement.',
    description: 'Learn sustainable short-form audience growth principles including search-friendly captions, real interaction, collaborations, and avoiding fake traffic.',
    category: 'Strategy & Growth',
    publishedDate: 'December 26, 2026',
    updatedDate: 'December 26, 2026',
    author: {
      name: 'Creator X Editorial',
      role: 'Creator Education'
    },
    summary: 'Shortcuts such as follow-for-follow rings, engagement pods, or purchased views inflate surface numbers while actively damaging long-term reach and monetization eligibility. Real audience growth is slower at the start, yet builds viewers who genuinely watch, share, and support your work.',
    sections: [
      {
        heading: '1. Earn the First View, Then Earn the Return Visit',
        paragraphs: [
          'Growth happens in two linked stages: discovery (a stranger pauses on your video) and retention (they choose to watch through and later recognize your next upload). Clicking away within two seconds signals weak alignment between your opening frame and caption promise.',
          'Write honest captions that accurately summarize the clip using everyday terms real people search for—avoid stuffing unrelated hashtags or deceptive clickbait titles that frustrate viewers immediately.'
        ]
      },
      {
        heading: '2. Why Shortcuts Backfire',
        paragraphs: [
          'Accounts filled with inactive followers from follow-for-follow schemes rarely generate real watch time or thoughtful comments. When you later publish strong work or enter competitions, hollow metrics hide true performance and can even violate platform rules or trigger invalid-traffic holds on monetization applications.'
        ],
        listItems: [
          'Never buy followers, automated likes, or bot-generated views.',
          'Avoid repeated comment spam like “follow back” under unrelated creators’ videos.',
          'Focus on making ten viewers genuinely glad they watched rather than tricking a thousand into clicking.'
        ]
      },
      {
        heading: '3. Practical Ways to Accelerate Real Discovery',
        paragraphs: [
          'Sustainable momentum comes from compounding small, authentic habits:'
        ],
        orderedItems: [
          'Collaborate with peers at a similar stage in complementary niches—duets, shared tutorials, or joint comedy setups introduce both channels to relevant viewers.',
          'Respond thoughtfully to early comments while your audience is still small enough to know people by name.',
          'Repurpose highlights cleanly across formats: a behind-the-scenes clip of your Arena entry gives viewers fresh context without re-uploading identical footage.',
          'Make your profile inviting so curious visitors exploring your past three clips immediately see consistent value.'
        ]
      }
    ],
    conclusion: 'Real audience building favors patience over tricks. Every honest viewer who finishes a video, saves a tip, or shares a clip with a friend carries far more long-term value than empty vanity counts.',
    keyTakeaways: [
      'Prioritize honest opening hooks and descriptive captions over clickbait or hashtag stuffing.',
      'Avoid fake traffic, bots, and follow-for-follow groups that erode engagement and policy standing.',
      'Use peer collaborations and thoughtful comment replies to build real word-of-mouth momentum.',
      'Keep your recent uploads cohesive so new profile visitors understand why to follow.'
    ],
    relatedSlugs: [
      'building-an-engaged-creator-community',
      'improving-video-storytelling-short-form',
      'understanding-creator-analytics'
    ]
  },
  {
    id: 'guide-video-storytelling',
    slug: 'improving-video-storytelling-short-form',
    title: 'Improving Video Storytelling in Short Form',
    subtitle: 'How simple narrative structure—hook, tension, progression, and payoff—keeps short clips memorable from start to finish.',
    description: 'Master practical short-form storytelling structures, visual showing over telling, tight pacing, and satisfying endings for Creator X videos.',
    category: 'Video Craft',
    publishedDate: 'December 26, 2026',
    updatedDate: 'December 26, 2026',
    author: {
      name: 'Creator X Editorial',
      role: 'Production Standards'
    },
    summary: 'Even a thirty-second clip works like a miniature story. When videos wander without a clear question, turn, or payoff, viewers scroll before the end. Applying lightweight narrative structure transforms everyday demonstrations, comedy bits, and performances into clips people remember and share.',
    sections: [
      {
        heading: '1. The Four-Beat Short-Form Arc',
        paragraphs: [
          'You do not need screenwriting jargon to structure a crisp video. Most memorable short clips follow four quick beats: establish what is at stake (Hook), show the challenge or process (Progression), introduce a small surprise or key insight (Turn), and resolve the promise cleanly (Payoff).'
        ],
        table: {
          caption: 'Applying the four-beat arc across Creator X categories',
          headers: ['Beat', 'Cooking Tutorial', 'Comedy Skit', 'Music Process'],
          rows: [
            ['Hook (0–3s)', 'Show the finished crispy dish first', 'Open directly on the awkward line', 'Play the raw voice note hum'],
            ['Progression', 'Quick visual steps with key cue', 'Build expectation with 1–2 beats', 'Layer chords or drum groove'],
            ['Turn', 'Highlight the one mistake to avoid', 'Deliver the unexpected reaction', 'Drop the final vocal harmony'],
            ['Payoff', 'Taste/cut reveal + quick tip recap', 'Crisp punchline, cut cleanly', 'Play the finished 10-second chorus']
          ]
        }
      },
      {
        heading: '2. Show Before You Explain',
        paragraphs: [
          'Viewers understand visual evidence faster than verbal intros. Rather than spending ten seconds announcing “Hey everyone, today I am going to talk about why my dough kept tearing,” show the torn dough immediately while explaining the fix in voiceover. Cutting introductory pleasantries respects viewer curiosity without sacrificing warmth.'
        ]
      },
      {
        heading: '3. Maintain Momentum Through Micro-Changes',
        paragraphs: [
          'A static thirty-second shot works beautifully for an emotional acoustic song or quiet monologue where performance carries tension. For educational or comedic pieces, subtle visual shifts—showing hands closer on a key step, changing camera angle once, or bringing in a clean on-screen label—keep attention refreshed naturally without jarring gimmicks.'
        ],
        callout: {
          title: 'The Clean Ending Test',
          content: 'End immediately after the payoff lands. Trailing off with fifteen seconds of awkward goodbyes lowers completion rate and dilutes the strongest moment of your video.',
          type: 'tip'
        }
      }
    ],
    conclusion: 'Good storytelling turns ordinary moments into engaging clips. Open on the heart of the moment, guide the viewer clearly toward a specific payoff, and cut right after delivering it.',
    keyTakeaways: [
      'Shape short videos with a clear Hook, Progression, Turn, and Payoff.',
      'Open on visible action or the core question instead of lengthy greetings.',
      'Use deliberate angle changes or close-ups to clarify key moments rather than random cuts.',
      'End cleanly on your strongest frame right after fulfilling your opening promise.'
    ],
    relatedSlugs: [
      'mobile-filming-vertical-composition-guide',
      'growing-an-authentic-audience',
      'audio-mixing-music-licensing-creatorx'
    ]
  },
  {
    id: 'guide-working-with-brands',
    slug: 'working-with-brands-professionally',
    title: 'Working With Brands Professionally',
    subtitle: 'How creators prepare media kits, communicate clearly, disclose sponsorships honestly, and protect audience trust.',
    description: 'Practical preparation for creator-brand collaborations including outreach etiquette, scope clarity, usage rights, and transparent disclosures.',
    category: 'Monetization',
    publishedDate: 'December 26, 2026',
    updatedDate: 'December 26, 2026',
    author: {
      name: 'Creator X Editorial',
      role: 'Creator Education'
    },
    summary: 'Brand partnerships reward reliability just as much as creativity. A smaller creator who communicates promptly, delivers on brief, and discloses sponsorships honestly often wins repeat work more easily than a larger channel with unclear terms or rushed uploads.',
    sections: [
      {
        heading: '1. Preparing a Simple, Honest Media Kit',
        paragraphs: [
          'A media kit is simply a clean one- or two-page summary showing what you create and who watches. Stick strictly to real, verifiable figures—never inflate view counts, crop out dates, or invent past sponsorships. Include a short bio, your core content categories, links to three representative clips, approximate audience geography, and a direct business email.'
        ]
      },
      {
        heading: '2. Clarifying Scope Before You Start Filming',
        paragraphs: [
          'Most collaboration disagreements happen because expectations were discussed vaguely in casual messages. Before recording a sponsored segment, confirm the written basics in an email or simple agreement.'
        ],
        listItems: [
          'Exact deliverables: number of videos, rough duration, aspect ratio, and platforms covered.',
          'Timeline: draft submission date, maximum revision rounds, and target publish window.',
          'Compensation and payment timing: exact amount (or gifted product value), currency, invoicing details, and payment deadline.',
          'Usage rights: whether the brand may repost your clip on their own social page or run it as paid advertising, and for how long.',
          'Creative control: key facts to mention accurately alongside your freedom to keep your normal voice.'
        ],
        callout: {
          title: 'Transparency Rule: Disclose Paid Relationships',
          content: 'Always clearly label paid sponsorships, affiliate links, or gifted products in the caption or spoken introduction so viewers can tell genuine recommendations from commercial agreements. Dishonest hidden ads erode trust quickly and may breach advertising standards.',
          type: 'warning'
        }
      },
      {
        heading: '3. Protecting Audience Fit Over Short-Term Checks',
        paragraphs: [
          'Turning down a product you would never use—or that feels unsafe or misleading to your viewers—protects your single most valuable asset: credibility. Over time, audiences notice when creators endorse only items that fit their world honestly.'
        ]
      }
    ],
    conclusion: 'Treat brand work like any professional craft: present accurate information, confirm scope and usage rights in writing, disclose sponsorships openly, and prioritize partnerships your audience genuinely respects.',
    disclaimer: 'This article provides general educational guidance on professional collaboration workflows. It is not legal or tax advice; review formal sponsorship contracts with a qualified advisor when significant sums or exclusivity clauses are involved.',
    keyTakeaways: [
      'Maintain a short, honest media kit featuring real links and verified audience metrics.',
      'Confirm deliverables, revisions, deadlines, usage rights, and payment terms in writing before filming.',
      'Disclose paid or gifted brand relationships clearly to protect viewer trust.',
      'Decline sponsorships that misalign with your audience or conflict with platform safety standards.'
    ],
    relatedSlugs: [
      'building-a-sustainable-creator-business',
      'creator-monetization-partner-program-readiness',
      'protecting-original-creative-work'
    ]
  }
];
