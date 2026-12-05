/**
 * Login check for the per-shop customer lists (GET /api/retailers/:id/customers and
 * GET /api/customers?retailer_id=):
 *  - admin token: any shop;
 *  - hierarchy token (Silver / Gold / Platinum / Diamond): only shops inside the user's subtree;
 *  - retailer token: only their own shop (the id in the token must equal the requested shop);
 *  - no / invalid token: 401; anything else: 403.
 */
import jwt from 'jsonwebtoken';
import { JWT_SECRET, authenticateToken, createStrictRetailerAuthMiddleware } from './authMiddleware';
import { authenticateHierarchyToken } from './hierarchy/hierarchyAuth';
import { verifyShopTerritoryOwnership } from './hierarchy/hierarchyService';

const HIERARCHY_ROLES = ['ZSM', 'RSM', 'ASM', 'BSM'];

export function authorizeShopCustomersAccess(pool: any, getShopId: (req: any) => number) {
  const strictRetailer = createStrictRetailerAuthMiddleware(pool);
  const hierarchyAuth = authenticateHierarchyToken(pool);

  return (req: any, res: any, next: any) => {
    const authHeader = String(req.headers?.['authorization'] || '');
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) return res.status(401).json({ success: false, error: 'Authentication token required' });

    let decoded: any;
    try {
      decoded = jwt.verify(token, JWT_SECRET);
    } catch {
      return res.status(401).json({ success: false, error: 'Invalid or expired token' });
    }

    const shopId = getShopId(req);
    if (!Number.isInteger(shopId) || shopId <= 0) return res.status(400).json({ error: 'Invalid retailer ID' });
    const role = String(decoded?.role || '');

    if (role === 'admin') return authenticateToken(req, res, next);

    if (role.toLowerCase() === 'retailer') {
      return strictRetailer(req, res, () => {
        if (Number(req.retailerId) !== shopId) {
          return res.status(403).json({ success: false, error: 'Forbidden: not your shop' });
        }
        next();
      });
    }

    if (HIERARCHY_ROLES.includes(role.toUpperCase())) {
      return hierarchyAuth(req, res, async () => {
        try {
          const u = req.hierarchyUser;
          if (!u || u.role !== role.toUpperCase() || Number(u.id) !== Number(decoded.id)) {
            return res.status(403).json({ success: false, error: 'Forbidden' });
          }
          const own = await verifyShopTerritoryOwnership(pool, shopId, u);
          if (!own.allowed) return res.status(own.status).json({ success: false, error: own.message || 'Forbidden' });
          next();
        } catch (err) {
          console.error('shop customers access check failed:', err);
          res.status(500).json({ success: false, error: 'Access check failed' });
        }
      });
    }

    return res.status(403).json({ success: false, error: 'Forbidden' });
  };
}
