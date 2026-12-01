import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ManualPaymentInstructions, PlatformPaymentSettings } from '../src/components/payment/ManualPaymentInstructions';
import { ManualPaymentDetailsModal } from '../src/components/payment/ManualPaymentDetailsModal';

const baseSettings: PlatformPaymentSettings = {
  id: 1,
  registration_payment_method: 'BOTH',
  beneficiary_name: 'DHANLAKSHMI MAHAEVENTS',
  bank_name: 'Indian Overseas Bank',
  account_number: '198602000006060',
  ifsc_code: 'IOBA0001986',
  branch_name: 'Shreepur',
  upi_id: '8983889883@iob',
  qr_code_string: 'upi://pay?pa=8983889883@iob&pn=DHANLAKSHMI%20MAHAEVENTS',
  qr_code_path: '/uploads/qr_codes/test_qr.png',
  status: 'Active',
  show_qr_code: true,
  show_upi_id: true
};

function runComponentTests() {
  console.log('================================================================');
  console.log('COMPONENT RENDERING TEST SUITE: 4-STATE VISIBILITY MATRIX');
  console.log('================================================================\n');

  // ===========================================================================
  // A. ManualPaymentInstructions
  // ===========================================================================
  console.log('>>> A. Testing ManualPaymentInstructions component...');

  // State 1: QR = ON, UPI = ON
  {
    const html = renderToStaticMarkup(
      React.createElement(ManualPaymentInstructions, {
        settings: { ...baseSettings, show_qr_code: true, show_upi_id: true }
      })
    );
    if (!html.includes('Scan to Pay via UPI')) throw new Error('State 1 Instructions: Missing QR scan label');
    if (!html.includes('8983889883@iob')) throw new Error('State 1 Instructions: Missing UPI ID');
    if (!html.includes('198602000006060')) throw new Error('State 1 Instructions: Missing Account number');
    if (!html.includes('Indian Overseas Bank')) throw new Error('State 1 Instructions: Missing Bank name');
    console.log('[PASS] ManualPaymentInstructions (QR=ON, UPI=ON): QR rendered, UPI rendered, Bank details intact.');
  }

  // State 2: QR = OFF, UPI = ON
  {
    const html = renderToStaticMarkup(
      React.createElement(ManualPaymentInstructions, {
        settings: { ...baseSettings, show_qr_code: false, show_upi_id: true }
      })
    );
    if (html.includes('Scan to Pay via UPI')) throw new Error('State 2 Instructions: QR scan label should NOT be rendered when show_qr_code=false');
    if (html.includes('/uploads/qr_codes/test_qr.png')) throw new Error('State 2 Instructions: QR image path should NOT be rendered');
    if (!html.includes('8983889883@iob')) throw new Error('State 2 Instructions: Missing UPI ID');
    if (!html.includes('198602000006060')) throw new Error('State 2 Instructions: Missing Account number');
    if (!html.includes('Indian Overseas Bank')) throw new Error('State 2 Instructions: Missing Bank name');
    console.log('[PASS] ManualPaymentInstructions (QR=OFF, UPI=ON): QR cleanly omitted, UPI rendered, Bank details intact.');
  }

  // State 3: QR = ON, UPI = OFF
  {
    const html = renderToStaticMarkup(
      React.createElement(ManualPaymentInstructions, {
        settings: { ...baseSettings, show_qr_code: true, show_upi_id: false }
      })
    );
    if (!html.includes('Scan to Pay via UPI')) throw new Error('State 3 Instructions: Missing QR scan label');
    if (html.includes('8983889883@iob')) throw new Error('State 3 Instructions: UPI ID should NOT be rendered when show_upi_id=false');
    if (!html.includes('198602000006060')) throw new Error('State 3 Instructions: Missing Account number');
    if (!html.includes('Indian Overseas Bank')) throw new Error('State 3 Instructions: Missing Bank name');
    console.log('[PASS] ManualPaymentInstructions (QR=ON, UPI=OFF): QR rendered, UPI cleanly omitted, Bank details intact.');
  }

  // State 4: QR = OFF, UPI = OFF
  {
    const html = renderToStaticMarkup(
      React.createElement(ManualPaymentInstructions, {
        settings: { ...baseSettings, show_qr_code: false, show_upi_id: false }
      })
    );
    if (html.includes('Scan to Pay via UPI')) throw new Error('State 4 Instructions: QR scan label should NOT be rendered');
    if (html.includes('8983889883@iob')) throw new Error('State 4 Instructions: UPI ID should NOT be rendered');
    if (!html.includes('198602000006060')) throw new Error('State 4 Instructions: Missing Account number');
    if (!html.includes('Indian Overseas Bank')) throw new Error('State 4 Instructions: Missing Bank name');
    if (!html.includes('IOBA0001986')) throw new Error('State 4 Instructions: Missing IFSC code');
    if (!html.includes('Shreepur')) throw new Error('State 4 Instructions: Missing Branch name');
    console.log('[PASS] ManualPaymentInstructions (QR=OFF, UPI=OFF): Both omitted, Bank details clean and full width.\n');
  }

  // ===========================================================================
  // B. ManualPaymentDetailsModal
  // ===========================================================================
  console.log('>>> B. Testing ManualPaymentDetailsModal component...');

  // State 1: QR = ON, UPI = ON
  {
    const html = renderToStaticMarkup(
      React.createElement(ManualPaymentDetailsModal, {
        isOpen: true,
        onClose: () => {},
        settings: { ...baseSettings, show_qr_code: true, show_upi_id: true }
      })
    );
    if (!html.includes('Scan QR to Pay')) throw new Error('State 1 Modal: Missing Scan QR card');
    if (!html.includes('8983889883@iob')) throw new Error('State 1 Modal: Missing UPI ID');
    if (!html.includes('198602000006060')) throw new Error('State 1 Modal: Missing Account number');
    if (!html.includes('Indian Overseas Bank')) throw new Error('State 1 Modal: Missing Bank name');
    console.log('[PASS] ManualPaymentDetailsModal (QR=ON, UPI=ON): QR Card rendered, UPI ID rendered, Bank details intact.');
  }

  // State 2: QR = OFF, UPI = ON
  {
    const html = renderToStaticMarkup(
      React.createElement(ManualPaymentDetailsModal, {
        isOpen: true,
        onClose: () => {},
        settings: { ...baseSettings, show_qr_code: false, show_upi_id: true }
      })
    );
    if (html.includes('Scan QR to Pay')) throw new Error('State 2 Modal: Scan QR card should NOT be rendered when show_qr_code=false');
    if (html.includes('/uploads/qr_codes/test_qr.png')) throw new Error('State 2 Modal: QR image path should NOT be rendered');
    if (!html.includes('8983889883@iob')) throw new Error('State 2 Modal: Missing UPI ID in bank table');
    if (!html.includes('198602000006060')) throw new Error('State 2 Modal: Missing Account number');
    console.log('[PASS] ManualPaymentDetailsModal (QR=OFF, UPI=ON): QR Card omitted, UPI ID rendered in table, Bank details intact.');
  }

  // State 3: QR = ON, UPI = OFF
  {
    const html = renderToStaticMarkup(
      React.createElement(ManualPaymentDetailsModal, {
        isOpen: true,
        onClose: () => {},
        settings: { ...baseSettings, show_qr_code: true, show_upi_id: false }
      })
    );
    if (!html.includes('Scan QR to Pay')) throw new Error('State 3 Modal: Missing Scan QR card');
    if (html.includes('8983889883@iob')) throw new Error('State 3 Modal: UPI ID should NOT be rendered when show_upi_id=false');
    if (!html.includes('198602000006060')) throw new Error('State 3 Modal: Missing Account number');
    console.log('[PASS] ManualPaymentDetailsModal (QR=ON, UPI=OFF): QR Card rendered, UPI ID omitted, Bank details intact.');
  }

  // State 4: QR = OFF, UPI = OFF
  {
    const html = renderToStaticMarkup(
      React.createElement(ManualPaymentDetailsModal, {
        isOpen: true,
        onClose: () => {},
        settings: { ...baseSettings, show_qr_code: false, show_upi_id: false }
      })
    );
    if (html.includes('Scan QR to Pay')) throw new Error('State 4 Modal: Scan QR card should NOT be rendered');
    if (html.includes('8983889883@iob')) throw new Error('State 4 Modal: UPI ID should NOT be rendered');
    if (!html.includes('198602000006060')) throw new Error('State 4 Modal: Missing Account number');
    if (!html.includes('Indian Overseas Bank')) throw new Error('State 4 Modal: Missing Bank name');
    if (!html.includes('IOBA0001986')) throw new Error('State 4 Modal: Missing IFSC code');
    if (!html.includes('Shreepur')) throw new Error('State 4 Modal: Missing Branch name');
    console.log('[PASS] ManualPaymentDetailsModal (QR=OFF, UPI=OFF): Both omitted, Bank table clean and prominent.\n');
  }

  console.log('================================================================');
  console.log('ALL COMPONENT RENDERING TESTS PASSED (100%)');
  console.log('================================================================\n');
}

runComponentTests();
