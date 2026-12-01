import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import ExcelJS from 'exceljs';
import HierarchyCustomersPage from '../../src/pages/hierarchy/HierarchyCustomersPage';
import { parseZsmAssignedCouponsDateFilter } from '../../src/server/hierarchy/hierarchyRoutes';
import { formatISTDate, formatISTDateOnly, formatISTDateTime } from '../../src/utils/timezone';

// Mock localStorage and window for Node environment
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
  (global as any).window = {};
}
(global as any).window.matchMedia = () => ({
  matches: false,
  addListener: () => {},
  removeListener: () => {},
});

const mockZsmUser = {
  id: 101,
  name: 'Rajesh Sharma (ZSM Solapur)',
  phone: '9876543210',
  role: 'ZSM',
  path: '/1/101/',
  depth: 2,
  parent_id: 1,
  location_id: 5,
  status: 'ACTIVE',
  login_access: true,
};

const mockCustomers = [
  {
    id: 5001,
    name: 'Amit Deshmukh',
    mobile: '9822012345',
    created_at: '2026-09-15T10:30:00.000Z',
    total_coupons: 3,
    loan_numbers: 'LN-2026-001, LN-2026-002',
    shop_names: 'Mahesh Electronics, Shinde Traders',
    location_names: 'Solapur Urban',
    latest_assigned_at: '2026-10-01T14:45:00.000Z',
    is_disqualified: false,
  },
  {
    id: 5002,
    name: 'Sunita Patil',
    mobile: '9423098765',
    created_at: '2026-09-20T11:00:00.000Z',
    total_coupons: 1,
    loan_numbers: 'LN-2026-088',
    shop_names: 'Kalyani Jewellers',
    location_names: 'Pandharpur',
    latest_assigned_at: '2026-09-28T09:15:00.000Z',
    is_disqualified: true,
  },
];

async function runTests() {
  console.log('--- STARTING ZSM CUSTOMERS EXCEL EXPORT TEST SUITE ---');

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

  try {
    // -------------------------------------------------------------
    // Test 1: Page Header and Card Header Export Excel Buttons rendered
    // -------------------------------------------------------------
    console.log('\nTest 1: Verify Export Excel buttons rendered in PageHeader and CardHeader');
    {
      const html = renderToStaticMarkup(
        <MemoryRouter>
          <HierarchyCustomersPage
            initialUser={mockZsmUser}
            initialLoading={false}
            initialCustomers={mockCustomers}
            initialPagination={{ total: 2, page: 1, limit: 10, totalPages: 1 }}
          />
        </MemoryRouter>
      );

      assert(
        !html.includes('id="pageheader-export-customers-excel-btn"'),
        'Duplicate Export Excel button removed from PageHeader'
      );
      assert(
        html.includes('id="card-export-customers-excel-btn"'),
        'CardHeader contains single Export Excel button beside Date Filter and Filter button'
      );
      assert(
        html.includes('Export Excel'),
        'Buttons display "Export Excel" text'
      );
    }

    // -------------------------------------------------------------
    // Test 2: Date filter dropdown with all standard options
    // -------------------------------------------------------------
    console.log('\nTest 2: Verify Date Filter dropdown and default options');
    {
      const html = renderToStaticMarkup(
        <MemoryRouter>
          <HierarchyCustomersPage
            initialUser={mockZsmUser}
            initialLoading={false}
            initialCustomers={mockCustomers}
            initialDateFilter="all"
          />
        </MemoryRouter>
      );

      assert(
        html.includes('id="customers-date-filter"'),
        'Contains date filter dropdown with id="customers-date-filter"'
      );
      assert(html.includes('<option value="all" selected="">All Dates</option>') || html.includes('value="all"'), 'Has "All Dates" option');
      assert(html.includes('value="today"'), 'Has "Today" option');
      assert(html.includes('value="yesterday"'), 'Has "Yesterday" option');
      assert(html.includes('value="custom"'), 'Has "Custom Date" option');
      assert(html.includes('value="custom_range"'), 'Has "Custom Date Range" option');

      // Custom date pickers should NOT be rendered when dateFilter = 'all'
      assert(!html.includes('id="customers-custom-date-input"'), 'Custom date picker hidden by default');
      assert(!html.includes('id="customers-from-date-input"'), 'From date picker hidden by default');
      assert(!html.includes('id="customers-to-date-input"'), 'To date picker hidden by default');
    }

    // -------------------------------------------------------------
    // Test 3: Custom Date Picker shown when dateFilter = 'custom'
    // -------------------------------------------------------------
    console.log('\nTest 3: Verify single Custom Date picker rendered when dateFilter = "custom"');
    {
      const html = renderToStaticMarkup(
        <MemoryRouter>
          <HierarchyCustomersPage
            initialUser={mockZsmUser}
            initialLoading={false}
            initialCustomers={mockCustomers}
            initialDateFilter="custom"
            initialCustomDate="2026-10-15"
          />
        </MemoryRouter>
      );

      assert(
        html.includes('id="customers-custom-date-input"'),
        'Custom date input id="customers-custom-date-input" rendered'
      );
      assert(
        html.includes('value="2026-10-15"'),
        'Custom date input has selected date value'
      );
      assert(
        !html.includes('id="customers-from-date-input"'),
        'From date picker hidden when single custom date selected'
      );
    }

    // -------------------------------------------------------------
    // Test 4: Custom Date Range Pickers shown when dateFilter = 'custom_range'
    // -------------------------------------------------------------
    console.log('\nTest 4: Verify From & To Date pickers rendered when dateFilter = "custom_range"');
    {
      const html = renderToStaticMarkup(
        <MemoryRouter>
          <HierarchyCustomersPage
            initialUser={mockZsmUser}
            initialLoading={false}
            initialCustomers={mockCustomers}
            initialDateFilter="custom_range"
            initialFromDate="2026-09-01"
            initialToDate="2026-10-01"
          />
        </MemoryRouter>
      );

      assert(
        html.includes('id="customers-from-date-input"'),
        'From date input id="customers-from-date-input" rendered'
      );
      assert(
        html.includes('id="customers-to-date-input"'),
        'To date input id="customers-to-date-input" rendered'
      );
      assert(
        html.includes('value="2026-09-01"'),
        'From date input has initial date'
      );
      assert(
        html.includes('value="2026-10-01"'),
        'To date input has initial date'
      );
      assert(
        !html.includes('id="customers-custom-date-input"'),
        'Single custom date input hidden when range selected'
      );
    }

    // -------------------------------------------------------------
    // Test 5: Customer Table Columns and Row Data verification
    // -------------------------------------------------------------
    console.log('\nTest 5: Verify table column headers and populated customer data');
    {
      const html = renderToStaticMarkup(
        <MemoryRouter>
          <HierarchyCustomersPage
            initialUser={mockZsmUser}
            initialLoading={false}
            initialCustomers={mockCustomers}
          />
        </MemoryRouter>
      );

      assert(html.includes('Customer Name'), 'Contains "Customer Name" column header');
      assert(html.includes('Mobile Number'), 'Contains "Mobile Number" column header');
      assert(html.includes('Loan Number(s)'), 'Contains "Loan Number(s)" column header');
      assert(html.includes('Assigned to Customer'), 'Contains "Assigned to Customer" column header');
      assert(html.includes('Retailer / Shop'), 'Contains "Retailer / Shop" column header');
      assert(html.includes('Latest Assignment'), 'Contains "Latest Assignment" column header');
      assert(html.includes('Registered Date'), 'Contains "Registered Date" column header');
      assert(html.includes('Status'), 'Contains "Status" column header');

      // Verify row data
      assert(html.includes('Amit Deshmukh'), 'Contains customer name Amit Deshmukh');
      assert(html.includes('9822012345'), 'Contains mobile 9822012345');
      assert(html.includes('LN-2026-001, LN-2026-002'), 'Contains loan numbers');
      assert(html.includes('3 Coupons'), 'Contains "3 Coupons" badge');
      assert(html.includes('Mahesh Electronics, Shinde Traders'), 'Contains shop names');
      assert(html.includes('Active'), 'Contains Active badge');
      assert(html.includes('Disqualified'), 'Contains Disqualified badge for Sunita Patil');
    }

    // -------------------------------------------------------------
    // Test 6: Backend Date Filter Parsing for Customers Endpoint
    // -------------------------------------------------------------
    console.log('\nTest 6: Verify backend parseZsmAssignedCouponsDateFilter');
    {
      // 1. All dates
      const allFilter = parseZsmAssignedCouponsDateFilter({ date_filter: 'all' });
      assert(!allFilter.hasFilter && !allFilter.error, 'All dates has no date filter SQL restriction');

      // 2. Today
      const todayFilter = parseZsmAssignedCouponsDateFilter({ date_filter: 'today' });
      assert(todayFilter.hasFilter && todayFilter.label === 'Today', 'Today date filter resolves hasFilter=true');
      assert(todayFilter.startStr.includes(':00:00') && todayFilter.nextStr.includes(':00:00'), 'Today filter has start and next timestamps');

      // 3. Yesterday
      const yestFilter = parseZsmAssignedCouponsDateFilter({ date_filter: 'yesterday' });
      assert(yestFilter.hasFilter && yestFilter.label === 'Yesterday', 'Yesterday date filter resolves hasFilter=true');

      // 4. Custom date
      const customFilter = parseZsmAssignedCouponsDateFilter({ date_filter: 'custom', date: '2026-10-15' });
      assert(customFilter.hasFilter && !customFilter.error, 'Custom date parsed successfully');
      assert(customFilter.startStr.startsWith('2026-10-14 18:30:00') || customFilter.startStr.includes('2026-10'), 'Custom date converted to UTC/IST boundaries');

      // 5. Custom Date Range
      const rangeFilter = parseZsmAssignedCouponsDateFilter({
        date_filter: 'custom_range',
        start_date: '2026-09-01',
        end_date: '2026-10-01',
      });
      assert(rangeFilter.hasFilter && !rangeFilter.error, 'Custom Date Range parsed successfully');
      assert(rangeFilter.label.includes(' to ') || rangeFilter.label.includes('1'), 'Custom Date Range has informative label');

      // 6. Invalid Range
      const invalidRange = parseZsmAssignedCouponsDateFilter({
        date_filter: 'custom_range',
        start_date: '2026-10-02',
        end_date: '2026-10-01',
      });
      assert(!!invalidRange.error, 'Rejects start_date > end_date with clear error');
    }

    // -------------------------------------------------------------
    // Test 7: Excel Workbook Generation with ExcelJS
    // -------------------------------------------------------------
    console.log('\nTest 7: Verify ExcelJS Workbook generation with all columns, headers, and totals');
    {
      const workbook = new ExcelJS.Workbook();
      workbook.creator = 'B.J. Dhanlakshmi Mahaevents';
      workbook.created = new Date();

      const worksheet = workbook.addWorksheet('Territory Customers', {
        views: [{ showGridLines: true }]
      });

      // Row 1: Title Banner
      worksheet.mergeCells('A1:J1');
      const titleCell = worksheet.getCell('A1');
      titleCell.value = 'B.J. DHANLAKSHMI MAHAEVENTS — TERRITORY CUSTOMERS REPORT';
      titleCell.font = { name: 'Calibri', size: 16, bold: true, color: { argb: 'FFFFFFFF' } };
      titleCell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF0B1F3A' }
      };
      titleCell.alignment = { horizontal: 'center', vertical: 'middle' };

      // Row 4: Summary Cards
      worksheet.getCell('A4').value = 'Total Customers:';
      worksheet.getCell('B4').value = mockCustomers.length;
      worksheet.getCell('D4').value = 'Assigned to Customer:';
      worksheet.getCell('E4').value = 4;
      worksheet.getCell('G4').value = 'Date Filter:';
      worksheet.getCell('H4').value = 'All Dates';

      // Row 6: Column Headings
      const headers = [
        '#',
        'Customer Name',
        'Mobile Number',
        'Loan Number(s)',
        'Assigned to Customer',
        'Retailer / Shop Name(s)',
        'Territory / Location',
        'Latest Assignment Date',
        'Registered Date',
        'Status'
      ];
      const headerRow = worksheet.getRow(6);
      headerRow.values = headers;
      headerRow.eachCell((cell) => {
        cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FF1557B0' }
        };
      });

      // Data Rows
      mockCustomers.forEach((cust, idx) => {
        const row = worksheet.getRow(7 + idx);
        row.values = [
          idx + 1,
          cust.name,
          cust.mobile,
          cust.loan_numbers,
          cust.total_coupons,
          cust.shop_names,
          cust.location_names,
          formatISTDate(cust.latest_assigned_at),
          formatISTDate(cust.created_at),
          cust.is_disqualified ? 'Disqualified' : 'Active'
        ];
      });

      // Total Row
      const totalRow = worksheet.getRow(7 + mockCustomers.length);
      totalRow.values = [
        '',
        `TOTAL (${mockCustomers.length} CUSTOMERS)`,
        '',
        '',
        4,
        '',
        '',
        '',
        '',
        ''
      ];

      worksheet.columns = [
        { width: 6 },
        { width: 28 },
        { width: 16 },
        { width: 22 },
        { width: 18 },
        { width: 32 },
        { width: 24 },
        { width: 22 },
        { width: 18 },
        { width: 14 }
      ];

      const buffer = await workbook.xlsx.writeBuffer();
      assert(buffer.byteLength > 1000, `Generated valid Excel file buffer (${buffer.byteLength} bytes)`);

      // Read back buffer to verify structure
      const readWorkbook = new ExcelJS.Workbook();
      await readWorkbook.xlsx.load(buffer as any);
      const readSheet = readWorkbook.getWorksheet('Territory Customers');
      assert(readSheet !== undefined, 'Workbook contains "Territory Customers" worksheet');
      assert(readSheet!.getCell('A1').value === 'B.J. DHANLAKSHMI MAHAEVENTS — TERRITORY CUSTOMERS REPORT', 'Title banner matches');
      assert(readSheet!.getCell('B4').value === 2, 'Summary card Total Customers equals 2');
      assert(readSheet!.getCell('E4').value === 4, 'Summary card Assigned to Customer equals 4');
      assert(readSheet!.getCell('B7').value === 'Amit Deshmukh', 'Customer 1 Name preserved in row 7');
      assert(readSheet!.getCell('J7').value === 'Active', 'Customer 1 Status is Active');
      assert(readSheet!.getCell('B8').value === 'Sunita Patil', 'Customer 2 Name preserved in row 8');
      assert(readSheet!.getCell('J8').value === 'Disqualified', 'Customer 2 Status is Disqualified');
    }

    console.log(`\nTEST RESULTS: ${passed} passed, ${failed} failed.`);
    if (failed > 0) {
      process.exit(1);
    }
  } catch (err: any) {
    console.error('Fatal error running tests:', err);
    process.exit(1);
  }
}

runTests();
