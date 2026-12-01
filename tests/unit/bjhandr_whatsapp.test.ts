import assert from 'assert';
import path from 'path';
import fs from 'fs';
import {
  sendAiSensyCouponWhatsApp,
  formatDrawDateToDDMMYYYY
} from '../../src/server/whatsappService';

// Ensure dry run and test env
process.env.AISENSY_DRY_RUN = "true";
process.env.AISENSY_API_KEY = "dummy_test_jwt_key_for_unit_tests";
process.env.AISENSY_CAMPAIGN_NAME = "Dhanlaxmi Events";
process.env.APP_URL = "https://bjdhanlakshmimahaevents.in";

async function runTestSuite() {
  console.log("==================================================");
  console.log("RUNNING BJHANDR TEMPLATE & WHATSAPP INTEGRATION TESTS");
  console.log("==================================================\n");

  let passed = 0;
  let failed = 0;

  function test(name: string, fn: () => void) {
    try {
      fn();
      console.log(`  [PASS] ${name}`);
      passed++;
    } catch (err: any) {
      console.error(`  [FAIL] ${name}:`, err.message);
      failed++;
    }
  }

  async function testAsync(name: string, fn: () => Promise<void>) {
    try {
      await fn();
      console.log(`  [PASS] ${name}`);
      passed++;
    } catch (err: any) {
      console.error(`  [FAIL] ${name}:`, err.message);
      failed++;
    }
  }

  // --- Suite 1: Date Formatting ---
  console.log("Suite 1: Draw Date Formatting (formatDrawDateToDDMMYYYY)");
  test("Formats 'YYYY-MM-DD' to 'DD/MM/YYYY'", () => {
    assert.strictEqual(formatDrawDateToDDMMYYYY("2026-11-29"), "29/11/2026");
    assert.strictEqual(formatDrawDateToDDMMYYYY("2026-12-16"), "16/12/2026");
  });

  test("Preserves existing 'DD/MM/YYYY'", () => {
    assert.strictEqual(formatDrawDateToDDMMYYYY("16/12/2026"), "16/12/2026");
    assert.strictEqual(formatDrawDateToDDMMYYYY("02/12/2026"), "02/12/2026");
  });

  test("Handles Date objects correctly", () => {
    const d = new Date(2026, 11, 16); // Dec 16, 2026
    assert.strictEqual(formatDrawDateToDDMMYYYY(d), "16/12/2026");
  });

  test("Handles missing/empty/null/invalid safely without fabricating dates", () => {
    assert.strictEqual(formatDrawDateToDDMMYYYY(""), "");
    assert.strictEqual(formatDrawDateToDDMMYYYY(null), "");
    assert.strictEqual(formatDrawDateToDDMMYYYY(undefined), "");
    assert.strictEqual(formatDrawDateToDDMMYYYY("   "), "");
  });

  // --- Suite 2: Exactly 5 Template Parameters for bjhandr ---
  console.log("\nSuite 2: Approved Template 'bjhandr' 5-Parameter Mapping");
  await testAsync("Constructs exactly 5 parameters in strict order", async () => {
    const testCustomer = "संतोष मोहिते";
    const testShop = "श्री स्वामी समर्थ ट्रेडर्स";
    const testCoupon = "DM98765XYZ";
    const testDrawDate = "2026-11-29";
    const testMobile = "9823456789";

    const res = await sendAiSensyCouponWhatsApp({
      mobile: testMobile,
      customerName: testCustomer,
      shopName: testShop,
      couponCode: testCoupon,
      drawDate: testDrawDate,
      dryRun: true
    });

    assert.strictEqual(res.success, true);
    assert.strictEqual(res.response.template, "bjhandr");
    const params = res.response.templateParams;
    assert.strictEqual(params.length, 5, `Expected exactly 5 parameters, got ${params.length}`);

    // Verify order
    assert.strictEqual(params[0], testCustomer, "Param 1 must be Customer Name");
    assert.strictEqual(params[1], testShop, "Param 2 must be Shop Name");
    assert.strictEqual(params[2], testCoupon, "Param 3 must be Coupon Number");
    assert.strictEqual(params[3], "29/11/2026", "Param 4 must be Draw Date in DD/MM/YYYY");
    assert.strictEqual(params[4], `https://bjdhanlakshmimahaevents.in/dl/${testCoupon}`, "Param 5 must be production /dl/:couponId URL");
  });

  // --- Suite 3: Coupon Download URL Safety ---
  console.log("\nSuite 3: Production Coupon Download URL Resolution");
  await testAsync("Resolves production URL even if APP_URL is localhost or 127.0.0.1", async () => {
    const origAppUrl = process.env.APP_URL;
    process.env.APP_URL = "http://localhost:5002";

    const res = await sendAiSensyCouponWhatsApp({
      mobile: "9823456789",
      customerName: "Test",
      shopName: "Test Shop",
      couponCode: "DMTEST001",
      drawDate: "16/12/2026",
      dryRun: true
    });

    const downloadUrl = res.response.templateParams[4];
    assert(downloadUrl.startsWith("https://bjdhanlakshmimahaevents.in/dl/"), `URL must start with production domain: ${downloadUrl}`);
    assert(!downloadUrl.includes("localhost"), "Production download URL must never contain localhost");
    assert(!downloadUrl.includes("127.0.0.1"), "Production download URL must never contain 127.0.0.1");

    process.env.APP_URL = origAppUrl;
  });

  // --- Suite 4: Mobile Validation & Sanitization ---
  console.log("\nSuite 4: Mobile Validation & Normalization");
  await testAsync("Rejects invalid mobile numbers gracefully", async () => {
    const res = await sendAiSensyCouponWhatsApp({
      mobile: "12345",
      customerName: "Test",
      shopName: "Test Shop",
      couponCode: "DMTEST001"
    });
    assert.strictEqual(res.success, false);
    assert(res.error?.includes("Invalid 10-digit mobile number"));
  });

  await testAsync("Normalizes +91 and leading 0 numbers to 10 digits", async () => {
    const res = await sendAiSensyCouponWhatsApp({
      mobile: "+91 98234 56789",
      customerName: "Test",
      shopName: "Test Shop",
      couponCode: "DMTEST001",
      dryRun: true
    });
    assert.strictEqual(res.response.maskedPayload.destination, "+919823456789");
  });

  // --- Suite 5: Frontend Duplicate Prevention Audit ---
  console.log("\nSuite 5: Frontend Duplicate Send Prevention Audit");
  test("CouponGeneratorView triggers WhatsApp only in handleSell, not on historical select", () => {
    const viewPath = path.resolve(process.cwd(), 'src/pages/retailer/CouponGeneratorView.tsx');
    const viewCode = fs.readFileSync(viewPath, 'utf-8');
    
    // Check that handleSell has the send-coupon-whatsapp trigger
    assert(viewCode.includes("fetch('/api/retailer/send-coupon-whatsapp'"), "handleSell must trigger send-coupon-whatsapp on new sale");
    
    // Check that useEffect([generatedCoupon]) is NOT triggering WhatsApp
    assert(!viewCode.includes("useEffect(() => {\n    if (generatedCoupon) {\n      const sendWhatsAppCoupon"), "useEffect([generatedCoupon]) must not trigger WhatsApp sends on historical coupon views");
  });

  // --- Suite 6: Existing SMS & PDF Routes Integrity ---
  console.log("\nSuite 6: Existing SMS & PDF Integrity");
  test("server.ts preserves /dl/:couponId route and SMS invocation", () => {
    const serverPath = path.resolve(process.cwd(), 'server.ts');
    const serverCode = fs.readFileSync(serverPath, 'utf-8');
    assert(serverCode.includes("app.get([\"/dl/:couponId\", \"/dl\"]"), "Route /dl/:couponId must be preserved");
    assert(serverCode.includes("sendCouponSms({"), "SMS service invocation must be preserved");
    assert(serverCode.includes("generateServerCouponPdf"), "PDF generator must be preserved");
  });

  console.log("\n==================================================");
  console.log(`TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log("==================================================\n");

  if (failed > 0) {
    process.exit(1);
  }
}

runTestSuite().catch(err => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
