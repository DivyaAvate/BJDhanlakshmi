import PDFDocument from "pdfkit";
import fs from "fs";
import path from "path";
import { qrcodegen } from "./qrcodegen";
import { formatISTDate } from "../utils/timezone";

export interface CouponPdfData {
  couponNumber: string;
  customerName?: string | null;
  shopName?: string | null;
  shopOwner?: string | null;
  territory?: string | null;
  loanNumber?: string | null;
  eventDate?: string | null;
  mobile?: string | null;
  amount?: string | number | null;
  issuedDate?: string | null;
  qrValue?: string | null;
}

/**
 * Cleanly formats draw date string into 'DD Mon YYYY' format.
 * Returns '—' if dateStr is empty or missing (no hardcoded fallback date).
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
    return formatISTDate(parsed, { day: "numeric", month: "short", year: "numeric" });
  }
  return str;
}

/**
 * Resolves the absolute path to latest_coupon_page1.jpg across
 * both development and various production bundle directory structures.
 */
function resolvePage1ImagePath(): string | null {
  const candidatePaths = [
    path.resolve(process.cwd(), "public/images/latest_coupon_page1.jpg"),
    path.resolve(process.cwd(), "dist/images/latest_coupon_page1.jpg"),
    path.resolve(process.cwd(), "images/latest_coupon_page1.jpg"),
    path.resolve(process.cwd(), "latest_coupon_page1.jpg"),
  ];

  if (typeof __dirname !== "undefined") {
    candidatePaths.push(
      path.resolve(__dirname, "../public/images/latest_coupon_page1.jpg"),
      path.resolve(__dirname, "../images/latest_coupon_page1.jpg"),
      path.resolve(__dirname, "public/images/latest_coupon_page1.jpg"),
      path.resolve(__dirname, "images/latest_coupon_page1.jpg"),
      path.resolve(__dirname, "latest_coupon_page1.jpg")
    );
  }

  for (const candidate of candidatePaths) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

/**
 * Resolves the absolute path to NotoSansDevanagari-Bold.ttf across
 * both development and various production bundle directory structures.
 */
function resolveDevanagariBoldFontPath(): string | null {
  const candidatePaths = [
    path.resolve(process.cwd(), "public/fonts/NotoSansDevanagari-Bold.ttf"),
    path.resolve(process.cwd(), "dist/fonts/NotoSansDevanagari-Bold.ttf"),
    path.resolve(process.cwd(), "fonts/NotoSansDevanagari-Bold.ttf"),
    path.resolve(process.cwd(), "src/assets/fonts/NotoSansDevanagari-Bold.ttf"),
  ];

  if (typeof __dirname !== "undefined") {
    candidatePaths.push(
      path.resolve(__dirname, "../public/fonts/NotoSansDevanagari-Bold.ttf"),
      path.resolve(__dirname, "../dist/fonts/NotoSansDevanagari-Bold.ttf"),
      path.resolve(__dirname, "../fonts/NotoSansDevanagari-Bold.ttf"),
      path.resolve(__dirname, "public/fonts/NotoSansDevanagari-Bold.ttf"),
      path.resolve(__dirname, "dist/fonts/NotoSansDevanagari-Bold.ttf"),
      path.resolve(__dirname, "fonts/NotoSansDevanagari-Bold.ttf"),
      path.resolve(__dirname, "../src/assets/fonts/NotoSansDevanagari-Bold.ttf")
    );
  }

  for (const candidate of candidatePaths) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

/**
 * Draw vector Indian Rupee symbol (₹) at given (x, y) with zero OS font dependency.
 */
function drawRupeeSymbol(doc: any, x: number, y: number, size = 14, color = "#0B1F3A") {
  doc.save();
  doc.translate(x, y);
  const scale = size / 16;
  doc.scale(scale);

  doc.strokeColor(color).lineWidth(1.8).lineCap("round").lineJoin("round");

  // Top horizontal bar
  doc.moveTo(0, 1.5).lineTo(12, 1.5).stroke();
  // Second horizontal bar
  doc.moveTo(0, 5.5).lineTo(10, 5.5).stroke();
  // Vertical stem and upper curve
  doc.moveTo(2.5, 1.5)
     .lineTo(2.5, 9.5)
     .bezierCurveTo(7.5, 9.5, 7.5, 1.5, 2.5, 1.5)
     .stroke();
  // Diagonal leg
  doc.moveTo(4, 9).lineTo(11, 15).stroke();

  doc.restore();
}

/**
 * Draw traditional decorative lotus ornament matching reference design.
 */
function drawLotusOrnament(doc: any, centerX: number, centerY: number, scale = 0.75) {
  doc.save();
  doc.translate(centerX, centerY);
  doc.scale(scale);

  // Center petal
  doc.path("M 0 -14 C -2 -6 -4 2 0 10 C 4 2 2 -6 0 -14 Z")
     .fillColor("#D49E24")
     .fill();

  // Middle left petal
  doc.path("M 0 10 C -7 5 -11 -4 -7 -10 C -4 -4 -2 4 0 10 Z")
     .fillColor("#E5A630")
     .fill();

  // Middle right petal
  doc.path("M 0 10 C 7 5 11 -4 7 -10 C 4 -4 2 4 0 10 Z")
     .fillColor("#E5A630")
     .fill();

  // Outer left petal
  doc.path("M 0 10 C -11 7 -16 0 -13 -5 C -9 1 -5 6 0 10 Z")
     .fillColor("#D49E24")
     .fill();

  // Outer right petal
  doc.path("M 0 10 C 11 7 16 0 13 -5 C 9 1 5 6 0 10 Z")
     .fillColor("#D49E24")
     .fill();

  // Base curve
  doc.path("M -8 12 C -4 14 4 14 8 12")
     .lineWidth(1.5)
     .strokeColor("#D49E24")
     .stroke();

  doc.restore();
}

/**
 * Draw delicate corner mandala watermark accent in #D49E24 with low opacity.
 */
function drawMandalaCorner(doc: any, cornerX: number, cornerY: number, rotateDeg = 0) {
  doc.save();
  doc.translate(cornerX, cornerY);
  if (rotateDeg !== 0) {
    doc.rotate(rotateDeg);
  }

  doc.strokeColor("#D49E24")
     .opacity(0.18);

  // Concentric arcs
  doc.lineWidth(0.8).dash(3, { space: 3 }).circle(0, 0, 90).stroke();
  doc.undash().lineWidth(1).circle(0, 0, 75).stroke();
  doc.lineWidth(0.8).circle(0, 0, 60).stroke();
  doc.lineWidth(1).dash(2, { space: 2 }).circle(0, 0, 45).stroke();
  doc.undash().lineWidth(0.8).circle(0, 0, 30).stroke();

  // Radial rays
  doc.lineWidth(0.5);
  doc.moveTo(0, 0).lineTo(90, 0).stroke();
  doc.moveTo(0, 0).lineTo(0, 90).stroke();
  doc.moveTo(0, 0).lineTo(63.6, 63.6).stroke();
  doc.moveTo(0, 0).lineTo(34.4, 83.1).stroke();
  doc.moveTo(0, 0).lineTo(83.1, 34.4).stroke();

  doc.restore();
}

/**
 * Authoritative Server Coupon PDF Generator.
 * Generates the official 2-Page A4 PDF (595.28 pt x 841.89 pt) matching
 * the current approved OfficialCouponCard.tsx implementation.
 * 
 * PAGE 1: Uploaded official promotional artwork fitted cleanly to A4.
 * PAGE 2: Redesigned premium official verification certificate (QR + 6 Fields + ID Card).
 */
export function generateServerCouponPdf(data: CouponPdfData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    try {
      // Standard A4 dimensions in points (595.28 x 841.89)
      const PAGE_W = 595.28;
      const PAGE_H = 841.89;

      const doc = new PDFDocument({
        size: [PAGE_W, PAGE_H],
        margin: 0,
        info: {
          Title: `Official Coupon - ${data.couponNumber}`,
          Author: "BJ Dhanlakshmi Events",
          Subject: "Official Event Lucky Draw Coupon Certificate",
        },
      });

      const buffers: Buffer[] = [];
      doc.on("data", (chunk: Buffer) => buffers.push(chunk));
      doc.on("end", () => resolve(Buffer.concat(buffers)));
      doc.on("error", (err: Error) => reject(err));

      // Register Unicode Devanagari font (supporting Marathi, Hindi, English, Numbers & complex conjuncts)
      const devanagariFontPath = resolveDevanagariBoldFontPath();
      let boldFont = "Helvetica-Bold";
      if (devanagariFontPath && fs.existsSync(devanagariFontPath)) {
        try {
          doc.registerFont("NotoSansDevanagari-Bold", devanagariFontPath);
          boldFont = "NotoSansDevanagari-Bold";
        } catch (fontErr) {
          console.warn("[CouponPdfService] Failed to register NotoSansDevanagari-Bold font:", fontErr);
        }
      }

      // =========================================================================
      // PAGE 1: Uploaded Official Promotional Coupon Artwork Fitted Cleanly to A4
      // =========================================================================
      const page1Path = resolvePage1ImagePath();
      if (page1Path && fs.existsSync(page1Path)) {
        // Image aspect ratio: 665 / 1024 = 0.6494
        const imgAspect = 665 / 1024;
        const vMargin = 16;
        let targetH = PAGE_H - vMargin * 2;
        let targetW = targetH * imgAspect;
        if (targetW > PAGE_W - vMargin * 2) {
          targetW = PAGE_W - vMargin * 2;
          targetH = targetW / imgAspect;
        }
        const imgX = (PAGE_W - targetW) / 2;
        const imgY = (PAGE_H - targetH) / 2;

        doc.rect(0, 0, PAGE_W, PAGE_H).fillColor("#FFFFFF").fill();
        doc.image(page1Path, imgX, imgY, { width: targetW, height: targetH });
      } else {
        // Fallback banner if image is not accessible
        doc.rect(0, 0, PAGE_W, PAGE_H).fillColor("#0B1F3A").fill();
        doc.fillColor("#D49E24").fontSize(28).font("Helvetica-Bold")
           .text("B.J. DHANLAKSHMI EVENTS", 20, 380, { width: PAGE_W - 40, align: "center" });
        doc.fillColor("#FFFFFF").fontSize(16).font("Helvetica")
           .text("OFFICIAL LUCKY DRAW PARTICIPATION COUPON", 20, 420, { width: PAGE_W - 40, align: "center" });
      }

      // =========================================================================
      // PAGE 2: Current Authoritative Verification Certificate & Coupon Information
      // =========================================================================
      doc.addPage({ size: [PAGE_W, PAGE_H], margin: 0 });

      // Page 2 Background
      doc.rect(0, 0, PAGE_W, PAGE_H).fillColor("#FFFFFF").fill();

      // Outer Gold Border (2px, rounded radius 16)
      const borderMargin = 14;
      const borderW = PAGE_W - borderMargin * 2;
      const borderH = PAGE_H - borderMargin * 2;
      doc.roundedRect(borderMargin, borderMargin, borderW, borderH, 16)
         .lineWidth(2)
         .strokeColor("#D49E24")
         .stroke();

      // Corner Mandala Watermarks (top-left and bottom-right)
      drawMandalaCorner(doc, borderMargin + 2, borderMargin + 2, 0);
      drawMandalaCorner(doc, borderMargin + borderW - 2, borderMargin + borderH - 2, 180);

      // Corner L-Bracket Accents in all 4 corners
      const cornerBracketSize = 14;
      const bracketOffset = borderMargin + 8;
      doc.lineWidth(2).strokeColor("#D49E24");

      // Top-Left L
      doc.moveTo(bracketOffset, bracketOffset + cornerBracketSize)
         .lineTo(bracketOffset, bracketOffset)
         .lineTo(bracketOffset + cornerBracketSize, bracketOffset)
         .stroke();
      // Top-Right L
      doc.moveTo(PAGE_W - bracketOffset - cornerBracketSize, bracketOffset)
         .lineTo(PAGE_W - bracketOffset, bracketOffset)
         .lineTo(PAGE_W - bracketOffset, bracketOffset + cornerBracketSize)
         .stroke();
      // Bottom-Left L
      doc.moveTo(bracketOffset, PAGE_H - bracketOffset - cornerBracketSize)
         .lineTo(bracketOffset, bracketOffset + borderH - 16)
         .lineTo(bracketOffset + cornerBracketSize, bracketOffset + borderH - 16)
         .stroke();
      // Bottom-Right L
      doc.moveTo(PAGE_W - bracketOffset - cornerBracketSize, bracketOffset + borderH - 16)
         .lineTo(PAGE_W - bracketOffset, bracketOffset + borderH - 16)
         .lineTo(PAGE_W - bracketOffset, PAGE_H - bracketOffset - cornerBracketSize)
         .stroke();

      // -------------------------------------------------------------------------
      // TOP SECTION: Lotus Ornament & QR Code Verification Card
      // -------------------------------------------------------------------------
      const centerX = PAGE_W / 2;
      const topLotusY = 38;

      // Lotus Top Ornament
      drawLotusOrnament(doc, centerX, topLotusY, 0.75);

      // Flanking Double Accent Lines around Lotus
      const lotusHalfW = 20;
      doc.lineWidth(1.5).strokeColor("#D49E24");
      doc.moveTo(centerX - lotusHalfW, topLotusY + 2).lineTo(centerX - lotusHalfW - 40, topLotusY + 2).stroke();
      doc.moveTo(centerX + lotusHalfW, topLotusY + 2).lineTo(centerX + lotusHalfW + 40, topLotusY + 2).stroke();
      doc.lineWidth(1).strokeColor("#D49E24").opacity(0.7);
      doc.moveTo(centerX - lotusHalfW, topLotusY + 5).lineTo(centerX - lotusHalfW - 25, topLotusY + 5).stroke();
      doc.moveTo(centerX + lotusHalfW, topLotusY + 5).lineTo(centerX + lotusHalfW + 25, topLotusY + 5).stroke();
      doc.opacity(1);

      // -------------------------------------------------------------------------
      // Centered Circular Emblem with Subtle Premium Gold Borders & Official Logo
      // -------------------------------------------------------------------------
      const emblemCenterY = 148;
      const emblemRadius = 68;

      // Outer gold circle with white fill
      doc.circle(centerX, emblemCenterY, emblemRadius)
         .lineWidth(2)
         .strokeColor("#D49E24")
         .fillColor("#FFFFFF")
         .fillAndStroke();

      // Inner subtle gold accent circle
      doc.circle(centerX, emblemCenterY, emblemRadius - 5)
         .lineWidth(1)
         .strokeColor("#D49E24")
         .opacity(0.6)
         .stroke();
      doc.opacity(1);

      // Draw official Dhanlakshmi logo inside circular frame
      const logoCandidates = [
        path.resolve(process.cwd(), "public/logo2.png"),
        path.resolve(process.cwd(), "dist/logo2.png"),
        path.resolve(process.cwd(), "logo2.png")
      ];
      let resolvedLogoPath: string | null = null;
      for (const cand of logoCandidates) {
        if (fs.existsSync(cand)) {
          resolvedLogoPath = cand;
          break;
        }
      }

      if (resolvedLogoPath) {
        const logoSize = 108;
        doc.save();
        doc.circle(centerX, emblemCenterY, emblemRadius - 7).clip();
        doc.image(resolvedLogoPath, centerX - logoSize / 2, emblemCenterY - logoSize / 2, {
          width: logoSize,
          height: logoSize
        });
        doc.restore();
      }

      // Elegant Caption: CELEBRATING YOUR GOOD FORTUNE
      const captionY = emblemCenterY + emblemRadius + 14;
      const captionText = "CELEBRATING YOUR GOOD FORTUNE";
      doc.fontSize(8.5).font(boldFont).fillColor("#0B1F3A");
      const captionW = doc.widthOfString(captionText);
      const capLineOffset = 10;
      const capLineLen = 35;

      // Left double accent lines
      doc.lineWidth(1.5).strokeColor("#D49E24");
      doc.moveTo(centerX - captionW / 2 - capLineOffset, captionY + 4)
         .lineTo(centerX - captionW / 2 - capLineOffset - capLineLen, captionY + 4).stroke();
      doc.lineWidth(1).strokeColor("#D49E24").opacity(0.7);
      doc.moveTo(centerX - captionW / 2 - capLineOffset, captionY + 7)
         .lineTo(centerX - captionW / 2 - capLineOffset - capLineLen + 10, captionY + 7).stroke();
      doc.opacity(1);

      // Caption text
      doc.text(captionText, centerX - captionW / 2, captionY, {
        width: captionW,
        align: "center",
        lineBreak: false
      });

      // Right double accent lines
      doc.lineWidth(1.5).strokeColor("#D49E24");
      doc.moveTo(centerX + captionW / 2 + capLineOffset, captionY + 4)
         .lineTo(centerX + captionW / 2 + capLineOffset + capLineLen, captionY + 4).stroke();
      doc.lineWidth(1).strokeColor("#D49E24").opacity(0.7);
      doc.moveTo(centerX + captionW / 2 + capLineOffset, captionY + 7)
         .lineTo(centerX + captionW / 2 + capLineOffset + capLineLen - 10, captionY + 7).stroke();
      doc.opacity(1);

      // -------------------------------------------------------------------------
      // MIDDLE SECTION: Coupon Information Card (4 Structured Dynamic Rows)
      // -------------------------------------------------------------------------
      const infoCardW = 515;
      const infoCardH = 248;
      const infoCardX = (PAGE_W - infoCardW) / 2;
      const infoCardY = 292;

      // Card Container
      doc.roundedRect(infoCardX, infoCardY, infoCardW, infoCardH, 14)
         .lineWidth(1)
         .strokeColor("#E2E8F0")
         .fillColor("#FFFFFF")
         .fillAndStroke();

      // Navy Header Tab with Angled Gold Ribbon Notch
      const tabH = 30;
      const tabW = 230;

      // Tab background with rounded top-left corner matching card
      doc.save();
      doc.path(`M ${infoCardX + 14} ${infoCardY} ` +
               `L ${infoCardX + tabW} ${infoCardY} ` +
               `L ${infoCardX + tabW - 14} ${infoCardY + tabH} ` +
               `L ${infoCardX} ${infoCardY + tabH} ` +
               `L ${infoCardX} ${infoCardY + 14} ` +
               `A 14 14 0 0 1 ${infoCardX + 14} ${infoCardY} Z`)
         .fillColor("#0B1F3A")
         .fill();

      // Gold angled ribbon notch
      doc.polygon(
        [infoCardX + tabW, infoCardY],
        [infoCardX + tabW + 16, infoCardY],
        [infoCardX + tabW + 2, infoCardY + tabH],
        [infoCardX + tabW - 14, infoCardY + tabH]
      ).fillColor("#D49E24").fill();

      // Tab File / Document Icon in Gold
      doc.translate(infoCardX + 16, infoCardY + 8);
      doc.scale(0.6);
      doc.path("M 14 2 L 6 2 C 4.9 2 4 2.9 4 4 L 4 20 C 4 21.1 4.9 22 6 22 L 18 22 C 19.1 22 20 21.1 20 20 L 20 8 Z")
         .lineWidth(2)
         .strokeColor("#D49E24")
         .stroke();
      doc.path("M 14 2 L 14 8 L 20 8")
         .lineWidth(2)
         .strokeColor("#D49E24")
         .stroke();
      doc.restore();

      // Tab Title - guaranteed single line without wrapping or clipping
      doc.fillColor("#FFFFFF")
         .fontSize(10)
         .font(boldFont)
         .text("COUPON INFORMATION", infoCardX + 36, infoCardY + 10, {
           characterSpacing: 1.2,
           lineBreak: false,
         });

      // Dynamic Data Normalization
      const displayShopName = (data.shopName?.trim() || "B.J. Dhanlakshmi Events");
      const displayShopOwner = (data.shopOwner?.trim() && data.shopOwner !== "—" && data.shopOwner !== "-" ? data.shopOwner.trim() : "—");
      const displayTerritory = (data.territory?.trim() || "Maharashtra");
      const displayLoanNumber = (data.loanNumber?.trim() && data.loanNumber !== "—" && data.loanNumber !== "-" ? data.loanNumber.trim() : "—");
      const displayMobile = (data.mobile?.trim() && data.mobile !== "—" && data.mobile !== "-" ? data.mobile.trim() : "—");
      const displayDrawDate = formatDrawDate(data.eventDate);

      let displayAmountRaw = "—";
      if (data.amount !== undefined && data.amount !== null && String(data.amount).trim() !== "") {
        const cleanAmtStr = String(data.amount).replace(/^₹\s*/, "").trim();
        const num = Number(cleanAmtStr);
        if (!isNaN(num)) {
          displayAmountRaw = num.toLocaleString("en-IN", {
            minimumFractionDigits: cleanAmtStr.includes(".") ? 2 : 0,
            maximumFractionDigits: 2,
          });
        } else {
          displayAmountRaw = cleanAmtStr;
        }
      }

      // 4-Row Grid Coordinates
      const col1X = infoCardX + 24;
      const col2X = infoCardX + 270;
      const colW = 220;

      // ROW 1: SALE AMOUNT | SHOP NAME
      const row1Y = infoCardY + 38;
      doc.fillColor("#94A3B8").fontSize(8.5).font(boldFont)
         .text("SALE AMOUNT", col1X, row1Y, { characterSpacing: 0.8 });
      
      if (displayAmountRaw !== "—") {
        drawRupeeSymbol(doc, col1X, row1Y + 14, 13, "#0B1F3A");
        doc.fillColor("#0B1F3A").fontSize(15).font(boldFont)
           .text(displayAmountRaw, col1X + 15, row1Y + 13);
      } else {
        doc.fillColor("#0B1F3A").fontSize(15).font(boldFont)
           .text("—", col1X, row1Y + 13);
      }

      doc.fillColor("#94A3B8").fontSize(8.5).font(boldFont)
         .text("SHOP NAME", col2X, row1Y, { characterSpacing: 0.8 });
      doc.fillColor("#0B1F3A").fontSize(14).font(boldFont)
         .text(displayShopName, col2X, row1Y + 13, { width: colW, lineBreak: false, ellipsis: true });

      // Divider Line 1
      const div1Y = row1Y + 44;
      doc.moveTo(infoCardX + 20, div1Y)
         .lineTo(infoCardX + infoCardW - 20, div1Y)
         .lineWidth(0.8)
         .strokeColor("#F1F5F9")
         .stroke();

      // ROW 2: SHOP OWNER | CUSTOMER MOBILE
      const row2Y = div1Y + 9;
      doc.fillColor("#94A3B8").fontSize(8.5).font(boldFont)
         .text("SHOP OWNER", col1X, row2Y, { characterSpacing: 0.8 });
      doc.fillColor("#0B1F3A").fontSize(14).font(boldFont)
         .text(displayShopOwner, col1X, row2Y + 13, { width: colW, lineBreak: false, ellipsis: true });

      doc.fillColor("#94A3B8").fontSize(8.5).font(boldFont)
         .text("CUSTOMER MOBILE", col2X, row2Y, { characterSpacing: 0.8 });
      doc.fillColor("#0B1F3A").fontSize(14).font(boldFont)
         .text(displayMobile, col2X, row2Y + 13);

      // Divider Line 2
      const div2Y = row2Y + 44;
      doc.moveTo(infoCardX + 20, div2Y)
         .lineTo(infoCardX + infoCardW - 20, div2Y)
         .lineWidth(0.8)
         .strokeColor("#F1F5F9")
         .stroke();

      // ROW 3: LOAN NUMBER | DRAW DATE
      const row3Y = div2Y + 9;
      doc.fillColor("#94A3B8").fontSize(8.5).font(boldFont)
         .text("LOAN NUMBER", col1X, row3Y, { characterSpacing: 0.8 });
      doc.fillColor("#0B1F3A").fontSize(14).font(boldFont)
         .text(displayLoanNumber, col1X, row3Y + 13);

      doc.fillColor("#94A3B8").fontSize(8.5).font(boldFont)
         .text("DRAW DATE", col2X, row3Y, { characterSpacing: 0.8 });
      doc.fillColor("#0B1F3A").fontSize(14).font(boldFont)
         .text(displayDrawDate, col2X, row3Y + 13);

      // Divider Line 3
      const div3Y = row3Y + 44;
      doc.moveTo(infoCardX + 20, div3Y)
         .lineTo(infoCardX + infoCardW - 20, div3Y)
         .lineWidth(0.8)
         .strokeColor("#F1F5F9")
         .stroke();

      // ROW 4: TERRITORY
      const row4Y = div3Y + 9;
      doc.fillColor("#94A3B8").fontSize(8.5).font(boldFont)
         .text("TERRITORY", col1X, row4Y, { characterSpacing: 0.8 });
      doc.fillColor("#0B1F3A").fontSize(14).font(boldFont)
         .text(displayTerritory, col1X, row4Y + 13, { width: colW, lineBreak: false, ellipsis: true });

      // -------------------------------------------------------------------------
      // BOTTOM SECTION: Dedicated Coupon ID & Authorized Badge
      // -------------------------------------------------------------------------
      const idCardW = infoCardW;
      const idCardH = 54;
      const idCardX = infoCardX;
      const idCardY = 552;

      // Container
      doc.roundedRect(idCardX, idCardY, idCardW, idCardH, 10)
         .lineWidth(1)
         .strokeColor("#D5E2F0")
         .fillColor("#F0F4F8")
         .fillAndStroke();

      // Left Accent Gold Bar (4px thick)
      doc.save();
      doc.path(`M ${idCardX} ${idCardY + 10} ` +
               `L ${idCardX + 4} ${idCardY + 10} ` +
               `L ${idCardX + 4} ${idCardY + idCardH - 10} ` +
               `L ${idCardX} ${idCardY + idCardH - 10} Z`)
         .fillColor("#D49E24")
         .fill();
      doc.restore();

      // Coupon ID Label & Value
      doc.fillColor("#94A3B8").fontSize(9).font(boldFont)
         .text("COUPON ID", idCardX + 20, idCardY + 10, { characterSpacing: 1 });
      doc.fillColor("#0B1F3A").fontSize(17).font(boldFont)
         .text(data.couponNumber || "—", idCardX + 20, idCardY + 24, { characterSpacing: 2 });

      // AUTHORIZED Badge on Right
      const badgeW = 105;
      const badgeH = 26;
      const badgeX = idCardX + idCardW - badgeW - 16;
      const badgeY = idCardY + (idCardH - badgeH) / 2;

      doc.roundedRect(badgeX, badgeY, badgeW, badgeH, 6)
         .fillColor("#D4E4F7")
         .fill();

      doc.fillColor("#1557B0").fontSize(10).font(boldFont)
         .text("AUTHORIZED", badgeX, badgeY + 8, {
           width: badgeW,
           align: "center",
           characterSpacing: 0.5,
         });

      // Bottom Lotus Motif & Accent Lines
      const botLotusY = 658;
      drawLotusOrnament(doc, centerX, botLotusY, 0.75);

      doc.lineWidth(1.5).strokeColor("#D49E24");
      doc.moveTo(centerX - lotusHalfW, botLotusY + 2).lineTo(centerX - lotusHalfW - 40, botLotusY + 2).stroke();
      doc.moveTo(centerX + lotusHalfW, botLotusY + 2).lineTo(centerX + lotusHalfW + 40, botLotusY + 2).stroke();
      doc.lineWidth(1).strokeColor("#D49E24").opacity(0.7);
      doc.moveTo(centerX - lotusHalfW, botLotusY + 5).lineTo(centerX - lotusHalfW - 25, botLotusY + 5).stroke();
      doc.moveTo(centerX + lotusHalfW, botLotusY + 5).lineTo(centerX + lotusHalfW + 25, botLotusY + 5).stroke();
      doc.opacity(1);

      // Deep Navy & Gold Curved Wave Banner at Page Bottom
      const waveY = PAGE_H - 45;
      doc.save();
      // Wave fill in Navy
      doc.path(`M 0 ${waveY + 18} ` +
               `C 120 ${waveY + 2} 200 ${waveY + 24} ${centerX} ${waveY + 24} ` +
               `C ${centerX + 97.5} ${waveY + 24} ${PAGE_W - 120} ${waveY + 2} ${PAGE_W} ${waveY + 18} ` +
               `L ${PAGE_W} ${PAGE_H} ` +
               `L 0 ${PAGE_H} Z`)
         .fillColor("#0B1F3A")
         .fill();

      // Gold curve line
      doc.path(`M 0 ${waveY + 15} ` +
               `C 120 ${waveY - 1} 200 ${waveY + 21} ${centerX} ${waveY + 21} ` +
               `C ${centerX + 97.5} ${waveY + 21} ${PAGE_W - 120} ${waveY - 1} ${PAGE_W} ${waveY + 15}`)
         .lineWidth(2.5)
         .strokeColor("#D49E24")
         .stroke();
      doc.restore();

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}
