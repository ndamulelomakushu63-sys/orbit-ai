import express from "express";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { GoogleGenAI, Type } from "@google/genai";
import {
  resolveMusicAuth,
  getPublicCatalogue,
  incrementTrackUsage,
  submitCreatorMusicTrack,
  getCreatorSubmissions,
  listAdminMusicTracks,
  createAdminMusicTrack,
  updateAdminMusicTrack,
  deleteAdminMusicTrack,
  uploadMusicBinaryAsset,
  isEpidemicSoundConfigured,
  searchEpidemicSoundTracks,
  proxyEpidemicAudioStream
} from "./music-backend";
import { supabase, isSupabaseConfigured } from "./supabase";

const DATA_DIR = path.resolve(process.cwd(), "data");
const UPLOADS_DIR = path.resolve(DATA_DIR, "uploads");
const STUDIO_CONTENT_FILE = path.resolve(DATA_DIR, "creatorx_content.json");
const CREATOR_ACCOUNT_STATE_FILE = path.resolve(DATA_DIR, "creator_account_state.json");

const ALLOWED_MEDIA_MIME_TO_EXT: Record<string, { ext: string; kind: "video" | "image" | "audio" | "document"; maxBytes: number }> = {
  "video/mp4": { ext: "mp4", kind: "video", maxBytes: 100 * 1024 * 1024 },
  "video/webm": { ext: "webm", kind: "video", maxBytes: 100 * 1024 * 1024 },
  "video/quicktime": { ext: "mov", kind: "video", maxBytes: 100 * 1024 * 1024 },
  "image/jpeg": { ext: "jpg", kind: "image", maxBytes: 15 * 1024 * 1024 },
  "image/jpg": { ext: "jpg", kind: "image", maxBytes: 15 * 1024 * 1024 },
  "image/png": { ext: "png", kind: "image", maxBytes: 15 * 1024 * 1024 },
  "image/webp": { ext: "webp", kind: "image", maxBytes: 15 * 1024 * 1024 },
  "application/pdf": { ext: "pdf", kind: "document", maxBytes: 10 * 1024 * 1024 },
  "audio/mpeg": { ext: "mp3", kind: "audio", maxBytes: 25 * 1024 * 1024 },
  "audio/mp3": { ext: "mp3", kind: "audio", maxBytes: 25 * 1024 * 1024 },
  "audio/wav": { ext: "wav", kind: "audio", maxBytes: 25 * 1024 * 1024 },
  "audio/x-wav": { ext: "wav", kind: "audio", maxBytes: 25 * 1024 * 1024 },
  "audio/wave": { ext: "wav", kind: "audio", maxBytes: 25 * 1024 * 1024 },
  "audio/ogg": { ext: "ogg", kind: "audio", maxBytes: 25 * 1024 * 1024 },
  "audio/mp4": { ext: "m4a", kind: "audio", maxBytes: 25 * 1024 * 1024 },
  "audio/m4a": { ext: "m4a", kind: "audio", maxBytes: 25 * 1024 * 1024 },
  "audio/x-m4a": { ext: "m4a", kind: "audio", maxBytes: 25 * 1024 * 1024 },
  "audio/aac": { ext: "m4a", kind: "audio", maxBytes: 25 * 1024 * 1024 },
  "audio/webm": { ext: "webm", kind: "audio", maxBytes: 25 * 1024 * 1024 },
};

const EXT_TO_MIME: Record<string, string> = {
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  pdf: "application/pdf",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  ogg: "audio/ogg",
  m4a: "audio/mp4",
};

function ensureDir(dir: string) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function resolveSafeUploadPath(filename: string): string | null {
  if (!filename || !/^[a-zA-Z0-9_-]+\.(mp4|webm|mov|jpg|png|webp|pdf|mp3|wav|ogg|m4a)$/.test(filename)) {
    return null;
  }
  const resolved = path.resolve(UPLOADS_DIR, filename);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

function readJsonFile<T>(filePath: string, fallback: T): T {
  try {
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, "utf-8");
      return JSON.parse(raw) as T;
    }
  } catch (err) {
    console.warn("[Studio Server] Failed reading JSON file:", filePath, err);
  }
  return fallback;
}

function writeJsonFile(filePath: string, data: unknown) {
  ensureDir(DATA_DIR);
  const resolved = path.resolve(filePath);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error("Invalid data path");
  }
  fs.writeFileSync(resolved, JSON.stringify(data, null, 2), "utf-8");
}

function createStudioGeminiClient(): { ai: GoogleGenAI | null; reason?: string } {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "your_gemini_api_key_here") {
    return {
      ai: null,
      reason: "GEMINI_API_KEY is not configured in server environment variables."
    };
  }
  return {
    ai: new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build"
        }
      }
    })
  };
}

function parseDataUrlImage(input: unknown): { mimeType: string; data: string } | null {
  if (typeof input !== "string" || !input.trim()) return null;
  const trimmed = input.trim();
  const match = trimmed.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) return null;
  const normalizedMime = match[1].toLowerCase() === "image/jpg" ? "image/jpeg" : match[1].toLowerCase();
  return { mimeType: normalizedMime, data: match[2] };
}

function formatGeminiFailure(err: any, model: string): { status: number; code: string; error: string } {
  const rawMessage = String(err?.message || err || "Gemini API request failed.");
  const statusNum = Number(err?.status || err?.statusCode || 0);
  const lower = rawMessage.toLowerCase();

  if (
    statusNum === 401 ||
    lower.includes("api key not valid") ||
    lower.includes("access_token_type_unsupported") ||
    lower.includes("unauthenticated")
  ) {
    return {
      status: 401,
      code: "GEMINI_API_KEY_REQUIRED",
      error: `A valid Gemini API key is required for ${model}. Attach or activate a key in AI Studio Settings > Secrets (or select a paid key if prompted).`
    };
  }

  if (
    statusNum === 402 ||
    statusNum === 403 ||
    lower.includes("billing") ||
    lower.includes("paid") ||
    lower.includes("permission_denied") ||
    lower.includes("api_key")
  ) {
    return {
      status: statusNum === 403 ? 403 : 402,
      code: "PAID_KEY_OR_PERMISSION_REQUIRED",
      error: `Model ${model} requires an enabled paid Gemini API key or billing permissions. (${rawMessage})`
    };
  }

  if (statusNum === 429 || lower.includes("quota") || lower.includes("rate limit")) {
    return {
      status: 429,
      code: "RATE_LIMIT_OR_QUOTA",
      error: `Gemini API rate limit or quota reached for ${model}. (${rawMessage})`
    };
  }

  return {
    status: statusNum >= 400 && statusNum < 600 ? statusNum : 502,
    code: "GEMINI_API_ERROR",
    error: rawMessage
  };
}

export interface StudioServerDeps {
  verifyUserSessionToken: (token?: string | null) => { uid: string; email: string } | null;
  verifyAdminSessionToken?: (token?: string | null) => boolean;
  isAuthorizedAdminEmail?: (email?: string | null) => boolean;
  parseCookies: (req: express.Request) => Record<string, string>;
}

export function registerStudioServerRoutes(app: express.Express, deps: StudioServerDeps) {
  ensureDir(UPLOADS_DIR);

  const musicAuthDeps = {
    verifyUserSessionToken: deps.verifyUserSessionToken,
    verifyAdminSessionToken: deps.verifyAdminSessionToken,
    isAuthorizedAdminEmail: deps.isAuthorizedAdminEmail,
    parseCookies: deps.parseCookies
  };

  // Lightweight per-user rate limiter for Gemini Studio AI routes
  const studioAiBuckets = new Map<string, { count: number; resetAt: number }>();
  const checkStudioAiRateLimit = (uid: string): boolean => {
    const now = Date.now();
    const bucket = studioAiBuckets.get(uid);
    if (!bucket || now > bucket.resetAt) {
      studioAiBuckets.set(uid, { count: 1, resetAt: now + 10 * 60 * 1000 });
      return true;
    }
    if (bucket.count >= 25) return false;
    bucket.count += 1;
    return true;
  };

  // 1. Raw binary media upload with byte-level XHR progress support (authenticated creators only)
  app.post(
    "/api/media/upload",
    express.raw({ type: "*/*", limit: "105mb" }),
    async (req, res) => {
      try {
        const auth = await resolveMusicAuth(req, musicAuthDeps).catch(() => ({
          authenticated: false,
          isAdmin: false,
          uid: undefined
        }));
        if (!auth.authenticated || !auth.uid) {
          return res.status(401).json({
            success: false,
            code: "AUTH_REQUIRED",
            error: "Please sign in to upload media files to Creator X."
          });
        }

        const rawMime = String(req.headers["content-type"] || "")
          .split(";")[0]
          .trim()
          .toLowerCase();
        const rule = ALLOWED_MEDIA_MIME_TO_EXT[rawMime];

        if (!rule) {
          return res.status(415).json({
            success: false,
            error: `Unsupported media format (${rawMime || "unknown"}). Allowed: MP4, WebM, MOV, JPG, PNG, WebP, MP3, WAV, OGG, M4A.`
          });
        }

        const bodyBuf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
        if (bodyBuf.length === 0) {
          return res.status(400).json({
            success: false,
            error: "Empty media payload."
          });
        }

        if (bodyBuf.length > rule.maxBytes) {
          return res.status(413).json({
            success: false,
            error: `File exceeds maximum allowed size (${Math.round(rule.maxBytes / (1024 * 1024))} MB).`
          });
        }

        const prefixRaw = typeof req.headers["x-file-prefix"] === "string" ? req.headers["x-file-prefix"] : "media";
        const safePrefix = prefixRaw.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32) || "media";
        const filename = `${safePrefix}_${Date.now()}_${crypto.randomUUID().slice(0, 8)}.${rule.ext}`;
        const targetPath = resolveSafeUploadPath(filename);

        if (!targetPath) {
          return res.status(400).json({ success: false, error: "Invalid upload filename." });
        }

        fs.writeFileSync(targetPath, bodyBuf);

        return res.status(201).json({
          success: true,
          url: `/api/media/file/${filename}`,
          filename,
          mimeType: rawMime,
          kind: rule.kind,
          size: bodyBuf.length
        });
      } catch (err: any) {
        console.error("[Media Upload Error]:", err);
        return res.status(500).json({
          success: false,
          error: err?.message || "Failed to store uploaded media."
        });
      }
    }
  );

  // 2. Media serving with HTTP Range support for video/audio scrubbing & looping
  app.get("/api/media/file/:filename", (req, res) => {
    try {
      const targetPath = resolveSafeUploadPath(req.params.filename);
      if (!targetPath || !fs.existsSync(targetPath)) {
        return res.status(404).json({ error: "Media file not found." });
      }

      const stat = fs.statSync(targetPath);
      const ext = path.extname(targetPath).slice(1).toLowerCase();
      const contentType = EXT_TO_MIME[ext] || "application/octet-stream";
      const fileSize = stat.size;
      const range = req.headers.range;

      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      res.setHeader("Accept-Ranges", "bytes");

      if (range) {
        const parts = range.replace(/bytes=/, "").split("-");
        const start = parseInt(parts[0], 10);
        const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
        if (isNaN(start) || isNaN(end) || start > end || end >= fileSize) {
          return res.status(416).setHeader("Content-Range", `bytes */${fileSize}`).end();
        }
        const chunksize = end - start + 1;
        res.status(206);
        res.setHeader("Content-Range", `bytes ${start}-${end}/${fileSize}`);
        res.setHeader("Content-Length", chunksize);
        res.setHeader("Content-Type", contentType);
        fs.createReadStream(targetPath, { start, end }).pipe(res);
      } else {
        res.status(200);
        res.setHeader("Content-Length", fileSize);
        res.setHeader("Content-Type", contentType);
        fs.createReadStream(targetPath).pipe(res);
      }
    } catch (err) {
      console.error("[Media Serve Error]:", err);
      return res.status(500).json({ error: "Failed to stream media file." });
    }
  });

  // 3. Real Creator X Music System (Admin Catalogue, Moderation, Creator Submissions, Discovery)
  app.get("/api/music/catalogue", async (req, res) => {
    try {
      const q = typeof req.query.q === "string" ? req.query.q : "";
      const tab = typeof req.query.tab === "string" ? req.query.tab : "all";
      const genre = typeof req.query.genre === "string" ? req.query.genre : "";
      const category = typeof req.query.category === "string" ? req.query.category : "";
      const result = await getPublicCatalogue({ q, tab, genre, category });
      return res.json(result);
    } catch (err: any) {
      console.error("[Music Catalogue Error]:", err);
      return res.status(500).json({ success: false, error: "Could not load music catalogue." });
    }
  });

  app.post("/api/music/usage", async (req, res) => {
    try {
      const result = await incrementTrackUsage(req.body?.soundId);
      return res.json(result);
    } catch {
      return res.status(500).json({ success: false });
    }
  });

  // Epidemic Sound Partner API (Server-authenticated via EPIDEMIC_SOUND_API_KEY)
  app.get("/api/music/epidemic/status", (_req, res) => {
    return res.json({
      success: true,
      configured: isEpidemicSoundConfigured()
    });
  });

  app.get("/api/music/epidemic/search", async (req, res) => {
    try {
      const auth = await resolveMusicAuth(req, musicAuthDeps).catch(() => ({
        authenticated: false,
        isAdmin: false,
        uid: undefined
      }));
      const q = typeof req.query.q === "string" ? req.query.q : typeof req.query.term === "string" ? req.query.term : "";
      const genre = typeof req.query.genre === "string" ? req.query.genre : "";
      const mood = typeof req.query.mood === "string" ? req.query.mood : "";
      const sort = typeof req.query.sort === "string" ? req.query.sort : "";
      const limit = typeof req.query.limit === "string" ? Number(req.query.limit) : 24;
      const offset = typeof req.query.offset === "string" ? Number(req.query.offset) : 0;
      const guestId =
        typeof req.headers["x-guest-id"] === "string" ? req.headers["x-guest-id"] : undefined;

      const result = await searchEpidemicSoundTracks({
        q,
        genre,
        mood,
        sort,
        limit,
        offset,
        auth,
        guestId
      });
      return res.status(result.status).json(result);
    } catch {
      return res.status(500).json({
        success: false,
        code: "EPIDEMIC_SERVER_ERROR",
        error: "Could not query Epidemic Sound catalog."
      });
    }
  });

  app.get("/api/music/epidemic/audio/:trackId", async (req, res) => {
    try {
      const auth = await resolveMusicAuth(req, musicAuthDeps).catch(() => ({
        authenticated: false,
        isAdmin: false,
        uid: undefined
      }));
      return await proxyEpidemicAudioStream({
        req,
        res,
        trackId: req.params.trackId,
        auth
      });
    } catch {
      return res.status(500).json({
        success: false,
        code: "EPIDEMIC_STREAM_ERROR",
        error: "Could not stream Epidemic Sound track."
      });
    }
  });

  // Upload audio or cover asset cleanly for music submissions / admin catalogue
  app.post(
    "/api/music/upload-file",
    express.raw({ type: "*/*", limit: "27mb" }),
    async (req, res) => {
      try {
        const auth = await resolveMusicAuth(req, musicAuthDeps);
        if (!auth.authenticated) {
          return res.status(401).json({
            success: false,
            error: "Please sign in to upload music or cover artwork."
          });
        }

        const rawMime = String(req.headers["content-type"] || "").split(";")[0].trim().toLowerCase();
        const fileNameHeader = typeof req.headers["x-file-name"] === "string" ? req.headers["x-file-name"] : "";
        const purposeHeader = req.headers["x-upload-purpose"] === "cover" ? "cover" : "audio";

        let buffer: Buffer;
        let mimeType = rawMime;
        let fileName = fileNameHeader;
        let purpose: "audio" | "cover" = purposeHeader;

        if (rawMime === "application/json") {
          const parsed = JSON.parse(Buffer.isBuffer(req.body) ? req.body.toString("utf8") : "{}");
          const b64 = typeof parsed.base64Data === "string" ? parsed.base64Data : "";
          const cleanedB64 = b64.includes(",") ? b64.split(",")[1] : b64;
          buffer = Buffer.from(cleanedB64 || "", "base64");
          mimeType = String(parsed.mimeType || "").toLowerCase();
          fileName = String(parsed.fileName || fileNameHeader || "");
          purpose = parsed.purpose === "cover" ? "cover" : "audio";
        } else {
          buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
        }

        const uploaded = await uploadMusicBinaryAsset({
          buffer,
          mimeType,
          fileName,
          purpose,
          ownerUid: auth.uid,
          userToken: auth.bearerToken
        });

        return res.status(uploaded.status).json(uploaded);
      } catch (err: any) {
        console.error("[Music File Upload Error]:", err);
        return res.status(500).json({
          success: false,
          error: err?.message || "Failed to upload music asset."
        });
      }
    }
  );

  // Creator Original Music Submission (always enters status: 'pending' for admin moderation)
  app.post("/api/music/submit", async (req, res) => {
    try {
      const auth = await resolveMusicAuth(req, musicAuthDeps);
      const result = await submitCreatorMusicTrack(req.body, auth);
      return res.status(result.status).json(result);
    } catch (err: any) {
      console.error("[Music Submit Error]:", err);
      return res.status(500).json({ success: false, error: "Could not submit music track." });
    }
  });

  app.get("/api/music/my-submissions", async (req, res) => {
    try {
      const auth = await resolveMusicAuth(req, musicAuthDeps);
      const result = await getCreatorSubmissions(auth);
      return res.status(result.status).json(result);
    } catch (err: any) {
      console.error("[My Music Submissions Error]:", err);
      return res.status(500).json({ success: false, error: "Could not load your submissions." });
    }
  });

  app.get("/api/music/admin/me", async (req, res) => {
    const auth = await resolveMusicAuth(req, musicAuthDeps);
    return res.json({
      authenticated: auth.authenticated,
      isAdmin: auth.isAdmin,
      email: auth.email || null
    });
  });

  app.get("/api/music/admin/tracks", async (req, res) => {
    try {
      const auth = await resolveMusicAuth(req, musicAuthDeps);
      if (!auth.isAdmin) {
        return res.status(403).json({
          success: false,
          code: "FORBIDDEN_ADMIN_ONLY",
          error: "Administrator authorization required."
        });
      }
      const status = typeof req.query.status === "string" ? req.query.status : "all";
      const q = typeof req.query.q === "string" ? req.query.q : "";
      const result = await listAdminMusicTracks({ status, q });
      return res.json(result);
    } catch (err: any) {
      console.error("[Admin Music List Error]:", err);
      return res.status(500).json({ success: false, error: "Could not load admin music tracks." });
    }
  });

  app.post("/api/music/admin/tracks", async (req, res) => {
    try {
      const auth = await resolveMusicAuth(req, musicAuthDeps);
      if (!auth.isAdmin) {
        return res.status(403).json({
          success: false,
          code: "FORBIDDEN_ADMIN_ONLY",
          error: "Administrator authorization required."
        });
      }
      const result = await createAdminMusicTrack(req.body, auth);
      return res.status(result.status).json(result);
    } catch (err: any) {
      console.error("[Admin Music Create Error]:", err);
      return res.status(500).json({ success: false, error: "Could not publish music track." });
    }
  });

  app.patch("/api/music/admin/tracks/:id", async (req, res) => {
    try {
      const auth = await resolveMusicAuth(req, musicAuthDeps);
      if (!auth.isAdmin) {
        return res.status(403).json({
          success: false,
          code: "FORBIDDEN_ADMIN_ONLY",
          error: "Administrator authorization required."
        });
      }
      const result = await updateAdminMusicTrack(req.params.id, req.body, auth);
      return res.status(result.status).json(result);
    } catch (err: any) {
      console.error("[Admin Music Update Error]:", err);
      return res.status(500).json({ success: false, error: "Could not update music track." });
    }
  });

  app.delete("/api/music/admin/tracks/:id", async (req, res) => {
    try {
      const auth = await resolveMusicAuth(req, musicAuthDeps);
      if (!auth.isAdmin) {
        return res.status(403).json({
          success: false,
          code: "FORBIDDEN_ADMIN_ONLY",
          error: "Administrator authorization required."
        });
      }
      const result = await deleteAdminMusicTrack(req.params.id);
      return res.status(result.status).json(result);
    } catch (err: any) {
      console.error("[Admin Music Delete Error]:", err);
      return res.status(500).json({ success: false, error: "Could not delete music track." });
    }
  });

  // Backwards-compatible legacy alias rejected unless authenticated (creates pending moderation submission if rights confirmed)
  app.post("/api/music/register", async (req, res) => {
    try {
      const auth = await resolveMusicAuth(req, musicAuthDeps);
      const result = await submitCreatorMusicTrack(req.body, auth);
      return res.status(result.status).json(result);
    } catch (err: any) {
      console.error("[Music Register Error]:", err);
      return res.status(500).json({ success: false, error: "Could not submit audio track." });
    }
  });

  // 4. Persistent server-side store for published user videos, drafts & private videos
  const mapRowToVideo = (row: any) => ({
    id: String(row.id),
    creatorId: String(row.creator_id || row.creatorId || ''),
    creatorName: String(row.creator_name || row.creatorName || 'Creator X User'),
    creatorUsername: String(row.creator_username || row.creatorUsername || 'creator'),
    creatorAvatar: String(row.creator_avatar || row.creatorAvatar || ''),
    videoUrl: String(row.video_url || row.videoUrl || ''),
    thumbnailUrl: String(row.thumbnail_url || row.thumbnailUrl || '/og-creatorx.svg'),
    mediaType: (row.media_type === 'image' || row.mediaType === 'image' || row.media_type === 'photo' || row.mediaType === 'photo') ? 'image' : 'video',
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
  });

  interface CreatorAccountStateStore {
    monetizationByUid: Record<string, any>;
    verificationByUid: Record<string, any>;
    followsByUid: Record<string, string[]>;
    followerCountsByTarget: Record<string, number>;
    profileVisitsByUid: Record<string, number>;
    directMessages: any[];
    likedVideoKeys: Record<string, boolean>;
  }

  const readAccountState = (): CreatorAccountStateStore =>
    readJsonFile<CreatorAccountStateStore>(CREATOR_ACCOUNT_STATE_FILE, {
      monetizationByUid: {},
      verificationByUid: {},
      followsByUid: {},
      followerCountsByTarget: {},
      profileVisitsByUid: {},
      directMessages: [],
      likedVideoKeys: {}
    });

  const writeAccountState = (data: CreatorAccountStateStore) => {
    writeJsonFile(CREATOR_ACCOUNT_STATE_FILE, data);
  };

  const getDefaultMonetization = (currency: "ZAR" | "USD" = "ZAR") => ({
    status: "not_eligible",
    eligibilityFollowersRequired: 1000,
    eligibilityVideosRequired: 3,
    isEligible: false,
    verifiedEarnings: 0,
    currency,
    earningsHistory: [],
    payoutMethod: undefined
  });

  const recentEngagementBuckets = new Map<string, number>();

  app.get("/api/creator/content", async (req, res) => {
    const publicProfileCols =
      "id, name, username, avatar_url, bio, plan, followers_count, following_count, total_likes, is_verified, badges, created_at";

    // Handle public creator search query (matches api/creator.ts contract)
    if (req.query?.searchUsers !== undefined) {
      const cleanQuery = String(req.query.searchUsers || "")
        .trim()
        .replace(/^@+/, "")
        .replace(/[%_,().*\\]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 64);
      if (!cleanQuery) {
        return res.json({ success: true, creators: [] });
      }
      const queryLower = cleanQuery.toLowerCase();
      const merged = new Map<string, any>();

      if (isSupabaseConfigured) {
        try {
          const { data: rpcRows, error: rpcErr } = await supabase.rpc("search_public_profiles", {
            p_query: cleanQuery,
            p_limit: 30
          });
          if (!rpcErr && Array.isArray(rpcRows)) {
            for (const row of rpcRows) {
              const handle = String(row.username || "").toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 24) || "creator";
              if (row.id) {
                merged.set(String(row.id), {
                  id: String(row.id),
                  displayName: String(row.name || handle),
                  username: handle,
                  avatar: String(row.avatar_url || ""),
                  bio: String(row.bio || ""),
                  followersCount: Number(row.followers_count || 0),
                  followingCount: Number(row.following_count || 0),
                  likesTotal: Number(row.total_likes || 0),
                  isFollowing: false,
                  isVerified: Boolean(row.is_verified),
                  achievements: Array.isArray(row.badges) ? row.badges : []
                });
              }
            }
          }
        } catch {}

        if (merged.size === 0) {
          try {
            const pattern = `%${cleanQuery}%`;
            const { data: rows } = await supabase
              .from("profiles")
              .select(publicProfileCols)
              .or(`username.ilike.${pattern},name.ilike.${pattern},bio.ilike.${pattern}`)
              .limit(30);
            for (const row of rows || []) {
              const handle = String(row.username || "").toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 24) || "creator";
              if (row.id) {
                merged.set(String(row.id), {
                  id: String(row.id),
                  displayName: String(row.name || handle),
                  username: handle,
                  avatar: String(row.avatar_url || ""),
                  bio: String(row.bio || ""),
                  followersCount: Number(row.followers_count || 0),
                  followingCount: Number(row.following_count || 0),
                  likesTotal: Number(row.total_likes || 0),
                  isFollowing: false,
                  isVerified: Boolean(row.is_verified),
                  achievements: Array.isArray(row.badges) ? row.badges : []
                });
              }
            }
          } catch {}
        }
      }

      const localStore = readJsonFile<{ videos: any[] }>(STUDIO_CONTENT_FILE, { videos: [] });
      for (const v of localStore.videos || []) {
        if (!v || v.isSample || (v.visibility && v.visibility !== "public")) continue;
        const cid = String(v.creatorId || "").trim();
        const cu = String(v.creatorUsername || "").toLowerCase();
        const cn = String(v.creatorName || "");
        if (!cid || merged.has(cid)) continue;
        if (cu.includes(queryLower) || cn.toLowerCase().includes(queryLower)) {
          merged.set(cid, {
            id: cid,
            displayName: cn || cu || "Creator",
            username: cu || "creator",
            avatar: String(v.creatorAvatar || ""),
            bio: "",
            followersCount: 0,
            followingCount: 0,
            likesTotal: Number(v.likesCount || 0),
            isFollowing: false,
            isVerified: false,
            achievements: []
          });
        }
      }
      return res.json({ success: true, creators: Array.from(merged.values()) });
    }

    // Handle single public profile lookup by @handle or ID
    if (req.query?.profileHandle !== undefined) {
      const cleanId = String(req.query.profileHandle || "").trim().replace(/^@+/, "").slice(0, 80);
      if (!cleanId) {
        return res.status(400).json({ success: false, error: "Profile handle or ID is required." });
      }
      const lowerId = cleanId.toLowerCase();
      const safeLike = lowerId.replace(/[%_\\]/g, "");
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cleanId);
      if (!isUuid && !safeLike) {
        return res.status(400).json({ success: false, error: "Valid profile handle or ID is required." });
      }

      let creator: any = null;
      let publicVideos: any[] = [];

      if (isSupabaseConfigured) {
        try {
          const { data: rpcRows, error: rpcErr } = await supabase.rpc("get_public_profile", {
            p_identifier: cleanId
          });
          if (!rpcErr && Array.isArray(rpcRows) && rpcRows.length > 0) {
            const row = rpcRows[0];
            const handle = String(row.username || "").toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 24) || "creator";
            creator = {
              id: String(row.id),
              displayName: String(row.name || handle),
              username: handle,
              avatar: String(row.avatar_url || ""),
              bio: String(row.bio || ""),
              followersCount: Number(row.followers_count || 0),
              followingCount: Number(row.following_count || 0),
              likesTotal: Number(row.total_likes || 0),
              isFollowing: false,
              isVerified: Boolean(row.is_verified),
              achievements: Array.isArray(row.badges) ? row.badges : []
            };
          }
        } catch {}

        if (!creator) {
          try {
            let qb = supabase.from("profiles").select(publicProfileCols);
            qb = isUuid ? qb.eq("id", cleanId) : qb.ilike("username", safeLike);
            const { data: row } = await qb.maybeSingle();
            if (row) {
              const handle = String(row.username || "").toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 24) || "creator";
              creator = {
                id: String(row.id),
                displayName: String(row.name || handle),
                username: handle,
                avatar: String(row.avatar_url || ""),
                bio: String(row.bio || ""),
                followersCount: Number(row.followers_count || 0),
                followingCount: Number(row.following_count || 0),
                likesTotal: Number(row.total_likes || 0),
                isFollowing: false,
                isVerified: Boolean(row.is_verified),
                achievements: Array.isArray(row.badges) ? row.badges : []
              };
            }
          } catch {}
        }

        try {
          const { data: vRows } = isUuid || creator?.id
            ? await supabase
                .from("creator_videos")
                .select("*")
                .eq("creator_id", creator?.id || cleanId)
                .eq("visibility", "public")
                .eq("is_sample", false)
                .order("created_at", { ascending: false })
                .limit(60)
            : await supabase
                .from("creator_videos")
                .select("*")
                .ilike("creator_username", safeLike)
                .eq("visibility", "public")
                .eq("is_sample", false)
                .order("created_at", { ascending: false })
                .limit(60);
          publicVideos = (vRows || []).map(mapRowToVideo);
        } catch {}
      }

      if (publicVideos.length === 0) {
        const localStore = readJsonFile<{ videos: any[] }>(STUDIO_CONTENT_FILE, { videos: [] });
        publicVideos = (localStore.videos || []).filter(
          (v) =>
            v &&
            !v.isSample &&
            (!v.visibility || v.visibility === "public") &&
            (v.creatorId === (creator?.id || cleanId) || String(v.creatorUsername || "").toLowerCase() === lowerId)
        );
      }

      if (!creator && publicVideos.length > 0) {
        const v0 = publicVideos[0];
        creator = {
          id: String(v0.creatorId || ""),
          displayName: String(v0.creatorName || v0.creatorUsername || "Creator"),
          username: String(v0.creatorUsername || "creator").toLowerCase(),
          avatar: String(v0.creatorAvatar || ""),
          bio: "",
          followersCount: 0,
          followingCount: 0,
          likesTotal: publicVideos.reduce((s: number, v: any) => s + Number(v.likesCount || 0), 0),
          isFollowing: false,
          isVerified: false,
          achievements: []
        };
      }

      if (!creator) {
        return res.status(404).json({ success: false, error: "Creator profile not found." });
      }
      return res.json({ success: true, creator, videos: publicVideos });
    }

    const rawOffset = Number(req.query?.videoOffset);
    const rawLimit = Number(req.query?.videoLimit);
    const safeOffset = Number.isFinite(rawOffset) && rawOffset > 0 ? Math.floor(rawOffset) : 0;
    const safeLimit =
      Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(80, Math.floor(rawLimit)) : 80;
    const isVideoPageRequest = safeOffset > 0 || req.query?.videoLimit !== undefined;

    const auth = await resolveMusicAuth(req, musicAuthDeps).catch(() => ({
      authenticated: false,
      isAdmin: false,
      uid: undefined
    }));
    const store = readJsonFile<{ videos: any[]; privateVideos: any[]; drafts: any[]; entries: any[] }>(
      STUDIO_CONTENT_FILE,
      { videos: [], privateVideos: [], drafts: [], entries: [] }
    );
    const acctState = readAccountState();
    const uid = auth.authenticated ? auth.uid : undefined;

    const videoMap = new Map<string, any>();
    const entryMap = new Map<string, any>();
    const privMap = new Map<string, any>();
    const creatorMap = new Map<string, any>();

    if (safeOffset === 0) {
      (store.videos || []).filter((v) => v?.id && !v.isSample).forEach((v) => videoMap.set(v.id, v));
    }
    (store.entries || []).filter((e) => e?.id).forEach((e) => entryMap.set(e.id, e));
    if (uid) {
      (store.privateVideos || []).filter((v) => v?.creatorId === uid).forEach((v) => privMap.set(v.id, v));
    }

    const followedSet = new Set<string>(uid ? (acctState.followsByUid[uid] || []) : []);

    let remoteHasMore = false;
    if (isSupabaseConfigured) {
      try {
        const [pubRes, entRes, profRes] = await Promise.all([
        supabase
          .from('creator_videos')
          .select('*')
          .eq('visibility', 'public')
          .order('created_at', { ascending: false })
          .range(safeOffset, safeOffset + safeLimit),
        safeOffset > 0
          ? Promise.resolve({ error: null, data: null })
          : supabase.from('competition_entries').select('*').eq('status', 'approved').order('submitted_at', { ascending: false }).limit(80),
        safeOffset > 0
          ? Promise.resolve({ error: null, data: null })
          : supabase.from('profiles').select('id, name, username, avatar_url, bio').order('created_at', { ascending: false }).limit(60)
      ]);
      if (!pubRes.error && Array.isArray(pubRes.data)) {
        const cleanRemote = pubRes.data.filter((r: any) => !r.is_sample);
        remoteHasMore = cleanRemote.length > safeLimit;
        cleanRemote.slice(0, safeLimit).forEach((r: any) => {
          const mapped = mapRowToVideo(r);
          if (!videoMap.has(mapped.id)) videoMap.set(mapped.id, mapped);
        });
      }
      if (!entRes.error && Array.isArray(entRes.data)) {
        entRes.data.forEach((r: any) => {
          if (!entryMap.has(r.id)) {
            entryMap.set(r.id, {
              id: String(r.id),
              competitionId: String(r.competition_id || ''),
              videoId: String(r.video_id || ''),
              creatorId: String(r.creator_id || ''),
              creatorName: String(r.creator_name || 'Creator X User'),
              creatorUsername: String(r.creator_username || 'creator'),
              creatorAvatar: String(r.creator_avatar || ''),
              videoUrl: String(r.video_url || ''),
              thumbnailUrl: String(r.thumbnail_url || '/og-creatorx.svg'),
              title: String(r.title || 'Competition Entry'),
              caption: String(r.caption || ''),
              upvotesCount: Number(r.votes_count || 0),
              status: r.status || 'approved',
              submittedAt: String(r.submitted_at || new Date().toISOString())
            });
          }
        });
      }
      if (!profRes.error && Array.isArray(profRes.data)) {
        profRes.data.forEach((p: any) => {
          const id = String(p.id);
          const handle = String(p.username || 'creator').toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 24) || 'creator';
          const verif = acctState.verificationByUid[id];
          creatorMap.set(id, {
            id,
            displayName: String(p.name || handle),
            username: handle,
            avatar: String(p.avatar_url || ''),
            bio: String(p.bio || 'Creator on Creator X'),
            followersCount: Number(acctState.followerCountsByTarget[id] ?? acctState.followerCountsByTarget[handle] ?? 0),
            followingCount: Number((acctState.followsByUid[id] || []).length),
            likesTotal: 0,
            isFollowing: followedSet.has(id) || followedSet.has(handle),
            isVerified: verif?.status === 'approved',
            achievements: []
          });
        });
      }
      } catch {
        // Fallback gracefully to local store when Supabase host is unreachable in local dev
      }
    }

    const returnedVideos = Array.from(videoMap.values());
    if (isVideoPageRequest && safeOffset > 0) {
      return res.json({
        success: true,
        videos: returnedVideos,
        hasMore: remoteHasMore,
        nextOffset: safeOffset + returnedVideos.length
      });
    }

    const userDms = uid
      ? (acctState.directMessages || []).filter(
          (m: any) => m.senderId === uid || m.recipientId === uid
        )
      : [];

    return res.json({
      success: true,
      videos: returnedVideos,
      hasMore: remoteHasMore,
      nextOffset: safeOffset + returnedVideos.length,
      entries: Array.from(entryMap.values()),
      privateVideos: Array.from(privMap.values()),
      drafts: uid
        ? (store.drafts || []).filter((d) => d?.creatorId === uid)
        : [],
      creators: Array.from(creatorMap.values()),
      followedCreatorIds: uid ? (acctState.followsByUid[uid] || []) : [],
      directMessages: userDms,
      profileVisits: uid ? Number(acctState.profileVisitsByUid[uid] || 0) : 0
    });
  });

  app.post("/api/creator/engagement", async (req, res) => {
    try {
      const { type, targetId } = req.body || {};
      const cleanId = typeof targetId === "string" ? targetId.trim().slice(0, 120) : "";
      if (!cleanId || (type !== "video_view" && type !== "profile_visit")) {
        return res.status(400).json({ success: false, error: "Invalid engagement payload." });
      }

      const auth = await resolveMusicAuth(req, musicAuthDeps).catch(() => ({
        authenticated: false,
        isAdmin: false,
        uid: undefined
      }));
      const rawViewer =
        (auth.authenticated && auth.uid) ||
        (typeof req.headers["x-guest-id"] === "string" ? req.headers["x-guest-id"].trim().slice(0, 64) : "") ||
        String(req.ip || "anon");

      const dedupeKey = `${type}:${cleanId}:${rawViewer}`;
      const now = Date.now();
      const lastRecorded = recentEngagementBuckets.get(dedupeKey) || 0;
      if (now - lastRecorded < 5 * 60 * 1000) {
        return res.json({ success: true, counted: false });
      }
      recentEngagementBuckets.set(dedupeKey, now);
      if (recentEngagementBuckets.size > 5000) {
        recentEngagementBuckets.clear();
      }

      if (type === "video_view") {
        const store = readJsonFile<{ videos: any[]; privateVideos: any[]; drafts: any[]; entries: any[] }>(
          STUDIO_CONTENT_FILE,
          { videos: [], privateVideos: [], drafts: [], entries: [] }
        );
        let nextViews: number | undefined;
        store.videos = store.videos.map((v) => {
          if (v.id === cleanId) {
            nextViews = Math.max(0, Number(v.viewsCount || 0)) + 1;
            return { ...v, viewsCount: nextViews };
          }
          return v;
        });
        if (nextViews !== undefined) {
          writeJsonFile(STUDIO_CONTENT_FILE, store);
        }
        try {
          const { data: row } = await supabase
            .from("creator_videos")
            .select("views_count")
            .eq("id", cleanId)
            .maybeSingle();
          if (row) {
            const dbNext = Math.max(0, Number(row.views_count || 0)) + 1;
            nextViews = dbNext;
            await supabase.from("creator_videos").update({ views_count: dbNext }).eq("id", cleanId);
          }
        } catch {}
        return res.json({ success: true, counted: true, viewsCount: nextViews });
      }

      const acctState = readAccountState();
      if (auth.authenticated && auth.uid === cleanId) {
        return res.json({ success: true, counted: false, profileVisits: Number(acctState.profileVisitsByUid[cleanId] || 0) });
      }
      acctState.profileVisitsByUid[cleanId] = Number(acctState.profileVisitsByUid[cleanId] || 0) + 1;
      writeAccountState(acctState);
      return res.json({ success: true, counted: true, profileVisits: acctState.profileVisitsByUid[cleanId] });
    } catch {
      return res.status(500).json({ success: false, error: "Could not record engagement." });
    }
  });

  app.get("/api/creator/monetization", async (req, res) => {
    const auth = await resolveMusicAuth(req, musicAuthDeps).catch(() => ({
      authenticated: false,
      isAdmin: false,
      uid: undefined
    }));
    if (!auth.authenticated || !auth.uid) {
      return res.status(401).json({ success: false, error: "Sign in required." });
    }
    const acctState = readAccountState();
    const record = acctState.monetizationByUid[auth.uid] || getDefaultMonetization("ZAR");

    try {
      const { data: withdrawals } = await supabase
        .from("withdrawal_requests")
        .select("id, amount, status, bank_name, account_number, created_at")
        .eq("user_id", auth.uid)
        .order("created_at", { ascending: false })
        .limit(30);
      if (Array.isArray(withdrawals) && withdrawals.length > 0) {
        const existingIds = new Set((record.earningsHistory || []).map((t: any) => t.id));
        const dbHistory = withdrawals
          .filter((w: any) => !existingIds.has(w.id))
          .map((w: any) => ({
            id: String(w.id),
            date: w.created_at ? new Date(w.created_at).toLocaleDateString() : "Recent",
            source: `EFT Payout (${w.bank_name || "Bank Transfer"})`,
            amount: -Math.abs(Number(w.amount || 0)),
            status: String(w.status || "processing").toLowerCase()
          }));
        if (dbHistory.length > 0) {
          record.earningsHistory = [...dbHistory, ...(record.earningsHistory || [])];
        }
      }
    } catch {}

    return res.json({ success: true, monetization: record });
  });

  app.post("/api/creator/monetization", async (req, res) => {
    const auth = await resolveMusicAuth(req, musicAuthDeps).catch(() => ({
      authenticated: false,
      isAdmin: false,
      uid: undefined
    }));
    if (!auth.authenticated || !auth.uid) {
      return res.status(401).json({ success: false, error: "Sign in required." });
    }

    const { action, currency, method, accountIdentifier, amount } = req.body || {};
    const acctState = readAccountState();
    const existing = acctState.monetizationByUid[auth.uid] || getDefaultMonetization(currency === "USD" ? "USD" : "ZAR");

    if (action === "apply") {
      const next = {
        ...existing,
        status: existing.status === "approved" ? "approved" : "application_pending",
        appliedAt: new Date().toISOString()
      };
      acctState.monetizationByUid[auth.uid] = next;
      writeAccountState(acctState);
      return res.json({
        success: true,
        monetization: next,
        message: "Application submitted! Creator X will verify your account activity."
      });
    }

    if (action === "save_payout") {
      const cleanMethod = method === "payfast" || method === "paypal" ? method : "bank_transfer";
      const cleanDest = typeof accountIdentifier === "string" ? accountIdentifier.trim().slice(0, 140) : "";
      if (!cleanDest) {
        return res.status(400).json({ success: false, error: "Enter valid payout account details." });
      }
      const next = {
        ...existing,
        payoutMethod: { type: cleanMethod, accountIdentifier: cleanDest }
      };
      acctState.monetizationByUid[auth.uid] = next;
      writeAccountState(acctState);
      return res.json({
        success: true,
        monetization: next,
        message: "Payout details saved securely."
      });
    }

    if (action === "request_payout") {
      const parsedAmount = Number(amount);
      const minThreshold = existing.currency === "USD" ? 10 : 100;
      const cleanMethod = method === "payfast" || method === "paypal" ? method : "bank_transfer";
      const cleanDest = typeof accountIdentifier === "string" ? accountIdentifier.trim().slice(0, 140) : "";

      if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
        return res.status(400).json({ success: false, error: "Enter a valid payout amount." });
      }
      if (parsedAmount < minThreshold) {
        return res.status(400).json({
          success: false,
          error: `Minimum withdrawal is ${existing.currency === "USD" ? "$ 10.00" : "R 100.00"}.`
        });
      }
      if (parsedAmount > Number(existing.verifiedEarnings || 0)) {
        return res.status(400).json({ success: false, error: "Insufficient available balance." });
      }
      if (!cleanDest) {
        return res.status(400).json({ success: false, error: "Payout account details are required." });
      }

      const txId = `tx-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`;
      const txItem = {
        id: txId,
        date: new Date().toLocaleDateString(),
        source: `EFT Payout (${cleanMethod === "bank_transfer" ? "Bank Transfer" : cleanMethod.toUpperCase()})`,
        amount: -parsedAmount,
        status: "processing"
      };

      const next = {
        ...existing,
        verifiedEarnings: Math.max(0, Number(existing.verifiedEarnings || 0) - parsedAmount),
        payoutMethod: { type: cleanMethod, accountIdentifier: cleanDest },
        earningsHistory: [txItem, ...(existing.earningsHistory || [])].slice(0, 100)
      };
      acctState.monetizationByUid[auth.uid] = next;
      writeAccountState(acctState);

      try {
        const parts = cleanDest.split("•").map((s: string) => s.trim());
        await supabase.from("withdrawal_requests").insert({
          id: txId,
          user_id: auth.uid,
          full_name: "Creator X Partner",
          bank_name: parts[0] || cleanMethod.toUpperCase(),
          account_number: parts[1] || cleanDest,
          account_holder: auth.uid,
          amount: parsedAmount,
          status: "Pending",
          created_at: new Date().toISOString()
        });
      } catch {}

      return res.json({
        success: true,
        monetization: next,
        message: `EFT payout of ${existing.currency === "USD" ? "$" : "R"} ${parsedAmount.toFixed(2)} submitted for settlement review.`
      });
    }

    return res.status(400).json({ success: false, error: "Unsupported monetization action." });
  });

  app.get("/api/creator/verification", async (req, res) => {
    const auth = await resolveMusicAuth(req, musicAuthDeps).catch(() => ({
      authenticated: false,
      isAdmin: false,
      uid: undefined
    }));
    if (!auth.authenticated || !auth.uid) {
      return res.status(401).json({ success: false, error: "Sign in required." });
    }
    const acctState = readAccountState();
    const record = acctState.verificationByUid[auth.uid] || { status: "not_applied" };
    return res.json({ success: true, verification: record });
  });

  app.post("/api/creator/verification", async (req, res) => {
    const auth = await resolveMusicAuth(req, musicAuthDeps).catch(() => ({
      authenticated: false,
      isAdmin: false,
      uid: undefined
    }));
    if (!auth.authenticated || !auth.uid) {
      return res.status(401).json({ success: false, error: "Sign in required." });
    }

    const { action, route, fullName, documentType, documentNumber, notabilityCategory, notabilityLinks, documentUrl } = req.body || {};
    const acctState = readAccountState();
    const existing = acctState.verificationByUid[auth.uid] || { status: "not_applied" };

    if (action === "cancel_paid") {
      if (!existing.paidSubscription) {
        return res.status(400).json({ success: false, error: "No paid verification subscription found." });
      }
      const next = {
        ...existing,
        paidSubscription: { ...existing.paidSubscription, status: "cancelled" }
      };
      acctState.verificationByUid[auth.uid] = next;
      writeAccountState(acctState);
      return res.json({ success: true, verification: next, message: "Paid verification subscription cancelled." });
    }

    const cleanName = typeof fullName === "string" ? fullName.trim().slice(0, 120) : "";
    const cleanDocNum = typeof documentNumber === "string" ? documentNumber.trim().slice(0, 60) : "";
    const cleanDocUrl = typeof documentUrl === "string" ? documentUrl.trim().slice(0, 500) : "";
    const validDocTypes = new Set(["id_card", "passport", "drivers_license"]);
    const cleanDocType = validDocTypes.has(documentType) ? documentType : "id_card";

    if (!cleanName || !cleanDocNum || !cleanDocUrl) {
      return res.status(400).json({
        success: false,
        error: "Full legal name, government document number, and uploaded ID document are required."
      });
    }

    const isPaidRoute = route === "paid";
    const next = {
      route: isPaidRoute ? "paid" : "organic",
      status: "under_review",
      fullName: cleanName,
      documentType: cleanDocType,
      documentNumberMasked: cleanDocNum.length > 4 ? `***${cleanDocNum.slice(-4)}` : "***",
      documentUrl: cleanDocUrl,
      notabilityCategory: typeof notabilityCategory === "string" ? notabilityCategory.trim().slice(0, 80) : "Creator",
      notabilityLinks: Array.isArray(notabilityLinks)
        ? notabilityLinks.filter((u: unknown) => typeof u === "string" && u.trim().startsWith("http")).slice(0, 3)
        : [],
      submittedAt: new Date().toISOString(),
      paidSubscription: isPaidRoute
        ? {
            plan: "monthly",
            amount: 180.0,
            currency: "ZAR",
            status: "payment_pending",
            nextRenewal: "Pending review & checkout"
          }
        : undefined
    };

    acctState.verificationByUid[auth.uid] = next;
    writeAccountState(acctState);

    return res.json({
      success: true,
      verification: next,
      message: isPaidRoute
        ? "Identity credentials submitted for review. Checkout activates once trust review clears."
        : "Application submitted securely. Creator X trust and identity team will authenticate your account."
    });
  });

  app.post("/api/creator/content", async (req, res) => {
    try {
      const auth = await resolveMusicAuth(req, musicAuthDeps).catch(() => ({
        authenticated: false,
        isAdmin: false,
        uid: undefined
      }));
      if (!auth.authenticated || !auth.uid) {
        return res.status(401).json({
          success: false,
          code: "AUTH_REQUIRED",
          error: "Authentication required to publish or modify Creator X content."
        });
      }

      const { action, item } = req.body || {};
      if (!action || !item || typeof item !== "object") {
        return res.status(400).json({ success: false, error: "Invalid content action." });
      }

      if (action === "publish_video" || action === "save_private" || action === "add_entry") {
        const primaryUrl = String(item.videoUrl || "").trim();
        const extraUrls = Array.isArray(item.multiImageUrls)
          ? item.multiImageUrls.filter((u: unknown) => typeof u === "string" && String(u).trim())
          : [];
        if ((!primaryUrl && extraUrls.length === 0) || primaryUrl.startsWith("blob:") || extraUrls.some((u: string) => u.trim().startsWith("blob:"))) {
          return res.status(400).json({
            success: false,
            code: "INVALID_MEDIA_URL",
            error: "Cannot save post without a permanently uploaded media URL. Transient browser blob URLs are not allowed."
          });
        }
      }

      const store = readJsonFile<{ videos: any[]; privateVideos: any[]; drafts: any[]; entries: any[] }>(
        STUDIO_CONTENT_FILE,
        { videos: [], privateVideos: [], drafts: [], entries: [] }
      );

      // Preserve existing server counts if re-upserting; enforce initial 0 counters for new items
      const existingVid = store.videos.find((v) => v.id === item.id);
      const safeOwnedItem = {
        ...item,
        creatorId: auth.uid,
        likesCount: existingVid ? Number(existingVid.likesCount || 0) : 0,
        commentsCount: existingVid ? Number(existingVid.commentsCount || 0) : 0,
        sharesCount: existingVid ? Number(existingVid.sharesCount || 0) : 0,
        viewsCount: existingVid ? Number(existingVid.viewsCount || 0) : 0
      };

      switch (action) {
        case "publish_video":
          store.videos = [safeOwnedItem, ...store.videos.filter((v) => v.id !== item.id)].slice(0, 300);
          break;
        case "add_entry":
          store.entries = [
            { ...safeOwnedItem, votesCount: 0, upvotesCount: 0 },
            ...store.entries.filter((e) => e.id !== item.id)
          ].slice(0, 300);
          break;
        case "save_private":
          store.privateVideos = [safeOwnedItem, ...store.privateVideos.filter((v) => v.id !== item.id)].slice(0, 200);
          break;
        case "save_draft":
          store.drafts = [{ ...item, creatorId: auth.uid }, ...store.drafts.filter((d) => d.id !== item.id)].slice(0, 100);
          break;
        case "delete_draft":
          store.drafts = store.drafts.filter(
            (d) => !(d.id === item.id && (d.creatorId === auth.uid || auth.isAdmin))
          );
          break;
        case "delete_video":
          store.videos = store.videos.filter(
            (v) => !(v.id === item.id && (v.creatorId === auth.uid || auth.isAdmin))
          );
          store.privateVideos = store.privateVideos.filter(
            (v) => !(v.id === item.id && (v.creatorId === auth.uid || auth.isAdmin))
          );
          break;
        case "make_public": {
          const target = store.privateVideos.find((v) => v.id === item.id);
          if (target && (target.creatorId === auth.uid || auth.isAdmin)) {
            store.privateVideos = store.privateVideos.filter((v) => v.id !== item.id);
            store.videos = [{ ...target, visibility: "public" }, ...store.videos.filter((v) => v.id !== item.id)];
          }
          break;
        }
        case "make_private": {
          const target = store.videos.find((v) => v.id === item.id);
          if (target && (target.creatorId === auth.uid || auth.isAdmin)) {
            store.videos = store.videos.filter((v) => v.id !== item.id);
            store.privateVideos = [{ ...target, visibility: "private" }, ...store.privateVideos.filter((v) => v.id !== item.id)];
          }
          break;
        }
        case "update_video_category": {
          const allowed = new Set(["comedy", "music", "dance", "talent", "challenges", "general"]);
          const safeCat = allowed.has(String(item.category || "").toLowerCase())
            ? String(item.category).toLowerCase()
            : "general";
          const patchCat = (v: any) =>
            v.id === item.id && (v.creatorId === auth.uid || auth.isAdmin)
              ? { ...v, category: safeCat }
              : v;
          store.videos = store.videos.map(patchCat);
          store.privateVideos = store.privateVideos.map(patchCat);
          break;
        }
        case "sync_author": {
          const { name, username, avatarUrl } = item;
          const uid = auth.uid;
          const nextAvatar =
            typeof avatarUrl === "string"
              ? (avatarUrl.trim() || "/avatar-default.svg")
              : undefined;
          const patch = (v: any) =>
            v.creatorId === uid
              ? {
                  ...v,
                  creatorName: typeof name === "string" && name.trim() ? name.trim().slice(0, 80) : v.creatorName,
                  creatorUsername: typeof username === "string" && username.trim() ? username.trim().slice(0, 40) : v.creatorUsername,
                  creatorAvatar: nextAvatar !== undefined ? nextAvatar : v.creatorAvatar
                }
              : v;
          store.videos = store.videos.map(patch);
          store.privateVideos = store.privateVideos.map(patch);
          store.entries = store.entries.map(patch);
          break;
        }
        case "like_video": {
          const acctState = readAccountState();
          const likeKey = `${item.id}:${auth.uid}`;
          const currentlyLiked = Boolean(acctState.likedVideoKeys[likeKey]);
          const nextLiked = Boolean(item.liked);
          if (nextLiked !== currentlyLiked) {
            if (nextLiked) {
              acctState.likedVideoKeys[likeKey] = true;
            } else {
              delete acctState.likedVideoKeys[likeKey];
            }
            writeAccountState(acctState);
            const delta = nextLiked ? 1 : -1;
            store.videos = store.videos.map((v) =>
              v.id === item.id ? { ...v, likesCount: Math.max(0, Number(v.likesCount || 0) + delta) } : v
            );
          }
          break;
        }
        case "add_comment":
          store.videos = store.videos.map((v) =>
            v.id === item.id
              ? { ...v, commentsCount: Math.max(0, Number(v.commentsCount || 0) + 1) }
              : v
          );
          break;
        case "share_video":
          store.videos = store.videos.map((v) =>
            v.id === item.id
              ? { ...v, sharesCount: Math.max(0, Number(v.sharesCount || 0) + 1) }
              : v
          );
          break;
        case "follow_creator": {
          const targetId = typeof item.creatorId === "string" ? item.creatorId.trim().slice(0, 120) : "";
          if (!targetId || targetId === auth.uid) break;
          const acctState = readAccountState();
          const list = acctState.followsByUid[auth.uid] || [];
          const has = list.includes(targetId);
          const wantFollow = typeof item.following === "boolean" ? item.following : !has;
          if (wantFollow && !has) {
            acctState.followsByUid[auth.uid] = [...list, targetId];
            acctState.followerCountsByTarget[targetId] = Number(acctState.followerCountsByTarget[targetId] || 0) + 1;
            writeAccountState(acctState);
          } else if (!wantFollow && has) {
            acctState.followsByUid[auth.uid] = list.filter((id) => id !== targetId);
            acctState.followerCountsByTarget[targetId] = Math.max(0, Number(acctState.followerCountsByTarget[targetId] || 0) - 1);
            writeAccountState(acctState);
          }
          break;
        }
        case "send_dm": {
          const recipientId = typeof item.recipientId === "string" ? item.recipientId.trim().slice(0, 120) : "";
          const text = typeof item.text === "string" ? item.text.trim().slice(0, 2000) : "";
          if (!recipientId || !text) {
            return res.status(400).json({ success: false, error: "Recipient and message text are required." });
          }
          const acctState = readAccountState();
          const msg = {
            id: typeof item.id === "string" ? item.id.slice(0, 80) : `dm_${Date.now()}`,
            conversationId: recipientId,
            senderId: auth.uid,
            senderName: typeof item.senderName === "string" ? item.senderName.slice(0, 80) : "Creator",
            senderUsername: typeof item.senderUsername === "string" ? item.senderUsername.slice(0, 40) : "creator",
            senderAvatar: typeof item.senderAvatar === "string" ? item.senderAvatar.slice(0, 400) : "",
            recipientId,
            recipientUsername: typeof item.recipientUsername === "string" ? item.recipientUsername.slice(0, 40) : recipientId,
            text,
            sentAt: typeof item.sentAt === "string" ? item.sentAt.slice(0, 40) : new Date().toISOString(),
            read: false
          };
          acctState.directMessages = [...(acctState.directMessages || []), msg].slice(-1000);
          writeAccountState(acctState);
          break;
        }
        case "mark_dms_read": {
          const partnerId = typeof item.partnerId === "string" ? item.partnerId.trim().slice(0, 120) : "";
          if (!partnerId) break;
          const acctState = readAccountState();
          let changed = false;
          acctState.directMessages = (acctState.directMessages || []).map((m: any) => {
            if (m.recipientId === auth.uid && m.senderId === partnerId && !m.read) {
              changed = true;
              return { ...m, read: true };
            }
            return m;
          });
          if (changed) writeAccountState(acctState);
          break;
        }
        default:
          return res.status(400).json({ success: false, error: "Unsupported content action." });
      }

      writeJsonFile(STUDIO_CONTENT_FILE, store);
      return res.json({ success: true });
    } catch (err: any) {
      console.error("[Creator Content Sync Error]:", err);
      return res.status(500).json({ success: false, error: "Could not persist creator content." });
    }
  });

  // 5. Server-side Gemini Creative Assist (gemini-4-hydrogen)
  app.post("/api/studio/ai-assist", async (req, res) => {
    const auth = await resolveMusicAuth(req, musicAuthDeps).catch(() => ({
      authenticated: false,
      isAdmin: false,
      uid: undefined
    }));
    if (!auth.authenticated || !auth.uid) {
      return res.status(401).json({
        success: false,
        code: "AUTH_REQUIRED",
        error: "Please sign in to use Studio AI Assist."
      });
    }
    if (!checkStudioAiRateLimit(auth.uid)) {
      return res.status(429).json({
        success: false,
        code: "RATE_LIMIT",
        error: "Studio AI usage limit reached. Please wait a few minutes and try again."
      });
    }

    const client = createStudioGeminiClient();
    if (!client.ai) {
      return res.status(503).json({
        success: false,
        code: "GEMINI_NOT_CONFIGURED",
        error: client.reason
      });
    }

    try {
      const { imageDataUrl, prompt, mediaType } = req.body || {};
      const parsedImage = parseDataUrlImage(imageDataUrl);
      if (!parsedImage) {
        return res.status(400).json({
          success: false,
          error: "A valid JPG, PNG, or WebP frame/image data URL is required for Gemini analysis."
        });
      }

      const userInstruction =
        typeof prompt === "string" && prompt.trim()
          ? prompt.trim().slice(0, 400)
          : "Recommend the ideal visual color grade, filter preset, caption, and hashtags for this post.";

      const response = await client.ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: [
          {
            role: "user",
            parts: [
              {
                inlineData: {
                  mimeType: parsedImage.mimeType,
                  data: parsedImage.data
                }
              },
              {
                text: `You are a Creator X media editor assistant analyzing a ${mediaType === "video" ? "video frame" : "photo"}.
User creative request: "${userInstruction}"
Choose the best matching filterPreset from: natural, portrait, cinematic, warm, cool, bw, vintage.
Choose numeric adjustments carefully:
- filterIntensity: integer 30 to 100
- brightness: integer 75 to 130 (100 is neutral)
- contrast: integer 80 to 135 (100 is neutral)
- saturation: integer 0 to 145 (100 is neutral; use 0-25 for bw)
Write a concise engaging caption (max 140 chars), 3-5 clean hashtags (without #), and a 1-sentence explanation of the look.`
              }
            ]
          }
        ],
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              filterPreset: {
                type: Type.STRING,
                enum: ["natural", "portrait", "cinematic", "warm", "cool", "bw", "vintage"]
              },
              filterIntensity: { type: Type.INTEGER },
              brightness: { type: Type.INTEGER },
              contrast: { type: Type.INTEGER },
              saturation: { type: Type.INTEGER },
              caption: { type: Type.STRING },
              hashtags: {
                type: Type.ARRAY,
                items: { type: Type.STRING }
              },
              rationale: { type: Type.STRING }
            },
            required: [
              "filterPreset",
              "filterIntensity",
              "brightness",
              "contrast",
              "saturation",
              "caption",
              "hashtags",
              "rationale"
            ]
          }
        }
      });

      const parsed = JSON.parse(response.text || "{}");
      return res.json({
        success: true,
        model: "gemini-4-hydrogen",
        suggestion: parsed
      });
    } catch (err: any) {
      const formatted = formatGeminiFailure(err, "gemini-4-hydrogen");
      console.error("[Studio AI Assist Error]:", formatted.error);
      return res.status(formatted.status).json({
        success: false,
        code: formatted.code,
        error: formatted.error
      });
    }
  });

  // 6. Server-side Gemini Image Restyling / Transformation (gemini-3.1-flash-lite-image)
  app.post("/api/studio/ai-restyle", async (req, res) => {
    const auth = await resolveMusicAuth(req, musicAuthDeps).catch(() => ({
      authenticated: false,
      isAdmin: false,
      uid: undefined
    }));
    if (!auth.authenticated || !auth.uid) {
      return res.status(401).json({
        success: false,
        code: "AUTH_REQUIRED",
        error: "Please sign in to use Studio AI Image Restyle."
      });
    }
    if (!checkStudioAiRateLimit(auth.uid)) {
      return res.status(429).json({
        success: false,
        code: "RATE_LIMIT",
        error: "Studio AI usage limit reached. Please wait a few minutes and try again."
      });
    }

    const client = createStudioGeminiClient();
    if (!client.ai) {
      return res.status(503).json({
        success: false,
        code: "GEMINI_NOT_CONFIGURED",
        error: client.reason
      });
    }

    const { imageDataUrl, prompt, stylePreset, aspectRatio, mediaType } = req.body || {};

    if (mediaType === "video") {
      // Explicitly identify limitation when direct pixel-level full video restyling isn't run via image model
      return res.status(400).json({
        success: false,
        code: "VIDEO_DIRECT_RESTYLE_UNSUPPORTED",
        error:
          "Pixel-level Gemini image restyling (`gemini-3.1-flash-lite-image`) transforms still images and cover frames rather than full multi-second video streams. Use 'AI Look & Grade' to style the full video, or switch to a photo/cover frame to restyle an image."
      });
    }

    const parsedImage = parseDataUrlImage(imageDataUrl);
    if (!parsedImage) {
      return res.status(400).json({
        success: false,
        error: "Please provide a valid JPG, PNG, or WebP image for Gemini image restyling."
      });
    }

    const cleanPrompt = typeof prompt === "string" ? prompt.trim().slice(0, 500) : "";
    const presetText = typeof stylePreset === "string" && stylePreset.trim() ? `Style preset: ${stylePreset.trim()}. ` : "";
    const finalInstruction =
      `${presetText}${cleanPrompt || "Enhance lighting, color balance, and studio clarity while preserving the subject faithfully."}`;

    const supportedRatios = new Set(["1:1", "3:4", "4:3", "9:16", "16:9"]);
    const chosenRatio = supportedRatios.has(String(aspectRatio)) ? String(aspectRatio) : undefined;
    const model = "gemini-3.1-flash-lite-image";

    try {
      const response = await client.ai.models.generateContent({
        model,
        contents: {
          parts: [
            {
              inlineData: {
                data: parsedImage.data,
                mimeType: parsedImage.mimeType
              }
            },
            {
              text: finalInstruction
            }
          ]
        },
        ...(chosenRatio
          ? {
              config: {
                imageConfig: {
                  aspectRatio: chosenRatio as "1:1" | "3:4" | "4:3" | "9:16" | "16:9"
                }
              }
            }
          : {})
      });

      let restyledImageUrl: string | null = null;
      let assistantNote = "";

      for (const part of response.candidates?.[0]?.content?.parts ?? []) {
        if (part.inlineData?.data && !restyledImageUrl) {
          const outMime = part.inlineData.mimeType || "image/png";
          restyledImageUrl = `data:${outMime};base64,${part.inlineData.data}`;
        } else if (part.text) {
          assistantNote += (assistantNote ? "\n" : "") + part.text;
        }
      }

      if (!restyledImageUrl) {
        return res.status(422).json({
          success: false,
          code: "NO_IMAGE_RETURNED",
          error: assistantNote || `Gemini (${model}) responded with text only and did not return a restyled image.`
        });
      }

      return res.json({
        success: true,
        model,
        imageDataUrl: restyledImageUrl,
        note: assistantNote || undefined
      });
    } catch (err: any) {
      const formatted = formatGeminiFailure(err, model);
      console.error("[Studio AI Restyle Error]:", formatted.error);
      return res.status(formatted.status).json({
        success: false,
        code: formatted.code,
        error: formatted.error
      });
    }
  });

  // 7. Server-side Gemini AI Profile Picture Generator (gemini-3.1-flash-lite-image)
  app.post("/api/profile/ai-avatar", async (req, res) => {
    const auth = await resolveMusicAuth(req, musicAuthDeps).catch(() => ({
      authenticated: false,
      isAdmin: false,
      uid: undefined
    }));
    if (!auth.authenticated || !auth.uid) {
      return res.status(401).json({
        success: false,
        code: "AUTH_REQUIRED",
        error: "Please sign in to generate an AI profile picture."
      });
    }
    if (!checkStudioAiRateLimit(auth.uid)) {
      return res.status(429).json({
        success: false,
        code: "RATE_LIMIT",
        error: "AI generation limit reached. Please wait a few minutes and try again."
      });
    }

    const client = createStudioGeminiClient();
    if (!client.ai) {
      return res.status(503).json({
        success: false,
        code: "GEMINI_NOT_CONFIGURED",
        error: client.reason
      });
    }

    const { prompt, stylePreset, referenceImageDataUrl } = req.body || {};
    const cleanPrompt = typeof prompt === "string" ? prompt.trim().slice(0, 500) : "";
    const cleanStyle = typeof stylePreset === "string" ? stylePreset.trim().slice(0, 120) : "";
    const parsedRef = parseDataUrlImage(referenceImageDataUrl);

    if (!cleanPrompt && !cleanStyle && !parsedRef) {
      return res.status(400).json({
        success: false,
        error: "Please describe the image you want to create."
      });
    }

    const styleDirective = cleanStyle ? `Visual style: ${cleanStyle}. ` : "";
    const subjectPrompt =
      cleanPrompt ||
      "Clean, expressive creator portrait centered cleanly for a circular social profile picture.";
    const fullPrompt = parsedRef
      ? `${styleDirective}Transform the provided portrait into a crisp 1:1 circular-friendly profile picture: ${subjectPrompt}. Keep the subject centered and well-framed.`
      : `${styleDirective}Create a high-craft 1:1 square avatar portrait centered for a circular social profile crop: ${subjectPrompt}. Clean composition, clear facial/subject focus, natural lighting, no text or watermarks.`;

    const model = "gemini-3.1-flash-lite-image";

    try {
      const parts: any[] = [];
      if (parsedRef) {
        parts.push({
          inlineData: {
            data: parsedRef.data,
            mimeType: parsedRef.mimeType
          }
        });
      }
      parts.push({ text: fullPrompt });

      const response = await client.ai.models.generateContent({
        model,
        contents: { parts },
        config: {
          imageConfig: {
            aspectRatio: "1:1"
          }
        }
      });

      let imageDataUrl: string | null = null;
      let note = "";

      for (const part of response.candidates?.[0]?.content?.parts ?? []) {
        if ((part as any).thought) continue;
        if (part.inlineData?.data && !imageDataUrl) {
          const outMime = part.inlineData.mimeType || "image/png";
          imageDataUrl = `data:${outMime};base64,${part.inlineData.data}`;
        } else if (part.text) {
          note += (note ? "\n" : "") + part.text;
        }
      }

      if (!imageDataUrl) {
        return res.status(422).json({
          success: false,
          code: "NO_IMAGE_RETURNED",
          error: note || `Gemini (${model}) did not return an image. Try adjusting your prompt.`
        });
      }

      return res.json({
        success: true,
        model,
        imageDataUrl
      });
    } catch (err: any) {
      const formatted = formatGeminiFailure(err, model);
      console.error("[Profile AI Avatar Error]:", formatted.error);
      return res.status(formatted.status).json({
        success: false,
        code: formatted.code,
        error: formatted.error
      });
    }
  });
}
