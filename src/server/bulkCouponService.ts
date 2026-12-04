/**
 * ============================================================================
 * BULK COUPON GENERATION & RETAILER ASSIGNMENT SERVICE (AUTHORITATIVE)
 * Project: Dhanlakshmi Mahaevents
 * 
 * Safe, scalable bulk coupon generator:
 * - Generates DM + 7 uppercase alphanumeric codes (^DM[A-Z0-9]{7}$)
 * - Memory-based collision avoidance with DB verification
 * - Validates retailer: role=Retailer (not Reseller), Active, Paid, Location & BSM
 * - Multi-row chunked INSERT (default 2,500 rows per chunk)
 * - Atomic database transaction with full rollback on failure
 * - Updates retailer coupon_limit quota atomically (preserves unlimited_coupons)
 * - Returns lightweight summary without huge coupon payloads
 * ============================================================================
 */

import { levelManagerLabel } from '../utils/levelLabels';

export interface BulkCouponGenerationParams {
  retailerId: number;
  quantity: number;
  adminUserId?: number | null;
  chunkSize?: number;
}

export interface BulkCouponGenerationResult {
  success: boolean;
  retailer_id: number;
  shop_name: string;
  owner_name: string;
  location_id: number;
  location_name: string;
  bsm_id: number | null;
  bsm_name: string | null;
  requested_quantity: number;
  generated_quantity: number;
  status: 'Generated';
  previous_coupon_limit: number | null;
  new_coupon_limit: number | null;
  is_unlimited: boolean;
  duration_ms: number;
  sample_serials: string[];
}

import { resolveHierarchyLineage } from './hierarchy/hierarchyService';
import { getExpiryDateIST } from '../utils/timezone';

const ALPHANUMERIC_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const DEFAULT_CHUNK_SIZE = 2500;
const MAX_BATCH_QUANTITY = 50000;
export const COUPON_CODE_REGEX = /^DM[A-Z0-9]{7}$/;

/**
 * Generates a single DM + 7 uppercase alphanumeric coupon code.
 * Example: DM9ZREMXB
 */
export function generateCouponCode(): string {
  let result = 'DM';
  for (let i = 0; i < 7; i++) {
    result += ALPHANUMERIC_CHARS.charAt(Math.floor(Math.random() * ALPHANUMERIC_CHARS.length));
  }
  return result;
}

/**
 * Generates an array of N unique coupon codes in memory, ensuring:
 * 1. Each code satisfies ^DM[A-Z0-9]{7}$
 * 2. Intra-batch uniqueness guaranteed via Set
 * 3. Verified against existing DB coupons to prevent primary key collision
 */
export async function generateUniqueBatchCodes(
  connection: any,
  quantity: number,
  existingBatchSet: Set<string> = new Set<string>()
): Promise<string[]> {
  const codes: string[] = [];

  // 1. Generate unique codes in memory
  while (codes.length < quantity) {
    const code = generateCouponCode();
    if (existingBatchSet.has(code)) {
      continue;
    }
    existingBatchSet.add(code);
    codes.push(code);
  }

  // 2. Check for collisions against existing database records in chunks of 2,000
  const checkChunkSize = 2000;
  for (let i = 0; i < codes.length; i += checkChunkSize) {
    const chunk = codes.slice(i, i + checkChunkSize);
    const [existingRows]: any = await connection.query(
      'SELECT id FROM coupons WHERE id IN (?)',
      [chunk]
    );

    if (existingRows && existingRows.length > 0) {
      const collidedSet = new Set(existingRows.map((r: any) => String(r.id)));
      // Replace collided codes with fresh unique ones
      for (let j = 0; j < chunk.length; j++) {
        const oldCode = chunk[j];
        if (collidedSet.has(oldCode)) {
          existingBatchSet.delete(oldCode);
          let newCode = generateCouponCode();
          while (existingBatchSet.has(newCode)) {
            newCode = generateCouponCode();
          }
          // Verify newly generated replacement against DB
          let verified = false;
          while (!verified) {
            const [chk]: any = await connection.query(
              'SELECT id FROM coupons WHERE id = ? LIMIT 1',
              [newCode]
            );
            if (!chk || chk.length === 0) {
              verified = true;
            } else {
              newCode = generateCouponCode();
              while (existingBatchSet.has(newCode)) {
                newCode = generateCouponCode();
              }
            }
          }
          existingBatchSet.add(newCode);
          codes[i + j] = newCode;
        }
      }
    }
  }

  return codes;
}

/**
 * Validates retailer eligibility for bulk coupon generation.
 * Single source of truth: retailers authoritative database record.
 */
export async function validateRetailerForCouponGeneration(
  connection: any,
  retailerId: number
): Promise<{
  retailer: any;
  location: any;
  bsm: any | null;
}> {
  if (!retailerId || typeof retailerId !== 'number' || retailerId <= 0) {
    throw new Error('Valid retailer ID is required.');
  }

  // Lock retailer row for update
  const [retRows]: any = await connection.query(
    `SELECT 
      id, shop_name, owner_name, role, status, payment_status, 
      is_disqualified, location_id, bsm_id, coupon_limit, unlimited_coupons
     FROM retailers 
     WHERE id = ? 
     FOR UPDATE`,
    [retailerId]
  );

  if (!retRows || retRows.length === 0) {
    const err: any = new Error(`Retailer with ID ${retailerId} does not exist.`);
    err.statusCode = 404;
    throw err;
  }

  const retailer = retRows[0];

  // 1. Role validation
  if (retailer.role === 'Reseller') {
    const err: any = new Error('Coupons cannot be assigned to a Reseller. Selected account must have role "Retailer".');
    err.statusCode = 400;
    throw err;
  }
  if (retailer.role !== 'Retailer') {
    const err: any = new Error(`Invalid retailer role "${retailer.role}". Only accounts with role "Retailer" can receive coupons.`);
    err.statusCode = 400;
    throw err;
  }

  // 2. Active status validation
  if (retailer.status !== 'Active') {
    const err: any = new Error(`Retailer is not active (current status: "${retailer.status}"). Coupons can only be generated for active retailers.`);
    err.statusCode = 400;
    throw err;
  }

  // 3. Disqualification check
  if (Boolean(retailer.is_disqualified)) {
    const err: any = new Error('Retailer account has been disqualified. Coupon generation is disabled.');
    err.statusCode = 400;
    throw err;
  }

  // 4. Payment status validation
  const pStatus = (retailer.payment_status || '').toLowerCase();
  if (pStatus !== 'paid' && pStatus !== 'success') {
    const err: any = new Error(`Retailer payment status is "${retailer.payment_status}". Coupons can only be issued to retailers with verified paid registration status.`);
    err.statusCode = 400;
    throw err;
  }

  // 5. Territory Location validation
  if (!retailer.location_id) {
    const err: any = new Error('Retailer has no territory location assigned. Please assign an authorized location before generating coupons.');
    err.statusCode = 400;
    throw err;
  }

  const [locRows]: any = await connection.query(
    'SELECT id, location_name, status FROM locations WHERE id = ?',
    [retailer.location_id]
  );
  if (!locRows || locRows.length === 0) {
    const err: any = new Error(`Assigned territory location (ID: ${retailer.location_id}) does not exist in the database.`);
    err.statusCode = 400;
    throw err;
  }

  const location = locRows[0];
  if (location.status && String(location.status).toLowerCase() !== 'active') {
    const err: any = new Error(`Assigned territory location "${location.location_name}" is currently inactive.`);
    err.statusCode = 400;
    throw err;
  }

  // 6. BSM validation (where assigned)
  let bsm: any = null;
  if (retailer.bsm_id) {
    const [bsmRows]: any = await connection.query(
      "SELECT id, name, role, status FROM hierarchy_users WHERE id = ? AND role = 'BSM'",
      [retailer.bsm_id]
    );
    if (!bsmRows || bsmRows.length === 0) {
      const err: any = new Error(`Assigned ${levelManagerLabel('BSM')} (ID: ${retailer.bsm_id}) was not found in corporate hierarchy.`);
      err.statusCode = 400;
      throw err;
    }
    bsm = bsmRows[0];
    if (bsm.status && String(bsm.status).toLowerCase() !== 'active') {
      const err: any = new Error(`Assigned ${levelManagerLabel('BSM')} "${bsm.name}" is currently inactive.`);
      err.statusCode = 400;
      throw err;
    }
  }

  return { retailer, location, bsm };
}

/**
 * Main bulk coupon generation execution.
 * Guaranteed atomic execution wrapped in BEGIN TRANSACTION / COMMIT / ROLLBACK.
 */
export async function generateBulkCoupons(
  pool: any,
  params: BulkCouponGenerationParams
): Promise<BulkCouponGenerationResult> {
  const startTime = Date.now();
  const { retailerId, quantity, adminUserId } = params;
  const chunkSize = params.chunkSize && params.chunkSize > 0 ? params.chunkSize : DEFAULT_CHUNK_SIZE;

  // 1. Input Validation
  if (!quantity || !Number.isInteger(quantity) || quantity <= 0) {
    const err: any = new Error('Quantity must be a positive integer greater than 0.');
    err.statusCode = 400;
    throw err;
  }

  if (quantity > MAX_BATCH_QUANTITY) {
    const err: any = new Error(`Quantity exceeds maximum allowed batch limit of ${MAX_BATCH_QUANTITY.toLocaleString('en-IN')} coupons.`);
    err.statusCode = 400;
    throw err;
  }

  const connection = await pool.getConnection();

  try {
    // 2. BEGIN TRANSACTION
    await connection.beginTransaction();

    // 3. Retailer & Hierarchy validation (authoritative DB record with FOR UPDATE)
    const { retailer, location, bsm } = await validateRetailerForCouponGeneration(connection, retailerId);

    // Resolve authoritative corporate hierarchy lineage (BSM -> ASM -> RSM -> ZSM)
    const lineage = await resolveHierarchyLineage(connection, retailer.bsm_id);

    // 4. Calculate authoritative coupon expiry: 1 year from generation date in IST
    const expiry = getExpiryDateIST(1);

    // 5. Generate unique coupon codes in memory with DB collision check
    const batchSet = new Set<string>();
    const allCodes = await generateUniqueBatchCodes(connection, quantity, batchSet);

    if (allCodes.length !== quantity) {
      throw new Error(`Code generator produced ${allCodes.length} codes, expected ${quantity}. Generation aborted.`);
    }

    // 6. Bulk Insert in Chunks (multi-row INSERT)
    for (let i = 0; i < allCodes.length; i += chunkSize) {
      const chunkCodes = allCodes.slice(i, i + chunkSize);
      const rows = chunkCodes.map(code => [
        code,                     // id (DM + 7 alphanumeric)
        code,                     // serial_no
        expiry,                   // expiry (YYYY-MM-DD)
        'Standard',               // prize
        'Generated',              // status: inventory available to retailer
        null,                     // invoice_id: null for direct admin generation
        retailer.id,              // retailer_id: authoritative retailer ID
        0,                        // is_winner: 0
        retailer.location_id,     // location_id: authoritative location ID
        lineage.bsm_id,           // bsm_id: authoritative BSM ID
        lineage.zsm_id,           // zsm_id: authoritative ZSM ID
        lineage.rsm_id,           // rsm_id: authoritative RSM ID
        lineage.asm_id            // asm_id: authoritative ASM ID
      ]);

      await connection.query(
        `INSERT INTO coupons 
         (id, serial_no, expiry, prize, status, invoice_id, retailer_id, is_winner, location_id, bsm_id, zsm_id, rsm_id, asm_id) 
         VALUES ?`,
        [rows]
      );
    }

    // 7. Update Retailer Quota (coupon_limit) if not unlimited
    const isUnlimited = Boolean(retailer.unlimited_coupons);
    const previousLimit = retailer.coupon_limit !== null && retailer.coupon_limit !== undefined
      ? Number(retailer.coupon_limit)
      : null;
    let newLimit = previousLimit;

    if (!isUnlimited) {
      newLimit = (previousLimit || 0) + quantity;
      await connection.query(
        'UPDATE retailers SET coupon_limit = COALESCE(coupon_limit, 0) + ? WHERE id = ?',
        [quantity, retailer.id]
      );
    }

    // 8. COMMIT TRANSACTION
    await connection.commit();

    const duration_ms = Date.now() - startTime;
    const sample_serials = allCodes.slice(0, 5);

    return {
      success: true,
      retailer_id: retailer.id,
      shop_name: retailer.shop_name,
      owner_name: retailer.owner_name,
      location_id: location.id,
      location_name: location.location_name,
      bsm_id: bsm ? bsm.id : null,
      bsm_name: bsm ? bsm.name : null,
      requested_quantity: quantity,
      generated_quantity: allCodes.length,
      status: 'Generated',
      previous_coupon_limit: previousLimit,
      new_coupon_limit: newLimit,
      is_unlimited: isUnlimited,
      duration_ms,
      sample_serials
    };

  } catch (err: any) {
    // 9. ROLLBACK TRANSACTION on ANY failure
    try {
      await connection.rollback();
    } catch (rbErr) {
      console.error('Error during transaction rollback:', rbErr);
    }
    throw err;
  } finally {
    connection.release();
  }
}
