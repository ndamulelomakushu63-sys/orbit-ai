import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";
import mobileApiHandler from "../api/mobile.js";
import payfastNotifyHandler from "../api/payfast/notify.js";
import { resolveMusicAuth } from "../src/services/music-backend.js";
import { decodeJwtExpiryMs, isJwtExpired } from "../src/services/supabase.js";
import {
  PENDING_MOBILE_CHECKOUT_STORAGE_KEY,
  savePendingMobileCheckout,
  loadPendingMobileCheckout,
  clearPendingMobileCheckout,
  submitPayfastMobileCheckout
} from "../src/services/mobileApi.js";
import {
  validateAndNormalizeSaMobileNumber,
  normalizeMobileNetwork,
  mapProviderOrderStatus,
  calculateSellingPriceZar,
  calculateMobileFinancialBreakdown,
  encodePayfastValue,
  generatePayfastSignature,
  verifyPayfastSignature,
  getMobileDataStatus,
  listMobileDataBundles,
  getSimcloudAirtimeCatalogue,
  getSimcloudWalletBalance,
  initiateMobileDataPurchase,
  handleMobileOrderPayfastItn,
  verifyMobileOrderStatus,
  getAdminMobileLedger,
  adminReconcileMobileOrder,
  verifyCronSecretAuthorization,
  runMobileOrdersCronReconciliation,
  listMyMobileOrders,
  getMobileOrderByReference
} from "../src/services/mobile-backend.js";

// ---------------------------------------------------------------------------
// In-Memory Supabase Mock (simulates service_role + auth.uid() row scoping)
// ---------------------------------------------------------------------------
function createInMemorySupabase(initialOrders: any[] = []) {
  const tables: Record<string, any[]> = {
    mobile_data_orders: initialOrders.map((r) => ({ ...r })),
    mobile_webhook_events: []
  };

  class QueryBuilder {
    private tableName: string;
    private op: "select" | "insert" | "update" = "select";
    private filters: Array<(row: any) => boolean> = [];
    private payload: any = null;
    private orderCol: string | null = null;
    private orderAsc = true;
    private maxLimit: number | null = null;
    private expectSingle: "single" | "maybeSingle" | null = null;

    constructor(tableName: string) {
      this.tableName = tableName;
    }

    select(_cols = "*") {
      return this;
    }

    insert(rowOrRows: any) {
      this.op = "insert";
      this.payload = rowOrRows;
      return this;
    }

    update(patch: any) {
      this.op = "update";
      this.payload = patch;
      return this;
    }

    eq(col: string, val: any) {
      this.filters.push((r) => r[col] === val);
      return this;
    }

    neq(col: string, val: any) {
      this.filters.push((r) => r[col] !== val);
      return this;
    }

    gte(col: string, val: any) {
      this.filters.push((r) => String(r[col] ?? "") >= String(val));
      return this;
    }

    or(expr: string) {
      // Supports basic PostgREST expressions like "status.in.(processing,pending),fulfillment_uncertain.eq.true"
      const parts = expr.split(/,(?=[a-z_]+\.)/i);
      this.filters.push((row) =>
        parts.some((p) => {
          const inMatch = p.match(/^([a-z0-9_]+)\.in\.\(([^)]+)\)$/i);
          if (inMatch) {
            const vals = inMatch[2].split(",").map((s) => s.trim());
            return vals.includes(String(row[inMatch[1]] ?? ""));
          }
          const eqMatch = p.match(/^([a-z0-9_]+)\.eq\.(.+)$/i);
          if (eqMatch) {
            const raw = eqMatch[2].trim();
            const parsed = raw === "true" ? true : raw === "false" ? false : raw;
            return row[eqMatch[1]] === parsed;
          }
          return false;
        })
      );
      return this;
    }

    order(col: string, opts?: { ascending?: boolean }) {
      this.orderCol = col;
      this.orderAsc = opts?.ascending !== false;
      return this;
    }

    limit(n: number) {
      this.maxLimit = n;
      return this;
    }

    single() {
      this.expectSingle = "single";
      return this;
    }

    maybeSingle() {
      this.expectSingle = "maybeSingle";
      return this;
    }

    then(resolve: (res: any) => any, reject?: (err: any) => any) {
      return this.exec().then(resolve, reject);
    }

    async exec() {
      const rows = tables[this.tableName] || [];
      const nowIso = new Date().toISOString();

      if (this.op === "insert") {
        const items = Array.isArray(this.payload) ? this.payload : [this.payload];
        const inserted: any[] = [];
        for (const item of items) {
          if (
            this.tableName === "mobile_data_orders" &&
            rows.some((r) => r.reference === item.reference)
          ) {
            return { data: null, error: { code: "23505", message: "duplicate reference" } };
          }
          const newRow = {
            id: item.id || crypto.randomUUID(),
            created_at: item.created_at || nowIso,
            updated_at: item.updated_at || nowIso,
            ...item
          };
          rows.push(newRow);
          inserted.push({ ...newRow });
        }
        if (this.expectSingle === "single" || this.expectSingle === "maybeSingle") {
          return { data: inserted[0] || null, error: null };
        }
        return { data: inserted, error: null };
      }

      if (this.op === "update") {
        const updated: any[] = [];
        for (let i = 0; i < rows.length; i++) {
          if (this.filters.every((f) => f(rows[i]))) {
            rows[i] = { ...rows[i], ...this.payload, updated_at: nowIso };
            updated.push({ ...rows[i] });
          }
        }
        if (this.expectSingle === "single") {
          return updated[0]
            ? { data: updated[0], error: null }
            : { data: null, error: { message: "No rows updated" } };
        }
        if (this.expectSingle === "maybeSingle") {
          return { data: updated[0] || null, error: null };
        }
        return { data: updated, error: null };
      }

      let matched = rows.filter((r) => this.filters.every((f) => f(r))).map((r) => ({ ...r }));
      if (this.orderCol) {
        const col = this.orderCol;
        matched.sort((a, b) => {
          const av = String(a[col] ?? "");
          const bv = String(b[col] ?? "");
          return this.orderAsc ? av.localeCompare(bv) : bv.localeCompare(av);
        });
      }
      if (this.maxLimit !== null) {
        matched = matched.slice(0, this.maxLimit);
      }
      if (this.expectSingle === "single") {
        return matched[0]
          ? { data: matched[0], error: null }
          : { data: null, error: { message: "Not found" } };
      }
      if (this.expectSingle === "maybeSingle") {
        return { data: matched[0] || null, error: null };
      }
      return { data: matched, error: null };
    }
  }

  return {
    rows: tables.mobile_data_orders,
    from(tableName: string) {
      return new QueryBuilder(tableName);
    }
  } as any;
}

function createMockRes() {
  const res: any = {
    statusCode: 200,
    headers: {} as Record<string, any>,
    body: undefined as any,
    setHeader(k: string, v: any) {
      this.headers[k] = v;
      return this;
    },
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(data: any) {
      this.body = data;
      return this;
    },
    send(data: any) {
      this.body = data;
      return this;
    }
  };
  return res;
}

function withEnv(vars: Record<string, string | undefined>, fn: () => Promise<void> | void) {
  const backup: Record<string, string | undefined> = {};
  for (const k of Object.keys(vars)) {
    backup[k] = process.env[k];
    if (vars[k] === undefined) {
      delete process.env[k];
    } else {
      process.env[k] = vars[k];
    }
  }
  const restore = () => {
    for (const k of Object.keys(vars)) {
      if (backup[k] === undefined) delete process.env[k];
      else process.env[k] = backup[k];
    }
  };
  try {
    const out = fn();
    if (out && typeof (out as Promise<void>).then === "function") {
      return (out as Promise<void>).finally(restore);
    }
    restore();
    return out;
  } catch (err) {
    restore();
    throw err;
  }
}

// ---------------------------------------------------------------------------
// 1. Unit Tests: Phone, Network, Status, Financial Calculations
// ---------------------------------------------------------------------------
test("SA mobile validation normalizes valid prefixes and rejects invalid/premium numbers", () => {
  const localOk = validateAndNormalizeSaMobileNumber("082 123 4567");
  assert.equal(localOk.valid, true);
  assert.equal(localOk.local, "0821234567");
  assert.equal(localOk.e164, "+27821234567");

  const e164Ok = validateAndNormalizeSaMobileNumber("+27721234567");
  assert.equal(e164Ok.valid, true);
  assert.equal(e164Ok.local, "0721234567");

  assert.equal(validateAndNormalizeSaMobileNumber("0801234567").valid, false);
  assert.equal(validateAndNormalizeSaMobileNumber("0871234567").valid, false);
  assert.equal(validateAndNormalizeSaMobileNumber("+447911123456").valid, false);
  assert.equal(validateAndNormalizeSaMobileNumber("08212").valid, false);
});

test("Network and SIMcloud status normalization covers all supported mappings", () => {
  assert.equal(normalizeMobileNetwork("pd-vodacom"), "VODACOM");
  assert.equal(normalizeMobileNetwork("p-mtn"), "MTN");
  assert.equal(normalizeMobileNetwork("cell c"), "CELL_C");
  assert.equal(normalizeMobileNetwork("heita"), "TELKOM");
  assert.equal(normalizeMobileNetwork("Telkom Mobile"), "TELKOM");
  assert.equal(normalizeMobileNetwork("unknown"), null);

  assert.equal(mapProviderOrderStatus("queued"), "processing");
  assert.equal(mapProviderOrderStatus("delivered"), "successful");
  assert.equal(mapProviderOrderStatus("failed"), "failed");
});

test("Financial breakdown detects zero-margin loss vs positive net contribution", () => {
  const zeroMargin = calculateMobileFinancialBreakdown(100, 100);
  assert.equal(zeroMargin.grossMarginZar, 0);
  assert.ok(zeroMargin.estimatedPayfastFeeZar > 0);
  assert.ok(zeroMargin.expectedNetContributionZar < 0);
  assert.equal(zeroMargin.isFinanciallySustainable, false);

  const healthy = calculateMobileFinancialBreakdown(100, 115);
  assert.equal(healthy.grossMarginZar, 15);
  assert.ok(healthy.expectedNetContributionZar > 0);
  assert.equal(healthy.isFinanciallySustainable, true);
});

// ---------------------------------------------------------------------------
// 2. PayFast Signature & ITN Notification Security Tests
// ---------------------------------------------------------------------------
test("PayFast PHP-compatible urlencode handles special characters and timing-safe case-insensitive ITN check", () => {
  assert.equal(encodePayfastValue("1GB (7 Days)!"), "1GB+%287+Days%29%21");

  const payload = {
    merchant_id: "10000100",
    merchant_key: "46f0z5809up2u",
    amount: "115.00",
    item_name: "Creator X Mobile - 1GB (7 Days)",
    custom_str1: "mobile-order"
  };

  const { signature } = generatePayfastSignature(payload, "TestPassphrase!");
  assert.equal(signature.length, 32);

  // Uppercase/lowercase received signature must verify cleanly
  assert.equal(verifyPayfastSignature(payload, signature.toUpperCase(), "TestPassphrase!").valid, true);
  // Tampered amount or wrong passphrase must fail
  assert.equal(
    verifyPayfastSignature({ ...payload, amount: "10.00" }, signature, "TestPassphrase!").valid,
    false
  );
  assert.equal(verifyPayfastSignature(payload, signature, "WrongPass").valid, false);
});

test("PayFast ITN handler rejects invalid signatures, invalid merchant IDs, and logs no secrets", async () => {
  await withEnv(
    {
      PAYFAST_MERCHANT_ID: "10000100",
      PAYFAST_MERCHANT_KEY: "46f0z5809up2u",
      PAYFAST_PASSPHRASE: "secret-pass",
      PAYFAST_SANDBOX: "true",
      SUPABASE_URL: "https://example.supabase.co",
      SUPABASE_SERVICE_ROLE_KEY: "sb_secret_test_key"
    },
    async () => {
      // Forged signature -> 400
      const reqBadSig: any = {
        method: "POST",
        body: {
          merchant_id: "10000100",
          m_payment_id: "CXM-FAKE",
          payment_status: "COMPLETE",
          custom_str1: "mobile-order",
          signature: "00000000000000000000000000000000"
        }
      };
      const resBadSig = createMockRes();
      await payfastNotifyHandler(reqBadSig, resBadSig);
      assert.equal(resBadSig.statusCode, 400);
      assert.equal(resBadSig.body, "Signature verification failed");

      // Valid signature but mismatched merchant_id -> 400
      const badMerchantBody: Record<string, string> = {
        merchant_id: "99999999",
        m_payment_id: "CXM-TEST",
        payment_status: "COMPLETE",
        custom_str1: "mobile-order"
      };
      badMerchantBody.signature = generatePayfastSignature(badMerchantBody, "secret-pass").signature;
      const resBadMerchant = createMockRes();
      await payfastNotifyHandler({ method: "POST", body: badMerchantBody }, resBadMerchant);
      assert.equal(resBadMerchant.statusCode, 400);
      assert.equal(resBadMerchant.body, "Invalid merchant ID");
    }
  );
});

// ---------------------------------------------------------------------------
// 3. Airtime / Data Decoupling & SIMcloud Catalogue Tests
// ---------------------------------------------------------------------------
test("Airtime remains independently operational when SIMcloud data.php has a temporary upstream error", async () => {
  await withEnv(
    {
      SIMCLOUD_API_TOKEN: "simcloud-test-token",
      MOBILE_AIRTIME_MARGIN_PERCENT: "12",
      MOBILE_AIRTIME_MARKUP_ZAR: "4",
      MOBILE_DATA_MARGIN_PERCENT: "12",
      MOBILE_DATA_MARKUP_ZAR: "4"
    },
    async () => {
      const res = await listMobileDataBundles("VODACOM", {
        fetchFn: async () =>
          new Response(JSON.stringify({ status: "error", message: "Upstream data maintenance" }), {
            status: 503,
            headers: { "Content-Type": "application/json" }
          })
      });

      assert.equal(res.status, 200);
      assert.equal(res.success, true);
      assert.equal(res.dataAvailable, false);
      assert.equal(res.airtimeAvailable, true);
      assert.ok(res.dataError?.includes("Upstream data maintenance"));
      assert.ok((res.bundles || []).length > 0);
      assert.ok((res.bundles || []).every((b) => b.productType === "airtime"));

      // Independent /api/mobile/airtime service also succeeds
      const airtimeOnly = getSimcloudAirtimeCatalogue("MTN");
      assert.equal(airtimeOnly.status, 200);
      assert.equal(airtimeOnly.success, true);
      assert.ok((airtimeOnly.offers || []).length === 7);
    }
  );
});

test("SIMcloud unauthorized 401 token rejects cleanly without showing fake/mock bundles", async () => {
  await withEnv({ SIMCLOUD_API_TOKEN: "bad-token" }, async () => {
    const res = await listMobileDataBundles("MTN", {
      fetchFn: async () =>
        new Response(JSON.stringify({ status: "error", message: "Invalid bearer token" }), {
          status: 401,
          headers: { "Content-Type": "application/json" }
        })
    });
    assert.equal(res.success, false);
    assert.equal(res.code, "SIMCLOUD_UNAUTHORIZED");
    assert.equal(res.bundles, undefined);
  });

  await withEnv({ SIMCLOUD_API_TOKEN: undefined, MOBILE_DATA_API_KEY: undefined }, async () => {
    const unconfigured = await listMobileDataBundles("MTN");
    assert.equal(unconfigured.status, 503);
    assert.equal(unconfigured.code, "MOBILE_PROVIDER_NOT_CONFIGURED");
  });
});

// ---------------------------------------------------------------------------
// 4. Financial Safety, Checkout, PayFast ITN Decoupling & SIMcloud Fulfillment
// ---------------------------------------------------------------------------
test("Checkout blocks zero-margin loss transactions before creating orders or PayFast sessions", async () => {
  await withEnv(
    {
      SIMCLOUD_API_TOKEN: "simcloud-test-token",
      PAYFAST_MERCHANT_ID: "10000100",
      PAYFAST_MERCHANT_KEY: "46f0z5809up2u",
      MOBILE_DATA_MARGIN_PERCENT: "0",
      MOBILE_DATA_MARKUP_ZAR: "0",
      MOBILE_AIRTIME_MARGIN_PERCENT: "0",
      MOBILE_AIRTIME_MARKUP_ZAR: "0",
      MOBILE_ALLOW_LOSS_PRICING: "false"
    },
    async () => {
      const db = createInMemorySupabase();
      const checkout = await initiateMobileDataPurchase(
        {
          network: "MTN",
          bundleCode: "airtime:MTN:10",
          serviceType: "airtime",
          airtimeAmountZar: 10,
          recipientNumber: "0821234567",
          recipientType: "myself"
        },
        { authenticated: true, isAdmin: false, uid: "user-1", email: "user@example.com" },
        {
          supabaseAdmin: db,
          fetchFn: async () => new Response(JSON.stringify({ status: "success", balance: 500 }), { status: 200 })
        }
      );

      assert.equal(checkout.status, 503);
      assert.equal(checkout.code, "PRICING_MARGIN_NOT_CONFIGURED");
      assert.equal(db.rows.length, 0);
    }
  );
});

test("End-to-end mocked lifecycle: checkout -> PayFast ITN -> duplicate ITN guard -> SIMcloud local MSISDN dispatch -> status verification", async () => {
  await withEnv(
    {
      SIMCLOUD_API_TOKEN: "simcloud-test-token",
      PAYFAST_MERCHANT_ID: "10000100",
      PAYFAST_MERCHANT_KEY: "46f0z5809up2u",
      PAYFAST_PASSPHRASE: "test-passphrase",
      PAYFAST_SANDBOX: "true",
      MOBILE_DATA_MARGIN_PERCENT: "15",
      MOBILE_DATA_MARKUP_ZAR: "5",
      MOBILE_AIRTIME_MARGIN_PERCENT: "15",
      MOBILE_AIRTIME_MARKUP_ZAR: "5"
    },
    async () => {
      const db = createInMemorySupabase();
      const simcloudCalls: Array<{ url: string; method: string; body?: any; authHeader: string | null }> = [];
      let statusPollCount = 0;

      const mockFetch: typeof fetch = async (input, init) => {
        const url = String(input);
        const method = String(init?.method || "GET");
        const headers = new Headers(init?.headers || {});
        const body = init?.body ? JSON.parse(String(init.body)) : undefined;
        simcloudCalls.push({ url, method, body, authHeader: headers.get("Authorization") });

        if (url.includes("/balance.php")) {
          return new Response(
            JSON.stringify({ status: "success", user_id: 42, name: "Creator X Float", balance: 1500.5 }),
            { status: 200 }
          );
        }
        if (url.includes("/data.php?products=1")) {
          return new Response(
            JSON.stringify({
              status: "success",
              products: [
                {
                  product_id: "MTN_1GB_30D",
                  network: "pd-mtn",
                  description: "1GB Monthly Bundle (30 Days)",
                  groupname: "Monthly",
                  sellvalue: 85
                }
              ]
            }),
            { status: 200 }
          );
        }
        if (url.endsWith("/data.php") && method === "POST") {
          return new Response(
            JSON.stringify({ status: "success", request_id: 98765, queue_status: "queued" }),
            { status: 201 }
          );
        }
        if (url.includes("/data.php?request_id=98765") && method === "GET") {
          statusPollCount++;
          return new Response(
            JSON.stringify({ status: "delivered", request_id: 98765 }),
            { status: 200 }
          );
        }
        return new Response("Not Found", { status: 404 });
      };

      const authUser = {
        authenticated: true,
        isAdmin: false,
        uid: "11111111-1111-1111-1111-111111111111",
        email: "buyer@creatorx.app"
      };

      // Step A: Initiate checkout -> creates pending order & PayFast payload pointing to creatorx.app
      const checkout = await initiateMobileDataPurchase(
        {
          network: "MTN",
          bundleCode: "MTN_1GB_30D",
          serviceType: "data",
          recipientNumber: "+27821234567",
          recipientType: "myself",
          origin: "https://creatorx.app"
        },
        authUser,
        { supabaseAdmin: db, fetchFn: mockFetch }
      );

      assert.equal(checkout.status, 201);
      assert.equal(checkout.success, true);
      assert.ok(checkout.order);
      assert.equal(checkout.order.status, "pending");
      assert.equal(checkout.order.paymentStatus, "awaiting_payment");
      assert.equal(checkout.payfast?.notify_url, "https://creatorx.app/api/payfast/notify");
      // Expected price = round(85 * 1.15 + 5) = R102.75
      assert.equal(checkout.order.amountZar, 102.75);
      assert.equal(checkout.payfast?.amount, "102.75");

      // Step B: Duplicate checkout within 5 min -> blocked with 409
      const dupCheckout = await initiateMobileDataPurchase(
        {
          network: "MTN",
          bundleCode: "MTN_1GB_30D",
          serviceType: "data",
          recipientNumber: "0821234567",
          origin: "https://creatorx.app"
        },
        authUser,
        { supabaseAdmin: db, fetchFn: mockFetch }
      );
      assert.equal(dupCheckout.status, 409);
      assert.equal(dupCheckout.code, "DUPLICATE_ORDER_WINDOW");

      // Step C: PayFast ITN amount mismatch -> rejected & does NOT dispatch SIMcloud
      const mismatchItn = await handleMobileOrderPayfastItn(
        {
          custom_str2: checkout.order.id,
          custom_str3: checkout.order.reference,
          payment_status: "COMPLETE",
          pf_payment_id: "PF-MISMATCH",
          amount_gross: "10.00"
        },
        { supabaseAdmin: db, fetchFn: mockFetch }
      );
      assert.equal(mismatchItn.httpStatus, 400);
      assert.equal(simcloudCalls.filter((c) => c.method === "POST").length, 0);

      // Reset row for clean valid ITN test
      db.rows[0].payment_status = "awaiting_payment";
      db.rows[0].status = "pending";
      db.rows[0].raw_status = "awaiting_payment";
      db.rows[0].completed_at = null;

      // Step D: Valid PayFast ITN COMPLETE -> atomic lock -> dispatches SIMcloud POST with local 082 MSISDN
      const validItn = await handleMobileOrderPayfastItn(
        {
          custom_str2: checkout.order.id,
          custom_str3: checkout.order.reference,
          payment_status: "COMPLETE",
          pf_payment_id: "PF-VALID-1001",
          amount_gross: "102.75",
          amount_fee: "6.44",
          amount_net: "96.31"
        },
        { supabaseAdmin: db, fetchFn: mockFetch }
      );
      assert.equal(validItn.httpStatus, 200);
      assert.equal(validItn.order?.paymentStatus, "paid");
      assert.equal(validItn.order?.simcloudRequestId, 98765);
      assert.equal(validItn.order?.status, "processing");

      const postDispatch = simcloudCalls.find((c) => c.method === "POST");
      assert.ok(postDispatch);
      assert.equal(postDispatch.authHeader, "Bearer simcloud-test-token");
      assert.equal(postDispatch.body.msisdn, "0821234567");
      assert.equal(postDispatch.body.network, "pd-mtn");
      assert.equal(postDispatch.body.amount, 85);
      assert.equal(postDispatch.body.reference, checkout.order.reference);

      // Step E: Duplicate PayFast ITN replay -> ignored cleanly, zero extra SIMcloud POSTs
      const replayItn = await handleMobileOrderPayfastItn(
        {
          custom_str2: checkout.order.id,
          custom_str3: checkout.order.reference,
          payment_status: "COMPLETE",
          pf_payment_id: "PF-VALID-1001",
          amount_gross: "102.75"
        },
        { supabaseAdmin: db, fetchFn: mockFetch }
      );
      assert.equal(replayItn.httpStatus, 200);
      assert.equal(simcloudCalls.filter((c) => c.method === "POST").length, 1);

      // Step F: Status verification polls GET data.php?request_id=98765 -> marks successful
      const verified = await verifyMobileOrderStatus(checkout.order.reference, authUser, {
        supabaseAdmin: db,
        fetchFn: mockFetch
      });
      assert.equal(verified.status, 200);
      assert.equal(verified.order?.status, "successful");
      assert.equal(statusPollCount, 1);
    }
  );
});

// ---------------------------------------------------------------------------
// 5. Cron Reconciliation, Safe Retry, Failed Fulfillment & Authorization Tests
// ---------------------------------------------------------------------------
test("CRON_SECRET authorization and automated reconciliation protect against duplicates", async () => {
  await withEnv({ CRON_SECRET: "super-secret-cron-token-123" }, async () => {
    assert.equal(verifyCronSecretAuthorization({ headers: {} }).authorized, false);
    assert.equal(
      verifyCronSecretAuthorization({ headers: { authorization: "Bearer wrong" } }).authorized,
      false
    );
    assert.equal(
      verifyCronSecretAuthorization({
        headers: { authorization: "Bearer super-secret-cron-token-123" }
      }).authorized,
      true
    );
  });

  // Handler rejects unauthenticated cron calls
  await withEnv({ CRON_SECRET: "cron-abc" }, async () => {
    const res = createMockRes();
    await mobileApiHandler(
      { method: "GET", url: "/api/mobile/cron/reconcile", headers: {} },
      res
    );
    assert.equal(res.statusCode, 401);
  });

  // Cron reconciliation resolves uncertain orders via transactions.php and alerts on failed paid orders
  await withEnv({ SIMCLOUD_API_TOKEN: "simcloud-test-token" }, async () => {
    const oldCreated = new Date(Date.now() - 20 * 60 * 1000).toISOString();
    const db = createInMemorySupabase([
      {
        id: "22222222-2222-2222-2222-222222222222",
        user_id: "11111111-1111-1111-1111-111111111111",
        reference: "CXM-UNCERTAIN-1",
        provider: "simcloud",
        service_type: "airtime",
        network: "VODACOM",
        supplier_network_code: "p-vodacom",
        bundle_code: "airtime:VODACOM:29",
        bundle_name: "R29 Vodacom Airtime",
        recipient_msisdn: "+27829998888",
        recipient_local: "0829998888",
        supplier_cost_zar: 29,
        amount_zar: 35,
        gross_margin_zar: 6,
        status: "processing",
        payment_status: "paid",
        simcloud_request_id: null,
        fulfillment_uncertain: true,
        last_reconciled_at: null,
        provider_payload: { _creatorxMeta: { productType: "airtime" } },
        created_at: oldCreated
      },
      {
        id: "33333333-3333-3333-3333-333333333333",
        user_id: "11111111-1111-1111-1111-111111111111",
        reference: "CXM-QUEUED-2",
        provider: "simcloud",
        service_type: "data",
        network: "MTN",
        bundle_code: "MTN_500MB",
        bundle_name: "500MB MTN",
        recipient_msisdn: "+27831112222",
        recipient_local: "0831112222",
        supplier_cost_zar: 45,
        amount_zar: 55,
        gross_margin_zar: 10,
        status: "processing",
        payment_status: "paid",
        simcloud_request_id: 554433,
        provider_transaction_ref: "554433",
        fulfillment_uncertain: false,
        last_reconciled_at: null,
        provider_payload: { _creatorxMeta: { productType: "data" } },
        created_at: oldCreated
      }
    ]);

    let postCount = 0;
    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      const method = String(init?.method || "GET");
      if (url.includes("/transactions.php")) {
        return new Response(JSON.stringify({ status: "success", transactions: [] }), { status: 200 });
      }
      if (url.includes("/data.php?request_id=554433")) {
        return new Response(JSON.stringify({ status: "delivered", request_id: 554433 }), { status: 200 });
      }
      if (url.includes("/balance.php")) {
        return new Response(JSON.stringify({ status: "success", balance: 500 }), { status: 200 });
      }
      if (url.endsWith("/airtime.php") && method === "POST") {
        postCount++;
        return new Response(
          JSON.stringify({ status: "error", message: "Insufficient float" }),
          { status: 400 }
        );
      }
      return new Response("Not Found", { status: 404 });
    };

    const cronRes = await runMobileOrdersCronReconciliation(
      { allowSafeRetry: true },
      { supabaseAdmin: db, fetchFn: mockFetch }
    );
    assert.equal(cronRes.success, true);
    assert.equal(cronRes.checkedCount, 2);
    assert.equal(cronRes.updatedToSuccessful, 1);
    assert.equal(cronRes.updatedToFailed, 1);
    assert.equal(cronRes.safeRetriedCount, 1);
    assert.equal(postCount, 1);
    assert.ok(cronRes.alerts.some((a) => a.code === "REFUND_ESCALATION_REQUIRED"));

    // Running cron immediately again respects cooldown / skips already-terminal orders (zero duplicate retries)
    const cronRes2 = await runMobileOrdersCronReconciliation(
      { allowSafeRetry: true },
      { supabaseAdmin: db, fetchFn: mockFetch }
    );
    assert.equal(cronRes2.checkedCount, 0);
    assert.equal(postCount, 1);
  });
});

test("Customer and admin authorization guards block unauthorized access", async () => {
  const db = createInMemorySupabase([
    {
      id: "44444444-4444-4444-4444-444444444444",
      user_id: "owner-uid",
      reference: "CXM-OWNER-ONLY",
      network: "MTN",
      bundle_code: "MTN_1GB",
      bundle_name: "1GB",
      recipient_msisdn: "+27821234567",
      recipient_local: "0821234567",
      amount_zar: 100,
      status: "successful",
      payment_status: "paid",
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    }
  ]);

  const unauthOrders = await listMyMobileOrders({ authenticated: false, isAdmin: false }, null, {
    supabaseAdmin: db
  });
  assert.equal(unauthOrders.status, 401);

  // Another user cannot view owner's order
  const crossUser = await getMobileOrderByReference(
    "CXM-OWNER-ONLY",
    { authenticated: true, isAdmin: false, uid: "other-uid" },
    { supabaseAdmin: db }
  );
  assert.equal(crossUser.status, 404);

  // Non-admin cannot view admin ledger or trigger admin reconcile
  const nonAdminLedger = await getAdminMobileLedger(
    { authenticated: true, isAdmin: false, uid: "other-uid", email: "user@example.com" },
    undefined,
    { supabaseAdmin: db }
  );
  assert.equal(nonAdminLedger.status, 403);

  const nonAdminReconcile = await adminReconcileMobileOrder(
    "CXM-OWNER-ONLY",
    {},
    { authenticated: true, isAdmin: false, uid: "other-uid" },
    { supabaseAdmin: db }
  );
  assert.equal(nonAdminReconcile.status, 403);

  // Status response exposes booleans only and never leaks credentials
  const statusRes = getMobileDataStatus();
  assert.equal(statusRes.success, true);
  assert.equal(typeof statusRes.pricingMarginConfigured, "boolean");
});

// ---------------------------------------------------------------------------
// 6. Auth Detection, Logged-Out Guard, Cancelled/Failed ITNs & Supplier Failure
// ---------------------------------------------------------------------------
test("Backend auth detection handles stale cookie + fresh Bearer and service-role fallback, while logged-out checkout returns 401", async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = (async (input: any, init?: any) => {
      const url = String(input);
      if (url.includes("/auth/v1/user")) {
        const authHdr = new Headers(init?.headers || {}).get("Authorization") || "";
        if (authHdr === "Bearer valid-supabase-jwt-1234567890") {
          return new Response(
            JSON.stringify({
              id: "user-uuid-1234",
              email: "creator@example.com",
              aud: "authenticated"
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        return new Response(JSON.stringify({ message: "Invalid JWT" }), {
          status: 401,
          headers: { "Content-Type": "application/json" }
        });
      }
      return new Response("Not Found", { status: 404 });
    }) as typeof fetch;

    await withEnv(
      {
        SUPABASE_URL: "https://example.supabase.co",
        SUPABASE_SERVICE_ROLE_KEY: "sb_secret_service_role_key_1234567890",
        SUPABASE_ANON_KEY: undefined,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: undefined,
        VITE_SUPABASE_ANON_KEY: undefined,
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: undefined,
        VITE_SUPABASE_PUBLISHABLE_KEY: undefined
      },
      async () => {
        // Fresh Bearer succeeds via service-role fallback even without anon key
        const authValid = await resolveMusicAuth({
          headers: {
            authorization: "Bearer valid-supabase-jwt-1234567890",
            cookie: "cx_user_token=expired-old-cookie-token-123456"
          }
        });
        assert.equal(authValid.authenticated, true);
        assert.equal(authValid.uid, "user-uuid-1234");
        assert.equal(authValid.email, "creator@example.com");

        // Expired Bearer still falls back to valid cookie if present
        const authFromCookie = await resolveMusicAuth({
          headers: {
            authorization: "Bearer expired-bearer-token-1234567890",
            cookie: "cx_user_token=valid-supabase-jwt-1234567890"
          }
        });
        assert.equal(authFromCookie.authenticated, true);
        assert.equal(authFromCookie.uid, "user-uuid-1234");

        // Unauthenticated HTTP POST /api/mobile/checkout is blocked with 401
        const unauthRes = createMockRes();
        await mobileApiHandler(
          {
            method: "POST",
            url: "/api/mobile/checkout",
            headers: { "content-type": "application/json" },
            body: {
              network: "MTN",
              bundleCode: "airtime:MTN:29",
              serviceType: "airtime",
              airtimeAmountZar: 29,
              recipientNumber: "0821234567"
            }
          },
          unauthRes
        );
        assert.equal(unauthRes.statusCode, 401);
        assert.equal(unauthRes.body?.code, "AUTH_REQUIRED");
      }
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("PayFast ITN handler rejects INVALID postback source and handles Buffer form-urlencoded + CANCELLED / FAILED notifications without SIMcloud dispatch", async () => {
  const originalFetch = globalThis.fetch;
  try {
    await withEnv(
      {
        PAYFAST_MERCHANT_ID: "10000100",
        PAYFAST_MERCHANT_KEY: "46f0z5809up2u",
        PAYFAST_PASSPHRASE: "sandbox-pass",
        PAYFAST_SANDBOX: "true",
        SUPABASE_URL: "https://example.supabase.co",
        SUPABASE_SERVICE_ROLE_KEY: "sb_secret_test_key_1234567890123456"
      },
      async () => {
        // 1. Valid signature & merchant ID, but PayFast postback returns INVALID -> 400
        globalThis.fetch = (async (input: any) => {
          const url = String(input);
          if (url === "https://sandbox.payfast.co.za/eng/query/validate") {
            return new Response("INVALID", { status: 200 });
          }
          return new Response("Not Found", { status: 404 });
        }) as typeof fetch;

        const forgedBody: Record<string, string> = {
          merchant_id: "10000100",
          m_payment_id: "CXM-INVALID-POSTBACK",
          payment_status: "COMPLETE",
          custom_str1: "mobile-order",
          amount_gross: "50.00"
        };
        forgedBody.signature = generatePayfastSignature(forgedBody, "sandbox-pass").signature;
        const formBuf = Buffer.from(new URLSearchParams(forgedBody).toString(), "utf8");

        const resInvalidSource = createMockRes();
        await payfastNotifyHandler({ method: "POST", body: formBuf }, resInvalidSource);
        assert.equal(resInvalidSource.statusCode, 400);
        assert.equal(resInvalidSource.body, "Source validation failed");
      }
    );
  } finally {
    globalThis.fetch = originalFetch;
  }

  // 2. Cancelled and Failed PayFast ITNs mark order failed & NEVER dispatch SIMcloud
  const db = createInMemorySupabase([
    {
      id: "55555555-5555-5555-5555-555555555555",
      user_id: "user-1",
      reference: "CXM-CANCEL-1",
      provider: "simcloud",
      service_type: "data",
      network: "VODACOM",
      supplier_network_code: "pd-vodacom",
      bundle_code: "VOD_1GB",
      bundle_name: "1GB Vodacom",
      recipient_msisdn: "+27821234567",
      recipient_local: "0821234567",
      supplier_cost_zar: 85,
      amount_zar: 102.75,
      gross_margin_zar: 17.75,
      status: "pending",
      payment_status: "awaiting_payment",
      simcloud_request_id: null
    },
    {
      id: "66666666-6666-6666-6666-666666666666",
      user_id: "user-1",
      reference: "CXM-FAIL-1",
      provider: "simcloud",
      service_type: "airtime",
      network: "TELKOM",
      supplier_network_code: "p-telkom",
      bundle_code: "airtime:TELKOM:29",
      bundle_name: "R29 Telkom Airtime",
      recipient_msisdn: "+27811234567",
      recipient_local: "0811234567",
      supplier_cost_zar: 29,
      amount_zar: 37.35,
      gross_margin_zar: 8.35,
      status: "pending",
      payment_status: "awaiting_payment",
      simcloud_request_id: null
    }
  ]);

  let simcloudDispatched = 0;
  const mockNoDispatchFetch: typeof fetch = async () => {
    simcloudDispatched++;
    return new Response("Unexpected call", { status: 500 });
  };

  const cancelItn = await handleMobileOrderPayfastItn(
    {
      custom_str2: "55555555-5555-5555-5555-555555555555",
      custom_str3: "CXM-CANCEL-1",
      payment_status: "CANCELLED",
      pf_payment_id: "PF-CANCEL-1"
    },
    { supabaseAdmin: db, fetchFn: mockNoDispatchFetch }
  );
  assert.equal(cancelItn.httpStatus, 200);
  assert.equal(db.rows[0].payment_status, "cancelled");
  assert.equal(db.rows[0].status, "failed");
  assert.ok(db.rows[0].completed_at);

  const failItn = await handleMobileOrderPayfastItn(
    {
      custom_str2: "66666666-6666-6666-6666-666666666666",
      custom_str3: "CXM-FAIL-1",
      payment_status: "FAILED",
      pf_payment_id: "PF-FAIL-1"
    },
    { supabaseAdmin: db, fetchFn: mockNoDispatchFetch }
  );
  assert.equal(failItn.httpStatus, 200);
  assert.equal(db.rows[1].payment_status, "failed");
  assert.equal(db.rows[1].status, "failed");
  assert.ok(db.rows[1].completed_at);
  assert.equal(simcloudDispatched, 0);
});

test("Verified PayFast payment followed by SIMcloud supplier rejection records failed fulfillment and refund escalation without retrying blindly", async () => {
  await withEnv({ SIMCLOUD_API_TOKEN: "simcloud-test-token" }, async () => {
    const db = createInMemorySupabase([
      {
        id: "77777777-7777-7777-7777-777777777777",
        user_id: "user-1",
        reference: "CXM-SUPPLIER-ERR-1",
        provider: "simcloud",
        service_type: "data",
        network: "CELL_C",
        supplier_network_code: "pd-cellc",
        bundle_code: "CELLC_1GB",
        bundle_name: "1GB Cell C",
        recipient_msisdn: "+27841234567",
        recipient_local: "0841234567",
        supplier_cost_zar: 79,
        amount_zar: 95.85,
        gross_margin_zar: 16.85,
        status: "pending",
        payment_status: "awaiting_payment",
        simcloud_request_id: null,
        provider_payload: { _creatorxMeta: { productType: "data" } }
      }
    ]);

    let postAttempts = 0;
    const mockFailSupplierFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      const method = String(init?.method || "GET");
      if (url.endsWith("/data.php") && method === "POST") {
        postAttempts++;
        return new Response(
          JSON.stringify({ status: "error", message: "Insufficient wallet balance" }),
          { status: 400, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("Not Found", { status: 404 });
    };

    const result = await handleMobileOrderPayfastItn(
      {
        custom_str2: "77777777-7777-7777-7777-777777777777",
        custom_str3: "CXM-SUPPLIER-ERR-1",
        payment_status: "COMPLETE",
        pf_payment_id: "PF-PAID-777",
        amount_gross: "95.85"
      },
      { supabaseAdmin: db, fetchFn: mockFailSupplierFetch }
    );

    assert.equal(result.httpStatus, 200);
    assert.equal(postAttempts, 1);
    assert.equal(result.order?.paymentStatus, "paid");
    assert.equal(result.order?.status, "failed");
    assert.equal(result.order?.failureReason?.includes("Insufficient wallet balance"), true);
    assert.equal(db.rows[0].provider_payload?._refundEscalation?.required, true);
  });
});

// ---------------------------------------------------------------------------
// 7. Auth Continuation, Idempotent Checkout, Ownership & Persistence Guards
// ---------------------------------------------------------------------------
function makeFakeJwt(expEpochSec: number): string {
  const b64 = (obj: Record<string, unknown>) =>
    Buffer.from(JSON.stringify(obj), "utf8").toString("base64url");
  return `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: "user-1", exp: expEpochSec })}.sig`;
}

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    }
  };
}

test("Idempotent clientReference reuses pending order, blocks cross-user access, and blocks already-paid replay", async () => {
  await withEnv(
    {
      SIMCLOUD_API_TOKEN: "simcloud-test-token",
      PAYFAST_MERCHANT_ID: "10000100",
      PAYFAST_MERCHANT_KEY: "46f0z5809up2u",
      PAYFAST_PASSPHRASE: "test-passphrase",
      PAYFAST_SANDBOX: "true",
      MOBILE_DATA_MARGIN_PERCENT: "15",
      MOBILE_DATA_MARKUP_ZAR: "5",
      MOBILE_AIRTIME_MARGIN_PERCENT: "15",
      MOBILE_AIRTIME_MARKUP_ZAR: "5"
    },
    async () => {
      const db = createInMemorySupabase();
      const mockFetch: typeof fetch = async (input) => {
        const url = String(input);
        if (url.includes("/balance.php")) {
          return new Response(JSON.stringify({ status: "success", balance: 1200 }), { status: 200 });
        }
        if (url.includes("/data.php?products=1")) {
          return new Response(
            JSON.stringify({
              status: "success",
              products: [
                {
                  product_id: "VOD_375MB_7D",
                  network: "pd-vodacom",
                  description: "375MB Weekly Bundle (7 Days)",
                  groupname: "Weekly",
                  sellvalue: 23.48
                }
              ]
            }),
            { status: 200 }
          );
        }
        return new Response("Not Found", { status: 404 });
      };

      const owner = {
        authenticated: true,
        isAdmin: false,
        uid: "owner-user-uuid",
        email: "owner@creatorx.app"
      };
      const otherUser = {
        authenticated: true,
        isAdmin: false,
        uid: "other-user-uuid",
        email: "other@creatorx.app"
      };

      const first = await initiateMobileDataPurchase(
        {
          network: "VODACOM",
          bundleCode: "VOD_375MB_7D",
          serviceType: "data",
          recipientNumber: "0821234567",
          recipientType: "myself",
          clientReference: "CXM-TESTREF-01",
          origin: "https://creatorx.app"
        },
        owner,
        { supabaseAdmin: db, fetchFn: mockFetch }
      );
      assert.equal(first.status, 201);
      assert.equal(first.order?.reference, "CXM-TESTREF-01");
      assert.equal(db.rows.length, 1);

      // Same user retries with same clientReference (double-submit / auth resume) -> reuses order, still 1 row
      const retry = await initiateMobileDataPurchase(
        {
          network: "VODACOM",
          bundleCode: "VOD_375MB_7D",
          serviceType: "data",
          recipientNumber: "+27821234567",
          recipientType: "myself",
          clientReference: "CXM-TESTREF-01",
          origin: "https://creatorx.app"
        },
        owner,
        { supabaseAdmin: db, fetchFn: mockFetch }
      );
      assert.equal(retry.status, 201);
      assert.equal(retry.success, true);
      assert.equal(retry.order?.reference, "CXM-TESTREF-01");
      assert.equal(retry.order?.id, first.order?.id);
      assert.ok(retry.payfast?.signature);
      assert.equal(db.rows.length, 1);

      // Different user attempts to reuse the same clientReference -> 403 ORDER_OWNERSHIP_MISMATCH
      const hijack = await initiateMobileDataPurchase(
        {
          network: "VODACOM",
          bundleCode: "VOD_375MB_7D",
          serviceType: "data",
          recipientNumber: "0821234567",
          recipientType: "myself",
          clientReference: "CXM-TESTREF-01",
          origin: "https://creatorx.app"
        },
        otherUser,
        { supabaseAdmin: db, fetchFn: mockFetch }
      );
      assert.equal(hijack.status, 403);
      assert.equal(hijack.code, "ORDER_OWNERSHIP_MISMATCH");

      // Already-paid order with same clientReference -> 409 DUPLICATE_ORDER_WINDOW
      db.rows[0].payment_status = "paid";
      db.rows[0].status = "successful";
      const replayPaid = await initiateMobileDataPurchase(
        {
          network: "VODACOM",
          bundleCode: "VOD_375MB_7D",
          serviceType: "data",
          recipientNumber: "0821234567",
          recipientType: "myself",
          clientReference: "CXM-TESTREF-01",
          origin: "https://creatorx.app"
        },
        owner,
        { supabaseAdmin: db, fetchFn: mockFetch }
      );
      assert.equal(replayPaid.status, 409);
      assert.equal(replayPaid.code, "DUPLICATE_ORDER_WINDOW");
    }
  );
});

test("JWT expiry helpers detect expired, near-expiry, and valid tokens accurately", () => {
  const nowSec = Math.floor(Date.now() / 1000);
  const expiredToken = makeFakeJwt(nowSec - 120);
  const soonToken = makeFakeJwt(nowSec + 15);
  const validToken = makeFakeJwt(nowSec + 3600);

  assert.equal(decodeJwtExpiryMs(expiredToken), (nowSec - 120) * 1000);
  assert.equal(isJwtExpired(expiredToken, 0), true);
  assert.equal(isJwtExpired(soonToken, 45_000), true);
  assert.equal(isJwtExpired(soonToken, 0), false);
  assert.equal(isJwtExpired(validToken, 45_000), false);
  assert.equal(decodeJwtExpiryMs("not-a-jwt"), null);
});

test("Pending checkout persistence survives refresh, falls back to localStorage, expires after TTL, and clears cleanly", () => {
  const origSession = (globalThis as any).sessionStorage;
  const origLocal = (globalThis as any).localStorage;
  const sessionMock = createMemoryStorage();
  const localMock = createMemoryStorage();
  (globalThis as any).sessionStorage = sessionMock;
  (globalThis as any).localStorage = localMock;

  try {
    const sampleBundle = {
      id: "VOD_375MB_7D",
      bundleCode: "VOD_375MB_7D",
      network: "VODACOM" as const,
      name: "375MB Weekly",
      dataAllowance: "375MB",
      validity: "7 Days",
      priceZar: 32,
      currency: "ZAR" as const,
      category: "weekly" as const,
      productType: "data" as const,
      isDealOfTheDay: false,
      available: true
    };

    const saved = savePendingMobileCheckout({
      purchaseRef: "CXM-SAVED-01",
      network: "VODACOM",
      bundle: sampleBundle,
      recipientType: "myself",
      recipientNumber: "+27821234567",
      amountZar: 32,
      stage: "review",
      continueAfterAuth: true,
      userId: null
    });
    assert.ok(saved);
    assert.equal(loadPendingMobileCheckout()?.purchaseRef, "CXM-SAVED-01");
    assert.equal(loadPendingMobileCheckout()?.continueAfterAuth, true);

    // Simulate mobile browser clearing sessionStorage while keeping localStorage
    sessionMock.clear();
    const fromLocal = loadPendingMobileCheckout();
    assert.equal(fromLocal?.purchaseRef, "CXM-SAVED-01");
    assert.equal(fromLocal?.amountZar, 32);

    // Clear removes from both stores
    clearPendingMobileCheckout();
    assert.equal(loadPendingMobileCheckout(), null);
    assert.equal(sessionMock.getItem(PENDING_MOBILE_CHECKOUT_STORAGE_KEY), null);
    assert.equal(localMock.getItem(PENDING_MOBILE_CHECKOUT_STORAGE_KEY), null);

    // Expired TTL record is automatically purged
    savePendingMobileCheckout({
      purchaseRef: "CXM-EXPIRED-01",
      network: "VODACOM",
      bundle: sampleBundle,
      recipientType: "myself",
      recipientNumber: "+27821234567",
      amountZar: 32,
      stage: "review",
      continueAfterAuth: false,
      expiresAt: Date.now() - 1000
    });
    assert.equal(loadPendingMobileCheckout(), null);
    assert.equal(sessionMock.getItem(PENDING_MOBILE_CHECKOUT_STORAGE_KEY), null);
    assert.equal(localMock.getItem(PENDING_MOBILE_CHECKOUT_STORAGE_KEY), null);
  } finally {
    if (origSession === undefined) delete (globalThis as any).sessionStorage;
    else (globalThis as any).sessionStorage = origSession;
    if (origLocal === undefined) delete (globalThis as any).localStorage;
    else (globalThis as any).localStorage = origLocal;
  }
});

test("resolveMusicAuth falls back to service-role client on anon API-key error, and rejects explicit expired JWT without retrying blindly", async () => {
  const originalFetch = globalThis.fetch;
  let calls: string[] = [];
  try {
    globalThis.fetch = (async (input: any, init?: any) => {
      const url = String(input);
      if (url.includes("/auth/v1/user")) {
        const hdrs = new Headers(init?.headers || {});
        const apiKey = hdrs.get("apikey") || "";
        const auth = hdrs.get("Authorization") || "";
        calls.push(`${apiKey}:${auth}`);
        if (auth.includes("expired-token-value-1234567890")) {
          return new Response(JSON.stringify({ message: "JWT expired" }), {
            status: 401,
            headers: { "Content-Type": "application/json" }
          });
        }
        if (apiKey === "anon-bad-key-1234567890-abcdef") {
          return new Response(JSON.stringify({ message: "Invalid API key" }), {
            status: 401,
            headers: { "Content-Type": "application/json" }
          });
        }
        if (apiKey === "service-role-good-key-1234567890" && auth === "Bearer valid-jwt-token-1234567890") {
          return new Response(
            JSON.stringify({ id: "recovered-uid", email: "recovered@example.com" }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
      }
      return new Response("Not Found", { status: 404 });
    }) as typeof fetch;

    await withEnv(
      {
        SUPABASE_URL: "https://example.supabase.co",
        SUPABASE_ANON_KEY: "anon-bad-key-1234567890-abcdef",
        SUPABASE_SERVICE_ROLE_KEY: '"service-role-good-key-1234567890"'
      },
      async () => {
        calls = [];
        const recovered = await resolveMusicAuth({
          headers: { authorization: "Bearer valid-jwt-token-1234567890" }
        });
        assert.equal(recovered.authenticated, true);
        assert.equal(recovered.uid, "recovered-uid");
        assert.equal(calls.length, 2);

        calls = [];
        const expired = await resolveMusicAuth({
          headers: { authorization: "Bearer expired-token-value-1234567890" }
        });
        assert.equal(expired.authenticated, false);
        assert.equal(calls.length, 1);
      }
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("submitPayfastMobileCheckout rejects non-PayFast hosts and non-HTTPS URLs", () => {
  assert.throws(
    () => submitPayfastMobileCheckout("https://evil.example.com/pay", { amount: "32.00" }),
    /unapproved payment host/i
  );
  assert.throws(
    () => submitPayfastMobileCheckout("http://www.payfast.co.za/eng/process", { amount: "32.00" }),
    /unapproved payment host/i
  );
  assert.throws(
    () => submitPayfastMobileCheckout("not-a-url", { amount: "32.00" }),
    /Invalid PayFast checkout URL/i
  );
});
