/**
 * Phone Number Security and Audit Service
 * 
 * Strict authorization and audit logging for phone number modifications.
 * Phone numbers serve as primary login identifiers across:
 * - Retailers (contact_no)
 * - Hierarchy Managers: ZSM, RSM, ASM, BSM (phone)
 * - Administrators (mobile)
 * 
 * Regular users (Retailers, BSM, ASM, RSM, ZSM) are strictly forbidden
 * from updating phone numbers. Only explicitly authorized Super Admins
 * may change registered phone numbers with a mandatory reason.
 */

import { sanitizeMobileInput, isValidIndianMobile } from '../utils/mobileValidation';

export type TargetAccountType = 'RETAILER' | 'HIERARCHY_USER' | 'ADMIN';

export interface PhoneChangeAuditEntry {
  target_type: TargetAccountType;
  target_id: number;
  target_name?: string | null;
  previous_phone: string;
  new_phone: string;
  changed_by_type: 'ADMIN';
  changed_by_id: number;
  changed_by_name?: string | null;
  reason: string;
}

export interface AdminUpdatePhonePayload {
  target_type: TargetAccountType;
  target_id: number;
  new_phone: string;
  confirm_phone?: string;
  reason: string;
}

export interface AdminUpdatePhoneResult {
  success: boolean;
  statusCode: number;
  message: string;
  auditId?: number;
  data?: {
    target_type: TargetAccountType;
    target_id: number;
    target_name: string;
    previous_phone: string;
    new_phone: string;
    reason: string;
    updated_at: string;
  };
}

/**
 * Initializes the phone_change_audits table if not already present.
 */
export async function initPhoneSecurityTables(pool: any): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS phone_change_audits (
      id INT AUTO_INCREMENT PRIMARY KEY,
      target_type ENUM('RETAILER', 'HIERARCHY_USER', 'ADMIN') NOT NULL,
      target_id INT NOT NULL,
      target_name VARCHAR(255) NULL,
      previous_phone VARCHAR(20) NOT NULL,
      new_phone VARCHAR(20) NOT NULL,
      changed_by_type ENUM('ADMIN') NOT NULL DEFAULT 'ADMIN',
      changed_by_id INT NOT NULL,
      changed_by_name VARCHAR(255) NULL,
      reason VARCHAR(500) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_target (target_type, target_id),
      INDEX idx_created_at (created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);
}

/**
 * Records an authorized phone number change in phone_change_audits.
 */
export async function recordPhoneChangeAudit(
  connectionOrPool: any,
  entry: PhoneChangeAuditEntry
): Promise<number> {
  const [res]: any = await connectionOrPool.query(
    `INSERT INTO phone_change_audits 
      (target_type, target_id, target_name, previous_phone, new_phone, changed_by_type, changed_by_id, changed_by_name, reason)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      entry.target_type,
      entry.target_id,
      entry.target_name || null,
      entry.previous_phone,
      entry.new_phone,
      'ADMIN',
      entry.changed_by_id,
      entry.changed_by_name || 'Admin',
      entry.reason.trim()
    ]
  );
  return res.insertId;
}

/**
 * Centrally executes an authorized, verified phone number change by an Administrator.
 * Performs format validation, confirmation matching, uniqueness checks, atomic DB update,
 * and immutable audit logging.
 */
export async function adminUpdatePhoneNumber(
  pool: any,
  adminUser: { id: number; role?: string; username?: string; name?: string },
  payload: AdminUpdatePhonePayload
): Promise<AdminUpdatePhoneResult> {
  // 1. Enforce Administrator role
  const role = (adminUser.role || '').toUpperCase();
  if (role !== 'ADMIN') {
    return {
      success: false,
      statusCode: 403,
      message: "Forbidden: Only an authorized Administrator can change registered phone numbers."
    };
  }

  // 2. Validate payload presence
  if (!payload || typeof payload !== 'object') {
    return { success: false, statusCode: 400, message: "Invalid request payload." };
  }

  const { target_type, target_id, new_phone, confirm_phone, reason } = payload;

  if (!target_type || !['RETAILER', 'HIERARCHY_USER', 'ADMIN'].includes(target_type)) {
    return {
      success: false,
      statusCode: 400,
      message: "Invalid target_type. Must be RETAILER, HIERARCHY_USER, or ADMIN."
    };
  }

  const targetIdNum = parseInt(String(target_id), 10);
  if (isNaN(targetIdNum) || targetIdNum <= 0) {
    return { success: false, statusCode: 400, message: "Valid target_id is required." };
  }

  // 3. Format validation
  const cleanNewPhone = sanitizeMobileInput(String(new_phone || ''));
  if (!cleanNewPhone || !isValidIndianMobile(cleanNewPhone)) {
    return {
      success: false,
      statusCode: 400,
      message: "New phone number must be a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9."
    };
  }

  // Optional confirmation check
  if (confirm_phone !== undefined) {
    const cleanConfirm = sanitizeMobileInput(String(confirm_phone || ''));
    if (cleanNewPhone !== cleanConfirm) {
      return {
        success: false,
        statusCode: 400,
        message: "New phone number and Confirm phone number do not match."
      };
    }
  }

  // 4. Mandatory reason justification
  const cleanReason = (reason || '').trim();
  if (!cleanReason || cleanReason.length < 5) {
    return {
      success: false,
      statusCode: 400,
      message: "A mandatory justification reason (at least 5 characters) is required for audit compliance."
    };
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    let previousPhone = '';
    let targetName = '';

    if (target_type === 'RETAILER') {
      const [rows]: any = await conn.query(
        "SELECT id, shop_name, owner_name, contact_no FROM retailers WHERE id = ? FOR UPDATE",
        [targetIdNum]
      );
      if (rows.length === 0) {
        await conn.rollback();
        return { success: false, statusCode: 404, message: "Retailer shop not found." };
      }
      previousPhone = String(rows[0].contact_no || '').trim();
      targetName = rows[0].shop_name || rows[0].owner_name || `Retailer #${targetIdNum}`;

      if (previousPhone === cleanNewPhone) {
        await conn.rollback();
        return {
          success: false,
          statusCode: 400,
          message: "New phone number is identical to the currently registered phone number."
        };
      }

      // Uniqueness check in retailers table
      const [duplicate]: any = await conn.query(
        "SELECT id FROM retailers WHERE contact_no = ? AND id != ?",
        [cleanNewPhone, targetIdNum]
      );
      if (duplicate.length > 0) {
        await conn.rollback();
        return {
          success: false,
          statusCode: 409,
          message: "This mobile number is already registered by another retailer."
        };
      }

      // Update retailer contact_no
      await conn.query(
        "UPDATE retailers SET contact_no = ? WHERE id = ?",
        [cleanNewPhone, targetIdNum]
      );

    } else if (target_type === 'HIERARCHY_USER') {
      const [rows]: any = await conn.query(
        "SELECT id, name, full_name, phone, role FROM hierarchy_users WHERE id = ? FOR UPDATE",
        [targetIdNum]
      );
      if (rows.length === 0) {
        await conn.rollback();
        return { success: false, statusCode: 404, message: "Hierarchy user not found." };
      }
      previousPhone = String(rows[0].phone || '').trim();
      targetName = `${rows[0].name} (${rows[0].full_name || rows[0].role})`;

      if (previousPhone === cleanNewPhone) {
        await conn.rollback();
        return {
          success: false,
          statusCode: 400,
          message: "New phone number is identical to the currently registered phone number."
        };
      }

      // Uniqueness check in hierarchy_users table
      const [duplicate]: any = await conn.query(
        "SELECT id FROM hierarchy_users WHERE phone = ? AND id != ?",
        [cleanNewPhone, targetIdNum]
      );
      if (duplicate.length > 0) {
        await conn.rollback();
        return {
          success: false,
          statusCode: 409,
          message: "This mobile number is already registered by another hierarchy manager."
        };
      }

      // Update hierarchy user phone
      await conn.query(
        "UPDATE hierarchy_users SET phone = ?, updated_at = NOW() WHERE id = ?",
        [cleanNewPhone, targetIdNum]
      );

    } else if (target_type === 'ADMIN') {
      const [rows]: any = await conn.query(
        "SELECT id, name, username, mobile FROM admins WHERE id = ? FOR UPDATE",
        [targetIdNum]
      );
      if (rows.length === 0) {
        await conn.rollback();
        return { success: false, statusCode: 404, message: "Administrator account not found." };
      }
      previousPhone = String(rows[0].mobile || '').trim();
      targetName = rows[0].name || rows[0].username || `Admin #${targetIdNum}`;

      if (previousPhone === cleanNewPhone) {
        await conn.rollback();
        return {
          success: false,
          statusCode: 400,
          message: "New phone number is identical to the currently registered mobile number."
        };
      }

      // Uniqueness check in admins table
      const [duplicate]: any = await conn.query(
        "SELECT id FROM admins WHERE mobile = ? AND id != ?",
        [cleanNewPhone, targetIdNum]
      );
      if (duplicate.length > 0) {
        await conn.rollback();
        return {
          success: false,
          statusCode: 409,
          message: "This mobile number is already registered by another administrator."
        };
      }

      // Update admin mobile
      await conn.query(
        "UPDATE admins SET mobile = ? WHERE id = ?",
        [cleanNewPhone, targetIdNum]
      );
    }

    // 5. Log audit record
    const auditId = await recordPhoneChangeAudit(conn, {
      target_type,
      target_id: targetIdNum,
      target_name: targetName,
      previous_phone: previousPhone,
      new_phone: cleanNewPhone,
      changed_by_type: 'ADMIN',
      changed_by_id: adminUser.id,
      changed_by_name: adminUser.name || adminUser.username || 'Admin',
      reason: cleanReason
    });

    await conn.commit();

    return {
      success: true,
      statusCode: 200,
      message: `Phone number updated successfully from ${previousPhone} to ${cleanNewPhone}.`,
      auditId,
      data: {
        target_type,
        target_id: targetIdNum,
        target_name: targetName,
        previous_phone: previousPhone,
        new_phone: cleanNewPhone,
        reason: cleanReason,
        updated_at: new Date().toISOString()
      }
    };
  } catch (err: any) {
    await conn.rollback();
    console.error('[PhoneSecurity] Error during admin phone change:', err);
    return {
      success: false,
      statusCode: 500,
      message: err.message || "Internal server error updating phone number."
    };
  } finally {
    conn.release();
  }
}

/**
 * Retrieves paginated phone change audit records for Administrator review.
 */
export async function getPhoneChangeAudits(
  pool: any,
  query: { page?: number; limit?: number; target_type?: string; search?: string } = {}
) {
  const page = Math.max(1, parseInt(String(query.page || 1), 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(String(query.limit || 20), 10) || 20));
  const offset = (page - 1) * limit;

  const whereClauses: string[] = [];
  const params: any[] = [];

  if (query.target_type && ['RETAILER', 'HIERARCHY_USER', 'ADMIN'].includes(query.target_type.toUpperCase())) {
    whereClauses.push("target_type = ?");
    params.push(query.target_type.toUpperCase());
  }

  if (query.search && query.search.trim()) {
    const s = `%${query.search.trim()}%`;
    whereClauses.push("(target_name LIKE ? OR previous_phone LIKE ? OR new_phone LIKE ? OR reason LIKE ?)");
    params.push(s, s, s, s);
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

  const [countRows]: any = await pool.query(
    `SELECT COUNT(*) as total FROM phone_change_audits ${whereSql}`,
    params
  );
  const total = Number(countRows[0]?.total || 0);

  const [rows]: any = await pool.query(
    `SELECT id, target_type, target_id, target_name, previous_phone, new_phone,
            changed_by_type, changed_by_id, changed_by_name, reason, created_at
     FROM phone_change_audits
     ${whereSql}
     ORDER BY created_at DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  return {
    success: true,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit) || 1,
    audits: rows
  };
}
