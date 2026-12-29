import { GuideTable } from './guideHelpers';

export interface EditorialSection {
  heading: string;
  paragraphs: string[];
  listItems?: string[];
  orderedItems?: string[];
  table?: GuideTable;
  note?: {
    label: string;
    text: string;
  };
}

export interface EditorialPageDoc {
  slug: 'about' | 'privacy' | 'terms' | 'guidelines' | 'copyright' | 'reporting' | 'cookies';
  eyebrow: string;
  title: string;
  subtitle: string;
  metaTitle: string;
  metaDescription: string;
  updatedLine: string;
  sections: EditorialSection[];
}

export const EDITORIAL_PAGES: Record<EditorialPageDoc['slug'], EditorialPageDoc> = {
  about: {
    slug: 'about',
    eyebrow: 'About Creator X',
    title: 'An independent platform for short-form creation, creator discovery, and fair competitions',
    subtitle:
      'Creator X is a web-based digital media platform built in South Africa for filmmakers, musicians, comedians, dancers, and everyday storytellers seeking a clear, accessible home for original work.',
    metaTitle: 'About Creator X | Short-Form Video & Competition Platform',
    metaDescription:
      'Learn what Creator X is, why it exists, how creator discovery, publishing, Arena competitions, and monetization readiness work, and our long-term vision.',
    updatedLine: 'Updated December 26, 2026 • Built in the Republic of South Africa',
    sections: [
      {
        heading: '1. What Creator X Is',
        paragraphs: [
          'Creator X is a browser-accessible short-form video, music discovery, and community competition platform designed to run smoothly on everyday mobile phones as well as desktop browsers. Visitors can browse public feeds, read the Creator Handbook, explore community categories, and review competition guidelines without creating an account first.',
          'Registered creators receive a unified workspace for recording or importing videos and photos, balancing microphone voice audio with approved backing tracks, managing drafts and privacy controls, submitting original audio tracks for moderation review, and participating in themed Creator X Arena brackets.'
        ]
      },
      {
        heading: '2. Why the Platform Exists',
        paragraphs: [
          'Publishing original creative work online has become cluttered with opaque ranking rules, fragmented audio rights, and platforms that assume creators already own high-end hardware or large promotional budgets. Creator X was started to offer a calmer, more transparent environment focused on original work, straightforward attribution, and clear platform rules written in plain English.',
          'By combining simple browser-based creation tools with open editorial documentation and fair community voting mechanics, the platform aims to lower the barrier between having a creative idea and sharing it cleanly with an audience.'
        ]
      },
      {
        heading: '3. Problems Creator X Aims to Solve for Creators',
        paragraphs: [
          'Independent creators—especially emerging voices outside major production hubs—repeatedly face four practical obstacles that Creator X is designed to address:'
        ],
        listItems: [
          'Complex publishing workflows: Many editors bury simple trimming, aspect-ratio selection (9:16, 16:9, 1:1), and audio mixing behind confusing menus. Creator X Studio prioritizes essential controls directly in the browser.',
          'Unclear audio rights and missing credit: Creators submitting tracks to the Creator X Sound Library confirm rights ownership before moderation review so attribution stays visible wherever a sound is used.',
          'Unfair competition mechanics: Online contests frequently suffer from duplicate-account voting or unclear entry rules. Arena brackets publish entry standards upfront and validate one vote per participant round server-side.',
          'Confusing platform expectations: Creators deserve honest guidance on copyright, privacy, safety, and monetization readiness rather than vague promises or hidden penalties.'
        ]
      },
      {
        heading: '4. Creator Discovery',
        paragraphs: [
          'Publicly shared content is organized across the main vertical feed, the Creator Community directory, and category filters including Comedy, Music, Dance, and Talent. Visitors can discover creators by handle, caption, hashtag, sound title, or Arena competition without signing in.',
          'Discovery depends on genuine published uploads from active creators. Private videos, drafts, and account messaging remain strictly separated from public browsing and search indexing.'
        ]
      },
      {
        heading: '5. Content Publishing and Audience Development',
        paragraphs: [
          'Creators can capture media directly through their device camera or import existing clips and photos from their device gallery. Before publishing, creators choose a cover frame, adjust framing and visual tone, balance original audio with approved library tracks, and select visibility (Public, Followers, or Private). Drafts can be saved privately so creators can review framing, audio clarity, and background privacy before sharing publicly.',
          'Alongside the publishing studio, the Creator Handbook provides practical educational guides covering mobile video composition, audio mixing, storytelling, analytics, community building, and copyright hygiene to help creators develop steady skills over time.'
        ]
      },
      {
        heading: '6. Creator Communities',
        paragraphs: [
          'A platform is only as welcoming as the people participating in it. Creator X encourages respectful discussion through comments, follows, saved sounds, and direct messaging controls that allow users to manage boundaries, filter unwanted terms, block abusive accounts, and report harmful or infringing content directly from the viewer.',
          'Our Community Guidelines set plain standards for originality, physical safety, honest engagement, and respectful interaction across both public feeds and private conversations.'
        ]
      },
      {
        heading: '7. Creator Monetization Opportunities (Honest Current Status)',
        paragraphs: [
          'Creator X includes an account-level Creator Monetization readiness tracker so creators can monitor progress toward published milestones—such as follower count, 30-day qualified views, original published videos, age confirmation (18+), and policy standing.',
          'Creators should note clearly how monetization currently operates: meeting tracker milestones indicates readiness for review rather than guaranteed income or instant payout activation. Partner revenue sharing, verification payments, and South African EFT payouts depend on program availability, identity verification, valid traffic checks, and current Terms & Conditions. Ordinary Google AdSense display ads are never used as user rewards, and web-based rewarded ad playback remains disabled unless separately certified through a compliant SDK.'
        ],
        table: {
          caption: 'Overview of current Creator X capabilities',
          headers: ['Platform Area', 'Current Status & Scope'],
          rows: [
            ['Browser video & photo studio', 'Available for signed-in users (trim, aspect ratio, cover, drafts, privacy)'],
            ['Public editorial handbook', 'Available openly without login (15 practical guides)'],
            ['Sound Library submissions', 'Available with rights confirmation & moderation review prior to listing'],
            ['Arena competitions & voting', 'Framework active with server-side one-vote-per-round enforcement'],
            ['Monetization & payouts', 'Readiness tracker active; payouts subject to verification, eligibility & program availability'],
            ['Creator X Mobile top-ups', 'Separate prepaid data/airtime utility integrating SIMcloud & PayFast (non-ad service)']
          ]
        }
      },
      {
        heading: '8. Arena Competitions and Participation',
        paragraphs: [
          'The Creator X Arena hosts themed short-form brackets such as Epic Fail Arena and Creator X Star Search. Every competition lists its current status (live, upcoming, or completed), eligibility requirements, rules, and entry instructions so creators know what is expected before filming.',
          'Competitions enforce one verified vote per round per voter and block self-voting. Automated voting, duplicate accounts, vote trading, re-uploaded clips, and dangerous stunts are prohibited and subject to disqualification.'
        ]
      },
      {
        heading: '9. Brand and Creator Partnerships',
        paragraphs: [
          'Creator X provides a Brand Campaigns section and an open Contact channel for organizations interested in exploring emerging creator talent, community sponsorship opportunities, or future campaign briefs. Creator X does not publish fabricated brand endorsements, fake sponsor rosters, or invented performance statistics. Any organization interested in legitimate collaboration may inquire directly via the Contact page.'
        ]
      },
      {
        heading: '10. Longer-Term Vision',
        paragraphs: [
          'Our long-term goal is to grow Creator X into a dependable, creator-first digital media hub rooted in South Africa and accessible to audiences worldwide—combining practical mobile publishing tools, fair community-voted showcases, clear educational resources, and transparent, policy-compliant monetization paths built on real audience trust rather than hype.',
          'Progress toward that vision is measured by real platform reliability, authentic creator participation, responsible moderation, and clear communication with users at every stage.'
        ],
        note: {
          label: 'Contact & Transparency',
          text: 'Creator X is operated from the Republic of South Africa. General inquiries, support tickets, privacy requests, and partnership questions can be submitted through the Contact page or sent to ndamulelomakushu63@gmail.com.'
        }
      }
    ]
  },

  privacy: {
    slug: 'privacy',
    eyebrow: 'Legal & Data Protection',
    title: 'Creator X Privacy Policy',
    subtitle:
      'This policy explains what information Creator X collects, how our actual technical integrations process it, how cookies and advertising consent operate, and how to exercise your privacy rights.',
    metaTitle: 'Privacy Policy | Creator X',
    metaDescription:
      'Read Creator X’s accurate privacy policy covering Supabase storage, authentication, PayFast and SIMcloud integrations, Consent Mode v2, AdSense, retention, and POPIA rights.',
    updatedLine: 'Last updated: December 26, 2026 • Applies to creator-x-eosin.vercel.app',
    sections: [
      {
        heading: '1. Account Registration and Authentication',
        paragraphs: [
          'Visitors can read Creator Handbook guides, view public informational pages, and browse public discovery screens without registering an account. When you voluntarily create an account, we collect your display name, chosen username, email address, encrypted password credentials managed through Supabase Authentication, and optional phone number if you choose to provide one.',
          'Authentication tokens and session identifiers keep you signed in securely across page loads and allow password recovery emails to be sent to your verified email address.'
        ]
      },
      {
        heading: '2. Creator Profiles and User Controls',
        paragraphs: [
          'Signed-in users may supply profile information such as a biography, avatar image, comment permissions, direct-messaging boundaries, notification preferences, age eligibility confirmation where required for competitions or monetization, and account privacy settings. Public profile elements are visible to others; private settings, drafts, and private videos remain restricted to your account.'
        ]
      },
      {
        heading: '3. Uploaded Content and Arena Participation',
        paragraphs: [
          'When you upload media or participate in community features, we store the content you submit—including short videos, still images, thumbnails, captions, hashtags, comments, direct messages, reports, Arena competition entries, and audio files (MP3, WAV, M4A, OGG) submitted to the Sound Library along with artist attribution and rights confirmations.',
          'To uphold fair Arena voting, backend services also process hashed anti-abuse identifiers and account vote records to enforce one verified vote per competition round.'
        ]
      },
      {
        heading: '4. Supabase Data Storage and Technical Hosting',
        paragraphs: [
          'Creator X relies on third-party infrastructure providers to operate the web application and persist user records over HTTPS:'
        ],
        table: {
          caption: 'Technical service providers used by Creator X',
          headers: ['Provider / Service', 'Role in Application', 'Categories of Data Processed'],
          rows: [
            ['Supabase', 'PostgreSQL database, Authentication, and Storage buckets (creator-videos, creator-avatars, creator-music)', 'Account records, sessions, profiles, media uploads, comments, votes, messages'],
            ['Vercel', 'Web application hosting and serverless API execution', 'Standard HTTP request headers, IP address logs, routing metadata'],
            ['PayFast', 'Payment gateway for configured checkout and prepaid mobile purchases', 'Payment transaction references, amount, status notifications (ITN); card/bank entry occurs on PayFast’s gateway'],
            ['SIMcloud', 'Supplier API for Creator X Mobile prepaid airtime and data orders', 'Recipient mobile number, network selection, bundle reference, fulfillment status'],
            ['Google AdSense', 'Primary display advertising partner (only on eligible public content pages after consent)', 'Consent Mode v2 signals, IP/browser metadata, DoubleClick/advertising cookies where permitted'],
            ['Adsterra (Optional Partner)', 'Modular banner/native advertising partner on eligible discovery/editorial placements when enabled and mutually isolated from AdSense', 'Standard ad-request HTTP metadata and partner measurement identifiers strictly after consent']
          ]
        },
        note: {
          label: 'Important Security Scope Note',
          text: 'Creator X transmits client-server requests over HTTPS and uses access controls for private account records and admin routes. No internet service can guarantee absolute immunity from every technical risk. Specific third-party hosting region locations and formal security audit certifications (such as SOC 2 or ISO 27001) should be verified directly against each vendor’s current documentation.'
        }
      },
      {
        heading: '5. Payment-Related Information and Providers',
        paragraphs: [
          'When an authenticated user initiates a payment (such as prepaid data or airtime on Creator X Mobile or configured verification checkouts), Creator X generates a unique transaction reference and submits signed checkout parameters to PayFast. Creator X does not store full credit or debit card numbers on its own servers. Webhook notifications from PayFast are verified server-side before order fulfillment proceeds.',
          'Where future creator EFT payouts are configured by eligible accounts, settlement details supplied by the creator are used solely to review and process verified withdrawal requests.'
        ]
      },
      {
        heading: '6. Optional Server-Side Studio Assist Tools',
        paragraphs: [
          'If a signed-in creator explicitly triggers optional AI-assisted editing, framing, or caption helpers inside the Creator Studio, the selected frame or prompt is sent server-side strictly to fulfill that requested action. These tools are not invoked automatically for passive browsing.'
        ]
      },
      {
        heading: '7. Cookies, Consent Mode v2, and Advertising Technologies',
        paragraphs: [
          'Creator X uses essential browser storage and HTTP cookies for Supabase sign-in persistence, playback preferences, local draft recovery, and Arena anti-fraud integrity. These essential mechanisms are required for interactive account features to function properly.',
          'For advertising, Creator X does not load Google AdSense (publisher ID pub-4390078695601187) or optional external partners (such as Adsterra) unconditionally across the website. Google Consent Mode v2 defaults to denied (ad_storage, ad_user_data, ad_personalization, and analytics_storage set to denied). Advertising scripts are only requested on eligible public editorial and discovery pages containing genuine publisher content after valid consent is granted, and are strictly disabled on login, registration, password recovery, private profiles, inbox, notifications, creation/upload, admin, wallet, earnings, mobile checkout, search, utility/policy, empty feeds, loading, reported/prohibited content, error, and 404 routes.',
          'Creator X never injects two competing ad networks into the same placement simultaneously, keeps intrusive popunders and forced redirects disabled by default, and preserves all Google AdSense site verification and Consent Mode controls.',
          'Where configured advertising loads after consent, Google AdSense and/or active ad partners may use cookies or similar measurement technologies to serve ads, cap frequency, measure performance, and—when personalized advertising is enabled—tailor ads based on prior visits. Visitors in the EEA, UK, or Switzerland remain strictly ad-disabled until a Google-certified Consent Management Platform (CMP) is active.'
        ]
      },
      {
        heading: '8. Data Retention',
        paragraphs: [
          'Active account information, profile settings, and published content remain stored while your account stays open or until you delete individual posts or drafts. Financial transaction references (such as PayFast and SIMcloud order logs) may be retained longer where needed for reconciliation, fraud prevention, or statutory accounting requirements.',
          'Creator X also stores contact form submissions and moderation reports so inquiries and appeals can be resolved and tracked.'
        ],
        note: {
          label: 'Deletion Requests',
          text: 'You may request export or deletion of your account records, uploaded videos, or support tickets at any time by emailing ndamulelomakushu63@gmail.com from your registered address or using the Contact page. Essential financial reconciliation or security logs are kept only where required by law.'
        }
      },
      {
        heading: '9. User Rights and POPIA Considerations',
        paragraphs: [
          'Creator X is built in South Africa and aims to handle personal information transparently in alignment with the Protection of Personal Information Act (POPIA, Act 4 of 2013). Subject to applicable law and identity verification, you may:'
        ],
        listItems: [
          'Request confirmation of whether we hold personal information about you and request access to a copy (signed-in users can also export profile data inside Settings and privacy → Account).',
          'Correct or update inaccurate account details, biography text, or uploaded media.',
          'Request deletion of your account, uploaded content, or personal records where no legal retention obligation applies.',
          'Object to optional processing, withdraw advertising consent via the Cookie Policy, or opt out of personalized Google ads through Google Ads Settings or aboutads.info/choices.',
          'Lodge a complaint with the Information Regulator (South Africa) if you believe your personal information has been handled improperly.'
        ],
        note: {
          label: 'Information Inquiries',
          text: 'Creator X is operated as an independent South African creator platform. Privacy questions, access requests, and POPIA notices can be addressed directly to ndamulelomakushu63@gmail.com.'
        }
      },
      {
        heading: '10. Contact and Privacy Requests',
        paragraphs: [
          'To submit an access, correction, deletion, or general privacy inquiry, email ndamulelomakushu63@gmail.com or submit a Privacy & Data Removal ticket via the Contact page. Please include your registered email or Creator X handle so we can verify ownership before acting on account records.'
        ]
      }
    ]
  },

  terms: {
    slug: 'terms',
    eyebrow: 'Platform Rules',
    title: 'Creator X Terms of Service',
    subtitle:
      'These terms explain the mutual responsibilities governing your access to Creator X, published content, Arena competitions, monetization readiness, and account enforcement.',
    metaTitle: 'Terms & Conditions | Creator X',
    metaDescription:
      'Read Creator X’s clear Terms of Service covering accounts, content ownership, copyright, competitions, monetization conditions, moderation, and termination.',
    updatedLine: 'Effective: December 26, 2026 • Governed by the laws of the Republic of South Africa',
    sections: [
      {
        heading: '1. Acceptance and Account Eligibility',
        paragraphs: [
          'By accessing or using Creator X (creator-x-eosin.vercel.app), you agree to these Terms of Service, our Privacy Policy, and our Community Guidelines. You may browse public pages without an account. To register an account, you must meet the minimum digital consent age in your jurisdiction (at least 13 years old). You must be 18 years or older to enter cash-prize competitions, purchase regulated services where restricted, or apply for creator monetization payouts.'
        ]
      },
      {
        heading: '2. Account Responsibilities and Security',
        paragraphs: [
          'You are responsible for providing accurate registration details, keeping your password confidential, and maintaining access to your registered email address. Do not share your credentials, sell accounts, or impersonate another individual, creator, brand, or organization. If you suspect unauthorized access, reset your password promptly and contact ndamulelomakushu63@gmail.com.'
        ]
      },
      {
        heading: '3. Content Ownership and Platform License',
        paragraphs: [
          'You retain ownership of the original videos, photos, captions, and audio tracks you create and upload to Creator X. By publishing content publicly or submitting an entry to an Arena tournament, you grant Creator X a non-exclusive, worldwide, royalty-free license to host, store, transcode, stream, display, and attribute that content within Creator X services for as long as it remains published on the platform.',
          'When you delete a video or close your account, this display license ends for public distribution, subject to reasonable backup clearing and legally required records.'
        ]
      },
      {
        heading: '4. Copyright and Third-Party Rights',
        paragraphs: [
          'You confirm that every video, image, caption, and audio file you upload is either your original work or used with valid permission or license covering online sharing. Re-uploading copyrighted songs, broadcasts, film scenes, or other creators’ work without authorization is prohibited and may result in content removal, strikes, or account suspension under our Copyright & IP Policy.'
        ]
      },
      {
        heading: '5. Competition Participation',
        paragraphs: [
          'Creator X Arena competitions operate under the specific rules, themes, eligibility requirements, and deadlines displayed on each competition page. One verified vote is allowed per competition round per voter; self-voting, bots, duplicate accounts, vote buying or trading, and hazardous stunts are strictly prohibited. Creator X may disqualify breaching entries or adjust standings when invalid voting is detected.'
        ]
      },
      {
        heading: '6. Monetization Conditions and No Guaranteed Earnings',
        paragraphs: [
          'Creator X does not guarantee revenue, sponsorships, prize wins, or Partner Program acceptance to any user. Monetization trackers reflect readiness indicators only. Any eligible payouts or competition awards remain subject to verification checks, valid traffic review, guideline standing, applicable fees or minimum thresholds published at the time of payout, and local tax compliance.',
          'Ordinary display advertising (such as Google AdSense) must never be clicked artificially or treated as a rewarded activity.'
        ]
      },
      {
        heading: '7. Platform Moderation, Suspension, and Termination',
        paragraphs: [
          'You may stop using Creator X or delete your content at any time. Creator X may remove or restrict content, revoke competition eligibility, limit features, or suspend or terminate accounts that breach these Terms, violate Community Guidelines, infringe intellectual property, abuse voting systems, or expose the platform or others to harm or legal risk.'
        ]
      },
      {
        heading: '8. Reporting and Appeals',
        paragraphs: [
          'If you encounter violating material, report it through the in-app Report button or our Contact page as described in our Content Removal & Reporting Policy. Creators who believe content or an account action occurred in error may email ndamulelomakushu63@gmail.com with their handle, relevant URL or ID, and supporting explanation to request human review.'
        ]
      },
      {
        heading: '9. Disclaimers and Limitation of Liability',
        paragraphs: [
          'Creator X is provided on an “as is” and “as available” basis without warranties of uninterrupted uptime, error-free operation, or guaranteed audience reach. To the extent permitted by South African law, Creator X is not liable for indirect losses, loss of expected creator income, or third-party user content.'
        ],
        note: {
          label: 'Statutory Consumer Rights',
          text: 'Nothing in these Terms limits non-waivable rights that apply to you under South African law, including applicable provisions of the Consumer Protection Act (CPA).'
        }
      },
      {
        heading: '10. Changes to Terms and Governing Law',
        paragraphs: [
          'These Terms may be updated as platform features and regulations evolve, with the updated effective date shown at the top of this page. Continued use after an update indicates acceptance. These Terms are governed by the laws of the Republic of South Africa. Questions: ndamulelomakushu63@gmail.com.'
        ]
      }
    ]
  },

  guidelines: {
    slug: 'guidelines',
    eyebrow: 'Community Standards',
    title: 'Creator X Community Guidelines',
    subtitle:
      'Plain, practical standards designed to keep Creator X creative, physically safe, honest in competition, and welcoming for everyone.',
    metaTitle: 'Community Guidelines | Creator X',
    metaDescription:
      'Review Creator X’s Community Guidelines covering originality, prohibited content, harassment, impersonation, physical safety, fair Arena voting, moderation, and appeals.',
    updatedLine: 'Effective: December 26, 2026 • Applies to videos, audio, captions, comments, and messages',
    sections: [
      {
        heading: '1. Publish Original and Honest Content',
        paragraphs: [
          'Creator X exists for genuine creativity. Share videos, photos, and audio tracks that you filmed, recorded, performed, or hold valid permission to distribute. Give clear credit to collaborators and producers, and avoid presenting misleading captions, fake emergencies, or stolen Arena submissions as your own.'
        ]
      },
      {
        heading: '2. Prohibited Content',
        paragraphs: [
          'The following material is strictly prohibited anywhere on Creator X—including videos, thumbnails, comments, bios, sound submissions, and direct messages:'
        ],
        listItems: [
          'Child sexual abuse material, exploitation, or endangerment of minors (zero tolerance).',
          'Sexually explicit pornography or non-consensual intimate imagery.',
          'Graphic violence, gore, animal cruelty, or content encouraging self-harm or suicide.',
          'Illegal activity, scams, phishing links, malware, or instructions for dangerous weapons.',
          'Dangerous stunts, reckless driving, or hazardous dares risking serious injury—especially inside comedy or fail brackets.'
        ]
      },
      {
        heading: '3. Harassment, Hate Speech, and Abuse',
        paragraphs: [
          'Healthy disagreement and constructive feedback are welcome; targeted abuse is not. Do not engage in bullying, stalking, threats of violence, slurs, hate speech attacking protected characteristics, or doxxing (sharing someone’s home address, phone number, ID number, workplace, or private messages without consent).'
        ]
      },
      {
        heading: '4. Impersonation and Deceptive Behavior',
        paragraphs: [
          'Do not create accounts pretending to be another creator, public figure, business, or Creator X staff member in order to mislead viewers, collect votes, or request money or personal details. Clearly label parody or fan accounts in both the display name and biography so audiences are not deceived.'
        ]
      },
      {
        heading: '5. Creator Responsibilities and Audio Integrity',
        paragraphs: [
          'Creators are responsible for inspecting filming backgrounds for private information before posting, obtaining permission from recognizable people featured in private settings, respecting South African copyright standards when submitting audio to the Sound Library, and clearly disclosing paid sponsorships or gifted products.'
        ]
      },
      {
        heading: '6. Fair Arena Competition Rules',
        paragraphs: [
          'Every Arena bracket depends on community trust. Using multiple accounts, bots, automated scripts, vote exchanges, paid voting rings, or misleading clickbait to distort tournament rankings is prohibited and triggers immediate disqualification.'
        ]
      },
      {
        heading: '7. Moderation Actions and Escalation',
        paragraphs: [
          'Creator X evaluates reported content against these Guidelines using a proportionate approach based on severity and repeat history:'
        ],
        table: {
          caption: 'Typical moderation responses',
          headers: ['Situation', 'Typical Action'],
          rows: [
            ['Minor rule mismatch (e.g., wrong category or unclear credit)', 'Warning notice, edit request, or temporary unlisting'],
            ['Copyright claim or unlicensed Sound Library track', 'Track/video removal pending review or proof of license'],
            ['Arena vote manipulation or unsafe stunt entry', 'Competition disqualification and entry removal'],
            ['Harassment, impersonation, or repeated violations', 'Feature restriction, temporary suspension, or permanent ban'],
            ['Severe safety threats or illegal material', 'Immediate removal and permanent account termination']
          ]
        }
      },
      {
        heading: '8. Reporting and Appeals',
        paragraphs: [
          'Use the in-app Report button on any video or entry to flag violations privately, or use Block User to hide someone from your feed immediately. External visitors and rights holders may email ndamulelomakushu63@gmail.com or submit a ticket through the Contact page. To appeal a moderation decision you believe was made in error, contact support referencing your handle and video ID.'
        ]
      }
    ]
  },

  copyright: {
    slug: 'copyright',
    eyebrow: 'Intellectual Property',
    title: 'Copyright & Intellectual Property Policy',
    subtitle:
      'How Creator X protects original video, photo, and music creators, moderates Sound Library uploads, and processes good-faith takedown notices.',
    metaTitle: 'Copyright & IP Policy | Creator X',
    metaDescription:
      'Understand Creator X copyright standards under South Africa’s Copyright Act, Sound Library moderation, takedown notice requirements, and counter-notice appeals.',
    updatedLine: 'Effective: December 26, 2026 • South African Copyright Act (Act 98 of 1978)',
    sections: [
      {
        heading: '1. Respecting Copyright and Trademarks',
        paragraphs: [
          'Creator X respects the intellectual property rights of filmmakers, musicians, photographers, writers, brands, and everyday creators in alignment with the South African Copyright Act (Act 98 of 1978) and internationally recognized notice-and-takedown principles. Users may only upload media for which they own the rights or hold valid written permission or license covering online sharing.'
        ]
      },
      {
        heading: '2. Sound Library Moderation',
        paragraphs: [
          'All creator-submitted audio files uploaded to the Creator X Sound Library enter moderation review before becoming publicly selectable and require explicit rights confirmation by the uploader. Commercial songs, film scores, or unlicensed instrumentals uploaded under altered titles or pitch shifts are rejected or removed upon discovery or valid notice.'
        ]
      },
      {
        heading: '3. Submitting a Good-Faith Takedown Notice',
        paragraphs: [
          'If you believe material hosted on Creator X infringes your copyright or trademark, send a written notice containing the following details so our team can evaluate it accurately:'
        ],
        orderedItems: [
          'Your full name, organization (if representing a rights holder), and verifiable email address.',
          'A clear description of the copyrighted work or trademark claimed to be infringed.',
          'The exact Creator X URL, video ID, creator handle, or sound title identifying where the material appears.',
          'A good-faith statement that the disputed use is not authorized by the rights holder, its agent, or applicable law, and that the facts in your notice are accurate.'
        ],
        note: {
          label: 'Where to Send Notices',
          text: 'Email ndamulelomakushu63@gmail.com with the subject line “Copyright Takedown Notice”, submit a ticket through the Contact page (topic: Copyright Takedown Notice), or select Copyright / IP Infringement inside the video Report dialog.'
        }
      },
      {
        heading: '4. Counter-Notices and Repeat Infringers',
        paragraphs: [
          'If your upload was removed by mistake or misidentification, reply to the moderation email with clear supporting evidence (such as raw project files, creation timestamps, or written license documentation) to request review. Accounts that repeatedly infringe third-party intellectual property rights face permanent suspension.'
        ]
      }
    ]
  },

  reporting: {
    slug: 'reporting',
    eyebrow: 'Trust & Safety',
    title: 'Content Removal & Reporting Policy',
    subtitle:
      'Clear steps for viewers, creators, parents, and rights holders to report safety issues, copyright violations, or abusive content on Creator X.',
    metaTitle: 'Content Reporting & Removal | Creator X',
    metaDescription:
      'Learn how to report inappropriate videos, harassment, vote manipulation, or copyright issues in-app or externally, expected review times, and appeal options.',
    updatedLine: 'Effective: December 26, 2026 • Safety flags, takedowns, and account blocking',
    sections: [
      {
        heading: '1. Reporting Content In-App',
        paragraphs: [
          'Every video and Arena entry includes a direct Report option so community members can flag problems privately without public confrontation. Categories include:'
        ],
        listItems: [
          'Prohibited, explicit, or harmful content',
          'Harassment, bullying, hate speech, or doxxing',
          'Dangerous stunts or physical harm',
          'Copyright or intellectual property infringement',
          'Spam, scams, fraud, or impersonation'
        ]
      },
      {
        heading: '2. Blocking Accounts Immediately',
        paragraphs: [
          'Signed-in users can also tap Block User directly from the reporting dialog or profile settings to hide posts from that account across their personal feeds and prevent unwanted interactions.'
        ]
      },
      {
        heading: '3. External Removal Requests (No Account Required)',
        paragraphs: [
          'Visitors, parents, guardians, or external organizations do not need an account to request removal or safety review. Email ndamulelomakushu63@gmail.com or submit a Content Removal / Safety Report via our Contact page with the exact URL, creator handle, and a brief explanation of the concern.'
        ]
      },
      {
        heading: '4. Review Process and Target Response Windows',
        paragraphs: [
          'Submitted tickets are logged with a reference ID and evaluated against our Community Guidelines and Copyright Policy. Urgent safety concerns, non-consensual imagery, or valid legal takedowns are prioritized within 24 hours; general moderation inquiries are typically reviewed within 1 to 2 business days. Response windows are targets rather than legally guaranteed SLAs.'
        ]
      },
      {
        heading: '5. Self-Removal and Appeals',
        paragraphs: [
          'Creators may delete their own videos or drafts anytime from their Profile or Settings and privacy → Manage posts. To appeal a moderation removal you believe was mistaken, email ndamulelomakushu63@gmail.com referencing your handle and video ID.'
        ]
      }
    ]
  },

  cookies: {
    slug: 'cookies',
    eyebrow: 'Transparency & Choices',
    title: 'Creator X Cookie & Advertising Policy',
    subtitle:
      'A clear explanation of essential browser storage, Google Consent Mode v2, conditional AdSense cookies, and how to manage your preferences.',
    metaTitle: 'Cookie & Advertising Policy | Creator X',
    metaDescription:
      'Understand essential cookies, Google Consent Mode v2 default-denied behavior, conditional Google AdSense advertising cookies, CMP limits, and POPIA privacy choices.',
    updatedLine: 'Last updated: December 28, 2026 • Essential storage, Consent Mode v2, AdSense & Adsterra',
    sections: [
      {
        heading: '1. Essential Cookies and Browser Storage (Always Active)',
        paragraphs: [
          'Creator X uses essential browser storage and HTTP cookies strictly needed to keep the application working securely:'
        ],
        table: {
          caption: 'Essential storage categories used by Creator X',
          headers: ['Purpose', 'Examples', 'Duration / Control'],
          rows: [
            ['Authentication session', 'Supabase session tokens & refresh state', 'Cleared upon sign-out or token expiry'],
            ['Interface & playback preferences', 'Audio mute state, captions, reduced motion, cookie consent choices (creatorx_cookie_consent, creatorx_ad_personalization)', 'Persists in localStorage and essential cookie backup until cleared'],
            ['Studio draft recovery', 'Unsaved draft edits before publishing', 'Stored locally until published or cleared'],
            ['Arena voting integrity', 'Hashed anti-abuse identifiers for one-vote-per-round checks', 'Required for fair competition enforcement']
          ]
        }
      },
      {
        heading: '2. Advertising Networks, Consent Mode v2, and Advertising Cookies',
        paragraphs: [
          'Creator X does not load Google AdSense (publisher ID pub-4390078695601187) or optional third-party ad networks (such as Adsterra) globally across the site. Google Consent Mode v2 is initialized in the page head with ad_storage, ad_user_data, ad_personalization, and analytics_storage set to denied by default, and ad requests paused.',
          'Advertising scripts are requested only when a visitor opens an eligible public editorial or discovery page containing genuine publisher content and has selected an appropriate consent option. Restricted routes—including login, registration, password recovery, private profiles, inbox, notifications, video creation/upload, admin dashboards, wallet, earnings, mobile checkout, search, utility/policy pages, empty feeds, reported or prohibited content, loading screens, error screens, and 404 pages—never load advertising.',
          'When a visitor chooses Non-Personalized Ads outside EEA/UK/Switzerland, Creator X enables Google AdSense strictly in non-personalized contextual mode (requestNonPersonalizedAds = 1, ad_user_data = denied, ad_personalization = denied) while keeping Adsterra paused. Because Adsterra’s current scripts (bicea.org) unconditionally set a 7-day third-party cookie (co_<zone>_77) and request browser Client Hints (Accept-CH) without a documented cookieless or non-personalized parameter, Adsterra only loads when a visitor chooses Allow All Ads.',
          'Creator X enforces strict mutual exclusion per placement so Google AdSense and Adsterra never compete or stack inside the same slot, and keeps popunder, social bar, smartlink, and adult advertising formats strictly disabled.'
        ]
      },
      {
        heading: '3. Google-Certified CMP Limitation (EEA, UK & Switzerland)',
        paragraphs: [
          'Creator X’s built-in preference banner allows visitors outside EEA/UK/Switzerland to choose Essential Only, Non-Personalized Ads, or Allow All Ads, but it does not substitute for a Google-certified Consent Management Platform (CMP) under IAB TCF v2.2. Consequently, for visitors detected in the EEA, UK, or Switzerland (or where timezone detection is unavailable), Creator X keeps both Google AdSense and Adsterra disabled until a Google-certified CMP is integrated.'
        ]
      },
      {
        heading: '4. Managing and Clearing Cookies',
        paragraphs: [
          'You can change your Creator X preference anytime using the controls above or inside Settings and privacy. You can also block or delete cookies inside your browser settings, manage Google advertising personalization across websites at adssettings.google.com or aboutads.info/choices, and manage broader network opt-outs at optout.networkadvertising.org. For privacy questions under POPIA, review our Privacy Policy or email ndamulelomakushu63@gmail.com.'
        ]
      }
    ]
  }
};
