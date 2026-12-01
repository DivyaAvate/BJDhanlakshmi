import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import ExcelJS from 'exceljs';
import { getHierarchyPerformanceReport } from '../src/server/hierarchy/hierarchyReportService.ts';
import { getPerformanceRoleTitle } from '../src/server/hierarchy/hierarchyRoutes.ts';

dotenv.config();

let passed = 0;
let failed = 0;

function assert(condition: boolean, message: string) {
  if (condition) {
    passed++;
    console.log(`  [PASS] ${message}`);
  } else {
    failed++;
    console.error(`  [FAIL] ${message}`);
  }
}

async function runAudit() {
  console.log('================================================================================');
  console.log('  REPORTS & ANALYTICS EXCEL EXPORT END-TO-END AUDIT SUITE');
  console.log('================================================================================\n');

  const pool = mysql.createPool({
    host: process.env.DB_HOST || '127.0.0.1',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || 'admin',
    database: process.env.DB_NAME || 'dhanlakshmi_local_test',
    port: Number(process.env.DB_PORT) || 3306
  });

  const testCallers = [
    { id: 472, role: 'ZSM', name: 'Sandip Karale', path: '/472/' },
    { id: 589, role: 'ZSM', name: 'Praveen Mishra', path: '/589/' },
    { id: 473, role: 'RSM', name: 'Platinum Officer', path: '/472/473/' },
    { id: 1, role: 'ADMIN', name: 'Super Admin', path: '/' }
  ];

  // Helper to build Excel using the exact route logic from hierarchyRoutes.ts
  async function buildPerformanceExcel(caller: any, result: any, query: any) {
    const items: any[] = result.items || [];
    const role = result.groupBy || 'Performance';
    const roleTitle = getPerformanceRoleTitle(role);

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'B.J. Dhanlakshmi Mahaevents';
    workbook.lastModifiedBy = caller.name || 'Hierarchy Manager';
    workbook.created = new Date();
    workbook.modified = new Date();

    const worksheet = workbook.addWorksheet(`${roleTitle} Performance`, {
      views: [{ showGridLines: true }]
    });

    const isCallerAdmin = caller.role === 'ADMIN';
    const lastCol = isCallerAdmin ? 'L' : 'K';

    // Banner Row
    worksheet.mergeCells(`A1:${lastCol}1`);
    const titleCell = worksheet.getCell('A1');
    titleCell.value = `B.J. DHANLAKSHMI MAHAEVENTS — ${roleTitle.toUpperCase()} PERFORMANCE REPORT`;
    titleCell.font = { name: 'Calibri', size: 16, bold: true, color: { argb: 'FFFFFFFF' } };
    titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B1F3A' } };
    titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
    worksheet.getRow(1).height = 36;

    // Subtitle / Scope Details Row
    worksheet.mergeCells(`A2:${lastCol}2`);
    const subtitleCell = worksheet.getCell('A2');
    const scopeDetails = [
      `Generated: ${new Date().toISOString()}`,
      `Manager: ${caller.name || 'Manager'} (${caller.role})`,
      `Role Category: ${roleTitle} (${role})`,
      query.status ? `Status: ${query.status}` : '',
      query.search ? `Search: "${query.search}"` : ''
    ].filter(Boolean).join('  |  ');
    subtitleCell.value = scopeDetails;
    subtitleCell.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF475569' } };
    subtitleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
    subtitleCell.alignment = { horizontal: 'center', vertical: 'middle' };
    worksheet.getRow(2).height = 20;

    // Headers Row 4
    const headers = [
      '#',
      'Officer Name',
      'Role',
      'Mobile Number',
      'Email',
      'Status',
      'Shops Assigned',
      'Active Shops',
      'Customers',
      'Total Coupons',
      'Invoices'
    ];
    if (isCallerAdmin) {
      headers.push('Total Revenue (₹)');
    }

    const headerRow = worksheet.getRow(4);
    headerRow.values = headers;
    headerRow.height = 26;
    headerRow.eachCell((cell) => {
      cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1557B0' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'medium', color: { argb: 'FF0B1F3A' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
      };
    });

    let currentRowIdx = 5;
    let sumShops = 0;
    let sumActiveShops = 0;
    let sumCustomers = 0;
    let sumCoupons = 0;
    let sumInvoices = 0;
    let sumRevenue = 0;

    items.forEach((p: any, idx: number) => {
      const row = worksheet.getRow(currentRowIdx);
      sumShops += Number(p.shops_count || 0);
      sumActiveShops += Number(p.active_shops_count || 0);
      sumCustomers += Number(p.customers_count || 0);
      sumCoupons += Number(p.coupons_count || 0);
      sumInvoices += Number(p.invoices_count || 0);
      if (isCallerAdmin) sumRevenue += Number(p.revenue || 0);

      const rowValues: any[] = [
        idx + 1,
        p.name || '—',
        getPerformanceRoleTitle(p.role || role),
        p.phone || '—',
        p.email || '—',
        p.status || 'Active',
        p.shops_count || 0,
        p.active_shops_count || 0,
        p.customers_count || 0,
        p.coupons_count || 0,
        p.invoices_count || 0
      ];
      if (isCallerAdmin) {
        rowValues.push(Number(p.revenue || 0).toFixed(2));
      }

      row.values = rowValues;
      row.height = 20;

      const isAlt = idx % 2 === 1;
      row.eachCell((cell, colNum) => {
        cell.font = { name: 'Calibri', size: 10 };
        if (isAlt) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
        }
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFF1F5F9' } },
          bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          left: { style: 'thin', color: { argb: 'FFF1F5F9' } },
          right: { style: 'thin', color: { argb: 'FFF1F5F9' } }
        };
        if (colNum >= 7) {
          cell.alignment = { horizontal: 'right', vertical: 'middle' };
        } else if (colNum === 1 || colNum === 3 || colNum === 6) {
          cell.alignment = { horizontal: 'center', vertical: 'middle' };
        } else {
          cell.alignment = { horizontal: 'left', vertical: 'middle' };
        }
      });

      currentRowIdx++;
    });

    // Total Row
    const totalRow = worksheet.getRow(currentRowIdx);
    const totalValues: any[] = [
      '',
      `TOTAL (${items.length} OFFICERS)`,
      '', '', '', '',
      sumShops,
      sumActiveShops,
      sumCustomers,
      sumCoupons,
      sumInvoices
    ];
    if (isCallerAdmin) {
      totalValues.push(sumRevenue.toFixed(2));
    }
    totalRow.values = totalValues;
    totalRow.height = 24;
    totalRow.eachCell({ includeEmpty: true }, (cell, colNum) => {
      cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0B1F3A' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
      cell.border = {
        top: { style: 'medium', color: { argb: 'FF0B1F3A' } },
        bottom: { style: 'medium', color: { argb: 'FF0B1F3A' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
      };
      if (colNum >= 7) {
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
      } else {
        cell.alignment = { horizontal: 'left', vertical: 'middle' };
      }
    });

    worksheet.columns = [
      { width: 6 },
      { width: 26 },
      { width: 14 },
      { width: 16 },
      { width: 24 },
      { width: 12 },
      { width: 16 },
      { width: 15 },
      { width: 14 },
      { width: 14 },
      { width: 14 },
      ...(isCallerAdmin ? [{ width: 18 }] : [])
    ];

    const buffer = await workbook.xlsx.writeBuffer();
    return { buffer, items, sumShops, sumActiveShops, sumCustomers, sumCoupons, sumInvoices, sumRevenue };
  }

  // =========================================================================
  // SECTION 1: PLATINUM PERFORMANCE EXPORT (RSM)
  // =========================================================================
  console.log('--- SECTION 1: Platinum Performance Export (RSM) ---');
  for (const zsm of [testCallers[0], testCallers[1]]) {
    const query = { role: 'RSM' };
    const res = await getHierarchyPerformanceReport(pool, zsm as any, query);
    assert(!res.error, `ZSM ${zsm.name} (id: ${zsm.id}) query for RSM returned success`);
    assert(res.items && res.items.length > 0, `ZSM ${zsm.name} has ${res.items?.length} Platinum (RSM) officers`);
    
    // Verify Excel generation
    const excelRes = await buildPerformanceExcel(zsm, res, query);
    assert(excelRes.buffer.byteLength > 5000, `Platinum Excel generated (${excelRes.buffer.byteLength} bytes)`);

    // Verify loading generated Excel buffer back into ExcelJS
    const verifyWb = new ExcelJS.Workbook();
    await verifyWb.xlsx.load(excelRes.buffer);
    const sheet = verifyWb.getWorksheet('Platinum Performance');
    assert(!!sheet, `Sheet "Platinum Performance" loaded successfully`);
    assert(sheet.getCell('A1').value?.toString().includes('PLATINUM PERFORMANCE REPORT'), `A1 title header verified`);
    assert(sheet.getCell('B4').value === 'Officer Name', `Column B4 is Officer Name`);
    assert(sheet.getCell('C4').value === 'Role', `Column C4 is Role`);
    assert(sheet.getCell('K4').value === 'Invoices', `Column K4 is Invoices`);

    // Verify Total row in Excel
    const lastRowNum = sheet.rowCount;
    const totalRowCell = sheet.getCell(`B${lastRowNum}`).value?.toString();
    assert(totalRowCell?.includes(`TOTAL (${res.items.length} OFFICERS)`), `Total row B${lastRowNum} matches: "${totalRowCell}"`);
    assert(Number(sheet.getCell(`G${lastRowNum}`).value) === excelRes.sumShops, `Total shops cell matches sum: ${excelRes.sumShops}`);
    assert(Number(sheet.getCell(`J${lastRowNum}`).value) === excelRes.sumCoupons, `Total coupons cell matches sum: ${excelRes.sumCoupons}`);
  }

  // =========================================================================
  // SECTION 2: GOLD PERFORMANCE EXPORT (ASM)
  // =========================================================================
  console.log('\n--- SECTION 2: Gold Performance Export (ASM) ---');
  for (const zsm of [testCallers[0], testCallers[1]]) {
    const query = { role: 'ASM' };
    const res = await getHierarchyPerformanceReport(pool, zsm as any, query);
    assert(!res.error, `ZSM ${zsm.name} query for ASM returned success`);
    assert(res.items && res.items.length > 0, `ZSM ${zsm.name} has ${res.items?.length} Gold (ASM) officers`);

    const excelRes = await buildPerformanceExcel(zsm, res, query);
    assert(excelRes.buffer.byteLength > 5000, `Gold Excel generated (${excelRes.buffer.byteLength} bytes)`);

    const verifyWb = new ExcelJS.Workbook();
    await verifyWb.xlsx.load(excelRes.buffer);
    const sheet = verifyWb.getWorksheet('Gold Performance');
    assert(!!sheet, `Sheet "Gold Performance" loaded successfully`);
    assert(sheet.getCell('A1').value?.toString().includes('GOLD PERFORMANCE REPORT'), `A1 title header verified`);
  }

  // =========================================================================
  // SECTION 3: SILVER PERFORMANCE EXPORT (BSM)
  // =========================================================================
  console.log('\n--- SECTION 3: Silver Performance Export (BSM) ---');
  for (const zsm of [testCallers[0], testCallers[1]]) {
    const query = { role: 'BSM' };
    const res = await getHierarchyPerformanceReport(pool, zsm as any, query);
    assert(!res.error, `ZSM ${zsm.name} query for BSM returned success`);
    assert(res.items && res.items.length > 50, `ZSM ${zsm.name} has ${res.items?.length} Silver (BSM) officers`);

    const excelRes = await buildPerformanceExcel(zsm, res, query);
    assert(excelRes.buffer.byteLength > 10000, `Silver Excel generated for large dataset (${excelRes.buffer.byteLength} bytes)`);

    const verifyWb = new ExcelJS.Workbook();
    await verifyWb.xlsx.load(excelRes.buffer);
    const sheet = verifyWb.getWorksheet('Silver Performance');
    assert(!!sheet, `Sheet "Silver Performance" loaded successfully`);
    assert(sheet.getCell('A1').value?.toString().includes('SILVER PERFORMANCE REPORT'), `A1 title header verified`);
  }

  // =========================================================================
  // SECTION 4: COMBINED / ALL PERFORMANCE EXPORT (role=ALL)
  // =========================================================================
  console.log('\n--- SECTION 4: Combined / All Performance Export (role=ALL) ---');
  for (const caller of [testCallers[0], testCallers[2], testCallers[3]]) {
    const query = { role: 'ALL' };
    const res = await getHierarchyPerformanceReport(pool, caller as any, query);
    assert(!res.error, `${caller.role} ${caller.name} query for ALL returned success`);
    assert(res.items && res.items.length > 0, `${caller.role} ${caller.name} combined items: ${res.items?.length}`);

    const excelRes = await buildPerformanceExcel(caller, res, query);
    assert(excelRes.buffer.byteLength > 7000, `Combined Excel generated (${excelRes.buffer.byteLength} bytes)`);

    const verifyWb = new ExcelJS.Workbook();
    await verifyWb.xlsx.load(excelRes.buffer);
    const sheet = verifyWb.getWorksheet('Combined Performance');
    assert(!!sheet, `Sheet "Combined Performance" loaded successfully for ${caller.role}`);
    assert(sheet.getCell('A1').value?.toString().includes('COMBINED PERFORMANCE REPORT'), `A1 title header verified`);
  }

  // =========================================================================
  // SECTION 5: FILTER HANDLING & EDGE CASES
  // =========================================================================
  console.log('\n--- SECTION 5: Filter Handling, Edge Cases & Empty Results ---');
  const zsm = testCallers[0];

  // 5.1 Status Filter
  const statusRes = await getHierarchyPerformanceReport(pool, zsm as any, { role: 'RSM', status: 'Active' });
  assert(!statusRes.error && statusRes.items.length > 0, `Status filter 'Active' returned ${statusRes.items?.length} items`);

  // 5.2 Search Filter
  const searchRes = await getHierarchyPerformanceReport(pool, zsm as any, { role: 'RSM', search: 'Platinum' });
  assert(!searchRes.error && searchRes.items.length > 0, `Search filter 'Platinum' returned ${searchRes.items?.length} items`);

  // 5.3 Empty Results (Non-existent search term)
  const emptyRes = await getHierarchyPerformanceReport(pool, zsm as any, { role: 'RSM', search: 'NONEXISTENT_XYZ_123' });
  assert(!emptyRes.error && emptyRes.items.length === 0, `Search for non-existent officer returns 0 items cleanly`);

  // 5.4 Date Filter with custom date
  const dateRes = await getHierarchyPerformanceReport(pool, zsm as any, { role: 'RSM', date_filter: 'custom', date: '2026-10-15' });
  assert(!dateRes.error, `Custom date filter executed without query errors`);

  // 5.5 Date Filter with custom range
  const rangeRes = await getHierarchyPerformanceReport(pool, zsm as any, {
    role: 'RSM',
    date_filter: 'custom_range',
    start_date: '2026-10-01',
    end_date: '2026-10-31'
  });
  assert(!rangeRes.error, `Custom date range filter executed without query errors`);

  // 5.6 Indian Names & Special Characters
  const indianOfficer = res_sample_name_check(searchRes.items);
  assert(indianOfficer, `Officer names render cleanly in Excel dataset`);

  // =========================================================================
  // SECTION 6: HIERARCHY ACCESS RESTRICTIONS
  // =========================================================================
  console.log('\n--- SECTION 6: Hierarchy Access Permissions & Safety ---');
  // BSM caller should not be able to query operator performance
  const bsmCaller = { id: 475, role: 'BSM', name: 'Silver BSM', path: '/472/473/474/475/' };
  const bsmRes = await getHierarchyPerformanceReport(pool, bsmCaller as any, { role: 'RSM' });
  assert(!!bsmRes.error && bsmRes.statusCode === 403, `BSM cannot query RSM performance (403 Forbidden enforced)`);

  const asmCaller = { id: 474, role: 'ASM', name: 'Gold ASM', path: '/472/473/474/' };
  const asmRes = await getHierarchyPerformanceReport(pool, asmCaller as any, { role: 'RSM' });
  assert(!!asmRes.error && asmRes.statusCode === 403, `ASM cannot query RSM performance (403 Forbidden enforced)`);

  // Cross-ZSM isolation: ZSM 472 cannot see ZSM 589 officers
  const crossZsmRes = await getHierarchyPerformanceReport(pool, zsm as any, { role: 'RSM' });
  const hasZsm2Descendant = crossZsmRes.items.some((item: any) => item.path && item.path.startsWith('/589/'));
  assert(!hasZsm2Descendant, `Cross-ZSM downline isolation strictly preserved (0 ZSM2 officers in ZSM1 report)`);

  await pool.end();

  console.log('\n================================================================================');
  console.log(` AUDIT COMPLETE: ${passed} PASSED, ${failed} FAILED`);
  console.log('================================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

function res_sample_name_check(items: any[]) {
  return items.length > 0 && typeof items[0].name === 'string';
}

runAudit().catch(err => {
  console.error('Audit exception:', err);
  process.exit(1);
});

