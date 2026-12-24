import { resolveMusicAuth } from "../src/services/music-backend.js";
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
} from "../src/services/ugc-campaigns-backend.js";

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
    .replace(/^\/api\/campaigns\/?/, "")
    .trim()
    .replace(/^\/+|\/+$/g, "");
  const route = rawRoute || urlPath;

  if (typeof res?.setHeader === "function") {
    res.setHeader("Cache-Control", "no-store");
  }

  try {
    // 1. Integration configuration status & non-secret live probe
    if (req.method === "GET" && route === "status") {
      const probeParam = getQueryStringParam(req, parsedUrl.searchParams, "probe");
      const providerParam = getQueryStringParam(req, parsedUrl.searchParams, "provider");
      const statusPayload = await getBrandCampaignsStatus({
        liveProbe: probeParam !== "false",
        provider: providerParam
      });
      return res.status(200).json(statusPayload);
    }

    // 2. Discover active brand campaigns across ready providers
    if (req.method === "GET" && (route === "discover" || route === "")) {
      const pageRaw = getQueryStringParam(req, parsedUrl.searchParams, "page");
      const limitRaw = getQueryStringParam(req, parsedUrl.searchParams, "limit");
      const result = await discoverBrandCampaigns({
        provider: getQueryStringParam(req, parsedUrl.searchParams, "provider"),
        search: getQueryStringParam(req, parsedUrl.searchParams, "search"),
        platform: getQueryStringParam(req, parsedUrl.searchParams, "platform"),
        payoutType: getQueryStringParam(req, parsedUrl.searchParams, "payoutType"),
        campaignType: getQueryStringParam(req, parsedUrl.searchParams, "campaignType"),
        country: getQueryStringParam(req, parsedUrl.searchParams, "country"),
        sort: getQueryStringParam(req, parsedUrl.searchParams, "sort"),
        page: pageRaw ? Number(pageRaw) : 1,
        limit: limitRaw ? Number(limitRaw) : 20
      });
      return res.status(result.status).json(result);
    }

    // 3. List signed-in creator's slots / applications
    if (req.method === "GET" && route === "slots/mine") {
      const auth = await resolveMusicAuth(req);
      const statusFilter = getQueryStringParam(req, parsedUrl.searchParams, "status");
      const result = await listMyBrandCampaignSlots(auth, statusFilter);
      return res.status(result.status).json(result);
    }

    // 4. Reserve a slot / apply for a campaign
    const reserveMatch = route.match(/^([^/]+)\/reserve$/);
    if (req.method === "POST" && reserveMatch) {
      const auth = await resolveMusicAuth(req);
      const body = await readJsonBody(req);
      const result = await reserveCampaignSlot(decodeURIComponent(reserveMatch[1]), body, auth);
      return res.status(result.status).json(result);
    }

    // 5. Submit published post link / proof for a reserved slot
    const submitMatch = route.match(/^slots\/([^/]+)\/submit$/);
    if (req.method === "POST" && submitMatch) {
      const auth = await resolveMusicAuth(req);
      const body = await readJsonBody(req);
      const result = await submitCampaignSlotPost(decodeURIComponent(submitMatch[1]), body, auth);
      return res.status(result.status).json(result);
    }

    // 6. Get earnings for a specific slot
    const slotEarningsMatch = route.match(/^slots\/([^/]+)\/earnings$/);
    if (req.method === "GET" && slotEarningsMatch) {
      const auth = await resolveMusicAuth(req);
      const result = await getBrandCampaignSlotEarnings(decodeURIComponent(slotEarningsMatch[1]), auth);
      return res.status(result.status).json(result);
    }

    // 7. Get creator's UGC Africa earnings summary
    if (req.method === "GET" && route === "earnings") {
      const auth = await resolveMusicAuth(req);
      const result = await getCreatorUgcEarningsSummary(auth);
      return res.status(result.status).json(result);
    }

    // 8. Official campaign provider webhook receiver (raw body HMAC-SHA256 verification)
    if (req.method === "POST" && route === "webhook") {
      const webhookProviderRaw = getQueryStringParam(req, parsedUrl.searchParams, "provider");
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
      const rawBody = await readRawBody(req);
      const signatureHeader =
        typeof req.headers?.["x-ugc-signature"] === "string"
          ? req.headers["x-ugc-signature"]
          : undefined;
      const eventIdHeader =
        typeof req.headers?.["x-ugc-event-id"] === "string"
          ? req.headers["x-ugc-event-id"]
          : undefined;
      const result = await processUgcWebhookEvent({
        rawBody,
        signatureHeader,
        eventIdHeader
      });
      return res.status(result.status).json(result);
    }

    return res.status(404).json({ success: false, error: "Campaign route not found." });
  } catch (err: any) {
    console.error("[Vercel Campaigns API Error]:", err?.message || err);
    return res.status(500).json({ success: false, error: "Campaign service error." });
  }
}
