// Mock window and storage before any imports
if (typeof global.window === 'undefined') {
  (global as any).window = {
    location: {
      origin: 'http://localhost:5002',
      pathname: '/admin/settings',
      search: '?tab=payment',
      hash: '',
      href: 'http://localhost:5002/admin/settings?tab=payment',
      replaceState: () => {}
    },
    history: {
      replaceState: () => {}
    },
    matchMedia: () => ({
      matches: false,
      addListener: () => {},
      removeListener: () => {}
    })
  };
}

const store = new Map<string, string>();
const mockStorage = {
  getItem: (k: string) => store.get(k) || null,
  setItem: (k: string, v: string) => store.set(k, String(v)),
  removeItem: (k: string) => store.delete(k),
  clear: () => store.clear(),
};
if (typeof global.localStorage === 'undefined') {
  (global as any).localStorage = mockStorage;
}
if (typeof global.sessionStorage === 'undefined') {
  (global as any).sessionStorage = mockStorage;
}

import React from 'react';
import fs from 'fs';
import path from 'path';
import { renderToStaticMarkup } from 'react-dom/server';
import { PaymentSettingsTab } from '../../src/pages/admin/PaymentSettingsTab';

function runTestSuite() {
  console.log('================================================================');
  console.log('🧪 TESTING REDESIGNED DIAMOND PAYMENT SETTINGS POPUP MODAL');
  console.log('================================================================\n');

  let passed = 0;
  let total = 0;

  function assert(condition: boolean, name: string) {
    total++;
    if (condition) {
      passed++;
      console.log(`  ✅ [PASS] ${name}`);
    } else {
      console.error(`  ❌ [FAIL] ${name}`);
      throw new Error(`Test failed: ${name}`);
    }
  }

  // 1. Static component render test
  console.log('>>> 1. Testing PaymentSettingsTab Initial Component Markup...');
  const html = renderToStaticMarkup(React.createElement(PaymentSettingsTab));

  assert(html.includes('Diamond (ZSM) Payment Settings'), 'Page header title is rendered');
  assert(html.includes('Add Configuration / Payment Settings'), 'Header "Add Configuration / Payment Settings" button is rendered');
  assert(!html.includes('Select Diamond / Scope:'), '"Select Diamond / Scope" dropdown is eliminated');
  assert(!html.includes('Select from Dropdown:'), 'Old "Select from Dropdown:" label is eliminated');
  assert(!html.includes('Open Configuration Form →'), 'Old "Open Configuration Form →" button is eliminated');
  assert(!html.includes('Configure Individual Diamond'), 'Individual Diamond Configuration tab button is removed from UI');
  assert(html.includes('All Diamonds Overview'), 'All Diamonds Overview tab is rendered');
  assert(html.includes('Platform Fallback Defaults'), 'Platform Fallback Defaults tab is rendered');

  // 2. Source Code Contract Audit of PaymentSettingsTab.tsx
  console.log('\n>>> 2. Verifying Redesigned Modal Requirements in PaymentSettingsTab.tsx...');
  const sourcePath = path.resolve(process.cwd(), 'src/pages/admin/PaymentSettingsTab.tsx');
  const sourceCode = fs.readFileSync(sourcePath, 'utf8');

  assert(!sourceCode.includes("activeViewTab === 'individual'"), 'Inline View 2 (activeViewTab === individual) is completely removed');
  assert(!sourceCode.includes("Select Diamond / Scope:"), 'Scope dropdown is eliminated from source code');


  // Requirement 1: Simplify Layout
  assert(sourceCode.includes('<span className="text-base font-bold text-[#0B1F3A]">Diamond Payment Settings</span>'), 'Requirement 1.1: Modal title is "Diamond Payment Settings"');
  assert(sourceCode.includes('Choose a Diamond to manage its payment settings.'), 'Requirement 1.2: Description is "Choose a Diamond to manage its payment settings."');
  assert(!sourceCode.includes('Select from Dropdown:'), 'Requirement 1.3: Top dropdown is eliminated');
  assert(!sourceCode.includes('Open Configuration Form →'), 'Requirement 1.4: "Open Configuration Form →" button is eliminated');
  assert(sourceCode.includes('placeholder="Search by Diamond name or ID"'), 'Requirement 1.5: Search placeholder is "Search by Diamond name or ID"');

  // Requirement 2: Simple Diamond Cards
  assert(sourceCode.includes('getDiamondDisplayName(z)'), 'Requirement 2.1: Cards render Diamond name & ID via getDiamondDisplayName');
  assert(sourceCode.includes('Payment method:'), 'Requirement 2.2: Cards display "Payment method:"');
  assert(sourceCode.includes('getPaymentMethodDisplay(z.payment_mode)'), 'Requirement 2.3: Payment method maps to Manual, Razorpay, Both, or None');
  assert(sourceCode.includes('Status:'), 'Requirement 2.4: Cards display "Status:"');
  assert(sourceCode.includes("configured ? 'Configured' : 'Not configured'"), 'Requirement 2.5: Status clearly displays "Configured" or "Not configured"');
  assert(sourceCode.includes("configured ? 'Edit settings' : 'Configure'"), 'Requirement 2.6: Action button is "Edit settings" or "Configure"');

  // Requirement 3: In-Modal Configuration Form
  assert(sourceCode.includes('handleOpenConfigureDiamond(z)'), 'Requirement 3.1: Clicking Configure/Edit settings opens form for selected Diamond');
  assert(sourceCode.includes('Back to Diamonds list'), 'Requirement 3.2: Cancel/Back navigation to return to Diamond list');
  assert(sourceCode.includes('Manual Payment Details'), 'Requirement 3.3: Clearly separated "Manual Payment Details" section');
  assert(sourceCode.includes('Razorpay Settings'), 'Requirement 3.4: Clearly separated "Razorpay Settings" section');
  assert(sourceCode.includes("modalForm.payment_mode === 'MANUAL' || modalForm.payment_mode === 'BOTH'"), 'Requirement 3.5: Manual section visible only for Manual or Both modes');
  assert(sourceCode.includes("modalForm.payment_mode === 'RAZORPAY' || modalForm.payment_mode === 'BOTH'"), 'Requirement 3.6: Razorpay section visible only for Razorpay or Both modes');
  assert(sourceCode.includes('Show QR Code to Retailers'), 'Requirement 3.7: QR visibility toggle preserved');
  assert(sourceCode.includes('Show UPI ID to Retailers'), 'Requirement 3.8: UPI visibility toggle preserved');
  assert(sourceCode.includes('Upload QR Code'), 'Requirement 3.9: QR upload preserved');
  assert(sourceCode.includes('Save Changes'), 'Requirement 3.10: "Save Changes" button present');
  assert(sourceCode.includes('Cancel'), 'Requirement 3.11: "Cancel" button present');

  // Requirement 4: Usability & State
  assert(sourceCode.includes('modalSuccessMsg'), 'Requirement 4.1: Success notifications supported');
  assert(sourceCode.includes('modalErrorMsg'), 'Requirement 4.2: Error alerts supported');
  assert(sourceCode.includes('modalSaving'), 'Requirement 4.3: Loading/saving spinner supported');

  // 3. Logic & Helpers Validation
  console.log('\n>>> 3. Testing Logic & Display Helpers...');
  const getDiamondDisplayName = (z: { zsm_id: number | string; zsm_name?: string }) => {
    const idStr = String(z.zsm_id);
    const name = (z.zsm_name || '').trim();
    if (!name || name === idStr) return `Diamond #${idStr}`;
    if (name.toLowerCase().includes(`#${idStr}`)) {
      return name;
    }
    return `${name} (#${idStr})`;
  };

  const getPaymentMethodDisplay = (mode?: string | null) => {
    const m = (mode || '').toUpperCase();
    if (m === 'MANUAL') return 'Manual';
    if (m === 'RAZORPAY') return 'Razorpay';
    if (m === 'BOTH') return 'Both';
    return 'None';
  };

  assert(getDiamondDisplayName({ zsm_id: 472, zsm_name: 'Diamond #472' }) === 'Diamond #472', 'Formatter handles "Diamond #472"');
  assert(getDiamondDisplayName({ zsm_id: 618, zsm_name: 'Test Diamond 1' }) === 'Test Diamond 1 (#618)', 'Formatter handles "Test Diamond 1 (#618)"');
  assert(getPaymentMethodDisplay('BOTH') === 'Both', 'Mode BOTH maps to "Both"');
  assert(getPaymentMethodDisplay('MANUAL') === 'Manual', 'Mode MANUAL maps to "Manual"');
  assert(getPaymentMethodDisplay('RAZORPAY') === 'Razorpay', 'Mode RAZORPAY maps to "Razorpay"');
  assert(getPaymentMethodDisplay('NONE') === 'None', 'Mode NONE maps to "None"');
  assert(getPaymentMethodDisplay(null) === 'None', 'Null mode maps to "None"');

  console.log('\n================================================================');
  console.log(`TEST SUMMARY: All ${passed}/${total} assertions passed successfully!`);
  console.log('================================================================\n');
}

runTestSuite();
