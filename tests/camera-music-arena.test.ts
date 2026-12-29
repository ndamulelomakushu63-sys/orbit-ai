import test from 'node:test';
import assert from 'node:assert/strict';

import {
  getAdaptiveCameraProfile,
  getAdaptiveRecorderOptions
} from '../src/utils/cameraPermissions.ts';
import {
  clampVolumePercent,
  mixLevelToGain
} from '../src/utils/cameraAudioMixer.ts';
import {
  INITIAL_ARENA_COMPETITIONS,
  INITIAL_COMPETITION_ENTRIES
} from '../src/data/creatorxData.ts';
import {
  GWIJO_COMPETITION_CONFIG,
  GWIJO_COMPETITION_DESCRIPTION,
  GWIJO_COMPETITION_ID,
  GWIJO_COMPETITION_NAME,
  GWIJO_COMPETITION_PRIZE_AMOUNT_ZAR,
  formatCompetitionSchedule,
  hasApprovedCompetitionDates,
  isRemovedMockCompetitionId
} from '../src/data/gwijoCompetition.ts';
import { PUBLIC_SITEMAP_ENTRIES } from '../src/data/seoConfig.ts';

test('adaptive camera profile chooses low tier for low-end Android phones', () => {
  const low = getAdaptiveCameraProfile({
    deviceMemory: 2,
    hardwareConcurrency: 4,
    userAgent: 'Mozilla/5.0 (Linux; Android 8.1.0; Redmi) Chrome/120 Mobile'
  });
  assert.equal(low.tier, 'low');
  assert.equal(low.idealWidth, 640);
  assert.equal(low.idealHeight, 480);
  assert.equal(low.maxFrameRate, 24);
  assert.ok(low.videoBitsPerSecond <= 1_000_000);
  assert.equal(low.recorderTimesliceMs, 1000);
});

test('adaptive camera profile chooses mid tier for standard mobile phones', () => {
  const mid = getAdaptiveCameraProfile({
    deviceMemory: 4,
    hardwareConcurrency: 8,
    userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 6) Chrome/120 Mobile'
  });
  assert.equal(mid.tier, 'mid');
  assert.equal(mid.idealWidth, 1280);
  assert.equal(mid.idealHeight, 720);
  assert.equal(mid.maxFrameRate, 30);
  assert.equal(mid.recorderTimesliceMs, 1000);
});

test('adaptive camera profile chooses high tier for modern desktop browsers', () => {
  const high = getAdaptiveCameraProfile({
    deviceMemory: 8,
    hardwareConcurrency: 8,
    userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Chrome/124'
  });
  assert.equal(high.tier, 'high');
  assert.ok(high.videoBitsPerSecond >= 2_000_000);
  assert.equal(high.recorderTimesliceMs, 1000);
});

test('adaptive recorder options cap bitrates properly with and without audio', () => {
  const low = getAdaptiveCameraProfile({ deviceMemory: 1, hardwareConcurrency: 2, userAgent: 'Android 7 Mobile' });
  const withAudio = getAdaptiveRecorderOptions(true, low);
  assert.equal(withAudio.videoBitsPerSecond, low.videoBitsPerSecond);
  assert.equal(withAudio.audioBitsPerSecond, low.audioBitsPerSecond);

  const videoOnly = getAdaptiveRecorderOptions(false, low);
  assert.equal(videoOnly.videoBitsPerSecond, low.videoBitsPerSecond);
  assert.equal(videoOnly.audioBitsPerSecond, undefined);
});

test('camera audio mixer volume helpers clamp cleanly to [0, 100] and [0, 1]', () => {
  assert.equal(clampVolumePercent(-20), 0);
  assert.equal(clampVolumePercent(145), 100);
  assert.equal(clampVolumePercent(72.6), 73);
  assert.equal(clampVolumePercent(Number.NaN, 80), 80);

  assert.equal(mixLevelToGain(0), 0);
  assert.equal(mixLevelToGain(50), 0.5);
  assert.equal(mixLevelToGain(100), 1);
  assert.equal(mixLevelToGain(150), 1);
  assert.equal(mixLevelToGain(-10), 0);
});

test('all hardcoded mock competitions and entries are removed', () => {
  assert.equal(INITIAL_ARENA_COMPETITIONS.length, 0);
  assert.equal(INITIAL_COMPETITION_ENTRIES.length, 0);
  assert.equal(isRemovedMockCompetitionId('arena-epic-fail-2026'), true);
  assert.equal(isRemovedMockCompetitionId('epic-fail-arena'), true);
  assert.equal(isRemovedMockCompetitionId('arena-star-search-2026'), true);
  assert.equal(isRemovedMockCompetitionId('creator-x-star-search'), true);
  assert.equal(isRemovedMockCompetitionId('arena-dance-clash-2026'), true);
  assert.equal(isRemovedMockCompetitionId(GWIJO_COMPETITION_ID), false);

  const paths = PUBLIC_SITEMAP_ENTRIES.map((e) => e.path);
  assert.equal(paths.includes('/arena/epic-fail-arena'), false);
  assert.equal(paths.includes('/arena/creator-x-star-search'), false);
});

test('GWIJO SONG COMPETITION matches exact required details with single R300 winner and no invented dates', () => {
  assert.equal(GWIJO_COMPETITION_CONFIG.title, GWIJO_COMPETITION_NAME);
  assert.equal(GWIJO_COMPETITION_NAME, 'GWIJO SONG COMPETITION');
  assert.equal(
    GWIJO_COMPETITION_CONFIG.description,
    'Sing your favourite Gwijo song, record yourself and upload your video to the Arena. People vote for their favourite performance. The contestant with the highest number of valid votes wins!'
  );
  assert.equal(GWIJO_COMPETITION_CONFIG.description, GWIJO_COMPETITION_DESCRIPTION);
  assert.equal(GWIJO_COMPETITION_PRIZE_AMOUNT_ZAR, 300);
  assert.equal(GWIJO_COMPETITION_CONFIG.prizeDetails.length, 1);
  assert.equal(GWIJO_COMPETITION_CONFIG.prizeDetails[0].reward, 'R300');
  assert.match(GWIJO_COMPETITION_CONFIG.prizeDetails[0].place, /1st Place/i);
  assert.doesNotMatch(JSON.stringify(GWIJO_COMPETITION_CONFIG.prizeDetails), /2nd Place|3rd Place|Runner Up/i);

  // Dates MUST remain empty until approved by owner
  assert.equal(GWIJO_COMPETITION_CONFIG.startDate, '');
  assert.equal(GWIJO_COMPETITION_CONFIG.endDate, '');
  assert.equal(GWIJO_COMPETITION_CONFIG.status, 'upcoming');
  assert.equal(hasApprovedCompetitionDates(GWIJO_COMPETITION_CONFIG), false);
  assert.equal(formatCompetitionSchedule(GWIJO_COMPETITION_CONFIG), 'Dates to be announced');
  assert.equal(GWIJO_COMPETITION_CONFIG.entriesCount, 0);
  assert.equal(GWIJO_COMPETITION_CONFIG.totalVotes, 0);
});
