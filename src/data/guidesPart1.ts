import { GuideArticleInput } from './guideHelpers';

export const GUIDES_PART_1: GuideArticleInput[] = [
  {
    id: 'guide-vertical-filming',
    slug: 'mobile-filming-vertical-composition-guide',
    title: 'Mobile Video Production & Vertical Composition Guide',
    subtitle: 'Practical techniques for framing, lighting, camera stability, and pacing 9:16 short-form video using an everyday smartphone.',
    description: 'A practical production guide covering vertical safe zones, natural lighting, lens care, exposure control, stability, and edit pacing on Creator X.',
    category: 'Video Craft',
    publishedDate: 'December 1, 2026',
    updatedDate: 'December 26, 2026',
    author: {
      name: 'Creator X Editorial',
      role: 'Production Standards'
    },
    summary: 'Short-form audiences decide within seconds whether a clip deserves their attention. Clean composition, predictable lighting, and purposeful pacing consistently outperform expensive camera hardware. This guide explains how to shoot clear, watchable vertical video on standard mobile devices.',
    sections: [
      {
        heading: '1. Understanding the 9:16 Frame and Interface Safe Zones',
        paragraphs: [
          'Vertical video fills the phone screen, which removes distractions and puts the subject directly in front of the viewer. However, every mobile video feed places interactive controls over the edges of the video: captions, creator handles, and sound labels sit along the bottom, while reaction buttons sit along the right margin.',
          'When key subjects, printed signs, or burned-in subtitles are placed too close to those borders, viewers miss critical information on smaller displays. Treating the center-upper region of the frame as your primary safe zone keeps your story legible across every screen size.'
        ],
        table: {
          caption: 'Practical 9:16 framing zones for mobile feeds',
          headers: ['Screen Area', 'Recommended Use', 'What to Avoid'],
          rows: [
            ['Top 12%', 'Headroom, clean ceiling or sky backdrop', 'Essential titles hidden behind browser bars'],
            ['Middle 55% (center-left)', 'Faces, hands, instruments, focal action, subtitles', 'Empty background while action sits out of frame'],
            ['Bottom 22%', 'Clothing, floor, desk surface, visual context', 'Key text covered by captions and handle links'],
            ['Right 15% edge', 'Negative space or static scenery', 'Product details or gestures behind action icons']
          ]
        }
      },
      {
        heading: '2. Lighting That Keeps Smartphone Sensors Sharp',
        paragraphs: [
          'Phone cameras rely on small sensors that struggle in dim indoor rooms. When light is low, the phone slows down its shutter and raises digital gain, producing blurry motion and speckled grain. Moving toward a soft, steady light source solves more visual problems than buying a newer device.',
          'Stand facing a shaded daytime window or step onto a porch with open shade. Position the light slightly off-center—roughly 30 to 45 degrees from your face—so features retain natural depth without harsh shadows. Keep bright windows behind you out of the shot; otherwise, automatic exposure darkens your subject to protect the bright sky.'
        ],
        listItems: [
          'Wipe both the front and rear camera lenses with a dry microfiber cloth before recording; pocket smudges create hazy halos around lights.',
          'Turn off strong overhead yellow bulbs when shooting near daylight so skin tones do not look mixed or muddy.',
          'Tap and hold on the subject in your phone camera app to lock focus and exposure before delivering a take, preventing mid-sentence brightness pumping.',
          'If filming after sunset, bounce a desk lamp off a light wall rather than shining it straight into your eyes.'
        ],
        callout: {
          title: 'Practical Example: Kitchen Table Tutorial',
          content: 'Instead of filming with your back to a sunny kitchen window, rotate the table 90 degrees so daylight illuminates the side of your face and hands evenly. Lock exposure on your workspace, and keep the background wall simple so viewers focus immediately on what you are demonstrating.',
          type: 'tip'
        }
      },
      {
        heading: '3. Rear Camera vs. Front Camera Trade-Offs',
        paragraphs: [
          'Most smartphones include a significantly sharper rear camera with better dynamic range and low-light performance than the selfie camera. When recording comedy skits, musical performances, cooking steps, or product demonstrations, mounting the phone on a small tripod or leaning it against a stable stack of books and filming with the rear camera noticeably improves clarity.',
          'The front camera remains useful when direct eye contact and quick reaction timing matter more than detail. Regardless of which lens you choose, keep the camera roughly at eye level; shooting sharply upward emphasizes ceilings, while overly high angles can make tutorials feel distant.'
        ]
      },
      {
        heading: '4. Movement, Stability, and Deliberate Pacing',
        paragraphs: [
          'Unintentional camera wobble distracts viewers quickly on handheld screens. If you do not own a tripod, brace your elbows against your torso when walking slowly, or rest the phone on a fixed shelf. Keep pans gentle and purposeful—moving from one point of interest to another only when the narrative demands it.',
          'During editing, trim hesitant lead-ins, throat clears, and long silent pauses between sentences. A tight opening frame that immediately shows the problem, action, or musical beat respects the viewer’s time and earns the right to finish the clip. At the same time, avoid frantic jump cuts on every syllable; leave brief breathing room after punchlines, chord changes, or visual reveals.'
        ],
        orderedItems: [
          'Check your opening frame: would a viewer understand what this clip is about with the sound muted?',
          'Trim dead air before the first spoken word or musical cue.',
          'Keep cuts aligned with natural speech pauses, gestures, or beats.',
          'Review aspect ratio and crop inside Creator X Studio before publishing so horizontal footage is intentionally reframed rather than awkwardly sliced.'
        ]
      },
      {
        heading: '5. Quick Pre-Shoot Checklist for Mobile Creators',
        paragraphs: [
          'Consistent production quality comes from repeatable habits rather than perfection on every shoot. Running a short thirty-second routine before pressing record reduces retakes and keeps editing fast.'
        ],
        listItems: [
          'Enable Do Not Disturb so incoming notifications do not interrupt clean takes.',
          'Confirm storage space and battery level so recordings never cut off mid-performance.',
          'Record at 1080p (30fps or 60fps depending on motion) for crisp playback without oversized upload times.',
          'Check backgrounds for personal details—mail, license plates, or private documents—before sharing publicly.'
        ]
      }
    ],
    conclusion: 'Good vertical video relies on clarity rather than cost. Placing your subject in the safe zone, facing soft consistent light, locking exposure, and trimming wasted seconds gives every Creator X upload a stronger foundation—whether you are filming comedy, music, education, or community stories on a modest phone.',
    keyTakeaways: [
      'Frame faces, props, and captions inside the center-upper safe zone clear of feed controls.',
      'Use natural window light or open shade positioned roughly 45 degrees in front of the subject.',
      'Clean camera lenses, lock exposure, and use the rear camera when visual detail matters most.',
      'Open directly on action or spoken value and trim silent lead-ins without over-cutting natural rhythm.'
    ],
    relatedSlugs: [
      'audio-mixing-music-licensing-creatorx',
      'improving-video-storytelling-short-form',
      'consistent-publishing-routine-creators'
    ]
  },
  {
    id: 'guide-audio-mixing',
    slug: 'audio-mixing-music-licensing-creatorx',
    title: 'Audio Mixing, Spoken Clarity & Music Licensing',
    subtitle: 'How to capture clean voice audio, balance backing music effectively, and respect copyright when publishing on Creator X.',
    description: 'Practical guidance on microphone placement, voice-to-music balancing, room acoustics, and music rights responsibility on Creator X.',
    category: 'Audio & Music',
    publishedDate: 'December 3, 2026',
    updatedDate: 'December 26, 2026',
    author: {
      name: 'Creator X Editorial',
      role: 'Audio & Rights Standards'
    },
    summary: 'Viewers often forgive modest smartphone video quality, yet they leave almost immediately when dialogue is muffled, clipped, or drowned out by background music. Equally important, using unlicensed commercial music puts both your clips and account standing at risk. This guide covers both technical audio clarity and responsible sound rights.',
    sections: [
      {
        heading: '1. Capturing Clean Source Audio Before Editing',
        paragraphs: [
          'No slider can fully rescue audio recorded across a noisy room with heavy echo. The single biggest upgrade in vocal clarity comes from reducing the distance between the microphone and the speaker. Speaking within an arm’s length of the phone—or using a basic wired lapel microphone—dramatically increases direct voice signal relative to fans, traffic, and room reflections.',
          'Soft furnishings act as natural sound absorbers. Recording in a bedroom with curtains, rugs, or a wardrobe nearby noticeably reduces hollow echo compared with empty tiled kitchens or bathrooms. Before filming a full script, record a ten-second test clip and listen back through headphones to catch wind rumble or electronic hum.'
        ],
        listItems: [
          'Pause ceiling fans, air conditioners, or humming appliances during spoken takes.',
          'Do not cover the phone’s microphone holes with fingers or tight grip mounts.',
          'Step out of direct wind outdoors, or shield the microphone behind your hand without rubbing it.',
          'Clap once cleanly before filming if you plan to sync separate audio recordings later.'
        ]
      },
      {
        heading: '2. Balancing Dialogue and Backing Music',
        paragraphs: [
          'When voice and music compete at the same loudness, the human ear struggles to follow words on tiny phone speakers. Think in layers: decide which sound leads the clip, and push secondary elements clearly underneath it.',
          'Always review your final mix on both headphones and a standard phone speaker at moderate volume. Tiny speakers roll off deep bass and accentuate harsh mid-range frequencies, which makes overly loud snare hits or synth leads mask spoken consonants.'
        ],
        table: {
          caption: 'Suggested starting balance levels by content format',
          headers: ['Video Format', 'Original Voice / Live Audio', 'Backing Music Level', 'Practical Focus'],
          rows: [
            ['Talking-head guide or commentary', '85%–100%', '15%–30%', 'Music sets mood softly beneath clear speech'],
            ['Comedy skit with sound effects', '85%–100%', '20%–35%', 'Brief cues highlight punchlines without covering dialogue'],
            ['Tutorial or cooking walkthrough', '80%–100%', '20%–35%', 'Preserve helpful natural cues alongside clear narration'],
            ['Dance routine or visual montage', '0%–25% (or muted)', '85%–100%', 'Backing rhythm leads cleanly without room chatter'],
            ['Live vocal / acoustic performance', '90%–100%', '0%–20% (if backing track)', 'Prioritize balanced acoustic dynamics without clipping']
          ]
        }
      },
      {
        heading: '3. Preventing Clipping and Sudden Volume Jumps',
        paragraphs: [
          'Clipping happens when loud laughter, shouting, or bass-heavy speakers overload the phone microphone and turn smooth sound waves into harsh distortion. If a scene includes loud reactions, step slightly back from the mic or lower input gain before recording. Keeping consecutive clips at consistent overall loudness also keeps viewers from frantically adjusting their phone volume halfway through your video.'
        ]
      },
      {
        heading: '4. Understanding Music Rights and Library Submissions',
        paragraphs: [
          'Publishing video publicly carries legal responsibility for every audio element inside it. Under the South African Copyright Act (Act 98 of 1978) and international copyright frameworks, commercial songs, film scores, television audio, and leased beats generally require permission or a license covering online redistribution.',
          'When submitting audio tracks (MP3, WAV, M4A, or OGG) to the Creator X Sound Library, uploaders must provide accurate title and artist attribution and confirm rights ownership prior to moderation review. Creator X uses this review step to protect creators who remix approved library tracks from accidental copyright disputes.'
        ],
        callout: {
          title: 'Safe Audio Sourcing Rule',
          content: 'If you cannot document that you created a recording yourself or hold a license permitting public online sharing, do not upload it to the Sound Library or use it as a background track. Short clips or altered pitch do not automatically grant permission to redistribute copyrighted songs.',
          type: 'warning'
        }
      },
      {
        heading: '5. Worked Example: Collaborating With an Independent Producer',
        paragraphs: [
          'Suppose a local beatmaker shares an instrumental track with you to use under a spoken-word poem on Creator X. Before recording, confirm in writing (even a clear email) whether you are permitted to publish it online, whether the track is allowed inside the shared Sound Library for other creators to use, and exactly how the producer wants to be credited. Keeping those records protects both parties if questions ever arise later.'
        ]
      }
    ],
    conclusion: 'Strong audio makes short-form storytelling feel effortless, while clean music rights protect your work long after upload day. Move closer to your microphone, balance backing tracks thoughtfully behind speech, and publish only original or properly cleared audio.',
    disclaimer: 'This article provides general educational guidance about audio production and basic copyright awareness. It is not legal advice; consult a qualified intellectual property attorney regarding specific licensing agreements.',
    keyTakeaways: [
      'Reduce microphone distance and record in soft-furnished rooms before relying on volume adjustments.',
      'Keep backing music well underneath speech (roughly 15%–35%) and test playback on a standard phone speaker.',
      'Submit only original or clearly licensed audio tracks with accurate artist attribution.',
      'Keep written records of permission whenever using music created by collaborators or producers.'
    ],
    relatedSlugs: [
      'protecting-original-creative-work',
      'mobile-filming-vertical-composition-guide',
      'creator-privacy-popia-safety-best-practices'
    ]
  },
  {
    id: 'guide-arena-fairness',
    slug: 'arena-tournaments-fair-voting-guide',
    title: 'Arena Competitions & Fair Voting Rules',
    subtitle: 'How Creator X Arena tournaments are structured, how entries are evaluated, and how voting integrity protects every competitor.',
    description: 'Learn how to prepare eligible Arena submissions, understand single-vote-per-round enforcement, and avoid disqualifying mistakes.',
    category: 'Arena Tournaments',
    publishedDate: 'December 5, 2026',
    updatedDate: 'December 26, 2026',
    author: {
      name: 'Creator X Editorial',
      role: 'Arena Operations'
    },
    summary: 'Community-voted competitions only remain meaningful when every creator competes on an honest playing field. This guide outlines how Creator X Arena rounds work, what makes a strong eligible entry, and which behaviors violate tournament integrity rules.',
    sections: [
      {
        heading: '1. Understanding Competition Formats and Status',
        paragraphs: [
          'The Creator X Arena organizes themed short-form competitions—such as Epic Fail Arena for lighthearted everyday mishaps and Creator X Star Search for original vocals, dance, and performance clips—each with published eligibility notes, rules, and submission windows.',
          'Always check whether a competition is listed as live, upcoming, or completed before recording a dedicated submission. Upcoming competitions publish guidelines in advance so creators can plan original ideas early, while live brackets accept eligible entries and verified community votes.'
        ]
      },
      {
        heading: '2. Preparing a Strong, Eligible Entry',
        paragraphs: [
          'Competition viewers scroll rapidly between dozens of entries, so technical clarity and fit matter immediately. Match your concept directly to the competition theme rather than submitting an unrelated old clip just to participate. Original filming, clear audio, honest titles, and safe physical execution separate memorable entries from skipped ones.'
        ],
        listItems: [
          'Verify that you filmed or performed the entry yourself—re-uploads from other creators or social networks are ineligible.',
          'Never stage dangerous stunts, reckless driving, harmful pranks, or acts risking injury to people or animals.',
          'Check background audio rights so your entry is not removed over unlicensed commercial music.',
          'Write a concise, descriptive caption that accurately describes the clip without misleading claims.'
        ],
        callout: {
          title: 'Example: Lighthearted Comedy vs. Unsafe Stunt',
          content: 'A funny clip of accidentally dropping a pancake mid-flip or tripping lightly over a misplaced slipper fits Epic Fail Arena safely. Jumping off a rooftop or encouraging risky dares violates Community Guidelines and is disqualified.',
          type: 'framework'
        }
      },
      {
        heading: '3. How Single-Vote-Per-Round Enforcement Works',
        paragraphs: [
          'Creator X enforces one verified vote per competition round per voter. Votes are validated on the backend rather than trusted blindly from the browser, and creators are prevented from voting on their own submissions.',
          'Why does this matter? Without server-side verification, automated scripts or repeated reloads could bury genuine talent beneath artificial counts. Protecting voting integrity ensures that rankings reflect real audience appreciation.'
        ]
      },
      {
        heading: '4. Behaviors That Lead to Disqualification',
        paragraphs: [
          'Friendly promotion is welcome—sharing your entry link with friends, family, or followers and inviting honest viewers to watch is part of growing as a creator. Crossing from organic promotion into manipulation undermines everyone in the bracket.'
        ],
        table: {
          caption: 'Acceptable promotion vs. prohibited vote manipulation',
          headers: ['Acceptable Promotion', 'Prohibited Manipulation'],
          rows: [
            ['Sharing your public Arena entry link with followers', 'Creating duplicate accounts to cast extra votes'],
            ['Explaining what makes your performance original', 'Using bots, scripts, or automated voting tools'],
            ['Inviting viewers to explore the bracket and vote fairly', 'Paying or trading votes in exchange for cash or favors'],
            ['Collaborating on behind-the-scenes clips', 'Misrepresenting or re-uploading another person’s clip']
          ]
        }
      },
      {
        heading: '5. Reporting Concerns and Requesting Review',
        paragraphs: [
          'If you spot a hazardous stunt, stolen entry, or suspicious impersonation inside an Arena competition, use the in-app Report option directly on the video or review our Content Removal and Reporting Policy. Creators who believe their own entry was mistakenly removed may submit an appeal referencing their account handle and entry ID via the Contact page.'
        ]
      }
    ],
    conclusion: 'Treat every Arena submission as both a competition entry and a showcase for future viewers. Originality, physical safety, clean audio, and honest community voting keep tournaments fair for participants and enjoyable for audiences.',
    keyTakeaways: [
      'Match your submission cleanly to published competition themes, rules, and live windows.',
      'Only submit original, physically safe clips with cleared audio.',
      'Every voter receives one server-verified vote per round; self-voting is disabled.',
      'Promote your entry honestly—duplicate accounts, bots, and vote trading trigger disqualification.'
    ],
    relatedSlugs: [
      'protecting-original-creative-work',
      'growing-an-authentic-audience',
      'creator-privacy-popia-safety-best-practices'
    ]
  },
  {
    id: 'guide-monetization-readiness',
    slug: 'creator-monetization-partner-program-readiness',
    title: 'Creator Monetization & Partnership Readiness',
    subtitle: 'What eligibility milestones, account standing, verification checks, and financial discipline mean before earning from digital content.',
    description: 'An honest guide to Creator X monetization readiness criteria, identity checks, payout setup expectations, and sustainable creator habits.',
    category: 'Monetization',
    publishedDate: 'December 7, 2026',
    updatedDate: 'December 26, 2026',
    author: {
      name: 'Creator X Editorial',
      role: 'Creator Operations'
    },
    summary: 'Monetization is the outcome of sustained audience trust, original work, and reliable account standing—not a shortcut unlocked overnight. This guide explains the readiness indicators visible inside Creator X accounts and what practical steps prepare a channel for future partner payouts or brand work.',
    sections: [
      {
        heading: '1. Understanding Readiness Milestones Honestly',
        paragraphs: [
          'Inside Creator X accounts, the Creator Monetization tracker helps creators monitor progress across standard readiness benchmarks, including follower count, 30-day qualified views, published original videos, age eligibility (18+), and guideline standing. Meeting a milestone indicates readiness to apply for review—it does not automatically guarantee revenue or approval.',
          'Revenue sharing, payouts, and external partner integrations depend on program availability, account verification, valid traffic checks, and compliance with platform policies. Creators should always plan their creative schedule around sustainable growth rather than relying on unconfirmed payout projections.'
        ],
        table: {
          caption: 'Key readiness pillars tracked before monetization review',
          headers: ['Readiness Area', 'What It Demonstrates', 'Common Mistake to Avoid'],
          rows: [
            ['Originality & catalog', 'Consistent original videos owned by the creator', 'Re-uploading TV clips or other creators’ work'],
            ['Audience & views', 'Genuine repeat viewers and 30-day watch interest', 'Looping your own clips or buying artificial traffic'],
            ['Policy standing', 'Zero unresolved copyright or safety strikes', 'Ignoring music clearance or Arena safety rules'],
            ['Age & identity readiness', '18+ eligibility and matching legal details', 'Using nicknames or mismatched bank account names']
          ]
        }
      },
      {
        heading: '2. Why Display Ads Are Never Used as Rewards',
        paragraphs: [
          'Advertising ecosystems strictly prohibit incentivizing viewers to click or watch ordinary display advertisements in exchange for points, cash, or competition advantages. On Creator X, Google AdSense display ads are kept completely separate from creator earnings programs, Arena votes, and any internal reward mechanics. Web-based rewarded ad sessions remain disabled unless certified separately through a compliant SDK.'
        ]
      },
      {
        heading: '3. Verification and Payout Preparation',
        paragraphs: [
          'When payouts or partner programs are enabled for verified accounts, platforms must confirm identity to prevent fraud and comply with financial regulations. Ensure your account email is verified, keep two-factor or strong password hygiene active, and maintain accurate legal name records matching any bank account used for future South African EFT settlements.',
          'Minimum withdrawal thresholds, applicable processing fees, and settlement schedules should always be checked inside the current Terms & Conditions and monetization dashboard before requesting a payout, as operational policies may evolve over time.'
        ],
        callout: {
          title: 'Record-Keeping Habit',
          content: 'Save a simple spreadsheet recording production expenses (props, travel, software), sponsor agreements, and any income received from digital work. Clean records make tax obligations far easier to manage if your channel grows.',
          type: 'framework'
        }
      },
      {
        heading: '4. Diversifying Beyond Single-Platform Payouts',
        paragraphs: [
          'Even established creators rarely depend on a single advertising share alone. Combining strong public content with direct skills—such as offering editing, music production, live hosting, teaching workshops, or appropriate brand collaborations—creates more resilient income than waiting solely on ad impressions.'
        ]
      }
    ],
    conclusion: 'Focus first on building a trustworthy, original body of work that keeps viewers coming back. Clean copyright habits, accurate account records, and realistic financial expectations put you in the strongest position when monetization opportunities become available.',
    disclaimer: 'This guide provides general educational information and is not financial, accounting, or tax advice. Consult a registered tax practitioner or financial advisor in South Africa regarding your personal tax obligations.',
    keyTakeaways: [
      'Monetization trackers indicate readiness for review, not guaranteed earnings or automatic approval.',
      'Ordinary display ads must never be incentivized or linked to user rewards.',
      'Keep legal identity details, copyright records, and channel standing clean before applying for payouts.',
      'Track expenses and income early and diversify beyond a single revenue stream.'
    ],
    relatedSlugs: [
      'building-a-sustainable-creator-business',
      'working-with-brands-professionally',
      'understanding-creator-analytics'
    ]
  },
  {
    id: 'guide-popia-creator-safety',
    slug: 'creator-privacy-popia-safety-best-practices',
    title: 'Creator Privacy, POPIA & Account Safety Essentials',
    subtitle: 'Practical steps for protecting personal information, managing boundaries, and understanding privacy principles under South African law.',
    description: 'Actionable safety practices covering filming location privacy, direct message controls, password hygiene, POPIA awareness, and ad consent.',
    category: 'Safety & Privacy',
    publishedDate: 'December 9, 2026',
    updatedDate: 'December 26, 2026',
    author: {
      name: 'Creator X Editorial',
      role: 'Trust & Safety'
    },
    summary: 'Sharing your creativity publicly should never require giving up personal safety or exposing sensitive data. This guide explains practical privacy habits for filming, account protection, audience boundaries, and understanding basic principles under South Africa’s Protection of Personal Information Act (POPIA).',
    sections: [
      {
        heading: '1. Audit Backgrounds Before You Publish',
        paragraphs: [
          'Viewers often notice small background details that creators miss while rushing to post. Street signs outside your front gate, house numbers, school uniforms, vehicle license plates, delivery labels on boxes, or reflections in mirrors can unintentionally reveal where you live, study, or work.',
          'Before changing a clip from Draft or Private to Public, pause on every angle and scan the edges of the frame. If a video includes friends, family, or bystanders—especially minors—confirm permission before uploading publicly.'
        ],
        listItems: [
          'Blur or crop printed shipping labels, ID cards, banking notifications, and phone numbers visible on desks.',
          'Avoid livestreaming or posting real-time location cues from your home or predictable daily routes.',
          'Remove metadata concerns by keeping personal documents completely out of your filming area.'
        ]
      },
      {
        heading: '2. Hardening Account Security and Boundaries',
        paragraphs: [
          'Use a unique, strong password for Creator X that is never reused on email or banking accounts. Keep access to your registered email account tightly secured because password recovery emails are delivered there. Whenever using shared computers or internet cafes, sign out cleanly before closing the browser.',
          'Inside Settings and privacy, creators can limit who may comment or send direct messages, filter unwanted keywords, turn off contact discovery if preferred, and block abusive accounts immediately. Setting clear personal boundaries early makes long-term publishing far healthier.'
        ]
      },
      {
        heading: '3. Practical POPIA Principles for Creators',
        paragraphs: [
          'South Africa’s Protection of Personal Information Act (POPIA, Act 4 of 2013) establishes standards for lawful, transparent, and secure handling of personal information. While platform-level compliance is handled by Creator X, creators who collect audience emails, run giveaways, or record people in private spaces should also understand basic privacy respect: collect only what is genuinely needed, explain clearly why you are collecting it, avoid sharing private messages publicly without consent, and delete personal details once a giveaway or project concludes.'
        ],
        callout: {
          title: 'Example: Running a Viewer Feedback Form',
          content: 'If you invite viewers to email you suggestions for future videos, do not post screenshots showing their personal email addresses or phone numbers in your next video without explicit permission.',
          type: 'note'
        }
      },
      {
        heading: '4. Advertising Consent and Transparency on Creator X',
        paragraphs: [
          'Creator X keeps Google AdSense denied by default under Consent Mode v2 and loads advertising only on eligible public content pages after valid consent. Private messaging, sign-in, creation, admin, search, utility/policy, empty feeds, and checkout routes never load ads, and regions requiring a Google-certified CMP (EEA, UK, and Switzerland) remain ad-disabled until a certified CMP is active. Visitors can review or change cookie choices anytime on the Cookie Policy page.'
        ]
      }
    ],
    conclusion: 'Good privacy habits take only a minute per upload yet prevent problems that are hard to undo once published online. Protect your filming environment, secure your email and credentials, respect other people’s personal information, and use platform safety controls proactively.',
    disclaimer: 'This guide summarizes general privacy hygiene and educational awareness of POPIA principles. It is not legal advice; consult a qualified South African privacy attorney for compliance advice specific to your business.',
    keyTakeaways: [
      'Inspect filming frames for house numbers, license plates, school badges, mail labels, or private screens.',
      'Use unique passwords, secure your recovery email, and configure DM and comment boundaries early.',
      'Obtain permission before sharing other people’s faces, voices, or private messages publicly.',
      'Review cookie and advertising controls anytime from the Creator X Cookie Policy.'
    ],
    relatedSlugs: [
      'protecting-original-creative-work',
      'building-an-engaged-creator-community',
      'working-with-brands-professionally'
    ]
  }
];
