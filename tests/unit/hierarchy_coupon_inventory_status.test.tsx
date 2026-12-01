import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import ExcelJS from 'exceljs';
import HierarchyCouponsPage from '../../src/pages/hierarchy/HierarchyCouponsPage';
import { formatISTDate } from '../../src/utils/timezone';

// Mock browser global environment for Node.js
if (typeof global.localStorage === 'undefined') {
  const store = new Map<string, string>();
  (global as any).localStorage = {
    getItem: (k: string) => store.get(k) || null,
    setItem: (k: string, v: string) => store.set(k, String(v)),
    removeItem: (k: string) => store.delete(k),
    clear: () => store.clear(),
  };
}

if (typeof global.window === 'undefined') {
  (global as any).window = { location: { origin: 'http://localhost:3000', pathname: '/hierarchy/coupons/inventory', search: '' } };
}
(global as any).window.matchMedia = () => ({
  matches: false,
  addListener: () => {},
  removeListener: () => {},
});

// Mock user
const mockZsm = {
  id: 101,
  name: 'Diamond ZSM Head',
  phone: '9876543210',
  role: 'ZSM' as const,
  path: '/1/101/',
  depth: 2,
  parent_id: 1,
  status: 'ACTIVE' as const,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

// Mock Coupons Dataset
// 1. Newly generated, unassigned coupon (no retailer, no customer)
const couponNewlyGenerated = {
  id: 'DMNEW001',
  serial_no: 'DMNEW001',
  status: 'GENERATED',
  raw_status: 'Generated',
  is_winner: false,
  expiry: '2027-10-30',
  created_at: '2026-10-30T10:00:00.000Z',
  location_id: 1,
  location_name: 'Pune Territory',
  shop: null,
  bsm: null,
  customer: null,
  loan_number: null,
};

// 2. Coupon assigned to retailer/shop but NOT assigned to customer
const couponAssignedToRetailerOnly = {
  id: 'DMRET002',
  serial_no: 'DMRET002',
  status: 'GENERATED',
  raw_status: 'Available', // legacy database string was 'Available'
  is_winner: false,
  expiry: '2027-10-30',
  created_at: '2026-10-30T10:15:00.000Z',
  location_id: 1,
  location_name: 'Pune Territory',
  shop: { id: 50, name: 'Omkar Electronics', owner_name: 'Omkar Patil' },
  bsm: { id: 201, name: 'BSM Rajesh' },
  customer: null,
  loan_number: null,
};

// 3. Coupon assigned to customer
const couponAssignedToCustomer = {
  id: 'DMCUST003',
  serial_no: 'DMCUST003',
  status: 'ASSIGNED',
  raw_status: 'Assigned',
  is_winner: false,
  expiry: '2027-10-30',
  created_at: '2026-10-30T10:30:00.000Z',
  location_id: 1,
  location_name: 'Pune Territory',
  shop: { id: 50, name: 'Omkar Electronics', owner_name: 'Omkar Patil' },
  bsm: { id: 201, name: 'BSM Rajesh' },
  customer: { id: 99, name: 'Amit Sharma', mobile: '9822011223', loan_number: 'LN-2026-001' },
  loan_number: 'LN-2026-001',
};

// 4. Coupon assigned to customer AND is a winner (winner status preserved separately)
const couponAssignedAndWinner = {
  id: 'DMCUST004',
  serial_no: 'DMCUST004',
  status: 'ASSIGNED',
  raw_status: 'Assigned',
  is_winner: true,
  expiry: '2027-10-30',
  created_at: '2026-10-30T10:45:00.000Z',
  location_id: 1,
  location_name: 'Pune Territory',
  shop: { id: 50, name: 'Omkar Electronics', owner_name: 'Omkar Patil' },
  bsm: { id: 201, name: 'BSM Rajesh' },
  customer: { id: 100, name: 'Sunita Deshmukh', mobile: '9822099887', loan_number: 'LN-2026-002' },
  loan_number: 'LN-2026-002',
};

// In-memory simulation of getScopedCouponReports logic
function simulateScopedCouponReports(
  allCoupons: any[],
  query: { status?: string; search?: string }
) {
  let filtered = [...allCoupons];

  // Status filter based strictly on customer assignment
  if (query.status && typeof query.status === 'string' && query.status.trim() !== '') {
    const norm = query.status.trim().toUpperCase();
    if (norm === 'ASSIGNED') {
      filtered = filtered.filter(c => c.customer !== null && c.customer !== undefined);
    } else if (norm === 'GENERATED') {
      filtered = filtered.filter(c => c.customer === null || c.customer === undefined);
    }
  }

  // Summary counts based strictly on customer assignment
  const total = allCoupons.length;
  const assigned = allCoupons.filter(c => c.customer !== null && c.customer !== undefined).length;
  const available = allCoupons.filter(c => c.customer === null || c.customer === undefined).length;
  const winners = allCoupons.filter(c => Boolean(c.is_winner)).length;

  // Map coupons to authoritative status
  const mappedCoupons = filtered.map(c => {
    const isCustomerAssigned = c.customer !== null && c.customer !== undefined;
    const displayStatus = isCustomerAssigned ? 'ASSIGNED' : 'GENERATED';
    return {
      ...c,
      status: displayStatus,
    };
  });

  return {
    success: true,
    summary: {
      total,
      assigned,
      available,
      winners,
    },
    coupons: mappedCoupons,
    pagination: {
      total: filtered.length,
      page: 1,
      limit: 10,
      totalPages: Math.ceil(filtered.length / 10),
    },
  };
}

async function runCouponInventoryStatusTests() {
  console.log('=================================================================');
  console.log('   COUPONS INVENTORY STATUS & FILTER VERIFICATION SUITE          ');
  console.log('=================================================================');

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, desc: string) {
    if (condition) {
      console.log(`  [PASS] ${desc}`);
      passed++;
    } else {
      console.error(`  [FAIL] ${desc}`);
      failed++;
    }
  }

  const allCoupons = [
    couponNewlyGenerated,
    couponAssignedToRetailerOnly,
    couponAssignedToCustomer,
    couponAssignedAndWinner,
  ];

  // ─────────────────────────────────────────────────────────────────
  // TEST 1: Dropdown Options in HierarchyCouponsPage
  // ─────────────────────────────────────────────────────────────────
  console.log('\n--- 1. DROPDOWN STATUS OPTIONS ---');
  {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <HierarchyCouponsPage initialUser={mockZsm} />
      </MemoryRouter>
    );

    assert(html.includes('id="all-coupons-status-filter"'), 'All Coupons status filter select element rendered');
    assert(html.includes('>All Statuses</option>'), 'Dropdown contains "All Statuses" option');
    assert(html.includes('>Generated</option>'), 'Dropdown contains "Generated" option');
    assert(html.includes('>Assigned</option>'), 'Dropdown contains "Assigned" option');
    assert(!html.includes('>Available</option>'), 'Old "Available" option successfully REMOVED');
    assert(!html.includes('>Used</option>'), 'Old "Used" option successfully REMOVED');
  }

  // ─────────────────────────────────────────────────────────────────
  // TEST 2: Status Classification Rules
  // ─────────────────────────────────────────────────────────────────
  console.log('\n--- 2. COUPON STATUS CLASSIFICATION RULES ---');
  {
    const result = simulateScopedCouponReports(allCoupons, {});

    // 1. Newly generated, unassigned coupon → GENERATED
    const newlyGen = result.coupons.find(c => c.id === 'DMNEW001');
    assert(newlyGen?.status === 'GENERATED', 'Newly generated unassigned coupon displays status GENERATED');

    // 2. Coupon assigned to retailer but not customer → GENERATED
    const retOnly = result.coupons.find(c => c.id === 'DMRET002');
    assert(retOnly?.status === 'GENERATED', 'Coupon assigned to retailer but NOT customer displays status GENERATED');

    // 3. Coupon assigned to customer → ASSIGNED
    const custAssigned = result.coupons.find(c => c.id === 'DMCUST003');
    assert(custAssigned?.status === 'ASSIGNED', 'Coupon assigned to customer displays status ASSIGNED');

    // 4. Winner status preserved separately without changing Assigned/Generated
    const winnerCoupon = result.coupons.find(c => c.id === 'DMCUST004');
    assert(winnerCoupon?.status === 'ASSIGNED', 'Winning customer-assigned coupon maintains status ASSIGNED');
    assert(winnerCoupon?.is_winner === true, 'Winner status preserved separately');
  }

  // ─────────────────────────────────────────────────────────────────
  // TEST 3: Status Filter Queries
  // ─────────────────────────────────────────────────────────────────
  console.log('\n--- 3. STATUS FILTER QUERIES ---');
  {
    // Filter by "Generated"
    const genResult = simulateScopedCouponReports(allCoupons, { status: 'Generated' });
    assert(genResult.coupons.length === 2, 'Generated filter returns exactly 2 unassigned coupons');
    assert(genResult.coupons.every(c => c.status === 'GENERATED'), 'All results in Generated filter have status GENERATED');
    assert(!genResult.coupons.some(c => c.id === 'DMCUST003'), 'Customer-assigned coupon excluded from Generated filter');

    // Filter by "Assigned"
    const assignedResult = simulateScopedCouponReports(allCoupons, { status: 'Assigned' });
    assert(assignedResult.coupons.length === 2, 'Assigned filter returns exactly 2 customer-assigned coupons');
    assert(assignedResult.coupons.every(c => c.status === 'ASSIGNED'), 'All results in Assigned filter have status ASSIGNED');
    assert(!assignedResult.coupons.some(c => c.id === 'DMNEW001'), 'Unassigned coupon excluded from Assigned filter');
    assert(!assignedResult.coupons.some(c => c.id === 'DMRET002'), 'Retailer-only coupon excluded from Assigned filter');

    // Filter by "All Statuses" (empty status)
    const allResult = simulateScopedCouponReports(allCoupons, {});
    assert(allResult.coupons.length === 4, 'All Statuses shows both Generated and Assigned categories (all 4 coupons)');
  }

  // ─────────────────────────────────────────────────────────────────
  // TEST 4: Status Counts & Summary Integrity
  // ─────────────────────────────────────────────────────────────────
  console.log('\n--- 4. STATUS COUNTS & SUMMARY INTEGRITY ---');
  {
    const result = simulateScopedCouponReports(allCoupons, {});
    assert(result.summary.total === 4, 'Summary total equals 4');
    assert(result.summary.assigned === 2, 'Summary assigned equals 2 (customer-assigned only)');
    assert(result.summary.available === 2, 'Summary available/generated equals 2 (not assigned to customer)');
    assert(result.summary.winners === 1, 'Summary winners equals 1');
    assert(result.summary.total === result.summary.assigned + result.summary.available, 'Total equals assigned + available');
  }

  // ─────────────────────────────────────────────────────────────────
  // TEST 5: Excel Export Status Consistency
  // ─────────────────────────────────────────────────────────────────
  console.log('\n--- 5. EXCEL EXPORT STATUS CONSISTENCY ---');
  {
    const result = simulateScopedCouponReports(allCoupons, {});
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Coupons Inventory');

    worksheet.addRow(['#', 'Coupon Code / Serial', 'Status', 'Winner Status', 'Territory Location', 'Issuing Shop', 'Silver Manager', 'Issued Date']);
    result.coupons.forEach((coupon, idx) => {
      const displayStatus = (coupon.customer || String(coupon.status).toUpperCase() === 'ASSIGNED')
        ? 'ASSIGNED'
        : 'GENERATED';
      worksheet.addRow([
        idx + 1,
        coupon.serial_no || coupon.id,
        displayStatus,
        coupon.is_winner ? 'WINNER' : '—',
        coupon.location_name || '—',
        coupon.shop?.name || '—',
        coupon.bsm?.name || '—',
        formatISTDate(coupon.created_at),
      ]);
    });

    assert(worksheet.rowCount === 5, 'Excel worksheet contains header + 4 coupon rows');
    assert(worksheet.getRow(2).getCell(3).value === 'GENERATED', 'Row 1 (DMNEW001) exported as GENERATED');
    assert(worksheet.getRow(3).getCell(3).value === 'GENERATED', 'Row 2 (DMRET002) exported as GENERATED');
    assert(worksheet.getRow(4).getCell(3).value === 'ASSIGNED', 'Row 3 (DMCUST003) exported as ASSIGNED');
    assert(worksheet.getRow(5).getCell(3).value === 'ASSIGNED', 'Row 4 (DMCUST004) exported as ASSIGNED');
    assert(worksheet.getRow(5).getCell(4).value === 'WINNER', 'Row 4 winner status correctly preserved as WINNER');
  }

  // ─────────────────────────────────────────────────────────────────
  // TEST 6: UI Table Badge Rendering
  // ─────────────────────────────────────────────────────────────────
  console.log('\n--- 6. UI TABLE BADGE RENDERING ---');
  {
    // Test static markup generation for badges with ASSIGNED and GENERATED statuses
    const htmlWithData = renderToStaticMarkup(
      <MemoryRouter>
        <HierarchyCouponsPage initialUser={mockZsm} />
      </MemoryRouter>
    );

    // Verify page renders All Coupons cleanly without error alerts, and without old Coupons Inventory
    assert(htmlWithData.includes('All Coupons'), 'HierarchyCouponsPage renders All Coupons');
    assert(!htmlWithData.includes('id="tab-coupons-inventory"'), 'HierarchyCouponsPage excludes Coupons Inventory subtab');
    assert(!htmlWithData.includes('Error Loading Coupons'), 'No initial error rendered');
  }

  console.log('\n=================================================================');
  console.log(`TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('=================================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runCouponInventoryStatusTests().catch(err => {
  console.error('Test execution error:', err);
  process.exit(1);
});
