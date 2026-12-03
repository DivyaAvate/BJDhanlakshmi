import crypto from 'crypto';
import { Pool } from 'mysql2/promise';
import jwt from 'jsonwebtoken';
import { JWT_SECRET } from './authMiddleware';
import {
  getDrawScopes,
  getUnmappedRetailers,
  executeCompleteDrawBatch,
  DrawLevel
} from './luckyDrawService';

export interface WorkflowOperator {
  id: number;
  role: 'BSM' | 'ASM' | 'RSM' | 'ZSM' | 'ADMIN' | 'draw_operator';
  name: string;
  fullName: string;
  phone: string;
  zsmId: number;
  allowedLevels: DrawLevel[];
  assignedLocationIds: number[];
}

// Per-IP rate limiter: 5 attempts per 15 minutes
const AUTH_RATE_LIMIT_MAX = 5;
const AUTH_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const authAttemptTracker = new Map<string, { count: number; resetAt: number }>();

function checkAndConsumeAuthRateLimit(ip: string): { allowed: boolean; retryAfterSeconds?: number } {
  const now = Date.now();
  const key = ip || 'unknown';

  // Periodically prune expired entries
  if (authAttemptTracker.size > 500) {
    for (const [k, v] of authAttemptTracker.entries()) {
      if (now >= v.resetAt) authAttemptTracker.delete(k);
    }
  }

  const existing = authAttemptTracker.get(key);
  if (!existing || now >= existing.resetAt) {
    authAttemptTracker.set(key, { count: 1, resetAt: now + AUTH_RATE_LIMIT_WINDOW_MS });
    return { allowed: true };
  }

  if (existing.count >= AUTH_RATE_LIMIT_MAX) {
    const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
    return { allowed: false, retryAfterSeconds };
  }

  existing.count += 1;
  return { allowed: true };
}

/**
 * Authenticates draw access using DRAW_OPERATOR_PASSCODE env var compared via crypto.timingSafeEqual.
 */
export async function authenticateWorkflowOperator(
  _pool: Pool,
  input: { passcode?: string; pin?: string; clientIp?: string }
): Promise<{
  success: boolean;
  statusCode?: number;
  retryAfterSeconds?: number;
  token?: string;
  operator?: WorkflowOperator;
  message?: string;
}> {
  const rateCheck = checkAndConsumeAuthRateLimit(String(input.clientIp || 'unknown'));
  if (!rateCheck.allowed) {
    return {
      success: false,
      statusCode: 429,
      retryAfterSeconds: rateCheck.retryAfterSeconds,
      message: 'Too many authentication attempts. Please try again after 15 minutes.'
    };
  }

  const expectedPasscode = (process.env.DRAW_OPERATOR_PASSCODE || '').trim();
  if (!expectedPasscode) {
    return {
      success: false,
      statusCode: 503,
      message: 'Draw operator passcode is not configured on the server.'
    };
  }

  const passcode = String(input.passcode || input.pin || '').trim();
  const expectedDigest = crypto.createHash('sha256').update(expectedPasscode, 'utf8').digest();
  const providedDigest = crypto.createHash('sha256').update(passcode, 'utf8').digest();
  const isValid = passcode.length > 0 && crypto.timingSafeEqual(providedDigest, expectedDigest);

  if (!isValid) {
    return {
      success: false,
      statusCode: 401,
      message: 'Invalid draw key. Please enter the authorized passcode.'
    };
  }

  const operator: WorkflowOperator = {
    id: 1,
    role: 'draw_operator',
    name: 'Draw Operator',
    fullName: 'Draw Operator',
    phone: '',
    zsmId: 472,
    allowedLevels: ['BSM', 'ASM', 'RSM', 'ZSM'],
    assignedLocationIds: []
  };

  const token = jwt.sign(
    {
      id: operator.id,
      role: 'draw_operator',
      isSuperAdmin: false,
      username: operator.name,
      scope: 'draw_operator'
    },
    JWT_SECRET,
    { expiresIn: '4h' }
  );

  return { success: true, token, operator };
}

/**
 * Returns the complete workflow progression status for the hierarchy.
 * Tracks BSM -> ASM -> RSM -> ZSM state sequentially.
 */
export async function getWorkflowStatus(
  pool: Pool,
  params: {
    operatorId?: number;
    role?: string;
    zsmId?: number;
  }
) {
  const zsmId = Number(params.zsmId || 472);
  const operatorId = params.operatorId ? Number(params.operatorId) : null;
  const role = params.role || 'ADMIN';

  // --- 1. BSM LEVEL STATUS ---
  // Query locations. If operator is BSM, restrict to operator's assigned bsm_locations.
  // If Admin or ZSM/RSM/ASM, show all locations for this ZSM or relevant subtree.
  let bsmLocationQuery = `
    SELECT 
      l.id AS location_id,
      l.location_name,
      l.display_order,
      l.zsm_id,
      bl.bsm_id,
      bu.full_name AS bsm_name,
      bu.phone AS bsm_phone,
      COUNT(DISTINCT CASE WHEN c.id IS NOT NULL THEN cc.coupon_id ELSE NULL END) AS customer_assigned_coupons,
      COUNT(DISTINCT c.id) AS total_customers
    FROM locations l
    LEFT JOIN bsm_locations bl ON bl.location_id = l.id
    LEFT JOIN hierarchy_users bu ON bl.bsm_id = bu.id
    LEFT JOIN retailers r ON r.location_id = l.id AND r.role = 'Retailer' AND r.payment_status = 'Paid' AND r.is_disqualified = FALSE
    LEFT JOIN customer_coupons cc ON cc.retailer_id = r.id
    LEFT JOIN customers c ON cc.customer_id = c.id AND c.is_disqualified = FALSE
    WHERE l.zsm_id = ?
  `;
  const bsmQueryParams: any[] = [zsmId];

  if (role === 'BSM' && operatorId) {
    bsmLocationQuery += ` AND l.id IN (SELECT location_id FROM bsm_locations WHERE bsm_id = ?)`;
    bsmQueryParams.push(operatorId);
  }

  bsmLocationQuery += ` GROUP BY l.id, l.location_name, l.display_order, l.zsm_id, bl.bsm_id, bu.full_name, bu.phone ORDER BY l.display_order ASC, l.location_name ASC`;

  const [locRows]: any = await pool.query(bsmLocationQuery, bsmQueryParams);

  // Fetch BSM completed batches
  const [bsmBatches]: any = await pool.query(
    `SELECT batch_id, scope_id, scope_name, total_winners_count, status, completed_at, created_at
     FROM draw_batches
     WHERE zsm_id = ? AND draw_level = 'BSM' AND status = 'COMPLETED'`,
    [zsmId]
  );
  const completedBsmBatchMap = new Map<number, any>();
  for (const b of bsmBatches) {
    if (b.scope_id && !completedBsmBatchMap.has(b.scope_id)) {
      completedBsmBatchMap.set(b.scope_id, b);
    }
  }

  const bsmRules = await getZsmDrawRules(pool, zsmId, 'BSM');

  const bsmLocations = [];
  let bsmTotalEligible = 0;
  let bsmTotalCompleted = 0;

  for (const loc of locRows) {
    const coupons = Number(loc.customer_assigned_coupons || 0);
    const ruleCheck = await resolveApplicableRule(pool, zsmId, 'BSM', coupons, bsmRules);
    const completedBatch = completedBsmBatchMap.get(loc.location_id) || null;
    const isCompleted = Boolean(completedBatch);

    const minRequired = bsmRules[0]?.min_coupons || 250;
    const meetsThreshold = coupons >= minRequired;
    const isEligible = meetsThreshold || isCompleted;

    if (isEligible) {
      bsmTotalEligible++;
      if (isCompleted) {
        bsmTotalCompleted++;
      }
    }

    bsmLocations.push({
      location_id: loc.location_id,
      location_name: loc.location_name,
      bsm_id: loc.bsm_id,
      bsm_name: loc.bsm_name,
      customer_assigned_coupons: coupons,
      min_coupons_required: minRequired,
      meets_threshold: meetsThreshold,
      condition_name: ruleCheck.rule?.condition_name || (meetsThreshold ? 'Standard Draw' : 'Below Threshold'),
      total_gifts: ruleCheck.rule?.total_gifts || (meetsThreshold ? 25 : 0),
      is_completed: isCompleted,
      is_eligible: isEligible && !isCompleted,
      completed_at: completedBatch?.completed_at || null,
      batch_id: completedBatch?.batch_id || null,
      winners_count: completedBatch?.total_winners_count || 0
    });
  }

  // Pending eligible locations for BSM:
  const bsmPendingLocations = bsmLocations.filter(l => l.is_eligible && !l.is_completed);
  const bsmCompletedLocations = bsmLocations.filter(l => l.is_completed);
  const isBsmLevelCompleted = bsmTotalEligible > 0 && bsmPendingLocations.length === 0;

  // --- 2. ASM LEVEL STATUS (Gold Draw: Honda Activa) ---
  const [asmRows]: any = await pool.query(
    `SELECT asm.id, asm.name, asm.full_name, asm.phone
     FROM hierarchy_users asm
     JOIN hierarchy_users zsm ON zsm.id = ?
     WHERE asm.role = 'ASM' AND asm.path LIKE CONCAT(zsm.path, '%') AND asm.status = 'Active'
     ORDER BY asm.name ASC`,
    [zsmId]
  );

  const [asmBatches]: any = await pool.query(
    `SELECT batch_id, scope_id, total_winners_count, status, completed_at
     FROM draw_batches
     WHERE zsm_id = ? AND draw_level = 'ASM' AND status = 'COMPLETED'`,
    [zsmId]
  );
  const completedAsmMap = new Map<number, any>();
  for (const b of asmBatches) {
    if (b.scope_id && !completedAsmMap.has(b.scope_id)) {
      completedAsmMap.set(b.scope_id, b);
    }
  }

  const asmScopes = asmRows.map((a: any) => {
    const completedBatch = completedAsmMap.get(a.id) || null;
    return {
      scope_id: a.id,
      scope_name: `${a.name} (${a.full_name || 'ASM'})`,
      total_gifts: 1,
      prize_name: 'Honda Activa',
      is_completed: Boolean(completedBatch),
      completed_at: completedBatch?.completed_at || null,
      batch_id: completedBatch?.batch_id || null
    };
  });

  const asmPending = asmScopes.filter((a: any) => !a.is_completed);
  const isAsmLevelCompleted = asmScopes.length > 0 && asmPending.length === 0;

  // --- 3. RSM LEVEL STATUS (Platinum Draw: Alto Car) ---
  const [rsmRows]: any = await pool.query(
    `SELECT rsm.id, rsm.name, rsm.full_name, rsm.phone
     FROM hierarchy_users rsm
     JOIN hierarchy_users zsm ON zsm.id = ?
     WHERE rsm.role = 'RSM' AND rsm.path LIKE CONCAT(zsm.path, '%') AND rsm.status = 'Active'
     ORDER BY rsm.name ASC`,
    [zsmId]
  );

  const [rsmBatches]: any = await pool.query(
    `SELECT batch_id, scope_id, total_winners_count, status, completed_at
     FROM draw_batches
     WHERE zsm_id = ? AND draw_level = 'RSM' AND status = 'COMPLETED'`,
    [zsmId]
  );
  const completedRsmMap = new Map<number, any>();
  for (const b of rsmBatches) {
    if (b.scope_id && !completedRsmMap.has(b.scope_id)) {
      completedRsmMap.set(b.scope_id, b);
    }
  }

  const rsmScopes = rsmRows.map((r: any) => {
    const completedBatch = completedRsmMap.get(r.id) || null;
    return {
      scope_id: r.id,
      scope_name: `${r.name} (${r.full_name || 'RSM'})`,
      total_gifts: 1,
      prize_name: 'Maruti Alto Car',
      is_completed: Boolean(completedBatch),
      completed_at: completedBatch?.completed_at || null,
      batch_id: completedBatch?.batch_id || null
    };
  });

  const rsmPending = rsmScopes.filter((r: any) => !r.is_completed);
  const isRsmLevelCompleted = rsmScopes.length > 0 && rsmPending.length === 0;

  // --- 4. ZSM LEVEL STATUS (Diamond Draw: 117 Prizes including Thar) ---
  const [zsmBatches]: any = await pool.query(
    `SELECT batch_id, scope_id, total_winners_count, status, completed_at
     FROM draw_batches
     WHERE zsm_id = ? AND draw_level = 'ZSM' AND status = 'COMPLETED'`,
    [zsmId]
  );
  const isZsmLevelCompleted = zsmBatches.length > 0;
  const zsmBatch = zsmBatches[0] || null;

  // Compute Current Active Level
  let currentActiveLevel: DrawLevel = 'BSM';
  if (!isBsmLevelCompleted) {
    currentActiveLevel = 'BSM';
  } else if (!isAsmLevelCompleted) {
    currentActiveLevel = 'ASM';
  } else if (!isRsmLevelCompleted) {
    currentActiveLevel = 'RSM';
  } else if (!isZsmLevelCompleted) {
    currentActiveLevel = 'ZSM';
  } else {
    currentActiveLevel = 'ZSM'; // All completed
  }

  const allLevelsCompleted =
    isBsmLevelCompleted && isAsmLevelCompleted && isRsmLevelCompleted && isZsmLevelCompleted;

  return {
    success: true,
    zsmId,
    currentActiveLevel,
    allLevelsCompleted,
    bsm: {
      isCompleted: isBsmLevelCompleted,
      totalEligible: bsmTotalEligible,
      completedCount: bsmTotalCompleted,
      pendingLocations: bsmPendingLocations,
      completedLocations: bsmCompletedLocations,
      allLocations: bsmLocations
    },
    asm: {
      isCompleted: isAsmLevelCompleted,
      canAdvance: isBsmLevelCompleted,
      lockReason: isBsmLevelCompleted ? null : 'BSM Level draws must be fully completed before ASM Level can be conducted',
      scopes: asmScopes,
      pendingScopes: asmPending
    },
    rsm: {
      isCompleted: isRsmLevelCompleted,
      canAdvance: isAsmLevelCompleted,
      lockReason: isAsmLevelCompleted ? null : 'ASM Level draws must be fully completed before RSM Level can be conducted',
      scopes: rsmScopes,
      pendingScopes: rsmPending
    },
    zsm: {
      isCompleted: isZsmLevelCompleted,
      canAdvance: isRsmLevelCompleted,
      lockReason: isRsmLevelCompleted ? null : 'RSM Level draws must be fully completed before ZSM Level can be conducted',
      completedBatch: zsmBatch
    }
  };
}

/**
 * Executes a deterministic draw batch with sequential level enforcement and duplicate prevention.
 */
export async function executeWorkflowDraw(
  pool: Pool,
  params: {
    operator: WorkflowOperator;
    drawLevel: DrawLevel;
    scopeId: number;
    zsmId?: number;
  }
) {
  const { operator, drawLevel, scopeId } = params;
  const zsmId = params.zsmId || operator.zsmId || 472;

  const status = await getWorkflowStatus(pool, { zsmId });
  if (drawLevel === 'ASM' && !status.bsm.isCompleted) {
    throw new Error('Progression Blocked: Complete all BSM locations first.');
  }
  if (drawLevel === 'RSM' && !status.asm.isCompleted) {
    throw new Error('Progression Blocked: Complete all ASM draws first.');
  }
  if (drawLevel === 'ZSM' && !status.rsm.isCompleted) {
    throw new Error('Progression Blocked: Complete all RSM draws first.');
  }

  return executeCompleteDrawBatch(pool, {
    drawLevel,
    zsmId,
    scopeId,
    adminUserId: operator.id
  });
}
