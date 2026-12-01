import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ManualPaymentReviewModal from '../../src/components/payment/ManualPaymentReviewModal';

const mockRetailer = {
  id: 1234,
  shop_name: 'Test Retail Shop',
  owner_name: 'Test Owner',
  contact_no: '9876543210',
  email: 'test@example.com',
  city: 'Pune',
  district: 'Pune',
  state: 'Maharashtra',
  location_name: 'Camp',
  package_name: 'Gold Package',
  event_fees: 11000,
  total_payable: 12980,
  payment_method: 'MANUAL',
  transaction_id: 'UTR998877665544',
  payment_proof: '/uploads/payment_proofs/sample.jpg',
  created_at: '2026-10-10T10:00:00Z',
  payment_status: 'Pending',
  status: 'Pending'
};

function runModalRenderTests() {
  console.log('================================================================');
  console.log('MANUAL PAYMENT REVIEW MODAL COMPONENT RENDERING TEST');
  console.log('================================================================\n');

  // Test 1: BSM Reviewer - View Only (NO Approve or Reject actions)
  {
    const html = renderToStaticMarkup(
      React.createElement(ManualPaymentReviewModal, {
        isOpen: true,
        onClose: () => {},
        retailer: mockRetailer,
        reviewerRole: 'BSM',
        onSuccess: () => {}
      })
    );

    // Assert that Approve and Reject buttons are NOT rendered
    if (html.includes('Approve Payment')) {
      throw new Error('FAIL: "Approve Payment" button should NOT be rendered for BSM!');
    }
    if (html.includes('Reject Payment')) {
      throw new Error('FAIL: "Reject Payment" button should NOT be rendered for BSM!');
    }
    if (html.includes('Confirm Rejection')) {
      throw new Error('FAIL: "Confirm Rejection" should NOT be rendered for BSM!');
    }
    if (html.includes('Yes, Approve & Activate')) {
      throw new Error('FAIL: "Yes, Approve & Activate" should NOT be rendered for BSM!');
    }

    // Assert view-only notice is rendered
    if (!html.includes('View-only mode: Payment approval is restricted to Super Admin.')) {
      throw new Error('FAIL: Missing view-only disclaimer banner for BSM!');
    }

    // Assert UTR, payment proof, and shop details are still visible to BSM
    if (!html.includes('UTR998877665544')) {
      throw new Error('FAIL: BSM should be able to view UTR number!');
    }
    if (!html.includes('Test Retail Shop')) {
      throw new Error('FAIL: BSM should be able to view shop name!');
    }
    if (!html.includes('/uploads/payment_proofs/sample.jpg')) {
      throw new Error('FAIL: BSM should be able to view payment proof image URL!');
    }

    console.log('PASS: [BSM Mode] - Approve and Reject buttons are completely removed; view-only mode active.');
  }

  // Test 2: Admin Reviewer - Full Approval and Rejection Actions Rendered
  {
    const html = renderToStaticMarkup(
      React.createElement(ManualPaymentReviewModal, {
        isOpen: true,
        onClose: () => {},
        retailer: mockRetailer,
        reviewerRole: 'ADMIN',
        onApprove: async () => ({ success: true }),
        onReject: async () => ({ success: true }),
        onSuccess: () => {}
      })
    );

    // Assert Approve and Reject buttons ARE rendered for Admin
    if (!html.includes('Approve Payment')) {
      throw new Error('FAIL: "Approve Payment" button missing for Admin reviewer!');
    }
    if (!html.includes('Reject Payment')) {
      throw new Error('FAIL: "Reject Payment" button missing for Admin reviewer!');
    }
    if (html.includes('View-only mode: Payment approval is restricted to Super Admin.')) {
      throw new Error('FAIL: View-only banner should NOT be rendered for Admin!');
    }

    console.log('PASS: [Admin Mode] - Full Approve and Reject actions are properly rendered.');
  }

  console.log('\n================================================================');
  console.log('ALL MODAL RENDERING TESTS PASSED SUCCESSFULLY (2/2)');
  console.log('================================================================');
}

runModalRenderTests();
