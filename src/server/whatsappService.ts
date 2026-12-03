import axios from "axios";
import { isNotificationsDisabled } from "./outboundGuard";

export interface SendCouponWhatsAppParams {
  mobile: string;
  customerName: string;
  shopName: string;
  couponCode: string;
  drawDate?: string;
  imageUrl?: string;
  pdfUrl?: string;
  dryRun?: boolean;
}

export interface WhatsAppSendResult {
  success: boolean;
  messageId?: string;
  response?: any;
  error?: string;
}

export interface PdfValidationResult {
  valid: boolean;
  pages: number;
  httpStatus?: number;
  contentType?: string;
  sizeBytes?: number;
  error?: string;
}

/**
 * Formats a raw draw date string or Date object into 'DD/MM/YYYY' format.
 * Returns empty string if date is missing or invalid (never silently substitutes a fabricated date).
 */
export function formatDrawDateToDDMMYYYY(rawDate: string | Date | null | undefined): string {
  if (!rawDate) return "";
  if (typeof rawDate === "string") {
    const trimmed = rawDate.trim();
    if (!trimmed) return "";
    // If already in DD/MM/YYYY format:
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(trimmed)) {
      return trimmed;
    }
    // If in YYYY-MM-DD format (e.g. from SQL DATE_FORMAT(draw_date, '%Y-%m-%d')):
    const ymdMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (ymdMatch) {
      const [, y, m, d] = ymdMatch;
      return `${d}/${m}/${y}`;
    }
    // Try parsing as ISO Date or date string:
    const parsed = new Date(trimmed);
    if (!isNaN(parsed.getTime())) {
      const day = String(parsed.getDate()).padStart(2, "0");
      const month = String(parsed.getMonth() + 1).padStart(2, "0");
      const year = parsed.getFullYear();
      return `${day}/${month}/${year}`;
    }
    return trimmed;
  }
  if (rawDate instanceof Date && !isNaN(rawDate.getTime())) {
    const day = String(rawDate.getDate()).padStart(2, "0");
    const month = String(rawDate.getMonth() + 1).padStart(2, "0");
    const year = rawDate.getFullYear();
    return `${day}/${month}/${year}`;
  }
  return "";
}

/**
 * Validates that a coupon PDF URL returns HTTP 200, Content-Type: application/pdf,
 * and contains exactly 2 A4 pages before allowing WhatsApp dispatch.
 */
export async function validateCouponPdfUrl(pdfUrl: string): Promise<PdfValidationResult> {
  try {
    const response = await axios.get(pdfUrl, {
      responseType: "arraybuffer",
      timeout: 10000,
      validateStatus: () => true
    });

    const httpStatus = response.status;
    const rawContentType = response.headers["content-type"];
    const contentType = typeof rawContentType === "string" ? rawContentType : String(rawContentType || "");
    const sizeBytes = response.data ? response.data.length : 0;

    if (httpStatus !== 200) {
      return {
        valid: false,
        pages: 0,
        httpStatus,
        contentType,
        sizeBytes,
        error: `PDF endpoint returned HTTP status ${httpStatus}`
      };
    }

    if (!contentType.toLowerCase().includes("application/pdf")) {
      return {
        valid: false,
        pages: 0,
        httpStatus,
        contentType,
        sizeBytes,
        error: `Invalid Content-Type "${contentType}", expected "application/pdf"`
      };
    }

    const buffer = Buffer.from(response.data);
    const str = buffer.toString("latin1");
    const countMatch = str.match(/\/Type\s*\/Pages[^>]*\/Count\s+(\d+)/);
    let pages = countMatch ? parseInt(countMatch[1], 10) : 0;
    if (!pages) {
      const pageMatches = str.match(/\/Type\s*\/Page\b/g);
      pages = pageMatches ? pageMatches.length : 0;
    }

    if (pages !== 2) {
      return {
        valid: false,
        pages,
        httpStatus,
        contentType,
        sizeBytes,
        error: `PDF has ${pages} page(s), required exactly 2 A4 pages`
      };
    }

    return {
      valid: true,
      pages,
      httpStatus,
      contentType,
      sizeBytes
    };
  } catch (err: any) {
    return {
      valid: false,
      pages: 0,
      error: `Failed to fetch/validate PDF: ${err.message}`
    };
  }
}

/**
 * AiSensy WhatsApp Service
 * Handles customer coupon notification dispatch via AiSensy Campaign API v2.
 *
 * Approved Template Name: bjhandr (replaces legacy dhanlakshmi_intial_22zfz)
 * Campaign Name: Dhanlaxmi Events
 *
 * Approved 5-Variable Mapping:
 * {{1}} -> Customer Name (e.g., "राहुल पाटील")
 * {{2}} -> Shop Name (e.g., "श्री गणेश ट्रेडर्स")
 * {{3}} -> Coupon Number (e.g., "DM0D4QCX5")
 * {{4}} -> Draw Date in DD/MM/YYYY format (e.g., "29/11/2026")
 * {{5}} -> Authoritative Coupon Download URL (e.g., "https://bjdhanlakshmimahaevents.in/dl/DM0D4QCX5")
 */
export async function sendAiSensyCouponWhatsApp(
  params: SendCouponWhatsAppParams,
  pool?: any
): Promise<WhatsAppSendResult> {
  if (isNotificationsDisabled()) {
    console.warn("[OUTBOUND-GUARD] sendAiSensyCouponWhatsApp skipped: NOTIFICATIONS_DISABLED=true");
    return { success: false, error: "NOTIFICATIONS_DISABLED" };
  }
  const AISENSY_API_KEY = process.env.AISENSY_API_KEY || "";
  const AISENSY_CAMPAIGN_NAME = process.env.AISENSY_CAMPAIGN_NAME || "Dhanlaxmi Events";
  const AISENSY_API_URL = process.env.AISENSY_API_URL || "https://backend.aisensy.com/campaign/t1/api/v2";

  // 1. Sanitize input variables
  const cleanName = (params.customerName || "").trim();
  const cleanShop = (params.shopName || "").trim();
  const cleanCode = (params.couponCode || "").trim();

  // Normalize mobile number: strip non-digits, trim country codes
  let digits = (params.mobile || "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith("0")) {
    digits = digits.slice(1);
  }

  const maskedMobile = digits.length >= 4 ? `******${digits.slice(-4)}` : "******";

  if (!digits || digits.length !== 10) {
    const errorMsg = `Invalid 10-digit mobile number: ${digits ? maskedMobile : "empty"}`;
    console.warn(`[WhatsApp][AiSensy] ${errorMsg}`);
    await recordWhatsAppLog(pool, digits || params.mobile, { error: errorMsg }, "FAILED");
    return { success: false, error: errorMsg };
  }

  // 2. Resolve Authoritative Active Draw Date
  let rawDrawDate = (params.drawDate || "").trim();
  if (!rawDrawDate && pool) {
    try {
      const [rows]: any = await pool.query(
        "SELECT DATE_FORMAT(draw_date, '%Y-%m-%d') as draw_date FROM draw_settings WHERE id = 1 LIMIT 1"
      );
      if (rows && rows.length > 0 && rows[0].draw_date) {
        rawDrawDate = String(rows[0].draw_date).trim();
      }
    } catch (err: any) {
      console.error("[WhatsApp][AiSensy] Failed to fetch draw date from DB:", err.message);
    }
  }
  const formattedDrawDate = formatDrawDateToDDMMYYYY(rawDrawDate);

  // 3. Resolve Authoritative Production Coupon Download URL
  let rawAppUrl = (process.env.APP_URL || "https://bjdhanlakshmimahaevents.in").trim().replace(/\/+$/, "");
  if (!rawAppUrl || rawAppUrl.includes("localhost") || rawAppUrl.includes("127.0.0.1")) {
    rawAppUrl = "https://bjdhanlakshmimahaevents.in";
  }
  const couponDownloadUrl = cleanCode ? `${rawAppUrl}/dl/${encodeURIComponent(cleanCode)}` : "";

  // 4. Build Exactly 5 Parameters for Approved Template 'bjhandr'
  const templateParams = [
    cleanName,          // {{1}} Customer Name
    cleanShop,          // {{2}} Shop Name
    cleanCode,          // {{3}} Coupon Number
    formattedDrawDate,  // {{4}} Draw Date (DD/MM/YYYY)
    couponDownloadUrl   // {{5}} Coupon Download URL
  ];

  // International format for India as required by AiSensy API
  const destination = `+91${digits}`;

  const payload: Record<string, any> = {
    apiKey: AISENSY_API_KEY,
    campaignName: AISENSY_CAMPAIGN_NAME,
    destination: destination,
    userName: cleanName || "Customer",
    templateParams: templateParams
  };

  // 5. Validate API credentials
  if (!AISENSY_API_KEY) {
    const warningMsg = "AISENSY_API_KEY is not configured in environment. WhatsApp message dispatch skipped.";
    console.warn(`[WhatsApp][AiSensy] ${warningMsg}`);
    await recordWhatsAppLog(pool, digits, {
      warning: warningMsg,
      campaign: AISENSY_CAMPAIGN_NAME,
      template: "bjhandr",
      templateParams: templateParams
    }, "FAILED");
    return { success: false, error: warningMsg };
  }

  // Safety dry-run support: if dryRun is requested, log payload and safely return without sending real message
  if (params.dryRun || process.env.AISENSY_DRY_RUN === "true") {
    console.log("[WhatsApp][AiSensy] DRY RUN MODE: Payload verified, skipping live HTTP dispatch.");
    const maskedPayload = {
      ...payload,
      apiKey: payload.apiKey ? `[MASKED_KEY_LEN_${payload.apiKey.length}]` : ""
    };
    return {
      success: true,
      messageId: "DRY_RUN_VERIFIED",
      response: {
        dryRun: true,
        campaign: AISENSY_CAMPAIGN_NAME,
        template: "bjhandr",
        templateParams: payload.templateParams,
        maskedPayload
      }
    };
  }

  console.log("[WhatsApp][AiSensy] START");
  console.log(`[WhatsApp][AiSensy] recipient: ${maskedMobile} (${destination})`);
  console.log(`[WhatsApp][AiSensy] campaign: ${AISENSY_CAMPAIGN_NAME}`);
  console.log(`[WhatsApp][AiSensy] template: bjhandr`);
  console.log(`[WhatsApp][AiSensy] coupon: ${cleanCode}`);
  console.log("[WhatsApp][AiSensy] variables (5 params):");
  console.log(`  {{1}} customerName: ${cleanName}`);
  console.log(`  {{2}} shopName: ${cleanShop}`);
  console.log(`  {{3}} couponCode: ${cleanCode}`);
  console.log(`  {{4}} drawDate: ${formattedDrawDate}`);
  console.log(`  {{5}} couponDownloadUrl: ${couponDownloadUrl}`);
  console.log("[WhatsApp][AiSensy] request started");

  try {
    const response = await axios.post(AISENSY_API_URL, payload, {
      headers: { "Content-Type": "application/json" },
      timeout: 15000,
      validateStatus: () => true // Allow non-2xx status to be handled cleanly without throwing
    });

    const resData = response.data;
    const messageId = resData?.submitted_message_id || resData?.messageId || resData?.data?.messageId;
    const isSuccess =
      (response.status === 200 || response.status === 201) &&
      (resData?.success === true ||
       resData?.success === "true" ||
       resData?.status === "success" ||
       resData?.status === "submitted" ||
       Boolean(resData?.submitted_message_id) ||
       Boolean(resData?.messageId) ||
       Boolean(resData?.data));

    const statusText = isSuccess ? "SUCCESS" : "FAILED";
    console.log(`[WhatsApp][AiSensy] HTTP status: ${response.status}`);
    console.log(`[WhatsApp][AiSensy] result: ${statusText}`);
    console.log("[WhatsApp][AiSensy] END");

    // Template Compatibility Safeguard diagnostic check
    const isParamMismatch =
      resData?.message?.includes("Template params does not match") ||
      resData?.message?.includes("Media URL Missing");
    const isCampaignMissing =
      resData?.message?.includes("Campaign does not exist");

    if (isParamMismatch) {
      console.warn(
        `[WhatsApp][AiSensy] Template Compatibility Blocker: The active AiSensy campaign "${AISENSY_CAMPAIGN_NAME}" returned "${resData?.message}". It is still bound to the legacy template expecting 6 parameters with media header. In the AiSensy dashboard, the API Campaign must be updated to use approved template "bjhandr" with 5 parameters.`
      );
    } else if (isCampaignMissing) {
      console.warn(
        `[WhatsApp][AiSensy] Campaign Blocker: Campaign "${AISENSY_CAMPAIGN_NAME}" does not exist in AiSensy. Please create or set live the API Campaign in the AiSensy dashboard.`
      );
    }

    // Safe summary for whatsapp_logs (never include API key or secrets)
    const logSummary = {
      provider: "AiSensy",
      campaign: AISENSY_CAMPAIGN_NAME,
      template: "bjhandr",
      destination: destination,
      templateParams: templateParams,
      httpStatus: response.status,
      responseSummary: messageId ? { messageId } : (resData?.message || resData?.status || "processed")
    };

    await recordWhatsAppLog(pool, digits, logSummary, statusText);

    if (isSuccess) {
      return {
        success: true,
        messageId: messageId,
        response: resData
      };
    } else {
      return {
        success: false,
        error: resData?.message || `HTTP ${response.status}: ${JSON.stringify(resData)}`,
        response: resData
      };
    }
  } catch (err: any) {
    console.error("[WhatsApp][AiSensy] HTTP error / exception:", err.message);
    console.log("[WhatsApp][AiSensy] result: FAILED");
    console.log("[WhatsApp][AiSensy] END");

    const errorSummary = {
      provider: "AiSensy",
      campaign: AISENSY_CAMPAIGN_NAME,
      template: "bjhandr",
      templateParams: templateParams,
      error: err.message
    };
    await recordWhatsAppLog(pool, digits, errorSummary, "FAILED");

    return {
      success: false,
      error: err.message
    };
  }
}

/**
 * Safely records WhatsApp dispatch result to mysql table whatsapp_logs.
 * Errors during logging are caught silently so they never interrupt execution.
 */
async function recordWhatsAppLog(
  pool: any,
  mobile: string,
  messageData: any,
  status: "SUCCESS" | "FAILED"
): Promise<void> {
  if (!pool) return;
  try {
    const jsonMessage = typeof messageData === "string" ? messageData : JSON.stringify(messageData);
    await pool.query(
      `INSERT INTO whatsapp_logs (mobile, message, status) VALUES (?, ?, ?)`,
      [mobile, jsonMessage, status]
    );
  } catch (logErr: any) {
    console.error("[WhatsApp][AiSensy] Failed to write to whatsapp_logs:", logErr.message);
  }
}
