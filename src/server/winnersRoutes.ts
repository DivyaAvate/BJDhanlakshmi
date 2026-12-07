/**
 * Winners endpoints for the hierarchy portals and the admin Winners page (see winnersQueryService.ts).
 *
 * Hierarchy (Silver / Gold / Platinum / Diamond users): scope from the token only (own tree), full mobile.
 *   GET /api/hierarchy/winners           flat list (page, limit, filters, search) + per-prize summary
 *   GET /api/hierarchy/winners/shops     winners grouped by shop (page, limit, same filters)
 *   GET /api/hierarchy/winners/options   filter choices inside the caller's scope
 *   GET /api/hierarchy/winners/export    Excel of the filtered list
 * Admin: full mobile.
 *   GET /api/admin/winners?page=…        paged + filtered (the legacy call without page is in server.ts)
 *   GET /api/admin/winners/options
 *   GET /api/admin/winners/export
 *   GET /api/admin/winners/locations         one row per location with winners (same filters)
 *   GET /api/admin/winners/locations/export  ?format=pdf|xlsx [&location_id] [&mask_mobiles=1] (streamed)
 */
import jwt from 'jsonwebtoken';
import { JWT_SECRET, authenticateToken } from './authMiddleware';
import { authenticateHierarchyToken } from './hierarchy/hierarchyAuth';
import {
  WinnersScope,
  exportWinnersWorkbook,
  getAdminWinner,
  getWinnerFilterOptions,
  listWinnerShops,
  listWinners,
  parseWinnersFilters,
} from './winnersQueryService';
import { levelLabel } from '../utils/levelLabels';
import { diamondDisplayName } from '../utils/diamondName';
import { exportFilename, loadLocationGroups, locationOverview, streamLocationPdf, streamLocationWorkbook, streamWinnerPdf } from './winnersLocationService';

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
        page: req.query.page, limit: req.query.limit, maskMobiles: false,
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
        maskMobiles: false,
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

  app.get('/api/admin/winners/locations', authenticateToken, async (req: any, res: any) => {
    try {
      res.json({ success: true, ...(await locationOverview(pool, parseWinnersFilters(req.query, { allowZsm: true }))) });
    } catch (err) { fail(res, err, 'load winners by location'); }
  });

  app.get('/api/admin/winners/locations/export', authenticateToken, (req: any, res: any) => handleLocationExport(pool, req, res));

  // One winner as a PDF (Winners drawer). Admin only, like the rest of /api/admin/winners.
  app.get('/api/admin/winners/:id/pdf', authenticateToken, async (req: any, res: any) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ success: false, message: 'Invalid winner id' });
    try {
      const w = await getAdminWinner(pool, id);
      if (!w) return res.status(404).json({ success: false, message: 'Winner not found' });
      const safe = String(w.customer_name || 'winner').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40) || 'winner';
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="winner_${id}_${safe}.pdf"`);
      res.setHeader('Cache-Control', 'no-store');
      await streamWinnerPdf(res, w);
    } catch (err: any) {
      if (res.headersSent) { console.error('winner PDF error:', err); res.destroy?.(err); return; }
      fail(res, err, 'export winner PDF');
    }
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

/**
 * Location-wise export (admin): PDF or Excel, one location (location_id) or all locations, following
 * the filters. Streamed to the response; mobiles masked (98XXXXXX21) when mask_mobiles=1.
 */
export async function handleLocationExport(pool: any, req: any, res: any) {
  const format = String(req.query?.format || '').toLowerCase();
  if (format !== 'pdf' && format !== 'xlsx') {
    return res.status(400).json({ success: false, message: 'format must be pdf or xlsx' });
  }
  try {
    const filters = parseWinnersFilters(req.query, { allowZsm: true });
    const masked = ['1', 'true', 'yes'].includes(String(req.query?.mask_mobiles || '').toLowerCase());
    const { groups, truncated } = await loadLocationGroups(pool, filters, { maskMobiles: masked });
    if (groups.length === 0) return res.status(404).json({ success: false, message: 'No winners to export for these filters' });
    const single = Boolean(filters.locationId);
    let diamondName: string | undefined;
    if (filters.zsmId) {
      const [[z]]: any = await pool.query('SELECT name, full_name FROM hierarchy_users WHERE id = ?', [filters.zsmId]);
      if (z) diamondName = diamondDisplayName(z.name, z.full_name);
    }
    const opts = { single, filters, masked, diamondName };
    res.setHeader('Content-Type', format === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${exportFilename(format, single ? groups[0] : null)}"`);
    res.setHeader('Cache-Control', 'no-store');
    if (truncated) res.setHeader('X-Export-Truncated', '1');
    if (format === 'pdf') await streamLocationPdf(res, groups, opts);
    else await streamLocationWorkbook(res, groups, opts);
  } catch (err: any) {
    if (res.headersSent) {
      console.error('location export error:', err);
      res.destroy?.(err);
      return;
    }
    fail(res, err, 'export winners by location');
  }
}
