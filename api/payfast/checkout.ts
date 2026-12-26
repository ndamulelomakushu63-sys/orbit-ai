import crypto from "crypto";

function cleanEnvValue(value?: string): string {
  return String(value || "")
    .trim()
    .replace(/^["']+|["']+$/g, "")
    .trim();
}

function encodePayfastValue(value: unknown): string {
  return encodeURIComponent(String(value ?? "").trim())
    .replace(/!/g, "%21")
    .replace(/'/g, "%27")
    .replace(/\(/g, "%28")
    .replace(/\)/g, "%29")
    .replace(/\*/g, "%2A")
    .replace(/%20/g, "+");
}

function generatePayfastSignature(data: Record<string, any>, passphrase?: string): { pfParamString: string; signature: string } {
  let pfOutput = "";
  for (const key in data) {
    if (Object.prototype.hasOwnProperty.call(data, key) && key !== "signature") {
      const val = data[key];
      if (val !== undefined && val !== null && String(val).trim() !== "") {
        pfOutput += `${key}=${encodePayfastValue(val)}&`;
      }
    }
  }

  let pfParamString = pfOutput.slice(0, -1);

  const cleanPass = cleanEnvValue(passphrase);
  if (cleanPass && cleanPass !== "null" && cleanPass !== "undefined") {
    pfParamString += `&passphrase=${encodePayfastValue(cleanPass)}`;
  }

  const signature = crypto.createHash("md5").update(pfParamString).digest("hex");
  return { pfParamString, signature };
}

export default async function handler(req: any, res: any) {
  if (req.method !== "POST") {
    res.setHeader("Allow", ["POST"]);
    return res.status(405).json({ error: `Method ${req.method} not allowed` });
  }

  try {
    const { userId, plan, email, name, businessId } = req.body || {};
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

    const merchantId = cleanEnvValue(process.env.PAYFAST_MERCHANT_ID);
    const merchantKey = cleanEnvValue(process.env.PAYFAST_MERCHANT_KEY);
    const passphrase = cleanEnvValue(process.env.PAYFAST_PASSPHRASE);

    if (!merchantId || !merchantKey) {
      return res.status(500).json({ error: "Server payment configuration error: PAYFAST_MERCHANT_ID and PAYFAST_MERCHANT_KEY environment variables are required." });
    }

    const host = req.headers?.host;
    const protocol = req.headers?.["x-forwarded-proto"] || "https";
    const origin = process.env.PUBLIC_SITE_URL || process.env.APP_URL || (host ? `${protocol}://${host}` : "https://creator-x-eosin.vercel.app");

    let returnUrl = `${origin}?payment_success=true`;
    let cancelUrl = `${origin}?payment_cancelled=true`;
    if (plan === "business-registration" && businessId) {
      returnUrl += `&plan=business-registration&business_id=${businessId}`;
      cancelUrl += `&plan=business-registration&business_id=${businessId}`;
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
    }

    const { signature } = generatePayfastSignature(data, passphrase);

    const queryParts: string[] = [];
    for (const key in data) {
      if (Object.prototype.hasOwnProperty.call(data, key) && data[key] !== undefined && data[key] !== null && String(data[key]).trim() !== "") {
        queryParts.push(`${key}=${encodePayfastValue(data[key])}`);
      }
    }
    queryParts.push(`signature=${signature}`);
    const queryString = queryParts.join("&");

    const isSandbox = merchantId === "10000100" || cleanEnvValue(process.env.PAYFAST_SANDBOX).toLowerCase() === "true";
    const checkoutBaseUrl = isSandbox 
      ? "https://sandbox.payfast.co.za/eng/process" 
      : "https://www.payfast.co.za/eng/process";

    const checkoutUrl = `${checkoutBaseUrl}?${queryString}`;

    console.log(`[PayFast Checkout] Initiated for Plan: ${plan}, Amount: ${amount}, Sandbox: ${isSandbox}`);

    return res.status(200).json({ checkoutUrl });
  } catch (error: any) {
    console.error("[PayFast Checkout Error] Exact server failure stack:", error);
    return res.status(500).json({ 
      error: error.message || "Failed to initiate PayFast checkout session due to server error" 
    });
  }
}
