export enum UserPlan {
  FREE = "Free",
  PRO = "Pro"
}

export enum WithdrawalStatus {
  PENDING = "Pending",
  APPROVED = "Approved",
  PAID = "Paid",
  REJECTED = "Rejected"
}

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  username?: string;
  phone?: string;
  avatarUrl?: string;
  avatar_url?: string;
  bio?: string;
  allow_contact_discovery?: boolean;
  is_discoverable?: boolean;
  who_can_message?: 'everyone' | 'friends' | 'none';
  who_can_view_posts?: 'everyone' | 'friends';
  contact_syncing_enabled?: boolean;
  plan: UserPlan;
  subscription_status?: 'free' | 'pro_monthly' | 'pro_yearly';
  chat_count_today?: number;
  image_count_today?: number;
  file_upload_count_today?: number;
  camera_upload_count_today?: number;
  last_reset_time?: string;
  subscription_start_date?: string;
  subscription_end_date?: string;
  cancelled_at?: string;
  refund_requested?: boolean;
  refund_request_date?: string;
  agentStatus: boolean; // Activated referral agent
  balance: number; // Reward dashboard earnings
  referralCode: string; // Generated on Agent Activation / Permanent Agent ID
  referredBy?: string | null; // Referral code / Agent ID of person who invited them
  agent_id?: string; // Permanent Agent ID e.g. AGT-8F2K91
  agentId?: string; // CamelCase alias
  referral_link?: string; // Permanent Referral Link e.g. https://creatorx.app/register?ref=AGT-8F2K91
  referralLink?: string; // CamelCase alias
  referred_by?: string | null; // Snake case alias
  verified_referrals?: number; // Count of verified referrals
  verifiedReferrals?: number; // CamelCase alias
  createdAt: string;
  activeAgentId?: string; // Selected AI agent
}

export interface SubscriptionRecord {
  id: string;
  userId: string;
  plan: "Monthly" | "Yearly";
  amount: number;
  status: "Active" | "Expired" | "Cancelled";
  renewalDate: string;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  messageId?: string;
  conversationId: string;
  message: string;
  role: "user" | "model";
  timestamp: string;
  createdAt?: string;
  replyToMessageId?: string;
  deletedAt?: string;
}

export interface Conversation {
  id: string;
  title: string;
  lastMessage: string;
  timestamp: string;
}

export interface ReferralRecord {
  id: string;
  referrerId: string; // user balance-holder UID
  referredUserId: string; // signee UID
  reward: number; // R10
  status: "Pending" | "Paid" | "Failed";
  timestamp: string;
  referredName: string;
}

export interface WithdrawalRecord {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  fullName: string;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  amount: number;
  status: WithdrawalStatus;
  timestamp: string;
  branchCode?: string;
  accountType?: string;
  processedAt?: string;
  adminNotes?: string;
}

export interface AIAgent {
  id: string;
  name: string;
  category: string;
  description: string;
  systemPrompt: string;
  isCustom?: boolean;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  type: "system" | "billing" | "upgrade" | "agent";
}

export interface SupportTicket {
  id: string;
  subject: string;
  message: string;
  status: "Open" | "Resolved";
  timestamp: string;
  reply?: string;
}

export interface CardDetails {
  cardNumber: string;
  expiry: string;
  cvv: string;
  cardholderName: string;
}

export interface ObdiLead {
  id: string;
  created_at?: string; // mapping DB column
  business_name: string;
  owner_name: string;
  phone: string;
  email?: string;
  address: string;
  notes?: string;
  status: 'new' | 'paid_new' | 'visit_needed' | 'photos_uploaded' | 'ready_to_publish' | 'live' | 'rejected';
  paid: boolean;
  stripe_payment_id?: string;
  public_slug?: string;
  ai_description?: string;
  contact_phone?: string;
  specials?: string;
}

export interface Business {
  id: string;
  name: string;
  ownerName: string;
  description: string;
  category: string;
  townCity: string;
  physicalAddress: string;
  phoneNumber: string;
  whatsappNumber?: string;
  email?: string;
  openingHours?: string;
  startingPrice?: string;
  socialMediaLinks?: {
    website?: string;
    facebook?: string;
    instagram?: string;
  };
  photos?: string[];
  specials?: string[];
  isPublic?: boolean;
  isPaid?: boolean;
  paymentStatus?: string;
  status?: string; // 'Pending' | 'Approved' | 'Rejected'
  createdAt?: string;
  userId?: string;
  province?: string;
  villageSuburb?: string;
  preferredContactTime?: string;
  paymentId?: string;
  paymentReference?: string;
  amountPaid?: number;
  paymentDate?: string;
  latitude?: number;
  longitude?: number;
  rating?: number;
  popularity?: number;
}

export interface OrbitRewardRecord {
  id: string;
  userId: string;
  unlocked: boolean;
  verifiedReferralsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface OrbitRewardHistoryItem {
  id: string;
  userId: string;
  adId: string;
  adTitle: string;
  rewardAmount: number;
  status: 'verified' | 'pending';
  timestamp: string;
}

export interface OrbitRewardBalance {
  userId: string;
  totalEarnings: number;
  monthlyEarnings: number;
  todayAdCount: number;
  lastAdDate: string;
  updatedAt: string;
}

export interface OrbitRewardSettings {
  id: string;
  maxDailyAds: number;
  minWithdrawal: number;
  policyNotice: string;
  updatedAt: string;
}

// ==========================================
// ORBIT MARKET (VISION 1) TYPES
// ==========================================

export type MarketOrderStatus = 
  | 'PAID'
  | 'PREPARING'
  | 'READY FOR COLLECTION'
  | 'RECEIVED BY ORBIT'
  | 'OUT FOR DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'REFUNDED';

export type MarketPaymentStatus = 'Pending' | 'Paid' | 'Failed';

export interface MarketBrand {
  id: string;
  userId?: string;
  name: string;
  slug: string;
  description: string;
  location?: string;
  logoUrl?: string;
  contactEmail?: string;
  contactPhone?: string;
  isVerified?: boolean;
  isOrbitCollection?: boolean;
  status?: 'Active' | 'Pending' | 'Suspended';
  createdAt?: string;
}

export interface MarketProductVariant {
  id: string;
  productId: string;
  sizeName: string; // e.g. "S", "M", "L", "XL"
  stockQuantity: number;
  priceOverride?: number;
}

export interface MarketProduct {
  id: string;
  brandId: string;
  brandName: string;
  name: string;
  description: string;
  price: number;
  category?: string;
  imageUrl?: string;
  images?: string[];
  isPublished?: boolean;
  inStock: boolean;
  stockQuantity: number;
  variants: MarketProductVariant[];
  createdAt?: string;
}

export interface CartItem {
  id: string;
  productId: string;
  productName: string;
  brandId: string;
  brandName: string;
  variantId?: string;
  variantName?: string;
  price: number;
  quantity: number;
  maxStock: number;
  imageUrl?: string;
}

export interface MarketOrderItem {
  id: string;
  orderId: string;
  productId: string;
  brandId: string;
  sellerId?: string;
  productName: string;
  brandName: string;
  variantName?: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

export interface MarketOrder {
  id: string;
  orderNumber: string; // e.g. "ORB-10482"
  userId?: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  deliveryAddress: string;
  subtotal: number;
  deliveryFee: number;
  commissionRate: number; // e.g. 0.10 for 10%
  commissionAmount: number;
  sellerPayoutAmount: number;
  total: number;
  paymentStatus: MarketPaymentStatus;
  orderStatus: MarketOrderStatus;
  paymentId?: string;
  trackingNumber?: string;
  createdAt: string;
  updatedAt: string;
  items: MarketOrderItem[];
}

export interface MarketSettings {
  id: string;
  commissionRate: number;
  defaultDeliveryFee: number;
  minOrderAmount: number;
  isActive: boolean;
}

// ==========================================
// ORBIT OPPORTUNITIES HUB TYPES
// ==========================================

export type OpportunityCategory = 
  | 'job' 
  | 'internship' 
  | 'learnership' 
  | 'apprenticeship'
  | 'scholarship' 
  | 'bursary'
  | 'university' 
  | 'tvet'
  | 'graduate_programme'
  | 'government'
  | 'training';
export type OpportunityType = 'Full-time' | 'Part-time' | 'Contract' | 'Internship' | 'Learnership' | 'Apprenticeship' | 'Bursary' | 'Undergraduate' | 'Postgraduate' | 'TVET' | 'Government';
export type OpportunityWorkplace = 'On-site' | 'Remote' | 'Hybrid';

export interface Opportunity {
  id: string;
  creatorId?: string;
  creatorName?: string;
  creatorEmail?: string;
  creatorPhone?: string;
  title: string;
  companyOrInstitution: string;
  category: OpportunityCategory;
  opportunityType: OpportunityType;
  workplaceType?: OpportunityWorkplace;
  location: string;
  // Precise location details
  address?: string;
  city?: string;
  province?: string;
  country?: string;
  locationPrecision?: 'exact' | 'approximate' | 'remote';
  coordinates?: { lat: number; lng: number };
  // Media / Branding
  posterImage?: string;
  logoUrl?: string;
  // Details & requirements
  description: string;
  requirements: string[];
  compensationOrGrant?: string;
  deadline?: string;
  verified?: boolean;
  industry?: string;
  educationLevel?: string;
  nqfLevel?: number;
  websiteUrl?: string;
  // Custom document requirements & screening
  proofOfResidenceRequired?: boolean;
  qualificationRequired?: 'matric' | 'grade9' | 'diploma_degree' | 'other' | 'none';
  customRequiredDocuments?: string[];
  screeningQuestions?: Array<{ id: string; question: string; type?: 'text' | 'yes_no' | 'choice'; options?: string[]; required?: boolean }>;
  // Public University / TVET & Admissions specific
  isDirectOrbitApply?: boolean;
  isPublicDirectory?: boolean;
  sourceDisclaimer?: string;
  openingDate?: string;
  institutionFaculty?: string;
  institutionCourse?: string;
  minApsScore?: number;
  applicationInstructions?: string;
  officialApplicationUrl?: string;
  requiredDocuments?: string[];
  createdAt: string;
  status: 'Open' | 'Closed';
  applicantCount?: number;
}

export type ApplicationStatus = 'Submitted' | 'Under Review' | 'Shortlisted' | 'Interview' | 'Accepted' | 'Not Selected' | 'Unsuccessful' | 'Withdrawn';

export interface ApplicationDocument {
  id: string;
  name: string;
  type: 'id' | 'residence' | 'matric' | 'qualification' | 'transcript' | 'cv' | 'other';
  url?: string;
  dataUrl?: string;
  sizeStr?: string;
  uploadedAt: string;
}

export interface OpportunityApplication {
  id: string;
  opportunityId: string;
  opportunityTitle: string;
  opportunityCompany: string;
  opportunityCategory: OpportunityCategory;
  applicantId: string;
  applicantName: string;
  applicantEmail: string;
  applicantPhone: string;
  residentialAddress?: string;
  applicantCoordinates?: { lat: number; lng: number };
  applicantLocationName?: string;
  qualificationType?: string;
  screeningAnswers?: Record<string, string>;
  cvText?: string;
  cvFileName?: string;
  coverNote?: string;
  documents: ApplicationDocument[];
  selectedInstitution?: string;
  selectedCourse?: string;
  matricScoresSummary?: string;
  apsCalculated?: number;
  status: ApplicationStatus;
  statusNotes?: string;
  employerNotes?: string;
  aiMatchEvaluation?: {
    matchRating: 'Strong Match' | 'Moderate Match' | 'Potential Match';
    matchedRequirements: string[];
    gapHighlights: string[];
    summary: string;
  };
  submittedAt: string;
  updatedAt: string;
}

export interface OpportunityMessage {
  id: string;
  conversationId?: string;
  opportunityId: string;
  opportunityTitle: string;
  companyName: string;
  applicationId?: string;
  applicantId?: string;
  applicantName?: string;
  applicantEmail?: string;
  senderId: string;
  senderName: string;
  senderRole: 'applicant' | 'employer';
  recipientId: string;
  recipientName: string;
  text: string;
  timestamp: string;
  createdAt?: string;
  read?: boolean;
  status?: 'sent' | 'delivered' | 'read';
}

// ====================================================
// CREATOR X PLATFORM TYPES
// ====================================================

export type VideoCategory = 'comedy' | 'music' | 'dance' | 'talent' | 'challenges' | 'general';
export type ArenaCompetitionCategory = 'epic-fail' | 'star-search' | 'general';

export type MusicSourceType = 'admin_catalogue' | 'creator_submission' | 'original_audio' | 'epidemic_sound';
export type MusicModerationStatus = 'pending' | 'approved' | 'unpublished' | 'rejected';

export interface CreatorSound {
  id: string;
  title: string;
  artist: string;
  genre?: string;
  genres?: string[];
  moods?: string[];
  bpm?: number;
  hasVocals?: boolean;
  isPreviewOnly?: boolean;
  provider?: 'creatorx' | 'epidemic_sound';
  providerTrackId?: string;
  attributionText?: string;
  description?: string;
  creatorId?: string;
  creatorUsername?: string;
  coverUrl?: string;
  audioUrl?: string;
  category?: string;
  sourceType?: MusicSourceType;
  status?: MusicModerationStatus;
  isRecommended?: boolean;
  rightsConfirmed?: boolean;
  uploaderEmail?: string;
  moderationNote?: string;
  mimeType?: string;
  fileSizeBytes?: number;
  createdAt?: string;
  updatedAt?: string;
  isOriginalAudio: boolean;
  usageCount: number;
  durationSeconds?: number;
}

export interface DirectMessageItem {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderUsername: string;
  senderAvatar: string;
  recipientId: string;
  recipientUsername: string;
  text: string;
  sentAt: string;
  read: boolean;
}

export interface CreatorVideo {
  id: string;
  creatorId: string;
  creatorUsername: string;
  creatorName: string;
  creatorAvatar: string;
  creatorBio?: string;
  videoUrl: string;
  thumbnailUrl?: string;
  mediaType?: 'video' | 'image';
  caption: string;
  hashtags: string[];
  category: VideoCategory;
  arenaCategory?: ArenaCompetitionCategory | null;
  competitionId?: string | null;
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  viewsCount: number;
  isLiked?: boolean;
  isFollowing?: boolean;
  isSaved?: boolean;
  isVerified?: boolean;
  visibility?: 'public' | 'followers' | 'private' | 'draft';
  createdAt: string;
  durationSeconds?: number;
  isSample?: boolean;
  aspectRatio?: '9:16' | '16:9' | '1:1';
  // Music & Soundtrack Metadata
  soundId?: string;
  soundTitle?: string;
  soundArtist?: string;
  soundCoverUrl?: string;
  soundAudioUrl?: string;
  soundTrimStart?: number;
  originalAudioVolume?: number;
  musicVolume?: number;
  editorPreset?: string;
  editorBakedAudio?: boolean;
  isOriginalAudio?: boolean;
  allowComments?: boolean;
}

export interface VideoDraft {
  id: string;
  creatorId: string;
  videoUrl: string;
  thumbnailUrl?: string;
  mediaType?: 'video' | 'image';
  caption: string;
  hashtags: string[];
  category: VideoCategory;
  competitionId?: string | null;
  arenaCategory?: ArenaCompetitionCategory | null;
  savedAt: string;
  durationSeconds?: number;
  aspectRatio?: '9:16' | '16:9' | '1:1';
  soundId?: string;
  soundTitle?: string;
  soundArtist?: string;
  soundCoverUrl?: string;
  soundAudioUrl?: string;
  soundTrimStart?: number;
  originalAudioVolume?: number;
  musicVolume?: number;
  editorPreset?: string;
  editorBakedAudio?: boolean;
  allowComments?: boolean;
}

export interface CreatorPrivacySettings {
  isPrivateAccount: boolean;
  commentPermissions: 'everyone' | 'followers' | 'off';
  videoVisibility?: 'everyone' | 'followers' | 'friends';
  likedVideosPrivacy: 'public' | 'private';
  savedVideosPrivacy: 'private';
  allowDuetOrRemix?: boolean;
  allowStitchOrReaction?: boolean;
  allowStickerReuse?: boolean;
  directMessagePermissions?: 'everyone' | 'followers' | 'off';
  mentionPermissions?: 'everyone' | 'followers' | 'none';
  displayProfileOnShare?: boolean;
  allowVideoDownloads?: boolean;
  followingListPrivacy?: 'everyone' | 'private';
  profileViewHistory?: boolean;
  postViewHistory?: boolean;
  notificationsEnabled?: boolean;
  notifications?: {
    arena?: boolean;
    likes?: boolean;
    comments?: boolean;
    followers?: boolean;
    dms?: boolean;
    live?: boolean;
  };
  screenTimeLimitMinutes?: number;
  sleepReminderEnabled?: boolean;
  sleepReminderTime?: string;
  breakReminderMinutes?: number;
  familyPairingMode?: 'off' | 'parent' | 'teen';
  familyRestrictedMode?: boolean;
  familyPairingCode?: string;
  livePermissions?: 'everyone' | 'followers' | 'subscribers';
  liveCommentFilter?: boolean;
  liveGiftsEnabled?: boolean;
  preferredCategories?: string[];
  filteredKeywords?: string[];
  commentSpamFilter?: boolean;
  readReceiptsEnabled?: boolean;
  messageRequestFilter?: boolean;
  suggestContactsToMessage?: boolean;
  matureContentFilter?: boolean;
  personalizedAds?: boolean;
  autoScrollFeed?: boolean;
  autoCaptions?: boolean;
  loopVideos?: boolean;
  startMuted?: boolean;
  displayTheme?: 'light' | 'dark' | 'system';
  highContrastText?: boolean;
  appLanguage?: string;
  autoTranslateCaptions?: boolean;
  reduceMotion?: boolean;
  alwaysShowCaptions?: boolean;
  allowContactDiscovery?: boolean;
  contactSyncingEnabled?: boolean;
  locationAccess?: 'off' | 'while_using';
  offlineWifiOnly?: boolean;
  dataSaverMode?: boolean;
  chatWallpaper?: 'white' | 'slate' | 'dark' | 'grid';
  liteMode?: boolean;
  twoFactorEnabled?: boolean;
}

export interface CreatorMonetizationData {
  status: 'not_eligible' | 'eligible_not_enrolled' | 'application_pending' | 'approved' | 'not_available';
  eligibilityFollowersRequired: number;
  eligibilityVideosRequired: number;
  isEligible: boolean;
  verifiedEarnings: number;
  currency: string;
  earningsHistory: {
    id: string;
    date: string;
    source: string;
    amount: number;
    status: 'completed' | 'processing';
  }[];
  payoutMethod?: {
    type: 'payfast' | 'bank_transfer' | 'paypal';
    accountIdentifier: string;
  };
}

export interface CreatorVerificationData {
  status: 'not_applied' | 'under_review' | 'approved' | 'rejected';
  route?: 'organic' | 'paid';
  submittedAt?: string;
  reviewedAt?: string;
  fullName?: string;
  documentType?: 'id_card' | 'passport' | 'drivers_license';
  documentNumber?: string;
  documentNumberMasked?: string;
  documentUrl?: string;
  notabilityCategory?: string;
  notabilityLinks?: string[];
  rejectionReason?: string;
  paidSubscription?: {
    plan: 'monthly';
    amount: number;
    currency: string;
    status: 'active' | 'payment_pending' | 'cancelled';
    nextRenewal: string;
  };
}

export interface VideoComment {
  id: string;
  videoId: string;
  userId: string;
  userName: string;
  userAvatar: string;
  text: string;
  createdAt: string;
  likesCount: number;
  isLiked?: boolean;
}

export interface CompetitionPrizeTier {
  place: string;
  reward: string;
  description: string;
}

export interface ArenaCompetition {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  category: ArenaCompetitionCategory;
  status: 'live' | 'upcoming' | 'completed';
  description: string;
  coverImage: string;
  startDate: string;
  endDate: string;
  eligibility: string;
  rules: string[];
  judgingCriteria: string[];
  prizePool: string;
  prizeDetails: CompetitionPrizeTier[];
  entryInstructions: string[];
  entriesCount: number;
  totalVotes: number;
  winners?: {
    place: string;
    creatorName: string;
    creatorUsername: string;
    videoTitle: string;
    videoId: string;
    prize: string;
  }[];
  isSample?: boolean;
}

export interface CompetitionEntry {
  id: string;
  competitionId: string;
  videoId: string;
  creatorId: string;
  creatorUsername: string;
  creatorName: string;
  creatorAvatar: string;
  videoUrl: string;
  thumbnailUrl?: string;
  title: string;
  caption: string;
  submittedAt: string;
  votesCount: number;
  upvotesCount?: number;
  userVote?: 'up' | null;
  hasVoted?: boolean;
  status: 'approved' | 'pending' | 'flagged';
}

export interface ContentReport {
  id: string;
  targetType: 'video' | 'comment' | 'user';
  targetId: string;
  targetTitle?: string;
  targetCreatorHandle?: string;
  reason: 'prohibited_content' | 'harassment' | 'copyright' | 'dangerous_acts' | 'spam';
  details: string;
  reportedAt: string;
  reporterId?: string;
}

export interface CreatorProfileData {
  id: string;
  username: string;
  displayName: string;
  avatar: string;
  bio: string;
  followersCount: number;
  followingCount: number;
  likesTotal: number;
  isFollowing?: boolean;
  isVerified?: boolean;
  achievements: {
    id: string;
    title: string;
    event: string;
    icon: string;
    date: string;
  }[];
  socialLinks?: {
    instagram?: string;
    youtube?: string;
    twitter?: string;
    website?: string;
  };
}
