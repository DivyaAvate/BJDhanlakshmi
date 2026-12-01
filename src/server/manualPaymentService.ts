/**
 * ============================================================================
 * DHANLAKSHMI MAHAEVENTS
 * MANUAL RETAILER REGISTRATION & PAYMENT SERVICE
 * ============================================================================
 *
 * Provides backend foundation for:
 * 1. Platform manual payment settings (database-driven Bank & UPI QR details)
 * 2. Manual retailer registration submission (Public, BSM link, BSM portal, Admin)
 * 3. Secure payment proof validation & storage
 * 4. Atomic approval operation (Admin or owning BSM) with row locks & idempotency
 * 5. Rejection & Resubmission workflow
 * 6. Hardening against inconsistent states
 */

import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import { generateUniqueCouponCode } from './registrationPaymentService';
import { verifyBsmRegistrationToken } from './hierarchy/hierarchyAuth';
import { resolveHierarchyLineage } from './hierarchy/hierarchyService';
import { sanitizeMobileInput, isValidIndianMobile } from '../utils/mobileValidation';
import { getPersistentUploadsDir, getBundledUploadsDir } from './storageConfig';
import { validateRetailerAddress } from './addressValidationService';
import { getAuthoritativeActivePaymentSettings } from './zsmPaymentService';
import { getExpiryDateIST } from '../utils/timezone';

export interface ManualRegistrationPayload {
  shop_name: string;
  owner_name: string;
  contact_no: string;
  pin: string;
  package_id: number;
  location_id: number;
  transaction_id: string; // UTR number
  payment_proof: string;  // Safe relative URL
  bsm_id?: number | null;
  registrationRef?: string | null; // BSM referral token
  role?: string;
  category?: string;
  address?: string;
  city?: string;
  district?: string;
  taluka?: string;
  state?: string;
  country?: string;
  email?: string;
  gst_number?: string;
  referred_by?: string;
  aadhar_number?: string;
  pan_number?: string;
  aadhar_front_url?: string;
  aadhar_back_url?: string;
  terms_accepted?: boolean;
  termsAccepted?: boolean;
  agreement_accepted_at?: string;
  agreement_version?: string;
}

export interface ManualRegistrationResult {
  success: boolean;
  statusCode?: number;
  error?: string;
  message?: string;
  retailerId?: number;
  invoiceId?: number;
  status?: string;
  payment_status?: string;
  payment_method?: string;
  amount?: number;
}

export interface ApprovalResult {
  success: boolean;
  statusCode?: number;
  error?: string;
  message?: string;
  alreadyApproved?: boolean;
  couponsGenerated?: number;
  retailerId?: number;
  invoiceId?: number;
}

/**
 * Retrieve the current authoritative platform payment settings from database.
 * Never exposes passwords or internal API keys.
 */
export async function getActivePaymentSettings(pool: any) {
  const [rows]: any = await pool.query(
    `SELECT id, registration_payment_method, upi_id, beneficiary_name, bank_name, account_number, ifsc_code, branch_name, qr_code_string, qr_code_path, show_qr_code, show_upi_id, status
     FROM platform_payment_settings
     ORDER BY id ASC
     LIMIT 1`
  );

  if (!rows || rows.length === 0) {
    return null;
  }

  const s = rows[0];
  const registrationMethod = (s.registration_payment_method || 'BOTH').toUpperCase();
  const isManualActive = s.status === 'Active';

  return {
    id: s.id,
    registration_payment_method: registrationMethod,
    upi_id: s.upi_id,
    beneficiary_name: s.beneficiary_name,
    bank_name: s.bank_name,
    account_number: s.account_number,
    ifsc_code: s.ifsc_code,
    branch_name: s.branch_name,
    branch: s.branch_name,
    qr_code_string: s.qr_code_string,
    upi_uri: s.qr_code_string,
    qr_code_path: s.qr_code_path,
    qr_code_url: s.qr_code_path,
    show_qr_code: s.show_qr_code === null || s.show_qr_code === undefined ? true : Boolean(s.show_qr_code),
    show_upi_id: s.show_upi_id === null || s.show_upi_id === undefined ? true : Boolean(s.show_upi_id),
    status: s.status,
    manual_payment_available: isManualActive && (registrationMethod === 'MANUAL' || registrationMethod === 'BOTH'),
    razorpay_available: registrationMethod === 'RAZORPAY' || registrationMethod === 'BOTH'
  };
}

/**
 * Retrieve the current authoritative platform payment settings for Admin.
 */
export async function getAdminPaymentSettings(pool: any) {
  const settings = await getActivePaymentSettings(pool);
  if (!settings) {
    // Return standard default if table was empty
    return {
      registration_payment_method: 'BOTH',
      beneficiary_name: 'Dhanlakshmi Mahaevents',
      bank_name: 'Axis Bank',
      branch_name: 'Akluj',
      branch: 'Akluj',
      account_number: '926020029028853',
      ifsc_code: 'UTIB0001256',
      upi_id: '8983889883@axisbank',
      qr_code_string: 'upi://pay?pa=8983889883@axisbank&pn=Dhanlakshmi%20Mahaevents',
      upi_uri: 'upi://pay?pa=8983889883@axisbank&pn=Dhanlakshmi%20Mahaevents',
      qr_code_path: null,
      show_qr_code: true,
      show_upi_id: true,
      status: 'Active',
      manual_payment_available: true,
      razorpay_available: true
    };
  }
  return settings;
}

/**
 * Helper to validate and parse boolean-like visibility flags.
 */
export function parseVisibilityFlag(val: any, fieldName: string): { valid: boolean; value?: boolean; error?: string } {
  if (val === undefined) {
    return { valid: true };
  }
  if (typeof val === 'boolean') {
    return { valid: true, value: val };
  }
  if (val === 1 || val === '1' || val === 'true' || val === 'TRUE' || val === 'on' || val === 'ON') {
    return { valid: true, value: true };
  }
  if (val === 0 || val === '0' || val === 'false' || val === 'FALSE' || val === 'off' || val === 'OFF') {
    return { valid: true, value: false };
  }
  return {
    valid: false,
    error: `Invalid value for ${fieldName}. Allowed values: true, false, 1, 0, 'on', 'off'.`
  };
}

/**
 * Update independent visibility settings for QR Code and UPI ID.
 * STRICT INVARIANT: Updates the single authoritative row in-place.
 */
export async function updatePaymentVisibilitySettings(
  pool: any,
  payload: {
    show_qr_code?: any;
    show_upi_id?: any;
  }
): Promise<{ success: boolean; error?: string; settings?: any }> {
  if (payload.show_qr_code === undefined && payload.show_upi_id === undefined) {
    return {
      success: false,
      error: 'At least one visibility setting (show_qr_code or show_upi_id) must be provided.'
    };
  }

  const qrCheck = parseVisibilityFlag(payload.show_qr_code, 'show_qr_code');
  if (!qrCheck.valid) {
    return { success: false, error: qrCheck.error };
  }

  const upiCheck = parseVisibilityFlag(payload.show_upi_id, 'show_upi_id');
  if (!upiCheck.valid) {
    return { success: false, error: upiCheck.error };
  }

  const [existing]: any = await pool.query('SELECT id, show_qr_code, show_upi_id FROM platform_payment_settings ORDER BY id ASC LIMIT 1');
  if (existing.length === 0) {
    return { success: false, error: 'Platform payment settings not found.' };
  }

  const targetId = existing[0].id;
  const newQr = qrCheck.value !== undefined ? (qrCheck.value ? 1 : 0) : existing[0].show_qr_code;
  const newUpi = upiCheck.value !== undefined ? (upiCheck.value ? 1 : 0) : existing[0].show_upi_id;

  await pool.query(
    'UPDATE platform_payment_settings SET show_qr_code = ?, show_upi_id = ?, updated_at = NOW() WHERE id = ?',
    [newQr, newUpi, targetId]
  );

  const updated = await getActivePaymentSettings(pool);
  return { success: true, settings: updated };
}

/**
 * Update the platform registration payment method (RAZORPAY, MANUAL, BOTH).
 * STRICT INVARIANT: Updates the single authoritative row in-place.
 */
export async function updatePaymentMethodSetting(
  pool: any,
  method: 'RAZORPAY' | 'MANUAL' | 'BOTH'
): Promise<{ success: boolean; error?: string; settings?: any }> {
  const normalized = (method || '').trim().toUpperCase();
  if (!['RAZORPAY', 'MANUAL', 'BOTH'].includes(normalized)) {
    return {
      success: false,
      error: 'Invalid payment method setting. Allowed values: RAZORPAY, MANUAL, BOTH.'
    };
  }

  // Ensure single row exists, then update in-place
  const [existing]: any = await pool.query('SELECT id FROM platform_payment_settings ORDER BY id ASC LIMIT 1');
  if (existing.length === 0) {
    await pool.query(
      `INSERT INTO platform_payment_settings
        (id, registration_payment_method, upi_id, beneficiary_name, bank_name, account_number, ifsc_code, branch_name, qr_code_string, show_qr_code, show_upi_id, status)
       VALUES (1, ?, '8983889883@axisbank', 'Dhanlakshmi Mahaevents', 'Axis Bank', '926020029028853', 'UTIB0001256', 'Akluj', 'upi://pay?pa=8983889883@axisbank&pn=Dhanlakshmi%20Mahaevents', 1, 1, 'Active')`,
      [normalized]
    );
  } else {
    const targetId = existing[0].id;
    await pool.query(
      'UPDATE platform_payment_settings SET registration_payment_method = ?, updated_at = NOW() WHERE id = ?',
      [normalized, targetId]
    );
  }

  const updated = await getActivePaymentSettings(pool);
  return { success: true, settings: updated };
}

/**
 * Update the manual payment instructions, visibility, and status.
 * STRICT INVARIANT: Updates the single authoritative row in-place.
 */
export async function updateManualPaymentDetails(
  pool: any,
  payload: {
    beneficiary_name?: string;
    bank_name?: string;
    branch_name?: string;
    branch?: string;
    account_number?: string;
    ifsc_code?: string;
    upi_id?: string;
    upi_uri?: string | null;
    qr_code_string?: string | null;
    qr_code_path?: string | null;
    show_qr_code?: boolean | number | string;
    show_upi_id?: boolean | number | string;
    status?: 'Active' | 'Inactive';
  }
): Promise<{ success: boolean; error?: string; settings?: any }> {
  // Ensure single row exists or retrieve existing
  const [existing]: any = await pool.query('SELECT * FROM platform_payment_settings ORDER BY id ASC LIMIT 1');
  const curr = existing.length > 0 ? existing[0] : null;

  const beneficiaryName = payload.beneficiary_name !== undefined
    ? (payload.beneficiary_name || '').trim()
    : (curr ? curr.beneficiary_name : '');
  const bankName = payload.bank_name !== undefined
    ? (payload.bank_name || '').trim()
    : (curr ? curr.bank_name : '');
  const rawBranch = payload.branch_name !== undefined ? payload.branch_name : payload.branch;
  const branchName = rawBranch !== undefined
    ? (rawBranch || '').trim()
    : (curr ? curr.branch_name : '');
  const accountNumber = payload.account_number !== undefined
    ? (payload.account_number || '').trim()
    : (curr ? curr.account_number : '');
  const ifscCode = payload.ifsc_code !== undefined
    ? (payload.ifsc_code || '').trim().toUpperCase()
    : (curr ? curr.ifsc_code : '');
  const upiId = payload.upi_id !== undefined
    ? (payload.upi_id || '').trim()
    : (curr ? curr.upi_id : '');
  const status = payload.status !== undefined
    ? (payload.status === 'Inactive' ? 'Inactive' : 'Active')
    : (curr ? curr.status : 'Active');

  // Validate visibility flags if provided
  const qrCheck = parseVisibilityFlag(payload.show_qr_code, 'show_qr_code');
  if (!qrCheck.valid) {
    return { success: false, error: qrCheck.error };
  }
  const upiCheck = parseVisibilityFlag(payload.show_upi_id, 'show_upi_id');
  if (!upiCheck.valid) {
    return { success: false, error: upiCheck.error };
  }

  const showQrCode = qrCheck.value !== undefined
    ? (qrCheck.value ? 1 : 0)
    : (curr && curr.show_qr_code !== undefined && curr.show_qr_code !== null ? (curr.show_qr_code ? 1 : 0) : 1);

  const showUpiId = upiCheck.value !== undefined
    ? (upiCheck.value ? 1 : 0)
    : (curr && curr.show_upi_id !== undefined && curr.show_upi_id !== null ? (curr.show_upi_id ? 1 : 0) : 1);

  // Validation
  if (!beneficiaryName || beneficiaryName.length < 2 || beneficiaryName.length > 200) {
    return { success: false, error: 'Beneficiary Name is required (2 to 200 characters).' };
  }
  if (!bankName || bankName.length < 2 || bankName.length > 100) {
    return { success: false, error: 'Bank Name is required (2 to 100 characters).' };
  }
  if (branchName && branchName.length > 100) {
    return { success: false, error: 'Branch Name cannot exceed 100 characters.' };
  }
  if (!accountNumber || accountNumber.length < 6 || accountNumber.length > 35 || !/^[A-Za-z0-9]+$/.test(accountNumber)) {
    return { success: false, error: 'Valid Account Number is required (6 to 35 alphanumeric characters).' };
  }
  if (!ifscCode || !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifscCode)) {
    return { success: false, error: 'Valid 11-character Indian IFSC code is required (e.g. UTIB0001256).' };
  }
  if (!upiId || !/^[\w.\-_]{2,256}@[a-zA-Z]{2,64}$/.test(upiId)) {
    return { success: false, error: 'Valid UPI ID is required (e.g. name@bank).' };
  }

  // Generate UPI URI if not explicitly provided
  const rawUri = payload.upi_uri !== undefined
    ? payload.upi_uri
    : (payload.qr_code_string !== undefined ? payload.qr_code_string : (curr ? curr.qr_code_string : null));
  const qrString = (rawUri && rawUri.trim().length > 0)
    ? rawUri.trim()
    : `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(beneficiaryName)}`;

  const qrCodePath = payload.qr_code_path !== undefined
    ? (payload.qr_code_path ? payload.qr_code_path.trim() : null)
    : (curr ? curr.qr_code_path : null);

  if (!curr) {
    await pool.query(
      `INSERT INTO platform_payment_settings
        (id, registration_payment_method, beneficiary_name, bank_name, branch_name, account_number, ifsc_code, upi_id, qr_code_string, qr_code_path, show_qr_code, show_upi_id, status)
       VALUES (1, 'BOTH', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [beneficiaryName, bankName, branchName, accountNumber, ifscCode, upiId, qrString, qrCodePath, showQrCode, showUpiId, status]
    );
  } else {
    const targetId = curr.id;
    await pool.query(
      `UPDATE platform_payment_settings
       SET beneficiary_name = ?,
           bank_name = ?,
           branch_name = ?,
           account_number = ?,
           ifsc_code = ?,
           upi_id = ?,
           qr_code_string = ?,
           qr_code_path = ?,
           show_qr_code = ?,
           show_upi_id = ?,
           status = ?,
           updated_at = NOW()
       WHERE id = ?`,
      [beneficiaryName, bankName, branchName, accountNumber, ifscCode, upiId, qrString, qrCodePath, showQrCode, showUpiId, status, targetId]
    );

    // Safe replacement: Only after successful database update, clean up previous QR file if replaced
    const oldQrPath = curr.qr_code_path;
    if (oldQrPath && oldQrPath !== qrCodePath && typeof oldQrPath === 'string' && oldQrPath.startsWith('/uploads/qr_codes/')) {
      try {
        const oldFilename = path.basename(oldQrPath);
        // Only delete files matching the qr_* convention to avoid deleting unexpected files
        if (oldFilename.startsWith('qr_')) {
          const persistentOld = path.resolve(getPersistentUploadsDir(), 'qr_codes', oldFilename);
          if (fs.existsSync(persistentOld)) {
            fs.unlinkSync(persistentOld);
          }
          const bundledOld = path.resolve(getBundledUploadsDir(), 'qr_codes', oldFilename);
          if (fs.existsSync(bundledOld)) {
            fs.unlinkSync(bundledOld);
          }
        }
      } catch (cleanupErr) {
        console.warn('[Storage] Warning cleaning up replaced QR code:', cleanupErr);
      }
    }
  }

  const updated = await getActivePaymentSettings(pool);
  return { success: true, settings: updated };
}

/**
 * Validates payment proof file buffer using magic numbers and file size.
 * Allows ONLY JPEG, PNG, and PDF.
 */
export function validatePaymentProofFile(file: {
  buffer: Buffer;
  mimetype: string;
  originalname: string;
  size: number;
}): { valid: boolean; error?: string; extension?: string } {
  // Max file size: 5MB
  const MAX_SIZE = 5 * 1024 * 1024;
  if (file.size > MAX_SIZE) {
    return { valid: false, error: 'Payment proof file exceeds the maximum allowed size of 5 MB' };
  }

  const ext = path.extname(file.originalname).toLowerCase();
  const allowedExtensions = ['.jpg', '.jpeg', '.png', '.pdf'];
  if (!allowedExtensions.includes(ext)) {
    return { valid: false, error: 'Invalid file extension. Only JPG, PNG, and PDF files are allowed.' };
  }

  const allowedMimes = ['image/jpeg', 'image/png', 'application/pdf'];
  if (!allowedMimes.includes(file.mimetype.toLowerCase())) {
    return { valid: false, error: 'Invalid file MIME type. Only JPG, PNG, and PDF files are allowed.' };
  }

  // Magic bytes check
  const buf = file.buffer;
  if (buf.length < 4) {
    return { valid: false, error: 'Corrupted or empty file buffer' };
  }

  // JPEG: FF D8 FF
  const isJpeg = buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF;
  // PNG: 89 50 4E 47
  const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47;
  // PDF: 25 50 44 46 (%PDF)
  const isPdf = buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46;

  if (!isJpeg && !isPng && !isPdf) {
    return { valid: false, error: 'File content signature does not match allowed image or PDF format.' };
  }

  const normalizedExt = isJpeg ? '.jpg' : (isPng ? '.png' : '.pdf');
  return { valid: true, extension: normalizedExt };
}

/**
 * Dedicated Manual Retailer Registration Service.
 * Validates authoritative package price, BSM hierarchy ownership, and location assignment.
 * Creates:
 * - retailer: status = 'Pending', payment_status = 'Pending', payment_method = 'MANUAL'
 * - invoice: paid = 0.00, balance = grand_total
 * - manual_retailer_payments: payment_status = 'Pending'
 * Synchronizes transaction_id in both retailers and manual_retailer_payments.
 * Generates ZERO coupons at this stage.
 */
export async function createManualRetailerRegistration(
  pool: any,
  payload: ManualRegistrationPayload,
  options: {
    isAdmin?: boolean;
    adminUserId?: number;
    isBsm?: boolean;
    bsmUserId?: number;
  }
): Promise<ManualRegistrationResult> {
  const {
    shop_name, owner_name, contact_no, pin,
    package_id, location_id, transaction_id, payment_proof,
    bsm_id, registrationRef, role
  } = payload;

  // 0. Base platform settings fallback
  const activeSettings = await getActivePaymentSettings(pool);

  // 1. Basic validation
  if (!shop_name || !owner_name || !contact_no || !pin) {
    return {
      success: false,
      statusCode: 400,
      error: 'Missing required shop registration details (Shop Name, Owner Name, Contact No, PIN).'
    };
  }

  // Mandatory Agreement Acceptance Check (Server-side validation)
  if (!options.isAdmin && !options.isBsm) {
    if (!payload.terms_accepted && !payload.termsAccepted) {
      return {
        success: false,
        statusCode: 400,
        error: 'You must review and accept the official Retailer Registration Agreement before proceeding.'
      };
    }
  }

  const cleanContact = sanitizeMobileInput(String(contact_no || ''));
  if (!contact_no || typeof contact_no !== 'string' || !isValidIndianMobile(cleanContact)) {
    return {
      success: false,
      statusCode: 400,
      error: 'Contact number must be a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.'
    };
  }

  // 2. Transaction ID (UTR) and Payment Proof validation
  const sanitizedUtr = (transaction_id || '').trim();
  if (!sanitizedUtr) {
    return {
      success: false,
      statusCode: 400,
      error: 'Transaction ID / UTR number is mandatory for manual payment registration.'
    };
  }

  const sanitizedProof = (payment_proof || '').trim();
  if (!sanitizedProof) {
    return {
      success: false,
      statusCode: 400,
      error: 'Payment proof is mandatory for manual payment registration.'
    };
  }

  // Address validation (Street address, State, District, and parent-child hierarchy)
  const addressVal = await validateRetailerAddress({
    address: payload.address,
    state: payload.state,
    district: payload.district,
    taluka: payload.taluka,
    city: payload.city,
    country: payload.country,
  });

  if (!addressVal.valid) {
    return {
      success: false,
      statusCode: 400,
      error: addressVal.error || 'Invalid address details provided.'
    };
  }

  const validatedAddr = addressVal.sanitizedAddress!;

  // 3. Mobile uniqueness check
  const [existingRetailer]: any = await pool.query(
    'SELECT id FROM retailers WHERE contact_no = ?',
    [cleanContact]
  );
  if (existingRetailer && existingRetailer.length > 0) {
    return {
      success: false,
      statusCode: 400,
      error: 'This mobile number is already registered by another retailer.'
    };
  }

  // 4. Server-authoritative package pricing
  if (!package_id) {
    return {
      success: false,
      statusCode: 400,
      error: 'Please select an active event package for shop registration.'
    };
  }

  const [pkgRows]: any = await pool.query(
    'SELECT * FROM event_packages WHERE id = ?',
    [package_id]
  );
  if (!pkgRows || pkgRows.length === 0) {
    return {
      success: false,
      statusCode: 400,
      error: 'Selected event package does not exist.'
    };
  }

  const selectedPkg = pkgRows[0];
  if (selectedPkg.status !== 'Active') {
    return {
      success: false,
      statusCode: 400,
      error: 'Selected event package is currently inactive.'
    };
  }

  const baseFee = Number(selectedPkg.registration_base_fee);
  const gstRate = selectedPkg.gst_applicable ? Number(selectedPkg.gst_rate) : 0;
  const gstAmount = Math.round((baseFee * gstRate) / 100);
  const grandTotal = baseFee + gstAmount;
  const isUnlimited = Boolean(selectedPkg.is_unlimited_coupons);
  const couponCount = isUnlimited
    ? (selectedPkg.coupon_count > 0 ? selectedPkg.coupon_count : 3333)
    : Number(selectedPkg.coupon_count);

  // 5. Authoritative BSM Derivation & Validation
  let finalBsmId: number | null = null;
  let flowType: 'NORMAL' | 'BSM_LINK' | 'ADMIN' = 'NORMAL';

  if (options.isBsm && options.bsmUserId) {
    flowType = 'BSM_LINK';
    const targetBsmId = Number(options.bsmUserId);
    const [bsmRows]: any = await pool.query(
      'SELECT id, name, role, status FROM hierarchy_users WHERE id = ?',
      [targetBsmId]
    );

    if (!bsmRows || bsmRows.length === 0 || bsmRows[0].role !== 'BSM') {
      return {
        success: false,
        statusCode: 400,
        error: 'Invalid Silver associated with this session.'
      };
    }

    if (bsmRows[0].status !== 'Active') {
      return {
        success: false,
        statusCode: 400,
        error: 'Shop registration is currently unavailable for this Silver (Silver is inactive/suspended).'
      };
    }

    // STRICT: BSM ID comes exclusively from the authenticated session; client bsm_id is ignored
    finalBsmId = targetBsmId;

  } else if (registrationRef) {
    flowType = 'BSM_LINK';
    const tokenVerification = verifyBsmRegistrationToken(registrationRef);
    if (!tokenVerification.valid || !tokenVerification.bsmId) {
      return {
        success: false,
        statusCode: 400,
        error: tokenVerification.error || 'Invalid shop registration link.'
      };
    }

    const resolvedBsmId = tokenVerification.bsmId;
    const [bsmRows]: any = await pool.query(
      'SELECT id, name, role, status FROM hierarchy_users WHERE id = ?',
      [resolvedBsmId]
    );

    if (!bsmRows || bsmRows.length === 0 || bsmRows[0].role !== 'BSM') {
      return {
        success: false,
        statusCode: 400,
        error: 'Invalid Silver associated with this registration link.'
      };
    }

    if (bsmRows[0].status !== 'Active') {
      return {
        success: false,
        statusCode: 400,
        error: 'Shop registration is currently unavailable for this Silver (Silver is inactive/suspended).'
      };
    }

    finalBsmId = resolvedBsmId;

  } else if (options.isAdmin) {
    flowType = 'ADMIN';
    if (!bsm_id) {
      return {
        success: false,
        statusCode: 400,
        error: 'Shop registration requires an active Silver.'
      };
    }

    const targetBsmId = Number(bsm_id);
    const [bsmRows]: any = await pool.query(
      'SELECT id, name, role, status FROM hierarchy_users WHERE id = ?',
      [targetBsmId]
    );

    if (!bsmRows || bsmRows.length === 0 || bsmRows[0].role !== 'BSM' || bsmRows[0].status !== 'Active') {
      return {
        success: false,
        statusCode: 400,
        error: 'Invalid or inactive Silver selected.'
      };
    }

    finalBsmId = targetBsmId;

  } else {
    // Normal / Public Registration
    flowType = 'NORMAL';
    if (!bsm_id) {
      return {
        success: false,
        statusCode: 400,
        error: 'Please select an active Silver to register your shop under.'
      };
    }

    const targetBsmId = Number(bsm_id);
    const [bsmRows]: any = await pool.query(
      'SELECT id, name, role, status FROM hierarchy_users WHERE id = ?',
      [targetBsmId]
    );

    if (!bsmRows || bsmRows.length === 0 || bsmRows[0].role !== 'BSM') {
      return {
        success: false,
        statusCode: 400,
        error: 'Selected hierarchy user is not a valid Silver.'
      };
    }

    if (bsmRows[0].status !== 'Active') {
      return {
        success: false,
        statusCode: 400,
        error: 'Selected Silver is currently inactive or suspended. Please choose another active Silver.'
      };
    }

    finalBsmId = targetBsmId;
  }

  // 6. Mandatory Location Validation & Authoritative BSM Assignment Check
  if (!location_id) {
    return {
      success: false,
      statusCode: 400,
      error: 'Location is mandatory for shop registration.'
    };
  }

  const locId = Number(location_id);
  if (isNaN(locId) || locId <= 0) {
    return {
      success: false,
      statusCode: 400,
      error: 'Invalid location selected.'
    };
  }

  const [locRows]: any = await pool.query(
    'SELECT id, location_name, status FROM locations WHERE id = ?',
    [locId]
  );

  if (!locRows || locRows.length === 0 || locRows[0].status !== 'active') {
    return {
      success: false,
      statusCode: 400,
      error: 'Selected location does not exist or is inactive.'
    };
  }

  const [bsmLocRows]: any = await pool.query(
    'SELECT id FROM bsm_locations WHERE bsm_id = ? AND location_id = ?',
    [finalBsmId, locId]
  );

  if (!bsmLocRows || bsmLocRows.length === 0) {
    return {
      success: false,
      statusCode: 400,
      error: 'Selected location is not assigned to this Silver.'
    };
  }

  // 6b. Enforce Authoritative Territory Manual Payment Mode
  const authoritativeSettings = await getAuthoritativeActivePaymentSettings(pool, {
    bsm_id: finalBsmId,
    location_id: locId,
    ref: registrationRef
  });

  const effectiveSettings = authoritativeSettings || activeSettings;
  if (effectiveSettings && !effectiveSettings.manual_payment_available) {
    return {
      success: false,
      statusCode: 400,
      error: authoritativeSettings?.is_zsm_scoped
        ? 'Manual payment registration is currently disabled for this territory.'
        : 'Manual payment registration is currently disabled.'
    };
  }

  // 7. Atomic Database Transaction
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const retailerRefId = role === 'Reseller'
      ? `REF-${Math.floor(100000 + Math.random() * 900000)}`
      : null;

    let hasAgreementCols = false;
    try {
      const [colCheck]: any = await connection.query(
        `SELECT COUNT(*) as cnt FROM information_schema.COLUMNS 
         WHERE table_schema = DATABASE() AND table_name = 'retailers' AND column_name = 'agreement_accepted_at'`
      );
      hasAgreementCols = colCheck && colCheck[0] && colCheck[0].cnt > 0;
    } catch {
      hasAgreementCols = false;
    }

    // Insert Retailer (Pending, Pending, MANUAL)
    // Synchronize both retailers.transaction_id and manual_retailer_payments.transaction_id
    const [retResult]: any = hasAgreementCols
      ? await connection.query(
          `INSERT INTO retailers
            (shop_name, address, owner_name, contact_no, pin, status, category, gst_number,
             email, city, state, district, taluka, country, event_fees, gst_amount, total_payable,
             coupon_limit, unlimited_coupons, coupon_type, package_id, role, referred_by,
             aadhar_number, pan_number, payment_proof, transaction_id, payment_method,
             payment_status, retailer_ref_id, aadhar_front_url, aadhar_back_url, bsm_id, location_id,
             agreement_accepted_at, agreement_version)
           VALUES
            (?, ?, ?, ?, ?, 'Pending', ?, ?,
             ?, ?, ?, ?, ?, ?, ?, ?, ?,
             ?, ?, ?, ?, COALESCE(?, 'Retailer'), ?,
             ?, ?, ?, ?, 'MANUAL',
             'Pending', ?, ?, ?, ?, ?, ?, ?)`,
          [
            shop_name, validatedAddr.address, owner_name, cleanContact, pin,
            payload.category || null, payload.gst_number || null, payload.email || null,
            validatedAddr.city || null, validatedAddr.state || null, validatedAddr.district || null,
            validatedAddr.taluka || null, validatedAddr.country || 'India', baseFee, gstAmount, grandTotal,
            couponCount, isUnlimited ? 1 : 0, isUnlimited ? 'Unlimited' : 'Standard',
            selectedPkg.id, role || 'Retailer', payload.referred_by || null,
            payload.aadhar_number || null, payload.pan_number || null,
            sanitizedProof, sanitizedUtr,
            retailerRefId, payload.aadhar_front_url || null, payload.aadhar_back_url || null,
            finalBsmId, locId,
            payload.agreement_accepted_at ? new Date(payload.agreement_accepted_at) : new Date(),
            payload.agreement_version || '2026_MAHAEVENTS_V1'
          ]
        )
      : await connection.query(
          `INSERT INTO retailers
            (shop_name, address, owner_name, contact_no, pin, status, category, gst_number,
             email, city, state, district, taluka, country, event_fees, gst_amount, total_payable,
             coupon_limit, unlimited_coupons, coupon_type, package_id, role, referred_by,
             aadhar_number, pan_number, payment_proof, transaction_id, payment_method,
             payment_status, retailer_ref_id, aadhar_front_url, aadhar_back_url, bsm_id, location_id)
           VALUES
            (?, ?, ?, ?, ?, 'Pending', ?, ?,
             ?, ?, ?, ?, ?, ?, ?, ?, ?,
             ?, ?, ?, ?, COALESCE(?, 'Retailer'), ?,
             ?, ?, ?, ?, 'MANUAL',
             'Pending', ?, ?, ?, ?, ?)`,
          [
            shop_name, validatedAddr.address, owner_name, cleanContact, pin,
            payload.category || null, payload.gst_number || null, payload.email || null,
            validatedAddr.city || null, validatedAddr.state || null, validatedAddr.district || null,
            validatedAddr.taluka || null, validatedAddr.country || 'India', baseFee, gstAmount, grandTotal,
            couponCount, isUnlimited ? 1 : 0, isUnlimited ? 'Unlimited' : 'Standard',
            selectedPkg.id, role || 'Retailer', payload.referred_by || null,
            payload.aadhar_number || null, payload.pan_number || null,
            sanitizedProof, sanitizedUtr,
            retailerRefId, payload.aadhar_front_url || null, payload.aadhar_back_url || null,
            finalBsmId, locId
          ]
        );

    const retailerId = retResult.insertId;

    // Insert Unpaid Invoice (paid = 0.00, balance = grandTotal)
    const invoiceNo = `INV-MAN-${Date.now().toString().slice(-6)}`;
    const invoiceQty = isUnlimited ? 999999 : (couponCount > 0 ? couponCount : 1);

    const [invResult]: any = await connection.query(
      `INSERT INTO invoices
        (invoice_no, retailer_id, date, qty, amount, total_amount, gst, grand_total, paid, balance, package_id)
       VALUES (?, ?, NOW(), ?, ?, ?, ?, ?, 0.00, ?, ?)`,
      [
        invoiceNo, retailerId, invoiceQty, baseFee, baseFee,
        gstAmount, grandTotal, grandTotal, selectedPkg.id
      ]
    );

    const invoiceId = invResult.insertId;

    // Insert Authoritative Manual Retailer Payment record with historical platform instructions snapshot
    await connection.query(
      `INSERT INTO manual_retailer_payments
        (retailer_id, transaction_id, payment_proof, amount, payment_status, submitted_at,
         bank_name_snapshot, account_number_snapshot, ifsc_code_snapshot, upi_id_snapshot, payment_settings_id)
       VALUES (?, ?, ?, ?, 'Pending', NOW(), ?, ?, ?, ?, ?)`,
      [
        retailerId,
        sanitizedUtr,
        sanitizedProof,
        grandTotal,
        (authoritativeSettings || activeSettings)?.bank_name || null,
        (authoritativeSettings || activeSettings)?.account_number || null,
        (authoritativeSettings || activeSettings)?.ifsc_code || null,
        (authoritativeSettings || activeSettings)?.upi_id || null,
        (authoritativeSettings || activeSettings)?.id || null
      ]
    );

    // Record Shop Registration Audit Event in shop_assignment_audits
    const performedByType = flowType === 'ADMIN' ? 'ADMIN' : 'HIERARCHY';
    const performedById = flowType === 'ADMIN' ? (options.adminUserId || 1) : Number(finalBsmId);
    await connection.query(
      `INSERT INTO shop_assignment_audits
        (retailer_id, previous_bsm_id, new_bsm_id, performed_by_type, performed_by_id, action)
       VALUES (?, NULL, ?, ?, ?, 'REGISTER')`,
      [retailerId, finalBsmId, performedByType, performedById]
    );

    await connection.commit();

    return {
      success: true,
      retailerId,
      invoiceId,
      status: 'Pending',
      payment_status: 'Pending',
      payment_method: 'MANUAL',
      amount: grandTotal,
      message: 'Shop registration submitted with manual payment proof. Awaiting approval.'
    };
  } catch (err: any) {
    await connection.rollback();
    console.error('createManualRetailerRegistration error:', err);
    return {
      success: false,
      statusCode: 500,
      error: 'Failed to complete manual registration. ' + (err.message || '')
    };
  } finally {
    connection.release();
  }
}

export interface AuthoritativeInvoice {
  id: number;
  invoice_no: string;
  grand_total: number;
  paid: number;
  balance: number;
  package_id?: number | null;
}

/**
 * Finds the authoritative registration invoice for a given retailer and registration payment.
 * Applies strict priority order per business rules:
 * A. Existing unpaid/pending registration invoice (balance > 0 OR paid < grand_total, excluding coupon purchases)
 * B. Registration invoice matching package_id (excluding coupon purchases)
 * C. Registration invoice with explicit registration prefixes (INV-MAN-* or INV-REG-*)
 * D. Other non-coupon invoice ONLY if it matches the registration fee / grand total
 * 
 * Never binds to a coupon purchase invoice (INV-CPN-*) or an arbitrary historical invoice.
 * Returns null if no authoritative registration invoice is found, triggering exactly ONE new invoice creation.
 */
export async function findAuthoritativeRegistrationInvoice(
  executor: any,
  retailerId: number,
  packageId?: number | null,
  expectedFee?: number | null,
  expectedGrandTotal?: number | null
): Promise<AuthoritativeInvoice | null> {
  // A. Existing unpaid / pending registration invoice
  const [unpaidRows]: any = await executor.query(
    `SELECT id, invoice_no, grand_total, paid, balance, package_id
     FROM invoices
     WHERE retailer_id = ?
       AND (invoice_no NOT LIKE 'INV-CPN-%' OR invoice_no IS NULL)
       AND (balance > 0 OR paid < grand_total)
     ORDER BY id ASC
     LIMIT 1`,
    [retailerId]
  );
  if (unpaidRows && unpaidRows.length > 0) {
    return unpaidRows[0];
  }

  // B. Existing registration invoice matching package_id
  if (packageId) {
    const [pkgRows]: any = await executor.query(
      `SELECT id, invoice_no, grand_total, paid, balance, package_id
       FROM invoices
       WHERE retailer_id = ?
         AND package_id = ?
         AND (invoice_no NOT LIKE 'INV-CPN-%' OR invoice_no IS NULL)
       ORDER BY id ASC
       LIMIT 1`,
      [retailerId, packageId]
    );
    if (pkgRows && pkgRows.length > 0) {
      return pkgRows[0];
    }
  }

  // C. Explicit registration invoice prefixes (INV-MAN-* or INV-REG-*)
  const [prefRows]: any = await executor.query(
    `SELECT id, invoice_no, grand_total, paid, balance, package_id
     FROM invoices
     WHERE retailer_id = ?
       AND (invoice_no LIKE 'INV-MAN-%' OR invoice_no LIKE 'INV-REG-%')
     ORDER BY id ASC
     LIMIT 1`,
    [retailerId]
  );
  if (prefRows && prefRows.length > 0) {
    return prefRows[0];
  }

  // D. Other non-coupon invoice ONLY if it matches the registration fee / grand total
  if (expectedFee != null || expectedGrandTotal != null) {
    const feeFilter: string[] = [];
    const params: any[] = [retailerId];
    if (expectedFee != null) {
      feeFilter.push('amount = ?');
      params.push(expectedFee);
    }
    if (expectedGrandTotal != null) {
      feeFilter.push('grand_total = ?');
      params.push(expectedGrandTotal);
    }
    const [matchingRows]: any = await executor.query(
      `SELECT id, invoice_no, grand_total, paid, balance, package_id
       FROM invoices
       WHERE retailer_id = ?
         AND (invoice_no NOT LIKE 'INV-CPN-%' OR invoice_no IS NULL)
         AND (${feeFilter.join(' OR ')})
       ORDER BY id ASC
       LIMIT 1`,
      params
    );
    if (matchingRows && matchingRows.length > 0) {
      return matchingRows[0];
    }
  }

  // No arbitrary historical invoice fallback. Return null so exactly ONE new invoice is created.
  return null;
}

/**
 * Single Unified Manual Payment Approval Operation.
 * Concurrency-safe and idempotent.
 *
 * Rules:
 * - ADMIN: authorized to approve any pending manual payment.
 * - BSM: authorized to approve ONLY retailers where retailer.bsm_id == reviewerId.
 * - Atomically locks retailer and payment record using SELECT FOR UPDATE.
 * - Reuses EXISTING production coupon generator: generateUniqueCouponCode().
 * - If coupons already exist (e.g. concurrent or duplicate approval), returns idempotent success.
 * - Marks manual payment Paid, retailer Active + Paid, invoice fully paid, generates coupons.
 */
export async function approveManualRetailerPayment(
  pool: any,
  params: {
    retailerId: number;
    reviewerId: number;
    reviewerRole: 'ADMIN';
  }
): Promise<ApprovalResult> {
  const { retailerId, reviewerId, reviewerRole } = params;

  if (!retailerId || isNaN(retailerId) || retailerId <= 0) {
    return { success: false, statusCode: 400, error: 'Valid retailer ID is required.' };
  }

  // 1. Strict Service-Level Authorization Check: ADMIN ONLY
  if (reviewerRole !== 'ADMIN') {
    return {
      success: false,
      statusCode: 403,
      error: 'Access denied: Only Admin is authorized to review and approve manual payments.'
    };
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // Verify reviewer exists in admins table
    const [adminRows]: any = await connection.query(
      'SELECT id, username, name FROM admins WHERE id = ?',
      [reviewerId]
    );
    if (!adminRows || adminRows.length === 0) {
      await connection.rollback();
      return {
        success: false,
        statusCode: 403,
        error: 'Access denied: Admin reviewer account not found.'
      };
    }

    // 2. Lock retailer record for update
    const [retRows]: any = await connection.query(
      'SELECT * FROM retailers WHERE id = ? FOR UPDATE',
      [retailerId]
    );

    if (!retRows || retRows.length === 0) {
      await connection.rollback();
      return { success: false, statusCode: 404, error: 'Retailer not found.' };
    }

    const retailer = retRows[0];

    // 3. Lock manual payment record for update
    const [pmtRows]: any = await connection.query(
      'SELECT * FROM manual_retailer_payments WHERE retailer_id = ? ORDER BY id DESC LIMIT 1 FOR UPDATE',
      [retailerId]
    );

    // 4. Concurrency / Idempotency Check:
    // If retailer is already Active and Paid, check if coupons already exist
    if (retailer.status === 'Active' && retailer.payment_status === 'Paid') {
      const [couponRows]: any = await connection.query(
        'SELECT COUNT(*) as cnt FROM coupons WHERE retailer_id = ?',
        [retailerId]
      );
      if (couponRows && couponRows[0].cnt > 0) {
        await connection.commit();
        return {
          success: true,
          alreadyApproved: true,
          couponsGenerated: couponRows[0].cnt,
          retailerId,
          message: 'Retailer payment is already approved and coupons are generated.'
        };
      }
    }

    if (!pmtRows || pmtRows.length === 0) {
      await connection.rollback();
      return {
        success: false,
        statusCode: 400,
        error: 'No manual payment record found for this retailer.'
      };
    }

    const manualPayment = pmtRows[0];

    if (manualPayment.payment_status !== 'Pending') {
      await connection.rollback();
      return {
        success: false,
        statusCode: 400,
        error: `Cannot approve payment. Current payment status is ${manualPayment.payment_status}.`
      };
    }

    if (!manualPayment.transaction_id || !manualPayment.payment_proof) {
      await connection.rollback();
      return {
        success: false,
        statusCode: 400,
        error: 'Cannot approve payment without Transaction ID (UTR) and Payment Proof.'
      };
    }

    // 5. Server-authoritative package pricing & coupon allocation
    let pkg = null;
    if (retailer.package_id) {
      const [pkgRows]: any = await connection.query(
        'SELECT * FROM event_packages WHERE id = ?',
        [retailer.package_id]
      );
      if (pkgRows && pkgRows.length > 0) pkg = pkgRows[0];
    }

    // Legacy fallback for historical records where package_id is null
    if (!pkg && retailer.event_fees) {
      const [pkgRows]: any = await connection.query(
        'SELECT * FROM event_packages WHERE registration_base_fee = ? LIMIT 1',
        [retailer.event_fees]
      );
      if (pkgRows && pkgRows.length > 0) pkg = pkgRows[0];
    }

    const fee = pkg ? Number(pkg.registration_base_fee) : Number(retailer.event_fees || 0);
    const gstRate = pkg ? (pkg.gst_applicable ? Number(pkg.gst_rate) : 0) : 18;
    const gst = Math.round((fee * gstRate) / 100);
    const grandTotal = fee + gst;
    const isUnlimited = pkg ? Boolean(pkg.is_unlimited_coupons) : (fee >= 200000);
    const couponCount = pkg
      ? (isUnlimited ? (pkg.coupon_count > 0 ? pkg.coupon_count : 3333) : Number(pkg.coupon_count))
      : (fee === 11000 ? 40 : fee === 21000 ? 105 : fee === 51000 ? 340 : fee === 100000 ? 1000 : fee === 150000 ? 2000 : fee >= 200000 ? 3333 : Math.floor(fee / 200));

    // 6. Update manual payment record -> Paid
    await connection.query(
      `UPDATE manual_retailer_payments
       SET payment_status = 'Paid', reviewed_by = ?, reviewed_by_role = ?, reviewed_at = NOW()
       WHERE id = ?`,
      [reviewerId, reviewerRole, manualPayment.id]
    );

    // 7. Update retailer -> Active and Paid
    await connection.query(
      `UPDATE retailers
       SET status = 'Active', payment_status = 'Paid'
       WHERE id = ?`,
      [retailerId]
    );

    // 8. Find authoritative registration invoice and mark Paid (or create exactly ONE if missing)
    const existingInv = await findAuthoritativeRegistrationInvoice(
      connection,
      retailerId,
      pkg ? pkg.id : retailer.package_id,
      fee,
      grandTotal
    );

    let invoiceId = 0;
    let invoiceNo = '';

    if (existingInv) {
      invoiceId = existingInv.id;
      invoiceNo = existingInv.invoice_no;
      await connection.query(
        'UPDATE invoices SET paid = grand_total, balance = 0.00, date = NOW() WHERE id = ?',
        [invoiceId]
      );
    } else {
      invoiceNo = `INV-PMT-${Date.now().toString().slice(-6)}`;
      const invoiceQty = isUnlimited ? 999999 : (couponCount > 0 ? couponCount : 1);
      const [newInv]: any = await connection.query(
        `INSERT INTO invoices
          (invoice_no, retailer_id, date, qty, amount, total_amount, gst, grand_total, paid, balance, package_id)
         VALUES (?, ?, NOW(), ?, ?, ?, ?, ?, ?, 0.00, ?)`,
        [invoiceNo, retailerId, invoiceQty, fee, fee, gst, grandTotal, grandTotal, pkg ? pkg.id : null]
      );
      invoiceId = newInv.insertId;
    }

    // 9. Generate Unique Lucky Draw Coupons using EXISTING production coupon generator
    let couponsGenerated = 0;
    if (couponCount > 0) {
      // Check existing coupons for idempotency
      const [existingCoupons]: any = await connection.query(
        'SELECT COUNT(*) as cnt FROM coupons WHERE retailer_id = ?',
        [retailerId]
      );

      if (!existingCoupons || existingCoupons[0].cnt === 0) {
        const retailerLocId = retailer.location_id || null;
        const lineage = await resolveHierarchyLineage(connection, retailer.bsm_id);
        const expiry = getExpiryDateIST(1);

        const couponsToInsert = [];
        const batchSet = new Set<string>();
        for (let i = 0; i < couponCount; i++) {
          const code = await generateUniqueCouponCode(connection, batchSet);
          // Columns: id, serial_no, expiry, prize, status, invoice_id, retailer_id, location_id, bsm_id, zsm_id, rsm_id, asm_id
          couponsToInsert.push([
            code,
            code,
            expiry,
            'Standard',
            'Generated',
            invoiceId,
            retailerId,
            retailerLocId,
            lineage.bsm_id,
            lineage.zsm_id,
            lineage.rsm_id,
            lineage.asm_id
          ]);
        }

        if (couponsToInsert.length > 0) {
          await connection.query(
            `INSERT INTO coupons (id, serial_no, expiry, prize, status, invoice_id, retailer_id, location_id, bsm_id, zsm_id, rsm_id, asm_id) VALUES ?`,
            [couponsToInsert]
          );
          couponsGenerated = couponsToInsert.length;
        }
      } else {
        couponsGenerated = existingCoupons[0].cnt;
      }
    }

    // 10. MLM Commission Logic (If Referred)
    if (retailer.referred_by && fee > 0) {
      // Check if commissions already created for this invoice
      const [commRows]: any = await connection.query(
        'SELECT id FROM commissions WHERE retailer_id = ? AND invoice_no = ?',
        [retailerId, invoiceNo]
      );

      if (!commRows || commRows.length === 0) {
        let currentRef = retailer.referred_by;
        let uplineDistance = 1;

        const [settingsRows]: any = await connection.query(
          'SELECT level, percentage FROM commission_settings ORDER BY level ASC'
        );
        const commissionRates: Record<number, number> = {};
        for (const r of settingsRows) {
          commissionRates[r.level] = parseFloat(r.percentage);
        }
        const defaultRates: Record<number, number> = { 1: 20, 2: 5, 3: 3, 4: 2 };

        while (currentRef && uplineDistance <= 4) {
          const [uplineRows]: any = await connection.query(
            'SELECT id, referred_by FROM retailers WHERE retailer_ref_id = ?',
            [currentRef]
          );
          if (!uplineRows || uplineRows.length === 0) break;

          const upline = uplineRows[0];
          const pct = commissionRates[uplineDistance] || defaultRates[uplineDistance] || 0;

          if (pct > 0) {
            const commAmount = (fee * pct) / 100;
            await connection.query(
              `INSERT INTO commissions 
                (retailer_id, invoice_no, earned_by_id, level_earned, percentage, amount, status)
               VALUES (?, ?, ?, ?, ?, ?, 'Paid')`,
              [retailerId, invoiceNo, upline.id, uplineDistance, pct, commAmount]
            );
          }
          currentRef = upline.referred_by;
          uplineDistance++;
        }
      }
    }


    await connection.commit();

    return {
      success: true,
      retailerId,
      invoiceId,
      couponsGenerated,
      message: 'Retailer payment successfully approved and account activated.'
    };
  } catch (err: any) {
    await connection.rollback();
    console.error('approveManualRetailerPayment error:', err);
    return {
      success: false,
      statusCode: 500,
      error: 'Failed to approve retailer payment. ' + (err.message || '')
    };
  } finally {
    connection.release();
  }
}

/**
 * Rejection Operation for Manual Payments.
 * Allowed for Admin or owning BSM.
 * Sets manual payment to 'Rejected' with reason.
 * Retailer remains status = 'Pending', payment_status = 'Rejected'.
 * Invoice remains unpaid. Coupons are NOT generated.
 */
export async function rejectManualRetailerPayment(
  pool: any,
  params: {
    retailerId: number;
    reviewerId: number;
    reviewerRole: 'ADMIN';
    rejectionReason: string;
  }
): Promise<{ success: boolean; statusCode?: number; error?: string; message?: string }> {
  const { retailerId, reviewerId, reviewerRole, rejectionReason } = params;

  if (!retailerId || isNaN(retailerId) || retailerId <= 0) {
    return { success: false, statusCode: 400, error: 'Valid retailer ID is required.' };
  }

  const cleanReason = (rejectionReason || '').trim();
  if (!cleanReason) {
    return { success: false, statusCode: 400, error: 'Rejection reason is mandatory.' };
  }

  // 1. Strict Service-Level Authorization Check: ADMIN ONLY
  if (reviewerRole !== 'ADMIN') {
    return {
      success: false,
      statusCode: 403,
      error: 'Access denied: Only Admin is authorized to review and reject manual payments.'
    };
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // Verify reviewer exists in admins table
    const [adminRows]: any = await connection.query(
      'SELECT id, username, name FROM admins WHERE id = ?',
      [reviewerId]
    );
    if (!adminRows || adminRows.length === 0) {
      await connection.rollback();
      return {
        success: false,
        statusCode: 403,
        error: 'Access denied: Admin reviewer account not found.'
      };
    }

    const [retRows]: any = await connection.query(
      'SELECT id, bsm_id, status, payment_status FROM retailers WHERE id = ? FOR UPDATE',
      [retailerId]
    );

    if (!retRows || retRows.length === 0) {
      await connection.rollback();
      return { success: false, statusCode: 404, error: 'Retailer not found.' };
    }

    const retailer = retRows[0];

    const [pmtRows]: any = await connection.query(
      'SELECT id, payment_status FROM manual_retailer_payments WHERE retailer_id = ? ORDER BY id DESC LIMIT 1 FOR UPDATE',
      [retailerId]
    );

    if (!pmtRows || pmtRows.length === 0) {
      await connection.rollback();
      return { success: false, statusCode: 400, error: 'No manual payment record found.' };
    }

    if (pmtRows[0].payment_status !== 'Pending') {
      await connection.rollback();
      return {
        success: false,
        statusCode: 400,
        error: `Cannot reject payment with status '${pmtRows[0].payment_status}'.`
      };
    }

    // Update manual payment record
    await connection.query(
      `UPDATE manual_retailer_payments
       SET payment_status = 'Rejected', rejection_reason = ?, reviewed_by = ?, reviewed_by_role = ?, reviewed_at = NOW()
       WHERE id = ?`,
      [cleanReason, reviewerId, reviewerRole, pmtRows[0].id]
    );

    // Update retailer payment_status to 'Rejected', keeping status 'Pending'
    await connection.query(
      `UPDATE retailers
       SET payment_status = 'Rejected', status = 'Pending'
       WHERE id = ?`,
      [retailerId]
    );

    await connection.commit();

    return {
      success: true,
      message: 'Retailer payment has been rejected.'
    };
  } catch (err: any) {
    await connection.rollback();
    console.error('rejectManualRetailerPayment error:', err);
    return {
      success: false,
      statusCode: 500,
      error: 'Failed to reject payment. ' + (err.message || '')
    };
  } finally {
    connection.release();
  }
}

/**
 * Resubmission Operation for Rejected Retailer Payments.
 * Allows prospective retailer to supply a new UTR number and new payment proof.
 * Synchronizes BOTH manual_retailer_payments.transaction_id and retailers.transaction_id.
 * Clears rejection_reason and returns payment to 'Pending'.
 * Retailer remains inactive/pending, invoice unpaid, coupons ungenerated.
 */
export async function resubmitManualRetailerPayment(
  pool: any,
  params: {
    retailerId: number;
    transactionId: string;
    paymentProof: string;
  }
): Promise<{ success: boolean; statusCode?: number; error?: string; message?: string }> {
  const { retailerId, transactionId, paymentProof } = params;

  if (!retailerId || isNaN(retailerId) || retailerId <= 0) {
    return { success: false, statusCode: 400, error: 'Valid retailer ID is required.' };
  }

  const cleanUtr = (transactionId || '').trim();
  if (!cleanUtr) {
    return { success: false, statusCode: 400, error: 'New transaction ID / UTR is required.' };
  }

  const cleanProof = (paymentProof || '').trim();
  if (!cleanProof) {
    return { success: false, statusCode: 400, error: 'New payment proof is required.' };
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [retRows]: any = await connection.query(
      'SELECT id, status, payment_status FROM retailers WHERE id = ? FOR UPDATE',
      [retailerId]
    );

    if (!retRows || retRows.length === 0) {
      await connection.rollback();
      return { success: false, statusCode: 404, error: 'Retailer not found.' };
    }

    const [pmtRows]: any = await connection.query(
      'SELECT id, payment_status FROM manual_retailer_payments WHERE retailer_id = ? ORDER BY id DESC LIMIT 1 FOR UPDATE',
      [retailerId]
    );

    if (!pmtRows || pmtRows.length === 0) {
      await connection.rollback();
      return { success: false, statusCode: 400, error: 'No manual payment record found to resubmit.' };
    }

    // Synchronize both fields in the same transaction
    await connection.query(
      `UPDATE manual_retailer_payments
       SET transaction_id = ?, payment_proof = ?, payment_status = 'Pending',
           rejection_reason = NULL, submitted_at = NOW()
       WHERE id = ?`,
      [cleanUtr, cleanProof, pmtRows[0].id]
    );

    await connection.query(
      `UPDATE retailers
       SET transaction_id = ?, payment_proof = ?, payment_status = 'Pending', status = 'Pending'
       WHERE id = ?`,
      [cleanUtr, cleanProof, retailerId]
    );

    await connection.commit();

    return {
      success: true,
      message: 'Payment details resubmitted successfully. Your registration is pending approval.'
    };
  } catch (err: any) {
    await connection.rollback();
    console.error('resubmitManualRetailerPayment error:', err);
    return {
      success: false,
      statusCode: 500,
      error: 'Failed to resubmit payment. ' + (err.message || '')
    };
  } finally {
    connection.release();
  }
}
