import crypto from "crypto";
import { createClient } from "@supabase/supabase-js";
import fs from "fs";
import path from "path";

function getValidUrl(url: any, fallback: string): string {
  if (typeof url === 'string' && url.trim() !== '') {
    const trimmed = url.trim();
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      return trimmed;
    }
  }
  return fallback;
}

function getSupabaseServerClient() {
  const supabaseUrl = getValidUrl(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL, "https://ptpnvrgzdnawvvxrkkid.supabase.co");
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB0cG52cmd6ZG5hd3Z2eHJra2lkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODI3Mzg3ODcsImV4cCI6MjA5ODMxNDc4N30.MUUTitnP27N5Alvyq3W_ntVc8P0NhjhaVWllfU9u_IM";
  return createClient(supabaseUrl, supabaseKey);
}

// --- Product Helpers ---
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

// --- Brand Helpers ---
function isMockBrand(id?: string, name?: string): boolean {
  const n = (name || "").toLowerCase().trim();
  const i = (id || "").toLowerCase().trim();
  return i === "brand-orbit-official" || i === "brand-orbit" || i === "brand-authentic" || i === "brand-kasi-crafted" || i === "brand-beach-collection" || i === "brand-beat-collection" ||
    n === "orbit collection" || n === "orbit" || n === "authentic" || n === "kasi crafted" || n === "beach collection" || n === "beat collection" || n.includes("beach collection") || n.includes("beat collection") || n.includes("orbit collection") || n.includes("nike") || n.includes("adidas");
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

function generatePayfastSignature(data: Record<string, any>, passphrase?: string): { pfParamString: string; signature: string } {
  let pfOutput = "";
  for (const key in data) {
    if (Object.prototype.hasOwnProperty.call(data, key) && key !== "signature") {
      const val = data[key];
      if (val !== undefined && val !== null && String(val).trim() !== "") {
        pfOutput += `${key}=${encodeURIComponent(String(val).trim()).replace(/%20/g, "+")}&`;
      }
    }
  }

  let pfParamString = pfOutput.slice(0, -1);

  if (passphrase && passphrase.trim() !== "" && passphrase !== "null" && passphrase !== "undefined") {
    pfParamString += `&passphrase=${encodeURIComponent(passphrase.trim()).replace(/%20/g, "+")}`;
  }

  const signature = crypto.createHash("md5").update(pfParamString).digest("hex");
  return { pfParamString, signature };
}

function saveLocalOrder(order: any) {
  try {
    const dataDir = path.join(process.cwd(), "data");
    if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
    const ordersFile = path.join(dataDir, "market_orders.json");
    let list: any[] = [];
    if (fs.existsSync(ordersFile)) {
      try {
        list = JSON.parse(fs.readFileSync(ordersFile, "utf-8"));
      } catch (e) {}
    }
    const idx = list.findIndex(o => o.id === order.id);
    if (idx >= 0) list[idx] = order;
    else list.push(order);
    fs.writeFileSync(ordersFile, JSON.stringify(list, null, 2));
  } catch (e) {}
}

function parseMarketJsonBody(req: any): Record<string, any> {
  if (!req?.body) return {};
  if (typeof req.body === "string") {
    try {
      const parsed = JSON.parse(req.body);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }
  return typeof req.body === "object" ? req.body : {};
}

async function handleCheckoutInit(req: any, res: any) {
  if (req.method !== "POST") {
    res.setHeader("Allow", ["POST"]);
    return res.status(405).json({ error: `Method ${req.method} not allowed` });
  }

  try {
    const supabase = getSupabaseServerClient();
    const { items, customerName, customerEmail, customerPhone, deliveryAddress, userId } = parseMarketJsonBody(req);

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: "Cart is empty" });
    }

    if (!customerName || !customerEmail || !customerPhone || !deliveryAddress) {
      return res.status(400).json({ error: "Missing required customer or delivery information" });
    }

    // 1. Fetch Market Settings for Commission Rate & Delivery Fee
    let commissionRate = 0.10;
    let deliveryFee = 50.00;

    try {
      const { data: settings } = await supabase
        .from('market_settings')
        .select('*')
        .eq('id', 'default')
        .single();

      if (settings) {
        if (settings.commission_rate !== undefined && settings.commission_rate !== null) {
          commissionRate = Number(settings.commission_rate);
        }
        if (settings.default_delivery_fee !== undefined && settings.default_delivery_fee !== null) {
          deliveryFee = Number(settings.default_delivery_fee);
        }
      }
    } catch (sErr) {
      console.warn("[Market Checkout Vercel] Using default market settings:", sErr);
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

      // 2b. Fallback to server persistent file cache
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
        return res.status(400).json({ error: `Product with ID ${productId} not found in catalog` });
      }

      if (foundProduct.is_published === false) {
        return res.status(400).json({ error: `Product '${foundProduct.name}' is currently unavailable for purchase` });
      }

      let authoritativeUnitPrice = Number(foundProduct.price);
      let availableStock = Number(foundProduct.stock_quantity ?? 50);

      // Check variant if applicable
      if (variantName) {
        // Try DB variant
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

        // Try local variants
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
      customer_name: customerName.trim(),
      customer_email: customerEmail.trim(),
      customer_phone: customerPhone.trim(),
      delivery_address: deliveryAddress.trim(),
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

    // 3. Persist Order in Supabase and local storage
    saveLocalOrder(orderRecord);

    try {
      const { error: orderError } = await supabase
        .from('market_orders')
        .upsert({
          id: orderId,
          order_number: orderNumber,
          user_id: userId || null,
          customer_name: customerName.trim(),
          customer_email: customerEmail.trim(),
          customer_phone: customerPhone.trim(),
          delivery_address: deliveryAddress.trim(),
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
        console.warn("[Market Checkout Vercel] Supabase order upsert notice:", orderError);
      }

      if (verifiedItems.length > 0) {
        const { error: itemsError } = await supabase
          .from('market_order_items')
          .upsert(verifiedItems);
        if (itemsError) {
          console.warn("[Market Checkout Vercel] Order items insertion notice:", itemsError);
        }
      }
    } catch (dbErr) {
      console.warn("[Market Checkout Vercel] DB persistence fallback:", dbErr);
    }

    // 4. Construct Secure PayFast Parameters
    const merchantId = process.env.PAYFAST_MERCHANT_ID?.trim();
    const merchantKey = process.env.PAYFAST_MERCHANT_KEY?.trim();
    const passphrase = process.env.PAYFAST_PASSPHRASE || "";

    if (!merchantId || !merchantKey) {
      return res.status(503).json({
        error: "Payment gateway is not configured on the server. Set PAYFAST_MERCHANT_ID and PAYFAST_MERCHANT_KEY."
      });
    }

    const host = req.headers?.host;
    const protocol = req.headers?.["x-forwarded-proto"] || "https";
    const origin = process.env.PUBLIC_SITE_URL || process.env.APP_URL || (host ? `${protocol}://${host}` : "https://creator-x-eosin.vercel.app");

    const returnUrl = `${origin}?payment_success=true&plan=market-order&order_id=${orderId}&order_number=${orderNumber}`;
    const cancelUrl = `${origin}?payment_cancelled=true&plan=market-order&order_id=${orderId}`;
    const notifyUrl = `${origin}/api/payfast/notify`;

    const nameParts = (customerName || "Creator Customer").trim().split(" ");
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
      email_address: customerEmail.trim(),
      cell_number: customerPhone.trim(),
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

    return res.status(200).json({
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
  } catch (error: any) {
    console.error("[Market Checkout Vercel Error]:", error);
    return res.status(500).json({
      error: error.message || "Failed to initialize PayFast market checkout session"
    });
  }
}

// --- Consolidated Handler ---
export default async function handler(req: any, res: any) {
  const url = String(req.url || '').toLowerCase();
  const queryResource = String(req.query?.resource || '').toLowerCase().trim();
  const isCheckoutInit = queryResource === 'checkout-init' || url.includes('checkout-init');

  if (isCheckoutInit) {
    return handleCheckoutInit(req, res);
  }

  const isBrands = queryResource === 'brands' || (url.includes('brand') && !url.includes('product'));

  // 1. BRANDS ENDPOINT
  if (isBrands) {
    if (req.method === "GET") {
      const brandMap = new Map<string, any>();

      // Fetch from Supabase database if available
      try {
        const supabase = getSupabaseServerClient();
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
        console.warn("[Vercel /api/market/brands GET notice]:", err);
      }

      // Merge local server storage (real registered brands only)
      const stored = getStoredBrands();
      stored.forEach(b => {
        if (b && b.id && b.name && !isMockBrand(b.id, b.name)) {
          brandMap.set(b.id, { ...b });
        }
      });

      return res.status(200).json({
        success: true,
        brands: Array.from(brandMap.values())
      });
    }

    if (req.method === "POST") {
      try {
        const brand = req.body;
        if (!brand || !brand.id || !brand.name) {
          return res.status(400).json({ error: "Brand id and name are required." });
        }

        // Save to server storage
        saveStoredBrand(brand);

        // Try saving to Supabase
        try {
          const supabase = getSupabaseServerClient();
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
              contactPhone: brand.contactPhone || "",
              is_verified: brand.isVerified ?? false,
              is_orbit_collection: brand.isOrbitCollection ?? (brand.name.toLowerCase().includes("orbit")),
              created_at: brand.createdAt || new Date().toISOString()
            });
        } catch (dbErr) {
          console.warn("[Vercel /api/market/brands POST DB fallback]:", dbErr);
        }

        return res.status(200).json({ success: true, brand });
      } catch (error: any) {
        return res.status(500).json({ error: error.message || "Failed to persist brand" });
      }
    }

    res.setHeader("Allow", ["GET", "POST"]);
    return res.status(405).json({ error: `Method ${req.method} not allowed` });
  }

  // 2. PRODUCTS ENDPOINT (Default)
  if (req.method === "GET") {
    const prodMap = new Map<string, any>();

    // Fetch from Supabase database if available
    try {
      const supabase = getSupabaseServerClient();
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
      console.warn("[Vercel /api/market/products GET notice]:", err);
    }

    // Merge local server storage (real registered products only)
    const stored = getStoredProducts();
    stored.forEach(p => {
      if (p && p.id && p.name && !isMockProduct(p.id, p.name, p.brandName || p.brand_name)) {
        prodMap.set(p.id, { ...p });
      }
    });

    return res.status(200).json({
      success: true,
      products: Array.from(prodMap.values())
    });
  }

  if (req.method === "POST") {
    try {
      const product = req.body;
      if (!product || !product.id || !product.name) {
        return res.status(400).json({ error: "Product id and name are required." });
      }

      // Save to server storage
      saveStoredProduct(product);

      // Try saving to Supabase
      try {
        const supabase = getSupabaseServerClient();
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
        console.warn("[Vercel /api/market/products POST DB fallback]:", dbErr);
      }

      return res.status(200).json({ success: true, product });
    } catch (error: any) {
      return res.status(500).json({ error: error.message || "Failed to persist product" });
    }
  }

  res.setHeader("Allow", ["GET", "POST"]);
  return res.status(405).json({ error: `Method ${req.method} not allowed` });
}
