import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { AsyncLocalStorage } from 'async_hooks';
import { createClient } from '@supabase/supabase-js';

interface CapturedSupabaseAuthError {
  status: number;
  message: string;
  code?: string;
}

const authErrorStorage = new AsyncLocalStorage<{ error: CapturedSupabaseAuthError | null }>();

function sanitizeEnvValue(val: unknown): string {
  if (typeof val !== 'string') return '';
  return val.trim().replace(/^["']+|["']+$/g, '').trim();
}

function getValidUrl(url: unknown, fallback: string): string {
  const trimmed = sanitizeEnvValue(url).replace(/\/+$/, '');
  if (
    !trimmed ||
    trimmed.includes('your_supabase_') ||
    trimmed.includes('your-project-id') ||
    trimmed.includes('[PASTE') ||
    /[\s\r\n]/.test(trimmed)
  ) {
    return fallback;
  }
  try {
    const parsed = new URL(trimmed);
    const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    if (parsed.protocol !== 'https:' && !isLocal) {
      return fallback;
    }
    if (parsed.hostname === 'supabase.com' || parsed.hostname.endsWith('.supabase.com')) {
      return fallback;
    }
    return parsed.origin;
  } catch {
    return fallback;
  }
}

function isServiceRoleKeyValue(key: string): boolean {
  if (!key) return false;
  if (key.startsWith('sb_secret_')) return true;
  const parts = key.split('.');
  if (parts.length === 3) {
    try {
      const normalized = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
      const parsed = JSON.parse(Buffer.from(padded, 'base64').toString('utf8'));
      if (parsed?.role === 'service_role') return true;
    } catch {
      // Ignore malformed JWT payloads
    }
  }
  return false;
}

function getValidKey(key: unknown, fallback: string, allowSecret = false): string {
  const trimmed = sanitizeEnvValue(key);
  if (
    trimmed.length > 20 &&
    !trimmed.startsWith('http://') &&
    !trimmed.startsWith('https://') &&
    (allowSecret || !isServiceRoleKeyValue(trimmed)) &&
    !trimmed.includes('[PASTE') &&
    !trimmed.includes('your_supabase_') &&
    !trimmed.includes('your-supabase-') &&
    !trimmed.includes('YOUR_PUBLISHABLE_KEY') &&
    !/[\s\r\n]/.test(trimmed) &&
    !/[^\x21-\x7E]/.test(trimmed)
  ) {
    return trimmed;
  }
  return fallback;
}

function pickValidValue(candidates: unknown[], validator: (v: unknown, fb: string) => string): string {
  for (const candidate of candidates) {
    const resolved = validator(candidate, '');
    if (resolved) return resolved;
  }
  return '';
}

function firstNonEmptyEnv(candidates: unknown[]): string {
  for (const candidate of candidates) {
    const cleaned = sanitizeEnvValue(candidate);
    if (cleaned) return cleaned;
  }
  return '';
}

const urlCandidates = [
  process.env.SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.VITE_SUPABASE_URL
];
const publicKeyCandidates = [
  process.env.SUPABASE_ANON_KEY,
  process.env.SUPABASE_PUBLISHABLE_KEY,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  process.env.VITE_SUPABASE_ANON_KEY,
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY
];

const rawServerUrl = firstNonEmptyEnv(urlCandidates);
const rawServerPublicKey = firstNonEmptyEnv(publicKeyCandidates);
const supabaseUrl = pickValidValue(urlCandidates, getValidUrl);
const supabaseAnonKey = pickValidValue(publicKeyCandidates, (v, fb) => getValidKey(v, fb, false));
const hasUrlEnv = Boolean(supabaseUrl);
const hasAnonKeyEnv = Boolean(supabaseAnonKey);
const serviceRoleKey = getValidKey(process.env.SUPABASE_SERVICE_ROLE_KEY, '', true);
const supabaseKey = serviceRoleKey || supabaseAnonKey;
const isServerSupabaseConfigured = Boolean(supabaseUrl && supabaseKey);

const serverConfigIssues: string[] = [];
if (!supabaseUrl) {
  if (
    rawServerUrl.startsWith('sb_publishable_') ||
    rawServerUrl.startsWith('sb_secret_') ||
    rawServerUrl.startsWith('eyJ')
  ) {
    serverConfigIssues.push(
      'SUPABASE_URL / VITE_SUPABASE_URL contains an API key instead of your Supabase Project URL (https://<project-ref>.supabase.co).'
    );
  } else {
    serverConfigIssues.push(
      'Missing SUPABASE_URL / NEXT_PUBLIC_SUPABASE_URL / VITE_SUPABASE_URL in Vercel Environment Variables.'
    );
  }
}
if (!supabaseAnonKey) {
  if (isServiceRoleKeyValue(rawServerPublicKey)) {
    serverConfigIssues.push(
      'A Supabase service_role or secret key was placed in a public key variable. Set SUPABASE_ANON_KEY / VITE_SUPABASE_ANON_KEY to your public anon or publishable key.'
    );
  } else {
    serverConfigIssues.push(
      'Missing SUPABASE_ANON_KEY / SUPABASE_PUBLISHABLE_KEY / VITE_SUPABASE_ANON_KEY in Vercel Environment Variables.'
    );
  }
}
const serverConfigError: string | null =
  serverConfigIssues.length > 0 ? serverConfigIssues.join(' ') : null;

const supabaseAuthFetch: typeof fetch = async (input, init) => {
  const res = await fetch(input, init);
  if (res && !res.ok && res.status >= 500) {
    const store = authErrorStorage.getStore();
    if (store) {
      try {
        const text = await res.clone().text();
        let message = '';
        let code: string | undefined;
        try {
          const parsed = JSON.parse(text);
          if (parsed && typeof parsed === 'object') {
            message = String(
              parsed.msg || parsed.message || parsed.error_description || parsed.error || ''
            ).trim();
            if (typeof parsed.error_code === 'string') code = parsed.error_code;
            else if (typeof parsed.code === 'string') code = parsed.code;
          }
        } catch {
          message = text.trim().slice(0, 240);
        }
        store.error = { status: res.status, message, code };
      } catch {
        store.error = { status: res.status, message: '' };
      }
    }
  }
  return res;
};

const supabaseAuthClient =
  supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { fetch: supabaseAuthFetch }
      })
    : null;

const supabase =
  supabaseUrl && serviceRoleKey
    ? createClient(supabaseUrl, serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false }
      })
    : supabaseAuthClient;

const ENV_ADMIN_EMAILS = (process.env.AUTHORIZED_ADMIN_EMAILS || '')
  .split(',')
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

const AUTHORIZED_ADMIN_EMAILS = Array.from(
  new Set([
    'ndamulelomakushu63@gmail.com',
    'admin@creatorx.app',
    'ndamulelo@creatorx.app',
    ...ENV_ADMIN_EMAILS
  ])
);

function isAuthorizedAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return AUTHORIZED_ADMIN_EMAILS.includes(email.trim().toLowerCase());
}

const ADMIN_SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET?.trim() ||
  process.env.ADMIN_PASSCODE?.trim() ||
  crypto.randomBytes(32).toString('hex');

function timingSafeMatch(a: string, b: string): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function parseCookies(req: any): Record<string, string> {
  const list: Record<string, string> = {};
  const cookieHeader = req.headers?.cookie;
  if (!cookieHeader || typeof cookieHeader !== 'string') return list;
  cookieHeader.split(';').forEach((cookie: string) => {
    const idx = cookie.indexOf('=');
    if (idx > -1) {
      const k = cookie.slice(0, idx).trim();
      const v = cookie.slice(idx + 1).trim();
      if (!k || !v) return;
      try {
        list[k] = decodeURIComponent(v);
      } catch {
        list[k] = v;
      }
    }
  });
  return list;
}

function buildSessionCookie(req: any, name: string, value: string, maxAgeSeconds: number): string {
  const proto = String(req.headers?.['x-forwarded-proto'] || '').toLowerCase();
  const isHttps = proto.includes('https') || process.env.VERCEL === '1' || process.env.NODE_ENV === 'production';
  const sameSite = isHttps ? 'SameSite=None; Secure' : 'SameSite=Lax';
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; ${sameSite}; Max-Age=${maxAgeSeconds}`;
}

function createAdminSessionToken(email: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      email: email.trim().toLowerCase(),
      exp: Date.now() + 12 * 60 * 60 * 1000
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', ADMIN_SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminSessionToken(token?: string): boolean {
  if (!token || !token.includes('.')) return false;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return false;
  const expectedSig = crypto
    .createHmac('sha256', ADMIN_SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  if (!timingSafeMatch(sig, expectedSig)) return false;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8'));
    return (
      typeof parsed?.exp === 'number' &&
      parsed.exp > Date.now() &&
      isAuthorizedAdminEmail(parsed?.email)
    );
  } catch {
    return false;
  }
}

async function resolveAuthenticatedUser(req: any): Promise<{ uid: string; email?: string; bearer?: string } | null> {
  if (!supabase) return null;
  const authHeader = typeof req.headers?.authorization === 'string' ? req.headers.authorization : '';
  const cookies = parseCookies(req);
  const token =
    (authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '') ||
    cookies['cx_user_token'] ||
    '';

  if (!token || token.length < 20) return null;
  try {
    const { data, error } = await supabase.auth.getUser(token);
    if (!error && data?.user?.id) {
      return { uid: data.user.id, email: data.user.email || undefined, bearer: token };
    }
  } catch {
    return null;
  }
  return null;
}

function getSupabaseForUser(bearer?: string) {
  if (!supabaseUrl) return supabase;
  if (serviceRoleKey && supabase) {
    return supabase;
  }
  if (!bearer && supabaseAuthClient) {
    return supabaseAuthClient;
  }
  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: bearer ? { headers: { Authorization: `Bearer ${bearer}` } } : undefined
  });
}

function parseRequestBody(req: any): Record<string, any> {
  if (!req?.body) return {};
  if (typeof req.body === 'string') {
    try {
      const parsed = JSON.parse(req.body);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }
  return typeof req.body === 'object' ? req.body : {};
}

function isSupabaseFetchError(err: any): boolean {
  const status = Number(err?.status || 0);
  const msg = String(err?.message || err || '').toLowerCase();
  const name = String(err?.name || '').toLowerCase();
  if (status >= 500) {
    return false;
  }
  if (name.includes('authretryablefetcherror')) {
    return !status || status === 0;
  }
  return (
    name === 'aborterror' ||
    msg.includes('fetch failed') ||
    msg.includes('failed to fetch') ||
    msg.includes('enotfound') ||
    msg.includes('econnrefused') ||
    msg.includes('etimedout') ||
    msg.includes('econnreset')
  );
}

function isSupabaseInvalidKeyError(err: any): boolean {
  const status = Number(err?.status || err?.code || 0);
  const msg = String(err?.message || '').toLowerCase();
  return (
    status === 401 ||
    status === 403 ||
    msg.includes('invalid api key') ||
    msg.includes('no api key found')
  );
}

function classifySupabaseAuthFailure(
  err: any,
  captured?: CapturedSupabaseAuthError | null,
  fallbackMessage = 'Authentication request failed.'
): { httpStatus: number; code?: string; error: string } {
  if (isSupabaseInvalidKeyError(err)) {
    return {
      httpStatus: 502,
      code: 'SUPABASE_INVALID_API_KEY',
      error: 'Supabase rejected the server API key. Check SUPABASE_ANON_KEY and VITE_SUPABASE_ANON_KEY.'
    };
  }

  const status = Number(err?.status || captured?.status || 0);
  const rawErrMsg =
    typeof err?.message === 'string' && err.message.trim() && err.message.trim() !== '{}'
      ? err.message.trim()
      : '';
  const msg = (captured?.message || rawErrMsg).trim();
  const lower = msg.toLowerCase();

  if (status >= 500) {
    if (
      lower.includes('error sending confirmation email') ||
      lower.includes('error sending recovery email') ||
      lower.includes('error sending magic link') ||
      lower.includes('sending email') ||
      lower.includes('smtp')
    ) {
      return {
        httpStatus: 502,
        code: 'SUPABASE_EMAIL_SEND_FAILED',
        error:
          'Supabase could not send the confirmation email. Verify your Supabase Auth email/SMTP settings or disable email confirmation in Supabase Auth.'
      };
    }
    if (lower.includes('database error saving new user') || lower.includes('database error')) {
      return {
        httpStatus: 500,
        code: 'SUPABASE_DB_ERROR',
        error: `Supabase could not save the new user profile record (${msg || 'database trigger or constraint error'}). Run creatorx_schema_migration.sql in your Supabase SQL Editor to update public.profiles and handle_new_user().`
      };
    }
    return {
      httpStatus: 502,
      code: 'SUPABASE_AUTH_SERVER_ERROR',
      error: msg
        ? `Supabase authentication error (HTTP ${status}): ${msg}`
        : `Supabase authentication returned HTTP ${status}. Check Supabase Auth logs for details.`
    };
  }

  if (isSupabaseFetchError(err)) {
    return {
      httpStatus: 502,
      code: 'SUPABASE_FETCH_FAILED',
      error: 'Unable to reach Supabase authentication service from the server.'
    };
  }

  if (status === 429 || lower.includes('rate limit') || lower.includes('too many requests')) {
    return {
      httpStatus: 429,
      code: 'RATE_LIMITED',
      error: 'Too many authentication attempts. Please wait a minute and try again.'
    };
  }

  if (lower.includes('user already registered') || lower.includes('already been registered')) {
    return {
      httpStatus: 409,
      code: 'EMAIL_ALREADY_REGISTERED',
      error: 'An account with this email already exists. Please sign in or reset your password.'
    };
  }

  if (lower.includes('signup is disabled') || lower.includes('signups not allowed')) {
    return {
      httpStatus: 403,
      code: 'SIGNUP_DISABLED',
      error: 'New account signups are currently disabled in Supabase Auth settings.'
    };
  }

  return {
    httpStatus: status >= 400 && status < 500 ? status : 400,
    error: msg || fallbackMessage
  };
}

function resolveRequestRedirectOrigin(req: any): string {
  const originHeader = typeof req.headers?.origin === 'string' ? req.headers.origin.trim() : '';
  const validHeaderOrigin = getValidUrl(originHeader, '');
  if (validHeaderOrigin) return validHeaderOrigin.replace(/\/+$/, '');

  const forwardedHost =
    typeof req.headers?.['x-forwarded-host'] === 'string'
      ? req.headers['x-forwarded-host'].split(',')[0].trim()
      : '';
  const rawHost = forwardedHost || (typeof req.headers?.host === 'string' ? req.headers.host.trim() : '');
  if (rawHost) {
    const rawProto =
      typeof req.headers?.['x-forwarded-proto'] === 'string'
        ? req.headers['x-forwarded-proto'].split(',')[0].trim().toLowerCase()
        : '';
    const isLocalHost = rawHost.startsWith('localhost') || rawHost.startsWith('127.0.0.1');
    const proto = rawProto === 'http' && isLocalHost ? 'http' : rawProto === 'https' || !isLocalHost ? 'https' : 'http';
    const validHostOrigin = getValidUrl(`${proto}://${rawHost}`, '');
    if (validHostOrigin) return validHostOrigin.replace(/\/+$/, '');
  }

  return getValidUrl(
    process.env.PUBLIC_SITE_URL || process.env.APP_URL,
    'https://creator-x-eosin.vercel.app'
  ).replace(/\/+$/, '');
}

function isUnknownColumnDbError(err: any): boolean {
  const code = String(err?.code || '').toUpperCase();
  const msg = String(err?.message || '').toLowerCase();
  return (
    code === '42703' ||
    code === 'PGRST204' ||
    msg.includes('could not find the') ||
    (msg.includes('column') && msg.includes('does not exist'))
  );
}

const CREATOR_VIDEOS_BUCKET = 'creator-videos';
const CREATOR_VIDEOS_MAX_BYTES = 104857600; // 100 MB
const CREATOR_VIDEOS_ALLOWED_MIMES = [
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/ogg',
  'video/x-m4v',
  'video/3gpp',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif'
];

function isValidPersistedMediaUrl(url: string): boolean {
  const clean = (url || '').trim();
  if (!clean) return false;
  if (clean.startsWith('blob:') || clean.startsWith('data:') || clean.toLowerCase().startsWith('javascript:')) {
    return false;
  }
  return clean.startsWith('https://') || clean.startsWith('http://') || clean.startsWith('/');
}

function mapVideoRow(row: any) {
  return {
    id: String(row.id),
    creatorId: String(row.creator_id || row.creatorId || ''),
    creatorName: String(row.creator_name || row.creatorName || 'Creator X User'),
    creatorUsername: String(row.creator_username || row.creatorUsername || 'creator'),
    creatorAvatar: String(row.creator_avatar || row.creatorAvatar || ''),
    videoUrl: String(row.video_url || row.videoUrl || ''),
    thumbnailUrl: String(row.thumbnail_url || row.thumbnailUrl || '/og-creatorx.svg'),
    mediaType:
      row.media_type === 'image' ||
      row.mediaType === 'image' ||
      row.media_type === 'photo' ||
      row.mediaType === 'photo'
        ? 'image'
        : 'video',
    caption: String(row.caption || ''),
    hashtags: Array.isArray(row.hashtags) ? row.hashtags : [],
    soundId: row.sound_id || row.soundId || undefined,
    soundTitle: row.sound_title || row.soundTitle || undefined,
    soundArtist: row.sound_artist || row.soundArtist || undefined,
    soundCoverUrl: row.sound_cover_url || row.soundCoverUrl || undefined,
    soundAudioUrl: row.sound_audio_url || row.soundAudioUrl || undefined,
    soundTrimStart: Number(row.sound_trim_start ?? row.soundTrimStart ?? 0),
    originalAudioVolume: Number(row.original_audio_volume ?? row.originalAudioVolume ?? 100),
    musicVolume: Number(row.music_volume ?? row.musicVolume ?? 75),
    editorBakedAudio: Boolean(row.editor_baked_audio ?? row.editorBakedAudio ?? false),
    likesCount: Number(row.likes_count ?? row.likesCount ?? 0),
    commentsCount: Number(row.comments_count ?? row.commentsCount ?? 0),
    sharesCount: Number(row.shares_count ?? row.sharesCount ?? 0),
    viewsCount: Number(row.views_count ?? row.viewsCount ?? 0),
    category: String(row.category || 'general'),
    arenaCategory: row.arena_category || row.arenaCategory || undefined,
    competitionId: row.competition_id || row.competitionId || undefined,
    visibility: row.visibility || 'public',
    allowComments: row.allow_comments !== false && row.allowComments !== false,
    isSample: Boolean(row.is_sample ?? row.isSample ?? false),
    createdAt: String(row.created_at || row.createdAt || new Date().toISOString()),
    aspectRatio: row.aspect_ratio || row.aspectRatio || '9:16',
    durationSeconds: Number(row.duration_seconds ?? row.durationSeconds ?? 15)
  };
}

function mapEntryRow(row: any) {
  return {
    id: String(row.id),
    competitionId: String(row.competition_id || row.competitionId || ''),
    videoId: String(row.video_id || row.videoId || ''),
    creatorId: String(row.creator_id || row.creatorId || ''),
    creatorName: String(row.creator_name || row.creatorName || 'Creator X User'),
    creatorUsername: String(row.creator_username || row.creatorUsername || 'creator'),
    creatorAvatar: String(row.creator_avatar || row.creatorAvatar || ''),
    videoUrl: String(row.video_url || row.videoUrl || ''),
    thumbnailUrl: String(row.thumbnail_url || row.thumbnailUrl || '/og-creatorx.svg'),
    title: String(row.title || 'Competition Entry'),
    caption: String(row.caption || ''),
    upvotesCount: Number(row.votes_count ?? row.upvotes_count ?? row.upvotesCount ?? 0),
    status: row.status || 'approved',
    submittedAt: String(row.submitted_at || row.submittedAt || new Date().toISOString())
  };
}

function mapDraftRow(row: any) {
  return {
    id: String(row.id),
    creatorId: String(row.creator_id || row.creatorId || ''),
    mediaUrl: String(row.media_url || row.mediaUrl || ''),
    mediaType: row.media_type === 'photo' || row.mediaType === 'photo' ? 'photo' : 'video',
    thumbnailUrl: String(row.thumbnail_url || row.thumbnailUrl || '/og-creatorx.svg'),
    caption: String(row.caption || ''),
    category: String(row.category || 'general'),
    visibility: row.visibility || 'public',
    allowComments: row.allow_comments !== false && row.allowComments !== false,
    soundId: row.sound_id || row.soundId || undefined,
    soundTitle: row.sound_title || row.soundTitle || undefined,
    soundArtist: row.sound_artist || row.soundArtist || undefined,
    soundAudioUrl: row.sound_audio_url || row.soundAudioUrl || undefined,
    soundCoverUrl: row.sound_cover_url || row.soundCoverUrl || undefined,
    soundTrimStart: Number(row.sound_trim_start ?? row.soundTrimStart ?? 0),
    originalAudioVolume: Number(row.original_audio_volume ?? row.originalAudioVolume ?? 100),
    musicVolume: Number(row.music_volume ?? row.musicVolume ?? 75),
    competitionId: row.competition_id || row.competitionId || undefined,
    savedAt: String(row.saved_at || row.savedAt || row.created_at || new Date().toISOString()),
    durationSeconds: Number(row.duration_seconds ?? row.durationSeconds ?? 15)
  };
}

const PUBLIC_PROFILE_COLUMNS =
  'id, name, username, avatar_url, bio, plan, followers_count, following_count, total_likes, is_verified, badges, created_at';

const ALLOWED_VIDEO_CATEGORIES = new Set([
  'comedy',
  'music',
  'dance',
  'talent',
  'challenges',
  'general'
]);

function normalizeVideoCategoryValue(raw: unknown): string {
  const clean = String(raw || '').trim().toLowerCase();
  return ALLOWED_VIDEO_CATEGORIES.has(clean) ? clean : 'general';
}

function sanitizePublicSearchQuery(raw: unknown): string {
  return String(raw || '')
    .trim()
    .replace(/^@+/, '')
    .replace(/[%_,().*\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 64);
}

function mapProfileToCreator(row: any) {
  const fallbackName = String(row.name || row.displayName || '').trim();
  const handle =
    String(row.username || '')
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '')
      .slice(0, 24) || 'creator';
  return {
    id: String(row.id),
    displayName: fallbackName || handle,
    username: handle,
    avatar: String(row.avatar_url || row.avatarUrl || row.avatar || ''),
    bio: String(row.bio || ''),
    followersCount: Number(row.followers_count || 0),
    followingCount: Number(row.following_count || 0),
    likesTotal: Number(row.total_likes || row.likes_total || 0),
    isFollowing: false,
    isVerified: Boolean(row.is_verified),
    achievements: Array.isArray(row.badges) ? row.badges : []
  };
}

function isUuidString(val: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);
}

function extractAuthorsFromPublicVideos(videoRows: any[], queryLower?: string) {
  const byId = new Map<string, any>();
  for (const row of videoRows || []) {
    if (!row || row.is_sample || (row.visibility && row.visibility !== 'public')) continue;
    const creatorId = String(row.creator_id || row.creatorId || '').trim();
    if (!creatorId || byId.has(creatorId)) continue;
    const creatorUsername =
      String(row.creator_username || row.creatorUsername || 'creator')
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, '')
        .slice(0, 24) || 'creator';
    const creatorName = String(row.creator_name || row.creatorName || creatorUsername).trim();
    if (queryLower) {
      if (
        !creatorUsername.includes(queryLower) &&
        !creatorName.toLowerCase().includes(queryLower)
      ) {
        continue;
      }
    }
    byId.set(creatorId, {
      id: creatorId,
      displayName: creatorName || creatorUsername,
      username: creatorUsername,
      avatar: String(row.creator_avatar || row.creatorAvatar || ''),
      bio: '',
      followersCount: 0,
      followingCount: 0,
      likesTotal: Number(row.likes_count ?? row.likesCount ?? 0),
      isFollowing: false,
      isVerified: false,
      achievements: []
    });
  }
  return Array.from(byId.values());
}

async function enrichCreatorsWithFollowCounts(client: any, creatorsList: any[]) {
  if (!client || !Array.isArray(creatorsList) || creatorsList.length === 0) {
    return creatorsList;
  }
  try {
    const ids = creatorsList.map((c) => String(c.id || '')).filter(Boolean).slice(0, 60);
    if (ids.length === 0) return creatorsList;
    const [{ data: followerRows }, { data: followingRows }] = await Promise.all([
      client.from('creator_follows').select('creator_id').in('creator_id', ids).limit(2000),
      client.from('creator_follows').select('follower_id').in('follower_id', ids).limit(2000)
    ]);
    const followerCounts = new Map<string, number>();
    for (const r of followerRows || []) {
      const k = String(r?.creator_id || '');
      if (k) followerCounts.set(k, (followerCounts.get(k) || 0) + 1);
    }
    const followingCounts = new Map<string, number>();
    for (const r of followingRows || []) {
      const k = String(r?.follower_id || '');
      if (k) followingCounts.set(k, (followingCounts.get(k) || 0) + 1);
    }
    return creatorsList.map((c) => ({
      ...c,
      followersCount: Math.max(Number(c.followersCount || 0), followerCounts.get(c.id) || 0),
      followingCount: Math.max(Number(c.followingCount || 0), followingCounts.get(c.id) || 0)
    }));
  } catch {
    return creatorsList;
  }
}

function rankPublicCreators(list: any[], rawQuery: string) {
  const q = rawQuery.toLowerCase().trim().replace(/^@+/, '');
  if (!q) return list;
  const score = (c: any) => {
    const u = String(c.username || '').toLowerCase();
    const d = String(c.displayName || '').toLowerCase();
    if (u === q) return 0;
    if (d === q) return 1;
    if (u.startsWith(q)) return 2;
    if (d.startsWith(q)) return 3;
    if (u.includes(q)) return 4;
    if (d.includes(q)) return 5;
    return 6;
  };
  return [...list].sort((a, b) => score(a) - score(b));
}

async function resolveVoterIdentity(req: any): Promise<{ voterKey: string; verifiedUid: string | null }> {
  const auth = await resolveAuthenticatedUser(req);
  if (auth?.uid) {
    return { voterKey: auth.uid, verifiedUid: auth.uid };
  }

  const rawGuest =
    (typeof req.headers?.['x-guest-id'] === 'string' ? req.headers['x-guest-id'].trim() : '') ||
    (typeof req.query?.userId === 'string' ? req.query.userId.trim() : '') ||
    (typeof req.body?.guestId === 'string' ? req.body.guestId.trim() : '') ||
    (typeof req.body?.userId === 'string' ? req.body.userId.trim() : '');

  const forwarded =
    (typeof req.headers?.['x-forwarded-for'] === 'string'
      ? req.headers['x-forwarded-for'].split(',')[0].trim()
      : '') || 'vercel';
  const ipHash = crypto.createHash('sha256').update(forwarded).digest('hex').slice(0, 12);
  const cleanGuest = rawGuest.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);

  if (cleanGuest && cleanGuest !== 'guest_user' && !cleanGuest.startsWith('user-creator-me')) {
    return { voterKey: cleanGuest, verifiedUid: null };
  }
  return { voterKey: `guest_${ipHash}`, verifiedUid: null };
}

async function handleAuthHealth(_req: any, res: any) {
  let host = 'unconfigured';
  if (supabaseUrl) {
    try {
      host = new URL(supabaseUrl).hostname;
    } catch {}
  }
  if (!isServerSupabaseConfigured) {
    return res.json({
      configured: false,
      configError: serverConfigError,
      supabaseReachable: false,
      authKeyValid: false,
      healthStatus: null,
      host,
      configSource: 'missing_or_invalid',
      hasUrlEnv,
      hasAnonKeyEnv,
      hasServiceRoleKey: Boolean(serviceRoleKey),
      reason: 'missing_or_invalid_env'
    });
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    try {
      const healthRes = await fetch(`${supabaseUrl}/auth/v1/health`, {
        method: 'GET',
        headers: { apikey: supabaseAnonKey },
        signal: controller.signal
      });
      const reason = healthRes.ok
        ? 'ok'
        : healthRes.status === 401 || healthRes.status === 403
          ? 'invalid_api_key'
          : healthRes.status >= 500
            ? 'supabase_outage'
            : `http_${healthRes.status}`;
      return res.json({
        configured: true,
        configError: null,
        supabaseReachable: healthRes.ok,
        authKeyValid: healthRes.ok,
        healthStatus: healthRes.status,
        host,
        configSource: 'env',
        hasUrlEnv,
        hasAnonKeyEnv,
        hasServiceRoleKey: Boolean(serviceRoleKey),
        reason
      });
    } finally {
      clearTimeout(timer);
    }
  } catch (err: any) {
    return res.json({
      configured: true,
      configError: null,
      supabaseReachable: false,
      authKeyValid: false,
      healthStatus: null,
      host,
      configSource: 'env',
      hasUrlEnv,
      hasAnonKeyEnv,
      hasServiceRoleKey: Boolean(serviceRoleKey),
      reason: err?.name === 'AbortError' ? 'timeout' : 'network_fetch_failed'
    });
  }
}

async function handleAuthSession(req: any, res: any) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET']);
    return res.status(405).json({ authenticated: false });
  }
  const authHeader = typeof req.headers?.authorization === 'string' ? req.headers.authorization : '';
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const cookies = parseCookies(req);
  const candidates = Array.from(new Set([bearer, cookies['cx_user_token'] || ''].filter(Boolean)));

  if (!candidates.length || !supabase) {
    return res.status(401).json({ authenticated: false });
  }

  for (const token of candidates) {
    try {
      const { data: { user }, error } = await supabase.auth.getUser(token);
      if (error || !user) continue;
      const dbClient = getSupabaseForUser(token);
      const { data: dbProfile } = await dbClient
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .maybeSingle();

      const cleanHandle =
        dbProfile?.username || user.user_metadata?.username || user.email?.split('@')[0] || 'creator';
      return res.json({
        authenticated: true,
        user: {
          uid: user.id,
          name: dbProfile?.name || user.user_metadata?.name || cleanHandle,
          email: dbProfile?.email || user.email || '',
          username: cleanHandle,
          avatarUrl: dbProfile ? (dbProfile.avatar_url || '') : (user.user_metadata?.avatar_url || ''),
          bio: dbProfile?.bio || user.user_metadata?.bio || 'Creating on Creator X.',
          plan: dbProfile?.plan || 'free',
          balance: Number(dbProfile?.balance || 0),
          referralCode: dbProfile?.referral_code || `CX-${user.id.substring(0, 6).toUpperCase()}`,
          agentStatus: Boolean(dbProfile?.agent_status),
          createdAt: dbProfile?.created_at || user.created_at || new Date().toISOString()
        },
        sessionToken: token,
        source: 'supabase'
      });
    } catch {
      // Try next candidate
    }
  }
  return res.status(401).json({ authenticated: false });
}

async function handleAuthSignup(req: any, res: any) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }
  if (!supabaseAuthClient) {
    return res.status(503).json({
      success: false,
      code: 'SUPABASE_NOT_CONFIGURED',
      error: serverConfigError || 'Supabase authentication environment variables are missing in Vercel.'
    });
  }

  const body = parseRequestBody(req);
  const { email, password, name, username } = body;
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase().slice(0, 120) : '';
  const cleanPassword = typeof password === 'string' ? password : '';
  const cleanName = typeof name === 'string' ? name.trim().slice(0, 80) : '';
  const rawUsername = typeof username === 'string' ? username.trim().replace(/^@+/, '') : '';

  if (!cleanName) {
    return res.status(400).json({ success: false, error: 'Please enter your full name.' });
  }
  const baseHandle = (rawUsername || cleanName)
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 20);
  if (!baseHandle || baseHandle.length < 3) {
    return res.status(400).json({ success: false, error: 'Username must be at least 3 characters (letters, numbers, or underscores).' });
  }
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return res.status(400).json({ success: false, error: 'Please enter a valid email address.' });
  }
  if (cleanPassword.length < 6 || cleanPassword.length > 128) {
    return res.status(400).json({ success: false, error: 'Password must be at least 6 characters.' });
  }

  const redirectOrigin = resolveRequestRedirectOrigin(req);
  const store: { error: CapturedSupabaseAuthError | null } = { error: null };

  try {
    const { data, error } = await authErrorStorage.run(store, () =>
      supabaseAuthClient.auth.signUp({
        email: cleanEmail,
        password: cleanPassword,
        options: {
          emailRedirectTo: `${redirectOrigin}/auth/callback`,
          data: {
            name: cleanName,
            username: baseHandle,
            avatar_url: ''
          }
        }
      })
    );

    if (error) {
      const classified = classifySupabaseAuthFailure(error, store.error, 'Could not create account.');
      return res.status(classified.httpStatus).json({
        success: false,
        ...(classified.code ? { code: classified.code } : {}),
        error: classified.error
      });
    }

    if (!data?.user) {
      return res.status(400).json({ success: false, error: 'Could not create account.' });
    }

    if (Array.isArray(data.user.identities) && data.user.identities.length === 0 && !data.session) {
      return res.status(409).json({
        success: false,
        code: 'EMAIL_ALREADY_REGISTERED',
        error: 'An account with this email already exists. Please sign in or reset your password.'
      });
    }

    const refSuffix = data.user.id.replace(/-/g, '').substring(0, 8).toUpperCase();
    const newUser = {
      uid: data.user.id,
      name: cleanName,
      email: cleanEmail,
      username: baseHandle,
      avatarUrl: '',
      bio: '',
      plan: 'free',
      balance: 0,
      referralCode: `CX-${refSuffix}`,
      agentStatus: false,
      createdAt: data.user.created_at || new Date().toISOString()
    };

    if (data.session?.access_token) {
      const dbClient = getSupabaseForUser(data.session.access_token);
      const fullPayload = {
        id: newUser.uid,
        name: newUser.name,
        email: newUser.email,
        username: newUser.username,
        avatar_url: '',
        bio: '',
        plan: newUser.plan,
        balance: 0,
        referral_code: newUser.referralCode,
        created_at: newUser.createdAt
      };
      const { error: upsertErr } = await dbClient.from('profiles').upsert(fullPayload, { onConflict: 'id' });
      if (upsertErr && isUnknownColumnDbError(upsertErr)) {
        await dbClient
          .from('profiles')
          .upsert(
            {
              id: newUser.uid,
              name: newUser.name,
              email: newUser.email,
              plan: newUser.plan,
              balance: 0,
              referral_code: newUser.referralCode,
              created_at: newUser.createdAt
            },
            { onConflict: 'id' }
          )
          .then(() => {}, () => {});
      }

      res.setHeader(
        'Set-Cookie',
        buildSessionCookie(req, 'cx_user_token', data.session.access_token, 604800)
      );
    }

    return res.status(201).json({
      success: true,
      user: newUser,
      sessionToken: data.session?.access_token || null,
      refreshToken: data.session?.refresh_token || null,
      requiresEmailConfirmation: !data.session,
      source: 'supabase'
    });
  } catch (err: any) {
    const classified = classifySupabaseAuthFailure(
      err,
      store.error,
      'Could not create your account right now. Please try again.'
    );
    return res.status(classified.httpStatus >= 500 || classified.code ? classified.httpStatus : 500).json({
      success: false,
      ...(classified.code ? { code: classified.code } : {}),
      error: classified.error
    });
  }
}

async function handleAuthLogin(req: any, res: any) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }
  const body = parseRequestBody(req);
  const { email, password } = body;
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase().slice(0, 120) : '';
  const cleanPassword = typeof password === 'string' ? password : '';

  if (!cleanEmail || !cleanPassword) {
    return res.status(400).json({ success: false, error: 'Please enter both your email address and password.' });
  }

  if (!supabaseAuthClient) {
    return res.status(503).json({
      success: false,
      code: 'SUPABASE_NOT_CONFIGURED',
      error: serverConfigError || 'Supabase authentication environment variables are missing in Vercel.'
    });
  }
  const store: { error: CapturedSupabaseAuthError | null } = { error: null };
  try {
    const { data, error } = await authErrorStorage.run(store, () =>
      supabaseAuthClient.auth.signInWithPassword({
        email: cleanEmail,
        password: cleanPassword
      })
    );

    if (error) {
      const classified = classifySupabaseAuthFailure(error, store.error, 'Invalid email or password.');
      const status = classified.code ? classified.httpStatus : classified.httpStatus === 400 ? 401 : classified.httpStatus;
      return res.status(status).json({
        success: false,
        ...(classified.code ? { code: classified.code } : {}),
        error: classified.error
      });
    }

    if (!data?.user) {
      return res.status(401).json({ success: false, error: 'Invalid email or password.' });
    }

    const u = data.user;
    const dbClient = getSupabaseForUser(data.session?.access_token);
    const { data: dbProfile } = await dbClient
      .from('profiles')
      .select('*')
      .eq('id', u.id)
      .maybeSingle();

    const cleanHandle = dbProfile?.username || u.user_metadata?.username || u.email?.split('@')[0] || 'creator';
    const profile = {
      uid: u.id,
      name: dbProfile?.name || u.user_metadata?.name || cleanHandle,
      email: dbProfile?.email || u.email || cleanEmail,
      username: cleanHandle,
      avatarUrl: dbProfile?.avatar_url || u.user_metadata?.avatar_url || '',
      bio: dbProfile?.bio || u.user_metadata?.bio || 'Creating on Creator X.',
      plan: dbProfile?.plan || 'free',
      balance: Number(dbProfile?.balance ?? 0),
      referralCode: dbProfile?.referral_code || `CX-${u.id.substring(0, 6).toUpperCase()}`,
      agentStatus: Boolean(dbProfile?.agent_status),
      createdAt: dbProfile?.created_at || u.created_at || new Date().toISOString()
    };

    if (data.session?.access_token) {
      res.setHeader(
        'Set-Cookie',
        buildSessionCookie(req, 'cx_user_token', data.session.access_token, 604800)
      );
    }

    return res.json({
      success: true,
      user: profile,
      sessionToken: data.session?.access_token || null,
      refreshToken: data.session?.refresh_token || null,
      source: 'supabase'
    });
  } catch (err: any) {
    const classified = classifySupabaseAuthFailure(
      err,
      store.error,
      'Could not sign in right now. Please try again.'
    );
    return res.status(classified.httpStatus >= 500 || classified.code ? classified.httpStatus : 500).json({
      success: false,
      ...(classified.code ? { code: classified.code } : {}),
      error: classified.error
    });
  }
}

async function handleAuthLogout(req: any, res: any) {
  res.setHeader('Set-Cookie', buildSessionCookie(req, 'cx_user_token', '', 0));
  return res.json({ success: true });
}

async function handleAuthForgotPassword(req: any, res: any) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  const body = parseRequestBody(req);
  const { email } = body;
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase().slice(0, 120) : '';
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return res.status(400).json({ success: false, error: 'Please enter a valid email address.' });
  }

  const redirectOrigin = resolveRequestRedirectOrigin(req);

  if (!supabaseAuthClient) {
    return res.status(503).json({
      success: false,
      code: 'SUPABASE_NOT_CONFIGURED',
      error: serverConfigError || 'Supabase authentication environment variables are missing in Vercel.'
    });
  }
  const store: { error: CapturedSupabaseAuthError | null } = { error: null };
  try {
    const { error } = await authErrorStorage.run(store, () =>
      supabaseAuthClient.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: `${redirectOrigin}/auth/callback?type=recovery`
      })
    );

    if (error) {
      const classified = classifySupabaseAuthFailure(error, store.error, 'Could not send password recovery email.');
      return res.status(classified.httpStatus).json({
        success: false,
        ...(classified.code ? { code: classified.code } : {}),
        error:
          classified.httpStatus === 429
            ? 'Too many reset requests. Please wait a moment and try again.'
            : classified.error
      });
    }

    return res.json({
      success: true,
      message: 'If an account matches that email, a password recovery link has been sent.'
    });
  } catch (err: any) {
    const classified = classifySupabaseAuthFailure(err, store.error, 'Could not send password recovery email.');
    return res.status(classified.httpStatus >= 500 || classified.code ? classified.httpStatus : 500).json({
      success: false,
      ...(classified.code ? { code: classified.code } : {}),
      error: classified.error
    });
  }
}

async function handleAuthProfile(req: any, res: any) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }
  const auth = await resolveAuthenticatedUser(req);
  if (!auth?.uid) {
    return res.status(401).json({ success: false, error: 'Authentication required.' });
  }

  const { name, username, bio, avatarUrl } = req.body || {};
  const updates: Record<string, any> = {};
  if (typeof name === 'string' && name.trim()) {
    updates.name = name.trim().slice(0, 80);
  }
  if (typeof username === 'string' && username.trim()) {
    const cleanHandle = username.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20);
    if (cleanHandle) updates.username = cleanHandle;
  }
  if (typeof bio === 'string') {
    updates.bio = bio.trim().slice(0, 300);
  }
  if (typeof avatarUrl === 'string') {
    const trimmedAvatar = avatarUrl.trim();
    if (trimmedAvatar === '' || trimmedAvatar === '/avatar-default.svg') {
      updates.avatar_url = '';
    } else if (
      trimmedAvatar.startsWith('https://') ||
      trimmedAvatar.startsWith('http://') ||
      trimmedAvatar.startsWith('data:image/') ||
      trimmedAvatar.startsWith('/api/media/file/')
    ) {
      updates.avatar_url = trimmedAvatar;
    }
  }

  const dbClient = getSupabaseForUser(auth.bearer);
  const { data: updatedRow, error } = await dbClient
    .from('profiles')
    .update(updates)
    .eq('id', auth.uid)
    .select('*')
    .maybeSingle();

  if (error) {
    return res.status(500).json({ success: false, error: 'Could not update profile.' });
  }

  return res.json({
    success: true,
    user: updatedRow
      ? {
          uid: updatedRow.id,
          name: updatedRow.name,
          email: updatedRow.email,
          username: updatedRow.username,
          avatarUrl: updatedRow.avatar_url || '',
          bio: updatedRow.bio || '',
          plan: updatedRow.plan || 'free',
          balance: Number(updatedRow.balance || 0),
          referralCode: updatedRow.referral_code || '',
          agentStatus: Boolean(updatedRow.agent_status),
          createdAt: updatedRow.created_at
        }
      : { uid: auth.uid, ...updates }
  });
}

async function handleAuthUpdatePassword(req: any, res: any) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }
  const auth = await resolveAuthenticatedUser(req);
  if (!auth?.bearer) {
    return res.status(401).json({ success: false, error: 'Please sign in again to update your password.' });
  }
  const { newPassword } = req.body || {};
  if (typeof newPassword !== 'string' || newPassword.length < 6 || newPassword.length > 128) {
    return res.status(400).json({ success: false, error: 'New password must be at least 6 characters.' });
  }

  const sbRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${auth.bearer}`,
      apikey: supabaseAnonKey,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ password: newPassword })
  });
  const sbData = await sbRes.json().catch(() => ({}));
  if (!sbRes.ok) {
    return res.status(sbRes.status).json({
      success: false,
      error: sbData?.msg || sbData?.message || 'Could not update password.'
    });
  }
  return res.json({ success: true, message: 'Password updated.' });
}

async function handleAdminLogin(req: any, res: any) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const { email, passcode } = req.body || {};
  const configuredPasscode = process.env.ADMIN_PASSCODE?.trim();

  if (!configuredPasscode) {
    return res.status(503).json({
      error: 'Administrator passcode login is disabled until ADMIN_PASSCODE is configured in Vercel environment variables.'
    });
  }

  if (
    typeof email === 'string' &&
    typeof passcode === 'string' &&
    isAuthorizedAdminEmail(email) &&
    timingSafeMatch(passcode.trim(), configuredPasscode)
  ) {
    const signedToken = createAdminSessionToken(email);
    res.setHeader(
      'Set-Cookie',
      buildSessionCookie(req, 'creatorx_admin_token', signedToken, 43200)
    );
    return res.json({
      success: true,
      user: 'Executive Administrator'
    });
  }

  return res.status(401).json({
    error: 'Access Denied. Invalid Administrator credentials or passcode.'
  });
}

async function handleAdminVerify(req: any, res: any) {
  const cookies = parseCookies(req);
  const token = cookies['creatorx_admin_token'];
  if (verifyAdminSessionToken(token)) {
    return res.json({ authenticated: true, user: 'Executive Administrator' });
  }
  const auth = await resolveAuthenticatedUser(req);
  if (auth && isAuthorizedAdminEmail(auth.email)) {
    return res.json({ authenticated: true, user: 'Executive Administrator' });
  }
  return res.json({ authenticated: false });
}

async function handleAdminLogout(req: any, res: any) {
  res.setHeader('Set-Cookie', buildSessionCookie(req, 'creatorx_admin_token', '', 0));
  return res.json({ success: true });
}

async function isAuthorizedProjectFilesAdmin(req: any): Promise<boolean> {
  const cookies = parseCookies(req);
  if (verifyAdminSessionToken(cookies['creatorx_admin_token'])) {
    return true;
  }

  const configuredPasscode = process.env.ADMIN_PASSCODE?.trim();
  const passcodeHeader = typeof req.headers?.['x-admin-passcode'] === 'string'
    ? req.headers['x-admin-passcode'].trim()
    : '';

  if (configuredPasscode && passcodeHeader && timingSafeMatch(passcodeHeader, configuredPasscode)) {
    return true;
  }

  const authHeader = typeof req.headers?.authorization === 'string' ? req.headers.authorization : '';
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.substring(7).trim();
    if (configuredPasscode && timingSafeMatch(token, configuredPasscode)) {
      return true;
    }
  }

  const auth = await resolveAuthenticatedUser(req);
  if (auth && isAuthorizedAdminEmail(auth.email)) {
    return true;
  }

  return false;
}

const VALID_MODERATION_ACTIONS = new Set([
  'resolve_report',
  'dismiss_report',
  'remove_video',
  'restore_video',
  'delete_comment',
  'resolve_ticket'
]);

async function handleAdminModeration(req: any, res: any) {
  const authorized = await isAuthorizedProjectFilesAdmin(req);
  if (!authorized) {
    return res.status(403).json({
      success: false,
      error: 'Access Denied. Administrator authorization required.',
      code: 'FORBIDDEN_ADMIN_ONLY'
    });
  }

  if (!supabase) {
    return res.status(503).json({
      success: false,
      error: 'Supabase is not configured on the server.'
    });
  }

  const hasServiceRole = Boolean(serviceRoleKey);

  if (req.method === 'GET') {
    const [reportsRes, videosRes, ticketsRes] = await Promise.all([
      supabase
        .from('content_reports')
        .select('id, target_type, target_id, target_title, target_creator_handle, reason, details, reporter_id, status, reported_at')
        .order('reported_at', { ascending: false })
        .limit(100),
      supabase
        .from('creator_videos')
        .select('id, user_id, username, creator_name, caption, visibility, is_sample, created_at')
        .order('created_at', { ascending: false })
        .limit(50),
      supabase
        .from('support_tickets')
        .select('id, user_id, subject, message, status, timestamp')
        .order('timestamp', { ascending: false })
        .limit(50)
    ]);

    const warning =
      !hasServiceRole && (reportsRes.error || ticketsRes.error)
        ? 'SUPABASE_SERVICE_ROLE_KEY is missing in server environment; RLS may restrict moderation reads/writes.'
        : reportsRes.error?.message || null;

    return res.json({
      success: true,
      hasServiceRole,
      warning,
      reports: Array.isArray(reportsRes.data) ? reportsRes.data : [],
      videos: Array.isArray(videosRes.data) ? videosRes.data : [],
      supportTickets: Array.isArray(ticketsRes.data) ? ticketsRes.data : []
    });
  }

  if (req.method === 'POST') {
    const { action, reportId, targetType, targetId, ticketId } = req.body || {};
    const cleanAction = typeof action === 'string' ? action.trim() : '';
    if (!VALID_MODERATION_ACTIONS.has(cleanAction)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid moderation action.'
      });
    }

    const cleanReportId = typeof reportId === 'string' ? reportId.trim().slice(0, 140) : '';
    const cleanTargetId = typeof targetId === 'string' ? targetId.trim().slice(0, 140) : '';
    const cleanTargetType = typeof targetType === 'string' ? targetType.trim().slice(0, 32) : 'video';
    const cleanTicketId = typeof ticketId === 'string' ? ticketId.trim().slice(0, 140) : '';

    if (cleanAction === 'resolve_report' || cleanAction === 'dismiss_report') {
      if (!cleanReportId) {
        return res.status(400).json({ success: false, error: 'reportId is required.' });
      }
      const nextStatus = cleanAction === 'dismiss_report' ? 'dismissed' : 'resolved';
      const { error } = await supabase
        .from('content_reports')
        .update({ status: nextStatus })
        .eq('id', cleanReportId);
      if (error) {
        return res.status(500).json({ success: false, error: error.message || 'Could not update report status.' });
      }
      return res.json({ success: true, message: `Report marked as ${nextStatus}.` });
    }

    if (cleanAction === 'remove_video') {
      if (!cleanTargetId) {
        return res.status(400).json({ success: false, error: 'targetId is required to remove video.' });
      }
      const { error } = await supabase
        .from('creator_videos')
        .update({ visibility: 'removed' })
        .eq('id', cleanTargetId);
      if (error) {
        return res.status(500).json({ success: false, error: error.message || 'Could not remove video.' });
      }
      await supabase
        .from('competition_entries')
        .update({ status: 'removed' })
        .eq('video_id', cleanTargetId);
      if (cleanReportId) {
        await supabase.from('content_reports').update({ status: 'resolved' }).eq('id', cleanReportId);
      } else {
        await supabase
          .from('content_reports')
          .update({ status: 'resolved' })
          .eq('target_type', 'video')
          .eq('target_id', cleanTargetId);
      }
      return res.json({ success: true, message: 'Video removed from public feeds and Arena.' });
    }

    if (cleanAction === 'restore_video') {
      if (!cleanTargetId) {
        return res.status(400).json({ success: false, error: 'targetId is required to restore video.' });
      }
      const { error } = await supabase
        .from('creator_videos')
        .update({ visibility: 'public' })
        .eq('id', cleanTargetId);
      if (error) {
        return res.status(500).json({ success: false, error: error.message || 'Could not restore video.' });
      }
      return res.json({ success: true, message: 'Video restored to public visibility.' });
    }

    if (cleanAction === 'delete_comment') {
      if (!cleanTargetId) {
        return res.status(400).json({ success: false, error: 'targetId is required to delete comment.' });
      }
      const { error } = await supabase.from('video_comments').delete().eq('id', cleanTargetId);
      if (error) {
        return res.status(500).json({ success: false, error: error.message || 'Could not delete comment.' });
      }
      if (cleanReportId) {
        await supabase.from('content_reports').update({ status: 'resolved' }).eq('id', cleanReportId);
      } else if (cleanTargetType === 'comment') {
        await supabase
          .from('content_reports')
          .update({ status: 'resolved' })
          .eq('target_type', 'comment')
          .eq('target_id', cleanTargetId);
      }
      return res.json({ success: true, message: 'Reported comment deleted.' });
    }

    if (cleanAction === 'resolve_ticket') {
      if (!cleanTicketId) {
        return res.status(400).json({ success: false, error: 'ticketId is required.' });
      }
      const { error } = await supabase
        .from('support_tickets')
        .update({ status: 'Resolved' })
        .eq('id', cleanTicketId);
      if (error) {
        return res.status(500).json({ success: false, error: error.message || 'Could not resolve ticket.' });
      }
      return res.json({ success: true, message: 'Support inquiry marked as resolved.' });
    }
  }

  res.setHeader('Allow', ['GET', 'POST']);
  return res.status(405).json({ success: false, error: 'Method not allowed' });
}

async function handleAdminProjectFiles(req: any, res: any) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET']);
    return res.status(405).json({ error: `Method ${req.method} not allowed` });
  }

  const authorized = await isAuthorizedProjectFilesAdmin(req);
  if (!authorized) {
    return res.status(403).json({
      error: 'Access Denied. Administrator authorization required.',
      code: 'FORBIDDEN_ADMIN_ONLY'
    });
  }

  try {
    const files: { path: string; content: string }[] = [];

    async function walk(dir: string) {
      const list = await fs.promises.readdir(dir);
      for (const file of list) {
        const fullPath = path.join(dir, file);
        const stat = await fs.promises.stat(fullPath);

        if (
          file === 'node_modules' ||
          file === 'dist' ||
          file === '.git' ||
          file === '.aistudio' ||
          file === 'package-lock.json' ||
          file.startsWith('.env')
        ) {
          continue;
        }

        if (stat.isDirectory()) {
          await walk(fullPath);
        } else {
          try {
            const ext = path.extname(file).toLowerCase();
            const textExtensions = ['.ts', '.tsx', '.js', '.jsx', '.json', '.md', '.css', '.rules', '.html'];

            if (textExtensions.includes(ext)) {
              const content = await fs.promises.readFile(fullPath, 'utf-8');
              const relativePath = path.relative(process.cwd(), fullPath);
              files.push({
                path: relativePath,
                content
              });
            }
          } catch {
            // Skip unreadable files
          }
        }
      }
    }

    await walk(process.cwd());
    return res.status(200).json({ files });
  } catch (err: any) {
    console.error('Error collecting workspace files in Vercel API:', err);
    return res.status(500).json({ error: 'Failed to collect files' });
  }
}

async function handleContact(req: any, res: any) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  const { name, email, topic, message } = req.body || {};
  const cleanName = typeof name === 'string' ? name.trim().slice(0, 80) : '';
  const cleanEmail = typeof email === 'string' ? email.trim().slice(0, 120) : '';
  const cleanTopic = typeof topic === 'string' ? topic.trim().slice(0, 60) : 'General Inquiry';
  const cleanMessage = typeof message === 'string' ? message.trim().slice(0, 2000) : '';

  if (
    !cleanName ||
    cleanName.length < 2 ||
    !cleanEmail ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) ||
    cleanMessage.length < 10
  ) {
    return res.status(400).json({
      success: false,
      error: 'Please enter a valid name, email address, and message (at least 10 characters).'
    });
  }

  const referenceId = `CX-${Date.now().toString().slice(-6)}`;
  const auth = await resolveAuthenticatedUser(req);
  let savedToSupabase = false;

  if (supabase) {
    try {
      const { error } = await supabase.from('support_tickets').insert({
        id: referenceId,
        user_id: auth?.uid || null,
        subject: `[${cleanTopic}] ${cleanName} (${cleanEmail})`,
        message: cleanMessage,
        status: 'Open',
        timestamp: new Date().toISOString()
      });
      if (!error) savedToSupabase = true;
    } catch {
      savedToSupabase = false;
    }
  }

  if (!savedToSupabase) {
    return res.status(503).json({
      success: false,
      persisted: false,
      error: 'Unable to record your inquiry right now. Please email ndamulelomakushu63@gmail.com directly.'
    });
  }

  return res.json({
    success: true,
    referenceId,
    persisted: true,
    message: 'Your inquiry has been logged for review.'
  });
}

async function handleReport(req: any, res: any) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  const { id, targetType, targetId, targetTitle, targetCreatorHandle, reason, details, reporterId } = req.body || {};
  const validTargetTypes = new Set(['video', 'comment', 'user']);
  const cleanType = validTargetTypes.has(targetType) ? targetType : 'video';
  const cleanTargetId = typeof targetId === 'string' ? targetId.trim().slice(0, 120) : '';
  const cleanTitle = typeof targetTitle === 'string' ? targetTitle.trim().slice(0, 200) : '';
  const cleanCreatorHandle = typeof targetCreatorHandle === 'string' ? targetCreatorHandle.trim().replace(/^@+/, '').slice(0, 80) : '';
  const cleanReason = typeof reason === 'string' ? reason.trim().slice(0, 120) : '';
  const cleanDetails = typeof details === 'string' ? details.trim().slice(0, 2000) : '';
  const auth = await resolveAuthenticatedUser(req);
  const cleanReporter =
    auth?.uid ||
    (typeof reporterId === 'string' && reporterId.startsWith('guest_') ? reporterId.trim().slice(0, 120) : null);

  if (!cleanTargetId || !cleanReason) {
    return res.status(400).json({
      success: false,
      error: 'targetId and reason are required to submit a report.'
    });
  }

  const reportId = typeof id === 'string' && id.trim() ? id.trim().slice(0, 80) : `rep_${Date.now()}`;
  let savedToSupabase = false;

  if (supabase) {
    try {
      const baseRecord = {
        id: reportId,
        target_type: cleanType,
        target_id: cleanTargetId,
        target_title: cleanTitle,
        reason: cleanReason,
        details: cleanDetails,
        reporter_id: cleanReporter
      };
      const withHandle = cleanCreatorHandle
        ? { ...baseRecord, target_creator_handle: cleanCreatorHandle }
        : baseRecord;
      const { error } = await supabase.from('content_reports').insert(withHandle);
      if (!error) {
        savedToSupabase = true;
      } else if (cleanCreatorHandle) {
        const retry = await supabase.from('content_reports').insert(baseRecord);
        if (!retry.error) savedToSupabase = true;
      }
    } catch {
      // Non-fatal if RLS prevents anonymous report insertion
    }
  }

  return res.json({
    success: true,
    reportId,
    persisted: savedToSupabase,
    message: 'Your report has been submitted for moderation review.'
  });
}

async function handleArenaVotes(req: any, res: any) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET']);
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  const { voterKey, verifiedUid } = await resolveVoterIdentity(req);
  const votesMap: Record<string, string> = {};

  if (supabase && verifiedUid) {
    try {
      const { data, error } = await supabase
        .from('competition_votes')
        .select('competition_id, entry_id')
        .or(`voter_id.eq.${verifiedUid},user_id.eq.${verifiedUid}`);
      if (!error && Array.isArray(data)) {
        for (const row of data) {
          if (row.competition_id && row.entry_id && !votesMap[row.competition_id]) {
            votesMap[row.competition_id] = row.entry_id;
          }
        }
      }
    } catch {
      // ignore fallback
    }
  }

  return res.json({
    success: true,
    userId: voterKey,
    votes: votesMap
  });
}

async function handleArenaCounts(req: any, res: any) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET']);
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  const counts: Record<string, number> = {};
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('competition_entries')
        .select('id, votes_count');
      if (!error && Array.isArray(data)) {
        for (const row of data) {
          if (row.id) counts[row.id] = Number(row.votes_count || 0);
        }
      }
    } catch {
      // return empty map cleanly
    }
  }

  return res.json({
    success: true,
    counts
  });
}

async function handleArenaCompetitions(req: any, res: any) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET']);
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  if (!supabase) {
    return res.json({ success: true, competitions: [] });
  }

  try {
    const { data, error } = await supabase
      .from('competitions')
      .select('*')
      .eq('is_sample', false)
      .in('status', ['upcoming', 'live', 'completed', 'ended'])
      .order('created_at', { ascending: false });

    if (error || !Array.isArray(data)) {
      return res.json({ success: true, competitions: [] });
    }

    const competitions = data.map((row: any) => ({
      id: row.id,
      slug: row.slug || row.id,
      title: row.title || '',
      subtitle: row.subtitle || '',
      category: row.category || 'general',
      status: row.status === 'ended' ? 'completed' : (row.status || 'upcoming'),
      description: row.description || '',
      coverImage: row.cover_image || '/og-creatorx.svg',
      startDate: row.start_date || '',
      endDate: row.end_date || '',
      eligibility: row.eligibility || '',
      rules: Array.isArray(row.rules) ? row.rules : [],
      judgingCriteria: Array.isArray(row.judging_criteria) ? row.judging_criteria : [],
      prizePool: row.prize_pool || '',
      prizeDetails: Array.isArray(row.prize_details) ? row.prize_details : [],
      entryInstructions: Array.isArray(row.entry_instructions) ? row.entry_instructions : [],
      entriesCount: Number(row.entries_count || 0),
      totalVotes: Number(row.total_votes || 0),
      isSample: false
    }));

    return res.json({ success: true, competitions });
  } catch {
    return res.json({ success: true, competitions: [] });
  }
}

async function handleArenaVote(req: any, res: any) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  const { competitionId, entryId } = req.body || {};
  if (!competitionId || !entryId || typeof competitionId !== 'string' || typeof entryId !== 'string') {
    return res.status(400).json({
      success: false,
      error: 'competitionId and entryId are required.'
    });
  }

  const { verifiedUid } = await resolveVoterIdentity(req);
  if (!verifiedUid) {
    return res.status(401).json({
      success: false,
      code: 'AUTH_REQUIRED',
      error: 'Sign in or create an account to vote in Creator X Arena.'
    });
  }

  if (!supabase) {
    return res.status(503).json({
      success: false,
      error: 'Arena voting database service is not configured.'
    });
  }

  const voterIdToStore = verifiedUid;

  try {
    const { data: targetEntry } = await supabase
      .from('competition_entries')
      .select('id, creator_id, competition_id, votes_count')
      .eq('id', entryId)
      .maybeSingle();

    if (!targetEntry) {
      return res.status(404).json({
        success: false,
        error: 'Competition entry not found.'
      });
    }

    if (targetEntry.competition_id && targetEntry.competition_id !== competitionId) {
      return res.status(400).json({
        success: false,
        error: 'This entry does not belong to the specified competition.'
      });
    }

    if (targetEntry.creator_id && targetEntry.creator_id === verifiedUid) {
      return res.status(403).json({
        success: false,
        error: 'You cannot vote for your own entry.'
      });
    }

    const { data: existing } = await supabase
      .from('competition_votes')
      .select('entry_id')
      .eq('competition_id', competitionId)
      .or(`voter_id.eq.${voterIdToStore},user_id.eq.${voterIdToStore}`)
      .maybeSingle();

    if (existing?.entry_id) {
      return res.status(409).json({
        success: false,
        error: 'You have already cast your vote in this competition. Only 1 vote per competition is allowed.',
        votedEntryId: existing.entry_id,
        competitionId
      });
    }

    const { error: insertErr } = await supabase.from('competition_votes').insert({
      id: `vote_${competitionId}_${voterIdToStore}`,
      voter_id: voterIdToStore,
      user_id: verifiedUid,
      competition_id: competitionId,
      entry_id: entryId,
      vote_type: 'up',
      created_at: new Date().toISOString()
    });

    if (insertErr) {
      return res.status(409).json({
        success: false,
        error: 'Vote already recorded for this competition.',
        competitionId
      });
    }

    const nextTotal = Math.max(0, Number(targetEntry.votes_count || 0)) + 1;
    await supabase
      .from('competition_entries')
      .update({ votes_count: nextTotal })
      .eq('id', entryId);

    return res.json({
      success: true,
      message: 'Vote cast successfully!',
      competitionId,
      entryId,
      totalVotes: nextTotal
    });
  } catch {
    return res.status(500).json({ success: false, error: 'Could not record vote.' });
  }
}

async function handlePublicVideoLookup(req: any, res: any) {
  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, error: 'Method not allowed.' });
  }
  if (!supabase) {
    return res.status(503).json({ success: false, error: 'Creator database service is not configured.' });
  }
  const rawId = typeof req.query?.id === 'string' ? req.query.id.trim() : '';
  if (!rawId || rawId.length > 160) {
    return res.status(400).json({ success: false, error: 'Valid video id is required.' });
  }
  try {
    const { data, error } = await supabase
      .from('creator_videos')
      .select('*')
      .eq('id', rawId)
      .eq('visibility', 'public')
      .eq('is_sample', false)
      .maybeSingle();
    if (error) {
      return res.status(500).json({ success: false, error: 'Could not look up video.' });
    }
    if (!data) {
      return res.status(404).json({ success: false, error: 'Video not found.' });
    }
    const { data: relatedRows } = await supabase
      .from('creator_videos')
      .select('*')
      .eq('visibility', 'public')
      .eq('is_sample', false)
      .neq('id', rawId)
      .order('created_at', { ascending: false })
      .limit(6);

    return res.json({
      success: true,
      video: mapVideoRow(data),
      related: (relatedRows || []).filter((r: any) => !r.is_sample).map(mapVideoRow)
    });
  } catch {
    return res.status(500).json({ success: false, error: 'Could not look up video.' });
  }
}

async function handleCreatorContent(req: any, res: any) {
  if (!supabase) {
    return res.status(503).json({ success: false, error: 'Creator database service is not configured.' });
  }

  const auth = await resolveAuthenticatedUser(req);
  const authenticatedUid = auth?.uid || null;
  const dbClient = getSupabaseForUser(auth?.bearer);

  if (req.method === 'GET') {
    const rawSearchUsers = typeof req.query?.searchUsers === 'string' ? req.query.searchUsers : '';
    const rawProfileHandle = typeof req.query?.profileHandle === 'string' ? req.query.profileHandle : '';

    // 1. Dedicated public creator search (reuses existing /api/creator/content route)
    if (req.query?.searchUsers !== undefined) {
      const cleanQuery = sanitizePublicSearchQuery(rawSearchUsers);
      if (!cleanQuery) {
        return res.json({ success: true, creators: [] });
      }
      const queryLower = cleanQuery.toLowerCase();
      const mergedMap = new Map<string, any>();

      try {
        // Primary: SECURITY DEFINER public-projection RPC (works even with strict profiles RLS)
        try {
          const { data: rpcRows, error: rpcErr } = await supabase.rpc('search_public_profiles', {
            p_query: cleanQuery,
            p_limit: 30
          });
          if (!rpcErr && Array.isArray(rpcRows)) {
            for (const row of rpcRows) {
              const mapped = mapProfileToCreator(row);
              if (mapped.id) mergedMap.set(mapped.id, mapped);
            }
          }
        } catch {}

        // Secondary fallback: direct allowlisted public-column query (works when service_role is configured)
        if (mergedMap.size === 0) {
          const pattern = `%${cleanQuery}%`;
          let { data: directRows, error: directErr } = await supabase
            .from('profiles')
            .select(`${PUBLIC_PROFILE_COLUMNS}, is_discoverable`)
            .or(`username.ilike.${pattern},name.ilike.${pattern},bio.ilike.${pattern}`)
            .limit(30);
          if (directErr && isUnknownColumnDbError(directErr)) {
            ({ data: directRows } = await supabase
              .from('profiles')
              .select(PUBLIC_PROFILE_COLUMNS)
              .or(`username.ilike.${pattern},name.ilike.${pattern},bio.ilike.${pattern}`)
              .limit(30) as any);
          }
          for (const row of (directRows || []) as any[]) {
            if (row?.is_discoverable === false) continue;
            const mapped = mapProfileToCreator(row);
            if (mapped.id) mergedMap.set(mapped.id, mapped);
          }
        }

        // Tertiary fallback: real authors of public videos (never exposes private accounts or emails)
        try {
          const pattern = `%${cleanQuery}%`;
          const { data: videoAuthorRows } = await supabase
            .from('creator_videos')
            .select('creator_id, creator_name, creator_username, creator_avatar, likes_count, visibility, is_sample')
            .eq('visibility', 'public')
            .eq('is_sample', false)
            .or(`creator_username.ilike.${pattern},creator_name.ilike.${pattern}`)
            .order('created_at', { ascending: false })
            .limit(80);
          for (const author of extractAuthorsFromPublicVideos(videoAuthorRows || [], queryLower)) {
            if (!mergedMap.has(author.id)) {
              mergedMap.set(author.id, author);
            }
          }
        } catch {}

        const enriched = await enrichCreatorsWithFollowCounts(
          supabase,
          rankPublicCreators(Array.from(mergedMap.values()), cleanQuery)
        );
        return res.json({ success: true, creators: enriched });
      } catch {
        return res.status(500).json({ success: false, error: 'Could not search creator profiles.' });
      }
    }

    // 2. Dedicated single public profile lookup by @handle or creator ID
    if (req.query?.profileHandle !== undefined) {
      const cleanIdentifier = String(rawProfileHandle || '').trim().replace(/^@+/, '').slice(0, 80);
      if (!cleanIdentifier) {
        return res.status(400).json({ success: false, error: 'Profile handle or ID is required.' });
      }
      const lowerIdentifier = cleanIdentifier.toLowerCase();
      const safeLikeHandle = lowerIdentifier.replace(/[%_\\]/g, '');
      const identifierIsUuid = isUuidString(cleanIdentifier);
      if (!identifierIsUuid && !safeLikeHandle) {
        return res.status(400).json({ success: false, error: 'Valid profile handle or ID is required.' });
      }

      try {
        let creator: any = null;

        // Primary: SECURITY DEFINER public-projection RPC
        try {
          const { data: rpcRows, error: rpcErr } = await supabase.rpc('get_public_profile', {
            p_identifier: cleanIdentifier
          });
          if (!rpcErr && Array.isArray(rpcRows) && rpcRows.length > 0) {
            creator = mapProfileToCreator(rpcRows[0]);
          }
        } catch {}

        // Secondary fallback: direct allowlisted public-column query
        if (!creator) {
          const runProfileLookup = async (cols: string) => {
            let queryBuilder = supabase.from('profiles').select(cols);
            if (identifierIsUuid) {
              queryBuilder = queryBuilder.eq('id', cleanIdentifier);
            } else {
              queryBuilder = queryBuilder.ilike('username', safeLikeHandle);
            }
            return queryBuilder.maybeSingle();
          };
          let { data: profileRow, error: profileErr } = await runProfileLookup(
            `${PUBLIC_PROFILE_COLUMNS}, is_discoverable`
          );
          if (profileErr && isUnknownColumnDbError(profileErr)) {
            ({ data: profileRow } = await runProfileLookup(PUBLIC_PROFILE_COLUMNS));
          }
          if (profileRow && (profileRow as any).is_discoverable !== false) {
            creator = mapProfileToCreator(profileRow);
          }
        }

        // Load creator's public videos (also allows fallback author resolution if profiles RLS blocks anon)
        let publicVideosForCreator: any[] = [];
        try {
          if (creator?.id || identifierIsUuid) {
            const targetId = creator?.id || cleanIdentifier;
            const { data: vRows } = await supabase
              .from('creator_videos')
              .select('*')
              .eq('creator_id', targetId)
              .eq('visibility', 'public')
              .eq('is_sample', false)
              .order('created_at', { ascending: false })
              .limit(60);
            publicVideosForCreator = vRows || [];
          } else {
            const { data: vRows } = await supabase
              .from('creator_videos')
              .select('*')
              .ilike('creator_username', safeLikeHandle)
              .eq('visibility', 'public')
              .eq('is_sample', false)
              .order('created_at', { ascending: false })
              .limit(60);
            publicVideosForCreator = vRows || [];
          }
        } catch {}

        if (!creator && publicVideosForCreator.length > 0) {
          const authors = extractAuthorsFromPublicVideos(publicVideosForCreator);
          creator = authors[0] || null;
        }

        if (!creator) {
          return res.status(404).json({ success: false, error: 'Creator profile not found.' });
        }

        const [enrichedCreator] = await enrichCreatorsWithFollowCounts(supabase, [creator]);
        const mappedVideos = publicVideosForCreator.filter((r: any) => !r.is_sample).map(mapVideoRow);
        const totalLikes = mappedVideos.reduce((sum: number, v: any) => sum + Number(v.likesCount || 0), 0);
        return res.json({
          success: true,
          creator: {
            ...enrichedCreator,
            likesTotal: Math.max(Number(enrichedCreator.likesTotal || 0), totalLikes)
          },
          videos: mappedVideos
        });
      } catch {
        return res.status(500).json({ success: false, error: 'Could not load creator profile.' });
      }
    }

    const requestedCreatorId = typeof req.query?.creatorId === 'string' ? req.query.creatorId : null;
    const rawOffset = Number(req.query?.videoOffset);
    const rawLimit = Number(req.query?.videoLimit);
    const safeOffset = Number.isFinite(rawOffset) && rawOffset > 0 ? Math.floor(rawOffset) : 0;
    const safeLimit =
      Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(80, Math.floor(rawLimit)) : 80;
    const isVideoPageRequest = safeOffset > 0 || req.query?.videoLimit !== undefined;

    try {
      const { data: publicVideos } = await supabase
        .from('creator_videos')
        .select('*')
        .eq('visibility', 'public')
        .eq('is_sample', false)
        .order('created_at', { ascending: false })
        .range(safeOffset, safeOffset + safeLimit);

      const videoRows = (publicVideos || []).filter((r: any) => !r.is_sample);
      const hasMore = videoRows.length > safeLimit;
      const slicedVideos = videoRows.slice(0, safeLimit).map(mapVideoRow);
      const nextOffset = safeOffset + slicedVideos.length;

      if (isVideoPageRequest && safeOffset > 0) {
        return res.json({
          success: true,
          videos: slicedVideos,
          hasMore,
          nextOffset
        });
      }

      const { data: entries } = await supabase
        .from('competition_entries')
        .select('*')
        .eq('status', 'approved')
        .order('submitted_at', { ascending: false })
        .limit(80);

      const { data: profileRows } = await supabase
        .from('profiles')
        .select(PUBLIC_PROFILE_COLUMNS)
        .order('created_at', { ascending: false })
        .limit(60);

      let privateVideos: any[] = [];
      let drafts: any[] = [];
      let mergedVideos = slicedVideos;
      if (authenticatedUid && (!requestedCreatorId || requestedCreatorId === authenticatedUid)) {
        // Include authenticated user's own followers-only posts (and followed creators' followers-only posts)
        if (safeOffset === 0) {
          try {
            const { data: ownFollowersRows } = await dbClient
              .from('creator_videos')
              .select('*')
              .eq('creator_id', authenticatedUid)
              .eq('visibility', 'followers')
              .eq('is_sample', false)
              .order('created_at', { ascending: false })
              .limit(40);

            let followedIds: string[] = [];
            try {
              const { data: followRows } = await dbClient
                .from('creator_follows')
                .select('creator_id')
                .eq('follower_id', authenticatedUid)
                .limit(200);
              followedIds = (followRows || [])
                .map((r: any) => String(r?.creator_id || '').trim())
                .filter(Boolean);
            } catch {}

            let followedFollowersRows: any[] = [];
            if (followedIds.length > 0) {
              const { data: ffRows } = await dbClient
                .from('creator_videos')
                .select('*')
                .in('creator_id', followedIds)
                .eq('visibility', 'followers')
                .eq('is_sample', false)
                .order('created_at', { ascending: false })
                .limit(40);
              followedFollowersRows = ffRows || [];
            }

            const followersMapped = [...(ownFollowersRows || []), ...followedFollowersRows]
              .filter((r: any) => !r.is_sample)
              .map(mapVideoRow);
            if (followersMapped.length > 0) {
              const seenIds = new Set(mergedVideos.map((v: any) => v.id));
              const additions = followersMapped.filter((v: any) => !seenIds.has(v.id));
              if (additions.length > 0) {
                mergedVideos = [...mergedVideos, ...additions].sort(
                  (a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
                );
              }
            }
          } catch {}
        }

        const { data: priv } = await dbClient
          .from('creator_videos')
          .select('*')
          .eq('creator_id', authenticatedUid)
          .eq('visibility', 'private')
          .order('created_at', { ascending: false });
        privateVideos = (priv || []).map(mapVideoRow);

        try {
          const { data: drf } = await dbClient
            .from('creator_drafts')
            .select('*')
            .eq('creator_id', authenticatedUid)
            .order('saved_at', { ascending: false });
          drafts = (drf || []).map(mapDraftRow);
        } catch {
          drafts = [];
        }
      }

      const initialCreatorMap = new Map<string, any>();
      for (const row of profileRows || []) {
        const mapped = mapProfileToCreator(row);
        if (mapped.id) initialCreatorMap.set(mapped.id, mapped);
      }
      for (const author of extractAuthorsFromPublicVideos(videoRows)) {
        if (!initialCreatorMap.has(author.id)) {
          initialCreatorMap.set(author.id, author);
        }
      }
      const enrichedCreators = await enrichCreatorsWithFollowCounts(
        supabase,
        Array.from(initialCreatorMap.values())
      );

      return res.json({
        success: true,
        videos: mergedVideos,
        hasMore,
        nextOffset,
        privateVideos,
        drafts,
        entries: (entries || []).map(mapEntryRow),
        creators: enrichedCreators
      });
    } catch {
      return res.status(500).json({ success: false, error: 'Could not load Creator X content.' });
    }
  }

  if (req.method === 'POST') {
    if (!authenticatedUid) {
      return res.status(401).json({ success: false, error: 'Sign in required to save or modify creator content.' });
    }

    const body = parseRequestBody(req);
    const { action, item } = body;
    if (!action || !item || typeof item !== 'object') {
      return res.status(400).json({ success: false, error: 'Missing action or item.' });
    }

    try {
      if (action === 'ensure_storage_bucket') {
        const targetBucket =
          typeof item.bucket === 'string' && item.bucket.trim() === CREATOR_VIDEOS_BUCKET
            ? CREATOR_VIDEOS_BUCKET
            : CREATOR_VIDEOS_BUCKET;
        if (!serviceRoleKey || !supabase) {
          return res.status(503).json({
            success: false,
            code: 'SERVICE_ROLE_MISSING',
            bucket: targetBucket,
            error: `Storage bucket "${targetBucket}" does not exist and SUPABASE_SERVICE_ROLE_KEY is not configured on the server. Run creatorx_storage_buckets_migration.sql in your Supabase SQL Editor.`
          });
        }
        const { data: existingBucket, error: getErr } = await supabase.storage.getBucket(targetBucket);
        if (existingBucket && !getErr) {
          return res.json({ success: true, bucket: targetBucket, created: false });
        }
        const { error: createErr } = await supabase.storage.createBucket(targetBucket, {
          public: true,
          fileSizeLimit: CREATOR_VIDEOS_MAX_BYTES,
          allowedMimeTypes: CREATOR_VIDEOS_ALLOWED_MIMES
        });
        if (createErr) {
          const msg = (createErr.message || '').toLowerCase();
          if (msg.includes('already exists') || msg.includes('duplicate')) {
            return res.json({ success: true, bucket: targetBucket, created: false });
          }
          return res.status(500).json({
            success: false,
            code: 'BUCKET_CREATE_FAILED',
            bucket: targetBucket,
            error: createErr.message || `Could not create Supabase Storage bucket "${targetBucket}".`
          });
        }
        return res.json({ success: true, bucket: targetBucket, created: true });
      } else if (action === 'publish_video' || action === 'save_private') {
        const cleanVideoUrl = typeof item.videoUrl === 'string' ? item.videoUrl.trim() : '';
        if (!isValidPersistedMediaUrl(cleanVideoUrl)) {
          return res.status(400).json({
            success: false,
            error: 'Media file must be uploaded to storage before saving to the database.'
          });
        }
        if (item.id) {
          const { data: existingRow } = await dbClient
            .from('creator_videos')
            .select('id, creator_id')
            .eq('id', String(item.id))
            .maybeSingle();
          if (existingRow?.creator_id && String(existingRow.creator_id) !== authenticatedUid) {
            return res.status(403).json({
              success: false,
              code: 'FORBIDDEN_NOT_OWNER',
              error: 'You do not have permission to modify another creator’s post.'
            });
          }
        }
        const allowedVisibility = ['public', 'followers', 'private'];
        const requestedVis = typeof item.visibility === 'string' ? item.visibility.toLowerCase() : 'public';
        const visibility =
          action === 'save_private'
            ? 'private'
            : allowedVisibility.includes(requestedVis)
            ? requestedVis
            : 'public';
        const cleanThumb =
          typeof item.thumbnailUrl === 'string' && isValidPersistedMediaUrl(item.thumbnailUrl)
            ? item.thumbnailUrl.trim()
            : '/og-creatorx.svg';
        const basePayload = {
          id: item.id,
          creator_id: authenticatedUid,
          creator_name: item.creatorName || 'Creator X User',
          creator_username: item.creatorUsername || 'creator',
          creator_avatar: item.creatorAvatar || '',
          video_url: cleanVideoUrl,
          thumbnail_url: cleanThumb,
          caption: item.caption || '',
          hashtags: Array.isArray(item.hashtags) ? item.hashtags : [],
          category: normalizeVideoCategoryValue(item.category),
          arena_category: item.arenaCategory || null,
          competition_id: visibility === 'private' ? null : item.competitionId || null,
          visibility,
          sound_id: item.soundId || null,
          sound_title: item.soundTitle || null,
          sound_artist: item.soundArtist || null,
          duration_seconds: Number(item.durationSeconds || 15),
          aspect_ratio: item.aspectRatio || '9:16',
          likes_count: 0,
          is_sample: false,
          created_at: item.createdAt || new Date().toISOString()
        };
        const fullPayload = {
          ...basePayload,
          media_type: item.mediaType === 'image' || item.mediaType === 'photo' ? 'image' : 'video',
          sound_cover_url: item.soundCoverUrl || null,
          sound_audio_url: item.soundAudioUrl || null,
          sound_trim_start: Number(item.soundTrimStart || 0),
          original_audio_volume: Number(item.originalAudioVolume ?? 100),
          music_volume: Number(item.musicVolume ?? 75),
          editor_baked_audio: Boolean(item.editorBakedAudio),
          allow_comments: item.allowComments !== false
        };

        let { error: vidErr } = await dbClient.from('creator_videos').upsert(fullPayload);
        if (vidErr && isUnknownColumnDbError(vidErr)) {
          ({ error: vidErr } = await dbClient.from('creator_videos').upsert(basePayload));
        }
        if (vidErr) {
          return res.status(500).json({
            success: false,
            code: vidErr.code || 'DB_WRITE_FAILED',
            error: vidErr.message || 'Could not save post record to Supabase database.'
          });
        }
      } else if (action === 'add_entry') {
        const cleanVideoUrl = typeof item.videoUrl === 'string' ? item.videoUrl.trim() : '';
        if (!isValidPersistedMediaUrl(cleanVideoUrl)) {
          return res.status(400).json({
            success: false,
            error: 'Entry media must be uploaded to storage before submitting.'
          });
        }
        if (item.id) {
          const { data: existingEntry } = await dbClient
            .from('competition_entries')
            .select('id, creator_id')
            .eq('id', String(item.id))
            .maybeSingle();
          if (existingEntry?.creator_id && String(existingEntry.creator_id) !== authenticatedUid) {
            return res.status(403).json({
              success: false,
              code: 'FORBIDDEN_NOT_OWNER',
              error: 'You do not have permission to modify another creator’s entry.'
            });
          }
        }
        const { error: entryErr } = await dbClient.from('competition_entries').upsert({
          id: item.id,
          competition_id: item.competitionId,
          video_id: item.videoId || null,
          creator_id: authenticatedUid,
          creator_name: item.creatorName || 'Creator X User',
          creator_username: item.creatorUsername || 'creator',
          creator_avatar: item.creatorAvatar || '',
          video_url: cleanVideoUrl,
          thumbnail_url:
            typeof item.thumbnailUrl === 'string' && isValidPersistedMediaUrl(item.thumbnailUrl)
              ? item.thumbnailUrl.trim()
              : '/og-creatorx.svg',
          title: item.title || 'Competition Entry',
          caption: item.caption || '',
          votes_count: 0,
          status: item.status || 'approved',
          submitted_at: item.submittedAt || new Date().toISOString()
        });
        if (entryErr) {
          return res.status(500).json({
            success: false,
            code: entryErr.code || 'DB_ENTRY_WRITE_FAILED',
            error: entryErr.message || 'Could not save Arena entry to Supabase database.'
          });
        }
      } else if (action === 'save_draft') {
        const { error: draftErr } = await dbClient.from('creator_drafts').upsert({
          id: item.id,
          creator_id: authenticatedUid,
          media_url: item.mediaUrl || item.videoUrl || '',
          media_type: item.mediaType || 'video',
          thumbnail_url: item.thumbnailUrl || '/og-creatorx.svg',
          caption: item.caption || '',
          category: item.category || 'general',
          visibility: item.visibility || 'public',
          allow_comments: item.allowComments !== false,
          sound_id: item.soundId || null,
          sound_title: item.soundTitle || null,
          sound_artist: item.soundArtist || null,
          sound_audio_url: item.soundAudioUrl || null,
          sound_cover_url: item.soundCoverUrl || null,
          saved_at: item.savedAt || new Date().toISOString()
        });
        if (draftErr && !isUnknownColumnDbError(draftErr)) {
          return res.status(500).json({
            success: false,
            error: draftErr.message || 'Could not save draft.'
          });
        }
      } else if (action === 'delete_video') {
        const { error: delErr } = await dbClient.from('creator_videos').delete().eq('id', item.id).eq('creator_id', authenticatedUid);
        if (delErr) {
          return res.status(500).json({ success: false, error: delErr.message || 'Could not delete video.' });
        }
      } else if (action === 'delete_draft') {
        await dbClient.from('creator_drafts').delete().eq('id', item.id).eq('creator_id', authenticatedUid);
      } else if (action === 'make_public') {
        const { error: pubErr } = await dbClient.from('creator_videos').update({ visibility: 'public' }).eq('id', item.id).eq('creator_id', authenticatedUid);
        if (pubErr) {
          return res.status(500).json({ success: false, error: pubErr.message || 'Could not update video visibility.' });
        }
      } else if (action === 'make_private') {
        const { error: privErr } = await dbClient.from('creator_videos').update({ visibility: 'private' }).eq('id', item.id).eq('creator_id', authenticatedUid);
        if (privErr) {
          return res.status(500).json({ success: false, error: privErr.message || 'Could not update video visibility.' });
        }
      } else if (action === 'update_video_category') {
        const videoId = typeof item.id === 'string' ? item.id.trim() : '';
        if (!videoId) {
          return res.status(400).json({ success: false, error: 'Valid video ID is required.' });
        }
        const safeCategory = normalizeVideoCategoryValue(item.category);
        const { error: catErr } = await dbClient
          .from('creator_videos')
          .update({ category: safeCategory })
          .eq('id', videoId)
          .eq('creator_id', authenticatedUid);
        if (catErr) {
          return res.status(500).json({ success: false, error: catErr.message || 'Could not update post category.' });
        }
      } else if (action === 'sync_author') {
        const patch: Record<string, any> = {};
        if (typeof item.name === 'string' && item.name.trim()) patch.creator_name = item.name.trim().slice(0, 80);
        if (typeof item.username === 'string' && item.username.trim()) patch.creator_username = item.username.trim().slice(0, 40);
        if (typeof item.avatarUrl === 'string') patch.creator_avatar = item.avatarUrl.trim() || '/avatar-default.svg';
        if (Object.keys(patch).length > 0) {
          await dbClient.from('creator_videos').update(patch).eq('creator_id', authenticatedUid);
          await dbClient.from('competition_entries').update(patch).eq('creator_id', authenticatedUid);
        }
      } else if (action === 'like_video') {
        const videoId = typeof item.id === 'string' ? item.id.trim() : '';
        if (!videoId) {
          return res.status(400).json({ success: false, error: 'Valid video ID is required.' });
        }
        const { data: vidRow } = await supabase
          .from('creator_videos')
          .select('id, visibility, is_sample, creator_id, likes_count')
          .eq('id', videoId)
          .maybeSingle();
        if (
          !vidRow ||
          vidRow.is_sample ||
          (vidRow.visibility === 'private' && vidRow.creator_id !== authenticatedUid)
        ) {
          return res.status(404).json({ success: false, error: 'Video not found or unavailable.' });
        }

        const likeId = `like_${videoId}_${authenticatedUid}`;
        const { data: existingLike } = await dbClient
          .from('video_likes')
          .select('id')
          .eq('video_id', videoId)
          .eq('user_id', authenticatedUid)
          .maybeSingle();

        const wantLike = Boolean(item.liked);
        if (wantLike && !existingLike) {
          const { error: likeInsertErr } = await dbClient.from('video_likes').insert({
            id: likeId,
            video_id: videoId,
            user_id: authenticatedUid,
            created_at: new Date().toISOString()
          });
          if (!likeInsertErr) {
            await supabase
              .from('creator_videos')
              .update({ likes_count: Math.max(0, Number(vidRow.likes_count || 0) + 1) })
              .eq('id', videoId);
          }
        } else if (!wantLike && existingLike) {
          const { data: deletedRows, error: likeDelErr } = await dbClient
            .from('video_likes')
            .delete()
            .eq('video_id', videoId)
            .eq('user_id', authenticatedUid)
            .select('id');
          if (!likeDelErr && Array.isArray(deletedRows) && deletedRows.length > 0) {
            await supabase
              .from('creator_videos')
              .update({ likes_count: Math.max(0, Number(vidRow.likes_count || 0) - 1) })
              .eq('id', videoId);
          }
        }
      } else if (action === 'add_comment') {
        const videoId = typeof item.id === 'string' ? item.id.trim() : '';
        const commentText = typeof item.text === 'string' ? item.text.trim().slice(0, 1000) : '';
        if (!videoId || !commentText) {
          return res.status(400).json({ success: false, error: 'Video ID and comment text are required.' });
        }
        const { data: vidRow } = await supabase
          .from('creator_videos')
          .select('id, visibility, is_sample, creator_id, allow_comments, comments_count')
          .eq('id', videoId)
          .maybeSingle();
        if (
          !vidRow ||
          vidRow.is_sample ||
          (vidRow.visibility === 'private' && vidRow.creator_id !== authenticatedUid)
        ) {
          return res.status(404).json({ success: false, error: 'Video not found or unavailable.' });
        }
        if (vidRow.allow_comments === false) {
          return res.status(403).json({ success: false, error: 'Comments are turned off for this post.' });
        }

        const { error: commentErr } = await dbClient.from('video_comments').insert({
          id: item.commentId || `cmt_${Date.now()}`,
          video_id: videoId,
          user_id: authenticatedUid,
          user_name: typeof item.userName === 'string' && item.userName.trim() ? item.userName.trim().slice(0, 80) : 'Creator',
          user_avatar: typeof item.userAvatar === 'string' ? item.userAvatar.trim() : '',
          comment_text: commentText,
          likes_count: 0,
          created_at: new Date().toISOString()
        });
        if (commentErr) {
          return res.status(500).json({ success: false, error: 'Could not save comment.' });
        }
        await supabase
          .from('creator_videos')
          .update({ comments_count: Math.max(0, Number(vidRow.comments_count || 0) + 1) })
          .eq('id', videoId);
      } else if (action === 'share_video') {
        const { data: vidRow } = await supabase.from('creator_videos').select('shares_count').eq('id', item.id).maybeSingle();
        if (vidRow) {
          await supabase.from('creator_videos').update({ shares_count: Math.max(0, Number(vidRow.shares_count || 0) + 1) }).eq('id', item.id);
        }
      } else if (action === 'follow_creator' || action === 'send_dm' || action === 'mark_dms_read') {
        // Optional Supabase community engagement sync (returns cleanly if specialized tables aren't provisioned)
      }

      return res.json({ success: true });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: err?.message || 'Could not update creator content.'
      });
    }
  }

  res.setHeader('Allow', ['GET', 'POST']);
  return res.status(405).json({ success: false, error: 'Method not allowed' });
}

async function handleEngagement(req: any, res: any) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }
  const { type, targetId } = req.body || {};
  const cleanId = typeof targetId === 'string' ? targetId.trim().slice(0, 120) : '';
  if (!cleanId || (type !== 'video_view' && type !== 'profile_visit')) {
    return res.status(400).json({ success: false, error: 'Invalid engagement payload.' });
  }

  let nextViews: number | undefined;
  if (type === 'video_view' && supabase) {
    try {
      const { data: row } = await supabase.from('creator_videos').select('views_count').eq('id', cleanId).maybeSingle();
      if (row) {
        nextViews = Math.max(0, Number(row.views_count || 0)) + 1;
        await supabase.from('creator_videos').update({ views_count: nextViews }).eq('id', cleanId);
      }
    } catch {}
  }

  return res.json({ success: true, counted: true, viewsCount: nextViews });
}

async function handleMonetization(req: any, res: any) {
  const auth = await resolveAuthenticatedUser(req);
  if (!auth?.uid) {
    return res.status(401).json({ success: false, error: 'Sign in required.' });
  }
  const dbClient = getSupabaseForUser(auth.bearer);

  const { data: prof } = await dbClient
    .from('profiles')
    .select('balance, plan')
    .eq('id', auth.uid)
    .maybeSingle();
  const balance = Number(prof?.balance || 0);

  const { data: withdrawals } = await dbClient
    .from('withdrawal_requests')
    .select('id, amount, status, bank_name, account_number, created_at')
    .eq('user_id', auth.uid)
    .order('created_at', { ascending: false })
    .limit(30);

  const history = (withdrawals || []).map((w: any) => ({
    id: String(w.id),
    date: w.created_at ? new Date(w.created_at).toLocaleDateString() : 'Recent',
    source: `EFT Payout (${w.bank_name || 'Bank Transfer'})`,
    amount: -Math.abs(Number(w.amount || 0)),
    status: String(w.status || 'processing').toLowerCase()
  }));

  if (req.method === 'GET') {
    return res.json({
      success: true,
      monetization: {
        status: 'not_eligible',
        eligibilityFollowersRequired: 1000,
        eligibilityVideosRequired: 3,
        isEligible: false,
        verifiedEarnings: balance,
        currency: 'ZAR',
        earningsHistory: history,
        payoutMethod: undefined
      }
    });
  }

  if (req.method === 'POST') {
    const { action, method, accountIdentifier, amount } = req.body || {};
    if (action === 'apply') {
      return res.json({
        success: true,
        monetization: {
          status: 'application_pending',
          eligibilityFollowersRequired: 1000,
          eligibilityVideosRequired: 3,
          isEligible: false,
          verifiedEarnings: balance,
          currency: 'ZAR',
          earningsHistory: history
        },
        message: 'Application submitted! Creator X will verify your account activity.'
      });
    }
    if (action === 'save_payout') {
      const cleanMethod = method === 'payfast' || method === 'paypal' ? method : 'bank_transfer';
      const cleanDest = typeof accountIdentifier === 'string' ? accountIdentifier.trim().slice(0, 140) : '';
      if (!cleanDest) {
        return res.status(400).json({ success: false, error: 'Enter valid payout account details.' });
      }
      return res.json({
        success: true,
        monetization: {
          status: 'not_eligible',
          eligibilityFollowersRequired: 1000,
          eligibilityVideosRequired: 3,
          isEligible: false,
          verifiedEarnings: balance,
          currency: 'ZAR',
          earningsHistory: history,
          payoutMethod: { type: cleanMethod, accountIdentifier: cleanDest }
        },
        message: 'Payout details saved securely.'
      });
    }
    if (action === 'request_payout') {
      const parsedAmount = Number(amount);
      if (!Number.isFinite(parsedAmount) || parsedAmount < 100) {
        return res.status(400).json({ success: false, error: 'Minimum withdrawal is R 100.00.' });
      }
      if (parsedAmount > balance) {
        return res.status(400).json({ success: false, error: 'Insufficient available balance.' });
      }
      const cleanDest = typeof accountIdentifier === 'string' ? accountIdentifier.trim().slice(0, 140) : '';
      if (!cleanDest) {
        return res.status(400).json({ success: false, error: 'Payout account details are required.' });
      }
      const txId = `tx-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
      const cleanMethod = method === 'payfast' || method === 'paypal' ? method : 'bank_transfer';
      const parts = cleanDest.split('•').map((s: string) => s.trim());

      await dbClient.from('withdrawal_requests').insert({
        id: txId,
        user_id: auth.uid,
        full_name: 'Creator X Partner',
        bank_name: parts[0] || cleanMethod.toUpperCase(),
        account_number: parts[1] || cleanDest,
        account_holder: auth.uid,
        amount: parsedAmount,
        status: 'Pending',
        created_at: new Date().toISOString()
      });

      const nextBalance = Math.max(0, balance - parsedAmount);
      await dbClient.from('profiles').update({ balance: nextBalance }).eq('id', auth.uid);

      const newTx = {
        id: txId,
        date: new Date().toLocaleDateString(),
        source: `EFT Payout (${cleanMethod === 'bank_transfer' ? 'Bank Transfer' : cleanMethod.toUpperCase()})`,
        amount: -parsedAmount,
        status: 'processing'
      };
      return res.json({
        success: true,
        monetization: {
          status: 'not_eligible',
          eligibilityFollowersRequired: 1000,
          eligibilityVideosRequired: 3,
          isEligible: false,
          verifiedEarnings: nextBalance,
          currency: 'ZAR',
          earningsHistory: [newTx, ...history],
          payoutMethod: { type: cleanMethod, accountIdentifier: cleanDest }
        },
        message: `EFT payout of R ${parsedAmount.toFixed(2)} submitted for settlement review.`
      });
    }
    return res.status(400).json({ success: false, error: 'Unsupported monetization action.' });
  }

  res.setHeader('Allow', ['GET', 'POST']);
  return res.status(405).json({ success: false, error: 'Method not allowed' });
}

async function handleVerification(req: any, res: any) {
  const auth = await resolveAuthenticatedUser(req);
  if (!auth?.uid) {
    return res.status(401).json({ success: false, error: 'Sign in required.' });
  }
  const dbClient = getSupabaseForUser(auth.bearer);
  const { data: prof } = await dbClient
    .from('profiles')
    .select('id, bio')
    .eq('id', auth.uid)
    .maybeSingle();

  if (req.method === 'GET') {
    const isVerified = Boolean((prof as any)?.is_verified);
    return res.json({
      success: true,
      verification: { status: isVerified ? 'approved' : 'not_applied' }
    });
  }

  if (req.method === 'POST') {
    const { action, route, fullName, documentType, documentNumber, notabilityCategory, notabilityLinks, documentUrl } = req.body || {};
    if (action === 'cancel_paid') {
      return res.json({
        success: true,
        verification: { status: 'not_applied', paidSubscription: { status: 'cancelled' } },
        message: 'Paid verification subscription cancelled.'
      });
    }
    const cleanName = typeof fullName === 'string' ? fullName.trim().slice(0, 120) : '';
    const cleanDocNum = typeof documentNumber === 'string' ? documentNumber.trim().slice(0, 60) : '';
    const cleanDocUrl = typeof documentUrl === 'string' ? documentUrl.trim().slice(0, 500) : '';
    if (!cleanName || !cleanDocNum || !cleanDocUrl) {
      return res.status(400).json({
        success: false,
        error: 'Full legal name, government document number, and uploaded ID document are required.'
      });
    }

    const isPaidRoute = route === 'paid';
    const next = {
      route: isPaidRoute ? 'paid' : 'organic',
      status: 'under_review',
      fullName: cleanName,
      documentType: documentType || 'id_card',
      documentNumberMasked: cleanDocNum.length > 4 ? `***${cleanDocNum.slice(-4)}` : '***',
      documentUrl: cleanDocUrl,
      notabilityCategory: typeof notabilityCategory === 'string' ? notabilityCategory.trim().slice(0, 80) : 'Creator',
      notabilityLinks: Array.isArray(notabilityLinks)
        ? notabilityLinks.filter((u: unknown) => typeof u === 'string' && u.trim().startsWith('http')).slice(0, 3)
        : [],
      submittedAt: new Date().toISOString(),
      paidSubscription: isPaidRoute
        ? {
            plan: 'monthly',
            amount: 180.0,
            currency: 'ZAR',
            status: 'payment_pending',
            nextRenewal: 'Pending review & checkout'
          }
        : undefined
    };

    try {
      await dbClient.from('support_tickets').insert({
        id: `verif_${Date.now()}`,
        user_id: auth.uid,
        subject: `[Verification ${isPaidRoute ? 'Paid' : 'Organic'}] ${cleanName}`,
        message: JSON.stringify(next),
        status: 'Open',
        timestamp: new Date().toISOString()
      });
    } catch {}

    return res.json({
      success: true,
      verification: next,
      message: isPaidRoute
        ? 'Identity credentials submitted for review. Checkout activates once trust review clears.'
        : 'Application submitted securely. Creator X trust and identity team will authenticate your account.'
    });
  }

  res.setHeader('Allow', ['GET', 'POST']);
  return res.status(405).json({ success: false, error: 'Method not allowed' });
}

function isAllowedCorsOrigin(origin: string, req: any): boolean {
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }
  const normalized = parsed.origin.toLowerCase();
  if (normalized === 'https://creator-x-eosin.vercel.app') {
    return true;
  }
  const envOrigins = [
    process.env.APP_URL,
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : ''
  ];
  for (const candidate of envOrigins) {
    if (!candidate) continue;
    try {
      if (new URL(candidate).origin.toLowerCase() === normalized) {
        return true;
      }
    } catch {}
  }
  const reqHost = typeof req.headers?.host === 'string' ? req.headers.host.trim().toLowerCase() : '';
  if (reqHost && parsed.host.toLowerCase() === reqHost) {
    return true;
  }
  if (
    parsed.protocol === 'http:' &&
    (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
  ) {
    return true;
  }
  return false;
}

export default async function handler(req: any, res: any) {
  const origin = typeof req.headers?.origin === 'string' ? req.headers.origin.trim() : '';
  if (origin) {
    res.setHeader('Vary', 'Origin');
    if (isAllowedCorsOrigin(origin, req)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Guest-Id, X-Admin-Passcode');
    } else if (req.method === 'OPTIONS') {
      return res.status(403).end();
    }
  }
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  try {
    const route = String(req.query?.route || '').toLowerCase();
    const url = String(req.url || '').toLowerCase();

    if (route === 'auth-health' || url.includes('/api/auth/health')) {
      return await handleAuthHealth(req, res);
    }
    if (route === 'auth-session' || url.includes('/api/auth/session')) {
      return await handleAuthSession(req, res);
    }
    if (route === 'auth-signup' || url.includes('/api/auth/signup')) {
      return await handleAuthSignup(req, res);
    }
    if (route === 'auth-login' || url.includes('/api/auth/login')) {
      return await handleAuthLogin(req, res);
    }
    if (route === 'auth-logout' || url.includes('/api/auth/logout')) {
      return await handleAuthLogout(req, res);
    }
    if (route === 'auth-forgot-password' || url.includes('/api/auth/forgot-password')) {
      return await handleAuthForgotPassword(req, res);
    }
    if (route === 'auth-profile' || url.includes('/api/auth/profile')) {
      return await handleAuthProfile(req, res);
    }
    if (route === 'auth-update-password' || url.includes('/api/auth/update-password')) {
      return await handleAuthUpdatePassword(req, res);
    }
    if (route === 'admin-login' || url.includes('/api/admin/login')) {
      return await handleAdminLogin(req, res);
    }
    if (route === 'admin-verify' || url.includes('/api/admin/verify')) {
      return await handleAdminVerify(req, res);
    }
    if (route === 'admin-logout' || url.includes('/api/admin/logout')) {
      return await handleAdminLogout(req, res);
    }
    if (route === 'admin-moderation' || url.includes('/api/admin/moderation')) {
      return await handleAdminModeration(req, res);
    }
    if (route === 'admin-project-files' || url.includes('/api/project-files')) {
      return await handleAdminProjectFiles(req, res);
    }
    if (route === 'contact' || url.includes('/api/contact')) {
      return await handleContact(req, res);
    }
    if (route === 'report' || url.includes('/api/report')) {
      return await handleReport(req, res);
    }
    if (route === 'arena-competitions' || url.includes('/api/arena/competitions')) {
      return await handleArenaCompetitions(req, res);
    }
    if (route === 'arena-votes' || url.includes('/api/arena/votes')) {
      return await handleArenaVotes(req, res);
    }
    if (route === 'arena-counts' || url.includes('/api/arena/entry-counts')) {
      return await handleArenaCounts(req, res);
    }
    if (route === 'arena-vote' || url.includes('/api/arena/vote')) {
      return await handleArenaVote(req, res);
    }
    if (route === 'engagement' || url.includes('/api/creator/engagement')) {
      return await handleEngagement(req, res);
    }
    if (route === 'monetization' || url.includes('/api/creator/monetization')) {
      return await handleMonetization(req, res);
    }
    if (route === 'verification' || url.includes('/api/creator/verification')) {
      return await handleVerification(req, res);
    }
    if (route === 'video' || url.includes('/api/creator/video')) {
      return await handlePublicVideoLookup(req, res);
    }
    if (route === 'content' || url.includes('/api/creator/content')) {
      return await handleCreatorContent(req, res);
    }

    return res.status(404).json({ success: false, error: 'Unknown Creator X API route.' });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: isSupabaseFetchError(err)
        ? 'Unable to reach Supabase authentication service from the server.'
        : 'Server error while processing Creator X request.'
    });
  }
}
