/**
 * Hierarchy Service Layer
 * Phase H4.1 — Hierarchy Management APIs
 */

import { HierarchyUser, isDescendantPath } from './hierarchyAuth';
import { levelLabel, levelManagerLabel } from '../../utils/levelLabels';

export interface HierarchyTreeNode {
  id: number;
  role: 'ZSM' | 'RSM' | 'ASM' | 'BSM' | 'SHOP' | 'CUSTOMER' | string;
  parent_id: number | null;
  name: string;
  full_name?: string | null;
  email: string | null;
  phone: string | null;
  status: 'Active' | 'Inactive' | 'Suspended' | string;
  created_at: string;
  location_id?: number | null;
  location_name?: string | null;
  loan_numbers?: string | null;
  coupons_count?: number;
  customers_count?: number;
  children: HierarchyTreeNode[];
}

/**
 * Builds an in-memory nested hierarchy tree from a flat list of users.
 * Avoids recursive database queries (fully compatible with MySQL 5.7 and 8.0).
 * Strictly omits sensitive fields (password_hash, JWTs, etc.)
 */
export function buildHierarchyTree(flatUsers: any[], rootId?: number | null): HierarchyTreeNode[] {
  const nodeMap = new Map<number, HierarchyTreeNode>();

  // 1. Initialize all nodes with an empty children array
  for (const u of flatUsers) {
    nodeMap.set(u.id, {
      id: u.id,
      role: u.role,
      parent_id: u.parent_id || null,
      name: u.name,
      full_name: u.full_name || null,
      email: u.email || null,
      phone: u.phone,
      status: u.status,
      created_at: u.created_at,
      children: []
    });
  }

  const roots: HierarchyTreeNode[] = [];

  // 2. Attach children to their respective parent
  nodeMap.forEach((node) => {
    if (rootId && node.id === rootId) {
      // If a specific rootId was requested, this node is the root
      roots.push(node);
    } else if (!rootId && node.role === 'ZSM') {
      // If no rootId requested, ONLY ZSM (Diamond) managers are root nodes of the hierarchy tree.
      // Non-ZSM nodes (RSM, ASM, BSM) can never be root Diamond managers even if orphaned.
      roots.push(node);
    }

    if ((!rootId || node.id !== rootId) && node.parent_id !== null && nodeMap.has(node.parent_id)) {
      nodeMap.get(node.parent_id)!.children.push(node);
    }
  });

  // If rootId was specified, return the root node's tree
  if (rootId && nodeMap.has(rootId)) {
    return [nodeMap.get(rootId)!];
  }

  return roots;
}

/**
 * Computes hierarchy statistics strictly scoped to the caller's operational territory.
 * Counts ZSM, RSM, ASM, BSM, retail shops, and distinct customers.
 */
interface StatsCacheEntry {
  data: any;
  expiresAt: number;
}
const statsMemoryCache = new Map<string, StatsCacheEntry>();

export async function getScopedHierarchyStats(pool: any, caller: HierarchyUser) {
  const cacheKey = `stats:${caller.id}:${caller.role}:${caller.path}`;
  const cached = statsMemoryCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.data;
  }

  const stats = {
    zsm: 0,
    rsm: 0,
    asm: 0,
    bsm: 0,
    shops: 0,
    customers: 0
  };

  if (caller.role === 'ADMIN') {
    const [
      [roleCounts],
      [[{ count: shopCount }]],
      [[{ count: custCount }]]
    ]: any = await Promise.all([
      pool.query(`SELECT role, COUNT(*) as count FROM hierarchy_users GROUP BY role`),
      pool.query("SELECT COUNT(*) as count FROM retailers WHERE role = 'Retailer'"),
      pool.query("SELECT COUNT(DISTINCT customer_id) as count FROM customer_coupons")
    ]);

    for (const r of roleCounts) {
      if (r.role === 'ZSM') stats.zsm = Number(r.count);
      if (r.role === 'RSM') stats.rsm = Number(r.count);
      if (r.role === 'ASM') stats.asm = Number(r.count);
      if (r.role === 'BSM') stats.bsm = Number(r.count);
    }
    stats.shops = Number(shopCount || 0);
    stats.customers = Number(custCount || 0);

    statsMemoryCache.set(cacheKey, { data: stats, expiresAt: Date.now() + 20000 });
    return stats;
  }

  // Caller is BSM
  if (caller.role === 'BSM') {
    stats.bsm = 1;

    const [
      [[{ count: shopCount }]],
      [[{ count: custCount }]]
    ]: any = await Promise.all([
      pool.query("SELECT COUNT(*) as count FROM retailers WHERE role = 'Retailer' AND bsm_id = ?", [caller.id]),
      pool.query(
        `SELECT COUNT(DISTINCT cc.customer_id) as count 
         FROM customer_coupons cc
         JOIN retailers r ON cc.retailer_id = r.id
         WHERE r.role = 'Retailer' AND r.bsm_id = ?`,
        [caller.id]
      )
    ]);

    stats.shops = Number(shopCount || 0);
    stats.customers = Number(custCount || 0);

    statsMemoryCache.set(cacheKey, { data: stats, expiresAt: Date.now() + 20000 });
    return stats;
  }

  // Caller is ZSM, RSM, or ASM: count caller itself + descendants
  if (caller.role === 'ZSM') stats.zsm = 1;
  if (caller.role === 'RSM') stats.rsm = 1;
  if (caller.role === 'ASM') stats.asm = 1;

  // Execute descendant roles, shops, and customers in parallel
  const [
    [descendantCounts],
    [[{ count: shopCount }]],
    [[{ count: custCount }]]
  ]: any = await Promise.all([
    pool.query(
      `SELECT role, COUNT(*) as count 
       FROM hierarchy_users 
       WHERE path LIKE CONCAT(?, '%') AND id != ? 
       GROUP BY role`,
      [caller.path, caller.id]
    ),
    pool.query(
      `SELECT COUNT(*) as count 
       FROM retailers r 
       JOIN hierarchy_users bsm ON r.bsm_id = bsm.id 
       WHERE r.role = 'Retailer' AND bsm.path LIKE CONCAT(?, '%')`,
      [caller.path]
    ),
    pool.query(
      `SELECT COUNT(DISTINCT cc.customer_id) as count 
       FROM customer_coupons cc
       JOIN retailers r ON cc.retailer_id = r.id
       JOIN hierarchy_users bsm ON r.bsm_id = bsm.id 
       WHERE r.role = 'Retailer' AND bsm.path LIKE CONCAT(?, '%')`,
      [caller.path]
    )
  ]);

  for (const r of descendantCounts) {
    if (r.role === 'RSM') stats.rsm += Number(r.count);
    if (r.role === 'ASM') stats.asm += Number(r.count);
    if (r.role === 'BSM') stats.bsm += Number(r.count);
  }
  stats.shops = Number(shopCount || 0);
  stats.customers = Number(custCount || 0);

  statsMemoryCache.set(cacheKey, { data: stats, expiresAt: Date.now() + 20000 });
  return stats;
}

/**
 * Checks if a phone number is already registered in hierarchy_users.
 */
export async function isPhoneRegistered(pool: any, phone: string, excludeUserId?: number): Promise<boolean> {
  const cleanPhone = phone.trim();
  let query = "SELECT id FROM hierarchy_users WHERE phone = ?";
  const params: any[] = [cleanPhone];

  if (excludeUserId) {
    query += " AND id != ?";
    params.push(excludeUserId);
  }

  const [rows]: any = await pool.query(query, params);
  return rows.length > 0;
}

/**
 * Checks if an email address is already registered in hierarchy_users.
 */
export async function isEmailRegistered(pool: any, email: string, excludeUserId?: number): Promise<boolean> {
  const cleanEmail = email.trim().toLowerCase();
  let query = "SELECT id FROM hierarchy_users WHERE LOWER(email) = ?";
  const params: any[] = [cleanEmail];

  if (excludeUserId) {
    query += " AND id != ?";
    params.push(excludeUserId);
  }

  const [rows]: any = await pool.query(query, params);
  return rows.length > 0;
}

/**
 * Returns the base tier name for each hierarchy role.
 */
export function getRoleBasePrefix(role: string): string {
  switch (role) {
    case 'ZSM':
      return 'Diamond';
    case 'RSM':
      return 'Platinum';
    case 'ASM':
      return 'Gold';
    case 'BSM':
      return 'Silver';
    default:
      return role;
  }
}

/**
 * Deterministically generates the next tier sequence name for a hierarchy role.
 * Phase H4.7: Strictly NO SPACES between prefix and sequence number.
 * Sequence: Prefix, Prefix1, Prefix2, Prefix3, ...
 * E.g., Diamond, Diamond1, Diamond2; Platinum, Platinum1, Platinum2...
 * Ensures the name is unique in hierarchy_users.
 */
export async function getNextHierarchyName(connectionOrPool: any, role: string, forUpdate = false): Promise<string> {
  const prefix = getRoleBasePrefix(role);

  // Query all existing names matching this prefix to ensure uniqueness
  const query = "SELECT name FROM hierarchy_users WHERE name = ? OR name LIKE ?" + (forUpdate ? " FOR UPDATE" : "");
  const [rows]: any = await connectionOrPool.query(
    query,
    [prefix, `${prefix}%`]
  );

  const existingNamesLower = new Set<string>(
    (rows || []).map((r: any) => String(r.name || '').trim().toLowerCase())
  );

  // If base prefix is not taken (e.g. 'Diamond'), assign it
  if (!existingNamesLower.has(prefix.toLowerCase())) {
    return prefix;
  }

  // Otherwise find the lowest available sequence number (Diamond1, Diamond2, ...)
  let counter = 1;
  while (existingNamesLower.has(`${prefix}${counter}`.toLowerCase())) {
    counter++;
  }

  return `${prefix}${counter}`;
}

/**
 * Checks if a contact_no is already registered in retailers.
 */
export async function isRetailerContactRegistered(pool: any, contactNo: string, excludeRetailerId?: number): Promise<boolean> {
  const cleanPhone = contactNo.trim();
  let query = "SELECT id FROM retailers WHERE contact_no = ?";
  const params: any[] = [cleanPhone];

  if (excludeRetailerId) {
    query += " AND id != ?";
    params.push(excludeRetailerId);
  }

  const [rows]: any = await pool.query(query, params);
  return rows.length > 0;
}

export interface ShopAssignmentAuditEntry {
  retailerId: number;
  previousBsmId: number | null;
  newBsmId: number | null;
  performedByType: 'ADMIN' | 'HIERARCHY';
  performedById: number;
  action: 'REGISTER' | 'ASSIGN' | 'REASSIGN' | 'UNASSIGN';
}

/**
 * Inserts a record into shop_assignment_audits.
 */
export async function recordShopAssignmentAudit(
  connectionOrPool: any,
  audit: ShopAssignmentAuditEntry
): Promise<void> {
  await connectionOrPool.query(
    `INSERT INTO shop_assignment_audits 
     (retailer_id, previous_bsm_id, new_bsm_id, performed_by_type, performed_by_id, action) 
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      audit.retailerId,
      audit.previousBsmId,
      audit.newBsmId,
      audit.performedByType,
      audit.performedById,
      audit.action
    ]
  );
}

/**
 * Validates whether the target BSM is valid and within the caller's operational territory.
 */
export async function verifyBsmAssignmentTarget(
  pool: any,
  caller: HierarchyUser,
  targetBsmId: number
): Promise<{ allowed: boolean; status: number; message?: string; bsm?: any }> {
  const [rows]: any = await pool.query(
    "SELECT id, role, status, path, name, phone FROM hierarchy_users WHERE id = ?",
    [targetBsmId]
  );

  if (rows.length === 0) {
    return { allowed: false, status: 400, message: "Target user not found" };
  }

  const bsm = rows[0];

  if (bsm.role !== 'BSM') {
    return { allowed: false, status: 400, message: `Invalid assignment: Target user has role '${levelLabel(bsm.role)}'. Only ${levelManagerLabel('BSM')}s can be assigned shops.` };
  }

  if (bsm.status !== 'Active') {
    return { allowed: false, status: 400, message: `Target ${levelLabel('BSM')} is not active (current status: ${bsm.status})` };
  }

  // Admin can assign to any Active BSM
  if (caller.role === 'ADMIN') {
    return { allowed: true, status: 200, bsm };
  }

  // BSM cannot assign or reassign shops
  if (caller.role === 'BSM') {
    return { allowed: false, status: 403, message: "Forbidden: Silver managers cannot assign or reassign shops" };
  }

  // ZSM, RSM, ASM must be in the caller's subtree
  if (!isDescendantPath(bsm.path, caller.path)) {
    return { allowed: false, status: 403, message: "Forbidden: Target Silver is outside your operational territory" };
  }

  return { allowed: true, status: 200, bsm };
}

/**
 * Verifies that the retailer exists and is within the caller's operational territory.
 */
export async function verifyShopTerritoryOwnership(
  pool: any,
  retailerId: number,
  caller: HierarchyUser
): Promise<{ allowed: boolean; status: number; message?: string; shop?: any }> {
  const [rows]: any = await pool.query(
    `SELECT r.*, loc.location_name, bsm.path as bsm_path, bsm.name as bsm_name, bsm.phone as bsm_phone, bsm.status as bsm_status 
     FROM retailers r 
     LEFT JOIN locations loc ON r.location_id = loc.id
     LEFT JOIN hierarchy_users bsm ON r.bsm_id = bsm.id 
     WHERE r.id = ?`,
    [retailerId]
  );

  if (rows.length === 0) {
    return { allowed: false, status: 404, message: "Shop not found" };
  }

  const shop = rows[0];

  // Admin has global access to all shops
  if (caller.role === 'ADMIN') {
    return { allowed: true, status: 200, shop };
  }

  // If the shop is not yet assigned to any BSM
  if (!shop.bsm_id) {
    return { allowed: false, status: 403, message: "Access denied: Shop is not assigned to any territory" };
  }

  // If caller is BSM: must match caller's id
  if (caller.role === 'BSM') {
    if (shop.bsm_id !== caller.id) {
      return { allowed: false, status: 403, message: "Access denied: Shop does not belong to your territory" };
    }
    return { allowed: true, status: 200, shop };
  }

  // If caller is ZSM, RSM, ASM: assigned BSM's path must be within caller's subtree
  if (!shop.bsm_path || !isDescendantPath(shop.bsm_path, caller.path)) {
    return { allowed: false, status: 403, message: "Access denied: Shop is outside your operational territory" };
  }

  return { allowed: true, status: 200, shop };
}

export interface HierarchyLineage {
  bsm_id: number | null;
  asm_id: number | null;
  rsm_id: number | null;
  zsm_id: number | null;
}

/**
 * Resolves full corporate hierarchy lineage from a BSM ID:
 * BSM -> ASM -> RSM -> ZSM
 * 
 * Uses authoritative parent_id relationships in hierarchy_users table.
 * Returns nulls safely if BSM is not assigned or hierarchy is incomplete.
 */
export async function resolveHierarchyLineage(
  connectionOrPool: any,
  bsmId: number | null | undefined
): Promise<HierarchyLineage> {
  if (!bsmId || isNaN(Number(bsmId))) {
    return { bsm_id: null, asm_id: null, rsm_id: null, zsm_id: null };
  }

  const numericBsmId = Number(bsmId);

  const [bsmRows]: any = await connectionOrPool.query(
    `SELECT id, path, parent_id FROM hierarchy_users WHERE id = ? AND role = 'BSM' LIMIT 1`,
    [numericBsmId]
  );

  if (!bsmRows || bsmRows.length === 0) {
    return { bsm_id: numericBsmId, asm_id: null, rsm_id: null, zsm_id: null };
  }

  const bsm = bsmRows[0];
  let zsmId: number | null = null;
  let rsmId: number | null = null;
  let asmId: number | null = null;

  // 1. Traverse via path ancestors if path is populated
  if (bsm.path && typeof bsm.path === 'string') {
    const pathParts = bsm.path
      .split('/')
      .filter(Boolean)
      .map(Number)
      .filter((n: number) => !isNaN(n) && n !== numericBsmId);

    if (pathParts.length > 0) {
      const [ancestorRows]: any = await connectionOrPool.query(
        `SELECT id, role, parent_id FROM hierarchy_users WHERE id IN (?)`,
        [pathParts]
      );

      for (const anc of ancestorRows || []) {
        if (anc.role === 'ZSM') zsmId = Number(anc.id);
        else if (anc.role === 'RSM') rsmId = Number(anc.id);
        else if (anc.role === 'ASM') asmId = Number(anc.id);
      }
    }
  }

  // 2. Iterative parent_id traversal up the chain (handles missing or non-standard paths)
  if (!zsmId || !rsmId || !asmId) {
    let currentParentId = bsm.parent_id ? Number(bsm.parent_id) : null;
    let depth = 0;
    while (currentParentId && depth < 10) {
      depth++;
      const [pRows]: any = await connectionOrPool.query(
        `SELECT id, role, parent_id FROM hierarchy_users WHERE id = ? LIMIT 1`,
        [currentParentId]
      );
      if (!pRows || pRows.length === 0) break;
      const p = pRows[0];
      const pId = Number(p.id);

      if (p.role === 'ZSM') {
        if (!zsmId) zsmId = pId;
        break; // Reached top of hierarchy
      } else if (p.role === 'RSM') {
        if (!rsmId) rsmId = pId;
      } else if (p.role === 'ASM') {
        if (!asmId) asmId = pId;
      }

      currentParentId = p.parent_id ? Number(p.parent_id) : null;
    }
  }

  // 3. Fallback: check location assignment in bsm_locations -> locations.zsm_id
  if (!zsmId) {
    const [locRows]: any = await connectionOrPool.query(
      `SELECT l.zsm_id 
       FROM bsm_locations bl 
       JOIN locations l ON bl.location_id = l.id 
       WHERE bl.bsm_id = ? AND l.zsm_id IS NOT NULL 
       LIMIT 1`,
      [numericBsmId]
    );
    if (locRows && locRows.length > 0 && locRows[0].zsm_id) {
      zsmId = Number(locRows[0].zsm_id);
    }
  }

  return {
    bsm_id: numericBsmId,
    asm_id: asmId,
    rsm_id: rsmId,
    zsm_id: zsmId,
  };
}

