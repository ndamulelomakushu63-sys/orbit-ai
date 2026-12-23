import { resolveMusicAuth } from "../src/services/music-backend.js";
import {
  getBrandCampaignsStatus,
  discoverBrandCampaigns,
  listMyBrandCampaignSlots,
  reserveCampaignSlot,
  submitCampaignSlotPost,
  getBrandCampaignSlotEarnings,
  getCreatorUgcEarningsSummary,
  processUgcWebhookEvent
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
  const urlPath = String(req.url || "").split("?")[0].replace(/^\/api\/campaigns\/?/, "");
  const route = rawRoute || urlPath;

  try {
    // 1. Integration configuration status (no secrets exposed)
    if (req.method === "GET" && route === "status") {
      return res.status(200).json(await getBrandCampaignsStatus());
    }

    // 2. Discover active brand campaigns from UGC Africa
    if (req.method === "GET" && (route === "discover" || route === "")) {
      const result = await discoverBrandCampaigns({
        search: typeof req.query?.search === "string" ? req.query.search : undefined,
        platform: typeof req.query?.platform === "string" ? req.query.platform : undefined,
        payoutType: typeof req.query?.payoutType === "string" ? req.query.payoutType : undefined,
        campaignType: typeof req.query?.campaignType === "string" ? req.query.campaignType : undefined,
        country: typeof req.query?.country === "string" ? req.query.country : undefined,
        sort: typeof req.query?.sort === "string" ? req.query.sort : undefined,
        page: typeof req.query?.page === "string" ? Number(req.query.page) : 1,
        limit: typeof req.query?.limit === "string" ? Number(req.query.limit) : 20
      });
      return res.status(result.status).json(result);
    }

    // 3. List signed-in creator's slots / applications
    if (req.method === "GET" && route === "slots/mine") {
      const auth = await resolveMusicAuth(req);
      const statusFilter = typeof req.query?.status === "string" ? req.query.status : undefined;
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

    // 8. Official UGC Africa webhook receiver (raw body HMAC-SHA256 verification)
    if (req.method === "POST" && route === "webhook") {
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
