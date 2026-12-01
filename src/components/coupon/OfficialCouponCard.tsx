import React, { useState } from 'react';
import { formatISTDate } from '../../utils/timezone';

export interface OfficialCouponCardProps {
  shopName?: string | null;
  ownerName?: string | null;
  locationName?: string | null;
  eventDate?: string | null;
  loanNumber?: string | null;
  couponNumber?: string | null;
  mobile?: string | null;
  customerName?: string | null;
  amount?: string | number | null;
  issuedDate?: string | null;
  qrValue?: string | null;
  id?: string;
  className?: string;
}

/**
 * Cleanly formats draw date string into 'DD Mon YYYY' format.
 * Returns '—' if dateStr is empty or missing (no hardcoded fallback date).
 */
function formatDrawDate(dateStr?: string | null): string {
  if (!dateStr || !dateStr.trim()) return '—';
  const str = dateStr.trim();
  const parts = str.split(/[-/]/);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'];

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
 * Traditional stylized gold lotus ornament matching reference design
 */
const LotusOrnament = ({ className = "w-6 h-5" }: { className?: string }) => (
  <svg viewBox="0 0 48 34" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
    {/* Center petal */}
    <path d="M24 2 C22 10 20 18 24 26 C28 18 26 10 24 2Z" fill="#D49E24" />
    {/* Middle petals */}
    <path d="M24 26 C17 21 13 12 17 6 C20 12 22 20 24 26Z" fill="#E5A630" />
    <path d="M24 26 C31 21 35 12 31 6 C28 12 26 20 24 26Z" fill="#E5A630" />
    {/* Outer petals */}
    <path d="M24 26 C13 23 8 16 11 11 C15 17 19 22 24 26Z" fill="#D49E24" opacity="0.9" />
    <path d="M24 26 C35 23 40 16 37 11 C33 17 29 22 24 26Z" fill="#D49E24" opacity="0.9" />
    {/* Base curved line */}
    <path d="M16 28 C20 30 28 30 32 28" stroke="#D49E24" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

/**
 * Delicate mandala corner watermark SVG matching reference design
 */
const MandalaCorner = ({ className = "" }: { className?: string }) => (
  <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
    <circle cx="0" cy="0" r="90" stroke="#D49E24" strokeWidth="0.8" strokeDasharray="3 3" />
    <circle cx="0" cy="0" r="75" stroke="#D49E24" strokeWidth="1" />
    <circle cx="0" cy="0" r="60" stroke="#D49E24" strokeWidth="0.8" />
    <circle cx="0" cy="0" r="45" stroke="#D49E24" strokeWidth="1" strokeDasharray="2 2" />
    <circle cx="0" cy="0" r="30" stroke="#D49E24" strokeWidth="0.8" />
    <path d="M0 0 L90 0 M0 0 L0 90 M0 0 L63.6 63.6 M0 0 L34.4 83.1 M0 0 L83.1 34.4" stroke="#D49E24" strokeWidth="0.5" />
    <path d="M45 0 C45 20 20 45 0 45" stroke="#D49E24" strokeWidth="0.8" />
    <path d="M60 0 C60 28 28 60 0 60" stroke="#D49E24" strokeWidth="0.8" />
    <path d="M75 0 C75 36 36 75 0 75" stroke="#D49E24" strokeWidth="0.8" />
  </svg>
);

export default function OfficialCouponCard({
  shopName,
  ownerName,
  locationName,
  eventDate,
  loanNumber,
  couponNumber,
  mobile,
  customerName: _customerName,
  amount,
  issuedDate: _issuedDate,
  qrValue,
  id = 'printable-coupon',
  className = ''
}: OfficialCouponCardProps) {
  const [activeTab, setActiveTab] = useState<'all' | 'page1' | 'page2'>('all');

  // Resolve public verification URL for QR code
  const effectiveCouponCode = couponNumber?.trim() || '';
  const defaultVerifyUrl = typeof window !== 'undefined' && window.location.origin && !window.location.origin.includes('localhost')
    ? `${window.location.origin}/verify?id=${encodeURIComponent(effectiveCouponCode)}`
    : `https://bjdhanlakshmimahaevents.in/verify?id=${encodeURIComponent(effectiveCouponCode)}`;

  const finalQrValue = qrValue || defaultVerifyUrl;

  // Normalized dynamic display values
  const displayShopName = shopName?.trim() || 'B.J. Dhanlakshmi Events';
  const displayShopOwner = (ownerName?.trim() && ownerName !== '—' && ownerName !== '-') ? ownerName.trim() : '—';
  const displayTerritory = locationName?.trim() || 'Maharashtra';
  const displayEventDate = formatDrawDate(eventDate);
  const displayLoanNumber = loanNumber && loanNumber.trim() ? loanNumber.trim() : '—';
  const displayCouponNumber = couponNumber?.trim() || '—';
  const displayMobile = mobile?.trim() && mobile !== '—' ? mobile.trim() : '—';
  const displayAmount = amount !== undefined && amount !== null && String(amount).trim() !== ''
    ? (typeof amount === 'number' ? amount.toLocaleString('en-IN') : String(amount).replace(/^₹\s*/, ''))
    : '—';

  return (
    <div className={`w-full max-w-[620px] mx-auto space-y-4 ${className}`}>
      {/* Interactive Page View Tabs (Hidden in Print) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2 bg-white rounded-xl shadow-xs border border-gray-200 print:hidden text-xs">
        <div className="flex items-center gap-2">
          <span className="inline-block w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
          <span className="font-bold text-gray-800">Official 2-Page Coupon Format</span>
        </div>
        <div className="flex flex-wrap items-center gap-1 bg-gray-100 p-1 rounded-lg">
          <button
            type="button"
            onClick={() => setActiveTab('all')}
            className={`px-2.5 py-1 rounded-md font-semibold transition-all cursor-pointer ${activeTab === 'all'
                ? 'bg-white text-[#1557B0] shadow-xs'
                : 'text-gray-600 hover:text-gray-900'
              }`}
          >
            Both Pages
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('page1')}
            className={`px-2.5 py-1 rounded-md font-semibold transition-all cursor-pointer ${activeTab === 'page1'
                ? 'bg-white text-[#1557B0] shadow-xs'
                : 'text-gray-600 hover:text-gray-900'
              }`}
          >
            Page 1 (Artwork)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('page2')}
            className={`px-2.5 py-1 rounded-md font-semibold transition-all cursor-pointer ${activeTab === 'page2'
                ? 'bg-white text-[#1557B0] shadow-xs'
                : 'text-gray-600 hover:text-gray-900'
              }`}
          >
            Page 2 (Details)
          </button>
        </div>
      </div>

      {/* Printable Area Wrapper */}
      <div id={id} className="space-y-6 print:space-y-0">
        {/* ========================================================================= */}
        {/* PAGE 1: Uploaded Official Promotional Coupon Artwork Directly             */}
        {/* ========================================================================= */}
        <div
          className={`relative ${activeTab === 'page2' ? 'hidden print:block' : 'block'}`}
        >
          <div className="flex items-center justify-between mb-1.5 px-1 print:hidden">
            <span className="text-xs font-bold uppercase tracking-wider text-gray-500">
              Page 1: Official Coupon Artwork
            </span>
            <span className="text-[11px] font-medium text-gray-400">A4 Portrait</span>
          </div>

          <div
            id="coupon-page-1"
            className="coupon-page-1 relative mx-auto bg-white rounded-2xl overflow-hidden shadow-xl border border-gray-200 select-none print:shadow-none print:rounded-none print:border-none"
            style={{
              width: '100%',
              maxWidth: '595px',
              aspectRatio: '210 / 297',
            }}
          >
            <div className="w-full h-full flex items-center justify-center p-2 sm:p-4 bg-slate-50 print:p-0 print:bg-white">
              <img
                src="/images/latest_coupon_page1.jpg"
                alt="BJ Dhanlakshmi Events Official Coupon Page 1"
                className="w-full h-full object-contain rounded-xl print:rounded-none block pointer-events-none"
                crossOrigin="anonymous"
              />
            </div>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* PAGE 2: Redesigned Premium Official Verification Page (Reference Design)  */}
        {/* ========================================================================= */}
        <div
          className={`relative ${activeTab === 'page1' ? 'hidden print:block' : 'block'}`}
        >
          <div className="flex items-center justify-between mb-1.5 px-1 print:hidden">
            <span className="text-xs font-bold uppercase tracking-wider text-gray-500">
              Page 2: Official Coupon Verification Certificate
            </span>
            <span className="text-[11px] font-medium text-gray-400">A4 Portrait</span>
          </div>

          <div
            id="coupon-page-2"
            className="coupon-page-2 relative mx-auto bg-white rounded-2xl overflow-hidden shadow-xl border-2 border-[#D49E24] select-none print:shadow-none print:rounded-none print:border-none font-sans"
            style={{
              width: '100%',
              maxWidth: '595px',
              aspectRatio: '210 / 297',
            }}
          >
            {/* Corner Mandala Watermark Accents */}
            <MandalaCorner className="absolute top-0 left-0 w-32 h-32 opacity-15 pointer-events-none" />
            <MandalaCorner className="absolute bottom-0 right-0 w-36 h-36 opacity-15 rotate-180 pointer-events-none" />

            {/* Corner L-bracket Accents */}
            <div className="absolute top-2.5 left-2.5 w-4 h-4 border-t-2 border-l-2 border-[#D49E24] pointer-events-none"></div>
            <div className="absolute top-2.5 right-2.5 w-4 h-4 border-t-2 border-r-2 border-[#D49E24] pointer-events-none"></div>
            <div className="absolute bottom-2.5 left-2.5 w-4 h-4 border-b-2 border-l-2 border-[#D49E24] pointer-events-none"></div>
            <div className="absolute bottom-2.5 right-2.5 w-4 h-4 border-b-2 border-r-2 border-[#D49E24] pointer-events-none"></div>

            {/* Main Content Layout: Structured to exactly match the reference design */}
            <div className="relative z-10 w-full h-full p-4 sm:p-6 pb-0 sm:pb-0 flex flex-col justify-between">
              {/* ======================================================= */}
              {/* TOP SECTION: Golden Lotus Ornament & QR Card            */}
              {/* ======================================================= */}
              <div className="w-full pt-1 sm:pt-2 space-y-3">
                {/* Top Lotus Motif with Double Horizontal Accent Lines */}
                <div className="flex items-center justify-center gap-2">
                  <div className="flex flex-col gap-0.5 items-end">
                    <div className="w-10 sm:w-14 h-[1.5px] bg-[#D49E24]"></div>
                    <div className="w-6 sm:w-9 h-[1px] bg-[#D49E24]/70"></div>
                  </div>
                  <LotusOrnament className="w-6 h-4 sm:w-7 sm:h-5 text-[#D49E24]" />
                  <div className="flex flex-col gap-0.5 items-start">
                    <div className="w-10 sm:w-14 h-[1.5px] bg-[#D49E24]"></div>
                    <div className="w-6 sm:w-9 h-[1px] bg-[#D49E24]/70"></div>
                  </div>
                </div>

                {/* Subtle Premium Gold Circular Frame with Official Dhanlakshmi Logo */}
                <div className="relative flex items-center justify-center my-0.5">
                  {/* Outer delicate gold decorative ring */}
                  <div className="w-[140px] h-[140px] sm:w-[150px] sm:h-[150px] rounded-full border-2 border-[#D49E24] p-1.5 bg-white shadow-md flex items-center justify-center">
                    {/* Inner gold accent ring */}
                    <div className="w-full h-full rounded-full border border-[#D49E24]/60 p-2 bg-gradient-to-b from-[#FFFDF7] to-[#FFF9ED] flex items-center justify-center overflow-hidden">
                      <img
                        src="/logo2.png"
                        alt="B.J. Dhanlakshmi Mahaevents"
                        className="w-full h-full object-contain rounded-full pointer-events-none select-none drop-shadow-xs"
                        crossOrigin="anonymous"
                      />
                    </div>
                  </div>
                </div>

                {/* Elegant Ribbon Caption: CELEBRATING YOUR GOOD FORTUNE */}
                <div className="flex items-center justify-center gap-2 sm:gap-3">
                  <div className="flex flex-col gap-0.5 items-end">
                    <div className="w-8 sm:w-12 h-[1.5px] bg-[#D49E24]"></div>
                    <div className="w-5 sm:w-8 h-[1px] bg-[#D49E24]/70"></div>
                  </div>
                  <span className="text-[#0B1F3A] text-[10px] sm:text-[11.5px] font-extrabold uppercase tracking-[0.16em] whitespace-nowrap">
                    CELEBRATING YOUR GOOD FORTUNE
                  </span>
                  <div className="flex flex-col gap-0.5 items-start">
                    <div className="w-8 sm:w-12 h-[1.5px] bg-[#D49E24]"></div>
                    <div className="w-5 sm:w-8 h-[1px] bg-[#D49E24]/70"></div>
                  </div>
                </div>
              </div>

              {/* ======================================================= */}
              {/* MIDDLE SECTION: Coupon Information Card                 */}
              {/* ======================================================= */}
              <div className="w-full my-auto py-2">
                <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
                  {/* Navy Header Tab with Angled Gold Ribbon Notch */}
                  <div className="relative inline-flex items-stretch h-9 sm:h-10 min-h-[36px] max-w-full whitespace-nowrap">
                    <div className="bg-[#0B1F3A] text-white pl-4 pr-4 flex items-center gap-2 text-xs sm:text-[13px] font-extrabold tracking-wide whitespace-nowrap rounded-tl-xl shrink-0">
                      <svg className="w-4 h-4 text-[#D49E24] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                        <polyline points="14 2 14 8 20 8" />
                        <line x1="16" y1="13" x2="8" y2="13" />
                        <line x1="16" y1="17" x2="8" y2="17" />
                      </svg>
                      <span className="uppercase whitespace-nowrap select-none leading-none">COUPON INFORMATION</span>
                    </div>
                    {/* Stylized angled gold ribbon right edge */}
                    <svg viewBox="0 0 24 36" className="h-full w-5 block -ml-[1px] shrink-0" preserveAspectRatio="none">
                      <polygon points="0,0 12,0 0,36" fill="#0B1F3A" />
                      <polygon points="12,0 24,0 10,36 0,36" fill="#D49E24" />
                    </svg>
                  </div>

                  {/* 2-Column Grid with 4 Structured Rows */}
                  <div className="p-3.5 sm:p-4 pt-2.5 space-y-2">
                    {/* Row 1: SALE AMOUNT | SHOP NAME */}
                    <div className="grid grid-cols-2 gap-4 pb-2 border-b border-slate-100">
                      <div>
                        <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
                          SALE AMOUNT
                        </span>
                        <span className="text-sm sm:text-base font-black text-[#0B1F3A] block">
                          {displayAmount !== '—' ? `₹${displayAmount}` : '—'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
                          SHOP NAME
                        </span>
                        <span
                          className="text-sm sm:text-base font-bold text-[#0B1F3A] block truncate"
                          title={displayShopName}
                        >
                          {displayShopName}
                        </span>
                      </div>
                    </div>

                    {/* Row 2: SHOP OWNER | CUSTOMER MOBILE */}
                    <div className="grid grid-cols-2 gap-4 pb-2 border-b border-slate-100">
                      <div>
                        <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
                          SHOP OWNER
                        </span>
                        <span
                          className="text-sm sm:text-base font-bold text-[#0B1F3A] block truncate"
                          title={displayShopOwner}
                        >
                          {displayShopOwner}
                        </span>
                      </div>
                      <div>
                        <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
                          CUSTOMER MOBILE
                        </span>
                        <span className="text-sm sm:text-base font-bold font-mono tracking-wide text-[#0B1F3A] block">
                          {displayMobile}
                        </span>
                      </div>
                    </div>

                    {/* Row 3: LOAN NUMBER | DRAW DATE */}
                    <div className="grid grid-cols-2 gap-4 pb-2 border-b border-slate-100">
                      <div>
                        <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
                          LOAN NUMBER
                        </span>
                        <span className="text-sm sm:text-base font-bold font-mono text-[#0B1F3A] block">
                          {displayLoanNumber}
                        </span>
                      </div>
                      <div>
                        <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
                          DRAW DATE
                        </span>
                        <span className="text-sm sm:text-base font-bold text-[#0B1F3A] block whitespace-nowrap">
                          {displayEventDate}
                        </span>
                      </div>
                    </div>

                    {/* Row 4: TERRITORY */}
                    <div className="grid grid-cols-2 gap-4 pt-0.5">
                      <div>
                        <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
                          TERRITORY
                        </span>
                        <span
                          className="text-sm sm:text-base font-bold text-[#0B1F3A] block truncate"
                          title={displayTerritory}
                        >
                          {displayTerritory}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* ======================================================= */}
              {/* BOTTOM SECTION: Dedicated Coupon ID & Decorative Base   */}
              {/* ======================================================= */}
              <div className="w-full space-y-3">
                {/* Dedicated Coupon ID Card with Gold Left Accent */}
                <div className="w-full bg-[#F0F4F8] border border-[#D5E2F0] border-l-4 border-l-[#D49E24] rounded-xl px-4 py-2.5 sm:px-5 sm:py-3 flex items-center justify-between shadow-2xs">
                  <div>
                    <span className="text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
                      COUPON ID
                    </span>
                    <span className="text-base sm:text-lg font-black font-mono tracking-wider text-[#0B1F3A] block">
                      {displayCouponNumber}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs font-extrabold text-[#1557B0] bg-[#D4E4F7] px-3.5 py-1 rounded-md tracking-wider">
                      AUTHORIZED
                    </span>
                  </div>
                </div>

                {/* Bottom Lotus Motif with Double Horizontal Lines */}
                <div className="flex items-center justify-center gap-2 pt-1">
                  <div className="flex flex-col gap-0.5 items-end">
                    <div className="w-10 sm:w-14 h-[1.5px] bg-[#D49E24]"></div>
                    <div className="w-6 sm:w-9 h-[1px] bg-[#D49E24]/70"></div>
                  </div>
                  <LotusOrnament className="w-6 h-4 sm:w-7 sm:h-5 text-[#D49E24]" />
                  <div className="flex flex-col gap-0.5 items-start">
                    <div className="w-10 sm:w-14 h-[1.5px] bg-[#D49E24]"></div>
                    <div className="w-6 sm:w-9 h-[1px] bg-[#D49E24]/70"></div>
                  </div>
                </div>

                {/* Elegant Deep Navy & Gold Curved Wave Banner at Bottom */}
                <div className="w-full overflow-hidden leading-none -mx-4 sm:-mx-6 -mb-4 sm:-mb-6">
                  <svg viewBox="0 0 595 44" className="w-full h-8 sm:h-10 block" preserveAspectRatio="none">
                    <path
                      d="M0,22 C120,4 200,28 297.5,28 C395,28 475,4 595,22 L595,44 L0,44 Z"
                      fill="#0B1F3A"
                    />
                    <path
                      d="M0,19 C120,1 200,25 297.5,25 C395,25 475,1 595,19"
                      stroke="#D49E24"
                      strokeWidth="2.5"
                      fill="none"
                    />
                  </svg>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
