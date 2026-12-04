/**
 * Admin Reports API Client Service
 * 
 * Provides client-side methods to interact with Admin Report endpoints:
 * - BSM-wise Retailer Registration & Revenue Report
 * - Retailer Details
 * - Export Summary & Details (CSV)
 */

import { getActiveSession } from '../utils/authSession';
import { levelLabel } from '../utils/levelLabels';

export type BsmRegistrationStatusFilter = 'all' | 'registered' | 'zero';

export interface BsmReportFilterParams {
  preset?: string;
  startDate?: string;
  endDate?: string;
  bsm_id?: string | number;
  search?: string;
  zsm_id?: string | number;
  status?: BsmRegistrationStatusFilter;
  sortBy?: 'retailers' | 'package_value' | 'collected' | 'bsm_name' | 'date' | 'status';
  sortOrder?: 'ASC' | 'DESC';
  page?: number;
  limit?: number;
}

export interface BsmSummaryRow {
  bsm_id: number;
  bsm_code: string;
  bsm_name: string;
  bsm_phone: string;
  assigned_territory: string;
  total_retailers: number;
  total_package_value: string;
  total_amount_collected: string;
  raw_total_package_value?: string;
  raw_total_amount_collected?: string;
  is_revenue_adjusted?: boolean;
  adjustment_factor?: number;
  reduction_percentage?: number;
  first_registration_date: string | null;
  last_registration_date: string | null;
  date_range_display: string;
  registration_status: 'Registered' | 'No Registrations';
  status?: 'Registered' | 'No Registrations';
}

export interface BsmFilterOption {
  id: number;
  code: string;
  name: string;
  phone: string;
  displayName: string;
}

export interface BsmReportSummaryKPIs {
  totalBsms: number;
  bsmsWithRegistrations: number;
  bsmsNoRegistrations: number;
  totalBsmsWithRegistrations?: number;
  totalBsmsZeroRegistrations?: number;
  totalRetailers: number;
  totalPackageValue: string;
  totalAmountCollected: string;
  rawTotalPackageValue?: string;
  rawTotalAmountCollected?: string;
  is_revenue_adjusted?: boolean;
  adjustment_factor?: number;
  reduction_percentage?: number;
}

export interface BsmRetailerRegistrationReportResponse {
  success: boolean;
  dateRange: {
    preset: string;
    startDate: string | null;
    endDate: string | null;
    label: string;
  };
  summary: BsmReportSummaryKPIs;
  statusFilter?: string;
  bsmList: BsmFilterOption[];
  bsms: BsmSummaryRow[];
  generatedAt: string;
  message?: string;
}

export interface RetailerDetailRow {
  id: number;
  retailer_code: string;
  shop_name: string;
  owner_name: string;
  contact_no: string;
  location_name: string;
  package_name: string;
  package_base_price: string;
  package_gst_amount: string;
  package_price: string;
  actual_amount_paid: string;
  raw_package_price?: string;
  raw_actual_amount_paid?: string;
  is_revenue_adjusted?: boolean;
  adjustment_factor?: number;
  reduction_percentage?: number;
  payment_status: string;
  payment_method: string;
  payment_reference: string;
  registration_date: string;
  registration_date_display: string;
  bsm_id: number;
  bsm_code: string;
  bsm_name: string;
  bsm_phone: string;
}

export interface BsmRetailerDetailsResponse {
  success: boolean;
  bsm: {
    id: number;
    bsm_code: string;
    bsm_name: string;
    bsm_phone: string;
    assigned_territory: string;
  } | null;
  dateRange: {
    preset: string;
    startDate: string | null;
    endDate: string | null;
    label: string;
  };
  retailers: RetailerDetailRow[];
  financials: {
    totalCount: number;
    totalPackageValue: string;
    totalCollectedAmount: string;
    rawTotalPackageValue?: string;
    rawTotalCollectedAmount?: string;
    is_revenue_adjusted?: boolean;
    adjustment_factor?: number;
    reduction_percentage?: number;
  };
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  message?: string;
}

function getAdminAuthHeaders(): Record<string, string> {
  const session = getActiveSession('ADMIN');
  const token = session.token || sessionStorage.getItem('admin_token') || localStorage.getItem('token') || localStorage.getItem('adminToken') || '';
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function buildQueryString(params: Record<string, any>): string {
  const query = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      query.append(key, String(val).trim());
    }
  }
  const qs = query.toString();
  return qs ? `?${qs}` : '';
}

/**
 * Fetch BSM-wise Retailer Registration & Revenue Summary Report.
 */
export async function fetchBsmRetailerRegistrationReport(
  params: BsmReportFilterParams = {}
): Promise<BsmRetailerRegistrationReportResponse> {
  const qs = buildQueryString(params);
  const response = await fetch(`/api/admin/reports/bsm-retailer-registrations${qs}`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...getAdminAuthHeaders(),
    },
  });

  const data = await response.json();
  if (!response.ok || !data.success) {
    throw new Error(data.message || data.error || `Failed to fetch ${levelLabel('BSM')} retailer registration report`);
  }
  return data;
}

/**
 * Fetch paginated retailer details for a specific BSM and date range.
 */
export async function fetchBsmRetailerDetails(
  params: BsmReportFilterParams = {}
): Promise<BsmRetailerDetailsResponse> {
  const qs = buildQueryString(params);
  const response = await fetch(`/api/admin/reports/bsm-retailer-registrations/details${qs}`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...getAdminAuthHeaders(),
    },
  });

  const data = await response.json();
  if (!response.ok || !data.success) {
    throw new Error(data.message || data.error || 'Failed to fetch retailer details');
  }
  return data;
}

/**
 * Download CSV export (Summary or Details).
 */
export async function downloadBsmRetailerReportCsv(
  params: BsmReportFilterParams = {},
  type: 'summary' | 'details' = 'summary'
): Promise<void> {
  const qs = buildQueryString({ ...params, type });
  const response = await fetch(`/api/admin/reports/bsm-retailer-registrations/export${qs}`, {
    method: 'GET',
    headers: {
      ...getAdminAuthHeaders(),
    },
  });

  if (!response.ok) {
    const errorText = await response.text();
    let msg = 'Failed to download export';
    try {
      const parsed = JSON.parse(errorText);
      msg = parsed.message || parsed.error || msg;
    } catch {
      msg = errorText || msg;
    }
    throw new Error(msg);
  }

  // Extract filename from Content-Disposition header if available
  const disposition = response.headers.get('content-disposition');
  let filename = type === 'summary' ? 'BSM_Retailer_Summary.csv' : 'Retailer_Details.csv';
  if (disposition && disposition.includes('filename=')) {
    const match = disposition.match(/filename="?([^"]+)"?/);
    if (match && match[1]) {
      filename = match[1];
    }
  }

  const blob = await response.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.URL.revokeObjectURL(url);
}

/**
 * Formats a currency amount compactly in Indian numbering format (e.g. ₹1.71 Cr, ₹12.50 L, ₹8,850).
 */
export function formatIndianCurrencyCompact(amount: number | string): string {
  const num = typeof amount === 'string' ? parseFloat(amount) : Number(amount);
  if (isNaN(num) || num === 0) return '₹0';
  const abs = Math.abs(num);
  const sign = num < 0 ? '-' : '';

  if (abs >= 10000000) {
    const cr = abs / 10000000;
    return `${sign}₹${cr % 1 === 0 ? cr.toFixed(0) : cr.toFixed(2)} Cr`;
  }
  if (abs >= 100000) {
    const lk = abs / 100000;
    return `${sign}₹${lk % 1 === 0 ? lk.toFixed(0) : lk.toFixed(2)} L`;
  }
  return `${sign}₹${abs.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

