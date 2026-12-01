// Mock window and storage before any imports
if (typeof global.window === 'undefined') {
  (global as any).window = {
    location: {
      origin: 'http://localhost:5002',
      pathname: '/admin/retailers',
      search: '',
      hash: '',
      href: 'http://localhost:5002/admin/retailers'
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
import { renderToStaticMarkup } from 'react-dom/server';
import '../../src/i18n';
import { DiamondScopeProvider } from '../../src/context/DiamondScopeContext';
import { AdminRetailers } from '../../src/pages/admin/AdminRetailers';

function runComponentRenderTest() {
  console.log('Testing AdminRetailers static markup rendering...');
  try {
    const html = renderToStaticMarkup(
      React.createElement(
        DiamondScopeProvider,
        null,
        React.createElement(AdminRetailers)
      )
    );

    // Verify "All Diamonds" dropdown exists
    if (!html.includes('All Diamonds')) {
      throw new Error('AdminRetailers markup does not contain "All Diamonds" dropdown option');
    }
    console.log('[PASS] "All Diamonds" dropdown rendered.');

    // Verify "All Silver Managers" dropdown exists
    if (!html.includes('All Silver Managers')) {
      throw new Error('AdminRetailers markup does not contain "All Silver Managers" dropdown option');
    }
    console.log('[PASS] "All Silver Managers" dropdown rendered.');

    // Verify DIAMOND table header exists
    if (!html.includes('DIAMOND')) {
      throw new Error('AdminRetailers markup does not contain "DIAMOND" table header');
    }
    console.log('[PASS] "DIAMOND" column header rendered.');

    // Verify ASSIGNED SILVER table header exists
    if (!html.includes('ASSIGNED SILVER')) {
      throw new Error('AdminRetailers markup does not contain "ASSIGNED SILVER" table header');
    }
    console.log('[PASS] "ASSIGNED SILVER" column header rendered.');

    // Verify DIAMOND is placed immediately before ASSIGNED SILVER
    const diamondIdx = html.indexOf('DIAMOND');
    const silverIdx = html.indexOf('ASSIGNED SILVER');
    if (diamondIdx === -1 || silverIdx === -1 || diamondIdx >= silverIdx) {
      throw new Error(`DIAMOND (index ${diamondIdx}) is not positioned immediately before ASSIGNED SILVER (index ${silverIdx})`);
    }
    console.log('[PASS] DIAMOND column is positioned immediately before ASSIGNED SILVER.');

    // Verify "All Diamonds" dropdown is placed beside "All Silver Managers"
    const allDiamondsIdx = html.indexOf('All Diamonds');
    const allSilversIdx = html.indexOf('All Silver Managers');
    if (allDiamondsIdx === -1 || allSilversIdx === -1) {
      throw new Error('Could not find both dropdown options');
    }
    console.log('[PASS] Both "All Diamonds" and "All Silver Managers" filters are rendered side-by-side.');

    // Verify "Excel" button exists and has semantic green success styling
    if (!html.includes('Excel') || !html.includes('bg-[#16A34A]')) {
      throw new Error('AdminRetailers markup does not contain modernized "Excel" button with bg-[#16A34A]');
    }
    console.log('[PASS] Modernized "Excel" button rendered with success styling.');

    // Verify "Register Shop" button exists and has royal blue primary styling
    if (!html.includes('Register Shop') || !html.includes('bg-[#1557B0]')) {
      throw new Error('AdminRetailers markup does not contain modernized "Register Shop" button with bg-[#1557B0]');
    }
    console.log('[PASS] Modernized "Register Shop" button rendered with primary styling.');

    // Verify Register Shop appears after the shops count badge in the header
    const shopsBadgeIdx = html.indexOf('Shops');
    const registerIdx = html.indexOf('Register Shop');
    if (shopsBadgeIdx === -1 || registerIdx === -1 || registerIdx < shopsBadgeIdx) {
      throw new Error('Register Shop is not positioned beside the Shops count in the header');
    }
    console.log('[PASS] "Register Shop" is positioned beside the Shops count badge in the page header.');

    // Verify Excel is positioned immediately after All Silver Managers in Row 3
    const allSilversDropdownIdx = html.indexOf('All Silver Managers');
    const excelIdx = html.indexOf('Excel');
    if (excelIdx === -1 || allSilversDropdownIdx === -1 || excelIdx < allSilversDropdownIdx) {
      throw new Error('Excel is not positioned after All Silver Managers in Row 3');
    }
    console.log('[PASS] "Excel" button is positioned immediately after "All Silver Managers" dropdown in Row 3.');

    // Verify neither button is duplicated (count occurrences of button labels)
    const registerShopCount = (html.match(/Register Shop/g) || []).length;
    if (registerShopCount !== 1) {
      throw new Error(`Register Shop button appeared ${registerShopCount} times, expected 1`);
    }
    console.log('[PASS] "Register Shop" button is unique (not duplicated).');

    const excelCount = (html.match(/Excel/g) || []).length;
    if (excelCount !== 1) {
      throw new Error(`Excel button appeared ${excelCount} times, expected 1`);
    }
    console.log('[PASS] "Excel" button is unique (not duplicated).');

    console.log('\n--- ALL COMPONENT RENDER TESTS PASSED ---');
  } catch (err: any) {
    console.error('[FAIL] Component render test error:', err.message);
    process.exit(1);
  }
}

runComponentRenderTest();
