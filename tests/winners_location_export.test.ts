/**
 * Admin Winners — "Location-wise" tab: sheet names, PDF pagination, mobile masking and the
 * admin-only guard on its endpoints. No database needed.
 *
 * Run: npx tsx tests/winners_location_export.test.ts
 */
import fs from 'fs';
import path from 'path';
import { PassThrough } from 'stream';
import ExcelJS from 'exceljs';
import {
  CONT_PAGE_ROWS,
  FIRST_PAGE_ROWS,
  locationPageCount,
  safeSheetName,
  streamLocationPdf,
  streamLocationWorkbook,
  type LocationGroup,
} from '../src/server/winnersLocationService';
import { maskMobile } from '../src/server/winnersQueryService';

let passed = 0;
let failed = 0;
function check(name: string, ok: boolean, detail = '') {
  if (ok) { passed++; console.log(`  PASS  ${name}`); }
  else { failed++; console.log(`  FAIL  ${name}${detail ? ` — ${detail}` : ''}`); }
}

const collect = (s: PassThrough) => new Promise<Buffer>((resolve) => { const parts: Buffer[] = []; s.on('data', (c) => parts.push(c)); s.on('end', () => resolve(Buffer.concat(parts))); });

function group(id: number, name: string, n: number): LocationGroup {
  return {
    location_id: id, location_name: name, diamond_name: 'Diamond — Sandip Karale',
    silver_names: ['Silver1 — राहुल पाटील'], gold_names: ['Gold1 — A'], platinum_names: ['Platinum1 — B'],
    total: n, prize_counts: [{ prize_name: 'Wall Clock', count: n }], last_declared_at: '', last_declared_ist: '03 Dec 2026, 07:07 pm',
    winners: Array.from({ length: n }, (_, i) => ({
      customer_name: i % 2 ? 'सौ. ज्ञानेश्वरी क्षीरसागर' : `Customer ${i}`, customer_mobile: '9876543210', loan_number: `BR1928374${String(i).padStart(2, '0')}`,
      coupon_code: `DM${i}`, prize_name: 'Wall Clock', draw_level: 'BSM', shop_name: 'Shop', declared_at_ist: '03 Dec 2026, 07:07 pm',
    })),
  };
}

(async () => {
  console.log('Sheet names');
  const used = new Set<string>();
  const a = safeSheetName('Karad 1', used);
  const b = safeSheetName('karad 1', used);
  const c = safeSheetName('A/B:C*D?[E]\\F', used);
  const long = safeSheetName('A very long location name that exceeds the limit', used);
  const long2 = safeSheetName('A very long location name that exceeds the limit', used);
  const empty = safeSheetName('  ', used);
  check('kept as is', a === 'Karad 1', a);
  check('case-insensitive duplicate gets a suffix', b === 'karad 1 (2)', b);
  check('invalid characters removed', !/[\[\]:*?/\\]/.test(c), c);
  check('max 31 characters', long.length <= 31 && long2.length <= 31, `${long} | ${long2}`);
  check('long duplicates stay unique', long !== long2, long2);
  check('empty name gets a default', empty === 'Location', empty);

  console.log('PDF pagination');
  check('1 row -> 1 page', locationPageCount(1) === 1);
  check(`${FIRST_PAGE_ROWS} rows -> 1 page`, locationPageCount(FIRST_PAGE_ROWS) === 1);
  check(`${FIRST_PAGE_ROWS + 1} rows -> 2 pages`, locationPageCount(FIRST_PAGE_ROWS + 1) === 2);
  check(`${FIRST_PAGE_ROWS + CONT_PAGE_ROWS + 1} rows -> 3 pages`, locationPageCount(FIRST_PAGE_ROWS + CONT_PAGE_ROWS + 1) === 3);
  const groups = [group(1, 'Karad 1', 60), group(2, 'Barshi 1', 5)];
  const s1 = new PassThrough();
  const pdfP = collect(s1);
  const r = await streamLocationPdf(s1, groups, { single: false, filters: {}, masked: false });
  const pdf = await pdfP;
  check('PDF starts with %PDF', pdf.subarray(0, 4).toString() === '%PDF');
  check('page count known in advance matches pages drawn', r.pages === r.expectedPages, `${r.pages} vs ${r.expectedPages}`);
  check('cover + one section per location', r.pages === 1 + locationPageCount(60) + locationPageCount(5), String(r.pages));

  console.log('Excel');
  const s2 = new PassThrough();
  const xP = collect(s2);
  await streamLocationWorkbook(s2, [group(1, 'Karad 1', 3), group(2, 'Karad 1', 2)], { single: false, filters: {}, masked: true });
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await xP);
  check('Summary + one sheet per location', wb.worksheets.map((w) => w.name).join('|') === 'Summary|Karad 1|Karad 1 (2)', wb.worksheets.map((w) => w.name).join('|'));
  const ws = wb.getWorksheet('Karad 1')!;
  check('header row 5 then data', ws.getRow(5).getCell(1).value === '#' && ws.getRow(6).getCell(2).value === 'Customer 0');
  check('frozen below the header', (ws.views?.[0] as any)?.ySplit === 5);
  check('auto-filter on the header', !!ws.autoFilter);
  // (masking itself happens when rows are loaded: loadLocationGroups -> mapRow -> maskMobile)
  check('"Mobile numbers hidden" noted in the title rows', String(ws.getRow(4).getCell(1).value).includes('Mobile numbers hidden'));
  check('maskMobile format', maskMobile('9876543221') === '98XXXXXX21');

  console.log('Admin only');
  const routes = fs.readFileSync(path.join(process.cwd(), 'src/server/winnersRoutes.ts'), 'utf8');
  check('overview route uses authenticateToken', /app\.get\('\/api\/admin\/winners\/locations', authenticateToken,/.test(routes));
  check('export route uses authenticateToken', /app\.get\('\/api\/admin\/winners\/locations\/export', authenticateToken,/.test(routes));

  console.log(`\nRESULTS: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
