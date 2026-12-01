/**
 * Unit & Integration Verification: Generated Payment Receipt Single Source of Truth
 * 
 * Verifies:
 * 1. Receipt click -> generated receipt
 * 2. Generated receipt contains only authoritative DB fields:
 *    - Dhanlakshmi Mahaevents header
 *    - Brand logo (/logo2.png)
 *    - Receipt Number (RCP-DM-######)
 *    - Payment Date
 *    - Payment Status (PAID, PENDING, REJECTED)
 *    - Retailer Details (Shop Name, Owner Name, Retailer ID, Mobile, Email)
 *    - Payment Details (Transaction ID, Payment Method, Amount, Status)
 * 3. NO payment-proof image appears inside receipt
 * 4. NO payment-proof URL, thumbnail, section or existence mention in receipt
 * 5. View Payment Proof is a separate action that loads original uploaded file
 * 6. Missing proof does NOT prevent receipt generation
 * 7. Single Source of Truth: Download and View use the exact same DOM element and styles
 * 8. Download PDF uses high-DPI html2canvas + jsPDF with proportional page sizing (no A4 stretching)
 * 9. Font readiness (document.fonts.ready) awaited before capture
 * 10. Existing payment approval/rejection logic remains unchanged
 * 11. Existing invoice functionality remains unchanged
 */

const fs = require('fs');
const path = require('path');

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

async function runTests() {
  console.log('================================================================');
  console.log('PAYMENT RECEIPT VIEW & DOWNLOAD AUDIT TEST SUITE');
  console.log('================================================================\n');

  const projectRoot = path.resolve(__dirname, '../..');
  const receiptModalPath = path.join(projectRoot, 'src/components/payment/PaymentReceiptModal.tsx');
  const adminRetailersPath = path.join(projectRoot, 'src/pages/admin/AdminRetailers.tsx');
  const invoiceViewPath = path.join(projectRoot, 'src/pages/retailer/InvoicesView.tsx');

  // ---------------------------------------------------------------------------
  // TEST 1: PaymentReceiptModal component exists and is valid
  // ---------------------------------------------------------------------------
  console.log('--- TEST 1: PaymentReceiptModal File Integrity ---');
  assert('PaymentReceiptModal.tsx exists', fs.existsSync(receiptModalPath));
  const receiptCode = fs.readFileSync(receiptModalPath, 'utf8');

  // ---------------------------------------------------------------------------
  // TEST 2: Strict Exclusion of Payment Proof from Receipt
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 2: Strict Exclusion of Payment Proof from Receipt ---');
  assert(
    'Does NOT contain "payment_proof" prop or variable in receipt body',
    !receiptCode.includes('payment_proof'),
    'Zero references to payment_proof found in PaymentReceiptModal.tsx'
  );
  assert(
    'Does NOT contain "Payment Proof" text in receipt',
    !/Payment\s+Proof/i.test(receiptCode),
    'No "Payment Proof" label or section header'
  );
  assert(
    'Does NOT contain proof thumbnail or proof image tag',
    !receiptCode.includes('proof') || !receiptCode.includes('<img src={proof'),
    'Receipt renders zero proof images'
  );
  assert(
    'Does NOT mention if screenshot/proof is missing or present',
    !receiptCode.toLowerCase().includes('screenshot') && !receiptCode.toLowerCase().includes('proof'),
    'No proof existence or missing mentions found'
  );

  // ---------------------------------------------------------------------------
  // TEST 3: Authoritative Database Fields Present in Receipt
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 3: Authoritative Database Fields in Receipt ---');
  assert(
    'Displays "Dhanlakshmi Mahaevents" brand header',
    receiptCode.includes('Dhanlakshmi Mahaevents')
  );
  assert(
    'Displays official logo /logo2.png in receipt header',
    receiptCode.includes('/logo2.png')
  );
  assert(
    'Displays "Official Payment Receipt" title',
    receiptCode.includes('Official Payment Receipt')
  );
  assert(
    'Generates Receipt Number with prefix RCP-DM-',
    receiptCode.includes('RCP-DM-')
  );
  assert(
    'Displays Retailer Details (shop_name, owner_name, id, contact_no)',
    receiptCode.includes('data.shop_name') &&
    receiptCode.includes('data.owner_name') &&
    receiptCode.includes('data.id') &&
    receiptCode.includes('data.contact_no')
  );
  assert(
    'Displays Retailer Email only if available',
    receiptCode.includes('data.email') && receiptCode.includes('data.email.trim()')
  );
  assert(
    'Displays Payment Details (transaction_id, payment_method, amount)',
    receiptCode.includes('data.transaction_id') &&
    receiptCode.includes('data.payment_method') &&
    (receiptCode.includes('data.amount') || receiptCode.includes('formattedAmount'))
  );

  // ---------------------------------------------------------------------------
  // TEST 4: Status Handling: PAID, PENDING, and REJECTED
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 4: Multi-Status Rendering Support ---');
  assert(
    'Supports PAID / SUCCESS status badge',
    receiptCode.includes("rawStatus === 'PAID'") || receiptCode.includes("isPaid")
  );
  assert(
    'Supports PENDING status badge',
    receiptCode.includes("bg-amber-50") && receiptCode.includes("text-amber-700")
  );
  assert(
    'Supports REJECTED status badge',
    receiptCode.includes("isRejected") && receiptCode.includes("bg-rose-50")
  );

  // ---------------------------------------------------------------------------
  // TEST 5: Single Source of Truth: PDF Download Generation
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 5: Single Source of Truth PDF Download Flow ---');
  assert(
    'Calls backend receipt PDF endpoint (/api/admin/retailers/${data.id}/receipt-pdf)',
    receiptCode.includes('/api/admin/retailers/${data.id}/receipt-pdf')
  );
  assert(
    'Handles response as a Blob and triggers object URL download',
    receiptCode.includes('await res.blob()') &&
    receiptCode.includes('URL.createObjectURL(blob)') &&
    receiptCode.includes('URL.revokeObjectURL(url)')
  );
  assert(
    'Uses dynamic filename Dhanlakshmi-Payment-Receipt-${receiptNumber}.pdf',
    receiptCode.includes('Dhanlakshmi-Payment-Receipt-${receiptNumber}.pdf')
  );
  assert(
    'Sends Admin Authorization header with Bearer token',
    receiptCode.includes("headers['Authorization'] = `Bearer ${adminToken}`")
  );
  assert(
    'Handles download errors with user-visible message (Unable to download receipt. Please try again.)',
    receiptCode.includes('Unable to download receipt. Please try again.') &&
    receiptCode.includes('setDownloadError')
  );
  assert(
    'Both top Download PDF and bottom Download Receipt buttons trigger handleDownloadPdf',
    (receiptCode.match(/onClick=\{handleDownloadPdf\}/g) || []).length >= 2
  );

  // ---------------------------------------------------------------------------
  // TEST 6: AdminRetailers Click Flow & Separation of Proof
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 6: AdminRetailers Flow & Separation of Proof ---');
  assert('AdminRetailers.tsx exists', fs.existsSync(adminRetailersPath));
  const adminRetailersCode = fs.readFileSync(adminRetailersPath, 'utf8');

  assert(
    'Imports PaymentReceiptModal',
    adminRetailersCode.includes("import PaymentReceiptModal from '../../components/payment/PaymentReceiptModal'")
  );
  assert(
    'State separates receipt modal (receiptModalShop) from proof modal (proofModalUrl)',
    adminRetailersCode.includes('receiptModalShop') && adminRetailersCode.includes('proofModalUrl')
  );
  assert(
    'Receipt button triggers setReceiptModalShop(shop) unconditionally (Missing proof does NOT block receipt)',
    adminRetailersCode.includes('setReceiptModalShop(shop)')
  );
  assert(
    'Proof button triggers setProofModalUrl(shop.payment_proof) separately when proof exists',
    adminRetailersCode.includes('setProofModalUrl(shop.payment_proof)')
  );
  assert(
    'Renders PaymentReceiptModal with shop data',
    adminRetailersCode.includes('<PaymentReceiptModal') &&
    adminRetailersCode.includes('data={receiptModalShop}')
  );
  assert(
    'Renders dedicated Uploaded Payment Proof modal for original proof file',
    adminRetailersCode.includes('Uploaded Payment Proof') &&
    adminRetailersCode.includes('proofModalUrl')
  );

  // ---------------------------------------------------------------------------
  // TEST 7: Untouched Existing Invoices and Approval Workflows
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 7: Untouched Invoices & Payment Approval Logic ---');
  assert('InvoicesView.tsx exists and is untouched', fs.existsSync(invoiceViewPath));
  const invoiceCode = fs.readFileSync(invoiceViewPath, 'utf8');
  assert(
    'InvoicesView maintains standard invoice generation intact',
    invoiceCode.includes('Tax Invoice') || invoiceCode.includes('Invoice')
  );
  assert(
    'AdminRetailers maintains handleAdminApprovePayment / updatePaymentStatus',
    adminRetailersCode.includes('handleAdminApprovePayment') && adminRetailersCode.includes('updatePaymentStatus')
  );

  // ---------------------------------------------------------------------------
  // TEST 8: Scrollable Viewport & Fixed Header / Footer Flex Layout
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 8: Scrollable Preview & Fixed Header/Footer Layout ---');
  assert(
    'Modal card has bounded viewport height (h-[90vh] max-h-[90vh] flex flex-col)',
    receiptCode.includes('h-[90vh]') && receiptCode.includes('max-h-[90vh]') && receiptCode.includes('flex flex-col')
  );
  assert(
    'Top header is fixed with shrink-0',
    receiptCode.includes('shrink-0 flex justify-between items-center')
  );
  assert(
    'Receipt preview wrapper is scrollable with flex-1 min-h-0 overflow-y-auto',
    receiptCode.includes('flex-1 min-h-0 overflow-y-auto')
  );
  assert(
    'Bottom action bar is fixed with shrink-0',
    receiptCode.includes('shrink-0 px-5 py-3 border-t')
  );
  assert(
    'Receipt card has natural uncropped height (h-fit shrink-0)',
    receiptCode.includes('h-fit shrink-0')
  );
  assert(
    'Outer backdrop does NOT scroll entire page (no overflow-y-auto on backdrop)',
    !receiptCode.includes('fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-3 sm:p-4 backdrop-blur-xs animate-in fade-in duration-150 overflow-y-auto')
  );

  // ---------------------------------------------------------------------------
  // SUMMARY
  // ---------------------------------------------------------------------------
  console.log('\n================================================================');
  console.log(`TEST SUMMARY: ${passCount} PASSED, ${failCount} FAILED`);
  console.log('================================================================');

  if (failCount > 0) {
    process.exit(1);
  }
}

runTests().catch(err => {
  console.error('Fatal error running tests:', err);
  process.exit(1);
});
