/**
 * Retailer portal: coupons issued by the logged-in retailer (server-side search + pagination).
 * The retailer id always comes from the verified token (caller), never from the request.
 */
import { buildRetailerSearchClause, normalizeRetailerSearch } from './retailerSearch';

export interface RetailerIssuedCouponRow {
  date: string | Date | null;
  customer_id: number;
  customer_name: string;
  customer_mobile: string;
  loan_number: string | null;
  amount: number | null;
  coupon_id: string;
  coupon_serial: string | null;
  location_id: number | null;
  location_name: string | null;
  invoice_id: number | null;
}

export async function listRetailerIssuedCoupons(
  pool: any,
  options: { retailerId: number; page?: unknown; limit?: unknown; search?: unknown }
) {
  const retailerId = Number(options.retailerId);
  if (!Number.isInteger(retailerId) || retailerId <= 0) throw new Error('retailerId required');
  const page = Math.max(1, parseInt(String(options.page ?? '1'), 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(String(options.limit ?? '20'), 10) || 20));
  const offset = (page - 1) * limit;

  const term = normalizeRetailerSearch(options.search);
  const search = buildRetailerSearchClause(term, {
    text: ['c.name', 'cc.loan_number', 'cp.id', 'cp.serial_no'],
    mobile: ['c.mobile'],
  });

  const from = `
    FROM customer_coupons cc
    JOIN customers c ON cc.customer_id = c.id
    JOIN coupons cp ON cc.coupon_id = cp.id
    LEFT JOIN locations l ON l.id = cp.location_id
   WHERE cp.retailer_id = ?${search.sql}`;
  const params = [retailerId, ...search.params];

  const [[countRow]]: any = await pool.query(`SELECT COUNT(*) AS n ${from}`, params);
  const total = Number(countRow?.n || 0);
  const [rows]: any = await pool.query(
    `SELECT
        cc.assigned_at AS date,
        c.id AS customer_id,
        c.name AS customer_name,
        c.mobile AS customer_mobile,
        cc.loan_number,
        cc.amount,
        cp.id AS coupon_id,
        cp.serial_no AS coupon_serial,
        cp.location_id,
        l.location_name,
        cp.invoice_id
      ${from}
      ORDER BY cc.assigned_at DESC, cc.id DESC
      LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  return {
    rows: rows as RetailerIssuedCouponRow[],
    search: term ? term.text : '',
    pagination: { page, limit, total, total_pages: total > 0 ? Math.ceil(total / limit) : 1 },
  };
}
