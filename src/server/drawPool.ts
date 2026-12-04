/**
 * ============================================================================
 * DRAW POOL — UNIQUE LOAN NUMBER ENTRIES (docs/DRAW_RULES.md §5, §13)
 * ============================================================================
 * The draw entry is the UNIQUE loan_number, never the coupon:
 *   loan = UPPER(TRIM(customer_coupons.loan_number)), falling back to customers.loan_number
 *          only when the customer_coupons value is empty.
 *   One entry per loan, whatever number of coupons it holds (coupons = audit reference only).
 *
 * Loans that must NOT be drawn are excluded and reported as data issues (never resolved silently):
 *   - MISSING_LOAN_NUMBER        a customer-assigned coupon with no loan number at all
 *   - JUNK_LOAN_NUMBER           loan does not match LOAN_NUMBER_PATTERN (default ^[A-Z]{2}[0-9]{9}$, case-insensitive)
 *   - CONFLICT_MULTIPLE_CUSTOMERS  the loan is assigned to more than one customer (campaign-wide)
 *   - CONFLICT_MULTIPLE_RETAILERS  the loan's coupons sit under more than one retailer (campaign-wide)
 *   - CONFLICT_MULTIPLE_BRANCHES   the loan's coupons sit under more than one BSM or location (campaign-wide)
 * Conflicts are evaluated across the WHOLE campaign, not only inside the scope being drawn,
 * so a loan split across two branches is excluded from both branches' draws.
 */
import crypto from 'crypto';
import { levelLabel } from '../utils/levelLabels';

export const DEFAULT_LOAN_NUMBER_PATTERN = '^[A-Z]{2}[0-9]{9}$';
export const LOAN_DRAW_ALGORITHM_VERSION = 'HMAC-SHA256-REJECT-V2-LOAN';

export function getLoanNumberRegex(): RegExp {
  const src = String(process.env.LOAN_NUMBER_PATTERN || '').trim() || DEFAULT_LOAN_NUMBER_PATTERN;
  try {
    return new RegExp(src, 'i');
  } catch {
    console.error(`[DrawPool] Invalid LOAN_NUMBER_PATTERN "${src}", falling back to ${DEFAULT_LOAN_NUMBER_PATTERN}`);
    return new RegExp(DEFAULT_LOAN_NUMBER_PATTERN, 'i');
  }
}

/** SQL expression for the canonical loan key. Aliases: cc = customer_coupons, c = customers. */
export function loanKeySql(cc = 'cc', c = 'c'): string {
  return `UPPER(COALESCE(NULLIF(TRIM(${cc}.loan_number), ''), NULLIF(TRIM(${c}.loan_number), '')))`;
}

export function normalizeLoanKey(ccLoan: unknown, customerLoan: unknown): string | null {
  const a = ccLoan === null || ccLoan === undefined ? '' : String(ccLoan).trim();
  if (a) return a.toUpperCase();
  const b = customerLoan === null || customerLoan === undefined ? '' : String(customerLoan).trim();
  return b ? b.toUpperCase() : null;
}

/** Code-unit (locale independent) comparison, used for every canonical ordering. */
export function compareCodeUnit(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export interface PoolRow {
  coupon_id: string;
  customer_id: number;
  customer_name?: string | null;
  customer_mobile?: string | null;
  cc_loan_number?: string | null;
  customer_loan_number?: string | null;
  retailer_id: number;
  shop_name?: string | null;
  location_id: number | null;
  bsm_id: number | null;
  bsm_path?: string | null;
}

export interface LoanEntry {
  loan_number: string;
  customer_id: number;
  customer_name: string;
  customer_mobile: string;
  retailer_id: number;
  shop_name: string;
  location_id: number | null;
  bsm_id: number | null;
  asm_id: number | null;
  rsm_id: number | null;
  zsm_id: number | null;
  coupon_ids: string[];
  reference_coupon_id: string;
  coupon_count: number;
}

export type DataIssueType =
  | 'MISSING_LOAN_NUMBER'
  | 'JUNK_LOAN_NUMBER'
  | 'CONFLICT_MULTIPLE_CUSTOMERS'
  | 'CONFLICT_MULTIPLE_RETAILERS'
  | 'CONFLICT_MULTIPLE_BRANCHES';

export interface DataIssue {
  type: DataIssueType;
  loan_number: string | null;
  customer_ids: number[];
  retailer_ids: number[];
  location_ids: number[];
  bsm_ids: number[];
  coupon_ids: string[];
  detail: string;
}

export interface GlobalLoanMapping {
  customer_ids: number[];
  retailer_ids: number[];
  location_ids: number[];
  bsm_ids: number[];
}

export function hierarchyFromPath(path: string | null | undefined): { zsm_id: number | null; rsm_id: number | null; asm_id: number | null } {
  const seg = String(path || '').split('/').filter(Boolean).map((s) => Number(s));
  const val = (i: number) => (Number.isFinite(seg[i]) && seg[i] > 0 ? seg[i] : null);
  return { zsm_id: val(0), rsm_id: val(1), asm_id: val(2) };
}

const uniqNums = (xs: any[]) => Array.from(new Set(xs.filter((x) => x !== null && x !== undefined).map(Number))).sort((a, b) => a - b);

/**
 * Campaign-wide map of every loan that is mapped to more than one customer, retailer,
 * BSM or location. Computed from ALL customer-assigned records (not only the scope).
 */
export async function loadConflictingLoans(db: any): Promise<Map<string, GlobalLoanMapping>> {
  const [rows]: any = await db.query(
    `SELECT cc.customer_id,
            cc.loan_number AS cc_loan_number,
            c.loan_number AS customer_loan_number,
            r.id AS retailer_id,
            r.location_id,
            r.bsm_id
       FROM customer_coupons cc
       JOIN customers c ON c.id = cc.customer_id
       JOIN coupons cou ON cou.id = cc.coupon_id
       JOIN retailers r ON r.id = cou.retailer_id`
  );
  return buildConflictMap(rows || []);
}

/**
 * Pure part of loadConflictingLoans(): campaign-wide rows (customer_id, cc_loan_number,
 * customer_loan_number, retailer_id, location_id, bsm_id) -> loans mapped to more than one
 * customer / retailer / BSM / location.
 */
export function buildConflictMap(rows: Iterable<{
  customer_id: unknown;
  cc_loan_number: unknown;
  customer_loan_number: unknown;
  retailer_id: unknown;
  location_id: unknown;
  bsm_id: unknown;
}>): Map<string, GlobalLoanMapping> {
  const acc = new Map<string, {
    customers: Set<number>;
    retailers: Set<number>;
    locations: Set<number>;
    bsms: Set<number>;
  }>();
  for (const r of rows as Iterable<any>) {
    const key = normalizeLoanKey(r.cc_loan_number, r.customer_loan_number);
    if (!key) continue;
    let bucket = acc.get(key);
    if (!bucket) {
      bucket = { customers: new Set(), retailers: new Set(), locations: new Set(), bsms: new Set() };
      acc.set(key, bucket);
    }
    if (r.customer_id !== null && r.customer_id !== undefined) bucket.customers.add(Number(r.customer_id));
    if (r.retailer_id !== null && r.retailer_id !== undefined) bucket.retailers.add(Number(r.retailer_id));
    if (r.location_id !== null && r.location_id !== undefined) bucket.locations.add(Number(r.location_id));
    if (r.bsm_id !== null && r.bsm_id !== undefined) bucket.bsms.add(Number(r.bsm_id));
  }
  const map = new Map<string, GlobalLoanMapping>();
  const sortSet = (s: Set<number>) => Array.from(s).sort((a, b) => a - b);
  for (const [key, b] of acc) {
    if (b.customers.size > 1 || b.retailers.size > 1 || b.locations.size > 1 || b.bsms.size > 1) {
      map.set(key, {
        customer_ids: sortSet(b.customers),
        retailer_ids: sortSet(b.retailers),
        location_ids: sortSet(b.locations),
        bsm_ids: sortSet(b.bsms),
      });
    }
  }
  return map;
}

export interface BuiltPool {
  entries: LoanEntry[];
  issues: DataIssue[];
  stats: {
    assigned_coupon_rows: number;
    eligible_entries: number;
    excluded_missing_loan_rows: number;
    excluded_junk_loans: number;
    excluded_conflict_loans: number;
  };
}

/**
 * Pure aggregation: eligible customer-assigned coupon rows of ONE scope -> unique loan entries + issues.
 * `rows` must already be scope-filtered and previous-winner-filtered by the caller.
 */
export function buildLoanEntries(rows: PoolRow[], conflicts: Map<string, GlobalLoanMapping>, loanRegex: RegExp = getLoanNumberRegex()): BuiltPool {
  const issues: DataIssue[] = [];
  const byLoan = new Map<string, PoolRow[]>();
  const missing: PoolRow[] = [];

  for (const row of rows || []) {
    const loan = normalizeLoanKey(row.cc_loan_number, row.customer_loan_number);
    if (!loan) { missing.push(row); continue; }
    if (!byLoan.has(loan)) byLoan.set(loan, []);
    byLoan.get(loan)!.push(row);
  }

  if (missing.length) {
    const byCustomer = new Map<number, PoolRow[]>();
    for (const r of missing) {
      if (!byCustomer.has(r.customer_id)) byCustomer.set(r.customer_id, []);
      byCustomer.get(r.customer_id)!.push(r);
    }
    for (const [customerId, rs] of byCustomer) {
      issues.push({
        type: 'MISSING_LOAN_NUMBER',
        loan_number: null,
        customer_ids: [customerId],
        retailer_ids: uniqNums(rs.map((r) => r.retailer_id)),
        location_ids: uniqNums(rs.map((r) => r.location_id)),
        bsm_ids: uniqNums(rs.map((r) => r.bsm_id)),
        coupon_ids: rs.map((r) => String(r.coupon_id)).sort(compareCodeUnit),
        detail: 'Customer-assigned coupon(s) without any loan number',
      });
    }
  }

  const entries: LoanEntry[] = [];
  let junk = 0, conflict = 0;
  for (const [loan, rs] of byLoan) {
    const couponIds = rs.map((r) => String(r.coupon_id)).sort(compareCodeUnit);
    const local = {
      customer_ids: uniqNums(rs.map((r) => r.customer_id)),
      retailer_ids: uniqNums(rs.map((r) => r.retailer_id)),
      location_ids: uniqNums(rs.map((r) => r.location_id)),
      bsm_ids: uniqNums(rs.map((r) => r.bsm_id)),
    };
    if (!loanRegex.test(loan)) {
      junk++;
      issues.push({ type: 'JUNK_LOAN_NUMBER', loan_number: loan, ...local, coupon_ids: couponIds,
        detail: `Loan number does not match the required pattern ${loanRegex.source}` });
      continue;
    }
    const g = conflicts.get(loan);
    const merged = {
      customer_ids: uniqNums([...(g?.customer_ids || []), ...local.customer_ids]),
      retailer_ids: uniqNums([...(g?.retailer_ids || []), ...local.retailer_ids]),
      location_ids: uniqNums([...(g?.location_ids || []), ...local.location_ids]),
      bsm_ids: uniqNums([...(g?.bsm_ids || []), ...local.bsm_ids]),
    };
    let type: DataIssueType | null = null;
    if (merged.customer_ids.length > 1) type = 'CONFLICT_MULTIPLE_CUSTOMERS';
    else if (merged.location_ids.length > 1 || merged.bsm_ids.length > 1) type = 'CONFLICT_MULTIPLE_BRANCHES';
    else if (merged.retailer_ids.length > 1) type = 'CONFLICT_MULTIPLE_RETAILERS';
    if (type) {
      conflict++;
      issues.push({ type, loan_number: loan, ...merged, coupon_ids: couponIds,
        detail: type === 'CONFLICT_MULTIPLE_CUSTOMERS'
          ? `Loan assigned to ${merged.customer_ids.length} different customers`
          : type === 'CONFLICT_MULTIPLE_BRANCHES'
            ? `Loan's coupons sit under more than one ${levelLabel('BSM')}/location`
            : `Loan's coupons sit under ${merged.retailer_ids.length} different retailers` });
      continue;
    }
    // Deterministic reference row: the one holding the lowest coupon_id (code-unit order).
    const ref = rs.slice().sort((a, b) => compareCodeUnit(String(a.coupon_id), String(b.coupon_id)))[0];
    const h = hierarchyFromPath(ref.bsm_path);
    entries.push({
      loan_number: loan,
      customer_id: Number(ref.customer_id),
      customer_name: ref.customer_name || 'Customer',
      customer_mobile: ref.customer_mobile || '',
      retailer_id: Number(ref.retailer_id),
      shop_name: ref.shop_name || 'Retailer',
      location_id: ref.location_id === null || ref.location_id === undefined ? null : Number(ref.location_id),
      bsm_id: ref.bsm_id === null || ref.bsm_id === undefined ? null : Number(ref.bsm_id),
      asm_id: h.asm_id,
      rsm_id: h.rsm_id,
      zsm_id: h.zsm_id,
      coupon_ids: couponIds,
      reference_coupon_id: couponIds[0],
      coupon_count: couponIds.length,
    });
  }

  entries.sort((a, b) => compareCodeUnit(a.loan_number, b.loan_number));
  issues.sort((a, b) => compareCodeUnit(a.type + (a.loan_number || ''), b.type + (b.loan_number || '')));
  return {
    entries,
    issues,
    stats: {
      assigned_coupon_rows: (rows || []).length,
      eligible_entries: entries.length,
      excluded_missing_loan_rows: missing.length,
      excluded_junk_loans: junk,
      excluded_conflict_loans: conflict,
    },
  };
}

/** The counts of a BuiltPool that scope lists show (no entries, no issue details). */
export interface PoolSummary {
  eligible_entries: number;
  excluded_missing_loan_rows: number;
  excluded_junk_loans: number;
  excluded_conflict_loans: number;
  issues_count: number;
}

export function summarizeBuiltPool(b: BuiltPool): PoolSummary {
  return {
    eligible_entries: b.entries.length,
    excluded_missing_loan_rows: b.stats.excluded_missing_loan_rows,
    excluded_junk_loans: b.stats.excluded_junk_loans,
    excluded_conflict_loans: b.stats.excluded_conflict_loans,
    issues_count: b.issues.length,
  };
}

// ---------------------------------------------------------------------------
// Selection with verifiable proof
// ---------------------------------------------------------------------------

/** Deterministic HMAC-SHA256 counter stream with 32-bit rejection sampling (no modulo bias). */
export function seededRandomInt(seedHex: string): (max: number) => number {
  const key = Buffer.from(String(seedHex || '').trim(), 'hex');
  if (!key.length) throw new Error('Invalid seedHex');
  const ctr = Buffer.alloc(4);
  let counter = 0, block: Buffer = Buffer.alloc(0), off = 0;
  const TWO32 = 0x100000000;
  const next = () => {
    if (off >= block.length) { ctr.writeUInt32BE(counter++, 0); block = crypto.createHmac('sha256', key).update(ctr).digest(); off = 0; }
    const v = block.readUInt32BE(off); off += 4; return v;
  };
  return (max: number) => {
    if (!Number.isFinite(max) || max <= 1) return 0;
    const limit = TWO32 - (TWO32 % max);
    let v: number;
    do { v = next(); } while (v >= limit);
    return v % max;
  };
}

export function seededShuffle<T>(items: T[], seedHex: string): T[] {
  const arr = [...items];
  const rand = seededRandomInt(seedHex);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Proof candidate = [loan_number, customer_id, reference_coupon_id], sorted by loan_number. */
export type LoanCandidate = [string, number, string];

export interface LoanSlot { prize_id: number; name?: string; tier?: number; reveal_order?: number; [k: string]: any }

export interface LoanSelection<S extends LoanSlot = LoanSlot> {
  selected: { entry: LoanCandidate; slot: S }[];
  proof: {
    algorithm_version: string;
    seed_hex: string;
    candidates_hash: string;
    candidate_count: number;
    candidates_json: string;
    prize_slots_json: string;
    winners_hash: string;
    canonical_winners: { prize_id: number; loan_number: string; customer_id: number; coupon_id: string; reveal_order: number }[];
  };
}

const sha256 = (s: string) => crypto.createHash('sha256').update(s, 'utf8').digest('hex');

/**
 * Uniform draw over unique loan entries:
 *  - candidates sorted by loan_number, shuffled with seeded unbiased Fisher-Yates;
 *  - walk the shuffled list, skipping a loan whose customer already won in THIS draw
 *    (previous-draw winners are already removed from the pool by the caller);
 *  - stop when every prize slot is filled. Coupon counts play NO part in the odds.
 */
export function selectLoanWinnersWithProof<S extends LoanSlot>(
  candidatesIn: LoanCandidate[],
  slots: S[],
  seedHex?: string
): LoanSelection<S> {
  const seed = (seedHex ? String(seedHex).trim().toLowerCase() : crypto.randomBytes(32).toString('hex'));
  const seen = new Set<string>();
  const candidates: LoanCandidate[] = [];
  for (const c of candidatesIn) {
    const loan = String(c[0]).trim().toUpperCase();
    if (!loan || seen.has(loan)) continue; // a loan can appear only once
    seen.add(loan);
    candidates.push([loan, Number(c[1]), String(c[2])]);
  }
  candidates.sort((a, b) => compareCodeUnit(a[0], b[0]));
  const candidatesJson = JSON.stringify(candidates);
  const canonicalSlots = slots.map((s, i) => ({
    prize_id: Number(s.prize_id),
    name: String(s.name || s.prize_name || ''),
    tier: Number(s.tier || 0),
    reveal_order: Number(s.reveal_order ?? i + 1),
  }));

  const shuffled = seededShuffle(candidates, seed);
  const pickedCustomers = new Set<number>();
  const selected: { entry: LoanCandidate; slot: S }[] = [];
  for (const cand of shuffled) {
    if (selected.length >= slots.length) break;
    if (pickedCustomers.has(cand[1])) continue;
    pickedCustomers.add(cand[1]);
    selected.push({ entry: cand, slot: slots[selected.length] });
  }
  const canonicalWinners = selected.map((s, i) => ({
    prize_id: Number(s.slot.prize_id),
    loan_number: s.entry[0],
    customer_id: s.entry[1],
    coupon_id: s.entry[2],
    reveal_order: Number(s.slot.reveal_order ?? i + 1),
  }));
  return {
    selected,
    proof: {
      algorithm_version: LOAN_DRAW_ALGORITHM_VERSION,
      seed_hex: seed,
      candidates_hash: sha256(candidatesJson),
      candidate_count: candidates.length,
      candidates_json: candidatesJson,
      prize_slots_json: JSON.stringify(canonicalSlots),
      winners_hash: sha256(JSON.stringify(canonicalWinners)),
      canonical_winners: canonicalWinners,
    },
  };
}

/** Groups data issues by type for summaries. */
export function summarizeIssues(issues: DataIssue[]): Record<DataIssueType, number> {
  const out: Record<DataIssueType, number> = {
    MISSING_LOAN_NUMBER: 0, JUNK_LOAN_NUMBER: 0, CONFLICT_MULTIPLE_CUSTOMERS: 0,
    CONFLICT_MULTIPLE_RETAILERS: 0, CONFLICT_MULTIPLE_BRANCHES: 0,
  };
  for (const i of issues) out[i.type]++;
  return out;
}
