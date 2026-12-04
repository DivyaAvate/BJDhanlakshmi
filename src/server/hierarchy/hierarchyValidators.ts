/**
 * Hierarchy Validators and Input Sanitizers
 * Phase H4.1 — Hierarchy Management APIs
 */

import { sanitizeMobileInput, isValidIndianMobile } from '../../utils/mobileValidation';
import { levelLabel } from '../../utils/levelLabels';

export interface RoleValidationResult {
  allowed: boolean;
  childRole?: 'ZSM' | 'RSM' | 'ASM' | 'BSM';
  error?: string;
  statusCode?: number;
}

/**
 * Validates role transition rules:
 * ADMIN -> ZSM
 * ZSM -> RSM
 * RSM -> ASM
 * ASM -> BSM
 * BSM -> FORBIDDEN (403)
 */
export function validateChildRole(callerRole: string, requestedRole?: string): RoleValidationResult {
  let expectedRole: 'ZSM' | 'RSM' | 'ASM' | 'BSM';

  if (callerRole === 'ADMIN') {
    expectedRole = 'ZSM';
  } else if (callerRole === 'ZSM') {
    expectedRole = 'RSM';
  } else if (callerRole === 'RSM') {
    expectedRole = 'ASM';
  } else if (callerRole === 'ASM') {
    expectedRole = 'BSM';
  } else {
    return {
      allowed: false,
      statusCode: 403,
      error: "Forbidden: Silver managers cannot create hierarchy users"
    };
  }

  // If client supplied an explicit role, it must match the expected child role
  if (requestedRole && requestedRole !== expectedRole) {
    const roleLabel = (r: string) => r === 'ZSM' ? 'Diamond' : r === 'RSM' ? 'Platinum' : r === 'ASM' ? 'Gold' : r === 'BSM' ? 'Silver' : r;
    return {
      allowed: false,
      statusCode: 403,
      error: `Forbidden: As ${roleLabel(callerRole)}, you can only create ${roleLabel(expectedRole)}. You cannot create ${roleLabel(requestedRole)}.`
    };
  }

  return {
    allowed: true,
    childRole: expectedRole
  };
}

export interface SanitizedProfileInput {
  name: string;
  full_name?: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  pin_code: string | null;
  password?: string;
  pin?: string;
}

/**
 * Validates and sanitizes profile input fields.
 * Strictly whitelists allowed fields, preventing mass-assignment.
 * Mandatory on creation:
 * - full_name (real operator person name)
 * - phone / mobile (strict 10-digit Indian mobile starting with 6,7,8,9)
 * - PIN (strictly 4 numeric digits)
 * Optional on creation:
 * - email (if provided, validated for format; if blank, stored as NULL)
 */
export function validateProfileInput(
  data: any,
  isCreation = false
): { valid: boolean; error?: string; data?: SanitizedProfileInput } {
  if (!data || typeof data !== 'object') {
    return { valid: false, error: "Invalid request payload" };
  }

  // Full Name validation (Mandatory on creation)
  const rawFullName = data.full_name !== undefined ? data.full_name : data.fullName;
  if (isCreation) {
    if (!rawFullName || typeof rawFullName !== 'string' || rawFullName.trim().length < 2) {
      return { valid: false, error: "Full Name is required and must be at least 2 characters" };
    }
    if (rawFullName.trim().length > 255) {
      return { valid: false, error: "Full Name cannot exceed 255 characters" };
    }
  } else if (rawFullName !== undefined && rawFullName !== null && rawFullName !== '') {
    if (typeof rawFullName !== 'string' || rawFullName.trim().length < 2) {
      return { valid: false, error: "Full Name must be at least 2 characters" };
    }
    if (rawFullName.trim().length > 255) {
      return { valid: false, error: "Full Name cannot exceed 255 characters" };
    }
  }

  // Name validation (system name preview, optional on creation since server generates name)
  if (data.name !== undefined && data.name !== null && data.name !== '') {
    if (typeof data.name !== 'string' || data.name.trim().length < 2) {
      return { valid: false, error: "Name must be at least 2 characters" };
    }
    if (data.name.trim().length > 255) {
      return { valid: false, error: "Name cannot exceed 255 characters" };
    }
  }

  // Mobile / Phone validation (Mandatory for new operators)
  const rawMobileInput = data.mobile !== undefined ? data.mobile : data.phone;
  let cleanMobile: string | null = null;

  if (isCreation) {
    if (rawMobileInput === undefined || rawMobileInput === null || String(rawMobileInput).trim() === '') {
      return { valid: false, error: "Mobile number is required" };
    }
    cleanMobile = sanitizeMobileInput(String(rawMobileInput));
    if (!isValidIndianMobile(cleanMobile)) {
      return { valid: false, error: "Mobile number must be a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9" };
    }
  } else if (rawMobileInput !== undefined) {
    if (rawMobileInput === null || String(rawMobileInput).trim() === '') {
      return { valid: false, error: "Mobile number cannot be empty or cleared" };
    }
    cleanMobile = sanitizeMobileInput(String(rawMobileInput));
    if (!isValidIndianMobile(cleanMobile)) {
      return { valid: false, error: "Mobile number must be a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9" };
    }
  }

  // Email validation (OPTIONAL on creation)
  let cleanEmail: string | null = null;
  if (data.email !== undefined && data.email !== null && String(data.email).trim() !== '') {
    if (typeof data.email !== 'string') {
      return { valid: false, error: "Email must be a string" };
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const trimmedEmail = data.email.trim();
    if (!emailRegex.test(trimmedEmail)) {
      return { valid: false, error: "Invalid email address format" };
    }
    cleanEmail = trimmedEmail.toLowerCase();
  }

  // PIN / Password validation (required on creation: exactly 4 numeric digits)
  const rawCred = data.pin !== undefined && data.pin !== null && data.pin !== '' ? data.pin : data.password;
  if (isCreation) {
    if (!rawCred || typeof rawCred !== 'string' || !/^\d{4}$/.test(rawCred.trim())) {
      return { valid: false, error: "PIN is required and must be exactly 4 numeric digits" };
    }

    // Check confirm PIN if supplied
    const rawConfirm = data.confirmPin !== undefined ? data.confirmPin : data.confirm_pin;
    if (rawConfirm !== undefined && rawConfirm !== null && String(rawConfirm).trim() !== '') {
      if (String(rawConfirm).trim() !== rawCred.trim()) {
        return { valid: false, error: "PIN and Confirm PIN do not match" };
      }
    }
  }

  // PIN code validation
  if (data.pin_code !== undefined && data.pin_code !== null && data.pin_code !== '') {
    if (typeof data.pin_code !== 'string') {
      return { valid: false, error: "PIN code must be a string" };
    }
    const cleanPin = data.pin_code.trim();
    if (cleanPin.length > 10) {
      return { valid: false, error: "PIN code cannot exceed 10 characters" };
    }
  }

  // Address validation
  if (data.address !== undefined && data.address !== null && data.address !== '') {
    if (typeof data.address !== 'string') {
      return { valid: false, error: "Address must be a string" };
    }
    if (data.address.trim().length > 500) {
      return { valid: false, error: "Address cannot exceed 500 characters" };
    }
  }

  const sanitized: SanitizedProfileInput = {
    name: data.name ? data.name.trim() : '',
    full_name: rawFullName && String(rawFullName).trim() !== '' ? String(rawFullName).trim() : null,
    phone: cleanMobile,
    email: cleanEmail,
    address: data.address && data.address.trim() !== '' ? data.address.trim() : null,
    pin_code: data.pin_code && data.pin_code.trim() !== '' ? data.pin_code.trim() : null,
    pin: rawCred ? String(rawCred).trim() : undefined,
    password: rawCred ? String(rawCred).trim() : undefined
  };

  return { valid: true, data: sanitized };
}

export interface SanitizedSelfProfileInput {
  full_name?: string;
  address?: string | null;
  email?: string | null;
  pin_code?: string | null;
  phone?: string;
}

/**
 * Validates self-service profile update payload for ZSM, RSM, ASM, and BSM users.
 * Permitted fields:
 * - full_name (2-255 characters)
 * - address (string up to 500 characters, or null/empty)
 * - email (valid format or null/empty)
 * - pin_code (string up to 10 characters, or null/empty)
 * - phone / mobile (valid 10-digit Indian mobile number)
 *
 * Strict Security Controls:
 * - Prevents mass assignment by strictly rejecting unexpected / administrative / security fields
 *   (role, parent_id, path, status, password, pin, id, permissions, etc.)
 * - Requires at least one valid profile field to update.
 */
export function validateSelfProfileInput(data: any): {
  valid: boolean;
  error?: string;
  data?: SanitizedSelfProfileInput;
} {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { valid: false, error: "Invalid request payload: expected a JSON object" };
  }

  // Permitted keys strictly limited to self-editable profile fields
  const ALLOWED_KEYS = new Set([
    'full_name',
    'fullName',
    'address',
    'email',
    'pin_code',
    'pinCode',
    'pincode',
    'phone',
    'mobile'
  ]);

  const unexpectedKeys = Object.keys(data).filter(k => !ALLOWED_KEYS.has(k));
  if (unexpectedKeys.length > 0) {
    return {
      valid: false,
      error: `Modifying administrative, security, or unrecognized fields is strictly forbidden: ${unexpectedKeys.join(', ')}`
    };
  }

  const result: SanitizedSelfProfileInput = {};
  let fieldsProvidedCount = 0;

  // 1. Full Name validation
  const rawFullName = data.full_name !== undefined ? data.full_name : data.fullName;
  if (rawFullName !== undefined) {
    if (typeof rawFullName !== 'string') {
      return { valid: false, error: "Full Name must be a string" };
    }
    const trimmed = rawFullName.trim();
    if (trimmed.length < 2) {
      return { valid: false, error: "Full Name must be at least 2 characters" };
    }
    if (trimmed.length > 255) {
      return { valid: false, error: "Full Name cannot exceed 255 characters" };
    }
    result.full_name = trimmed;
    fieldsProvidedCount++;
  }

  // 2. Address validation
  if (data.address !== undefined) {
    if (data.address !== null && typeof data.address !== 'string') {
      return { valid: false, error: "Address must be a string" };
    }
    if (data.address && data.address.trim().length > 500) {
      return { valid: false, error: "Address cannot exceed 500 characters" };
    }
    result.address = data.address && data.address.trim() !== '' ? data.address.trim() : null;
    fieldsProvidedCount++;
  }

  // 3. Email validation
  if (data.email !== undefined) {
    if (data.email !== null && typeof data.email !== 'string') {
      return { valid: false, error: "Email must be a string" };
    }
    if (data.email && data.email.trim() !== '') {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      const cleanEmail = data.email.trim().toLowerCase();
      if (!emailRegex.test(cleanEmail)) {
        return { valid: false, error: "Invalid email address format" };
      }
      result.email = cleanEmail;
    } else {
      result.email = null;
    }
    fieldsProvidedCount++;
  }

  // 4. PIN code validation
  const rawPinCode = data.pin_code !== undefined ? data.pin_code : data.pinCode !== undefined ? data.pinCode : data.pincode;
  if (rawPinCode !== undefined) {
    if (rawPinCode !== null && typeof rawPinCode !== 'string') {
      return { valid: false, error: "PIN code must be a string" };
    }
    if (rawPinCode && rawPinCode.trim() !== '') {
      const cleanPin = rawPinCode.trim();
      if (cleanPin.length > 10) {
        return { valid: false, error: "PIN code cannot exceed 10 characters" };
      }
      result.pin_code = cleanPin;
    } else {
      result.pin_code = null;
    }
    fieldsProvidedCount++;
  }

  // 5. Phone / Mobile validation
  const rawMobile = data.phone !== undefined ? data.phone : data.mobile;
  if (rawMobile !== undefined) {
    if (rawMobile === null || String(rawMobile).trim() === '') {
      return { valid: false, error: "Mobile number cannot be empty or cleared" };
    }
    const cleanMobile = sanitizeMobileInput(String(rawMobile));
    if (!isValidIndianMobile(cleanMobile)) {
      return {
        valid: false,
        error: "Mobile number must be a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9"
      };
    }
    result.phone = cleanMobile;
    fieldsProvidedCount++;
  }

  if (fieldsProvidedCount === 0) {
    return { valid: false, error: "No profile fields provided for update" };
  }

  return { valid: true, data: result };
}

/**
 * Validates hierarchy login payload (Mobile Number + Password/PIN)
 * Hierarchy login strictly uses Mobile Number and 4-digit PIN/Password.
 * Rejects system name (Diamond, Platinum...), full name, or email as login identifier.
 */
export function validateHierarchyLoginInput(data: any): {
  valid: boolean;
  error?: string;
  data?: { mobile: string; password: string };
} {
  if (!data || typeof data !== 'object') {
    return { valid: false, error: "Invalid request payload" };
  }

  const rawMobile = data.mobile !== undefined && data.mobile !== null ? data.mobile : data.phone;
  const rawPassword = data.password !== undefined && data.password !== null && data.password !== '' 
    ? data.password 
    : data.pin;

  if (rawMobile === undefined || rawMobile === null || String(rawMobile).trim() === '') {
    return { valid: false, error: "Mobile number is required" };
  }

  const cleanMobile = sanitizeMobileInput(String(rawMobile));
  if (!isValidIndianMobile(cleanMobile)) {
    return { valid: false, error: "Please enter a valid 10-digit mobile number" };
  }

  if (!rawPassword || typeof rawPassword !== 'string' || !rawPassword.trim()) {
    return { valid: false, error: "Password / PIN is required" };
  }

  return {
    valid: true,
    data: {
      mobile: cleanMobile,
      password: String(rawPassword).trim()
    }
  };
}

/**
 * Validates and sanitizes pagination query parameters.
 */
export function validatePagination(query: any): { page: number; limit: number; offset: number } {
  let page = parseInt(query.page, 10);
  if (isNaN(page) || page < 1) {
    page = 1;
  }

  let limit = parseInt(query.limit, 10);
  if (isNaN(limit) || limit < 1) {
    limit = 20;
  } else if (limit > 100) {
    limit = 100;
  }

  const offset = (page - 1) * limit;

  return { page, limit, offset };
}

/**
 * Validates and sanitizes sorting query parameters against whitelisted fields.
 */
export function validateSorting(
  query: any,
  allowedSortFields: string[],
  defaultSort = 'id',
  defaultOrder: 'ASC' | 'DESC' = 'DESC'
): { sortBy: string; sortOrder: 'ASC' | 'DESC' } {
  let sortBy = defaultSort;
  if (query.sortBy && typeof query.sortBy === 'string' && allowedSortFields.includes(query.sortBy)) {
    sortBy = query.sortBy;
  }

  let sortOrder: 'ASC' | 'DESC' = defaultOrder;
  if (query.sortOrder && typeof query.sortOrder === 'string') {
    const upper = query.sortOrder.toUpperCase();
    if (upper === 'ASC' || upper === 'DESC') {
      sortOrder = upper as 'ASC' | 'DESC';
    }
  }

  return { sortBy, sortOrder };
}

export interface SanitizedShopInput {
  shop_name: string;
  owner_name: string;
  contact_no: string;
  pin: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  district: string | null;
  taluka: string | null;
  category: string | null;
  gst_number: string | null;
  email: string | null;
  country?: string | null;
  event_fees?: number;
  package_id?: number;
}

/**
 * Validates and sanitizes shop registration / update inputs.
 * Strictly whitelists allowed retailer profile fields and strips
 * hierarchy-protected fields (bsm_id, role, status, etc.).
 */
export function validateShopInput(
  data: any,
  isCreation = false
): { valid: boolean; error?: string; data?: SanitizedShopInput } {
  if (!data || typeof data !== 'object') {
    return { valid: false, error: "Invalid request payload" };
  }

  // shop_name
  if (isCreation || data.shop_name !== undefined) {
    if (!data.shop_name || typeof data.shop_name !== 'string' || data.shop_name.trim().length < 2) {
      return { valid: false, error: "Shop name is required and must be at least 2 characters" };
    }
  }

  // owner_name
  if (isCreation || data.owner_name !== undefined) {
    if (!data.owner_name || typeof data.owner_name !== 'string' || data.owner_name.trim().length < 2) {
      return { valid: false, error: "Owner name is required and must be at least 2 characters" };
    }
  }

  // contact_no
  if (isCreation || data.contact_no !== undefined) {
    if (data.contact_no === undefined || data.contact_no === null || typeof data.contact_no !== 'string' || data.contact_no.trim() === '') {
      return { valid: false, error: "Contact number is required" };
    }
    const cleanPhone = sanitizeMobileInput(data.contact_no);
    if (!isValidIndianMobile(cleanPhone)) {
      return { valid: false, error: "Contact number must be a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9" };
    }
  }

  // Email format check
  if (data.email !== undefined && data.email !== null && data.email !== '') {
    if (typeof data.email !== 'string') {
      return { valid: false, error: "Email must be a string" };
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(data.email.trim())) {
      return { valid: false, error: "Invalid email address format" };
    }
  }

  const sanitized: SanitizedShopInput = {
    shop_name: data.shop_name ? data.shop_name.trim() : '',
    owner_name: data.owner_name ? data.owner_name.trim() : '',
    contact_no: data.contact_no ? sanitizeMobileInput(data.contact_no) : '',
    pin: data.pin && String(data.pin).trim() !== '' ? String(data.pin).trim() : null,
    address: data.address && data.address.trim() !== '' ? data.address.trim() : null,
    city: data.city && data.city.trim() !== '' ? data.city.trim() : null,
    state: data.state && data.state.trim() !== '' ? data.state.trim() : null,
    district: data.district && data.district.trim() !== '' ? data.district.trim() : null,
    taluka: data.taluka && data.taluka.trim() !== '' ? data.taluka.trim() : null,
    country: data.country && String(data.country).trim() !== '' ? String(data.country).trim() : null,
    category: data.category && data.category.trim() !== '' ? data.category.trim() : null,
    gst_number: data.gst_number && data.gst_number.trim() !== '' ? data.gst_number.trim() : null,
    email: data.email && data.email.trim() !== '' ? data.email.trim() : null,
    event_fees: data.event_fees ? Number(data.event_fees) : 0,
    package_id: data.package_id ? Number(data.package_id) : undefined
  };

  return { valid: true, data: sanitized };
}

/**
 * Validates BSM assignment payload.
 * bsm_id must be a positive integer or null (for unassignment).
 * When assigning/reassigning (bsm_id is provided), location_id is mandatory and must be a positive integer.
 */
export function validateBsmAssignment(
  data: any
): { valid: boolean; bsmId: number | null; locationId?: number | null; error?: string } {
  if (!data || typeof data !== 'object') {
    return { valid: false, bsmId: null, error: "Invalid request payload" };
  }

  if (data.bsm_id === null || data.bsm_id === undefined || data.bsm_id === '') {
    return { valid: true, bsmId: null, locationId: null };
  }

  const num = parseInt(data.bsm_id, 10);
  if (isNaN(num) || num <= 0) {
    return { valid: false, bsmId: null, error: "Invalid bsm_id: must be a positive integer or null" };
  }

  if (data.location_id === undefined || data.location_id === null || data.location_id === '') {
    return { valid: false, bsmId: num, error: "Territory location is required when assigning a Silver Manager" };
  }

  const locNum = parseInt(data.location_id, 10);
  if (isNaN(locNum) || locNum <= 0) {
    return { valid: false, bsmId: num, error: "Invalid location_id: must be a positive integer" };
  }

  return { valid: true, bsmId: num, locationId: locNum };
}

export interface SanitizedReportQuery {
  page: number;
  limit: number;
  offset: number;
  sortBy: string;
  sortOrder: 'ASC' | 'DESC';
  search?: string;
  range?: string;
  start_date?: string;
  end_date?: string;
  bsm_id?: number;
  user_id?: number;
  shop_id?: number;
  role?: 'ZSM' | 'RSM' | 'ASM' | 'BSM';
  status?: string;
  location_id?: number | string;
  date_filter?: string;
  date?: string;
  skip_summary?: boolean;
}

/**
 * Validates and sanitizes reporting query parameters.
 * Enforces strict limits: page >= 1, 1 <= limit <= 100, whitelisted sort fields,
 * and valid chronological date ranges (start_date <= end_date).
 */
export function validateReportQuery(
  query: any,
  allowedSortFields: string[],
  defaultSort = 'id',
  defaultOrder: 'ASC' | 'DESC' = 'DESC'
): { valid: boolean; error?: string; options?: SanitizedReportQuery } {
  if (!query) query = {};

  // 1. Pagination: page
  let page = 1;
  if (query.page !== undefined && query.page !== '') {
    const parsedPage = Number(query.page);
    if (!Number.isInteger(parsedPage) || parsedPage < 1) {
      return { valid: false, error: "page must be an integer >= 1" };
    }
    page = parsedPage;
  }

  // 2. Pagination: limit
  let limit = 20;
  if (query.limit !== undefined && query.limit !== '') {
    const parsedLimit = Number(query.limit);
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 100) {
      return { valid: false, error: "limit must be an integer between 1 and 100" };
    }
    limit = parsedLimit;
  }

  const offset = (page - 1) * limit;

  // 3. Sorting: sortBy / sort
  const rawSort = query.sortBy || query.sort;
  let sortBy = defaultSort;
  if (rawSort !== undefined && rawSort !== '') {
    if (typeof rawSort !== 'string' || !allowedSortFields.includes(rawSort)) {
      return {
        valid: false,
        error: `Invalid sort field '${rawSort}'. Allowed fields: ${allowedSortFields.join(', ')}`
      };
    }
    sortBy = rawSort;
  }

  // 4. Sorting: sortOrder / direction
  const rawOrder = query.sortOrder || query.direction;
  let sortOrder: 'ASC' | 'DESC' = defaultOrder;
  if (rawOrder !== undefined && rawOrder !== '') {
    if (typeof rawOrder !== 'string') {
      return { valid: false, error: "Invalid sort direction. Allowed values: ASC, DESC" };
    }
    const upper = rawOrder.toUpperCase();
    if (upper !== 'ASC' && upper !== 'DESC') {
      return { valid: false, error: "Invalid sort direction. Allowed values: ASC, DESC" };
    }
    sortOrder = upper as 'ASC' | 'DESC';
  }

  // 5. Search term
  let search: string | undefined = undefined;
  if (query.search !== undefined && query.search !== '') {
    if (typeof query.search !== 'string') {
      return { valid: false, error: "search parameter must be a string" };
    }
    search = query.search.trim().slice(0, 100);
  }

  // 6. Named date range
  let range: string | undefined = undefined;
  const allowedRanges = ['today', 'yesterday', 'last_7_days', 'last_30_days', 'this_month', 'previous_month'];
  if (query.range !== undefined && query.range !== '') {
    if (typeof query.range !== 'string' || !allowedRanges.includes(query.range.toLowerCase())) {
      return {
        valid: false,
        error: `Invalid date range '${query.range}'. Allowed ranges: ${allowedRanges.join(', ')}`
      };
    }
    range = query.range.toLowerCase();
  }

  // 7. Custom date range (start_date, end_date)
  const dateRegex = /^\d{4}-\d{2}-\d{2}/;
  let start_date: string | undefined = undefined;
  let end_date: string | undefined = undefined;

  if (query.start_date !== undefined && query.start_date !== '') {
    if (typeof query.start_date !== 'string' || !dateRegex.test(query.start_date) || isNaN(Date.parse(query.start_date))) {
      return { valid: false, error: "Invalid start_date format. Expected YYYY-MM-DD" };
    }
    start_date = query.start_date;
  }

  if (query.end_date !== undefined && query.end_date !== '') {
    if (typeof query.end_date !== 'string' || !dateRegex.test(query.end_date) || isNaN(Date.parse(query.end_date))) {
      return { valid: false, error: "Invalid end_date format. Expected YYYY-MM-DD" };
    }
    end_date = query.end_date;
  }

  if (start_date && end_date) {
    if (new Date(start_date) > new Date(end_date)) {
      return { valid: false, error: "start_date cannot be after end_date" };
    }
  }

  // 8. BSM Filter
  let bsm_id: number | undefined = undefined;
  if (query.bsm_id !== undefined && query.bsm_id !== '') {
    const parsedBsm = Number(query.bsm_id);
    if (!Number.isInteger(parsedBsm) || parsedBsm <= 0) {
      return { valid: false, error: "Invalid bsm_id: must be a positive integer" };
    }
    bsm_id = parsedBsm;
  }

  // 9. Role Filter
  let role: 'ZSM' | 'RSM' | 'ASM' | 'BSM' | undefined = undefined;
  if (query.role !== undefined && query.role !== '') {
    if (!['ZSM', 'RSM', 'ASM', 'BSM'].includes(query.role)) {
      return { valid: false, error: `Invalid role. Allowed roles: ${levelLabel('ZSM')}, ${levelLabel('RSM')}, ${levelLabel('ASM')}, ${levelLabel('BSM')}` };
    }
    role = query.role;
  }

  // 10. Status Filter
  let status: string | undefined = undefined;
  if (query.status !== undefined && query.status !== '') {
    if (typeof query.status !== 'string') {
      return { valid: false, error: "status must be a string" };
    }
    status = query.status.trim();
  }

  // 11. User / Manager Filter
  let user_id: number | undefined = undefined;
  if (query.user_id !== undefined && query.user_id !== '') {
    const parsedUser = Number(query.user_id);
    if (!Number.isInteger(parsedUser) || parsedUser <= 0) {
      return { valid: false, error: "Invalid user_id: must be a positive integer" };
    }
    user_id = parsedUser;
  }

  // 12. Shop Filter
  let shop_id: number | undefined = undefined;
  if (query.shop_id !== undefined && query.shop_id !== '') {
    const parsedShop = Number(query.shop_id);
    if (!Number.isInteger(parsedShop) || parsedShop <= 0) {
      return { valid: false, error: "Invalid shop_id: must be a positive integer" };
    }
    shop_id = parsedShop;
  }

  // 13. Location / Territory Filter
  let location_id: number | string | undefined = undefined;
  if (query.location_id !== undefined && query.location_id !== '') {
    const locStr = String(query.location_id).trim();
    if (locStr.toLowerCase() === 'all') {
      location_id = 'all';
    } else {
      const parsedLoc = Number(locStr);
      if (!Number.isInteger(parsedLoc) || parsedLoc <= 0) {
        return { valid: false, error: "Invalid location_id: must be a positive integer or 'all'" };
      }
      location_id = parsedLoc;
    }
  }

  // 14. Date filter preset candidate
  let date_filter: string | undefined = undefined;
  if (query.date_filter !== undefined && query.date_filter !== '') {
    if (typeof query.date_filter === 'string') {
      date_filter = query.date_filter.trim();
    }
  }

  // 15. Single date filter
  let date: string | undefined = undefined;
  if (query.date !== undefined && query.date !== '') {
    if (typeof query.date === 'string' && dateRegex.test(query.date)) {
      date = query.date.trim();
    }
  }

  return {
    valid: true,
    options: {
      page,
      limit,
      offset,
      sortBy,
      sortOrder,
      search,
      range,
      start_date,
      end_date,
      bsm_id,
      user_id,
      shop_id,
      role,
      status,
      location_id,
      date_filter,
      date,
      skip_summary: query.skip_summary === 'true' || query.skip_summary === true || query.skipSummary === 'true' || query.skipSummary === true ? true : undefined
    }
  };
}

export interface SanitizedChangePinInput {
  current_pin: string;
  new_pin: string;
  confirm_pin?: string;
}

/**
 * Validates self-service Change PIN payload for hierarchy users (ZSM, RSM, ASM, BSM).
 * - current_pin: required string
 * - new_pin: required exactly 4 numeric digits
 * - confirm_pin: optional, but if provided must match new_pin
 * - new_pin must be different from current_pin
 */
export function validateChangePinInput(data: any): {
  valid: boolean;
  error?: string;
  data?: SanitizedChangePinInput;
} {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { valid: false, error: "Invalid request payload: expected a JSON object" };
  }

  const rawCurrent = data.current_pin !== undefined ? data.current_pin : data.currentPin;
  const rawNew = data.new_pin !== undefined ? data.new_pin : data.newPin;
  const rawConfirm = data.confirm_pin !== undefined ? data.confirm_pin : data.confirmPin;

  if (rawCurrent === undefined || rawCurrent === null || String(rawCurrent).trim() === '') {
    return { valid: false, error: "Current PIN is required" };
  }

  if (rawNew === undefined || rawNew === null || String(rawNew).trim() === '') {
    return { valid: false, error: "New PIN is required" };
  }

  const cleanCurrent = String(rawCurrent).trim();
  const cleanNew = String(rawNew).trim();

  if (!/^\d{4}$/.test(cleanNew)) {
    return { valid: false, error: "New PIN must be exactly 4 numeric digits" };
  }

  if (rawConfirm !== undefined && rawConfirm !== null && String(rawConfirm).trim() !== '') {
    const cleanConfirm = String(rawConfirm).trim();
    if (cleanNew !== cleanConfirm) {
      return { valid: false, error: "New PIN and Confirm PIN do not match" };
    }
  }

  if (cleanNew === cleanCurrent) {
    return { valid: false, error: "New PIN must be different from current PIN" };
  }

  return {
    valid: true,
    data: {
      current_pin: cleanCurrent,
      new_pin: cleanNew,
      confirm_pin: rawConfirm !== undefined && rawConfirm !== null ? String(rawConfirm).trim() : undefined
    }
  };
}

export interface SanitizedAdminChangePasswordInput {
  pin: string;
  password: string;
  confirm_pin?: string;
  confirm_password?: string;
}

/**
 * Validates Admin Change Credential (PIN) payload for ASM, BSM, and RSM hierarchy users.
 * Hierarchy users authenticate strictly using a 4-digit numeric PIN.
 * - pin / password: required exactly 4 numeric digits (/^\d{4}$/)
 * - confirm_pin / confirmPassword: optional, but if provided must match pin exactly
 */
export function validateAdminChangePasswordInput(data: any): {
  valid: boolean;
  error?: string;
  data?: SanitizedAdminChangePasswordInput;
} {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { valid: false, error: "Invalid request payload: expected a JSON object" };
  }

  const rawPin = data.pin !== undefined && data.pin !== null
    ? data.pin
    : (data.password !== undefined && data.password !== null
        ? data.password
        : (data.newPin !== undefined && data.newPin !== null ? data.newPin : data.newPassword));

  const rawConfirm = data.confirmPin !== undefined && data.confirmPin !== null
    ? data.confirmPin
    : (data.confirmPassword !== undefined && data.confirmPassword !== null
        ? data.confirmPassword
        : (data.confirm_pin !== undefined && data.confirm_pin !== null ? data.confirm_pin : data.confirm_password));

  if (rawPin === undefined || rawPin === null || typeof rawPin !== 'string' || !rawPin.trim()) {
    return { valid: false, error: "PIN is required and must be exactly 4 numeric digits" };
  }

  const cleanPin = rawPin.trim();
  if (!/^\d{4}$/.test(cleanPin)) {
    return { valid: false, error: "PIN must be exactly 4 numeric digits" };
  }

  if (rawConfirm !== undefined && rawConfirm !== null) {
    if (typeof rawConfirm !== 'string') {
      return { valid: false, error: "Confirmation PIN must be a string" };
    }
    const cleanConfirm = rawConfirm.trim();
    if (cleanPin !== cleanConfirm) {
      return { valid: false, error: "New PIN and Confirm PIN do not match" };
    }
  }

  return {
    valid: true,
    data: {
      pin: cleanPin,
      password: cleanPin,
      confirm_pin: rawConfirm !== undefined && rawConfirm !== null ? String(rawConfirm).trim() : undefined,
      confirm_password: rawConfirm !== undefined && rawConfirm !== null ? String(rawConfirm).trim() : undefined,
    }
  };
}





