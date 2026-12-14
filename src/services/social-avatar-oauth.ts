import crypto from "crypto";
import express from "express";

type SocialProvider = "instagram" | "facebook";

interface PendingOAuthState {
  nonceHash: string;
  provider: SocialProvider;
  expiresAt: number;
}

interface ConnectedProviderToken {
  accessToken: string;
  userId?: string;
  username?: string;
  displayName?: string;
  avatarUrl?: string;
  connectedAt: number;
}

interface SocialSessionEntry {
  providers: Partial<Record<SocialProvider, ConnectedProviderToken>>;
  expiresAt: number;
}

const STATE_TTL_MS = 10 * 60 * 1000;
const MAX_PENDING_STATES = 1000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_SESSIONS = 5000;

export const SOCIAL_STATE_COOKIE = "oauth_state_nonce";
export const SOCIAL_SESSION_COOKIE = "cx_social_session";

const globalStore = globalThis as typeof globalThis & {
  __cxSocialPendingStates?: Map<string, PendingOAuthState>;
  __cxSocialSessions?: Map<string, SocialSessionEntry>;
};

const pendingStates = (globalStore.__cxSocialPendingStates ??= new Map());
const socialSessions = (globalStore.__cxSocialSessions ??= new Map());

function getAppUrl(): string {
  const raw = (process.env["APP_URL"] || process.env["PUBLIC_SITE_URL"] || "http://localhost:3000").trim();
  return raw.replace(/\/+$/, "");
}

function getExpectedOrigin(): string {
  try {
    return new URL(getAppUrl()).origin;
  } catch {
    return "http://localhost:3000";
  }
}

function getRedirectUri(): string {
  return `${getAppUrl()}/auth/callback`;
}

function isSecureCookieContext(req?: express.Request): boolean {
  if (getAppUrl().startsWith("https://")) return true;
  if (!req) return false;
  return Boolean(req.secure || req.headers["x-forwarded-proto"] === "https");
}

function getCookieOptions(req: express.Request, cookiePath: string) {
  const secure = isSecureCookieContext(req);
  return {
    httpOnly: true,
    secure,
    sameSite: (secure ? "none" : "lax") as "none" | "lax",
    path: cookiePath
  };
}

function isAllowedMutationOrigin(req: express.Request): boolean {
  const origin = req.headers.origin;
  if (!origin) return false;
  const expected = getExpectedOrigin();
  if (origin === expected) return true;
  // Allow localhost in local non-proxied development
  if (expected.startsWith("http://localhost:") && origin.startsWith("http://localhost:")) {
    return true;
  }
  return false;
}

function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

function getProviderCredentials(provider: SocialProvider): { clientId: string; clientSecret: string; configured: boolean } {
  if (provider === "instagram") {
    const clientId = (process.env["INSTAGRAM_CLIENT_ID"] || process.env["INSTAGRAM_APP_ID"] || "").trim();
    const clientSecret = (process.env["INSTAGRAM_CLIENT_SECRET"] || process.env["INSTAGRAM_APP_SECRET"] || "").trim();
    return { clientId, clientSecret, configured: Boolean(clientId && clientSecret) };
  }
  const clientId = (process.env["FACEBOOK_APP_ID"] || process.env["FACEBOOK_CLIENT_ID"] || "").trim();
  const clientSecret = (process.env["FACEBOOK_APP_SECRET"] || process.env["FACEBOOK_CLIENT_SECRET"] || "").trim();
  return { clientId, clientSecret, configured: Boolean(clientId && clientSecret) };
}

function createOAuthState(provider: SocialProvider): { state: string; nonce: string } {
  const now = Date.now();
  for (const [k, v] of pendingStates.entries()) {
    if (v.expiresAt <= now) pendingStates.delete(k);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldest = pendingStates.keys().next().value;
    if (!oldest) break;
    pendingStates.delete(oldest);
  }
  const state = crypto.randomBytes(32).toString("hex");
  const nonce = crypto.randomBytes(32).toString("hex");
  pendingStates.set(state, {
    nonceHash: sha256Hex(nonce),
    provider,
    expiresAt: now + STATE_TTL_MS
  });
  return { state, nonce };
}

function consumeOAuthState(incomingState: string | undefined, cookieNonce: string | undefined): SocialProvider | null {
  if (!incomingState || !cookieNonce) return null;
  const entry = pendingStates.get(incomingState);
  if (!entry) return null;
  pendingStates.delete(incomingState);
  if (entry.expiresAt <= Date.now()) return null;

  const expectedBuf = Buffer.from(entry.nonceHash, "utf8");
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), "utf8");
  if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
    return null;
  }
  return entry.provider;
}

function getOrCreateSession(sessionId?: string): { sessionId: string; entry: SocialSessionEntry } {
  const now = Date.now();
  for (const [k, v] of socialSessions.entries()) {
    if (v.expiresAt <= now) socialSessions.delete(k);
  }
  if (sessionId && socialSessions.has(sessionId)) {
    const existing = socialSessions.get(sessionId)!;
    if (existing.expiresAt > now) {
      return { sessionId, entry: existing };
    }
    socialSessions.delete(sessionId);
  }
  while (socialSessions.size >= MAX_SESSIONS) {
    const oldest = socialSessions.keys().next().value;
    if (!oldest) break;
    socialSessions.delete(oldest);
  }
  const newId = crypto.randomBytes(32).toString("hex");
  const entry: SocialSessionEntry = {
    providers: {},
    expiresAt: now + SESSION_TTL_MS
  };
  socialSessions.set(newId, entry);
  return { sessionId: newId, entry };
}

function getExistingSession(sessionId?: string): SocialSessionEntry | null {
  if (!sessionId) return null;
  const entry = socialSessions.get(sessionId);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    socialSessions.delete(sessionId);
    return null;
  }
  return entry;
}

function renderOAuthCallbackHtml(success: boolean, provider?: SocialProvider, errorMessage?: string): string {
  const payload = success
    ? { type: "OAUTH_AUTH_SUCCESS", provider }
    : { type: "OAUTH_AUTH_ERROR", provider, error: errorMessage || "Authentication failed" };
  const safeJson = JSON.stringify(payload).replace(/</g, "\\u003c");
  const statusText = success
    ? "Connection successful. Returning to Creator X..."
    : "Connection failed. You can close this window and try again.";

  return `<!doctype html>
<html>
  <head><meta charset="utf-8" /><title>Creator X Account Connection</title></head>
  <body style="font-family:Inter,system-ui,sans-serif;padding:24px;color:#111;background:#fff;text-align:center;">
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = '/';
        }
      })();
    </script>
    <p style="font-size:14px;font-weight:600;">${statusText}</p>
  </body>
</html>`;
}

export function registerSocialAvatarOAuthRoutes(
  app: express.Express,
  deps: { parseCookies: (req: express.Request) => Record<string, string> }
) {
  app.get("/api/oauth/social/status", (req, res) => {
    const cookies = deps.parseCookies(req);
    const session = getExistingSession(cookies[SOCIAL_SESSION_COOKIE]);
    const igCreds = getProviderCredentials("instagram");
    const fbCreds = getProviderCredentials("facebook");
    const igConn = session?.providers.instagram;
    const fbConn = session?.providers.facebook;

    return res.json({
      redirectUri: getRedirectUri(),
      instagram: {
        configured: igCreds.configured,
        connected: Boolean(igConn?.accessToken),
        username: igConn?.username || null,
        displayName: igConn?.displayName || null,
        hasAvatar: Boolean(igConn?.avatarUrl)
      },
      facebook: {
        configured: fbCreds.configured,
        connected: Boolean(fbConn?.accessToken),
        username: fbConn?.username || null,
        displayName: fbConn?.displayName || null,
        hasAvatar: Boolean(fbConn?.avatarUrl)
      }
    });
  });

  app.get("/api/oauth/social/url", (req, res) => {
    const providerRaw = String(req.query.provider || "").trim().toLowerCase();
    if (providerRaw !== "instagram" && providerRaw !== "facebook") {
      return res.status(400).json({ error: "Unsupported social provider." });
    }
    const provider = providerRaw as SocialProvider;
    const creds = getProviderCredentials(provider);
    const redirectUri = getRedirectUri();

    if (!creds.configured) {
      return res.status(503).json({
        configured: false,
        provider,
        redirectUri,
        requiredVars:
          provider === "instagram"
            ? ["INSTAGRAM_CLIENT_ID", "INSTAGRAM_CLIENT_SECRET"]
            : ["FACEBOOK_APP_ID", "FACEBOOK_APP_SECRET"],
        error:
          provider === "instagram"
            ? "Instagram import requires INSTAGRAM_CLIENT_ID and INSTAGRAM_CLIENT_SECRET configured in server secrets."
            : "Facebook import requires FACEBOOK_APP_ID and FACEBOOK_APP_SECRET configured in server secrets."
      });
    }

    const { state, nonce } = createOAuthState(provider);
    res.cookie(SOCIAL_STATE_COOKIE, nonce, {
      ...getCookieOptions(req, "/auth/callback"),
      maxAge: STATE_TTL_MS
    });

    if (provider === "instagram") {
      const params = new URLSearchParams({
        client_id: creds.clientId,
        redirect_uri: redirectUri,
        response_type: "code",
        scope: "instagram_business_basic",
        state
      });
      return res.json({
        configured: true,
        provider,
        url: `https://www.instagram.com/oauth/authorize?${params.toString()}`
      });
    }

    const params = new URLSearchParams({
      client_id: creds.clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: "public_profile",
      state
    });
    return res.json({
      configured: true,
      provider,
      url: `https://www.facebook.com/v21.0/dialog/oauth?${params.toString()}`
    });
  });

  app.get(["/auth/callback", "/auth/callback/"], async (req, res, next) => {
    const errorParam = typeof req.query.error === "string" ? req.query.error : undefined;
    const errorReason = typeof req.query.error_description === "string" ? req.query.error_description : errorParam;
    const code = typeof req.query.code === "string" ? req.query.code : undefined;
    const state = typeof req.query.state === "string" ? req.query.state : undefined;
    const cookies = deps.parseCookies(req);
    const stateNonce = cookies[SOCIAL_STATE_COOKIE];

    const isSupabaseAuthCallback =
      typeof req.query.token_hash === "string" ||
      typeof req.query.type === "string" ||
      (!state && !stateNonce);
    if (isSupabaseAuthCallback) {
      return next();
    }

    res.clearCookie(SOCIAL_STATE_COOKIE, getCookieOptions(req, "/auth/callback"));

    const provider = consumeOAuthState(state, stateNonce);
    if (errorReason || !code || !provider) {
      return res
        .status(400)
        .type("html")
        .send(renderOAuthCallbackHtml(false, provider || undefined, errorReason || "Invalid or expired OAuth state."));
    }

    const creds = getProviderCredentials(provider);
    const redirectUri = getRedirectUri();
    if (!creds.configured) {
      return res
        .status(400)
        .type("html")
        .send(renderOAuthCallbackHtml(false, provider, `${provider} OAuth credentials are not configured.`));
    }

    try {
      let tokenInfo: ConnectedProviderToken;

      if (provider === "instagram") {
        const tokenResp = await fetch("https://api.instagram.com/oauth/access_token", {
          method: "POST",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/x-www-form-urlencoded"
          },
          body: new URLSearchParams({
            client_id: creds.clientId,
            client_secret: creds.clientSecret,
            grant_type: "authorization_code",
            redirect_uri: redirectUri,
            code
          })
        });
        const tokenJson = (await tokenResp.json().catch(() => ({}))) as {
          access_token?: string;
          user_id?: string | number;
          error_message?: string;
        };
        if (!tokenResp.ok || !tokenJson.access_token) {
          throw new Error(tokenJson.error_message || "Instagram token exchange failed.");
        }

        const profileResp = await fetch(
          `https://graph.instagram.com/me?fields=id,username,name,profile_picture_url&access_token=${encodeURIComponent(tokenJson.access_token)}`
        );
        const profileJson = (await profileResp.json().catch(() => ({}))) as {
          id?: string;
          username?: string;
          name?: string;
          profile_picture_url?: string;
        };

        tokenInfo = {
          accessToken: tokenJson.access_token,
          userId: profileJson.id || (tokenJson.user_id ? String(tokenJson.user_id) : undefined),
          username: profileJson.username,
          displayName: profileJson.name || profileJson.username,
          avatarUrl: profileJson.profile_picture_url,
          connectedAt: Date.now()
        };
      } else {
        const tokenParams = new URLSearchParams({
          client_id: creds.clientId,
          client_secret: creds.clientSecret,
          redirect_uri: redirectUri,
          code
        });
        const tokenResp = await fetch(`https://graph.facebook.com/v21.0/oauth/access_token?${tokenParams.toString()}`, {
          headers: { Accept: "application/json" }
        });
        const tokenJson = (await tokenResp.json().catch(() => ({}))) as {
          access_token?: string;
          error?: { message?: string };
        };
        if (!tokenResp.ok || !tokenJson.access_token) {
          throw new Error(tokenJson.error?.message || "Facebook token exchange failed.");
        }

        const profileResp = await fetch(
          `https://graph.facebook.com/me?fields=id,name,picture.width(512).height(512)&access_token=${encodeURIComponent(tokenJson.access_token)}`
        );
        const profileJson = (await profileResp.json().catch(() => ({}))) as {
          id?: string;
          name?: string;
          picture?: { data?: { url?: string } };
        };

        tokenInfo = {
          accessToken: tokenJson.access_token,
          userId: profileJson.id,
          displayName: profileJson.name,
          avatarUrl: profileJson.picture?.data?.url,
          connectedAt: Date.now()
        };
      }

      const { sessionId, entry } = getOrCreateSession(cookies[SOCIAL_SESSION_COOKIE]);
      entry.providers[provider] = tokenInfo;
      entry.expiresAt = Date.now() + SESSION_TTL_MS;

      res.cookie(SOCIAL_SESSION_COOKIE, sessionId, {
        ...getCookieOptions(req, "/"),
        maxAge: SESSION_TTL_MS
      });

      return res.type("html").send(renderOAuthCallbackHtml(true, provider));
    } catch (err: any) {
      console.error(`[Social OAuth ${provider} Callback Error]:`, err?.message || err);
      return res
        .status(500)
        .type("html")
        .send(renderOAuthCallbackHtml(false, provider, err?.message || "Could not complete account connection."));
    }
  });

  app.get("/api/oauth/social/avatar", async (req, res) => {
    const providerRaw = String(req.query.provider || "").trim().toLowerCase();
    if (providerRaw !== "instagram" && providerRaw !== "facebook") {
      return res.status(400).json({ success: false, error: "Unsupported social provider." });
    }
    const provider = providerRaw as SocialProvider;
    const cookies = deps.parseCookies(req);
    const session = getExistingSession(cookies[SOCIAL_SESSION_COOKIE]);
    const connected = session?.providers[provider];

    if (!connected?.accessToken) {
      return res.status(401).json({
        success: false,
        code: "NOT_CONNECTED",
        error: `Please connect your ${provider === "instagram" ? "Instagram" : "Facebook"} account first.`
      });
    }

    try {
      let avatarUrl = connected.avatarUrl || "";
      if (!avatarUrl) {
        if (provider === "instagram") {
          const pRes = await fetch(
            `https://graph.instagram.com/me?fields=id,username,name,profile_picture_url&access_token=${encodeURIComponent(connected.accessToken)}`
          );
          const pJson = (await pRes.json().catch(() => ({}))) as { profile_picture_url?: string; username?: string; name?: string };
          avatarUrl = pJson.profile_picture_url || "";
          if (pJson.username) connected.username = pJson.username;
          if (pJson.name) connected.displayName = pJson.name;
          if (avatarUrl) connected.avatarUrl = avatarUrl;
        } else {
          const pRes = await fetch(
            `https://graph.facebook.com/me?fields=id,name,picture.width(512).height(512)&access_token=${encodeURIComponent(connected.accessToken)}`
          );
          const pJson = (await pRes.json().catch(() => ({}))) as { name?: string; picture?: { data?: { url?: string } } };
          avatarUrl = pJson.picture?.data?.url || "";
          if (pJson.name) connected.displayName = pJson.name;
          if (avatarUrl) connected.avatarUrl = avatarUrl;
        }
      }

      if (!avatarUrl || !/^https?:\/\//i.test(avatarUrl)) {
        return res.status(404).json({
          success: false,
          error: `No profile picture was returned by your ${provider === "instagram" ? "Instagram" : "Facebook"} account.`
        });
      }

      const imgResp = await fetch(avatarUrl);
      if (!imgResp.ok) {
        return res.status(502).json({
          success: false,
          error: "Could not download profile photo from your connected account."
        });
      }

      const contentType = String(imgResp.headers.get("content-type") || "image/jpeg").split(";")[0].trim().toLowerCase();
      if (!contentType.startsWith("image/")) {
        return res.status(415).json({ success: false, error: "Connected account did not return a valid image." });
      }

      const arrayBuf = await imgResp.arrayBuffer();
      if (arrayBuf.byteLength === 0 || arrayBuf.byteLength > 10 * 1024 * 1024) {
        return res.status(413).json({ success: false, error: "Profile photo exceeds allowed 10 MB limit." });
      }

      const base64 = Buffer.from(arrayBuf).toString("base64");
      return res.json({
        success: true,
        provider,
        username: connected.username || null,
        displayName: connected.displayName || null,
        imageDataUrl: `data:${contentType};base64,${base64}`
      });
    } catch (err: any) {
      console.error(`[Social Avatar Fetch Error (${provider})]:`, err?.message || err);
      return res.status(500).json({
        success: false,
        error: "Failed to fetch profile picture from connected account."
      });
    }
  });

  app.post("/api/oauth/social/disconnect", (req, res) => {
    if (!isAllowedMutationOrigin(req)) {
      return res.status(403).json({ error: "Forbidden origin" });
    }
    const providerRaw = String(req.body?.provider || "").trim().toLowerCase();
    const cookies = deps.parseCookies(req);
    const session = getExistingSession(cookies[SOCIAL_SESSION_COOKIE]);

    if (session) {
      if (providerRaw === "instagram" || providerRaw === "facebook") {
        delete session.providers[providerRaw];
      } else {
        session.providers = {};
      }
      if (!session.providers.instagram && !session.providers.facebook) {
        socialSessions.delete(cookies[SOCIAL_SESSION_COOKIE]);
        res.clearCookie(SOCIAL_SESSION_COOKIE, getCookieOptions(req, "/"));
      }
    }

    return res.json({ success: true });
  });
}
