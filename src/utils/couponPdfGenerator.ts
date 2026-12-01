import { jsPDF } from 'jspdf';
import { toPng } from 'html-to-image';

export interface CouponPdfDetails {
  couponNumber?: string | null;
  shopName?: string | null;
  shopOwner?: string | null;
  territory?: string | null;
  loanNumber?: string | null;
  eventDate?: string | null;
  mobile?: string | null;
  customerName?: string | null;
  amount?: string | number | null;
  issuedDate?: string | null;
  qrValue?: string | null;
  elementId?: string;
  page1ElementId?: string;
  page2ElementId?: string;
}

/**
 * Authoritative 2-Page A4 Coupon PDF Generator.
 * PAGE 1: Uploaded official promotional artwork fitted cleanly to A4.
 * PAGE 2: Redesigned premium official verification & reward certificate.
 */
export async function generate2PageCouponPdf(details: CouponPdfDetails): Promise<jsPDF> {
  const pdf = new jsPDF({
    unit: 'pt',
    format: 'a4',
    orientation: 'portrait',
  });

  const pageWidth = pdf.internal.pageSize.getWidth();   // 595.28 pt
  const pageHeight = pdf.internal.pageSize.getHeight(); // 841.89 pt

  // =========================================================================
  // PAGE 1: Uploaded Coupon Promotional Artwork
  // =========================================================================
  let page1DataUrl: string | null = null;
  const page1Id = details.page1ElementId || 'coupon-page-1';
  const page1El = document.getElementById(page1Id);

  if (page1El) {
    const parent = page1El.parentElement;
    const parentPrevDisplay = parent ? parent.style.display : '';
    if (parent && getComputedStyle(parent).display === 'none') {
      parent.style.display = 'block';
    }
    const origWidth = page1El.style.width;
    const origMaxWidth = page1El.style.maxWidth;
    page1El.style.width = '595px';
    page1El.style.maxWidth = '595px';

    try {
      page1DataUrl = await toPng(page1El, { pixelRatio: 2, cacheBust: true });
    } catch (e) {
      console.warn('DOM capture of page 1 failed, trying direct image fetch', e);
    } finally {
      page1El.style.width = origWidth;
      page1El.style.maxWidth = origMaxWidth;
      if (parent) {
        parent.style.display = parentPrevDisplay;
      }
    }
  }

  if (!page1DataUrl) {
    try {
      const resp = await fetch('/images/latest_coupon_page1.jpg');
      const blob = await resp.blob();
      page1DataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    } catch (e) {
      console.error('Failed to load page 1 image directly', e);
    }
  }

  if (page1DataUrl) {
    // Image aspect ratio: 665 x 1024
    const imgAspect = 665 / 1024;
    const vMargin = 20;
    let targetH = pageHeight - vMargin * 2;
    let targetW = targetH * imgAspect;
    if (targetW > pageWidth - vMargin * 2) {
      targetW = pageWidth - vMargin * 2;
      targetH = targetW / imgAspect;
    }
    const x = (pageWidth - targetW) / 2;
    const y = (pageHeight - targetH) / 2;

    pdf.addImage(page1DataUrl, 'JPEG', x, y, targetW, targetH, undefined, 'FAST');
  }

  // =========================================================================
  // PAGE 2: Redesigned Executive Details Page (6 Dynamic Details + QR Code)
  // =========================================================================
  const page2Id = details.page2ElementId || 'coupon-page-2';
  const page2El = document.getElementById(page2Id);

  if (page2El) {
    pdf.addPage('a4', 'portrait');
    const parent = page2El.parentElement;
    const parentPrevDisplay = parent ? parent.style.display : '';
    if (parent && getComputedStyle(parent).display === 'none') {
      parent.style.display = 'block';
    }

    const origWidth = page2El.style.width;
    const origMaxWidth = page2El.style.maxWidth;
    const origHeight = page2El.style.height;

    page2El.style.width = '595px';
    page2El.style.maxWidth = '595px';
    page2El.style.height = '842px';

    try {
      const page2DataUrl = await toPng(page2El, {
        pixelRatio: 2,
        cacheBust: true,
        canvasWidth: 595 * 2,
        canvasHeight: 842 * 2,
      });
      const margin = 20;
      const p2Width = pageWidth - margin * 2;
      const p2Height = pageHeight - margin * 2;
      pdf.addImage(page2DataUrl, 'PNG', margin, margin, p2Width, p2Height, undefined, 'FAST');
    } catch (err) {
      console.error('Failed to capture page 2 DOM element', err);
    } finally {
      page2El.style.width = origWidth;
      page2El.style.maxWidth = origMaxWidth;
      page2El.style.height = origHeight;
      if (parent) {
        parent.style.display = parentPrevDisplay;
      }
    }
  }

  const safeSerial = (details.couponNumber || 'issued').replace(/[^a-zA-Z0-9_-]/g, '_');
  pdf.save(`Coupon_${safeSerial}.pdf`);

  return pdf;
}

// Ensure both function names are supported for all callers
export const generateCouponPdf = generate2PageCouponPdf;
