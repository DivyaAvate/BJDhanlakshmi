/**
 * BSM-wise Retailer Registration & Revenue Report Endpoints
 * 
 * Secure, authenticated Admin-only routes for:
 * 1. GET /api/admin/reports/bsm-retailer-registrations
 * 2. GET /api/admin/reports/bsm-retailer-registrations/details
 * 3. GET /api/admin/reports/bsm-retailer-registrations/export
 */

import { Express, Request, Response } from 'express';
import { authenticateToken } from '../authMiddleware';
import {
  getBsmRetailerRegistrationReport,
  getBsmRetailerDetails,
  generateBsmRetailerExportCsv,
  BsmReportQuery
} from './bsmRetailerReportService';
import { levelLabel } from '../../utils/levelLabels';

/**
 * Sanitizes and validates query parameters for the BSM retailer report.
 */
function sanitizeReportQuery(query: any): { validated: BsmReportQuery; error?: string } {
  const result: BsmReportQuery = {};

  // Preset
  const validPresets = ['today', 'yesterday', 'last_7_days', 'last_30_days', 'custom', 'all'];
  if (query.preset) {
    const p = String(query.preset).toLowerCase().trim();
    if (!validPresets.includes(p)) {
      return { validated: {}, error: `Invalid date preset '${query.preset}'. Allowed: ${validPresets.join(', ')}` };
    }
    result.preset = p;
  } else {
    result.preset = 'last_30_days';
  }

  // Custom date validation
  if (result.preset === 'custom') {
    const start = typeof query.startDate === 'string' ? query.startDate.trim() : '';
    const end = typeof query.endDate === 'string' ? query.endDate.trim() : '';

    if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) {
      return { validated: {}, error: 'Invalid startDate format. Expected YYYY-MM-DD.' };
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(end)) {
      return { validated: {}, error: 'Invalid endDate format. Expected YYYY-MM-DD.' };
    }
    if (start > end) {
      return { validated: {}, error: 'startDate cannot be after endDate.' };
    }
    result.startDate = start;
    result.endDate = end;
  }

  // BSM ID
  if (query.bsm_id !== undefined && query.bsm_id !== null && String(query.bsm_id).trim() !== '') {
    const bStr = String(query.bsm_id).trim();
    if (bStr.toUpperCase() !== 'ALL') {
      const bId = parseInt(bStr, 10);
      if (isNaN(bId) || bId <= 0) {
        return { validated: {}, error: 'Invalid bsm_id parameter. Must be a positive integer or ALL.' };
      }
      result.bsm_id = bId;
    } else {
      result.bsm_id = 'ALL';
    }
  }

  // ZSM ID (Diamond Scope)
  if (query.zsm_id !== undefined && query.zsm_id !== null && String(query.zsm_id).trim() !== '') {
    const zStr = String(query.zsm_id).trim();
    if (zStr.toUpperCase() !== 'ALL') {
      const zId = parseInt(zStr, 10);
      if (isNaN(zId) || zId <= 0) {
        return { validated: {}, error: 'Invalid zsm_id parameter. Must be a positive integer or ALL.' };
      }
      result.zsm_id = zId;
    } else {
      result.zsm_id = 'ALL';
    }
  }

  // Status filter: all, registered (with_registrations), zero (no_registrations)
  const validStatuses = ['all', 'registered', 'with_registrations', 'no_registrations', 'zero'];
  if (query.status !== undefined && query.status !== null && String(query.status).trim() !== '') {
    const s = String(query.status).toLowerCase().trim();
    if (!validStatuses.includes(s)) {
      return { validated: {}, error: `Invalid status parameter '${query.status}'. Allowed: all, registered, zero, with_registrations, no_registrations` };
    }
    result.status = (s === 'with_registrations') ? 'registered' : ((s === 'no_registrations') ? 'zero' : s);
  } else {
    result.status = 'all';
  }

  // Search
  if (query.search && typeof query.search === 'string') {
    result.search = query.search.trim().slice(0, 100);
  }

  // Sort
  const allowedSortBy = ['retailers', 'package_value', 'collected', 'bsm_name', 'date', 'status'];
  if (query.sortBy && typeof query.sortBy === 'string') {
    const sb = query.sortBy.toLowerCase().trim();
    result.sortBy = allowedSortBy.includes(sb) ? sb : 'retailers';
  } else {
    result.sortBy = 'retailers';
  }

  const allowedSortOrder = ['ASC', 'DESC'];
  if (query.sortOrder && typeof query.sortOrder === 'string') {
    const so = query.sortOrder.toUpperCase().trim();
    result.sortOrder = allowedSortOrder.includes(so) ? so : 'DESC';
  } else {
    result.sortOrder = 'DESC';
  }

  // Pagination
  if (query.page !== undefined) {
    const p = parseInt(String(query.page), 10);
    result.page = !isNaN(p) && p > 0 ? p : 1;
  }
  if (query.limit !== undefined) {
    const l = parseInt(String(query.limit), 10);
    result.limit = !isNaN(l) && l > 0 && l <= 100 ? l : 20;
  }

  return { validated: result };
}

export function setupBsmRetailerReportRoutes(app: Express, pool: any) {
  /**
   * GET /api/admin/reports/bsm-retailer-registrations
   * Returns BSM-wise summary report with KPI totals.
   * Access: Super Admin only (enforced by authenticateToken).
   */
  app.get('/api/admin/reports/bsm-retailer-registrations', authenticateToken, async (req: Request, res: Response) => {
    try {
      const { validated, error } = sanitizeReportQuery(req.query);
      if (error) {
        return res.status(400).json({
          success: false,
          error,
          message: error
        });
      }

      const data = await getBsmRetailerRegistrationReport(pool, validated, (req as any).user);
      return res.json(data);
    } catch (err: any) {
      console.error("Error generating BSM retailer registration report:", err);
      return res.status(500).json({
        success: false,
        error: `Internal server error while generating ${levelLabel('BSM')} retailer registration report.`,
        message: err.message
      });
    }
  });

  /**
   * GET /api/admin/reports/bsm-retailer-registrations/details
   * Returns paginated retailer details for a given BSM and date range.
   * Access: Super Admin only.
   */
  app.get('/api/admin/reports/bsm-retailer-registrations/details', authenticateToken, async (req: Request, res: Response) => {
    try {
      const { validated, error } = sanitizeReportQuery(req.query);
      if (error) {
        return res.status(400).json({
          success: false,
          error,
          message: error
        });
      }

      const data = await getBsmRetailerDetails(pool, validated, (req as any).user);
      return res.json(data);
    } catch (err: any) {
      console.error("Error fetching BSM retailer details:", err);
      return res.status(500).json({
        success: false,
        error: `Internal server error while retrieving ${levelLabel('BSM')} retailer details.`,
        message: err.message
      });
    }
  });

  /**
   * GET /api/admin/reports/bsm-retailer-registrations/export
   * Generates and downloads RFC-4180 compliant CSV with UTF-8 BOM.
   * Query params:
   *   - type: 'summary' | 'details' (default: 'summary')
   *   - preset, startDate, endDate, bsm_id, search, zsm_id
   * Access: Super Admin only.
   */
  app.get('/api/admin/reports/bsm-retailer-registrations/export', authenticateToken, async (req: Request, res: Response) => {
    try {
      const { validated, error } = sanitizeReportQuery(req.query);
      if (error) {
        return res.status(400).json({
          success: false,
          error,
          message: error
        });
      }

      const type = (req.query.type === 'details') ? 'details' : 'summary';
      const { filename, csv } = await generateBsmRetailerExportCsv(pool, validated, type);

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      return res.status(200).send(csv);
    } catch (err: any) {
      console.error("Error exporting BSM retailer report CSV:", err);
      return res.status(500).json({
        success: false,
        error: "Failed to export report CSV.",
        message: err.message
      });
    }
  });
}
