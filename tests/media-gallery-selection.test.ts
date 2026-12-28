import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const read = (relPath: string) =>
  fs.readFileSync(path.join(process.cwd(), relPath), 'utf8');

test('deviceMediaCache never persists expired blob: thumbnail URLs to IndexedDB', () => {
  const src = read('src/utils/deviceMediaCache.ts');
  assert.match(
    src,
    /const safePersistedThumbnail\s*=\s*item\.thumbnailUrl\s*&&\s*!item\.thumbnailUrl\.startsWith\('blob:'\)/,
    'cacheDeviceMediaItems must strip session-only blob: thumbnail URLs before IndexedDB put'
  );
  assert.match(
    src,
    /row\.thumbnailUrl\s*&&\s*!row\.thumbnailUrl\.startsWith\('blob:'\)/,
    'loadCachedDeviceMediaItems must ignore stale persisted blob: thumbnail URLs'
  );
  assert.match(src, /captureVideoThumbnailQueued/);
});

test('mediaThumbnail avoids unconditional crossOrigin on blob/content/same-origin and limits concurrency', () => {
  const src = read('src/utils/mediaThumbnail.ts');
  assert.match(src, /function shouldUseAnonymousCors/);
  assert.match(src, /url\.startsWith\('blob:'\)/);
  assert.match(src, /url\.startsWith\('content:'\)/);
  assert.match(src, /MAX_CONCURRENT_CAPTURES\s*=\s*2/);
  assert.match(src, /export function captureVideoThumbnailQueued/);
  assert.match(src, /isCanvasMostlyBlack/);
});

test('creatorxState configures multi-select image/*,video/* input cleanly and avoids impure setState dedup', () => {
  const src = read('src/services/creatorxState.tsx');
  assert.match(src, /'image\/\*,\s*video\/\*'/);
  assert.match(src, /input\.setAttribute\('multiple',\s*''\)/);
  assert.match(src, /input\.setAttribute\('accept',\s*nextAccept\)/);
  assert.doesNotMatch(
    src,
    /ref=\{nativeCreateInputRef\}[\s\S]{0,200}className="sr-only"/,
    'Hidden file input should not rely on sr-only clipping for Android Opera compatibility'
  );
  assert.match(src, /const prevLib = deviceMediaLibraryRef\.current/);
  assert.match(
    src,
    /You can select up to \$\{MAX_CREATE_SELECTED_ITEMS\} photos & videos per post/,
    '10-item selection limit must be surfaced transparently'
  );
});

test('CreateVideoScreen uses consistent sync keys, GalleryMediaThumb fallbacks, and always allows adding more media', () => {
  const src = read('src/screens/creatorx/CreateVideoScreen.tsx');
  assert.match(src, /function buildPendingSyncKey/);
  assert.doesNotMatch(
    src,
    /lastSyncedPendingKeyRef\.current\s*=\s*(next|items)\.map\(\(i\)\s*=>\s*i\.id\)\.join\('\|'\)/,
    'All handlers must use buildPendingSyncKey consistently'
  );
  assert.doesNotMatch(
    src,
    /#t=0\.1/,
    'Gallery grid must not render mass raw <video src="blob:...#t=0.1"> elements'
  );
  assert.match(src, /const GalleryMediaThumb/);
  assert.match(src, /referrerPolicy="no-referrer"/);
  assert.match(src, /onError=/);
  assert.match(src, /Add photos &amp; videos|Add photos & videos/);
  assert.match(src, /id:\s*'all',\s*label:\s*'All'/);
  assert.match(src, /id:\s*'videos',\s*label:\s*'Videos'/);
  assert.match(src, /id:\s*'photos',\s*label:\s*'Photos'/);
  assert.match(src, /aria-label="Open Camera"/);
});

test('MediaEditor clip strip avoids raw video thumbnail elements and handles image errors', () => {
  const src = read('src/components/creatorx/studio/MediaEditor.tsx');
  const stripIdx = src.indexOf('{(clipItems || []).map');
  assert.ok(stripIdx > 0, 'MediaEditor clipItems strip should exist');
  const stripSlice = src.slice(stripIdx, stripIdx + 1800);
  assert.doesNotMatch(stripSlice, /<video\b/);
  assert.match(stripSlice, /onError=/);
});

test('android-creatorx CreateScreen checks media permissions and retains multi-selected assets', () => {
  const src = read('android-creatorx/src/screens/CreateScreen.tsx');
  assert.match(src, /getMediaLibraryPermissionsAsync/);
  assert.match(src, /requestMediaLibraryPermissionsAsync/);
  assert.match(src, /Linking\.openSettings/);
  assert.match(src, /allowsMultipleSelection:\s*true/);
  assert.match(src, /const \[selectedAssets,\s*setSelectedAssets\]/);
  assert.match(src, /selectedAssets\.length/);
});
