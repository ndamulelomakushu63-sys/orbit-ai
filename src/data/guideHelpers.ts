export interface GuideTable {
  caption?: string;
  headers: string[];
  rows: string[][];
}

export interface GuideSection {
  heading: string;
  subheading?: string;
  paragraphs: string[];
  listItems?: string[];
  orderedItems?: string[];
  table?: GuideTable;
  callout?: {
    title: string;
    content: string;
    type: 'tip' | 'warning' | 'framework' | 'note';
  };
}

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
  /** Dynamically computed from actual article word count; never hardcoded arbitrarily. */
  readTime: string;
  wordCount: number;
  summary: string;
  sections: GuideSection[];
  conclusion: string;
  disclaimer?: string;
  keyTakeaways: string[];
  relatedSlugs?: string[];
}

export type GuideArticleInput = Omit<GuideArticle, 'readTime' | 'wordCount'>;

export const WORDS_PER_MINUTE = 220;

export function countTextWords(text: string): number {
  const cleaned = String(text || '').trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

export function computeGuideWordCount(
  guide: Pick<
    GuideArticleInput,
    'title' | 'subtitle' | 'summary' | 'sections' | 'conclusion' | 'disclaimer' | 'keyTakeaways'
  >
): number {
  const parts: string[] = [guide.title, guide.subtitle, guide.summary, guide.conclusion];
  if (guide.disclaimer) parts.push(guide.disclaimer);
  for (const section of guide.sections) {
    parts.push(section.heading);
    if (section.subheading) parts.push(section.subheading);
    parts.push(...section.paragraphs);
    if (section.listItems) parts.push(...section.listItems);
    if (section.orderedItems) parts.push(...section.orderedItems);
    if (section.callout) parts.push(section.callout.title, section.callout.content);
    if (section.table) {
      if (section.table.caption) parts.push(section.table.caption);
      parts.push(...section.table.headers);
      for (const row of section.table.rows) {
        parts.push(...row);
      }
    }
  }
  parts.push(...guide.keyTakeaways);
  return countTextWords(parts.join(' '));
}

export function computeReadingTimeMinutes(wordCount: number): number {
  return Math.max(1, Math.ceil(wordCount / WORDS_PER_MINUTE));
}

export function hydrateGuideArticle(input: GuideArticleInput): GuideArticle {
  const wordCount = computeGuideWordCount(input);
  const minutes = computeReadingTimeMinutes(wordCount);
  return {
    ...input,
    wordCount,
    readTime: `${minutes} min read`
  };
}
