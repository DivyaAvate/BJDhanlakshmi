import React, { useState, useEffect, useCallback } from 'react';
import {
  Ticket,
  FlaskConical,
  Plus,
  Send,
  RotateCcw,
  Trash2,
  Search,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Users,
  MapPin,
  RefreshCw,
  Package,
  Award,
} from 'lucide-react';
import { formatISTDateTime } from '../../utils/timezone';
import { levelLabel } from '../../utils/levelLabels';

type DrawLevel = 'BSM' | 'ASM' | 'RSM' | 'ZSM';
type StatusFilter = 'ALL' | 'AVAILABLE' | 'ASSIGNED' | 'USED';

interface StockSummary {
  global_total: number;
  global_available: number;
  global_assigned: number;
  global_used: number;
  scope_total: number;
  scope_available: number;
  scope_assigned: number;
  scope_used: number;
}

interface TestAssignmentRow {
  coupon_id: string;
  customer_id: number | null;
  customer_name: string | null;
  customer_mobile: string | null;
  loan_number: string | null;
  location_id: number | null;
  location_name: string | null;
  bsm_id: number | null;
  bsm_name: string | null;
  zsm_id: number | null;
  retailer_name: string | null;
  status: 'AVAILABLE' | 'ASSIGNED' | 'USED';
  batch_id: string | null;
  prize_name: string | null;
  assigned_at: string | null;
  created_at: string;
}

interface ScopeOption {
  scope_id: number;
  scope_name: string;
  bsm_name?: string | null;
  genuine_assigned_coupons?: number;
  customer_assigned_coupons: number;
  eligible_unique_customers: number;
  min_coupons_required: number;
  total_gifts: number;
  is_locked: boolean;
  is_completed: boolean;
  lock_reason: string | null;
}

interface Props {
  getAdminToken: () => string;
  onDataChanged?: () => void;
  refreshTrigger?: number;
}

export const TestCouponAssignmentSection: React.FC<Props> = ({ getAdminToken, onDataChanged, refreshTrigger }) => {
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Selectors & Filters
  const [zsms, setZsms] = useState<{ id: number; name: string; full_name?: string; label: string }[]>([]);
  const [zsmId, setZsmId] = useState<number>(472);
  const [drawLevel, setDrawLevel] = useState<DrawLevel>('BSM');
  const [scopes, setScopes] = useState<ScopeOption[]>([]);
  const [scopeId, setScopeId] = useState<number>(0);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [search, setSearch] = useState('');
  const [scopeFilterOnly, setScopeFilterOnly] = useState(false);

  // Stock & Assignments
  const [envInfo, setEnvInfo] = useState<{
    canIssueTestCoupons: boolean;
    dbName: string;
    appEnv: string;
    rejectionReason: string | null;
  } | null>(null);
  const [stockSummary, setStockSummary] = useState<StockSummary>({
    global_total: 0,
    global_available: 0,
    global_assigned: 0,
    global_used: 0,
    scope_total: 0,
    scope_available: 0,
    scope_assigned: 0,
    scope_used: 0,
  });
  const [assignments, setAssignments] = useState<TestAssignmentRow[]>([]);

  // Form inputs
  const [prepareCount, setPrepareCount] = useState<number>(250);
  const [assignCount, setAssignCount] = useState<number>(250);
  const [couponsPerCustomer, setCouponsPerCustomer] = useState<number>(1);
  const [cleanupConfirmMode, setCleanupConfirmMode] = useState<'RELEASE_TO_STOCK' | 'PURGE_UNASSIGNED' | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const token = getAdminToken();
      const params = new URLSearchParams();
      params.set('zsmId', String(zsmId));
      params.set('drawLevel', drawLevel);
      if (scopeId && scopeFilterOnly) {
        params.set('scopeId', String(scopeId));
      } else if (scopeId) {
        // Still pass scopeId so scope stock stats calculate for chosen scope, unless filtering table
        params.set('scopeId', String(scopeId));
      }
      params.set('statusFilter', statusFilter);
      if (search.trim()) params.set('search', search.trim());

      const res = await fetch(`/api/admin/draw-revert/test-coupons/overview?${params.toString()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Failed to load test coupon assignment data.');
      }

      setEnvInfo(data.environment || null);
      setZsms(data.zsms || []);
      setScopes(data.scopes || []);
      setStockSummary(data.stockSummary);
      setAssignments(data.assignments || []);

      // Auto-select first clean sandbox-ready pending location if current scopeId is unset or not in list
      const incomingScopes: ScopeOption[] = data.scopes || [];
      if (incomingScopes.length > 0 && !incomingScopes.some((s) => s.scope_id === scopeId)) {
        const cleanPending = incomingScopes.find(
          (s) => !s.is_completed && Number(s.genuine_assigned_coupons || 0) === 0
        );
        const firstPending = incomingScopes.find((s) => !s.is_completed);
        const chosen = cleanPending || firstPending || incomingScopes[0];
        setScopeId(chosen.scope_id);
      } else if (incomingScopes.length === 0) {
        setScopeId(0);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Unable to load test coupon assignment state.');
    } finally {
      setLoading(false);
    }
  }, [getAdminToken, zsmId, drawLevel, scopeId, scopeFilterOnly, statusFilter, search]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview, refreshTrigger]);

  const selectedScope = scopes.find((s) => s.scope_id === scopeId) || null;
  const minThreshold = selectedScope?.min_coupons_required || (drawLevel === 'BSM' ? 250 : 1);
  const currentAssignedInScope = Number(selectedScope?.customer_assigned_coupons || 0);
  const neededToUnlock = Math.max(0, minThreshold - currentAssignedInScope);
  const exceedsAvailableStock = assignCount > stockSummary.global_available;

  const handlePrepareStock = async () => {
    if (!scopeId || prepareCount <= 0 || envInfo?.canIssueTestCoupons === false) return;
    setSubmitting(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const token = getAdminToken();
      const res = await fetch('/api/admin/draw-revert/test-coupons/prepare-stock', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          zsmId,
          drawLevel,
          scopeId,
          count: prepareCount,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Failed to prepare CPN-TEST-* stock.');
      }
      await loadOverview();
      onDataChanged?.();
      setSuccessMsg(data.message || `Prepared ${data.created_count} CPN-TEST-* stock coupons.`);
    } catch (err: any) {
      setErrorMsg(err.message || 'Error preparing CPN-TEST-* test coupon stock.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAssignTestCoupons = async () => {
    if (!scopeId || assignCount <= 0 || envInfo?.canIssueTestCoupons === false) return;
    if (exceedsAvailableStock) {
      setErrorMsg(
        `Cannot assign ${assignCount} coupons: only ${stockSummary.global_available} unassigned CPN-TEST-* coupons available in test stock. Prepare test stock first.`
      );
      return;
    }
    setSubmitting(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const token = getAdminToken();
      const res = await fetch('/api/admin/draw-revert/test-coupons/assign', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          zsmId,
          drawLevel,
          scopeId,
          count: assignCount,
          couponsPerCustomer,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Failed to assign test coupons.');
      }
      await loadOverview();
      onDataChanged?.();
      setSuccessMsg(data.message || 'Test coupons assigned successfully.');
    } catch (err: any) {
      setErrorMsg(err.message || 'Error assigning CPN-TEST-* coupons.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCleanupTestAllocations = async (mode: 'RELEASE_TO_STOCK' | 'PURGE_UNASSIGNED') => {
    setSubmitting(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const token = getAdminToken();
      const res = await fetch('/api/admin/draw-revert/test-coupons/cleanup', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          zsmId,
          drawLevel,
          scopeId: scopeFilterOnly ? scopeId : null,
          mode,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Failed to clean up test allocations.');
      }
      setCleanupConfirmMode(null);
      await loadOverview();
      onDataChanged?.();
      setSuccessMsg(data.message || 'Test coupon cleanup completed.');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to clean up test coupon allocations.');
    } finally {
      setSubmitting(false);
    }
  };

  const renderStatusPill = (status: TestAssignmentRow['status']) => {
    if (status === 'USED') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
          <Award className="w-3 h-3" />
          Used (Winner)
        </span>
      );
    }
    if (status === 'ASSIGNED') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
          <CheckCircle2 className="w-3 h-3" />
          Assigned (Eligible)
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
        <Package className="w-3 h-3" />
        Available Stock
      </span>
    );
  };

  return (
    <section
      id="test-coupon-assignment-section"
      className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden"
    >
      {/* Header */}
      <div className="px-5 py-4 bg-gradient-to-r from-[#0B1F3A] to-[#132f57] text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-white/10 border border-[#C79A3B]/50 text-[#E2C47E] flex items-center justify-center shrink-0">
            <FlaskConical className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-extrabold tracking-wide uppercase">
              TEST COUPON ASSIGNMENT
            </h2>
            <p className="text-xs text-slate-300">
              Prepare isolated <code className="text-[#E2C47E] font-mono">CPN-TEST-*</code> stock &amp; assign to{' '}
              <code className="text-[#E2C47E] font-mono">LN-TEST-*</code> customers. Genuine{' '}
              <code className="text-emerald-300 font-mono">DM*</code> coupons &amp; real customers are strictly protected.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {envInfo && (
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                envInfo.canIssueTestCoupons
                  ? 'bg-emerald-950/60 text-emerald-300 border-emerald-500/40'
                  : 'bg-rose-950/60 text-rose-300 border-rose-500/40'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              DB: {envInfo.dbName || 'unknown'}
            </span>
          )}
          <button
            type="button"
            onClick={loadOverview}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-white/10 hover:bg-white/20 text-white cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Sync
          </button>
        </div>
      </div>

      <div className="p-5 space-y-5">
        {/* Isolation Warning if production */}
        {envInfo && !envInfo.canIssueTestCoupons && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{envInfo.rejectionReason || 'Test coupon issuance is blocked in production environments.'}</span>
          </div>
        )}

        {/* Alerts */}
        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
            <button type="button" onClick={() => setErrorMsg('')} className="text-rose-700 font-bold cursor-pointer">
              Dismiss
            </button>
          </div>
        )}

        {successMsg && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{successMsg}</span>
            </div>
            <button type="button" onClick={() => setSuccessMsg('')} className="text-emerald-700 font-bold cursor-pointer">
              Dismiss
            </button>
          </div>
        )}

        {/* Test Coupon Inventory Metrics (CPN-TEST-* ONLY) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-3.5">
            <div className="text-[11px] font-bold uppercase text-amber-800 flex items-center justify-between">
              <span>Available Test Stock</span>
              <Package className="w-4 h-4 text-amber-600" />
            </div>
            <div className="text-2xl font-black text-amber-900 mt-1" data-testid="test-stock-available">
              {stockSummary.global_available.toLocaleString('en-IN')}
            </div>
            <div className="text-[11px] text-amber-700 mt-0.5">
              Scope stock: {stockSummary.scope_available.toLocaleString('en-IN')} unassigned
            </div>
          </div>

          <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5">
            <div className="text-[11px] font-bold uppercase text-emerald-800 flex items-center justify-between">
              <span>Assigned (Eligible)</span>
              <Users className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-black text-emerald-900 mt-1" data-testid="test-stock-assigned">
              {stockSummary.global_assigned.toLocaleString('en-IN')}
            </div>
            <div className="text-[11px] text-emerald-700 mt-0.5">
              In selected scope: {stockSummary.scope_assigned.toLocaleString('en-IN')} ready
            </div>
          </div>

          <div className="rounded-xl border border-purple-200 bg-purple-50/40 p-3.5">
            <div className="text-[11px] font-bold uppercase text-purple-800 flex items-center justify-between">
              <span>Already Used (Won)</span>
              <Award className="w-4 h-4 text-purple-600" />
            </div>
            <div className="text-2xl font-black text-purple-900 mt-1" data-testid="test-stock-used">
              {stockSummary.global_used.toLocaleString('en-IN')}
            </div>
            <div className="text-[11px] text-purple-700 mt-0.5">
              In selected scope: {stockSummary.scope_used.toLocaleString('en-IN')} winners
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="text-[11px] font-bold uppercase text-slate-600 flex items-center justify-between">
              <span>Total CPN-TEST-* Pool</span>
              <Ticket className="w-4 h-4 text-[#0B1F3A]" />
            </div>
            <div className="text-2xl font-black text-[#0B1F3A] mt-1" data-testid="test-stock-total">
              {stockSummary.global_total.toLocaleString('en-IN')}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">DM* genuine coupons excluded</div>
          </div>
        </div>

        {/* Target Location & Hierarchy Selection */}
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                Campaign ({levelLabel('ZSM')})
              </label>
              <select
                aria-label={`Test Assignment Campaign ${levelLabel('ZSM')}`}
                value={zsmId}
                onChange={(e) => {
                  setZsmId(Number(e.target.value));
                  setScopeId(0);
                }}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-800 bg-white"
              >
                {zsms.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                Draw Level
              </label>
              <select
                aria-label="Test Assignment Draw Level"
                value={drawLevel}
                onChange={(e) => {
                  setDrawLevel(e.target.value as DrawLevel);
                  setScopeId(0);
                }}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-800 bg-white"
              >
                <option value="BSM">{levelLabel('BSM')} Level (Location-Wise)</option>
                <option value="ASM">{levelLabel('ASM')} Level</option>
                <option value="RSM">{levelLabel('RSM')} Level</option>
                <option value="ZSM">{levelLabel('ZSM')} Level</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                Target Test Location / Scope
              </label>
              <select
                aria-label="Test Assignment Location Scope"
                value={scopeId}
                onChange={(e) => setScopeId(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-800 bg-white"
              >
                {scopes.length === 0 ? (
                  <option value={0}>No scopes found</option>
                ) : (
                  scopes.map((s) => {
                    const hasReal = Number(s.genuine_assigned_coupons || 0) > 0;
                    const tag = s.is_completed
                      ? '[Completed]'
                      : hasReal
                      ? `[Mixed: ${s.genuine_assigned_coupons} DM*]`
                      : '[Clean Sandbox]';
                    return (
                      <option key={s.scope_id} value={s.scope_id}>
                        {s.scope_name} — {s.customer_assigned_coupons}/{s.min_coupons_required} {tag}
                      </option>
                    );
                  })
                )}
              </select>
            </div>
          </div>

          {selectedScope && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 text-xs">
              <div className="flex flex-wrap items-center gap-3 text-slate-700">
                <span className="inline-flex items-center gap-1 font-bold text-[#0B1F3A]">
                  <MapPin className="w-3.5 h-3.5 text-[#C79A3B]" />
                  {selectedScope.scope_name}
                </span>
                {selectedScope.bsm_name && (
                  <span className="text-slate-600">
                    {levelLabel('BSM')}: <strong>{selectedScope.bsm_name}</strong>
                  </span>
                )}
                <span>
                  Assigned Coupons:{' '}
                  <strong>
                    {selectedScope.customer_assigned_coupons} / {minThreshold} required
                  </strong>
                </span>
                <span>
                  Eligible Customers: <strong>{selectedScope.eligible_unique_customers}</strong>
                </span>
              </div>

              <div>
                {selectedScope.is_completed ? (
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
                    Draw Completed (Revert to Repeat)
                  </span>
                ) : selectedScope.is_locked ? (
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">
                    Locked — Needs +{neededToUnlock} coupons
                  </span>
                ) : (
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
                    Unlocked &amp; Ready for Draw ({selectedScope.total_gifts} Gifts)
                  </span>
                )}
              </div>
            </div>
          )}

          {selectedScope && Number(selectedScope.genuine_assigned_coupons || 0) > 0 && (
            <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[11px] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                Note: <strong>{selectedScope.scope_name}</strong> already has{' '}
                <strong>{selectedScope.genuine_assigned_coupons}</strong> genuine customer coupon(s). For 100% isolated{' '}
                <strong>Verified Test</strong> batches (fully revertible), pick a <strong>[Clean Sandbox]</strong> location with 0 genuine coupons.
              </span>
            </div>
          )}
        </div>

        {/* Action Cards: Step 1 Prepare Test Stock | Step 2 Assign Test Coupons */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Step 1: Prepare CPN-TEST-* Stock */}
          <div className="rounded-xl border border-slate-200 p-4 space-y-3 bg-white">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0B1F3A] flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-amber-600" />
                1. Prepare Test Stock (CPN-TEST-*)
              </h3>
              <div className="flex items-center gap-1">
                {[25, 250, 500].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setPrepareCount(preset)}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-bold border cursor-pointer ${
                      prepareCount === preset
                        ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    +{preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-end gap-2.5">
              <div className="flex-1">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Quantity of New Test Coupons
                </label>
                <input
                  type="number"
                  min={1}
                  max={5000}
                  value={prepareCount}
                  onChange={(e) => setPrepareCount(Math.max(1, Math.min(5000, Number(e.target.value) || 1)))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-800"
                />
              </div>
              <button
                id="prepare-test-stock-btn"
                type="button"
                disabled={submitting || !scopeId || envInfo?.canIssueTestCoupons === false}
                onClick={handlePrepareStock}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-[#0B1F3A] hover:bg-[#132f57] text-[#E2C47E] disabled:opacity-40 cursor-pointer flex items-center gap-1.5 shrink-0"
              >
                <Package className="w-3.5 h-3.5" />
                Prepare Test Stock
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              Generates unassigned <code className="font-mono">CPN-TEST-*</code> coupons on a dedicated sandbox test retailer for this location/hierarchy.
            </p>
          </div>

          {/* Step 2: Assign Test Coupons to Test Customers */}
          <div className="rounded-xl border border-slate-200 p-4 space-y-3 bg-white">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0B1F3A] flex items-center gap-1.5">
                <Send className="w-4 h-4 text-emerald-600" />
                2. Assign Test Coupons to Customers
              </h3>
              <div className="flex items-center gap-1">
                {neededToUnlock > 0 && (
                  <button
                    type="button"
                    onClick={() => setAssignCount(neededToUnlock)}
                    className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 cursor-pointer"
                  >
                    Fill ({neededToUnlock})
                  </button>
                )}
                {[25, 50, 250].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAssignCount(preset)}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-bold border cursor-pointer ${
                      assignCount === preset
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Coupons to Assign
                </label>
                <input
                  type="number"
                  min={1}
                  max={5000}
                  value={assignCount}
                  onChange={(e) => setAssignCount(Math.max(1, Math.min(5000, Number(e.target.value) || 1)))}
                  className={`w-full rounded-xl border px-3 py-2 text-xs font-bold ${
                    exceedsAvailableStock ? 'border-rose-400 bg-rose-50 text-rose-800' : 'border-slate-300 text-slate-800'
                  }`}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Per Test Customer
                </label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={couponsPerCustomer}
                  onChange={(e) => setCouponsPerCustomer(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-800"
                />
              </div>
              <button
                id="assign-test-coupons-btn"
                type="button"
                disabled={submitting || !scopeId || exceedsAvailableStock || envInfo?.canIssueTestCoupons === false}
                onClick={handleAssignTestCoupons}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-40 cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Users className="w-3.5 h-3.5" />
                Assign Test Coupons
              </button>
            </div>

            {exceedsAvailableStock ? (
              <p className="text-[11px] font-semibold text-rose-700">
                Requested {assignCount} exceeds Available Test Stock ({stockSummary.global_available}). Prepare additional{' '}
                <code>CPN-TEST-*</code> stock first to prevent over-allocation.
              </p>
            ) : (
              <p className="text-[11px] text-slate-500">
                Assigns from available <code>CPN-TEST-*</code> stock ({stockSummary.global_available} available) to new{' '}
                <code>Test Customer</code> records. Duplicate assignment is blocked.
              </p>
            )}
          </div>
        </div>

        {/* Safe Cleanup / Reset Bar */}
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="text-xs text-slate-600">
            <strong className="text-slate-800">Test Allocation Reset:</strong> Release unused test customer allocations back to{' '}
            <em>Available Stock</em> or purge unassigned <code>CPN-TEST-*</code> coupons. Active winners &amp; real <code>DM*</code> data are untouched.
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {cleanupConfirmMode ? (
              <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-amber-300">
                <span className="text-[11px] font-bold text-amber-900">
                  {cleanupConfirmMode === 'RELEASE_TO_STOCK'
                    ? 'Confirm release non-winner CPN-TEST-* to stock?'
                    : 'Confirm purge unassigned CPN-TEST-* stock?'}
                </span>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleCleanupTestAllocations(cleanupConfirmMode)}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-rose-600 text-white hover:bg-rose-700 cursor-pointer"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setCleanupConfirmMode(null)}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  disabled={submitting || envInfo?.canIssueTestCoupons === false}
                  onClick={() => setCleanupConfirmMode('RELEASE_TO_STOCK')}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-amber-600" />
                  Release Allocations to Stock
                </button>
                <button
                  type="button"
                  disabled={submitting || envInfo?.canIssueTestCoupons === false}
                  onClick={() => setCleanupConfirmMode('PURGE_UNASSIGNED')}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold bg-white border border-rose-200 text-rose-700 hover:bg-rose-50 disabled:opacity-40 cursor-pointer flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Purge Unassigned Test Stock
                </button>
              </>
            )}
          </div>
        </div>

        {/* Assigned Test Customers & Coupons Table */}
        <div className="border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
            <div className="text-xs font-extrabold text-[#0B1F3A] uppercase tracking-wider">
              Test Coupons &amp; Customer Allocations ({assignments.length} shown)
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 cursor-pointer mr-1">
                <input
                  type="checkbox"
                  checked={scopeFilterOnly}
                  onChange={(e) => setScopeFilterOnly(e.target.checked)}
                />
                Selected Scope Only
              </label>

              <select
                aria-label="Filter Test Allocations Status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white"
              >
                <option value="ALL">All Statuses</option>
                <option value="ASSIGNED">Assigned (Eligible)</option>
                <option value="AVAILABLE">Available Stock</option>
                <option value="USED">Used (Winner)</option>
              </select>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search CPN-TEST, customer, loan..."
                  className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs bg-white w-56"
                />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto max-h-80 overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-white border-b border-slate-200 text-[11px] font-bold text-slate-600 uppercase">
                <tr>
                  <th className="px-3.5 py-2.5">Coupon ID</th>
                  <th className="px-3.5 py-2.5">Test Customer / Loan #</th>
                  <th className="px-3.5 py-2.5">Location &amp; Hierarchy</th>
                  <th className="px-3.5 py-2.5">Assignment Status</th>
                  <th className="px-3.5 py-2.5">Draw Outcome / Batch</th>
                  <th className="px-3.5 py-2.5">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                      Loading CPN-TEST-* allocations...
                    </td>
                  </tr>
                ) : assignments.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                      No CPN-TEST-* records match the current filter. Use Step 1 to prepare test stock.
                    </td>
                  </tr>
                ) : (
                  assignments.map((row) => (
                    <tr key={row.coupon_id} className="hover:bg-slate-50/70">
                      <td className="px-3.5 py-2 font-mono font-bold text-[#0B1F3A] whitespace-nowrap">
                        {row.coupon_id}
                      </td>
                      <td className="px-3.5 py-2">
                        {row.customer_name ? (
                          <div>
                            <div className="font-semibold text-slate-800">{row.customer_name}</div>
                            <div className="text-[11px] font-mono text-slate-500">
                              {row.loan_number || '—'} {row.customer_mobile ? `• ${row.customer_mobile}` : ''}
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-400 italic">Unassigned Stock</span>
                        )}
                      </td>
                      <td className="px-3.5 py-2">
                        <div className="font-semibold text-slate-800">{row.location_name || '—'}</div>
                        <div className="text-[11px] text-slate-500">
                          {row.bsm_name ? `${levelLabel('BSM')}: ${row.bsm_name}` : row.retailer_name || 'Sandbox'}
                        </div>
                      </td>
                      <td className="px-3.5 py-2 whitespace-nowrap">{renderStatusPill(row.status)}</td>
                      <td className="px-3.5 py-2">
                        {row.status === 'USED' ? (
                          <div>
                            <div className="font-bold text-purple-800">{row.prize_name || 'Winner'}</div>
                            <div className="text-[10px] font-mono text-slate-500">{row.batch_id}</div>
                          </div>
                        ) : row.status === 'ASSIGNED' ? (
                          <span className="text-[11px] text-emerald-700 font-medium">Eligible for Draw</span>
                        ) : (
                          <span className="text-[11px] text-slate-400">Ready to Assign</span>
                        )}
                      </td>
                      <td className="px-3.5 py-2 whitespace-nowrap text-[11px] text-slate-500">
                        {formatISTDateTime(row.assigned_at || row.created_at)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
};
