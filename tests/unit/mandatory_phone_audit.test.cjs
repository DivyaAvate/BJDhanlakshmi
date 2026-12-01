const path = require('path');
const baseDir = 'c:/Users/Hp/Downloads/NewDhanLakshmi';
const dotenv = require(path.join(baseDir, 'node_modules/dotenv'));
dotenv.config({ path: path.join(baseDir, '.env') });

const { sanitizeMobileInput, isValidIndianMobile } = require(path.join(baseDir, 'src/utils/mobileValidation.ts'));
const { validateProfileInput, validateShopInput } = require(path.join(baseDir, 'src/server/hierarchy/hierarchyValidators.ts'));

const BASE_URL = 'http://127.0.0.1:5002';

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

async function runPhoneAuditTests() {
  console.log('================================================================');
  console.log('MANDATORY PHONE AUDIT — ALL ROLES VERIFICATION SUITE');
  console.log('================================================================\n');

  // ---------------------------------------------------------------------------
  // 1. HIERARCHY USERS (ZSM, RSM, ASM, BSM) VALIDATOR UNIT TESTS
  // ---------------------------------------------------------------------------
  console.log('--- 1. Hierarchy Users (ZSM, RSM, ASM, BSM) ---');

  // Valid creation
  const hValid = validateProfileInput({
    role: 'ZSM',
    full_name: 'John Doe',
    mobile: '9876543210',
    pin: '1234'
  }, true);
  assert('Hierarchy Creation: Valid 10-digit Indian mobile accepted', hValid.valid === true);

  // Missing mobile
  const hMissing = validateProfileInput({
    role: 'RSM',
    full_name: 'Jane Doe',
    pin: '1234'
  }, true);
  assert('Hierarchy Creation: Missing mobile rejected', hMissing.valid === false && hMissing.error.includes('Mobile number is required'), hMissing.error);

  // Empty mobile
  const hEmpty = validateProfileInput({
    role: 'ASM',
    full_name: 'Bob Smith',
    mobile: '',
    pin: '1234'
  }, true);
  assert('Hierarchy Creation: Empty mobile rejected', hEmpty.valid === false, hEmpty.error);

  // Whitespace mobile
  const hWhitespace = validateProfileInput({
    role: 'BSM',
    full_name: 'Alice Brown',
    mobile: '   ',
    pin: '1234'
  }, true);
  assert('Hierarchy Creation: Whitespace mobile rejected', hWhitespace.valid === false, hWhitespace.error);

  // Invalid starting digit
  const hBadDigit = validateProfileInput({
    role: 'BSM',
    full_name: 'Charlie Green',
    mobile: '5123456789',
    pin: '1234'
  }, true);
  assert('Hierarchy Creation: Invalid starting digit (5) rejected', hBadDigit.valid === false, hBadDigit.error);

  // +91 formatting accepted and sanitized
  const hPlus91 = validateProfileInput({
    role: 'ZSM',
    full_name: 'David White',
    mobile: '+91 9876543210',
    pin: '1234'
  }, true);
  assert('Hierarchy Creation: +91 prefix correctly sanitized to 10 digits', hPlus91.valid === true && hPlus91.data.phone === '9876543210');

  // Hierarchy Edit/Update: Mobile cannot be cleared
  const hEditClear = validateProfileInput({
    full_name: 'David White',
    mobile: ''
  }, false);
  assert('Hierarchy Update: Empty mobile string rejected', hEditClear.valid === false && hEditClear.error.includes('cannot be empty or cleared'), hEditClear.error);

  const hEditNull = validateProfileInput({
    full_name: 'David White',
    mobile: null
  }, false);
  assert('Hierarchy Update: Null mobile rejected', hEditNull.valid === false, hEditNull.error);

  const hEditValid = validateProfileInput({
    full_name: 'David White',
    mobile: '9876543210'
  }, false);
  assert('Hierarchy Update: Valid mobile accepted', hEditValid.valid === true && hEditValid.data.phone === '9876543210');

  // ---------------------------------------------------------------------------
  // 2. BSM SHOP CREATION / ONBOARDING VALIDATOR UNIT TESTS
  // ---------------------------------------------------------------------------
  console.log('\n--- 2. BSM / Retailer Shop Creation ---');

  const sValid = validateShopInput({
    shop_name: 'Golden Jewels',
    owner_name: 'Ramesh Patel',
    contact_no: '9876543210'
  }, true);
  assert('Shop Creation: Valid Indian contact_no accepted', sValid.valid === true);

  const sMissing = validateShopInput({
    shop_name: 'Golden Jewels',
    owner_name: 'Ramesh Patel'
  }, true);
  assert('Shop Creation: Missing contact_no rejected', sMissing.valid === false, sMissing.error);

  const sEmpty = validateShopInput({
    shop_name: 'Golden Jewels',
    owner_name: 'Ramesh Patel',
    contact_no: '   '
  }, true);
  assert('Shop Creation: Empty contact_no rejected', sEmpty.valid === false, sEmpty.error);

  const sBadDigit = validateShopInput({
    shop_name: 'Golden Jewels',
    owner_name: 'Ramesh Patel',
    contact_no: '1234567890'
  }, true);
  assert('Shop Creation: Invalid starting digit (1) rejected', sBadDigit.valid === false, sBadDigit.error);

  const sEditClear = validateShopInput({
    contact_no: ''
  }, false);
  assert('Shop Update: Cleared contact_no rejected', sEditClear.valid === false, sEditClear.error);

  // ---------------------------------------------------------------------------
  // 3. API ENDPOINTS LIVE AUDIT (Customer & Retailer endpoints)
  // ---------------------------------------------------------------------------
  console.log('\n--- 3. Live API Endpoints (Customer, Retailer) ---');

  // Get active retailer token
  const retLogin = await fetch(`${BASE_URL}/api/retailer/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mobile: '9000000001', pin: '1234' })
  });
  const retData = await retLogin.json();
  const token = retData.token;

  if (!token) {
    console.error('Failed to get test retailer token for API tests');
  } else {
    const retailerId = retData.retailer.id;

    // 3a. Customer Sale API: missing mobile
    const custMissingRes = await fetch(`${BASE_URL}/api/retailer/customer-sale`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ retailer_id: retailerId, name: 'Valid Customer' })
    });
    const custMissingData = await custMissingRes.json();
    assert('Customer Sale API: Missing mobile rejected with 400', custMissingRes.status === 400, custMissingData.message || custMissingData.error);

    // 3b. Customer Sale API: empty mobile
    const custEmptyRes = await fetch(`${BASE_URL}/api/retailer/customer-sale`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ retailer_id: retailerId, name: 'Valid Customer', mobile: '   ' })
    });
    const custEmptyData = await custEmptyRes.json();
    assert('Customer Sale API: Empty mobile rejected with 400', custEmptyRes.status === 400, custEmptyData.message || custEmptyData.error);

    // 3c. Customer Sale API: invalid mobile format
    const custInvalidRes = await fetch(`${BASE_URL}/api/retailer/customer-sale`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ retailer_id: retailerId, name: 'Valid Customer', mobile: '0987654321' })
    });
    const custInvalidData = await custInvalidRes.json();
    assert('Customer Sale API: Invalid mobile format rejected with 400', custInvalidRes.status === 400, custInvalidData.message || custInvalidData.error);

    // 3d. Retailer Profile Update: clearing contact_no
    const profClearRes = await fetch(`${BASE_URL}/api/retailer/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ id: retailerId, contact_no: '' })
    });
    const profClearData = await profClearRes.json();
    assert('Retailer Profile API: Clearing contact_no rejected with 400', profClearRes.status === 400, profClearData.message || profClearData.error);

    // 3e. Retailer Profile Update: invalid contact_no format
    const profInvalidRes = await fetch(`${BASE_URL}/api/retailer/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ id: retailerId, contact_no: '12345' })
    });
    const profInvalidData = await profInvalidRes.json();
    assert('Retailer Profile API: Invalid contact_no rejected with 400', profInvalidRes.status === 400, profInvalidData.message || profInvalidData.error);
  }

  console.log('\n================================================================');
  console.log(`TOTAL PHONE AUDIT TESTS: ${passCount + failCount} | PASSED: ${passCount} | FAILED: ${failCount}`);
  console.log('================================================================');

  if (failCount > 0) {
    process.exit(1);
  } else {
    console.log('ALL MANDATORY PHONE AUDIT TESTS PASSED SUCCESSFULLY!');
  }
}

runPhoneAuditTests().catch(err => {
  console.error('Phone audit test error:', err);
  process.exit(1);
});
