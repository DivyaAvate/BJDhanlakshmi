import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SystemSettingsProvider } from '../../src/context/SystemSettingsContext';
import { SystemSettingsTab } from '../../src/pages/admin/SystemSettingsTab';

// Mock localStorage and sessionStorage for Node environment
if (typeof global.localStorage === 'undefined') {
  const store = new Map<string, string>();
  (global as any).localStorage = {
    getItem: (k: string) => store.get(k) || null,
    setItem: (k: string, v: string) => store.set(k, String(v)),
    removeItem: (k: string) => store.delete(k),
    clear: () => store.clear(),
  };
}

if (typeof global.sessionStorage === 'undefined') {
  const store = new Map<string, string>();
  (global as any).sessionStorage = {
    getItem: (k: string) => store.get(k) || null,
    setItem: (k: string, v: string) => store.set(k, String(v)),
    removeItem: (k: string) => store.delete(k),
    clear: () => store.clear(),
  };
}

// Mock global fetch for initial mount
if (typeof global.fetch === 'undefined') {
  (global as any).fetch = async (url: string) => {
    return {
      ok: true,
      json: async () => ({
        success: true,
        apply_revenue_adjustment: true,
        pause_operations: false,
        updated_at: new Date().toISOString()
      })
    };
  };
}

function runSettingsRedesignRenderTest() {
  console.log('========================================================================');
  console.log(' SYSTEM SETTINGS REDESIGN COMPONENT RENDER VALIDATION');
  console.log('========================================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, message: string) {
    if (condition) {
      console.log(`  ✅ [PASS] ${message}`);
      passed++;
    } else {
      console.error(`  ❌ [FAIL] ${message}`);
      failed++;
    }
  }

  try {
    const html = renderToStaticMarkup(
      React.createElement(
        SystemSettingsProvider,
        null,
        React.createElement(SystemSettingsTab, null)
      )
    );

    // 1. Page Heading & Subtitle
    assert(html.includes('System Settings'), 'Page header contains "System Settings"');
    assert(html.includes('Manage revenue display and operational controls'), 'Header subtitle contains "Manage revenue display and operational controls"');

    // 2. Status Badge
    assert(html.includes('All Systems Operational') || html.includes('Lockdown Active'), 'Header displays subtle status indicator badge');

    // 3. Setting 1: Revenue Display Adjustment
    assert(html.includes('Revenue Display Adjustment'), 'Setting 1 title is "Revenue Display Adjustment"');
    assert(
      html.includes('Display eligible revenue metrics at 90% of their original calculated values.'),
      'Setting 1 description is clean and concise'
    );
    assert(html.includes('aria-label="Toggle Revenue Display Adjustment"'), 'Setting 1 has accessible toggle switch');
    assert(html.includes('10% display adjustment details') || html.includes('Info'), 'Setting 1 has subtle info tooltip');

    // 4. Setting 2: Registration & Coupon Lockdown
    assert(html.includes('Registration &amp; Coupon Lockdown') || html.includes('Registration & Coupon Lockdown'), 'Setting 2 title is "Registration & Coupon Lockdown"');
    assert(
      html.includes('Temporarily block new retailer registrations, coupon issuance, and coupon assignments.'),
      'Setting 2 description is clean and concise'
    );
    assert(html.includes('aria-label="Toggle Registration and Coupon Lockdown"'), 'Setting 2 has accessible toggle switch');
    assert(html.includes('View affected operations') || html.includes('affected operations'), 'Setting 2 has expandable disclosure for affected operations');

    // 5. Verification of Noise Reduction (Removed Clutter)
    assert(!html.includes('Example Adjustment'), 'Excessive example calculation box was removed');
    assert(!html.includes('₹10,000'), 'Hardcoded strike-through numbers were removed');
    assert(!html.includes('LOCKDOWN ENFORCED ON ALL ENDPOINTS'), 'Oversized red warning banner was replaced by clean indicator');

    console.log(`\n========================================================================`);
    console.log(` TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
    console.log(`========================================================================\n`);

    if (failed > 0) process.exit(1);
  } catch (err: any) {
    console.error('Render test error:', err.message);
    process.exit(1);
  }
}

runSettingsRedesignRenderTest();
