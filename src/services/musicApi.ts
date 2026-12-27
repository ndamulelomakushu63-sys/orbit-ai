import { CreatorSound } from '../types';
import { isBrowserSupabaseReachable, supabase } from './supabase';

export const MUSIC_GENRE_OPTIONS = [
  'Amapiano',
  'Afrobeats',
  'Hip Hop',
  'R&B',
  'Gospel',
  'House',
  'Dance',
  'Acoustic',
  'Instrumental',
  'Pop',
  'Lo-Fi',
  'Other'
] as const;

export const ALLOWED_AUDIO_MIMES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/ogg',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/aac'
]);

export const ALLOWED_AUDIO_EXTS = new Set(['mp3', 'wav', 'ogg', 'm4a']);
export const MAX_AUDIO_SIZE_BYTES = 25 * 1024 * 1024;
export const MAX_COVER_SIZE_BYTES = 10 * 1024 * 1024;

export function isAuthorizedAdminEmailClient(email?: string | null): boolean {
  if (!email) return false;
  const clean = email.trim().toLowerCase();
  return (
    clean === 'ndamulelomakushu63@gmail.com' ||
    clean === 'ndamulelo@creatorx.app' ||
    clean === 'admin@creatorx.app'
  );
}

export function validateAudioFileClient(file: File): string | null {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const mime = (file.type || '').toLowerCase();
  if (!ALLOWED_AUDIO_MIMES.has(mime) && !ALLOWED_AUDIO_EXTS.has(ext)) {
    return 'Unsupported format. Please select an MP3, WAV, M4A, or OGG audio file.';
  }
  if (file.size <= 0) {
    return 'The selected audio file is empty.';
  }
  if (file.size > MAX_AUDIO_SIZE_BYTES) {
    return 'Audio file must be 25 MB or smaller.';
  }
  return null;
}

export function validateCoverFileClient(file: File): string | null {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const mime = (file.type || '').toLowerCase();
  const validMimes = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
  const validExts = new Set(['jpg', 'jpeg', 'png', 'webp']);
  if (!validMimes.has(mime) && !validExts.has(ext)) {
    return 'Cover artwork must be a JPG, PNG, or WebP image.';
  }
  if (file.size > MAX_COVER_SIZE_BYTES) {
    return 'Cover artwork must be 10 MB or smaller.';
  }
  return null;
}

export function readAudioDurationSeconds(objectUrl: string): Promise<number> {
  return new Promise((resolve) => {
    const audio = document.createElement('audio');
    audio.preload = 'metadata';
    const timer = setTimeout(() => {
      audio.removeAttribute('src');
      resolve(30);
    }, 4000);
    audio.onloadedmetadata = () => {
      clearTimeout(timer);
      const dur = audio.duration && isFinite(audio.duration) ? Math.max(1, Math.round(audio.duration)) : 30;
      audio.removeAttribute('src');
      resolve(dur);
    };
    audio.onerror = () => {
      clearTimeout(timer);
      resolve(30);
    };
    audio.src = objectUrl;
  });
}

async function getRequestHeaders(options?: {
  authToken?: string | null;
  adminPasscode?: string | null;
  extra?: Record<string, string>;
}): Promise<Record<string, string>> {
  const headers: Record<string, string> = { ...(options?.extra || {}) };
  if (options?.adminPasscode) {
    headers['x-admin-passcode'] = options.adminPasscode;
  }

  let token = options?.authToken || '';
  if (!token) {
    try {
      const reachable = await isBrowserSupabaseReachable();
      if (reachable) {
        const { data } = await supabase.auth.getSession();
        if (data?.session?.access_token) {
          token = data.session.access_token;
        }
      }
    } catch {
      // ignore
    }
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

export async function uploadMusicAssetFile(
  file: File,
  purpose: 'audio' | 'cover',
  options?: {
    authToken?: string | null;
    adminPasscode?: string | null;
    onProgress?: (pct: number) => void;
  }
): Promise<{ url: string; mimeType: string; size: number }> {
  const errMsg = purpose === 'audio' ? validateAudioFileClient(file) : validateCoverFileClient(file);
  if (errMsg) {
    throw new Error(errMsg);
  }

  const ext = file.name.split('.').pop()?.toLowerCase() || (purpose === 'audio' ? 'mp3' : 'jpg');
  const canonicalMime =
    file.type ||
    (ext === 'wav'
      ? 'audio/wav'
      : ext === 'ogg'
      ? 'audio/ogg'
      : ext === 'm4a'
      ? 'audio/mp4'
      : purpose === 'audio'
      ? 'audio/mpeg'
      : 'image/jpeg');

  options?.onProgress?.(10);

  // 1. Prefer direct upload to Supabase Storage `creator-music` when browser Supabase is reachable & authenticated
  try {
    const reachable = await isBrowserSupabaseReachable();
    if (reachable) {
      const { data: sessionData } = await supabase.auth.getSession();
      const uid = sessionData?.session?.user?.id;
      if (uid) {
        const uniqueName = `${purpose === 'audio' ? 'music_track' : 'music_cover'}_${Date.now()}_${Math.random()
          .toString(36)
          .slice(2, 8)}.${ext}`;
        const storagePath = `${uid}/${uniqueName}`;
        options?.onProgress?.(35);
        const { error: uploadErr } = await supabase.storage
          .from('creator-music')
          .upload(storagePath, file, {
            contentType: canonicalMime,
            cacheControl: '31536000',
            upsert: false
          });
        if (!uploadErr) {
          const { data: pub } = supabase.storage.from('creator-music').getPublicUrl(storagePath);
          if (pub?.publicUrl) {
            options?.onProgress?.(100);
            return { url: pub.publicUrl, mimeType: canonicalMime, size: file.size };
          }
        }
      }
    }
  } catch {
    // Fallback cleanly to server upload endpoint
  }

  // 2. Upload via backend `/api/music/upload-file` with real XHR upload progress
  const headers = await getRequestHeaders({
    authToken: options?.authToken,
    adminPasscode: options?.adminPasscode
  });

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/music/upload-file', true);
    xhr.withCredentials = true;
    xhr.setRequestHeader('Content-Type', canonicalMime);
    xhr.setRequestHeader('x-file-name', encodeURIComponent(file.name));
    xhr.setRequestHeader('x-upload-purpose', purpose);
    if (headers['Authorization']) {
      xhr.setRequestHeader('Authorization', headers['Authorization']);
    }
    if (headers['x-admin-passcode']) {
      xhr.setRequestHeader('x-admin-passcode', headers['x-admin-passcode']);
    }

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        const pct = Math.min(95, Math.max(10, Math.round((ev.loaded / ev.total) * 95)));
        options?.onProgress?.(pct);
      }
    };

    xhr.onload = () => {
      let data: any = {};
      try {
        data = JSON.parse(xhr.responseText || '{}');
      } catch {
        // ignore
      }
      if (xhr.status >= 200 && xhr.status < 300 && data?.url) {
        options?.onProgress?.(100);
        resolve({
          url: data.url,
          mimeType: data.mimeType || canonicalMime,
          size: data.size || file.size
        });
      } else {
        reject(new Error(data?.error || `Upload failed (${xhr.status}). Please sign in and try again.`));
      }
    };

    xhr.onerror = () => reject(new Error('Network error while uploading file.'));
    xhr.send(file);
  });
}

export interface EpidemicSearchResult {
  tracks: CreatorSound[];
  genres: { genre: string; slug: string; count: number }[];
  moods: { mood: string; slug: string; count: number }[];
  total: number;
  nextOffset: number | null;
}

export class EpidemicApiClientError extends Error {
  code?: string;
  status: number;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'EpidemicApiClientError';
    this.status = status;
    this.code = code;
  }
}

function getAnonymousGuestKey(): string {
  try {
    const key = 'cx_guest_sound_key';
    let existing = window.localStorage.getItem(key);
    if (!existing) {
      existing = `g_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
      window.localStorage.setItem(key, existing);
    }
    return existing;
  } catch {
    return 'creatorx_guest';
  }
}

export async function fetchEpidemicStatus(): Promise<{ configured: boolean; provider: string }> {
  const res = await fetch('/api/music/epidemic/status', {
    credentials: 'same-origin'
  });
  const data = await res.json().catch(() => ({}));
  return {
    configured: Boolean(data?.configured),
    provider: data?.provider || 'epidemic_sound'
  };
}

export async function searchEpidemicMusic(params?: {
  q?: string;
  genre?: string;
  mood?: string;
  sort?: string;
  limit?: number;
  offset?: number;
  authToken?: string | null;
}): Promise<EpidemicSearchResult> {
  const qs = new URLSearchParams();
  if (params?.q?.trim()) qs.set('q', params.q.trim());
  if (params?.genre?.trim() && params.genre !== 'all') qs.set('genre', params.genre.trim());
  if (params?.mood?.trim() && params.mood !== 'all') qs.set('mood', params.mood.trim());
  if (params?.sort?.trim()) qs.set('sort', params.sort.trim());
  if (typeof params?.limit === 'number') qs.set('limit', String(params.limit));
  if (typeof params?.offset === 'number' && params.offset > 0) qs.set('offset', String(params.offset));

  const headers = await getRequestHeaders({
    authToken: params?.authToken,
    extra: { 'x-guest-id': getAnonymousGuestKey() }
  });

  const res = await fetch(`/api/music/epidemic/search?${qs.toString()}`, {
    credentials: 'same-origin',
    headers
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new EpidemicApiClientError(
      data?.error || `Epidemic Sound request failed (${res.status}).`,
      res.status,
      data?.code
    );
  }
  return {
    tracks: Array.isArray(data.tracks) ? data.tracks : [],
    genres: Array.isArray(data.genres) ? data.genres : [],
    moods: Array.isArray(data.moods) ? data.moods : [],
    total: Number(data.total || 0),
    nextOffset: typeof data.nextOffset === 'number' ? data.nextOffset : null
  };
}

export async function fetchMusicCatalogue(params?: {
  q?: string;
  tab?: string;
  genre?: string;
}): Promise<{
  tracks: CreatorSound[];
  genres: { genre: string; count: number }[];
  total: number;
}> {
  const qs = new URLSearchParams();
  if (params?.q?.trim()) qs.set('q', params.q.trim());
  if (params?.tab?.trim()) qs.set('tab', params.tab.trim());
  if (params?.genre?.trim() && params.genre !== 'all') qs.set('genre', params.genre.trim());

  const res = await fetch(`/api/music/catalogue?${qs.toString()}`, {
    credentials: 'same-origin'
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Could not load music library.');
  }
  return {
    tracks: Array.isArray(data.tracks) ? data.tracks : [],
    genres: Array.isArray(data.genres) ? data.genres : [],
    total: Number(data.total || 0)
  };
}

export async function recordSoundUsage(soundId?: string): Promise<void> {
  if (!soundId) return;
  try {
    await fetch('/api/music/usage', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ soundId })
    });
  } catch {
    // non-fatal
  }
}

export async function submitCreatorTrack(
  payload: {
    title: string;
    artist: string;
    genre: string;
    description: string;
    durationSeconds: number;
    audioUrl: string;
    coverUrl?: string;
    mimeType?: string;
    fileSizeBytes?: number;
    rightsConfirmed: boolean;
  },
  authToken?: string | null
): Promise<{ track: CreatorSound; message: string }> {
  const headers = await getRequestHeaders({
    authToken,
    extra: { 'Content-Type': 'application/json' }
  });
  const res = await fetch('/api/music/submit', {
    method: 'POST',
    credentials: 'same-origin',
    headers,
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Failed to submit audio track.');
  }
  return {
    track: data.track,
    message: data.message || 'Track submitted for administrator review.'
  };
}

export async function fetchMyMusicSubmissions(authToken?: string | null): Promise<CreatorSound[]> {
  const headers = await getRequestHeaders({ authToken });
  const res = await fetch('/api/music/my-submissions', {
    credentials: 'same-origin',
    headers
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Could not load submissions.');
  }
  return Array.isArray(data.tracks) ? data.tracks : [];
}

export async function checkAdminMusicAuth(options?: {
  authToken?: string | null;
  adminPasscode?: string | null;
}): Promise<{ authenticated: boolean; isAdmin: boolean; email: string | null }> {
  const headers = await getRequestHeaders(options);
  const res = await fetch('/api/music/admin/me', {
    credentials: 'same-origin',
    headers
  });
  const data = await res.json().catch(() => ({}));
  return {
    authenticated: Boolean(data?.authenticated),
    isAdmin: Boolean(data?.isAdmin),
    email: data?.email || null
  };
}

export async function fetchAdminMusicTracks(options?: {
  status?: string;
  q?: string;
  authToken?: string | null;
  adminPasscode?: string | null;
}): Promise<{
  tracks: CreatorSound[];
  counts: { total: number; approved: number; pending: number; unpublished: number; rejected: number };
}> {
  const qs = new URLSearchParams();
  if (options?.status) qs.set('status', options.status);
  if (options?.q) qs.set('q', options.q);

  const headers = await getRequestHeaders(options);
  const res = await fetch(`/api/music/admin/tracks?${qs.toString()}`, {
    credentials: 'same-origin',
    headers
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Administrator authorization required.');
  }
  return {
    tracks: Array.isArray(data.tracks) ? data.tracks : [],
    counts: data.counts || { total: 0, approved: 0, pending: 0, unpublished: 0, rejected: 0 }
  };
}

export async function adminCreateMusicTrack(
  payload: {
    title: string;
    artist: string;
    genre: string;
    description: string;
    durationSeconds: number;
    audioUrl: string;
    coverUrl?: string;
    mimeType?: string;
    fileSizeBytes?: number;
    isRecommended: boolean;
    publishImmediately: boolean;
  },
  options?: { authToken?: string | null; adminPasscode?: string | null }
): Promise<CreatorSound> {
  const headers = await getRequestHeaders({
    ...options,
    extra: { 'Content-Type': 'application/json' }
  });
  const res = await fetch('/api/music/admin/tracks', {
    method: 'POST',
    credentials: 'same-origin',
    headers,
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Failed to save music track.');
  }
  return data.track;
}

export async function adminUpdateMusicTrack(
  trackId: string,
  payload: Partial<{
    title: string;
    artist: string;
    genre: string;
    description: string;
    durationSeconds: number;
    coverUrl: string | null;
    isRecommended: boolean;
    status: 'pending' | 'approved' | 'unpublished' | 'rejected';
    moderationNote: string;
  }>,
  options?: { authToken?: string | null; adminPasscode?: string | null }
): Promise<CreatorSound> {
  const headers = await getRequestHeaders({
    ...options,
    extra: { 'Content-Type': 'application/json' }
  });
  const res = await fetch(`/api/music/admin/tracks/${encodeURIComponent(trackId)}`, {
    method: 'PATCH',
    credentials: 'same-origin',
    headers,
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Failed to update music track.');
  }
  return data.track;
}

export async function adminDeleteMusicTrack(
  trackId: string,
  options?: { authToken?: string | null; adminPasscode?: string | null }
): Promise<void> {
  const headers = await getRequestHeaders(options);
  const res = await fetch(`/api/music/admin/tracks/${encodeURIComponent(trackId)}`, {
    method: 'DELETE',
    credentials: 'same-origin',
    headers
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Failed to delete music track.');
  }
}

export interface AdminModerationReportRow {
  id: string;
  target_type: 'video' | 'comment' | 'user' | string;
  target_id: string;
  target_title?: string | null;
  target_creator_handle?: string | null;
  reason: string;
  details?: string | null;
  reporter_id?: string | null;
  status?: string | null;
  reported_at?: string | null;
}

export interface AdminModerationVideoRow {
  id: string;
  user_id?: string | null;
  username?: string | null;
  creator_name?: string | null;
  caption?: string | null;
  visibility?: string | null;
  is_sample?: boolean | null;
  created_at?: string | null;
}

export interface AdminSupportTicketRow {
  id: string;
  user_id?: string | null;
  subject: string;
  message: string;
  status?: string | null;
  timestamp?: string | null;
}

export async function fetchAdminModerationQueue(options?: {
  authToken?: string | null;
  adminPasscode?: string | null;
}): Promise<{
  hasServiceRole: boolean;
  warning: string | null;
  reports: AdminModerationReportRow[];
  videos: AdminModerationVideoRow[];
  supportTickets: AdminSupportTicketRow[];
}> {
  const headers = await getRequestHeaders(options);
  const res = await fetch('/api/admin/moderation', {
    credentials: 'same-origin',
    headers
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Administrator authorization required for moderation queue.');
  }
  return {
    hasServiceRole: Boolean(data.hasServiceRole),
    warning: data.warning || null,
    reports: Array.isArray(data.reports) ? data.reports : [],
    videos: Array.isArray(data.videos) ? data.videos : [],
    supportTickets: Array.isArray(data.supportTickets) ? data.supportTickets : []
  };
}

export async function performAdminModerationAction(
  payload: {
    action: 'resolve_report' | 'dismiss_report' | 'remove_video' | 'restore_video' | 'delete_comment' | 'resolve_ticket';
    reportId?: string;
    targetType?: string;
    targetId?: string;
    ticketId?: string;
  },
  options?: { authToken?: string | null; adminPasscode?: string | null }
): Promise<string> {
  const headers = await getRequestHeaders({
    ...options,
    extra: { 'Content-Type': 'application/json' }
  });
  const res = await fetch('/api/admin/moderation', {
    method: 'POST',
    credentials: 'same-origin',
    headers,
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Moderation action failed.');
  }
  return data.message || 'Moderation updated.';
}

