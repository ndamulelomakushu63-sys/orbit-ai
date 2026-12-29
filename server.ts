import "dotenv/config";
import "./src/services/env-sanitizer";
import express from "express";
import path from "path";
import fs from "fs";
import http from "http";
import dotenv from "dotenv";
import crypto from "crypto";
import dns from "dns";
import pg from "pg";
import { createClient } from "@supabase/supabase-js";
import {
  supabase,
  supabaseUrl,
  supabaseAnonKey,
  isSupabaseConfigured,
  getSupabaseDiagnostics,
  dbFetchProfileById,
  dbUpsertProfile
} from "./src/services/supabase";
import { fetchChatCompletion } from "./src/services/ai-helper";
import { registerStudioServerRoutes } from "./src/services/studio-server";
import { registerSocialAvatarOAuthRoutes } from "./src/services/social-avatar-oauth";
import { resolveMusicAuth } from "./src/services/music-backend";
import {
  PRIMARY_PRODUCTION_ORIGIN,
  ADS_TXT_RECORD,
  NOINDEX_SPA_ROUTES,
  buildRobotsTxt,
  buildSitemapXml
} from "./src/data/seoConfig";
import {
  getBrandCampaignsStatus,
  discoverBrandCampaigns,
  listMyBrandCampaignSlots,
  reserveCampaignSlot,
  submitCampaignSlotPost,
  getBrandCampaignSlotEarnings,
  getCreatorUgcEarningsSummary,
  processUgcWebhookEvent,
  normalizeProviderId
} from "./src/services/ugc-campaigns-backend";
import {
  getMobileDataStatus,
  listMobileDataBundles,
  getSimcloudAirtimeCatalogue,
  listMyMobileOrders,
  getMobileOrderByReference,
  initiateMobileDataPurchase,
  verifyMobileOrderStatus,
  getAdminMobileLedger,
  adminReconcileMobileOrder,
  verifyCronSecretAuthorization,
  runMobileOrdersCronReconciliation,
  handleMobileOrderPayfastItn,
  processMobileWebhookEvent,
  encodePayfastValue,
  generatePayfastSignature,
  verifyPayfastSignature
} from "./src/services/mobile-backend";
import AdmZip from "adm-zip";
import { NATIVE_FILES } from "./src/nativeCodeData";
import { CREATOR_GUIDES } from "./src/data/guidesData";

const { Client } = pg;

if (!process.env.NODE_ENV) {
  process.env.NODE_ENV = "development";
}

const app = express();
app.set("trust proxy", 1);
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

app.use(
  express.json({
    limit: "50mb",
    verify: (req: any, _res, buf) => {
      if (
        req?.originalUrl &&
        (String(req.originalUrl).startsWith("/api/campaigns/webhook") ||
          String(req.originalUrl).startsWith("/api/mobile/webhook"))
      ) {
        req.rawBody = Buffer.from(buf);
      }
    }
  })
);
app.use(express.urlencoded({ limit: "50mb", extended: true }));

app.use((_req, res, next) => {
  res.setHeader("Permissions-Policy", "camera=(self), microphone=(self), geolocation=(self)");
  next();
});

// Security: Prevent direct public access to archives and sensitive files
app.use((req, res, next) => {
  const urlPath = req.path.toLowerCase();
  if (
    urlPath.endsWith(".zip") ||
    urlPath.endsWith(".tar") ||
    urlPath.endsWith(".gz") ||
    urlPath.endsWith(".sql") ||
    urlPath.includes(".env") ||
    urlPath.endsWith(".bak")
  ) {
    return res.status(403).json({
      error: "Access Denied. Direct access to archive and sensitive files is prohibited."
    });
  }
  next();
});

// Express body parser error handling middleware
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (err) {
    console.error("[Express Payload/Middleware Error]:", err.message || err);
    return res.status(err.status || 400).json({
      error: err.message || "Failed to process request payload. Please ensure file sizes are within limit."
    });
  }
  next();
});

// Helper to parse cookies from Cookie header
function parseCookies(req: express.Request): Record<string, string> {
  const list: Record<string, string> = {};
  const cookieHeader = req.headers.cookie;
  if (!cookieHeader) return list;
  cookieHeader.split(";").forEach((cookie) => {
    let [name, ...rest] = cookie.split("=");
    name = name?.trim();
    if (!name) return;
    const value = rest.join("=").trim();
    if (!value) return;
    list[name] = decodeURIComponent(value);
  });
  return list;
}

function buildSessionCookie(req: express.Request, name: string, value: string, maxAgeSeconds: number): string {
  const forwardedProto = String(req.headers["x-forwarded-proto"] || "").toLowerCase();
  const isHttps = req.secure || forwardedProto.includes("https") || process.env.NODE_ENV === "production";
  const sameSite = isHttps ? "SameSite=None; Secure" : "SameSite=Lax";
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; ${sameSite}; Max-Age=${maxAgeSeconds}`;
}

const ENV_ADMIN_EMAILS = (process.env.AUTHORIZED_ADMIN_EMAILS || "")
  .split(",")
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

const AUTHORIZED_ADMIN_EMAILS = Array.from(
  new Set([
    "ndamulelomakushu63@gmail.com",
    "admin@creatorx.app",
    "ndamulelo@creatorx.app",
    ...ENV_ADMIN_EMAILS
  ])
);

function isAuthorizedAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const cleanEmail = email.trim().toLowerCase();
  return AUTHORIZED_ADMIN_EMAILS.includes(cleanEmail);
}

const ADMIN_SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET?.trim() ||
  process.env.ADMIN_PASSCODE?.trim() ||
  crypto.randomBytes(32).toString("hex");

function timingSafeMatch(a: string, b: string): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function createAdminSessionToken(email: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      email: email.trim().toLowerCase(),
      exp: Date.now() + 12 * 60 * 60 * 1000
    })
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", ADMIN_SESSION_SECRET)
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

function verifyAdminSessionToken(token?: string): boolean {
  if (!token || !token.includes(".")) return false;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return false;
  const expectedSig = crypto
    .createHmac("sha256", ADMIN_SESSION_SECRET)
    .update(payload)
    .digest("base64url");
  if (!timingSafeMatch(sig, expectedSig)) return false;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf-8"));
    return (
      typeof parsed?.exp === "number" &&
      parsed.exp > Date.now() &&
      isAuthorizedAdminEmail(parsed?.email)
    );
  } catch {
    return false;
  }
}

// Synchronous / Asynchronous Admin Authorization check
async function verifyAdminAuth(req: express.Request): Promise<boolean> {
  const configuredPasscode = process.env.ADMIN_PASSCODE?.trim();
  const passcodeHeader = typeof req.headers["x-admin-passcode"] === "string"
    ? req.headers["x-admin-passcode"].trim()
    : "";

  if (configuredPasscode && passcodeHeader && timingSafeMatch(passcodeHeader, configuredPasscode)) {
    return true;
  }

  const cookies = parseCookies(req);
  if (verifyAdminSessionToken(cookies["creatorx_admin_token"])) {
    return true;
  }

  const localSessionCookie = verifyUserSessionToken(cookies["cx_user_token"]);
  if (localSessionCookie && isAuthorizedAdminEmail(localSessionCookie.email)) {
    return true;
  }

  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.substring(7).trim();
    if (configuredPasscode && timingSafeMatch(token, configuredPasscode)) {
      return true;
    }
    if (verifyAdminSessionToken(token)) {
      return true;
    }
    const localBearer = verifyUserSessionToken(token);
    if (localBearer && isAuthorizedAdminEmail(localBearer.email)) {
      return true;
    }
    if (token.length > 20) {
      try {
        const { data: { user }, error } = await supabase.auth.getUser(token);
        if (!error && user && isAuthorizedAdminEmail(user.email)) {
          return true;
        }
      } catch {
        // ignore
      }
    }
  }

  return false;
}

// Middleware to enforce server-side admin protection
async function requireAdminAuthMiddleware(req: express.Request, res: express.Response, next: express.NextFunction) {
  const isAuth = await verifyAdminAuth(req);
  if (isAuth) {
    return next();
  }

  if (req.path.startsWith("/api/") || req.headers.accept?.includes("application/json")) {
    return res.status(403).json({
      error: "Access Denied. Server-side administrator authorization required.",
      code: "FORBIDDEN_ADMIN_ONLY"
    });
  }

  return res.status(403).send(`
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <title>403 Forbidden - Creator X Admin Console</title>
      <style>
        *{box-sizing:border-box}
        body{margin:0;background:#020617;color:#f1f5f9;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:16px;font-family:ui-sans-serif,system-ui,-apple-system,sans-serif}
        .card{max-width:420px;width:100%;background:#0f172a;border:1px solid #1e293b;border-radius:20px;padding:32px;box-shadow:0 20px 50px rgba(0,0,0,.45)}
        .center{text-align:center;margin-bottom:20px}
        .badge{display:inline-flex;align-items:center;justify-content:center;width:48px;height:48px;border-radius:14px;background:rgba(239,68,68,.12);border:1px solid rgba(239,68,68,.25);color:#f87171;margin-bottom:10px}
        h1{margin:0 0 6px;font-size:20px;font-weight:800;color:#fff}
        p{margin:0;font-size:12px;color:#94a3b8;line-height:1.5}
        label{display:block;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:#94a3b8;margin-bottom:4px}
        input{width:100%;background:#020617;border:1px solid #1e293b;border-radius:10px;padding:10px 14px;font-size:13px;color:#fff;margin-bottom:14px}
        input:focus{outline:none;border-color:#2563eb}
        button{width:100%;background:#2563eb;color:#fff;border:0;border-radius:10px;padding:12px;font-size:13px;font-weight:700;cursor:pointer}
        button:hover{background:#1d4ed8}
        .err{font-size:12px;color:#f87171;margin-bottom:12px;display:none}
        .back{display:block;text-align:center;margin-top:16px;font-size:12px;font-weight:600;color:#94a3b8;text-decoration:none}
        .back:hover{color:#fff}
      </style>
    </head>
    <body>
      <div class="card">
        <div class="center">
          <div class="badge">
            <svg width="24" height="24" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"></path></svg>
          </div>
          <h1>403 - Administrator Access Only</h1>
          <p>Server-side authorization is enforced. Non-admin users are strictly forbidden from accessing the Admin Console.</p>
        </div>

        <form id="loginForm">
          <div>
            <label for="email">Admin Email</label>
            <input type="email" id="email" required placeholder="ndamulelomakushu63@gmail.com" />
          </div>
          <div>
            <label for="passcode">Master Passcode</label>
            <input type="password" id="passcode" required placeholder="Enter passcode" />
          </div>
          <div id="errMsg" class="err"></div>
          <button type="submit">Authorize &amp; Enter Admin</button>
        </form>

        <a href="/" class="back">&larr; Return to Main Application</a>
      </div>

      <script>
        document.getElementById('loginForm').addEventListener('submit', async (e) => {
          e.preventDefault();
          const email = document.getElementById('email').value;
          const passcode = document.getElementById('passcode').value;
          const errMsg = document.getElementById('errMsg');
          errMsg.style.display = 'none';

          try {
            const res = await fetch('/api/admin/login', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ email, passcode })
            });
            const data = await res.json();
            if (res.ok && data.success) {
              window.location.href = '/admin';
            } else {
              errMsg.textContent = data.error || 'Authorization failed.';
              errMsg.style.display = 'block';
            }
          } catch (err) {
            errMsg.textContent = 'Server connection failed.';
            errMsg.style.display = 'block';
          }
        });
      </script>
    </body>
    </html>
  `);
}

function getPublicSiteOrigin(req: express.Request): string {
  const configured = process.env.PUBLIC_SITE_URL?.trim() || process.env.APP_URL?.trim();
  if (configured && /^https?:\/\//i.test(configured) && !configured.includes("MY_APP_URL")) {
    return configured.replace(/\/+$/, "");
  }
  const proto = String(req.headers["x-forwarded-proto"] || req.protocol || "https").split(",")[0].trim();
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
  if (host && !host.startsWith("0.0.0.0") && !host.startsWith("localhost")) {
    return `${proto}://${host}`;
  }
  return PRIMARY_PRODUCTION_ORIGIN;
}

// Authorized digital sellers endpoint (AdSense ads.txt)
app.get("/ads.txt", (_req, res) => {
  res.setHeader("Cache-Control", "public, max-age=3600");
  res.type("text/plain; charset=utf-8");
  res.send(ADS_TXT_RECORD);
});

// Robots.txt endpoint for Search Crawlers
app.get("/robots.txt", (req, res) => {
  const origin = getPublicSiteOrigin(req);
  res.setHeader("Cache-Control", "public, max-age=3600");
  res.type("text/plain; charset=utf-8");
  res.send(buildRobotsTxt(origin));
});

// Sitemap.xml endpoint
app.get("/sitemap.xml", (req, res) => {
  const origin = getPublicSiteOrigin(req);
  res.setHeader("Cache-Control", "public, max-age=3600");
  res.type("application/xml; charset=utf-8");
  res.send(buildSitemapXml(origin));
});

// Admin login API endpoint
app.post("/api/admin/login", async (req, res) => {
  const { email, passcode } = req.body || {};
  const configuredPasscode = process.env.ADMIN_PASSCODE?.trim();

  if (!configuredPasscode) {
    return res.status(503).json({
      error: "Administrator passcode login is disabled until ADMIN_PASSCODE is configured on the server."
    });
  }

  if (
    typeof email === "string" &&
    typeof passcode === "string" &&
    isAuthorizedAdminEmail(email) &&
    timingSafeMatch(passcode.trim(), configuredPasscode)
  ) {
    const signedToken = createAdminSessionToken(email);
    res.setHeader("Set-Cookie", buildSessionCookie(req, "creatorx_admin_token", signedToken, 43200));
    return res.json({
      success: true,
      user: "Executive Administrator"
    });
  }

  return res.status(401).json({
    error: "Access Denied. Invalid Administrator credentials or passcode."
  });
});

app.post("/api/admin/logout", (req, res) => {
  res.setHeader("Set-Cookie", buildSessionCookie(req, "creatorx_admin_token", "", 0));
  return res.json({ success: true });
});

// Public Creator X Contact & Inquiry submission endpoint
const CONTACT_INQUIRIES_FILE = path.resolve(process.cwd(), "data", "contact_inquiries.json");

app.post("/api/contact", async (req, res) => {
  try {
    const { name, email, topic, message } = req.body || {};
    const cleanName = typeof name === "string" ? name.trim().slice(0, 80) : "";
    const cleanEmail = typeof email === "string" ? email.trim().slice(0, 120) : "";
    const cleanTopic = typeof topic === "string" ? topic.trim().slice(0, 60) : "General Inquiry";
    const cleanMessage = typeof message === "string" ? message.trim().slice(0, 2000) : "";

    if (!cleanName || cleanName.length < 2 || !cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanMessage.length < 10) {
      return res.status(400).json({
        success: false,
        error: "Please enter a valid name, email address, and message (at least 10 characters)."
      });
    }

    const referenceId = `CX-${Date.now().toString().slice(-6)}`;
    const inquiryRecord = {
      id: referenceId,
      name: cleanName,
      email: cleanEmail,
      topic: cleanTopic,
      message: cleanMessage,
      createdAt: new Date().toISOString()
    };

    try {
      const dataDir = path.dirname(CONTACT_INQUIRIES_FILE);
      if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
      }
      let list: any[] = [];
      if (fs.existsSync(CONTACT_INQUIRIES_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(CONTACT_INQUIRIES_FILE, "utf-8"));
        if (Array.isArray(parsed)) list = parsed;
      }
      list.unshift(inquiryRecord);
      fs.writeFileSync(CONTACT_INQUIRIES_FILE, JSON.stringify(list.slice(0, 500), null, 2), "utf-8");
    } catch (fileErr) {
      console.warn("[Contact Local Persistence Warning]:", fileErr);
    }

    if (await checkSupabaseReachable()) {
      try {
        await supabase.from("support_tickets").insert({
          id: referenceId,
          user_id: null,
          subject: `[${cleanTopic}] ${cleanName} (${cleanEmail})`,
          message: cleanMessage,
          status: "Open",
          timestamp: inquiryRecord.createdAt
        });
      } catch {
        // Non-fatal if table RLS rejects anonymous insert; inquiry is safely stored server-side
      }
    }

    return res.json({
      success: true,
      referenceId,
      message: "Your inquiry has been logged for review."
    });
  } catch {
    return res.status(500).json({ success: false, error: "Could not submit your inquiry right now." });
  }
});

// Public Creator X Content & Copyright Reporting endpoint
const CONTENT_REPORTS_FILE = path.resolve(process.cwd(), "data", "content_reports.json");

app.post("/api/report", async (req, res) => {
  try {
    const { id, targetType, targetId, targetTitle, reason, details, reporterId } = req.body || {};
    const validTargetTypes = new Set(["video", "comment", "user"]);
    const cleanType = validTargetTypes.has(targetType) ? targetType : "video";
    const cleanTargetId = typeof targetId === "string" ? targetId.trim().slice(0, 120) : "";
    const cleanTitle = typeof targetTitle === "string" ? targetTitle.trim().slice(0, 200) : "";
    const cleanReason = typeof reason === "string" ? reason.trim().slice(0, 120) : "";
    const cleanDetails = typeof details === "string" ? details.trim().slice(0, 2000) : "";

    const authHeader = req.headers.authorization;
    const cookies = parseCookies(req);
    const tok =
      (authHeader && authHeader.startsWith("Bearer ") ? authHeader.substring(7).trim() : "") ||
      cookies["cx_user_token"] ||
      "";
    const localAuth = verifyUserSessionToken(tok);
    let verifiedReporterId: string | null = localAuth?.uid || null;
    if (!verifiedReporterId && tok.length > 20 && (await checkSupabaseReachable())) {
      const sbUser = await supabase.auth.getUser(tok).catch(() => null);
      if (sbUser?.data?.user?.id) verifiedReporterId = sbUser.data.user.id;
    }
    const cleanReporter =
      verifiedReporterId ||
      (typeof reporterId === "string" && reporterId.startsWith("guest_") ? reporterId.trim().slice(0, 120) : null);

    if (!cleanTargetId || !cleanReason) {
      return res.status(400).json({
        success: false,
        error: "targetId and reason are required to submit a report."
      });
    }

    const reportId = typeof id === "string" && id.trim() ? id.trim().slice(0, 80) : `rep_${Date.now()}`;
    const reportRecord = {
      id: reportId,
      targetType: cleanType,
      targetId: cleanTargetId,
      targetTitle: cleanTitle,
      reason: cleanReason,
      details: cleanDetails,
      reporterId: cleanReporter,
      reportedAt: new Date().toISOString()
    };

    try {
      const dataDir = path.dirname(CONTENT_REPORTS_FILE);
      if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
      }
      let list: any[] = [];
      if (fs.existsSync(CONTENT_REPORTS_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(CONTENT_REPORTS_FILE, "utf-8"));
        if (Array.isArray(parsed)) list = parsed;
      }
      list.unshift(reportRecord);
      fs.writeFileSync(CONTENT_REPORTS_FILE, JSON.stringify(list.slice(0, 1000), null, 2), "utf-8");
    } catch (fileErr) {
      console.warn("[Report Local Persistence Warning]:", fileErr);
    }

    if (await checkSupabaseReachable()) {
      try {
        await supabase.from("content_reports").insert({
          id: reportId,
          target_type: cleanType,
          target_id: cleanTargetId,
          target_title: cleanTitle,
          reason: cleanReason,
          details: cleanDetails,
          reporter_id: cleanReporter
        });
      } catch {
        // Non-fatal if RLS prevents anonymous insert; safely logged server-side
      }
    }

    return res.json({
      success: true,
      reportId,
      message: "Your report has been submitted for moderation review."
    });
  } catch {
    return res.status(500).json({ success: false, error: "Could not submit report right now." });
  }
});

app.get("/api/admin/verify", async (req, res) => {
  const isAuth = await verifyAdminAuth(req);
  return res.json({ authenticated: isAuth, user: isAuth ? "Executive Administrator" : null });
});

app.get("/api/admin/moderation", requireAdminAuthMiddleware, async (_req, res) => {
  try {
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";
    const hasServiceRole = Boolean(serviceKey);
    const dbClient =
      supabaseUrl && serviceKey
        ? createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } })
        : supabase;

    let localReports: any[] = [];
    try {
      if (fs.existsSync(CONTENT_REPORTS_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(CONTENT_REPORTS_FILE, "utf-8"));
        if (Array.isArray(parsed)) {
          localReports = parsed.map((r: any) => ({
            id: String(r.id),
            target_type: r.targetType || r.target_type || "video",
            target_id: r.targetId || r.target_id || "",
            target_title: r.targetTitle || r.target_title || "",
            reason: r.reason || "",
            details: r.details || "",
            reporter_id: r.reporterId || r.reporter_id || null,
            status: r.status || "pending",
            reported_at: r.reportedAt || r.reported_at || new Date().toISOString()
          }));
        }
      }
    } catch {
      // Ignore local file read failures
    }

    let localTickets: any[] = [];
    try {
      if (fs.existsSync(CONTACT_INQUIRIES_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(CONTACT_INQUIRIES_FILE, "utf-8"));
        if (Array.isArray(parsed)) {
          localTickets = parsed.map((t: any) => ({
            id: String(t.referenceId || t.id),
            subject: `[${t.topic || "General Inquiry"}] ${t.name || ""} (${t.email || ""})`,
            message: t.message || "",
            status: t.status || "Open",
            timestamp: t.createdAt || t.timestamp || new Date().toISOString()
          }));
        }
      }
    } catch {
      // Ignore local ticket read failures
    }

    let dbReports: any[] = [];
    let dbVideos: any[] = [];
    let dbTickets: any[] = [];
    let warning: string | null = null;

    if (await checkSupabaseReachable()) {
      const [reportsRes, videosRes, ticketsRes] = await Promise.all([
        dbClient
          .from("content_reports")
          .select("id, target_type, target_id, target_title, target_creator_handle, reason, details, reporter_id, status, reported_at")
          .order("reported_at", { ascending: false })
          .limit(100),
        dbClient
          .from("creator_videos")
          .select("id, user_id, username, creator_name, caption, visibility, is_sample, created_at")
          .order("created_at", { ascending: false })
          .limit(50),
        dbClient
          .from("support_tickets")
          .select("id, user_id, subject, message, status, timestamp")
          .order("timestamp", { ascending: false })
          .limit(50)
      ]);
      if (Array.isArray(reportsRes.data)) dbReports = reportsRes.data;
      if (Array.isArray(videosRes.data)) dbVideos = videosRes.data;
      if (Array.isArray(ticketsRes.data)) dbTickets = ticketsRes.data;
      if (!hasServiceRole && (reportsRes.error || ticketsRes.error)) {
        warning = "SUPABASE_SERVICE_ROLE_KEY is missing; showing local reports alongside publicly readable database rows.";
      }
    }

    const seenReportIds = new Set(dbReports.map((r: any) => String(r.id)));
    const mergedReports = [
      ...dbReports,
      ...localReports.filter((r) => !seenReportIds.has(String(r.id)))
    ];

    const seenTicketIds = new Set(dbTickets.map((t: any) => String(t.id)));
    const mergedTickets = [
      ...dbTickets,
      ...localTickets.filter((t) => !seenTicketIds.has(String(t.id)))
    ];

    return res.json({
      success: true,
      hasServiceRole,
      warning,
      reports: mergedReports,
      videos: dbVideos,
      supportTickets: mergedTickets
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to load moderation queue." });
  }
});

app.post("/api/admin/moderation", requireAdminAuthMiddleware, async (req, res) => {
  try {
    const { action, reportId, targetType, targetId, ticketId } = req.body || {};
    const validActions = new Set([
      "resolve_report",
      "dismiss_report",
      "remove_video",
      "restore_video",
      "delete_comment",
      "resolve_ticket"
    ]);
    const cleanAction = typeof action === "string" ? action.trim() : "";
    if (!validActions.has(cleanAction)) {
      return res.status(400).json({ success: false, error: "Invalid moderation action." });
    }

    const cleanReportId = typeof reportId === "string" ? reportId.trim().slice(0, 140) : "";
    const cleanTargetId = typeof targetId === "string" ? targetId.trim().slice(0, 140) : "";
    const cleanTargetType = typeof targetType === "string" ? targetType.trim().slice(0, 32) : "video";
    const cleanTicketId = typeof ticketId === "string" ? ticketId.trim().slice(0, 140) : "";

    const updateLocalReportStatus = (idMatch: string, nextStatus: string) => {
      try {
        if (!fs.existsSync(CONTENT_REPORTS_FILE)) return;
        const list = JSON.parse(fs.readFileSync(CONTENT_REPORTS_FILE, "utf-8"));
        if (!Array.isArray(list)) return;
        const updated = list.map((item: any) =>
          String(item.id) === idMatch || (cleanTargetId && String(item.targetId || item.target_id) === cleanTargetId)
            ? { ...item, status: nextStatus }
            : item
        );
        fs.writeFileSync(CONTENT_REPORTS_FILE, JSON.stringify(updated, null, 2), "utf-8");
      } catch {
        // non-fatal
      }
    };

    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";
    const dbClient =
      supabaseUrl && serviceKey
        ? createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } })
        : supabase;
    const sbReady = await checkSupabaseReachable();

    if (cleanAction === "resolve_report" || cleanAction === "dismiss_report") {
      if (!cleanReportId) {
        return res.status(400).json({ success: false, error: "reportId is required." });
      }
      const nextStatus = cleanAction === "dismiss_report" ? "dismissed" : "resolved";
      updateLocalReportStatus(cleanReportId, nextStatus);
      if (sbReady) {
        await dbClient.from("content_reports").update({ status: nextStatus }).eq("id", cleanReportId);
      }
      return res.json({ success: true, message: `Report marked as ${nextStatus}.` });
    }

    if (cleanAction === "remove_video") {
      if (!cleanTargetId) {
        return res.status(400).json({ success: false, error: "targetId is required to remove video." });
      }
      if (sbReady) {
        const { error } = await dbClient
          .from("creator_videos")
          .update({ visibility: "removed" })
          .eq("id", cleanTargetId);
        if (error) {
          return res.status(500).json({ success: false, error: error.message || "Could not remove video." });
        }
        await dbClient.from("competition_entries").update({ status: "removed" }).eq("video_id", cleanTargetId);
        if (cleanReportId) {
          await dbClient.from("content_reports").update({ status: "resolved" }).eq("id", cleanReportId);
        }
      }
      if (cleanReportId) updateLocalReportStatus(cleanReportId, "resolved");
      return res.json({ success: true, message: "Video removed from public feeds and Arena." });
    }

    if (cleanAction === "restore_video") {
      if (!cleanTargetId) {
        return res.status(400).json({ success: false, error: "targetId is required to restore video." });
      }
      if (sbReady) {
        const { error } = await dbClient
          .from("creator_videos")
          .update({ visibility: "public" })
          .eq("id", cleanTargetId);
        if (error) {
          return res.status(500).json({ success: false, error: error.message || "Could not restore video." });
        }
      }
      return res.json({ success: true, message: "Video restored to public visibility." });
    }

    if (cleanAction === "delete_comment") {
      if (!cleanTargetId) {
        return res.status(400).json({ success: false, error: "targetId is required to delete comment." });
      }
      if (sbReady) {
        const { error } = await dbClient.from("video_comments").delete().eq("id", cleanTargetId);
        if (error) {
          return res.status(500).json({ success: false, error: error.message || "Could not delete comment." });
        }
        if (cleanReportId) {
          await dbClient.from("content_reports").update({ status: "resolved" }).eq("id", cleanReportId);
        } else if (cleanTargetType === "comment") {
          await dbClient
            .from("content_reports")
            .update({ status: "resolved" })
            .eq("target_type", "comment")
            .eq("target_id", cleanTargetId);
        }
      }
      if (cleanReportId) updateLocalReportStatus(cleanReportId, "resolved");
      return res.json({ success: true, message: "Reported comment deleted." });
    }

    if (cleanAction === "resolve_ticket") {
      if (!cleanTicketId) {
        return res.status(400).json({ success: false, error: "ticketId is required." });
      }
      if (sbReady) {
        await dbClient.from("support_tickets").update({ status: "Resolved" }).eq("id", cleanTicketId);
      }
      return res.json({ success: true, message: "Support inquiry marked as resolved." });
    }

    return res.status(400).json({ success: false, error: "Unsupported moderation action." });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Moderation action failed." });
  }
});

// =========================================================================
// CREATOR X AUTHENTICATION & SUPABASE REACHABILITY FALLBACK
// =========================================================================
const USER_AUTH_SECRET =
  process.env.AUTH_SESSION_SECRET?.trim() ||
  crypto.createHmac("sha256", ADMIN_SESSION_SECRET).update("creatorx-user-session-key").digest("hex");

const CREATORX_USERS_FILE = path.resolve(process.cwd(), "data", "creatorx_users.json");

interface LocalCreatorXUserRecord {
  uid: string;
  email: string;
  name: string;
  username: string;
  avatarUrl: string;
  bio: string;
  passwordHash: string;
  plan: string;
  balance: number;
  referralCode: string;
  agentStatus: boolean;
  createdAt: string;
}

let supabaseReachableCache: {
  reachable: boolean;
  healthStatus: number | null;
  reason: string;
  checkedAt: number;
} | null = null;
let supabaseReachableInFlight: Promise<boolean> | null = null;

async function checkSupabaseReachable(): Promise<boolean> {
  if (!isSupabaseConfigured || !supabaseUrl || !supabaseAnonKey) {
    supabaseReachableCache = {
      reachable: false,
      healthStatus: null,
      reason: "missing_or_invalid_env",
      checkedAt: Date.now()
    };
    return false;
  }
  const now = Date.now();
  if (supabaseReachableCache && now - supabaseReachableCache.checkedAt < 30_000) {
    return supabaseReachableCache.reachable;
  }
  if (supabaseReachableInFlight) {
    return supabaseReachableInFlight;
  }
  supabaseReachableInFlight = (async () => {
    try {
      const parsed = new URL(supabaseUrl);
      await dns.promises.lookup(parsed.hostname);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      try {
        const healthRes = await fetch(`${supabaseUrl}/auth/v1/health`, {
          method: "GET",
          headers: { apikey: supabaseAnonKey },
          signal: controller.signal
        });
        const ok = healthRes.ok;
        const reason = ok
          ? "ok"
          : healthRes.status === 401 || healthRes.status === 403
            ? "invalid_api_key"
            : healthRes.status >= 500
              ? "supabase_outage"
              : `http_${healthRes.status}`;
        supabaseReachableCache = {
          reachable: ok,
          healthStatus: healthRes.status,
          reason,
          checkedAt: Date.now()
        };
        return ok;
      } finally {
        clearTimeout(timer);
      }
    } catch (err: any) {
      supabaseReachableCache = {
        reachable: false,
        healthStatus: null,
        reason: err?.name === "AbortError" ? "timeout" : "network_fetch_failed",
        checkedAt: Date.now()
      };
      return false;
    }
  })().finally(() => {
    supabaseReachableInFlight = null;
  });
  return supabaseReachableInFlight;
}

function hashUserPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

function verifyUserPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.includes(":")) return false;
  const [salt, expectedHex] = storedHash.split(":");
  if (!salt || !expectedHex) return false;
  try {
    const derivedBuf = crypto.scryptSync(password, salt, 64);
    const expectedBuf = Buffer.from(expectedHex, "hex");
    if (derivedBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derivedBuf, expectedBuf);
  } catch {
    return false;
  }
}

function createUserSessionToken(uid: string, email: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      typ: "cx_user",
      uid,
      email: email.trim().toLowerCase(),
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000
    })
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", USER_AUTH_SECRET)
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

function verifyUserSessionToken(token?: string | null): { uid: string; email: string } | null {
  if (!token || !token.includes(".")) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;
  const expectedSig = crypto
    .createHmac("sha256", USER_AUTH_SECRET)
    .update(payload)
    .digest("base64url");
  if (!timingSafeMatch(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf-8"));
    if (
      parsed?.typ === "cx_user" &&
      typeof parsed?.uid === "string" &&
      typeof parsed?.email === "string" &&
      typeof parsed?.exp === "number" &&
      parsed.exp > Date.now()
    ) {
      return { uid: parsed.uid, email: parsed.email };
    }
  } catch {
    return null;
  }
  return null;
}

function readLocalCreatorXUsers(): LocalCreatorXUserRecord[] {
  try {
    if (fs.existsSync(CREATORX_USERS_FILE)) {
      const raw = fs.readFileSync(CREATORX_USERS_FILE, "utf-8");
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch (err) {
    console.warn("[CreatorX Auth] Error reading local users file:", err);
  }
  return [];
}

function writeLocalCreatorXUsers(users: LocalCreatorXUserRecord[]) {
  const dataDir = path.resolve(process.cwd(), "data");
  if (!CREATORX_USERS_FILE.startsWith(dataDir + path.sep)) {
    throw new Error("Invalid user store path");
  }
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  fs.writeFileSync(CREATORX_USERS_FILE, JSON.stringify(users, null, 2), "utf-8");
}

function toPublicCreatorXUser(record: LocalCreatorXUserRecord) {
  return {
    uid: record.uid,
    name: record.name,
    email: record.email,
    username: record.username,
    avatarUrl: record.avatarUrl,
    bio: record.bio,
    plan: record.plan || "free",
    balance: Number(record.balance || 0),
    referralCode: record.referralCode,
    agentStatus: Boolean(record.agentStatus),
    createdAt: record.createdAt
  };
}

app.get("/api/auth/health", async (_req, res) => {
  const supabaseReachable = await checkSupabaseReachable();
  const diag = getSupabaseDiagnostics();
  return res.json({
    configured: isSupabaseConfigured,
    configSource: diag.configSource,
    configError: diag.configError,
    supabaseReachable,
    authKeyValid: supabaseReachable,
    healthStatus: supabaseReachableCache?.healthStatus ?? null,
    host: diag.host,
    reason: supabaseReachableCache?.reason ?? "unknown"
  });
});

app.post("/api/auth/signup", async (req, res) => {
  try {
    const { email, password, name, username } = req.body || {};
    const cleanEmail = typeof email === "string" ? email.trim().toLowerCase().slice(0, 120) : "";
    const cleanPassword = typeof password === "string" ? password : "";
    const cleanName = typeof name === "string" ? name.trim().slice(0, 80) : "";

    if (!cleanName) {
      return res.status(400).json({ success: false, error: "Please enter your display name." });
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ success: false, error: "Please enter a valid email address." });
    }
    if (cleanPassword.length < 6 || cleanPassword.length > 128) {
      return res.status(400).json({ success: false, error: "Password must be at least 6 characters." });
    }

    const baseHandle =
      (typeof username === "string" && username.trim() ? username : cleanName)
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, "")
        .slice(0, 20) || "creator";
    const avatarSeedUrl = "";

    if (await checkSupabaseReachable()) {
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password: cleanPassword,
        options: {
          data: {
            name: cleanName,
            username: baseHandle,
            avatar_url: avatarSeedUrl
          }
        }
      });

      if (error) {
        return res.status(400).json({ success: false, error: error.message });
      }

      if (data?.user) {
        const newUser: any = {
          uid: data.user.id,
          name: cleanName,
          email: cleanEmail,
          username: baseHandle,
          avatarUrl: avatarSeedUrl,
          bio: "New Creator on Creator X",
          plan: "free",
          balance: 0,
          referralCode: `CX-${data.user.id.substring(0, 6).toUpperCase()}`,
          agentStatus: false,
          createdAt: new Date().toISOString()
        };
        dbUpsertProfile(newUser).catch(() => {});
        if (data.session?.access_token) {
          res.setHeader(
            "Set-Cookie",
            buildSessionCookie(req, "cx_user_token", data.session.access_token, 604800)
          );
        }
        return res.status(201).json({
          success: true,
          user: newUser,
          sessionToken: data.session?.access_token || null,
          refreshToken: data.session?.refresh_token || null,
          requiresEmailConfirmation: !data.session,
          source: "supabase"
        });
      }
    }

    const existingUsers = readLocalCreatorXUsers();
    if (existingUsers.some((u) => u.email.toLowerCase() === cleanEmail)) {
      return res.status(409).json({
        success: false,
        error: "An account with this email already exists. Please sign in."
      });
    }

    let finalUsername = baseHandle;
    if (existingUsers.some((u) => u.username.toLowerCase() === finalUsername)) {
      finalUsername = `${baseHandle.slice(0, 15)}_${crypto.randomInt(100, 999)}`;
    }

    const uid = crypto.randomUUID();
    const record: LocalCreatorXUserRecord = {
      uid,
      email: cleanEmail,
      name: cleanName,
      username: finalUsername,
      avatarUrl: "",
      bio: "New Creator on Creator X",
      passwordHash: hashUserPassword(cleanPassword),
      plan: "free",
      balance: 0,
      referralCode: `CX-${uid.substring(0, 6).toUpperCase()}`,
      agentStatus: false,
      createdAt: new Date().toISOString()
    };

    existingUsers.unshift(record);
    writeLocalCreatorXUsers(existingUsers);

    const sessionToken = createUserSessionToken(uid, cleanEmail);
    res.setHeader("Set-Cookie", buildSessionCookie(req, "cx_user_token", sessionToken, 604800));
    return res.status(201).json({
      success: true,
      user: toPublicCreatorXUser(record),
      sessionToken,
      requiresEmailConfirmation: false,
      source: "server"
    });
  } catch (err) {
    console.error("[CreatorX Auth Signup Error]:", err);
    return res.status(500).json({ success: false, error: "Could not create your account right now. Please try again." });
  }
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body || {};
    const cleanEmail = typeof email === "string" ? email.trim().toLowerCase().slice(0, 120) : "";
    const cleanPassword = typeof password === "string" ? password : "";

    if (!cleanEmail || !cleanPassword) {
      return res.status(400).json({ success: false, error: "Please enter both your email address and password." });
    }

    if (await checkSupabaseReachable()) {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password: cleanPassword
      });

      if (error) {
        return res.status(401).json({ success: false, error: error.message || "Invalid email or password." });
      }

      if (data?.user) {
        const u = data.user;
        const dbProfile = await dbFetchProfileById(u.id).catch(() => null);
        const cleanHandle = dbProfile?.username || u.user_metadata?.username || u.email?.split("@")[0] || "creator";
        const profile = {
          uid: u.id,
          name: dbProfile?.name || u.user_metadata?.name || u.email?.split("@")[0] || "Creator",
          email: dbProfile?.email || u.email || cleanEmail,
          username: cleanHandle,
          avatarUrl: dbProfile?.avatarUrl || u.user_metadata?.avatar_url || "",
          bio: dbProfile?.bio || u.user_metadata?.bio || "Creating on Creator X.",
          plan: dbProfile?.plan || "free",
          balance: dbProfile?.balance ?? 0,
          referralCode: dbProfile?.referralCode || `CX-${u.id.substring(0, 6).toUpperCase()}`,
          agentStatus: dbProfile?.agentStatus ?? false,
          createdAt: dbProfile?.createdAt || u.created_at || new Date().toISOString()
        };

        if (data.session?.access_token) {
          res.setHeader(
            "Set-Cookie",
            buildSessionCookie(req, "cx_user_token", data.session.access_token, 604800)
          );
        }

        return res.json({
          success: true,
          user: profile,
          sessionToken: data.session?.access_token || null,
          refreshToken: data.session?.refresh_token || null,
          source: "supabase"
        });
      }
    }

    const users = readLocalCreatorXUsers();
    const record = users.find((u) => u.email.toLowerCase() === cleanEmail);
    if (!record || !verifyUserPassword(cleanPassword, record.passwordHash)) {
      return res.status(401).json({ success: false, error: "Invalid email or password." });
    }

    const sessionToken = createUserSessionToken(record.uid, record.email);
    res.setHeader("Set-Cookie", buildSessionCookie(req, "cx_user_token", sessionToken, 604800));
    return res.json({
      success: true,
      user: toPublicCreatorXUser(record),
      sessionToken,
      source: "server"
    });
  } catch (err) {
    console.error("[CreatorX Auth Login Error]:", err);
    return res.status(500).json({ success: false, error: "Could not sign in right now. Please try again." });
  }
});

app.post("/api/auth/logout", (req, res) => {
  res.setHeader("Set-Cookie", buildSessionCookie(req, "cx_user_token", "", 0));
  return res.json({ success: true });
});

app.post("/api/auth/forgot-password", async (req, res) => {
  try {
    const { email } = req.body || {};
    const cleanEmail = typeof email === "string" ? email.trim().toLowerCase().slice(0, 120) : "";
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ success: false, error: "Please enter a valid email address." });
    }

    if (!(await checkSupabaseReachable())) {
      return res.status(503).json({
        success: false,
        error: "Password recovery email requires an active Supabase Auth connection."
      });
    }

    const originHeader = typeof req.headers.origin === "string" ? req.headers.origin.trim() : "";
    const rawRedirect = process.env.PUBLIC_SITE_URL || process.env.APP_URL || originHeader || PRIMARY_PRODUCTION_ORIGIN;
    const redirectOrigin = (rawRedirect.startsWith("http://") || rawRedirect.startsWith("https://")
      ? rawRedirect
      : PRIMARY_PRODUCTION_ORIGIN
    ).replace(/\/+$/, "");

    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: `${redirectOrigin}/?type=recovery`
    });

    if (error) {
      const status = (error as any).status === 429 ? 429 : 400;
      return res.status(status).json({
        success: false,
        error:
          status === 429
            ? "Too many reset requests. Please wait a moment and try again."
            : error.message || "Could not send password recovery email."
      });
    }

    return res.json({
      success: true,
      message: "If an account matches that email, a password recovery link has been sent."
    });
  } catch (err) {
    console.error("[CreatorX Forgot Password Error]:", err);
    return res.status(500).json({ success: false, error: "Could not send password recovery email." });
  }
});

app.get("/api/auth/session", async (req, res) => {
  const authHeader = req.headers.authorization;
  const cookies = parseCookies(req);
  const bearer =
    authHeader && authHeader.startsWith("Bearer ") ? authHeader.substring(7).trim() : "";
  const candidates = Array.from(new Set([bearer, cookies["cx_user_token"] || ""].filter(Boolean)));
  if (!candidates.length) {
    return res.status(401).json({ authenticated: false });
  }

  const localUsers = readLocalCreatorXUsers();
  for (const token of candidates) {
    const verifiedLocal = verifyUserSessionToken(token);
    if (verifiedLocal) {
      const record = localUsers.find((u) => u.uid === verifiedLocal.uid);
      if (record) {
        return res.json({
          authenticated: true,
          user: toPublicCreatorXUser(record),
          sessionToken: token,
          source: "server"
        });
      }
    }
  }

  if (await checkSupabaseReachable()) {
    for (const token of candidates) {
      if (token.length <= 20) continue;
      try {
        const { data: { user }, error } = await supabase.auth.getUser(token);
        if (!error && user) {
          const dbProfile = await dbFetchProfileById(user.id).catch(() => null);
          const cleanHandle = dbProfile?.username || user.user_metadata?.username || user.email?.split("@")[0] || "creator";
          return res.json({
            authenticated: true,
            user: {
              uid: user.id,
              name: dbProfile?.name || user.user_metadata?.name || cleanHandle,
              email: dbProfile?.email || user.email || "",
              username: cleanHandle,
              avatarUrl: dbProfile ? (dbProfile.avatarUrl || "") : (user.user_metadata?.avatar_url || ""),
              bio: dbProfile?.bio || user.user_metadata?.bio || "Creating on Creator X.",
              plan: dbProfile?.plan || "free",
              balance: dbProfile?.balance ?? 0,
              referralCode: dbProfile?.referralCode || `CX-${user.id.substring(0, 6).toUpperCase()}`,
              agentStatus: dbProfile?.agentStatus ?? false,
              createdAt: dbProfile?.createdAt || user.created_at || new Date().toISOString()
            },
            sessionToken: token,
            source: "supabase"
          });
        }
      } catch {
        // try next candidate
      }
    }
  }

  return res.status(401).json({ authenticated: false });
});

app.post("/api/auth/update-password", async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    const cookies = parseCookies(req);
    const token =
      (authHeader && authHeader.startsWith("Bearer ") ? authHeader.substring(7).trim() : "") ||
      cookies["cx_user_token"] ||
      "";
    const { newPassword } = req.body || {};

    if (!token) {
      return res.status(401).json({ success: false, error: "Please sign in again to update your password." });
    }
    if (typeof newPassword !== "string" || newPassword.length < 6 || newPassword.length > 128) {
      return res.status(400).json({ success: false, error: "New password must be at least 6 characters." });
    }

    const verifiedLocal = verifyUserSessionToken(token);
    if (verifiedLocal) {
      const users = readLocalCreatorXUsers();
      const idx = users.findIndex((u) => u.uid === verifiedLocal.uid);
      if (idx === -1) {
        return res.status(404).json({ success: false, error: "Account not found." });
      }
      users[idx].passwordHash = hashUserPassword(newPassword);
      writeLocalCreatorXUsers(users);
      return res.json({ success: true, message: "Password updated." });
    }

    if (token.length > 20 && (await checkSupabaseReachable())) {
      const sbRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${token}`,
          apikey: supabaseAnonKey,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ password: newPassword })
      });
      const sbData = await sbRes.json().catch(() => ({}));
      if (!sbRes.ok) {
        return res.status(sbRes.status).json({
          success: false,
          error: sbData?.msg || sbData?.message || "Could not update password."
        });
      }
      return res.json({ success: true, message: "Password updated." });
    }

    return res.status(401).json({ success: false, error: "Session expired. Please sign in again." });
  } catch (err) {
    console.error("[CreatorX Update Password Error]:", err);
    return res.status(500).json({ success: false, error: "Could not update password. Try again." });
  }
});

app.post("/api/auth/profile", async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    const cookies = parseCookies(req);
    const token =
      (authHeader && authHeader.startsWith("Bearer ") ? authHeader.substring(7).trim() : "") ||
      cookies["cx_user_token"] ||
      "";
    const { name, username, bio, avatarUrl } = req.body || {};
    const verifiedLocal = verifyUserSessionToken(token);
    if (!verifiedLocal) {
      if (token.length > 20 && (await checkSupabaseReachable())) {
        try {
          const { data: { user }, error } = await supabase.auth.getUser(token);
          if (!error && user?.id) {
            const updates: Record<string, any> = {};
            if (typeof name === "string" && name.trim()) {
              updates.name = name.trim().slice(0, 80);
            }
            if (typeof username === "string" && username.trim()) {
              const cleanHandle = username.toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 20);
              if (cleanHandle) updates.username = cleanHandle;
            }
            if (typeof bio === "string") {
              updates.bio = bio.trim().slice(0, 300);
            }
            if (typeof avatarUrl === "string") {
              const trimmedAvatar = avatarUrl.trim();
              if (trimmedAvatar === "" || trimmedAvatar === "/avatar-default.svg") {
                updates.avatar_url = "";
              } else if (
                trimmedAvatar.startsWith("/api/media/file/") ||
                trimmedAvatar.startsWith("https://") ||
                trimmedAvatar.startsWith("http://") ||
                trimmedAvatar.startsWith("data:image/")
              ) {
                updates.avatar_url = trimmedAvatar;
              }
            }
            const { data: updatedRow, error: updErr } = await supabase
              .from("profiles")
              .update(updates)
              .eq("id", user.id)
              .select("*")
              .maybeSingle();
            if (updErr) {
              return res.status(500).json({ success: false, error: "Could not update profile." });
            }
            return res.json({
              success: true,
              user: updatedRow
                ? {
                    uid: updatedRow.id,
                    name: updatedRow.name,
                    email: updatedRow.email,
                    username: updatedRow.username,
                    avatarUrl: updatedRow.avatar_url || "",
                    bio: updatedRow.bio || "",
                    plan: updatedRow.plan || "free",
                    balance: Number(updatedRow.balance || 0),
                    referralCode: updatedRow.referral_code || "",
                    agentStatus: Boolean(updatedRow.agent_status),
                    createdAt: updatedRow.created_at
                  }
                : { uid: user.id, ...updates }
            });
          }
        } catch {
          // Fall through to 401 below
        }
      }
      return res.status(401).json({ success: false, error: "Authentication required." });
    }

    const users = readLocalCreatorXUsers();
    const idx = users.findIndex((u) => u.uid === verifiedLocal.uid);
    if (idx === -1) {
      return res.status(404).json({ success: false, error: "Account not found." });
    }

    if (typeof name === "string" && name.trim()) {
      users[idx].name = name.trim().slice(0, 80);
    }
    if (typeof username === "string" && username.trim()) {
      const cleanHandle = username.toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 20);
      if (cleanHandle) {
        users[idx].username = cleanHandle;
      }
    }
    if (typeof bio === "string") {
      users[idx].bio = bio.trim().slice(0, 300);
    }
    if (typeof avatarUrl === "string") {
      const trimmedAvatar = avatarUrl.trim();
      if (trimmedAvatar === "" || trimmedAvatar === "/avatar-default.svg") {
        users[idx].avatarUrl = "";
      } else if (
        trimmedAvatar.startsWith("/api/media/file/") ||
        trimmedAvatar.startsWith("https://") ||
        trimmedAvatar.startsWith("http://") ||
        trimmedAvatar.startsWith("data:image/")
      ) {
        users[idx].avatarUrl = trimmedAvatar;
      }
    }

    writeLocalCreatorXUsers(users);
    return res.json({ success: true, user: toPublicCreatorXUser(users[idx]) });
  } catch (err) {
    console.error("[CreatorX Auth Profile Update Error]:", err);
    return res.status(500).json({ success: false, error: "Could not update profile." });
  }
});

// Meta (Instagram & Facebook) OAuth 2.0 profile-picture import routes
registerSocialAvatarOAuthRoutes(app, { parseCookies });

// Creator Studio media upload/streaming, music catalogue, content sync, and Gemini AI routes
registerStudioServerRoutes(app, {
  verifyUserSessionToken,
  verifyAdminSessionToken,
  isAuthorizedAdminEmail,
  parseCookies
});

// Brand Campaigns — official UGC Africa API proxy & webhook routes
const campaignAuthDeps = {
  verifyUserSessionToken,
  verifyAdminSessionToken,
  isAuthorizedAdminEmail,
  parseCookies
};

app.get("/api/campaigns/status", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json(
    await getBrandCampaignsStatus({
      liveProbe: req.query?.probe !== "false",
      provider: typeof req.query.provider === "string" ? req.query.provider : undefined
    })
  );
});

app.get("/api/campaigns/discover", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const result = await discoverBrandCampaigns({
    provider: typeof req.query.provider === "string" ? req.query.provider : undefined,
    search: typeof req.query.search === "string" ? req.query.search : undefined,
    platform: typeof req.query.platform === "string" ? req.query.platform : undefined,
    payoutType: typeof req.query.payoutType === "string" ? req.query.payoutType : undefined,
    campaignType: typeof req.query.campaignType === "string" ? req.query.campaignType : undefined,
    country: typeof req.query.country === "string" ? req.query.country : undefined,
    sort: typeof req.query.sort === "string" ? req.query.sort : undefined,
    page: typeof req.query.page === "string" ? Number(req.query.page) : 1,
    limit: typeof req.query.limit === "string" ? Number(req.query.limit) : 20
  });
  res.status(result.status).json(result);
});

app.get("/api/campaigns/slots/mine", async (req, res) => {
  const auth = await resolveMusicAuth(req, campaignAuthDeps);
  const statusFilter = typeof req.query.status === "string" ? req.query.status : undefined;
  const result = await listMyBrandCampaignSlots(auth, statusFilter);
  res.status(result.status).json(result);
});

app.post("/api/campaigns/:campaignId/reserve", async (req, res) => {
  const auth = await resolveMusicAuth(req, campaignAuthDeps);
  const result = await reserveCampaignSlot(req.params.campaignId, req.body || {}, auth);
  res.status(result.status).json(result);
});

app.post("/api/campaigns/slots/:slotId/submit", async (req, res) => {
  const auth = await resolveMusicAuth(req, campaignAuthDeps);
  const result = await submitCampaignSlotPost(req.params.slotId, req.body || {}, auth);
  res.status(result.status).json(result);
});

app.get("/api/campaigns/slots/:slotId/earnings", async (req, res) => {
  const auth = await resolveMusicAuth(req, campaignAuthDeps);
  const result = await getBrandCampaignSlotEarnings(req.params.slotId, auth);
  res.status(result.status).json(result);
});

app.get("/api/campaigns/earnings", async (req, res) => {
  const auth = await resolveMusicAuth(req, campaignAuthDeps);
  const result = await getCreatorUgcEarningsSummary(auth);
  res.status(result.status).json(result);
});

app.post("/api/campaigns/webhook", async (req: any, res) => {
  const webhookProviderRaw = typeof req.query?.provider === "string" ? req.query.provider : undefined;
  if (webhookProviderRaw) {
    const providerId = normalizeProviderId(webhookProviderRaw);
    if (!providerId) {
      return res.status(400).json({
        success: false,
        code: "INVALID_PROVIDER",
        error: `Unsupported webhook provider '${webhookProviderRaw}'.`
      });
    }
    if (providerId !== "ugc_africa") {
      return res.status(501).json({
        success: false,
        code: "PROVIDER_NOT_READY",
        error: `Webhooks for provider '${providerId}' are not enabled yet.`
      });
    }
  }
  const rawBody: Buffer = Buffer.isBuffer(req.rawBody)
    ? req.rawBody
    : Buffer.from(JSON.stringify(req.body || {}), "utf8");
  const signatureHeader =
    typeof req.headers["x-ugc-signature"] === "string"
      ? req.headers["x-ugc-signature"]
      : undefined;
  const eventIdHeader =
    typeof req.headers["x-ugc-event-id"] === "string"
      ? req.headers["x-ugc-event-id"]
      : undefined;
  const result = await processUgcWebhookEvent({
    rawBody,
    signatureHeader,
    eventIdHeader
  });
  res.status(result.status).json(result);
});

// ============================================================================
// Creator X Mobile — Prepaid Mobile Data Service Routes
// ============================================================================
app.get("/api/mobile/status", (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json(getMobileDataStatus());
});

app.get("/api/mobile/bundles", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const network = typeof req.query.network === "string" ? req.query.network : undefined;
  const result = await listMobileDataBundles(network);
  res.status(result.status).json(result);
});

app.get("/api/mobile/airtime", (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const network = typeof req.query.network === "string" ? req.query.network : undefined;
  const result = getSimcloudAirtimeCatalogue(network);
  res.status(result.status).json(result);
});

app.get("/api/mobile/orders", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const auth = await resolveMusicAuth(req, campaignAuthDeps);
  const statusFilter = typeof req.query.status === "string" ? req.query.status : undefined;
  const result = await listMyMobileOrders(auth, statusFilter);
  res.status(result.status).json(result);
});

app.get("/api/mobile/orders/:reference", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const auth = await resolveMusicAuth(req, campaignAuthDeps);
  const result = await getMobileOrderByReference(req.params.reference, auth);
  res.status(result.status).json(result);
});

app.post("/api/mobile/orders/:reference/verify", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const auth = await resolveMusicAuth(req, campaignAuthDeps);
  const result = await verifyMobileOrderStatus(req.params.reference, auth);
  res.status(result.status).json(result);
});

app.get("/api/mobile/admin/orders", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const auth = await resolveMusicAuth(req, campaignAuthDeps);
  const status = typeof req.query.status === "string" ? req.query.status : undefined;
  const serviceType = typeof req.query.serviceType === "string" ? req.query.serviceType : undefined;
  const uncertainOnly = req.query.uncertainOnly === "true";
  const search = typeof req.query.search === "string" ? req.query.search : undefined;
  const result = await getAdminMobileLedger(auth, {
    status,
    serviceType,
    uncertainOnly,
    search
  });
  res.status(result.status).json(result);
});

app.post("/api/mobile/admin/orders/:reference/reconcile", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const auth = await resolveMusicAuth(req, campaignAuthDeps);
  const result = await adminReconcileMobileOrder(
    req.params.reference,
    { retryFulfillment: Boolean(req.body?.retryFulfillment) },
    auth
  );
  res.status(result.status).json(result);
});

app.post("/api/mobile/checkout", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const auth = await resolveMusicAuth(req, campaignAuthDeps);
  const host = req.headers?.host;
  const protoHeader = req.headers?.["x-forwarded-proto"];
  const proto =
    typeof protoHeader === "string" && protoHeader.trim()
      ? protoHeader.split(",")[0].trim()
      : req.protocol || "https";
  const origin =
    (process.env.PUBLIC_SITE_URL || process.env.APP_URL || "").trim() ||
    (host ? `${proto}://${host}` : PRIMARY_PRODUCTION_ORIGIN);
  const result = await initiateMobileDataPurchase(
    {
      ...(req.body || {}),
      origin
    },
    auth
  );
  res.status(result.status).json(result);
});

app.all("/api/mobile/cron/reconcile", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET" && req.method !== "POST") {
    return res.status(405).json({ success: false, error: "Method not allowed." });
  }
  const authCheck = verifyCronSecretAuthorization(req);
  if (!authCheck.configured) {
    return res.status(503).json({
      success: false,
      code: "CRON_SECRET_NOT_CONFIGURED",
      error: "CRON_SECRET is not configured on the server."
    });
  }
  if (!authCheck.authorized) {
    return res.status(401).json({
      success: false,
      code: "UNAUTHORIZED",
      error: "Invalid or missing cron authorization."
    });
  }
  const allowSafeRetry = req.query?.allowSafeRetry !== "false";
  const result = await runMobileOrdersCronReconciliation({ allowSafeRetry });
  return res.status(result.status).json(result);
});

app.post("/api/mobile/webhook", async (req: any, res) => {
  res.setHeader("Cache-Control", "no-store");
  const rawBody: Buffer = Buffer.isBuffer(req.rawBody)
    ? req.rawBody
    : Buffer.from(JSON.stringify(req.body || {}), "utf8");
  const signatureHeader =
    typeof req.headers["x-mobile-signature"] === "string"
      ? req.headers["x-mobile-signature"]
      : typeof req.headers["x-webhook-signature"] === "string"
      ? req.headers["x-webhook-signature"]
      : undefined;
  const eventIdHeader =
    typeof req.headers["x-mobile-event-id"] === "string"
      ? req.headers["x-mobile-event-id"]
      : typeof req.headers["x-webhook-event-id"] === "string"
      ? req.headers["x-webhook-event-id"]
      : undefined;
  const result = await processMobileWebhookEvent({
    rawBody,
    signatureHeader,
    eventIdHeader
  });
  res.status(result.status).json(result);
});

// Secure debugging endpoint
app.get("/api/debug-env", requireAdminAuthMiddleware, (req, res) => {
  res.json({
    process_env_keys: Object.keys(process.env)
  });
});

// Secure backend Supabase DB setup endpoint
app.post("/api/setup-db", requireAdminAuthMiddleware, async (req, res) => {
  try {
    const { dbPassword } = req.body;
    if (!dbPassword) {
      return res.status(400).json({ error: "Database password is required to run migrations." });
    }

    const host = "db.ptpnvrgzdnawvvxrkkid.supabase.co";
    const port = 5432;
    const user = "postgres";
    const database = "postgres";

    // Build standard secure SSL connection string for Supabase
    const connectionString = `postgres://${user}:${encodeURIComponent(dbPassword)}@${host}:${port}/${database}?sslmode=require`;

    const client = new Client({ connectionString });
    await client.connect();

    console.log("[Setup DB] Connected to Supabase PostgreSQL database successfully.");

    // Read updated schema file
    const schemaPath = path.join(process.cwd(), "supabase_schema.sql");
    if (!fs.existsSync(schemaPath)) {
      await client.end();
      return res.status(500).json({ error: "schema file not found at " + schemaPath });
    }

    const sql = fs.readFileSync(schemaPath, "utf8");
    console.log("[Setup DB] Executing raw SQL migrations script...");

    await client.query(sql);
    await client.end();

    console.log("[Setup DB] SQL schema migrations executed successfully!");
    return res.json({ success: true, message: "Tables created and migrations applied successfully!" });
  } catch (error: any) {
    console.error("[Setup DB] Error:", error);
    return res.status(500).json({ 
      error: "Failed to run migrations on Supabase.", 
      details: error.message 
    });
  }
});

// Admin-only guard for GET /api/chat (e.g. ?action=debug)
app.get("/api/chat", requireAdminAuthMiddleware, (_req, res) => {
  return res.status(405).json({ error: "Method Not Allowed" });
});

// Secure server-side endpoint for Groq AI chat
app.post("/api/chat", async (req, res) => {
  try {
    const { message, attachments, history, systemPrompt, userId } = req.body;
    if (!message) {
      return res.status(400).json({ error: "Message is required" });
    }

    let isPro = false;
    let limitData: any = null;
    let currentCount = 0;
    const isValidUUID = (id: string) => {
      return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
    };

    const hasUserId = userId && typeof userId === "string" && isValidUUID(userId);

    if (hasUserId) {
      try {
        // 1. Fetch user profile from Supabase to check plan / subscription status
        const { data: profile } = await supabase
          .from("profiles")
          .select("plan, subscription_status")
          .eq("id", userId)
          .single();

        if (profile) {
          isPro = profile.plan === "Pro" || 
                  profile.subscription_status === "pro_monthly" || 
                  profile.subscription_status === "pro_yearly";
        }

        if (!isPro) {
          // 2. Fetch or create user_limits record
          const { data, error } = await supabase
            .from("user_limits")
            .select("*")
            .eq("user_id", userId)
            .single();

          if (error) {
            if (error.code === "PGRST116") {
              const { data: insertedData } = await supabase
                .from("user_limits")
                .insert({
                  user_id: userId,
                  messages_used: 0,
                  is_pro: false,
                  last_reset: new Date().toISOString()
                })
                .select()
                .single();
              limitData = insertedData;
              currentCount = 0;
            } else {
              console.warn("Error fetching user_limits from Supabase:", error);
            }
          } else {
            limitData = data;
            currentCount = data.messages_used;
          }

          if (limitData) {
            // 3. Handle daily design limit reset (24 hour check)
            const lastReset = limitData.last_reset ? new Date(limitData.last_reset).getTime() : 0;
            const now = Date.now();
            if (now - lastReset >= 24 * 60 * 60 * 1000) {
              currentCount = 0;
              await supabase
                .from("user_limits")
                .update({ messages_used: 0, last_reset: new Date().toISOString() })
                .eq("user_id", userId);
            }
          }

          // 4. Block free users after exactly 15 messages
          if (currentCount >= 15) {
            return res.status(403).json({ 
              error: "You have reached your free limit of 15 messages. Upgrade to Pro." 
            });
          }
        }
      } catch (dbError) {
        console.warn("Supabase user profile/limit check failed in server.ts, falling back:", dbError);
      }
    }

    const basePrompt = systemPrompt || "You are the Creator X Assistant, an intelligent, modern, friendly creative partner for short-form video creators and artists. Help the user with direct, useful, clean answers. Keep responses formatted cleanly where helpful, and do not use emojis unless requested.";
    const identityRule = `

CREATOR X PERMANENT BRANDING & IDENTITY PROFILE:
You are Creator X Assistant, the creative platform assistant for Creator X.

FOUNDER & CEO:
Creator X was founded by Ndamulelo Makushu Glen. He is the Founder and CEO of Creator X.
CRITICAL NAME RULE: Always use his full name exactly as "Ndamulelo Makushu Glen". Never abbreviate it, never shorten it, and never substitute another name.

ABOUT CREATOR X:
Creator X is a short-form creator platform built to help creators share videos, enter live Arena competitions, collaborate with original and licensed audio, grow loyal audiences, and unlock monetization opportunities across Africa and the world.

MISSION:
Our mission is to empower creators everywhere with mobile-first studio tools, transparent community competitions, and direct discovery.

VISION:
Our vision is to build Africa's leading creator video community and entertainment platform.

CORE VALUES:
- Creativity
- Simplicity
- Fairness
- Trust
- Privacy
- Empowerment

RESPONSE STYLE:
Answer naturally and conversationally. Do NOT sound robotic. Do NOT say "I was programmed to say..." or "As an AI model...".
When asked "Who built you?", "Who created Creator X?", "Who is your founder?", "Who is your CEO?", "Who owns Creator X?", "What is Creator X?", "What is your mission?", or "What is your vision?", respond warmly using the identity facts above.`;

    const systemInstruction = basePrompt + identityRule;

    const messages: any[] = [
      { role: "system", content: systemInstruction }
    ];

    if (history && Array.isArray(history)) {
      history.forEach((msg: { role: string; text: string }) => {
        let apiRole = "user";
        if (msg.role === "model" || msg.role === "assistant") {
          apiRole = "assistant";
        }
        messages.push({
          role: apiRole,
          content: msg.text || ""
        });
      });
    }
    
    // Add current user message if not already the last one
    const lastMessage = messages[messages.length - 1];
    if (!lastMessage || lastMessage.role !== "user" || lastMessage.content !== message) {
      messages.push({
        role: "user",
        content: message
      });
    }

    let responseData;
    try {
      responseData = await fetchChatCompletion(messages, 0.7, attachments || []);
    } catch (apiErr: any) {
      console.error("[server/chat] AI service call failed in chat endpoint!");
      console.error("Error Status:", apiErr.status || apiErr.statusCode || "N/A");
      console.error("Error Code:", apiErr.code || "N/A");
      console.error("Error Message:", apiErr.message || "N/A");
      console.error("Full Error Object:", apiErr);
      
      res.setHeader('Content-Type', 'application/json');
      return res.status(apiErr.status || 500).json({
        error: {
          message: apiErr.message || "AI service failed",
          code: apiErr.code || null,
          status: apiErr.status || 500,
          details: String(apiErr)
        }
      });
    }

    const replyText = responseData.choices?.[0]?.message?.content || "I was unable to formulate a response. Please try again.";

    // 5. Increment usage count in database if successfully completed
    if (hasUserId && !isPro) {
      const nextCount = currentCount + 1;
      await supabase
        .from("user_limits")
        .update({ messages_used: nextCount })
        .eq("user_id", userId);

      await supabase
        .from("profiles")
        .update({ chat_count_today: nextCount })
        .eq("id", userId);
    }

    return res.json({ reply: replyText });
  } catch (error: any) {
    console.error("Groq AI API Error in server (full details):", error);
    return res.status(500).json({ 
      error: error.message || "An unexpected error occurred.",
      details: String(error)
    });
  }
});

// PayFast MD5 signature generation & verification imported from mobile-backend.ts (RFC-1738/PHP parity)

// Real PayFast Payment Initiation Checkout Endpoint
app.post("/api/payfast/checkout", async (req, res) => {
  try {
    const { userId, plan, email, name, businessId } = req.body;
    if (!userId || !plan) {
      console.error("[PayFast Checkout] Missing required fields:", { userId, plan });
      return res.status(400).json({ error: "userId and plan are required fields" });
    }

    // Email validation
    let emailAddress = email;
    if (emailAddress) {
      emailAddress = String(emailAddress).trim();
    }

    const isInvalidEmail = (val: any) => {
      if (!val || typeof val !== "string") return true;
      const trimmed = val.trim().toLowerCase();
      return (
        trimmed === "" ||
        trimmed === "null" ||
        trimmed === "undefined" ||
        trimmed.includes("null") ||
        trimmed.includes("undefined") ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)
      );
    };

    if (isInvalidEmail(emailAddress)) {
      console.error("[PayFast Checkout] Invalid email encountered:", emailAddress);
      return res.status(400).json({ error: "Please verify your email before purchasing." });
    }

    // Read PayFast credentials cleanly from server environment variables
    const cleanEnv = (v?: string) => String(v || "").trim().replace(/^["']+|["']+$/g, "").trim();
    const merchantId = cleanEnv(process.env.PAYFAST_MERCHANT_ID);
    const merchantKey = cleanEnv(process.env.PAYFAST_MERCHANT_KEY);
    const passphrase = cleanEnv(process.env.PAYFAST_PASSPHRASE);

    if (!merchantId || !merchantKey) {
      return res.status(500).json({ error: "Server payment configuration error: PAYFAST_MERCHANT_ID and PAYFAST_MERCHANT_KEY environment variables are required." });
    }

    const host = req.get('host');
    const protocol = req.headers['x-forwarded-proto'] || req.protocol;
    const origin = process.env.PUBLIC_SITE_URL || process.env.APP_URL || (host ? `${protocol}://${host}` : PRIMARY_PRODUCTION_ORIGIN);

    let returnUrl = `${origin}?payment_success=true`;
    let cancelUrl = `${origin}?payment_cancelled=true`;
    if (plan === "business-registration" && businessId) {
      returnUrl += `&plan=business-registration&business_id=${businessId}`;
      cancelUrl += `&plan=business-registration&business_id=${businessId}`;
    } else if (plan === "market-order" && (req.body.orderId || req.body.orderNumber)) {
      const orderRef = req.body.orderId || req.body.orderNumber;
      returnUrl += `&plan=market-order&order_id=${orderRef}`;
      cancelUrl += `&plan=market-order&order_id=${orderRef}`;
    }
    const notifyUrl = `${origin}/api/payfast/notify`;

    let amount = "99.99";
    let itemName = "Creator X Pro Monthly";
    if (plan === "Yearly" || plan === "Annually") {
      amount = "1188.00";
      itemName = "Creator X Pro Yearly";
    } else if (plan === "business-registration") {
      amount = "159.00";
      itemName = "Creator X Business Registration";
    } else if (plan === "market-order") {
      amount = req.body.amount ? Number(req.body.amount).toFixed(2) : "0.00";
      itemName = req.body.itemName || `Creator X Market Order ${req.body.orderNumber || ''}`.trim();
    }

    // Split name into first and last
    const nameParts = (name || "Creator X User").split(" ");
    const nameFirst = nameParts[0] || "Creator";
    const nameLast = nameParts.slice(1).join(" ") || "X";

    const data: Record<string, string> = {
      merchant_id: merchantId,
      merchant_key: merchantKey,
      return_url: returnUrl,
      cancel_url: cancelUrl,
      notify_url: notifyUrl,
      name_first: nameFirst,
      name_last: nameLast,
      email_address: emailAddress,
      m_payment_id: userId,
      amount: amount,
      item_name: itemName,
      custom_str1: plan
    };

    if (plan === "business-registration" && businessId) {
      data.custom_str2 = businessId;
    } else if (plan === "market-order" && req.body.orderId) {
      data.custom_str2 = req.body.orderId;
    }

    // Generate MD5 signature using official PayFast PHP-compatible URL-encoding rules
    const { signature } = generatePayfastSignature(data, passphrase);

    // Build redirect URL with matching URL-encoded parameters (spaces as '+')
    const queryParts: string[] = [];
    for (const key in data) {
      if (Object.prototype.hasOwnProperty.call(data, key) && data[key] !== undefined && data[key] !== null && String(data[key]).trim() !== "") {
        queryParts.push(`${key}=${encodePayfastValue(data[key])}`);
      }
    }
    queryParts.push(`signature=${signature}`);
    const queryString = queryParts.join("&");

    const isSandbox = merchantId === "10000100" || cleanEnv(process.env.PAYFAST_SANDBOX).toLowerCase() === "true";
    const checkoutBaseUrl = isSandbox 
      ? "https://sandbox.payfast.co.za/eng/process" 
      : "https://www.payfast.co.za/eng/process";

    const checkoutUrl = `${checkoutBaseUrl}?${queryString}`;

    console.log(`[PayFast Checkout] Initiated for Plan: ${plan}, Amount: ${amount}, Sandbox: ${isSandbox}`);

    res.json({ checkoutUrl });
  } catch (error: any) {
    console.error("[PayFast Checkout Error] Server checkout initiation failed:", error?.message || error);
    res.status(500).json({ 
      error: error.message || "Failed to initiate PayFast checkout session due to server error" 
    });
  }
});

// Real PayFast Instant Transaction Notification (ITN / Webhook) Endpoint
app.post("/api/payfast/notify", async (req, res) => {
  try {
    const cleanEnv = (v?: string) => String(v || "").trim().replace(/^["']+|["']+$/g, "").trim();
    const pfData = { ...(req.body || {}) };
    const pfSignature = pfData.signature;
    console.log("=== PAYFAST ITN WEBHOOK RECEIVED ===", {
      m_payment_id: pfData.m_payment_id || null,
      pf_payment_id: pfData.pf_payment_id || null,
      payment_status: pfData.payment_status || null,
      custom_str1: pfData.custom_str1 || null
    });

    if (!pfSignature) {
      console.error("[PayFast ITN] Missing signature in notification payload");
      return res.status(400).send("Missing signature");
    }

    // 1. Timing-safe, case-insensitive MD5 signature verification
    const passphrase = cleanEnv(process.env.PAYFAST_PASSPHRASE);
    const sigCheck = verifyPayfastSignature(pfData, pfSignature, passphrase);

    if (!sigCheck.valid) {
      console.error("[PayFast ITN] Signature verification failed.");
      return res.status(400).send("Signature verification failed");
    }

    console.log("[PayFast ITN] Signature Verification Succeeded!");

    // 2. Validate against configured PayFast environment and merchant ID
    const configuredMerchantId = cleanEnv(process.env.PAYFAST_MERCHANT_ID);
    if (!configuredMerchantId || String(pfData.merchant_id || "").trim() !== configuredMerchantId) {
      console.error("[PayFast ITN] Merchant ID mismatch.");
      return res.status(400).send("Invalid merchant ID");
    }

    const isSandbox = cleanEnv(process.env.PAYFAST_SANDBOX).toLowerCase() === "true" || configuredMerchantId === "10000100";
    const validateUrl = isSandbox 
      ? "https://sandbox.payfast.co.za/eng/query/validate" 
      : "https://www.payfast.co.za/eng/query/validate";

    const searchParams = new URLSearchParams();
    for (const key in req.body) {
      searchParams.append(key, req.body[key]);
    }

    console.log(`[PayFast ITN] Verifying source with postback to: ${validateUrl}`);
    const pfResponse = await fetch(validateUrl, {
      method: "POST",
      body: searchParams,
      headers: {
        "Content-Type": "application/x-www-form-urlencoded"
      }
    });

    const pfResultText = (await pfResponse.text()).trim();
    if (pfResultText !== "VALID") {
      console.error("[PayFast ITN] Source Validation Failed! Server response:", pfResultText);
      return res.status(400).send("Source validation failed");
    }

    console.log("[PayFast ITN] Source Validation Succeeded (VALID)!");

    // 3. Process complete/successful transaction
    const userId = pfData.m_payment_id;
    const plan = pfData.custom_str1 || "Monthly";
    const paymentStatus = pfData.payment_status;
    const pfPaymentId = pfData.pf_payment_id;
    const amountGross = Number(pfData.amount_gross || 0);

    if (plan === "mobile-order") {
      const result = await handleMobileOrderPayfastItn(pfData);
      return res.status(result.httpStatus).send(result.body);
    }

    if (paymentStatus === "COMPLETE") {
      if (plan === "business-registration") {
        const businessId = pfData.custom_str2;
        console.log(`[PayFast ITN] Payment COMPLETE for Business Registration. Business ID: ${businessId}`);
        
        // 1. Fetch draft registration from 'business_registrations' table
        const { data: reg, error: regError } = await supabase
          .from('business_registrations')
          .select('*')
          .eq('id', businessId)
          .single();

        if (regError || !reg) {
          console.error(`[PayFast ITN] Error finding registration draft ${businessId} in Supabase:`, regError);
          throw new Error(`Registration draft ${businessId} not found`);
        }

        // 2. Parse extra data from additional_notes
        let extra: any = { 
          website: null, 
          facebook: null, 
          instagram: null, 
          userId: null, 
          province: null,
          villageSuburb: null,
          openingHours: null,
          startingPrice: null,
          specials: null,
          latitude: null,
          longitude: null
        };
        try {
          if (reg.additional_notes) {
            extra = JSON.parse(reg.additional_notes);
          }
        } catch (e) {
          console.warn(`[PayFast ITN] Error parsing additional_notes JSON for ${businessId}:`, e);
        }

        // 3. Insert into 'businesses' table
        const newBusiness = {
          id: reg.id,
          name: reg.business_name,
          owner_name: reg.owner_name,
          description: reg.description,
          category: reg.category,
          town_city: reg.town_city,
          physical_address: reg.physical_address,
          village_suburb: reg.village_suburb || extra.villageSuburb || null,
          phone_number: reg.phone_number,
          whatsapp_number: reg.whatsapp_number,
          email: reg.email,
          opening_hours: extra.openingHours || "Mon - Fri: 08:00 - 17:00",
          starting_price: extra.startingPrice || null,
          social_media_links: {
            website: extra.website || null,
            facebook: extra.facebook || null,
            instagram: extra.instagram || null
          },
          photos: [],
          specials: extra.specials ? [extra.specials] : [],
          is_public: false,
          is_paid: true,
          payment_status: "Paid",
          status: "Pending",
          user_id: extra.userId || null,
          province: extra.province || null,
          preferred_contact_time: reg.preferred_visit_date || null,
          created_at: new Date().toISOString(),
          payment_id: pfPaymentId || null,
          payment_reference: pfData.m_payment_id || null,
          amount_paid: amountGross || 159.00,
          payment_date: new Date().toISOString(),
          latitude: extra.latitude !== undefined && extra.latitude !== null ? Number(extra.latitude) : null,
          longitude: extra.longitude !== undefined && extra.longitude !== null ? Number(extra.longitude) : null,
          rating: 5.0,
          popularity: 0
        };

        const { error: insertError } = await supabase
          .from('businesses')
          .upsert(newBusiness);

        if (insertError) {
          console.error("[PayFast ITN] Error inserting business in Supabase:", insertError);
          throw insertError;
        }

        // 4. Update the 'business_registrations' table is_paid and status
        const { error: updateRegError } = await supabase
          .from('business_registrations')
          .update({
            is_paid: true,
            status: "approved"
          })
          .eq('id', businessId);

        if (updateRegError) {
          console.warn("[PayFast ITN] Error updating business_registrations status:", updateRegError);
        }

        console.log(`[PayFast ITN] Business ${businessId} successfully saved to businesses table and set to Paid & Pending!`);
      } else if (plan === "market-order") {
        const orderId = pfData.custom_str2 || pfData.custom_str3 || userId;
        console.log(`[PayFast ITN] Processing Market Order payment for Order Ref: ${orderId}...`);

        // 1. Fetch existing order to verify amount & prevent duplicate processing
        const { data: order, error: orderFetchErr } = await supabase
          .from('market_orders')
          .select('*')
          .or(`id.eq.${orderId},order_number.eq.${orderId}`)
          .single();

        if (orderFetchErr || !order) {
          console.error(`[PayFast ITN] Market order ${orderId} not found:`, orderFetchErr);
          return res.status(404).send("Order not found");
        }

        // Check if already paid
        if (order.payment_status === "Paid") {
          console.log(`[PayFast ITN] Order ${order.id} was already marked as Paid. Duplicate notice ignored.`);
          return res.status(200).send("OK");
        }

        // Verify payment amount matches order total within 5 cents tolerance
        const expectedTotal = Number(order.total);
        if (Math.abs(expectedTotal - amountGross) > 0.05) {
          console.error(`[PayFast ITN] Market Order Amount Mismatch! Expected: R${expectedTotal}, Received: R${amountGross}`);
          
          await supabase.from('market_payments').insert({
            id: `pay-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
            order_id: order.id,
            payment_provider: 'PayFast',
            pf_payment_id: pfPaymentId || null,
            amount_gross: amountGross,
            amount_fee: Number(pfData.amount_fee || 0),
            amount_net: Number(pfData.amount_net || (amountGross - Number(pfData.amount_fee || 0))),
            status: 'Amount Mismatch',
            signature_valid: true,
            raw_response: pfData,
            created_at: new Date().toISOString()
          });

          return res.status(400).send("Payment amount mismatch");
        }

        // Record verified payment in market_payments audit table
        const { error: payAuditErr } = await supabase
          .from('market_payments')
          .insert({
            id: `pay-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
            order_id: order.id,
            payment_provider: 'PayFast',
            pf_payment_id: pfPaymentId || null,
            amount_gross: amountGross,
            amount_fee: Number(pfData.amount_fee || 0),
            amount_net: Number(pfData.amount_net || (amountGross - Number(pfData.amount_fee || 0))),
            status: paymentStatus === 'COMPLETE' ? 'Paid' : paymentStatus,
            signature_valid: true,
            raw_response: pfData,
            verified_at: new Date().toISOString(),
            created_at: new Date().toISOString()
          });

        if (payAuditErr) {
          console.warn("[PayFast ITN] Notice recording market_payments audit record:", payAuditErr);
        }

        if (paymentStatus === "COMPLETE") {
          // Update market order status to Paid & Processing
          const { error: orderError } = await supabase
            .from('market_orders')
            .update({
              payment_status: "Paid",
              order_status: "Processing",
              payment_id: String(pfPaymentId || `PF-${Date.now()}`),
              updated_at: new Date().toISOString()
            })
            .eq('id', order.id);

          if (orderError) {
            console.warn("[PayFast ITN] Error updating market order status in Supabase:", orderError);
          } else {
            console.log(`[PayFast ITN] Market order ${order.id} marked as Paid & Processing.`);
          }

          // Deduct inventory only upon verified complete payment
          try {
            const { data: items } = await supabase
              .from('market_order_items')
              .select('*')
              .eq('order_id', order.id);

            if (items && items.length > 0) {
              for (const item of items) {
                // Update variant stock if variant exists
                if (item.variant_name) {
                  const { data: variant } = await supabase
                    .from('market_product_variants')
                    .select('id, stock_quantity')
                    .eq('product_id', item.product_id)
                    .eq('size_name', item.variant_name)
                    .single();

                  if (variant) {
                    const newStock = Math.max(0, (variant.stock_quantity || 0) - item.quantity);
                    await supabase
                      .from('market_product_variants')
                      .update({ stock_quantity: newStock })
                      .eq('id', variant.id);
                  }
                }

                // Update product overall stock
                const { data: product } = await supabase
                  .from('market_products')
                  .select('id, stock_quantity')
                  .eq('id', item.product_id)
                  .single();

                if (product) {
                  const newTotalStock = Math.max(0, (product.stock_quantity || 0) - item.quantity);
                  await supabase
                    .from('market_products')
                    .update({
                      stock_quantity: newTotalStock,
                      in_stock: newTotalStock > 0
                    })
                    .eq('id', product.id);
                }
              }
            }
          } catch (invErr) {
            console.warn("[PayFast ITN] Error updating product inventory:", invErr);
          }
        } else {
          await supabase
            .from('market_orders')
            .update({
              payment_status: paymentStatus,
              updated_at: new Date().toISOString()
            })
            .eq('id', order.id);
        }
      } else {
        const isYearly = plan === "Yearly" || plan === "Annually";
        const expectedAmount = isYearly ? 1188.0 : 99.99;
        if (Math.abs(expectedAmount - amountGross) > 0.05) {
          console.error(`[PayFast ITN] Subscription Amount Mismatch! Expected: R${expectedAmount}, Received: R${amountGross}`);
          return res.status(400).send("Payment amount mismatch");
        }
        console.log(`[PayFast ITN] Payment is COMPLETE. Upgrading user ${userId} to PRO...`);
        
        const startDate = new Date().toISOString();
        const durationDays = isYearly ? 365 : 30;
        const endDate = new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000).toISOString();

        // Upgrade profile in Supabase
        const { error: profileError } = await supabase
          .from('profiles')
          .update({
            plan: "Pro",
            subscription_status: isYearly ? "pro_yearly" : "pro_monthly",
            subscription_start_date: startDate,
            subscription_end_date: endDate,
            cancelled_at: null,
            refund_requested: false,
            refund_request_date: null
          })
          .eq('id', userId);

        if (profileError) {
          console.error("[PayFast ITN] Error upgrading user profile in Supabase:", profileError);
          throw profileError;
        }

        // Record subscription log in Supabase
        const { error: subError } = await supabase
          .from('subscriptions')
          .upsert({
            id: `pf-${pfPaymentId || Date.now()}`,
            user_id: userId,
            plan: isYearly ? "Yearly" : "Monthly",
            amount: amountGross || (isYearly ? 1188.00 : 99.99),
            status: "Active",
            renewal_date: endDate,
            created_at: startDate
          });

        if (subError) {
          console.error("[PayFast ITN] Error recording subscription record in Supabase:", subError);
          throw subError;
        }

        console.log(`[PayFast ITN] User ${userId} successfully upgraded to PRO!`);

        // Check for any pending referral for this upgrading user
        try {
          const { data: pendingRefs } = await supabase
            .from('referrals')
            .select('*')
            .eq('referred_user_id', userId)
            .eq('status', 'Pending');

          if (pendingRefs && pendingRefs.length > 0) {
            for (const ref of pendingRefs) {
              const rewardVal = Number(ref.reward || 10.00);
              
              // 1. Mark referral as Paid
              await supabase
                .from('referrals')
                .update({ status: 'Paid' })
                .eq('id', ref.id);

              // 2. Fetch referrer profile to increment balance
              const { data: referrerProfile } = await supabase
                .from('profiles')
                .select('balance')
                .eq('id', ref.referrer_id)
                .single();

              if (referrerProfile) {
                const currentBalance = Number(referrerProfile.balance || 0);
                const newBalance = currentBalance + rewardVal;
                await supabase
                  .from('profiles')
                  .update({ balance: newBalance })
                  .eq('id', ref.referrer_id);
                console.log(`[PayFast ITN] Referral reward of R${rewardVal} credited to Referrer ${ref.referrer_id}`);
              }
            }
          }
        } catch (refErr) {
          console.error("[PayFast ITN] Error processing upgrade referrals in webhook: ", refErr);
        }
      }
    } else {
      console.log(`[PayFast ITN] Payment received but status is: ${paymentStatus}. Leaving plan as is.`);
    }

    res.sendStatus(200);
  } catch (error: any) {
    console.error("[PayFast ITN] Internal Webhook Error:", error);
    res.status(500).send("Internal webhook error");
  }
});

// Secure server-side endpoint for AI Side Hustle Generator
app.post("/api/side-hustles", async (req, res) => {
  try {
    const { 
      name, 
      country, 
      ageRange, 
      skills, 
      interests, 
      hoursPerWeek, 
      budget, 
      internetAccess, 
      smartphoneAccess, 
      laptopAccess,
      attachments
    } = req.body;

    const prompt = `Generate exactly 5 realistic, educational, legal side hustle ideas matching the following user profile:
${name ? `- Name: ${name}` : ""}
- Country: ${country || "South Africa"}
- Age Range: ${ageRange || "Any"}
- Skills: ${skills || "General skills"}
- Interests: ${interests || "General interests"}
- Hours Available Per Week: ${hoursPerWeek || "10 hours/week"}
- Budget Available: ${budget || "Minimal"}
- Internet Access: ${internetAccess || "Yes"}
- Smartphone Access: ${smartphoneAccess || "Yes"}
- Laptop Access: ${laptopAccess || "Yes"}

CRITICAL RULES:
1. NEVER guarantee earnings, promise success, or make unrealistic financial claims.
2. NEVER provide illegal opportunities, gray-area activities, or recommend potential scams/get-rich-quick schemes.
3. Focus strictly on highly realistic, practical, and educational opportunities (e.g., Freelancing, CV Writing, Social Media Management, Online Tutoring, Virtual Assistance, Affiliate Marketing, Small Local Businesses, Content Creation).
4. Each side hustle idea MUST contain EXACTLY 7 steps to start. Each step must be a complete, highly specific, and actionable instruction.
5. Provide a tailored "whyMatches" explanation that explicitly references how their listed skills, interests, and device/internet setup match this hustle.
6. Provide specific helpful resources (like Canva, Upwork, standard search terms, etc.) to learn the hustle.

Format the response as a valid JSON object containing an "ideas" array of side hustles with the following keys for each:
- name: (string) Side Hustle Name
- difficulty: (string) Difficulty level (Easy, Medium, Hard)
- startupCost: (string) Startup cost estimated with currency (e.g. R0, R200, $50)
- timeRequired: (string) Hours or time commitment required per week
- whyMatches: (string) Personalized rationale matching their specific profile
- steps: (array of strings) Exactly 7 actionable sequential steps to get started
- challenges: (string) Key realistic challenges or hurdles they will face
- resources: (string) Helpful free tools, websites, or learning materials`;

    console.log("Calling Groq AI for Side Hustles generator on server with inputs:", { country, ageRange, budget });

    const messages = [
      {
        role: "system",
        content: "You are the Creator X Business & Income Assistant, an educational and analytical planner. You help users discover realistic, legal side hustles. You never promise wealth or guarantee success, and you keep advice highly practical, legal, safe, and structured. You MUST return a JSON object with an 'ideas' array containing exactly 5 elements matching the requested keys."
      },
      {
        role: "user",
        content: prompt
      }
    ];

    console.log("Calling Groq Chat Completion API on Express (Side Hustles) via AI-Helper...");
    const responseData = await fetchChatCompletion(messages, 0.7, attachments || []);

    const resultText = responseData.choices?.[0]?.message?.content;
    if (!resultText) {
      throw new Error("No response text received from AI helper");
    }

    const parsedData = safeParseJSON(resultText);
    let ideas = parsedData?.ideas;
    if (!ideas || !Array.isArray(ideas) || ideas.length === 0) {
      console.warn("[/api/side-hustles] Parsing produced no valid ideas array. Returning default fallback ideas.");
      ideas = [
        {
          name: "Social Media Manager for Local Businesses",
          difficulty: "Easy",
          startupCost: "R0",
          timeRequired: "8-10 hours/week",
          whyMatches: "Ideal for mobile & internet access. Manage social media graphics and posting schedules for local brands.",
          steps: [
            "Create an Instagram and Facebook business profile.",
            "Design 5 sample graphics on Canva for local shops.",
            "Reach out to 5 local small businesses needing social media.",
            "Offer a 1-week free trial containing 3 posts.",
            "Schedule content using Meta Business Suite.",
            "Engage with local audience comments.",
            "Report weekly engagement growth to the business owner."
          ],
          challenges: "Consistent content creation and client acquisition.",
          resources: "Canva, Meta Business Suite, YouTube SMM guides."
        },
        {
          name: "CV & Cover Letter Formatting Specialist",
          difficulty: "Easy",
          startupCost: "R0",
          timeRequired: "5-8 hours/week",
          whyMatches: "High demand in South Africa. Helps job seekers structure professional ATS-friendly CVs.",
          steps: [
            "Master ATS-friendly CV layout standards.",
            "Optimize your own CV as a downloadable sample.",
            "Offer formatting services on LinkedIn & Facebook job groups.",
            "Collect client career details via email questionnaire.",
            "Rewrite summaries with high-impact action verbs.",
            "Format cleanly in Google Docs or PDF.",
            "Deliver polished documents with 1 free revision."
          ],
          challenges: "Extracting complete work histories from clients.",
          resources: "Google Docs CV templates, Canva Resume Editor."
        },
        {
          name: "Online Academic & Language Tutor",
          difficulty: "Easy",
          startupCost: "R0",
          timeRequired: "6-8 hours/week",
          whyMatches: "Requires only internet access and subject expertise.",
          steps: [
            "Identify your strongest academic subjects.",
            "Create a profile on Superprof or TeachMe2.",
            "Record a short video introduction.",
            "Offer a discounted first lesson.",
            "Prepare structured lesson worksheets.",
            "Deliver encouraging online video sessions.",
            "Request reviews from happy students."
          ],
          challenges: "Managing different student learning paces.",
          resources: "Superprof, Zoom, Google Classroom."
        },
        {
          name: "Graphic Designer & Brand Asset Creator",
          difficulty: "Easy",
          startupCost: "R0",
          timeRequired: "6-8 hours/week",
          whyMatches: "Great for creative individuals using accessible design tools.",
          steps: [
            "Create a Behance portfolio of sample designs.",
            "Master font pairings and color palettes on Canva.",
            "Pitch local startups affordable brand starter kits.",
            "Deliver draft concepts quickly for feedback.",
            "Export high-resolution source and print files.",
            "Offer ongoing promo banner design packages.",
            "Gather testimonials for future clients."
          ],
          challenges: "Differentiating services in a competitive market.",
          resources: "Canva Design School, Coolors.co, Behance."
        },
        {
          name: "Virtual Executive Assistant",
          difficulty: "Easy",
          startupCost: "R0",
          timeRequired: "8-10 hours/week",
          whyMatches: "Support busy professionals remotely with admin tasks.",
          steps: [
            "Define administrative services offered.",
            "Build a clean LinkedIn profile highlighting skills.",
            "Apply for remote VA roles on Upwork and Fiverr.",
            "Respond promptly to client inquiries.",
            "Use Trello and Google Calendar for task management.",
            "Provide daily work updates to clients.",
            "Agree on weekly retainer payments."
          ],
          challenges: "Managing schedule across different timezones.",
          resources: "Google Workspace, Trello, Slack."
        }
      ];
    }
    return res.json({ ideas });
  } catch (error: any) {
    console.error("Side Hustle Generator API Error (full details):", error);
    return res.status(500).json({
      error: error.message || "An unexpected error occurred.",
      details: String(error)
    });
  }
});

// Secure server-side endpoint for Task Mode AI Generation
app.post("/api/task-generate", async (req, res) => {
  try {
    const { taskType, inputs, attachments } = req.body;
    if (!taskType || !inputs) {
      return res.status(400).json({ error: "Task type and inputs are required" });
    }

    let prompt = "";

    if (taskType === "cv") {
      prompt = `Write a professional, high-fidelity, world-class ATS-friendly CV for the following individual.
The CV MUST be built entirely from the user's answers below. Do NOT add any imaginary sections (like GitHub links, software projects, or generic skills) unless specifically requested or supported by the user's input below.

User Interview Data:
- Full Name: ${inputs.fullName || "N/A"}
- Position/Role Applied For: ${inputs.position || "N/A"}
- Phone Number: ${inputs.phone || "N/A"}
- Email Address: ${inputs.email || "N/A"}
- City & Province (Location): ${inputs.location || "N/A"}
- Highest Level of Education: ${inputs.educationLevel || "N/A"}
- Years & Depth of Experience: ${inputs.experience || "N/A"}
- Key Skills & Expertise: ${inputs.skills || "N/A"}
- Special Highlights/Additional Details: ${inputs.additional || "N/A"}
- Selected Visual Theme/Style: ${inputs.style || "Professional"}

CRITICAL FORMATTING RULES:
1. Output RAW Markdown-formatted text ONLY. Do NOT wrap the entire response in a markdown block (no \`\`\` or \`\`\`markdown). Just start writing.
2. Follow these exact syntax rules for headings to ensure successful frontend rendering and PDF compilation:
   - Use "# [Full Name]" at the very beginning for the name.
   - Use "### [Job Title / Position]" for the professional subtitle below the name.
   - For contact information, output it on a single line right after the subtitle (e.g. "Email: ${inputs.email} | Phone: ${inputs.phone} | Location: ${inputs.location}").
   - Use "## [SECTION TITLE]" (double hash) for primary CV sections. Use only:
     - "## Professional Summary"
     - "## Key Skills & Competencies"
     - "## Work Experience"
     - "## Academic Background"
     - "## References" (if references exist or are requested, otherwise use "## References\nReferences available upon request")
   - Use "#### [Job Title/Degree] - [Employer/Institution]" (four hashes) for specific records inside Work Experience or Academic Background.
   - Use standard bullet points ("* ") for description lists or key skills.
   - Use "---" (triple dash) on a single line for subtle dividers or thematic breaks.
3. Keep the content highly professional, employer-ready, and optimized for South African (SA) and international hiring standards.
4. Do NOT use any emojis.`;
    } else if (taskType === "business_plan") {
      prompt = `Write a comprehensive, professional, and structured Business Plan outline for:
- Business Name: ${inputs.businessName}
- Industry Sector: ${inputs.industry}
- Target Audience/Customers: ${inputs.targetAudience}
- Main Product or Service: ${inputs.productService}

CRITICAL RULES:
1. Structure the Business Plan with clear headers and professional formatting:
   - EXECUTIVE SUMMARY (summarizing the venture, target market, and value proposition)
   - MARKET ANALYSIS & RESEARCH (the industry landscape, competitor gaps, and target demographic details)
   - MARKETING & SALES STRATEGY (pricing models, customer acquisition channels, and promotions)
   - OPERATIONAL & MANAGEMENT PLAN (day-to-day operations, technology stack, and roles)
   - BASIC FINANCIAL OUTLINE (startup cost breakdown, standard revenue channels, and milestone budgets)
2. Do NOT use emojis.
3. Keep the content highly strategic, realistic, actionable, and analytical.`;
    } else if (taskType === "email") {
      prompt = `Write a professional, ready-to-send professional email based on the following context:
- Purpose of the Email: ${inputs.purpose}
- Recipient Type: ${inputs.recipient}
- Desired Tone: ${inputs.tone}

CRITICAL RULES:
1. Provide a professional and catchy Subject Line.
2. Structure it clearly:
   - Subject Line
   - Professional Salutation
   - Well-structured Body paragraphs (introduction, core point/proposal, call-to-action)
   - Professional Sign-off and placeholder signature blocks
3. Do NOT use emojis.
4. Keep the writing polished, grammatically pristine, and natural.`;
    } else if (taskType === "social_media") {
      prompt = `Create highly engaging, copy-ready social media posts based on the following:
- Topic or Product: ${inputs.topic}
- Target Platforms: ${inputs.platform}
- Core Message / Offer: ${inputs.message}
- Tone of Voice: ${inputs.tone}

CRITICAL RULES:
1. Provide optimized versions for each of the target platforms (e.g., LinkedIn, Instagram, X/Twitter).
2. For each platform:
   - Write a compelling hook.
   - Deliver the key message with appropriate spacing and readability.
   - End with a clear, specific Call to Action (CTA).
   - Include 4-6 highly relevant professional hashtags.
3. Do NOT use emojis.
4. Ensure the content matches platform-specific best practices (e.g., concise and punchy for X, detailed and professional for LinkedIn).`;
    } else if (taskType === "summarize") {
      const userInstruction = inputs.pastedText && inputs.pastedText.trim() ? inputs.pastedText.trim() : "";
      const docName = inputs.fileName || "Uploaded Document";

      prompt = `ATTACHED DOCUMENT / FILE:
${docName} (Size: ${inputs.fileSize || "N/A"})

${userInstruction ? `USER INSTRUCTION / NOTES:\n${userInstruction}\n` : ""}

CRITICAL PROCESSING ORDER & MANDATES FOR DOCUMENT SUMMARIZER:
1. FIRST: Read, analyze, and understand the uploaded file, PDF, image, photo, screenshot, or document context completely.
2. READ THE USER INSTRUCTION: If specific instructions or questions were provided in the user instruction box, execute ONLY those instructions. If no specific instruction was given, create a high-fidelity Executive Summary of the document.
3. DO NOT MAKE ASSUMPTIONS, DO NOT GUESS, DO NOT IGNORE THE INSTRUCTION.
4. OUTPUT FORMATTING MANDATES:
   - Produce executive / university-standard formatting.
   - Do NOT use markdown heading symbols (#, ##, ###) or fill responses with hashtags or asterisks (*****).
   - Use clean UPPERCASE BOLD text for section headers on their own line with proper paragraph spacing.
   - Use clean, proper numbering, proper spacing, clear paragraphs, and clean bullet points.
   - Do NOT use emojis. Answer strictly what was requested without filler.`;
    } else if (taskType === "assignment") {
      const subject = inputs.topic && inputs.topic.trim() ? inputs.topic.trim() : "General Academic";
      const instruction = inputs.guidelines && inputs.guidelines.trim() 
        ? inputs.guidelines.trim() 
        : "Process the uploaded document or assignment according to academic standards.";
      const fileRef = inputs.fileName ? `ATTACHED FILE / DOCUMENT: ${inputs.fileName}` : "";

      prompt = `ACADEMIC SUBJECT / DISCIPLINE:
${subject}

USER INSTRUCTION (THIS DETERMINES THE TASK TO EXECUTE):
${instruction}

${fileRef}

CRITICAL PROCESSING ORDER & MANDATES FOR ASSIGNMENT HELPER:
1. FIRST: Read, analyze, and understand the uploaded file, PDF, image, photo, screenshot, or document context completely.
2. READ THE SUBJECT: Use "${subject}" strictly to provide academic context, correct formulas, terminology, and domain precision.
3. READ THE USER INSTRUCTION: Execute ONLY and EXACTLY what the user wrote in the instruction box: "${instruction}".
4. DO NOT MAKE ASSUMPTIONS, DO NOT GUESS, DO NOT IGNORE THE USER'S INSTRUCTION.
   - If user instruction says "Answer this question paper from Question 1 to Question 10": Read every question from the uploaded document, understand every question, answer every question step-by-step with complete, real academic solutions. Maintain proper question numbering (e.g. Question 1, Answer..., Question 2, Answer...). Do NOT summarize. Do NOT explain what the file contains. Answer the paper directly!
   - If user instruction says "Summarize this PDF": Provide a clean summary only. Do NOT answer questions.
   - If user instruction says "Extract all formulas": Extract formulas only.
   - If user instruction says "Translate this document into English": Translate only.
   - If user instruction says "Explain Question 4 only": Explain Question 4 only.
   - If user instruction says "Mark the mistakes inside this assignment": Identify mistakes only.
5. STICK TO USER INSTRUCTION ONLY: The uploaded document is ONLY context. The user's written instruction determines the exact task.
6. OUTPUT FORMATTING MANDATES:
   - Produce university-standard academic formatting.
   - Do NOT use markdown heading symbols (#, ##, ###) or fill responses with hashtags or asterisks (*****).
   - Use clean UPPERCASE BOLD text for section titles (e.g. **QUESTION 1**, **ANSWER**, **SOLUTIONS**) on its own line with proper spacing.
   - Use clean, proper numbering (1., 2., 3. or Question 1, Question 2), proper line spacing, clear paragraphs, and clean bullet points (* or -).
   - Do NOT use emojis or informal filler.`;
    } else {
      return res.status(400).json({ error: "Invalid task type specified" });
    }

    console.log("Generating Groq Task Mode output for type:", taskType);

    const basePrompt = `You are the Creator X Studio Task Specialist, an executive-level, university-standard execution system. You do not engage in chat-style conversational greetings, small talk, or polite introductory filler. You deliver immediate, highly structured, executive-ready, and academically professional outcomes.

CRITICAL FORMATTING & EXECUTION MANDATES FOR ALL RESPONSES:
1. The uploaded file or document is ONLY context. The user's written instruction determines the exact task to perform.
2. Read and analyze any uploaded file, image, photo, screenshot, or PDF completely first. Then execute ONLY what the user instructed.
3. Do NOT make assumptions, guess, summarize, or describe files unless explicitly requested by the user instruction.
4. Do NOT use markdown heading symbols (#, ##, ###) or fill responses with hashtags or asterisks (*****).
5. For section titles, use clean UPPERCASE BOLD text (e.g. **QUESTION 1**, **EXECUTIVE SUMMARY**, **KEY FINDINGS**) on its own line with proper paragraph spacing.
6. Use clean bullet points (* or -) and numbered lists (1., 2., 3.) where appropriate.
7. Use professional spacing and proper paragraphs.
8. Do NOT use emojis or informal colloquialisms.
9. Match the clean, executive-ready formatting quality of university-standard academic reports, question paper solutions, and CVs.
10. Answer strictly what was requested without filler.`;
    
    console.log("Calling Groq Chat Completion API on Express (Task Generator) via AI-Helper...");

    const messages = [
      {
        role: "system",
        content: basePrompt
      },
      {
        role: "user",
        content: prompt
      }
    ];

    const responseData = await fetchChatCompletion(messages, 0.5, attachments || []);

    const replyText = responseData.choices?.[0]?.message?.content || "I was unable to generate a high-quality result. Please try again.";
    return res.json({ result: replyText });
  } catch (error: any) {
    console.error("Groq Task API Error in server (full details):", error);
    return res.status(500).json({
      error: error.message || "An unexpected error occurred.",
      details: String(error)
    });
  }
});

// Secure endpoint for AI Image Generation
app.post("/api/generate-image", async (req, res) => {
  try {
    const { prompt } = req.body;
    if (!prompt || typeof prompt !== "string") {
      return res.status(400).json({ error: "Prompt is required" });
    }

    const cleanPrompt = prompt.trim();
    const seed = Math.floor(Math.random() * 1000000);
    const encodedPrompt = encodeURIComponent(cleanPrompt);
    
    // Generate high quality AI image URL via Pollinations AI (Flux model)
    const generatedUrl = `https://image.pollinations.ai/prompt/${encodedPrompt}?width=1024&height=1024&nologo=true&seed=${seed}&model=flux`;

    return res.json({
      success: true,
      url: generatedUrl,
      prompt: cleanPrompt
    });
  } catch (error: any) {
    console.error("AI Image Generation API Error:", error);
    return res.status(500).json({ error: error.message || "An error occurred during image generation." });
  }
});

// Endpoint to fetch all active workspace files for the full Expo ZIP exporter (Admin only)
app.get("/api/project-files", requireAdminAuthMiddleware, async (req, res) => {
  try {
    const files: { path: string; content: string }[] = [];
    
    // Recursive directory walk
    async function walk(dir: string) {
      const list = await fs.promises.readdir(dir);
      for (const file of list) {
        const fullPath = path.join(dir, file);
        const stat = await fs.promises.stat(fullPath);
        
        // Skip node_modules, dist, git, zip-outputs or lockfiles
        if (
          file === "node_modules" ||
          file === "dist" ||
          file === ".git" ||
          file === ".aistudio" ||
          file === "package-lock.json" ||
          file.startsWith(".env")
        ) {
          continue;
        }
        
        if (stat.isDirectory()) {
          await walk(fullPath);
        } else {
          try {
            // Read content as text if it matches source code extensions
            const ext = path.extname(file).toLowerCase();
            const textExtensions = [".ts", ".tsx", ".js", ".jsx", ".json", ".md", ".css", ".rules", ".html", ".js"];
            
            if (textExtensions.includes(ext)) {
              const content = await fs.promises.readFile(fullPath, "utf-8");
              const relativePath = path.relative(process.cwd(), fullPath);
              files.push({
                path: relativePath,
                content
              });
            }
          } catch (e) {
            // Skip unreadable files
          }
        }
      }
    }
    
    await walk(process.cwd());
    return res.json({ files });
  } catch (err: any) {
    console.error("Error collecting workspace files:", err);
    return res.status(500).json({ error: "Failed to collect files", details: err.message });
  }
});

// Endpoint to generate and download the complete Creator X Android Native Project ZIP (Admin only)
app.get("/api/download-android-zip", requireAdminAuthMiddleware, (req, res) => {
  try {
    const zip = new AdmZip();

    // Add all bundled Android, React Native, Firebase and Cloud Functions files
    for (const file of NATIVE_FILES) {
      zip.addFile(file.path, Buffer.from(file.code, "utf8"));
    }

    // Add instruction README for Android Studio and React Native setup
    const readmeContent = `# Creator X — Android & React Native Project Source

## Overview
This archive contains the complete Android and React Native codebase for Creator X, including:
- React Native Mobile App source code
- Firebase Authentication, Firestore configurations, and Security Rules
- Firebase Cloud Functions & Serverless API Handlers
- Payment Integration and Gradle Build scripts

## Getting Started
1. Run \`npm install\` or \`yarn install\` to install all mobile dependencies.
2. For iOS: run \`cd ios && pod install && cd ..\`.
3. For Android: open the \`android/\` directory in Android Studio.
4. Run \`npx react-native run-android\` to launch on an Android emulator or connected device.

Generated by Creator X Export Engine.
`;
    zip.addFile("README.md", Buffer.from(readmeContent, "utf8"));

    const zipBuffer = zip.toBuffer();
    res.set("Content-Type", "application/zip");
    res.set("Content-Disposition", 'attachment; filename="creatorx-android-source.zip"');
    res.set("Content-Length", zipBuffer.length.toString());
    return res.send(zipBuffer);
  } catch (err: any) {
    console.error("Error generating Android project ZIP:", err);
    return res.status(500).json({ error: "Failed to generate ZIP", details: err.message });
  }
});

// Setup Vite middleware in development or express static in production
async function setupVite() {
  // Determine distPath dynamically and robustly
  let distPath = path.join(process.cwd(), "dist");
  if (typeof __dirname !== "undefined") {
    if (__dirname.endsWith("dist")) {
      distPath = __dirname;
    } else if (fs.existsSync(path.join(__dirname, "dist"))) {
      distPath = path.join(__dirname, "dist");
    }
  }

  // --- CREATOR X MARKET API ENDPOINTS ---
  // Server-side database uniqueness check for storefront/brand names
  app.all("/api/market/check-brand", async (req, res) => {
    try {
      const rawName = req.method === "POST" ? req.body?.name : (req.query?.name as string);
      const excludeId = req.method === "POST" ? req.body?.excludeBrandId : (req.query?.excludeBrandId as string);

      if (!rawName || typeof rawName !== "string") {
        return res.status(400).json({ error: "Brand name is required" });
      }

      const cleanName = rawName.trim();
      const normalized = cleanName.toLowerCase();
      const slug = normalized.replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || normalized;

      // Query Supabase database for duplicates (ignoring any old unowned placeholder 'brand-orbit')
      try {
        const { data: dbBrands, error } = await supabase
          .from("market_brands")
          .select("id, name, slug, user_id, is_orbit_collection");

        if (!error && dbBrands && dbBrands.length > 0) {
          const conflict = dbBrands.find((b: any) => {
            if (b.id === 'brand-orbit' && !b.user_id) return false; // Ignore old unowned test placeholder
            if (excludeId && b.id === excludeId) return false;
            const bNorm = (b.name || "").trim().toLowerCase();
            const bSlug = (b.slug || "").trim().toLowerCase();
            return bNorm === normalized || bSlug === slug;
          });

          if (conflict) {
            return res.json({
              available: false,
              error: "Sorry, that brand/storefront name already exists. Please choose another name."
            });
          }
        }
      } catch (dbErr) {
        console.warn("[Check Brand Server] Supabase query notice:", dbErr);
      }

      return res.json({
        available: true,
        cleanName,
        slug
      });
    } catch (err: any) {
      console.error("[Check Brand Server Error]:", err);
      return res.status(500).json({ error: "Failed to verify brand name" });
    }
  });

  // --- MARKETPLACE PERSISTENCE HELPERS ---
  function isMockBrand(id?: string, name?: string): boolean {
    const n = (name || "").toLowerCase().trim();
    const i = (id || "").toLowerCase().trim();
    return i === "brand-orbit-official" || i === "brand-orbit" || i === "brand-authentic" || i === "brand-kasi-crafted" || i === "brand-beach-collection" || i === "brand-beat-collection" ||
      n === "orbit collection" || n === "orbit" || n === "authentic" || n === "kasi crafted" || n === "beach collection" || n === "beat collection" || n.includes("beach collection") || n.includes("beat collection") || n.includes("orbit collection") || n.includes("nike") || n.includes("adidas");
  }

  function isMockProduct(id?: string, name?: string, brandName?: string): boolean {
    const n = (name || "").toLowerCase().trim();
    const b = (brandName || "").toLowerCase().trim();
    const i = (id || "").toLowerCase().trim();
    return i.startsWith("prod-orb-") || i === "prod-orbit-tshirt" || i.startsWith("prod-auth-") || i.startsWith("prod-kasi-") || i === "prod-beat-collection-tee" ||
      b === "orbit collection" || b === "orbit" || b === "authentic" || b === "kasi crafted" || b === "beach collection" || b === "beat collection" ||
      b.includes("beach collection") || b.includes("beat collection") || b.includes("orbit collection") ||
      n.includes("orbit t-shirt") || n.includes("authentic classic") || n.includes("kasi crafted") || n.includes("beach collection") || n.includes("beat collection");
  }

  function getStoredProducts(): any[] {
    try {
      const dataDir = path.join(process.cwd(), "data");
      const prodsFile = path.join(dataDir, "market_products.json");
      if (fs.existsSync(prodsFile)) {
        const content = fs.readFileSync(prodsFile, "utf-8");
        const list = JSON.parse(content);
        if (Array.isArray(list)) {
          return list.filter((p: any) => p && p.id && p.name && !isMockProduct(p.id, p.name, p.brandName || p.brand_name));
        }
      }
    } catch (e) {}
    return [];
  }

  function saveStoredProduct(product: any) {
    try {
      if (isMockProduct(product.id, product.name, product.brandName || product.brand_name)) return;
      const dataDir = path.join(process.cwd(), "data");
      if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
      const prodsFile = path.join(dataDir, "market_products.json");
      let list = getStoredProducts();
      const idx = list.findIndex((p: any) => p.id === product.id);
      if (idx >= 0) list[idx] = product;
      else list.push(product);
      fs.writeFileSync(prodsFile, JSON.stringify(list, null, 2));
    } catch (e) {}
  }

  function getStoredBrands(): any[] {
    try {
      const dataDir = path.join(process.cwd(), "data");
      const brandsFile = path.join(dataDir, "market_brands.json");
      if (fs.existsSync(brandsFile)) {
        const content = fs.readFileSync(brandsFile, "utf-8");
        const list = JSON.parse(content);
        if (Array.isArray(list)) {
          return list.filter((b: any) => b && b.id && b.name && !isMockBrand(b.id, b.name));
        }
      }
    } catch (e) {}
    return [];
  }

  function saveStoredBrand(brand: any) {
    try {
      if (isMockBrand(brand.id, brand.name)) return;
      const dataDir = path.join(process.cwd(), "data");
      if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
      const brandsFile = path.join(dataDir, "market_brands.json");
      let list = getStoredBrands();
      const idx = list.findIndex((b: any) => b.id === brand.id);
      if (idx >= 0) list[idx] = brand;
      else list.push(brand);
      fs.writeFileSync(brandsFile, JSON.stringify(list, null, 2));
    } catch (e) {}
  }

  function getStoredOrders(userId?: string): any[] {
    try {
      const dataDir = path.join(process.cwd(), "data");
      const ordersFile = path.join(dataDir, "market_orders.json");
      if (fs.existsSync(ordersFile)) {
        const content = fs.readFileSync(ordersFile, "utf-8");
        const list = JSON.parse(content);
        if (Array.isArray(list)) {
          return userId ? list.filter((o: any) => o.user_id === userId || o.userId === userId) : list;
        }
      }
    } catch (e) {}
    return [];
  }

  function saveStoredOrder(order: any) {
    try {
      const dataDir = path.join(process.cwd(), "data");
      if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
      const ordersFile = path.join(dataDir, "market_orders.json");
      let list = getStoredOrders();
      const idx = list.findIndex((o: any) => o.id === order.id);
      if (idx >= 0) list[idx] = order;
      else list.push(order);
      fs.writeFileSync(ordersFile, JSON.stringify(list, null, 2));
    } catch (e) {}
  }

  // --- MARKETPLACE REST API ENDPOINTS ---

  app.get("/api/market/products", async (req, res) => {
    try {
      const prodMap = new Map<string, any>();

      // 1. Fetch from Supabase database if available
      try {
        const { data: dbProds, error } = await supabase
          .from("market_products")
          .select("*")
          .order("created_at", { ascending: true });

        if (!error && Array.isArray(dbProds) && dbProds.length > 0) {
          const { data: variants } = await supabase.from("market_product_variants").select("*");
          dbProds.forEach((p: any) => {
            if (p && p.id && p.name && !isMockProduct(p.id, p.name, p.brand_name)) {
              const pVariants = (variants || [])
                .filter((v: any) => v.product_id === p.id)
                .map((v: any) => ({
                  id: v.id,
                  productId: v.product_id,
                  sizeName: v.size_name,
                  stockQuantity: Number(v.stock_quantity || 0),
                  priceOverride: v.price_override ? Number(v.price_override) : undefined
                }));

              let imgList: string[] = [];
              if (Array.isArray(p.images) && p.images.length > 0) imgList = p.images;
              else if (p.image_url) imgList = [p.image_url];

              prodMap.set(p.id, {
                id: p.id,
                brandId: p.brand_id,
                brandName: p.brand_name || "",
                name: p.name,
                description: p.description || "",
                price: Number(p.price || 0),
                category: p.category || p.brand_name || "Marketplace",
                imageUrl: p.image_url || imgList[0] || "",
                images: imgList,
                isPublished: p.is_published ?? true,
                inStock: p.in_stock ?? true,
                stockQuantity: Number(p.stock_quantity || 0),
                variants: pVariants.length > 0 ? pVariants : (prodMap.get(p.id)?.variants || []),
                createdAt: p.created_at
              });
            }
          });
        }
      } catch (err) {
        console.warn("[Server /api/market/products GET notice]:", err);
      }

      // 2. Merge local server storage (real registered products only)
      const stored = getStoredProducts();
      stored.forEach(p => {
        if (p && p.id && p.name && !isMockProduct(p.id, p.name, p.brandName || p.brand_name)) {
          prodMap.set(p.id, { ...p });
        }
      });

      return res.json({
        success: true,
        products: Array.from(prodMap.values())
      });
    } catch (err: any) {
      console.error("[Get Products Server Error]:", err);
      return res.status(500).json({ error: "Failed to load products" });
    }
  });

  app.post("/api/market/products", async (req, res) => {
    try {
      const product = req.body;
      if (!product || !product.id || !product.name) {
        return res.status(400).json({ error: "Product id and name are required." });
      }

      saveStoredProduct(product);

      // Attempt database upsert
      try {
        const mainImg = product.imageUrl || (product.images && product.images.length > 0 ? product.images[0] : null);
        await supabase
          .from("market_products")
          .upsert({
            id: product.id,
            brand_id: product.brandId,
            brand_name: product.brandName,
            name: product.name,
            description: product.description,
            price: product.price,
            category: product.category,
            image_url: mainImg,
            images: product.images || (mainImg ? [mainImg] : []),
            is_published: product.isPublished ?? true,
            in_stock: product.inStock,
            stock_quantity: product.stockQuantity,
            created_at: product.createdAt || new Date().toISOString()
          });

        if (product.variants && product.variants.length > 0) {
          for (const v of product.variants) {
            await supabase
              .from("market_product_variants")
              .upsert({
                id: v.id,
                product_id: product.id,
                size_name: v.sizeName,
                stock_quantity: v.stockQuantity,
                price_override: v.priceOverride || null
              });
          }
        }
      } catch (dbErr) {
        console.warn("[Server /api/market/products POST DB notice]:", dbErr);
      }

      return res.json({ success: true, product });
    } catch (err: any) {
      console.error("[Post Product Server Error]:", err);
      return res.status(500).json({ error: "Failed to save product" });
    }
  });

  app.get("/api/market/brands", async (req, res) => {
    try {
      const brandMap = new Map<string, any>();

      // 1. Fetch from Supabase database if available
      try {
        const { data: dbBrands, error } = await supabase
          .from("market_brands")
          .select("*")
          .order("created_at", { ascending: true });

        if (!error && Array.isArray(dbBrands) && dbBrands.length > 0) {
          dbBrands.forEach((b: any) => {
            if (b && b.id && b.name && !isMockBrand(b.id, b.name)) {
              brandMap.set(b.id, {
                id: b.id,
                userId: b.user_id,
                name: b.name,
                slug: b.slug,
                description: b.description || "",
                location: b.location || "",
                contactEmail: b.contact_email || "",
                contactPhone: b.contact_phone || "",
                isVerified: b.is_verified ?? false,
                isOrbitCollection: false,
                createdAt: b.created_at
              });
            }
          });
        }
      } catch (err) {
        console.warn("[Server /api/market/brands GET notice]:", err);
      }

      // 2. Merge local server storage (real registered brands only)
      const stored = getStoredBrands();
      stored.forEach(b => {
        if (b && b.id && b.name && !isMockBrand(b.id, b.name)) {
          brandMap.set(b.id, { ...b });
        }
      });

      return res.json({
        success: true,
        brands: Array.from(brandMap.values())
      });
    } catch (err: any) {
      console.error("[Get Brands Server Error]:", err);
      return res.status(500).json({ error: "Failed to load brands" });
    }
  });

  app.post("/api/market/brands", async (req, res) => {
    try {
      const brand = req.body;
      if (!brand || !brand.id || !brand.name) {
        return res.status(400).json({ error: "Brand id and name are required." });
      }

      saveStoredBrand(brand);

      // Attempt database upsert
      try {
        await supabase
          .from("market_brands")
          .upsert({
            id: brand.id,
            user_id: brand.userId || null,
            name: brand.name.trim(),
            slug: brand.slug || brand.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
            description: brand.description || "",
            location: brand.location || "",
            contact_email: brand.contactEmail || "",
            contact_phone: brand.contactPhone || "",
            is_verified: brand.isVerified ?? false,
            is_orbit_collection: brand.isOrbitCollection ?? (brand.name.toLowerCase().includes("orbit")),
            created_at: brand.createdAt || new Date().toISOString()
          });
      } catch (dbErr) {
        console.warn("[Server /api/market/brands POST DB notice]:", dbErr);
      }

      return res.json({ success: true, brand });
    } catch (err: any) {
      console.error("[Post Brand Server Error]:", err);
      return res.status(500).json({ error: "Failed to save brand" });
    }
  });

  app.get("/api/market/orders", async (req, res) => {
    try {
      const userId = req.query.userId as string | undefined;
      const storedOrders = getStoredOrders(userId);

      try {
        let query = supabase.from("market_orders").select("*").order("created_at", { ascending: false });
        if (userId) query = query.eq("user_id", userId);
        const { data: dbOrders, error } = await query;
        if (!error && Array.isArray(dbOrders)) {
          const map = new Map<string, any>();
          storedOrders.forEach(o => map.set(o.id, o));
          dbOrders.forEach(o => map.set(o.id, o));
          return res.json({ success: true, orders: Array.from(map.values()) });
        }
      } catch (dbErr) {}

      return res.json({ success: true, orders: storedOrders });
    } catch (err: any) {
      return res.status(500).json({ error: "Failed to load orders" });
    }
  });

  app.post("/api/market/checkout-init", async (req, res) => {
    try {
      const { items, customerName, customerEmail, customerPhone, deliveryAddress, userId } = req.body;

      if (!items || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: "Cart is empty" });
      }
      if (!customerName || !customerEmail || !customerPhone || !deliveryAddress) {
        return res.status(400).json({ error: "Customer details and delivery address are required" });
      }

      // Fetch market settings for commission and delivery fee
      let commissionRate = 0.10;
      let deliveryFee = 50.00;

      try {
        const { data: settings } = await supabase
          .from('market_settings')
          .select('*')
          .eq('id', 'default')
          .single();
        if (settings) {
          if (settings.commission_rate !== undefined) commissionRate = Number(settings.commission_rate);
          if (settings.default_delivery_fee !== undefined) deliveryFee = Number(settings.default_delivery_fee);
        }
      } catch (sErr) {
        console.warn("[Market Checkout] Using default settings:", sErr);
      }

      // 2. Authoritative Price & Inventory Verification
      let calculatedSubtotal = 0;
      const verifiedItems: any[] = [];
      const orderId = `order-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
      const orderNumber = `ORB-${Math.floor(10000 + Math.random() * 90000)}`;

      const serverProducts = getStoredProducts();

      for (const item of items) {
        const productId = item.productId;
        const variantName = item.variantName || null;
        const requestedQty = Math.max(1, parseInt(item.quantity, 10) || 1);

        let foundProduct: any = null;

        // 2a. Fetch from Supabase database first
        try {
          const { data: dbProduct, error: prodErr } = await supabase
            .from('market_products')
            .select('id, name, price, brand_id, brand_name, stock_quantity, is_published, in_stock')
            .eq('id', productId)
            .single();

          if (!prodErr && dbProduct) {
            foundProduct = dbProduct;
          }
        } catch (err) {}

        // 2b. Fallback to server persistent storage
        if (!foundProduct) {
          const localMatch = serverProducts.find((p: any) => p.id === productId);
          if (localMatch) {
            foundProduct = {
              id: localMatch.id,
              name: localMatch.name,
              price: localMatch.price,
              brand_id: localMatch.brandId || localMatch.brand_id,
              brand_name: localMatch.brandName || localMatch.brand_name,
              stock_quantity: localMatch.stockQuantity ?? 50,
              is_published: localMatch.isPublished ?? true,
              in_stock: localMatch.inStock ?? true,
              variants: localMatch.variants || []
            };
          }
        }

        // 2c. Fallback to client item payload if valid
        if (!foundProduct && item.productName && item.price) {
          foundProduct = {
            id: productId,
            name: item.productName,
            price: Number(item.price),
            brand_id: item.brandId || '',
            brand_name: item.brandName || '',
            stock_quantity: 50,
            is_published: true,
            in_stock: true,
            variants: []
          };
        }

        if (!foundProduct) {
          return res.status(400).json({ error: `Product with ID ${productId} not found` });
        }

        if (foundProduct.is_published === false) {
          return res.status(400).json({ error: `Product '${foundProduct.name}' is currently unavailable for purchase` });
        }

        let authoritativeUnitPrice = Number(foundProduct.price);
        let availableStock = Number(foundProduct.stock_quantity ?? 50);

        // Check variant if applicable
        if (variantName) {
          try {
            const { data: dbVariant } = await supabase
              .from('market_product_variants')
              .select('id, size_name, stock_quantity, price_override')
              .eq('product_id', productId)
              .eq('size_name', variantName)
              .single();

            if (dbVariant) {
              availableStock = dbVariant.stock_quantity;
              if (dbVariant.price_override !== null && dbVariant.price_override !== undefined) {
                authoritativeUnitPrice = Number(dbVariant.price_override);
              }
            }
          } catch (vErr) {}

          if (foundProduct.variants && Array.isArray(foundProduct.variants)) {
            const vMatch = foundProduct.variants.find((v: any) => v.sizeName === variantName || v.size_name === variantName);
            if (vMatch) {
              availableStock = vMatch.stockQuantity ?? vMatch.stock_quantity ?? availableStock;
              if (vMatch.priceOverride) authoritativeUnitPrice = Number(vMatch.priceOverride);
            }
          }
        }

        const itemTotal = Number((authoritativeUnitPrice * requestedQty).toFixed(2));
        calculatedSubtotal += itemTotal;

        verifiedItems.push({
          id: `item-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
          order_id: orderId,
          product_id: foundProduct.id,
          brand_id: foundProduct.brand_id,
          seller_id: item.sellerId || null,
          product_name: foundProduct.name,
          brand_name: foundProduct.brand_name || 'Creator X Collection',
          variant_name: variantName,
          quantity: requestedQty,
          unit_price: authoritativeUnitPrice,
          total_price: itemTotal
        });
      }

      calculatedSubtotal = Number(calculatedSubtotal.toFixed(2));
      const commissionAmount = Number((calculatedSubtotal * commissionRate).toFixed(2));
      const sellerPayoutAmount = Number((calculatedSubtotal - commissionAmount).toFixed(2));
      const total = Number((calculatedSubtotal + deliveryFee).toFixed(2));

      const orderRecord = {
        id: orderId,
        order_number: orderNumber,
        user_id: userId || null,
        customer_name: customerName,
        customer_email: customerEmail,
        customer_phone: customerPhone,
        delivery_address: deliveryAddress,
        subtotal: calculatedSubtotal,
        delivery_fee: deliveryFee,
        commission_rate: commissionRate,
        commission_amount: commissionAmount,
        seller_payout_amount: sellerPayoutAmount,
        total: total,
        payment_status: "Pending",
        order_status: "Pending Payment",
        items: verifiedItems,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };

      // Save order to server storage
      saveStoredOrder(orderRecord);

      // Persist order in Supabase with strict Pending state
      try {
        const { error: orderError } = await supabase
          .from('market_orders')
          .upsert({
            id: orderId,
            order_number: orderNumber,
            user_id: userId || null,
            customer_name: customerName,
            customer_email: customerEmail,
            customer_phone: customerPhone,
            delivery_address: deliveryAddress,
            subtotal: calculatedSubtotal,
            delivery_fee: deliveryFee,
            commission_rate: commissionRate,
            commission_amount: commissionAmount,
            seller_payout_amount: sellerPayoutAmount,
            total: total,
            payment_status: "Pending",
            order_status: "Pending Payment",
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          });

        if (orderError) {
          console.warn("[Market Checkout] Supabase order upsert notice:", orderError);
        }

        if (verifiedItems.length > 0) {
          const { error: itemsError } = await supabase
            .from('market_order_items')
            .upsert(verifiedItems);
          if (itemsError) {
            console.warn("[Market Checkout] Supabase items upsert notice:", itemsError);
          }
        }
      } catch (dbErr) {
        console.warn("[Market Checkout] Database persistence fallback:", dbErr);
      }

      console.log(`[Market Checkout Init] Order ${orderNumber} created. Subtotal: R${calculatedSubtotal}, Total: R${total}`);

      // Construct server-authoritative PayFast payload
      const merchantId = process.env.PAYFAST_MERCHANT_ID?.trim();
      const merchantKey = process.env.PAYFAST_MERCHANT_KEY?.trim();
      const passphrase = process.env.PAYFAST_PASSPHRASE || "";

      if (!merchantId || !merchantKey) {
        return res.status(503).json({
          error: "Payment gateway is not configured on the server. Set PAYFAST_MERCHANT_ID and PAYFAST_MERCHANT_KEY."
        });
      }

      const host = req.get('host');
      const protocol = req.headers['x-forwarded-proto'] || req.protocol;
      const origin = process.env.PUBLIC_SITE_URL || process.env.APP_URL || (host ? `${protocol}://${host}` : PRIMARY_PRODUCTION_ORIGIN);

      const returnUrl = `${origin}?payment_success=true&plan=market-order&order_id=${orderId}&order_number=${orderNumber}`;
      const cancelUrl = `${origin}?payment_cancelled=true&plan=market-order&order_id=${orderId}`;
      const notifyUrl = `${origin}/api/payfast/notify`;

      const nameParts = (customerName || "Creator Customer").split(" ");
      const nameFirst = nameParts[0] || "Creator";
      const nameLast = nameParts.slice(1).join(" ") || "Customer";

      const pfData: Record<string, string> = {
        merchant_id: merchantId,
        merchant_key: merchantKey,
        return_url: returnUrl,
        cancel_url: cancelUrl,
        notify_url: notifyUrl,
        name_first: nameFirst,
        name_last: nameLast,
        email_address: customerEmail,
        cell_number: customerPhone,
        m_payment_id: orderId,
        amount: total.toFixed(2),
        item_name: `Creator X Market Order ${orderNumber}`,
        item_description: `Order ${orderNumber} with ${verifiedItems.length} item(s)`,
        custom_str1: "market-order",
        custom_str2: orderId,
        custom_str3: orderNumber
      };

      const { signature } = generatePayfastSignature(pfData, passphrase);
      pfData.signature = signature;

      const isSandbox = merchantId === "10000100" || process.env.PAYFAST_SANDBOX === "true";
      const checkoutBaseUrl = isSandbox 
        ? "https://sandbox.payfast.co.za/eng/process" 
        : "https://www.payfast.co.za/eng/process";

      res.json({
        success: true,
        orderId,
        orderNumber,
        order: orderRecord,
        subtotal: calculatedSubtotal,
        deliveryFee,
        commissionRate,
        commissionAmount,
        sellerPayoutAmount,
        total,
        items: verifiedItems,
        payfastEndpoint: checkoutBaseUrl,
        payfast: pfData
      });
    } catch (err: any) {
      console.error("[Market Checkout Init Error]:", err);
      res.status(500).json({ error: err.message || "Failed to initialize market checkout" });
    }
  });

  app.post("/api/market/complete-order", async (req, res) => {
    try {
      const { orderId, paymentId } = req.body;
      if (!orderId) {
        return res.status(400).json({ error: "Order ID is required" });
      }

      console.log(`[Market Complete Order] Marking order ${orderId} as paid...`);

      const { error } = await supabase
        .from('market_orders')
        .update({
          payment_status: "Paid",
          order_status: "PAID",
          payment_id: paymentId || `PF-${Date.now()}`,
          updated_at: new Date().toISOString()
        })
        .or(`id.eq.${orderId},order_number.eq.${orderId}`);

      if (error) {
        console.warn("[Market Complete Order] Supabase update notice:", error);
      }

      // Deduct inventory
      try {
        const { data: items } = await supabase
          .from('market_order_items')
          .select('*')
          .eq('order_id', orderId);

        if (items && items.length > 0) {
          for (const item of items) {
            if (item.variant_name) {
              const { data: variant } = await supabase
                .from('market_product_variants')
                .select('id, stock_quantity')
                .eq('product_id', item.product_id)
                .eq('size_name', item.variant_name)
                .single();

              if (variant) {
                const newStock = Math.max(0, (variant.stock_quantity || 0) - item.quantity);
                await supabase
                  .from('market_product_variants')
                  .update({ stock_quantity: newStock })
                  .eq('id', variant.id);
              }
            }

            const { data: product } = await supabase
              .from('market_products')
              .select('id, stock_quantity')
              .eq('id', item.product_id)
              .single();

            if (product) {
              const newTotalStock = Math.max(0, (product.stock_quantity || 0) - item.quantity);
              await supabase
                .from('market_products')
                .update({
                  stock_quantity: newTotalStock,
                  in_stock: newTotalStock > 0
                })
                .eq('id', product.id);
            }
          }
        }
      } catch (invErr) {
        console.warn("[Market Complete Order] Error updating inventory:", invErr);
      }

      res.json({ success: true, message: "Order payment confirmed." });
    } catch (err: any) {
      console.error("[Market Complete Order Error]:", err);
      res.status(500).json({ error: err.message || "Failed to complete order" });
    }
  });

  // =========================================================================
  // CREATOR X REWARDS & SHOWDOWN QUIZZES (SERVER-SIDE VALIDATION & ANTI-FRAUD)
  // Compliant with Google Publisher Policies (Non-monetary credits, no fake ad-rewards)
  // =========================================================================

  const QUIZ_QUESTION_BANK = [
    {
      id: "q-prompt-ptcfc",
      question: "According to Creator X's PTCFC creative prompt framework, what does the 'C' stand for?",
      options: ["Currency", "Context", "Complexity", "Compilation"],
      correctIndex: 1,
      explanation: "PTCFC stands for Persona, Task, Context, Format, and Constraints."
    },
    {
      id: "q-popia-spi",
      question: "Under South Africa's POPIA Act, which of the following is considered Special Personal Information (SPI)?",
      options: ["A company registered name", "Biometric and health data", "Work email address", "Public LinkedIn URL"],
      correctIndex: 1,
      explanation: "Under Section 26 of POPIA, biometric, health, and religious information is protected as Special Personal Information."
    },
    {
      id: "q-ats-formatting",
      question: "What is the recommended layout for Applicant Tracking System (ATS) CV compatibility?",
      options: ["Multi-column table with graphical skill meters", "Clean single-column typography with linear standard headings", "Embedded canvas graphic", "Two-column frame with floating text boxes"],
      correctIndex: 1,
      explanation: "Modern ATS parsers process single-column linear text with highest accuracy without dropped tokens."
    },
    {
      id: "q-ai-hallucination",
      question: "Why do large language models generate hallucinations or synthetic citations?",
      options: ["They query a corrupted legal database", "They are statistical next-token prediction engines, not static truth databases", "They only search social media", "They purposefully alter court numbers"],
      correctIndex: 1,
      explanation: "LLMs predict the most probable linguistic tokens based on training distributions rather than querying verified real-time records."
    },
    {
      id: "q-star-method",
      question: "In professional CV drafting, what does the STAR methodology stand for?",
      options: ["Start, Track, Act, Report", "Situation, Task, Action, Result", "Scope, Target, Analysis, Review", "Strategy, Timing, Authority, Revenue"],
      correctIndex: 1,
      explanation: "STAR (Situation, Task, Action, Result) transforms passive duty lists into measurable achievement bullets."
    },
    {
      id: "q-popia-fines",
      question: "What is the maximum statutory administrative fine under Section 107 of South Africa's POPIA for unlawful data breaches?",
      options: ["Up to R500,000", "Up to R2 million", "Up to R10 million", "Up to R50 million"],
      correctIndex: 2,
      explanation: "Under Section 107 of POPIA, administrative fines can reach up to R10 million."
    },
    {
      id: "q-whatsapp-commerce",
      question: "When automating customer replies for a small business on WhatsApp, what is a key best practice?",
      options: ["Never state prices upfront", "Standardize transparent FAQ replies covering pricing, deposit policies, and turnaround time", "Send 20-page PDF catalogs to cold inquiries", "Require phone calls for all inquiries"],
      correctIndex: 1,
      explanation: "Clear, prompt answers with verified pricing and deposit guidelines significantly increase conversion and trust."
    }
  ];

  // In-memory anti-replay and rate limiting store
  const activeQuizSessions = new Map<string, { userId: string; questionIds: string[]; expiresAt: number }>();
  const userQuizCooldowns = new Map<string, number>();

  // Endpoint 1: Fetch randomized quiz questions (answers stripped!)
  app.get("/api/rewards/quiz/questions", async (req, res) => {
    try {
      const userId = (req.query.userId as string) || (req.headers["x-user-id"] as string);
      if (!userId) {
        return res.status(400).json({ error: "User ID is required." });
      }

      // Check anti-spam cooldown (e.g., 5 minutes between attempts if failed, 12 hours if completed)
      const lastAttempt = userQuizCooldowns.get(userId);
      const now = Date.now();
      if (lastAttempt && now - lastAttempt < 3 * 60 * 1000) {
        const waitSec = Math.ceil((3 * 60 * 1000 - (now - lastAttempt)) / 1000);
        return res.status(429).json({ 
          error: `Please wait ${waitSec} seconds before starting a new Showdown Quiz session.` 
        });
      }

      // Check referral qualification: count verified referrals
      let verifiedCount = 0;
      try {
        const { count, error } = await supabase
          .from('referrals')
          .select('*', { count: 'exact', head: true })
          .eq('referrer_id', userId);
        if (!error && typeof count === 'number') {
          verifiedCount = count;
        }
      } catch (err) {
        console.warn("[Quiz Auth] Supabase count notice:", err);
      }

      // Also check user's plan
      let isPro = false;
      try {
        const { data: profile } = await supabase
          .from('profiles')
          .select('plan, subscription_status')
          .eq('id', userId)
          .single();
        if (profile && (profile.plan === 'pro' || (profile.subscription_status && profile.subscription_status.startsWith('pro')))) {
          isPro = true;
        }
      } catch (e) {}

      // Qualified if >= 4 verified referrals or already Pro
      const isQualified = verifiedCount >= 4 || isPro;
      if (!isQualified) {
        return res.status(403).json({
          error: "Showdown Quiz is locked. You need 4 verified account referrals or Creator X Pro to unlock.",
          verifiedCount,
          required: 4
        });
      }

      // Shuffle and pick 5 questions
      const shuffled = [...QUIZ_QUESTION_BANK].sort(() => 0.5 - Math.random()).slice(0, 5);
      const sessionId = `qsess_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

      activeQuizSessions.set(sessionId, {
        userId,
        questionIds: shuffled.map(q => q.id),
        expiresAt: now + 15 * 60 * 1000 // 15 min expiry
      });

      // Strip correct answers before sending to client!
      const sanitizedQuestions = shuffled.map(q => ({
        id: q.id,
        question: q.question,
        options: q.options
      }));

      return res.json({
        sessionId,
        questions: sanitizedQuestions,
        passThresholdPercentage: 80,
        rewardCreditsPerPass: 20
      });
    } catch (err: any) {
      console.error("[Quiz Questions Error]:", err);
      res.status(500).json({ error: "Failed to generate quiz questions." });
    }
  });

  // Endpoint 2: Submit answers and validate server-side
  app.post("/api/rewards/quiz/submit", async (req, res) => {
    try {
      const { userId, sessionId, answers } = req.body || {};
      if (!userId || !sessionId || !answers || typeof answers !== 'object') {
        return res.status(400).json({ error: "Invalid submission payload." });
      }

      const session = activeQuizSessions.get(sessionId);
      if (!session) {
        return res.status(400).json({ error: "Invalid or expired quiz session. Please restart the quiz." });
      }

      if (session.userId !== userId) {
        return res.status(403).json({ error: "User mismatch on session." });
      }

      if (Date.now() > session.expiresAt) {
        activeQuizSessions.delete(sessionId);
        return res.status(400).json({ error: "Quiz session expired. Please start a new session." });
      }

      // Invalidate session immediately to prevent replaying
      activeQuizSessions.delete(sessionId);
      userQuizCooldowns.set(userId, Date.now());

      // Evaluate score server-side
      let correctCount = 0;
      const breakdown = session.questionIds.map(qId => {
        const questionData = QUIZ_QUESTION_BANK.find(q => q.id === qId);
        if (!questionData) return { id: qId, correct: false };

        const userAnswer = answers[qId];
        const isCorrect = userAnswer === questionData.correctIndex;
        if (isCorrect) correctCount++;

        return {
          id: qId,
          question: questionData.question,
          isCorrect,
          correctAnswer: questionData.options[questionData.correctIndex],
          explanation: questionData.explanation
        };
      });

      const totalQuestions = session.questionIds.length;
      const scorePercentage = Math.round((correctCount / totalQuestions) * 100);
      const passed = scorePercentage >= 80;
      const creditsEarned = passed ? 20 : 0;

      // If passed, credit user's account safely in Supabase
      let updatedTotalCredits = 0;
      if (passed) {
        try {
          const { data: balanceRecord } = await supabase
            .from('reward_balances')
            .select('*')
            .eq('user_id', userId)
            .single();

          const prevCredits = balanceRecord?.total_earnings || 0;
          updatedTotalCredits = Number(prevCredits) + creditsEarned;

          await supabase
            .from('reward_balances')
            .upsert({
              user_id: userId,
              total_earnings: updatedTotalCredits,
              monthly_earnings: (balanceRecord?.monthly_earnings || 0) + creditsEarned,
              updated_at: new Date().toISOString()
            });

          // Insert audit log
          await supabase.from('audit_logs').insert({
            user_id: userId,
            action: 'SHOWDOWN_QUIZ_COMPLETED',
            details: {
              sessionId,
              scorePercentage,
              passed,
              creditsEarned,
              newBalance: updatedTotalCredits
            },
            created_at: new Date().toISOString()
          });
        } catch (dbErr) {
          console.warn("[Quiz Submit] Database update notice:", dbErr);
        }
      }

      return res.json({
        success: true,
        passed,
        score: correctCount,
        totalQuestions,
        scorePercentage,
        creditsEarned,
        newBalance: updatedTotalCredits,
        breakdown,
        message: passed 
          ? `Congratulations! You scored ${scorePercentage}% and earned 20 Creator X Credits.`
          : `You scored ${scorePercentage}%. 80% is required to earn credits. Review the explanations and try again!`
      });

    } catch (err: any) {
      console.error("[Quiz Submit Error]:", err);
      res.status(500).json({ error: "Failed to evaluate quiz submission." });
    }
  });

  // Endpoint 3: Redeem accumulated Creator X Credits for Creator X Pro subscription
  app.post("/api/rewards/redeem-pro", async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      const bearerToken = authHeader && authHeader.startsWith("Bearer ") ? authHeader.substring(7).trim() : "";
      if (!bearerToken) {
        return res.status(401).json({ error: "Authentication required to redeem credits." });
      }
      const { data: authData, error: authErr } = await supabase.auth.getUser(bearerToken).catch(() => ({ data: { user: null }, error: true }));
      const authenticatedUid = !authErr && authData?.user?.id ? authData.user.id : null;
      if (!authenticatedUid) {
        return res.status(401).json({ error: "Invalid or expired user session." });
      }

      const { userId } = req.body || {};
      if (userId && userId !== authenticatedUid) {
        return res.status(403).json({ error: "Forbidden: cannot redeem credits for another user." });
      }
      const targetUserId = authenticatedUid;

      const PRO_REDEMPTION_COST = 100; // 100 Creator X Credits = 1 Month Creator X Pro

      // Check balance in Supabase
      const { data: balanceRecord, error: balErr } = await supabase
        .from('reward_balances')
        .select('*')
        .eq('user_id', targetUserId)
        .single();

      const currentCredits = Number(balanceRecord?.total_earnings || 0);

      if (currentCredits < PRO_REDEMPTION_COST) {
        return res.status(400).json({
          error: `Insufficient Creator X Credits. You have ${currentCredits} credits, but ${PRO_REDEMPTION_COST} credits are required to redeem 1 Month of Creator X Pro.`
        });
      }

      const nextCredits = currentCredits - PRO_REDEMPTION_COST;

      // 1. Deduct credits
      await supabase
        .from('reward_balances')
        .update({
          total_earnings: nextCredits,
          updated_at: new Date().toISOString()
        })
        .eq('user_id', targetUserId);

      // 2. Upgrade user profile to Creator X Pro
      const expiryDate = new Date();
      expiryDate.setDate(expiryDate.getDate() + 30);

      await supabase
        .from('profiles')
        .update({
          plan: 'pro',
          subscription_status: 'pro_monthly',
          subscription_end: expiryDate.toISOString(),
          updated_at: new Date().toISOString()
        })
        .eq('id', targetUserId);

      // 3. Insert audit log
      await supabase.from('audit_logs').insert({
        user_id: targetUserId,
        action: 'CREDITS_REDEEMED_FOR_PRO',
        details: {
          creditsSpent: PRO_REDEMPTION_COST,
          remainingCredits: nextCredits,
          newPlan: 'pro',
          expiryDate: expiryDate.toISOString()
        },
        created_at: new Date().toISOString()
      });

      return res.json({
        success: true,
        message: "Successfully redeemed 100 Creator X Credits for 1 Month of Creator X Pro!",
        remainingCredits: nextCredits,
        plan: "pro",
        subscriptionEnd: expiryDate.toISOString()
      });

    } catch (err: any) {
      console.error("[Redeem Pro Error]:", err);
      res.status(500).json({ error: err.message || "Failed to redeem credits for Pro." });
    }
  });

  // =========================================================================
  // CREATOR X ARENA: PERSISTENT 1-VOTE-PER-COMPETITION BACKEND
  // =========================================================================
  const ARENA_VOTES_FILE = path.join(process.cwd(), "data", "arena_votes.json");
  const ARENA_COUNTS_FILE = path.join(process.cwd(), "data", "arena_entry_counts.json");

  function readArenaCounts(): Record<string, number> {
    try {
      if (fs.existsSync(ARENA_COUNTS_FILE)) {
        const raw = fs.readFileSync(ARENA_COUNTS_FILE, "utf-8");
        return JSON.parse(raw);
      }
    } catch (e) {
      console.warn("[Arena Counts] Error reading counts file:", e);
    }
    return {};
  }

  function saveArenaCounts(data: Record<string, number>) {
    try {
      const dir = path.dirname(ARENA_COUNTS_FILE);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(ARENA_COUNTS_FILE, JSON.stringify(data, null, 2), "utf-8");
    } catch (e) {
      console.error("[Arena Counts] Error saving counts file:", e);
    }
  }

  async function resolveArenaVoterIdentity(req: express.Request): Promise<{ voterKey: string; verifiedUid: string | null }> {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith("Bearer ")) {
      const token = authHeader.substring(7).trim();
      const verifiedLocal = verifyUserSessionToken(token);
      if (verifiedLocal?.uid) {
        return { voterKey: verifiedLocal.uid, verifiedUid: verifiedLocal.uid };
      }
      if (token.length > 20 && (await checkSupabaseReachable())) {
        try {
          const { data: { user }, error } = await supabase.auth.getUser(token);
          if (!error && user?.id) {
            return { voterKey: user.id, verifiedUid: user.id };
          }
        } catch {
          // fallback to guest identity below
        }
      }
    }

    const rawGuest =
      (typeof req.headers["x-guest-id"] === "string" ? req.headers["x-guest-id"].trim() : "") ||
      (typeof req.query.userId === "string" ? req.query.userId.trim() : "") ||
      (typeof req.body?.guestId === "string" ? req.body.guestId.trim() : "") ||
      (typeof req.body?.userId === "string" ? req.body.userId.trim() : "");

    const forwarded = (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() || req.socket.remoteAddress || "local";
    const ipHash = crypto.createHash("sha256").update(forwarded).digest("hex").slice(0, 12);
    const cleanGuest = rawGuest.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);

    if (cleanGuest && cleanGuest !== "guest_user" && !cleanGuest.startsWith("user-creator-me")) {
      return { voterKey: cleanGuest, verifiedUid: null };
    }
    return { voterKey: `guest_${ipHash}`, verifiedUid: null };
  }

  // GET /api/arena/votes
  app.get("/api/arena/votes", async (req, res) => {
    try {
      const { voterKey, verifiedUid } = await resolveArenaVoterIdentity(req);
      const userVotesMap: Record<string, string> = {};

      if (verifiedUid && (await checkSupabaseReachable())) {
        try {
          const { data: dbVotes, error: dbErr } = await supabase
            .from("competition_votes")
            .select("competition_id, entry_id")
            .or(`voter_id.eq.${verifiedUid},user_id.eq.${verifiedUid}`);

          if (!dbErr && dbVotes && Array.isArray(dbVotes)) {
            dbVotes.forEach(row => {
              if (row.competition_id && row.entry_id) {
                userVotesMap[row.competition_id] = row.entry_id;
              }
            });
          }
        } catch {}
      }

      return res.json({
        success: true,
        userId: verifiedUid || voterKey,
        votes: userVotesMap
      });
    } catch (err: any) {
      console.error("[Arena Get Votes Error]:", err);
      res.status(500).json({ success: false, error: "Could not load votes." });
    }
  });

  // GET /api/arena/entry-counts
  app.get("/api/arena/entry-counts", async (_req, res) => {
    try {
      const counts: Record<string, number> = {};
      if (await checkSupabaseReachable()) {
        try {
          const { data } = await supabase
            .from("competition_entries")
            .select("id, votes_count");
          if (Array.isArray(data)) {
            for (const row of data) {
              if (row.id) counts[row.id] = Number(row.votes_count || 0);
            }
          }
        } catch {}
      }
      return res.json({
        success: true,
        counts
      });
    } catch (err: any) {
      console.error("[Arena Get Counts Error]:", err);
      res.status(500).json({ success: false, error: "Could not load vote counts." });
    }
  });

  // GET /api/arena/competitions - Genuine non-sample competitions from Supabase only
  app.get("/api/arena/competitions", async (_req, res) => {
    try {
      const reachable = await checkSupabaseReachable();
      if (!reachable) {
        return res.json({ success: true, competitions: [] });
      }
      const { data, error } = await supabase
        .from("competitions")
        .select("*")
        .eq("is_sample", false)
        .in("status", ["upcoming", "live", "completed", "ended"])
        .order("created_at", { ascending: false });

      if (error || !Array.isArray(data)) {
        return res.json({ success: true, competitions: [] });
      }

      const competitions = data.map((row: any) => ({
        id: row.id,
        slug: row.slug || row.id,
        title: row.title || "",
        subtitle: row.subtitle || "",
        category: row.category || "general",
        status: row.status === "ended" ? "completed" : (row.status || "upcoming"),
        description: row.description || "",
        coverImage: row.cover_image || "/og-creatorx.svg",
        startDate: row.start_date || "",
        endDate: row.end_date || "",
        eligibility: row.eligibility || "",
        rules: Array.isArray(row.rules) ? row.rules : [],
        judgingCriteria: Array.isArray(row.judging_criteria) ? row.judging_criteria : [],
        prizePool: row.prize_pool || "",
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
  });

  // POST /api/arena/vote - AUTHENTICATED, 1 VOTE PER USER PER COMPETITION, NO SELF-VOTING
  app.post("/api/arena/vote", async (req, res) => {
    try {
      const { competitionId, entryId } = req.body || {};

      if (!competitionId || !entryId || typeof competitionId !== "string" || typeof entryId !== "string") {
        return res.status(400).json({
          success: false,
          error: "competitionId and entryId are required."
        });
      }

      const { verifiedUid } = await resolveArenaVoterIdentity(req);
      if (!verifiedUid) {
        return res.status(401).json({
          success: false,
          code: "AUTH_REQUIRED",
          error: "Sign in or create an account to vote in Creator X Arena."
        });
      }

      const reachable = await checkSupabaseReachable();
      if (!reachable) {
        return res.status(503).json({
          success: false,
          error: "Arena voting database service is not configured."
        });
      }

      const { data: targetEntry } = await supabase
        .from("competition_entries")
        .select("id, creator_id, competition_id, votes_count")
        .eq("id", entryId)
        .maybeSingle();

      if (!targetEntry) {
        return res.status(404).json({
          success: false,
          error: "Competition entry not found."
        });
      }

      if (targetEntry.competition_id && targetEntry.competition_id !== competitionId) {
        return res.status(400).json({
          success: false,
          error: "This entry does not belong to the specified competition."
        });
      }

      if (targetEntry.creator_id && targetEntry.creator_id === verifiedUid) {
        return res.status(403).json({
          success: false,
          error: "You cannot vote for your own entry."
        });
      }

      const { data: dbExisting } = await supabase
        .from("competition_votes")
        .select("entry_id")
        .eq("competition_id", competitionId)
        .or(`voter_id.eq.${verifiedUid},user_id.eq.${verifiedUid}`)
        .maybeSingle();

      if (dbExisting && dbExisting.entry_id) {
        return res.status(409).json({
          success: false,
          error: "You have already cast your vote in this competition. Only 1 vote per competition is allowed.",
          votedEntryId: dbExisting.entry_id,
          competitionId
        });
      }

      const { error: insertErr } = await supabase.from("competition_votes").insert({
        id: `vote_${competitionId}_${verifiedUid}`,
        voter_id: verifiedUid,
        user_id: verifiedUid,
        competition_id: competitionId,
        entry_id: entryId,
        vote_type: "up",
        created_at: new Date().toISOString()
      });

      if (insertErr) {
        return res.status(409).json({
          success: false,
          error: "Vote already recorded for this competition.",
          competitionId
        });
      }

      const nextTotal = Math.max(0, Number(targetEntry.votes_count || 0)) + 1;
      await supabase
        .from("competition_entries")
        .update({ votes_count: nextTotal })
        .eq("id", entryId);

      return res.json({
        success: true,
        message: "Vote cast successfully!",
        competitionId,
        entryId,
        totalVotes: nextTotal
      });

    } catch (err: any) {
      console.error("[Arena Cast Vote Error]:", err);
      res.status(500).json({ success: false, error: "Could not record vote." });
    }
  });

  const hasDist = fs.existsSync(path.join(distPath, "index.html"));
  
  // Explicitly check for production mode (do not let the existence of dist force production in dev)
  const isProduction = process.env.NODE_ENV === "production";

  console.log("=== SERVER STARTUP LOGS ===");
  console.log(`process.cwd(): ${process.cwd()}`);
  console.log(`__dirname: ${typeof __dirname !== 'undefined' ? __dirname : 'undefined'}`);
  console.log(`Resolved distPath: ${distPath}`);
  console.log(`index.html exists at distPath: ${hasDist}`);
  console.log(`NODE_ENV: ${process.env.NODE_ENV}`);
  console.log(`isProduction flag: ${isProduction}`);
  console.log("===========================");

  const httpServer = http.createServer(app);

  const ROUTE_META_MAP: Record<string, { title: string; description: string }> = {
    "/": {
      title: "Creator X | Short-Form Video Platform & Live Creator Arena",
      description: "Watch trending short videos, discover emerging creators, and vote in live Creator X Arena tournaments."
    },
    "/community": {
      title: "Creator Community | Creator X",
      description: "Explore comedy, music, dance, and talent creators across the Creator X community."
    },
    "/discover": {
      title: "Creator Community | Creator X",
      description: "Explore comedy, music, dance, and talent creators across the Creator X community."
    },
    "/search": {
      title: "Search Creators & Videos | Creator X",
      description: "Search Creator X for trending videos, rising creators, music sounds, and live Arena competitions."
    },
    "/arena": {
      title: "Arena Competitions & Leaderboards | Creator X",
      description: "Compete and cast your verified vote in official Creator X Arena competitions."
    },
    "/campaigns": {
      title: "Brand Campaigns | Creator X",
      description: "Discover brand campaigns, review requirements, apply for slots, and track verified earnings on Creator X."
    },
    "/brand-campaigns": {
      title: "Brand Campaigns | Creator X",
      description: "Discover brand campaigns, review requirements, apply for slots, and track verified earnings on Creator X."
    },
    "/mobile": {
      title: "Creator X Mobile | Affordable Mobile Data",
      description: "Purchase affordable South African mobile data bundles for MTN, Vodacom, Cell C, and Telkom directly through Creator X."
    },
    "/creator-x-mobile": {
      title: "Creator X Mobile | Affordable Mobile Data",
      description: "Purchase affordable South African mobile data bundles for MTN, Vodacom, Cell C, and Telkom directly through Creator X."
    },
    "/create": {
      title: "Create Video | Creator X",
      description: "Record or upload short-form videos and submit entries to live Creator X Arena tournaments."
    },
    "/inbox": {
      title: "Inbox & Direct Messages | Creator X",
      description: "Connect and collaborate directly with creators on Creator X."
    },
    "/profile": {
      title: "Creator Profile | Creator X",
      description: "Manage your Creator X profile, published videos, saved clips, drafts, and creator analytics."
    },
    "/guides": {
      title: "Creator Handbook & Guides | Creator X",
      description: "Read Creator X editorial tutorials on mobile filming, audio mixing, copyright clarity, Arena fair play, monetization milestones, and creator privacy."
    },
    "/about": {
      title: "About Creator X | Short-Form Video & Competition Platform",
      description: "Learn how Creator X empowers creators to publish short videos, compete in fair Arena tournaments, and grow their audience."
    },
    "/contact": {
      title: "Contact Creator X | Support & Inquiries",
      description: "Reach the Creator X support, verification, copyright, and privacy team."
    },
    "/privacy": {
      title: "Privacy Policy | Creator X",
      description: "Read how Creator X collects, protects, and handles personal data, POPIA rights, and advertising cookies."
    },
    "/terms": {
      title: "Terms & Conditions | Creator X",
      description: "Review Creator X platform terms, content licensing, fair Arena voting rules, and community standards."
    },
    "/guidelines": {
      title: "Community Guidelines | Creator X",
      description: "Review Creator X community safety standards, originality rules, Arena integrity, and audio attribution policies."
    },
    "/community-guidelines": {
      title: "Community Guidelines | Creator X",
      description: "Review Creator X community safety standards, originality rules, Arena integrity, and audio attribution policies."
    },
    "/copyright": {
      title: "Copyright & IP Policy | Creator X",
      description: "Learn how Creator X protects intellectual property, moderates original music uploads, and processes takedown notices."
    },
    "/reporting": {
      title: "Content Reporting & Removal | Creator X",
      description: "Report inappropriate videos, comments, harassment, vote manipulation, or copyright issues on Creator X."
    },
    "/content-removal": {
      title: "Content Reporting & Removal | Creator X",
      description: "Report inappropriate videos, comments, harassment, vote manipulation, or copyright issues on Creator X."
    },
    "/cookies": {
      title: "Cookie & Advertising Policy | Creator X",
      description: "Understand essential cookies, Google AdSense advertising cookies, and how to manage personalization preferences on Creator X."
    },
    ...Object.fromEntries(
      CREATOR_GUIDES.map((g) => [
        `/guides/${g.slug}`,
        {
          title: `${g.title} | Creator X Handbook`,
          description: g.description
        }
      ])
    )
  };

  const AUTH_AND_ALIAS_SPA_ROUTES = new Set([
    "/index.html",
    "/home",
    "/feed",
    "/for-you",
    "/foryou",
    "/following",
    "/live",
    "/explore",
    "/upload",
    "/camera",
    "/competitions",
    "/tournaments",
    "/campaigns",
    "/brand-campaigns",
    "/mobile",
    "/creator-x-mobile",
    "/messages",
    "/chats",
    "/direct",
    "/dm",
    "/notifications",
    "/activity",
    "/me",
    "/settings",
    "/settings/privacy",
    "/account",
    "/privacy-settings",
    "/wallet",
    "/earnings",
    "/monetization",
    "/rewards",
    "/payouts",
    "/analytics",
    "/studio",
    "/creator-studio",
    "/dashboard",
    "/login",
    "/signin",
    "/signup",
    "/register",
    "/forgot-password",
    "/reset-password",
    "/auth",
    "/auth/callback",
    "/auth/confirm",
    "/auth/verify",
    "/payment-success",
    "/payment-failed"
  ]);

  const PRIVATE_ACCOUNT_SPA_ROUTES = new Set<string>(NOINDEX_SPA_ROUTES);

  const STATIC_ASSET_EXT_RE = /\.(?:js|mjs|cjs|css|map|svg|png|jpg|jpeg|webp|gif|ico|json|xml|txt|html?|woff2?|ttf|eot|mp4|webm|mov|mp3|wav|ogg|m4a|pdf|zip|gz|tar)$/i;

  function normalizeSpaPath(reqPath: string): string {
    const clean = (reqPath || "/").split("?")[0].split("#")[0].replace(/\/+$/, "").toLowerCase() || "/";
    return clean === "/index.html" ? "/" : clean;
  }

  function isKnownSpaRoute(reqPath: string): boolean {
    const cleanPath = normalizeSpaPath(reqPath);
    if (ROUTE_META_MAP[cleanPath]) return true;
    if (AUTH_AND_ALIAS_SPA_ROUTES.has(cleanPath)) return true;
    if (cleanPath.startsWith("/arena/") && cleanPath.length > "/arena/".length) return true;
    if (cleanPath.startsWith("/@") && cleanPath.length > 2) return true;
    if (
      cleanPath.startsWith("/u/") ||
      cleanPath.startsWith("/user/") ||
      cleanPath.startsWith("/creator/") ||
      cleanPath.startsWith("/creators/") ||
      cleanPath.startsWith("/profile/")
    ) {
      return cleanPath.split("/").filter(Boolean).length >= 2;
    }
    if (
      cleanPath.startsWith("/video/") ||
      cleanPath.startsWith("/watch/") ||
      cleanPath.startsWith("/v/") ||
      cleanPath.startsWith("/post/")
    ) {
      return cleanPath.split("/").filter(Boolean).length >= 2;
    }
    return false;
  }

  function extractVideoRouteId(reqPath: string): string | null {
    const rawClean = (reqPath || "/").split("?")[0].split("#")[0].replace(/\/+$/, "") || "/";
    const lower = rawClean.toLowerCase();
    for (const prefix of ["/video/", "/watch/", "/v/", "/post/"]) {
      if (lower.startsWith(prefix) && rawClean.length > prefix.length) {
        try {
          const id = decodeURIComponent(rawClean.slice(prefix.length).split("/")[0]).trim();
          return id && id.length <= 160 ? id : null;
        } catch {
          return null;
        }
      }
    }
    return null;
  }

  interface SsrPublicVideoMeta {
    id: string;
    title: string;
    description: string;
    imageUrl?: string;
    creatorUsername?: string;
    video?: Record<string, any>;
  }

  async function lookupPublicVideoForSsr(
    videoId: string
  ): Promise<
    | { status: "found"; video: SsrPublicVideoMeta }
    | { status: "not_found" }
    | { status: "unreachable" }
  > {
    if (!isSupabaseConfigured || !supabaseUrl || !supabaseAnonKey || !videoId) {
      return { status: "unreachable" };
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const endpoint =
        `${supabaseUrl}/rest/v1/creator_videos` +
        `?id=eq.${encodeURIComponent(videoId)}` +
        `&visibility=eq.public` +
        `&is_sample=eq.false` +
        `&select=*&limit=1`;
      const resp = await fetch(endpoint, {
        method: "GET",
        headers: {
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`,
          Accept: "application/json"
        },
        signal: controller.signal
      });
      if (!resp.ok) {
        return { status: "unreachable" };
      }
      const rows = await resp.json();
      if (!Array.isArray(rows) || rows.length === 0) {
        return { status: "not_found" };
      }
      const row = rows[0];
      if (!row || row.visibility !== "public" || row.is_sample === true) {
        return { status: "not_found" };
      }
      const caption = String(row.caption || "").replace(/\s+/g, " ").trim();
      const shortCap = caption.length > 60 ? `${caption.slice(0, 57).trimEnd()}...` : caption;
      const username = String(row.creator_username || "").trim();
      const displayName = String(row.creator_name || username || "Creator").trim();
      const authorLabel = username ? `@${username}` : displayName;
      return {
        status: "found",
        video: {
          id: String(row.id),
          title: shortCap
            ? `${shortCap} — ${authorLabel} | Creator X`
            : `Video by ${authorLabel} | Creator X`,
          description: caption
            ? `Watch "${caption.slice(0, 140)}" published by ${displayName} on Creator X.`
            : `Watch this public video published by ${displayName} on Creator X.`,
          imageUrl: row.thumbnail_url ? String(row.thumbnail_url) : undefined,
          creatorUsername: username || undefined,
          video: {
            id: String(row.id),
            creatorId: String(row.creator_id || ""),
            creatorUsername: username || "creator",
            creatorName: displayName,
            creatorAvatar: String(row.creator_avatar || ""),
            videoUrl: String(row.video_url || ""),
            thumbnailUrl: String(row.thumbnail_url || "/og-creatorx.svg"),
            caption: String(row.caption || ""),
            hashtags: Array.isArray(row.hashtags) ? row.hashtags : [],
            category: String(row.category || "general"),
            visibility: "public",
            isSample: false,
            likesCount: Number(row.likes_count || 0),
            commentsCount: Number(row.comments_count || 0),
            sharesCount: Number(row.shares_count || 0),
            viewsCount: Number(row.views_count || 0),
            durationSeconds: Number(row.duration_seconds || 15),
            aspectRatio: String(row.aspect_ratio || "9:16"),
            createdAt: String(row.created_at || new Date().toISOString())
          }
        }
      };
    } catch {
      return { status: "unreachable" };
    } finally {
      clearTimeout(timer);
    }
  }

  app.get("/api/creator/video", async (req, res) => {
    const rawId = typeof req.query?.id === "string" ? req.query.id.trim() : "";
    if (!rawId || rawId.length > 160) {
      return res.status(400).json({ success: false, error: "Valid video id is required." });
    }
    const result = await lookupPublicVideoForSsr(rawId);
    if (result.status === "not_found") {
      return res.status(404).json({ success: false, error: "Video not found." });
    }
    if (result.status === "unreachable") {
      return res.status(503).json({ success: false, error: "Unable to verify video availability right now." });
    }
    return res.json({ success: true, video: result.video.video, related: [] });
  });

  function injectRouteSeoHtml(
    html: string,
    reqPath: string,
    origin: string,
    isNotFound = false,
    videoOverride?: SsrPublicVideoMeta | null
  ): string {
    const rawClean = (reqPath || "/").split("?")[0].split("#")[0].replace(/\/+$/, "") || "/";
    const cleanPath = normalizeSpaPath(reqPath);
    const meta = isNotFound
      ? {
          title: videoOverride ? "Video Not Found | Creator X" : "Page Not Found (404) | Creator X",
          description: videoOverride
            ? "This video could not be found. It may have been removed or set to private."
            : "The requested Creator X page could not be found."
        }
      : videoOverride
      ? {
          title: videoOverride.title,
          description: videoOverride.description
        }
      : ROUTE_META_MAP[cleanPath] ||
        (cleanPath.startsWith("/arena/")
          ? ROUTE_META_MAP["/arena"]
          : cleanPath.startsWith("/guides/")
          ? ROUTE_META_MAP["/guides"]
          : cleanPath.startsWith("/@") && rawClean.length > 2
          ? {
              title: `@${decodeURIComponent(rawClean.slice(2).split("/")[0])} | Creator X`,
              description: `Watch videos and explore @${decodeURIComponent(rawClean.slice(2).split("/")[0])}'s creator profile on Creator X.`
            }
          : cleanPath.startsWith("/inbox") ||
            cleanPath === "/messages" ||
            cleanPath === "/chats" ||
            cleanPath === "/direct" ||
            cleanPath === "/dm" ||
            cleanPath === "/notifications" ||
            cleanPath === "/activity"
          ? ROUTE_META_MAP["/inbox"]
          : cleanPath.startsWith("/auth") ||
            PRIVATE_ACCOUNT_SPA_ROUTES.has(cleanPath) ||
            cleanPath.startsWith("/u/") ||
            cleanPath.startsWith("/user/") ||
            cleanPath.startsWith("/creator/") ||
            cleanPath.startsWith("/creators/") ||
            cleanPath.startsWith("/profile/")
          ? ROUTE_META_MAP["/profile"]
          : cleanPath === "/explore"
          ? ROUTE_META_MAP["/search"]
          : ROUTE_META_MAP["/"]);
    const canonicalUrl = `${origin}${cleanPath}`;
    const escapeAttr = (val: string) =>
      val.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    let out = html
      .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeAttr(meta.title)}</title>`)
      .replace(/<meta name="description" content="[^"]*"\s*\/?>/i, `<meta name="description" content="${escapeAttr(meta.description)}" />`)
      .replace(/<link rel="canonical" href="[^"]*"\s*\/?>/i, `<link rel="canonical" href="${escapeAttr(canonicalUrl)}" />`)
      .replace(/<meta property="og:url" content="[^"]*"\s*\/?>/i, `<meta property="og:url" content="${escapeAttr(canonicalUrl)}" />`)
      .replace(/<meta property="og:title" content="[^"]*"\s*\/?>/i, `<meta property="og:title" content="${escapeAttr(meta.title)}" />`)
      .replace(/<meta property="og:description" content="[^"]*"\s*\/?>/i, `<meta property="og:description" content="${escapeAttr(meta.description)}" />`)
      .replace(/<meta name="twitter:title" content="[^"]*"\s*\/?>/i, `<meta name="twitter:title" content="${escapeAttr(meta.title)}" />`)
      .replace(/<meta name="twitter:description" content="[^"]*"\s*\/?>/i, `<meta name="twitter:description" content="${escapeAttr(meta.description)}" />`);

    if (!isNotFound && videoOverride?.imageUrl) {
      out = out
        .replace(/<meta property="og:image" content="[^"]*"\s*\/?>/i, `<meta property="og:image" content="${escapeAttr(videoOverride.imageUrl)}" />`)
        .replace(/<meta name="twitter:image" content="[^"]*"\s*\/?>/i, `<meta name="twitter:image" content="${escapeAttr(videoOverride.imageUrl)}" />`);
    }

    const shouldNoIndex =
      isNotFound ||
      cleanPath.startsWith("/auth") ||
      cleanPath.startsWith("/admin") ||
      cleanPath.startsWith("/@") ||
      cleanPath.startsWith("/u/") ||
      cleanPath.startsWith("/user/") ||
      cleanPath.startsWith("/creator/") ||
      cleanPath.startsWith("/creators/") ||
      cleanPath.startsWith("/profile/") ||
      (!videoOverride &&
        (cleanPath.startsWith("/video/") ||
          cleanPath.startsWith("/watch/") ||
          cleanPath.startsWith("/v/") ||
          cleanPath.startsWith("/post/"))) ||
      PRIVATE_ACCOUNT_SPA_ROUTES.has(cleanPath);
    // Never serve unconditional adsbygoogle.js in HTML; controlled client eligibility & consent manager handles loading
    out = out.replace(
      /\s*<script[^>]*pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js[^>]*>\s*<\/script>/gi,
      ""
    );
    if (shouldNoIndex) {
      if (/<meta name="robots"/i.test(out)) {
        out = out.replace(/<meta name="robots" content="[^"]*"\s*\/?>/i, `<meta name="robots" content="noindex, nofollow" />`);
      } else {
        out = out.replace(/<\/head>/i, `  <meta name="robots" content="noindex, nofollow" />\n</head>`);
      }
    }
    return out;
  }

  if (!isProduction) {
    console.log("Starting server in DEVELOPMENT mode (Vite middleware)...");
    const { createServer: createViteServer } = await import("vite");

    // Standalone Admin Vite development middleware (lazy-initialized only if /admin is requested)
    const adminPath = path.join(process.cwd(), "orbit-ai-admin");
    if (fs.existsSync(adminPath) && fs.existsSync(path.join(adminPath, "vite.config.ts"))) {
      let adminMiddlewarePromise: Promise<any> | null = null;
      const getAdminMiddleware = () => {
        if (!adminMiddlewarePromise) {
          adminMiddlewarePromise = createViteServer({
            configFile: path.join(adminPath, "vite.config.ts"),
            server: { middlewareMode: true, hmr: false, ws: false },
            appType: "spa",
            base: "/admin/",
            root: adminPath
          })
            .then((adminVite) => adminVite.middlewares)
            .catch((adminErr) => {
              console.warn("Notice: Standalone admin Vite middleware skipped:", adminErr);
              return (_req: express.Request, _res: express.Response, next: express.NextFunction) => next();
            });
        }
        return adminMiddlewarePromise;
      };
      app.use("/admin", requireAdminAuthMiddleware, async (req, res, next) => {
        const mw = await getAdminMiddleware();
        return mw(req, res, next);
      });
    }

    // Root Creator X Vite development server
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: "spa",
    });

    // Inject route-specific SEO metadata on HTML route requests and enforce 404 on unknown HTML paths
    app.use(async (req, res, next) => {
      if (req.method !== "GET") return next();
      const rawUrl = req.originalUrl || "/";
      const cleanPath = rawUrl.split("?")[0].replace(/\/+$/, "") || "/";
      if (
        cleanPath.startsWith("/api/") ||
        cleanPath.startsWith("/@vite") ||
        cleanPath.startsWith("/@react-refresh") ||
        cleanPath.startsWith("/@fs/") ||
        cleanPath.startsWith("/@id/") ||
        cleanPath.startsWith("/src/") ||
        cleanPath.startsWith("/node_modules/") ||
        cleanPath.startsWith("/admin") ||
        (STATIC_ASSET_EXT_RE.test(cleanPath) && cleanPath.toLowerCase() !== "/index.html")
      ) {
        return next();
      }

      let known = isKnownSpaRoute(cleanPath);
      let videoOverride: SsrPublicVideoMeta | null = null;
      const vidId = extractVideoRouteId(cleanPath);
      if (vidId) {
        const lookup = await lookupPublicVideoForSsr(vidId);
        if (lookup.status === "not_found") {
          known = false;
        } else if (lookup.status === "found") {
          videoOverride = lookup.video;
        }
      }
      try {
        const rawIndex = fs.readFileSync(path.resolve(process.cwd(), "index.html"), "utf-8");
        const seoIndex = injectRouteSeoHtml(rawIndex, rawUrl, getPublicSiteOrigin(req), !known, videoOverride);
        const transformedIndex = await vite.transformIndexHtml(rawUrl, seoIndex);
        if (!known) res.setHeader("X-Robots-Tag", "noindex, nofollow");
        return res.status(known ? 200 : 404).set({ "Content-Type": "text/html" }).end(transformedIndex);
      } catch (e: any) {
        vite.ssrFixStacktrace?.(e);
        return next(e);
      }
    });

    app.use(vite.middlewares);

    // Dynamic SPA client-side fallback for any remaining non-asset routes in Vite dev mode
    app.use("*", async (req, res, next) => {
      const cleanPath = (req.originalUrl || "/").split("?")[0].replace(/\/+$/, "") || "/";
      if (
        cleanPath.startsWith("/api/") ||
        cleanPath.startsWith("/@vite") ||
        cleanPath.startsWith("/@react-refresh") ||
        cleanPath.startsWith("/@fs/") ||
        cleanPath.startsWith("/@id/") ||
        (STATIC_ASSET_EXT_RE.test(cleanPath) && cleanPath.toLowerCase() !== "/index.html")
      ) {
        return next();
      }
      const known = isKnownSpaRoute(cleanPath);
      try {
        const rawIndex = fs.readFileSync(path.resolve(process.cwd(), "index.html"), "utf-8");
        const seoIndex = injectRouteSeoHtml(rawIndex, req.originalUrl, getPublicSiteOrigin(req), !known);
        const transformedIndex = await vite.transformIndexHtml(req.originalUrl, seoIndex);
        res.status(known ? 200 : 404).set({ "Content-Type": "text/html" }).end(transformedIndex);
      } catch (e: any) {
        vite.ssrFixStacktrace?.(e);
        next(e);
      }
    });
  } else {
    console.log("Starting server in PRODUCTION mode (serving static files from dist)...");
    
    // Serve compiled Admin standalone portal static files if they exist
    let adminDistPath = path.join(process.cwd(), "orbit-ai-admin", "dist");
    if (!fs.existsSync(adminDistPath)) {
      adminDistPath = path.join(process.cwd(), "dist", "admin");
    }
    if (fs.existsSync(adminDistPath)) {
      app.use("/admin", requireAdminAuthMiddleware, express.static(adminDistPath));
      app.get('/admin/*', requireAdminAuthMiddleware, (req, res) => {
        res.sendFile(path.join(adminDistPath, "index.html"));
      });
    }

    app.use(express.static(distPath, { index: false }));
    app.get('*', async (req, res) => {
      const rawPath = (req.originalUrl || "/").split("?")[0].replace(/\/+$/, "") || "/";
      const cleanPath = normalizeSpaPath(rawPath);
      if (
        cleanPath.startsWith("/api/") ||
        (STATIC_ASSET_EXT_RE.test(cleanPath) && cleanPath.toLowerCase() !== "/index.html")
      ) {
        return res.status(404).json({ success: false, error: "Not found" });
      }
      const isNoIndexRoute =
        cleanPath.startsWith("/auth") ||
        cleanPath.startsWith("/admin") ||
        PRIVATE_ACCOUNT_SPA_ROUTES.has(cleanPath);
      if (isNoIndexRoute) {
        res.setHeader("X-Robots-Tag", "noindex, nofollow");
      }

      // Serve prerendered static HTML directly when present (mirrors Vercel cleanUrls: true)
      const aliasMap: Record<string, string> = {
        "/home": "index.html",
        "/feed": "index.html",
        "/for-you": "index.html",
        "/foryou": "index.html",
        "/following": "index.html",
        "/live": "index.html",
        "/discover": "community.html",
        "/competitions": "arena.html",
        "/tournaments": "arena.html",
        "/community-guidelines": "guidelines.html",
        "/content-removal": "reporting.html"
      };
      const candidateRel =
        cleanPath === "/"
          ? "index.html"
          : aliasMap[cleanPath] || `${cleanPath.slice(1)}.html`;
      const resolvedCandidate = path.resolve(distPath, candidateRel);
      if (
        resolvedCandidate.startsWith(distPath + path.sep) &&
        fs.existsSync(resolvedCandidate) &&
        fs.statSync(resolvedCandidate).isFile()
      ) {
        return res
          .status(200)
          .set({ "Content-Type": "text/html; charset=utf-8" })
          .send(fs.readFileSync(resolvedCandidate, "utf-8"));
      }

      const vidId = extractVideoRouteId(cleanPath);
      if (vidId) {
        const lookup = await lookupPublicVideoForSsr(vidId);
        const videoShell = path.join(distPath, "video-view.html");
        if (lookup.status === "not_found") {
          res.setHeader("X-Robots-Tag", "noindex, nofollow");
          const notFoundPath = path.join(distPath, "404.html");
          if (fs.existsSync(notFoundPath)) {
            return res
              .status(404)
              .set({ "Content-Type": "text/html; charset=utf-8" })
              .send(fs.readFileSync(notFoundPath, "utf-8"));
          }
          if (fs.existsSync(videoShell)) {
            const html = injectRouteSeoHtml(fs.readFileSync(videoShell, "utf-8"), req.originalUrl, getPublicSiteOrigin(req), true);
            return res.status(404).set({ "Content-Type": "text/html; charset=utf-8" }).send(html);
          }
        }
        if (fs.existsSync(videoShell)) {
          const baseHtml = fs.readFileSync(videoShell, "utf-8");
          if (lookup.status === "found") {
            const html = injectRouteSeoHtml(baseHtml, req.originalUrl, getPublicSiteOrigin(req), false, lookup.video);
            return res.status(200).set({ "Content-Type": "text/html; charset=utf-8" }).send(html);
          }
          res.setHeader("X-Robots-Tag", "noindex, nofollow");
          return res.status(200).set({ "Content-Type": "text/html; charset=utf-8" }).send(baseHtml);
        }
      }

      const dynamicShell =
        cleanPath.startsWith("/@") ||
        cleanPath.startsWith("/u/") ||
        cleanPath.startsWith("/user/") ||
        cleanPath.startsWith("/creator/") ||
        cleanPath.startsWith("/creators/") ||
        cleanPath.startsWith("/profile/")
          ? path.join(distPath, "creator-profile.html")
          : null;
      if (dynamicShell && fs.existsSync(dynamicShell)) {
        res.setHeader("X-Robots-Tag", "noindex, nofollow");
        return res
          .status(200)
          .set({ "Content-Type": "text/html; charset=utf-8" })
          .send(fs.readFileSync(dynamicShell, "utf-8"));
      }

      const known = isKnownSpaRoute(cleanPath);
      const notFoundPath = path.join(distPath, "404.html");
      if (!known && fs.existsSync(notFoundPath)) {
        res.setHeader("X-Robots-Tag", "noindex, nofollow");
        return res
          .status(404)
          .set({ "Content-Type": "text/html; charset=utf-8" })
          .send(fs.readFileSync(notFoundPath, "utf-8"));
      }

      const indexPath = path.join(distPath, "index.html");
      if (fs.existsSync(indexPath)) {
        const rawHtml = fs.readFileSync(indexPath, "utf-8");
        const seoHtml = injectRouteSeoHtml(rawHtml, req.originalUrl, getPublicSiteOrigin(req), !known);
        return res.status(known ? 200 : 404).set({ "Content-Type": "text/html; charset=utf-8" }).send(seoHtml);
      }
      return res.status(404).send(`
          <html>
            <head><title>Page Not Found (404) | Creator X</title><meta name="robots" content="noindex, nofollow" /></head>
            <body style="font-family: sans-serif; text-align: center; padding: 50px;">
              <h1>Page not found (404)</h1>
              <p>The requested URL was not found on Creator X.</p>
            </body>
          </html>
        `);
    });
  }

  httpServer.on("error", (err) => {
    console.error("[Creator X Server HTTP Error]:", err);
  });

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Creator X Server running on http://0.0.0.0:${PORT}`);
    console.log(`Environment: ${process.env.NODE_ENV || "development"}`);
  });
}

function safeParseJSON(text: string): any {
  if (!text) return null;
  let clean = text.trim();
  if (clean.startsWith("```")) {
    const firstNewline = clean.indexOf("\n");
    if (firstNewline !== -1) {
      clean = clean.substring(firstNewline + 1);
    }
    if (clean.endsWith("```")) {
      clean = clean.substring(0, clean.length - 3);
    }
    clean = clean.trim();
  }
  try {
    return JSON.parse(clean);
  } catch (e) {
    console.warn("Standard JSON parse failed, trying to extract JSON with regex...", e);
    const firstBrace = clean.indexOf("{");
    const lastBrace = clean.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
      const extracted = clean.substring(firstBrace, lastBrace + 1);
      try {
        return JSON.parse(extracted);
      } catch (innerErr) {
        console.error("Regex extracted JSON parse also failed:", innerErr);
      }
    }
    return null;
  }
}

process.on("unhandledRejection", (reason) => {
  console.error("[Creator X Unhandled Rejection]:", reason);
});

process.on("uncaughtException", (err) => {
  console.error("[Creator X Uncaught Exception]:", err);
});

setupVite().catch((err) => {
  console.error("Error starting Vite Express Server:", err);
  process.exit(1);
});
