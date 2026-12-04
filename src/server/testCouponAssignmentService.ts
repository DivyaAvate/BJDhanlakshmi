import { Pool, PoolConnection } from 'mysql2/promise';
import { verifyTestEnvironmentSafety } from './environmentConfig';
import {
  DrawLevel,
  getActiveZsms,
  getDrawScopes,
  getZsmDrawRules,
  validateScopeBelongsToZsm
} from './luckyDrawService';
import { resolveHierarchyLineage } from './hierarchy/hierarchyService';
import { levelLabel } from '../utils/levelLabels';

const CHUNK_SIZE = 500;

export interface TestStockSummary {
  global_total: number;
  global_available: number;
  global_assigned: number;
  global_used: number;
  scope_total: number;
  scope_available: number;
  scope_assigned: number;
  scope_used: number;
}

export interface TestAssignmentRow {
  coupon_id: string;
  customer_id: number | null;
  customer_name: string | null;
  customer_mobile: string | null;
  loan_number: string | null;
  location_id: number | null;
  location_name: string | null;
  bsm_id: number | null;
  bsm_name: string | null;
  zsm_id: number | null;
  retailer_name: string | null;
  status: 'AVAILABLE' | 'ASSIGNED' | 'USED';
  batch_id: string | null;
  prize_name: string | null;
  assigned_at: string | null;
  created_at: string;
}

async function resolveSandboxLineageAndRetailer(
  connection: PoolConnection | Pool,
  params: { drawLevel: DrawLevel; zsmId: number; scopeId: number; scopeName: string }
): Promise<{
  retailerId: number;
  shopName: string;
  locationId: number;
  bsmId: number | null;
  asmId: number | null;
  rsmId: number | null;
  zsmId: number;
}> {
  const { drawLevel, zsmId, scopeId, scopeName } = params;

  let targetLocationId: number | null = drawLevel === 'BSM' ? scopeId : null;
  let targetBsmId: number | null = null;

  if (drawLevel === 'BSM') {
    // Prefer BSM explicitly mapped via bsm_locations for this location
    const [[bl]]: any = await connection.query(
      `SELECT bl.bsm_id
       FROM bsm_locations bl
       JOIN hierarchy_users u ON u.id = bl.bsm_id
       WHERE bl.location_id = ? AND u.role = 'BSM'
       ORDER BY u.status = 'Active' DESC, bl.id ASC
       LIMIT 1`,
      [scopeId]
    );
    if (bl?.bsm_id) {
      targetBsmId = Number(bl.bsm_id);
    } else {
      // Fallback: find any BSM under this ZSM's path
      const [[bsmFallback]]: any = await connection.query(
        `SELECT bsm.id
         FROM hierarchy_users zsm
         JOIN hierarchy_users bsm ON bsm.path LIKE CONCAT(zsm.path, '%') AND bsm.role = 'BSM'
         WHERE zsm.id = ?
         ORDER BY bsm.status = 'Active' DESC, bsm.id ASC
         LIMIT 1`,
        [zsmId]
      );
      targetBsmId = bsmFallback?.id ? Number(bsmFallback.id) : null;
    }
  } else {
    // ASM / RSM / ZSM: pick an active BSM under that scope's subtree and its mapped location
    const [[bsmUnderScope]]: any = await connection.query(
      `SELECT bsm.id
       FROM hierarchy_users parent
       JOIN hierarchy_users bsm ON bsm.path LIKE CONCAT(parent.path, '%') AND bsm.role = 'BSM'
       WHERE parent.id = ?
       ORDER BY bsm.status = 'Active' DESC, bsm.id ASC
       LIMIT 1`,
      [scopeId]
    );
    if (bsmUnderScope?.id) {
      targetBsmId = Number(bsmUnderScope.id);
      const [[mappedLoc]]: any = await connection.query(
        `SELECT bl.location_id
         FROM bsm_locations bl
         JOIN locations l ON l.id = bl.location_id
         WHERE bl.bsm_id = ? AND l.zsm_id = ?
         ORDER BY bl.id ASC LIMIT 1`,
        [targetBsmId, zsmId]
      );
      if (mappedLoc?.location_id) {
        targetLocationId = Number(mappedLoc.location_id);
      }
    }
    if (!targetLocationId) {
      const [[zsmLoc]]: any = await connection.query(
        `SELECT id FROM locations WHERE zsm_id = ? ORDER BY display_order ASC, id ASC LIMIT 1`,
        [zsmId]
      );
      if (!zsmLoc?.id) {
        throw new Error(`No locations exist under ${levelLabel('ZSM')} #${zsmId} to host sandbox test coupons.`);
      }
      targetLocationId = Number(zsmLoc.id);
    }
  }

  // Resolve full ASM -> RSM -> ZSM lineage for the BSM
  let asmId: number | null = drawLevel === 'ASM' ? scopeId : null;
  let rsmId: number | null = drawLevel === 'RSM' ? scopeId : null;
  if (targetBsmId) {
    try {
      const lineage = await resolveHierarchyLineage(connection as any, targetBsmId);
      asmId = lineage.asm_id ?? asmId;
      rsmId = lineage.rsm_id ?? rsmId;
    } catch {
      // Non-fatal; fallback below
    }
  }

  // Look for an existing dedicated Sandbox Test Retailer in this exact location & bsm
  const [[existingSandbox]]: any = await connection.query(
    `SELECT id, shop_name, location_id, bsm_id
     FROM retailers
     WHERE location_id = ?
       AND role = 'Retailer'
       AND payment_status = 'Paid'
       AND is_disqualified = FALSE
       AND (owner_name = 'Sandbox Test Retailer' OR shop_name LIKE 'Test Shop (%')
     ORDER BY (bsm_id = ?) DESC, id ASC
     LIMIT 1`,
    [targetLocationId, targetBsmId || 0]
  );

  if (existingSandbox) {
    if (targetBsmId && !existingSandbox.bsm_id) {
      await connection.query(`UPDATE retailers SET bsm_id = ? WHERE id = ?`, [targetBsmId, existingSandbox.id]);
    }
    return {
      retailerId: Number(existingSandbox.id),
      shopName: existingSandbox.shop_name,
      locationId: targetLocationId!,
      bsmId: targetBsmId ?? (existingSandbox.bsm_id ? Number(existingSandbox.bsm_id) : null),
      asmId,
      rsmId,
      zsmId
    };
  }

  // Create a brand new isolated Sandbox Test Retailer (never mutating genuine retailers)
  const uniqueSuffix = `${Date.now().toString().slice(-6)}${Math.floor(10 + Math.random() * 89)}`;
  const testShopName = `Test Shop (${scopeName})`.slice(0, 240);
  const [ins]: any = await connection.query(
    `INSERT INTO retailers (owner_name, contact_no, shop_name, location_id, bsm_id, role, payment_status, is_disqualified)
     VALUES (?, ?, ?, ?, ?, 'Retailer', 'Paid', FALSE)`,
    ['Sandbox Test Retailer', `96${uniqueSuffix}`, testShopName, targetLocationId, targetBsmId]
  );

  return {
    retailerId: Number(ins.insertId),
    shopName: testShopName,
    locationId: targetLocationId!,
    bsmId: targetBsmId,
    asmId,
    rsmId,
    zsmId
  };
}

export async function getTestStockSummary(
  pool: Pool,
  zsmId?: number | null,
  drawLevel?: DrawLevel,
  scopeId?: number | null
): Promise<TestStockSummary> {
  const [[globalRow]]: any = await pool.query(`
    SELECT
      COUNT(DISTINCT c.id) AS total,
      COUNT(DISTINCT CASE WHEN cc.coupon_id IS NULL AND w.coupon_id IS NULL THEN c.id END) AS available,
      COUNT(DISTINCT CASE WHEN cc.coupon_id IS NOT NULL AND w.coupon_id IS NULL THEN c.id END) AS assigned,
      COUNT(DISTINCT CASE WHEN w.coupon_id IS NOT NULL THEN c.id END) AS used
    FROM coupons c
    LEFT JOIN customer_coupons cc ON cc.coupon_id = c.id
    LEFT JOIN winners w ON w.coupon_id = c.id
    WHERE c.id LIKE 'CPN-TEST-%'
  `);

  let scopeWhere = "c.id LIKE 'CPN-TEST-%'";
  let scopeJoin = '';
  const scopeParams: any[] = [];

  if (scopeId && drawLevel === 'BSM') {
    scopeWhere += ' AND c.location_id = ?';
    scopeParams.push(scopeId);
  } else if (scopeId && (drawLevel === 'ASM' || drawLevel === 'RSM' || drawLevel === 'ZSM')) {
    scopeJoin = 'JOIN hierarchy_users parent ON parent.id = ? JOIN hierarchy_users bsm ON COALESCE(c.bsm_id, r.bsm_id) = bsm.id';
    scopeWhere += " AND bsm.path LIKE CONCAT(parent.path, '%')";
    scopeParams.push(scopeId);
  } else if (zsmId) {
    scopeWhere += ' AND c.zsm_id = ?';
    scopeParams.push(zsmId);
  }

  const [[scopeRow]]: any = await pool.query(
    `
    SELECT
      COUNT(DISTINCT c.id) AS total,
      COUNT(DISTINCT CASE WHEN cc.coupon_id IS NULL AND w.coupon_id IS NULL THEN c.id END) AS available,
      COUNT(DISTINCT CASE WHEN cc.coupon_id IS NOT NULL AND w.coupon_id IS NULL THEN c.id END) AS assigned,
      COUNT(DISTINCT CASE WHEN w.coupon_id IS NOT NULL THEN c.id END) AS used
    FROM coupons c
    LEFT JOIN retailers r ON r.id = c.retailer_id
    ${scopeJoin}
    LEFT JOIN customer_coupons cc ON cc.coupon_id = c.id
    LEFT JOIN winners w ON w.coupon_id = c.id
    WHERE ${scopeWhere}
  `,
    scopeParams
  );

  return {
    global_total: Number(globalRow?.total || 0),
    global_available: Number(globalRow?.available || 0),
    global_assigned: Number(globalRow?.assigned || 0),
    global_used: Number(globalRow?.used || 0),
    scope_total: Number(scopeRow?.total || 0),
    scope_available: Number(scopeRow?.available || 0),
    scope_assigned: Number(scopeRow?.assigned || 0),
    scope_used: Number(scopeRow?.used || 0)
  };
}

export async function getTestCouponAssignmentOverview(
  pool: Pool,
  params: {
    zsmId?: number | null;
    drawLevel?: DrawLevel;
    scopeId?: number | null;
    statusFilter?: 'ALL' | 'AVAILABLE' | 'ASSIGNED' | 'USED';
    search?: string;
    limit?: number;
  }
) {
  const isolation = await verifyTestEnvironmentSafety(pool);
  const zsms = await getActiveZsms(pool);
  const activeZsmId = Number(params.zsmId || zsms[0]?.id || 472);
  const drawLevel: DrawLevel = (['BSM', 'ASM', 'RSM', 'ZSM'].includes(String(params.drawLevel || 'BSM'))
    ? params.drawLevel
    : 'BSM') as DrawLevel;

  const scopes = await getDrawScopes(pool, drawLevel, activeZsmId);
  const rules = await getZsmDrawRules(pool, activeZsmId, drawLevel);
  const defaultMinCoupons = drawLevel === 'BSM' ? (rules[0]?.min_coupons || 250) : 1;

  // Enrich BSM location scopes with mapped BSM name and genuine (non-test) coupon count
  let bsmNameMap = new Map<number, string>();
  let genuineCountMap = new Map<number, number>();
  if (drawLevel === 'BSM') {
    const [blRows]: any = await pool.query(
      `SELECT bl.location_id, GROUP_CONCAT(DISTINCT COALESCE(u.full_name, u.name) SEPARATOR ', ') AS bsm_names
       FROM bsm_locations bl
       JOIN hierarchy_users u ON u.id = bl.bsm_id
       GROUP BY bl.location_id`
    );
    for (const r of blRows || []) {
      bsmNameMap.set(Number(r.location_id), r.bsm_names);
    }
    const [genRows]: any = await pool.query(
      `SELECT COALESCE(cou.location_id, r.location_id) AS loc_id, COUNT(DISTINCT cc.coupon_id) AS cnt
       FROM customer_coupons cc
       JOIN coupons cou ON cou.id = cc.coupon_id
       JOIN retailers r ON r.id = cou.retailer_id
       JOIN customers c ON c.id = cc.customer_id
       WHERE cou.id NOT LIKE 'CPN-TEST-%'
         AND COALESCE(c.loan_number, cc.loan_number, '') NOT LIKE 'LN-TEST-%'
         AND c.name NOT LIKE 'Test Customer%'
       GROUP BY COALESCE(cou.location_id, r.location_id)`
    );
    for (const r of genRows || []) {
      if (r.loc_id) genuineCountMap.set(Number(r.loc_id), Number(r.cnt || 0));
    }
  }

  const enrichedScopes = scopes.map((s: any) => ({
    ...s,
    bsm_name: drawLevel === 'BSM' ? bsmNameMap.get(Number(s.scope_id)) || null : null,
    genuine_assigned_coupons: drawLevel === 'BSM' ? genuineCountMap.get(Number(s.scope_id)) || 0 : 0,
    min_coupons_required: s.min_coupons_required || defaultMinCoupons
  }));

  const stockSummary = await getTestStockSummary(pool, activeZsmId, drawLevel, params.scopeId || null);

  // List test coupons (CPN-TEST-*) with assigned test customers, location & usage status
  const limit = Math.min(300, Math.max(20, Number(params.limit || 150)));
  const whereClauses: string[] = ["c.id LIKE 'CPN-TEST-%'"];
  const queryParams: any[] = [];
  let joinFilterSql = '';

  if (params.scopeId) {
    if (drawLevel === 'BSM') {
      whereClauses.push('c.location_id = ?');
      queryParams.push(Number(params.scopeId));
    } else {
      joinFilterSql = 'JOIN hierarchy_users f_parent ON f_parent.id = ? JOIN hierarchy_users f_bsm ON COALESCE(c.bsm_id, r.bsm_id) = f_bsm.id';
      whereClauses.push("f_bsm.path LIKE CONCAT(f_parent.path, '%')");
      queryParams.push(Number(params.scopeId));
    }
  } else if (activeZsmId) {
    whereClauses.push('(c.zsm_id = ? OR c.zsm_id IS NULL)');
    queryParams.push(activeZsmId);
  }

  if (params.statusFilter === 'AVAILABLE') {
    whereClauses.push('cc.coupon_id IS NULL AND w.coupon_id IS NULL');
  } else if (params.statusFilter === 'ASSIGNED') {
    whereClauses.push('cc.coupon_id IS NOT NULL AND w.coupon_id IS NULL');
  } else if (params.statusFilter === 'USED') {
    whereClauses.push('w.coupon_id IS NOT NULL');
  }

  if (params.search && params.search.trim()) {
    const q = `%${params.search.trim()}%`;
    whereClauses.push(
      '(c.id LIKE ? OR COALESCE(cu.name, \'\') LIKE ? OR COALESCE(cu.loan_number, cc.loan_number, \'\') LIKE ? OR COALESCE(l.location_name, \'\') LIKE ?)'
    );
    queryParams.push(q, q, q, q);
  }

  const [rows]: any = await pool.query(
    `SELECT
       c.id AS coupon_id,
       cu.id AS customer_id,
       cu.name AS customer_name,
       cu.mobile AS customer_mobile,
       COALESCE(cu.loan_number, cc.loan_number) AS loan_number,
       c.location_id,
       l.location_name,
       c.bsm_id,
       COALESCE(bsm.full_name, bsm.name) AS bsm_name,
       c.zsm_id,
       r.shop_name AS retailer_name,
       CASE
         WHEN w.coupon_id IS NOT NULL THEN 'USED'
         WHEN cc.coupon_id IS NOT NULL THEN 'ASSIGNED'
         ELSE 'AVAILABLE'
       END AS status,
       w.batch_id,
       p.name AS prize_name,
       cc.assigned_at,
       c.created_at
     FROM coupons c
     LEFT JOIN retailers r ON r.id = c.retailer_id
     ${joinFilterSql}
     LEFT JOIN customer_coupons cc ON cc.coupon_id = c.id
     LEFT JOIN customers cu ON cu.id = cc.customer_id
     LEFT JOIN winners w ON w.coupon_id = c.id
     LEFT JOIN prizes p ON p.id = w.prize_id
     LEFT JOIN locations l ON l.id = COALESCE(c.location_id, r.location_id)
     LEFT JOIN hierarchy_users bsm ON bsm.id = COALESCE(c.bsm_id, r.bsm_id)
     WHERE ${whereClauses.join(' AND ')}
     ORDER BY
       CASE WHEN w.coupon_id IS NOT NULL THEN 1 WHEN cc.coupon_id IS NOT NULL THEN 2 ELSE 3 END ASC,
       COALESCE(cc.assigned_at, c.created_at) DESC,
       c.id DESC
     LIMIT ?`,
    [...queryParams, limit]
  );

  return {
    success: true,
    environment: {
      canIssueTestCoupons: isolation.allowed,
      dbName: isolation.dbName,
      appEnv: isolation.appEnv,
      rejectionReason: isolation.rejectionReason || null
    },
    zsms: zsms.map((z: any) => ({
      id: Number(z.id),
      name: z.name,
      full_name: z.full_name,
      label: z.full_name ? `${z.name} (${z.full_name})` : z.name
    })),
    activeZsmId,
    drawLevel,
    scopes: enrichedScopes,
    rules,
    stockSummary,
    assignments: rows || []
  };
}

export async function prepareTestCouponStock(
  pool: Pool,
  params: {
    zsmId: number;
    drawLevel: DrawLevel;
    scopeId: number;
    count: number;
  }
) {
  const isolation = await verifyTestEnvironmentSafety(pool);
  if (!isolation.allowed) {
    throw new Error(isolation.rejectionReason || 'Test coupon operations are blocked in production.');
  }

  const count = Math.floor(Number(params.count || 0));
  if (!Number.isFinite(count) || count < 1 || count > 5000) {
    throw new Error('Stock preparation quantity must be between 1 and 5,000.');
  }

  const validation = await validateScopeBelongsToZsm(pool, params.drawLevel, params.zsmId, params.scopeId);
  if (!validation.valid) {
    throw new Error(validation.error || 'Selected scope does not belong to the chosen campaign.');
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const target = await resolveSandboxLineageAndRetailer(connection, {
      drawLevel: params.drawLevel,
      zsmId: params.zsmId,
      scopeId: params.scopeId,
      scopeName: validation.scopeName
    });

    const ts = Date.now();
    const couponIds: string[] = [];
    const rowsToInsert: any[][] = [];
    for (let i = 1; i <= count; i++) {
      const cpnId = `CPN-TEST-${target.locationId}-${ts}-${String(i).padStart(4, '0')}`;
      couponIds.push(cpnId);
      rowsToInsert.push([
        cpnId,
        target.retailerId,
        target.locationId,
        target.bsmId,
        target.asmId,
        target.rsmId,
        target.zsmId,
        'Generated'
      ]);
    }

    for (let i = 0; i < rowsToInsert.length; i += CHUNK_SIZE) {
      await connection.query(
        `INSERT INTO coupons (id, retailer_id, location_id, bsm_id, asm_id, rsm_id, zsm_id, status) VALUES ?`,
        [rowsToInsert.slice(i, i + CHUNK_SIZE)]
      );
    }

    await connection.commit();

    const stockSummary = await getTestStockSummary(pool, params.zsmId, params.drawLevel, params.scopeId);
    return {
      success: true,
      created_count: count,
      scope_id: params.scopeId,
      scope_name: validation.scopeName,
      location_id: target.locationId,
      bsm_id: target.bsmId,
      retailer_id: target.retailerId,
      retailer_name: target.shopName,
      sample_coupon_ids: couponIds.slice(0, 5),
      stockSummary,
      message: `Prepared ${count} unassigned CPN-TEST-* coupons in test stock for ${validation.scopeName}.`
    };
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}

export async function assignTestCouponsToCustomers(
  pool: Pool,
  params: {
    zsmId: number;
    drawLevel: DrawLevel;
    scopeId: number;
    count: number;
    couponsPerCustomer?: number;
  }
) {
  const isolation = await verifyTestEnvironmentSafety(pool);
  if (!isolation.allowed) {
    throw new Error(isolation.rejectionReason || 'Test coupon assignment is blocked in production.');
  }

  const count = Math.floor(Number(params.count || 0));
  const couponsPerCustomer = Math.max(1, Math.min(20, Math.floor(Number(params.couponsPerCustomer || 1))));
  if (!Number.isFinite(count) || count < 1 || count > 5000) {
    throw new Error('Assignment count must be between 1 and 5,000.');
  }

  const validation = await validateScopeBelongsToZsm(pool, params.drawLevel, params.zsmId, params.scopeId);
  if (!validation.valid) {
    throw new Error(validation.error || 'Selected scope does not belong to the chosen campaign.');
  }

  const lockKey = 'dhanlakshmi_test_coupon_assign';
  const lockConn = await pool.getConnection();
  let lockAcquired = false;

  try {
    const [[lockRes]]: any = await lockConn.query('SELECT GET_LOCK(?, 15) AS locked', [lockKey]);
    lockAcquired = Boolean(lockRes?.locked);
    if (!lockAcquired) {
      throw new Error('Another test coupon assignment operation is in progress. Please retry.');
    }

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      const target = await resolveSandboxLineageAndRetailer(connection, {
        drawLevel: params.drawLevel,
        zsmId: params.zsmId,
        scopeId: params.scopeId,
        scopeName: validation.scopeName
      });

      // Strictly lock ONLY unassigned CPN-TEST-* stock (NEVER genuine DM* coupons!)
      const [availableRows]: any = await connection.query(
        `SELECT c.id
         FROM coupons c
         LEFT JOIN customer_coupons cc ON cc.coupon_id = c.id
         LEFT JOIN winners w ON w.coupon_id = c.id
         WHERE c.id LIKE 'CPN-TEST-%'
           AND cc.coupon_id IS NULL
           AND w.coupon_id IS NULL
         ORDER BY (c.location_id = ?) DESC, (c.zsm_id = ?) DESC, c.created_at ASC, c.id ASC
         LIMIT ?
         FOR UPDATE`,
        [target.locationId, params.zsmId, count]
      );

      const availableIds: string[] = (availableRows || []).map((r: any) => String(r.id));
      if (availableIds.length < count) {
        throw new Error(
          `Insufficient available CPN-TEST-* test coupon stock: requested ${count}, available ${availableIds.length}. Prepare additional test stock first.`
        );
      }

      // Defensive duplicate protection check
      const [[dupCheck]]: any = await connection.query(
        `SELECT COUNT(*) AS cnt FROM customer_coupons WHERE coupon_id IN (?)`,
        [availableIds]
      );
      if (Number(dupCheck?.cnt || 0) > 0) {
        throw new Error('Duplicate coupon assignment blocked: one or more selected test coupons are already assigned.');
      }

      // Create clearly identified Test Customers
      const customerCount = Math.ceil(count / couponsPerCustomer);
      const ts = Date.now();
      const mobileBase = Math.floor(ts / 10) % 100000;
      const customerRowsToInsert: any[][] = [];

      for (let i = 1; i <= customerCount; i++) {
        // Guaranteed unique 10-digit sandbox mobile starting with 9
        const mobile = `9${String(mobileBase * 10000 + i).padStart(9, '0')}`;
        const loanNo = `LN-TEST-${target.locationId}-${ts}-${String(i).padStart(4, '0')}`;
        const custName = `Test Customer ${i} (${validation.scopeName})`.slice(0, 240);
        customerRowsToInsert.push([custName, mobile, false, loanNo]);
      }

      for (let i = 0; i < customerRowsToInsert.length; i += CHUNK_SIZE) {
        await connection.query(
          `INSERT INTO customers (name, mobile, is_disqualified, loan_number) VALUES ?`,
          [customerRowsToInsert.slice(i, i + CHUNK_SIZE)]
        );
      }

      const [insertedCusts]: any = await connection.query(
        `SELECT id, name, mobile, loan_number
         FROM customers
         WHERE loan_number LIKE ?
         ORDER BY id ASC`,
        [`LN-TEST-${target.locationId}-${ts}-%`]
      );

      if (!insertedCusts || insertedCusts.length !== customerCount) {
        throw new Error(`Expected ${customerCount} test customer rows, retrieved ${insertedCusts?.length || 0}.`);
      }

      // Assign test coupons cleanly without overwriting genuine allocations
      const ccRowsToInsert: any[][] = [];
      for (let i = 0; i < availableIds.length; i++) {
        const custIdx = Math.min(customerCount - 1, Math.floor(i / couponsPerCustomer));
        const cust = insertedCusts[custIdx];
        ccRowsToInsert.push([
          cust.id,
          availableIds[i],
          target.retailerId,
          target.locationId,
          params.zsmId,
          target.rsmId,
          target.asmId,
          target.bsmId,
          500.0,
          cust.loan_number
        ]);
      }

      for (let i = 0; i < ccRowsToInsert.length; i += CHUNK_SIZE) {
        await connection.query(
          `INSERT INTO customer_coupons
           (customer_id, coupon_id, retailer_id, location_id, zsm_id, rsm_id, asm_id, bsm_id, amount, loan_number)
           VALUES ?`,
          [ccRowsToInsert.slice(i, i + CHUNK_SIZE)]
        );
      }

      // Bind CPN-TEST-* coupons cleanly to the target location + hierarchy lineage
      for (let i = 0; i < availableIds.length; i += CHUNK_SIZE) {
        await connection.query(
          `UPDATE coupons
           SET status = 'Assigned',
               is_winner = 0,
               retailer_id = ?,
               location_id = ?,
               bsm_id = ?,
               asm_id = ?,
               rsm_id = ?,
               zsm_id = ?
           WHERE id IN (?) AND id LIKE 'CPN-TEST-%'`,
          [
            target.retailerId,
            target.locationId,
            target.bsmId,
            target.asmId,
            target.rsmId,
            params.zsmId,
            availableIds.slice(i, i + CHUNK_SIZE)
          ]
        );
      }

      await connection.commit();

      const [scopesAfter, stockSummary] = await Promise.all([
        getDrawScopes(pool, params.drawLevel, params.zsmId),
        getTestStockSummary(pool, params.zsmId, params.drawLevel, params.scopeId)
      ]);
      const updatedScope = scopesAfter.find((s: any) => Number(s.scope_id) === Number(params.scopeId));

      return {
        success: true,
        assigned_count: availableIds.length,
        customers_created: customerCount,
        scope_id: params.scopeId,
        scope_name: validation.scopeName,
        location_id: target.locationId,
        bsm_id: target.bsmId,
        retailer_id: target.retailerId,
        retailer_name: target.shopName,
        sample_coupon_ids: availableIds.slice(0, 5),
        updated_scope: updatedScope || null,
        stockSummary,
        message: `Assigned ${availableIds.length} CPN-TEST-* coupon(s) across ${customerCount} test customer(s) for ${validation.scopeName}.`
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

export async function cleanupTestCouponAllocations(
  pool: Pool,
  params: {
    zsmId?: number | null;
    drawLevel?: DrawLevel;
    scopeId?: number | null;
    mode: 'RELEASE_TO_STOCK' | 'PURGE_UNASSIGNED';
  }
) {
  const isolation = await verifyTestEnvironmentSafety(pool);
  if (!isolation.allowed) {
    throw new Error(isolation.rejectionReason || 'Test coupon cleanup is blocked in production.');
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // Filter matching CPN-TEST-* coupons that are NOT active winners
    const filterClauses: string[] = [
      "c.id LIKE 'CPN-TEST-%'",
      'w.coupon_id IS NULL'
    ];
    const filterParams: any[] = [];
    let filterJoin = '';

    if (params.scopeId) {
      if (params.drawLevel === 'BSM') {
        filterClauses.push('c.location_id = ?');
        filterParams.push(Number(params.scopeId));
      } else {
        filterJoin = 'LEFT JOIN retailers r ON r.id = c.retailer_id JOIN hierarchy_users p_u ON p_u.id = ? JOIN hierarchy_users b_u ON COALESCE(c.bsm_id, r.bsm_id) = b_u.id';
        filterClauses.push("b_u.path LIKE CONCAT(p_u.path, '%')");
        filterParams.push(Number(params.scopeId));
      }
    } else if (params.zsmId) {
      filterClauses.push('(c.zsm_id = ? OR c.zsm_id IS NULL)');
      filterParams.push(Number(params.zsmId));
    }

    const [targetCoupons]: any = await connection.query(
      `SELECT DISTINCT c.id AS coupon_id, cc.customer_id
       FROM coupons c
       ${filterJoin}
       LEFT JOIN customer_coupons cc ON cc.coupon_id = c.id
       LEFT JOIN winners w ON w.coupon_id = c.id
       WHERE ${filterClauses.join(' AND ')}`,
      filterParams
    );

    const safeCouponIds: string[] = (targetCoupons || []).map((r: any) => String(r.coupon_id));
    const candidateCustIds: number[] = Array.from(
      new Set(
        (targetCoupons || [])
          .map((r: any) => Number(r.customer_id || 0))
          .filter((id: number) => id > 0)
      )
    );

    let releasedAssignments = 0;
    let deletedCoupons = 0;
    let deletedCustomers = 0;

    if (safeCouponIds.length > 0) {
      for (let i = 0; i < safeCouponIds.length; i += CHUNK_SIZE) {
        const chunk = safeCouponIds.slice(i, i + CHUNK_SIZE);
        // Unlink non-winner customer_coupons strictly matching CPN-TEST-%
        const [delCc]: any = await connection.query(
          `DELETE FROM customer_coupons
           WHERE coupon_id IN (?)
             AND coupon_id LIKE 'CPN-TEST-%'
             AND coupon_id NOT IN (SELECT coupon_id FROM winners WHERE coupon_id IS NOT NULL)`,
          [chunk]
        );
        releasedAssignments += Number(delCc?.affectedRows || 0);

        if (params.mode === 'PURGE_UNASSIGNED') {
          const [delCpn]: any = await connection.query(
            `DELETE FROM coupons
             WHERE id IN (?)
               AND id LIKE 'CPN-TEST-%'
               AND id NOT IN (SELECT coupon_id FROM customer_coupons)
               AND id NOT IN (SELECT coupon_id FROM winners WHERE coupon_id IS NOT NULL)`,
            [chunk]
          );
          deletedCoupons += Number(delCpn?.affectedRows || 0);
        } else {
          await connection.query(
            `UPDATE coupons
             SET status = 'Generated', is_winner = 0
             WHERE id IN (?)
               AND id LIKE 'CPN-TEST-%'
               AND id NOT IN (SELECT coupon_id FROM customer_coupons)
               AND id NOT IN (SELECT coupon_id FROM winners WHERE coupon_id IS NOT NULL)`,
            [chunk]
          );
        }
      }
    }

    if (candidateCustIds.length > 0) {
      for (let i = 0; i < candidateCustIds.length; i += CHUNK_SIZE) {
        const custChunk = candidateCustIds.slice(i, i + CHUNK_SIZE);
        const [delCust]: any = await connection.query(
          `DELETE FROM customers
           WHERE id IN (?)
             AND loan_number LIKE 'LN-TEST-%'
             AND name LIKE 'Test Customer%'
             AND id NOT IN (SELECT customer_id FROM customer_coupons)
             AND id NOT IN (SELECT customer_id FROM winners WHERE customer_id IS NOT NULL)`,
          [custChunk]
        );
        deletedCustomers += Number(delCust?.affectedRows || 0);
      }
    }

    await connection.commit();

    const stockSummary = await getTestStockSummary(pool, params.zsmId || null, params.drawLevel, params.scopeId || null);
    return {
      success: true,
      mode: params.mode,
      released_assignments: releasedAssignments,
      deleted_coupons: deletedCoupons,
      deleted_customers: deletedCustomers,
      stockSummary,
      message:
        params.mode === 'PURGE_UNASSIGNED'
          ? `Purged ${releasedAssignments} assignment(s), ${deletedCoupons} unassigned CPN-TEST-* coupon(s), and ${deletedCustomers} test customer(s). Winners and genuine DM* coupons remained untouched.`
          : `Released ${releasedAssignments} CPN-TEST-* assignment(s) back to Available Test Stock and removed ${deletedCustomers} test customer(s). Active winners and genuine DM* coupons remained untouched.`
    };
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}
