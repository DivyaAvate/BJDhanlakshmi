import 'dotenv/config';
import mysql from 'mysql2/promise';

/**
 * Read-only scope diagnostic script (safe to run against production).
 * Reports:
 *  1. Section E queries (unmapped retailers, coupon/retailer location drift, multi-BSM locations).
 *  2. BSM location comparison: old scoping rule vs. unified scoping rule (coupon totals & matched tier).
 */

function getPool() {
  const dbHost = (process.env.DB_HOST || '127.0.0.1').replace('localhost', '127.0.0.1');
  const dbPort = process.env.DB_PORT || '3306';
  const dbUser = process.env.DB_USER || 'root';
  const dbPassword = process.env.DB_PASSWORD || '';
  const dbName = process.env.DB_NAME || 'latest_dhanalkshmi_db';
  const fallbackDbUrl = `mysql://${encodeURIComponent(dbUser)}:${encodeURIComponent(dbPassword)}@${dbHost}:${dbPort}/${dbName}`;
  const dbUrl = (process.env.DATABASE_URL || fallbackDbUrl).replace('@localhost:', '@127.0.0.1:');
  return mysql.createPool(dbUrl);
}

interface RuleRow {
  zsm_id: number;
  min_coupons: number;
  max_coupons: number | null;
  condition_name: string;
  total_gifts: number;
}

function matchTier(rules: RuleRow[], issuedCoupons: number): string {
  if (!rules.length) return 'No rules';
  const minReq = Number(rules[0].min_coupons || 250);
  if (issuedCoupons < minReq) return `Locked (<${minReq})`;
  let matched: RuleRow | null = null;
  for (const r of rules) {
    if (issuedCoupons >= r.min_coupons) {
      if (r.max_coupons === null || issuedCoupons <= r.max_coupons) {
        matched = r;
        break;
      }
      matched = r;
    }
  }
  return matched ? `${matched.condition_name} (${matched.total_gifts} gifts)` : `Locked (<${minReq})`;
}

async function main() {
  const pool = getPool();
  try {
    const [[dbMeta]]: any = await pool.query('SELECT DATABASE() AS db_name');
    console.log(`\n=== LUCKY DRAW SCOPE DIAGNOSIS (READ-ONLY) | DB=${dbMeta?.db_name} ===\n`);

    // 1. Paid, non-disqualified retailers with bsm_id NULL or (bsm_id, location_id) not in bsm_locations
    const [q1Totals]: any = await pool.query(`
      SELECT
        COUNT(*) AS total_matching,
        SUM(CASE WHEN r.bsm_id IS NULL THEN 1 ELSE 0 END) AS null_bsm_id_count,
        SUM(CASE WHEN r.bsm_id IS NOT NULL AND NOT EXISTS (
          SELECT 1 FROM bsm_locations bl WHERE bl.bsm_id = r.bsm_id AND bl.location_id = r.location_id
        ) THEN 1 ELSE 0 END) AS pair_missing_count
      FROM retailers r
      WHERE r.role = 'Retailer'
        AND r.payment_status = 'Paid'
        AND r.is_disqualified = FALSE
        AND (
          r.bsm_id IS NULL
          OR NOT EXISTS (
            SELECT 1 FROM bsm_locations bl WHERE bl.bsm_id = r.bsm_id AND bl.location_id = r.location_id
          )
        )
    `);
    const [q1Samples]: any = await pool.query(`
      SELECT
        r.id,
        r.shop_name,
        r.owner_name,
        r.bsm_id,
        bsm.name AS bsm_name,
        bsm.status AS bsm_status,
        r.location_id,
        l.location_name,
        l.zsm_id,
        COUNT(DISTINCT CASE WHEN c.id IS NOT NULL THEN cc.coupon_id ELSE NULL END) AS assigned_coupons,
        CASE
          WHEN r.bsm_id IS NULL THEN 'bsm_id IS NULL'
          ELSE '(bsm_id, location_id) NOT IN bsm_locations'
        END AS issue
      FROM retailers r
      LEFT JOIN locations l ON l.id = r.location_id
      LEFT JOIN hierarchy_users bsm ON bsm.id = r.bsm_id
      LEFT JOIN coupons cou ON cou.retailer_id = r.id
      LEFT JOIN customer_coupons cc ON cc.coupon_id = cou.id
      LEFT JOIN customers c ON cc.customer_id = c.id AND c.is_disqualified = FALSE
      WHERE r.role = 'Retailer'
        AND r.payment_status = 'Paid'
        AND r.is_disqualified = FALSE
        AND (
          r.bsm_id IS NULL
          OR NOT EXISTS (
            SELECT 1 FROM bsm_locations bl WHERE bl.bsm_id = r.bsm_id AND bl.location_id = r.location_id
          )
        )
      GROUP BY r.id, r.shop_name, r.owner_name, r.bsm_id, bsm.name, bsm.status, r.location_id, l.location_name, l.zsm_id
      ORDER BY r.id ASC
      LIMIT 20
    `);

    console.log('--- 1. Paid, non-disqualified retailers with NULL bsm_id or unmapped (bsm_id, location_id) ---');
    console.log(
      `Total: ${q1Totals[0]?.total_matching || 0} (NULL bsm_id: ${q1Totals[0]?.null_bsm_id_count || 0}, missing pair in bsm_locations: ${q1Totals[0]?.pair_missing_count || 0})`
    );
    console.table(q1Samples);

    // 2. Coupons where coupons.location_id differs from retailers.location_id
    const [q2Totals]: any = await pool.query(`
      SELECT
        COUNT(*) AS total_diff,
        SUM(CASE WHEN cou.location_id IS NULL AND r.location_id IS NOT NULL THEN 1 ELSE 0 END) AS coupon_loc_null,
        SUM(CASE WHEN cou.location_id IS NOT NULL AND r.location_id IS NULL THEN 1 ELSE 0 END) AS retailer_loc_null,
        SUM(CASE WHEN cou.location_id IS NOT NULL AND r.location_id IS NOT NULL AND cou.location_id <> r.location_id THEN 1 ELSE 0 END) AS both_nonnull_diff
      FROM coupons cou
      JOIN retailers r ON cou.retailer_id = r.id
      WHERE NOT (cou.location_id <=> r.location_id)
    `);
    const [q2Samples]: any = await pool.query(`
      SELECT
        cou.id AS coupon_id,
        cou.retailer_id,
        r.shop_name,
        cou.location_id AS coupon_location_id,
        r.location_id AS retailer_location_id,
        cou.status
      FROM coupons cou
      JOIN retailers r ON cou.retailer_id = r.id
      WHERE NOT (cou.location_id <=> r.location_id)
      ORDER BY cou.id ASC
      LIMIT 20
    `);

    console.log('\n--- 2. Coupons where coupons.location_id != retailers.location_id ---');
    console.log(
      `Total differing: ${q2Totals[0]?.total_diff || 0} (coupon NULL: ${q2Totals[0]?.coupon_loc_null || 0}, retailer NULL: ${q2Totals[0]?.retailer_loc_null || 0}, non-null mismatch: ${q2Totals[0]?.both_nonnull_diff || 0})`
    );
    if (q2Samples.length > 0) console.table(q2Samples);

    // 3. Locations mapped to more than one BSM in bsm_locations & cross-ASM/RSM check
    const [q3Rows]: any = await pool.query(`
      SELECT
        bl.location_id,
        l.location_name,
        l.zsm_id,
        COUNT(DISTINCT bl.bsm_id) AS bsm_count,
        COUNT(DISTINCT asm.id) AS distinct_asm_count,
        COUNT(DISTINCT rsm.id) AS distinct_rsm_count,
        GROUP_CONCAT(DISTINCT CONCAT(bsm.id, ':', bsm.name, ' [ASM=', COALESCE(asm.id, 'NULL'), ', RSM=', COALESCE(rsm.id, 'NULL'), ']') ORDER BY bsm.id SEPARATOR ' | ') AS mapped_bsms
      FROM bsm_locations bl
      JOIN locations l ON l.id = bl.location_id
      JOIN hierarchy_users bsm ON bsm.id = bl.bsm_id
      LEFT JOIN hierarchy_users asm ON asm.role = 'ASM' AND bsm.path LIKE CONCAT(asm.path, '%')
      LEFT JOIN hierarchy_users rsm ON rsm.role = 'RSM' AND bsm.path LIKE CONCAT(rsm.path, '%')
      GROUP BY bl.location_id, l.location_name, l.zsm_id
      HAVING COUNT(DISTINCT bl.bsm_id) > 1
      ORDER BY bsm_count DESC, bl.location_id ASC
      LIMIT 20
    `);
    const [[q3Total]]: any = await pool.query(`
      SELECT COUNT(*) AS multi_bsm_location_count
      FROM (SELECT location_id FROM bsm_locations GROUP BY location_id HAVING COUNT(DISTINCT bsm_id) > 1) t
    `);

    console.log('\n--- 3. Locations mapped to > 1 BSM in bsm_locations ---');
    console.log(`Total multi-BSM locations: ${q3Total?.multi_bsm_location_count || 0}`);
    if (q3Rows.length > 0) console.table(q3Rows);

    // 4. BSM location impact: Old rule vs New unified rule
    const [allRules]: any = await pool.query(
      `SELECT zsm_id, min_coupons, max_coupons, condition_name, total_gifts
       FROM zsm_draw_rules
       WHERE tier_level = 'BSM'
       ORDER BY zsm_id ASC, min_coupons ASC`
    );
    const rulesByZsm = new Map<number, RuleRow[]>();
    for (const r of allRules) {
      if (!rulesByZsm.has(r.zsm_id)) rulesByZsm.set(r.zsm_id, []);
      rulesByZsm.get(r.zsm_id)!.push({
        zsm_id: Number(r.zsm_id),
        min_coupons: Number(r.min_coupons),
        max_coupons: r.max_coupons !== null ? Number(r.max_coupons) : null,
        condition_name: r.condition_name,
        total_gifts: Number(r.total_gifts),
      });
    }

    const [locCompareRows]: any = await pool.query(`
      SELECT
        l.id AS location_id,
        l.location_name,
        l.zsm_id,
        COALESCE(old_cnt.old_coupons, 0) AS old_coupons,
        COALESCE(new_cnt.new_coupons, 0) AS new_coupons
      FROM locations l
      LEFT JOIN (
        SELECT
          COALESCE(cou.location_id, r.location_id) AS loc_id,
          COUNT(DISTINCT CASE WHEN c.id IS NOT NULL THEN cc.coupon_id ELSE NULL END) AS old_coupons
        FROM coupons cou
        JOIN retailers r ON cou.retailer_id = r.id
          AND r.role = 'Retailer' AND r.payment_status = 'Paid' AND r.is_disqualified = FALSE
        LEFT JOIN customer_coupons cc ON cc.coupon_id = cou.id
        LEFT JOIN customers c ON cc.customer_id = c.id AND c.is_disqualified = FALSE
        GROUP BY COALESCE(cou.location_id, r.location_id)
      ) old_cnt ON old_cnt.loc_id = l.id
      LEFT JOIN (
        SELECT
          r.location_id AS loc_id,
          bl_loc.zsm_id AS zsm_id,
          COUNT(DISTINCT CASE WHEN c.id IS NOT NULL THEN cc.coupon_id ELSE NULL END) AS new_coupons
        FROM coupons cou
        JOIN retailers r ON cou.retailer_id = r.id
          AND r.role = 'Retailer' AND r.payment_status = 'Paid' AND r.is_disqualified = FALSE
          AND r.bsm_id IS NOT NULL
        JOIN hierarchy_users bsm ON bsm.id = r.bsm_id AND bsm.role = 'BSM' AND bsm.status = 'Active'
        JOIN locations bl_loc ON bl_loc.id = r.location_id
        JOIN bsm_locations bl ON bl.bsm_id = r.bsm_id AND bl.location_id = r.location_id
        LEFT JOIN customer_coupons cc ON cc.coupon_id = cou.id
        LEFT JOIN customers c ON cc.customer_id = c.id AND c.is_disqualified = FALSE
        GROUP BY r.location_id, bl_loc.zsm_id
      ) new_cnt ON new_cnt.loc_id = l.id AND new_cnt.zsm_id = l.zsm_id
      ORDER BY l.zsm_id ASC, ABS(COALESCE(old_cnt.old_coupons, 0) - COALESCE(new_cnt.new_coupons, 0)) DESC, l.id ASC
    `);

    const changedLocations: any[] = [];
    let unchangedCount = 0;
    for (const row of locCompareRows) {
      const rules = rulesByZsm.get(Number(row.zsm_id)) || [];
      const oldC = Number(row.old_coupons || 0);
      const newC = Number(row.new_coupons || 0);
      const oldTier = matchTier(rules, oldC);
      const newTier = matchTier(rules, newC);
      if (oldC !== newC || oldTier !== newTier) {
        changedLocations.push({
          zsm_id: row.zsm_id,
          location_id: row.location_id,
          location_name: row.location_name,
          old_coupons: oldC,
          new_coupons: newC,
          delta: newC - oldC,
          old_tier: oldTier,
          new_tier: newTier,
        });
      } else {
        unchangedCount += 1;
      }
    }

    console.log('\n--- 4. BSM Location Impact: Old Rule vs Unified Rule ---');
    console.log(`Total locations checked: ${locCompareRows.length} | Unchanged: ${unchangedCount} | Changed: ${changedLocations.length}`);
    if (changedLocations.length > 0) {
      console.table(changedLocations);
    } else {
      console.log('No location coupon totals or matched tiers changed between old and unified rules.');
    }
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Scope diagnosis failed:', err);
  process.exit(1);
});
