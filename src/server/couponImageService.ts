import sharp from "sharp";
import fs from "fs";
import path from "path";
import { qrcodegen } from "./qrcodegen";
import { formatISTDate } from "../utils/timezone";

export interface CouponImageData {
  couponNumber: string;
  customerName?: string | null;
  customerMobile?: string | null;
  shopName?: string | null;
  shopOwner?: string | null;
  territory?: string | null;
  loanNumber?: string | null;
  eventDate?: string | null;
  amount?: string | number | null;
  qrValue?: string | null;
}

/**
 * Cleanly formats draw date string into 'DD Mon YYYY' format.
 */
function formatDrawDate(dateStr?: string | null): string {
  if (!dateStr || !dateStr.trim()) return "—";
  const str = dateStr.trim();
  const parts = str.split(/[-/]/);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sept", "Oct", "Nov", "Dec"];

  if (parts.length === 3) {
    if (parts[0].length <= 2 && parts[2].length === 4) {
      const day = parseInt(parts[0], 10);
      const mIdx = parseInt(parts[1], 10) - 1;
      const year = parseInt(parts[2], 10);
      if (mIdx >= 0 && mIdx < 12 && !isNaN(day) && !isNaN(year)) {
        return `${day} ${months[mIdx]} ${year}`;
      }
    } else if (parts[0].length === 4) {
      const year = parseInt(parts[0], 10);
      const mIdx = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      if (mIdx >= 0 && mIdx < 12 && !isNaN(day) && !isNaN(year)) {
        return `${day} ${months[mIdx]} ${year}`;
      }
    }
  }

  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    return formatISTDate(parsed);
  }
  return str;
}

/**
 * Format currency with Indian formatting (e.g. 500 or 1,500.00)
 */
function formatAmount(amount?: string | number | null): string {
  if (amount === undefined || amount === null || String(amount).trim() === "") {
    return "—";
  }
  const cleanStr = String(amount).replace(/^₹\s*/, "").trim();
  const num = parseFloat(cleanStr);
  if (isNaN(num)) return cleanStr;
  return num.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * Escapes XML/SVG special characters.
 */
function escapeXml(unsafe: string): string {
  return unsafe.replace(/[<>&'"]/g, (c) => {
    switch (c) {
      case "<": return "&lt;";
      case ">": return "&gt;";
      case "&": return "&amp;";
      case "'": return "&apos;";
      case '"': return "&quot;";
      default: return c;
    }
  });
}

/**
 * Truncates text if longer than max characters.
 */
function truncateText(str: string, maxLen: number): string {
  if (!str) return "—";
  return str.length > maxLen ? str.substring(0, maxLen - 1) + "…" : str;
}

/**
 * Generates the pure SVG string matching the approved Page 2 Official Coupon Card.
 */
let cachedLogoBase64: string | null = null;
function getLogoBase64(): string {
  if (cachedLogoBase64) return cachedLogoBase64;
  const candidates = [
    path.resolve(process.cwd(), "public/logo2.png"),
    path.resolve(process.cwd(), "dist/logo2.png"),
    path.resolve(process.cwd(), "logo2.png")
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) {
      try {
        cachedLogoBase64 = fs.readFileSync(c).toString("base64");
        return cachedLogoBase64;
      } catch {}
    }
  }
  return "";
}

export function generateCouponSvg(data: CouponImageData): string {
  const couponNumber = (data.couponNumber || "").trim();
  const shopName = truncateText((data.shopName || "B.J. Dhanlakshmi Events").trim(), 28);
  const shopOwner = truncateText((data.shopOwner?.trim() && data.shopOwner !== "—" && data.shopOwner !== "-") ? data.shopOwner.trim() : "—", 28);
  const territory = truncateText((data.territory || "Maharashtra").trim(), 28);
  const eventDate = formatDrawDate(data.eventDate);
  const loanNumber = truncateText((data.loanNumber && data.loanNumber.trim() ? data.loanNumber.trim() : "—"), 24);
  const mobile = data.customerMobile?.trim() || "—";
  const amountStr = formatAmount(data.amount);
  const logoBase64 = getLogoBase64();

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 850" width="1200" height="1700">
  <defs>
    <style>
      .sans { font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; }
      .mono { font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, Courier, monospace; }
    </style>
    <clipPath id="cardClip">
      <rect x="10" y="10" width="580" height="830" rx="16" ry="16"/>
    </clipPath>
    <clipPath id="bottomWaveClip">
      <rect x="10" y="700" width="580" height="140" rx="16" ry="16"/>
    </clipPath>
    <clipPath id="emblemCircleClip">
      <circle cx="0" cy="0" r="74"/>
    </clipPath>
  </defs>

  <!-- Card Background -->
  <rect x="10" y="10" width="580" height="830" rx="16" ry="16" fill="#FFFFFF" stroke="#D49E24" stroke-width="2"/>

  <!-- Clip content inside card rounded boundaries -->
  <g clip-path="url(#cardClip)">

    <!-- Corner Mandala Watermark: Top-Left -->
    <g transform="translate(10, 10) scale(1.3)" opacity="0.14">
      <circle cx="0" cy="0" r="90" stroke="#D49E24" stroke-width="0.8" stroke-dasharray="3 3" fill="none"/>
      <circle cx="0" cy="0" r="75" stroke="#D49E24" stroke-width="1" fill="none"/>
      <circle cx="0" cy="0" r="60" stroke="#D49E24" stroke-width="0.8" fill="none"/>
      <circle cx="0" cy="0" r="45" stroke="#D49E24" stroke-width="1" stroke-dasharray="2 2" fill="none"/>
      <circle cx="0" cy="0" r="30" stroke="#D49E24" stroke-width="0.8" fill="none"/>
      <path d="M0 0 L90 0 M0 0 L0 90 M0 0 L63.6 63.6 M0 0 L34.4 83.1 M0 0 L83.1 34.4" stroke="#D49E24" stroke-width="0.5"/>
      <path d="M45 0 C45 20 20 45 0 45" stroke="#D49E24" stroke-width="0.8" fill="none"/>
      <path d="M60 0 C60 28 28 60 0 60" stroke="#D49E24" stroke-width="0.8" fill="none"/>
      <path d="M75 0 C75 36 36 75 0 75" stroke="#D49E24" stroke-width="0.8" fill="none"/>
    </g>

    <!-- Corner Mandala Watermark: Bottom-Right -->
    <g transform="translate(590, 840) rotate(180) scale(1.4)" opacity="0.14">
      <circle cx="0" cy="0" r="90" stroke="#D49E24" stroke-width="0.8" stroke-dasharray="3 3" fill="none"/>
      <circle cx="0" cy="0" r="75" stroke="#D49E24" stroke-width="1" fill="none"/>
      <circle cx="0" cy="0" r="60" stroke="#D49E24" stroke-width="0.8" fill="none"/>
      <circle cx="0" cy="0" r="45" stroke="#D49E24" stroke-width="1" stroke-dasharray="2 2" fill="none"/>
      <circle cx="0" cy="0" r="30" stroke="#D49E24" stroke-width="0.8" fill="none"/>
      <path d="M0 0 L90 0 M0 0 L0 90 M0 0 L63.6 63.6 M0 0 L34.4 83.1 M0 0 L83.1 34.4" stroke="#D49E24" stroke-width="0.5"/>
      <path d="M45 0 C45 20 20 45 0 45" stroke="#D49E24" stroke-width="0.8" fill="none"/>
      <path d="M60 0 C60 28 28 60 0 60" stroke="#D49E24" stroke-width="0.8" fill="none"/>
      <path d="M75 0 C75 36 36 75 0 75" stroke="#D49E24" stroke-width="0.8" fill="none"/>
    </g>

    <!-- Corner L-Bracket Accents -->
    <path d="M 32 20 L 20 20 L 20 32" stroke="#D49E24" stroke-width="2" fill="none"/>
    <path d="M 568 20 L 580 20 L 580 32" stroke="#D49E24" stroke-width="2" fill="none"/>
    <path d="M 20 818 L 20 830 L 32 830" stroke="#D49E24" stroke-width="2" fill="none"/>
    <path d="M 580 818 L 580 830 L 568 830" stroke="#D49E24" stroke-width="2" fill="none"/>

    <!-- ======================================================= -->
    <!-- TOP SECTION: Golden Lotus Ornament & Lines              -->
    <!-- ======================================================= -->
    <g transform="translate(300, 24)">
      <!-- Left decorative lines -->
      <line x1="-75" y1="12" x2="-22" y2="12" stroke="#D49E24" stroke-width="1.5"/>
      <line x1="-60" y1="16" x2="-22" y2="16" stroke="#D49E24" stroke-width="1" stroke-opacity="0.7"/>

      <!-- Lotus Ornament -->
      <g transform="translate(-16, 0) scale(0.68)">
        <path d="M24 2 C22 10 20 18 24 26 C28 18 26 10 24 2Z" fill="#D49E24"/>
        <path d="M24 26 C17 21 13 12 17 6 C20 12 22 20 24 26Z" fill="#E5A630"/>
        <path d="M24 26 C31 21 35 12 31 6 C28 12 26 20 24 26Z" fill="#E5A630"/>
        <path d="M24 26 C13 23 8 16 11 11 C15 17 19 22 24 26Z" fill="#D49E24" opacity="0.9"/>
        <path d="M24 26 C35 23 40 16 37 11 C33 17 29 22 24 26Z" fill="#D49E24" opacity="0.9"/>
        <path d="M16 28 C20 30 28 30 32 28" stroke="#D49E24" stroke-width="1.5" stroke-linecap="round" fill="none"/>
      </g>

      <!-- Right decorative lines -->
      <line x1="22" y1="12" x2="75" y2="12" stroke="#D49E24" stroke-width="1.5"/>
      <line x1="22" y1="16" x2="60" y2="16" stroke="#D49E24" stroke-width="1" stroke-opacity="0.7"/>
    </g>

    <!-- Subtle Premium Gold Circular Frame with Official Dhanlakshmi Logo -->
    <g transform="translate(300, 160)">
      <!-- Outer gold circle -->
      <circle cx="0" cy="0" r="82" fill="#FFFFFF" stroke="#D49E24" stroke-width="2.5"/>
      <!-- Inner subtle gold accent ring -->
      <circle cx="0" cy="0" r="75" fill="none" stroke="#D49E24" stroke-width="1.2" stroke-opacity="0.6"/>
      <!-- Official Dhanlakshmi Logo Clipped to Circular Frame with Transparent Corners -->
      <g clip-path="url(#emblemCircleClip)">
        ${logoBase64 ? `<image href="data:image/png;base64,${logoBase64}" x="-62" y="-62" width="124" height="124" preserveAspectRatio="xMidYMid meet"/>` : ''}
      </g>
    </g>

    <!-- Elegant Caption: CELEBRATING YOUR GOOD FORTUNE Flanked by Gold Lines -->
    <g transform="translate(300, 275)">
      <!-- Left decorative lines -->
      <line x1="-185" y1="0" x2="-140" y2="0" stroke="#D49E24" stroke-width="1.5"/>
      <line x1="-170" y1="4" x2="-140" y2="4" stroke="#D49E24" stroke-width="1" stroke-opacity="0.7"/>

      <!-- Caption Text -->
      <text x="0" y="4" class="sans" font-size="11" font-weight="800" fill="#0B1F3A" letter-spacing="1.5" text-anchor="middle">CELEBRATING YOUR GOOD FORTUNE</text>

      <!-- Right decorative lines -->
      <line x1="140" y1="0" x2="185" y2="0" stroke="#D49E24" stroke-width="1.5"/>
      <line x1="140" y1="4" x2="170" y2="4" stroke="#D49E24" stroke-width="1" stroke-opacity="0.7"/>
    </g>

    <!-- ======================================================= -->
    <!-- MIDDLE SECTION: Coupon Information Card                 -->
    <!-- ======================================================= -->
    <g transform="translate(45, 335)">
      <!-- Outer Information Card Box -->
      <rect x="0" y="0" width="510" height="280" rx="14" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1"/>

      <!-- Navy Header Tab with Angled Gold Ribbon Notch -->
      <path d="M 14 0 H 215 L 203 36 H 0 V 14 A 14 14 0 0 1 14 0 Z" fill="#0B1F3A"/>
      <!-- Angled Gold Ribbon Notch -->
      <polygon points="215,0 227,0 213,36 203,36" fill="#D49E24"/>

      <!-- Document Icon inside tab -->
      <g transform="translate(18, 9) scale(0.75)">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" fill="none" stroke="#D49E24" stroke-width="2.2"/>
        <polyline points="14 2 14 8 20 8" fill="none" stroke="#D49E24" stroke-width="2.2"/>
        <line x1="16" y1="13" x2="8" y2="13" stroke="#D49E24" stroke-width="2.2"/>
        <line x1="16" y1="17" x2="8" y2="17" stroke="#D49E24" stroke-width="2.2"/>
      </g>
      <!-- Header text -->
      <text x="42" y="23" class="sans" font-size="12" font-weight="800" fill="#FFFFFF" letter-spacing="0.5">COUPON INFORMATION</text>

      <!-- Inner Horizontal Row Dividers -->
      <line x1="20" y1="102" x2="490" y2="102" stroke="#F1F5F9" stroke-width="1.5"/>
      <line x1="20" y1="162" x2="490" y2="162" stroke="#F1F5F9" stroke-width="1.5"/>
      <line x1="20" y1="222" x2="490" y2="222" stroke="#F1F5F9" stroke-width="1.5"/>

      <!-- Row 1: SALE AMOUNT | SHOP NAME -->
      <g transform="translate(20, 48)">
        <text x="0" y="16" class="sans" font-size="10" font-weight="700" fill="#94A3B8" letter-spacing="0.5">SALE AMOUNT</text>
        <text x="0" y="42" class="sans" font-size="18" font-weight="900" fill="#0B1F3A">${amountStr !== "—" ? "₹ " + escapeXml(amountStr) : "—"}</text>

        <text x="250" y="16" class="sans" font-size="10" font-weight="700" fill="#94A3B8" letter-spacing="0.5">SHOP NAME</text>
        <text x="250" y="42" class="sans" font-size="15" font-weight="700" fill="#0B1F3A">${escapeXml(shopName)}</text>
      </g>

      <!-- Row 2: SHOP OWNER | CUSTOMER MOBILE -->
      <g transform="translate(20, 108)">
        <text x="0" y="16" class="sans" font-size="10" font-weight="700" fill="#94A3B8" letter-spacing="0.5">SHOP OWNER</text>
        <text x="0" y="42" class="sans" font-size="15" font-weight="700" fill="#0B1F3A">${escapeXml(shopOwner)}</text>

        <text x="250" y="16" class="sans" font-size="10" font-weight="700" fill="#94A3B8" letter-spacing="0.5">CUSTOMER MOBILE</text>
        <text x="250" y="42" class="mono" font-size="15" font-weight="700" fill="#0B1F3A">${escapeXml(mobile)}</text>
      </g>

      <!-- Row 3: LOAN NUMBER | DRAW DATE -->
      <g transform="translate(20, 168)">
        <text x="0" y="16" class="sans" font-size="10" font-weight="700" fill="#94A3B8" letter-spacing="0.5">LOAN NUMBER</text>
        <text x="0" y="42" class="mono" font-size="15" font-weight="700" fill="#0B1F3A">${escapeXml(loanNumber)}</text>

        <text x="250" y="16" class="sans" font-size="10" font-weight="700" fill="#94A3B8" letter-spacing="0.5">DRAW DATE</text>
        <text x="250" y="42" class="sans" font-size="15" font-weight="700" fill="#0B1F3A">${escapeXml(eventDate)}</text>
      </g>

      <!-- Row 4: TERRITORY -->
      <g transform="translate(20, 228)">
        <text x="0" y="16" class="sans" font-size="10" font-weight="700" fill="#94A3B8" letter-spacing="0.5">TERRITORY</text>
        <text x="0" y="40" class="sans" font-size="15" font-weight="700" fill="#0B1F3A">${escapeXml(territory)}</text>
      </g>
    </g>

    <!-- ======================================================= -->
    <!-- BOTTOM SECTION: Dedicated Coupon ID & Decorative Base   -->
    <!-- ======================================================= -->
    <!-- Dedicated Coupon ID Card with Gold Left Accent -->
    <g transform="translate(45, 635)">
      <rect x="0" y="0" width="510" height="64" rx="12" fill="#F0F4F8" stroke="#D5E2F0" stroke-width="1"/>
      <rect x="0" y="0" width="5" height="64" rx="2" fill="#D49E24"/>

      <text x="20" y="24" class="sans" font-size="10" font-weight="700" fill="#94A3B8" letter-spacing="0.5">COUPON ID</text>
      <text x="20" y="50" class="mono" font-size="19" font-weight="900" fill="#0B1F3A" letter-spacing="2">${escapeXml(couponNumber)}</text>

      <!-- AUTHORIZED Badge -->
      <rect x="375" y="18" width="115" height="28" rx="6" fill="#D4E4F7"/>
      <text x="432" y="36" class="sans" text-anchor="middle" font-size="11" font-weight="800" fill="#1557B0" letter-spacing="1">AUTHORIZED</text>
    </g>

    <!-- Bottom Lotus Motif with Double Horizontal Lines -->
    <g transform="translate(300, 726)">
      <!-- Left decorative lines -->
      <line x1="-75" y1="12" x2="-22" y2="12" stroke="#D49E24" stroke-width="1.5"/>
      <line x1="-60" y1="16" x2="-22" y2="16" stroke="#D49E24" stroke-width="1" stroke-opacity="0.7"/>

      <!-- Lotus Ornament -->
      <g transform="translate(-16, 0) scale(0.68)">
        <path d="M24 2 C22 10 20 18 24 26 C28 18 26 10 24 2Z" fill="#D49E24"/>
        <path d="M24 26 C17 21 13 12 17 6 C20 12 22 20 24 26Z" fill="#E5A630"/>
        <path d="M24 26 C31 21 35 12 31 6 C28 12 26 20 24 26Z" fill="#E5A630"/>
        <path d="M24 26 C13 23 8 16 11 11 C15 17 19 22 24 26Z" fill="#D49E24" opacity="0.9"/>
        <path d="M24 26 C35 23 40 16 37 11 C33 17 29 22 24 26Z" fill="#D49E24" opacity="0.9"/>
        <path d="M16 28 C20 30 28 30 32 28" stroke="#D49E24" stroke-width="1.5" stroke-linecap="round" fill="none"/>
      </g>

      <!-- Right decorative lines -->
      <line x1="22" y1="12" x2="75" y2="12" stroke="#D49E24" stroke-width="1.5"/>
      <line x1="22" y1="16" x2="60" y2="16" stroke="#D49E24" stroke-width="1" stroke-opacity="0.7"/>
    </g>

    <!-- Bottom Decorative Navy & Gold Wave Banner -->
    <g clip-path="url(#bottomWaveClip)">
      <path d="M 0 808 C 120 788 200 812 300 812 C 400 812 480 788 600 808 L 600 850 L 0 850 Z" fill="#0B1F3A"/>
      <path d="M 0 805 C 120 785 200 809 300 809 C 400 809 480 785 600 805" stroke="#D49E24" stroke-width="2.5" fill="none"/>
    </g>

  </g>
</svg>`;
}

/**
 * Converts the generated SVG into a high-quality PNG Buffer using Sharp.
 */
export async function generateCouponPng(data: CouponImageData): Promise<Buffer> {
  const svgString = generateCouponSvg(data);
  const svgBuffer = Buffer.from(svgString, "utf8");

  return await sharp(svgBuffer)
    .png({ quality: 90, compressionLevel: 8 })
    .toBuffer();
}

/**
 * Gets a coupon image from disk cache or generates it if missing.
 */
export async function getOrGenerateCouponImage(
  couponCode: string,
  pool: any,
  baseUrl?: string
): Promise<Buffer | null> {
  // Validate couponCode format strictly
  if (!couponCode || !/^[A-Za-z0-9_-]{3,50}$/.test(couponCode)) {
    return null;
  }

  const cacheDir = path.resolve("uploads", "coupons");
  const cacheFile = path.join(cacheDir, `${couponCode}.png`);

  // 1. Check if cached image exists
  if (fs.existsSync(cacheFile)) {
    try {
      const stats = fs.statSync(cacheFile);
      if (stats.size > 1000) {
        return fs.readFileSync(cacheFile);
      }
    } catch {
      // If reading fails, fall through to regenerate
    }
  }

  // 2. Fetch authoritative coupon data from DB
  const [rows]: any = await pool.query(
    `SELECT 
      c.id, c.serial_no, c.status, c.created_at,
      c.location_id,
      l.location_name,
      r.id as retailer_id,
      r.shop_name,
      r.owner_name,
      r.contact_no as shop_phone,
      r.city as shop_city,
      cust.name as customer_name,
      cust.mobile as customer_mobile,
      cc.loan_number,
      cc.amount as sale_amount,
      cc.assigned_at
    FROM coupons c
    LEFT JOIN locations l ON c.location_id = l.id
    LEFT JOIN retailers r ON c.retailer_id = r.id
    LEFT JOIN customer_coupons cc ON cc.coupon_id = c.id
    LEFT JOIN customers cust ON cc.customer_id = cust.id
    WHERE c.id = ? OR c.serial_no = ?
    LIMIT 1`,
    [couponCode, couponCode]
  );

  if (!rows || rows.length === 0) {
    return null;
  }

  const coupon = rows[0];
  const targetSerial = coupon.serial_no || coupon.id || couponCode;

  // Single source of truth: fetch Draw Date from draw_settings
  let activeDrawDate = "";
  try {
    const [drawRows]: any = await pool.query(
      "SELECT DATE_FORMAT(draw_date, '%Y-%m-%d') as draw_date FROM draw_settings WHERE id = 1 LIMIT 1"
    );
    activeDrawDate = drawRows?.[0]?.draw_date || "";
  } catch (err: any) {
    console.warn("Failed to query draw_settings for coupon image:", err.message);
  }

  const shopName = (coupon.shop_name || "B.J. Dhanlakshmi Events").trim();
  const shopOwner = (coupon.owner_name || "").trim();
  const territory = (coupon.shop_city || coupon.location_name || "Maharashtra").trim();
  const loanNumber = coupon.loan_number && String(coupon.loan_number).trim() ? String(coupon.loan_number).trim() : "—";
  const mobile = coupon.customer_mobile || coupon.shop_phone || "—";
  const customerName = (coupon.customer_name || "Valued Customer").trim();
  const amount = coupon.sale_amount || "";

  const domain = baseUrl || "https://bjdhanlakshmimahaevents.in";
  const verifyUrl = `${domain}/verify?id=${encodeURIComponent(targetSerial)}`;

  const pngBuffer = await generateCouponPng({
    couponNumber: targetSerial,
    customerName,
    customerMobile: mobile,
    shopName,
    shopOwner,
    territory,
    loanNumber,
    eventDate: activeDrawDate,
    amount,
    qrValue: verifyUrl
  });

  // 3. Save to cache directory
  try {
    if (!fs.existsSync(cacheDir)) {
      fs.mkdirSync(cacheDir, { recursive: true });
    }
    fs.writeFileSync(cacheFile, pngBuffer);
  } catch (err: any) {
    console.error("Failed to write coupon image to cache:", err.message);
  }

  return pngBuffer;
}
