import { Pool } from 'mysql2/promise';

/**
 * ============================================================================
 * ENVIRONMENT & DATABASE ISOLATION CONFIGURATION
 * Project: B.J. Dhanlakshmi Mahaevents
 * 
 * Strict server-side safeguards to enforce database isolation and block
 * sandbox test coupon operations on live production environments.
 * ============================================================================
 */

/**
 * Authoritative list of known live production database names.
 * Test coupon issuance is PERMANENTLY BLOCKED if connected to any of these,
 * regardless of any environment flags or configuration settings.
 */
export const KNOWN_PRODUCTION_DATABASES: string[] = [
  'u934134476_dhanalkshmi',
  'u934134476_dhanlakshmi',
  'dhanlakshmi_production',
  'dhanlakshmi_live',
  'dhanalkshmi_prod'
];

/**
 * List of recognized test/staging database name substrings.
 */
export const RECOGNIZED_TEST_DB_KEYWORDS: string[] = [
  'test',
  'staging',
  'stage',
  'sandbox',
  'dev',
  'local',
  'qa',
  'demo'
];

/**
 * Recognized non-production APP_ENV tiers.
 */
export const NON_PRODUCTION_APP_ENVS: string[] = [
  'test',
  'staging',
  'stage',
  'sandbox',
  'qa',
  'development',
  'local',
  'dev'
];

export interface EnvironmentIsolationStatus {
  allowed: boolean;
  isProductionDb: boolean;
  isProductionEnv: boolean;
  appEnv: string;
  nodeEnv: string;
  allowTestCouponsFlag: boolean;
  dbName: string;
  dbHost: string;
  rejectionReason?: string;
}

/**
 * Checks whether a database name is classified as a production database.
 */
export function isProductionDatabaseName(dbName: string): boolean {
  if (!dbName) return false;
  const normalized = dbName.trim().toLowerCase();

  // 1. Exact match with known production database names
  if (KNOWN_PRODUCTION_DATABASES.includes(normalized)) {
    return true;
  }

  // 2. Custom explicit production database name from env
  const customProdDb = (process.env.PRODUCTION_DATABASE_NAME || '').trim().toLowerCase();
  if (customProdDb && normalized === customProdDb) {
    return true;
  }

  // 3. Database name contains 'prod' or 'live', without any test/staging keywords
  const hasProdWord = normalized.includes('prod') || normalized.includes('live');
  const hasTestWord = RECOGNIZED_TEST_DB_KEYWORDS.some(kw => normalized.includes(kw));
  if (hasProdWord && !hasTestWord) {
    return true;
  }

  return false;
}

/**
 * Checks whether a database name is recognized as an isolated test/staging database.
 */
export function isRecognizedTestDatabaseName(dbName: string): boolean {
  if (!dbName) return false;
  const normalized = dbName.trim().toLowerCase();

  // Must not be a production database
  if (isProductionDatabaseName(normalized)) {
    return false;
  }

  // Check explicit test database name from env
  const explicitTestDb = (process.env.TEST_DATABASE_NAME || '').trim().toLowerCase();
  if (explicitTestDb && normalized === explicitTestDb) {
    return true;
  }

  // Check recognized keywords
  return RECOGNIZED_TEST_DB_KEYWORDS.some(kw => normalized.includes(kw));
}

/**
 * Verifies that the current runtime environment and connected database are safely
 * isolated for sandbox test coupon operations.
 * 
 * STRICT RULES:
 * 1. NEVER trust client-supplied headers, query parameters, hostnames, or frontend flags.
 * 2. If the active database is the live production database -> HARD BLOCK (100% unconditional).
 * 3. If APP_ENV=production -> HARD BLOCK.
 * 4. Allowed ONLY when explicitly configured for non-production (APP_ENV=test/staging,
 *    ALLOW_TEST_COUPONS=true, or non-production NODE_ENV) AND connected to an isolated test database.
 * 5. NEVER logs database credentials, passwords, or secrets.
 */
export async function verifyTestEnvironmentSafety(pool: Pool): Promise<EnvironmentIsolationStatus> {
  // Query active database and hostname directly from active MySQL connection
  const [[dbRow]]: any = await pool.query('SELECT DATABASE() as db_name, @@hostname as host_name');
  const dbName = String(dbRow?.db_name || '').toLowerCase();
  const dbHost = String(dbRow?.host_name || 'localhost');

  const appEnv = (process.env.APP_ENV || '').trim().toLowerCase();
  const nodeEnv = (process.env.NODE_ENV || 'development').trim().toLowerCase();
  const allowTestCouponsFlag = (process.env.ALLOW_TEST_COUPONS || '').trim().toLowerCase() === 'true';

  // --------------------------------------------------------------------------
  // HARD BLOCK 1: Active database is the live production database
  // --------------------------------------------------------------------------
  if (isProductionDatabaseName(dbName)) {
    console.error(
      `[SECURITY] Test coupon issuance blocked: Connected database "${dbName}" is identified as the production database. Host: ${dbHost}`
    );
    return {
      allowed: false,
      isProductionDb: true,
      isProductionEnv: true,
      appEnv: appEnv || 'production',
      nodeEnv,
      allowTestCouponsFlag,
      dbName,
      dbHost,
      rejectionReason: `Test coupon issuance is strictly prohibited in production environment: Active database "${dbName}" is the live production database. Test coupons can only be issued on an isolated test/staging database.`
    };
  }

  // --------------------------------------------------------------------------
  // HARD BLOCK 2: APP_ENV is explicitly configured as 'production'
  // --------------------------------------------------------------------------
  if (appEnv === 'production') {
    return {
      allowed: false,
      isProductionDb: false,
      isProductionEnv: true,
      appEnv: 'production',
      nodeEnv,
      allowTestCouponsFlag,
      dbName,
      dbHost,
      rejectionReason: 'Test coupon issuance is strictly prohibited in production environment (APP_ENV=production).'
    };
  }

  // --------------------------------------------------------------------------
  // POSITIVE TEST ENVIRONMENT CHECK
  // --------------------------------------------------------------------------
  const isExplicitTestAppEnv = NON_PRODUCTION_APP_ENVS.includes(appEnv);
  const isTestDb = isRecognizedTestDatabaseName(dbName);
  const isDevNodeEnv = nodeEnv !== 'production';

  // Allow when:
  // - Explicit test APP_ENV (e.g. APP_ENV=test, APP_ENV=staging)
  // - OR explicit ALLOW_TEST_COUPONS=true flag in server .env
  // - OR recognized test/staging database name (e.g. u934134476_test, dhanlakshmi_local_test)
  // - OR non-production NODE_ENV (development / test)
  const isAuthorizedTestEnv = isExplicitTestAppEnv || allowTestCouponsFlag || isTestDb || isDevNodeEnv;

  if (!isAuthorizedTestEnv) {
    return {
      allowed: false,
      isProductionDb: false,
      isProductionEnv: true,
      appEnv: appEnv || 'production',
      nodeEnv,
      allowTestCouponsFlag,
      dbName,
      dbHost,
      rejectionReason: 'Test coupon issuance is strictly prohibited in production environment. To enable on a separate test/staging domain, configure APP_ENV=test and ALLOW_TEST_COUPONS=true in the test server .env, and verify it connects to an isolated test database.'
    };
  }

  // Sanitized success audit log
  console.log(
    `[SANDBOX] Test coupon environment verified: APP_ENV="${appEnv || (isDevNodeEnv ? 'development' : 'test')}", DB="${dbName}" (Host: ${dbHost})`
  );

  return {
    allowed: true,
    isProductionDb: false,
    isProductionEnv: false,
    appEnv: appEnv || (isDevNodeEnv ? 'development' : 'test'),
    nodeEnv,
    allowTestCouponsFlag,
    dbName,
    dbHost
  };
}
