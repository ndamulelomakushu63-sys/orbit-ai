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
} from "../src/services/music-backend.js";

export const config = {
  api: {
    bodyParser: false
  }
};

async function readRawBody(req: any): Promise<Buffer> {
  if (Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === "string") return Buffer.from(req.body);
  if (req.body && typeof req.body === "object") {
    return Buffer.from(JSON.stringify(req.body));
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

async function readJsonBody(req: any): Promise<any> {
  if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) {
    return req.body;
  }
  const buf = await readRawBody(req);
  if (!buf.length) return {};
  try {
    return JSON.parse(buf.toString("utf8"));
  } catch {
    return {};
  }
}

export default async function handler(req: any, res: any) {
  const rawRoute = String(req.query?.route || "").replace(/^\/+/, "");
  const urlPath = String(req.url || "").split("?")[0].replace(/^\/api\/music\/?/, "");
  const route = rawRoute || urlPath;

  try {
    // 1. Public Catalogue Discovery
    if (req.method === "GET" && (route === "catalogue" || route === "")) {
      const result = await getPublicCatalogue({
        q: typeof req.query?.q === "string" ? req.query.q : "",
        tab: typeof req.query?.tab === "string" ? req.query.tab : "all",
        genre: typeof req.query?.genre === "string" ? req.query.genre : "",
        category: typeof req.query?.category === "string" ? req.query.category : ""
      });
      return res.status(200).json(result);
    }

    // 2. Usage counter increment
    if (req.method === "POST" && route === "usage") {
      const body = await readJsonBody(req);
      const result = await incrementTrackUsage(body?.soundId);
      return res.status(200).json(result);
    }

    // 2b. Epidemic Sound API integration routes (Server-side EPIDEMIC_SOUND_API_KEY)
    if (req.method === "GET" && route === "epidemic/status") {
      return res.status(200).json({
        success: true,
        configured: isEpidemicSoundConfigured()
      });
    }

    if (req.method === "GET" && route === "epidemic/search") {
      const auth = await resolveMusicAuth(req).catch(() => ({
        authenticated: false,
        isAdmin: false,
        uid: undefined
      }));
      const q =
        typeof req.query?.q === "string"
          ? req.query.q
          : typeof req.query?.term === "string"
          ? req.query.term
          : "";
      const genre = typeof req.query?.genre === "string" ? req.query.genre : "";
      const mood = typeof req.query?.mood === "string" ? req.query.mood : "";
      const sort = typeof req.query?.sort === "string" ? req.query.sort : "";
      const limit = typeof req.query?.limit === "string" ? Number(req.query.limit) : 24;
      const offset = typeof req.query?.offset === "string" ? Number(req.query.offset) : 0;
      const guestId =
        typeof req.headers?.["x-guest-id"] === "string" ? req.headers["x-guest-id"] : undefined;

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
    }

    if (req.method === "GET" && route.startsWith("epidemic/audio/")) {
      const trackId = decodeURIComponent(route.slice("epidemic/audio/".length).split("/")[0] || "");
      const auth = await resolveMusicAuth(req).catch(() => ({
        authenticated: false,
        isAdmin: false,
        uid: undefined
      }));
      return await proxyEpidemicAudioStream({
        req,
        res,
        trackId,
        auth
      });
    }

    // 3. Binary Upload Fallback (audio/cover)
    if (req.method === "POST" && route === "upload-file") {
      const auth = await resolveMusicAuth(req);
      if (!auth.authenticated) {
        return res.status(401).json({ success: false, error: "Please sign in to upload music assets." });
      }
      const rawMime = String(req.headers["content-type"] || "").split(";")[0].trim().toLowerCase();
      const fileNameHeader = typeof req.headers["x-file-name"] === "string" ? req.headers["x-file-name"] : "";
      const purposeHeader = req.headers["x-upload-purpose"] === "cover" ? "cover" : "audio";
      const rawBuf = await readRawBody(req);

      let buffer = rawBuf;
      let mimeType = rawMime;
      let fileName = fileNameHeader;
      let purpose: "audio" | "cover" = purposeHeader;

      if (rawMime === "application/json") {
        const parsed = JSON.parse(rawBuf.toString("utf8") || "{}");
        const b64 = typeof parsed.base64Data === "string" ? parsed.base64Data : "";
        const cleanedB64 = b64.includes(",") ? b64.split(",")[1] : b64;
        buffer = Buffer.from(cleanedB64 || "", "base64");
        mimeType = String(parsed.mimeType || "").toLowerCase();
        fileName = String(parsed.fileName || fileNameHeader || "");
        purpose = parsed.purpose === "cover" ? "cover" : "audio";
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
    }

    // 4. Creator Original Music Submission
    if (req.method === "POST" && (route === "submit" || route === "register")) {
      const auth = await resolveMusicAuth(req);
      const body = await readJsonBody(req);
      const result = await submitCreatorMusicTrack(body, auth);
      return res.status(result.status).json(result);
    }

    if (req.method === "GET" && route === "my-submissions") {
      const auth = await resolveMusicAuth(req);
      const result = await getCreatorSubmissions(auth);
      return res.status(result.status).json(result);
    }

    // 5. Admin Identity Check
    if (req.method === "GET" && route === "admin/me") {
      const auth = await resolveMusicAuth(req);
      return res.status(200).json({
        authenticated: auth.authenticated,
        isAdmin: auth.isAdmin,
        email: auth.email || null
      });
    }

    // 6. Admin Tracks & Moderation Endpoints
    if (route === "admin/tracks") {
      const auth = await resolveMusicAuth(req);
      if (!auth.isAdmin) {
        return res.status(403).json({
          success: false,
          code: "FORBIDDEN_ADMIN_ONLY",
          error: "Administrator authorization required."
        });
      }
      if (req.method === "GET") {
        const result = await listAdminMusicTracks({
          status: typeof req.query?.status === "string" ? req.query.status : "all",
          q: typeof req.query?.q === "string" ? req.query.q : ""
        });
        return res.status(200).json(result);
      }
      if (req.method === "POST") {
        const body = await readJsonBody(req);
        const result = await createAdminMusicTrack(body, auth);
        return res.status(result.status).json(result);
      }
    }

    if (route.startsWith("admin/tracks/")) {
      const auth = await resolveMusicAuth(req);
      if (!auth.isAdmin) {
        return res.status(403).json({
          success: false,
          code: "FORBIDDEN_ADMIN_ONLY",
          error: "Administrator authorization required."
        });
      }
      const trackId = decodeURIComponent(route.slice("admin/tracks/".length).split("/")[0]);
      if (req.method === "PATCH") {
        const body = await readJsonBody(req);
        const result = await updateAdminMusicTrack(trackId, body, auth);
        return res.status(result.status).json(result);
      }
      if (req.method === "DELETE") {
        const result = await deleteAdminMusicTrack(trackId);
        return res.status(result.status).json(result);
      }
    }

    return res.status(404).json({ success: false, error: "Music route not found." });
  } catch (err: any) {
    console.error("[Vercel Music API Error]:", err);
    return res.status(500).json({ success: false, error: "Music service error." });
  }
}
