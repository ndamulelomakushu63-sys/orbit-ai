import { PendingCreateMediaItem } from '../services/creatorxState';
import { captureVideoThumbnailQueued } from './mediaThumbnail';

const DB_NAME = 'creatorx_device_media_v1';
const DB_VERSION = 2;
const STORE_NAME = 'recent_media';
const DIR_HANDLE_STORE = 'directory_handles';
const MAX_CACHED_ITEMS = 60;
const MAX_SINGLE_CACHED_BYTES = 35 * 1024 * 1024;

interface StoredMediaRecord {
  key: string; // `${uid}:${id}`
  uid: string;
  id: string;
  name: string;
  type: 'video' | 'image';
  mimeType: string;
  duration?: number;
  thumbnailUrl?: string;
  albumName?: string;
  createdAt: number;
  blob: Blob;
}

interface StoredDirHandleRecord {
  name: string;
  handle: any;
  addedAt: number;
}

const MEDIA_EXT = new Set([
  'mp4',
  'webm',
  'mov',
  'm4v',
  '3gp',
  'mkv',
  'jpg',
  'jpeg',
  'png',
  'webp',
  'gif',
  'avif',
  'heic',
  'heif'
]);

const VIDEO_EXT = new Set(['mp4', 'webm', 'mov', 'm4v', '3gp', 'mkv']);

function openMediaDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'key' });
          store.createIndex('by_uid', 'uid', { unique: false });
        }
        if (!db.objectStoreNames.contains(DIR_HANDLE_STORE)) {
          db.createObjectStore(DIR_HANDLE_STORE, { keyPath: 'name' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function readVideoDurationSafe(url: string): Promise<number> {
  return new Promise((resolve) => {
    const v = document.createElement('video');
    v.preload = 'metadata';
    const timer = setTimeout(() => {
      v.removeAttribute('src');
      resolve(15);
    }, 2200);
    v.onloadedmetadata = () => {
      clearTimeout(timer);
      const dur = v.duration && isFinite(v.duration) ? Math.max(1, Math.round(v.duration)) : 15;
      v.removeAttribute('src');
      resolve(dur);
    };
    v.onerror = () => {
      clearTimeout(timer);
      resolve(15);
    };
    v.src = url;
  });
}

async function filesToPendingMediaItems(
  files: File[],
  albumName: string,
  limit = 60
): Promise<PendingCreateMediaItem[]> {
  const sorted = [...files].sort((a, b) => (b.lastModified || 0) - (a.lastModified || 0)).slice(0, limit);
  const items: PendingCreateMediaItem[] = [];

  for (const file of sorted) {
    const mime = (file.type || '').toLowerCase();
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    const isVideo = mime.startsWith('video/') || VIDEO_EXT.has(ext);
    const url = URL.createObjectURL(file);
    let duration: number | undefined;
    let thumbnailUrl: string | undefined;

    if (isVideo) {
      duration = await readVideoDurationSafe(url);
      try {
        thumbnailUrl = await captureVideoThumbnailQueued(url);
      } catch {
        thumbnailUrl = undefined;
      }
    } else {
      thumbnailUrl = url;
    }

    items.push({
      id: `media-${file.lastModified || Date.now()}-${file.size}-${Math.random().toString(36).slice(2, 6)}`,
      file,
      url,
      type: isVideo ? 'video' : 'image',
      name: file.name,
      duration,
      thumbnailUrl,
      albumName
    });
  }

  return items;
}

export async function cacheDeviceMediaItems(
  uid: string,
  items: PendingCreateMediaItem[]
): Promise<void> {
  const scopeUid = uid || 'guest_local';
  if (items.length === 0) return;
  const db = await openMediaDb();
  if (!db) return;

  try {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (!item?.file || item.file.size === 0 || item.file.size > MAX_SINGLE_CACHED_BYTES) {
        continue;
      }
      const ts =
        item.file.lastModified && item.file.lastModified > 0
          ? item.file.lastModified
          : Date.now() - i;

      const safePersistedThumbnail =
        item.thumbnailUrl && !item.thumbnailUrl.startsWith('blob:')
          ? item.thumbnailUrl
          : undefined;

      const record: StoredMediaRecord = {
        key: `${scopeUid}:${item.id}`,
        uid: scopeUid,
        id: item.id,
        name: item.name,
        type: item.type,
        mimeType: item.file.type || (item.type === 'image' ? 'image/jpeg' : 'video/mp4'),
        duration: item.duration,
        thumbnailUrl: safePersistedThumbnail,
        albumName: item.albumName || 'Recent Media',
        createdAt: ts,
        blob: item.file
      };
      store.put(record);
    }

    const idx = store.index('by_uid');
    const getAllReq = idx.getAll(scopeUid);
    getAllReq.onsuccess = () => {
      const rows = (getAllReq.result || []) as StoredMediaRecord[];
      if (rows.length > MAX_CACHED_ITEMS) {
        rows.sort((a, b) => b.createdAt - a.createdAt);
        for (const oldRow of rows.slice(MAX_CACHED_ITEMS)) {
          store.delete(oldRow.key);
        }
      }
    };
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export async function loadCachedDeviceMediaItems(
  uid: string
): Promise<PendingCreateMediaItem[]> {
  const scopeUid = uid || 'guest_local';
  const db = await openMediaDb();
  if (!db) return [];

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const idx = store.index('by_uid');
      const req = idx.getAll(scopeUid);
      req.onsuccess = async () => {
        const rows = ((req.result || []) as StoredMediaRecord[]).sort(
          (a, b) => b.createdAt - a.createdAt
        );
        const restored: PendingCreateMediaItem[] = [];
        for (const row of rows) {
          const file =
            row.blob instanceof File
              ? row.blob
              : new File([row.blob], row.name || 'media', {
                  type: row.mimeType,
                  lastModified: row.createdAt || Date.now()
                });
          const url = URL.createObjectURL(file);
          // Discard any stale session-only blob: thumbnail URLs persisted by older versions
          let thumbnailUrl =
            row.thumbnailUrl && !row.thumbnailUrl.startsWith('blob:')
              ? row.thumbnailUrl
              : row.type === 'image'
              ? url
              : undefined;
          let duration = row.duration;
          if (row.type === 'video' && !duration) {
            duration = await readVideoDurationSafe(url);
          }
          if (row.type === 'video' && !thumbnailUrl) {
            try {
              thumbnailUrl = await captureVideoThumbnailQueued(url);
            } catch {
              thumbnailUrl = undefined;
            }
          }
          restored.push({
            id: row.id,
            file,
            url,
            type: row.type,
            name: row.name,
            duration,
            thumbnailUrl,
            albumName: row.albumName || 'Recent Media'
          });
        }
        resolve(restored);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

async function savePersistedDirectoryHandle(dirHandle: any): Promise<void> {
  if (!dirHandle?.name) return;
  const db = await openMediaDb();
  if (!db || !db.objectStoreNames.contains(DIR_HANDLE_STORE)) return;
  try {
    const tx = db.transaction(DIR_HANDLE_STORE, 'readwrite');
    tx.objectStore(DIR_HANDLE_STORE).put({
      name: String(dirHandle.name),
      handle: dirHandle,
      addedAt: Date.now()
    } as StoredDirHandleRecord);
  } catch {
    // Ignore non-cloneable handle storage errors
  }
}

async function getSavedDirectoryHandles(): Promise<StoredDirHandleRecord[]> {
  const db = await openMediaDb();
  if (!db || !db.objectStoreNames.contains(DIR_HANDLE_STORE)) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(DIR_HANDLE_STORE, 'readonly');
      const req = tx.objectStore(DIR_HANDLE_STORE).getAll();
      req.onsuccess = () => resolve((req.result || []) as StoredDirHandleRecord[]);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

async function readFilesFromDirectoryHandle(dirHandle: any, maxFiles = 60): Promise<File[]> {
  const files: File[] = [];
  for await (const entry of dirHandle.values()) {
    if (entry.kind !== 'file') continue;
    const ext = String(entry.name || '').split('.').pop()?.toLowerCase() || '';
    if (!MEDIA_EXT.has(ext)) continue;
    try {
      const file: File = await entry.getFile();
      if (file && file.size > 0) {
        files.push(file);
      }
    } catch {
      // skip unreadable file
    }
    if (files.length >= maxFiles) break;
  }
  files.sort((a, b) => (b.lastModified || 0) - (a.lastModified || 0));
  return files;
}

/**
 * Automatically reads photos & videos from previously authorized device folders (where permission remains 'granted').
 */
export async function loadPersistedDirectoryMedia(): Promise<{
  items: PendingCreateMediaItem[];
  pendingPermissionAlbums: string[];
}> {
  const records = await getSavedDirectoryHandles();
  if (records.length === 0) {
    return { items: [], pendingPermissionAlbums: [] };
  }

  const allItems: PendingCreateMediaItem[] = [];
  const pendingPermissionAlbums: string[] = [];

  for (const rec of records) {
    const handle = rec.handle;
    if (!handle || typeof handle.queryPermission !== 'function') continue;
    try {
      const state = await handle.queryPermission({ mode: 'read' });
      if (state === 'granted') {
        const files = await readFilesFromDirectoryHandle(handle, 40);
        const items = await filesToPendingMediaItems(files, rec.name || 'Device Album', 40);
        allItems.push(...items);
      } else if (state === 'prompt') {
        pendingPermissionAlbums.push(rec.name || 'Device Folder');
      }
    } catch {
      // Ignore stale handle errors
    }
  }

  return { items: allItems, pendingPermissionAlbums };
}

/**
 * Re-requests read permission for previously saved device folders when user taps Allow Access.
 */
export async function requestPersistedDirectoryPermissions(): Promise<PendingCreateMediaItem[]> {
  const records = await getSavedDirectoryHandles();
  const loaded: PendingCreateMediaItem[] = [];

  for (const rec of records) {
    const handle = rec.handle;
    if (!handle || typeof handle.requestPermission !== 'function') continue;
    try {
      const state = await handle.requestPermission({ mode: 'read' });
      if (state === 'granted') {
        const files = await readFilesFromDirectoryHandle(handle, 40);
        const items = await filesToPendingMediaItems(files, rec.name || 'Device Album', 40);
        loaded.push(...items);
      }
    } catch {
      // Skip if user cancelled
    }
  }

  return loaded;
}

/**
 * Loads real photos & videos from native Android WebView / Capacitor Media bridges when running on Android.
 * Respects Full & Limited Android media access permissions automatically.
 */
export async function loadNativeAndroidDeviceMedia(limit = 60): Promise<PendingCreateMediaItem[]> {
  if (typeof window === 'undefined') return [];
  const w = window as any;
  const convertSrc = (rawUri: string): string => {
    if (!rawUri) return '';
    if (w.Capacitor?.convertFileSrc && (rawUri.startsWith('file://') || rawUri.startsWith('content://') || rawUri.startsWith('/'))) {
      try {
        return w.Capacitor.convertFileSrc(rawUri);
      } catch {
        return rawUri;
      }
    }
    return rawUri;
  };

  try {
    // 1. Capacitor Community Media / Photo Library plugin
    const capMedia = w.Capacitor?.Plugins?.Media || w.Capacitor?.Plugins?.MediaLibrary;
    if (capMedia) {
      let albumMap = new Map<string, string>();
      if (typeof capMedia.getAlbums === 'function') {
        try {
          const albumsRes = await capMedia.getAlbums();
          const albums = albumsRes?.albums || [];
          for (const a of albums) {
            if (a?.identifier && a?.name) {
              albumMap.set(String(a.identifier), String(a.name));
            }
          }
        } catch {
          // Non-fatal
        }
      }

      if (typeof capMedia.getMedias === 'function') {
        const res = await capMedia.getMedias({
          quantity: limit,
          types: 'all',
          sort: [{ key: 'creationDate', ascending: false }]
        });
        const list = Array.isArray(res?.medias) ? res.medias : [];
        return normalizeNativeRecords(list, albumMap, convertSrc);
      }

      if (typeof capMedia.getAssets === 'function') {
        const res = await capMedia.getAssets({ first: limit, sortBy: ['creationTime'] });
        const list = Array.isArray(res?.assets) ? res.assets : [];
        return normalizeNativeRecords(list, albumMap, convertSrc);
      }
    }

    // 2. Android WebView JavaScript Interface (`window.AndroidBridge`)
    const bridgeFn =
      w.AndroidBridge?.getDeviceMedia ||
      w.AndroidBridge?.getRecentMedia ||
      w.AndroidBridge?.getGalleryMedia;
    if (typeof bridgeFn === 'function') {
      const raw = await Promise.resolve(bridgeFn.call(w.AndroidBridge, limit));
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.items) ? parsed.items : [];
      return normalizeNativeRecords(list, new Map(), convertSrc);
    }
  } catch {
    // Fail gracefully if native bridge returns unexpected shape
  }

  return [];
}

function normalizeNativeRecords(
  records: any[],
  albumMap: Map<string, string>,
  convertSrc: (uri: string) => string
): PendingCreateMediaItem[] {
  const results: PendingCreateMediaItem[] = [];

  for (let i = 0; i < records.length; i++) {
    const rec = records[i];
    if (!rec) continue;
    const rawUrl = String(rec.url || rec.uri || rec.path || rec.fullResolutionPath || rec.identifier || '');
    const url = convertSrc(rawUrl);
    if (!url) continue;

    const mime = String(rec.mimeType || rec.mime || '').toLowerCase();
    const typeHint = String(rec.type || rec.mediaType || '').toLowerCase();
    const isVideo = typeHint === 'video' || mime.startsWith('video/');
    const resolvedType: 'video' | 'image' = isVideo ? 'video' : 'image';
    const ts =
      Number(rec.lastModified || rec.creationTime || rec.dateModified || 0) ||
      (rec.creationDate ? Date.parse(String(rec.creationDate)) : 0) ||
      Date.now() - i * 1000;
    const rawName = String(rec.name || rec.filename || (isVideo ? `video_${i}.mp4` : `photo_${i}.jpg`));
    const thumbRaw = rec.thumbnailUrl || rec.thumbnail || rec.data || (!isVideo ? url : undefined);
    const thumbUrl = thumbRaw ? convertSrc(String(thumbRaw)) : undefined;
    const albumName =
      String(
        rec.albumName ||
          (rec.albumId && albumMap.get(String(rec.albumId))) ||
          (rec.identifier && albumMap.get(String(rec.identifier))) ||
          'Recent Media'
      ) || 'Recent Media';

    results.push({
      id: String(rec.id || rec.identifier || `native-${ts}-${i}`),
      file: new File([], rawName, {
        type: mime || (isVideo ? 'video/mp4' : 'image/jpeg'),
        lastModified: ts
      }),
      url,
      type: resolvedType,
      name: rawName,
      duration: rec.duration ? Math.max(1, Math.round(Number(rec.duration))) : undefined,
      thumbnailUrl: thumbUrl,
      albumName
    });
  }

  return results;
}

export function supportsDirectoryAlbumPicker(): boolean {
  return typeof window !== 'undefined' && typeof (window as any).showDirectoryPicker === 'function';
}

export async function pickDirectoryAlbumMediaFiles(): Promise<{
  albumName: string;
  files: File[];
  cancelled?: boolean;
}> {
  if (!supportsDirectoryAlbumPicker()) {
    throw new Error('Folder album browsing is not supported in this browser.');
  }

  try {
    const dirHandle = await (window as any).showDirectoryPicker({ mode: 'read' });
    await savePersistedDirectoryHandle(dirHandle);
    const files = await readFilesFromDirectoryHandle(dirHandle, 60);
    return {
      albumName: dirHandle.name || 'Device Album',
      files
    };
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      return { albumName: '', files: [], cancelled: true };
    }
    throw err;
  }
}
