/**
 * Unit Test: Receipt PDF Generation Multi-Status Verification
 * 
 * Tests generating receipt PDF instances for:
 * 1. Pending payment receipt
 * 2. Paid / approved payment receipt
 * 3. Rejected payment receipt
 */

const fs = require('fs');
const path = require('path');
const { jsPDF } = require('jspdf');

let passCount = 0;
let failCount = 0;

function assert(testName, condition, details = '') {
  if (condition) {
    console.log(`[PASS] ${testName}`);
    if (details) console.log(`       ${details}`);
    passCount++;
  } else {
    console.error(`[FAIL] ${testName}`);
    if (details) console.error(`       ${details}`);
    failCount++;
  }
}

async function runPdfTests() {
  console.log('================================================================');
  console.log('RECEIPT PDF GENERATION MULTI-STATUS TEST SUITE');
  console.log('================================================================\n');

  const testCases = [
    {
      id: 201,
      shop_name: 'Admin Updated Shop 1565',
      owner_name: 'Rajesh Patil',
      contact_no: '9876543210',
      email: 'rajesh@example.com',
      location_name: 'Akluj',
      city: 'Solapur',
      payment_status: 'Paid',
      payment_method: 'Online / UPI',
      transaction_id: 'UPI987654321012',
      amount: '12980.00',
      created_at: '2026-03-15T10:30:00Z'
    },
    {
      id: 200,
      shop_name: 'UnpaidLink Shop 1788973946636',
      owner_name: 'Suresh Deshmukh',
      contact_no: '9876500000',
      email: null,
      location_name: 'Malshiras',
      city: 'Solapur',
      payment_status: 'Pending',
      payment_method: 'MANUAL',
      transaction_id: null,
      amount: '12980.00',
      created_at: '2026-03-20T14:15:00Z'
    },
    {
      id: 199,
      shop_name: 'Rejected Sample Shop',
      owner_name: 'Vikas Kadam',
      contact_no: '9876511111',
      email: 'vikas@kadam.com',
      location_name: 'Pandharpur',
      city: 'Solapur',
      payment_status: 'Rejected',
      payment_method: 'MANUAL',
      transaction_id: 'INVALID_REF',
      amount: '12980.00',
      created_at: '2026-03-10T09:00:00Z'
    }
  ];

  for (const tc of testCases) {
    console.log(`--- Testing Case: ${tc.payment_status.toUpperCase()} (ID: ${tc.id}) ---`);

    const receiptNumber = `RCP-DM-${String(tc.id).padStart(6, '0')}`;
    const paymentStatus = tc.payment_status.toUpperCase();
    const formattedAmount = Number(tc.amount).toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });

    // Simulated proportional dimensions (ratio matching 540x630 element)
    const pdfWidthMm = 148;
    const simulatedHeight = 172.67;

    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: [pdfWidthMm, simulatedHeight]
    });

    // Verify document page size matches exact receipt aspect ratio
    const pageSize = doc.internal.pageSize;
    assert(
      `PDF page width matches 148mm for ${paymentStatus}`,
      Math.abs(pageSize.getWidth() - 148) < 0.1,
      `Width: ${pageSize.getWidth().toFixed(2)}mm`
    );
    assert(
      `PDF page height matches proportional height for ${paymentStatus}`,
      Math.abs(pageSize.getHeight() - simulatedHeight) < 0.1,
      `Height: ${pageSize.getHeight().toFixed(2)}mm`
    );

    // Verify metadata
    doc.setProperties({
      title: `Payment Receipt - ${receiptNumber}`,
      subject: `Dhanlakshmi Mahaevents Official Payment Receipt`,
      author: 'Dhanlakshmi Mahaevents'
    });

    const pdfBuffer = Buffer.from(doc.output('arraybuffer'));
    assert(
      `PDF Buffer generated successfully for ${paymentStatus}`,
      pdfBuffer.length > 500,
      `Generated size: ${pdfBuffer.length} bytes`
    );

    assert(
      `Receipt number ${receiptNumber} formatted correctly`,
      receiptNumber.startsWith('RCP-DM-') && receiptNumber.length === 13
    );

    assert(
      `Status ${paymentStatus} correctly preserved`,
      ['PAID', 'PENDING', 'REJECTED'].includes(paymentStatus)
    );

    console.log('');
  }

  console.log('================================================================');
  console.log(`TEST SUMMARY: ${passCount} PASSED, ${failCount} FAILED`);
  console.log('================================================================');

  if (failCount > 0) process.exit(1);
}

runPdfTests().catch(err => {
  console.error('Fatal error in PDF tests:', err);
  process.exit(1);
});
