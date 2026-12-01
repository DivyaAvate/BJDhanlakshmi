import { Pool, PoolConnection } from 'mysql2/promise';
import crypto from 'crypto';
import { sanitizeMobileInput, isValidIndianMobile } from '../utils/mobileValidation';

export interface CustomerValidationResult {
  valid: boolean;
  phoneError?: string;
  loanError?: string;
  errorMessage?: string;
  cleanMobile?: string;
  cleanLoanNumber?: string;
  existingCustomerId?: number;
}

export interface CustomerUniquenessCheckParams {
  mobile?: string;
  loan_number?: string;
  excludeCustomerId?: number; // Used during customer edit/update
  allowExistingMobile?: boolean; // When true (coupon sale flow), existing mobile is reused, not an error
}

/**
 * Normalizes Indian customer mobile number using single source of truth.
 * Handles '+91', '91', spaces, hyphens, and non-digits consistently.
 */
export function normalizeCustomerMobile(value: string | undefined | null): string {
  if (!value) return '';
  return sanitizeMobileInput(String(value));
}

/**
 * Validates 10-digit Indian mobile format (starting with 6, 7, 8, 9).
 */
export function isValidCustomerMobile(cleanMobile: string): boolean {
  return isValidIndianMobile(cleanMobile);
}

/**
 * Normalizes customer loan number: trims surrounding whitespace.
 */
export function normalizeLoanNumber(value: string | undefined | null): string {
  if (!value) return '';
  return String(value).trim();
}

/**
 * Generates safe MySQL advisory lock name (max 64 chars).
 */
function getLockName(prefix: string, value: string): string {
  const hash = crypto.createHash('sha256').update(value.trim().toLowerCase()).digest('hex').slice(0, 32);
  return `${prefix}_${hash}`;
}

/**
 * Acquires MySQL named advisory locks for phone and/or loan number to prevent race conditions.
 */
export async function acquireCustomerLocks(
  connection: PoolConnection,
  params: { cleanMobile?: string; cleanLoan?: string },
  timeoutSec = 5
): Promise<boolean> {
  if (params.cleanMobile) {
    const lockName = getLockName('cust_ph', params.cleanMobile);
    const [res]: any = await connection.query('SELECT GET_LOCK(?, ?) as locked', [lockName, timeoutSec]);
    if (!res || !res[0] || res[0].locked !== 1) {
      return false;
    }
  }

  if (params.cleanLoan) {
    const lockName = getLockName('cust_ln', params.cleanLoan);
    const [res]: any = await connection.query('SELECT GET_LOCK(?, ?) as locked', [lockName, timeoutSec]);
    if (!res || !res[0] || res[0].locked !== 1) {
      // Release phone lock if loan lock acquisition failed
      if (params.cleanMobile) {
        await connection.query('SELECT RELEASE_LOCK(?)', [getLockName('cust_ph', params.cleanMobile)]);
      }
      return false;
    }
  }

  return true;
}

/**
 * Releases MySQL named advisory locks for phone and/or loan number.
 */
export async function releaseCustomerLocks(
  connection: PoolConnection,
  params: { cleanMobile?: string; cleanLoan?: string }
): Promise<void> {
  try {
    if (params.cleanMobile) {
      await connection.query('SELECT RELEASE_LOCK(?)', [getLockName('cust_ph', params.cleanMobile)]);
    }
    if (params.cleanLoan) {
      await connection.query('SELECT RELEASE_LOCK(?)', [getLockName('cust_ln', params.cleanLoan)]);
    }
  } catch (err) {
    console.error('Error releasing customer locks:', err);
  }
}

/**
 * Verifies that Customer Loan Number and Customer Phone Number are globally UNIQUE
 * across all customers, shops, and hierarchies.
 * 
 * Supports both CREATE checks and UPDATE checks (via excludeCustomerId),
 * as well as allowExistingMobile for the coupon sale flow where a customer
 * can receive multiple coupons under their existing record.
 */
export async function checkCustomerUniqueness(
  db: Pool | PoolConnection,
  params: CustomerUniquenessCheckParams
): Promise<CustomerValidationResult> {
  const cleanMobile = params.mobile ? normalizeCustomerMobile(params.mobile) : undefined;
  const cleanLoan = params.loan_number !== undefined ? normalizeLoanNumber(params.loan_number) : undefined;
  const excludeId = params.excludeCustomerId ? Number(params.excludeCustomerId) : undefined;

  let phoneError: string | undefined;
  let loanError: string | undefined;
  let existingCustId: number | undefined;

  // 1. Phone number validation & duplicate check
  if (params.mobile !== undefined) {
    if (!cleanMobile || !isValidCustomerMobile(cleanMobile)) {
      return {
        valid: false,
        phoneError: 'Valid 10-digit mobile number starting with 6, 7, 8, or 9 is required.',
        errorMessage: 'Valid 10-digit mobile number starting with 6, 7, 8, or 9 is required.'
      };
    }

    let phoneQuery = 'SELECT id, name, mobile FROM customers WHERE mobile = ?';
    const phoneParams: any[] = [cleanMobile];
    if (excludeId) {
      phoneQuery += ' AND id != ?';
      phoneParams.push(excludeId);
    }
    phoneQuery += ' LIMIT 1';

    const [phoneRows]: any = await db.query(phoneQuery, phoneParams);
    if (phoneRows.length > 0) {
      existingCustId = phoneRows[0].id;
      if (!params.allowExistingMobile) {
        phoneError = 'Customer phone number already exists.';
      }
    }
  }

  // 2. Loan number validation & duplicate check
  if (params.loan_number !== undefined) {
    if (!cleanLoan || cleanLoan.length === 0) {
      return {
        valid: false,
        loanError: 'Loan Number is required.',
        errorMessage: 'Loan Number is required.'
      };
    }

    if (cleanLoan.length > 100) {
      return {
        valid: false,
        loanError: 'Loan Number exceeds maximum allowed length of 100 characters.',
        errorMessage: 'Loan Number exceeds maximum allowed length of 100 characters.'
      };
    }

    // For loan number uniqueness, excludeId ONLY applies during explicit customer profile update (excludeCustomerId).
    // It NEVER excludes existingCustomerId from mobile number lookup, ensuring strict global loan uniqueness across all coupon issues.
    let custLoanQuery = 'SELECT id, name, loan_number FROM customers WHERE TRIM(loan_number) = ?';
    const custLoanParams: any[] = [cleanLoan];
    if (excludeId) {
      custLoanQuery += ' AND id != ?';
      custLoanParams.push(excludeId);
    }
    custLoanQuery += ' LIMIT 1';

    const [custLoanRows]: any = await db.query(custLoanQuery, custLoanParams);

    // Also check customer_coupons table for transaction-level loan number
    let ccLoanQuery = 'SELECT id, customer_id, loan_number FROM customer_coupons WHERE TRIM(loan_number) = ?';
    const ccLoanParams: any[] = [cleanLoan];
    if (excludeId) {
      ccLoanQuery += ' AND customer_id != ?';
      ccLoanParams.push(excludeId);
    }
    ccLoanQuery += ' LIMIT 1';

    const [ccLoanRows]: any = await db.query(ccLoanQuery, ccLoanParams);

    if (custLoanRows.length > 0 || ccLoanRows.length > 0) {
      loanError = 'Loan number already exists.';
    }
  }

  // 3. Assemble combined result
  if (phoneError && loanError) {
    return {
      valid: false,
      phoneError,
      loanError,
      errorMessage: `${loanError} ${phoneError}`,
      cleanMobile,
      cleanLoanNumber: cleanLoan,
      existingCustomerId: existingCustId
    };
  }

  if (phoneError) {
    return {
      valid: false,
      phoneError,
      errorMessage: phoneError,
      cleanMobile,
      cleanLoanNumber: cleanLoan,
      existingCustomerId: existingCustId
    };
  }

  if (loanError) {
    return {
      valid: false,
      loanError,
      errorMessage: loanError,
      cleanMobile,
      cleanLoanNumber: cleanLoan
    };
  }

  return {
    valid: true,
    cleanMobile,
    cleanLoanNumber: cleanLoan
  };
}
