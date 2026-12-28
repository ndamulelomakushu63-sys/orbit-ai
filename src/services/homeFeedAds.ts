import { CreatorVideo } from '../types';

export const HOME_FEED_ORGANIC_AD_INTERVAL = 6;

export type HomeFeedItem =
  | {
      kind: 'organic';
      key: string;
      organicIndex: number;
      organicNumber: number;
      video: CreatorVideo;
    }
  | {
      kind: 'ad';
      key: string;
      slotNumber: number;
      afterOrganicCount: number;
      afterVideoId: string;
    };

export interface BuildHomeFeedSequenceOptions {
  /** Number of organic videos displayed before each ad slot (defaults to 6). */
  interval?: number;
  /** Whether in-feed advertising slots are permitted for the current session/consent/route. */
  adsEnabled: boolean;
  /** Ad slot keys that failed to load, were blocked by an ad-blocker, or returned no creative. */
  unavailableSlotKeys?: ReadonlySet<string>;
}

/**
 * Generates deterministic Home Feed slot key anchored to the organic video count.
 * Guarantees that scrolling back and forth or appending paginated videos never shifts
 * earlier ad positions or inserts duplicate ads.
 */
export function buildHomeFeedAdSlotKey(afterOrganicCount: number): string {
  return `home-infeed-ad-after-${afterOrganicCount}`;
}

/**
 * Builds the combined Home Feed sequence from organic videos ONLY:
 * - Displays the first 6 organic videos normally (indices 0..5).
 * - Inserts 1 ad slot after every 6th organic video (6, 12, 18, ...).
 * - Never counts ads toward the organic interval.
 * - Inserts 0 ads when fewer than 6 organic videos are displayed or ads are disabled.
 * - Skips any slot keys marked unavailable (ad-blocker / empty creative) without leaving gaps.
 */
export function buildHomeFeedSequence(
  organicVideos: CreatorVideo[],
  options: BuildHomeFeedSequenceOptions
): HomeFeedItem[] {
  const safeInterval =
    typeof options.interval === 'number' && options.interval >= 1
      ? Math.floor(options.interval)
      : HOME_FEED_ORGANIC_AD_INTERVAL;

  const list = Array.isArray(organicVideos) ? organicVideos : [];
  const sequence: HomeFeedItem[] = [];

  for (let i = 0; i < list.length; i += 1) {
    const video = list[i];
    if (!video || !video.id) continue;

    const organicNumber = i + 1;
    sequence.push({
      kind: 'organic',
      key: `organic-${video.id}`,
      organicIndex: i,
      organicNumber,
      video
    });

    if (
      options.adsEnabled &&
      list.length >= safeInterval &&
      organicNumber % safeInterval === 0
    ) {
      const slotNumber = organicNumber / safeInterval;
      const slotKey = buildHomeFeedAdSlotKey(organicNumber);
      if (!options.unavailableSlotKeys?.has(slotKey)) {
        sequence.push({
          kind: 'ad',
          key: slotKey,
          slotNumber,
          afterOrganicCount: organicNumber,
          afterVideoId: video.id
        });
      }
    }
  }

  return sequence;
}

/**
 * Maps an organic video index (from context / deep-link) to its position in the combined sequence.
 */
export function resolveFeedIndexForOrganicIndex(
  sequence: HomeFeedItem[],
  organicIndex: number
): number {
  if (!Array.isArray(sequence) || sequence.length === 0) return 0;
  const clampedOrganic = Math.max(0, organicIndex);
  const exact = sequence.findIndex(
    (item) => item.kind === 'organic' && item.organicIndex === clampedOrganic
  );
  if (exact !== -1) return exact;

  // Fallback to last organic item if clamped beyond current length
  for (let idx = sequence.length - 1; idx >= 0; idx -= 1) {
    if (sequence[idx].kind === 'organic') return idx;
  }
  return 0;
}

/**
 * Resolves the nearest preceding organic video index for any sequence position
 * (including while paused on an ad slide) so moderation/deep-link state stays accurate.
 */
export function getNearestOrganicIndexForFeedItem(
  sequence: HomeFeedItem[],
  feedIndex: number
): number {
  if (!Array.isArray(sequence) || sequence.length === 0) return 0;
  const clamped = Math.max(0, Math.min(feedIndex, sequence.length - 1));
  const current = sequence[clamped];
  if (current?.kind === 'organic') {
    return current.organicIndex;
  }
  for (let i = clamped - 1; i >= 0; i -= 1) {
    const prev = sequence[i];
    if (prev?.kind === 'organic') return prev.organicIndex;
  }
  return 0;
}
