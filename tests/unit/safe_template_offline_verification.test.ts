import assert from "assert";
import axios from "axios";
import dotenv from "dotenv";
import path from "path";
import { sendCouponSms } from "../../src/server/smsService";

// Load local .env
dotenv.config({ path: path.resolve(process.cwd(), ".env") });

async function runOfflineVerification() {
  console.log("=== Safe Offline SMS Template & Parameter Verification ===");

  let interceptedConfig: any = null;
  const originalGet = axios.get;

  // Intercept network calls: strictly prevent any SMS dispatch or network traffic
  axios.get = (async (url: string, config?: any) => {
    interceptedConfig = { url, ...config };
    return {
      status: 200,
      data: {
        responseCode: "3001",
        response: "MOCK_OFFLINE_VERIFICATION_REQ"
      }
    };
  }) as any;

  try {
    process.env.MSGCLUB_TMID = "1177179128649926611";
    const testParams = {
      mobile: "9876543210",
      customerName: "Ramesh Patil",
      couponCode: "DM99999999",
      shopName: "Shiv Kripa Jewellers",
      downloadUrl: "https://bjdhanlakshmimahaevents.in/dl?DM99999999"
    };

    const result = await sendCouponSms(testParams);

    assert.ok(interceptedConfig, "Request configuration must be generated");
    assert.strictEqual(result.success, true, "Mock result should be success");

    const params = interceptedConfig.params;

    // 1. Verify documented template ID parameter 'tmid'
    assert.strictEqual(
      params.tmid,
      "1177179128649926611",
      "Documented parameter 'tmid' must match 1177179128649926611"
    );

    // 2. Verify other required parameters
    assert.strictEqual(params.senderId, "DLMEVB", "Sender ID must be DLMEVB");
    assert.strictEqual(params.routeId, "1", "Route ID must be 1");
    assert.strictEqual(params.mobileNos, "9876543210", "Clean recipient mobile must be 9876543210");
    assert.strictEqual(params.smsContentType, "unicode", "Content type must be unicode");

    // 3. Exact character-for-character comparison with approved Dhan-BJ-New template:
    // Approved template pattern:
    // प्रिय {#alp#}, नोंदणी यशस्वी! कूपन: {#alp#} मोबाईल: {#num#} दुकान: {#alp#} कार्यक्रम: 16-12-2026 कूपन डाउनलोड: {#urg#} - Dhanlakshmi Mahaevents
    const expectedMessage = `प्रिय ${testParams.customerName}, नोंदणी यशस्वी! कूपन: ${testParams.couponCode} मोबाईल: ${testParams.mobile} दुकान: ${testParams.shopName} कार्यक्रम: 16-12-2026 कूपन डाउनलोड: ${testParams.downloadUrl} - Dhanlakshmi Mahaevents`;

    assert.strictEqual(
      params.message,
      expectedMessage,
      "Generated message must match approved DLT template character-for-character"
    );

    assert.ok(params.message.includes("कार्यक्रम: 16-12-2026"), "Message must contain exact date 16-12-2026");
    assert.ok(!params.message.includes("02-12-2026"), "Old date 02-12-2026 must NOT be present in message");
    assert.ok(params.message.includes("मोबाईल:"), "Message must preserve correct long-vowel spelling मोबाईल:");

    console.log("\n[Offline Verification] Generated Message Payload:");
    console.log(params.message);

    console.log("\n[Offline Verification] Verified Outgoing Parameters (Secrets Redacted):");
    const safeParams = { ...params };
    safeParams.AUTH_KEY = "[REDACTED_AUTH_KEY]";
    console.log(JSON.stringify(safeParams, null, 2));

    console.log("\n[PASS] Offline message and parameter validation completed successfully without network calls.");
  } finally {
    axios.get = originalGet;
  }
}

runOfflineVerification().catch(err => {
  console.error("Offline verification failed:", err);
  process.exit(1);
});
