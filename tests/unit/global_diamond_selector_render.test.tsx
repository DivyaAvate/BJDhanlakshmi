import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DiamondScopeProvider } from '../../src/context/DiamondScopeContext';
import GlobalDiamondSelector from '../../src/components/admin/GlobalDiamondSelector';

// Mock localStorage for Node environment
if (typeof global.localStorage === 'undefined') {
  const store = new Map<string, string>();
  (global as any).localStorage = {
    getItem: (k: string) => store.get(k) || null,
    setItem: (k: string, v: string) => store.set(k, String(v)),
    removeItem: (k: string) => store.delete(k),
    clear: () => store.clear(),
  };
}

// Mock window for Node environment
if (typeof global.window === 'undefined') {
  (global as any).window = {};
}
(global as any).window.matchMedia = () => ({
  matches: false,
  addListener: () => {},
  removeListener: () => {},
});

function runSelectorRenderTest() {
  console.log('Testing GlobalDiamondSelector static markup rendering...');

  try {
    const html = renderToStaticMarkup(
      React.createElement(
        DiamondScopeProvider,
        null,
        React.createElement(GlobalDiamondSelector, null)
      )
    );

    // Verify select element exists with exact unique ID
    if (!html.includes('id="admin-global-diamond-selector"')) {
      throw new Error('Markup missing id="admin-global-diamond-selector"');
    }
    console.log('  [PASS] Selector has id="admin-global-diamond-selector"');

    // Verify label Scope:
    if (!html.includes('Scope:')) {
      throw new Error('Markup missing "Scope:" label');
    }
    console.log('  [PASS] Selector contains "Scope:" label');

    // Verify "All Diamonds" default option
    if (!html.includes('All Diamonds')) {
      throw new Error('Markup missing "All Diamonds" option');
    }
    console.log('  [PASS] Selector contains "All Diamonds" option');

    // Verify value="ALL" option
    if (!html.includes('value="ALL"')) {
      throw new Error('Markup missing value="ALL" option');
    }
    console.log('  [PASS] Default option value is "ALL"');

    // Verify corporate styling palette classes (#0B1F3A, #1557B0, #C79A3B, #F7F8FA)
    if (!html.includes('#0B1F3A') || !html.includes('#1557B0') || !html.includes('#C79A3B') || !html.includes('#F7F8FA')) {
      throw new Error('Markup missing corporate brand tokens');
    }
    console.log('  [PASS] Selector markup incorporates official corporate color tokens');

    // Verify refresh button exists
    if (!html.includes('title="Refresh Diamonds list from server"')) {
      throw new Error('Markup missing refresh button');
    }
    console.log('  [PASS] Refresh action button rendered');

    console.log('\n[ALL RENDER CHECKS PASSED SUCCESSFULLY]');
  } catch (err: any) {
    console.error('Render test failed:', err);
    process.exit(1);
  }
}

runSelectorRenderTest();
