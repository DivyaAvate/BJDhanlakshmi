const mysql = require('mysql2/promise');
const assert = require('assert');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

let passed = 0;
let failed = 0;

function it(desc, fn) {
  try {
    fn();
    console.log(`  ✓ ${desc}`);
    passed++;
  } catch (err) {
    console.error(`  ✗ ${desc}:`, err.message);
    failed++;
    throw err;
  }
}

async function itAsync(desc, fn) {
  try {
    await fn();
    console.log(`  ✓ ${desc}`);
    passed++;
  } catch (err) {
    console.error(`  ✗ ${desc}:`, err.message);
    failed++;
    throw err;
  }
}

(async () => {
  console.log('================================================================');
  console.log('TEST SUITE: Admin Invoice Payment Mode Filter Exact Cases A - M');
  console.log('================================================================');

  const dbUrl = (process.env.DATABASE_URL || "mysql://root:admin@127.0.0.1:3306/dhanlakshmi_local_test").replace('@localhost:', '@127.0.0.1:');
  const conn = await mysql.createConnection(dbUrl);

  try {
    // -------------------------------------------------------------
    // BASE AUDIT: Authoritative Payment Mode Resolution
    // -------------------------------------------------------------
    console.log('\n--- Authoritative Payment Mode Resolution ---');

    await itAsync('Should resolve payment mode using COALESCE(cp.payment_method, r.payment_method)', async () => {
      const [rows] = await conn.query(`
        SELECT 
          i.id,
          i.invoice_no,
          r.payment_method AS retailer_pm,
          cp.payment_method AS cp_pm,
          COALESCE(cp.payment_method, r.payment_method) AS resolved_pm
        FROM invoices i
        JOIN retailers r ON r.id = i.retailer_id
        LEFT JOIN coupon_purchases cp ON cp.invoice_id = i.id
        WHERE i.invoice_no NOT LIKE 'INV-CUST-%'
      `);

      assert.ok(rows.length > 0, 'Invoices should exist in the database');
      for (const r of rows) {
        if (r.cp_pm) {
          assert.strictEqual(r.resolved_pm, r.cp_pm, `Invoice ${r.id} (${r.invoice_no}) with coupon purchase must prioritize cp.payment_method`);
        } else {
          assert.strictEqual(r.resolved_pm, r.retailer_pm, `Invoice ${r.id} (${r.invoice_no}) without coupon purchase must use retailer.payment_method`);
        }
      }
    });

    await itAsync('Coupon purchase invoices with MANUAL payment must resolve to MANUAL even if retailer registered via RAZORPAY', async () => {
      const [cpManualRows] = await conn.query(`
        SELECT 
          i.id,
          i.invoice_no,
          r.payment_method AS retailer_pm,
          cp.payment_method AS cp_pm,
          COALESCE(cp.payment_method, r.payment_method) AS resolved_pm
        FROM invoices i
        JOIN retailers r ON r.id = i.retailer_id
        JOIN coupon_purchases cp ON cp.invoice_id = i.id
        WHERE cp.payment_method = 'MANUAL' AND r.payment_method = 'RAZORPAY'
      `);

      assert.ok(cpManualRows.length > 0, 'Should have test cases where retailer is RAZORPAY but purchase is MANUAL');
      for (const r of cpManualRows) {
        assert.strictEqual(r.resolved_pm, 'MANUAL', `Invoice ${r.id} must resolve to MANUAL, not retailer's RAZORPAY`);
      }
    });

    // -------------------------------------------------------------
    // CASE A: All Payment Modes -> all existing invoices visible
    // -------------------------------------------------------------
    console.log('\n--- Case A: All Payment Modes ---');
    let totalAllInvoices = 0;
    await itAsync('Case A: All existing invoices visible', async () => {
      const [rows] = await conn.query(`
        SELECT 
          invoices.id,
          invoices.invoice_no,
          COALESCE(cp.payment_method, retailers.payment_method) AS payment_method
        FROM invoices
        JOIN retailers ON invoices.retailer_id = retailers.id
        LEFT JOIN coupon_purchases cp ON cp.invoice_id = invoices.id
        WHERE invoices.invoice_no NOT LIKE 'INV-CUST-%'
        ORDER BY invoices.id DESC
      `);

      totalAllInvoices = rows.length;
      assert.strictEqual(totalAllInvoices, 64, 'Expected 64 invoices across system');
      console.log(`    Case A verified: Total invoices = ${totalAllInvoices}`);
    });

    // -------------------------------------------------------------
    // CASE B: Online Payment -> only RAZORPAY invoices
    // -------------------------------------------------------------
    console.log('\n--- Case B: Online Payment ---');
    let totalOnlineInvoices = 0;
    await itAsync('Case B: Only RAZORPAY invoices visible', async () => {
      const [rows] = await conn.query(`
        SELECT 
          invoices.id,
          invoices.invoice_no,
          COALESCE(cp.payment_method, retailers.payment_method) AS payment_method
        FROM invoices
        JOIN retailers ON invoices.retailer_id = retailers.id
        LEFT JOIN coupon_purchases cp ON cp.invoice_id = invoices.id
        WHERE invoices.invoice_no NOT LIKE 'INV-CUST-%'
          AND (cp.payment_method = 'RAZORPAY' OR (cp.payment_method IS NULL AND retailers.payment_method = 'RAZORPAY'))
        ORDER BY invoices.id DESC
      `);

      totalOnlineInvoices = rows.length;
      assert.strictEqual(totalOnlineInvoices, 23, 'Expected exactly 23 RAZORPAY invoices');
      for (const r of rows) {
        assert.strictEqual(r.payment_method, 'RAZORPAY');
      }
      console.log(`    Case B verified: RAZORPAY invoices = ${totalOnlineInvoices}`);
    });

    // -------------------------------------------------------------
    // CASE C: Manual Payment -> only MANUAL invoices
    // -------------------------------------------------------------
    console.log('\n--- Case C: Manual Payment ---');
    let totalManualInvoices = 0;
    await itAsync('Case C: Only MANUAL invoices visible', async () => {
      const [rows] = await conn.query(`
        SELECT 
          invoices.id,
          invoices.invoice_no,
          COALESCE(cp.payment_method, retailers.payment_method) AS payment_method
        FROM invoices
        JOIN retailers ON invoices.retailer_id = retailers.id
        LEFT JOIN coupon_purchases cp ON cp.invoice_id = invoices.id
        WHERE invoices.invoice_no NOT LIKE 'INV-CUST-%'
          AND (cp.payment_method = 'MANUAL' OR (cp.payment_method IS NULL AND retailers.payment_method = 'MANUAL'))
        ORDER BY invoices.id DESC
      `);

      totalManualInvoices = rows.length;
      assert.strictEqual(totalManualInvoices, 40, 'Expected exactly 40 MANUAL invoices');
      for (const r of rows) {
        assert.strictEqual(r.payment_method, 'MANUAL');
      }
      console.log(`    Case C verified: MANUAL invoices = ${totalManualInvoices}`);
    });

    // Check unknown record (UPI)
    const [unknownRows] = await conn.query(`
      SELECT invoices.id, invoices.invoice_no, COALESCE(cp.payment_method, retailers.payment_method) AS payment_method
      FROM invoices
      JOIN retailers ON invoices.retailer_id = retailers.id
      LEFT JOIN coupon_purchases cp ON cp.invoice_id = invoices.id
      WHERE invoices.invoice_no NOT LIKE 'INV-CUST-%'
        AND COALESCE(cp.payment_method, retailers.payment_method) NOT IN ('RAZORPAY', 'MANUAL')
    `);
    assert.strictEqual(unknownRows.length, 1, 'Expected 1 historical/other invoice (ID 544 with UPI)');
    assert.strictEqual(totalOnlineInvoices + totalManualInvoices + unknownRows.length, totalAllInvoices, '23 + 40 + 1 == 64');

    // -------------------------------------------------------------
    // CASE D: Search + Manual Payment -> only matching invoices
    // -------------------------------------------------------------
    console.log('\n--- Case D: Search + Manual Payment ---');
    await itAsync('Case D: Search term + Manual Payment filter returns only matching records', async () => {
      const searchWord = 'Shop';

      const [rows] = await conn.query(`
        SELECT 
          invoices.id,
          invoices.invoice_no,
          retailers.shop_name,
          COALESCE(cp.payment_method, retailers.payment_method) AS payment_method
        FROM invoices
        JOIN retailers ON invoices.retailer_id = retailers.id
        LEFT JOIN coupon_purchases cp ON cp.invoice_id = invoices.id
        WHERE invoices.invoice_no NOT LIKE 'INV-CUST-%'
          AND (invoices.invoice_no LIKE ? OR retailers.shop_name LIKE ? OR retailers.owner_name LIKE ? OR retailers.contact_no LIKE ?)
          AND (cp.payment_method = 'MANUAL' OR (cp.payment_method IS NULL AND retailers.payment_method = 'MANUAL'))
      `, [`%${searchWord}%`, `%${searchWord}%`, `%${searchWord}%`, `%${searchWord}%`]);

      assert.ok(rows.length > 0, 'Should find matching records');
      for (const r of rows) {
        assert.strictEqual(r.payment_method, 'MANUAL');
        assert.ok(r.shop_name.toLowerCase().includes(searchWord.toLowerCase()) || r.invoice_no.includes(searchWord));
      }
      console.log(`    Case D verified: Search ("${searchWord}") + Manual returned ${rows.length} records`);
    });

    // -------------------------------------------------------------
    // CASE E: Date + Manual Payment -> only matching invoices
    // -------------------------------------------------------------
    console.log('\n--- Case E: Date + Manual Payment ---');
    await itAsync('Case E: Date range + Manual Payment filter returns only matching records', async () => {
      const [firstManual] = await conn.query(`
        SELECT DATE_FORMAT(invoices.date, '%Y-%m-%d') as inv_date
        FROM invoices
        JOIN retailers ON invoices.retailer_id = retailers.id
        LEFT JOIN coupon_purchases cp ON cp.invoice_id = invoices.id
        WHERE invoices.invoice_no NOT LIKE 'INV-CUST-%'
          AND (cp.payment_method = 'MANUAL' OR (cp.payment_method IS NULL AND retailers.payment_method = 'MANUAL'))
        ORDER BY invoices.date ASC
        LIMIT 1
      `);
      const targetDate = firstManual[0].inv_date;

      const [rows] = await conn.query(`
        SELECT 
          invoices.id,
          DATE_FORMAT(invoices.date, '%Y-%m-%d') as inv_date,
          COALESCE(cp.payment_method, retailers.payment_method) AS payment_method
        FROM invoices
        JOIN retailers ON invoices.retailer_id = retailers.id
        LEFT JOIN coupon_purchases cp ON cp.invoice_id = invoices.id
        WHERE invoices.invoice_no NOT LIKE 'INV-CUST-%'
          AND invoices.date >= ?
          AND invoices.date <= ?
          AND (cp.payment_method = 'MANUAL' OR (cp.payment_method IS NULL AND retailers.payment_method = 'MANUAL'))
      `, [targetDate, `${targetDate} 23:59:59`]);

      assert.ok(rows.length > 0);
      for (const r of rows) {
        assert.strictEqual(r.payment_method, 'MANUAL');
        assert.strictEqual(r.inv_date, targetDate);
      }
      console.log(`    Case E verified: Date (${targetDate}) + Manual returned ${rows.length} records`);
    });

    // -------------------------------------------------------------
    // CASE F: Search + Date + Manual Payment -> only matching invoices
    // -------------------------------------------------------------
    console.log('\n--- Case F: Search + Date + Manual Payment ---');
    await itAsync('Case F: Search + Date + Manual Payment returns only matching invoices', async () => {
      const [sampleManual] = await conn.query(`
        SELECT invoices.invoice_no, DATE_FORMAT(invoices.date, '%Y-%m-%d') as inv_date, retailers.shop_name
        FROM invoices
        JOIN retailers ON invoices.retailer_id = retailers.id
        LEFT JOIN coupon_purchases cp ON cp.invoice_id = invoices.id
        WHERE invoices.invoice_no NOT LIKE 'INV-CUST-%'
          AND (cp.payment_method = 'MANUAL' OR (cp.payment_method IS NULL AND retailers.payment_method = 'MANUAL'))
        LIMIT 1
      `);
      const invNo = sampleManual[0].invoice_no;
      const invDate = sampleManual[0].inv_date;

      const [rows] = await conn.query(`
        SELECT 
          invoices.id,
          invoices.invoice_no,
          COALESCE(cp.payment_method, retailers.payment_method) AS payment_method
        FROM invoices
        JOIN retailers ON invoices.retailer_id = retailers.id
        LEFT JOIN coupon_purchases cp ON cp.invoice_id = invoices.id
        WHERE invoices.invoice_no NOT LIKE 'INV-CUST-%'
          AND (invoices.invoice_no LIKE ? OR retailers.shop_name LIKE ? OR retailers.owner_name LIKE ? OR retailers.contact_no LIKE ?)
          AND invoices.date >= ?
          AND invoices.date <= ?
          AND (cp.payment_method = 'MANUAL' OR (cp.payment_method IS NULL AND retailers.payment_method = 'MANUAL'))
      `, [`%${invNo}%`, `%${invNo}%`, `%${invNo}%`, `%${invNo}%`, invDate, `${invDate} 23:59:59`]);

      assert.strictEqual(rows.length, 1);
      assert.strictEqual(rows[0].invoice_no, invNo);
      assert.strictEqual(rows[0].payment_method, 'MANUAL');
      console.log(`    Case F verified: 1 invoice found matching all 3 criteria`);
    });

    // -------------------------------------------------------------
    // CASE G: Search + Date + Online Payment -> only matching invoices
    // -------------------------------------------------------------
    console.log('\n--- Case G: Search + Date + Online Payment ---');
    await itAsync('Case G: Search + Date + Online Payment returns only matching invoices', async () => {
      const [sampleOnline] = await conn.query(`
        SELECT invoices.invoice_no, DATE_FORMAT(invoices.date, '%Y-%m-%d') as inv_date, retailers.shop_name
        FROM invoices
        JOIN retailers ON invoices.retailer_id = retailers.id
        LEFT JOIN coupon_purchases cp ON cp.invoice_id = invoices.id
        WHERE invoices.invoice_no NOT LIKE 'INV-CUST-%'
          AND (cp.payment_method = 'RAZORPAY' OR (cp.payment_method IS NULL AND retailers.payment_method = 'RAZORPAY'))
        LIMIT 1
      `);
      const invNo = sampleOnline[0].invoice_no;
      const invDate = sampleOnline[0].inv_date;

      const [rows] = await conn.query(`
        SELECT 
          invoices.id,
          invoices.invoice_no,
          COALESCE(cp.payment_method, retailers.payment_method) AS payment_method
        FROM invoices
        JOIN retailers ON invoices.retailer_id = retailers.id
        LEFT JOIN coupon_purchases cp ON cp.invoice_id = invoices.id
        WHERE invoices.invoice_no NOT LIKE 'INV-CUST-%'
          AND (invoices.invoice_no LIKE ? OR retailers.shop_name LIKE ? OR retailers.owner_name LIKE ? OR retailers.contact_no LIKE ?)
          AND invoices.date >= ?
          AND invoices.date <= ?
          AND (cp.payment_method = 'RAZORPAY' OR (cp.payment_method IS NULL AND retailers.payment_method = 'RAZORPAY'))
      `, [`%${invNo}%`, `%${invNo}%`, `%${invNo}%`, `%${invNo}%`, invDate, `${invDate} 23:59:59`]);

      assert.strictEqual(rows.length, 1);
      assert.strictEqual(rows[0].invoice_no, invNo);
      assert.strictEqual(rows[0].payment_method, 'RAZORPAY');
      console.log(`    Case G verified: 1 invoice found matching all 3 criteria`);
    });

    // -------------------------------------------------------------
    // CSV HELPER FUNCTIONS & CASING
    // -------------------------------------------------------------
    function formatPaymentMode(method) {
      if (!method) return 'Unknown';
      const upper = String(method).toUpperCase();
      if (upper === 'RAZORPAY') return 'Online Payment';
      if (upper === 'MANUAL') return 'Manual Payment';
      return 'Unknown';
    }

    function buildCsv(rows) {
      const headers = ['Invoice ID', 'Date', 'Retailer / Shop', 'Coupons Issued', 'Total Amount', 'Payment Mode', 'Status'];
      const csvContent = [
        headers.join(','),
        ...rows.map(invoice => [
          invoice.invoice_no,
          new Date(invoice.date).toLocaleDateString(),
          invoice.retailer || invoice.shop_name,
          invoice.qty || 1,
          parseFloat(invoice.grand_total).toFixed(2),
          formatPaymentMode(invoice.payment_method || invoice.payment_mode),
          'Paid'
        ].map(v => `"${v}"`).join(','))
      ].join('\n');
      return csvContent;
    }

    // -------------------------------------------------------------
    // CASE H: CSV with Manual Payment filter -> only filtered invoices exported
    // -------------------------------------------------------------
    console.log('\n--- Case H: CSV with Manual Payment filter ---');
    await itAsync('Case H: CSV contains ONLY Manual Payment invoices', async () => {
      const [manualRows] = await conn.query(`
        SELECT 
          invoices.id,
          invoices.invoice_no,
          invoices.date,
          retailers.shop_name,
          invoices.qty,
          invoices.grand_total,
          COALESCE(cp.payment_method, retailers.payment_method) AS payment_method
        FROM invoices
        JOIN retailers ON invoices.retailer_id = retailers.id
        LEFT JOIN coupon_purchases cp ON cp.invoice_id = invoices.id
        WHERE invoices.invoice_no NOT LIKE 'INV-CUST-%'
          AND (cp.payment_method = 'MANUAL' OR (cp.payment_method IS NULL AND retailers.payment_method = 'MANUAL'))
      `);

      const csv = buildCsv(manualRows);
      const lines = csv.split('\n');

      assert.strictEqual(lines.length, 41, 'CSV must have 40 invoice rows + 1 header row');
      assert.ok(lines[0].includes('Payment Mode'));

      for (let i = 1; i < lines.length; i++) {
        assert.ok(lines[i].includes('"Manual Payment"'), `Row ${i} must have "Manual Payment"`);
        assert.ok(!lines[i].includes('"Online Payment"'), `Row ${i} must NOT have "Online Payment"`);
        assert.ok(!lines[i].includes('"RAZORPAY"'), `Row ${i} must NOT have raw "RAZORPAY"`);
      }
      console.log(`    Case H verified: 40 Manual invoices in CSV, all labeled "Manual Payment"`);
    });

    // -------------------------------------------------------------
    // CASE I: CSV with Online Payment filter -> only filtered invoices exported
    // -------------------------------------------------------------
    console.log('\n--- Case I: CSV with Online Payment filter ---');
    await itAsync('Case I: CSV contains ONLY Online Payment invoices', async () => {
      const [onlineRows] = await conn.query(`
        SELECT 
          invoices.id,
          invoices.invoice_no,
          invoices.date,
          retailers.shop_name,
          invoices.qty,
          invoices.grand_total,
          COALESCE(cp.payment_method, retailers.payment_method) AS payment_method
        FROM invoices
        JOIN retailers ON invoices.retailer_id = retailers.id
        LEFT JOIN coupon_purchases cp ON cp.invoice_id = invoices.id
        WHERE invoices.invoice_no NOT LIKE 'INV-CUST-%'
          AND (cp.payment_method = 'RAZORPAY' OR (cp.payment_method IS NULL AND retailers.payment_method = 'RAZORPAY'))
      `);

      const csv = buildCsv(onlineRows);
      const lines = csv.split('\n');

      assert.strictEqual(lines.length, 24, 'CSV must have 23 invoice rows + 1 header row');

      for (let i = 1; i < lines.length; i++) {
        assert.ok(lines[i].includes('"Online Payment"'), `Row ${i} must have "Online Payment"`);
        assert.ok(!lines[i].includes('"Manual Payment"'), `Row ${i} must NOT have "Manual Payment"`);
        assert.ok(!lines[i].includes('"RAZORPAY"'), `Row ${i} must NOT have raw "RAZORPAY"`);
      }
      console.log(`    Case I verified: 23 Online invoices in CSV, all labeled "Online Payment"`);
    });

    // -------------------------------------------------------------
    // CASE J: Print PDF with Manual Payment filter -> only filtered invoices printed
    // -------------------------------------------------------------
    console.log('\n--- Case J: Print PDF with Manual Payment filter ---');
    await itAsync('Case J: Print PDF query selects ONLY Manual Payment invoices', async () => {
      const whereClauses = [
        "i.invoice_no NOT LIKE 'INV-CUST-%'",
        "(cp.payment_method = 'MANUAL' OR (cp.payment_method IS NULL AND r.payment_method = 'MANUAL'))"
      ];
      const whereSQL = `WHERE ${whereClauses.join(" AND ")}`;

      const [rows] = await conn.query(`
        SELECT
          i.id,
          i.invoice_no,
          COALESCE(cp.payment_method, r.payment_method) AS payment_method
        FROM invoices i
        LEFT JOIN retailers r ON r.id = i.retailer_id
        LEFT JOIN coupon_purchases cp ON cp.invoice_id = i.id
        ${whereSQL}
        ORDER BY i.id DESC
      `);

      assert.strictEqual(rows.length, 40);
      for (const r of rows) {
        assert.strictEqual(r.payment_method, 'MANUAL');
      }
      console.log(`    Case J verified: exactly 40 Manual invoices selected for PDF`);
    });

    // -------------------------------------------------------------
    // CASE K: Print PDF with Online Payment filter -> only filtered invoices printed
    // -------------------------------------------------------------
    console.log('\n--- Case K: Print PDF with Online Payment filter ---');
    await itAsync('Case K: Print PDF query selects ONLY Online Payment invoices', async () => {
      const whereClauses = [
        "i.invoice_no NOT LIKE 'INV-CUST-%'",
        "(cp.payment_method = 'RAZORPAY' OR (cp.payment_method IS NULL AND r.payment_method = 'RAZORPAY'))"
      ];
      const whereSQL = `WHERE ${whereClauses.join(" AND ")}`;

      const [rows] = await conn.query(`
        SELECT
          i.id,
          i.invoice_no,
          COALESCE(cp.payment_method, r.payment_method) AS payment_method
        FROM invoices i
        LEFT JOIN retailers r ON r.id = i.retailer_id
        LEFT JOIN coupon_purchases cp ON cp.invoice_id = i.id
        ${whereSQL}
        ORDER BY i.id DESC
      `);

      assert.strictEqual(rows.length, 23);
      for (const r of rows) {
        assert.strictEqual(r.payment_method, 'RAZORPAY');
      }
      console.log(`    Case K verified: exactly 23 Online invoices selected for PDF`);
    });

    // -------------------------------------------------------------
    // CASE L: Reset Payment Mode to All -> all applicable invoices return
    // -------------------------------------------------------------
    console.log('\n--- Case L: Reset Payment Mode to All ---');
    await itAsync('Case L: Resetting filter restores full invoice list while preserving search', async () => {
      const searchWord = 'Shop';

      const [manualSearch] = await conn.query(`
        SELECT invoices.id
        FROM invoices
        JOIN retailers ON invoices.retailer_id = retailers.id
        LEFT JOIN coupon_purchases cp ON cp.invoice_id = invoices.id
        WHERE invoices.invoice_no NOT LIKE 'INV-CUST-%'
          AND (invoices.invoice_no LIKE ? OR retailers.shop_name LIKE ? OR retailers.owner_name LIKE ? OR retailers.contact_no LIKE ?)
          AND (cp.payment_method = 'MANUAL' OR (cp.payment_method IS NULL AND retailers.payment_method = 'MANUAL'))
      `, [`%${searchWord}%`, `%${searchWord}%`, `%${searchWord}%`, `%${searchWord}%`]);

      const [allSearch] = await conn.query(`
        SELECT invoices.id
        FROM invoices
        JOIN retailers ON invoices.retailer_id = retailers.id
        LEFT JOIN coupon_purchases cp ON cp.invoice_id = invoices.id
        WHERE invoices.invoice_no NOT LIKE 'INV-CUST-%'
          AND (invoices.invoice_no LIKE ? OR retailers.shop_name LIKE ? OR retailers.owner_name LIKE ? OR retailers.contact_no LIKE ?)
      `, [`%${searchWord}%`, `%${searchWord}%`, `%${searchWord}%`, `%${searchWord}%`]);

      assert.ok(allSearch.length >= manualSearch.length);
      console.log(`    Case L verified: Manual search returned ${manualSearch.length}, All search returned ${allSearch.length}`);
    });

    // -------------------------------------------------------------
    // CASE M: Existing View invoice -> still works exactly as before
    // -------------------------------------------------------------
    console.log('\n--- Case M: Existing View invoice ---');
    await itAsync('Case M: Existing single invoice query returns complete invoice with details', async () => {
      const [firstInv] = await conn.query(`SELECT id FROM invoices WHERE invoice_no NOT LIKE 'INV-CUST-%' LIMIT 1`);
      const targetId = firstInv[0].id;

      const [rows] = await conn.query(`
        SELECT
          i.*,
          r.shop_name,
          r.owner_name,
          r.contact_no,
          r.address,
          r.gst_number AS retailer_gst,
          r.gst_number,
          COALESCE(cp.payment_method, r.payment_method) AS payment_method
        FROM invoices i
        LEFT JOIN retailers r
          ON r.id = i.retailer_id
        LEFT JOIN coupon_purchases cp
          ON cp.invoice_id = i.id
        WHERE i.id = ?
      `, [targetId]);

      assert.strictEqual(rows.length, 1);
      const inv = rows[0];
      assert.strictEqual(inv.id, targetId);
      assert.ok(inv.invoice_no);
      assert.ok(inv.amount !== undefined);
      assert.ok(inv.grand_total !== undefined);
      assert.ok(inv.payment_method !== undefined);
      console.log(`    Case M verified: Invoice ${inv.invoice_no} loaded successfully with all detail fields intact`);
    });

    // -------------------------------------------------------------
    // COLLATION REGRESSION TEST: Mixed collations (utf8mb4_unicode_ci vs utf8mb4_0900_ai_ci)
    // -------------------------------------------------------------
    console.log('\n--- Collation Regression Test: MariaDB / MySQL Mixed Collation Safety ---');
    await itAsync('Collation Safety: Query succeeds without "Illegal mix of collations" on mixed table collations', async () => {
      await conn.query('DROP TEMPORARY TABLE IF EXISTS test_collation_cp, test_collation_ret, test_collation_inv;');
      await conn.query(`
        CREATE TEMPORARY TABLE test_collation_inv (
          id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
          invoice_no VARCHAR(100),
          retailer_id INT
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
      `);
      await conn.query(`
        CREATE TEMPORARY TABLE test_collation_ret (
          id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
          payment_method VARCHAR(20) NOT NULL DEFAULT 'RAZORPAY'
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
      `);
      await conn.query(`
        CREATE TEMPORARY TABLE test_collation_cp (
          id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
          invoice_id INT,
          payment_method ENUM('RAZORPAY', 'MANUAL') NOT NULL DEFAULT 'RAZORPAY'
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);

      // Seed 4 test records matching the exact live production cases:
      // Record 1: Registration invoice where retailer registered via RAZORPAY (cp is NULL) -> Online
      await conn.query(`INSERT INTO test_collation_ret (id, payment_method) VALUES (1, 'RAZORPAY');`);
      await conn.query(`INSERT INTO test_collation_inv (id, invoice_no, retailer_id) VALUES (1, 'INV-REG-029607', 1);`);

      // Record 2: Registration invoice where retailer registered via MANUAL (cp is NULL) -> Manual
      await conn.query(`INSERT INTO test_collation_ret (id, payment_method) VALUES (2, 'MANUAL');`);
      await conn.query(`INSERT INTO test_collation_inv (id, invoice_no, retailer_id) VALUES (2, 'INV-MAN-234068', 2);`);

      // Record 3: Coupon purchase invoice where retailer is MANUAL but coupon purchase is RAZORPAY (cp priority) -> Online
      await conn.query(`INSERT INTO test_collation_ret (id, payment_method) VALUES (3, 'MANUAL');`);
      await conn.query(`INSERT INTO test_collation_inv (id, invoice_no, retailer_id) VALUES (3, 'INV-CPN-459771', 3);`);
      await conn.query(`INSERT INTO test_collation_cp (invoice_id, payment_method) VALUES (3, 'RAZORPAY');`);

      // Record 4: Coupon purchase invoice where retailer is RAZORPAY but coupon purchase is MANUAL (cp priority) -> Manual
      await conn.query(`INSERT INTO test_collation_ret (id, payment_method) VALUES (4, 'RAZORPAY');`);
      await conn.query(`INSERT INTO test_collation_inv (id, invoice_no, retailer_id) VALUES (4, 'INV-CPN-999999', 4);`);
      await conn.query(`INSERT INTO test_collation_cp (invoice_id, payment_method) VALUES (4, 'MANUAL');`);

      // 1. Verify that the previous COALESCE query fails with Illegal mix of collations
      let oldQueryThrewCollationError = false;
      try {
        await conn.query(`
          SELECT COUNT(*) as total
          FROM test_collation_inv invoices
          JOIN test_collation_ret retailers ON invoices.retailer_id = retailers.id
          LEFT JOIN test_collation_cp cp ON cp.invoice_id = invoices.id
          WHERE invoices.invoice_no NOT LIKE 'INV-CUST-%'
            AND COALESCE(cp.payment_method, retailers.payment_method) = 'RAZORPAY'
        `);
      } catch (err) {
        oldQueryThrewCollationError = true;
        assert.ok(err.message.includes('Illegal mix of collations') || err.message.includes('collation'));
        console.log(`    Proven: Previous query threw: ${err.message}`);
      }
      assert.strictEqual(oldQueryThrewCollationError, true, 'Previous COALESCE query MUST throw collation error under mixed table collations');

      // 2. Verify that the updated query succeeds and correctly returns RAZORPAY invoices (priority + fallback)
      const [onlineRows] = await conn.query(`
        SELECT invoices.invoice_no
        FROM test_collation_inv invoices
        JOIN test_collation_ret retailers ON invoices.retailer_id = retailers.id
        LEFT JOIN test_collation_cp cp ON cp.invoice_id = invoices.id
        WHERE invoices.invoice_no NOT LIKE 'INV-CUST-%'
          AND (cp.payment_method = 'RAZORPAY' OR (cp.payment_method IS NULL AND retailers.payment_method = 'RAZORPAY'))
        ORDER BY invoices.id ASC
      `);

      assert.strictEqual(onlineRows.length, 2, 'Expected exactly 2 online invoices');
      assert.strictEqual(onlineRows[0].invoice_no, 'INV-REG-029607'); // Fallback to retailers.payment_method
      assert.strictEqual(onlineRows[1].invoice_no, 'INV-CPN-459771'); // Priority cp.payment_method
      console.log('    Online query passed: Returned [INV-REG-029607, INV-CPN-459771] with ZERO collation errors');

      // 3. Verify that the updated query succeeds and correctly returns MANUAL invoices (priority + fallback)
      const [manualRows] = await conn.query(`
        SELECT invoices.invoice_no
        FROM test_collation_inv invoices
        JOIN test_collation_ret retailers ON invoices.retailer_id = retailers.id
        LEFT JOIN test_collation_cp cp ON cp.invoice_id = invoices.id
        WHERE invoices.invoice_no NOT LIKE 'INV-CUST-%'
          AND (cp.payment_method = 'MANUAL' OR (cp.payment_method IS NULL AND retailers.payment_method = 'MANUAL'))
        ORDER BY invoices.id ASC
      `);

      assert.strictEqual(manualRows.length, 2, 'Expected exactly 2 manual invoices');
      assert.strictEqual(manualRows[0].invoice_no, 'INV-MAN-234068'); // Fallback to retailers.payment_method
      assert.strictEqual(manualRows[1].invoice_no, 'INV-CPN-999999'); // Priority cp.payment_method
      console.log('    Manual query passed: Returned [INV-MAN-234068, INV-CPN-999999] with ZERO collation errors');
    });

    console.log('\n================================================================');
    console.log(`ALL TEST CASES A - M + COLLATION REGRESSION PASSED! (${passed} assertions succeeded, ${failed} failed)`);
    console.log('================================================================');

  } finally {
    await conn.end();
  }
})();
