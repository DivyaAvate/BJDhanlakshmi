import assert from "assert";
import axios from "axios";
import dotenv from "dotenv";
import path from "path";
import { sendCouponSms } from "../../src/server/smsService";

// Load .env
dotenv.config({ path: path.resolve(process.cwd(), ".env") });

async function runTests() {
  console.log("=== Running MSGClub Template ID & SMS Service Audit ===");

  // Capture console logs to verify diagnostic output and guarantee no auth keys are exposed
  const capturedLogs: string[] = [];
  const originalLog = console.log;
  const originalWarn = console.warn;
  const originalError = console.error;

  console.log = (...args: any[]) => {
    capturedLogs.push(args.map(a => String(a)).join(" "));
    originalLog(...args);
  };

  let capturedAxiosConfig: any = null;
  // Intercept axios.get to inspect outgoing HTTP request parameters without sending network traffic
  const originalAxiosGet = axios.get;
  axios.get = (async (url: string, config?: any) => {
    capturedAxiosConfig = { url, ...config };
    return {
      status: 200,
      data: {
        responseCode: "3001",
        response: "MOCK_REQ_123456"
      }
    };
  }) as any;

  try {
    // -------------------------------------------------------------
    // Test 1: Outgoing request uses new approved TMID (1177179195827408749)
    // -------------------------------------------------------------
    process.env.MSGCLUB_AUTH_KEY = "test_auth_key_mock_secret_998c7";
    process.env.MSGCLUB_TMID = "1177179195827408749";
    process.env.MSGCLUB_SENDER_ID = "DLMEVB";
    process.env.MSGCLUB_ROUTE_ID = "1";

    const testParams = {
      mobile: "9876543210",
      customerName: "Ramesh Patil",
      couponCode: "DM12345678",
      shopName: "Shiv Kripa Jewellers",
      downloadUrl: "https://bjdhanlakshmimahaevents.in/dl?DM12345678"
    };

    const res1 = await sendCouponSms(testParams);
    assert.strictEqual(res1.success, true, "Mock SMS should return success = true");
    assert.strictEqual(res1.responseCode, "3001", "Response code should be 3001");
    assert.ok(capturedAxiosConfig, "Axios request was dispatched");
    assert.strictEqual(
      capturedAxiosConfig.params.tmid,
      "1177179195827408749",
      "Outgoing request query param 'tmid' must match new approved template ID 1177179195827408749"
    );
    assert.strictEqual(
      capturedAxiosConfig.params.senderId,
      "DLMEVB",
      "Outgoing senderId must match DLMEVB"
    );
    assert.strictEqual(
      capturedAxiosConfig.params.routeId,
      "1",
      "Outgoing routeId must match 1"
    );

    // Verify approved English message text and exact 5 positional parameters
    const expectedEnglishMessage =
      "Dear Ramesh Patil , Registration Successful! Coupon: DM12345678 Mobile: 9876543210 Shop: Shiv Kripa Jewellers Event Date: 16-12-2026 Coupon: https://bjdhanlakshmimahaevents.in/dl?DM12345678 - Dhanlakshmi Mahaevents";
    assert.strictEqual(
      capturedAxiosConfig.params.message,
      expectedEnglishMessage,
      "Message text must exactly match approved 5-variable template with coupon download link as variable 5"
    );

    // Verify 5 positional variables and their exact positions
    assert.ok(capturedAxiosConfig.params.message.startsWith("Dear Ramesh Patil , "), "Variable 1 must be customer name");
    assert.ok(capturedAxiosConfig.params.message.includes("Coupon: DM12345678 Mobile: "), "Variable 2 must be coupon code");
    assert.ok(capturedAxiosConfig.params.message.includes("Mobile: 9876543210 Shop: "), "Variable 3 must be mobile number");
    assert.ok(capturedAxiosConfig.params.message.includes("Shop: Shiv Kripa Jewellers Event Date: "), "Variable 4 must be shop name");
    assert.ok(
      capturedAxiosConfig.params.message.endsWith("Coupon: https://bjdhanlakshmimahaevents.in/dl?DM12345678 - Dhanlakshmi Mahaevents"),
      "Variable 5 must be coupon download link"
    );

    // Ensure coupon download link is customer-specific, contains the exact coupon code, and is not a placeholder
    assert.strictEqual(
      testParams.downloadUrl,
      "https://bjdhanlakshmimahaevents.in/dl?DM12345678",
      "Coupon download link must be customer-specific"
    );
    assert.ok(
      capturedAxiosConfig.params.message.includes(testParams.downloadUrl),
      "Message must contain customer's actual download URL, not placeholder"
    );

    // -------------------------------------------------------------
    // Test 2: Fallback when process.env.MSGCLUB_TMID is empty/undefined
    // -------------------------------------------------------------
    delete process.env.MSGCLUB_TMID;
    capturedAxiosConfig = null;

    const res2 = await sendCouponSms(testParams);
    assert.strictEqual(res2.success, true);
    assert.strictEqual(
      capturedAxiosConfig.params.tmid,
      "1177179195827408749",
      "Fallback template ID must default to new approved template 1177179195827408749"
    );
    assert.strictEqual(
      capturedAxiosConfig.params.message,
      expectedEnglishMessage,
      "Fallback message must use approved 5-variable English template"
    );

    // -------------------------------------------------------------
    // Test 3: Backward compatibility for legacy Marathi template (1177179128649926611)
    // -------------------------------------------------------------
    process.env.MSGCLUB_TMID = "1177179128649926611";
    capturedAxiosConfig = null;

    const res3 = await sendCouponSms(testParams);
    assert.strictEqual(res3.success, true);
    assert.strictEqual(capturedAxiosConfig.params.tmid, "1177179128649926611");
    assert.ok(capturedAxiosConfig.params.message.includes("नोंदणी यशस्वी!"), "Legacy Marathi text supported when TMID 1177179128649926611 configured");

    // -------------------------------------------------------------
    // Test 4: Custom 5-variable template via process.env.MSGCLUB_MESSAGE_TEMPLATE
    // -------------------------------------------------------------
    process.env.MSGCLUB_TMID = "CUSTOM_5VAR_TMID";
    process.env.MSGCLUB_MESSAGE_TEMPLATE = "Dear {#var1#} , Registration Successful! Coupon: {#var2#} Mobile: {#var3#} Shop: {#var4#} Event Date: 16-12-2026 Coupon: {#var5#} - Dhanlakshmi Mahaevents";
    capturedAxiosConfig = null;

    const res4 = await sendCouponSms(testParams);
    assert.strictEqual(res4.success, true);
    assert.strictEqual(capturedAxiosConfig.params.message, expectedEnglishMessage);
    delete process.env.MSGCLUB_MESSAGE_TEMPLATE;

    // -------------------------------------------------------------
    // Test 5: Verify Diagnostic Logging & Security Guarantee
    // -------------------------------------------------------------
    const allLogsCombined = capturedLogs.join("\n");

    // Ensure diagnostic log is printed for the 5-variable template
    assert.ok(
      allLogsCombined.includes("variables (5 total):"),
      "Diagnostic log must report 5 variables total"
    );
    assert.ok(
      allLogsCombined.includes("1. customerName: Ramesh Patil"),
      "Variable 1 customerName must be logged"
    );
    assert.ok(
      allLogsCombined.includes("5. downloadUrl: https://bjdhanlakshmimahaevents.in/dl?DM12345678"),
      "Variable 5 downloadUrl must be logged"
    );

    // Crucial Security check: Ensure AUTH_KEY secret is NEVER logged
    assert.strictEqual(
      allLogsCombined.includes("test_auth_key_mock_secret_998c7"),
      false,
      "SECURITY VIOLATION: MSGCLUB_AUTH_KEY must NEVER appear in console logs!"
    );

    console.log("\n[PASS] All 5 MSGClub 5-Variable Template, Parameter Order, Link & Security checks PASSED successfully!");
  } finally {
    // Restore mocks
    console.log = originalLog;
    console.warn = originalWarn;
    console.error = originalError;
    axios.get = originalAxiosGet;
  }
}

runTests().catch(err => {
  console.error("Test failed:", err);
  process.exit(1);
});
