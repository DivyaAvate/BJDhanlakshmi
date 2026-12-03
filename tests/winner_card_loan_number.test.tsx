/**
 * Winner cards show the drawn LOAN NUMBER in place of the location line (all levels).
 *
 * Run: npx tsx tests/winner_card_loan_number.test.tsx
 *
 *  - PostDrawWinnersAnnouncement cards (grand prize + per-winner) show "Loan No: <loan>" with a
 *    tooltip, truncate long loan numbers, and no longer render the per-card "Location:" row / badge.
 *  - The scope name stays in the page header.
 *  - Mobile numbers stay masked.
 *  - HierarchicalDrawWorkflow winners grid renders "Loan No:" with a FileText icon instead of the
 *    location pin (source check: the grid only renders after a live draw).
 */
import React from 'react';
import fs from 'fs';
import path from 'path';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import PostDrawWinnersAnnouncement, { WinnerItem } from '../src/components/draw/PostDrawWinnersAnnouncement';

let passed = 0;
let failed = 0;
function assert(condition: boolean, message: string) {
  if (condition) {
    console.log(`  ✅ [PASS] ${message}`);
    passed++;
  } else {
    console.error(`  ❌ [FAIL] ${message}`);
    failed++;
  }
}

const LONG_LOAN = 'BR1234567890123456789012345';
const mk = (i: number, level: string, loan: string | null, tier: number): WinnerItem => ({
  id: i,
  reveal_order: i,
  customer_id: 100 + i,
  customer_name: `Winner ${i}`,
  customer_mobile: '9812345621',
  coupon_id: `CPN-${i}`,
  prize_id: i,
  prize_name: tier === 1 ? 'Royal Enfield Bullet 350' : 'Mixer Grinder',
  prize_tier: tier,
  loan_number: loan,
  shop_name: 'Shree Ganesh Mobiles',
  retailer_city: 'Karad',
  location_name: 'UNIQUE-LOCATION-XYZ',
  draw_level: level,
} as any);

for (const level of ['BSM', 'ASM', 'RSM', 'ZSM']) {
  console.log(`--- ${level} announcement ---`);
  const winners = [mk(1, level, 'BR123456789', 1), mk(2, level, LONG_LOAN, 2), mk(3, level, null, 2)];
  const html = renderToStaticMarkup(
    <MemoryRouter initialEntries={['/admin/draws?batchId=B1']}>
      <PostDrawWinnersAnnouncement
        batchId="B1"
        drawLevel={level as any}
        scopeName="Karad 3"
        totalWinnersCount={winners.length}
        winners={winners}
        onBackToDraws={() => {}}
        showConfetti={false}
      />
    </MemoryRouter>
  );
  assert(html.includes('BR123456789') && html.includes(`title="${LONG_LOAN}"`), `${level}: loan numbers rendered, long loan has a tooltip`);
  assert(html.includes('Loan No:') && html.includes('Not Available'), `${level}: "Loan No:" label, missing loan shows "Not Available"`);
  assert(!html.includes('Location:'), `${level}: per-card "Location:" row removed`);
  // Tables / print sheet keep their Location column; the cards (everything outside <table>) must not show it.
  const cardsHtml = html.replace(/<table[\s\S]*?<\/table>/g, '');
  assert(!cardsHtml.includes('UNIQUE-LOCATION-XYZ'), `${level}: winner location not shown on the cards (tables keep it)`);
  assert(html.includes('Karad 3'), `${level}: scope name still shown in the header`);
  assert(!html.includes('9812345621'), `${level}: mobile numbers stay masked`);
}

console.log('--- HierarchicalDrawWorkflow winners grid (source) ---');
const src = fs.readFileSync(path.join(process.cwd(), 'src', 'pages', 'admin', 'HierarchicalDrawWorkflow.tsx'), 'utf8');
const cardStart = src.indexOf('className="winner-card');
const cardEnd = src.indexOf('Bottom Row: Prize Name', cardStart);
const card = src.slice(cardStart, cardEnd);
assert(cardStart > 0 && cardEnd > cardStart, 'winner card found');
assert(/<FileText[^>]*\/>/.test(card) && card.includes('Loan No: {getWinnerLoanNumber(w)'), 'card line shows "Loan No:" with FileText icon');
assert(!card.includes('<MapPin') && !card.includes('location_name'), 'card no longer shows the location pin / location name');
assert(card.includes('className="truncate" title={getWinnerLoanNumber(w)'), 'long loan numbers truncate with a tooltip');

console.log(`\nRESULTS: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
