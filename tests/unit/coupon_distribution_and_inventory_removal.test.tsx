import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import assert from 'assert';
import fs from 'fs';
import path from 'path';

import HierarchyCouponsPage from '../../src/pages/hierarchy/HierarchyCouponsPage';
import HierarchyAllCouponsView from '../../src/components/hierarchy/coupons/HierarchyAllCouponsView';
import { HierarchyCouponDistributionView } from '../../src/components/hierarchy/coupons/HierarchyCouponDistributionView';
import { SystemSettingsProvider } from '../../src/context/SystemSettingsContext';

// Mock localStorage and window for Node environment
if (typeof (global as any).localStorage === 'undefined') {
  const store = new Map<string, string>();
  (global as any).localStorage = {
    getItem: (k: string) => store.get(k) || null,
    setItem: (k: string, v: string) => store.set(k, String(v)),
    removeItem: (k: string) => store.delete(k),
    clear: () => store.clear(),
  };
}

if (typeof (global as any).window === 'undefined') {
  (global as any).window = {
    location: { origin: 'http://localhost:3000', pathname: '/hierarchy/coupons/all', search: '' },
    matchMedia: () => ({ matches: false, addListener: () => {}, removeListener: () => {} })
  };
}

// Mock ZSM user
const mockZsmUser = {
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
  locations: [
    { id: 10, location_name: 'Solapur City', base_name: 'Solapur', zsm_id: 101 },
    { id: 20, location_name: 'Pandharpur Rural', base_name: 'Pandharpur', zsm_id: 101 }
  ]
};

// Mock BSM user
const mockBsmUser = {
  id: 301,
  name: 'Silver BSM Officer',
  phone: '9876543212',
  role: 'BSM' as const,
  path: '/1/101/201/301/',
  depth: 4,
  parent_id: 201,
  status: 'ACTIVE' as const,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  locations: [
    { id: 10, location_name: 'Solapur City', base_name: 'Solapur', zsm_id: 101 }
  ]
};

async function runTestSuite() {
  console.log('=================================================================');
  console.log('  COUPON DISTRIBUTION & INVENTORY REMOVAL VERIFICATION SUITE     ');
  console.log('=================================================================');

  let passed = 0;
  let failed = 0;

  function runCheck(desc: string, fn: () => void) {
    try {
      fn();
      console.log(`  ✓ [PASS] ${desc}`);
      passed++;
    } catch (err: any) {
      console.error(`  ✗ [FAIL] ${desc}: ${err.message}`);
      failed++;
    }
  }

  const distributionSource = fs.readFileSync(
    path.resolve('src/components/hierarchy/coupons/HierarchyCouponDistributionView.tsx'),
    'utf8'
  );
  const couponsPageSource = fs.readFileSync(
    path.resolve('src/pages/hierarchy/HierarchyCouponsPage.tsx'),
    'utf8'
  );
  const allCouponsSource = fs.readFileSync(
    path.resolve('src/components/hierarchy/coupons/HierarchyAllCouponsView.tsx'),
    'utf8'
  );

  // -------------------------------------------------------------
  // SECTION 1: Active Status Removal from Coupon Distribution
  // -------------------------------------------------------------
  console.log('\n--- 1. ACTIVE STATUS REMOVAL FROM COUPON DISTRIBUTION ---');

  runCheck('coupon-dist-active-only-btn button is completely removed from source', () => {
    assert(
      !distributionSource.includes('coupon-dist-active-only-btn'),
      'coupon-dist-active-only-btn must not exist in HierarchyCouponDistributionView'
    );
  });

  runCheck('locationActiveOnly state is completely removed from source', () => {
    assert(
      !distributionSource.includes('locationActiveOnly'),
      'locationActiveOnly variable must not exist in HierarchyCouponDistributionView'
    );
  });

  runCheck('Active Only / All Statuses toggle button text is removed from source', () => {
    assert(
      !distributionSource.includes("'Active Only' : 'All Statuses'"),
      "Active Only toggle string must be removed"
    );
  });

  runCheck('Coupon Distribution static HTML renders without any Active status button', () => {
    const htmlDist = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/hierarchy/coupons/distribution']}>
        <HierarchyCouponDistributionView />
      </MemoryRouter>
    );
    assert(!htmlDist.includes('id="coupon-dist-active-only-btn"'), 'No active-only toggle button in HTML');
    assert(!htmlDist.includes('>Active Only<'), 'No "Active Only" text in HTML');
    assert(htmlDist.includes('id="coupon-dist-date-filter"'), 'Date filter remains intact');
    assert(htmlDist.includes('id="coupon-dist-search-input"'), 'Search box remains intact');
  });

  // -------------------------------------------------------------
  // SECTION 2: Coupons Inventory Submenu Removal
  // -------------------------------------------------------------
  console.log('\n--- 2. COUPONS INVENTORY SUBMENU & TAB REMOVAL ---');

  runCheck('Coupons Inventory tab button (tab-coupons-inventory) is removed from subtabs', () => {
    assert(
      !couponsPageSource.includes('id="tab-coupons-inventory"'),
      'tab-coupons-inventory must not exist in HierarchyCouponsPage'
    );
  });

  runCheck('Coupons Inventory text is removed from subtab navigation', () => {
    assert(
      !couponsPageSource.includes('<span>Coupons Inventory</span>'),
      'Coupons Inventory tab label must not exist in subtabs'
    );
  });

  runCheck('HierarchyCouponsPage retains exactly 2 subtabs: All Coupons & Coupon Distribution', () => {
    assert(couponsPageSource.includes('id="tab-all-coupons"'), 'tab-all-coupons must exist');
    assert(couponsPageSource.includes('id="tab-coupon-distribution"'), 'tab-coupon-distribution must exist');
  });

  runCheck('Separate embedded inventory table (coupon-inventory-status-filter) is removed', () => {
    assert(
      !couponsPageSource.includes('id="coupon-inventory-status-filter"'),
      'Old embedded inventory status filter must be removed'
    );
  });

  runCheck('Legacy /hierarchy/coupons/inventory route redirects seamlessly to /hierarchy/coupons/all', () => {
    assert(
      couponsPageSource.includes("navigate(`/hierarchy/coupons/all${location.search}`") ||
      couponsPageSource.includes("navigate('/hierarchy/coupons/all' + location.search"),
      'Inventory path must redirect to /hierarchy/coupons/all preserving search params'
    );
  });

  runCheck('Rendered HierarchyCouponsPage static HTML shows only All Coupons and Coupon Distribution tabs', () => {
    const htmlPage = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/hierarchy/coupons/all']}>
        <SystemSettingsProvider>
          <HierarchyCouponsPage initialUser={mockZsmUser} />
        </SystemSettingsProvider>
      </MemoryRouter>
    );

    assert(htmlPage.includes('id="tab-all-coupons"'), 'All Coupons tab rendered');
    assert(htmlPage.includes('id="tab-coupon-distribution"'), 'Coupon Distribution tab rendered');
    assert(!htmlPage.includes('id="tab-coupons-inventory"'), 'Coupons Inventory tab NOT rendered');
    assert(!htmlPage.includes('Coupons Inventory'), 'No Coupons Inventory text in markup');
  });

  // -------------------------------------------------------------
  // SECTION 3: All Coupons Completeness Verification
  // -------------------------------------------------------------
  console.log('\n--- 3. ALL COUPONS FULL FUNCTIONALITY VERIFICATION ---');

  runCheck('All Coupons supports Generated and Assigned status filter options', () => {
    assert(allCouponsSource.includes('id="all-coupons-status-filter"'), 'Status filter dropdown exists');
    assert(allCouponsSource.includes('<option value="Generated">Generated</option>'), 'Generated option exists');
    assert(allCouponsSource.includes('<option value="Assigned">Assigned</option>'), 'Assigned option exists');
    assert(allCouponsSource.includes('<option value="">All Statuses</option>'), 'All Statuses option exists');
  });

  runCheck('All Coupons supports Territory filtering with user locations', () => {
    assert(allCouponsSource.includes('id="all-coupons-territory-filter"'), 'Territory filter dropdown exists');
    assert(allCouponsSource.includes('<option value="all">All Territories</option>'), 'All Territories option exists');
  });

  runCheck('All Coupons supports Date filtering (all, today, yesterday, custom, custom_range)', () => {
    assert(allCouponsSource.includes('id="all-coupons-date-filter"'), 'Date filter dropdown exists');
    assert(allCouponsSource.includes('<option value="all">All Dates</option>'), 'All Dates option exists');
    assert(allCouponsSource.includes('<option value="today">Today</option>'), 'Today option exists');
    assert(allCouponsSource.includes('<option value="yesterday">Yesterday</option>'), 'Yesterday option exists');
    assert(allCouponsSource.includes('<option value="custom">Custom Date</option>'), 'Custom Date option exists');
    assert(allCouponsSource.includes('<option value="custom_range">Custom Date Range</option>'), 'Custom Date Range option exists');
  });

  runCheck('All Coupons supports Search input across code, retailer, customer, loan number', () => {
    assert(allCouponsSource.includes('id="all-coupons-search-input"'), 'Search input exists');
  });

  runCheck('All Coupons provides single header Export Excel button', () => {
    assert(allCouponsSource.includes('id="all-coupons-export-excel-btn"'), 'Export Excel button exists');
    const matches = allCouponsSource.match(/id="all-coupons-export-excel-btn"/g) || [];
    assert.strictEqual(matches.length, 1, 'Exactly one Export Excel button in All Coupons view');
  });

  runCheck('All Coupons displays 4 comprehensive summary stat cards', () => {
    assert(allCouponsSource.includes('Total Coupons'), 'Total Coupons card exists');
    assert(allCouponsSource.includes('Assigned to Customer'), 'Assigned to Customer card exists');
    assert(allCouponsSource.includes('Generated in Shops'), 'Generated in Shops card exists');
    assert(allCouponsSource.includes('Winning Coupons'), 'Winning Coupons card exists');
  });

  runCheck('All Coupons displays Winner badge for winning prize coupons', () => {
    assert(allCouponsSource.includes('coupon.is_winner'), 'is_winner check exists in table row');
    assert(allCouponsSource.includes('WINNER'), 'WINNER badge text exists in table row');
  });

  runCheck('All Coupons displays Silver Manager details under Shop Name when available', () => {
    assert(allCouponsSource.includes('coupon.bsm?.name'), 'coupon.bsm.name check exists in retailer cell');
    assert(allCouponsSource.includes('Silver:'), 'Silver manager prefix rendered');
  });

  // -------------------------------------------------------------
  // SECTION 4: Cross-Role Consistency (ZSM vs BSM)
  // -------------------------------------------------------------
  console.log('\n--- 4. CROSS-ROLE CONSISTENCY VERIFICATION ---');

  runCheck('BSM panel renders All Coupons and Coupon Distribution without Coupons Inventory', () => {
    const htmlBsm = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/hierarchy/coupons/all']}>
        <SystemSettingsProvider>
          <HierarchyCouponsPage initialUser={mockBsmUser} />
        </SystemSettingsProvider>
      </MemoryRouter>
    );

    assert(htmlBsm.includes('id="tab-all-coupons"'), 'All Coupons tab rendered for BSM');
    assert(htmlBsm.includes('id="tab-coupon-distribution"'), 'Coupon Distribution tab rendered for BSM');
    assert(!htmlBsm.includes('tab-coupons-inventory'), 'Coupons Inventory tab NOT rendered for BSM');
  });

  console.log('\n=================================================================');
  console.log(`TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('=================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTestSuite().catch((err) => {
  console.error('\n[SUITE FATAL ERROR]:', err);
  process.exit(1);
});
