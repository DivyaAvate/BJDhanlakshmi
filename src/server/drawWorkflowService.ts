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
import { loadConflictingLoans } from './drawPool';
import { loadWorkflowScopesFromSnapshot } from './drawListSnapshot';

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
 * Returns the complete sequential workflow progression status across BSM -> ASM -> RSM -> ZSM
 * using authoritative getDrawScopes and database bsm_locations assignments.
 */
export async function getWorkflowStatus(
  pool: Pool,
  params: {
    operatorId?: number;
    role?: string;
    zsmId?: number;
  },
  options: {
    /**
     * 'sql' (default): authoritative getDrawScopes()/getUnmappedRetailers() queries; used by draw execution.
     * 'snapshot': same result from the cached list snapshot (drawListSnapshot.ts); used by the list view.
     */
    source?: 'sql' | 'snapshot';
  } = {}
) {
  const zsmId = Number(params.zsmId || 472);

  let bsmScopes: any[], asmScopesRaw: any[], rsmScopesRaw: any[], zsmScopesRaw: any[];
  let unmappedInfo: Awaited<ReturnType<typeof getUnmappedRetailers>>;
  let timings: Record<string, number> | undefined;
  if (options.source === 'snapshot') {
    const s = await loadWorkflowScopesFromSnapshot(pool, zsmId);
    [bsmScopes, asmScopesRaw, rsmScopesRaw, zsmScopesRaw, unmappedInfo] = [s.BSM, s.ASM, s.RSM, s.ZSM, s.unmapped];
    timings = s.timings;
  } else {
    // Load campaign-wide conflict map once and share across all 4 levels
    const conflicts = await loadConflictingLoans(pool);

    // Fetch authoritative scopes across all 4 sequential levels + unmapped retailer warning counts
    [bsmScopes, asmScopesRaw, rsmScopesRaw, zsmScopesRaw, unmappedInfo] = await Promise.all([
      getDrawScopes(pool, 'BSM', zsmId, conflicts),
      getDrawScopes(pool, 'ASM', zsmId, conflicts),
      getDrawScopes(pool, 'RSM', zsmId, conflicts),
      getDrawScopes(pool, 'ZSM', zsmId, conflicts),
      getUnmappedRetailers(pool, zsmId)
    ]);
  }
  if (timings && (timings.snapshot_load_ms > 0 || timings.total_ms > 1000)) {
    console.log(`[DrawWorkflow] status zsm=${zsmId} source=snapshot ${JSON.stringify(timings)}`);
  }

  // Enrich BSM locations with BSM assignment from bsm_locations (show all BSM names for shared locations)
  const [bsmAssignRows]: any = await pool.query(
    `SELECT bl.location_id, bl.bsm_id, u.full_name AS bsm_name, u.name AS bsm_code
     FROM bsm_locations bl
     JOIN hierarchy_users u ON bl.bsm_id = u.id
     ORDER BY bl.location_id ASC, bl.bsm_id ASC`
  );
  const bsmAssignMap = new Map<number, { bsm_id: number; bsm_names: string[] }>();
  for (const row of bsmAssignRows || []) {
    const locId = Number(row.location_id);
    const label = String(row.bsm_name || row.bsm_code || 'BSM').trim();
    const existing = bsmAssignMap.get(locId);
    if (!existing) {
      bsmAssignMap.set(locId, { bsm_id: Number(row.bsm_id), bsm_names: [label] });
    } else if (!existing.bsm_names.includes(label)) {
      existing.bsm_names.push(label);
    }
  }

  const bsmAllLocations = bsmScopes.map((s: any) => {
    const assign = bsmAssignMap.get(s.scope_id);
    return {
      location_id: s.scope_id,
      location_name: s.scope_name,
      bsm_id: assign?.bsm_id || null,
      bsm_name: assign ? assign.bsm_names.join(', ') : null,
      customer_assigned_coupons: Number(s.customer_assigned_coupons || 0),
      excluded_no_loan_number_count: Number(s.excluded_no_loan_number_count || 0),
      min_coupons_required: Number(s.min_coupons_required || 250),
      meets_threshold: Number(s.customer_assigned_coupons || 0) >= Number(s.min_coupons_required || 250),
      condition_name: s.condition_name,
      total_gifts: Number(s.total_gifts || 0),
      is_completed: Boolean(s.is_completed),
      is_eligible: Boolean(s.is_eligible || s.active_batch) && !s.is_completed,
      active_batch: s.active_batch || null,
      completed_batch: s.completed_batch || null
    };
  });

  const bsmPendingLocations = bsmAllLocations.filter((l: any) => l.is_eligible && !l.is_completed);
  const bsmCompletedLocations = bsmAllLocations.filter((l: any) => l.is_completed);
  // Only eligible locations (pending or already completed), each once, for the operator dropdown
  const bsmEligibleLocations = bsmAllLocations.filter((l: any) => l.is_eligible || l.is_completed);
  const isBsmLevelCompleted = bsmPendingLocations.length === 0 && bsmCompletedLocations.length > 0;

  const mapUpperScopes = (raw: any[], prizeName: string) =>
    raw.map((s: any) => ({
      scope_id: s.scope_id,
      scope_name: s.scope_name,
      total_gifts: Number(s.total_gifts || 1),
      prize_name: prizeName,
      customer_assigned_coupons: Number(s.customer_assigned_coupons || 0),
      excluded_no_loan_number_count: Number(s.excluded_no_loan_number_count || 0),
      is_completed: Boolean(s.is_completed),
      is_eligible: Boolean(s.is_eligible || s.active_batch) && !s.is_completed,
      active_batch: s.active_batch || null,
      completed_batch: s.completed_batch || null
    }));

  const asmScopes = mapUpperScopes(asmScopesRaw, 'Honda Activa');
  const asmPending = asmScopes.filter((s: any) => s.is_eligible && !s.is_completed);
  const asmCompleted = asmScopes.filter((s: any) => s.is_completed);
  const isAsmLevelCompleted =
    isBsmLevelCompleted && asmPending.length === 0 && (asmCompleted.length > 0 || asmScopes.length === 0);

  const rsmScopes = mapUpperScopes(rsmScopesRaw, 'Maruti Alto Car');
  const rsmPending = rsmScopes.filter((s: any) => s.is_eligible && !s.is_completed);
  const rsmCompleted = rsmScopes.filter((s: any) => s.is_completed);
  const isRsmLevelCompleted =
    isAsmLevelCompleted && rsmPending.length === 0 && (rsmCompleted.length > 0 || rsmScopes.length === 0);

  const zsmScopes = mapUpperScopes(zsmScopesRaw, 'Diamond Mega Draw (117 Prizes)');
  const zsmPending = zsmScopes.filter((s: any) => s.is_eligible && !s.is_completed);
  const zsmCompleted = zsmScopes.filter((s: any) => s.is_completed);
  const isZsmLevelCompleted = isRsmLevelCompleted && zsmPending.length === 0 && zsmCompleted.length > 0;

  let currentActiveLevel: DrawLevel = 'BSM';
  if (!isBsmLevelCompleted) {
    currentActiveLevel = 'BSM';
  } else if (!isAsmLevelCompleted) {
    currentActiveLevel = 'ASM';
  } else if (!isRsmLevelCompleted) {
    currentActiveLevel = 'RSM';
  } else {
    currentActiveLevel = 'ZSM';
  }

  const allLevelsCompleted =
    isBsmLevelCompleted && isAsmLevelCompleted && isRsmLevelCompleted && isZsmLevelCompleted;

  return {
    success: true,
    zsmId,
    currentActiveLevel,
    allLevelsCompleted,
    unmapped_retailers_count: unmappedInfo.unmapped_retailers_count,
    unmapped_coupons_count: unmappedInfo.unmapped_coupons_count,
    unmapped_retailers: unmappedInfo.retailers,
    bsm: {
      isCompleted: isBsmLevelCompleted,
      totalEligible: bsmPendingLocations.length + bsmCompletedLocations.length,
      completedCount: bsmCompletedLocations.length,
      pendingLocations: bsmPendingLocations,
      completedLocations: bsmCompletedLocations,
      eligibleLocations: bsmEligibleLocations,
      allLocations: bsmAllLocations
    },
    asm: {
      isCompleted: isAsmLevelCompleted,
      canAdvance: isBsmLevelCompleted,
      lockReason: isBsmLevelCompleted ? null : 'Complete all BSM locations before proceeding to ASM level.',
      completedCount: asmCompleted.length,
      scopes: asmScopes,
      pendingScopes: asmPending
    },
    rsm: {
      isCompleted: isRsmLevelCompleted,
      canAdvance: isAsmLevelCompleted,
      lockReason: isAsmLevelCompleted ? null : 'Complete all ASM draws before proceeding to RSM level.',
      completedCount: rsmCompleted.length,
      scopes: rsmScopes,
      pendingScopes: rsmPending
    },
    zsm: {
      isCompleted: isZsmLevelCompleted,
      canAdvance: isRsmLevelCompleted,
      lockReason: isRsmLevelCompleted ? null : 'Complete all RSM draws before proceeding to ZSM level.',
      completedCount: zsmCompleted.length,
      scopes: zsmScopes,
      pendingScopes: zsmPending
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
