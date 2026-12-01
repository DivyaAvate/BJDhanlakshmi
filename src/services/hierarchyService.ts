/**
 * Dhanlakshmi Mahaevents — Admin Hierarchy Management Service Layer
 * Phase H4.4 — Frontend Only API Client
 *
 * Centralizes all HTTP calls to H4.1, H4.2, and H4.3 backend endpoints.
 * Handles Bearer token injection, typed errors, and status validation.
 * Zero database or server logic modifications.
 */

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  message?: string;
  statusCode: number;
}

export interface Pagination {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ZsmUser {
  id: number;
  role: 'ZSM';
  parent_id: null;
  name: string;
  full_name?: string | null;
  email: string | null;
  phone: string | null;
  mobile?: string | null;
  address: string | null;
  pin_code: string | null;
  status: 'Active' | 'Inactive' | 'Suspended';
  path: string;
  created_at: string;
  updated_at: string;
  payment_mode?: 'MANUAL' | 'RAZORPAY' | 'BOTH' | 'NONE';
  manual_payment_enabled?: boolean | number;
  razorpay_enabled?: boolean | number;
  payment_settings_status?: 'Configured' | 'Partially Configured' | 'Not Configured';
}

export type ZsmPaymentMode = 'MANUAL' | 'RAZORPAY' | 'BOTH' | 'NONE';
export type ZsmPaymentConfigStatus = 'Configured' | 'Partially Configured' | 'Not Configured';

export interface ZsmPaymentSettingsItem {
  id: number;
  zsm_id: number;
  zsm_name: string;
  zsm_full_name?: string | null;
  zsm_phone?: string | null;
  zsm_email?: string | null;
  payment_mode: ZsmPaymentMode;
  manual_payment_enabled: boolean;
  qr_display_enabled: boolean;
  show_upi_id?: boolean;
  qr_image_path?: string | null;
  upi_id?: string | null;
  upi_uri?: string | null;
  beneficiary_name?: string | null;
  account_holder_name?: string | null;
  bank_name?: string | null;
  account_number?: string | null;
  ifsc_code?: string | null;
  branch_name?: string | null;
  account_type?: string | null;
  manual_payment_instructions?: string | null;
  razorpay_enabled: boolean;
  razorpay_key_id?: string | null;
  has_razorpay_secret: boolean;
  razorpay_secret_masked?: string | null;
  razorpay_webhook_secret?: string | null;
  domain_razorpay_configured?: boolean;
  configuration_status: ZsmPaymentConfigStatus;
  updated_at: string;
}

export interface HierarchyTreeNode {
  id: number;
  role: 'ZSM' | 'RSM' | 'ASM' | 'BSM' | 'SHOP' | 'CUSTOMER' | string;
  parent_id: number | null;
  name: string;
  full_name?: string | null;
  email?: string | null;
  phone?: string | null;
  status: 'Active' | 'Inactive' | 'Suspended' | string;
  path?: string;
  created_at: string;
  location_id?: number | null;
  location_name?: string | null;
  loan_numbers?: string | null;
  coupons_count?: number;
  customers_count?: number;
  children: HierarchyTreeNode[];
}

export interface HierarchyStats {
  zsm: number;
  rsm: number;
  asm: number;
  bsm: number;
  retail_shops: number;
  distinct_customers: number;
}

export interface HierarchyUserItem {
  id: number;
  role: 'ZSM' | 'RSM' | 'ASM' | 'BSM';
  parent_id: number | null;
  name: string;
  full_name?: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  pin_code: string | null;
  status: 'Active' | 'Inactive' | 'Suspended';
  path: string;
  created_at: string;
  updated_at: string;
  locations?: Array<{
    id: number;
    location_name: string;
    base_name?: string;
    display_order?: number;
  }>;
}

export interface RetailShopItem {
  id: number;
  shop_name: string;
  owner_name: string;
  contact_no: string;
  city: string;
  district: string;
  state: string;
  category: string;
  status: string;
  payment_status: string;
  bsm_id: number | null;
  created_at: string;
  bsm_name: string | null;
  bsm_phone: string | null;
  location_id?: number | null;
  location_name?: string | null;
  zsm_id?: number | null;
  zsm_name?: string | null;
  zsm_full_name?: string | null;
  zsm_phone?: string | null;
}

export interface ShopAssignmentAuditItem {
  id: number;
  retailer_id: number;
  previous_bsm_id: number | null;
  new_bsm_id: number | null;
  performed_by_type: string;
  performed_by_id: number;
  action: 'REGISTER' | 'ASSIGN' | 'REASSIGN' | 'UNASSIGN';
  created_at: string;
  previous_bsm_name: string | null;
  previous_bsm_phone: string | null;
  new_bsm_name: string | null;
  new_bsm_phone: string | null;
}

export interface ReportOverviewData {
  caller: {
    id: number;
    role: string;
    name: string;
    phone: string;
    status: string;
  };
  hierarchy: {
    direct_children: number;
    descendant_users: number;
    zsm: number;
    rsm: number;
    asm: number;
    bsm: number;
  };
  shops: {
    total: number;
    active: number;
    pending: number;
    inactive: number;
  };
  customers: {
    total: number;
  };
  coupons: {
    total: number;
    assigned: number;
    available: number;
    winners: number;
  };
  invoices: {
    total_invoices: number;
    total_revenue: string;
    paid_revenue: string;
    balance_revenue: string;
  };
}

export interface PerformanceItem {
  id: number;
  name: string;
  role: string;
  status: string;
  shops_count: number;
  active_shops_count: number;
  customers_count: number;
  coupons_count: number;
  invoices_count: number;
  revenue: string;
}

export interface ReportShopItem {
  id: number;
  retailer_ref_id: string;
  shop_name: string;
  owner_name: string;
  contact_no: string;
  email: string;
  address: string;
  city: string;
  state: string;
  district: string;
  taluka: string;
  pin: string;
  status: string;
  payment_status: string;
  event_fees: number;
  created_at: string;
  bsm_id: number | null;
  bsm_name: string | null;
  bsm_phone: string | null;
  coupon_count: number;
  issued_coupon_count?: number;
  issued_coupons?: number;
  issuedCoupons?: number;
  customer_count: number;
  invoice_count: number;
  total_revenue: number | string;
}

export interface ReportCustomerItem {
  id: number;
  name: string;
  mobile: string;
  is_disqualified: boolean;
  created_at: string;
  coupon_count: number;
  shop_names: string;
  shop_ids: number[];
  bsm_names: string;
  loan_numbers?: string | null;
  shopping_amount?: number | string;
}

export interface ReportCouponItem {
  id: number;
  serial_no: string;
  status: string;
  is_winner: boolean;
  expiry: string;
  created_at: string;
  loan_number?: string | null;
  shop: {
    id: number;
    name: string;
    owner_name: string;
  };
  bsm: {
    id: number;
    name: string;
  } | null;
  customer: {
    id: number;
    name: string;
    mobile: string;
    loan_number?: string | null;
  } | null;
}

export interface ReportInvoiceItem {
  id: number;
  invoice_no: string;
  date: string;
  qty: number;
  amount: number;
  total_amount: number;
  gst: number;
  grand_total: number;
  paid: number;
  balance: number;
  created_at: string;
  shop: {
    id: number;
    name: string;
    owner_name: string;
    contact_no: string;
  };
  bsm: {
    id: number;
    name: string;
  } | null;
}

export interface ReportBsmItem {
  id: number;
  role: 'BSM';
  name: string;
  phone: string;
  email: string | null;
  status: string;
  created_at: string;
  shops_count: number;
  active_shops_count: number;
  customers_count: number;
  coupons_count: number;
  invoices_count: number;
  revenue: string;
  total_revenue?: string;
}

function getAdminAuthToken(): string {
  return sessionStorage.getItem('admin_token') || localStorage.getItem('token') || localStorage.getItem('adminToken') || '';
}

/**
 * Standard HTTP helper with admin token injection.
 * Does not force window.location.href redirects to avoid duplicate navigation.
 */
async function request<T>(endpoint: string, options: RequestInit = {}): Promise<ApiResponse<T>> {
  const token = getAdminAuthToken();

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> || {}),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  // Inject active diamond scope header if set and not ALL
  try {
    const diamondScope = sessionStorage.getItem('dhanlakshmi_admin_diamond_scope') || localStorage.getItem('dhanlakshmi_admin_diamond_scope');
    if (diamondScope && diamondScope !== 'ALL' && !headers['X-Diamond-Scope']) {
      headers['X-Diamond-Scope'] = diamondScope;
    }
  } catch (e) {
    // Ignore storage errors in non-browser envs
  }

  try {
    const res = await fetch(endpoint, {
      ...options,
      headers,
    });

    let json: any = null;
    const contentType = res.headers.get('content-type');
    if (contentType && contentType.includes('application/json')) {
      json = await res.json();
    }

    if (!res.ok) {
      const message = json?.message || (res.status === 401 ? 'Authentication required' : res.status === 403 ? 'You do not have permission to perform this action' : `Server responded with status ${res.status}`);
      return {
        success: false,
        message,
        statusCode: res.status,
      };
    }

    return {
      success: true,
      data: json,
      statusCode: res.status,
    };
  } catch (err: any) {
    return {
      success: false,
      message: err.message || 'Network connection failed. Please check your connection.',
      statusCode: 0,
    };
  }
}

export const hierarchyService = {
  // ── Overview Report ──
  async getOverviewReport(params?: { user_id?: number | string; zsm_id?: number | string; range?: string; start_date?: string; end_date?: string }) {
    const query = new URLSearchParams();
    if (params?.zsm_id) query.set('zsm_id', String(params.zsm_id));
    if (params?.user_id) query.set('user_id', String(params.user_id));
    if (params?.range) query.set('range', params.range);
    if (params?.start_date) query.set('start_date', params.start_date);
    if (params?.end_date) query.set('end_date', params.end_date);

    const qs = query.toString() ? `?${query.toString()}` : '';
    const res = await request<{ success: boolean; overview: ReportOverviewData }>(`/api/admin/reports/overview${qs}`);
    if (res.success && res.data) {
      const raw: any = (res.data as any).overview || res.data;
      if (!raw.overview) {
        raw.overview = raw;
      }
    }
    return res;
  },

  // ── ZSM Management (H4.1) ──
  async getZsms(params?: { page?: number; limit?: number; search?: string; status?: string; sortBy?: string; sortOrder?: string; zsm_id?: number | string }) {
    const query = new URLSearchParams();
    if (params?.zsm_id) query.set('zsm_id', String(params.zsm_id));
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    if (params?.search) query.set('search', params.search);
    if (params?.status && params.status !== 'All') query.set('status', params.status);
    if (params?.sortBy) query.set('sortBy', params.sortBy);
    if (params?.sortOrder) query.set('sortOrder', params.sortOrder);

    const qs = query.toString() ? `?${query.toString()}` : '';
    return request<{ success: boolean; zsms: ZsmUser[]; pagination: Pagination }>(`/api/admin/zsm${qs}`);
  },

  async getZsmById(id: number | string) {
    return request<{ success: boolean; zsm: ZsmUser }>(`/api/admin/zsm/${id}`);
  },

  async createZsm(payload: {
    full_name: string;
    mobile?: string;
    phone?: string;
    email?: string | null;
    pin?: string;
    password?: string;
    name?: string;
    address?: string;
    pin_code?: string;
  }) {
    const body: any = {
      full_name: payload.full_name?.trim(),
      mobile: (payload.mobile || payload.phone || '').trim(),
      phone: (payload.mobile || payload.phone || '').trim(),
      pin: (payload.pin || payload.password || '').trim(),
    };
    if (payload.email && payload.email.trim()) body.email = payload.email.trim();
    if (payload.name?.trim()) body.name = payload.name.trim();
    if (payload.address?.trim()) body.address = payload.address.trim();
    if (payload.pin_code?.trim()) body.pin_code = payload.pin_code.trim();

    return request<{ success: boolean; message: string; user: ZsmUser }>('/api/admin/zsm', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  async updateZsm(id: number | string, payload: { full_name?: string; name?: string; phone?: string; mobile?: string; email?: string; address?: string; pin_code?: string }) {
    // Password updates are NOT part of this endpoint. Only supported profile fields.
    const body: any = {};
    if (payload.full_name !== undefined) body.full_name = payload.full_name.trim();
    if (payload.name !== undefined) body.name = payload.name.trim();
    if (payload.mobile !== undefined) body.phone = payload.mobile.trim();
    if (payload.phone !== undefined) body.phone = payload.phone.trim();
    if (payload.email !== undefined) body.email = payload.email.trim();
    if (payload.address !== undefined) body.address = payload.address.trim();
    if (payload.pin_code !== undefined) body.pin_code = payload.pin_code.trim();

    return request<{ success: boolean; message: string; zsm: ZsmUser }>(`/api/admin/zsm/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    });
  },

  async resetZsmPin(id: number | string, pin: string, confirmPin?: string) {
    return request<{ success: boolean; message: string; id: number }>(`/api/admin/zsm/${id}/pin`, {
      method: 'PUT',
      body: JSON.stringify({ pin: pin.trim(), confirmPin: (confirmPin || pin).trim() }),
    });
  },

  async getNextTierName(role: 'ZSM' | 'RSM' | 'ASM' | 'BSM') {
    return request<{ success: boolean; role: string; nextName: string }>(`/api/hierarchy/next-name?role=${role}`);
  },

  async updateZsmStatus(id: number | string, status: 'Active' | 'Inactive' | 'Suspended') {
    return request<{ success: boolean; message: string; id: number; status: string }>(`/api/admin/zsm/${id}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    });
  },

  // ── ZSM-Wise Payment Configuration (H4.1 / Payment Module) ──
  async getZsmPaymentSettingsList() {
    return request<{ success: boolean; settings: ZsmPaymentSettingsItem[]; zsms?: ZsmPaymentSettingsItem[]; items?: ZsmPaymentSettingsItem[] }>('/api/admin/zsm-payment-settings');
  },

  async getZsmPaymentSettings(zsmId: number | string) {
    return request<{ success: boolean; settings: ZsmPaymentSettingsItem; zsm?: ZsmPaymentSettingsItem }>(`/api/admin/zsm-payment-settings/${zsmId}`);
  },

  async updateZsmPaymentSettings(zsmId: number | string, data: Partial<ZsmPaymentSettingsItem> & { razorpay_key_secret?: string }) {
    return request<{ success: boolean; message: string; settings: ZsmPaymentSettingsItem }>(`/api/admin/zsm-payment-settings/${zsmId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  async uploadZsmQrCode(zsmId: number | string, file: File) {
    const token = getAdminAuthToken();
    const formData = new FormData();
    formData.append('file', file);
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    try {
      const res = await fetch(`/api/admin/zsm-payment-settings/${zsmId}/upload-qr`, {
        method: 'POST',
        headers,
        body: formData,
      });
      const data = await res.json();
      return {
        success: Boolean(res.ok && data.success),
        data,
        message: data.message || data.error,
        statusCode: res.status,
      };
    } catch (err: any) {
      return {
        success: false,
        message: err.message || 'Failed to upload QR image',
        statusCode: 0,
      };
    }
  },

  async removeZsmQrCode(zsmId: number | string) {
    return request<{ success: boolean; message: string }>(`/api/admin/zsm-payment-settings/${zsmId}/qr`, {
      method: 'DELETE',
    });
  },

  // ── Hierarchy Tree & Stats ──
  async getHierarchyTree() {
    return request<{ success: boolean; tree: HierarchyTreeNode[]; totalUsers: number }>('/api/admin/hierarchy/tree');
  },

  async getHierarchyStats() {
    return request<{ success: boolean; stats: HierarchyStats }>('/api/admin/hierarchy/stats');
  },

  async getHierarchyUsers(
    params?: { role?: string; status?: string; search?: string; page?: number; limit?: number; zsm_id?: number | string },
    options?: RequestInit
  ) {
    const query = new URLSearchParams();
    if (params?.zsm_id) query.set('zsm_id', String(params.zsm_id));
    if (params?.role) query.set('role', params.role);
    if (params?.status && params.status !== 'All') query.set('status', params.status);
    if (params?.search) query.set('search', params.search);
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));

    const qs = query.toString() ? `?${query.toString()}` : '';
    const requestOptions: RequestInit = { ...options };
    const customHeaders: Record<string, string> = {
      ...(requestOptions.headers as Record<string, string> || {}),
    };

    // When explicitly requesting ALL scope or querying for role === 'ZSM' without a specific zsm_id,
    // explicitly prevent inheriting the active Diamond scope from localStorage
    if (params?.zsm_id === 'ALL' || (params?.role === 'ZSM' && !params?.zsm_id)) {
      customHeaders['X-Diamond-Scope'] = 'ALL';
    }

    requestOptions.headers = customHeaders;
    return request<{ success: boolean; users: HierarchyUserItem[]; pagination: Pagination }>(
      `/api/admin/hierarchy/users${qs}`,
      requestOptions
    );
  },

  async getHierarchyUserById(id: number | string) {
    return request<{ success: boolean; user: HierarchyUserItem & { locations?: any[] } }>(`/api/hierarchy/users/${id}`);
  },

  async updateHierarchyUserStatus(id: number | string, status: 'Active' | 'Inactive' | 'Suspended') {
    return request<{ success: boolean; message: string; status: string }>(`/api/hierarchy/users/${id}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    });
  },

  async changeHierarchyUserPassword(id: number | string, pin: string, confirmPin?: string) {
    return request<{ success: boolean; message: string; data?: { id: number; role: string; name: string } }>(`/api/admin/hierarchy/users/${id}/password`, {
      method: 'PUT',
      body: JSON.stringify({
        pin: pin.trim(),
        confirmPin: (confirmPin || pin).trim()
      }),
    });
  },

  async changeHierarchyUserPin(id: number | string, pin: string, confirmPin?: string) {
    return this.changeHierarchyUserPassword(id, pin, confirmPin);
  },

  // ── Shop Assignment (H4.2) ──
  async getShops(params?: { page?: number; limit?: number; search?: string; status?: string; bsm_id?: number | string; zsm_id?: number | string; sortBy?: string; sortOrder?: string }) {
    const query = new URLSearchParams();
    if (params?.zsm_id) query.set('zsm_id', String(params.zsm_id));
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    if (params?.search) query.set('search', params.search);
    if (params?.status && params.status !== 'All') query.set('status', params.status);
    if (params?.bsm_id) query.set('bsm_id', String(params.bsm_id));
    if (params?.sortBy) query.set('sortBy', params.sortBy);
    if (params?.sortOrder) query.set('sortOrder', params.sortOrder);

    const qs = query.toString() ? `?${query.toString()}` : '';
    return request<{ success: boolean; shops: RetailShopItem[]; pagination: Pagination }>(`/api/hierarchy/shops${qs}`);
  },

  async assignShopBsm(shopId: number | string, bsmId: number | null, locationId?: number | null) {
    const payload: { bsm_id: number | null; location_id?: number | null } = { bsm_id: bsmId };
    if (bsmId !== null) {
      payload.location_id = locationId ?? null;
    }
    return request<{ success: boolean; message: string; shop: { id: number; bsm_id: number | null; location_id?: number | null } }>(`/api/admin/shops/${shopId}/assign-bsm`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  async getShopAssignmentHistory(shopId: number | string) {
    return request<{ success: boolean; history: ShopAssignmentAuditItem[] }>(`/api/hierarchy/shops/${shopId}/assignment-history`);
  },

  // ── Hierarchy Reports (H4.3) ──
  async getPerformanceReport(params?: { role?: string }) {
    const query = new URLSearchParams();
    if (params?.role) query.set('role', params.role);
    const qs = query.toString() ? `?${query.toString()}` : '';
    return request<{ success: boolean; groupBy: string; items: PerformanceItem[] }>(`/api/admin/reports/hierarchy-performance${qs}`);
  },


  async getShopsReport(params?: { page?: number; limit?: number; search?: string; status?: string; bsm_id?: number | string; user_id?: number | string; range?: string; start_date?: string; end_date?: string }) {
    const query = new URLSearchParams();
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    if (params?.search) query.set('search', params.search);
    if (params?.status && params.status !== 'All') query.set('status', params.status);
    if (params?.bsm_id) query.set('bsm_id', String(params.bsm_id));
    if (params?.user_id) query.set('user_id', String(params.user_id));
    if (params?.range) query.set('range', params.range);
    if (params?.start_date) query.set('start_date', params.start_date);
    if (params?.end_date) query.set('end_date', params.end_date);

    const qs = query.toString() ? `?${query.toString()}` : '';
    return request<{ success: boolean; data: ReportShopItem[]; pagination: Pagination }>(`/api/admin/reports/shops${qs}`);
  },

  async getCustomersReport(params?: { page?: number; limit?: number; search?: string; bsm_id?: number | string; user_id?: number | string; shop_id?: number | string; range?: string; start_date?: string; end_date?: string }) {
    const query = new URLSearchParams();
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    if (params?.search) query.set('search', params.search);
    if (params?.bsm_id) query.set('bsm_id', String(params.bsm_id));
    if (params?.user_id) query.set('user_id', String(params.user_id));
    if (params?.shop_id) query.set('shop_id', String(params.shop_id));
    if (params?.range) query.set('range', params.range);
    if (params?.start_date) query.set('start_date', params.start_date);
    if (params?.end_date) query.set('end_date', params.end_date);

    const qs = query.toString() ? `?${query.toString()}` : '';
    return request<{ success: boolean; data: ReportCustomerItem[]; pagination: Pagination }>(`/api/admin/reports/customers${qs}`);
  },

  async getCouponsReport(params?: { page?: number; limit?: number; search?: string; bsm_id?: number | string; shop_id?: number | string; status?: string; range?: string; start_date?: string; end_date?: string }) {
    const query = new URLSearchParams();
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    if (params?.search) query.set('search', params.search);
    if (params?.status) query.set('status', params.status);
    if (params?.bsm_id) query.set('bsm_id', String(params.bsm_id));
    if (params?.shop_id) query.set('shop_id', String(params.shop_id));
    if (params?.range) query.set('range', params.range);
    if (params?.start_date) query.set('start_date', params.start_date);
    if (params?.end_date) query.set('end_date', params.end_date);

    const qs = query.toString() ? `?${query.toString()}` : '';
    return request<{
      success: boolean;
      summary: { total: number; assigned: number; available: number; winners: number };
      data: ReportCouponItem[];
      pagination: Pagination;
    }>(`/api/admin/reports/coupons${qs}`);
  },

  async getInvoicesReport(params?: { page?: number; limit?: number; search?: string; bsm_id?: number | string; shop_id?: number | string; range?: string; start_date?: string; end_date?: string }) {
    const query = new URLSearchParams();
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    if (params?.search) query.set('search', params.search);
    if (params?.bsm_id) query.set('bsm_id', String(params.bsm_id));
    if (params?.shop_id) query.set('shop_id', String(params.shop_id));
    if (params?.range) query.set('range', params.range);
    if (params?.start_date) query.set('start_date', params.start_date);
    if (params?.end_date) query.set('end_date', params.end_date);

    const qs = query.toString() ? `?${query.toString()}` : '';
    return request<{
      success: boolean;
      summary: { total_invoices: number; total_revenue: string; paid_revenue: string; balance_revenue: string };
      data: ReportInvoiceItem[];
      pagination: Pagination;
    }>(`/api/admin/reports/invoices${qs}`);
  },

  async getBsmsReport(params?: { page?: number; limit?: number; search?: string; bsm_id?: number | string }) {
    const query = new URLSearchParams();
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    if (params?.search) query.set('search', params.search);
    if (params?.bsm_id) query.set('bsm_id', String(params.bsm_id));

    const qs = query.toString() ? `?${query.toString()}` : '';
    return request<{ success: boolean; bsms: ReportBsmItem[]; pagination: Pagination }>(`/api/admin/reports/bsms${qs}`);
  },

  async getShopDetail(shopId: number | string) {
    return request<{ success: boolean; shop: any }>(`/api/hierarchy/reports/shops/${shopId}`);
  },

  async getCustomerDetail(customerId: number | string) {
    return request<{ success: boolean; customer: any }>(`/api/hierarchy/reports/customers/${customerId}`);
  },
};

export default hierarchyService;
