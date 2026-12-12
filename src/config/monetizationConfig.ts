// Configurable Creator X Monetization Rules & Requirements
// Supports South Africa (ZAR) and Global (USD) requirements, easily adjustable without rebuilding.

export interface MonetizationTierConfig {
  id: string;
  name: string;
  region: 'ZA' | 'GLOBAL';
  currency: string;
  currencySymbol: string;
  minFollowers: number;
  minViews30Days: number;
  minOriginalVideos: number;
  minAge: number;
  requiresGoodStanding: boolean;
  minWithdrawalAmount: number;
  description: string;
}

export const MONETIZATION_TIERS: Record<string, MonetizationTierConfig> = {
  // South Africa Emerging Creator Partner Tier (Reflecting local market availability in ZA)
  'za_partner': {
    id: 'za_partner',
    name: 'South Africa Partner Program',
    region: 'ZA',
    currency: 'ZAR',
    currencySymbol: 'R',
    minFollowers: 1000,
    minViews30Days: 10000,
    minOriginalVideos: 3,
    minAge: 18,
    requiresGoodStanding: true,
    minWithdrawalAmount: 100.00,
    description: 'Tailored for South African creators across talent, comedy, and music categories with direct EFT bank payout support.'
  },
  // Global Creator Rewards Program (Reflecting standard TikTok Creator Rewards / Creativity Program criteria)
  'global_rewards': {
    id: 'global_rewards',
    name: 'Global Creator Rewards Tier',
    region: 'GLOBAL',
    currency: 'USD',
    currencySymbol: '$',
    minFollowers: 10000,
    minViews30Days: 100000,
    minOriginalVideos: 3,
    minAge: 18,
    requiresGoodStanding: true,
    minWithdrawalAmount: 10.00,
    description: 'International rewards tier for viral creator reach, rewarding original video views over 1 minute.'
  }
};

export const DEFAULT_MONETIZATION_TIER_ID = 'za_partner';
