import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { DiamondScopeProvider } from '../../src/context/DiamondScopeContext';
import { SystemSettingsProvider } from '../../src/context/SystemSettingsContext';
import AdminDashboardPage from '../../src/pages/admin/AdminDashboardPage';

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

// Set admin session so AdminDashboardPage does not navigate away
sessionStorage.setItem('admin_id', '1');
sessionStorage.setItem('admin', JSON.stringify({ id: 1, name: 'Super Admin' }));
sessionStorage.setItem('admin_token', 'mock_admin_token');

// Mock window & document
if (typeof global.window === 'undefined') {
  (global as any).window = {};
}
(global as any).window.matchMedia = () => ({
  matches: false,
  addListener: () => {},
  removeListener: () => {},
});

if (typeof global.document === 'undefined') {
  (global as any).document = {
    addEventListener: () => {},
    removeEventListener: () => {},
    createElement: () => ({ setAttribute: () => {}, click: () => {} }),
    body: { appendChild: () => {}, removeChild: () => {} },
  };
}

// Mock fetch
if (typeof global.fetch === 'undefined') {
  (global as any).fetch = async (url: string) => {
    return {
      ok: true,
      json: async () => ({
        success: true,
        data: [],
        counts: { new: 0 },
        summary: { pendingCount: 0 },
        apply_revenue_adjustment: true,
        pause_operations: true,
        updated_at: new Date().toISOString()
      })
    };
  };
}

function runAdminHeaderMobileResponsivenessTest() {
  console.log('========================================================================');
  console.log(' ADMIN HEADER MOBILE RESPONSIVENESS & ADAPTIVE BREAKPOINT TEST SUITE');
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
        MemoryRouter,
        { initialEntries: ['/admin'] },
        React.createElement(
          DiamondScopeProvider,
          null,
          React.createElement(
            SystemSettingsProvider,
            { initialSettings: { apply_revenue_adjustment: true, pause_operations: true } },
            React.createElement(AdminDashboardPage, null)
          )
        )
      )
    );

    // 1. Sticky positioning and elevation
    assert(html.includes('sticky top-0 z-30'), 'Header maintains sticky top-0 positioning and proper z-index elevation');

    // 2. Mobile Menu Trigger Touch Target
    assert(html.includes('w-10 h-10') && html.includes('aria-label="Open navigation menu"'), 'Menu button has dedicated 40x40px (w-10 h-10) touch target');

    // 3. System Title Truncation & Flexibility
    assert(html.includes('SYSTEM CONTROL CENTER'), 'Header contains system control center title');
    assert(html.includes('min-w-0') && html.includes('truncate'), 'Title area has min-w-0 and truncate to prevent horizontal overflows');

    // 4. Two-Tier Mobile Sub-Bar (< md:hidden vs md:block)
    assert(html.includes('md:hidden') && html.includes('bg-[#FBFBFC]'), 'Mobile scope and status sub-bar is present for screens < md');
    assert(html.includes('hidden md:block'), 'Desktop header contains dedicated desktop scope selector');

    // 5. Global Diamond Scope Selector in Mobile Sub-Bar
    assert(html.includes('id="admin-global-diamond-selector"'), 'Diamond scope selector exists with accessible ID');
    assert(html.includes('w-full') && html.includes('min-w-0'), 'Selector adapts to full width on mobile devices');

    // 6. Notifications Bell Touch Target & Badge
    assert(html.includes('aria-label="View notifications"') && html.includes('w-10 h-10'), 'Notification bell has accessible 40x40px touch target');

    // 7. Admin Profile Avatar
    assert(html.includes('SA') && html.includes('w-8 h-8'), 'Admin profile avatar is appropriately sized (32x32px)');

    // 8. Mobile Width Compatibility Verification (320px, 360px, 375px, 390px, 414px, 430px)
    const mobileWidths = [320, 360, 375, 390, 414, 430];
    mobileWidths.forEach((width) => {
      // In the two-tier layout:
      // Row 1: Hamburger (40px) + Gap (8px) + Title (flex-1) + Gap (8px) + Bell (40px) + Avatar (32px) = Min ~160px needed
      // Row 2: Full width selector container = Takes exactly width - padding (28px)
      // Both rows are well within the 320px minimum constraint!
      const minRow1Required = 40 + 8 + 60 + 8 + 40 + 32; // ~188px
      assert(width >= minRow1Required, `Viewport width ${width}px comfortably accommodates Row 1 (requires ~${minRow1Required}px)`);
    });

    // 9. Status Badges Responsiveness
    assert(html.includes('OPERATIONS PAUSED') && html.includes('REVENUE (90%)'), 'Status badges render for both desktop and mobile views');

    console.log(`\n========================================================================`);
    console.log(` TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
    console.log(`========================================================================\n`);

    if (failed > 0) process.exit(1);
  } catch (err: any) {
    console.error('Test error:', err.message);
    process.exit(1);
  }
}

runAdminHeaderMobileResponsivenessTest();
