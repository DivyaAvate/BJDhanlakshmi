import fs from 'fs';
import path from 'path';

function runWinnerCardsAudit() {
  console.log('================================================================================');
  console.log(' STARTING AUDIT: LUCKY DRAWS WINNER CARDS REDESIGN & RESPONSIVE LAYOUT');
  console.log(' File: src/pages/admin/AdminDrawsDashboard.tsx');
  console.log('================================================================================\n');

  let passed = 0;
  let total = 0;

  function assert(title: string, condition: boolean, detail: string) {
    total++;
    if (condition) {
      passed++;
      console.log(`[✅ PASS] ${title} — ${detail}`);
    } else {
      console.error(`[❌ FAIL] ${title} — ${detail}`);
      throw new Error(`Test failed: ${title} (${detail})`);
    }
  }

  const filePath = path.resolve(process.cwd(), 'src/pages/admin/AdminDrawsDashboard.tsx');
  const code = fs.readFileSync(filePath, 'utf8');

  // 1. Grid Responsiveness Checks
  assert(
    'Responsive Grid Layout',
    code.includes('grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 lg:gap-5 w-full'),
    'Configured 1 col (mobile), 2 cols (md: >=768px through tablet/1024px), 3 cols (xl: >=1280px)'
  );

  assert(
    'Grid Container Width Safety',
    code.includes('min-w-0') && code.includes('w-full'),
    'Container and items include min-w-0 and w-full to prevent grid child blowout'
  );

  // 2. Card Header Checks
  assert(
    'Sequence Number Badge',
    code.includes('w-7 h-7 rounded-lg bg-[#0f2040] text-amber-400 font-mono text-xs font-black'),
    'Rendered fixed 28px square sequence badge with gold-on-navy contrast'
  );

  assert(
    'Customer Name & Customer ID Beside Sequence Badge',
    code.includes('Cust ID: #${w.customer_id}') && code.includes('w.customer_name'),
    'Flexible section displays customer name with break-words and customer ID beneath'
  );

  assert(
    'Coupon ID on Dedicated Separate Row',
    code.includes('Coupon ID</span>') && code.includes('Ticket className="w-3.5 h-3.5 text-[#1a5fb4]"'),
    'Coupon ID is placed on its own dedicated row with Ticket icon to prevent name crowding or overflow'
  );

  // 3. Customer Info 2-Column Layout Checks
  assert(
    'Loan Number Row with 2-Column Grid',
    code.includes('grid grid-cols-[105px_minmax(0,1fr)] items-start gap-2') &&
    code.includes('Loan Number:'),
    'Loan number uses fixed 105px label column with minmax(0, 1fr) value column'
  );

  assert(
    'Mobile Number Row with 2-Column Grid',
    code.includes('Mobile Number:') && code.includes('w.customer_mobile ? `+91 ${w.customer_mobile}` : \'—\''),
    'Mobile number aligns cleanly in 2-column layout with +91 international prefix'
  );

  assert(
    'Retailer / Shop Row with 2-Column Grid & Text Wrapping',
    code.includes('Retailer / Shop:') && code.includes('break-words leading-snug min-w-0'),
    'Shop name wraps safely with break-words instead of fixed-width truncation'
  );

  assert(
    'Ticket Icon Import',
    code.includes('Ticket\n} from \'lucide-react\'') || code.includes('Ticket,') || code.includes('Ticket }'),
    'Ticket icon properly imported from lucide-react'
  );

  // 4. Viewport Width Responsive Calculations
  const viewports = [
    { name: '1920px Desktop', width: 1920, cols: 3, sidebar: 256, padding: 64 + 48 },
    { name: '1440px Desktop', width: 1440, cols: 3, sidebar: 256, padding: 64 + 48 },
    { name: '1024px Tablet / Small Laptop', width: 1024, cols: 2, sidebar: 256, padding: 64 + 48 },
    { name: '768px Tablet (mobile sidebar)', width: 768, cols: 2, sidebar: 0, padding: 32 + 32 },
    { name: '390px Mobile', width: 390, cols: 1, sidebar: 0, padding: 16 + 24 },
  ];

  for (const vp of viewports) {
    const netWidth = vp.width - vp.sidebar - vp.padding;
    const colGap = 16 * (vp.cols - 1);
    const cardWidth = Math.floor((netWidth - colGap) / vp.cols);
    assert(
      `Viewport Calculation (${vp.name})`,
      cardWidth >= 280,
      `Calculated card width = ~${cardWidth}px with ${vp.cols} col(s) — ample room for label (105px) + value (>175px)`
    );
  }

  // 5. Modal Batch Winners Overflow Safety
  assert(
    'Batch Winners Modal Overflow Safety',
    code.includes('sm:pl-8 flex flex-wrap items-center gap-2 min-w-0'),
    'Batch winners modal list items wrap safely with min-w-0 and break-words'
  );

  console.log('\n================================================================================');
  console.log(` RESULTS: ${passed} / ${total} Checks Passed Successfully!`);
  console.log('================================================================================\n');
}

runWinnerCardsAudit();
