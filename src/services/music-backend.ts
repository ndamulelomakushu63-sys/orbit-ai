import fs from "fs";
import path from "path";
import crypto from "crypto";
import { createClient, SupabaseClient } from "@supabase/supabase-js";

export const MUSIC_GENRES = [
  "Amapiano",
  "Afrobeats",
  "Hip Hop",
  "R&B",
  "Gospel",
  "House",
  "Dance",
  "Acoustic",
  "Instrumental",
  "Pop",
  "Lo-Fi",
  "Other"
] as const;

export type MusicSourceType = "admin_catalogue" | "creator_submission" | "original_audio" | "epidemic_sound";
export type MusicModerationStatus = "pending" | "approved" | "unpublished" | "rejected";

export interface MusicTrackRecord {
  id: string;
  title: string;
  artist: string;
  genre: string;
  genres?: string[];
  moods?: string[];
  bpm?: number;
  hasVocals?: boolean;
  isPreviewOnly?: boolean;
  provider?: "creatorx" | "epidemic_sound";
  providerTrackId?: string;
  attributionText?: string;
  description: string;
  durationSeconds: number;
  audioUrl: string;
  coverUrl?: string;
  mimeType?: string;
  fileSizeBytes?: number;
  sourceType: MusicSourceType;
  status: MusicModerationStatus;
  isRecommended: boolean;
  usageCount: number;
  submittedBy?: string;
  uploaderEmail?: string;
  rightsConfirmed: boolean;
  rightsConfirmedAt?: string;
  moderationNote?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  isOriginalAudio: boolean;
  category: string;
  createdAt: string;
  updatedAt: string;
}

export interface MusicAuthIdentity {
  authenticated: boolean;
  isAdmin: boolean;
  uid?: string;
  email?: string;
}

export interface MusicAuthDeps {
  verifyUserSessionToken?: (token?: string | null) => { uid: string; email: string } | null;
  verifyAdminSessionToken?: (token?: string | null) => boolean;
  isAuthorizedAdminEmail?: (email?: string | null) => boolean;
  parseCookies?: (req: any) => Record<string, string>;
}

const DEFAULT_AUTHORIZED_ADMIN_EMAILS = [
  "ndamulelomakushu63@gmail.com",
  "admin@creatorx.app",
  "ndamulelo@creatorx.app"
];

export const AUDIO_MIME_TO_EXT: Record<string, string> = {
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/wave": "wav",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
  "audio/m4a": "m4a",
  "audio/x-m4a": "m4a",
  "audio/aac": "m4a"
};

export const IMAGE_MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp"
};

const EXT_TO_CANONICAL_MIME: Record<string, string> = {
  mp3: "audio/mpeg",
  wav: "audio/wav",
  ogg: "audio/ogg",
  m4a: "audio/mp4",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp"
};

export const MAX_AUDIO_BYTES = 25 * 1024 * 1024;
export const MAX_COVER_BYTES = 10 * 1024 * 1024;

function isMusicServiceRoleKey(key: string): boolean {
  if (!key) return false;
  if (key.startsWith("sb_secret_")) return true;
  const parts = key.split(".");
  if (parts.length === 3) {
    try {
      const normalized = parts[1].replace(/-/g, "+").replace(/_/g, "/");
      const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
      const parsed = JSON.parse(Buffer.from(padded, "base64").toString("utf8"));
      if (parsed?.role === "service_role") return true;
    } catch {
      // Ignore malformed JWT payloads
    }
  }
  return false;
}

function getSupabaseUrl(): string | null {
  const candidates = [
    process.env.SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.VITE_SUPABASE_URL
  ];
  for (const candidate of candidates) {
    const raw = String(candidate || "")
      .trim()
      .replace(/^["']+|["']+$/g, "")
      .trim();
    if (!raw || raw.startsWith("sb_") || raw.startsWith("eyJ")) continue;
    if (raw.includes("your_supabase_") || raw.includes("your-project-") || raw.includes("[PASTE")) continue;
    try {
      const parsed = new URL(raw);
      if (parsed.protocol !== "https:" && parsed.hostname !== "localhost" && parsed.hostname !== "127.0.0.1") {
        continue;
      }
      if (parsed.hostname === "supabase.com" || parsed.hostname.endsWith(".supabase.com")) {
        continue;
      }
      return parsed.origin;
    } catch {
      continue;
    }
  }
  return null;
}

function getSupabaseAnonKey(): string | null {
  const candidates = [
    process.env.SUPABASE_ANON_KEY,
    process.env.SUPABASE_PUBLISHABLE_KEY,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    process.env.VITE_SUPABASE_ANON_KEY,
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY
  ];
  for (const candidate of candidates) {
    const key = String(candidate || "")
      .trim()
      .replace(/^["']+|["']+$/g, "")
      .trim();
    if (
      !key ||
      key.startsWith("http://") ||
      key.startsWith("https://") ||
      isMusicServiceRoleKey(key) ||
      key.includes("your_supabase_") ||
      key.includes("your-supabase-") ||
      key.includes("YOUR_PUBLISHABLE_KEY") ||
      key.includes("[PASTE") ||
      key.length <= 20
    ) {
      continue;
    }
    return key;
  }
  return null;
}

function cleanMusicEnv(value?: string): string {
  return String(value || "")
    .trim()
    .replace(/^["']+|["']+$/g, "")
    .trim();
}

function getSupabaseServiceRoleClient(): SupabaseClient | null {
  const url = getSupabaseUrl();
  const serviceKey = cleanMusicEnv(process.env.SUPABASE_SERVICE_ROLE_KEY);
  if (!url || !serviceKey || serviceKey.length < 20) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });
}

function getSupabaseClientForToken(userToken?: string): SupabaseClient | null {
  const url = getSupabaseUrl();
  const anonKey = getSupabaseAnonKey();
  if (!url) return null;
  if (!anonKey) {
    return getSupabaseServiceRoleClient();
  }
  const headers = userToken ? { Authorization: `Bearer ${userToken}` } : undefined;
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: headers ? { headers } : undefined
  });
}

function getDataPaths() {
  const cwdData = path.resolve(process.cwd(), "data");
  try {
    if (!fs.existsSync(cwdData)) {
      fs.mkdirSync(cwdData, { recursive: true });
    }
    const uploads = path.resolve(cwdData, "uploads");
    if (!fs.existsSync(uploads)) {
      fs.mkdirSync(uploads, { recursive: true });
    }
    return {
      dataDir: cwdData,
      uploadsDir: uploads,
      musicFile: path.resolve(cwdData, "studio_music.json")
    };
  } catch {
    const tmpData = "/tmp/creatorx-data";
    const tmpUploads = "/tmp/creatorx-data/uploads";
    fs.mkdirSync(tmpUploads, { recursive: true });
    return {
      dataDir: tmpData,
      uploadsDir: tmpUploads,
      musicFile: path.resolve(tmpData, "studio_music.json")
    };
  }
}

export function defaultIsAuthorizedAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const clean = email.trim().toLowerCase();
  const extra = (process.env.AUTHORIZED_ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return DEFAULT_AUTHORIZED_ADMIN_EMAILS.includes(clean) || extra.includes(clean);
}

function timingSafeMatch(a: string, b: string): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function defaultParseCookies(req: any): Record<string, string> {
  const header = req?.headers?.cookie;
  const cookies: Record<string, string> = {};
  if (!header || typeof header !== "string") return cookies;
  header.split(";").forEach((part) => {
    const idx = part.indexOf("=");
    if (idx > -1) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      try {
        cookies[k] = decodeURIComponent(v);
      } catch {
        cookies[k] = v;
      }
    }
  });
  return cookies;
}

function getSessionSecret(): string {
  return (
    process.env.ADMIN_SESSION_SECRET ||
    process.env.SESSION_SECRET ||
    process.env.ADMIN_PASSCODE ||
    process.env.CREATORX_AUTH_SECRET ||
    ""
  );
}

function defaultVerifySignedSessionToken(token?: string | null): { uid: string; email: string } | null {
  const secret = getSessionSecret();
  if (!secret || !token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  const expectedSig = crypto.createHmac("sha256", secret).update(payloadB64).digest("hex");
  if (!timingSafeMatch(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
    if (!parsed?.uid || !parsed?.email || typeof parsed.exp !== "number" || Date.now() > parsed.exp) {
      return null;
    }
    return { uid: String(parsed.uid), email: String(parsed.email) };
  } catch {
    return null;
  }
}

export async function resolveMusicAuth(
  req: any,
  deps: MusicAuthDeps = {}
): Promise<MusicAuthIdentity & { bearerToken?: string }> {
  const cookies = (deps.parseCookies || defaultParseCookies)(req);
  const isAdminEmail = deps.isAuthorizedAdminEmail || defaultIsAuthorizedAdminEmail;

  const configuredPasscode = process.env.ADMIN_PASSCODE?.trim();
  const passcodeHeader =
    typeof req?.headers?.["x-admin-passcode"] === "string" ? req.headers["x-admin-passcode"].trim() : "";

  if (configuredPasscode && passcodeHeader && timingSafeMatch(passcodeHeader, configuredPasscode)) {
    return { authenticated: true, isAdmin: true, email: "admin@creatorx.app" };
  }

  const adminCookieToken = cookies["creatorx_admin_token"];
  if (adminCookieToken && deps.verifyAdminSessionToken?.(adminCookieToken)) {
    return { authenticated: true, isAdmin: true, email: "admin@creatorx.app" };
  }

  const authHeader = typeof req?.headers?.authorization === "string" ? req.headers.authorization : "";
  const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

  if (bearer && configuredPasscode && timingSafeMatch(bearer, configuredPasscode)) {
    return { authenticated: true, isAdmin: true, email: "admin@creatorx.app" };
  }
  if (bearer && deps.verifyAdminSessionToken?.(bearer)) {
    return { authenticated: true, isAdmin: true, email: "admin@creatorx.app" };
  }

  const cookieToken = cookies["cx_user_token"] || "";
  const candidates = Array.from(new Set([bearer, cookieToken].filter(Boolean)));

  for (const sessionCandidate of candidates) {
    const localVerified = (deps.verifyUserSessionToken || defaultVerifySignedSessionToken)(sessionCandidate);
    if (localVerified) {
      return {
        authenticated: true,
        isAdmin: isAdminEmail(localVerified.email),
        uid: localVerified.uid,
        email: localVerified.email
      };
    }

    if (sessionCandidate.length > 20) {
      const clientsToTry: SupabaseClient[] = [];
      const primaryClient = getSupabaseClientForToken(sessionCandidate);
      const serviceClient = getSupabaseServiceRoleClient();
      if (primaryClient) clientsToTry.push(primaryClient);
      if (serviceClient && serviceClient !== primaryClient) clientsToTry.push(serviceClient);

      for (const sb of clientsToTry) {
        try {
          const { data, error } = await sb.auth.getUser(sessionCandidate);
          if (!error && data?.user) {
            return {
              authenticated: true,
              isAdmin: isAdminEmail(data.user.email),
              uid: data.user.id,
              email: data.user.email || undefined,
              bearerToken: sessionCandidate
            };
          }
          // If Supabase explicitly says JWT is expired/invalid, no need to retry same token on another client
          const msg = String(error?.message || "").toLowerCase();
          if (msg.includes("jwt") || msg.includes("expired") || msg.includes("invalid claim")) {
            break;
          }
        } catch {
          // Try next configured client if available
        }
      }
    }
  }

  return { authenticated: false, isAdmin: false };
}

function readLocalMusicTracks(): MusicTrackRecord[] {
  try {
    const { musicFile } = getDataPaths();
    if (!fs.existsSync(musicFile)) return [];
    const raw = fs.readFileSync(musicFile, "utf-8");
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((t) => t && t.id && t.title && t.audioUrl && !isProhibitedScrapedTrack(t))
      .map(normalizeTrackRecord);
  } catch {
    return [];
  }
}

function writeLocalMusicTracks(tracks: MusicTrackRecord[]) {
  const { dataDir, musicFile } = getDataPaths();
  const resolved = path.resolve(musicFile);
  if (!resolved.startsWith(dataDir + path.sep)) {
    throw new Error("Invalid music storage path.");
  }
  fs.writeFileSync(resolved, JSON.stringify(tracks.slice(0, 500), null, 2), "utf-8");
}

function isProhibitedScrapedTrack(raw: any): boolean {
  const id = String(raw?.id || "").toLowerCase();
  const src = String(raw?.sourceType || raw?.source_type || "").toLowerCase();
  const url = String(raw?.audioUrl || raw?.audio_url || "").toLowerCase();
  if (id.startsWith("itunes_") || src === "licensed_provider") return true;
  if (url.includes("itunes.apple.com") || url.includes("mzstatic.com")) return true;
  return false;
}

export function normalizeTrackRecord(raw: any): MusicTrackRecord {
  const genre = String(raw.genre || raw.category || "Other").trim() || "Other";
  const statusRaw = String(raw.status || "").toLowerCase();
  const sourceRaw = String(raw.sourceType || raw.source_type || "").toLowerCase();

  let status: MusicModerationStatus = "approved";
  if (statusRaw === "pending" || statusRaw === "approved" || statusRaw === "unpublished" || statusRaw === "rejected") {
    status = statusRaw;
  }

  let sourceType: MusicSourceType = "admin_catalogue";
  if (sourceRaw === "creator_submission") sourceType = "creator_submission";
  else if (sourceRaw === "original_audio") sourceType = "original_audio";

  const createdAt = raw.createdAt || raw.created_at || new Date().toISOString();
  const updatedAt = raw.updatedAt || raw.updated_at || createdAt;

  return {
    id: String(raw.id),
    title: String(raw.title || "Untitled Track").trim(),
    artist: String(raw.artist || "Creator X Artist").trim(),
    genre,
    description: String(raw.description || "").trim(),
    durationSeconds: Math.max(1, Math.min(900, Math.round(Number(raw.durationSeconds ?? raw.duration_seconds ?? 30)))),
    audioUrl: String(raw.audioUrl || raw.audio_url || "").trim(),
    coverUrl: raw.coverUrl || raw.cover_url || undefined,
    mimeType: raw.mimeType || raw.mime_type || undefined,
    fileSizeBytes: raw.fileSizeBytes ?? raw.file_size_bytes ?? undefined,
    sourceType,
    status,
    isRecommended: Boolean(raw.isRecommended ?? raw.is_recommended ?? false),
    usageCount: Math.max(0, Number(raw.usageCount ?? raw.usage_count ?? 0)),
    submittedBy: raw.submittedBy || raw.submitted_by || undefined,
    uploaderEmail: raw.uploaderEmail || raw.uploader_email || undefined,
    rightsConfirmed: Boolean(raw.rightsConfirmed ?? raw.rights_confirmed ?? sourceType === "admin_catalogue"),
    rightsConfirmedAt: raw.rightsConfirmedAt || raw.rights_confirmed_at || undefined,
    moderationNote: raw.moderationNote || raw.moderation_note || undefined,
    reviewedBy: raw.reviewedBy || raw.reviewed_by || undefined,
    reviewedAt: raw.reviewedAt || raw.reviewed_at || undefined,
    isOriginalAudio: sourceType === "original_audio",
    category: genre.toLowerCase(),
    createdAt,
    updatedAt
  };
}

function toDbPayload(track: MusicTrackRecord) {
  const isUuid = track.submittedBy && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(track.submittedBy);
  return {
    id: track.id,
    title: track.title,
    artist: track.artist,
    genre: track.genre,
    description: track.description || "",
    duration_seconds: track.durationSeconds,
    audio_url: track.audioUrl,
    cover_url: track.coverUrl || null,
    mime_type: track.mimeType || null,
    file_size_bytes: track.fileSizeBytes ?? null,
    source_type: track.sourceType,
    status: track.status,
    is_recommended: track.isRecommended,
    usage_count: track.usageCount,
    submitted_by: isUuid ? track.submittedBy : null,
    uploader_email: track.uploaderEmail || null,
    rights_confirmed: track.rightsConfirmed,
    rights_confirmed_at: track.rightsConfirmedAt || null,
    moderation_note: track.moderationNote || null,
    reviewed_by: track.reviewedBy || null,
    reviewed_at: track.reviewedAt || null,
    created_at: track.createdAt,
    updated_at: track.updatedAt
  };
}

async function fetchAllMusicTracksFromSources(options?: {
  userToken?: string;
  adminView?: boolean;
}): Promise<MusicTrackRecord[]> {
  const byId = new Map<string, MusicTrackRecord>();

  // 1. Local persistent store first (ensures immediate availability if Supabase is offline)
  for (const localTrack of readLocalMusicTracks()) {
    byId.set(localTrack.id, localTrack);
  }

  // 2. Supabase creator_music (prefer service role on server for admin/all visibility, else anon/user JWT)
  try {
    const sb =
      options?.adminView && getSupabaseServiceRoleClient()
        ? getSupabaseServiceRoleClient()
        : getSupabaseClientForToken(options?.userToken);

    if (sb) {
      let query = sb.from("creator_music").select("*").order("created_at", { ascending: false }).limit(400);
      if (!options?.adminView && !options?.userToken) {
        query = query.eq("status", "approved");
      }

      const { data, error } = await query;
      if (!error && Array.isArray(data)) {
        for (const row of data) {
          if (!row?.id || isProhibitedScrapedTrack(row)) continue;
          byId.set(String(row.id), normalizeTrackRecord(row));
        }
      }
    }
  } catch {
    // Non-fatal fallback to local music file
  }

  return Array.from(byId.values());
}

async function persistTrackRecord(track: MusicTrackRecord, userToken?: string): Promise<void> {
  // 1. Persist locally
  const local = readLocalMusicTracks();
  const nextLocal = [track, ...local.filter((t) => t.id !== track.id)];
  writeLocalMusicTracks(nextLocal);

  // 2. Persist in Supabase if configured & reachable
  try {
    const serviceClient = getSupabaseServiceRoleClient();
    const dbClient = serviceClient || getSupabaseClientForToken(userToken);
    if (dbClient && (serviceClient || userToken)) {
      await dbClient.from("creator_music").upsert(toDbPayload(track), { onConflict: "id" });
    }
  } catch {
    // Non-fatal in sandbox when Supabase host is unreachable
  }
}

export function validateAudioOrCoverUrl(url: string, kind: "audio" | "cover"): boolean {
  if (!url || typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/api/media/file/")) return true;
  if (kind === "audio" && trimmed.startsWith("/api/music/epidemic/audio/")) return true;
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    const lower = trimmed.toLowerCase();
    if (lower.includes("itunes.apple.com") || lower.includes("mzstatic.com")) return false;
    return true;
  }
  if (kind === "cover" && trimmed.startsWith("data:image/")) return true;
  return false;
}

export async function uploadMusicBinaryAsset(params: {
  buffer: Buffer;
  mimeType: string;
  fileName?: string;
  purpose: "audio" | "cover";
  ownerUid?: string;
  userToken?: string;
}): Promise<{
  success: boolean;
  status: number;
  url?: string;
  filename?: string;
  mimeType?: string;
  size?: number;
  storageProvider?: "supabase" | "local";
  error?: string;
}> {
  const { buffer, purpose } = params;
  if (!buffer || buffer.length === 0) {
    return { success: false, status: 400, error: "Uploaded file payload is empty." };
  }

  let normalizedMime = (params.mimeType || "").split(";")[0].trim().toLowerCase();
  const rawExt = (params.fileName || "").split(".").pop()?.toLowerCase() || "";

  let ext: string | undefined;
  if (purpose === "audio") {
    ext = AUDIO_MIME_TO_EXT[normalizedMime] || (["mp3", "wav", "ogg", "m4a"].includes(rawExt) ? rawExt : undefined);
    if (!ext) {
      return {
        success: false,
        status: 415,
        error: "Unsupported audio file. Please upload a valid MP3, WAV, M4A, or OGG file."
      };
    }
    if (buffer.length > MAX_AUDIO_BYTES) {
      return {
        success: false,
        status: 413,
        error: "Audio file exceeds the 25 MB limit."
      };
    }
    if (!AUDIO_MIME_TO_EXT[normalizedMime]) {
      normalizedMime = EXT_TO_CANONICAL_MIME[ext] || "audio/mpeg";
    }
  } else {
    ext = IMAGE_MIME_TO_EXT[normalizedMime] || (["jpg", "jpeg", "png", "webp"].includes(rawExt) ? (rawExt === "jpeg" ? "jpg" : rawExt) : undefined);
    if (!ext) {
      return {
        success: false,
        status: 415,
        error: "Unsupported cover artwork format. Please upload JPG, PNG, or WebP."
      };
    }
    if (buffer.length > MAX_COVER_BYTES) {
      return {
        success: false,
        status: 413,
        error: "Cover artwork exceeds the 10 MB limit."
      };
    }
    if (!IMAGE_MIME_TO_EXT[normalizedMime]) {
      normalizedMime = EXT_TO_CANONICAL_MIME[ext] || "image/jpeg";
    }
  }

  const safeFolder =
    params.ownerUid && /^[a-zA-Z0-9_-]{4,64}$/.test(params.ownerUid)
      ? params.ownerUid
      : "admin";
  const prefix = purpose === "audio" ? "music_track" : "music_cover";
  const uniqueName = `${prefix}_${Date.now()}_${crypto.randomUUID().slice(0, 8)}.${ext}`;

  // 1. Prefer Supabase Storage `creator-music` bucket when reachable & authorized
  const serviceClient = getSupabaseServiceRoleClient();
  const storageClient = serviceClient || (params.userToken ? getSupabaseClientForToken(params.userToken) : null);

  if (storageClient) {
    try {
      const storagePath = `${safeFolder}/${uniqueName}`;
      const { error: uploadErr } = await storageClient.storage
        .from("creator-music")
        .upload(storagePath, buffer, {
          contentType: normalizedMime,
          cacheControl: "31536000",
          upsert: false
        });

      if (!uploadErr) {
        const { data: pubData } = storageClient.storage.from("creator-music").getPublicUrl(storagePath);
        if (pubData?.publicUrl) {
          return {
            success: true,
            status: 201,
            url: pubData.publicUrl,
            filename: uniqueName,
            mimeType: normalizedMime,
            size: buffer.length,
            storageProvider: "supabase"
          };
        }
      }
    } catch {
      // Fall through to local uploads directory
    }
  }

  // 2. Fallback to local uploads directory (served with Range support at /api/media/file/:filename)
  try {
    const { uploadsDir } = getDataPaths();
    const targetPath = path.resolve(uploadsDir, uniqueName);
    if (!targetPath.startsWith(uploadsDir + path.sep)) {
      return { success: false, status: 400, error: "Invalid file path." };
    }
    fs.writeFileSync(targetPath, buffer);
    return {
      success: true,
      status: 201,
      url: `/api/media/file/${uniqueName}`,
      filename: uniqueName,
      mimeType: normalizedMime,
      size: buffer.length,
      storageProvider: "local"
    };
  } catch (err: any) {
    return {
      success: false,
      status: 500,
      error: err?.message || "Failed to save uploaded file."
    };
  }
}

export async function getPublicCatalogue(params: {
  q?: string;
  tab?: string;
  genre?: string;
  category?: string;
}) {
  const allTracks = await fetchAllMusicTracksFromSources({ adminView: false });
  const approved = allTracks.filter((t) => t.status === "approved" && !isProhibitedScrapedTrack(t));

  // Build real genre counts from approved catalogue
  const genreCounts = new Map<string, number>();
  for (const t of approved) {
    const label = t.genre || "Other";
    genreCounts.set(label, (genreCounts.get(label) || 0) + 1);
  }
  const genres = Array.from(genreCounts.entries())
    .map(([genre, count]) => ({ genre, count }))
    .sort((a, b) => b.count - a.count || a.genre.localeCompare(b.genre));

  const q = (params.q || "").trim().toLowerCase();
  const genreFilter = (params.genre || params.category || "").trim().toLowerCase();
  const tab = (params.tab || "all").trim().toLowerCase();

  let filtered = [...approved];

  if (tab === "recommended") {
    filtered = filtered.filter((t) => t.isRecommended);
  }

  if (genreFilter && genreFilter !== "all" && genreFilter !== "popular" && genreFilter !== "recent" && genreFilter !== "recommended") {
    filtered = filtered.filter(
      (t) =>
        t.genre.toLowerCase() === genreFilter ||
        t.category.toLowerCase() === genreFilter
    );
  }

  if (q) {
    filtered = filtered.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.genre.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
    );
  }

  if (tab === "popular") {
    filtered.sort((a, b) => b.usageCount - a.usageCount || b.createdAt.localeCompare(a.createdAt));
  } else if (tab === "recent") {
    filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } else {
    filtered.sort((a, b) => {
      if (a.isRecommended !== b.isRecommended) return a.isRecommended ? -1 : 1;
      if (b.usageCount !== a.usageCount) return b.usageCount - a.usageCount;
      return b.createdAt.localeCompare(a.createdAt);
    });
  }

  return {
    success: true,
    tracks: filtered,
    uploadedTracks: filtered,
    providerTracks: [] as MusicTrackRecord[],
    genres,
    total: approved.length
  };
}

export async function incrementTrackUsage(soundId?: string) {
  if (!soundId || typeof soundId !== "string") return { success: false };
  const cleanId = soundId.trim();
  if (!cleanId) return { success: false };

  const local = readLocalMusicTracks();
  let found = local.find((t) => t.id === cleanId);
  if (found) {
    found = {
      ...found,
      usageCount: (found.usageCount || 0) + 1,
      updatedAt: new Date().toISOString()
    };
    writeLocalMusicTracks(local.map((t) => (t.id === cleanId ? found! : t)));
  }

  try {
    const serviceClient = getSupabaseServiceRoleClient();
    if (serviceClient) {
      const { data: row } = await serviceClient
        .from("creator_music")
        .select("usage_count")
        .eq("id", cleanId)
        .maybeSingle();
      if (row) {
        await serviceClient
          .from("creator_music")
          .update({
            usage_count: Number(row.usage_count || 0) + 1,
            updated_at: new Date().toISOString()
          })
          .eq("id", cleanId);
      }
    }
  } catch {
    // non-fatal
  }

  return { success: true };
}

export async function submitCreatorMusicTrack(
  body: any,
  auth: MusicAuthIdentity & { bearerToken?: string }
): Promise<{ success: boolean; status: number; track?: MusicTrackRecord; message?: string; error?: string }> {
  if (!auth.authenticated) {
    return {
      success: false,
      status: 401,
      error: "Please sign in to your Creator X account before submitting music."
    };
  }

  const title = typeof body?.title === "string" ? body.title.trim().slice(0, 120) : "";
  const artist = typeof body?.artist === "string" ? body.artist.trim().slice(0, 80) : "";
  const genre = typeof body?.genre === "string" && body.genre.trim() ? body.genre.trim().slice(0, 40) : "Other";
  const description = typeof body?.description === "string" ? body.description.trim().slice(0, 500) : "";
  const audioUrl = typeof body?.audioUrl === "string" ? body.audioUrl.trim() : "";
  const coverUrl = typeof body?.coverUrl === "string" && body.coverUrl.trim() ? body.coverUrl.trim() : undefined;
  const rightsConfirmed = body?.rightsConfirmed === true;
  const durationSeconds = Math.max(1, Math.min(900, Math.round(Number(body?.durationSeconds || 30))));
  const mimeType = typeof body?.mimeType === "string" ? body.mimeType.trim().slice(0, 60) : undefined;
  const fileSizeBytes = typeof body?.fileSizeBytes === "number" ? body.fileSizeBytes : undefined;

  if (!title) {
    return { success: false, status: 400, error: "Song title is required." };
  }
  if (!artist) {
    return { success: false, status: 400, error: "Artist name is required." };
  }
  if (!validateAudioOrCoverUrl(audioUrl, "audio")) {
    return { success: false, status: 400, error: "A valid uploaded audio file (MP3, WAV, M4A, or OGG) is required." };
  }
  if (coverUrl && !validateAudioOrCoverUrl(coverUrl, "cover")) {
    return { success: false, status: 400, error: "Invalid cover artwork URL." };
  }
  if (!rightsConfirmed) {
    return {
      success: false,
      status: 400,
      error: "You must confirm that you own or hold full publishing rights to this audio before submitting."
    };
  }

  const now = new Date().toISOString();
  // Creators NEVER publish directly to public catalogue — always forced to status: 'pending'
  const newTrack: MusicTrackRecord = {
    id: `cxm_sub_${Date.now()}_${crypto.randomUUID().slice(0, 6)}`,
    title,
    artist,
    genre,
    description,
    durationSeconds,
    audioUrl,
    coverUrl,
    mimeType,
    fileSizeBytes,
    sourceType: "creator_submission",
    status: "pending",
    isRecommended: false,
    usageCount: 0,
    submittedBy: auth.uid,
    uploaderEmail: auth.email,
    rightsConfirmed: true,
    rightsConfirmedAt: now,
    isOriginalAudio: false,
    category: genre.toLowerCase(),
    createdAt: now,
    updatedAt: now
  };

  await persistTrackRecord(newTrack, auth.bearerToken);

  return {
    success: true,
    status: 201,
    track: newTrack,
    message: "Submitted for review. Your track will appear in Creator X Music Discovery once approved by an administrator."
  };
}

export async function getCreatorSubmissions(auth: MusicAuthIdentity & { bearerToken?: string }) {
  if (!auth.authenticated) {
    return { success: false, status: 401, error: "Authentication required." };
  }

  const all = await fetchAllMusicTracksFromSources({ userToken: auth.bearerToken, adminView: false });
  const mine = all.filter(
    (t) =>
      t.sourceType === "creator_submission" &&
      ((auth.uid && t.submittedBy === auth.uid) ||
        (auth.email && t.uploaderEmail?.toLowerCase() === auth.email.toLowerCase()))
  );

  mine.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return { success: true, status: 200, tracks: mine };
}

export async function listAdminMusicTracks(params: { status?: string; q?: string }) {
  const all = await fetchAllMusicTracksFromSources({ adminView: true });
  const counts = {
    total: all.length,
    approved: all.filter((t) => t.status === "approved").length,
    pending: all.filter((t) => t.status === "pending").length,
    unpublished: all.filter((t) => t.status === "unpublished").length,
    rejected: all.filter((t) => t.status === "rejected").length
  };

  let list = [...all];
  const statusFilter = (params.status || "all").trim().toLowerCase();
  const q = (params.q || "").trim().toLowerCase();

  if (statusFilter !== "all") {
    list = list.filter((t) => t.status === statusFilter);
  }
  if (q) {
    list = list.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.genre.toLowerCase().includes(q) ||
        (t.uploaderEmail || "").toLowerCase().includes(q)
    );
  }

  list.sort((a, b) => {
    if (a.status === "pending" && b.status !== "pending") return -1;
    if (b.status === "pending" && a.status !== "pending") return 1;
    return b.createdAt.localeCompare(a.createdAt);
  });

  return { success: true, tracks: list, counts };
}

export async function createAdminMusicTrack(
  body: any,
  auth: MusicAuthIdentity
): Promise<{ success: boolean; status: number; track?: MusicTrackRecord; error?: string }> {
  const title = typeof body?.title === "string" ? body.title.trim().slice(0, 120) : "";
  const artist = typeof body?.artist === "string" ? body.artist.trim().slice(0, 80) : "";
  const genre = typeof body?.genre === "string" && body.genre.trim() ? body.genre.trim().slice(0, 40) : "Other";
  const description = typeof body?.description === "string" ? body.description.trim().slice(0, 500) : "";
  const audioUrl = typeof body?.audioUrl === "string" ? body.audioUrl.trim() : "";
  const coverUrl = typeof body?.coverUrl === "string" && body.coverUrl.trim() ? body.coverUrl.trim() : undefined;
  const durationSeconds = Math.max(1, Math.min(900, Math.round(Number(body?.durationSeconds || 30))));
  const isRecommended = Boolean(body?.isRecommended);
  const publishImmediately = body?.publishImmediately !== false;
  const mimeType = typeof body?.mimeType === "string" ? body.mimeType.trim().slice(0, 60) : undefined;
  const fileSizeBytes = typeof body?.fileSizeBytes === "number" ? body.fileSizeBytes : undefined;

  if (!title) {
    return { success: false, status: 400, error: "Song title is required." };
  }
  if (!artist) {
    return { success: false, status: 400, error: "Artist name is required." };
  }
  if (!validateAudioOrCoverUrl(audioUrl, "audio")) {
    return { success: false, status: 400, error: "A valid uploaded audio file (MP3, WAV, M4A, or OGG) is required." };
  }
  if (coverUrl && !validateAudioOrCoverUrl(coverUrl, "cover")) {
    return { success: false, status: 400, error: "Invalid cover artwork URL." };
  }

  const now = new Date().toISOString();
  const track: MusicTrackRecord = {
    id: `cxm_adm_${Date.now()}_${crypto.randomUUID().slice(0, 6)}`,
    title,
    artist,
    genre,
    description,
    durationSeconds,
    audioUrl,
    coverUrl,
    mimeType,
    fileSizeBytes,
    sourceType: "admin_catalogue",
    status: publishImmediately ? "approved" : "unpublished",
    isRecommended,
    usageCount: 0,
    submittedBy: auth.uid,
    uploaderEmail: auth.email || "admin@creatorx.app",
    rightsConfirmed: true,
    rightsConfirmedAt: now,
    reviewedBy: auth.email || "admin@creatorx.app",
    reviewedAt: now,
    isOriginalAudio: false,
    category: genre.toLowerCase(),
    createdAt: now,
    updatedAt: now
  };

  await persistTrackRecord(track);
  return { success: true, status: 201, track };
}

export async function updateAdminMusicTrack(
  trackId: string,
  body: any,
  auth: MusicAuthIdentity
): Promise<{ success: boolean; status: number; track?: MusicTrackRecord; error?: string }> {
  const all = await fetchAllMusicTracksFromSources({ adminView: true });
  const existing = all.find((t) => t.id === trackId);
  if (!existing) {
    return { success: false, status: 404, error: "Track not found." };
  }

  const nextTitle = typeof body?.title === "string" && body.title.trim() ? body.title.trim().slice(0, 120) : existing.title;
  const nextArtist = typeof body?.artist === "string" && body.artist.trim() ? body.artist.trim().slice(0, 80) : existing.artist;
  const nextGenre = typeof body?.genre === "string" && body.genre.trim() ? body.genre.trim().slice(0, 40) : existing.genre;
  const nextDesc = typeof body?.description === "string" ? body.description.trim().slice(0, 500) : existing.description;
  const nextDuration =
    body?.durationSeconds !== undefined
      ? Math.max(1, Math.min(900, Math.round(Number(body.durationSeconds || existing.durationSeconds))))
      : existing.durationSeconds;
  const nextCover =
    body?.coverUrl === null
      ? undefined
      : typeof body?.coverUrl === "string" && body.coverUrl.trim()
      ? body.coverUrl.trim()
      : existing.coverUrl;

  if (nextCover && !validateAudioOrCoverUrl(nextCover, "cover")) {
    return { success: false, status: 400, error: "Invalid cover artwork URL." };
  }

  let nextStatus = existing.status;
  if (typeof body?.status === "string") {
    const s = body.status.toLowerCase();
    if (s === "approved" || s === "unpublished" || s === "rejected" || s === "pending") {
      nextStatus = s;
    } else {
      return { success: false, status: 400, error: "Invalid moderation status." };
    }
  }

  const now = new Date().toISOString();
  const updated: MusicTrackRecord = {
    ...existing,
    title: nextTitle,
    artist: nextArtist,
    genre: nextGenre,
    category: nextGenre.toLowerCase(),
    description: nextDesc,
    durationSeconds: nextDuration,
    coverUrl: nextCover,
    isRecommended: body?.isRecommended !== undefined ? Boolean(body.isRecommended) : existing.isRecommended,
    status: nextStatus,
    moderationNote:
      typeof body?.moderationNote === "string" ? body.moderationNote.trim().slice(0, 300) : existing.moderationNote,
    reviewedBy: nextStatus !== existing.status ? auth.email || "admin@creatorx.app" : existing.reviewedBy,
    reviewedAt: nextStatus !== existing.status ? now : existing.reviewedAt,
    updatedAt: now
  };

  await persistTrackRecord(updated);
  return { success: true, status: 200, track: updated };
}

function tryDeleteLocalMediaUrl(mediaUrl?: string) {
  if (!mediaUrl || !mediaUrl.startsWith("/api/media/file/")) return;
  const filename = mediaUrl.slice("/api/media/file/".length);
  if (!/^[a-zA-Z0-9_-]+\.(mp4|webm|mov|jpg|png|webp|mp3|wav|ogg|m4a)$/.test(filename)) return;
  try {
    const { uploadsDir } = getDataPaths();
    const resolved = path.resolve(uploadsDir, filename);
    if (resolved.startsWith(uploadsDir + path.sep) && fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
    }
  } catch {
    // ignore cleanup failure
  }
}

export async function deleteAdminMusicTrack(
  trackId: string
): Promise<{ success: boolean; status: number; error?: string }> {
  const all = await fetchAllMusicTracksFromSources({ adminView: true });
  const target = all.find((t) => t.id === trackId);
  if (!target) {
    return { success: false, status: 404, error: "Track not found." };
  }

  // Remove from local JSON store
  const local = readLocalMusicTracks();
  writeLocalMusicTracks(local.filter((t) => t.id !== trackId));

  // Remove from Supabase creator_music
  try {
    const serviceClient = getSupabaseServiceRoleClient();
    if (serviceClient) {
      await serviceClient.from("creator_music").delete().eq("id", trackId);
      // Clean up Supabase Storage object if stored in creator-music bucket
      const extractBucketPath = (u?: string) => {
        if (!u) return null;
        const marker = "/storage/v1/object/public/creator-music/";
        const idx = u.indexOf(marker);
        return idx >= 0 ? decodeURIComponent(u.slice(idx + marker.length)) : null;
      };
      const pathsToRemove = [extractBucketPath(target.audioUrl), extractBucketPath(target.coverUrl)].filter(
        (p): p is string => Boolean(p)
      );
      if (pathsToRemove.length > 0) {
        await serviceClient.storage.from("creator-music").remove(pathsToRemove);
      }
    }
  } catch {
    // Non-fatal fallback
  }

  tryDeleteLocalMediaUrl(target.audioUrl);
  tryDeleteLocalMediaUrl(target.coverUrl);

  return { success: true, status: 200 };
}

// =====================================================================
// EPIDEMIC SOUND PARTNER API INTEGRATION (api.epidemicsound.com/v0)
// Server-only: EPIDEMIC_SOUND_API_KEY is never exposed to clients.
// =====================================================================

const EPIDEMIC_API_BASE = "https://api.epidemicsound.com/v0";
const EPIDEMIC_TRACK_ID_RE = /^[a-zA-Z0-9_-]{3,80}$/;

const epidemicSignedAudioCache = new Map<
  string,
  { url: string; contentType?: string; expiresAt: number }
>();

let epidemicParametersCache: {
  genres: { genre: string; slug: string; count: number }[];
  moods: { mood: string; slug: string; count: number }[];
  expiresAt: number;
} | null = null;

export function getEpidemicApiKey(): string | null {
  const raw = (process.env.EPIDEMIC_SOUND_API_KEY || "")
    .trim()
    .replace(/^["']+|["']+$/g, "")
    .trim();
  if (
    !raw ||
    raw.length < 12 ||
    raw.toLowerCase().includes("your_epidemic") ||
    raw.toLowerCase().includes("your-api-key") ||
    raw.toLowerCase().includes("placeholder")
  ) {
    return null;
  }
  return raw;
}

export function isEpidemicSoundConfigured(): boolean {
  return Boolean(getEpidemicApiKey());
}

export function anonymizeEpidemicPartnerUserId(auth?: MusicAuthIdentity, fallbackGuest?: string): string {
  const rawSeed = auth?.authenticated && auth.uid ? `u:${auth.uid}` : `g:${fallbackGuest || "creatorx"}`;
  const digest = crypto.createHash("sha256").update(rawSeed).digest("hex").slice(0, 24);
  return auth?.authenticated && auth.uid ? `cx_u_${digest}` : `cx_g_${digest}`;
}

function buildEpidemicHeaders(apiKey: string, partnerUserId: string): Record<string, string> {
  return {
    Accept: "application/json",
    Authorization: `Bearer ${apiKey}`,
    "x-partner-user-id": partnerUserId
  };
}

function isAllowedEpidemicCdnUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      host.startsWith("169.254.") ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      host.endsWith(".local") ||
      host.endsWith(".internal")
    ) {
      return false;
    }
    return (
      host === "api.epidemicsound.com" ||
      host.endsWith(".epidemicsound.com") ||
      host.endsWith(".cloudfront.net") ||
      host.endsWith(".fastly.net") ||
      host.endsWith(".fastlylb.net") ||
      host.endsWith(".akamaized.net") ||
      host.endsWith(".akamaihd.net")
    );
  } catch {
    return false;
  }
}

function classifyEpidemicApiError(
  status: number,
  bodyText = ""
): { status: number; code: string; error: string } {
  let upstreamMsg = "";
  try {
    const parsed = JSON.parse(bodyText);
    upstreamMsg = String(parsed?.message || parsed?.error?.message || parsed?.error || parsed?.detail || "").trim();
  } catch {
    upstreamMsg = bodyText.replace(/<[^>]+>/g, " ").trim().slice(0, 180);
  }

  if (status === 401) {
    return {
      status: 401,
      code: "EPIDEMIC_AUTH_FAILED",
      error: "Epidemic Sound authentication failed (401). Please verify that EPIDEMIC_SOUND_API_KEY is valid."
    };
  }
  if (status === 403) {
    return {
      status: 403,
      code: "EPIDEMIC_PERMISSION_DENIED",
      error: upstreamMsg
        ? `Epidemic Sound access denied (403): ${upstreamMsg}`
        : "Epidemic Sound API permission denied (403). Your current API plan or key scopes may restrict this operation."
    };
  }
  if (status === 402 || status === 429) {
    return {
      status: 429,
      code: "EPIDEMIC_QUOTA_EXCEEDED",
      error: upstreamMsg
        ? `Epidemic Sound API quota or rate limit reached: ${upstreamMsg}`
        : "Epidemic Sound API credit quota or rate limit exceeded. Please try again later."
    };
  }
  if (status === 404) {
    return {
      status: 404,
      code: "EPIDEMIC_TRACK_NOT_FOUND",
      error: "The requested Epidemic Sound track was not found or is no longer available."
    };
  }
  return {
    status: status >= 400 && status < 600 ? status : 502,
    code: "EPIDEMIC_API_ERROR",
    error: upstreamMsg
      ? `Epidemic Sound API error (${status}): ${upstreamMsg}`
      : `Epidemic Sound API returned status ${status}.`
  };
}

function formatTagLabel(raw: any): string {
  const s =
    typeof raw === "string"
      ? raw
      : raw?.displayName || raw?.name || raw?.label || raw?.tag || raw?.slug || raw?.id || "";
  return String(s)
    .trim()
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function extractTagSlug(raw: any): string {
  const s =
    typeof raw === "string"
      ? raw
      : raw?.slug || raw?.id || raw?.tag || raw?.name || raw?.displayName || "";
  return String(s).trim().toLowerCase().replace(/\s+/g, "-");
}

function normalizeEpidemicTrack(raw: any): MusicTrackRecord {
  const rawId = String(raw?.id || raw?.trackId || "").trim();

  // Extract artists from standard v0 shapes (`artists[]`, `creatives.mainArtists[]`, `mainArtist`)
  const artistNames: string[] = [];
  if (Array.isArray(raw?.artists)) {
    for (const a of raw.artists) {
      const n = typeof a === "string" ? a : a?.name || a?.displayName;
      if (n && !artistNames.includes(String(n).trim())) artistNames.push(String(n).trim());
    }
  }
  if (artistNames.length === 0 && Array.isArray(raw?.creatives?.mainArtists)) {
    for (const a of raw.creatives.mainArtists) {
      const n = typeof a === "string" ? a : a?.name || a?.displayName;
      if (n && !artistNames.includes(String(n).trim())) artistNames.push(String(n).trim());
    }
  }
  if (artistNames.length === 0 && raw?.mainArtist) {
    const n = typeof raw.mainArtist === "string" ? raw.mainArtist : raw.mainArtist?.name;
    if (n) artistNames.push(String(n).trim());
  }
  const artist = artistNames.length > 0 ? artistNames.join(", ") : "Epidemic Sound";

  // Extract genres and moods
  const rawGenres = Array.isArray(raw?.genres) ? raw.genres : raw?.mainGenre ? [raw.mainGenre] : [];
  const genres = rawGenres.map(formatTagLabel).filter(Boolean);
  const rawMoods = Array.isArray(raw?.moods) ? raw.moods : [];
  const moods = rawMoods.map(formatTagLabel).filter(Boolean);
  const primaryGenre = genres[0] || moods[0] || "Music";

  // Normalize duration to seconds (handle seconds vs ms safely)
  const rawDur = Number(raw?.duration ?? raw?.length ?? 30);
  const durationSec = Number.isFinite(rawDur) && rawDur > 0
    ? rawDur > 1800
      ? Math.round(rawDur / 1000)
      : Math.round(rawDur)
    : 30;

  const images = raw?.images && typeof raw.images === "object" ? raw.images : {};
  const coverUrlCandidate =
    images.M ||
    images.S ||
    images.L ||
    images.XS ||
    images.default ||
    raw?.coverUrl ||
    raw?.imageUrl ||
    undefined;

  const bpmNum = Number(raw?.bpm);
  const now = new Date().toISOString();
  const moodDesc = moods.length > 0 ? `Mood: ${moods.slice(0, 3).join(", ")}` : "";
  const bpmDesc = Number.isFinite(bpmNum) && bpmNum > 0 ? `${Math.round(bpmNum)} BPM` : "";
  const desc = [moodDesc, bpmDesc].filter(Boolean).join(" · ");

  return {
    id: `es_${rawId}`,
    provider: "epidemic_sound",
    providerTrackId: rawId,
    title: String(raw?.title || "Untitled Track").trim(),
    artist,
    genre: primaryGenre,
    genres,
    moods,
    bpm: Number.isFinite(bpmNum) && bpmNum > 0 ? Math.round(bpmNum) : undefined,
    hasVocals: typeof raw?.hasVocals === "boolean" ? raw.hasVocals : undefined,
    isPreviewOnly: Boolean(raw?.isPreviewOnly),
    attributionText: "Epidemic Sound",
    description: desc,
    durationSeconds: Math.max(1, Math.min(1800, durationSec)),
    audioUrl: `/api/music/epidemic/audio/${encodeURIComponent(rawId)}`,
    coverUrl: typeof coverUrlCandidate === "string" && coverUrlCandidate.startsWith("https://") ? coverUrlCandidate : undefined,
    mimeType: "audio/mpeg",
    sourceType: "epidemic_sound",
    status: "approved",
    isRecommended: false,
    usageCount: 0,
    rightsConfirmed: true,
    isOriginalAudio: false,
    category: primaryGenre.toLowerCase(),
    createdAt: raw?.releaseDate || raw?.createdAt || now,
    updatedAt: now
  };
}

export async function getEpidemicParameters(partnerUserId: string): Promise<{
  genres: { genre: string; slug: string; count: number }[];
  moods: { mood: string; slug: string; count: number }[];
}> {
  if (epidemicParametersCache && Date.now() < epidemicParametersCache.expiresAt) {
    return {
      genres: epidemicParametersCache.genres,
      moods: epidemicParametersCache.moods
    };
  }

  const apiKey = getEpidemicApiKey();
  if (!apiKey) return { genres: [], moods: [] };

  try {
    const resp = await fetch(`${EPIDEMIC_API_BASE}/tracks/parameters`, {
      method: "GET",
      headers: buildEpidemicHeaders(apiKey, partnerUserId),
      signal: AbortSignal.timeout(6000)
    });
    if (!resp.ok) return { genres: [], moods: [] };
    const json: any = await resp.json();
    const rawGenres = Array.isArray(json?.genres) ? json.genres : [];
    const rawMoods = Array.isArray(json?.moods) ? json.moods : [];
    const genres = rawGenres
      .map((g: any) => ({
        genre: formatTagLabel(g),
        slug: extractTagSlug(g),
        count: Number(g?.count || 0)
      }))
      .filter((g: any) => g.genre && g.slug)
      .slice(0, 30);
    const moods = rawMoods
      .map((m: any) => ({
        mood: formatTagLabel(m),
        slug: extractTagSlug(m),
        count: Number(m?.count || 0)
      }))
      .filter((m: any) => m.mood && m.slug)
      .slice(0, 30);

    epidemicParametersCache = {
      genres,
      moods,
      expiresAt: Date.now() + 30 * 60 * 1000
    };
    return { genres, moods };
  } catch {
    return { genres: [], moods: [] };
  }
}

export async function searchEpidemicSoundTracks(params: {
  q?: string;
  genre?: string;
  mood?: string;
  sort?: string;
  limit?: number;
  offset?: number;
  auth?: MusicAuthIdentity;
  guestId?: string;
}): Promise<{
  success: boolean;
  status: number;
  code?: string;
  error?: string;
  tracks: MusicTrackRecord[];
  genres: { genre: string; slug: string; count: number }[];
  moods: { mood: string; slug: string; count: number }[];
  total: number;
  nextOffset: number | null;
}> {
  const apiKey = getEpidemicApiKey();
  if (!apiKey) {
    return {
      success: false,
      status: 503,
      code: "EPIDEMIC_API_KEY_MISSING",
      error: "Epidemic Sound is not configured on the server yet. Add EPIDEMIC_SOUND_API_KEY in your server environment.",
      tracks: [],
      genres: [],
      moods: [],
      total: 0,
      nextOffset: null
    };
  }

  const partnerUserId = anonymizeEpidemicPartnerUserId(params.auth, params.guestId);
  const term = String(params.q || "").trim().slice(0, 500);
  const limit = Math.max(1, Math.min(60, Math.round(Number(params.limit || 24))));
  const offset = Math.max(0, Math.min(term ? 500 : 2000, Math.round(Number(params.offset || 0))));

  const qs = new URLSearchParams();
  if (term) qs.set("term", term);
  qs.set("limit", String(limit));
  qs.set("offset", String(offset));

  const cleanGenre = String(params.genre || "").trim();
  if (cleanGenre && cleanGenre.toLowerCase() !== "all") {
    qs.append("genre", cleanGenre.toLowerCase().replace(/\s+/g, "-"));
  }
  const cleanMood = String(params.mood || "").trim();
  if (cleanMood && cleanMood.toLowerCase() !== "all") {
    qs.append("mood", cleanMood.toLowerCase().replace(/\s+/g, "-"));
  }

  const allowedSorts = new Set(["relevance", "popularity", "date", "title", "bpm", "duration"]);
  const sort = params.sort && allowedSorts.has(params.sort) ? params.sort : term ? "relevance" : "popularity";
  qs.set("sort", sort);
  if (sort === "popularity" || sort === "date") {
    qs.set("order", "desc");
  }

  const headers = buildEpidemicHeaders(apiKey, partnerUserId);

  try {
    let resp = await fetch(`${EPIDEMIC_API_BASE}/tracks/search?${qs.toString()}`, {
      method: "GET",
      headers,
      signal: AbortSignal.timeout(10000)
    });

    // If an account/query without `term` prefers the browse endpoint `/v0/tracks`
    if (!resp.ok && resp.status === 400 && !term) {
      const browseQs = new URLSearchParams(qs);
      browseQs.delete("sort");
      browseQs.delete("order");
      resp = await fetch(`${EPIDEMIC_API_BASE}/tracks?${browseQs.toString()}`, {
        method: "GET",
        headers,
        signal: AbortSignal.timeout(10000)
      });
    }

    if (!resp.ok) {
      const bodyText = await resp.text().catch(() => "");
      const classified = classifyEpidemicApiError(resp.status, bodyText);
      return {
        success: false,
        ...classified,
        tracks: [],
        genres: [],
        moods: [],
        total: 0,
        nextOffset: null
      };
    }

    const payload: any = await resp.json();
    const rawTracks: any[] = Array.isArray(payload?.tracks)
      ? payload.tracks
      : Array.isArray(payload?.data)
      ? payload.data
      : Array.isArray(payload?.items)
      ? payload.items
      : [];

    const tracks = rawTracks
      .filter((t) => t && (t.id || t.trackId))
      .map(normalizeEpidemicTrack);

    // Build genres & moods from response facets, tracks, or cached parameters
    const genreMap = new Map<string, { genre: string; slug: string; count: number }>();
    const moodMap = new Map<string, { mood: string; slug: string; count: number }>();

    const facetGenres = payload?.facets?.genres || payload?.meta?.facets?.genres;
    if (Array.isArray(facetGenres)) {
      for (const fg of facetGenres) {
        const label = formatTagLabel(fg);
        const slug = extractTagSlug(fg);
        if (label && slug) {
          genreMap.set(slug, { genre: label, slug, count: Number(fg?.count || 0) });
        }
      }
    }
    for (const tr of tracks) {
      for (const g of tr.genres || []) {
        const slug = extractTagSlug(g);
        const cur = genreMap.get(slug);
        genreMap.set(slug, { genre: g, slug, count: (cur?.count || 0) + 1 });
      }
      for (const m of tr.moods || []) {
        const slug = extractTagSlug(m);
        const cur = moodMap.get(slug);
        moodMap.set(slug, { mood: m, slug, count: (cur?.count || 0) + 1 });
      }
    }

    if (genreMap.size === 0) {
      const paramLists = await getEpidemicParameters(partnerUserId);
      for (const pg of paramLists.genres) genreMap.set(pg.slug, pg);
      for (const pm of paramLists.moods) moodMap.set(pm.slug, pm);
    }

    const genres = Array.from(genreMap.values()).sort((a, b) => b.count - a.count).slice(0, 20);
    const moods = Array.from(moodMap.values()).sort((a, b) => b.count - a.count).slice(0, 20);

    const total = Number(payload?.pagination?.count ?? payload?.total ?? tracks.length);
    const hasNext = Boolean(payload?.links?.next) || tracks.length >= limit;

    return {
      success: true,
      status: 200,
      tracks,
      genres,
      moods,
      total,
      nextOffset: hasNext ? offset + tracks.length : null
    };
  } catch (err: any) {
    const isTimeout = err?.name === "TimeoutError" || err?.name === "AbortError";
    return {
      success: false,
      status: isTimeout ? 504 : 502,
      code: "EPIDEMIC_UNREACHABLE",
      error: isTimeout
        ? "Epidemic Sound API request timed out. Please retry."
        : "Unable to connect to Epidemic Sound API. Check network connectivity and try again.",
      tracks: [],
      genres: [],
      moods: [],
      total: 0,
      nextOffset: null
    };
  }
}

async function resolveEpidemicAudioTarget(
  trackId: string,
  partnerUserId: string
): Promise<
  | { success: true; url: string; contentType?: string }
  | { success: false; status: number; code: string; error: string }
> {
  if (!EPIDEMIC_TRACK_ID_RE.test(trackId)) {
    return { success: false, status: 400, code: "INVALID_TRACK_ID", error: "Invalid Epidemic Sound track ID." };
  }

  const cached = epidemicSignedAudioCache.get(trackId);
  if (cached && Date.now() < cached.expiresAt - 60_000 && isAllowedEpidemicCdnUrl(cached.url)) {
    return { success: true, url: cached.url, contentType: cached.contentType };
  }

  const apiKey = getEpidemicApiKey();
  if (!apiKey) {
    return {
      success: false,
      status: 503,
      code: "EPIDEMIC_API_KEY_MISSING",
      error: "EPIDEMIC_SOUND_API_KEY is not configured on the server."
    };
  }

  const headers = buildEpidemicHeaders(apiKey, partnerUserId);
  const safeId = encodeURIComponent(trackId);

  const extractUrlFromResponse = async (
    resp: Response
  ): Promise<{ url?: string; expiresAt?: number; contentType?: string }> => {
    if (resp.status >= 300 && resp.status < 400) {
      const loc = resp.headers.get("location");
      if (loc) {
        return { url: loc, expiresAt: Date.now() + 20 * 60 * 1000 };
      }
    }
    const ct = (resp.headers.get("content-type") || "").toLowerCase();
    if (ct.includes("application/json")) {
      const data: any = await resp.json().catch(() => ({}));
      const u = data?.url || data?.downloadUrl || data?.stream_url || data?.streamUrl || data?.hlsUrl;
      const expStr = data?.expiration || data?.expires_at || data?.expiresAt;
      const parsedExp = expStr ? Date.parse(expStr) : NaN;
      const expiresAt = Number.isFinite(parsedExp) ? parsedExp : Date.now() + 20 * 60 * 1000;
      return { url: typeof u === "string" ? u : undefined, expiresAt };
    }
    return {};
  };

  try {
    // 1. Prefer MP3 download endpoint (supports HTTP Range + universal <audio crossOrigin> + WebAudio video mixing)
    const dlResp = await fetch(`${EPIDEMIC_API_BASE}/tracks/${safeId}/download?format=mp3&quality=normal`, {
      method: "GET",
      headers,
      redirect: "manual",
      signal: AbortSignal.timeout(10000)
    });

    if (dlResp.ok || (dlResp.status >= 300 && dlResp.status < 400)) {
      const extracted = await extractUrlFromResponse(dlResp);
      if (extracted.url && isAllowedEpidemicCdnUrl(extracted.url)) {
        epidemicSignedAudioCache.set(trackId, {
          url: extracted.url,
          contentType: "audio/mpeg",
          expiresAt: extracted.expiresAt || Date.now() + 20 * 60 * 1000
        });
        return { success: true, url: extracted.url, contentType: "audio/mpeg" };
      }
    }

    // 2. Fallback to `/v0/tracks/{trackId}/stream` if `/download` is restricted by plan or preview-only track
    const streamResp = await fetch(`${EPIDEMIC_API_BASE}/tracks/${safeId}/stream`, {
      method: "GET",
      headers,
      redirect: "manual",
      signal: AbortSignal.timeout(10000)
    });

    if (streamResp.ok || (streamResp.status >= 300 && streamResp.status < 400)) {
      const extracted = await extractUrlFromResponse(streamResp);
      if (extracted.url && isAllowedEpidemicCdnUrl(extracted.url)) {
        const lower = extracted.url.toLowerCase();
        const isHls = lower.includes(".m3u8") || lower.includes("/hls/");
        epidemicSignedAudioCache.set(trackId, {
          url: extracted.url,
          contentType: isHls ? "application/vnd.apple.mpegurl" : "audio/mpeg",
          expiresAt: extracted.expiresAt || Date.now() + 10 * 60 * 1000
        });
        return {
          success: true,
          url: extracted.url,
          contentType: isHls ? "application/vnd.apple.mpegurl" : "audio/mpeg"
        };
      }
    }

    const failStatus = streamResp.ok ? dlResp.status : streamResp.status;
    const failBody = await (streamResp.ok ? dlResp : streamResp).text().catch(() => "");
    return {
      success: false,
      ...classifyEpidemicApiError(failStatus || 403, failBody)
    };
  } catch {
    return {
      success: false,
      status: 502,
      code: "EPIDEMIC_STREAM_UNREACHABLE",
      error: "Unable to resolve Epidemic Sound audio stream right now."
    };
  }
}

export async function proxyEpidemicAudioStream(params: {
  req: any;
  res: any;
  trackId: string;
  auth?: MusicAuthIdentity;
}) {
  const { req, res, trackId, auth } = params;
  const guestHeader =
    typeof req?.headers?.["x-guest-id"] === "string" ? req.headers["x-guest-id"] : undefined;
  const partnerUserId = anonymizeEpidemicPartnerUserId(auth, guestHeader);

  const resolved = await resolveEpidemicAudioTarget(trackId, partnerUserId);
  if (!("url" in resolved)) {
    return res.status(resolved.status).json({
      success: false,
      code: resolved.code,
      error: resolved.error
    });
  }

  try {
    const forwardHeaders: Record<string, string> = {};
    if (typeof req?.headers?.range === "string" && req.headers.range.trim()) {
      forwardHeaders["Range"] = req.headers.range.trim();
    }

    const upstream = await fetch(resolved.url, {
      method: "GET",
      headers: forwardHeaders,
      signal: AbortSignal.timeout(15000)
    });

    if (!upstream.ok && upstream.status !== 206) {
      // Signed URL may have expired early; clear cache once
      epidemicSignedAudioCache.delete(trackId);
      return res.status(upstream.status === 403 ? 403 : 502).json({
        success: false,
        code: "EPIDEMIC_CDN_ERROR",
        error: "Epidemic Sound audio stream could not be fetched. Please try playing again."
      });
    }

    const ct = upstream.headers.get("content-type") || resolved.contentType || "audio/mpeg";
    const cl = upstream.headers.get("content-length");
    const cr = upstream.headers.get("content-range");
    const ar = upstream.headers.get("accept-ranges") || "bytes";

    res.status(upstream.status === 206 ? 206 : 200);
    res.setHeader("Content-Type", ct);
    res.setHeader("Accept-Ranges", ar);
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Cache-Control", "private, max-age=1800");
    if (cl) res.setHeader("Content-Length", cl);
    if (cr) res.setHeader("Content-Range", cr);

    const arrayBuf = await upstream.arrayBuffer();
    return res.send(Buffer.from(arrayBuf));
  } catch {
    return res.status(502).json({
      success: false,
      code: "EPIDEMIC_STREAM_ERROR",
      error: "Failed to stream Epidemic Sound audio."
    });
  }
}

