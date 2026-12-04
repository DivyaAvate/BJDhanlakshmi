/**
 * ============================================================================
 * DHANLAKSHMI MAHAEVENTS
 * ZSM-WISE INDEPENDENT PAYMENT SETTINGS SERVICE
 * ============================================================================
 *
 * Provides:
 * 1. Independent per-ZSM (Diamond) payment configuration management.
 * 2. Separate Manual Payment, QR Code, and Razorpay settings per ZSM.
 * 3. AES-256-GCM server-side encryption for Razorpay Key Secrets (never exposed).
 * 4. Authoritative backend resolution of ZSM from BSM, Retailer, Location, or Token.
 * 5. Safe unconfigured defaults for newly created ZSMs.
 * 6. Fallback protection ensuring existing flows remain uninterrupted.
 */

import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import { resolveHierarchyLineage } from './hierarchy/hierarchyService';
import { verifyBsmRegistrationToken } from './hierarchy/hierarchyAuth';
import { getActivePaymentSettings } from './manualPaymentService';
import { getQrCodesDir } from './storageConfig';
import { levelLabel } from '../utils/levelLabels';

export type PaymentMode = 'MANUAL' | 'RAZORPAY' | 'BOTH' | 'NONE';
export type ConfigStatus = 'Configured' | 'Partially Configured' | 'Not Configured';

export interface ZsmPaymentSettingsRecord {
  id?: number;
  zsm_id: number;
  zsm_name?: string;
  manager_name?: string;
  mobile?: string;
  email?: string | null;
  user_status?: string;
  payment_mode: PaymentMode;
  manual_payment_enabled: boolean;
  beneficiary_name: string | null;
  account_holder_name?: string | null;
  bank_name: string | null;
  account_number: string | null;
  ifsc_code: string | null;
  branch_name: string | null;
  account_type: string | null;
  upi_id: string | null;
  upi_uri: string | null;
  payment_instructions: string | null;
  manual_payment_instructions?: string | null;
  qr_display_enabled: boolean;
  qr_code_path: string | null;
  qr_image_path?: string | null;
  show_upi_id: boolean;
  razorpay_enabled: boolean;
  razorpay_key_id: string | null;
  has_razorpay_secret?: boolean;
  razorpay_secret_masked?: string | null;
  razorpay_webhook_secret?: string | null;
  domain_razorpay_configured?: boolean;
  status: ConfigStatus;
  configuration_status?: ConfigStatus;
  created_at?: string;
  updated_at?: string;
  updated_by_admin_id?: number | null;
}

// -----------------------------------------------------------------------------
// DOMAIN-LEVEL RAZORPAY GATEWAY CHECKER
// -----------------------------------------------------------------------------
export function isDomainRazorpayConfigured(): boolean {
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  return Boolean(
    keyId &&
    keySecret &&
    !keyId.includes('YOUR_KEY') &&
    !keySecret.includes('YOUR_SECRET')
  );
}

// -----------------------------------------------------------------------------
// ENCRYPTION HELPERS (AES-256-GCM)
// -----------------------------------------------------------------------------
const ENCRYPTION_SECRET = process.env.PAYMENT_ENCRYPTION_SECRET || process.env.JWT_SECRET || 'dhanlakshmi_secure_payment_salt_2026';
const ENCRYPTION_SALT = 'dhanlakshmi_zsm_payment_gcm_salt';
const DERIVED_KEY = crypto.scryptSync(ENCRYPTION_SECRET, ENCRYPTION_SALT, 32);

export function encryptSecret(plainText: string): { encrypted: string; iv: string; tag: string } {
  if (!plainText) {
    return { encrypted: '', iv: '', tag: '' };
  }
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv('aes-256-gcm', DERIVED_KEY, iv);
  let encrypted = cipher.update(plainText, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const tag = cipher.getAuthTag().toString('hex');
  return {
    encrypted,
    iv: iv.toString('hex'),
    tag
  };
}

export function decryptSecret(encryptedHex: string, ivHex: string, tagHex: string): string | null {
  if (!encryptedHex || !ivHex || !tagHex) {
    return null;
  }
  try {
    const iv = Buffer.from(ivHex, 'hex');
    const tag = Buffer.from(tagHex, 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', DERIVED_KEY, iv);
    decipher.setAuthTag(tag);
    let decrypted = decipher.update(encryptedHex, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  } catch (err: any) {
    console.error('Failed to decrypt Razorpay secret:', err.message);
    return null;
  }
}

// -----------------------------------------------------------------------------
// STATUS EVALUATION
// -----------------------------------------------------------------------------
export function evaluateConfigurationStatus(params: {
  payment_mode: PaymentMode;
  manual_payment_enabled: boolean;
  beneficiary_name?: string | null;
  bank_name?: string | null;
  account_number?: string | null;
  ifsc_code?: string | null;
  upi_id?: string | null;
  razorpay_enabled?: boolean;
  razorpay_key_id?: string | null;
  has_razorpay_secret?: boolean;
  domain_razorpay_configured?: boolean;
}): ConfigStatus {
  const {
    payment_mode,
    manual_payment_enabled,
    beneficiary_name,
    bank_name,
    account_number,
    ifsc_code,
    upi_id,
    domain_razorpay_configured
  } = params;

  const isDomainConfigured = domain_razorpay_configured !== undefined
    ? domain_razorpay_configured
    : isDomainRazorpayConfigured();

  const isManualComplete = Boolean(
    manual_payment_enabled &&
    beneficiary_name?.trim() &&
    bank_name?.trim() &&
    account_number?.trim() &&
    ifsc_code?.trim() &&
    upi_id?.trim()
  );

  const hasPartialManual = Boolean(
    beneficiary_name?.trim() ||
    bank_name?.trim() ||
    account_number?.trim() ||
    ifsc_code?.trim() ||
    upi_id?.trim()
  );

  if (payment_mode === 'NONE') {
    return hasPartialManual ? 'Partially Configured' : 'Not Configured';
  }

  if (payment_mode === 'MANUAL') {
    if (isManualComplete) return 'Configured';
    return hasPartialManual ? 'Partially Configured' : 'Not Configured';
  }

  if (payment_mode === 'RAZORPAY') {
    return isDomainConfigured ? 'Configured' : 'Not Configured';
  }

  if (payment_mode === 'BOTH') {
    if (isManualComplete && isDomainConfigured) return 'Configured';
    if (isManualComplete || isDomainConfigured || hasPartialManual) return 'Partially Configured';
    return 'Not Configured';
  }

  return 'Not Configured';
}

// -----------------------------------------------------------------------------
// ENSURE DEFAULT RECORD FOR NEW ZSM
// -----------------------------------------------------------------------------
export async function ensureZsmPaymentSettingsRecord(connectionOrPool: any, zsmId: number): Promise<void> {
  if (!zsmId || isNaN(Number(zsmId))) return;
  await connectionOrPool.query(
    `INSERT IGNORE INTO zsm_payment_settings 
      (zsm_id, payment_mode, manual_payment_enabled, qr_display_enabled, razorpay_enabled, status) 
     VALUES (?, 'NONE', 0, 0, 0, 'Not Configured')`,
    [Number(zsmId)]
  );
}

// -----------------------------------------------------------------------------
// GET ALL ZSM PAYMENT SETTINGS (Admin Overview)
// -----------------------------------------------------------------------------
export async function getAllZsmPaymentSettings(pool: any): Promise<ZsmPaymentSettingsRecord[]> {
  const [rows]: any = await pool.query(
    `SELECT 
       u.id AS zsm_id,
       u.name AS zsm_name,
       u.full_name AS manager_name,
       u.phone AS mobile,
       u.email,
       u.status AS user_status,
       zps.id AS setting_id,
       zps.payment_mode,
       zps.manual_payment_enabled,
       zps.beneficiary_name,
       zps.bank_name,
       zps.account_number,
       zps.ifsc_code,
       zps.branch_name,
       zps.account_type,
       zps.upi_id,
       zps.upi_uri,
       zps.payment_instructions,
       zps.qr_display_enabled,
       zps.qr_code_path,
       zps.show_upi_id,
       zps.razorpay_enabled,
       zps.razorpay_key_id,
       zps.razorpay_secret_encrypted,
       zps.razorpay_webhook_secret,
       zps.status,
       zps.created_at,
       zps.updated_at
     FROM hierarchy_users u
     LEFT JOIN zsm_payment_settings zps ON u.id = zps.zsm_id
     WHERE u.role = 'ZSM'
     ORDER BY u.id ASC`
  );

  return rows.map((r: any) => {
    const isDomainConfigured = isDomainRazorpayConfigured();
    const evaluatedStatus = evaluateConfigurationStatus({
      payment_mode: (r.payment_mode || 'NONE') as PaymentMode,
      manual_payment_enabled: Boolean(r.manual_payment_enabled),
      beneficiary_name: r.beneficiary_name,
      bank_name: r.bank_name,
      account_number: r.account_number,
      ifsc_code: r.ifsc_code,
      upi_id: r.upi_id,
      domain_razorpay_configured: isDomainConfigured
    });

    const isRazorpayActive = (r.payment_mode === 'RAZORPAY' || r.payment_mode === 'BOTH') && Boolean(r.razorpay_enabled);
    const domainKeyId = isRazorpayActive && isDomainConfigured ? (process.env.RAZORPAY_KEY_ID || '') : '';

    return {
      id: r.setting_id || undefined,
      zsm_id: r.zsm_id,
      zsm_name: r.zsm_name,
      manager_name: r.manager_name,
      mobile: r.mobile,
      email: r.email,
      user_status: r.user_status,
      payment_mode: (r.payment_mode || 'NONE') as PaymentMode,
      manual_payment_enabled: Boolean(r.manual_payment_enabled),
      beneficiary_name: r.beneficiary_name || '',
      account_holder_name: r.beneficiary_name || '',
      bank_name: r.bank_name || '',
      account_number: r.account_number || '',
      ifsc_code: r.ifsc_code || '',
      branch_name: r.branch_name || '',
      account_type: r.account_type || '',
      upi_id: r.upi_id || '',
      upi_uri: r.upi_uri || '',
      payment_instructions: r.payment_instructions || '',
      manual_payment_instructions: r.payment_instructions || '',
      qr_display_enabled: r.qr_display_enabled === null || r.qr_display_enabled === undefined ? false : Boolean(r.qr_display_enabled),
      qr_code_path: r.qr_code_path || null,
      qr_image_path: r.qr_code_path || null,
      show_upi_id: r.show_upi_id === null || r.show_upi_id === undefined ? true : Boolean(r.show_upi_id),
      razorpay_enabled: isRazorpayActive,
      razorpay_key_id: domainKeyId,
      has_razorpay_secret: isDomainConfigured,
      razorpay_secret_masked: isDomainConfigured ? '••••••••' : null,
      razorpay_webhook_secret: '',
      domain_razorpay_configured: isDomainConfigured,
      status: evaluatedStatus,
      configuration_status: evaluatedStatus,
      created_at: r.created_at,
      updated_at: r.updated_at
    };
  });
}

// -----------------------------------------------------------------------------
// GET SINGLE ZSM PAYMENT SETTINGS (Admin Form)
// -----------------------------------------------------------------------------
export async function getZsmPaymentSettingsById(pool: any, zsmId: number): Promise<ZsmPaymentSettingsRecord | null> {
  const numericId = Number(zsmId);
  if (!numericId || isNaN(numericId)) return null;

  // Auto-ensure default record exists if ZSM exists
  await ensureZsmPaymentSettingsRecord(pool, numericId);

  const [rows]: any = await pool.query(
    `SELECT 
       u.id AS zsm_id,
       u.name AS zsm_name,
       u.full_name AS manager_name,
       u.phone AS mobile,
       u.email,
       u.status AS user_status,
       zps.id AS setting_id,
       zps.payment_mode,
       zps.manual_payment_enabled,
       zps.beneficiary_name,
       zps.bank_name,
       zps.account_number,
       zps.ifsc_code,
       zps.branch_name,
       zps.account_type,
       zps.upi_id,
       zps.upi_uri,
       zps.payment_instructions,
       zps.qr_display_enabled,
       zps.qr_code_path,
       zps.show_upi_id,
       zps.razorpay_enabled,
       zps.razorpay_key_id,
       zps.razorpay_secret_encrypted,
       zps.razorpay_webhook_secret,
       zps.status,
       zps.created_at,
       zps.updated_at
     FROM hierarchy_users u
     LEFT JOIN zsm_payment_settings zps ON u.id = zps.zsm_id
     WHERE u.id = ? AND u.role = 'ZSM'
     LIMIT 1`,
    [numericId]
  );

  if (!rows || rows.length === 0) {
    return null;
  }

  const r = rows[0];
  const isDomainConfigured = isDomainRazorpayConfigured();

  const evaluatedStatus = evaluateConfigurationStatus({
    payment_mode: (r.payment_mode || 'NONE') as PaymentMode,
    manual_payment_enabled: Boolean(r.manual_payment_enabled),
    beneficiary_name: r.beneficiary_name,
    bank_name: r.bank_name,
    account_number: r.account_number,
    ifsc_code: r.ifsc_code,
    upi_id: r.upi_id,
    domain_razorpay_configured: isDomainConfigured
  });

  const isRazorpayActive = (r.payment_mode === 'RAZORPAY' || r.payment_mode === 'BOTH') && Boolean(r.razorpay_enabled);
  const domainKeyId = isRazorpayActive && isDomainConfigured ? (process.env.RAZORPAY_KEY_ID || '') : '';

  return {
    id: r.setting_id || undefined,
    zsm_id: r.zsm_id,
    zsm_name: r.zsm_name,
    manager_name: r.manager_name,
    mobile: r.mobile,
    email: r.email,
    user_status: r.user_status,
    payment_mode: (r.payment_mode || 'NONE') as PaymentMode,
    manual_payment_enabled: Boolean(r.manual_payment_enabled),
    beneficiary_name: r.beneficiary_name || '',
    account_holder_name: r.beneficiary_name || '',
    bank_name: r.bank_name || '',
    account_number: r.account_number || '',
    ifsc_code: r.ifsc_code || '',
    branch_name: r.branch_name || '',
    account_type: r.account_type || '',
    upi_id: r.upi_id || '',
    upi_uri: r.upi_uri || '',
    payment_instructions: r.payment_instructions || '',
    manual_payment_instructions: r.payment_instructions || '',
    qr_display_enabled: r.qr_display_enabled === null || r.qr_display_enabled === undefined ? false : Boolean(r.qr_display_enabled),
    qr_code_path: r.qr_code_path || null,
    qr_image_path: r.qr_code_path || null,
    show_upi_id: r.show_upi_id === null || r.show_upi_id === undefined ? true : Boolean(r.show_upi_id),
    razorpay_enabled: isRazorpayActive,
    razorpay_key_id: domainKeyId,
    has_razorpay_secret: isDomainConfigured,
    razorpay_secret_masked: isDomainConfigured ? '••••••••' : null,
    razorpay_webhook_secret: '',
    domain_razorpay_configured: isDomainConfigured,
    status: evaluatedStatus,
    configuration_status: evaluatedStatus,
    created_at: r.created_at,
    updated_at: r.updated_at
  };
}

// -----------------------------------------------------------------------------
// UPDATE ZSM PAYMENT SETTINGS (Admin Action)
// -----------------------------------------------------------------------------
export async function updateZsmPaymentSettings(
  pool: any,
  zsmId: number,
  payload: any,
  adminId?: number
): Promise<{ success: boolean; error?: string; settings?: ZsmPaymentSettingsRecord }> {
  const numericId = Number(zsmId);
  if (!numericId || isNaN(numericId)) {
    return { success: false, error: `Invalid ${levelLabel('ZSM')} ID.` };
  }

  // 1. Verify target ZSM exists
  const [zsmRows]: any = await pool.query(
    "SELECT id, role, name FROM hierarchy_users WHERE id = ? AND role = 'ZSM'",
    [numericId]
  );
  if (!zsmRows || zsmRows.length === 0) {
    return { success: false, error: `Specified ${levelLabel('ZSM')} does not exist.` };
  }

  // Auto-ensure row exists
  await ensureZsmPaymentSettingsRecord(pool, numericId);

  // Retrieve current row to handle secret preservation & QR updates
  const [currentRows]: any = await pool.query(
    'SELECT * FROM zsm_payment_settings WHERE zsm_id = ?',
    [numericId]
  );
  const current = currentRows[0] || {};

  // 2. Validate Payment Mode
  const rawMode = (payload.payment_mode || current.payment_mode || 'NONE').toUpperCase();
  const allowedModes: PaymentMode[] = ['MANUAL', 'RAZORPAY', 'BOTH', 'NONE'];
  if (!allowedModes.includes(rawMode)) {
    return { success: false, error: `Invalid payment mode: ${rawMode}. Allowed: MANUAL, RAZORPAY, BOTH, NONE` };
  }
  const payment_mode: PaymentMode = rawMode as PaymentMode;

  // 3. Process Manual Payment Settings
  const manual_payment_enabled = payload.manual_payment_enabled !== undefined
    ? Boolean(payload.manual_payment_enabled)
    : Boolean(current.manual_payment_enabled);

  const rawBeneficiary = payload.beneficiary_name !== undefined
    ? payload.beneficiary_name
    : (payload.account_holder_name !== undefined ? payload.account_holder_name : (current.beneficiary_name || ''));
  const beneficiary_name = (rawBeneficiary || '').trim();

  const bank_name = payload.bank_name !== undefined ? (payload.bank_name || '').trim() : (current.bank_name || '');
  const account_number = payload.account_number !== undefined ? (payload.account_number || '').trim() : (current.account_number || '');
  const ifsc_code = payload.ifsc_code !== undefined ? (payload.ifsc_code || '').trim().toUpperCase() : (current.ifsc_code || '');
  const branch_name = payload.branch_name !== undefined ? (payload.branch_name || '').trim() : (current.branch_name || '');
  const account_type = payload.account_type !== undefined ? (payload.account_type || '').trim() : (current.account_type || '');
  const upi_id = payload.upi_id !== undefined ? (payload.upi_id || '').trim().toLowerCase() : (current.upi_id || '');

  const rawInstructions = payload.payment_instructions !== undefined
    ? payload.payment_instructions
    : (payload.manual_payment_instructions !== undefined ? payload.manual_payment_instructions : (current.payment_instructions || ''));
  const payment_instructions = (rawInstructions || '').trim();

  const isManualUpdate = payload.beneficiary_name !== undefined ||
    payload.account_holder_name !== undefined ||
    payload.bank_name !== undefined ||
    payload.account_number !== undefined ||
    payload.ifsc_code !== undefined ||
    payload.upi_id !== undefined ||
    payload.manual_payment_enabled !== undefined;

  // Validation rules when Manual mode is active and manual details are being updated
  if (isManualUpdate && (payment_mode === 'MANUAL' || payment_mode === 'BOTH') && manual_payment_enabled) {
    if (!beneficiary_name) return { success: false, error: 'Account holder / Beneficiary name is required for manual payment.' };
    if (!bank_name) return { success: false, error: 'Bank name is required for manual payment.' };
    if (!account_number) return { success: false, error: 'Account number is required for manual payment.' };
    if (!ifsc_code) return { success: false, error: 'IFSC code is required for manual payment.' };
    if (!upi_id) return { success: false, error: 'UPI ID is required for manual payment.' };
    if (!/^[A-Za-z]{4}0[A-Za-z0-9]{6}$/.test(ifsc_code)) {
      return { success: false, error: 'Invalid IFSC code format (must be 11 characters, e.g., UTIB0001256).' };
    }
  }

  // Derive UPI URI if upi_id and beneficiary_name are provided, or use custom value from payload
  let upi_uri = payload.upi_uri !== undefined ? (payload.upi_uri || '').trim() || null : current.upi_uri;
  if (!upi_uri && upi_id) {
    const encodedName = encodeURIComponent(beneficiary_name || 'Dhanlakshmi Events');
    upi_uri = `upi://pay?pa=${upi_id}&pn=${encodedName}`;
  }

  // 4. Process QR Code Settings
  const qr_display_enabled = payload.qr_display_enabled !== undefined
    ? Boolean(payload.qr_display_enabled)
    : (current.qr_display_enabled !== undefined ? Boolean(current.qr_display_enabled) : true);

  const show_upi_id = payload.show_upi_id !== undefined
    ? Boolean(payload.show_upi_id)
    : (current.show_upi_id !== undefined ? Boolean(current.show_upi_id) : true);

  let qr_code_path = current.qr_code_path || null;
  if (payload.remove_qr_code === true) {
    qr_code_path = null;
  } else if (payload.qr_code_path !== undefined) {
    qr_code_path = payload.qr_code_path || null;
  } else if (payload.qr_image_path !== undefined) {
    qr_code_path = payload.qr_image_path || null;
  }

  // 5. Process Razorpay Settings
  // Under the domain-level Razorpay gateway architecture:
  // All Diamonds share the domain environment credentials.
  // Payment mode RAZORPAY or BOTH enables Razorpay checkout for this Diamond.
  const razorpay_enabled = (payment_mode === 'RAZORPAY' || payment_mode === 'BOTH')
    ? (payload.razorpay_enabled !== undefined ? Boolean(payload.razorpay_enabled) : true)
    : false;

  // Preserve existing column values in DB (no per-Diamond keys needed or updated)
  const razorpay_key_id = current.razorpay_key_id || null;
  const razorpay_secret_encrypted = current.razorpay_secret_encrypted || null;
  const razorpay_secret_iv = current.razorpay_secret_iv || null;
  const razorpay_secret_tag = current.razorpay_secret_tag || null;
  const razorpay_webhook_secret = current.razorpay_webhook_secret || null;

  // 6. Evaluate Overall Status
  const status = evaluateConfigurationStatus({
    payment_mode,
    manual_payment_enabled,
    beneficiary_name,
    bank_name,
    account_number,
    ifsc_code,
    upi_id,
    razorpay_enabled,
    domain_razorpay_configured: isDomainRazorpayConfigured()
  });

  // 7. Execute Update Query
  await pool.query(
    `UPDATE zsm_payment_settings SET
       payment_mode = ?,
       manual_payment_enabled = ?,
       beneficiary_name = ?,
       bank_name = ?,
       account_number = ?,
       ifsc_code = ?,
       branch_name = ?,
       account_type = ?,
       upi_id = ?,
       upi_uri = ?,
       payment_instructions = ?,
       qr_display_enabled = ?,
       qr_code_path = ?,
       show_upi_id = ?,
       razorpay_enabled = ?,
       razorpay_key_id = ?,
       razorpay_secret_encrypted = ?,
       razorpay_secret_iv = ?,
       razorpay_secret_tag = ?,
       razorpay_webhook_secret = ?,
       status = ?,
       updated_by_admin_id = ?
     WHERE zsm_id = ?`,
    [
      payment_mode,
      manual_payment_enabled ? 1 : 0,
      beneficiary_name || null,
      bank_name || null,
      account_number || null,
      ifsc_code || null,
      branch_name || null,
      account_type || null,
      upi_id || null,
      upi_uri || null,
      payment_instructions || null,
      qr_display_enabled ? 1 : 0,
      qr_code_path || null,
      show_upi_id ? 1 : 0,
      razorpay_enabled ? 1 : 0,
      razorpay_key_id || null,
      razorpay_secret_encrypted || null,
      razorpay_secret_iv || null,
      razorpay_secret_tag || null,
      razorpay_webhook_secret || null,
      status,
      adminId || null,
      numericId
    ]
  );

  const updatedSettings = await getZsmPaymentSettingsById(pool, numericId);
  return { success: true, settings: updatedSettings! };
}

// -----------------------------------------------------------------------------
// AUTHORITATIVE ZSM RESOLUTION HELPER
// -----------------------------------------------------------------------------
export async function resolveAuthoritativeZsmId(
  connectionOrPool: any,
  context: {
    zsm_id?: number | string | null;
    bsm_id?: number | string | null;
    location_id?: number | string | null;
    retailer_id?: number | string | null;
    ref?: string | null;
  }
): Promise<number | null> {
  const { zsm_id, bsm_id, location_id, retailer_id, ref } = context;

  // 1. Resolve via selected BSM ID (Highest priority: retailer registration selects BSM)
  if (bsm_id && !isNaN(Number(bsm_id))) {
    const lineage = await resolveHierarchyLineage(connectionOrPool, Number(bsm_id));
    if (lineage.zsm_id) {
      return lineage.zsm_id;
    }
  }

  // 2. Resolve via BSM referral token
  if (ref && typeof ref === 'string') {
    const verified = verifyBsmRegistrationToken(ref);
    if (verified.valid && verified.bsmId) {
      const lineage = await resolveHierarchyLineage(connectionOrPool, verified.bsmId);
      if (lineage.zsm_id) {
        return lineage.zsm_id;
      }
    }
  }

  // 3. Resolve via Retailer ID
  if (retailer_id && !isNaN(Number(retailer_id))) {
    const [retRows]: any = await connectionOrPool.query(
      'SELECT bsm_id, location_id FROM retailers WHERE id = ? LIMIT 1',
      [Number(retailer_id)]
    );
    if (retRows && retRows.length > 0) {
      const ret = retRows[0];
      if (ret.bsm_id) {
        const lineage = await resolveHierarchyLineage(connectionOrPool, ret.bsm_id);
        if (lineage.zsm_id) return lineage.zsm_id;
      }
      if (ret.location_id) {
        const [locRows]: any = await connectionOrPool.query(
          'SELECT zsm_id FROM locations WHERE id = ? LIMIT 1',
          [ret.location_id]
        );
        if (locRows && locRows.length > 0 && locRows[0].zsm_id) {
          return Number(locRows[0].zsm_id);
        }
        // Fallback check in bsm_locations
        const [blRows]: any = await connectionOrPool.query(
          'SELECT bsm_id FROM bsm_locations WHERE location_id = ? LIMIT 1',
          [ret.location_id]
        );
        if (blRows && blRows.length > 0 && blRows[0].bsm_id) {
          const lineage = await resolveHierarchyLineage(connectionOrPool, blRows[0].bsm_id);
          if (lineage.zsm_id) return lineage.zsm_id;
        }
      }
    }
  }

  // 4. Resolve via Location ID
  if (location_id && !isNaN(Number(location_id))) {
    const [locRows]: any = await connectionOrPool.query(
      'SELECT zsm_id FROM locations WHERE id = ? LIMIT 1',
      [Number(location_id)]
    );
    if (locRows && locRows.length > 0 && locRows[0].zsm_id) {
      return Number(locRows[0].zsm_id);
    }
    const [blRows]: any = await connectionOrPool.query(
      'SELECT bsm_id FROM bsm_locations WHERE location_id = ? LIMIT 1',
      [Number(location_id)]
    );
    if (blRows && blRows.length > 0 && blRows[0].bsm_id) {
      const lineage = await resolveHierarchyLineage(connectionOrPool, blRows[0].bsm_id);
      if (lineage.zsm_id) return lineage.zsm_id;
    }
  }

  // 5. Explicit validated zsm_id (Direct ZSM query when no BSM/retailer/location context provided)
  if (zsm_id && !isNaN(Number(zsm_id))) {
    const numericZsm = Number(zsm_id);
    const [rows]: any = await connectionOrPool.query(
      "SELECT id FROM hierarchy_users WHERE id = ? AND role = 'ZSM' LIMIT 1",
      [numericZsm]
    );
    if (rows && rows.length > 0) {
      return numericZsm;
    }
  }

  return null;
}

// -----------------------------------------------------------------------------
// RESOLVE AUTHORITATIVE ACTIVE PAYMENT SETTINGS (For User-Facing Pages & APIs)
// -----------------------------------------------------------------------------
export async function getAuthoritativeActivePaymentSettings(
  pool: any,
  context: {
    zsm_id?: number | string | null;
    bsm_id?: number | string | null;
    location_id?: number | string | null;
    retailer_id?: number | string | null;
    ref?: string | null;
  }
) {
  const zsmId = await resolveAuthoritativeZsmId(pool, context);

  // If a specific ZSM is identified, load that ZSM's independent settings
  if (zsmId) {
    const [rows]: any = await pool.query(
      `SELECT zps.*, u.name as zsm_name, u.full_name as manager_name
       FROM hierarchy_users u
       LEFT JOIN zsm_payment_settings zps ON u.id = zps.zsm_id
       WHERE u.id = ? AND u.role = 'ZSM'
       LIMIT 1`,
      [zsmId]
    );

    if (rows && rows.length > 0) {
      const s = rows[0];
      const zsmName = s.zsm_name || 'Diamond';
      const managerName = s.manager_name || 'Territory';
      const mode: PaymentMode = (s.payment_mode || 'NONE') as PaymentMode;
      const isManualActive = Boolean(s.manual_payment_enabled) && (mode === 'MANUAL' || mode === 'BOTH');
      const isDomainConfigured = isDomainRazorpayConfigured();
      const isRazorpayActive = Boolean(s.razorpay_enabled) && (mode === 'RAZORPAY' || mode === 'BOTH') && isDomainConfigured;

      // If payment mode is disabled / unconfigured or row missing in zsm_payment_settings
      if (!s.id || mode === 'NONE' || (!isManualActive && !isRazorpayActive)) {
        return {
          zsm_id: zsmId,
          zsm_name: zsmName,
          manager_name: managerName,
          is_zsm_scoped: true,
          configured: false,
          payment_available: false,
          registration_payment_method: 'NONE',
          payment_mode: 'NONE',
          manual_payment_available: false,
          razorpay_available: false,
          razorpay_payment_available: false,
          domain_razorpay_configured: isDomainConfigured,
          status: 'Inactive',
          success: true,
          error: `Payment methods are not yet configured for ${zsmName} (${managerName}). Please contact administration.`,
          message: `Payment methods are not yet configured for ${zsmName} (${managerName}). Please contact administration.`
        };
      }

      return {
        id: s.id,
        zsm_id: zsmId,
        zsm_name: zsmName,
        manager_name: managerName,
        is_zsm_scoped: true,
        configured: s.status === 'Configured',
        payment_available: true,
        registration_payment_method: mode,
        payment_mode: mode,
        beneficiary_name: s.beneficiary_name,
        bank_name: s.bank_name,
        account_number: s.account_number,
        ifsc_code: s.ifsc_code,
        branch_name: s.branch_name,
        branch: s.branch_name,
        account_type: s.account_type,
        upi_id: s.upi_id,
        upi_uri: s.upi_uri,
        qr_code_string: s.upi_uri || (s.upi_id ? `upi://pay?pa=${encodeURIComponent(s.upi_id)}&pn=${encodeURIComponent(s.beneficiary_name || 'DHANLAKSHMI')}` : null),
        payment_instructions: s.payment_instructions,
        manual_payment_instructions: s.payment_instructions,
        qr_code_path: s.qr_code_path,
        qr_image_path: s.qr_code_path,
        qr_display_enabled: s.qr_display_enabled === null || s.qr_display_enabled === undefined ? false : Boolean(s.qr_display_enabled),
        show_qr_code: s.show_qr_code === null || s.show_qr_code === undefined ? Boolean(s.qr_display_enabled) : Boolean(s.show_qr_code),
        show_upi_id: s.show_upi_id === null || s.show_upi_id === undefined ? true : Boolean(s.show_upi_id),
        keyId: isRazorpayActive ? (process.env.RAZORPAY_KEY_ID || '') : null,
        razorpay_key_id: isRazorpayActive ? (process.env.RAZORPAY_KEY_ID || '') : null,
        manual_payment_available: isManualActive,
        razorpay_available: isRazorpayActive,
        razorpay_payment_available: isRazorpayActive,
        domain_razorpay_configured: isDomainConfigured,
        status: (isManualActive || isRazorpayActive) ? 'Active' : 'Inactive',
        configuration_status: s.status,
        success: true
      };
    }
  }

  // Safe failure enforcement: If a specific hierarchy entity was requested but failed resolution,
  // fail safely instead of leaking root platform or foreign settings.
  if (context.bsm_id && !isNaN(Number(context.bsm_id))) {
    const [bsmRows]: any = await pool.query(
      "SELECT id, name FROM hierarchy_users WHERE id = ? AND role = 'BSM' LIMIT 1",
      [Number(context.bsm_id)]
    );
    if (bsmRows && bsmRows.length > 0) {
      return {
        is_zsm_scoped: true,
        configured: false,
        payment_available: false,
        registration_payment_method: 'NONE',
        payment_mode: 'NONE',
        manual_payment_available: false,
        razorpay_available: false,
        razorpay_payment_available: false,
        status: 'Inactive',
        success: false,
        error: `Payment configuration could not be resolved for Silver manager '${bsmRows[0].name}' (Diamond parent unassigned).`
      };
    }
  }

  if (context.zsm_id) {
    return {
      is_zsm_scoped: true,
      configured: false,
      payment_available: false,
      registration_payment_method: 'NONE',
      payment_mode: 'NONE',
      manual_payment_available: false,
      razorpay_available: false,
      razorpay_payment_available: false,
      status: 'Inactive',
      success: false,
      error: 'Requested Diamond manager could not be resolved or is invalid.'
    };
  }

  if (context.retailer_id && !isNaN(Number(context.retailer_id))) {
    const [retRows]: any = await pool.query(
      "SELECT id, bsm_id FROM retailers WHERE id = ? LIMIT 1",
      [Number(context.retailer_id)]
    );
    if (retRows && retRows.length > 0 && retRows[0].bsm_id) {
      return {
        is_zsm_scoped: true,
        configured: false,
        payment_available: false,
        registration_payment_method: 'NONE',
        payment_mode: 'NONE',
        manual_payment_available: false,
        razorpay_available: false,
        razorpay_payment_available: false,
        status: 'Inactive',
        success: false,
        error: 'Payment configuration could not be resolved for this Retailer (Diamond parent unassigned).'
      };
    }
  }

  if (context.location_id && !isNaN(Number(context.location_id))) {
    const [locRows]: any = await pool.query(
      "SELECT id, location_name FROM locations WHERE id = ? LIMIT 1",
      [Number(context.location_id)]
    );
    if (locRows && locRows.length > 0) {
      return {
        is_zsm_scoped: true,
        configured: false,
        payment_available: false,
        registration_payment_method: 'NONE',
        payment_mode: 'NONE',
        manual_payment_available: false,
        razorpay_available: false,
        razorpay_payment_available: false,
        status: 'Inactive',
        success: false,
        error: `Payment configuration could not be resolved for location '${locRows[0].location_name}' (Diamond parent unassigned).`
      };
    }
  }

  // Approved platform fallback: Used ONLY for general public registration before hierarchy selection
  const platformSettings = await getActivePaymentSettings(pool);
  if (!platformSettings) {
    return null;
  }

  return {
    ...platformSettings,
    is_zsm_scoped: false,
    configured: true,
    payment_available: true,
    success: true
  };
}

// -----------------------------------------------------------------------------
// DOMAIN-LEVEL RAZORPAY CREDENTIALS RESOLVER (Backend-Only)
// -----------------------------------------------------------------------------
export async function getZsmRazorpayCredentials(
  pool?: any,
  zsmId?: number | null
): Promise<{
  razorpayKeyId: string;
  razorpayKeySecret: string;
  razorpayWebhookSecret: string;
  keyId: string;
  keySecret: string;
  webhookSecret: string;
  configured: boolean;
  source: 'DOMAIN_ENV';
}> {
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  const webhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  const configured = isDomainRazorpayConfigured();

  return {
    razorpayKeyId: keyId,
    razorpayKeySecret: keySecret,
    razorpayWebhookSecret: webhookSecret,
    keyId,
    keySecret,
    webhookSecret,
    configured,
    source: 'DOMAIN_ENV'
  };
}
