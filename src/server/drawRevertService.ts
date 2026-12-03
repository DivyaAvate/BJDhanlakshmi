import { Pool } from 'mysql2/promise';
import { DrawLevel, ensureDrawRevertSchema, revertDrawBatch } from './luckyDrawService';

export type TestClassification = 'VERIFIED_TEST' | 'MIXED_TEST' | 'PRODUCTION';
export type RevertMode = 'BATCH' | 'LOCATION' | 'LEVEL';

const TEST_SCOPE_REGEX = /^(AUTOTEST_|TEST_|SANDBOX|DUMMY)/i;

function isArchivedWinnerTest(w: any): boolean {
  const coupon = String(w?.coupon_id || '');
  const loan = String(w?.loan_number || '');
  const cust = String(w?.customer_name || '');
  const shop = String(w?.shop_name || '');
  return (
    coupon.startsWith('CPN-TEST-') ||
    loan.startsWith('LN-TEST-') ||
    cust.startsWith('Test Customer') ||
    /test|sandbox/i.test(shop)
  );
}

function classifyBatch(params: {
  scopeName: string;
  totalWinners: number;
  testWinners: number;
  testCouponCount: number;
  testCustomerCount: number;
  testRetailerCount: number;
}): {
  classification: TestClassification;
  reason: string;
  canIndividualRevert: boolean;
  canBulkReset: boolean;
} {
  const { scopeName, totalWinners, testWinners, testCouponCount, testCustomerCount, testRetailerCount } = params;
  const scopeIsTest = TEST_SCOPE_REGEX.test(String(scopeName || '').trim());

  if (scopeIsTest || (totalWinners > 0 && testWinners >= totalWinners)) {
    const signals: string[] = [];
    if (scopeIsTest) signals.push(`sandbox/test location name (${scopeName})`);
    if (testCouponCount > 0) signals.push(`${testCouponCount} CPN-TEST/LN-TEST coupons`);
    if (testCustomerCount > 0) signals.push(`${testCustomerCount} Test Customer records`);
    if (testRetailerCount > 0) signals.push(`${testRetailerCount} test/sandbox retailers`);
    return {
      classification: 'VERIFIED_TEST',
      reason: `Verified test draw: ${signals.join(', ') || '100% test markers'}.`,
      canIndividualRevert: true,
      canBulkReset: true
    };
  }

  if (testWinners > 0) {
    return {
      classification: 'MIXED_TEST',
      reason: `Mixed evidence: ${testWinners} of ${totalWinners} winner(s) have test markers; ${totalWinners - testWinners} use genuine records. Excluded from bulk level reset; individual revert requires confirmation.`,
      canIndividualRevert: true,
      canBulkReset: false
    };
  }

  return {
    classification: 'PRODUCTION',
    reason: 'Protected genuine draw: zero test coupons, test customers, test retailers, or sandbox location markers found.',
    canIndividualRevert: false,
    canBulkReset: false
  };
}

function summarizePrizesFromJson(ruleSnapshot: any, archivedWinnersJson?: string | null): { summary: string; count: number; allocationsCount: number } {
  if (archivedWinnersJson) {
    try {
      const archived = JSON.parse(archivedWinnersJson);
      if (Array.isArray(archived) && archived.length > 0) {
        const counts = new Map<string, number>();
        const prizeIds = new Set<number>();
        for (const w of archived) {
          const name = w.prize_name || 'Gift';
          counts.set(name, (counts.get(name) || 0) + 1);
          if (w.prize_id) prizeIds.add(Number(w.prize_id));
        }
        const summary = Array.from(counts.entries())
          .map(([k, v]) => `${k} (x${v})`)
          .join(', ');
        return { summary, count: archived.length, allocationsCount: prizeIds.size || counts.size };
      }
    } catch {
      // Fallback below
    }
  }

  const parsed = typeof ruleSnapshot === 'string' ? (() => { try { return JSON.parse(ruleSnapshot); } catch { return null; } })() : ruleSnapshot;
  if (parsed && Array.isArray(parsed.gift_breakdown) && parsed.gift_breakdown.length > 0) {
    const summary = parsed.gift_breakdown.map((g: any) => `${g.name} (x${g.quantity})`).join(', ');
    return { summary, count: Number(parsed.total_gifts || 0), allocationsCount: parsed.gift_breakdown.length };
  }
  return { summary: '—', count: 0, allocationsCount: 0 };
}

export async function listDrawsForRevert(
  pool: Pool,
  filters: {
    zsmId?: number | null;
    drawLevel?: string;
    location?: string;
    batchId?: string;
    status?: string;
    dateFrom?: string;
    dateTo?: string;
    search?: string;
    limit?: number;
  } = {}
) {
  await ensureDrawRevertSchema(pool);

  let sql = `
    SELECT
      b.*,
      CONCAT(COALESCE(hu.name, CONCAT('ZSM #', b.zsm_id)), IF(hu.full_name IS NOT NULL AND hu.full_name != '', CONCAT(' (', hu.full_name, ')'), '')) AS campaign_name,
      COALESCE(ws.live_winners_count, 0) AS live_winners_count,
      COALESCE(ws.live_allocations_count, 0) AS live_allocations_count,
      ws.live_prize_summary,
      COALESCE(wrs.reverted_winners_count, 0) AS reverted_winners_count,
      COALESCE(wrs.reverted_allocations_count, 0) AS reverted_allocations_count,
      wrs.reverted_prize_summary,
      dbp.algorithm_version,
      dbp.candidates_hash,
      dbp.winners_hash,
      COALESCE(ws.test_winners_count, 0) AS test_winners_count,
      COALESCE(ws.test_coupon_winners, 0) AS test_coupon_winners,
      COALESCE(ws.test_customer_winners, 0) AS test_customer_winners,
      COALESCE(ws.test_retailer_winners, 0) AS test_retailer_winners,
      rl.archived_winners_json,
      rl.affected_allocations_count AS archived_allocations_count,
      rl.affected_winners_count AS archived_winners_count,
      COALESCE(b.reverted_at, rl.created_at) AS reverted_at,
      rl.admin_name AS reverted_by_admin,
      COALESCE(b.revert_reason, rl.reason) AS revert_reason
    FROM draw_batches b
    LEFT JOIN hierarchy_users hu ON b.zsm_id = hu.id
    LEFT JOIN draw_batch_proofs dbp ON dbp.batch_id = b.batch_id
    LEFT JOIN (
      SELECT
        wr.batch_id,
        COUNT(DISTINCT wr.id) AS reverted_winners_count,
        COUNT(DISTINCT wr.prize_id) AS reverted_allocations_count,
        GROUP_CONCAT(DISTINCT p.name ORDER BY p.tier ASC, p.id ASC SEPARATOR ', ') AS reverted_prize_summary
      FROM winners_reverted wr
      JOIN prizes p ON wr.prize_id = p.id
      GROUP BY wr.batch_id
    ) wrs ON wrs.batch_id = b.batch_id
    LEFT JOIN (
      SELECT
        w.batch_id,
        COUNT(DISTINCT w.id) AS live_winners_count,
        COUNT(DISTINCT w.prize_id) AS live_allocations_count,
        GROUP_CONCAT(DISTINCT p.name ORDER BY p.tier ASC, p.id ASC SEPARATOR ', ') AS live_prize_summary,
        COUNT(DISTINCT CASE
          WHEN w.coupon_id LIKE 'CPN-TEST-%'
            OR w.loan_number LIKE 'LN-TEST-%'
            OR c.loan_number LIKE 'LN-TEST-%'
            OR c.name LIKE 'Test Customer%'
            OR r.shop_name LIKE '%Test%'
            OR r.owner_name LIKE '%Sandbox%'
          THEN w.id ELSE NULL END) AS test_winners_count,
        COUNT(DISTINCT CASE WHEN w.coupon_id LIKE 'CPN-TEST-%' OR w.loan_number LIKE 'LN-TEST-%' THEN w.id ELSE NULL END) AS test_coupon_winners,
        COUNT(DISTINCT CASE WHEN c.name LIKE 'Test Customer%' OR c.loan_number LIKE 'LN-TEST-%' THEN w.id ELSE NULL END) AS test_customer_winners,
        COUNT(DISTINCT CASE WHEN r.shop_name LIKE '%Test%' OR r.owner_name LIKE '%Sandbox%' THEN w.id ELSE NULL END) AS test_retailer_winners
      FROM winners w
      JOIN prizes p ON w.prize_id = p.id
      JOIN customers c ON w.customer_id = c.id
      JOIN retailers r ON w.retailer_id = r.id
      GROUP BY w.batch_id
    ) ws ON ws.batch_id = b.batch_id
    LEFT JOIN (
      SELECT r1.*
      FROM draw_revert_audit_logs r1
      INNER JOIN (
        SELECT batch_id, MAX(id) AS max_id
        FROM draw_revert_audit_logs
        WHERE revert_result = 'SUCCESS'
        GROUP BY batch_id
      ) r2 ON r1.id = r2.max_id
    ) rl ON rl.batch_id = b.batch_id
    WHERE 1=1
  `;

  const params: any[] = [];
  if (filters.zsmId) {
    sql += ' AND b.zsm_id = ?';
    params.push(Number(filters.zsmId));
  }
  if (filters.drawLevel && filters.drawLevel !== 'ALL') {
    sql += ' AND b.draw_level = ?';
    params.push(filters.drawLevel);
  }
  if (filters.status && filters.status !== 'ALL') {
    sql += ' AND b.status = ?';
    params.push(filters.status);
  }
  if (filters.location && filters.location !== 'ALL') {
    sql += ' AND b.scope_name = ?';
    params.push(filters.location);
  }
  if (filters.batchId && filters.batchId.trim()) {
    sql += ' AND b.batch_id LIKE ?';
    params.push(`%${filters.batchId.trim()}%`);
  }
  if (filters.dateFrom) {
    sql += ' AND DATE(COALESCE(b.completed_at, b.created_at)) >= ?';
    params.push(filters.dateFrom);
  }
  if (filters.dateTo) {
    sql += ' AND DATE(COALESCE(b.completed_at, b.created_at)) <= ?';
    params.push(filters.dateTo);
  }
  if (filters.search && filters.search.trim()) {
    const term = `%${filters.search.trim()}%`;
    sql += ' AND (b.batch_id LIKE ? OR b.scope_name LIKE ? OR hu.name LIKE ? OR hu.full_name LIKE ?)';
    params.push(term, term, term, term);
  }

  sql += ' ORDER BY COALESCE(b.completed_at, b.created_at) DESC, b.id DESC LIMIT ?';
  params.push(Number(filters.limit || 200));

  const [rows]: any = await pool.query(sql, params);

  const enriched = (rows || []).map((r: any) => {
    const isReverted = String(r.status || '').toUpperCase() === 'REVERTED';
    let archivedList: any[] = [];
    if (r.archived_winners_json) {
      try {
        archivedList = JSON.parse(r.archived_winners_json);
      } catch {
        archivedList = [];
      }
    }

    const totalWinners = isReverted
      ? Number(r.reverted_winners_count || r.archived_winners_count || archivedList.length || r.total_winners_count || 0)
      : Number(r.live_winners_count || r.total_winners_count || 0);

    let testWinners = Number(r.test_winners_count || 0);
    let testCouponCount = Number(r.test_coupon_winners || 0);
    let testCustomerCount = Number(r.test_customer_winners || 0);
    let testRetailerCount = Number(r.test_retailer_winners || 0);

    if (isReverted && archivedList.length > 0) {
      testWinners = archivedList.filter(isArchivedWinnerTest).length;
      testCouponCount = archivedList.filter(
        (w) => String(w?.coupon_id || '').startsWith('CPN-TEST-') || String(w?.loan_number || '').startsWith('LN-TEST-')
      ).length;
      testCustomerCount = archivedList.filter((w) => String(w?.customer_name || '').startsWith('Test Customer')).length;
      testRetailerCount = archivedList.filter((w) => /test|sandbox/i.test(String(w?.shop_name || ''))).length;
    }

    const fallback = summarizePrizesFromJson(r.rule_snapshot, r.archived_winners_json);
    const prizeName = r.live_prize_summary || r.reverted_prize_summary || fallback.summary;
    const allocationsCount = isReverted
      ? Number(r.reverted_allocations_count || r.archived_allocations_count || fallback.allocationsCount || 0)
      : Number(r.live_allocations_count || fallback.allocationsCount || 0);

    const evidence = classifyBatch({
      scopeName: r.scope_name,
      totalWinners,
      testWinners,
      testCouponCount,
      testCustomerCount,
      testRetailerCount
    });

    const canRevert = !isReverted && String(r.status || '').toUpperCase() !== 'FAILED' && evidence.canIndividualRevert;

    return {
      id: r.id,
      batch_id: r.batch_id,
      campaign_zsm_id: r.zsm_id,
      campaign_name: r.campaign_name,
      draw_level: r.draw_level as DrawLevel,
      scope_id: r.scope_id,
      location_name: r.scope_name,
      prize_name: prizeName,
      total_winners_count: totalWinners,
      revealed_winners_count: Number(r.revealed_winners_count || 0),
      allocations_count: allocationsCount,
      draw_date: r.completed_at || r.created_at,
      created_at: r.created_at,
      completed_at: r.completed_at,
      status: r.status,
      reverted_at: r.reverted_at || null,
      reverted_by_admin: r.reverted_by_admin || null,
      revert_reason: r.revert_reason || null,
      test_winners_count: testWinners,
      test_classification: evidence.classification,
      test_evidence_reason: evidence.reason,
      can_revert: canRevert,
      can_bulk_reset: !isReverted && String(r.status || '').toUpperCase() !== 'FAILED' && evidence.canBulkReset
    };
  });

  // Load distinct filter options (campaigns & locations)
  const [campaigns]: any = await pool.query(
    `SELECT id AS zsm_id, CONCAT(name, IF(full_name IS NOT NULL AND full_name != '', CONCAT(' (', full_name, ')'), '')) AS campaign_name
     FROM hierarchy_users WHERE role = 'ZSM' ORDER BY id ASC`
  );
  const [locRows]: any = await pool.query(
    `SELECT DISTINCT draw_level, zsm_id, scope_id, scope_name FROM draw_batches ORDER BY draw_level ASC, scope_name ASC`
  );

  return {
    success: true,
    batches: enriched,
    campaigns: campaigns || [],
    locations: locRows || []
  };
}

/**
 * Generates an accurate dry-run preview before reverting a batch, location, or test level.
 * Strictly separates eligible verified test draws from protected production/mixed draws.
 */
export async function previewRevertOperation(
  pool: Pool,
  params: {
    mode: RevertMode;
    batchId?: string;
    zsmId?: number;
    drawLevel?: DrawLevel;
    scopeId?: number;
    scopeName?: string;
  }
) {
  await ensureDrawRevertSchema(pool);

  const queryFilters: any = {};
  if (params.mode === 'BATCH') {
    queryFilters.batchId = params.batchId;
  } else if (params.mode === 'LOCATION') {
    if (params.zsmId) queryFilters.zsmId = params.zsmId;
    if (params.drawLevel) queryFilters.drawLevel = params.drawLevel;
    if (params.scopeName) queryFilters.location = params.scopeName;
  } else if (params.mode === 'LEVEL') {
    if (params.zsmId) queryFilters.zsmId = params.zsmId;
    if (params.drawLevel) queryFilters.drawLevel = params.drawLevel;
  }

  const { batches } = await listDrawsForRevert(pool, { ...queryFilters, limit: 500 });

  let matched = batches;
  if (params.mode === 'BATCH' && params.batchId) {
    matched = batches.filter((b: any) => b.batch_id === params.batchId);
  } else if (params.mode === 'LOCATION') {
    matched = batches.filter((b: any) =>
      params.scopeId ? Number(b.scope_id) === Number(params.scopeId) : b.location_name === params.scopeName
    );
  }

  const activeCandidates = matched.filter((b: any) => b.status === 'COMPLETED' || b.status === 'IN_PROGRESS');
  const alreadyReverted = matched.filter((b: any) => b.status === 'REVERTED');

  const eligibleBatches = activeCandidates.filter((b: any) =>
    params.mode === 'BATCH' ? b.can_revert : b.can_bulk_reset
  );
  const protectedBatches = activeCandidates.filter((b: any) =>
    params.mode === 'BATCH' ? !b.can_revert : !b.can_bulk_reset
  );

  // Compute exact prize allocation restoration breakdown across eligible batches
  const batchIds = eligibleBatches.map((b: any) => b.batch_id);
  const prizeBreakdownMap = new Map<string, { prize_id: number; prize_name: string; zsm_id: number; quantity_to_restore: number }>();
  let totalAllocationsAffected = 0;

  if (batchIds.length > 0) {
    const [allocRows]: any = await pool.query(
      `SELECT w.prize_id, p.name AS prize_name, b.zsm_id, COUNT(w.id) AS qty
       FROM winners w
       JOIN prizes p ON w.prize_id = p.id
       JOIN draw_batches b ON b.batch_id = w.batch_id
       WHERE w.batch_id IN (?)
       GROUP BY w.prize_id, p.name, b.zsm_id`,
      [batchIds]
    );
    for (const row of allocRows || []) {
      const key = `${row.zsm_id}:${row.prize_id}`;
      const existing = prizeBreakdownMap.get(key) || {
        prize_id: Number(row.prize_id),
        prize_name: row.prize_name,
        zsm_id: Number(row.zsm_id),
        quantity_to_restore: 0
      };
      existing.quantity_to_restore += Number(row.qty || 0);
      prizeBreakdownMap.set(key, existing);
    }
    totalAllocationsAffected = prizeBreakdownMap.size;
  }

  const totalWinnersAffected = eligibleBatches.reduce(
    (sum: number, b: any) => sum + Number(b.total_winners_count || 0),
    0
  );

  return {
    success: true,
    mode: params.mode,
    eligibleBatches,
    protectedBatches,
    alreadyRevertedCount: alreadyReverted.length,
    totalBatchesAffected: eligibleBatches.length,
    totalWinnersAffected,
    totalAllocationsAffected,
    prizeBreakdown: Array.from(prizeBreakdownMap.values())
  };
}

/**
 * Safely executes batch, test-location, or test-level revert after server-side eligibility checks.
 */
export async function executeRevertOperation(
  pool: Pool,
  params: {
    mode: RevertMode;
    batchId?: string;
    zsmId?: number;
    drawLevel?: DrawLevel;
    scopeId?: number;
    scopeName?: string;
    adminId: number;
    adminIp: string;
    reason: string;
  }
) {
  await ensureDrawRevertSchema(pool);

  const cleanReason = String(params.reason || '').trim();
  if (cleanReason.length < 3) {
    throw new Error('A valid revert reason (minimum 3 characters) is required for audit compliance.');
  }

  // Resolve real admin identity from admins table
  const [[adminRow]]: any = await pool.query(
    `SELECT id, COALESCE(NULLIF(TRIM(name), ''), username, CONCAT('Admin #', id)) AS display_name
     FROM admins WHERE id = ?`,
    [params.adminId]
  );
  const adminName = adminRow?.display_name || `Admin #${params.adminId}`;

  const preview = await previewRevertOperation(pool, params);
  if (preview.eligibleBatches.length === 0) {
    if (preview.protectedBatches.length > 0) {
      throw new Error(preview.protectedBatches[0].test_evidence_reason || 'Target draw(s) are protected genuine draws and cannot be reverted.');
    }
    throw new Error('No eligible active/completed test draws found to revert for the selected scope.');
  }

  const revertedResults: any[] = [];
  for (const b of preview.eligibleBatches) {
    try {
      const res = await revertDrawBatch(pool, b.batch_id, params.adminId, params.adminIp, cleanReason, {
        adminName,
        revertScope: params.mode
      });
      revertedResults.push(res);
    } catch (err: any) {
      // Record failed attempt in audit log and abort cleanly
      await pool.query(
        `INSERT INTO draw_revert_audit_logs
         (batch_id, campaign_zsm_id, campaign_name, draw_level, scope_id, scope_name, revert_scope, admin_id, admin_name, ip_address, reason, revert_result, error_message)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'FAILED', ?)`,
        [
          b.batch_id,
          b.campaign_zsm_id || 0,
          b.campaign_name || '',
          b.draw_level,
          b.scope_id || 0,
          b.location_name || '',
          params.mode,
          params.adminId,
          adminName,
          params.adminIp,
          cleanReason,
          err?.message || 'Revert execution error'
        ]
      ).catch(() => {});

      const partialMsg =
        revertedResults.length > 0
          ? `Partially reverted ${revertedResults.length} batch(es) before failure on ${b.batch_id}: ${err.message}`
          : err.message;
      const wrapped: any = new Error(partialMsg);
      wrapped.revertedBatches = revertedResults;
      throw wrapped;
    }
  }

  return {
    success: true,
    mode: params.mode,
    revertedCount: revertedResults.length,
    totalWinnersReverted: revertedResults.reduce((s, r) => s + Number(r.reverted_winners_count || 0), 0),
    revertedBatches: revertedResults,
    protectedSkippedCount: preview.protectedBatches.length,
    message: `Successfully reverted ${revertedResults.length} test draw batch(es). Original history preserved in audit logs.`
  };
}

/**
 * Returns immutable draw revert audit log history.
 */
export async function listRevertAuditLogs(
  pool: Pool,
  filters: { zsmId?: number | null; drawLevel?: string; limit?: number } = {}
) {
  await ensureDrawRevertSchema(pool);

  let sql = `
    SELECT
      l.id,
      l.batch_id,
      l.campaign_zsm_id,
      l.campaign_name,
      l.draw_level,
      l.scope_id,
      l.scope_name,
      l.revert_scope,
      l.admin_id,
      l.admin_name,
      l.ip_address,
      l.reason,
      l.revert_result,
      l.affected_winners_count,
      l.affected_allocations_count,
      l.affected_winner_ids_json,
      l.affected_allocation_ids_json,
      l.error_message,
      l.created_at
    FROM draw_revert_audit_logs l
    WHERE 1=1
  `;
  const params: any[] = [];
  if (filters.zsmId) {
    sql += ' AND l.campaign_zsm_id = ?';
    params.push(Number(filters.zsmId));
  }
  if (filters.drawLevel && filters.drawLevel !== 'ALL') {
    sql += ' AND l.draw_level = ?';
    params.push(filters.drawLevel);
  }
  sql += ' ORDER BY l.created_at DESC, l.id DESC LIMIT ?';
  params.push(Number(filters.limit || 100));

  const [logs]: any = await pool.query(sql, params);

  const parseArr = (v: any) => {
    if (Array.isArray(v)) return v;
    if (!v) return [];
    try { return JSON.parse(v); } catch { return []; }
  };

  return (logs || []).map((row: any) => ({
    ...row,
    affected_winner_ids: parseArr(row.affected_winner_ids_json),
    affected_allocation_ids: parseArr(row.affected_allocation_ids_json)
  }));
}
