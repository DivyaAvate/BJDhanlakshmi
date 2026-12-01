import PDFDocument from 'pdfkit';
import fs from 'fs';
import path from 'path';
import { formatISTDate } from '../utils/timezone';

export interface PaymentReceiptPdfData {
  id: number;
  shop_name: string;
  owner_name: string;
  contact_no: string;
  email?: string | null;
  location_name?: string | null;
  city?: string | null;
  category?: string | null;
  payment_status?: string | null;
  payment_method?: string | null;
  transaction_id?: string | null;
  amount?: number | string | null;
  total_payable?: number | string | null;
  event_fees?: number | string | null;
  created_at?: string;
}

/**
 * Resolves the official Dhanlakshmi Mahaevents logo buffer.
 */
function getReceiptLogoBuffer(): Buffer | null {
  const candidateLogos = [
    path.resolve(process.cwd(), 'public/logo2.png'),
    path.resolve(process.cwd(), 'dist/logo2.png'),
    path.resolve(process.cwd(), 'logo2.png'),
  ];
  for (const c of candidateLogos) {
    if (fs.existsSync(c)) {
      try {
        return fs.readFileSync(c);
      } catch (err) {
        console.warn('Error reading logo file:', c, err);
      }
    }
  }
  return null;
}

/**
 * Generates an authoritative, high-fidelity PDF payment receipt matching the View screen.
 * Strictly excludes any payment-proof screenshot, thumbnail, or proof reference.
 */
export async function generatePaymentReceiptPdf(data: PaymentReceiptPdfData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    try {
      const receiptNumber = `RCP-DM-${String(data.id).padStart(6, '0')}`;
      
      const paymentDate = formatISTDate(data.created_at || new Date(), {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      });

      const numericAmount = Number(data.amount || data.total_payable || data.event_fees || 0);
      const formattedAmount = numericAmount.toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });

      const rawStatus = (data.payment_status || 'Paid').toUpperCase();
      const isPaid = rawStatus === 'PAID' || rawStatus === 'SUCCESS';
      const isRejected = rawStatus === 'REJECTED';

      // Custom page dimensions matching the View receipt proportions
      const pageWidth = 440;
      const pageHeight = 560;

      const doc = new PDFDocument({
        size: [pageWidth, pageHeight],
        margin: 0,
        info: {
          Title: `Payment Receipt - ${receiptNumber}`,
          Author: 'Dhanlakshmi Mahaevents',
          Subject: 'Official Payment Receipt',
        },
      });

      const chunks: Buffer[] = [];
      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', (err) => reject(err));

      // Background
      doc.rect(0, 0, pageWidth, pageHeight).fill('#F1F5F9');

      // Receipt Outer Card
      const boxX = 18;
      const boxY = 18;
      const boxW = pageWidth - 36; // 404
      const boxH = pageHeight - 36; // 524

      doc.save();
      doc.roundedRect(boxX, boxY, boxW, boxH, 10).fillAndStroke('#FFFFFF', '#CBD5E1');
      doc.restore();

      // Header Banner (Navy #0B1F3A with Gold #C79A3B line)
      const headerH = 88;
      doc.save();
      // Clip header to rounded top corners
      doc.roundedRect(boxX, boxY, boxW, headerH, 10).clip();
      doc.rect(boxX, boxY, boxW, headerH).fill('#0B1F3A');
      doc.restore();

      // Gold bottom border of header
      doc.rect(boxX, boxY + headerH - 3, boxW, 3).fill('#C79A3B');

      // Brand Logo in Header
      const logoBuf = getReceiptLogoBuffer();
      if (logoBuf) {
        try {
          doc.image(logoBuf, boxX + boxW / 2 - 18, boxY + 8, { width: 36, height: 36, fit: [36, 36] });
        } catch {
          // Fallback gracefully if image parsing fails
        }
      }

      // Title & Subtitle
      doc.font('Helvetica-Bold').fontSize(14).fillColor('#FFFFFF')
         .text('DHANLAKSHMI MAHAEVENTS', boxX, boxY + 48, { width: boxW, align: 'center' });

      doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#C79A3B')
         .text('OFFICIAL PAYMENT RECEIPT', boxX, boxY + 66, { width: boxW, align: 'center', characterSpacing: 1.5 });

      let curY = boxY + headerH;

      // ── Meta Bar (Receipt No, Date, Status) ──
      const metaH = 34;
      doc.rect(boxX, curY, boxW, metaH).fill('#F8FAFC');
      doc.rect(boxX, curY + metaH, boxW, 1).fill('#E2E8F0');

      // Receipt Number
      doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#64748B')
         .text('RECEIPT NUMBER', boxX + 14, curY + 6);
      doc.font('Courier-Bold').fontSize(9).fillColor('#0F172A')
         .text(receiptNumber, boxX + 14, curY + 18);

      // Payment Date
      const dateX = boxX + 155;
      doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#64748B')
         .text('PAYMENT DATE', dateX, curY + 6);
      doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#0F172A')
         .text(paymentDate, dateX, curY + 18);

      // Status Badge
      const statusX = boxX + boxW - 84;
      const statusY = curY + 8;
      const statusW = 70;
      const statusH = 18;

      let statusBg = '#FEF3C7';
      let statusBorder = '#FDE68A';
      let statusText = '#B45309';

      if (isPaid) {
        statusBg = '#DCFCE7';
        statusBorder = '#86EFAC';
        statusText = '#15803D';
      } else if (isRejected) {
        statusBg = '#FFE4E6';
        statusBorder = '#FECDD3';
        statusText = '#BE123C';
      }

      doc.save();
      doc.roundedRect(statusX, statusY, statusW, statusH, 9).fillAndStroke(statusBg, statusBorder);
      doc.font('Helvetica-Bold').fontSize(8).fillColor(statusText)
         .text(rawStatus, statusX, statusY + 4.5, { width: statusW, align: 'center' });
      doc.restore();

      curY += metaH + 12;

      // Helper to render section title
      const renderSectionTitle = (title: string, y: number) => {
        doc.font('Helvetica-Bold').fontSize(8).fillColor('#0B1F3A')
           .text(title.toUpperCase(), boxX + 14, y, { characterSpacing: 1 });
        doc.rect(boxX + 14, y + 12, boxW - 28, 1).fill('#E2E8F0');
        return y + 18;
      };

      // Helper to render field cards
      const renderFieldCard = (x: number, y: number, w: number, h: number, label: string, value: string, isMono = false) => {
        doc.save();
        doc.roundedRect(x, y, w, h, 5).fillAndStroke('#F8FAFC', '#E2E8F0');
        doc.font('Helvetica-Bold').fontSize(6.5).fillColor('#64748B')
           .text(label.toUpperCase(), x + 8, y + 5);
        if (isMono) {
          doc.font('Courier-Bold').fontSize(8.5).fillColor('#0F172A')
             .text(value, x + 8, y + 16, { width: w - 16, ellipsis: true });
        } else {
          doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#1E293B')
             .text(value, x + 8, y + 16, { width: w - 16, ellipsis: true });
        }
        doc.restore();
      };

      // ── SECTION 1: RETAILER DETAILS ──
      curY = renderSectionTitle('Retailer Details', curY);

      const colGap = 8;
      const cardW = (boxW - 28 - colGap) / 2;
      const cardH = 32;

      // Row 1: Shop Name & Owner Name
      renderFieldCard(boxX + 14, curY, cardW, cardH, 'Shop Name', data.shop_name || 'N/A');
      renderFieldCard(boxX + 14 + cardW + colGap, curY, cardW, cardH, 'Owner Name', data.owner_name || 'N/A');
      curY += cardH + 6;

      // Row 2: Retailer ID & Mobile
      renderFieldCard(boxX + 14, curY, cardW, cardH, 'Retailer ID', `#${data.id}`, true);
      renderFieldCard(boxX + 14 + cardW + colGap, curY, cardW, cardH, 'Mobile Number', data.contact_no || 'N/A');
      curY += cardH + 6;

      // Row 3: Email or Location (if available)
      if (data.email && data.email.trim() !== '') {
        const fullCardW = boxW - 28;
        renderFieldCard(boxX + 14, curY, fullCardW, cardH, 'Email Address', data.email.trim());
        curY += cardH + 6;
      }

      if (data.location_name && data.location_name.trim() !== '') {
        const fullCardW = boxW - 28;
        const locVal = `${data.location_name} ${data.city ? `(${data.city})` : ''}`.trim();
        renderFieldCard(boxX + 14, curY, fullCardW, cardH, 'Territory / Location', locVal);
        curY += cardH + 6;
      }

      curY += 6;

      // ── SECTION 2: PAYMENT DETAILS ──
      curY = renderSectionTitle('Payment Details', curY);

      // Row 1: Transaction ID & Payment Method
      renderFieldCard(boxX + 14, curY, cardW, cardH, 'Transaction ID / UTR', data.transaction_id || 'N/A', true);
      renderFieldCard(boxX + 14 + cardW + colGap, curY, cardW, cardH, 'Payment Method', data.payment_method || 'Online / UPI');
      curY += cardH + 10;

      // ── AMOUNT PAID BOX ──
      const amtBoxX = boxX + 14;
      const amtBoxW = boxW - 28;
      const amtBoxH = 42;

      doc.save();
      doc.roundedRect(amtBoxX, curY, amtBoxW, amtBoxH, 8).fillAndStroke('#F0FDF4', '#86EFAC');

      doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#166534')
         .text('AMOUNT PAID', amtBoxX + 12, curY + 9);
      doc.font('Helvetica').fontSize(6.5).fillColor('#15803D')
         .text('Official Dhanlakshmi Mahaevents Registration', amtBoxX + 12, curY + 23);

      doc.font('Helvetica-Bold').fontSize(14).fillColor('#15803D')
         .text(`INR ${formattedAmount}`, amtBoxX, curY + 12, { width: amtBoxW - 14, align: 'right' });
      doc.restore();

      curY += amtBoxH + 16;

      // ── OFFICIAL FOOTER NOTICE ──
      // Dashed divider line
      doc.save();
      doc.lineWidth(0.8).strokeColor('#CBD5E1').dash(4, { space: 3 });
      doc.moveTo(boxX + 24, curY).lineTo(boxX + boxW - 24, curY).stroke();
      doc.restore();

      curY += 8;
      doc.font('Helvetica').fontSize(6.5).fillColor('#64748B')
         .text('This is a computer-generated official payment receipt for Dhanlakshmi Mahaevents.', boxX, curY, { width: boxW, align: 'center' });
      doc.font('Helvetica').fontSize(6).fillColor('#94A3B8')
         .text('Generated from authoritative records. No physical signature is required.', boxX, curY + 10, { width: boxW, align: 'center' });

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}
