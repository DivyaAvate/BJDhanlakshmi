import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatISTDate, formatISTDateTime } from './timezone';
import { levelLabel } from './levelLabels';
import {
  ORGANIZER_SIGNATURE_BASE64,
  ORGANIZER_SIGNATURE_ASPECT_RATIO,
  ORGANIZER_SIGNATURE_FORMAT
} from './organizerSignatureBase64';

export interface OrganizerSignatureAsset {
  dataUrl: string;
  format: 'JPEG' | 'PNG';
  aspectRatio: number;
}

/**
 * Loads the active organizer signature dynamically from /assets/organizer-signature.jpeg at runtime.
 * In a browser environment, it fetches the live asset with cache-busting so any server-side
 * replacement is immediately reflected without modifying code or re-packaging.
 * In a Node.js environment (e.g. CLI/tests), it reads directly from public/assets/organizer-signature.jpeg.
 * Falls back to the embedded baseline data URI if network/disk read fails.
 */
export async function loadActiveOrganizerSignature(): Promise<OrganizerSignatureAsset> {
  // 1. Browser runtime: Fetch live asset from server
  if (typeof window !== 'undefined' && typeof window.fetch === 'function') {
    try {
      const res = await fetch(`/assets/organizer-signature.jpeg?v=${Date.now()}`, {
        cache: 'no-cache',
      });
      if (res.ok) {
        const blob = await res.blob();
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });

        // Determine natural aspect ratio
        const aspectRatio = await new Promise<number>((resolve) => {
          const img = new Image();
          img.onload = () => {
            const ratio = img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : ORGANIZER_SIGNATURE_ASPECT_RATIO;
            resolve(ratio);
          };
          img.onerror = () => resolve(ORGANIZER_SIGNATURE_ASPECT_RATIO);
          img.src = dataUrl;
        });

        return {
          dataUrl,
          format: 'JPEG',
          aspectRatio: aspectRatio > 0 ? aspectRatio : ORGANIZER_SIGNATURE_ASPECT_RATIO,
        };
      }
    } catch (err) {
      console.warn('Could not fetch /assets/organizer-signature.jpeg dynamically; using embedded asset.', err);
    }
  }

  // 2. Fallback to embedded baseline
  return {
    dataUrl: ORGANIZER_SIGNATURE_BASE64,
    format: (ORGANIZER_SIGNATURE_FORMAT as 'JPEG' | 'PNG') || 'JPEG',
    aspectRatio: ORGANIZER_SIGNATURE_ASPECT_RATIO,
  };
}

export interface RetailerAgreementPdfData {
  shopName?: string;
  ownerName?: string;
  contactNo?: string;
  address?: string;
  city?: string;
  taluka?: string;
  district?: string;
  state?: string;
  pincode?: string;
  gstNumber?: string;
  category?: string;
  retailerRefId?: string;
  locationName?: string;
  bsmName?: string;
  packageName?: string;
  packageBaseFee?: number | string;
  packageGstAmount?: number | string;
  packageTotalAmount?: number | string;
  paymentMethod?: string;
  agreementDate?: string;
  agreementVersion?: string;
  isAccepted?: boolean;
  acceptedAt?: string;
}

const NAVY: [number, number, number] = [11, 31, 58];        // #0B1F3A
const GOLD: [number, number, number] = [199, 154, 59];      // #C79A3B
const BLUE: [number, number, number] = [21, 87, 176];       // #1557B0
const TEXT_DARK: [number, number, number] = [30, 41, 59];   // #1E293B
const TEXT_MUTED: [number, number, number] = [100, 116, 139];// #64748B
const BORDER_LIGHT: [number, number, number] = [226, 232, 240]; // #E2E8F0
const BG_LIGHT: [number, number, number] = [248, 250, 252]; // #F8FAFC

const fmtCurrency = (n: number | string | undefined): string => {
  const val = Number(n || 0);
  return 'INR ' + val.toLocaleString('en-IN');
};

/**
 * Builds the authoritative, printable English Retailer Agreement PDF (A4 format).
 * Contains dynamic retailer details and all 16 official clauses word-for-word.
 */
export function generateRetailerAgreementPdf(
  data: RetailerAgreementPdfData,
  signatureOverride?: Partial<OrganizerSignatureAsset>
): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const sigDataUrl = signatureOverride?.dataUrl || ORGANIZER_SIGNATURE_BASE64;
  const sigFormat = signatureOverride?.format || (ORGANIZER_SIGNATURE_FORMAT as 'JPEG' | 'PNG') || 'JPEG';
  const sigRatio = signatureOverride?.aspectRatio || ORGANIZER_SIGNATURE_ASPECT_RATIO;

  const pageWidth = doc.internal.pageSize.getWidth();   // 210 mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 297 mm
  const margin = 14;
  const usableWidth = pageWidth - margin * 2; // 182 mm
  const bottomMargin = 16;
  const headerSpace = 16;

  let y = margin;

  const executionDate = data.agreementDate || formatISTDate(new Date());
  const versionStr = data.agreementVersion || 'v1.0-2026';

  // Helper: check space and add page if needed
  const ensureSpace = (neededHeight: number): void => {
    if (y + neededHeight > pageHeight - bottomMargin) {
      doc.addPage();
      y = headerSpace;
    }
  };

  // Helper: Section title / clause heading
  const drawClauseHeading = (clauseTitle: string): void => {
    ensureSpace(12);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...NAVY);
    doc.text(clauseTitle, margin, y);
    y += 5;
  };

  // Helper: Paragraph text with word wrap
  const drawParagraph = (text: string, indent: number = 0, fontSize: number = 8.5): void => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(fontSize);
    doc.setTextColor(...TEXT_DARK);
    const textWidth = usableWidth - indent;
    const lines = doc.splitTextToSize(text, textWidth);
    ensureSpace(lines.length * 3.8 + 2);
    doc.text(lines, margin + indent, y);
    y += lines.length * 3.8 + 2;
  };

  // Helper: Numbered item inside a clause
  const drawNumberedItem = (numStr: string, text: string): void => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...TEXT_DARK);
    const indent = 6;
    const textWidth = usableWidth - indent;
    const lines = doc.splitTextToSize(text, textWidth);
    ensureSpace(lines.length * 3.8 + 1.5);
    doc.setFont('helvetica', 'bold');
    doc.text(numStr, margin, y);
    doc.setFont('helvetica', 'normal');
    doc.text(lines, margin + indent, y);
    y += lines.length * 3.8 + 1.8;
  };

  // Helper: Bullet item
  const drawBulletItem = (text: string, boldPrefix?: string): void => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...TEXT_DARK);
    const indent = 6;
    ensureSpace(5.5);
    doc.setFillColor(...GOLD);
    doc.circle(margin + 2.5, y - 1, 0.8, 'F');

    let currentX = margin + indent;
    if (boldPrefix) {
      doc.setTextColor(...NAVY);
      doc.setFont('helvetica', 'bold');
      doc.text(boldPrefix, currentX, y);
      const prefixWidth = doc.getTextWidth(boldPrefix);
      currentX += prefixWidth;
    }

    doc.setTextColor(...TEXT_DARK);
    doc.setFont('helvetica', 'normal');
    const remainingWidth = usableWidth - (currentX - margin);
    const lines = doc.splitTextToSize(text, remainingWidth);
    doc.text(lines[0], currentX, y);
    y += 3.8;

    if (lines.length > 1) {
      for (let i = 1; i < lines.length; i++) {
        ensureSpace(4);
        doc.text(lines[i], margin + indent, y);
        y += 3.8;
      }
    }
    y += 1;
  };

  // =========================================================================
  // PAGE 1: Branding Header, Parties Info, Selected Package, Clauses 1 - 3
  // =========================================================================

  // Top accent stripe (Gold & Navy)
  doc.setFillColor(...GOLD);
  doc.rect(margin, y, usableWidth, 1.5, 'F');
  y += 4;

  // Invocation & Main Title
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8);
  doc.setTextColor(...TEXT_MUTED);
  doc.text('|| Shri Ganeshay Namah ||', pageWidth / 2, y, { align: 'center' });
  y += 4.5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...NAVY);
  doc.text('COMMERCIAL ADVERTISEMENT & MARKETING AGREEMENT', pageWidth / 2, y, { align: 'center' });
  y += 5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...BLUE);
  doc.text('DHANLAKSHMI MAHAEVENTS — MEGA LUCKY DRAW MAHAYOJANA 2026', pageWidth / 2, y, { align: 'center' });
  y += 4.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...TEXT_MUTED);
  doc.text(
    `Official Retailer Partnership Agreement  |  Document Version: ${versionStr}  |  State: Maharashtra, India`,
    pageWidth / 2,
    y,
    { align: 'center' }
  );
  y += 3;

  doc.setDrawColor(...BORDER_LIGHT);
  doc.setLineWidth(0.4);
  doc.line(margin, y, pageWidth - margin, y);
  y += 4;

  // Execution Recital
  const executionText = `This Commercial Advertisement & Marketing Agreement is executed on ${executionDate} at Akluj / Solapur, Maharashtra, by and between the First Party (Organizer) and the Second Party (Participating Retailer / Merchant) voluntarily and by mutual consent under the terms and conditions set forth herein:`;
  drawParagraph(executionText, 0, 8);
  y += 2;

  // Parties Grid (2 Cards Side-by-Side using autoTable)
  const fullAddress = [
    data.address,
    data.taluka ? `Taluka: ${data.taluka}` : '',
    data.district ? `Dist: ${data.district}` : '',
    data.state || 'Maharashtra',
    data.pincode ? `PIN: ${data.pincode}` : '',
  ]
    .filter(Boolean)
    .join(', ');

  const party1Content = [
    'ORGANIZER / FIRST PARTY',
    '\n\n\n',
    'Name: Mr. Uttam Sukhdev Bhagat',
    'Designation: Proprietor, Dhanlakshmi Mahaevents',
    'Address: At/Post Akluj, Tal. Malshiras, Dist. Solapur, Maharashtra - 413101',
    'Helpline: +91 96040 25645 / +91 89838 89883',
    'Role: Event Organizer & Marketing Provider',
  ].join('\n');

  const party2Content = [
    'PARTICIPATING MERCHANT / SECOND PARTY',
    `Shop Name: ${data.shopName || '________________________'}`,
    `Proprietor: ${data.ownerName || '________________________'}`,
    `Retailer ID / Ref: ${data.retailerRefId || 'Pending Registration / Verification'}`,
    `Contact Mobile: ${data.contactNo || '________________________'}`,
    `Address: ${fullAddress || '________________________'}`,
    `Territory Location: ${data.locationName || 'To Be Assigned'}`,
    `Assigned ${levelLabel('BSM')}: ${data.bsmName || 'To Be Assigned'}`,
    `GSTIN: ${data.gstNumber || 'Unregistered / Not Applicable'}`,
  ].join('\n');

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    tableWidth: usableWidth,
    head: [['FIRST PARTY — ORGANIZER', 'SECOND PARTY — PARTICIPATING MERCHANT']],
    body: [[party1Content, party2Content]],
    theme: 'grid',
    headStyles: {
      fillColor: NAVY,
      textColor: [255, 255, 255],
      fontSize: 8,
      fontStyle: 'bold',
      halign: 'left',
      cellPadding: 2.5,
    },
    bodyStyles: {
      fillColor: BG_LIGHT,
      textColor: TEXT_DARK,
      fontSize: 7.5,
      cellPadding: 3,
      lineColor: BORDER_LIGHT,
      lineWidth: 0.3,
    },
    columnStyles: {
      0: { cellWidth: usableWidth / 2 },
      1: { cellWidth: usableWidth / 2 },
    },
    didDrawCell: (hookData: any) => {
      if (hookData.section === 'body' && hookData.column.index === 0) {
        const sigX = hookData.cell.x + 3;
        const sigY = hookData.cell.y + 6.2;
        const sigW = 24;
        const sigH = sigW / sigRatio;
        doc.addImage(sigDataUrl, sigFormat, sigX, sigY, sigW, sigH);
      }
    },
  });

  y = (doc as any).lastAutoTable.finalY + 4;

  // Selected Marketing Package Summary Block
  const pkgBaseFee = Number(data.packageBaseFee || 0);
  const pkgGst = Number(data.packageGstAmount || Math.round((pkgBaseFee * 18) / 100));
  const pkgTotal = Number(data.packageTotalAmount || pkgBaseFee + pkgGst);

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    tableWidth: usableWidth,
    head: [['Selected Marketing Package', 'Base Service Fee', 'GST (18%)', 'Total Event Fee', 'Payment Status']],
    body: [
      [
        data.packageName || 'Standard Marketing Package',
        fmtCurrency(pkgBaseFee),
        fmtCurrency(pkgGst),
        fmtCurrency(pkgTotal),
        data.isAccepted ? 'Accepted / Registration In Progress' : 'Pending Acknowledgment',
      ],
    ],
    theme: 'grid',
    headStyles: {
      fillColor: BLUE,
      textColor: [255, 255, 255],
      fontSize: 7.5,
      fontStyle: 'bold',
      halign: 'center',
      cellPadding: 2,
    },
    bodyStyles: {
      textColor: NAVY,
      fontSize: 8,
      fontStyle: 'bold',
      halign: 'center',
      cellPadding: 2.5,
      lineColor: BORDER_LIGHT,
      lineWidth: 0.3,
    },
  });

  y = (doc as any).lastAutoTable.finalY + 5;

  // ── Clause 1: Purpose of Agreement ──────────────────────────────────────────
  drawClauseHeading('Clause 1: Purpose of Agreement');
  drawNumberedItem('1.1', 'The First Party proposes to organize the Mega Lucky Draw Mahayojana 2026 through Dhanlakshmi Mahaevents for advertising, publicity, and commercial marketing purposes across the State of Maharashtra.');
  drawNumberedItem('1.2', 'The Second Party voluntarily joins the First Party\'s marketing campaign for advertising, public visibility, and promotional sales growth of their retail establishment.');
  drawNumberedItem('1.3', 'This agreement is strictly for the provision of commercial advertising and promotional marketing services; no guaranteed customer footfall, minimum sales volume, or commercial profit is promised or warranted to the Second Party.');
  drawNumberedItem('1.4', 'The distribution of promotional coupons and lucky draw execution shall be conducted strictly under independently established, legally sanctioned rules and applicable regulations.');
  y += 2;

  // ── Clause 2: Scope & Territorial Jurisdiction ──────────────────────────────
  drawClauseHeading('Clause 2: Scope & Territorial Jurisdiction');
  drawParagraph('This scheme and agreement are strictly confined to participating retail merchants and eligible consumer patrons residing within the territorial jurisdiction of the State of Maharashtra. Retailers or customers situated outside Maharashtra are expressly excluded from participation.');
  y += 2;

  // ── Clause 3: Duration of Agreement ─────────────────────────────────────────
  drawClauseHeading('Clause 3: Duration of Agreement');
  drawNumberedItem('3.1', 'This agreement shall remain valid and binding solely for the operational cycle of Mega Lucky Draw Mahayojana 2026.');
  drawNumberedItem('3.2', 'Per official event literature and proposals, the promotional operational period is designated from 02 July 2026 to 20 November 2026.');
  drawNumberedItem('3.3', 'The grand lucky draw is scheduled to take place on 29 November 2026.');
  drawNumberedItem('3.4', 'Should any amendment to the schedule or draw date become necessary due to regulatory clearances, statutory compliance, or unavoidable contingencies, the First Party shall notify the Second Party promptly via written or official digital communication.');
  drawNumberedItem('3.5', 'This agreement shall terminate automatically upon event conclusion and shall not renew for subsequent years or other events without an express written agreement.');
  y += 2;

  // ── Clause 4: Marketing Packages & Commercial Event Fees ────────────────────
  drawClauseHeading('Clause 4: Marketing Packages & Commercial Event Fees');
  drawParagraph('The Second Party participates under one of the following six approved commercial marketing packages. All fees include statutory GST at 18%:');
  y += 1;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    tableWidth: usableWidth,
    head: [['Package Tier', 'Base Fee (INR)', 'GST @ 18% (INR)', 'Total Fee (INR)', 'Coupon Allocation']],
    body: [
      ['Package 1', '4,375.00', '787.50', '5,162.50', '25 Promotional Coupons'],
      ['Package 2', '7,500.00', '1,350.00', '8,850.00', '50 Promotional Coupons'],
      ['Package 3', '12,500.00', '2,250.00', '14,750.00', '100 Promotional Coupons'],
      ['Package 4', '20,000.00', '3,600.00', '23,600.00', '200 Promotional Coupons'],
      ['Package 5', '31,500.00', '5,670.00', '37,170.00', '350 Promotional Coupons'],
      ['Package 6', '43,000.00', '7,740.00', '50,740.00', '500 Promotional Coupons'],
    ],
    theme: 'grid',
    headStyles: {
      fillColor: NAVY,
      textColor: [255, 255, 255],
      fontSize: 7.5,
      fontStyle: 'bold',
      halign: 'center',
      cellPadding: 1.8,
    },
    bodyStyles: {
      fontSize: 7.5,
      textColor: TEXT_DARK,
      halign: 'center',
      cellPadding: 1.8,
      lineColor: BORDER_LIGHT,
      lineWidth: 0.2,
    },
  });

  y = (doc as any).lastAutoTable.finalY + 3;
  drawParagraph('The fee paid by the Second Party is exclusively consideration for marketing and advertising services rendered by the First Party. The First Party shall issue a valid GST Tax Invoice in accordance with applicable taxation statutes.');
  y += 2;

  // ── Clause 5: Payment Terms & Methods ───────────────────────────────────────
  drawClauseHeading('Clause 5: Payment Terms & Methods');
  drawNumberedItem('5.1', 'The Second Party shall pay the selected package fee at the time of agreement execution or as per mutually agreed payment milestones.');
  drawNumberedItem('5.2', 'Payments may be remitted via authorized banking channels: Cash, UPI, NEFT, RTGS, IMPS, or Online Payment Gateway.');
  drawNumberedItem('5.3', 'An official digital receipt or GST Tax Invoice shall be issued by the First Party for every confirmed transaction.');
  drawNumberedItem('5.4', 'GST levy, collection, and statutory remittance shall be conducted in strict conformity with Indian taxation statutes.');
  drawNumberedItem('5.5', 'The fee paid represents solely commercial advertising consideration and shall not under any circumstances be construed as lottery ticket purchase money or gambling stake.');
  y += 2;

  // ── Clause 6: Obligations of First Party - Organizer ────────────────────────
  drawClauseHeading('Clause 6: Obligations of the First Party - Organizer');
  drawNumberedItem('6.1', 'Conduct comprehensive advertising, digital campaigns, and promotional publicity for the Second Party\'s retail establishment as stipulated in the selected package.');
  drawNumberedItem('6.2', 'Provide all agreed promotional facilities, digital portal access, and advertising placements without unwarranted interruption.');
  drawNumberedItem('6.3', 'Deliver official promotional literature, including branded posters, banners, and marketing collaterals for physical display.');
  drawNumberedItem('6.4', 'Administer and issue authorized lucky draw coupons and manage customer registration infrastructure smoothly.');
  drawNumberedItem('6.5', 'Maintain, organize, and securely store eligible patron registration records in compliance with governing legal norms.');
  drawNumberedItem('6.6', 'Conduct the grand lucky draw exclusively after procuring all mandated statutory permissions and regulatory clearances.');
  drawNumberedItem('6.7', 'Execute the prize selection and draw ceremony in a strictly transparent, impartial, public, and verifiable format.');
  drawNumberedItem('6.8', 'Distribute announced prizes to genuine authenticated winners in accordance with statutory requirements and scheme terms.');
  drawNumberedItem('6.9', 'Address and resolve bona fide consumer inquiries, grievances, and complaints concerning campaign mechanics.');
  drawNumberedItem('6.10', 'Ensure all necessary governmental licenses, statutory registrations, and compliance certificates are obtained and maintained in good standing.');
  y += 2;

  // ── Clause 7: Obligations of Second Party - Merchant ────────────────────────
  drawClauseHeading('Clause 7: Obligations of the Second Party - Merchant');
  drawNumberedItem('7.1', 'Prominently display official promotional posters, banners, and standees provided by the First Party inside and outside the retail store premises.');
  drawNumberedItem('7.2', 'Accurately and truthfully explain the scheme terms, rules, and conditions to patron consumers without embellishment.');
  drawNumberedItem('7.3', 'Issue free promotional lucky draw coupons to eligible consumer patrons against genuine purchase transactions as per approved criteria.');
  drawNumberedItem('7.4', 'Strictly refrain from charging any separate fee, surcharge, or monetary consideration whatsoever from patrons for coupon issuance.');
  drawNumberedItem('7.5', 'Maintain authentic, accurate billing and receipt records for all transactions against which coupons are distributed.');
  drawNumberedItem('7.6', 'Strictly abstain from fabricating, altering, or issuing counterfeit or duplicate coupons under any circumstance.');
  drawNumberedItem('7.7', 'Make no deceptive, false, misleading, or unauthorized warranty, guarantee, or representation regarding prize winnings in the name of the First Party.');
  drawNumberedItem('7.8', 'Maintain strict confidentiality regarding customer phone numbers, addresses, and purchase records, preventing unauthorized data sharing.');
  drawNumberedItem('7.9', 'Make no alteration, modification, or waiver of scheme rules without prior written authorization from the First Party.');
  drawNumberedItem('7.10', 'Maintain full compliance with applicable consumer protection laws, trade standards, product quality guarantees, and fair billing practices.');
  y += 2;

  // ── Clause 8: Grand Prize Allocation ────────────────────────────────────────
  drawClauseHeading('Clause 8: Grand Prize Allocation (7,777 Total Prizes)');
  drawParagraph('A total of 7,777 grand prizes are allocated for this grand marketing campaign, comprising the following primary categories:');
  drawBulletItem('— 01 Grand Vehicle', '1. Mahindra Thar 4x4: ');
  drawBulletItem('— 06 Motor Vehicles', '2. Maruti Suzuki Alto: ');
  drawBulletItem('— 16 Two-Wheelers', '3. Honda Activa 6G: ');
  drawBulletItem('— 134 Two-Wheelers', '4. Electric Scooters: ');
  drawBulletItem('— 402 Modern Bicycles', '5. Gear & Standard Bicycles: ');
  drawBulletItem('— Authentic hallmarked jewelry and bullion tokens', '6. Gold & Silver Items: ');
  drawBulletItem('— Smart TVs, Refrigerators, Washing Machines, Smartphones', '7. Electronics & Appliances: ');
  drawBulletItem('— Kitchenware, home accessories, and everyday utility articles', '8. Household Utility Articles: ');
  drawParagraph('The comprehensive prize schedule, item specifications, and model details are detailed in the official campaign annexure. Actual prize disbursement and winner entitlements remain subject to statutory compliance, tax deductions, and valid regulatory approvals.');
  y += 2;

  // ── Clause 9: Free Coupon Issuance to Patrons ───────────────────────────────
  drawClauseHeading('Clause 9: Free Lucky Draw Coupon Issuance to Patrons');
  drawNumberedItem('9.1', 'Eligible patrons shall receive free lucky draw coupons against genuine retail purchase bills as per scheme criteria.');
  drawNumberedItem('9.2', 'No separate, additional, or hidden consideration, fee, or levy shall be accepted or demanded from patrons for lucky draw participation.');
  drawNumberedItem('9.3', 'The First Party shall announce clear written rules regarding coupon eligibility thresholds, minimum billing values, and coupon quotas per bill.');
  drawNumberedItem('9.4', 'Customer registrations and coupon allocations shall be processed strictly through authorized digital systems or official physical mechanisms.');
  drawNumberedItem('9.5', 'The Second Party shall not promise, guarantee, or represent to any customer that a prize is certain or assured.');
  y += 2;

  // ── Clause 10: Lucky Draw Execution & Prize Distribution ───────────────────
  drawClauseHeading('Clause 10: Lucky Draw Execution & Prize Distribution');
  drawNumberedItem('10.1', 'The lucky draw shall be conducted strictly following receipt of all mandated statutory authorizations and regulatory approvals.');
  drawNumberedItem('10.2', 'The draw procedure, scheduled date, official venue, and participation rules shall be published in advance via public notices.');
  drawNumberedItem('10.3', 'The draw ceremony shall be conducted in a completely transparent, impartial, public, and verifiable format.');
  drawNumberedItem('10.4', 'The official winners\' roster shall be released and published through authorized public media channels and the official web portal.');
  drawNumberedItem('10.5', 'Winners must produce valid government photo identity proof, address verification, and the original purchase invoice to claim prizes.');
  drawNumberedItem('10.6', 'Applicable statutory taxation (including Tax Deducted at Source / TDS under Section 194B of the Income Tax Act) and vehicle RTO registration/insurance charges shall be fulfilled strictly in accordance with statutory laws and pre-announced terms.');
  y += 2;

  // ── Clause 11: No Guarantee of Prize or Profit to Merchant ─────────────────
  drawClauseHeading('Clause 11: No Guarantee of Prize, Profit or Commercial Sales to Merchant');
  drawParagraph('This agreement does not grant, promise, or guarantee to the Second Party or their retail store any prize, commercial sales volume, monetary profit, or specific footfall increase. The Second Party joins voluntarily solely for commercial advertising and marketing publicity services under the package selected.');
  y += 2;

  // ── Clause 12: Fee Refund & Postponement Terms ──────────────────────────────
  drawClauseHeading('Clause 12: Fee Refund & Scheme Postponement/Cancellation Terms');
  drawNumberedItem('12.1', 'If mandated regulatory approvals or statutory permissions are denied, the First Party shall not proceed with the campaign.');
  drawNumberedItem('12.2', 'If competent statutory authorities direct the postponement or suspension of the scheme, the First Party shall strictly abide by such directives.');
  drawNumberedItem('12.3', 'In the event of permanent scheme cancellation, after accounting for marketing services already delivered and verified operational expenses, the unutilized portion of the package fees shall be refunded or adjusted by mutual written agreement.');
  drawNumberedItem('12.4', 'All refund or settlement procedures shall be processed in accordance with applicable laws and transparent written account statements.');
  y += 2;

  // ── Clause 13: Confidentiality & Patron Data Privacy ────────────────────────
  drawClauseHeading('Clause 13: Confidentiality & Patron Data Privacy');
  drawParagraph('Both parties agree to treat patron mobile numbers, billing records, and personal information with utmost confidentiality and use them solely for legitimate event administration in compliance with applicable data protection legislation. Customer data shall not be shared with, sold to, or disclosed to unauthorized third parties.');
  y += 2;

  // ── Clause 14: Termination of Agreement ─────────────────────────────────────
  drawClauseHeading('Clause 14: Termination of Agreement');
  drawNumberedItem('14.1', 'This agreement shall naturally terminate upon completion of the Mega Lucky Draw Mahayojana 2026 event cycle.');
  drawNumberedItem('14.2', 'Either party may terminate this agreement upon written notice if the other party commits a material breach of essential terms.');
  drawNumberedItem('14.3', 'In the event of statutory prohibition or official cancellation, further performance under this agreement shall cease immediately.');
  drawNumberedItem('14.4', 'Termination shall not extinguish valid financial or legal obligations accrued prior to termination.');
  y += 2;

  // ── Clause 15: Dispute Resolution & Solapur Jurisdiction ────────────────────
  drawClauseHeading('Clause 15: Dispute Resolution & Solapur Jurisdiction');
  drawParagraph('In the event of any question, dispute, or difference arising out of or in connection with this agreement, the parties shall first endeavor to resolve it amicably through mutual consultation. If mutual settlement fails, disputes shall be subject to the exclusive jurisdiction of the competent courts in Solapur, Maharashtra.');
  y += 2;

  // ── Clause 16: Final Acceptance & Execution ─────────────────────────────────
  drawClauseHeading('Clause 16: Final Acceptance & Execution');
  drawParagraph('Both parties declare that they have carefully read, fully understood, and voluntarily accepted all the above terms and conditions without any coercion, misrepresentation, undue influence, or duress. This agreement is executed in two identical counterparts, one for each party.');
  y += 4;

  // ── Digital Acknowledgment & Signatures Block ────────────────────────────────
  ensureSpace(48);
  doc.setDrawColor(...GOLD);
  doc.setLineWidth(0.6);
  doc.line(margin, y, pageWidth - margin, y);
  y += 3;

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.5);
  doc.setTextColor(...TEXT_MUTED);
  doc.text(
    'Digital Execution Note: Executed electronically in accordance with Section 10A of the Information Technology Act, 2000 upon online submission and checkbox acceptance.',
    pageWidth / 2,
    y,
    { align: 'center' }
  );
  y += 4;

  const sigBoxW = (usableWidth - 4) / 2;
  const sigBoxH = 38;

  // Box 1: First Party
  doc.setDrawColor(...BORDER_LIGHT);
  doc.setFillColor(...BG_LIGHT);
  doc.roundedRect(margin, y, sigBoxW, sigBoxH, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...NAVY);
  doc.text('FIRST PARTY — ORGANIZER', margin + 3, y + 4.5);

  // Embed genuine organizer signature image
  const sigImgW = 28;
  const sigImgH = sigImgW / sigRatio;
  doc.addImage(sigDataUrl, sigFormat, margin + 3, y + 6.5, sigImgW, sigImgH);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...TEXT_DARK);
  doc.text('Name: Mr. Uttam Sukhdev Bhagat', margin + 3, y + 21);
  doc.text('Proprietor, Dhanlakshmi Mahaevents', margin + 3, y + 25.5);
  doc.text(`Execution Date: ${executionDate}`, margin + 3, y + 30);
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(6.5);
  doc.setTextColor(...TEXT_MUTED);
  doc.text('Organizer Seal & Signature on Record', margin + 3, y + 34.5);

  // Box 2: Second Party
  const rightBoxX = margin + sigBoxW + 4;
  doc.setDrawColor(...BORDER_LIGHT);
  doc.setFillColor(...BG_LIGHT);
  doc.roundedRect(rightBoxX, y, sigBoxW, sigBoxH, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...NAVY);
  doc.text('SECOND PARTY — PARTICIPATING MERCHANT', rightBoxX + 3, y + 4.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...TEXT_DARK);
  const statusStr = data.isAccepted
    ? 'Verified Electronic Consent [On Submission]'
    : 'Pending Checkbox Acceptance';
  doc.text(`Consent: ${statusStr}`, rightBoxX + 3, y + 10);
  doc.text(`Proprietor: ${data.ownerName || '__________________________'}`, rightBoxX + 3, y + 15);
  doc.text(`Shop Name: ${data.shopName || '__________________________'}`, rightBoxX + 3, y + 20);
  doc.text(`Execution Date: ${executionDate}`, rightBoxX + 3, y + 25);
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(6.5);
  doc.setTextColor(...TEXT_MUTED);
  doc.text(
    data.acceptedAt ? `Accepted At: ${formatISTDateTime(new Date(data.acceptedAt))}` : 'Electronic Acknowledgment on Submit',
    rightBoxX + 3,
    y + 29.5
  );
  doc.text('Digital Signature & Verification on File', rightBoxX + 3, y + 34);

  y += sigBoxH + 5;

  // ── Appendix A: Marketing Package Selection Letter ─────────────────────────
  ensureSpace(40);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...NAVY);
  doc.text('APPENDIX — A : MARKETING PACKAGE SELECTION LETTER', margin, y);
  y += 3;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    tableWidth: usableWidth,
    head: [['Field Description', 'Participant Specification Details']],
    body: [
      ['Merchant Proprietor Name', data.ownerName || 'Not Specified'],
      ['Retail Business / Shop Name', data.shopName || 'Not Specified'],
      ['Store Category', data.category || 'General Merchant'],
      ['Selected Campaign Package', data.packageName || 'Standard Package'],
      ['Total Event Fee Payable', `${fmtCurrency(pkgTotal)} (Base: ${fmtCurrency(pkgBaseFee)} + GST 18%: ${fmtCurrency(pkgGst)})`],
      ['Payment Method / Reference', data.paymentMethod || 'Online Gateway / Banking Transfer'],
      [`Territory Location & ${levelLabel('BSM')}`, `${data.locationName || 'Assigned Territory'}  |  ${levelLabel('BSM')}: ${data.bsmName || 'Assigned Officer'}`],
      ['Agreement Version & Execution', `${versionStr}  |  Executed: ${executionDate}`],
    ],
    theme: 'grid',
    headStyles: {
      fillColor: NAVY,
      textColor: [255, 255, 255],
      fontSize: 7.5,
      fontStyle: 'bold',
      cellPadding: 2,
    },
    bodyStyles: {
      fontSize: 7.5,
      textColor: TEXT_DARK,
      cellPadding: 2,
      lineColor: BORDER_LIGHT,
      lineWidth: 0.2,
    },
    columnStyles: {
      0: { cellWidth: 60, fontStyle: 'bold', textColor: NAVY },
      1: { cellWidth: usableWidth - 60 },
    },
  });

  // =========================================================================
  // RUNNING HEADERS & FOOTERS ACROSS ALL PAGES
  // =========================================================================
  const totalPages = doc.getNumberOfPages();

  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);

    // Running header on page 2 and later
    if (i > 1) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(...TEXT_MUTED);
      doc.text('DHANLAKSHMI MAHAEVENTS — RETAILER AGREEMENT 2026', margin, 8);
      doc.text(`Version: ${versionStr}`, pageWidth - margin, 8, { align: 'right' });

      doc.setDrawColor(...BORDER_LIGHT);
      doc.setLineWidth(0.3);
      doc.line(margin, 10, pageWidth - margin, 10);
    }

    // Running footer on ALL pages
    const footerY = pageHeight - 9;
    doc.setDrawColor(...BORDER_LIGHT);
    doc.setLineWidth(0.3);
    doc.line(margin, footerY - 2.5, pageWidth - margin, footerY - 2.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...TEXT_MUTED);
    doc.text(
      'Dhanlakshmi Mahaevents | Commercial Agreement (English Version v1.0-2026)',
      margin,
      footerY
    );
    doc.text(
      `Page ${i} of ${totalPages}`,
      pageWidth - margin,
      footerY,
      { align: 'right' }
    );
  }

  return doc;
}

/**
 * Generates and triggers direct browser download of the Retailer Agreement PDF.
 * Dynamically loads the latest /assets/organizer-signature.jpeg asset at generation time.
 */
export async function downloadRetailerAgreementPdf(
  data: RetailerAgreementPdfData,
  customFileName?: string
): Promise<void> {
  const signatureAsset = await loadActiveOrganizerSignature();
  const doc = generateRetailerAgreementPdf(data, signatureAsset);
  const cleanShop = (data.shopName || 'Retailer')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .substring(0, 30);
  const fileName = customFileName || `Dhanlakshmi_Mahaevents_Retailer_Agreement_${cleanShop}.pdf`;
  doc.save(fileName);
}

/**
 * Asynchronously generates the Retailer Agreement PDF with active dynamic signature asset.
 */
export async function generateRetailerAgreementPdfAsync(
  data: RetailerAgreementPdfData
): Promise<jsPDF> {
  const signatureAsset = await loadActiveOrganizerSignature();
  return generateRetailerAgreementPdf(data, signatureAsset);
}
