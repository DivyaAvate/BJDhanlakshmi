/**
 * Winners endpoints for the hierarchy portals and the admin Winners page (see winnersQueryService.ts).
 *
 * Hierarchy (Silver / Gold / Platinum / Diamond users): scope from the token only, mobile masked.
 *   GET /api/hierarchy/winners           flat list (page, limit, filters, search) + per-prize summary
 *   GET /api/hierarchy/winners/shops     winners grouped by shop (page, limit, same filters)
 *   GET /api/hierarchy/winners/options   filter choices inside the caller's scope
 *   GET /api/hierarchy/winners/export    Excel of the filtered list
 * Admin: full mobile.
 *   GET /api/admin/winners?page=…        paged + filtered (the legacy call without page is in server.ts)
 *   GET /api/admin/winners/options
 *   GET /api/admin/winners/export
 */
import jwt from 'jsonwebtoken';
import { JWT_SECRET, authenticateToken } from './authMiddleware';
import { authenticateHierarchyToken } from './hierarchy/hierarchyAuth';
import {
  WinnersScope,
  exportWinnersWorkbook,
  getWinnerFilterOptions,
  listWinnerShops,
  listWinners,
  parseWinnersFilters,
} from './winnersQueryService';
import { levelLabel } from '../utils/levelLabels';

const HIERARCHY_ROLES = ['ZSM', 'RSM', 'ASM', 'BSM'];

/**
 * After authenticateHierarchyToken: the token itself must be a hierarchy token for this user's role
 * (an admin / retailer token whose id happens to match a hierarchy user id is refused).
 */
function requireHierarchyTokenRole(req: any, res: any, next: any) {
  try {
    const token = String(req.headers['authorization'] || '').split(' ')[1] || '';
    const decoded: any = jwt.verify(token, JWT_SECRET);
    const role = String(decoded?.role || '').toUpperCase();
    if (!HIERARCHY_ROLES.includes(role) || role !== req.hierarchyUser?.role || Number(decoded.id) !== Number(req.hierarchyUser?.id)) {
      return res.status(403).json({ success: false, message: 'Forbidden: hierarchy login required' });
    }
    next();
  } catch {
    return res.status(401).json({ success: false, message: 'Invalid or expired token' });
  }
}

function hierarchyScope(req: any): WinnersScope {
  const u = req.hierarchyUser;
  return { kind: 'hierarchy', role: u.role, userId: Number(u.id), path: String(u.path || '') };
}

function fail(res: any, err: any, what: string) {
  if (err?.status === 400) return res.status(400).json({ success: false, message: err.message });
  console.error(`${what} error:`, err);
  return res.status(500).json({ success: false, message: `Failed to ${what}` });
}

function sendWorkbook(res: any, out: { buffer: Buffer; filename: string }) {
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${out.filename}"`);
  res.send(out.buffer);
}

export function registerWinnersRoutes(app: any, pool: any) {
  const hierarchyAuth = [authenticateHierarchyToken(pool), requireHierarchyTokenRole];

  app.get('/api/hierarchy/winners', ...hierarchyAuth, async (req: any, res: any) => {
    try {
      const data = await listWinners(pool, hierarchyScope(req), parseWinnersFilters(req.query, { allowZsm: false }), {
        page: req.query.page, limit: req.query.limit, maskMobiles: true,
      });
      res.json({ success: true, ...data });
    } catch (err) { fail(res, err, 'load winners'); }
  });

  app.get('/api/hierarchy/winners/shops', ...hierarchyAuth, async (req: any, res: any) => {
    try {
      const data = await listWinnerShops(pool, hierarchyScope(req), parseWinnersFilters(req.query, { allowZsm: false }), {
        page: req.query.page, limit: req.query.limit,
      });
      res.json({ success: true, ...data });
    } catch (err) { fail(res, err, 'load winner shops'); }
  });

  app.get('/api/hierarchy/winners/options', ...hierarchyAuth, async (req: any, res: any) => {
    try {
      res.json({ success: true, ...(await getWinnerFilterOptions(pool, hierarchyScope(req))) });
    } catch (err) { fail(res, err, 'load winner filters'); }
  });

  app.get('/api/hierarchy/winners/export', ...hierarchyAuth, async (req: any, res: any) => {
    try {
      const u = req.hierarchyUser;
      const out = await exportWinnersWorkbook(pool, hierarchyScope(req), parseWinnersFilters(req.query, { allowZsm: false }), {
        maskMobiles: true,
        title: `Lucky Draw Winners — ${levelLabel(u.role)}: ${u.full_name || u.name || ''}`.trim(),
      });
      sendWorkbook(res, out);
    } catch (err) { fail(res, err, 'export winners'); }
  });

  app.get('/api/admin/winners/options', authenticateToken, async (_req: any, res: any) => {
    try {
      res.json({ success: true, ...(await getWinnerFilterOptions(pool, { kind: 'admin' })) });
    } catch (err) { fail(res, err, 'load winner filters'); }
  });

  app.get('/api/admin/winners/export', authenticateToken, async (req: any, res: any) => {
    try {
      const out = await exportWinnersWorkbook(pool, { kind: 'admin' }, parseWinnersFilters(req.query, { allowZsm: true }), {
        maskMobiles: false,
        title: 'Lucky Draw Winners — All',
      });
      sendWorkbook(res, out);
    } catch (err) { fail(res, err, 'export winners'); }
  });
}

/** Admin paged list: used by GET /api/admin/winners when `page` is given. */
export async function handleAdminWinnersPaged(pool: any, req: any, res: any) {
  try {
    const data = await listWinners(pool, { kind: 'admin' }, parseWinnersFilters(req.query, { allowZsm: true }), {
      page: req.query.page, limit: req.query.limit, maskMobiles: false,
    });
    res.json({ success: true, ...data });
  } catch (err) { fail(res, err, 'load winners'); }
}
