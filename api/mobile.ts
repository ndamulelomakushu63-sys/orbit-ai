import "../src/services/env-sanitizer.js";
import { resolveMusicAuth } from "../src/services/music-backend.js";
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
  processMobileWebhookEvent
} from "../src/services/mobile-backend.js";

export const config = {
  api: {
    bodyParser: false
  }
};

async function readRawBody(req: any): Promise<Buffer> {
  if (Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === "string") return Buffer.from(req.body, "utf8");
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  if (chunks.length === 0 && req.body && typeof req.body === "object") {
    return Buffer.from(JSON.stringify(req.body), "utf8");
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

function getQueryStringParam(req: any, searchParams: URLSearchParams, key: string): string | undefined {
  const fromQuery = req.query?.[key];
  if (Array.isArray(fromQuery) && typeof fromQuery[0] === "string") {
    return fromQuery[0];
  }
  if (typeof fromQuery === "string") {
    return fromQuery;
  }
  const fromUrl = searchParams.get(key);
  return typeof fromUrl === "string" ? fromUrl : undefined;
}

function resolveRequestOrigin(req: any): string {
  const configured = (process.env.PUBLIC_SITE_URL || process.env.APP_URL || "")
    .trim()
    .replace(/^["']+|["']+$/g, "")
    .trim();
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, "");
  }
  const forwardedHost = req?.headers?.["x-forwarded-host"];
  const rawHost =
    typeof forwardedHost === "string" && forwardedHost.trim()
      ? forwardedHost.split(",")[0].trim()
      : typeof req?.headers?.host === "string"
      ? req.headers.host.trim()
      : "";
  const protoHeader = req?.headers?.["x-forwarded-proto"];
  const proto =
    typeof protoHeader === "string" && protoHeader.trim()
      ? protoHeader.split(",")[0].trim()
      : "https";
  return rawHost ? `${proto}://${rawHost}` : "https://creator-x-eosin.vercel.app";
}

export default async function handler(req: any, res: any) {
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(String(req.url || "/"), "http://localhost");
  } catch {
    parsedUrl = new URL("http://localhost/");
  }

  const routeParam = getQueryStringParam(req, parsedUrl.searchParams, "route");
  const rawRoute = String(routeParam || "").trim().replace(/^\/+|\/+$/g, "");
  const urlPath = parsedUrl.pathname
    .replace(/^\/api\/mobile\/?/, "")
    .trim()
    .replace(/^\/+|\/+$/g, "");
  const route = rawRoute || urlPath;

  if (typeof res?.setHeader === "function") {
    res.setHeader("Cache-Control", "no-store");
  }

  try {
    // 1. Mobile service status
    if (req.method === "GET" && (route === "status" || route === "")) {
      return res.status(200).json(getMobileDataStatus());
    }

    // 2. Live mobile data bundles & airtime denominations for selected network
    if (req.method === "GET" && route === "bundles") {
      const network = getQueryStringParam(req, parsedUrl.searchParams, "network");
      const result = await listMobileDataBundles(network);
      return res.status(result.status).json(result);
    }

    // 2b. Airtime service rules & denominations for selected network
    if (req.method === "GET" && route === "airtime") {
      const network = getQueryStringParam(req, parsedUrl.searchParams, "network");
      const result = getSimcloudAirtimeCatalogue(network);
      return res.status(result.status).json(result);
    }

    // 3. List signed-in user's mobile orders
    if (req.method === "GET" && route === "orders") {
      const auth = await resolveMusicAuth(req);
      const statusFilter = getQueryStringParam(req, parsedUrl.searchParams, "status");
      const result = await listMyMobileOrders(auth, statusFilter);
      return res.status(result.status).json(result);
    }

    // 4. Verify delivery status for a specific order reference
    const verifyMatch = route.match(/^orders\/([^/]+)\/verify$/);
    if (req.method === "POST" && verifyMatch) {
      const auth = await resolveMusicAuth(req);
      const result = await verifyMobileOrderStatus(decodeURIComponent(verifyMatch[1]), auth);
      return res.status(result.status).json(result);
    }

    // 5. Get single order detail by reference
    const orderDetailMatch = route.match(/^orders\/([^/]+)$/);
    if (req.method === "GET" && orderDetailMatch) {
      const auth = await resolveMusicAuth(req);
      const result = await getMobileOrderByReference(decodeURIComponent(orderDetailMatch[1]), auth);
      return res.status(result.status).json(result);
    }

    // 6. Admin: Wallet balance, margin ledger & order overview
    if (req.method === "GET" && route === "admin/orders") {
      const auth = await resolveMusicAuth(req);
      const status = getQueryStringParam(req, parsedUrl.searchParams, "status");
      const serviceType = getQueryStringParam(req, parsedUrl.searchParams, "serviceType");
      const uncertainOnly = getQueryStringParam(req, parsedUrl.searchParams, "uncertainOnly") === "true";
      const search = getQueryStringParam(req, parsedUrl.searchParams, "search");
      const result = await getAdminMobileLedger(auth, {
        status,
        serviceType,
        uncertainOnly,
        search
      });
      return res.status(result.status).json(result);
    }

    // 7. Admin: Reconcile (and optionally retry safely if verified not queued) an order
    const adminReconcileMatch = route.match(/^admin\/orders\/([^/]+)\/reconcile$/);
    if (req.method === "POST" && adminReconcileMatch) {
      const auth = await resolveMusicAuth(req);
      const body = await readJsonBody(req);
      const result = await adminReconcileMobileOrder(
        decodeURIComponent(adminReconcileMatch[1]),
        { retryFulfillment: Boolean(body?.retryFulfillment) },
        auth
      );
      return res.status(result.status).json(result);
    }

    // 8. Initiate PayFast-gated mobile data or airtime purchase
    if (req.method === "POST" && route === "checkout") {
      const auth = await resolveMusicAuth(req);
      const body = await readJsonBody(req);
      const result = await initiateMobileDataPurchase(
        {
          ...(body || {}),
          origin: resolveRequestOrigin(req)
        },
        auth
      );
      return res.status(result.status).json(result);
    }

    // 8b. Scheduled automatic reconciliation (Vercel Cron + CRON_SECRET)
    if ((req.method === "GET" || req.method === "POST") && route === "cron/reconcile") {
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
      const allowSafeRetry =
        getQueryStringParam(req, parsedUrl.searchParams, "allowSafeRetry") !== "false";
      const result = await runMobileOrdersCronReconciliation({ allowSafeRetry });
      return res.status(result.status).json(result);
    }

    // 9. Provider async delivery webhook receiver
    if (req.method === "POST" && route === "webhook") {
      const rawBody = await readRawBody(req);
      const signatureHeader =
        typeof req.headers?.["x-mobile-signature"] === "string"
          ? req.headers["x-mobile-signature"]
          : typeof req.headers?.["x-webhook-signature"] === "string"
          ? req.headers["x-webhook-signature"]
          : undefined;
      const eventIdHeader =
        typeof req.headers?.["x-mobile-event-id"] === "string"
          ? req.headers["x-mobile-event-id"]
          : typeof req.headers?.["x-webhook-event-id"] === "string"
          ? req.headers["x-webhook-event-id"]
          : undefined;
      const result = await processMobileWebhookEvent({
        rawBody,
        signatureHeader,
        eventIdHeader
      });
      return res.status(result.status).json(result);
    }

    return res.status(404).json({ success: false, error: "Mobile route not found." });
  } catch (err: any) {
    console.error("[Vercel Mobile API Error]:", err?.message || err);
    return res.status(500).json({ success: false, error: "Creator X Mobile service error." });
  }
}
