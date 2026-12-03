/**
 * Shared fixture helper: make test locations/retailers satisfy the unified draw scope rule.
 *
 * Current scope rule (luckyDrawService BASE_SCOPE_RETAILER_WHERE): a retailer's customer-assigned
 * coupons are only in a draw pool when the retailer is Paid, not disqualified, has bsm_id set to an
 * Active BSM, and (bsm_id, location_id) exists in bsm_locations for a location of the draw's ZSM.
 *
 * attachBsmScope() creates ONE tagged test BSM under an EXISTING active ASM of the ZSM (so no new
 * ASM/RSM scopes appear), maps it to the given locations and assigns it to the given retailers.
 * detachBsmScope() removes exactly the rows attachBsmScope() created for that tag, nothing else.
 */

const TEST_BSM_PREFIX = 'TESTFIX_BSM_';

async function attachBsmScope(conn, { zsmId, locationIds = [], retailerIds = [], tag }) {
  if (!tag) throw new Error('attachBsmScope: tag is required');
  const [[zsm]] = await conn.query("SELECT id, path FROM hierarchy_users WHERE id = ? AND role = 'ZSM'", [zsmId]);
  if (!zsm) throw new Error(`attachBsmScope: ZSM #${zsmId} not found`);
  const [[asm]] = await conn.query(
    "SELECT id, path FROM hierarchy_users WHERE role = 'ASM' AND status = 'Active' AND path LIKE CONCAT(?, '%') ORDER BY id LIMIT 1",
    [zsm.path]
  );
  if (!asm) throw new Error(`attachBsmScope: no active ASM under ZSM #${zsmId}`);

  const [ins] = await conn.query(
    "INSERT INTO hierarchy_users (role, parent_id, name, full_name, phone, password_hash, status) VALUES ('BSM', ?, ?, ?, NULL, 'x', 'Active')",
    [asm.id, `${TEST_BSM_PREFIX}${tag}`, `Test BSM ${tag}`]
  );
  const bsmId = Number(ins.insertId);
  await conn.query('UPDATE hierarchy_users SET path = ? WHERE id = ?', [`${asm.path}${bsmId}/`, bsmId]);

  for (const locId of locationIds) {
    await conn.query('INSERT INTO bsm_locations (bsm_id, location_id) VALUES (?, ?)', [bsmId, locId]);
  }
  if (retailerIds.length) {
    await conn.query('UPDATE retailers SET bsm_id = ? WHERE id IN (?)', [bsmId, retailerIds]);
  }
  return { bsmId, asmId: asm.id };
}

/**
 * Per-retailer variant for suites that create retailers one by one: derives the retailer's
 * location and that location's ZSM, reuses (or creates) the tag's test BSM for that ZSM,
 * maps it to the location once and assigns it to the retailer.
 */
async function attachBsmScopeForRetailer(conn, { retailerId, tag }) {
  if (!tag) throw new Error('attachBsmScopeForRetailer: tag is required');
  const [[ret]] = await conn.query(
    'SELECT r.id, r.location_id, l.zsm_id FROM retailers r JOIN locations l ON l.id = r.location_id WHERE r.id = ?',
    [retailerId]
  );
  if (!ret || !ret.zsm_id) throw new Error(`attachBsmScopeForRetailer: retailer #${retailerId} has no location with a ZSM`);
  const zsmTag = `${tag}_Z${ret.zsm_id}`;
  const [[existing]] = await conn.query('SELECT id FROM hierarchy_users WHERE role = ? AND name = ?', ['BSM', `${TEST_BSM_PREFIX}${zsmTag}`]);
  let bsmId = existing ? Number(existing.id) : null;
  if (!bsmId) bsmId = (await attachBsmScope(conn, { zsmId: ret.zsm_id, tag: zsmTag })).bsmId;
  const [[mapped]] = await conn.query('SELECT id FROM bsm_locations WHERE bsm_id = ? AND location_id = ?', [bsmId, ret.location_id]);
  if (!mapped) await conn.query('INSERT INTO bsm_locations (bsm_id, location_id) VALUES (?, ?)', [bsmId, ret.location_id]);
  await conn.query('UPDATE retailers SET bsm_id = ? WHERE id = ?', [bsmId, retailerId]);
  await snapshotPrizes(conn, tag);
  await ensureZsmInventory(conn, { zsmId: ret.zsm_id, tag });
  return { bsmId };
}

/**
 * Per-ZSM prize inventory is mandatory for a draw (no fallback to global stock). Test DBs only
 * carry allocations for the ZSM-level prizes, so fixture draws need allocations for the BSM/ASM/RSM
 * rule prizes. ensureZsmInventory() snapshots the ZSM's zsm_prize_inventory, then INSERTS rows only
 * for rule prizes that have no allocation (existing rows are never changed). restoreZsmInventory()
 * puts the table back exactly as snapshotted (removes added rows, restores allocated/drawn values).
 */
const inventorySnapshots = new Map(); // key: `${tag}:${zsmId}` -> rows

async function ensureZsmInventory(conn, { zsmId, tag, quantity = 1000 }) {
  const key = `${tag}:${zsmId}`;
  if (!inventorySnapshots.has(key)) {
    const [rows] = await conn.query('SELECT prize_id, allocated_quantity, drawn_quantity FROM zsm_prize_inventory WHERE zsm_id = ?', [zsmId]);
    inventorySnapshots.set(key, { zsmId, rows });
  }
  const [prizeRows] = await conn.query(
    `SELECT DISTINCT j.prize_id
       FROM zsm_draw_rules r, JSON_TABLE(r.gift_breakdown, '$[*]' COLUMNS(prize_id INT PATH '$.prize_id')) j
      WHERE r.zsm_id = ?`,
    [zsmId]
  );
  for (const { prize_id } of prizeRows) {
    await conn.query(
      'INSERT IGNORE INTO zsm_prize_inventory (zsm_id, prize_id, allocated_quantity, drawn_quantity) VALUES (?, ?, ?, 0)',
      [zsmId, prize_id, quantity]
    );
  }
}

async function restoreZsmInventory(conn, { tag }) {
  for (const [key, snap] of Array.from(inventorySnapshots.entries())) {
    if (!key.startsWith(`${tag}:`)) continue;
    const keep = snap.rows.map((r) => r.prize_id);
    if (keep.length) await conn.query('DELETE FROM zsm_prize_inventory WHERE zsm_id = ? AND prize_id NOT IN (?)', [snap.zsmId, keep]);
    else await conn.query('DELETE FROM zsm_prize_inventory WHERE zsm_id = ?', [snap.zsmId]);
    for (const r of snap.rows) {
      await conn.query(
        'UPDATE zsm_prize_inventory SET allocated_quantity = ?, drawn_quantity = ? WHERE zsm_id = ? AND prize_id = ?',
        [r.allocated_quantity, r.drawn_quantity, snap.zsmId, r.prize_id]
      );
    }
    inventorySnapshots.delete(key);
  }
}

/**
 * Removes every artifact of BSM draw batches run on the given fixture locations: active winners,
 * archived winners (winners_reverted), proofs, revert audit logs, draw_audits rows and the batches.
 * Only called with locations owned by a test fixture.
 */
async function purgeFixtureBatches(conn, locationIds) {
  if (!locationIds.length) return 0;
  const [b] = await conn.query("SELECT batch_id FROM draw_batches WHERE draw_level = 'BSM' AND scope_id IN (?)", [locationIds]);
  const batchIds = b.map((r) => r.batch_id);
  if (!batchIds.length) return 0;
  const safe = (sql, p) => conn.query(sql, p).catch(() => {});
  await safe('DELETE FROM winners WHERE batch_id IN (?)', [batchIds]);
  await safe('DELETE FROM winners_reverted WHERE batch_id IN (?)', [batchIds]);
  await safe('DELETE FROM draw_batch_proofs WHERE batch_id IN (?)', [batchIds]);
  await safe('DELETE FROM draw_revert_audit_logs WHERE batch_id IN (?)', [batchIds]);
  await safe('DELETE FROM draw_audits WHERE draw_hash IN (?)', [batchIds]);
  await safe('DELETE FROM draw_batches WHERE batch_id IN (?)', [batchIds]);
  return batchIds.length;
}

/** Global prize counters (prizes.drawn_quantity) are restored exactly after a fixture run. */
const prizeSnapshots = new Map(); // tag -> rows
async function snapshotPrizes(conn, tag) {
  if (prizeSnapshots.has(tag)) return;
  const [rows] = await conn.query('SELECT id, drawn_quantity FROM prizes');
  prizeSnapshots.set(tag, rows);
}
async function restorePrizes(conn, tag) {
  const rows = prizeSnapshots.get(tag);
  if (!rows) return;
  for (const r of rows) await conn.query('UPDATE prizes SET drawn_quantity = ? WHERE id = ? AND drawn_quantity <> ?', [r.drawn_quantity, r.id, r.drawn_quantity]);
  prizeSnapshots.delete(tag);
}

async function detachBsmScope(conn, { tag }) {
  if (!tag) return;
  await restoreZsmInventory(conn, { tag });
  const [rows] = await conn.query(
    'SELECT id FROM hierarchy_users WHERE role = ? AND (name = ? OR name LIKE ?)',
    ['BSM', `${TEST_BSM_PREFIX}${tag}`, `${TEST_BSM_PREFIX}${tag}\\_Z%`]
  );
  const ids = rows.map((r) => r.id);
  if (ids.length) {
    const [locs] = await conn.query('SELECT DISTINCT location_id FROM bsm_locations WHERE bsm_id IN (?)', [ids]);
    await purgeFixtureBatches(conn, locs.map((l) => l.location_id));
  }
  await restorePrizes(conn, tag);
  if (!ids.length) return;
  await conn.query('DELETE FROM bsm_locations WHERE bsm_id IN (?)', [ids]);
  await conn.query('UPDATE retailers SET bsm_id = NULL WHERE bsm_id IN (?)', [ids]);
  await conn.query('DELETE FROM hierarchy_users WHERE id IN (?)', [ids]);
}

module.exports = {
  attachBsmScope,
  attachBsmScopeForRetailer,
  detachBsmScope,
  ensureZsmInventory,
  restoreZsmInventory,
  purgeFixtureBatches,
  TEST_BSM_PREFIX,
};
