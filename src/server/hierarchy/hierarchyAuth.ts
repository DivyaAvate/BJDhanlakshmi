import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { Request, Response, NextFunction } from 'express';
import { JWT_SECRET } from '../authMiddleware';

const BCRYPT_SALT_ROUNDS = 12;

export interface HierarchyUser {
  id: number;
  role: 'ZSM' | 'RSM' | 'ASM' | 'BSM' | 'ADMIN';
  name: string;
  full_name?: string | null;
  phone: string;
  email?: string | null;
  address?: string | null;
  pin_code?: string | null;
  status: 'Active' | 'Inactive' | 'Suspended';
  path: string;
  parent_id?: number | null;
  created_at?: string;
  updated_at?: string;
}

// Extend Express Request
declare global {
  namespace Express {
    interface Request {
      hierarchyUser?: HierarchyUser;
    }
  }
}

/**
 * Hash a password using bcryptjs with work factor 12
 */
export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
}

/**
 * Compare plaintext password with stored bcrypt hash
 */
export async function comparePassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

/**
 * Generate 8-hour JWT for hierarchy user
 * Note: Never store `path` in JWT; path is fetched fresh from DB on every request.
 */
export function generateHierarchyToken(user: { id: number; role: string }): string {
  return jwt.sign(
    { id: user.id, role: user.role },
    JWT_SECRET,
    { expiresIn: '8h' }
  );
}

/**
 * Helper to compute delimiter-safe materialized path
 * Root ZSM: /5/
 * RSM under 5: /5/12/
 * ASM under 12: /5/12/40/
 * BSM under 40: /5/12/40/73/
 */
export function formatHierarchyPath(insertId: number, parentPath?: string | null): string {
  if (!parentPath || parentPath === '/') {
    return `/${insertId}/`;
  }
  // Ensure trailing slash
  const cleanParent = parentPath.endsWith('/') ? parentPath : `${parentPath}/`;
  return `${cleanParent}${insertId}/`;
}

/**
 * Check if target is equal to or descendant of caller path
 * e.g. caller='/1/2/', target='/1/2/' -> true
 *      caller='/1/2/', target='/1/2/3/' -> true
 *      caller='/1/2/', target='/1/20/' -> false
 */
export function isDescendantPath(targetPath: string, callerPath: string): boolean {
  if (!targetPath || !callerPath) return false;
  if (callerPath === '/') return true;
  return targetPath.startsWith(callerPath);
}

/**
 * Middleware: Authenticate Hierarchy Token
 * Extracts Bearer token, verifies JWT, loads live record from DB, confirms status === 'Active'.
 */
export function authenticateHierarchyToken(pool: any) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
      return res.status(401).json({
        success: false,
        code: 'TOKEN_MISSING',
        error: 'Unauthorized: Authentication token required',
        message: "Authentication token required"
      });
    }

    try {
      const decoded: any = jwt.verify(token, JWT_SECRET);
      if (!decoded || !decoded.id) {
        return res.status(401).json({
          success: false,
          code: 'INVALID_TOKEN',
          error: 'Unauthorized: Invalid token payload',
          message: "Invalid token payload"
        });
      }

      // Query live DB to ensure account still exists and status is current
      const [rows]: any = await pool.query(
        `SELECT id, role, parent_id, name, full_name, email, phone, address, pin_code, status, path, created_at, updated_at 
         FROM hierarchy_users 
         WHERE id = ?`,
        [decoded.id]
      );

      if (rows.length === 0) {
        return res.status(401).json({
          success: false,
          code: 'USER_NOT_FOUND',
          error: 'Unauthorized: User not found',
          message: "User not found"
        });
      }

      const user = rows[0];

      // Enforce status check on every request
      if (user.status !== 'Active') {
        return res.status(403).json({
          success: false,
          code: 'ACCOUNT_INACTIVE',
          error: 'Forbidden: Account is not active',
          message: "Account is not active"
        });
      }

      req.hierarchyUser = user;
      next();
    } catch (err: any) {
      if (err?.name === 'TokenExpiredError') {
        return res.status(401).json({
          success: false,
          code: 'TOKEN_EXPIRED',
          error: 'Unauthorized: Token has expired',
          message: "Your session has expired. Please log in again."
        });
      }
      return res.status(401).json({
        success: false,
        code: 'INVALID_TOKEN',
        error: 'Unauthorized: Invalid or malformed token',
        message: "Invalid or expired token"
      });
    }
  };
}

/**
 * Middleware: Authenticate Hierarchy User OR Super Admin
 * Allows existing authenticated admins to access hierarchy management endpoints.
 */
export function authenticateHierarchyOrAdmin(pool: any) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
      return res.status(401).json({
        success: false,
        code: 'TOKEN_MISSING',
        error: 'Unauthorized: Authentication token required',
        message: "Authentication token required"
      });
    }

    try {
      const decoded: any = jwt.verify(token, JWT_SECRET);
      if (!decoded || !decoded.id) {
        return res.status(401).json({
          success: false,
          code: 'INVALID_TOKEN',
          error: 'Unauthorized: Invalid token payload',
          message: "Invalid token payload"
        });
      }

      // Check if this is an Admin token (role === 'admin')
      if (decoded.role === 'admin') {
        const [admins]: any = await pool.query(
          "SELECT id, username, mobile, name FROM admins WHERE id = ?",
          [decoded.id]
        );

        if (admins.length === 0) {
          return res.status(401).json({
            success: false,
            code: 'USER_NOT_FOUND',
            error: 'Unauthorized: Admin account not found',
            message: "Admin account not found"
          });
        }

        req.hierarchyUser = {
          id: admins[0].id,
          role: 'ADMIN',
          name: admins[0].name || 'Super Admin',
          full_name: admins[0].name || 'Super Admin',
          phone: admins[0].mobile || '',
          status: 'Active',
          path: '/',
          parent_id: null
        };
        return next();
      }

      // If token belongs to an authenticated non-admin role (e.g. retailer, customer, draw_operator)
      const tokenRole = (decoded.role || '').toLowerCase();
      if (tokenRole === 'retailer' || tokenRole === 'customer' || tokenRole === 'user' || tokenRole === 'draw_operator') {
        return res.status(403).json({
          success: false,
          code: 'FORBIDDEN',
          error: "Forbidden: Admin access required",
          message: "Forbidden: Admin access required"
        });
      }

      // Otherwise verify hierarchy_users
      const [rows]: any = await pool.query(
        `SELECT id, role, parent_id, name, full_name, email, phone, address, pin_code, status, path, created_at, updated_at 
         FROM hierarchy_users 
         WHERE id = ?`,
        [decoded.id]
      );

      if (rows.length === 0) {
        return res.status(401).json({
          success: false,
          code: 'USER_NOT_FOUND',
          error: 'Unauthorized: User not found',
          message: "User not found"
        });
      }

      const user = rows[0];
      if (user.status !== 'Active') {
        return res.status(403).json({
          success: false,
          code: 'ACCOUNT_INACTIVE',
          error: 'Forbidden: Account is not active',
          message: "Account is not active"
        });
      }

      req.hierarchyUser = user;
      next();
    } catch (err: any) {
      if (err?.name === 'TokenExpiredError') {
        return res.status(401).json({
          success: false,
          code: 'TOKEN_EXPIRED',
          error: 'Unauthorized: Token has expired',
          message: "Your session has expired. Please log in again."
        });
      }
      return res.status(401).json({
        success: false,
        code: 'INVALID_TOKEN',
        error: 'Unauthorized: Invalid or malformed token',
        message: "Invalid or expired token"
      });
    }
  };
}

/**
 * Middleware Factory: Require Hierarchy Role
 */
export function requireHierarchyRoles(allowedRoles: Array<'ZSM' | 'RSM' | 'ASM' | 'BSM'>) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.hierarchyUser) {
      return res.status(401).json({ success: false, message: "Unauthenticated" });
    }

    // Admin has superuser authority across all hierarchy roles
    if (req.hierarchyUser.role === 'ADMIN') {
      return next();
    }

    if (allowedRoles.includes(req.hierarchyUser.role as any)) {
      return next();
    }

    return res.status(403).json({
      success: false,
      message: `Forbidden: Action requires role [${allowedRoles.join(', ')}]. Current role is ${req.hierarchyUser.role}.`
    });
  };
}

/**
 * IDOR Verification Helper
 * Verifies that targetId exists and is a descendant of callerUser.
 */
export async function verifyHierarchyOwnership(
  pool: any,
  targetId: number,
  caller: HierarchyUser
): Promise<{ allowed: boolean; status?: number; message?: string; target?: any }> {
  if (caller.role === 'ADMIN') {
    const [rows]: any = await pool.query(
      `SELECT id, role, parent_id, name, full_name, email, phone, address, pin_code, status, path, created_at, updated_at 
       FROM hierarchy_users WHERE id = ?`,
      [targetId]
    );
    if (rows.length === 0) return { allowed: false, status: 404, message: "Target hierarchy user not found" };
    return { allowed: true, target: rows[0] };
  }

  // Caller accessing own profile
  if (caller.id === targetId) {
    return { allowed: true, target: caller };
  }

  // Query target user
  const [rows]: any = await pool.query(
    `SELECT id, role, parent_id, name, full_name, email, phone, address, pin_code, status, path, created_at, updated_at 
     FROM hierarchy_users WHERE id = ?`,
    [targetId]
  );

  if (rows.length === 0) {
    return { allowed: false, status: 404, message: "Target hierarchy user not found" };
  }

  const target = rows[0];

  // Target must be a descendant of caller (delimiter safe)
  if (!isDescendantPath(target.path, caller.path)) {
    return {
      allowed: false,
      status: 403,
      message: "Access denied: Entity is outside your operational territory"
    };
  }

  return { allowed: true, target };
}

/**
 * Generate a cryptographically signed, stateless token for BSM shop registration.
 * Valid for 30 days. Contains zero sensitive BSM information.
 */
export function generateBsmRegistrationToken(bsmId: number): string {
  return jwt.sign(
    { bsmId: Number(bsmId), purpose: 'shop_registration' },
    JWT_SECRET,
    { expiresIn: '30d' }
  );
}

/**
 * Verify a BSM registration token.
 * Validates cryptographic signature, expiry, and payload claims.
 */
export function verifyBsmRegistrationToken(token: string): { valid: boolean; bsmId?: number; error?: string } {
  if (!token || typeof token !== 'string') {
    return { valid: false, error: 'Registration reference is required' };
  }

  try {
    const decoded: any = jwt.verify(token, JWT_SECRET);
    if (!decoded || !decoded.bsmId || decoded.purpose !== 'shop_registration') {
      return { valid: false, error: 'Invalid registration reference' };
    }
    const bsmId = parseInt(decoded.bsmId, 10);
    if (isNaN(bsmId) || bsmId <= 0) {
      return { valid: false, error: 'Invalid registration reference' };
    }
    return { valid: true, bsmId };
  } catch (err: any) {
    if (err.name === 'TokenExpiredError') {
      return { valid: false, error: 'This registration link is no longer valid' };
    }
    return { valid: false, error: 'Invalid shop registration link.' };
  }
}
