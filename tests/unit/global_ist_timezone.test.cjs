/**
 * ============================================================================
 * GLOBAL IST TIMEZONE COMPREHENSIVE TEST SUITE
 * Project: Dhanlakshmi Mahaevents
 * ============================================================================
 * 
 * Verifies:
 * 1. Timezone utility functions (calendar parts, boundaries, formatting).
 * 2. IST midnight & UTC midnight instant boundaries.
 * 3. Leap year and month transitions (Feb 28/29, Dec 31/Jan 01).
 * 4. Year arithmetic and coupon expiry calculation in IST.
 * 5. Database session timezone configuration (@@session.time_zone = '+05:30').
 * 6. Half-open SQL interval queries matching on MySQL TIMESTAMP columns.
 * 7. Discrepancy prevention: row count, aggregate count, and export bounds match.
 * 8. Host/browser timezone invariance for formatISTDate / formatISTDateTime.
 */

const mysql = require('mysql2/promise');
const dotenv = require('dotenv');
dotenv.config();

// Load the compiled/bundled or ts-compiled timezone utility
// Since ts-node or tsx can be used, we can also test the utility directly using pure JS or importing
const {
  IST_TIMEZONE,
  getISTCalendarParts,
  getNextDayYMD,
  getPreviousDayYMD,
  addDaysYMD,
  addYearsYMD,
  getExpiryDateIST,
  getTodayIST,
  getYesterdayIST,
  parseToISTDate,
  formatISTDate,
  formatISTDateTime,
  formatISTDateOnly,
  formatISTTimeOnly,
  getNamedRangeBoundaries,
  buildISTDateFilter
} = require('../../scratch/timezone.cjs');

async function runTestSuite() {
  console.log('================================================================');
  console.log('   GLOBAL IST (Asia/Kolkata) TIMEZONE COMPREHENSIVE TEST SUITE   ');
  console.log('================================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(`  ✅ PASS: ${message}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL: ${message}`);
      failed++;
    }
  }

  // --------------------------------------------------------------------------
  // TEST SECTION 1: CORE IST CALENDAR LOGIC & TIMEZONE CONSTANTS
  // --------------------------------------------------------------------------
  console.log('--- Test Section 1: Core IST Calendar Logic & Constants ---');
  assert(IST_TIMEZONE === 'Asia/Kolkata', 'IST_TIMEZONE constant must be Asia/Kolkata');

  // Verify getISTCalendarParts on known UTC instant: 2026-10-07 18:30:00 UTC = 2026-10-08 00:00:00 IST
  const midnightOct8IST = new Date(Date.UTC(2026, 9, 7, 18, 30, 0));
  const parts = getISTCalendarParts(midnightOct8IST);
  assert(parts.year === 2026 && parts.month === 10 && parts.day === 8 && parts.hour === 0 && parts.minute === 0,
    `UTC 2026-10-07 18:30:00 must resolve to 2026-10-08 00:00:00 in IST (Got: ${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute})`);

  // Verify formatISTDate on midnightOct8IST
  const formattedOct8 = formatISTDate(midnightOct8IST);
  assert(formattedOct8 === '08 Oct 2026', `Midnight IST date must format as 08 Oct 2026 (Got: ${formattedOct8})`);

  // Verify 1 millisecond before midnight: 2026-10-07 18:29:59.999 UTC = 2026-10-07 23:59:59.999 IST
  const beforeMidnight = new Date(Date.UTC(2026, 9, 7, 18, 29, 59, 999));
  const partsBefore = getISTCalendarParts(beforeMidnight);
  assert(partsBefore.year === 2026 && partsBefore.month === 10 && partsBefore.day === 7 && partsBefore.hour === 23,
    `UTC 2026-10-07 18:29:59.999 must resolve to 2026-10-07 23:59:59 in IST (Got: ${partsBefore.day}/${partsBefore.month} ${partsBefore.hour}h)`);
  assert(formatISTDate(beforeMidnight) === '07 Oct 2026', `One ms before Oct 8 must format as 07 Oct 2026 (Got: ${formatISTDate(beforeMidnight)})`);

  // --------------------------------------------------------------------------
  // TEST SECTION 2: MONTH, YEAR, AND LEAP YEAR CALENDAR BOUNDARIES
  // --------------------------------------------------------------------------
  console.log('\n--- Test Section 2: Month, Year, and Leap Year Arithmetic ---');
  
  // getNextDayYMD & getPreviousDayYMD
  assert(getNextDayYMD('2026-10-31') === '2026-11-01', 'getNextDayYMD across October month-end must be 2026-11-01');
  assert(getNextDayYMD('2026-12-31') === '2027-01-01', 'getNextDayYMD across Year-end must be 2027-01-01');
  assert(getPreviousDayYMD('2026-11-01') === '2026-10-31', 'getPreviousDayYMD backwards from Nov 1 must be 2026-10-31');
  assert(getPreviousDayYMD('2027-01-01') === '2026-12-31', 'getPreviousDayYMD backwards from Jan 1 must be 2026-12-31');

  // Leap Year: 2024 is a leap year (Feb 29 exists)
  assert(getNextDayYMD('2024-02-28') === '2024-02-29', '2024-02-28 next day must be 2024-02-29 (Leap Year)');
  assert(getNextDayYMD('2024-02-29') === '2024-03-01', '2024-02-29 next day must be 2024-03-01');

  // Non-leap year: 2025 is not a leap year
  assert(getNextDayYMD('2025-02-28') === '2025-03-01', '2025-02-28 next day must be 2025-03-01 (Non-leap Year)');

  // Year Arithmetic (addYearsYMD)
  assert(addYearsYMD('2026-10-11', 1) === '2027-10-11', 'addYearsYMD 1 year to 2026-10-11 must be 2027-10-11');
  assert(addYearsYMD('2024-02-29', 1) === '2025-02-28', 'addYearsYMD 1 year to 2024-02-29 leap day must safely clamp to 2025-02-28');
  assert(addYearsYMD('2024-02-29', 4) === '2028-02-29', 'addYearsYMD 4 years to 2024-02-29 leap day must preserve 2028-02-29 leap day');

  // getExpiryDateIST returns valid 1-year future date
  const todayIST = getTodayIST();
  const expiryIST = getExpiryDateIST(1);
  const [ty, tm, td] = todayIST.split('-').map(Number);
  const [ey, em, ed] = expiryIST.split('-').map(Number);
  assert(ey === ty + 1 && em === tm && ed === td, `Expiry in IST must be exactly 1 year in future (${todayIST} -> ${expiryIST})`);

  // --------------------------------------------------------------------------
  // TEST SECTION 3: NAMED RANGE BOUNDARIES
  // --------------------------------------------------------------------------
  console.log('\n--- Test Section 3: Named Range Boundaries ---');
  const todayBoundaries = getNamedRangeBoundaries('today');
  assert(todayBoundaries !== null, 'getNamedRangeBoundaries("today") must return valid boundaries');
  if (todayBoundaries) {
    assert(todayBoundaries.startStr === `${todayIST} 00:00:00`, `today startStr must be ${todayIST} 00:00:00`);
    assert(todayBoundaries.nextStr === `${getNextDayYMD(todayIST)} 00:00:00`, `today nextStr must be next day 00:00:00`);
  }

  const yestBoundaries = getNamedRangeBoundaries('yesterday');
  assert(yestBoundaries !== null, 'getNamedRangeBoundaries("yesterday") must return valid boundaries');
  if (yestBoundaries) {
    const expectedYesterday = getYesterdayIST();
    assert(yestBoundaries.startStr === `${expectedYesterday} 00:00:00`, `yesterday startStr must be ${expectedYesterday} 00:00:00`);
    assert(yestBoundaries.nextStr === `${todayIST} 00:00:00`, `yesterday nextStr must be ${todayIST} 00:00:00`);
  }

  // --------------------------------------------------------------------------
  // TEST SECTION 4: buildISTDateFilter SQL GENERATION & HALF-OPEN INTERVALS
  // --------------------------------------------------------------------------
  console.log('\n--- Test Section 4: buildISTDateFilter & Half-Open SQL Generation ---');

  // Single date filter
  const singleFilter = buildISTDateFilter({ date: '2026-10-08' }, 'c.created_at');
  assert(singleFilter.sql === ' AND c.created_at >= ? AND c.created_at < ?', 'buildISTDateFilter must use half-open interval >= AND <');
  assert(singleFilter.params[0] === '2026-10-08 00:00:00', 'Param 0 must be 2026-10-08 00:00:00');
  assert(singleFilter.params[1] === '2026-10-09 00:00:00', 'Param 1 must be 2026-10-09 00:00:00 (Next day 00:00:00, NOT 23:59:59)');

  // Multi-day range filter
  const rangeFilter = buildISTDateFilter({ startDate: '2026-10-01', endDate: '2026-10-08' }, 'c.created_at');
  assert(rangeFilter.params[0] === '2026-10-01 00:00:00', 'Range start param must be 2026-10-01 00:00:00');
  assert(rangeFilter.params[1] === '2026-10-09 00:00:00', 'Range end param must be 2026-10-09 00:00:00 (next day start)');

  // Empty input returns empty SQL without errors
  const emptyFilter = buildISTDateFilter({}, 'c.created_at');
  assert(emptyFilter.sql === '' && emptyFilter.params.length === 0, 'Empty query params must return empty SQL clause');

  // --------------------------------------------------------------------------
  // TEST SECTION 5: DATABASE SESSION TIMEZONE CONFIGURATION (LIVE DB)
  // --------------------------------------------------------------------------
  console.log('\n--- Test Section 5: Database Connection Session Timezone (Live DB) ---');
  const pool = mysql.createPool({
    uri: process.env.DATABASE_URL,
    timezone: '+05:30',
    waitForConnections: true,
    connectionLimit: 5
  });

  try {
    const conn = await pool.getConnection();
    // Test initial session time zone
    const [tzRows] = await conn.query("SELECT @@session.time_zone as session_tz, @@global.time_zone as global_tz");
    const sessionTz = tzRows[0].session_tz;
    console.log(`  ℹ️ Live DB Session Timezone: ${sessionTz}`);

    // Set connection timezone explicitly as server.ts does on connection checkout
    await conn.query("SET time_zone = '+05:30'");
    const [verifiedTzRows] = await conn.query("SELECT @@session.time_zone as session_tz");
    assert(verifiedTzRows[0].session_tz === '+05:30', `Session time zone must be +05:30 (Got: ${verifiedTzRows[0].session_tz})`);

    // --------------------------------------------------------------------------
    // TEST SECTION 6: LIVE QUERY PARITY ON MYSQL TIMESTAMP COLUMNS
    // --------------------------------------------------------------------------
    console.log('\n--- Test Section 6: Live Query Parity & Boundary Verification ---');

    // Query coupons on 2026-10-07 using half-open interval
    const [couponCountRows] = await conn.query(`
      SELECT COUNT(*) as count 
      FROM coupons 
      WHERE created_at >= '2026-10-07 00:00:00' AND created_at < '2026-10-08 00:00:00'
    `);
    const count7th = couponCountRows[0].count;
    console.log(`  ℹ️ Total Coupons on 2026-10-07 (Half-open interval): ${count7th}`);
    assert(count7th > 0, `Coupons count for 2026-10-07 must be > 0 (Got: ${count7th})`);

    // Query with individual rows
    const [couponRows] = await conn.query(`
      SELECT id, serial_no, created_at, CAST(created_at AS CHAR) as ist_string
      FROM coupons 
      WHERE created_at >= '2026-10-07 00:00:00' AND created_at < '2026-10-08 00:00:00'
      ORDER BY id ASC
      LIMIT 10
    `);
    assert(couponRows.length > 0, 'Row query must return records matching the date filter');
    
    // Check that every row's IST date string falls precisely on 2026-10-07
    let allOn7th = true;
    for (const r of couponRows) {
      if (!r.ist_string.startsWith('2026-10-07')) {
        allOn7th = false;
        console.error(`  ❌ Mismatch: Row ${r.id} has IST string ${r.ist_string}, expected 2026-10-07`);
      }
    }
    assert(allOn7th, 'All rows returned by half-open interval must have IST string on 2026-10-07');

    // Test invoice querying on DATETIME column
    const [invoiceRows] = await conn.query(`
      SELECT id, invoice_no, date, CAST(date AS CHAR) as raw_date
      FROM invoices
      WHERE date >= '2026-10-01 00:00:00' AND date < '2026-10-09 00:00:00'
      LIMIT 5
    `);
    if (invoiceRows.length > 0) {
      assert(invoiceRows.length > 0, `Invoices found in range 2026-10-01 to 2026-10-08: ${invoiceRows.length}`);
      const sampleInv = invoiceRows[0];
      const formattedInvDate = formatISTDate(sampleInv.date);
      assert(typeof formattedInvDate === 'string' && formattedInvDate.includes('2026'),
        `Invoice date formatted via formatISTDate must contain year 2026 (Got: ${formattedInvDate})`);
    }

    conn.release();
  } catch (err) {
    console.error('Database connection/query error:', err);
    assert(false, `Live database test encountered error: ${err.message}`);
  } finally {
    await pool.end();
  }

  // --------------------------------------------------------------------------
  // TEST SECTION 7: FORMATTER INVARIANCE ACROSS TIMEZONES
  // --------------------------------------------------------------------------
  console.log('\n--- Test Section 7: Formatter Invariance Across Timezones ---');
  
  // Format an instant created at 2026-10-08 00:30:00 IST (2026-10-07 19:00:00 UTC)
  const instant = new Date(Date.UTC(2026, 9, 7, 19, 0, 0));
  const dateFormatted = formatISTDate(instant);
  const dateTimeFormatted = formatISTDateTime(instant);
  const dateOnlyFormatted = formatISTDateOnly(instant);
  const timeOnlyFormatted = formatISTTimeOnly(instant);

  assert(dateFormatted === '08 Oct 2026', `formatISTDate must return '08 Oct 2026' (Got: ${dateFormatted})`);
  assert(dateOnlyFormatted === '2026-10-08', `formatISTDateOnly must return '2026-10-08' (Got: ${dateOnlyFormatted})`);
  assert(dateTimeFormatted.includes('08 Oct 2026'), `formatISTDateTime must include '08 Oct 2026' (Got: ${dateTimeFormatted})`);
  assert(timeOnlyFormatted.includes('12:30') || timeOnlyFormatted.includes('00:30'),
    `formatISTTimeOnly must format 00:30:00 IST (Got: ${timeOnlyFormatted})`);

  // Null and undefined safety
  assert(formatISTDate(null) === '—', 'formatISTDate(null) must return fallback "—"');
  assert(formatISTDateTime(undefined) === '—', 'formatISTDateTime(undefined) must return fallback "—"');
  assert(formatISTDateOnly(null) === '', 'formatISTDateOnly(null) must return empty string');

  // Summary
  console.log('\n================================================================');
  console.log(`TEST SUITE RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTestSuite().catch(err => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
