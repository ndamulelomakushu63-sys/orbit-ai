import {
  GuideArticle,
  GuideSection,
  GuideTable,
  hydrateGuideArticle,
  computeGuideWordCount,
  computeReadingTimeMinutes,
  WORDS_PER_MINUTE
} from './guideHelpers';
import { GUIDES_PART_1 } from './guidesPart1';
import { GUIDES_PART_2 } from './guidesPart2';
import { GUIDES_PART_3 } from './guidesPart3';

export type { GuideArticle, GuideSection, GuideTable };
export { computeGuideWordCount, computeReadingTimeMinutes, WORDS_PER_MINUTE };

export const CREATOR_GUIDES: GuideArticle[] = [
  ...GUIDES_PART_1,
  ...GUIDES_PART_2,
  ...GUIDES_PART_3
].map(hydrateGuideArticle);

export function getGuideBySlug(slug: string): GuideArticle | null {
  return CREATOR_GUIDES.find((g) => g.slug === slug) || null;
}

export function getRelatedGuides(guide: GuideArticle, limit = 3): GuideArticle[] {
  const bySlug = new Map(CREATOR_GUIDES.map((g) => [g.slug, g]));
  const picked: GuideArticle[] = [];

  for (const relSlug of guide.relatedSlugs || []) {
    const match = bySlug.get(relSlug);
    if (match && match.slug !== guide.slug && !picked.some((p) => p.slug === match.slug)) {
      picked.push(match);
    }
    if (picked.length >= limit) return picked;
  }

  for (const candidate of CREATOR_GUIDES) {
    if (candidate.slug !== guide.slug && !picked.some((p) => p.slug === candidate.slug)) {
      picked.push(candidate);
    }
    if (picked.length >= limit) break;
  }

  return picked;
}
