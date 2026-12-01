/**
 * ============================================================================
 * LUCKY DRAW SERVICE (FOUR-LEVEL HIERARCHY & RECOVERABLE BATCH ENGINE)
 * Project: Dhanlakshmi Mahaevents
 * 
 * Implements the authoritative business rules:
 * 1. Location-level (BSM) minimum requirement: < 250 issued coupons -> Draw Locked.
 * 2. Independent, configurable ZSM prize distribution rules (ZSM 1 & ZSM 2 2000 -> 141).
 * 3. Four draw levels: BSM (Location-wise), ASM (Gold), RSM (Platinum), ZSM (Diamond).
 * 4. One batch per location with sequential wheel reveals (100% backend-selected winners).
 * 5. Global previous-winner exclusion (customer who won in any previous draw is excluded).
 * 6. Batch recovery across page reloads and network interruptions.
 * 7. Transactional integrity with row-level locks and inventory safeguards.
 * ============================================================================
 */

import { Pool, PoolConnection, RowDataPacket } from 'mysql2/promise';
import {
  verifyTestEnvironmentSafety,
  isProductionDatabaseName,
  isRecognizedTestDatabaseName
} from './environmentConfig';
import type { EnvironmentIsolationStatus } from './environmentConfig';

export {
  verifyTestEnvironmentSafety,
  isProductionDatabaseName,
  isRecognizedTestDatabaseName
};
export type { EnvironmentIsolationStatus };

export type DrawLevel = 'BSM' | 'ASM' | 'RSM' | 'ZSM';

export interface GiftItem {
  prize_id: number;
  name: string;
  quantity: number;
  tier: number;
}

export interface ZsmRule {
  id: number;
  zsm_id: number;
  tier_level: DrawLevel;
  min_coupons: number;
  max_coupons: number | null;
  condition_name: string;
  total_gifts: number;
  gift_breakdown: GiftItem[];
}

export interface WheelSegment {
  id: string | number;
  couponId: string;
  customerName: string;
  shopName: string;
  loanNumber?: string | null;
  color: string;
}

const WHEEL_COLORS = [
  '#b91c1c', // Ruby Red
  '#1d4ed8', // Royal Blue
  '#b45309', // Amber Gold
  '#047857', // Emerald Green
  '#6d28d9', // Deep Purple
  '#c2410c', // Tangerine Orange
  '#0f766e', // Deep Teal
  '#be185d', // Rose Crimson
  '#4338ca', // Rich Indigo
  '#854d0e', // Bronze Gold
  '#059669', // Mint Jade
  '#d97706', // Sunset Amber
];

/**
 * Shuffles an array in-place using the unbiased Fisher-Yates algorithm.
 */
function fisherYatesShuffle<T>(array: T[]): T[] {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Generates curated wheel segments for the spinning wheel, placing the
 * true winner at a random winningIndex among other candidate segments.
 */
export function generateWheelSegments(
  winner: any,
  candidatePool: any[],
  targetCount: number = 12
): { segments: WheelSegment[]; winningIndex: number } {
  const others = candidatePool.filter(c => c.coupon_id !== winner.coupon_id);
  const shuffledOthers = fisherYatesShuffle(others);

  const selectedCandidates: any[] = [];
  for (let i = 0; i < Math.min(targetCount - 1, shuffledOthers.length); i++) {
    selectedCandidates.push(shuffledOthers[i]);
  }

  // If candidate pool is small, duplicate visually with unique segment keys
  let poolIdx = 0;
  while (selectedCandidates.length + 1 < targetCount && others.length > 0) {
    selectedCandidates.push(others[poolIdx % others.length]);
    poolIdx++;
  }

  // Combine and shuffle winner into candidates
  const combined = fisherYatesShuffle([winner, ...selectedCandidates]);
  const winningIndex = combined.findIndex(c => c.coupon_id === winner.coupon_id);

  const segments: WheelSegment[] = combined.map((c, idx) => ({
    id: `${c.coupon_id}_${idx}`,
    couponId: c.coupon_id,
    customerName: c.customer_name || 'Customer',
    shopName: c.shop_name || 'Shop',
    loanNumber: c.loan_number && String(c.loan_number).trim() ? String(c.loan_number).trim() : null,
    color: WHEEL_COLORS[idx % WHEEL_COLORS.length]
  }));

  return { segments, winningIndex: winningIndex >= 0 ? winningIndex : 0 };
}

/**
 * Helper to determine if a given ZSM ID corresponds to ZSM Diamond (Sandip Karale, ID #472).
 * Must support all 5 approved tiers (25, 51, 71, 141, 201) and NEVER be capped at 141 gifts.
 */
export async function isZsmDiamond(pool: Pool, zsmId: number): Promise<boolean> {
  const numericId = Number(zsmId);
  if (numericId === 472) return true;
  if (numericId === 589) return false;
  try {
    const [[zsm]]: any = await pool.query(
      "SELECT id, name, full_name, phone FROM hierarchy_users WHERE id = ? AND role = 'ZSM'",
      [numericId]
    );
    if (!zsm) return false;
    const fullName = String(zsm.full_name || '').trim().toLowerCase();
    const phone = String(zsm.phone || '').trim();
    if (fullName.includes('sandip') || phone === '7679311111') {
      return true;
    }
    if (fullName.includes('praveen') || phone === '7755911122') {
      return false;
    }
    // Check if this ZSM has the 201-gift tier configured in zsm_draw_rules
    const [rules]: any = await pool.query(
      "SELECT id FROM zsm_draw_rules WHERE zsm_id = ? AND total_gifts = 201",
      [numericId]
    );
    if (rules && rules.length > 0) {
      return true;
    }
    const name = String(zsm.name || '').trim().toLowerCase();
    return name === 'diamond' || name === 'zsm diamond';
  } catch (err) {
    console.error('Error in isZsmDiamond check:', err);
    return numericId === 472;
  }
}

/**
 * Helper to determine if a given ZSM ID corresponds to ZSM2 — Diamond1 (Praveen Mishra, ID #589).
 * Final threshold is 2,000 coupons (141 gifts max, never awards 201 gifts); intermediate thresholds (250, 500, 1000) match ZSM1.
 */
export async function isDiamond1Zsm(pool: Pool, zsmId: number): Promise<boolean> {
  const numericId = Number(zsmId);
  // Defensively ensure ZSM Diamond (ID 472) is NEVER classified as Diamond1
  if (numericId === 472) return false;
  if (numericId === 589) return true;
  try {
    const [[zsm]]: any = await pool.query(
      "SELECT id, name, full_name, phone FROM hierarchy_users WHERE id = ? AND role = 'ZSM'",
      [numericId]
    );
    if (!zsm) return false;
    const fullName = String(zsm.full_name || '').trim().toLowerCase();
    const phone = String(zsm.phone || '').trim();
    // Prioritize Sandip Karale exclusion
    if (fullName.includes('sandip') || phone === '7679311111') {
      return false;
    }
    // Prioritize Praveen Mishra inclusion
    if (fullName.includes('praveen') || phone === '7755911122') {
      return true;
    }
    // If ZSM has 201-gift tier configured, it is ZSM Diamond, NOT Diamond1
    const [rules]: any = await pool.query(
      "SELECT id FROM zsm_draw_rules WHERE zsm_id = ? AND total_gifts = 201",
      [numericId]
    );
    if (rules && rules.length > 0) {
      return false;
    }
    const name = String(zsm.name || '').trim().toLowerCase();
    return (
      name === 'diamond1' ||
      name === 'diamond 1' ||
      name === 'zsm2' ||
      name === 'zsm 2' ||
      name.includes('diamond1')
    );
  } catch (err) {
    console.error('Error in isDiamond1Zsm check:', err);
    return numericId === 589;
  }
}

/**
 * Retrieves all configurable draw rules for a ZSM and tier level.
 */
export async function getZsmDrawRules(
  pool: Pool,
  zsmId: number,
  tierLevel: DrawLevel = 'BSM'
): Promise<ZsmRule[]> {
  const [rows]: any = await pool.query(
    `SELECT id, zsm_id, tier_level, min_coupons, max_coupons, condition_name, total_gifts, gift_breakdown
     FROM zsm_draw_rules
     WHERE zsm_id = ? AND tier_level = ?
     ORDER BY min_coupons ASC`,
    [zsmId, tierLevel]
  );

  const isDiamond1 = await isDiamond1Zsm(pool, zsmId);

  return (rows || []).map((r: any) => {
    let breakdown = typeof r.gift_breakdown === 'string' ? JSON.parse(r.gift_breakdown) : r.gift_breakdown;
    let totalGifts = Number(r.total_gifts || 0);

    // Enforce Diamond1 (ZSM 2) rule: Maximum 141 gifts at 2,000 customer-issued coupon threshold
    if (isDiamond1 && tierLevel === 'BSM') {
      totalGifts = Math.min(totalGifts, 141);
      if (Array.isArray(breakdown)) {
        let sum = 0;
        const capped = [];
        for (const g of breakdown) {
          const qty = Number(g.quantity || 0);
          if (sum + qty <= 141) {
            capped.push(g);
            sum += qty;
          } else if (sum < 141) {
            capped.push({ ...g, quantity: 141 - sum });
            sum = 141;
          }
        }
        breakdown = capped;
      }
    }

    return {
      ...r,
      total_gifts: totalGifts,
      gift_breakdown: breakdown
    };
  });
}

/**
 * Resolves the applicable rule for a location/scope based on actual issued coupons.
 */
export async function resolveApplicableRule(
  pool: Pool,
  zsmId: number,
  tierLevel: DrawLevel,
  couponCount: number,
  preloadedRules?: ZsmRule[]
): Promise<{ isEligible: boolean; lockReason: string | null; rule: ZsmRule | null }> {
  if (tierLevel === 'BSM') {
    const isDiamond1 = await isDiamond1Zsm(pool, zsmId);
    const rules = preloadedRules || await getZsmDrawRules(pool, zsmId, 'BSM');
    if (rules.length === 0) {
      return {
        isEligible: false,
        lockReason: 'No draw rules configured for this ZSM',
        rule: null
      };
    }

    // Initial eligibility threshold for BSM draw is based on the first configured rule (e.g. 250 coupons for both ZSM1 and ZSM2)
    const minRequired = rules[0]?.min_coupons || 250;
    if (couponCount < minRequired) {
      const lockMsg = minRequired > 250
        ? `Draw locked — ${minRequired.toLocaleString('en-IN')} issued coupons required for this ZSM`
        : 'Draw locked — 250 issued coupons required';
      return {
        isEligible: false,
        lockReason: lockMsg,
        rule: null
      };
    }

    // Find highest matching threshold where couponCount >= min_coupons
    let matchedRule: ZsmRule | null = null;
    for (const rule of rules) {
      if (couponCount >= rule.min_coupons) {
        if (rule.max_coupons === null || couponCount <= rule.max_coupons) {
          matchedRule = rule;
          break;
        } else {
          // Keep best match if falls in open upper tier
          matchedRule = rule;
        }
      }
    }

    if (!matchedRule || !matchedRule.total_gifts || matchedRule.total_gifts <= 0) {
      return {
        isEligible: false,
        lockReason: minRequired > 250
          ? `Draw locked — ${minRequired.toLocaleString('en-IN')} issued coupons required for this ZSM`
          : 'Draw locked — 250 issued coupons required',
        rule: null
      };
    }

    // Enforce Diamond1 (ZSM 2) rule: Maximum 141 gifts at the 2,000-coupon threshold
    // Issuing 2,000, 2,500, 4,000 or more coupons must NEVER exceed 141 gifts.
    if (isDiamond1) {
      matchedRule = {
        ...matchedRule,
        total_gifts: Math.min(matchedRule.total_gifts, 141)
      };
      if (Array.isArray(matchedRule.gift_breakdown)) {
        let sum = 0;
        const capped = [];
        for (const g of matchedRule.gift_breakdown) {
          const qty = Number(g.quantity || 0);
          if (sum + qty <= 141) {
            capped.push(g);
            sum += qty;
          } else if (sum < 141) {
            capped.push({ ...g, quantity: 141 - sum });
            sum = 141;
          }
        }
        matchedRule.gift_breakdown = capped;
      }
    }

    return { isEligible: true, lockReason: null, rule: matchedRule };
  }

  // ASM, RSM, ZSM levels
  const rules = await getZsmDrawRules(pool, zsmId, tierLevel);
  const matched = rules[0] || null;
  return {
    isEligible: Boolean(matched),
    lockReason: matched ? null : `No rules configured for ${tierLevel} level`,
    rule: matched
  };
}

/**
 * Validates that the requested scopeId belongs to the authorized ZSM hierarchy.
 * Prevents cross-ZSM scope injection (IDOR).
 */
export async function validateScopeBelongsToZsm(
  pool: Pool,
  drawLevel: DrawLevel,
  zsmId: number,
  scopeId: number
): Promise<{ valid: boolean; scopeName: string; error?: string }> {
  // 1. Verify ZSM exists and is active
  const [[zsm]]: any = await pool.query(
    "SELECT id, name, full_name, path FROM hierarchy_users WHERE id = ? AND role = 'ZSM' AND status = 'Active'",
    [zsmId]
  );
  if (!zsm) {
    return { valid: false, scopeName: '', error: `Invalid or inactive ZSM ID #${zsmId}` };
  }

  if (drawLevel === 'BSM') {
    // scopeId must be a location_id with zsm_id = zsmId
    const [[loc]]: any = await pool.query(
      'SELECT id, location_name, zsm_id FROM locations WHERE id = ?',
      [scopeId]
    );
    if (!loc) {
      return { valid: false, scopeName: '', error: `Location #${scopeId} not found` };
    }
    if (Number(loc.zsm_id) !== Number(zsmId)) {
      return {
        valid: false,
        scopeName: loc.location_name,
        error: `Location "${loc.location_name}" (ID #${scopeId}) belongs to ZSM #${loc.zsm_id}, not selected ZSM #${zsmId}`
      };
    }
    return { valid: true, scopeName: loc.location_name };
  }

  if (drawLevel === 'ASM') {
    // scopeId must be an ASM under zsm's path
    const [[asm]]: any = await pool.query(
      "SELECT id, name, full_name, path FROM hierarchy_users WHERE id = ? AND role = 'ASM' AND status = 'Active'",
      [scopeId]
    );
    if (!asm) {
      return { valid: false, scopeName: '', error: `ASM #${scopeId} not found or inactive` };
    }
    if (!asm.path || !asm.path.startsWith(zsm.path)) {
      return {
        valid: false,
        scopeName: `${asm.name} (${asm.full_name})`,
        error: `ASM "${asm.name}" (ID #${scopeId}) does not descend from ZSM #${zsmId} (${zsm.name})`
      };
    }
    return { valid: true, scopeName: `${asm.name} (${asm.full_name || 'ASM'})` };
  }

  if (drawLevel === 'RSM') {
    // scopeId must be an RSM under zsm's path
    const [[rsm]]: any = await pool.query(
      "SELECT id, name, full_name, path FROM hierarchy_users WHERE id = ? AND role = 'RSM' AND status = 'Active'",
      [scopeId]
    );
    if (!rsm) {
      return { valid: false, scopeName: '', error: `RSM #${scopeId} not found or inactive` };
    }
    if (!rsm.path || !rsm.path.startsWith(zsm.path)) {
      return {
        valid: false,
        scopeName: `${rsm.name} (${rsm.full_name})`,
        error: `RSM "${rsm.name}" (ID #${scopeId}) does not descend from ZSM #${zsmId} (${zsm.name})`
      };
    }
    return { valid: true, scopeName: `${rsm.name} (${rsm.full_name || 'RSM'})` };
  }

  if (drawLevel === 'ZSM') {
    // scopeId must equal zsmId
    if (Number(scopeId) !== Number(zsmId)) {
      return {
        valid: false,
        scopeName: '',
        error: `Scope ID #${scopeId} does not match selected ZSM ID #${zsmId}`
      };
    }
    return { valid: true, scopeName: `${zsm.name} (${zsm.full_name || 'ZSM'})` };
  }

  return { valid: false, scopeName: '', error: `Unknown draw level: ${drawLevel}` };
}

/**
 * Builds SQL condition for hierarchy scope filtering.
 */
function buildScopeCondition(
  drawLevel: DrawLevel,
  scopeId: number | null
): { joinSql: string; whereSql: string; params: any[] } {
  switch (drawLevel) {
    case 'BSM':
      return {
        joinSql: '',
        whereSql: 'COALESCE(cou.location_id, r.location_id) = ?',
        params: [scopeId]
      };
    case 'ASM':
      return {
        joinSql: 'JOIN hierarchy_users asm ON asm.id = ? JOIN hierarchy_users bsm ON r.bsm_id = bsm.id',
        whereSql: "bsm.path LIKE CONCAT(asm.path, '%')",
        params: [scopeId]
      };
    case 'RSM':
      return {
        joinSql: 'JOIN hierarchy_users rsm ON rsm.id = ? JOIN hierarchy_users bsm ON r.bsm_id = bsm.id',
        whereSql: "bsm.path LIKE CONCAT(rsm.path, '%')",
        params: [scopeId]
      };
    case 'ZSM':
      return {
        joinSql: 'JOIN hierarchy_users zsm ON zsm.id = ? JOIN hierarchy_users bsm ON r.bsm_id = bsm.id',
        whereSql: "bsm.path LIKE CONCAT(zsm.path, '%')",
        params: [scopeId]
      };
  }
}

/**
 * Lists all draw scopes for a given draw level and ZSM.
 */
export async function getDrawScopes(
  pool: Pool,
  drawLevel: DrawLevel,
  zsmId: number
): Promise<any[]> {
  if (drawLevel === 'BSM') {
    // 1. Fetch all locations belonging to this ZSM with consistent eligibility filters
    const [locRows]: any = await pool.query(
      `SELECT 
         l.id AS location_id,
         l.location_name,
         l.display_order,
         l.zsm_id,
         COUNT(DISTINCT CASE WHEN c.id IS NOT NULL THEN cc.coupon_id ELSE NULL END) AS issued_coupons,
         COUNT(DISTINCT CASE WHEN c.id IS NOT NULL THEN cc.coupon_id ELSE NULL END) AS customer_assigned_coupons,
         COUNT(DISTINCT cou.id) AS total_retailer_coupons,
         COUNT(DISTINCT c.id) AS total_customers,
         COUNT(DISTINCT CASE 
           WHEN c.id IS NOT NULL 
             AND COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) IS NOT NULL
             AND (
               c.id IN (SELECT DISTINCT customer_id FROM winners WHERE customer_id IS NOT NULL)
               OR COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) IN (
                 SELECT DISTINCT COALESCE(NULLIF(TRIM(w.loan_number), ''), NULLIF(TRIM(w_c.loan_number), ''), NULLIF(TRIM(w_cc.loan_number), ''))
                 FROM winners w
                 JOIN customers w_c ON w.customer_id = w_c.id
                 LEFT JOIN customer_coupons w_cc ON w.coupon_id = w_cc.coupon_id
                 WHERE COALESCE(NULLIF(TRIM(w.loan_number), ''), NULLIF(TRIM(w_c.loan_number), ''), NULLIF(TRIM(w_cc.loan_number), '')) IS NOT NULL
               )
             )
           THEN COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), ''))
           ELSE NULL 
         END) AS previously_excluded_winners,
         COUNT(DISTINCT CASE 
           WHEN c.id IS NOT NULL 
             AND COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) IS NOT NULL
             AND c.id NOT IN (SELECT DISTINCT customer_id FROM winners WHERE customer_id IS NOT NULL)
             AND COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) NOT IN (
               SELECT DISTINCT COALESCE(NULLIF(TRIM(w.loan_number), ''), NULLIF(TRIM(w_c.loan_number), ''), NULLIF(TRIM(w_cc.loan_number), ''))
               FROM winners w
               JOIN customers w_c ON w.customer_id = w_c.id
               LEFT JOIN customer_coupons w_cc ON w.coupon_id = w_cc.coupon_id
               WHERE COALESCE(NULLIF(TRIM(w.loan_number), ''), NULLIF(TRIM(w_c.loan_number), ''), NULLIF(TRIM(w_cc.loan_number), '')) IS NOT NULL
             )
           THEN COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), ''))
           ELSE NULL 
         END) AS eligible_unique_customers
       FROM locations l
       LEFT JOIN retailers r ON r.location_id = l.id AND r.role = 'Retailer' AND r.payment_status = 'Paid' AND r.is_disqualified = FALSE
       LEFT JOIN coupons cou ON cou.retailer_id = r.id AND COALESCE(cou.location_id, r.location_id) = l.id
       LEFT JOIN customer_coupons cc ON cc.coupon_id = cou.id
       LEFT JOIN customers c ON cc.customer_id = c.id AND c.is_disqualified = FALSE
       WHERE l.zsm_id = ?
       GROUP BY l.id, l.location_name, l.display_order, l.zsm_id
       ORDER BY l.display_order ASC, l.location_name ASC`,
      [zsmId]
    );

    // 2. Fetch all batches (both IN_PROGRESS and COMPLETED) for this ZSM & level
    const [allBatches]: any = await pool.query(
      `SELECT batch_id, scope_id, total_winners_count, revealed_winners_count, status, created_at, completed_at
       FROM draw_batches
       WHERE zsm_id = ? AND draw_level = 'BSM'
       ORDER BY created_at DESC`,
      [zsmId]
    );
    const activeBatchMap = new Map<number, any>();
    const completedBatchMap = new Map<number, any>();
    for (const b of allBatches) {
      if (b.scope_id) {
        if (b.status === 'IN_PROGRESS' && !activeBatchMap.has(b.scope_id)) {
          activeBatchMap.set(b.scope_id, b);
        } else if (b.status === 'COMPLETED' && !completedBatchMap.has(b.scope_id)) {
          completedBatchMap.set(b.scope_id, b);
        }
      }
    }

    const isDiamond1 = await isDiamond1Zsm(pool, zsmId);
    const bsmRules = await getZsmDrawRules(pool, zsmId, 'BSM');
    const minRequired = bsmRules[0]?.min_coupons || 250;

    // 3. Resolve rule and lock status for each location
    const result = [];

    for (const loc of locRows) {
      const issued = Number(loc.issued_coupons || 0);
      const eligibleCustomers = Number(loc.eligible_unique_customers || 0);
      const ruleCheck = await resolveApplicableRule(pool, zsmId, 'BSM', issued, bsmRules);

      const activeBatch = activeBatchMap.get(loc.location_id) || null;
      const completedBatch = !activeBatch ? (completedBatchMap.get(loc.location_id) || null) : null;
      const isCompleted = Boolean(completedBatch);

      let isLocked = !ruleCheck.isEligible;
      let lockReason = ruleCheck.lockReason;
      let exclusionReason: string | null = null;

      if (isCompleted) {
        isLocked = true;
        lockReason = `Draw already completed on ${new Date(completedBatch.completed_at || completedBatch.created_at).toLocaleDateString('en-IN')}`;
        exclusionReason = `Draw already completed (Batch: ${completedBatch.batch_id} with ${completedBatch.total_winners_count} winners)`;
      } else if (issued < minRequired) {
        isLocked = true;
        lockReason = ruleCheck.lockReason;
        exclusionReason = `Not enough customer-assigned coupons: ${issued} of ${minRequired.toLocaleString('en-IN')} required.`;
      } else if (!isLocked && eligibleCustomers === 0) {
        isLocked = true;
        lockReason = 'No eligible participants (all previous winners or unassigned coupons)';
        exclusionReason = 'No eligible customer-assigned coupons (all previous winners or disqualified)';
      } else if (!isLocked) {
        exclusionReason = null;
      } else {
        exclusionReason = ruleCheck.lockReason;
      }

      const isEligible = !isLocked && !isCompleted;

      result.push({
        scope_id: loc.location_id,
        scope_name: loc.location_name,
        display_order: loc.display_order,
        issued_coupons: issued,
        customer_assigned_coupons: issued,
        total_retailer_coupons: Number(loc.total_retailer_coupons || 0),
        total_customers: Number(loc.total_customers || 0),
        previously_excluded_winners: Number(loc.previously_excluded_winners || 0),
        eligible_unique_customers: eligibleCustomers,
        min_coupons_required: minRequired,
        is_locked: isLocked,
        is_completed: isCompleted,
        is_eligible: isEligible,
        lock_reason: lockReason,
        exclusion_reason: exclusionReason,
        condition_name: ruleCheck.rule?.condition_name || (ruleCheck.isEligible ? 'Standard Draw' : 'Below Minimum Threshold'),
        total_gifts: isDiamond1 ? Math.min(ruleCheck.rule?.total_gifts || 0, 141) : (ruleCheck.rule?.total_gifts || 0),
        active_batch: activeBatch,
        completed_batch: completedBatch
      });
    }

    return result;
  }

  // ASM Level (Gold)
  if (drawLevel === 'ASM') {
    const [asmRows]: any = await pool.query(
      `SELECT 
         asm.id AS scope_id,
         asm.name AS scope_name,
         asm.full_name,
         COUNT(DISTINCT CASE WHEN c.id IS NOT NULL THEN cc.coupon_id ELSE NULL END) AS issued_coupons,
         COUNT(DISTINCT CASE WHEN c.id IS NOT NULL THEN cc.coupon_id ELSE NULL END) AS customer_assigned_coupons,
         COUNT(DISTINCT cou.id) AS total_retailer_coupons,
         COUNT(DISTINCT CASE 
           WHEN c.id IS NOT NULL 
             AND COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) IS NOT NULL
             AND (
               c.id IN (SELECT DISTINCT customer_id FROM winners WHERE customer_id IS NOT NULL)
               OR COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) IN (
                 SELECT DISTINCT COALESCE(NULLIF(TRIM(w.loan_number), ''), NULLIF(TRIM(w_c.loan_number), ''), NULLIF(TRIM(w_cc.loan_number), ''))
                 FROM winners w
                 JOIN customers w_c ON w.customer_id = w_c.id
                 LEFT JOIN customer_coupons w_cc ON w.coupon_id = w_cc.coupon_id
                 WHERE COALESCE(NULLIF(TRIM(w.loan_number), ''), NULLIF(TRIM(w_c.loan_number), ''), NULLIF(TRIM(w_cc.loan_number), '')) IS NOT NULL
               )
             )
           THEN COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), ''))
           ELSE NULL 
         END) AS previously_excluded_winners,
         COUNT(DISTINCT CASE 
           WHEN c.id IS NOT NULL 
             AND COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) IS NOT NULL
             AND c.id NOT IN (SELECT DISTINCT customer_id FROM winners WHERE customer_id IS NOT NULL)
             AND COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) NOT IN (
               SELECT DISTINCT COALESCE(NULLIF(TRIM(w.loan_number), ''), NULLIF(TRIM(w_c.loan_number), ''), NULLIF(TRIM(w_cc.loan_number), ''))
               FROM winners w
               JOIN customers w_c ON w.customer_id = w_c.id
               LEFT JOIN customer_coupons w_cc ON w.coupon_id = w_cc.coupon_id
               WHERE COALESCE(NULLIF(TRIM(w.loan_number), ''), NULLIF(TRIM(w_c.loan_number), ''), NULLIF(TRIM(w_cc.loan_number), '')) IS NOT NULL
             )
           THEN COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), ''))
           ELSE NULL 
         END) AS eligible_unique_customers
       FROM hierarchy_users asm
       JOIN hierarchy_users zsm ON zsm.id = ?
       LEFT JOIN hierarchy_users bsm ON bsm.path LIKE CONCAT(asm.path, '%') AND bsm.role = 'BSM'
       LEFT JOIN retailers r ON r.bsm_id = bsm.id AND r.role = 'Retailer' AND r.payment_status = 'Paid' AND r.is_disqualified = FALSE
       LEFT JOIN customer_coupons cc ON cc.retailer_id = r.id
       LEFT JOIN coupons cou ON cou.id = cc.coupon_id
       LEFT JOIN customers c ON cc.customer_id = c.id AND c.is_disqualified = FALSE
       WHERE asm.role = 'ASM' AND asm.path LIKE CONCAT(zsm.path, '%') AND asm.status = 'Active'
       GROUP BY asm.id, asm.name, asm.full_name
       ORDER BY asm.name ASC`,
      [zsmId]
    );

    const [allBatches]: any = await pool.query(
      `SELECT batch_id, scope_id, total_winners_count, revealed_winners_count, status, created_at, completed_at
       FROM draw_batches
       WHERE zsm_id = ? AND draw_level = 'ASM'
       ORDER BY created_at DESC`,
      [zsmId]
    );
    const activeMap = new Map<number, any>();
    const completedMap = new Map<number, any>();
    for (const b of allBatches) {
      if (b.scope_id) {
        if (b.status === 'IN_PROGRESS' && !activeMap.has(b.scope_id)) {
          activeMap.set(b.scope_id, b);
        } else if (b.status === 'COMPLETED' && !completedMap.has(b.scope_id)) {
          completedMap.set(b.scope_id, b);
        }
      }
    }

    const asmRules = await getZsmDrawRules(pool, zsmId, 'ASM');
    const asmRule = asmRules[0] || null;
    return (asmRows || []).map((a: any) => {
      const eligible = Number(a.eligible_unique_customers || 0);
      const activeBatch = activeMap.get(a.scope_id) || null;
      const completedBatch = !activeBatch ? (completedMap.get(a.scope_id) || null) : null;
      const isCompleted = Boolean(completedBatch);

      let isLocked = !asmRule || eligible === 0 || isCompleted;
      let lockReason = !asmRule
        ? 'No rules configured for ASM level'
        : (isCompleted ? `Draw already completed on ${new Date(completedBatch.completed_at || completedBatch.created_at).toLocaleDateString('en-IN')}` : (eligible === 0 ? 'No eligible participants (all previous winners or unassigned coupons)' : null));
      let exclusionReason: string | null = null;
      if (isCompleted) {
        exclusionReason = `Draw already completed (Batch: ${completedBatch.batch_id} with ${completedBatch.total_winners_count} winners)`;
      } else if (!asmRule) {
        exclusionReason = 'No applicable rule configured for ASM level';
      } else if (eligible === 0) {
        exclusionReason = 'No eligible customer-assigned coupons (all previous winners or unassigned)';
      }

      return {
        scope_id: a.scope_id,
        scope_name: `${a.scope_name} (${a.full_name || 'ASM'})`,
        issued_coupons: Number(a.issued_coupons || 0),
        customer_assigned_coupons: Number(a.customer_assigned_coupons || 0),
        total_retailer_coupons: Number(a.total_retailer_coupons || 0),
        eligible_unique_customers: eligible,
        previously_excluded_winners: Number(a.previously_excluded_winners || 0),
        min_coupons_required: 1,
        is_locked: isLocked,
        is_completed: isCompleted,
        is_eligible: !isLocked && !isCompleted,
        lock_reason: lockReason,
        exclusion_reason: exclusionReason,
        condition_name: asmRule?.condition_name || 'ASM Gold Draw (Honda Activa)',
        total_gifts: asmRule?.total_gifts || 1,
        active_batch: activeBatch,
        completed_batch: completedBatch
      };
    });
  }

  // RSM Level (Platinum)
  if (drawLevel === 'RSM') {
    const [rsmRows]: any = await pool.query(
      `SELECT 
         rsm.id AS scope_id,
         rsm.name AS scope_name,
         rsm.full_name,
         COUNT(DISTINCT CASE WHEN c.id IS NOT NULL THEN cc.coupon_id ELSE NULL END) AS issued_coupons,
         COUNT(DISTINCT CASE WHEN c.id IS NOT NULL THEN cc.coupon_id ELSE NULL END) AS customer_assigned_coupons,
         COUNT(DISTINCT cou.id) AS total_retailer_coupons,
         COUNT(DISTINCT CASE 
           WHEN c.id IS NOT NULL 
             AND COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) IS NOT NULL
             AND (
               c.id IN (SELECT DISTINCT customer_id FROM winners WHERE customer_id IS NOT NULL)
               OR COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) IN (
                 SELECT DISTINCT COALESCE(NULLIF(TRIM(w.loan_number), ''), NULLIF(TRIM(w_c.loan_number), ''), NULLIF(TRIM(w_cc.loan_number), ''))
                 FROM winners w
                 JOIN customers w_c ON w.customer_id = w_c.id
                 LEFT JOIN customer_coupons w_cc ON w.coupon_id = w_cc.coupon_id
                 WHERE COALESCE(NULLIF(TRIM(w.loan_number), ''), NULLIF(TRIM(w_c.loan_number), ''), NULLIF(TRIM(w_cc.loan_number), '')) IS NOT NULL
               )
             )
           THEN COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), ''))
           ELSE NULL 
         END) AS previously_excluded_winners,
         COUNT(DISTINCT CASE 
           WHEN c.id IS NOT NULL 
             AND COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) IS NOT NULL
             AND c.id NOT IN (SELECT DISTINCT customer_id FROM winners WHERE customer_id IS NOT NULL)
             AND COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) NOT IN (
               SELECT DISTINCT COALESCE(NULLIF(TRIM(w.loan_number), ''), NULLIF(TRIM(w_c.loan_number), ''), NULLIF(TRIM(w_cc.loan_number), ''))
               FROM winners w
               JOIN customers w_c ON w.customer_id = w_c.id
               LEFT JOIN customer_coupons w_cc ON w.coupon_id = w_cc.coupon_id
               WHERE COALESCE(NULLIF(TRIM(w.loan_number), ''), NULLIF(TRIM(w_c.loan_number), ''), NULLIF(TRIM(w_cc.loan_number), '')) IS NOT NULL
             )
           THEN COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), ''))
           ELSE NULL 
         END) AS eligible_unique_customers
       FROM hierarchy_users rsm
       JOIN hierarchy_users zsm ON zsm.id = ?
       LEFT JOIN hierarchy_users bsm ON bsm.path LIKE CONCAT(rsm.path, '%') AND bsm.role = 'BSM'
       LEFT JOIN retailers r ON r.bsm_id = bsm.id AND r.role = 'Retailer' AND r.payment_status = 'Paid' AND r.is_disqualified = FALSE
       LEFT JOIN customer_coupons cc ON cc.retailer_id = r.id
       LEFT JOIN coupons cou ON cou.id = cc.coupon_id
       LEFT JOIN customers c ON cc.customer_id = c.id AND c.is_disqualified = FALSE
       WHERE rsm.role = 'RSM' AND rsm.path LIKE CONCAT(zsm.path, '%') AND rsm.status = 'Active'
       GROUP BY rsm.id, rsm.name, rsm.full_name
       ORDER BY rsm.name ASC`,
      [zsmId]
    );

    const [allBatches]: any = await pool.query(
      `SELECT batch_id, scope_id, total_winners_count, revealed_winners_count, status, created_at, completed_at
       FROM draw_batches
       WHERE zsm_id = ? AND draw_level = 'RSM'
       ORDER BY created_at DESC`,
      [zsmId]
    );
    const activeMap = new Map<number, any>();
    const completedMap = new Map<number, any>();
    for (const b of allBatches) {
      if (b.scope_id) {
        if (b.status === 'IN_PROGRESS' && !activeMap.has(b.scope_id)) {
          activeMap.set(b.scope_id, b);
        } else if (b.status === 'COMPLETED' && !completedMap.has(b.scope_id)) {
          completedMap.set(b.scope_id, b);
        }
      }
    }

    const rsmRules = await getZsmDrawRules(pool, zsmId, 'RSM');
    const rsmRule = rsmRules[0] || null;
    return (rsmRows || []).map((r: any) => {
      const eligible = Number(r.eligible_unique_customers || 0);
      const activeBatch = activeMap.get(r.scope_id) || null;
      const completedBatch = !activeBatch ? (completedMap.get(r.scope_id) || null) : null;
      const isCompleted = Boolean(completedBatch);

      let isLocked = !rsmRule || eligible === 0 || isCompleted;
      let lockReason = !rsmRule
        ? 'No rules configured for RSM level'
        : (isCompleted ? `Draw already completed on ${new Date(completedBatch.completed_at || completedBatch.created_at).toLocaleDateString('en-IN')}` : (eligible === 0 ? 'No eligible participants (all previous winners or unassigned coupons)' : null));
      let exclusionReason: string | null = null;
      if (isCompleted) {
        exclusionReason = `Draw already completed (Batch: ${completedBatch.batch_id} with ${completedBatch.total_winners_count} winners)`;
      } else if (!rsmRule) {
        exclusionReason = 'No applicable rule configured for RSM level';
      } else if (eligible === 0) {
        exclusionReason = 'No eligible customer-assigned coupons (all previous winners or unassigned)';
      }

      return {
        scope_id: r.scope_id,
        scope_name: `${r.scope_name} (${r.full_name || 'RSM'})`,
        issued_coupons: Number(r.issued_coupons || 0),
        customer_assigned_coupons: Number(r.customer_assigned_coupons || 0),
        total_retailer_coupons: Number(r.total_retailer_coupons || 0),
        eligible_unique_customers: eligible,
        previously_excluded_winners: Number(r.previously_excluded_winners || 0),
        min_coupons_required: 1,
        is_locked: isLocked,
        is_completed: isCompleted,
        is_eligible: !isLocked && !isCompleted,
        lock_reason: lockReason,
        exclusion_reason: exclusionReason,
        condition_name: rsmRule?.condition_name || 'RSM Platinum Draw (Alto Car)',
        total_gifts: rsmRule?.total_gifts || 1,
        active_batch: activeBatch,
        completed_batch: completedBatch
      };
    });
  }

  // ZSM Level (Diamond)
  const [[zsmRow]]: any = await pool.query(
    `SELECT 
       zsm.id AS scope_id,
       zsm.name AS scope_name,
       zsm.full_name,
       COUNT(DISTINCT CASE WHEN c.id IS NOT NULL THEN cc.coupon_id ELSE NULL END) AS issued_coupons,
       COUNT(DISTINCT CASE WHEN c.id IS NOT NULL THEN cc.coupon_id ELSE NULL END) AS customer_assigned_coupons,
       COUNT(DISTINCT cou.id) AS total_retailer_coupons,
       COUNT(DISTINCT CASE 
         WHEN c.id IS NOT NULL 
           AND COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) IS NOT NULL
           AND (
             c.id IN (SELECT DISTINCT customer_id FROM winners WHERE customer_id IS NOT NULL)
             OR COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) IN (
               SELECT DISTINCT COALESCE(NULLIF(TRIM(w.loan_number), ''), NULLIF(TRIM(w_c.loan_number), ''), NULLIF(TRIM(w_cc.loan_number), ''))
               FROM winners w
               JOIN customers w_c ON w.customer_id = w_c.id
               LEFT JOIN customer_coupons w_cc ON w.coupon_id = w_cc.coupon_id
               WHERE COALESCE(NULLIF(TRIM(w.loan_number), ''), NULLIF(TRIM(w_c.loan_number), ''), NULLIF(TRIM(w_cc.loan_number), '')) IS NOT NULL
             )
           )
         THEN COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), ''))
         ELSE NULL 
       END) AS previously_excluded_winners,
       COUNT(DISTINCT CASE 
         WHEN c.id IS NOT NULL 
           AND COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) IS NOT NULL
           AND c.id NOT IN (SELECT DISTINCT customer_id FROM winners WHERE customer_id IS NOT NULL)
           AND COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) NOT IN (
             SELECT DISTINCT COALESCE(NULLIF(TRIM(w.loan_number), ''), NULLIF(TRIM(w_c.loan_number), ''), NULLIF(TRIM(w_cc.loan_number), ''))
             FROM winners w
             JOIN customers w_c ON w.customer_id = w_c.id
             LEFT JOIN customer_coupons w_cc ON w.coupon_id = w_cc.coupon_id
             WHERE COALESCE(NULLIF(TRIM(w.loan_number), ''), NULLIF(TRIM(w_c.loan_number), ''), NULLIF(TRIM(w_cc.loan_number), '')) IS NOT NULL
           )
         THEN COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), ''))
         ELSE NULL 
       END) AS eligible_unique_customers
     FROM hierarchy_users zsm
     LEFT JOIN hierarchy_users bsm ON bsm.path LIKE CONCAT(zsm.path, '%') AND bsm.role = 'BSM'
     LEFT JOIN retailers r ON r.bsm_id = bsm.id AND r.role = 'Retailer' AND r.payment_status = 'Paid' AND r.is_disqualified = FALSE
     LEFT JOIN coupons cou ON cou.retailer_id = r.id
     LEFT JOIN customer_coupons cc ON cc.coupon_id = cou.id
     LEFT JOIN customers c ON cc.customer_id = c.id AND c.is_disqualified = FALSE
     WHERE zsm.id = ?
     GROUP BY zsm.id, zsm.name, zsm.full_name`,
    [zsmId]
  );

  const [allZsmBatches]: any = await pool.query(
    `SELECT batch_id, scope_id, total_winners_count, revealed_winners_count, status, created_at, completed_at
     FROM draw_batches
     WHERE zsm_id = ? AND draw_level = 'ZSM'
     ORDER BY created_at DESC`,
    [zsmId]
  );
  const activeZsmBatch = allZsmBatches?.find((b: any) => b.status === 'IN_PROGRESS') || null;
  const completedZsmBatch = !activeZsmBatch ? (allZsmBatches?.find((b: any) => b.status === 'COMPLETED') || null) : null;
  const isZsmCompleted = Boolean(completedZsmBatch);

  const zsmRules = await getZsmDrawRules(pool, zsmId, 'ZSM');
  const zsmRule = zsmRules[0] || null;
  const zsmEligible = Number(zsmRow?.eligible_unique_customers || 0);
  let zsmIsLocked = !zsmRule || zsmEligible === 0 || isZsmCompleted;
  let zsmLockReason = !zsmRule
    ? 'No rules configured for ZSM level'
    : (isZsmCompleted ? `Draw already completed on ${new Date(completedZsmBatch.completed_at || completedZsmBatch.created_at).toLocaleDateString('en-IN')}` : (zsmEligible === 0 ? 'No eligible participants (all previous winners or unassigned coupons)' : null));
  let zsmExclusionReason: string | null = null;
  if (isZsmCompleted) {
    zsmExclusionReason = `Draw already completed (Batch: ${completedZsmBatch.batch_id} with ${completedZsmBatch.total_winners_count} winners)`;
  } else if (!zsmRule) {
    zsmExclusionReason = 'No applicable rule configured for ZSM level';
  } else if (zsmEligible === 0) {
    zsmExclusionReason = 'No eligible customer-assigned coupons (all previous winners or unassigned)';
  }

  return [{
    scope_id: zsmId,
    scope_name: `${zsmRow?.scope_name || 'Diamond'} (${zsmRow?.full_name || 'ZSM'})`,
    issued_coupons: Number(zsmRow?.issued_coupons || 0),
    customer_assigned_coupons: Number(zsmRow?.customer_assigned_coupons || 0),
    total_retailer_coupons: Number(zsmRow?.total_retailer_coupons || 0),
    eligible_unique_customers: zsmEligible,
    previously_excluded_winners: Number(zsmRow?.previously_excluded_winners || 0),
    min_coupons_required: 1,
    is_locked: zsmIsLocked,
    is_completed: isZsmCompleted,
    is_eligible: !zsmIsLocked && !isZsmCompleted,
    lock_reason: zsmLockReason,
    exclusion_reason: zsmExclusionReason,
    condition_name: zsmRule?.condition_name || 'ZSM Diamond Draw (117 Prizes)',
    total_gifts: zsmRule?.total_gifts || 117,
    active_batch: activeZsmBatch,
    completed_batch: completedZsmBatch
  }];
}

/**
 * Previews the proposed gift allocation and participant eligibility before starting a draw.
 */
export async function previewDrawScope(
  pool: Pool,
  drawLevel: DrawLevel,
  zsmId: number,
  scopeId: number
): Promise<any> {
  // 1. Validate scope belongs to authorized ZSM hierarchy
  const validation = await validateScopeBelongsToZsm(pool, drawLevel, zsmId, scopeId);
  if (!validation.valid) {
    return {
      draw_level: drawLevel,
      zsm_id: zsmId,
      scope_id: scopeId,
      scope_name: validation.scopeName || `Invalid Scope #${scopeId}`,
      issued_coupons: 0,
      customer_assigned_coupons: 0,
      eligible_unique_customers: 0,
      previously_excluded_winners: 0,
      is_locked: true,
      lock_reason: validation.error || 'Scope does not belong to authorized ZSM hierarchy.',
      undersubscribed_warning: null,
      applicable_condition: null,
      total_gifts: 0,
      gift_breakdown: [],
      inventory_status: [],
      has_inventory_shortage: false,
      active_batch: null,
      rule: null
    };
  }
  const scopeName = validation.scopeName;

  // 2. Count customer-assigned coupons and eligible customers using consistent rules
  const scopeCond = buildScopeCondition(drawLevel, scopeId);
  const [[counts]]: any = await pool.query(
    `SELECT 
       COUNT(DISTINCT CASE WHEN c.id IS NOT NULL THEN cc.coupon_id ELSE NULL END) AS issued_coupons,
       COUNT(DISTINCT CASE WHEN c.id IS NOT NULL THEN cc.coupon_id ELSE NULL END) AS customer_assigned_coupons,
       COUNT(DISTINCT cou.id) AS total_retailer_coupons,
       COUNT(DISTINCT CASE 
         WHEN c.id IS NOT NULL 
           AND COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) IS NOT NULL
           AND c.id NOT IN (SELECT DISTINCT customer_id FROM winners WHERE customer_id IS NOT NULL)
           AND COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) NOT IN (
             SELECT DISTINCT COALESCE(NULLIF(TRIM(w.loan_number), ''), NULLIF(TRIM(w_c.loan_number), ''), NULLIF(TRIM(w_cc.loan_number), ''))
             FROM winners w
             JOIN customers w_c ON w.customer_id = w_c.id
             LEFT JOIN customer_coupons w_cc ON w.coupon_id = w_cc.coupon_id
             WHERE COALESCE(NULLIF(TRIM(w.loan_number), ''), NULLIF(TRIM(w_c.loan_number), ''), NULLIF(TRIM(w_cc.loan_number), '')) IS NOT NULL
           )
         THEN COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), ''))
         ELSE NULL 
       END) AS eligible_unique_customers,
       COUNT(DISTINCT CASE 
         WHEN c.id IS NOT NULL 
           AND COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) IS NOT NULL
           AND (
             c.id IN (SELECT DISTINCT customer_id FROM winners WHERE customer_id IS NOT NULL)
             OR COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) IN (
               SELECT DISTINCT COALESCE(NULLIF(TRIM(w.loan_number), ''), NULLIF(TRIM(w_c.loan_number), ''), NULLIF(TRIM(w_cc.loan_number), ''))
               FROM winners w
               JOIN customers w_c ON w.customer_id = w_c.id
               LEFT JOIN customer_coupons w_cc ON w.coupon_id = w_cc.coupon_id
               WHERE COALESCE(NULLIF(TRIM(w.loan_number), ''), NULLIF(TRIM(w_c.loan_number), ''), NULLIF(TRIM(w_cc.loan_number), '')) IS NOT NULL
             )
           )
         THEN COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), ''))
         ELSE NULL 
       END) AS previously_excluded_winners
     FROM coupons cou
     JOIN retailers r ON cou.retailer_id = r.id AND r.role = 'Retailer' AND r.payment_status = 'Paid' AND r.is_disqualified = FALSE
     ${scopeCond.joinSql}
     LEFT JOIN customer_coupons cc ON cc.coupon_id = cou.id
     LEFT JOIN customers c ON cc.customer_id = c.id AND c.is_disqualified = FALSE
     WHERE ${scopeCond.whereSql}`,
    scopeCond.params
  );

  const issuedCoupons = Number(counts?.issued_coupons || 0);
  const eligibleUniqueCustomers = Number(counts?.eligible_unique_customers || 0);
  const previouslyExcluded = Number(counts?.previously_excluded_winners || 0);

  const isDiamond1 = await isDiamond1Zsm(pool, zsmId);

  // 3. Resolve Rule
  const ruleCheck = await resolveApplicableRule(pool, zsmId, drawLevel, issuedCoupons);

  let isLocked = !ruleCheck.isEligible;
  let lockReason = ruleCheck.lockReason;
  if (!isLocked && eligibleUniqueCustomers === 0) {
    isLocked = true;
    lockReason = 'No eligible participants (all previous winners or unassigned coupons)';
  }

  // 3b. Check if completed batch already exists for this scope
  const [completedBatches]: any = await pool.query(
    `SELECT batch_id, total_winners_count, revealed_winners_count, status, created_at, completed_at
     FROM draw_batches
     WHERE zsm_id = ? AND draw_level = ? AND scope_id = ? AND status = 'COMPLETED'
     ORDER BY created_at DESC
     LIMIT 1`,
    [zsmId, drawLevel, scopeId]
  );
  const completedBatch = completedBatches?.[0] || null;
  const isCompleted = Boolean(completedBatch);
  if (isCompleted) {
    isLocked = true;
    lockReason = `Draw already completed for this scope (Batch: ${completedBatch.batch_id}).`;
  }

  // 4. Check inventory for the gift breakdown
  let giftBreakdown = ruleCheck.rule?.gift_breakdown || [];
  if (isDiamond1 && drawLevel === 'BSM') {
    let running = 0;
    const capped = [];
    for (const g of giftBreakdown) {
      const qty = Number(g.quantity || 0);
      if (running + qty <= 141) {
        capped.push(g);
        running += qty;
      } else if (running < 141) {
        capped.push({ ...g, quantity: 141 - running });
        running = 141;
      }
    }
    giftBreakdown = capped;
  }
  const inventoryStatus: any[] = [];
  let hasInventoryShortage = false;

  if (giftBreakdown.length > 0) {
    const prizeIds = giftBreakdown.map(g => g.prize_id);

    // Check ZSM-specific allocated inventory first
    let zsmInvMap = new Map<number, any>();
    try {
      const [zsmRows]: any = await pool.query(
        `SELECT prize_id, allocated_quantity, drawn_quantity, (allocated_quantity - drawn_quantity) AS remaining_quantity
         FROM zsm_prize_inventory
         WHERE zsm_id = ? AND prize_id IN (?)`,
        [zsmId, prizeIds]
      );
      for (const zi of (zsmRows || [])) zsmInvMap.set(zi.prize_id, zi);
    } catch (e) {
      // Fallback if table not present in mock environments
    }

    const [prizes]: any = await pool.query(
      `SELECT id, name, total_quantity, drawn_quantity, (total_quantity - drawn_quantity) AS remaining_quantity
       FROM prizes WHERE id IN (?)`,
      [prizeIds]
    );
    const prizeMap = new Map<number, any>();
    for (const p of prizes) prizeMap.set(p.id, p);

    for (const g of giftBreakdown) {
      const p = prizeMap.get(g.prize_id);
      const zsmRow = zsmInvMap.get(g.prize_id);
      const remaining = zsmRow !== undefined
        ? Math.max(0, Number(zsmRow.remaining_quantity || 0))
        : Math.max(0, Number(p?.remaining_quantity || 0));
      const shortage = remaining < g.quantity;
      if (shortage) hasInventoryShortage = true;
      inventoryStatus.push({
        prize_id: g.prize_id,
        name: g.name,
        requested_quantity: g.quantity,
        available_quantity: remaining,
        shortage
      });
    }
  }

  // 5. Check if an active batch already exists
  const [activeBatches]: any = await pool.query(
    `SELECT batch_id, total_winners_count, revealed_winners_count, status, created_at
     FROM draw_batches
     WHERE zsm_id = ? AND draw_level = ? AND scope_id = ? AND status = 'IN_PROGRESS'`,
    [zsmId, drawLevel, scopeId]
  );

  if (isDiamond1 && drawLevel === 'BSM' && activeBatches?.[0] && activeBatches[0].total_winners_count > 141) {
    isLocked = true;
    lockReason = `Unsafe batch execution blocked: Active draw batch ${activeBatches[0].batch_id} has ${activeBatches[0].total_winners_count} planned gifts, exceeding Diamond1 maximum limit of 141 gifts. Discrepancy reported; execution halted.`;
  }

  // 6. Check for undersubscribed participant allocation warning
  let totalGifts = ruleCheck.rule?.total_gifts || 0;
  if (isDiamond1 && drawLevel === 'BSM') {
    totalGifts = Math.min(totalGifts, 141);
  }
  let undersubscribedWarning: string | null = null;
  if (!isLocked && totalGifts > 0 && eligibleUniqueCustomers < totalGifts) {
    undersubscribedWarning = `Undersubscribed draw: Only ${eligibleUniqueCustomers} eligible unique participants available for ${totalGifts} configured gifts. Top ${eligibleUniqueCustomers} prizes will be awarded by tier priority.`;
  }

  // 6b. Fetch sample eligible participants for preview transparency (grouped by unique loan number)
  let sampleParticipants: any[] = [];
  if (eligibleUniqueCustomers > 0) {
    const [sampleRows]: any = await pool.query(
      `SELECT 
         cc.coupon_id,
         cc.customer_id,
         c.name AS customer_name,
         c.mobile AS customer_mobile,
         COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) AS loan_number,
         r.id AS retailer_id,
         r.shop_name
       FROM customer_coupons cc
       JOIN customers c ON cc.customer_id = c.id
       JOIN coupons cou ON cc.coupon_id = cou.id
       JOIN retailers r ON cou.retailer_id = r.id
       ${scopeCond.joinSql}
       WHERE c.is_disqualified = FALSE
         AND r.role = 'Retailer'
         AND r.is_disqualified = FALSE
         AND r.payment_status = 'Paid'
         AND ${scopeCond.whereSql}
         AND COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) IS NOT NULL
         AND cc.customer_id NOT IN (SELECT DISTINCT customer_id FROM winners WHERE customer_id IS NOT NULL)
         AND cc.coupon_id NOT IN (SELECT coupon_id FROM winners)
         AND COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) NOT IN (
           SELECT DISTINCT COALESCE(NULLIF(TRIM(w.loan_number), ''), NULLIF(TRIM(w_c.loan_number), ''), NULLIF(TRIM(w_cc.loan_number), ''))
           FROM winners w
           JOIN customers w_c ON w.customer_id = w_c.id
           LEFT JOIN customer_coupons w_cc ON w.coupon_id = w_cc.coupon_id
           WHERE COALESCE(NULLIF(TRIM(w.loan_number), ''), NULLIF(TRIM(w_c.loan_number), ''), NULLIF(TRIM(w_cc.loan_number), '')) IS NOT NULL
         )
       ORDER BY c.name ASC, cc.coupon_id ASC
       LIMIT 1000`,
      scopeCond.params
    );

    const loanMap = new Map<string, any>();
    for (const row of sampleRows) {
      const loanNo = String(row.loan_number || '').trim();
      if (!loanNo) continue; // Exclude empty or missing loan numbers
      if (!loanMap.has(loanNo)) {
        loanMap.set(loanNo, {
          customer_id: row.customer_id,
          customer_name: row.customer_name || 'Customer',
          customer_mobile: row.customer_mobile || '',
          masked_mobile: row.customer_mobile ? `+91 XXXXX X${String(row.customer_mobile).slice(-4)}` : null,
          loan_number: loanNo,
          retailer_id: row.retailer_id,
          shop_name: row.shop_name || 'Retailer',
          coupon_count: 0,
          coupons_count: 0,
          coupons: [],
          coupon_codes: []
        });
      }
      const item = loanMap.get(loanNo);
      item.coupon_count += 1;
      item.coupons_count += 1;
      item.coupons.push(row.coupon_id);
      item.coupon_codes.push(row.coupon_id);
    }
    sampleParticipants = Array.from(loanMap.values());
  }

  return {
    draw_level: drawLevel,
    zsm_id: zsmId,
    scope_id: scopeId,
    scope_name: scopeName,
    issued_coupons: issuedCoupons,
    customer_assigned_coupons: issuedCoupons,
    total_issued_coupons: issuedCoupons,
    total_retailer_coupons: Number(counts?.total_retailer_coupons || 0),
    eligible_unique_customers: eligibleUniqueCustomers,
    previously_excluded_winners: previouslyExcluded,
    is_locked: isLocked,
    lock_reason: lockReason,
    is_eligible: !isLocked && !hasInventoryShortage,
    is_completed: isCompleted,
    completed_batch: completedBatch,
    undersubscribed_warning: undersubscribedWarning,
    applicable_condition: ruleCheck.rule?.condition_name || null,
    total_gifts: totalGifts,
    gift_breakdown: giftBreakdown,
    inventory_status: inventoryStatus,
    has_inventory_shortage: hasInventoryShortage,
    active_batch: activeBatches[0] || null,
    rule: ruleCheck.rule,
    participants: sampleParticipants
  };
}

export interface ScopeParticipantItem {
  customer_id: number;
  customer_name: string;
  customer_mobile: string;
  masked_mobile?: string | null;
  loan_number: string | null;
  retailer_id: number;
  shop_name: string;
  coupon_count: number;
  coupons_count: number;
  coupons: string[];
  coupon_codes: string[];
}

/**
 * Loads the list of eligible unique customers and their assigned coupons
 * for a specific location or hierarchy scope, verifying active draw rules,
 * previous winner exclusion, and requirements for coupon issuance.
 */
export async function getScopeParticipants(
  pool: Pool,
  drawLevel: DrawLevel,
  zsmId: number,
  scopeId: number,
  options?: { limit?: number; offset?: number; search?: string }
): Promise<{
  success: boolean;
  draw_level: DrawLevel;
  zsm_id: number;
  scope_id: number;
  scope_name: string;
  is_locked: boolean;
  lock_reason: string | null;
  exclusion_reason: string | null;
  is_eligible: boolean;
  is_completed: boolean;
  completed_batch: any | null;
  active_batch: any | null;
  condition_name: string;
  total_gifts: number;
  min_coupons_required: number;
  total_assigned_coupons: number;
  customer_assigned_coupons: number;
  eligible_coupons_count: number;
  eligible_unique_customers: number;
  requires_issue: boolean;
  participants: ScopeParticipantItem[];
  total_participants_count: number;
}> {
  // 1. Validate scope belongs to authorized ZSM hierarchy
  const validation = await validateScopeBelongsToZsm(pool, drawLevel, zsmId, scopeId);
  if (!validation.valid) {
    throw new Error(validation.error || 'Scope does not belong to authorized ZSM hierarchy.');
  }
  const scopeName = validation.scopeName;

  // 2. Fetch preview metrics & rule resolution
  const preview = await previewDrawScope(pool, drawLevel, zsmId, scopeId);

  const isDiamond1 = await isDiamond1Zsm(pool, zsmId);
  const rules = await getZsmDrawRules(pool, zsmId, drawLevel);
  const minRequired = drawLevel === 'BSM'
    ? (rules[0]?.min_coupons || 250)
    : (rules[0]?.min_coupons || 1);

  // 3. Query all eligible coupons for this scope
  const scopeCond = buildScopeCondition(drawLevel, scopeId);
  const [coupons]: any = await pool.query(
    `SELECT 
       cc.coupon_id,
       cc.customer_id,
       c.name AS customer_name,
       c.mobile AS customer_mobile,
       COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) AS loan_number,
       r.id AS retailer_id,
       r.shop_name
     FROM customer_coupons cc
     JOIN customers c ON cc.customer_id = c.id
     JOIN coupons cou ON cc.coupon_id = cou.id
     JOIN retailers r ON cou.retailer_id = r.id
     ${scopeCond.joinSql}
     WHERE c.is_disqualified = FALSE
       AND r.role = 'Retailer'
       AND r.is_disqualified = FALSE
       AND r.payment_status = 'Paid'
       AND ${scopeCond.whereSql}
       AND COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) IS NOT NULL
       AND cc.customer_id NOT IN (SELECT DISTINCT customer_id FROM winners WHERE customer_id IS NOT NULL)
       AND cc.coupon_id NOT IN (SELECT coupon_id FROM winners)
       AND COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) NOT IN (
         SELECT DISTINCT COALESCE(NULLIF(TRIM(w.loan_number), ''), NULLIF(TRIM(w_c.loan_number), ''), NULLIF(TRIM(w_cc.loan_number), ''))
         FROM winners w
         JOIN customers w_c ON w.customer_id = w_c.id
         LEFT JOIN customer_coupons w_cc ON w.coupon_id = w_cc.coupon_id
         WHERE COALESCE(NULLIF(TRIM(w.loan_number), ''), NULLIF(TRIM(w_c.loan_number), ''), NULLIF(TRIM(w_cc.loan_number), '')) IS NOT NULL
       )
     ORDER BY c.name ASC, cc.coupon_id ASC`,
    scopeCond.params
  );

  // Group by unique loan number
  const loanMap = new Map<string, ScopeParticipantItem>();
  for (const row of coupons) {
    const loanNo = String(row.loan_number || '').trim();
    if (!loanNo) continue; // Safely exclude missing/empty loan numbers
    if (!loanMap.has(loanNo)) {
      loanMap.set(loanNo, {
        customer_id: row.customer_id,
        customer_name: row.customer_name || 'Customer',
        customer_mobile: row.customer_mobile || '',
        masked_mobile: row.customer_mobile ? `+91 XXXXX X${String(row.customer_mobile).slice(-4)}` : null,
        loan_number: loanNo,
        retailer_id: row.retailer_id,
        shop_name: row.shop_name || 'Retailer',
        coupon_count: 0,
        coupons_count: 0,
        coupons: [],
        coupon_codes: []
      });
    }
    const item = loanMap.get(loanNo)!;
    item.coupon_count += 1;
    item.coupons_count += 1;
    item.coupons.push(row.coupon_id);
    item.coupon_codes.push(row.coupon_id);
  }

  let allParticipants = Array.from(loanMap.values());

  // Search filter if provided
  if (options?.search && options.search.trim()) {
    const q = options.search.trim().toLowerCase();
    allParticipants = allParticipants.filter(p =>
      p.customer_name.toLowerCase().includes(q) ||
      p.customer_mobile.includes(q) ||
      (p.loan_number && p.loan_number.toLowerCase().includes(q)) ||
      p.shop_name.toLowerCase().includes(q) ||
      p.coupons.some(c => c.toLowerCase().includes(q))
    );
  }

  const totalParticipantsCount = allParticipants.length;
  const offset = options?.offset || 0;
  const limit = options?.limit || 500;
  const paginated = allParticipants.slice(offset, offset + limit);

  // Determine if issuing coupons is actually required:
  // ONLY required if draw is NOT completed and customer-assigned coupons are below minimum threshold
  const totalAssigned = preview.customer_assigned_coupons;
  const requiresIssue = !preview.is_completed && totalAssigned < minRequired;
  let exclusionReason = preview.lock_reason;
  if (!preview.is_completed && totalAssigned < minRequired) {
    exclusionReason = `Not enough customer-assigned coupons: ${totalAssigned} of ${minRequired.toLocaleString('en-IN')} required.`;
  }

  return {
    success: true,
    draw_level: drawLevel,
    zsm_id: zsmId,
    scope_id: scopeId,
    scope_name: scopeName,
    is_locked: preview.is_locked,
    lock_reason: preview.lock_reason,
    exclusion_reason: exclusionReason,
    is_eligible: preview.is_eligible,
    is_completed: preview.is_completed,
    completed_batch: preview.completed_batch,
    active_batch: preview.active_batch,
    condition_name: preview.applicable_condition || 'Below Minimum Threshold',
    total_gifts: preview.total_gifts,
    min_coupons_required: minRequired,
    total_assigned_coupons: totalAssigned,
    customer_assigned_coupons: totalAssigned,
    eligible_coupons_count: coupons.length,
    eligible_unique_customers: preview.eligible_unique_customers,
    requires_issue: requiresIssue,
    participants: paginated,
    total_participants_count: totalParticipantsCount
  };
}

/**
 * Creates one draw batch for a location or hierarchy scope, selects and persists
 * all winners upfront in a single safe database transaction.
 * Concurrency-Safe: Serialized with MySQL application locks.
 * Idempotent: If an active batch already exists, recovers and returns it!
 */
export async function createDrawBatch(
  pool: Pool,
  params: {
    drawLevel: DrawLevel;
    zsmId: number;
    scopeId: number;
    adminUserId: number;
  }
): Promise<{
  success: boolean;
  recovered: boolean;
  batch_id: string;
  total_winners_count: number;
  revealed_winners_count: number;
  current_reveal_index: number;
  current_winner: any;
  revealed_winners?: any[];
  all_winners?: any[];
  wheel_segments: WheelSegment[];
  winning_index: number;
  message: string;
}> {
  const { drawLevel, zsmId, scopeId, adminUserId } = params;

  // 1. Concurrency-Safe Serialization: Acquire application lock for this scope
  const lockKey = `dhanlakshmi_draw_batch_${drawLevel}_${scopeId}`;
  const lockConn = await pool.getConnection();
  let lockAcquired = false;

  try {
    const [lockRes]: any = await lockConn.query('SELECT GET_LOCK(?, 15) AS locked', [lockKey]);
    if (!lockRes?.[0]?.locked) {
      throw new Error('Another draw batch creation is currently in progress for this scope. Please wait.');
    }
    lockAcquired = true;

    // 2. Validate scope belongs to authorized ZSM hierarchy
    const validation = await validateScopeBelongsToZsm(pool, drawLevel, zsmId, scopeId);
    if (!validation.valid) {
      throw new Error(validation.error || 'Scope does not belong to authorized ZSM hierarchy.');
    }

    // 3. Idempotency Check (under lock): Does an active batch already exist for this scope?
    const [existingBatches]: any = await lockConn.query(
      `SELECT * FROM draw_batches 
       WHERE zsm_id = ? AND draw_level = ? AND scope_id = ? AND status = 'IN_PROGRESS' 
       LIMIT 1`,
      [zsmId, drawLevel, scopeId]
    );

    const isDiamond1 = await isDiamond1Zsm(pool, zsmId);

    if (existingBatches && existingBatches.length > 0) {
      const existing = existingBatches[0];
      if (isDiamond1 && drawLevel === 'BSM' && existing.total_winners_count > 141) {
        throw new Error(
          `Unsafe batch execution blocked: Existing draw batch ${existing.batch_id} has ${existing.total_winners_count} planned gifts, which exceeds the Diamond1 maximum limit of 141 gifts. Discrepancy reported; execution halted.`
        );
      }
      const [winners]: any = await lockConn.query(
        `SELECT 
           w.*, 
           p.name AS prize_name, 
           p.image_url AS prize_image, 
           p.tier AS prize_tier,
           c.name AS customer_name, 
           c.mobile AS customer_mobile, 
           COALESCE(NULLIF(TRIM(w.loan_number), ''), NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) AS loan_number,
           r.shop_name
         FROM winners w
         JOIN prizes p ON w.prize_id = p.id
         JOIN customers c ON w.customer_id = c.id
         LEFT JOIN customer_coupons cc ON w.coupon_id = cc.coupon_id
         JOIN retailers r ON w.retailer_id = r.id
         WHERE w.batch_id = ?
         ORDER BY w.reveal_order ASC`,
        [existing.batch_id]
      );

      const nextWinner = winners.find((w: any) => !w.announced);
      if (!nextWinner) {
        // All announced, mark completed
        await lockConn.query(
          "UPDATE draw_batches SET status = 'COMPLETED', completed_at = NOW() WHERE batch_id = ?",
          [existing.batch_id]
        );
      } else {
        const { segments, winningIndex } = generateWheelSegments(nextWinner, winners);
        return {
          success: true,
          recovered: true,
          batch_id: existing.batch_id,
          total_winners_count: existing.total_winners_count,
          revealed_winners_count: existing.revealed_winners_count,
          current_reveal_index: existing.revealed_winners_count,
          current_winner: nextWinner,
          revealed_winners: winners.filter((w: any) => w.announced),
          all_winners: winners,
          wheel_segments: segments,
          winning_index: winningIndex,
          message: 'Recovered active draw batch successfully.'
        };
      }
    }

    // 4. Perform Preview & Eligibility Checks
    const preview = await previewDrawScope(pool, drawLevel, zsmId, scopeId);
    if (preview.is_locked) {
      throw new Error(preview.lock_reason || 'This scope is locked for lucky draw.');
    }
    if (preview.has_inventory_shortage) {
      throw new Error('Insufficient prize inventory to complete this draw.');
    }
    if (preview.eligible_unique_customers <= 0) {
      throw new Error('No eligible participants found for this draw (all previous winners or no customer coupons).');
    }

    // 5. Begin Atomic Transaction
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      // Lock prize rows with FOR UPDATE to prevent concurrency inventory races
      const prizeIds = preview.gift_breakdown.map((g: GiftItem) => g.prize_id);

      // Lock ZSM-specific inventory rows if present
      let zsmLockedMap = new Map<number, any>();
      try {
        const [lockedZsmInv]: any = await connection.query(
          `SELECT prize_id, allocated_quantity, drawn_quantity, (allocated_quantity - drawn_quantity) AS remaining_quantity
           FROM zsm_prize_inventory
           WHERE zsm_id = ? AND prize_id IN (?) FOR UPDATE`,
          [zsmId, prizeIds]
        );
        for (const zi of (lockedZsmInv || [])) zsmLockedMap.set(zi.prize_id, zi);
      } catch (e) {
        // Fallback if table not present in test mocks
      }

      const [lockedPrizes]: any = await connection.query(
        `SELECT id, name, total_quantity, drawn_quantity, (total_quantity - drawn_quantity) AS remaining_quantity
         FROM prizes WHERE id IN (?) FOR UPDATE`,
        [prizeIds]
      );
      const lockedMap = new Map<number, any>();
      for (const p of lockedPrizes) lockedMap.set(p.id, p);

      for (const g of preview.gift_breakdown) {
        const p = lockedMap.get(g.prize_id);
        const zsmRow = zsmLockedMap.get(g.prize_id);
        const rem = zsmRow !== undefined
          ? Math.max(0, Number(zsmRow.remaining_quantity || 0))
          : Math.max(0, Number(p?.remaining_quantity || 0));
        if (rem < g.quantity) {
          throw new Error(`Prize inventory shortage for ${g.name}. Available: ${rem}, Needed: ${g.quantity}`);
        }
      }

      // 6. Query All Eligible Coupons with GLOBAL PREVIOUS-WINNER EXCLUSION ON UNIQUE LOAN NUMBERS
      const scopeCond = buildScopeCondition(drawLevel, scopeId);
      const [eligibleCoupons]: any = await connection.query(
        `SELECT 
           cc.coupon_id,
           cc.customer_id,
           c.name AS customer_name,
           c.mobile AS customer_mobile,
           COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) AS loan_number,
           r.id AS retailer_id,
           r.shop_name
         FROM customer_coupons cc
         JOIN customers c ON cc.customer_id = c.id
         JOIN coupons cou ON cc.coupon_id = cou.id
         JOIN retailers r ON cou.retailer_id = r.id
         ${scopeCond.joinSql}
         WHERE c.is_disqualified = FALSE
           AND r.role = 'Retailer'
           AND r.is_disqualified = FALSE
           AND r.payment_status = 'Paid'
           AND ${scopeCond.whereSql}
           AND COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) IS NOT NULL
           AND cc.customer_id NOT IN (SELECT DISTINCT customer_id FROM winners WHERE customer_id IS NOT NULL)
           AND cc.coupon_id NOT IN (SELECT coupon_id FROM winners)
           AND COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) NOT IN (
             SELECT DISTINCT COALESCE(NULLIF(TRIM(w.loan_number), ''), NULLIF(TRIM(w_c.loan_number), ''), NULLIF(TRIM(w_cc.loan_number), ''))
             FROM winners w
             JOIN customers w_c ON w.customer_id = w_c.id
             LEFT JOIN customer_coupons w_cc ON w.coupon_id = w_cc.coupon_id
             WHERE COALESCE(NULLIF(TRIM(w.loan_number), ''), NULLIF(TRIM(w_c.loan_number), ''), NULLIF(TRIM(w_cc.loan_number), '')) IS NOT NULL
           )`,
        scopeCond.params
      );

      if (!eligibleCoupons || eligibleCoupons.length === 0) {
        throw new Error('No eligible coupons found after excluding previous winners.');
      }

      // Group by UNIQUE LOAN NUMBER: A customer loan number with multiple coupons gets exactly 1 ticket
      const loanTicketsMap = new Map<string, any[]>();
      let invalidLoanCount = 0;
      for (const row of eligibleCoupons) {
        const loanNo = String(row.loan_number || '').trim();
        if (!loanNo) {
          invalidLoanCount++;
          continue; // Safely exclude records with missing or empty loan numbers
        }
        if (!loanTicketsMap.has(loanNo)) {
          loanTicketsMap.set(loanNo, []);
        }
        loanTicketsMap.get(loanNo)!.push(row);
      }

      if (invalidLoanCount > 0) {
        console.warn(`[DrawBatch:Create] Excluded ${invalidLoanCount} records with missing/empty loan numbers.`);
      }

      const uniqueLoanCandidates: any[] = [];
      for (const [, tickets] of loanTicketsMap.entries()) {
        // Pick 1 random coupon for this loan number
        const chosenTicket = tickets[Math.floor(Math.random() * tickets.length)];
        uniqueLoanCandidates.push(chosenTicket);
      }

      // Unbiased Fisher-Yates shuffle of unique loan candidates
      const shuffledCandidates = fisherYatesShuffle(uniqueLoanCandidates);

      // Prioritize prize slots by tier (Tier 1 grand prizes first, then Tier 2, then Tier 3)
      const sortedGiftBreakdown = [...preview.gift_breakdown].sort((a: any, b: any) => {
        const tierA = typeof a.tier === 'number' ? a.tier : 3;
        const tierB = typeof b.tier === 'number' ? b.tier : 3;
        return tierA - tierB;
      });

      // Expand sorted gifts breakdown into sequential ordered prize slots
      const prizeSlots: { prize_id: number; name: string }[] = [];
      for (const g of sortedGiftBreakdown) {
        for (let i = 0; i < g.quantity; i++) {
          prizeSlots.push({ prize_id: g.prize_id, name: g.name });
        }
      }

      if (isDiamond1 && drawLevel === 'BSM' && prizeSlots.length > 141) {
        prizeSlots.splice(141);
      }

      // Total winners to award is limited to unique eligible loan candidates available
      let totalWinnersToAward = Math.min(prizeSlots.length, shuffledCandidates.length);
      if (isDiamond1 && drawLevel === 'BSM') {
        totalWinnersToAward = Math.min(totalWinnersToAward, 141);
      }
      if (totalWinnersToAward === 0) {
        throw new Error('No eligible unique loan numbers available to win prizes.');
      }

      // In-transaction validation before committing
      if (isDiamond1 && drawLevel === 'BSM' && totalWinnersToAward > 141) {
        throw new Error(`Transaction aborted: Diamond1 prize allocation exceeds maximum limit of 141 gifts (attempted: ${totalWinnersToAward}).`);
      }

      const batchId = `BATCH_${drawLevel}_${scopeId}_${Date.now()}`;

      const ruleSnapshot = {
        rule_id: preview.rule?.id || null,
        condition_name: preview.applicable_condition,
        min_coupons: preview.rule?.min_coupons ?? null,
        max_coupons: preview.rule?.max_coupons ?? null,
        total_gifts: preview.total_gifts,
        gift_breakdown: preview.gift_breakdown
      };

      // Insert batch record with rule snapshot
      await connection.query(
        `INSERT INTO draw_batches 
         (batch_id, draw_level, zsm_id, scope_id, scope_name, rule_snapshot, total_coupons, eligible_customers_count, total_winners_count, revealed_winners_count, status, created_by_admin_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'IN_PROGRESS', ?)`,
        [
          batchId,
          drawLevel,
          zsmId,
          scopeId,
          preview.scope_name,
          JSON.stringify(ruleSnapshot),
          preview.issued_coupons,
          shuffledCandidates.length,
          totalWinnersToAward,
          adminUserId
        ]
      );

      // Prepare and insert winners with loan_number
      const winnersToInsert: any[] = [];
      const prizeQuantityUsed = new Map<number, number>();

      for (let i = 0; i < totalWinnersToAward; i++) {
        const winnerCandidate = shuffledCandidates[i];
        const slot = prizeSlots[i];
        const revealOrder = i + 1;

        winnersToInsert.push([
          winnerCandidate.customer_id,
          winnerCandidate.retailer_id,
          winnerCandidate.coupon_id,
          slot.prize_id,
          batchId,
          revealOrder,
          0, // announced = 0 initially
          winnerCandidate.loan_number
        ]);

        prizeQuantityUsed.set(slot.prize_id, (prizeQuantityUsed.get(slot.prize_id) || 0) + 1);
      }

      await connection.query(
        `INSERT INTO winners (customer_id, retailer_id, coupon_id, prize_id, batch_id, reveal_order, announced, loan_number)
         VALUES ?`,
        [winnersToInsert]
      );

      // Update drawn_quantity for prizes in both zsm_prize_inventory and prizes
      for (const [pId, qty] of prizeQuantityUsed.entries()) {
        try {
          await connection.query(
            'UPDATE zsm_prize_inventory SET drawn_quantity = drawn_quantity + ? WHERE zsm_id = ? AND prize_id = ?',
            [qty, zsmId, pId]
          );
        } catch (e) {}
        await connection.query(
          'UPDATE prizes SET drawn_quantity = drawn_quantity + ? WHERE id = ?',
          [qty, pId]
        );
      }

      await connection.commit();

      // Query back the newly inserted winners with prize, customer and loan info
      const [persistedWinners]: any = await pool.query(
        `SELECT 
           w.*, 
           p.name AS prize_name, 
           p.image_url AS prize_image, 
           p.tier AS prize_tier,
           c.name AS customer_name, 
           c.mobile AS customer_mobile, 
           COALESCE(NULLIF(TRIM(w.loan_number), ''), NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) AS loan_number,
           r.shop_name
         FROM winners w
         JOIN prizes p ON w.prize_id = p.id
         JOIN customers c ON w.customer_id = c.id
         LEFT JOIN customer_coupons cc ON w.coupon_id = cc.coupon_id
         JOIN retailers r ON w.retailer_id = r.id
         WHERE w.batch_id = ?
         ORDER BY w.reveal_order ASC`,
        [batchId]
      );

      const firstWinner = persistedWinners[0];
      const { segments, winningIndex } = generateWheelSegments(firstWinner, eligibleCoupons);

      return {
        success: true,
        recovered: false,
        batch_id: batchId,
        total_winners_count: totalWinnersToAward,
        revealed_winners_count: 0,
        current_reveal_index: 0,
        current_winner: firstWinner,
        revealed_winners: [],
        wheel_segments: segments,
        winning_index: winningIndex,
        message: `Draw batch ${batchId} created successfully with ${totalWinnersToAward} winners.`
      };

    } catch (err: any) {
      await connection.rollback();
      console.error('[LuckyDrawService] Failed to create draw batch:', err);
      throw err;
    } finally {
      connection.release();
    }
  } finally {
    if (lockAcquired) {
      await lockConn.query('SELECT RELEASE_LOCK(?)', [lockKey]).catch(() => {});
    }
    lockConn.release();
  }
}

/**
 * Executes a complete draw batch in a single atomic database transaction.
 * Selects all eligible winners, allocates all configured prizes according to
 * business rules, decrements prize inventory, marks status as COMPLETED, and
 * returns all winners grouped by prize with loan numbers.
 */
export async function executeCompleteDrawBatch(
  pool: Pool,
  params: {
    drawLevel: DrawLevel;
    zsmId: number;
    scopeId: number;
    adminUserId: number;
  }
): Promise<{
  success: boolean;
  recovered: boolean;
  batch_id: string;
  draw_level: DrawLevel;
  scope_id: number;
  scope_name: string;
  total_winners_count: number;
  revealed_winners_count: number;
  winners: any[];
  grouped_by_prize: {
    prize_id: number;
    prize_name: string;
    prize_tier: number;
    prize_image: string | null;
    quantity: number;
    winners: any[];
  }[];
  wheel_segments: WheelSegment[];
  winning_index: number;
  featured_winner?: any;
  message: string;
}> {
  const { drawLevel, zsmId, scopeId, adminUserId } = params;

  // 1. Concurrency-Safe Serialization: Acquire application lock for this scope
  const lockKey = `dhanlakshmi_draw_batch_${drawLevel}_${scopeId}`;
  const lockConn = await pool.getConnection();
  let lockAcquired = false;

  try {
    const [lockRes]: any = await lockConn.query('SELECT GET_LOCK(?, 15) AS locked', [lockKey]);
    if (!lockRes?.[0]?.locked) {
      throw new Error('Another draw batch operation is currently in progress for this scope. Please wait.');
    }
    lockAcquired = true;

    // 2. Validate scope belongs to authorized ZSM hierarchy
    const validation = await validateScopeBelongsToZsm(pool, drawLevel, zsmId, scopeId);
    if (!validation.valid) {
      throw new Error(validation.error || 'Scope does not belong to authorized ZSM hierarchy.');
    }

    // 3. Idempotency Check: Check if an active IN_PROGRESS batch exists to complete
    const [existingBatches]: any = await lockConn.query(
      `SELECT * FROM draw_batches 
       WHERE zsm_id = ? AND draw_level = ? AND scope_id = ? AND status = 'IN_PROGRESS' 
       ORDER BY created_at DESC LIMIT 1`,
      [zsmId, drawLevel, scopeId]
    );

    const isDiamond1 = await isDiamond1Zsm(pool, zsmId);

    if (existingBatches && existingBatches.length > 0) {
      const existing = existingBatches[0];
      if (isDiamond1 && drawLevel === 'BSM' && existing.total_winners_count > 141) {
        throw new Error(
          `Unsafe batch execution blocked: Existing draw batch ${existing.batch_id} has ${existing.total_winners_count} planned gifts, which exceeds the Diamond1 maximum limit of 141 gifts. Discrepancy reported; execution halted.`
        );
      }
      await completeBatchAllWinners(pool, existing.batch_id);
      const allWinners = await getBatchWinners(pool, existing.batch_id);

      // Group winners by prize
      const prizeGroupsMap = new Map<number, any>();
      for (const w of allWinners) {
        if (!prizeGroupsMap.has(w.prize_id)) {
          prizeGroupsMap.set(w.prize_id, {
            prize_id: w.prize_id,
            prize_name: w.prize_name,
            prize_tier: w.prize_tier,
            prize_image: w.prize_image || null,
            quantity: 0,
            winners: []
          });
        }
        const grp = prizeGroupsMap.get(w.prize_id);
        grp.quantity += 1;
        grp.winners.push(w);
      }
      const groupedByPrize = Array.from(prizeGroupsMap.values());

      const topWinner = allWinners[0] || null;
      const wheelData = topWinner ? generateWheelSegments(topWinner, allWinners) : { segments: [], winningIndex: 0 };

      return {
        success: true,
        recovered: true,
        batch_id: existing.batch_id,
        draw_level: drawLevel,
        scope_id: scopeId,
        scope_name: validation.scopeName,
        total_winners_count: allWinners.length,
        revealed_winners_count: allWinners.length,
        winners: allWinners,
        grouped_by_prize: groupedByPrize,
        wheel_segments: wheelData.segments,
        winning_index: wheelData.winningIndex,
        featured_winner: topWinner,
        message: `Active draw batch ${existing.batch_id} completed successfully with all ${allWinners.length} winners.`
      };
    }

    // 4. Check if draw was already completed - return existing batch idempotently without duplicate draws
    const [completedBatches]: any = await lockConn.query(
      `SELECT * FROM draw_batches 
       WHERE zsm_id = ? AND draw_level = ? AND scope_id = ? AND status = 'COMPLETED' 
       ORDER BY created_at DESC LIMIT 1`,
      [zsmId, drawLevel, scopeId]
    );
    if (completedBatches && completedBatches.length > 0) {
      const existing = completedBatches[0];
      const allWinners = await getBatchWinners(pool, existing.batch_id);

      const prizeGroupsMap = new Map<number, any>();
      for (const w of allWinners) {
        if (!prizeGroupsMap.has(w.prize_id)) {
          prizeGroupsMap.set(w.prize_id, {
            prize_id: w.prize_id,
            prize_name: w.prize_name,
            prize_tier: w.prize_tier,
            prize_image: w.prize_image || null,
            quantity: 0,
            winners: []
          });
        }
        const grp = prizeGroupsMap.get(w.prize_id);
        grp.quantity += 1;
        grp.winners.push(w);
      }
      const groupedByPrize = Array.from(prizeGroupsMap.values());

      const topWinner = allWinners[0] || null;
      const wheelData = topWinner ? generateWheelSegments(topWinner, allWinners) : { segments: [], winningIndex: 0 };

      return {
        success: true,
        recovered: true,
        batch_id: existing.batch_id,
        draw_level: drawLevel,
        scope_id: scopeId,
        scope_name: validation.scopeName,
        total_winners_count: allWinners.length,
        revealed_winners_count: allWinners.length,
        winners: allWinners,
        grouped_by_prize: groupedByPrize,
        wheel_segments: wheelData.segments,
        winning_index: wheelData.winningIndex,
        featured_winner: topWinner,
        message: `Draw already completed for this scope (Batch: ${existing.batch_id}). Showing completed results.`
      };
    }

    // 5. Preview & Validation Checks
    const preview = await previewDrawScope(pool, drawLevel, zsmId, scopeId);
    if (preview.is_locked) {
      throw new Error(preview.lock_reason || 'This scope is locked for lucky draw.');
    }
    if (preview.has_inventory_shortage) {
      const shortages = preview.inventory_status
        .filter((i: any) => i.shortage)
        .map((i: any) => `${i.name}: ${i.available_quantity} in stock, ${i.requested_quantity} needed`)
        .join('; ');
      throw new Error(`Insufficient prize inventory to complete this draw: ${shortages}`);
    }
    if (preview.eligible_unique_customers < preview.total_gifts) {
      throw new Error(
        `Insufficient eligible customers: Found only ${preview.eligible_unique_customers} eligible unique customer(s), but ${preview.total_gifts} prizes are configured for this draw.`
      );
    }

    // 6. Begin Atomic Transaction
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      // Lock prize rows with FOR UPDATE to prevent inventory races
      const prizeIds = preview.gift_breakdown.map((g: GiftItem) => g.prize_id);

      // Lock ZSM-specific inventory rows if present
      let zsmLockedMap = new Map<number, any>();
      try {
        const [lockedZsmInv]: any = await connection.query(
          `SELECT prize_id, allocated_quantity, drawn_quantity, (allocated_quantity - drawn_quantity) AS remaining_quantity
           FROM zsm_prize_inventory
           WHERE zsm_id = ? AND prize_id IN (?) FOR UPDATE`,
          [zsmId, prizeIds]
        );
        for (const zi of (lockedZsmInv || [])) zsmLockedMap.set(zi.prize_id, zi);
      } catch (e) {
        // Fallback if table not present in test mocks
      }

      const [lockedPrizes]: any = await connection.query(
        `SELECT id, name, total_quantity, drawn_quantity, (total_quantity - drawn_quantity) AS remaining_quantity
         FROM prizes WHERE id IN (?) FOR UPDATE`,
        [prizeIds]
      );
      const lockedMap = new Map<number, any>();
      for (const p of lockedPrizes) lockedMap.set(p.id, p);

      for (const g of preview.gift_breakdown) {
        const p = lockedMap.get(g.prize_id);
        const zsmRow = zsmLockedMap.get(g.prize_id);
        const rem = zsmRow !== undefined
          ? Math.max(0, Number(zsmRow.remaining_quantity || 0))
          : Math.max(0, Number(p?.remaining_quantity || 0));
        if (rem < g.quantity) {
          throw new Error(`Prize inventory shortage for ${g.name}. Available: ${rem}, Needed: ${g.quantity}`);
        }
      }

      // Query All Eligible Coupons with GLOBAL PREVIOUS-WINNER EXCLUSION ON UNIQUE LOAN NUMBERS
      const scopeCond = buildScopeCondition(drawLevel, scopeId);
      const [eligibleCoupons]: any = await connection.query(
        `SELECT 
           cc.coupon_id,
           cc.customer_id,
           c.name AS customer_name,
           c.mobile AS customer_mobile,
           COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) AS loan_number,
           r.id AS retailer_id,
           r.shop_name
         FROM customer_coupons cc
         JOIN customers c ON cc.customer_id = c.id
         JOIN coupons cou ON cc.coupon_id = cou.id
         JOIN retailers r ON cou.retailer_id = r.id
         ${scopeCond.joinSql}
         WHERE c.is_disqualified = FALSE
           AND r.role = 'Retailer'
           AND r.is_disqualified = FALSE
           AND r.payment_status = 'Paid'
           AND ${scopeCond.whereSql}
           AND COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) IS NOT NULL
           AND cc.customer_id NOT IN (SELECT DISTINCT customer_id FROM winners WHERE customer_id IS NOT NULL)
           AND cc.coupon_id NOT IN (SELECT coupon_id FROM winners)
           AND COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) NOT IN (
             SELECT DISTINCT COALESCE(NULLIF(TRIM(w.loan_number), ''), NULLIF(TRIM(w_c.loan_number), ''), NULLIF(TRIM(w_cc.loan_number), ''))
             FROM winners w
             JOIN customers w_c ON w.customer_id = w_c.id
             LEFT JOIN customer_coupons w_cc ON w.coupon_id = w_cc.coupon_id
             WHERE COALESCE(NULLIF(TRIM(w.loan_number), ''), NULLIF(TRIM(w_c.loan_number), ''), NULLIF(TRIM(w_cc.loan_number), '')) IS NOT NULL
           )`,
        scopeCond.params
      );

      if (!eligibleCoupons || eligibleCoupons.length === 0) {
        throw new Error('No eligible coupons found after excluding previous winners.');
      }

      // Group by UNIQUE LOAN NUMBER: A customer loan number with multiple coupons gets exactly 1 ticket
      const loanTicketsMap = new Map<string, any[]>();
      let invalidLoanCount = 0;
      for (const row of eligibleCoupons) {
        const loanNo = String(row.loan_number || '').trim();
        if (!loanNo) {
          invalidLoanCount++;
          continue; // Safely exclude records with missing or empty loan numbers
        }
        if (!loanTicketsMap.has(loanNo)) {
          loanTicketsMap.set(loanNo, []);
        }
        loanTicketsMap.get(loanNo)!.push(row);
      }

      if (invalidLoanCount > 0) {
        console.warn(`[DrawBatch:ExecuteComplete] Excluded ${invalidLoanCount} records with missing/empty loan numbers.`);
      }

      const uniqueLoanCandidates: any[] = [];
      for (const [, tickets] of loanTicketsMap.entries()) {
        const chosenTicket = tickets[Math.floor(Math.random() * tickets.length)];
        uniqueLoanCandidates.push(chosenTicket);
      }

      if (uniqueLoanCandidates.length < preview.total_gifts) {
        throw new Error(
          `Insufficient eligible loan numbers: Found only ${uniqueLoanCandidates.length} eligible unique loan number(s), but ${preview.total_gifts} prizes are configured for this draw.`
        );
      }

      // Unbiased Fisher-Yates shuffle
      const shuffledCandidates = fisherYatesShuffle(uniqueLoanCandidates);

      // Prioritize prize slots by tier (Tier 1 Grand Prizes first, then Tier 2, then Tier 3)
      const sortedGiftBreakdown = [...preview.gift_breakdown].sort((a: any, b: any) => {
        const tierA = typeof a.tier === 'number' ? a.tier : 3;
        const tierB = typeof b.tier === 'number' ? b.tier : 3;
        return tierA - tierB;
      });

      // Expand sorted gifts breakdown into sequential ordered prize slots
      const prizeSlots: { prize_id: number; name: string; tier: number }[] = [];
      for (const g of sortedGiftBreakdown) {
        for (let i = 0; i < g.quantity; i++) {
          prizeSlots.push({ prize_id: g.prize_id, name: g.name, tier: g.tier });
        }
      }

      if (isDiamond1 && drawLevel === 'BSM' && prizeSlots.length > 141) {
        prizeSlots.splice(141);
      }

      let totalWinnersToAward = preview.total_gifts;
      if (isDiamond1 && drawLevel === 'BSM') {
        totalWinnersToAward = Math.min(totalWinnersToAward, 141);
      }

      // In-transaction validation before committing
      if (isDiamond1 && drawLevel === 'BSM' && totalWinnersToAward > 141) {
        throw new Error(`Transaction aborted: Diamond1 prize allocation exceeds maximum limit of 141 gifts (attempted: ${totalWinnersToAward}).`);
      }
      const batchId = `BATCH_${drawLevel}_${scopeId}_${Date.now()}`;

      const ruleSnapshot = {
        rule_id: preview.rule?.id || null,
        condition_name: preview.applicable_condition,
        min_coupons: preview.rule?.min_coupons ?? null,
        max_coupons: preview.rule?.max_coupons ?? null,
        total_gifts: preview.total_gifts,
        gift_breakdown: preview.gift_breakdown
      };

      // Insert completed batch record upfront
      await connection.query(
        `INSERT INTO draw_batches 
         (batch_id, draw_level, zsm_id, scope_id, scope_name, rule_snapshot, total_coupons, eligible_customers_count, total_winners_count, revealed_winners_count, status, completed_at, created_by_admin_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'COMPLETED', NOW(), ?)`,
        [
          batchId,
          drawLevel,
          zsmId,
          scopeId,
          preview.scope_name,
          JSON.stringify(ruleSnapshot),
          preview.issued_coupons,
          shuffledCandidates.length,
          totalWinnersToAward,
          totalWinnersToAward,
          adminUserId
        ]
      );

      // Prepare and insert ALL winners with announced = 1 and loan_number
      const winnersToInsert: any[] = [];
      const prizeQuantityUsed = new Map<number, number>();

      for (let i = 0; i < totalWinnersToAward; i++) {
        const winnerCandidate = shuffledCandidates[i];
        const slot = prizeSlots[i];
        const revealOrder = i + 1;

        winnersToInsert.push([
          winnerCandidate.customer_id,
          winnerCandidate.retailer_id,
          winnerCandidate.coupon_id,
          slot.prize_id,
          batchId,
          revealOrder,
          1, // announced = 1 immediately
          winnerCandidate.loan_number
        ]);

        prizeQuantityUsed.set(slot.prize_id, (prizeQuantityUsed.get(slot.prize_id) || 0) + 1);
      }

      await connection.query(
        `INSERT INTO winners (customer_id, retailer_id, coupon_id, prize_id, batch_id, reveal_order, announced, loan_number)
         VALUES ?`,
        [winnersToInsert]
      );

      // Update drawn_quantity for prizes in both zsm_prize_inventory and prizes
      for (const [pId, qty] of prizeQuantityUsed.entries()) {
        try {
          await connection.query(
            'UPDATE zsm_prize_inventory SET drawn_quantity = drawn_quantity + ? WHERE zsm_id = ? AND prize_id = ?',
            [qty, zsmId, pId]
          );
        } catch (e) {}
        await connection.query(
          'UPDATE prizes SET drawn_quantity = drawn_quantity + ? WHERE id = ?',
          [qty, pId]
        );
      }

      await connection.commit();

      // Retrieve all newly created winners with joined customer and loan details
      const persistedWinners = await getBatchWinners(pool, batchId);

      // Group winners by prize
      const prizeGroupsMap = new Map<number, any>();
      for (const g of preview.gift_breakdown) {
        prizeGroupsMap.set(g.prize_id, {
          prize_id: g.prize_id,
          prize_name: g.name,
          prize_tier: g.tier,
          prize_image: null,
          quantity: g.quantity,
          winners: []
        });
      }
      for (const w of persistedWinners) {
        if (!prizeGroupsMap.has(w.prize_id)) {
          prizeGroupsMap.set(w.prize_id, {
            prize_id: w.prize_id,
            prize_name: w.prize_name,
            prize_tier: w.prize_tier,
            prize_image: w.prize_image || null,
            quantity: 0,
            winners: []
          });
        }
        const grp = prizeGroupsMap.get(w.prize_id);
        grp.prize_image = w.prize_image || grp.prize_image;
        grp.winners.push(w);
      }
      const groupedByPrize = Array.from(prizeGroupsMap.values()).filter(g => g.winners.length > 0);

      // Generate authoritative wheel segments anchored on the top grand prize winner
      const topWinner = persistedWinners[0] || null;
      const wheelData = topWinner
        ? generateWheelSegments(topWinner, persistedWinners)
        : { segments: [], winningIndex: 0 };

      return {
        success: true,
        recovered: false,
        batch_id: batchId,
        draw_level: drawLevel,
        scope_id: scopeId,
        scope_name: preview.scope_name,
        total_winners_count: totalWinnersToAward,
        revealed_winners_count: totalWinnersToAward,
        winners: persistedWinners,
        grouped_by_prize: groupedByPrize,
        wheel_segments: wheelData.segments,
        winning_index: wheelData.winningIndex,
        featured_winner: topWinner,
        message: `Draw batch ${batchId} completed successfully with all ${totalWinnersToAward} winners allocated.`
      };

    } catch (err: any) {
      await connection.rollback();
      console.error('[LuckyDrawService] Failed to execute complete draw batch:', err);
      throw err;
    } finally {
      connection.release();
    }
  } finally {
    if (lockAcquired) {
      await lockConn.query('SELECT RELEASE_LOCK(?)', [lockKey]).catch(() => {});
    }
    lockConn.release();
  }
}

/**
 * Advances the batch by marking the current winner announced and returning the next winner.
 */
export async function revealNextWinner(
  pool: Pool,
  params: {
    batchId: string;
    winnerId: number;
  }
): Promise<{
  success: boolean;
  has_next: boolean;
  is_completed: boolean;
  revealed_count: number;
  remaining_count: number;
  current_winner: any | null;
  wheel_segments: WheelSegment[] | null;
  winning_index: number | null;
  revealed_winners: any[];
  message: string;
}> {
  const { batchId, winnerId } = params;

  // Verify batch safety for Diamond1
  const [[batchRow]]: any = await pool.query(
    'SELECT zsm_id, draw_level, total_winners_count FROM draw_batches WHERE batch_id = ?',
    [batchId]
  );
  if (batchRow) {
    const isDiamond1 = await isDiamond1Zsm(pool, batchRow.zsm_id);
    if (isDiamond1 && batchRow.draw_level === 'BSM' && batchRow.total_winners_count > 141) {
      throw new Error(
        `Unsafe batch execution blocked: Draw batch ${batchId} has ${batchRow.total_winners_count} planned gifts, which exceeds the Diamond1 maximum limit of 141 gifts. Discrepancy reported; execution halted.`
      );
    }
  }

  // 1. Mark this winner announced
  await pool.query(
    'UPDATE winners SET announced = 1 WHERE id = ? AND batch_id = ?',
    [winnerId, batchId]
  );

  // 2. Count announced winners for this batch
  const [[countRow]]: any = await pool.query(
    `SELECT 
       COUNT(*) AS total_count,
       SUM(CASE WHEN announced = 1 THEN 1 ELSE 0 END) AS announced_count
     FROM winners WHERE batch_id = ?`,
    [batchId]
  );

  const totalCount = Number(countRow?.total_count || 0);
  const revealedCount = Number(countRow?.announced_count || 0);
  const remainingCount = Math.max(0, totalCount - revealedCount);

  // Update batch revealed count
  await pool.query(
    'UPDATE draw_batches SET revealed_winners_count = ? WHERE batch_id = ?',
    [revealedCount, batchId]
  );

  // Fetch all revealed winners so far
  const [revealedWinners]: any = await pool.query(
    `SELECT 
       w.*, 
       p.name AS prize_name, 
       p.image_url AS prize_image, 
       c.name AS customer_name, 
       c.mobile AS customer_mobile, 
       COALESCE(NULLIF(TRIM(w.loan_number), ''), NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) AS loan_number,
       r.shop_name
     FROM winners w
     JOIN prizes p ON w.prize_id = p.id
     JOIN customers c ON w.customer_id = c.id
     LEFT JOIN customer_coupons cc ON w.coupon_id = cc.coupon_id
     JOIN retailers r ON w.retailer_id = r.id
     WHERE w.batch_id = ? AND w.announced = 1
     ORDER BY w.reveal_order ASC`,
    [batchId]
  );

  // If all winners revealed, complete the batch
  if (remainingCount === 0) {
    await pool.query(
      "UPDATE draw_batches SET status = 'COMPLETED', completed_at = NOW() WHERE batch_id = ?",
      [batchId]
    );

    return {
      success: true,
      has_next: false,
      is_completed: true,
      revealed_count: revealedCount,
      remaining_count: 0,
      current_winner: null,
      wheel_segments: null,
      winning_index: null,
      revealed_winners: revealedWinners,
      message: 'All winners in this batch have been revealed successfully! 🎉'
    };
  }

  // Fetch the next unrevealed winner
  const [[nextWinner]]: any = await pool.query(
    `SELECT 
       w.*, 
       p.name AS prize_name, 
       p.image_url AS prize_image, 
       c.name AS customer_name, 
       c.mobile AS customer_mobile, 
       COALESCE(NULLIF(TRIM(w.loan_number), ''), NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) AS loan_number,
       r.shop_name
     FROM winners w
     JOIN prizes p ON w.prize_id = p.id
     JOIN customers c ON w.customer_id = c.id
     LEFT JOIN customer_coupons cc ON w.coupon_id = cc.coupon_id
     JOIN retailers r ON w.retailer_id = r.id
     WHERE w.batch_id = ? AND w.announced = 0
     ORDER BY w.reveal_order ASC
     LIMIT 1`,
    [batchId]
  );

  const [allBatchWinners]: any = await pool.query(
    `SELECT 
       w.coupon_id, 
       c.name AS customer_name, 
       COALESCE(NULLIF(TRIM(w.loan_number), ''), NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) AS loan_number,
       r.shop_name
     FROM winners w
     JOIN customers c ON w.customer_id = c.id
     LEFT JOIN customer_coupons cc ON w.coupon_id = cc.coupon_id
     JOIN retailers r ON w.retailer_id = r.id
     WHERE w.batch_id = ?`,
    [batchId]
  );

  const { segments, winningIndex } = generateWheelSegments(nextWinner, allBatchWinners);

  return {
    success: true,
    has_next: true,
    is_completed: false,
    revealed_count: revealedCount,
    remaining_count: remainingCount,
    current_winner: nextWinner,
    wheel_segments: segments,
    winning_index: winningIndex,
    revealed_winners: revealedWinners,
    message: `Revealed winner ${revealedCount} of ${totalCount}. Next winner ready.`
  };
}

/**
 * Atomically marks all remaining winners in a batch as announced and completes the batch.
 */
export async function completeBatchAllWinners(
  pool: Pool,
  batchId: string
): Promise<{
  success: boolean;
  total_winners_count: number;
  revealed_winners_count: number;
  revealed_winners: any[];
  message: string;
}> {
  // Verify batch safety for Diamond1
  const [[batchRow]]: any = await pool.query(
    'SELECT zsm_id, draw_level, total_winners_count FROM draw_batches WHERE batch_id = ?',
    [batchId]
  );
  if (batchRow) {
    const isDiamond1 = await isDiamond1Zsm(pool, batchRow.zsm_id);
    if (isDiamond1 && batchRow.draw_level === 'BSM' && batchRow.total_winners_count > 141) {
      throw new Error(
        `Unsafe batch execution blocked: Draw batch ${batchId} has ${batchRow.total_winners_count} planned gifts, which exceeds the Diamond1 maximum limit of 141 gifts. Discrepancy reported; execution halted.`
      );
    }
  }

  // 1. Mark ALL winners for this batch announced = 1
  await pool.query(
    'UPDATE winners SET announced = 1 WHERE batch_id = ?',
    [batchId]
  );

  // 2. Count total winners in this batch
  const [[countRow]]: any = await pool.query(
    'SELECT COUNT(*) AS total_count FROM winners WHERE batch_id = ?',
    [batchId]
  );
  const totalCount = Number(countRow?.total_count || 0);

  // 3. Mark batch as COMPLETED
  await pool.query(
    "UPDATE draw_batches SET status = 'COMPLETED', completed_at = NOW(), revealed_winners_count = ? WHERE batch_id = ?",
    [totalCount, batchId]
  );

  // 4. Query all revealed winners with full customer, coupon, and loan details
  const [revealedWinners]: any = await pool.query(
    `SELECT 
       w.*, 
       p.name AS prize_name, 
       p.image_url AS prize_image, 
       c.name AS customer_name, 
       c.mobile AS customer_mobile, 
       COALESCE(NULLIF(TRIM(w.loan_number), ''), NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) AS loan_number,
       r.shop_name
     FROM winners w
     JOIN prizes p ON w.prize_id = p.id
     JOIN customers c ON w.customer_id = c.id
     LEFT JOIN customer_coupons cc ON w.coupon_id = cc.coupon_id
     JOIN retailers r ON w.retailer_id = r.id
     WHERE w.batch_id = ?
     ORDER BY w.reveal_order ASC`,
    [batchId]
  );

  return {
    success: true,
    total_winners_count: totalCount,
    revealed_winners_count: totalCount,
    revealed_winners: revealedWinners,
    message: `All ${totalCount} winners in batch ${batchId} completed successfully.`
  };
}

/**
 * Recovers any active in-progress batch for a given scope.
 */
export async function getActiveBatch(
  pool: Pool,
  params: {
    drawLevel: DrawLevel;
    zsmId: number;
    scopeId: number;
  }
): Promise<any | null> {
  const { drawLevel, zsmId, scopeId } = params;

  // Validate scope belongs to authorized ZSM hierarchy
  const validation = await validateScopeBelongsToZsm(pool, drawLevel, zsmId, scopeId);
  if (!validation.valid) {
    return null;
  }

  const [batches]: any = await pool.query(
    `SELECT * FROM draw_batches
     WHERE zsm_id = ? AND draw_level = ? AND scope_id = ? AND status = 'IN_PROGRESS'
     LIMIT 1`,
    [zsmId, drawLevel, scopeId]
  );

  if (!batches || batches.length === 0) return null;

  const batch = batches[0];
  const [winners]: any = await pool.query(
    `SELECT 
       w.*, 
       p.name AS prize_name, 
       p.image_url AS prize_image, 
       c.name AS customer_name, 
       c.mobile AS customer_mobile, 
       COALESCE(NULLIF(TRIM(w.loan_number), ''), NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) AS loan_number,
       r.shop_name
     FROM winners w
     JOIN prizes p ON w.prize_id = p.id
     JOIN customers c ON w.customer_id = c.id
     LEFT JOIN customer_coupons cc ON w.coupon_id = cc.coupon_id
     JOIN retailers r ON w.retailer_id = r.id
     WHERE w.batch_id = ?
     ORDER BY w.reveal_order ASC`,
    [batch.batch_id]
  );

  const revealedWinners = winners.filter((w: any) => w.announced);
  const nextWinner = winners.find((w: any) => !w.announced);

  let wheelData = null;
  if (nextWinner) {
    wheelData = generateWheelSegments(nextWinner, winners);
  }

  return {
    ...batch,
    total_winners_count: Number(batch.total_winners_count),
    revealed_winners_count: Number(batch.revealed_winners_count),
    current_winner: nextWinner || null,
    wheel_segments: wheelData?.segments || null,
    winning_index: wheelData?.winningIndex ?? null,
    revealed_winners: revealedWinners,
    all_winners: winners
  };
}

/**
 * Fetches all winners of a batch, including complete customer, coupon, prize, and loan number details.
 */
export async function getBatchWinners(
  pool: Pool,
  batchId: string
): Promise<any[]> {
  const [rows]: any = await pool.query(
    `SELECT 
       w.id,
       w.batch_id,
       w.reveal_order,
       w.coupon_id,
       w.announced,
       w.won_at,
       p.id AS prize_id,
       p.name AS prize_name,
       p.image_url AS prize_image,
       p.tier AS prize_tier,
       c.id AS customer_id,
       c.name AS customer_name,
       c.mobile AS customer_mobile,
       COALESCE(NULLIF(TRIM(w.loan_number), ''), NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) AS loan_number,
       r.id AS retailer_id,
       r.shop_name,
       r.city AS retailer_city,
       COALESCE(b.scope_name, loc.location_name, r.city, 'General') AS location_name,
       COALESCE(b.draw_level, 'BSM') AS draw_level
     FROM winners w
     JOIN prizes p ON w.prize_id = p.id
     JOIN customers c ON w.customer_id = c.id
     LEFT JOIN customer_coupons cc ON w.coupon_id = cc.coupon_id
     JOIN retailers r ON w.retailer_id = r.id
     LEFT JOIN draw_batches b ON b.batch_id = w.batch_id
     LEFT JOIN locations loc ON loc.id = COALESCE(b.scope_id, r.location_id)
     WHERE w.batch_id = ?
     ORDER BY w.reveal_order ASC`,
    [batchId]
  );
  return rows || [];
}

/**
 * Fetches all active ZSM users directly from the database hierarchy.
 */
export async function getActiveZsms(
  pool: Pool
): Promise<{ id: number; name: string; full_name: string; display_label: string; is_diamond1: boolean }[]> {
  const [rows]: any = await pool.query(
    `SELECT id, name, full_name, phone
     FROM hierarchy_users
     WHERE role = 'ZSM' AND status = 'Active'
     ORDER BY id ASC`
  );
  return (rows || []).map((r: any) => {
    const isD1 = Number(r.id) === 589 || String(r.full_name || '').toLowerCase().includes('praveen');
    const display_label = isD1
      ? 'ZSM2 — Diamond1 (Praveen Mishra)'
      : (Number(r.id) === 472 || String(r.full_name || '').toLowerCase().includes('sandip'))
      ? 'ZSM Diamond (Sandip Karale)'
      : `${r.name} (${r.full_name || 'ZSM'})`;
    return {
      id: r.id,
      name: r.name,
      full_name: r.full_name,
      display_label,
      is_diamond1: isD1
    };
  });
}

/**
 * Retrieves draw batches history and audit trail with exact rule snapshots used.
 */
export async function getDrawBatchesHistory(
  pool: Pool,
  params: {
    zsmId?: number;
    drawLevel?: DrawLevel;
    limit?: number;
    status?: string;
    search?: string;
  } = {}
): Promise<any[]> {
  const { zsmId, drawLevel, limit = 50, status, search } = params;
  let sql = `
    SELECT 
      b.*,
      hu.name AS admin_name,
      hu.full_name AS admin_full_name,
      ps.prize_summary,
      COALESCE(ps.actual_winners_count, b.revealed_winners_count, b.total_winners_count, 0) AS actual_winners_count
    FROM draw_batches b
    LEFT JOIN hierarchy_users hu ON b.created_by_admin_id = hu.id
    LEFT JOIN (
      SELECT 
        batch_id,
        SUM(prize_count) AS actual_winners_count,
        GROUP_CONCAT(CONCAT(p_name, ' (x', prize_count, ')') ORDER BY min_tier ASC, prize_count DESC SEPARATOR ', ') AS prize_summary
      FROM (
        SELECT 
          w.batch_id,
          p.name AS p_name,
          MIN(p.tier) AS min_tier,
          COUNT(w.id) AS prize_count
        FROM winners w
        JOIN prizes p ON w.prize_id = p.id
        GROUP BY w.batch_id, p.id, p.name
      ) sub
      GROUP BY batch_id
    ) ps ON ps.batch_id = b.batch_id
    WHERE 1=1
  `;
  const queryParams: any[] = [];
  if (zsmId) {
    sql += ' AND b.zsm_id = ?';
    queryParams.push(zsmId);
  }
  if (drawLevel) {
    sql += ' AND b.draw_level = ?';
    queryParams.push(drawLevel);
  }
  if (status && status !== 'ALL') {
    sql += ' AND b.status = ?';
    queryParams.push(status);
  }
  if (search && search.trim()) {
    sql += ' AND (b.scope_name LIKE ? OR b.batch_id LIKE ?)';
    const term = `%${search.trim()}%`;
    queryParams.push(term, term);
  }
  sql += ' ORDER BY b.completed_at DESC, b.created_at DESC, b.id DESC LIMIT ?';
  queryParams.push(Number(limit));

  const [rows] = await pool.query<RowDataPacket[]>(sql, queryParams);

  let foundFirstCompleted = false;
  return (rows || []).map((r: any) => {
    let isLatest = false;
    if (r.status === 'COMPLETED' && !foundFirstCompleted) {
      isLatest = true;
      foundFirstCompleted = true;
    }
    return {
      ...r,
      is_latest: isLatest,
      rule_snapshot: typeof r.rule_snapshot === 'string' ? JSON.parse(r.rule_snapshot) : r.rule_snapshot
    };
  });
}

/**
 * Retrieves prizes for a specific scope or draw level, enriched with images,
 * total/drawn quantities, and reveal ordering from the database.
 * If scopeId is provided:
 * - Checks whether draw is already completed.
 * - Resolves the exact applicable condition based on customer-assigned coupons.
 * - If not eligible or completed, returns is_eligible: false, exact lock_reason, and prizes: [].
 * - If eligible, returns is_eligible: true and ONLY the prizes to be distributed for this condition.
 * If scopeId is omitted (general catalog view):
 * - Returns all configured tier rules and the catalog.
 */
export async function getScopePrizes(
  pool: Pool,
  drawLevel: DrawLevel,
  zsmId: number,
  scopeId: number | null = null
): Promise<any> {
  // Resolve authoritative ZSM from location if BSM scope provided
  let effectiveZsmId = zsmId;
  if (drawLevel === 'BSM' && scopeId) {
    const [[loc]]: any = await pool.query('SELECT zsm_id FROM locations WHERE id = ?', [scopeId]);
    if (loc && loc.zsm_id) {
      effectiveZsmId = Number(loc.zsm_id);
    }
  }

  // 1. Fetch all prizes metadata for enrichment
  const [allPrizesRows]: any = await pool.query(
    `SELECT id, name, image_url, tier, total_quantity, drawn_quantity, (total_quantity - drawn_quantity) AS remaining_quantity, draw_order
     FROM prizes
     ORDER BY tier ASC, draw_order ASC, id ASC`
  );
  const prizeCatalogMap = new Map<number, any>();
  for (const p of allPrizesRows) {
    prizeCatalogMap.set(p.id, p);
  }

  // 1b. If effectiveZsmId is provided and zsm_prize_inventory exists, enrich with ZSM-specific allocations
  if (effectiveZsmId) {
    try {
      const [zsmInvRows]: any = await pool.query(
        `SELECT prize_id, allocated_quantity, drawn_quantity, (allocated_quantity - drawn_quantity) AS remaining_quantity
         FROM zsm_prize_inventory WHERE zsm_id = ?`,
        [effectiveZsmId]
      );
      for (const zi of (zsmInvRows || [])) {
        const existing = prizeCatalogMap.get(zi.prize_id);
        if (existing) {
          prizeCatalogMap.set(zi.prize_id, {
            ...existing,
            total_quantity: Number(zi.allocated_quantity || 0),
            drawn_quantity: Number(zi.drawn_quantity || 0),
            remaining_quantity: Math.max(0, Number(zi.remaining_quantity || 0))
          });
        }
      }
    } catch (e) {}
  }

  const isDiamond1 = await isDiamond1Zsm(pool, effectiveZsmId);
  const rules = await getZsmDrawRules(pool, effectiveZsmId, drawLevel);

  if (drawLevel === 'BSM') {
    if (scopeId) {
      // Look up location name
      const [[loc]]: any = await pool.query(
        'SELECT id, location_name, zsm_id FROM locations WHERE id = ?',
        [scopeId]
      );
      if (!loc) {
        return {
          draw_level: drawLevel,
          zsm_id: effectiveZsmId,
          scope_id: scopeId,
          scope_name: `Location #${scopeId}`,
          issued_coupons: 0,
          customer_assigned_coupons: 0,
          eligible_unique_customers: 0,
          is_eligible: false,
          is_locked: true,
          is_completed: false,
          lock_reason: `Location #${scopeId} not found in database.`,
          applicable_condition: 'Not Found',
          condition_name: 'Not Found',
          total_gifts: 0,
          prizes: []
        };
      }
      const scopeName = loc.location_name;

      // Check if draw is already completed for this location
      const [completedBatches]: any = await pool.query(
        `SELECT batch_id, total_winners_count, status, completed_at, created_at
         FROM draw_batches
         WHERE zsm_id = ? AND draw_level = 'BSM' AND scope_id = ? AND status = 'COMPLETED'
         ORDER BY created_at DESC LIMIT 1`,
        [effectiveZsmId, scopeId]
      );
      const completedBatch = completedBatches?.[0] || null;
      const isCompleted = Boolean(completedBatch);

      // Calculate customer-assigned coupons and eligible customers using authoritative query
      const scopeCond = buildScopeCondition('BSM', scopeId);
      const [[counts]]: any = await pool.query(
        `SELECT 
           COUNT(DISTINCT CASE WHEN c.id IS NOT NULL THEN cc.coupon_id ELSE NULL END) AS issued_coupons,
           COUNT(DISTINCT CASE WHEN c.id IS NOT NULL THEN cc.coupon_id ELSE NULL END) AS customer_assigned_coupons,
           COUNT(DISTINCT cou.id) AS total_retailer_coupons,
           COUNT(DISTINCT CASE 
             WHEN c.id NOT IN (SELECT DISTINCT customer_id FROM winners WHERE customer_id IS NOT NULL) 
             THEN c.id 
             ELSE NULL 
           END) AS eligible_unique_customers,
           COUNT(DISTINCT CASE 
             WHEN c.id IN (SELECT DISTINCT customer_id FROM winners WHERE customer_id IS NOT NULL) 
             THEN c.id 
             ELSE NULL 
           END) AS previously_excluded_winners
         FROM coupons cou
         JOIN retailers r ON cou.retailer_id = r.id AND r.role = 'Retailer' AND r.payment_status = 'Paid' AND r.is_disqualified = FALSE
         ${scopeCond.joinSql}
         LEFT JOIN customer_coupons cc ON cc.coupon_id = cou.id
         LEFT JOIN customers c ON cc.customer_id = c.id AND c.is_disqualified = FALSE
         WHERE ${scopeCond.whereSql}`,
        scopeCond.params
      );

      const issuedCoupons = Number(counts?.issued_coupons || 0);
      const eligibleUniqueCustomers = Number(counts?.eligible_unique_customers || 0);
      const minRequired = rules[0]?.min_coupons || 250;

      // Resolve rule based on customer-assigned coupons
      const resolved = await resolveApplicableRule(pool, effectiveZsmId, 'BSM', issuedCoupons, rules);
      const applicableRule = resolved.rule;

      let isEligible = resolved.isEligible && !isCompleted;
      let lockReason: string | null = null;
      let applicableCondition = applicableRule?.condition_name || 'Below Minimum Threshold';

      if (isCompleted) {
        isEligible = false;
        const completedDate = new Date(completedBatch.completed_at || completedBatch.created_at).toLocaleDateString('en-IN');
        lockReason = `Draw already completed on ${completedDate} (Batch: ${completedBatch.batch_id} with ${completedBatch.total_winners_count} winners).`;
        applicableCondition = 'Draw Completed';
      } else if (!resolved.isEligible) {
        isEligible = false;
        lockReason = `Location has ${issuedCoupons.toLocaleString('en-IN')} customer-assigned coupon${issuedCoupons === 1 ? '' : 's'}. Minimum ${minRequired.toLocaleString('en-IN')} required to unlock draw eligibility.`;
        applicableCondition = `Below Threshold (< ${minRequired.toLocaleString('en-IN')} Coupons)`;
      } else if (eligibleUniqueCustomers === 0) {
        isEligible = false;
        lockReason = 'No eligible customer participants available for this draw (all previous winners or unassigned coupons).';
        applicableCondition = 'No Eligible Customers';
      }

      // When eligible, show ONLY the prizes and quantities for the applicable condition
      let totalGifts = isEligible && applicableRule ? (applicableRule.total_gifts || 0) : 0;
      if (isDiamond1) {
        totalGifts = Math.min(totalGifts, 141);
      }
      const rawPrizes = (isEligible && applicableRule && Array.isArray(applicableRule.gift_breakdown))
        ? applicableRule.gift_breakdown.map((g: any, idx: number) => {
            const cat = prizeCatalogMap.get(g.prize_id);
            return {
              prize_id: g.prize_id,
              name: g.name || cat?.name || 'Prize',
              image_url: cat?.image_url || null,
              tier: typeof g.tier === 'number' ? g.tier : (cat?.tier || 3),
              quantity: g.quantity,
              available_quantity: Number(cat?.remaining_quantity || 0),
              remaining_quantity: Number(cat?.remaining_quantity || 0),
              total_quantity: Number(cat?.total_quantity || 0),
              draw_order: g.draw_order || cat?.draw_order || idx + 1
            };
          })
        : [];

      // Defensively cap prizes total quantity to 141 for Diamond1
      let prizes = rawPrizes;
      if (isDiamond1 && rawPrizes.length > 0) {
        let running = 0;
        const capped = [];
        for (const p of rawPrizes) {
          const qty = Number(p.quantity || 0);
          if (running + qty <= 141) {
            capped.push(p);
            running += qty;
          } else if (running < 141) {
            capped.push({ ...p, quantity: 141 - running });
            running = 141;
          }
        }
        prizes = capped;
      }

      return {
        draw_level: drawLevel,
        zsm_id: effectiveZsmId,
        scope_id: scopeId,
        scope_name: scopeName,
        issued_coupons: issuedCoupons,
        customer_assigned_coupons: issuedCoupons,
        eligible_unique_customers: eligibleUniqueCustomers,
        total_retailer_coupons: Number(counts?.total_retailer_coupons || 0),
        is_eligible: isEligible,
        is_locked: !isEligible,
        is_completed: isCompleted,
        lock_reason: lockReason,
        applicable_condition: applicableCondition,
        condition_name: applicableCondition,
        total_gifts: totalGifts,
        prizes
      };
    }

    // General catalog view when no specific scopeId is passed
    const allTierRules = rules.map((r: any) => {
      let breakdown = (r.gift_breakdown || []).map((g: any, idx: number) => {
        const cat = prizeCatalogMap.get(g.prize_id);
        return {
          prize_id: g.prize_id,
          name: g.name || cat?.name || 'Prize',
          image_url: cat?.image_url || null,
          tier: typeof g.tier === 'number' ? g.tier : (cat?.tier || 3),
          quantity: g.quantity,
          available_quantity: Number(cat?.remaining_quantity || 0),
          remaining_quantity: Number(cat?.remaining_quantity || 0),
          total_quantity: Number(cat?.total_quantity || 0),
          draw_order: g.draw_order || cat?.draw_order || idx + 1
        };
      });

      let totalGifts = isDiamond1 ? Math.min(r.total_gifts || 0, 141) : (r.total_gifts || 0);

      return {
        rule_id: r.id,
        condition_name: r.condition_name,
        min_coupons: r.min_coupons,
        max_coupons: r.max_coupons,
        total_gifts: totalGifts,
        prizes: breakdown
      };
    });

    return {
      draw_level: drawLevel,
      zsm_id: effectiveZsmId,
      scope_id: null,
      scope_name: isDiamond1 ? 'ZSM2 — Diamond1 Locations (Catalog)' : 'ZSM Diamond Locations (Catalog)',
      issued_coupons: 0,
      customer_assigned_coupons: 0,
      eligible_unique_customers: 0,
      is_eligible: true,
      is_locked: false,
      is_completed: false,
      lock_reason: null,
      applicable_condition: rules[0]?.condition_name || 'BSM Lucky Draw Rules',
      condition_name: rules[0]?.condition_name || 'BSM Lucky Draw Rules',
      total_gifts: isDiamond1 ? Math.min(rules[0]?.total_gifts || 25, 141) : (rules[0]?.total_gifts || 25),
      prizes: allTierRules[0]?.prizes || [],
      all_tier_rules: allTierRules,
      all_rules: allTierRules
    };
  }

  // ASM Level: Honda Activa (Prize 70)
  if (drawLevel === 'ASM') {
    let scopeName = 'ASM Gold Draw';
    let issuedCoupons = 0;
    let eligibleUniqueCustomers = 0;
    let isCompleted = false;
    let completedBatch: any = null;

    if (scopeId) {
      const [[asmUser]]: any = await pool.query(
        'SELECT name, full_name FROM hierarchy_users WHERE id = ?',
        [scopeId]
      );
      scopeName = asmUser ? `${asmUser.name} (${asmUser.full_name || 'ASM'})` : `ASM #${scopeId}`;

      const [completedBatches]: any = await pool.query(
        `SELECT batch_id, total_winners_count, status, completed_at, created_at
         FROM draw_batches
         WHERE zsm_id = ? AND draw_level = 'ASM' AND scope_id = ? AND status = 'COMPLETED'
         ORDER BY created_at DESC LIMIT 1`,
        [zsmId, scopeId]
      );
      completedBatch = completedBatches?.[0] || null;
      isCompleted = Boolean(completedBatch);

      const scopeCond = buildScopeCondition('ASM', scopeId);
      const [[counts]]: any = await pool.query(
        `SELECT 
           COUNT(DISTINCT CASE WHEN c.id IS NOT NULL THEN cc.coupon_id ELSE NULL END) AS issued_coupons,
           COUNT(DISTINCT CASE 
             WHEN c.id NOT IN (SELECT DISTINCT customer_id FROM winners WHERE customer_id IS NOT NULL) 
             THEN c.id 
             ELSE NULL 
           END) AS eligible_unique_customers
         FROM coupons cou
         JOIN retailers r ON cou.retailer_id = r.id AND r.role = 'Retailer' AND r.payment_status = 'Paid' AND r.is_disqualified = FALSE
         ${scopeCond.joinSql}
         LEFT JOIN customer_coupons cc ON cc.coupon_id = cou.id
         LEFT JOIN customers c ON cc.customer_id = c.id AND c.is_disqualified = FALSE
         WHERE ${scopeCond.whereSql}`,
        scopeCond.params
      );
      issuedCoupons = Number(counts?.issued_coupons || 0);
      eligibleUniqueCustomers = Number(counts?.eligible_unique_customers || 0);
    }

    const asmRule = rules[0] || null;
    let isEligible = !isCompleted && Boolean(asmRule) && (scopeId ? eligibleUniqueCustomers > 0 : true);
    let lockReason: string | null = null;
    let applicableCondition = asmRule?.condition_name || 'ASM Gold Draw (Honda Activa)';

    if (scopeId) {
      if (isCompleted) {
        isEligible = false;
        const completedDate = new Date(completedBatch.completed_at || completedBatch.created_at).toLocaleDateString('en-IN');
        lockReason = `Draw already completed on ${completedDate} (Batch: ${completedBatch.batch_id} with ${completedBatch.total_winners_count} winners).`;
        applicableCondition = 'Draw Completed';
      } else if (eligibleUniqueCustomers === 0) {
        isEligible = false;
        lockReason = 'No eligible customer participants available for this draw (all previous winners or unassigned coupons).';
        applicableCondition = 'No Eligible Customers';
      }
    } else {
      isEligible = Boolean(asmRule);
      lockReason = null;
      isCompleted = false;
    }

    const cat = prizeCatalogMap.get(70);
    const prizes = (isEligible || !scopeId) && asmRule ? [{
      prize_id: 70,
      name: 'Honda Activa',
      image_url: cat?.image_url || '/uploads/1789409057648-638093279-activa-6g68a6fb7b20bd3.avif',
      tier: 1,
      quantity: 1,
      available_quantity: Number(cat?.remaining_quantity || 0),
      remaining_quantity: Number(cat?.remaining_quantity || 0),
      total_quantity: Number(cat?.total_quantity || 0)
    }] : [];

    return {
      draw_level: drawLevel,
      zsm_id: zsmId,
      scope_id: scopeId,
      scope_name: scopeName,
      issued_coupons: issuedCoupons,
      customer_assigned_coupons: issuedCoupons,
      eligible_unique_customers: eligibleUniqueCustomers,
      is_eligible: isEligible,
      is_locked: !isEligible,
      is_completed: isCompleted,
      lock_reason: lockReason,
      applicable_condition: applicableCondition,
      condition_name: applicableCondition,
      total_gifts: (isEligible || !scopeId) ? 1 : 0,
      prizes
    };
  }

  // RSM Level: Alto Car (Prize 44)
  if (drawLevel === 'RSM') {
    let scopeName = 'RSM Platinum Draw';
    let issuedCoupons = 0;
    let eligibleUniqueCustomers = 0;
    let isCompleted = false;
    let completedBatch: any = null;

    if (scopeId) {
      const [[rsmUser]]: any = await pool.query(
        'SELECT name, full_name FROM hierarchy_users WHERE id = ?',
        [scopeId]
      );
      scopeName = rsmUser ? `${rsmUser.name} (${rsmUser.full_name || 'RSM'})` : `RSM #${scopeId}`;

      const [completedBatches]: any = await pool.query(
        `SELECT batch_id, total_winners_count, status, completed_at, created_at
         FROM draw_batches
         WHERE zsm_id = ? AND draw_level = 'RSM' AND scope_id = ? AND status = 'COMPLETED'
         ORDER BY created_at DESC LIMIT 1`,
        [zsmId, scopeId]
      );
      completedBatch = completedBatches?.[0] || null;
      isCompleted = Boolean(completedBatch);

      const scopeCond = buildScopeCondition('RSM', scopeId);
      const [[counts]]: any = await pool.query(
        `SELECT 
           COUNT(DISTINCT CASE WHEN c.id IS NOT NULL THEN cc.coupon_id ELSE NULL END) AS issued_coupons,
           COUNT(DISTINCT CASE 
             WHEN c.id NOT IN (SELECT DISTINCT customer_id FROM winners WHERE customer_id IS NOT NULL) 
             THEN c.id 
             ELSE NULL 
           END) AS eligible_unique_customers
         FROM coupons cou
         JOIN retailers r ON cou.retailer_id = r.id AND r.role = 'Retailer' AND r.payment_status = 'Paid' AND r.is_disqualified = FALSE
         ${scopeCond.joinSql}
         LEFT JOIN customer_coupons cc ON cc.coupon_id = cou.id
         LEFT JOIN customers c ON cc.customer_id = c.id AND c.is_disqualified = FALSE
         WHERE ${scopeCond.whereSql}`,
        scopeCond.params
      );
      issuedCoupons = Number(counts?.issued_coupons || 0);
      eligibleUniqueCustomers = Number(counts?.eligible_unique_customers || 0);
    }

    const rsmRule = rules[0] || null;
    let isEligible = !isCompleted && Boolean(rsmRule) && (scopeId ? eligibleUniqueCustomers > 0 : true);
    let lockReason: string | null = null;
    let applicableCondition = rsmRule?.condition_name || 'RSM Platinum Draw (Alto Car)';

    if (scopeId) {
      if (isCompleted) {
        isEligible = false;
        const completedDate = new Date(completedBatch.completed_at || completedBatch.created_at).toLocaleDateString('en-IN');
        lockReason = `Draw already completed on ${completedDate} (Batch: ${completedBatch.batch_id} with ${completedBatch.total_winners_count} winners).`;
        applicableCondition = 'Draw Completed';
      } else if (eligibleUniqueCustomers === 0) {
        isEligible = false;
        lockReason = 'No eligible customer participants available for this draw (all previous winners or unassigned coupons).';
        applicableCondition = 'No Eligible Customers';
      }
    } else {
      isEligible = Boolean(rsmRule);
      lockReason = null;
      isCompleted = false;
    }

    const cat = prizeCatalogMap.get(44);
    const prizes = (isEligible || !scopeId) && rsmRule ? [{
      prize_id: 44,
      name: 'Alto',
      image_url: cat?.image_url || '/uploads/1786621772407-377139773-alto.png',
      tier: 1,
      quantity: 1,
      available_quantity: Number(cat?.remaining_quantity || 0),
      remaining_quantity: Number(cat?.remaining_quantity || 0),
      total_quantity: Number(cat?.total_quantity || 0)
    }] : [];

    return {
      draw_level: drawLevel,
      zsm_id: zsmId,
      scope_id: scopeId,
      scope_name: scopeName,
      issued_coupons: issuedCoupons,
      customer_assigned_coupons: issuedCoupons,
      eligible_unique_customers: eligibleUniqueCustomers,
      is_eligible: isEligible,
      is_locked: !isEligible,
      is_completed: isCompleted,
      lock_reason: lockReason,
      applicable_condition: applicableCondition,
      condition_name: applicableCondition,
      total_gifts: (isEligible || !scopeId) ? 1 : 0,
      prizes
    };
  }

  // ZSM Level: 117 Prizes in reveal order
  const [[zsmUser]]: any = await pool.query(
    'SELECT name, full_name FROM hierarchy_users WHERE id = ?',
    [zsmId]
  );
  const scopeName = zsmUser ? `${zsmUser.name} (${zsmUser.full_name || 'ZSM'})` : `ZSM #${zsmId}`;

  const [completedBatches]: any = await pool.query(
    `SELECT batch_id, total_winners_count, status, completed_at, created_at
     FROM draw_batches
     WHERE zsm_id = ? AND draw_level = 'ZSM' AND status = 'COMPLETED'
     ORDER BY created_at DESC LIMIT 1`,
    [zsmId]
  );
  const completedBatch = completedBatches?.[0] || null;
  let isCompleted = Boolean(completedBatch);

  const scopeCond = buildScopeCondition('ZSM', zsmId);
  const [[counts]]: any = await pool.query(
    `SELECT 
       COUNT(DISTINCT CASE WHEN c.id IS NOT NULL THEN cc.coupon_id ELSE NULL END) AS issued_coupons,
       COUNT(DISTINCT CASE WHEN c.id IS NOT NULL THEN cc.coupon_id ELSE NULL END) AS customer_assigned_coupons,
       COUNT(DISTINCT cou.id) AS total_retailer_coupons,
       COUNT(DISTINCT CASE 
         WHEN c.id IS NOT NULL 
           AND COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) IS NOT NULL
           AND c.id NOT IN (SELECT DISTINCT customer_id FROM winners WHERE customer_id IS NOT NULL)
           AND COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) NOT IN (
             SELECT DISTINCT COALESCE(NULLIF(TRIM(w.loan_number), ''), NULLIF(TRIM(w_c.loan_number), ''), NULLIF(TRIM(w_cc.loan_number), ''))
             FROM winners w
             JOIN customers w_c ON w.customer_id = w_c.id
             LEFT JOIN customer_coupons w_cc ON w.coupon_id = w_cc.coupon_id
             WHERE COALESCE(NULLIF(TRIM(w.loan_number), ''), NULLIF(TRIM(w_c.loan_number), ''), NULLIF(TRIM(w_cc.loan_number), '')) IS NOT NULL
           )
         THEN COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), ''))
         ELSE NULL 
       END) AS eligible_unique_customers,
       COUNT(DISTINCT CASE 
         WHEN c.id IS NOT NULL 
           AND COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) IS NOT NULL
           AND (
             c.id IN (SELECT DISTINCT customer_id FROM winners WHERE customer_id IS NOT NULL)
             OR COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) IN (
               SELECT DISTINCT COALESCE(NULLIF(TRIM(w.loan_number), ''), NULLIF(TRIM(w_c.loan_number), ''), NULLIF(TRIM(w_cc.loan_number), ''))
               FROM winners w
               JOIN customers w_c ON w.customer_id = w_c.id
               LEFT JOIN customer_coupons w_cc ON w.coupon_id = w_cc.coupon_id
               WHERE COALESCE(NULLIF(TRIM(w.loan_number), ''), NULLIF(TRIM(w_c.loan_number), ''), NULLIF(TRIM(w_cc.loan_number), '')) IS NOT NULL
             )
           )
         THEN COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), ''))
         ELSE NULL 
       END) AS previously_excluded_winners
     FROM coupons cou
     JOIN retailers r ON cou.retailer_id = r.id AND r.role = 'Retailer' AND r.payment_status = 'Paid' AND r.is_disqualified = FALSE
     ${scopeCond.joinSql}
     LEFT JOIN customer_coupons cc ON cc.coupon_id = cou.id
     LEFT JOIN customers c ON cc.customer_id = c.id AND c.is_disqualified = FALSE
     WHERE ${scopeCond.whereSql}`,
    scopeCond.params
  );
  const issuedCoupons = Number(counts?.issued_coupons || 0);
  const eligibleUniqueCustomers = Number(counts?.eligible_unique_customers || 0);
  const previouslyExcluded = Number(counts?.previously_excluded_winners || 0);

  const zsmRule = rules[0] || null;
  let isEligible = !isCompleted && Boolean(zsmRule);
  let lockReason: string | null = null;
  let applicableCondition = zsmRule?.condition_name || 'ZSM Diamond Draw (117 Prizes)';

  if (scopeId) {
    if (isCompleted) {
      isEligible = false;
      const completedDate = new Date(completedBatch.completed_at || completedBatch.created_at).toLocaleDateString('en-IN');
      lockReason = `Draw already completed on ${completedDate} (Batch: ${completedBatch.batch_id} with ${completedBatch.total_winners_count} winners).`;
      applicableCondition = 'Draw Completed';
    } else if (eligibleUniqueCustomers === 0) {
      isEligible = false;
      lockReason = 'No eligible customer participants available for this draw (all previous winners or unassigned coupons).';
      applicableCondition = 'No Eligible Customers';
    }
  } else {
    isEligible = Boolean(zsmRule);
    lockReason = null;
    isCompleted = false;
  }

  const prizes = (isEligible || !scopeId) ? (zsmRule?.gift_breakdown || []).map((g: any, idx: number) => {
    const cat = prizeCatalogMap.get(g.prize_id);
    return {
      prize_id: g.prize_id,
      name: g.name || cat?.name || 'Prize',
      image_url: cat?.image_url || null,
      tier: typeof g.tier === 'number' ? g.tier : (cat?.tier || 2),
      quantity: g.quantity,
      available_quantity: Number(cat?.remaining_quantity || 0),
      remaining_quantity: Number(cat?.remaining_quantity || 0),
      total_quantity: Number(cat?.total_quantity || 0),
      reveal_order: idx + 1
    };
  }) : [];

  return {
    draw_level: drawLevel,
    zsm_id: zsmId,
    scope_id: scopeId || null,
    scope_name: scopeId ? scopeName : 'ZSM Diamond Draw (117 Grand Prizes)',
    issued_coupons: issuedCoupons,
    customer_assigned_coupons: issuedCoupons,
    total_retailer_coupons: Number(counts?.total_retailer_coupons || 0),
    eligible_unique_customers: eligibleUniqueCustomers,
    previously_excluded_winners: previouslyExcluded,
    is_eligible: isEligible,
    is_locked: !isEligible,
    is_completed: isCompleted,
    lock_reason: lockReason,
    applicable_condition: applicableCondition,
    condition_name: applicableCondition,
    total_gifts: (isEligible || !scopeId) ? (zsmRule?.total_gifts || 117) : 0,
    prizes
  };
}

/**
 * Safely reverts a draw batch:
 * 1. Acquires application lock to prevent concurrent draw or revert operations.
 * 2. Checks batch exists in draw_batches and has status IN_PROGRESS or COMPLETED.
 * 3. Restores drawn_quantity in prizes table for all winners of this batch.
 * 4. Logs an audit trail in draw_audits.
 * 5. Deletes winners associated with this batch (re-enabling customers for future draws).
 * 6. Deletes the draw_batch record.
 * 7. Releases lock.
 */
export async function revertDrawBatch(
  pool: Pool,
  batchId: string,
  adminUserId: number,
  adminIp: string = '127.0.0.1',
  reason?: string
): Promise<{
  success: boolean;
  batch_id: string;
  draw_level: DrawLevel;
  scope_id: number;
  scope_name: string;
  reverted_winners_count: number;
  revealed_winners_count: number;
  message: string;
}> {
  // 1. Find the batch first to get draw_level and scope_id for locking
  const [[batch]]: any = await pool.query(
    `SELECT * FROM draw_batches WHERE batch_id = ?`,
    [batchId]
  );

  if (!batch) {
    throw new Error(`Draw batch "${batchId}" not found or already reverted.`);
  }

  if (batch.status === 'FAILED') {
    throw new Error(`Draw batch "${batchId}" has status FAILED and cannot be reverted.`);
  }

  // 2. Acquire application lock on draw level and scope
  const lockKey = `dhanlakshmi_draw_batch_${batch.draw_level}_${batch.scope_id}`;
  const lockConn = await pool.getConnection();
  let lockAcquired = false;

  try {
    const [[lockResult]]: any = await lockConn.query(
      'SELECT GET_LOCK(?, 15) AS acquired',
      [lockKey]
    );
    lockAcquired = Boolean(lockResult?.acquired);
    if (!lockAcquired) {
      throw new Error(`Could not acquire lock for batch "${batchId}". Another draw operation is in progress.`);
    }

    // 3. Begin transaction
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      // Double-check batch exists inside transaction
      const [[lockedBatch]]: any = await connection.query(
        'SELECT * FROM draw_batches WHERE batch_id = ? FOR UPDATE',
        [batchId]
      );
      if (!lockedBatch) {
        throw new Error(`Draw batch "${batchId}" was already removed by another transaction.`);
      }

      // Query all winners and prizes used in this batch
      const [winners]: any = await connection.query(
        `SELECT prize_id, COUNT(*) AS quantity_used
         FROM winners
         WHERE batch_id = ?
         GROUP BY prize_id`,
        [batchId]
      );

      const [[counts]]: any = await connection.query(
        `SELECT COUNT(*) AS total_winners,
                COUNT(CASE WHEN announced = 1 THEN 1 END) AS announced_winners
         FROM winners
         WHERE batch_id = ?`,
        [batchId]
      );
      const totalWinners = Number(counts?.total_winners || 0);
      const announcedWinners = Number(counts?.announced_winners || 0);

      // Restore prize quantities in prizes table and zsm_prize_inventory
      for (const w of winners) {
        const qtyUsed = Number(w.quantity_used || 0);
        if (batch.zsm_id) {
          try {
            await connection.query(
              `UPDATE zsm_prize_inventory 
               SET drawn_quantity = GREATEST(0, drawn_quantity - ?) 
               WHERE zsm_id = ? AND prize_id = ?`,
              [qtyUsed, batch.zsm_id, w.prize_id]
            );
          } catch (e) {}
        }
        await connection.query(
          `UPDATE prizes 
           SET drawn_quantity = GREATEST(0, drawn_quantity - ?) 
           WHERE id = ?`,
          [qtyUsed, w.prize_id]
        );
      }

      // Write audit trail entry in draw_audits (storing reason in both reason column and draw_source)
      const auditSource = reason ? `REVERT: ${reason.slice(0, 40)}` : 'ADMIN_REVERT';
      try {
        await connection.query(
          `INSERT INTO draw_audits 
           (prize_id, admin_id, ip_address, draw_type, requested_count, actual_count, draw_hash, draw_source, execution_time_ms, reason)
           VALUES (?, ?, ?, 'REVERT_BATCH', ?, ?, ?, ?, 0, ?)`,
          [
            winners[0]?.prize_id || 0,
            adminUserId,
            adminIp,
            totalWinners,
            announcedWinners,
            batchId,
            auditSource,
            reason || null
          ]
        );
      } catch (auditErr: any) {
        // Fallback for database instances where reason column is not yet present
        await connection.query(
          `INSERT INTO draw_audits 
           (prize_id, admin_id, ip_address, draw_type, requested_count, actual_count, draw_hash, draw_source, execution_time_ms)
           VALUES (?, ?, ?, 'REVERT_BATCH', ?, ?, ?, ?, 0)`,
          [
            winners[0]?.prize_id || 0,
            adminUserId,
            adminIp,
            totalWinners,
            announcedWinners,
            batchId,
            auditSource
          ]
        );
      }

      // Delete winner records for this batch
      await connection.query(
        `DELETE FROM winners WHERE batch_id = ?`,
        [batchId]
      );

      // Delete the batch record
      await connection.query(
        `DELETE FROM draw_batches WHERE batch_id = ?`,
        [batchId]
      );

      await connection.commit();

      return {
        success: true,
        batch_id: batchId,
        draw_level: batch.draw_level,
        scope_id: batch.scope_id,
        scope_name: batch.scope_name,
        reverted_winners_count: totalWinners,
        revealed_winners_count: announcedWinners,
        message: `Draw batch ${batchId} for ${batch.scope_name} reverted successfully. ${totalWinners} winner records removed, prize inventory restored, and customer eligibility reinstated.`
      };

    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  } finally {
    if (lockAcquired) {
      await lockConn.query('SELECT RELEASE_LOCK(?)', [lockKey]).catch(() => {});
    }
    lockConn.release();
  }
}

/**
 * Retrieves paid, eligible retailers under a given scope to allow selecting
 * a specific retailer for test coupon assignment.
 */
export async function getScopeRetailers(
  pool: Pool,
  drawLevel: DrawLevel,
  scopeId: number
): Promise<{ id: number; shop_name: string; owner_name: string; contact_no: string; unassigned_coupons: number; total_coupons: number }[]> {
  if (drawLevel === 'BSM') {
    const [rows]: any = await pool.query(
      `SELECT 
         r.id, 
         r.shop_name, 
         r.owner_name,
         r.contact_no,
         COUNT(DISTINCT cou.id) AS total_coupons,
         COUNT(DISTINCT cou.id) - COUNT(DISTINCT cc.coupon_id) AS unassigned_coupons
       FROM retailers r
       LEFT JOIN coupons cou ON cou.retailer_id = r.id AND COALESCE(cou.location_id, r.location_id) = ?
       LEFT JOIN customer_coupons cc ON cc.coupon_id = cou.id
       WHERE r.location_id = ? AND r.role = 'Retailer' AND r.payment_status = 'Paid' AND r.is_disqualified = FALSE
       GROUP BY r.id, r.shop_name, r.owner_name, r.contact_no
       ORDER BY unassigned_coupons DESC, r.shop_name ASC`,
      [scopeId, scopeId]
    );
    return (rows || []).map((r: any) => ({
      id: r.id,
      shop_name: r.shop_name,
      owner_name: r.owner_name,
      contact_no: r.contact_no,
      total_coupons: Number(r.total_coupons || 0),
      unassigned_coupons: Math.max(0, Number(r.unassigned_coupons || 0))
    }));
  }

  const scopeCond = buildScopeCondition(drawLevel, scopeId);
  const [rows]: any = await pool.query(
    `SELECT 
       r.id, 
       r.shop_name, 
       r.owner_name,
       r.contact_no,
       COUNT(DISTINCT cou.id) AS total_coupons,
       COUNT(DISTINCT cou.id) - COUNT(DISTINCT cc.coupon_id) AS unassigned_coupons
     FROM retailers r
     ${scopeCond.joinSql}
     LEFT JOIN coupons cou ON cou.retailer_id = r.id
     LEFT JOIN customer_coupons cc ON cc.coupon_id = cou.id
     WHERE r.role = 'Retailer' AND r.payment_status = 'Paid' AND r.is_disqualified = FALSE
       AND ${scopeCond.whereSql}
     GROUP BY r.id, r.shop_name, r.owner_name, r.contact_no
     ORDER BY unassigned_coupons DESC, r.shop_name ASC
     LIMIT 50`,
    scopeCond.params
  );
  return (rows || []).map((r: any) => ({
    id: r.id,
    shop_name: r.shop_name,
    owner_name: r.owner_name,
    contact_no: r.contact_no,
    total_coupons: Number(r.total_coupons || 0),
    unassigned_coupons: Math.max(0, Number(r.unassigned_coupons || 0))
  }));
}

/**
 * Issues test coupons assigned to customers for local sandbox testing.
 * Genuinely creates customer and customer_coupons records so draw eligibility
 * evaluates accurately without bypassing real eligibility queries.
 * 
 * Strictly restricted to non-production environments and authorized admins.
 */
export async function issueTestCustomerCoupons(
  pool: Pool,
  params: {
    drawLevel: DrawLevel;
    zsmId: number;
    scopeId: number;
    retailerId?: number;
    couponsCount?: number;
    adminUserId: number;
    adminIp: string;
  }
): Promise<{
  success: boolean;
  assigned_count: number;
  scope_id: number;
  scope_name: string;
  retailer_id: number;
  retailer_name: string;
  previous_coupons: number;
  customer_assigned_coupons: number;
  current_total?: number;
  min_coupons_required: number;
  required_threshold?: number;
  still_required: number;
  still_needed?: number;
  is_eligible: boolean;
  is_now_eligible?: boolean;
  message: string;
}> {
  // 1. Strict production environment protection & database isolation verification
  const isolation = await verifyTestEnvironmentSafety(pool);
  if (!isolation.allowed) {
    throw new Error(isolation.rejectionReason || 'Test coupon issuance is strictly prohibited in production environment.');
  }

  // 2. Validate scope belongs to authorized ZSM hierarchy
  const validation = await validateScopeBelongsToZsm(pool, params.drawLevel, params.zsmId, params.scopeId);
  if (!validation.valid) {
    throw new Error(validation.error || 'Scope does not belong to authorized ZSM hierarchy.');
  }

  // 3. Find target location and paid retailer
  let targetLocationId = params.scopeId;
  let targetBsmId: number | null = null;
  let targetRetailer: any = null;

  if (params.drawLevel === 'BSM') {
    targetLocationId = params.scopeId;
    if (params.retailerId) {
      const [[ret]]: any = await pool.query(
        `SELECT id, shop_name, owner_name, location_id, bsm_id 
         FROM retailers 
         WHERE id = ? AND location_id = ? AND role = 'Retailer' AND payment_status = 'Paid' AND is_disqualified = FALSE`,
        [params.retailerId, targetLocationId]
      );
      if (!ret) {
        throw new Error(`Retailer #${params.retailerId} is not a valid, paid, non-disqualified retailer in location #${targetLocationId}.`);
      }
      targetRetailer = ret;
      targetBsmId = ret.bsm_id;
    } else {
      // Find top paid retailer in this location with unassigned coupons
      const [[ret]]: any = await pool.query(
        `SELECT r.id, r.shop_name, r.owner_name, r.location_id, r.bsm_id,
                COUNT(cou.id) - COUNT(cc.id) AS unassigned_coupons
         FROM retailers r
         LEFT JOIN coupons cou ON cou.retailer_id = r.id
         LEFT JOIN customer_coupons cc ON cc.coupon_id = cou.id
         WHERE r.location_id = ? AND r.role = 'Retailer' AND r.payment_status = 'Paid' AND r.is_disqualified = FALSE
         GROUP BY r.id, r.shop_name, r.owner_name, r.location_id, r.bsm_id
         ORDER BY unassigned_coupons DESC, r.id ASC
         LIMIT 1`,
        [targetLocationId]
      );
      if (ret) {
        targetRetailer = ret;
        targetBsmId = ret.bsm_id;
      }
    }
  } else {
    // For ASM / RSM / ZSM, find any paid retailer under the scope
    const scopeCond = buildScopeCondition(params.drawLevel, params.scopeId);
    const [[ret]]: any = await pool.query(
      `SELECT r.id, r.shop_name, r.owner_name, r.location_id, r.bsm_id
       FROM retailers r
       ${scopeCond.joinSql}
       WHERE r.role = 'Retailer' AND r.payment_status = 'Paid' AND r.is_disqualified = FALSE
         AND ${scopeCond.whereSql}
       ORDER BY r.id ASC
       LIMIT 1`,
      scopeCond.params
    );
    if (ret) {
      targetRetailer = ret;
      targetLocationId = ret.location_id;
      targetBsmId = ret.bsm_id;
    }
  }

  // If no retailer exists in this location, create a clean sandbox test retailer
  if (!targetRetailer) {
    const [retRes]: any = await pool.query(
      `INSERT INTO retailers (owner_name, contact_no, shop_name, location_id, role, payment_status, is_disqualified)
       VALUES (?, ?, ?, ?, 'Retailer', 'Paid', FALSE)`,
      [
        'Sandbox Test Retailer',
        `98${Date.now().toString().slice(-8)}`,
        `Test Shop (${validation.scopeName})`,
        targetLocationId
      ]
    );
    targetRetailer = {
      id: retRes.insertId,
      shop_name: `Test Shop (${validation.scopeName})`,
      owner_name: 'Sandbox Test Retailer',
      location_id: targetLocationId,
      bsm_id: targetBsmId
    };
  }

  // 4. Determine required threshold and current customer coupon count
  const rules = await getZsmDrawRules(pool, params.zsmId, params.drawLevel);
  const minRequired = rules[0]?.min_coupons || (params.drawLevel === 'BSM' ? 250 : 1);

  // Check previous customer coupons for this scope
  const scopesBefore = await getDrawScopes(pool, params.drawLevel, params.zsmId);
  const scopeItemBefore = scopesBefore.find(s => s.scope_id === params.scopeId);
  const prevCount = scopeItemBefore ? Number(scopeItemBefore.customer_assigned_coupons || 0) : 0;

  // Calculate target quantity to issue
  const defaultNeeded = Math.max(1, minRequired - prevCount);
  const countToIssue = params.couponsCount && params.couponsCount > 0 ? params.couponsCount : defaultNeeded;

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // 5. Query unassigned coupons for this retailer
    const [availableCoupons]: any = await connection.query(
      `SELECT id FROM coupons 
       WHERE retailer_id = ? 
         AND id NOT IN (SELECT coupon_id FROM customer_coupons)
       LIMIT ? FOR UPDATE`,
      [targetRetailer.id, countToIssue]
    );

    const couponIdsToAssign: string[] = (availableCoupons || []).map((c: any) => c.id);
    const shortage = countToIssue - couponIdsToAssign.length;

    // If retailer has fewer unassigned coupons than needed, generate sandbox test coupons
    if (shortage > 0) {
      const newCoupons: any[] = [];
      const timestamp = Date.now();
      for (let i = 1; i <= shortage; i++) {
        const cpnId = `CPN-TEST-${params.scopeId}-${timestamp}-${String(i).padStart(4, '0')}`;
        newCoupons.push([
          cpnId,
          targetRetailer.id,
          targetLocationId,
          targetBsmId,
          params.zsmId,
          'Active'
        ]);
        couponIdsToAssign.push(cpnId);
      }
      await connection.query(
        `INSERT INTO coupons (id, retailer_id, location_id, bsm_id, zsm_id, status) VALUES ?`,
        [newCoupons]
      );
    }

    // 6. Create test customers and assign customer_coupons
    const timestamp = Date.now();
    const customerInserts: any[] = [];
    const customerCouponInserts: any[] = [];

    // Pre-create customer records
    for (let i = 0; i < countToIssue; i++) {
      const uniqueMobile = `98${String(timestamp).slice(-4)}${String(i + 1).padStart(4, '0')}`;
      const uniqueLoan = `LN-TEST-${params.scopeId}-${timestamp}-${i + 1}`;
      customerInserts.push([
        `Test Customer ${i + 1} (${validation.scopeName})`,
        uniqueMobile,
        false,
        uniqueLoan
      ]);
    }

    await connection.query(
      `INSERT INTO customers (name, mobile, is_disqualified, loan_number) VALUES ?`,
      [customerInserts]
    );

    // Retrieve inserted customer IDs
    const [insertedCustRows]: any = await connection.query(
      `SELECT id, loan_number FROM customers 
       WHERE loan_number LIKE ? 
       ORDER BY id ASC`,
      [`LN-TEST-${params.scopeId}-${timestamp}-%`]
    );

    for (let i = 0; i < countToIssue; i++) {
      const cust = insertedCustRows[i];
      const cpnId = couponIdsToAssign[i];
      customerCouponInserts.push([
        cust.id,
        cpnId,
        targetRetailer.id,
        targetLocationId,
        params.zsmId,
        targetBsmId,
        500.00,
        cust.loan_number
      ]);
    }

    await connection.query(
      `INSERT INTO customer_coupons 
       (customer_id, coupon_id, retailer_id, location_id, zsm_id, bsm_id, amount, loan_number) 
       VALUES ?`,
      [customerCouponInserts]
    );

    // Mark coupons as Assigned
    await connection.query(
      `UPDATE coupons SET status = 'Assigned' WHERE id IN (?)`,
      [couponIdsToAssign]
    );

    await connection.commit();

    // 7. Verify new eligibility & counts
    const scopesAfter = await getDrawScopes(pool, params.drawLevel, params.zsmId);
    const scopeItemAfter = scopesAfter.find(s => s.scope_id === params.scopeId);
    const newCount = scopeItemAfter ? Number(scopeItemAfter.customer_assigned_coupons || 0) : prevCount + countToIssue;
    const stillRequired = Math.max(0, minRequired - newCount);
    const isNowEligible = Boolean(scopeItemAfter && !scopeItemAfter.is_locked && !scopeItemAfter.is_completed);

    return {
      success: true,
      assigned_count: countToIssue,
      scope_id: params.scopeId,
      scope_name: validation.scopeName,
      retailer_id: targetRetailer.id,
      retailer_name: targetRetailer.shop_name,
      previous_coupons: prevCount,
      customer_assigned_coupons: newCount,
      current_total: newCount,
      min_coupons_required: minRequired,
      required_threshold: minRequired,
      still_required: stillRequired,
      still_needed: stillRequired,
      is_eligible: isNowEligible,
      is_now_eligible: isNowEligible,
      message: `Successfully issued ${countToIssue} test coupons to customers for ${validation.scopeName} (${targetRetailer.shop_name}). Customer coupons: ${newCount} / ${minRequired} required (${isNowEligible ? 'Draw Unlocked & Eligible' : stillRequired + ' more needed'}).`
    };

  } catch (err: any) {
    await connection.rollback();
    console.error('[LuckyDrawService] Failed to issue test customer coupons:', err);
    throw err;
  } finally {
    connection.release();
  }
}



