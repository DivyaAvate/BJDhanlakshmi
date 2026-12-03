/**
 * ============================================================================
 * DRAW LIST SNAPSHOT — fast data source for the /admin/draws location list
 * ============================================================================
 * getDrawScopes() (SQL) re-scans every customer-assigned coupon of the ZSM twice per level, and
 * getUnmappedRetailers() scans them again: on the live data that is 9 scans of ~72k joined rows plus
 * the campaign-wide conflict scan, 11-20 s per GET /api/draw/workflow/status.
 *
 * This module reads the expensive part ONCE (every customer_coupons row joined to its coupon and
 * customer, plus coupon totals per retailer), keeps it in memory with coupons / customers / loans
 * interned to integers, and derives every level's counts from it. Everything a draw or a revert
 * changes is still read FRESH on every request: winners (previous-winner exclusion), draw_batches
 * (completed / in progress), rules, locations, hierarchy users, retailers and bsm_locations. So the
 * list is correct straight after a draw without reloading the snapshot.
 *
 * The counts reproduce getDrawScopes()/getUnmappedRetailers() exactly: scope membership comes from
 * the same SQL WHERE clauses (buildScopeCondition) run on the small retailers table; the previous-
 * winner rule, MySQL TRIM/UPPER and case-insensitive comparisons are mirrored; loan grouping uses
 * the same normalizeLoanKey() and LOAN_NUMBER_PATTERN as buildLoanEntries(). The scope objects are
 * then built by the SAME assembleDrawScopes()/mapUnmappedRetailerRows() code as the SQL path.
 * scripts/compare-draw-list.ts checks old vs new output field by field.
 *
 * Only the list view uses this. Draw execution, assertLevelUnlocked() and executeWorkflowDraw()
 * keep the authoritative SQL path.
 *
 * Snapshot freshness (customer_coupons / customers / coupons.retailer_id):
 *   - reloaded when the cheap fingerprint (row counts + max ids) changes: inserts and deletes;
 *   - reloaded after invalidateDrawListSnapshot(): server.ts calls it on every mutating API request
 *     except the draw-flow routes, which never write these tables;
 *   - refreshed in the background once older than REFRESH_AFTER_MS, and reloaded synchronously
 *     once older than MAX_AGE_MS: bounds the staleness of in-place UPDATEs made outside the app.
 * While the draw screen is in use (a list request in the last KEEP_WARM_MS) a background timer keeps
 * the snapshot younger than REFRESH_AFTER_MS and reloads it shortly after an invalidation, so a list
 * request (e.g. after NEXT) does not have to wait for a reload.
 */
import { Pool } from 'mysql2/promise';
import { buildConflictMap, getLoanNumberRegex, GlobalLoanMapping, normalizeLoanKey, PoolSummary } from './drawPool';
import {
  assembleDrawScopes,
  buildScopeCondition,
  DrawLevel,
  EXCLUDED_WINNER_LOANS_SQL,
  mapUnmappedRetailerRows,
} from './luckyDrawService';

const REFRESH_AFTER_MS = 2 * 60 * 1000;
const MAX_AGE_MS = 10 * 60 * 1000;
const KEEP_WARM_MS = 60 * 60 * 1000;
const KEEP_WARM_TICK_MS = 15 * 1000;

/**
 * One customer_coupons row (JOIN coupons, LEFT JOIN customers), column-wise.
 * Index fields are interned ids (0..n-1); -1 = NULL.
 */
interface Snapshot {
  n: number;
  coupon: Int32Array; // coupons.id (primary key)
  customer: Int32Array; // customer_coupons.customer_id (interned)
  customerRaw: (number | null)[]; // customer_coupons.customer_id
  retailer: (number | null)[]; // coupons.retailer_id
  customerExists: Uint8Array; // LEFT JOIN customers matched
  customerEligible: Uint8Array; // ... AND customers.is_disqualified = FALSE
  loan: Int32Array; // normalizeLoanKey(cc.loan_number, c.loan_number) — buildLoanEntries' key
  loanExpr: Int32Array; // loanKeySql('cc','c') as a case-insensitive key — COUNT(DISTINCT loanExpr)
  couponCi: string[]; // case-insensitive key of customer_coupons.coupon_id
  cLoanCi: string[]; // UPPER(COALESCE(NULLIF(TRIM(c.loan_number),''),''))
  ccLoanCi: string[]; // UPPER(COALESCE(NULLIF(TRIM(cc.loan_number),''),''))
  ccLoanRaw: any[];
  cLoanRaw: any[];
  loanKeys: string[]; // interned loan -> key
  loanIndex: Map<string, number>;
  loanJunk: Uint8Array; // loan fails LOAN_NUMBER_PATTERN
  loanPattern: string;
  counts: { coupons: number; customers: number; loanExprs: number };
  eligibleRowsByRetailer: Map<number, Int32Array>; // rows with an eligible customer
  assignedCouponsByRetailer: Map<number, number>; // distinct coupons with any customer_coupons row
  couponsPerRetailer: Map<number, number>; // all coupons of the retailer
  fingerprint: string;
  generation: number;
  loadedAt: number;
  loadMs: number;
}

let cache: Snapshot | null = null;
let generation = 0;
let inflight: { generation: number; promise: Promise<Snapshot> } | null = null;
/** Campaign-wide conflict map: valid for one snapshot + one retailer -> location/BSM mapping. */
let conflictCache: { snap: Snapshot; retailerKey: string; conflictLoans: Uint8Array } | null = null;
let lastUsedAt = 0;
let keepWarmTimer: ReturnType<typeof setInterval> | null = null;

/** Forces the next list request to reload the snapshot. Cheap; call after any write to coupon data. */
export function invalidateDrawListSnapshot(): void {
  generation++;
}

/**
 * Loads the snapshot in the background now, and keeps it warm while the draw screen is in use
 * (see the header). Call once at server start-up. Never throws.
 */
export function startDrawListSnapshotKeepWarm(pool: Pool): void {
  if (keepWarmTimer) return;
  const refresh = (reason: string) =>
    readFingerprint(pool)
      .then((fp) => startLoad(pool, fp))
      .catch((err) => console.error(`[DrawListSnapshot] ${reason} load failed:`, err?.message || err));
  refresh('initial');
  keepWarmTimer = setInterval(() => {
    if (Date.now() - lastUsedAt > KEEP_WARM_MS || inflight) return;
    const stale = !cache || cache.generation !== generation || Date.now() - cache.loadedAt > REFRESH_AFTER_MS;
    if (stale) refresh('keep-warm');
  }, KEEP_WARM_TICK_MS);
  keepWarmTimer.unref?.();
}

// --- MySQL-equivalent string handling (utf8mb4_unicode_ci: case-insensitive, trailing spaces ignored)
const mysqlTrim = (s: string) => s.replace(/^ +/, '').replace(/ +$/, '');
const ciKey = (s: string) => s.replace(/ +$/, '').toUpperCase();
const nullIfBlank = (v: unknown): string | null => {
  if (v === null || v === undefined) return null;
  const t = mysqlTrim(String(v));
  return t === '' ? null : t;
};

async function readFingerprint(pool: Pool): Promise<string> {
  const [rows]: any = await pool.query(
    `SELECT (SELECT COUNT(*) FROM customer_coupons) AS cc_n,
            (SELECT MAX(id) FROM customer_coupons) AS cc_max,
            (SELECT COUNT(*) FROM customers) AS c_n,
            (SELECT MAX(id) FROM customers) AS c_max,
            (SELECT COUNT(*) FROM coupons) AS cou_n`
  );
  const r = rows?.[0] || {};
  return [r.cc_n, r.cc_max, r.c_n, r.c_max, r.cou_n].map((v) => String(v ?? '')).join(':');
}

function interner() {
  const map = new Map<string | number, number>();
  return {
    map,
    id(key: string | number): number {
      let v = map.get(key);
      if (v === undefined) map.set(key, (v = map.size));
      return v;
    },
  };
}

async function loadSnapshot(pool: Pool, fingerprint: string, gen: number): Promise<Snapshot> {
  const started = Date.now();
  const [[raw], [retailerCounts]]: any = await Promise.all([
    pool.query(
      `SELECT cc.coupon_id,
              cou.id AS coupon_key,
              cc.customer_id,
              cc.loan_number AS cc_loan_number,
              c.id AS c_id,
              c.loan_number AS customer_loan_number,
              c.is_disqualified AS c_disq,
              cou.retailer_id
         FROM customer_coupons cc
         JOIN coupons cou ON cou.id = cc.coupon_id
         LEFT JOIN customers c ON c.id = cc.customer_id`
    ),
    pool.query(`SELECT retailer_id, COUNT(*) AS n FROM coupons WHERE retailer_id IS NOT NULL GROUP BY retailer_id`),
  ]);

  const n = raw.length;
  const coupons = interner(), customers = interner(), loans = interner(), loanExprs = interner();
  const s: Snapshot = {
    n,
    coupon: new Int32Array(n),
    customer: new Int32Array(n),
    customerRaw: new Array(n),
    retailer: new Array(n),
    customerExists: new Uint8Array(n),
    customerEligible: new Uint8Array(n),
    loan: new Int32Array(n),
    loanExpr: new Int32Array(n),
    couponCi: new Array(n),
    cLoanCi: new Array(n),
    ccLoanCi: new Array(n),
    ccLoanRaw: new Array(n),
    cLoanRaw: new Array(n),
    loanKeys: [],
    loanIndex: loans.map as Map<string, number>,
    loanJunk: new Uint8Array(0),
    loanPattern: getLoanNumberRegex().source,
    counts: { coupons: 0, customers: 0, loanExprs: 0 },
    eligibleRowsByRetailer: new Map(),
    assignedCouponsByRetailer: new Map(),
    couponsPerRetailer: new Map(),
    fingerprint,
    generation: gen,
    loadedAt: 0,
    loadMs: 0,
  };
  const eligibleRows = new Map<number, number[]>();
  const assigned = new Map<number, Set<number>>();
  for (let i = 0; i < n; i++) {
    const r = raw[i];
    const ccLoan = nullIfBlank(r.cc_loan_number);
    const cLoan = nullIfBlank(r.customer_loan_number);
    const loanExpr = ccLoan ?? cLoan;
    const exists = r.c_id !== null && r.c_id !== undefined;
    // `c.is_disqualified = FALSE`: NULL does not match
    const eligible = exists && r.c_disq !== null && r.c_disq !== undefined && Number(r.c_disq) === 0;
    const customerRaw = r.customer_id === null || r.customer_id === undefined ? null : Number(r.customer_id);
    const retailer = r.retailer_id === null || r.retailer_id === undefined ? null : Number(r.retailer_id);
    const loanKey = normalizeLoanKey(r.cc_loan_number, r.customer_loan_number);

    s.coupon[i] = coupons.id(String(r.coupon_key));
    s.customer[i] = customerRaw === null ? -1 : customers.id(customerRaw);
    s.customerRaw[i] = customerRaw;
    s.retailer[i] = retailer;
    s.customerExists[i] = exists ? 1 : 0;
    s.customerEligible[i] = eligible ? 1 : 0;
    s.loan[i] = loanKey === null ? -1 : loans.id(loanKey);
    s.loanExpr[i] = loanExpr === null ? -1 : loanExprs.id(ciKey(loanExpr.toUpperCase()));
    s.couponCi[i] = ciKey(String(r.coupon_id));
    s.cLoanCi[i] = cLoan === null ? '' : ciKey(cLoan.toUpperCase());
    s.ccLoanCi[i] = ccLoan === null ? '' : ciKey(ccLoan.toUpperCase());
    s.ccLoanRaw[i] = r.cc_loan_number;
    s.cLoanRaw[i] = r.customer_loan_number;

    if (retailer !== null) {
      let a = assigned.get(retailer);
      if (!a) assigned.set(retailer, (a = new Set()));
      a.add(s.coupon[i]);
      if (eligible) {
        let e = eligibleRows.get(retailer);
        if (!e) eligibleRows.set(retailer, (e = []));
        e.push(i);
      }
    }
  }
  s.loanKeys = Array.from(loans.map.keys()) as string[];
  const regex = getLoanNumberRegex();
  s.loanJunk = new Uint8Array(s.loanKeys.length);
  for (let l = 0; l < s.loanKeys.length; l++) s.loanJunk[l] = regex.test(s.loanKeys[l]) ? 0 : 1;
  s.counts = { coupons: coupons.map.size, customers: customers.map.size, loanExprs: loanExprs.map.size };
  for (const [rid, rows] of eligibleRows) s.eligibleRowsByRetailer.set(rid, Int32Array.from(rows));
  for (const [rid, set] of assigned) s.assignedCouponsByRetailer.set(rid, set.size);
  for (const r of retailerCounts || []) s.couponsPerRetailer.set(Number(r.retailer_id), Number(r.n || 0));
  s.loadedAt = Date.now();
  s.loadMs = s.loadedAt - started;
  return s;
}

function startLoad(pool: Pool, fingerprint: string): Promise<Snapshot> {
  const gen = generation;
  if (inflight && inflight.generation === gen) return inflight.promise;
  const promise = loadSnapshot(pool, fingerprint, gen)
    .then((snap) => {
      if (!cache || snap.loadedAt >= cache.loadedAt) cache = snap;
      return snap;
    })
    .finally(() => {
      if (inflight?.promise === promise) inflight = null;
    });
  inflight = { generation: gen, promise };
  return promise;
}

async function getSnapshot(pool: Pool): Promise<{ snap: Snapshot; source: 'cache' | 'loaded' }> {
  lastUsedAt = Date.now();
  const fingerprint = await readFingerprint(pool);
  const now = Date.now();
  if (
    cache &&
    cache.generation === generation &&
    cache.fingerprint === fingerprint &&
    cache.loanPattern === getLoanNumberRegex().source &&
    now - cache.loadedAt < MAX_AGE_MS
  ) {
    if (now - cache.loadedAt > REFRESH_AFTER_MS) {
      startLoad(pool, fingerprint).catch((err) => console.error('[DrawListSnapshot] background refresh failed:', err));
    }
    return { snap: cache, source: 'cache' };
  }
  return { snap: await startLoad(pool, fingerprint), source: 'loaded' };
}

/** Request-scoped memo for repeated identical reads (isDiamond1Zsm / rules per location). */
function memoPool(pool: Pool): Pool {
  const memo = new Map<string, Promise<any>>();
  return new Proxy(pool, {
    get(target: any, prop) {
      if (prop === 'query') {
        return (sql: any, params?: any) => {
          const key = `${typeof sql === 'string' ? sql : JSON.stringify(sql)}\u0000${JSON.stringify(params ?? null)}`;
          let p: Promise<any> | undefined = memo.get(key);
          if (!p) {
            p = target.query(sql, params) as Promise<any>;
            memo.set(key, p);
          }
          return p;
        };
      }
      const v = target[prop];
      return typeof v === 'function' ? v.bind(target) : v;
    },
  }) as Pool;
}

/**
 * Loans that buildLoanEntries() would mark as a conflict. A scope's pool rows are a subset of the
 * rows loadConflictingLoans() reads (customer exists, retailer exists, same customer/retailer/
 * location/BSM values), so a loan has more than one customer/retailer/location/BSM inside a scope
 * only if it does campaign-wide, and merging in the campaign-wide mapping of a conflicting loan
 * always leaves more than one. Hence: conflict in a scope <=> loan is in the campaign-wide map.
 */
function conflictLoansFor(snap: Snapshot, retailerById: Map<number, { location_id: any; bsm_id: any }>, retailerKey: string): Uint8Array {
  if (conflictCache && conflictCache.snap === snap && conflictCache.retailerKey === retailerKey) return conflictCache.conflictLoans;
  const rows: any[] = [];
  for (let i = 0; i < snap.n; i++) {
    const rid = snap.retailer[i];
    if (!snap.customerExists[i] || rid === null) continue;
    const ret = retailerById.get(rid);
    if (!ret) continue;
    rows.push({
      customer_id: snap.customerRaw[i],
      cc_loan_number: snap.ccLoanRaw[i],
      customer_loan_number: snap.cLoanRaw[i],
      retailer_id: rid,
      location_id: ret.location_id,
      bsm_id: ret.bsm_id,
    });
  }
  const map: Map<string, GlobalLoanMapping> = buildConflictMap(rows);
  const conflictLoans = new Uint8Array(snap.loanKeys.length);
  for (const key of map.keys()) {
    const l = snap.loanIndex.get(key);
    if (l !== undefined) conflictLoans[l] = 1;
  }
  conflictCache = { snap, retailerKey, conflictLoans };
  return conflictLoans;
}

export interface WorkflowScopesFromSnapshot {
  BSM: any[];
  ASM: any[];
  RSM: any[];
  ZSM: any[];
  unmapped: ReturnType<typeof mapUnmappedRetailerRows>;
  timings: Record<string, number>;
}

/**
 * All four levels' scopes (same objects as getDrawScopes()) plus getUnmappedRetailers(), for one ZSM.
 */
export async function loadWorkflowScopesFromSnapshot(rawPool: Pool, zsmId: number): Promise<WorkflowScopesFromSnapshot> {
  const timings: Record<string, number> = {};
  const t0 = Date.now();
  const pool = memoPool(rawPool);
  const levels: DrawLevel[] = ['BSM', 'ASM', 'RSM', 'ZSM'];

  const scopeMembershipSql = (level: DrawLevel) => {
    const cond = buildScopeCondition(level, null, zsmId);
    return rawPool.query(
      `SELECT DISTINCT r.id AS retailer_id, ${cond.scopeGroupExpr} AS scope_id
         FROM retailers r
         ${cond.joinSql}
        WHERE ${cond.whereSql}`,
      cond.params
    );
  };

  const [snapResult, [retailerRows], [winnerCustomers], [winnerCoupons], [excludedLoans], [unmappedRows], ...membership]: any =
    await Promise.all([
      getSnapshot(rawPool),
      rawPool.query('SELECT id, location_id, bsm_id FROM retailers ORDER BY id'),
      rawPool.query('SELECT DISTINCT customer_id FROM winners WHERE customer_id IS NOT NULL'),
      rawPool.query('SELECT DISTINCT coupon_id FROM winners WHERE coupon_id IS NOT NULL'),
      rawPool.query(`SELECT * FROM (${EXCLUDED_WINNER_LOANS_SQL}) AS ex_set`),
      rawPool.query(
        // getUnmappedRetailers() without the coupon join: hierarchy checks on the retailers table only.
        `SELECT
           r.id AS retailer_id,
           r.shop_name,
           r.owner_name,
           r.contact_no,
           r.location_id,
           l.location_name,
           l.zsm_id,
           r.bsm_id,
           COALESCE(bsm.full_name, bsm.name) AS bsm_name,
           bsm.role AS bsm_role,
           bsm.status AS bsm_status,
           EXISTS (
             SELECT 1
             FROM bsm_locations bl
             JOIN locations bl_loc ON bl_loc.id = bl.location_id
             WHERE bl.bsm_id = r.bsm_id
               AND bl.location_id = r.location_id
               AND bl_loc.zsm_id = ?
           ) AS has_valid_bsm_location
         FROM retailers r
         LEFT JOIN locations l ON l.id = r.location_id
         LEFT JOIN hierarchy_users bsm ON bsm.id = r.bsm_id
         WHERE r.role = 'Retailer'
           AND r.payment_status = 'Paid'
           AND r.is_disqualified = FALSE
           AND (l.zsm_id = ? OR bsm.path LIKE CONCAT('/', ?, '/%'))
         HAVING (
           r.bsm_id IS NULL
           OR bsm_role IS NULL
           OR bsm_role != 'BSM'
           OR bsm_status != 'Active'
           OR has_valid_bsm_location = 0
         )`,
        [zsmId, zsmId, zsmId]
      ),
      ...levels.map(scopeMembershipSql),
    ]);
  const { snap, source } = snapResult as { snap: Snapshot; source: string };
  timings.snapshot_load_ms = source === 'loaded' ? snap.loadMs : 0;
  timings.queries_ms = Date.now() - t0;

  // --- Retailer mapping + campaign-wide conflicts ---
  const t1 = Date.now();
  const retailerById = new Map<number, { location_id: any; bsm_id: any }>();
  for (const r of retailerRows || []) retailerById.set(Number(r.id), { location_id: r.location_id, bsm_id: r.bsm_id });
  const retailerKey = (retailerRows || []).map((r: any) => `${r.id}:${r.location_id}:${r.bsm_id}`).join(',');
  const conflictLoans = conflictLoansFor(snap, retailerById, retailerKey);
  timings.conflicts_ms = Date.now() - t1;

  // --- Previous-winner rule (notPreviousWinnerSql), evaluated once per row and cached for this request ---
  const winnerCustomerSet = new Set<number>((winnerCustomers || []).map((r: any) => Number(r.customer_id)));
  const winnerCouponSet = new Set<string>((winnerCoupons || []).map((r: any) => ciKey(String(r.coupon_id))));
  const excludedLoanSet = new Set<string>(
    (excludedLoans || []).map((r: any) => ciKey(String(Object.values(r)[0] ?? ''))).filter((k: string) => k !== '')
  );
  const prevFlag = new Int8Array(snap.n).fill(-1);
  const isPreviousWinner = (i: number): boolean => {
    let f = prevFlag[i];
    if (f === -1) {
      const cid = snap.customerRaw[i];
      f =
        (cid !== null && winnerCustomerSet.has(cid)) ||
        winnerCouponSet.has(snap.couponCi[i]) ||
        (snap.cLoanCi[i] !== '' && excludedLoanSet.has(snap.cLoanCi[i])) ||
        (snap.ccLoanCi[i] !== '' && excludedLoanSet.has(snap.ccLoanCi[i]))
          ? 1
          : 0;
      prevFlag[i] = f;
    }
    return f === 1;
  };

  // --- Per scope counts. DISTINCT via "last stamped by scope #k" arrays (no per-scope Sets). ---
  const t2 = Date.now();
  const couponStamp = new Int32Array(snap.counts.coupons);
  const customerStamp = new Int32Array(snap.counts.customers);
  const missingCustomerStamp = new Int32Array(snap.counts.customers);
  const prevLoanStamp = new Int32Array(snap.counts.loanExprs);
  const loanStamp = new Int32Array(snap.loanKeys.length);
  let stamp = 0;

  const perLevel: any[][] = [];
  let assembleMs = 0;
  for (let li = 0; li < levels.length; li++) {
    const retailersOfScope = new Map<number, Set<number>>();
    for (const r of membership[li][0] || []) {
      const sid = Number(r.scope_id || 0);
      if (!sid) continue;
      let set = retailersOfScope.get(sid);
      if (!set) retailersOfScope.set(sid, (set = new Set()));
      set.add(Number(r.retailer_id));
    }

    const countsByScope = new Map<number, any>();
    const builtByScope = new Map<number, PoolSummary>();
    for (const [sid, retailerIds] of retailersOfScope) {
      stamp++;
      let totalCoupons = 0, issued = 0, customers = 0, prevLoans = 0;
      let poolRows = 0, missingRows = 0, missingCustomers = 0, junk = 0, conflict = 0, eligible = 0;
      let hasCoupons = false;
      for (const rid of retailerIds) {
        const total = snap.couponsPerRetailer.get(rid);
        if (total !== undefined) {
          hasCoupons = true;
          totalCoupons += total;
        }
        const rows = snap.eligibleRowsByRetailer.get(rid);
        if (!rows) continue;
        for (let k = 0; k < rows.length; k++) {
          const i = rows[k];
          const c = snap.coupon[i];
          if (couponStamp[c] !== stamp) { couponStamp[c] = stamp; issued++; }
          const cu = snap.customer[i];
          if (customerStamp[cu] !== stamp) { customerStamp[cu] = stamp; customers++; }
          if (isPreviousWinner(i)) {
            const le = snap.loanExpr[i];
            if (le >= 0 && prevLoanStamp[le] !== stamp) { prevLoanStamp[le] = stamp; prevLoans++; }
            continue;
          }
          // Pool row (buildLoanEntries input)
          poolRows++;
          const l = snap.loan[i];
          if (l < 0) {
            missingRows++;
            if (missingCustomerStamp[cu] !== stamp) { missingCustomerStamp[cu] = stamp; missingCustomers++; }
            continue;
          }
          if (loanStamp[l] === stamp) continue;
          loanStamp[l] = stamp;
          if (snap.loanJunk[l]) junk++;
          else if (conflictLoans[l]) conflict++;
          else eligible++;
        }
      }
      if (hasCoupons) {
        countsByScope.set(sid, {
          scope_id: sid,
          issued_coupons: issued,
          customer_assigned_coupons: issued,
          total_retailer_coupons: totalCoupons,
          total_customers: customers,
          previously_excluded_winners: prevLoans,
        });
      }
      if (poolRows > 0) {
        builtByScope.set(sid, {
          eligible_entries: eligible,
          excluded_missing_loan_rows: missingRows,
          excluded_junk_loans: junk,
          excluded_conflict_loans: conflict,
          issues_count: missingCustomers + junk + conflict,
        });
      }
    }
    const ta = Date.now();
    perLevel.push(await assembleDrawScopes(pool, levels[li], zsmId, countsByScope, builtByScope));
    assembleMs += Date.now() - ta;
  }
  timings.counts_ms = Date.now() - t2 - assembleMs;
  timings.assemble_ms = assembleMs;

  // --- Unmapped retailers: attach assigned-coupon counts from the snapshot ---
  const unmappedWithCounts = (unmappedRows || [])
    .map((r: any) => {
      const count = snap.assignedCouponsByRetailer.get(Number(r.retailer_id)) || 0;
      return { ...r, assigned_coupons_count: count, total_retailer_coupons: count };
    })
    .filter((r: any) => r.assigned_coupons_count > 0)
    .sort((a: any, b: any) => b.assigned_coupons_count - a.assigned_coupons_count || Number(a.retailer_id) - Number(b.retailer_id));
  const unmapped = mapUnmappedRetailerRows(unmappedWithCounts, zsmId);
  timings.total_ms = Date.now() - t0;

  return { BSM: perLevel[0], ASM: perLevel[1], RSM: perLevel[2], ZSM: perLevel[3], unmapped, timings };
}
