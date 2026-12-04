import React, { useState, useEffect, useCallback } from 'react';
import {
  RotateCcw,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Search,
  Filter,
  CheckCircle2,
  XCircle,
  Clock,
  History,
  X,
  Lock,
  Layers,
  MapPin,
  RefreshCw,
} from 'lucide-react';
import { formatISTDateTime } from '../../utils/timezone';
import { TestCouponAssignmentSection } from '../../components/admin/TestCouponAssignmentSection';
import { CampaignLevelResetSection } from '../../components/admin/CampaignLevelResetSection';
import { levelLabel } from '../../utils/levelLabels';

type DrawLevel = 'BSM' | 'ASM' | 'RSM' | 'ZSM';
type RevertMode = 'BATCH' | 'LOCATION' | 'LEVEL';

interface BatchRow {
  id: number;
  batch_id: string;
  campaign_zsm_id: number;
  campaign_name: string;
  draw_level: DrawLevel;
  scope_id: number;
  location_name: string;
  prize_name: string;
  total_winners_count: number;
  revealed_winners_count: number;
  allocations_count: number;
  draw_date: string;
  status: 'COMPLETED' | 'IN_PROGRESS' | 'REVERTED' | 'FAILED';
  reverted_at?: string | null;
  reverted_by_admin?: string | null;
  revert_reason?: string | null;
  test_winners_count: number;
  test_classification: 'VERIFIED_TEST' | 'MIXED_TEST' | 'PRODUCTION';
  test_evidence_reason: string;
  can_revert: boolean;
  can_bulk_reset: boolean;
}

interface PreviewResponse {
  success: boolean;
  mode: RevertMode;
  eligibleBatches: BatchRow[];
  protectedBatches: BatchRow[];
  alreadyRevertedCount: number;
  totalBatchesAffected: number;
  totalWinnersAffected: number;
  totalAllocationsAffected: number;
  prizeBreakdown: {
    prize_id: number;
    prize_name: string;
    zsm_id: number;
    quantity_to_restore: number;
  }[];
}

interface AuditLogRow {
  id: number;
  batch_id: string;
  campaign_zsm_id: number;
  campaign_name: string;
  draw_level: string;
  scope_id: number;
  scope_name: string;
  revert_scope: RevertMode;
  admin_id: number;
  admin_name: string;
  ip_address: string;
  reason: string;
  revert_result: 'SUCCESS' | 'FAILED';
  affected_winners_count: number;
  affected_allocations_count: number;
  affected_winner_ids: number[];
  affected_allocation_ids: number[];
  error_message?: string | null;
  created_at: string;
}

const getAdminToken = () =>
  sessionStorage.getItem('admin_token') ||
  localStorage.getItem('admin_token') ||
  localStorage.getItem('token') ||
  localStorage.getItem('adminToken') ||
  '';

export function AdminDrawRevertPage() {
  const [batches, setBatches] = useState<BatchRow[]>([]);
  const [campaigns, setCampaigns] = useState<{ zsm_id: number; campaign_name: string }[]>([]);
  const [locations, setLocations] = useState<{ draw_level: string; zsm_id: number; scope_id: number; scope_name: string }[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [successMsg, setSuccessMsg] = useState<string>('');

  // Table Filters
  const [filterCampaign, setFilterCampaign] = useState<string>('ALL');
  const [filterLevel, setFilterLevel] = useState<string>('ALL');
  const [filterLocation, setFilterLocation] = useState<string>('ALL');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [filterBatchId, setFilterBatchId] = useState<string>('');
  const [filterDateFrom, setFilterDateFrom] = useState<string>('');
  const [filterDateTo, setFilterDateTo] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState<string>('');

  // Bulk Test Location / Test Level Controls
  const [bulkCampaignId, setBulkCampaignId] = useState<number>(472);
  const [bulkLocLevel, setBulkLocLevel] = useState<DrawLevel>('BSM');
  const [bulkLocName, setBulkLocName] = useState<string>('');
  const [bulkResetLevel, setBulkResetLevel] = useState<DrawLevel>('BSM');

  // Preview & Confirmation Modal State
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [previewLoading, setPreviewLoading] = useState<boolean>(false);
  const [previewData, setPreviewData] = useState<PreviewResponse | null>(null);
  const [pendingPayload, setPendingPayload] = useState<{
    mode: RevertMode;
    batchId?: string;
    zsmId?: number;
    drawLevel?: DrawLevel;
    scopeId?: number;
    scopeName?: string;
  } | null>(null);
  const [reasonInput, setReasonInput] = useState<string>('');
  const [confirmChecked, setConfirmChecked] = useState<boolean>(false);
  const [confirmPhrase, setConfirmPhrase] = useState<string>('');
  const [executing, setExecuting] = useState<boolean>(false);
  const [modalError, setModalError] = useState<string>('');
  const [testSectionRefreshKey, setTestSectionRefreshKey] = useState<number>(0);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const token = getAdminToken();
      const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};

      const params = new URLSearchParams();
      if (filterCampaign !== 'ALL') params.set('zsmId', filterCampaign);
      if (filterLevel !== 'ALL') params.set('drawLevel', filterLevel);
      if (filterLocation !== 'ALL') params.set('location', filterLocation);
      if (filterStatus !== 'ALL') params.set('status', filterStatus);
      if (filterBatchId.trim()) params.set('batchId', filterBatchId.trim());
      if (filterDateFrom) params.set('dateFrom', filterDateFrom);
      if (filterDateTo) params.set('dateTo', filterDateTo);
      if (searchTerm.trim()) params.set('search', searchTerm.trim());

      const auditParams = new URLSearchParams();
      if (filterCampaign !== 'ALL') auditParams.set('zsmId', filterCampaign);
      if (filterLevel !== 'ALL') auditParams.set('drawLevel', filterLevel);

      const [batchRes, auditRes] = await Promise.all([
        fetch(`/api/admin/draw-revert/batches?${params.toString()}`, { headers }),
        fetch(`/api/admin/draw-revert/audit-logs?${auditParams.toString()}`, { headers }),
      ]);

      const batchJson = await batchRes.json();
      const auditJson = await auditRes.json();

      if (!batchRes.ok || !batchJson.success) {
        throw new Error(batchJson.message || 'Failed to fetch draw batches');
      }
      setBatches(batchJson.batches || []);
      setCampaigns(batchJson.campaigns || []);
      setLocations(batchJson.locations || []);

      if (auditRes.ok && auditJson.success) {
        setAuditLogs(auditJson.logs || []);
      }

      if (batchJson.campaigns?.length > 0 && !batchJson.campaigns.some((c: any) => c.zsm_id === bulkCampaignId)) {
        setBulkCampaignId(batchJson.campaigns[0].zsm_id);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Unable to load draw revert management data.');
    } finally {
      setLoading(false);
    }
  }, [
    filterCampaign,
    filterLevel,
    filterLocation,
    filterStatus,
    filterBatchId,
    filterDateFrom,
    filterDateTo,
    searchTerm,
    bulkCampaignId,
  ]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Distinct location list for selected bulk campaign + level
  const bulkLocationOptions = Array.from(
    new Set(
      locations
        .filter((l) => l.zsm_id === bulkCampaignId && l.draw_level === bulkLocLevel)
        .map((l) => l.scope_name)
    )
  );

  useEffect(() => {
    if (bulkLocationOptions.length > 0 && !bulkLocationOptions.includes(bulkLocName)) {
      setBulkLocName(bulkLocationOptions[0]);
    } else if (bulkLocationOptions.length === 0) {
      setBulkLocName('');
    }
  }, [bulkCampaignId, bulkLocLevel, locations, bulkLocName]);

  const openRevertPreview = async (payload: {
    mode: RevertMode;
    batchId?: string;
    zsmId?: number;
    drawLevel?: DrawLevel;
    scopeId?: number;
    scopeName?: string;
  }) => {
    setPendingPayload(payload);
    setPreviewData(null);
    setReasonInput('');
    setConfirmChecked(false);
    setConfirmPhrase('');
    setModalError('');
    setModalOpen(true);
    setPreviewLoading(true);

    try {
      const token = getAdminToken();
      const res = await fetch('/api/admin/draw-revert/preview', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Failed to compute revert preview.');
      }
      setPreviewData(data);
    } catch (err: any) {
      setModalError(err.message || 'Unable to preview affected draw records.');
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleConfirmExecute = async () => {
    if (!pendingPayload || !previewData || previewData.eligibleBatches.length === 0) return;

    const cleanReason = reasonInput.trim();
    if (cleanReason.length < 3) {
      setModalError('Please enter a clear revert reason (minimum 3 characters).');
      return;
    }
    if (!confirmChecked) {
      setModalError('Please confirm that you verified the affected batches and impact preview.');
      return;
    }
    if (pendingPayload.mode !== 'BATCH' && confirmPhrase.trim().toUpperCase() !== 'REVERT') {
      setModalError('Please type REVERT in the confirmation box to proceed with bulk test revert.');
      return;
    }

    setExecuting(true);
    setModalError('');
    try {
      const token = getAdminToken();
      const res = await fetch('/api/admin/draw-revert/execute', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          ...pendingPayload,
          reason: cleanReason,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Revert operation failed.');
      }

      setModalOpen(false);
      setSuccessMsg(data.message || 'Test draw revert completed successfully.');
      setTestSectionRefreshKey((k) => k + 1);
      await loadAll();
    } catch (err: any) {
      setModalError(err.message || 'Failed to execute revert.');
    } finally {
      setExecuting(false);
    }
  };

  const completedCount = batches.filter((b) => b.status === 'COMPLETED').length;
  const revertedCount = batches.filter((b) => b.status === 'REVERTED').length;
  const verifiedTestCount = batches.filter((b) => b.test_classification === 'VERIFIED_TEST' && b.status !== 'REVERTED').length;
  const protectedCount = batches.filter((b) => b.test_classification === 'PRODUCTION' && b.status !== 'REVERTED').length;

  const renderStatusBadge = (status: BatchRow['status']) => {
    if (status === 'COMPLETED') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
          <CheckCircle2 className="w-3.5 h-3.5" />
          Completed
        </span>
      );
    }
    if (status === 'REVERTED') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-300">
          <RotateCcw className="w-3.5 h-3.5" />
          Reverted
        </span>
      );
    }
    if (status === 'IN_PROGRESS') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
          <Clock className="w-3.5 h-3.5" />
          In Progress
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
        <XCircle className="w-3.5 h-3.5" />
        Failed
      </span>
    );
  };

  const renderTestEvidenceBadge = (b: BatchRow) => {
    if (b.test_classification === 'VERIFIED_TEST') {
      return (
        <span
          title={b.test_evidence_reason}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200"
        >
          Verified Test ({b.test_winners_count}/{b.total_winners_count})
        </span>
      );
    }
    if (b.test_classification === 'MIXED_TEST') {
      return (
        <span
          title={b.test_evidence_reason}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-orange-50 text-orange-800 border border-orange-200"
        >
          <AlertTriangle className="w-3 h-3" />
          Mixed ({b.test_winners_count}/{b.total_winners_count} Test)
        </span>
      );
    }
    return (
      <span
        title={b.test_evidence_reason}
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-300"
      >
        <ShieldCheck className="w-3 h-3 text-emerald-700" />
        Genuine Protected
      </span>
    );
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#0B1F3A] text-[#C79A3B] flex items-center justify-center shrink-0">
              <RotateCcw className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#0B1F3A]">Draw Revert / Reset Management</h1>
              <p className="text-xs sm:text-sm text-slate-500">
                Inspect draw batches, safely revert verified test draws, restore prize inventory &amp; audit every action.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-[#0B1F3A] text-[#E2C47E]">
            <Lock className="w-3.5 h-3.5" />
            Admin Only • Genuine Draws Protected
          </span>
          <button
            type="button"
            onClick={loadAll}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Feedback Alerts */}
      {errorMsg && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{errorMsg}</span>
          </div>
          <button type="button" onClick={() => setErrorMsg('')} className="text-rose-600 hover:text-rose-900">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {successMsg && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>{successMsg}</span>
          </div>
          <button type="button" onClick={() => setSuccessMsg('')} className="text-emerald-600 hover:text-emerald-900">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
          <span className="text-xs font-semibold text-slate-500 uppercase">Completed Draws</span>
          <div className="text-2xl font-black text-emerald-700 mt-1">{completedCount}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
          <span className="text-xs font-semibold text-slate-500 uppercase">Reverted Batches</span>
          <div className="text-2xl font-black text-amber-700 mt-1">{revertedCount}</div>
        </div>
        <div className="bg-white rounded-2xl border border-amber-200 bg-amber-50/30 p-4 shadow-2xs">
          <span className="text-xs font-semibold text-amber-800 uppercase">Verified Test Batches</span>
          <div className="text-2xl font-black text-amber-900 mt-1">{verifiedTestCount}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
          <span className="text-xs font-semibold text-slate-500 uppercase">Genuine Protected Draws</span>
          <div className="text-2xl font-black text-[#0B1F3A] mt-1">{protectedCount}</div>
        </div>
      </div>

      {/* Dedicated Test Coupon Assignment Section */}
      <TestCouponAssignmentSection
        getAdminToken={getAdminToken}
        onDataChanged={loadAll}
        refreshTrigger={testSectionRefreshKey}
      />

      {/* Campaign-wide "Revert ALL <LEVEL> draws" (hidden unless DRAW_BULK_RESET_ENABLED=true) */}
      <CampaignLevelResetSection
        getAdminToken={getAdminToken}
        onDataChanged={async () => {
          setTestSectionRefreshKey((k) => k + 1);
          await loadAll();
        }}
        refreshTrigger={testSectionRefreshKey}
      />

      {/* Safeguarded Bulk Operations: Revert Test Location / Reset Test Level */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Card A: Revert Entire Test Location */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-[#0B1F3A] flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#C79A3B]" />
                Revert Entire Test Location
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Previews &amp; reverts only verified test batches for the chosen location. Genuine batches are skipped cleanly.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Campaign</label>
              <select
                value={bulkCampaignId}
                onChange={(e) => setBulkCampaignId(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-800 bg-white"
              >
                {campaigns.map((c) => (
                  <option key={c.zsm_id} value={c.zsm_id}>
                    {c.campaign_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Level</label>
              <select
                value={bulkLocLevel}
                onChange={(e) => setBulkLocLevel(e.target.value as DrawLevel)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-800 bg-white"
              >
                <option value="BSM">{levelLabel('BSM')}</option>
                <option value="ASM">{levelLabel('ASM')}</option>
                <option value="RSM">{levelLabel('RSM')}</option>
                <option value="ZSM">{levelLabel('ZSM')}</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Location / Scope</label>
              <select
                value={bulkLocName}
                onChange={(e) => setBulkLocName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-800 bg-white"
              >
                {bulkLocationOptions.length === 0 ? (
                  <option value="">No batches at this level</option>
                ) : (
                  bulkLocationOptions.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <button
            type="button"
            disabled={!bulkLocName}
            onClick={() =>
              openRevertPreview({
                mode: 'LOCATION',
                zsmId: bulkCampaignId,
                drawLevel: bulkLocLevel,
                scopeName: bulkLocName,
              })
            }
            className="w-full py-2.5 px-4 rounded-xl text-xs font-bold bg-[#0B1F3A] hover:bg-[#122d52] text-white disabled:opacity-40 cursor-pointer flex items-center justify-center gap-2"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#E2C47E]" />
            Preview &amp; Revert Test Location
          </button>
        </div>

        {/* Card B: Reset Entire Test Level */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
          <div>
            <h2 className="text-sm font-extrabold text-[#0B1F3A] flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#C79A3B]" />
              Reset Entire Test Level
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Operates strictly on 100% verified test batches in the selected level. Mixed or production draws stay locked.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Campaign</label>
              <select
                value={bulkCampaignId}
                onChange={(e) => setBulkCampaignId(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-800 bg-white"
              >
                {campaigns.map((c) => (
                  <option key={c.zsm_id} value={c.zsm_id}>
                    {c.campaign_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Target Level</label>
              <select
                value={bulkResetLevel}
                onChange={(e) => setBulkResetLevel(e.target.value as DrawLevel)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-800 bg-white"
              >
                <option value="BSM">{levelLabel('BSM')} Level</option>
                <option value="ASM">{levelLabel('ASM')} Level</option>
                <option value="RSM">{levelLabel('RSM')} Level</option>
                <option value="ZSM">{levelLabel('ZSM')} Level</option>
              </select>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              openRevertPreview({
                mode: 'LEVEL',
                zsmId: bulkCampaignId,
                drawLevel: bulkResetLevel,
              })
            }
            className="w-full py-2.5 px-4 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white cursor-pointer flex items-center justify-center gap-2"
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            Preview &amp; Reset Verified Test {levelLabel(bulkResetLevel)} Level
          </button>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold text-[#0B1F3A] flex items-center gap-2">
            <Filter className="w-4 h-4 text-[#1557B0]" />
            Draw History Filters
          </h2>
          <button
            type="button"
            onClick={() => {
              setFilterCampaign('ALL');
              setFilterLevel('ALL');
              setFilterLocation('ALL');
              setFilterStatus('ALL');
              setFilterBatchId('');
              setFilterDateFrom('');
              setFilterDateTo('');
              setSearchTerm('');
            }}
            className="text-xs font-semibold text-[#1557B0] hover:underline cursor-pointer"
          >
            Clear All Filters
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search location, batch, campaign..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#1557B0]"
            />
          </div>

          <select
            aria-label="Filter by Campaign"
            value={filterCampaign}
            onChange={(e) => setFilterCampaign(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 bg-white"
          >
            <option value="ALL">All Campaigns</option>
            {campaigns.map((c) => (
              <option key={c.zsm_id} value={String(c.zsm_id)}>
                {c.campaign_name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by Level"
            value={filterLevel}
            onChange={(e) => setFilterLevel(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 bg-white"
          >
            <option value="ALL">All Levels ({levelLabel('BSM')} / {levelLabel('ASM')} / {levelLabel('RSM')} / {levelLabel('ZSM')})</option>
            <option value="BSM">{levelLabel('BSM')}</option>
            <option value="ASM">{levelLabel('ASM')}</option>
            <option value="RSM">{levelLabel('RSM')}</option>
            <option value="ZSM">{levelLabel('ZSM')}</option>
          </select>

          <select
            aria-label="Filter by Location"
            value={filterLocation}
            onChange={(e) => setFilterLocation(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 bg-white"
          >
            <option value="ALL">All Locations / Scopes</option>
            {Array.from(new Set(locations.map((l) => l.scope_name))).map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={filterBatchId}
            onChange={(e) => setFilterBatchId(e.target.value)}
            placeholder="Filter by Batch ID..."
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs focus:outline-none focus:border-[#1557B0]"
          />

          <select
            aria-label="Filter by Status"
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 bg-white"
          >
            <option value="ALL">All Statuses</option>
            <option value="COMPLETED">Completed</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="REVERTED">Reverted</option>
          </select>

          <input
            type="date"
            aria-label="Date From"
            value={filterDateFrom}
            onChange={(e) => setFilterDateFrom(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-700"
          />

          <input
            type="date"
            aria-label="Date To"
            value={filterDateTo}
            onChange={(e) => setFilterDateTo(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-700"
          />
        </div>
      </div>

      {/* Draw History Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-[#0B1F3A]">
            Draw Batches ({batches.length})
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                <th className="px-4 py-3">Campaign</th>
                <th className="px-4 py-3">Level</th>
                <th className="px-4 py-3">Location / Evidence</th>
                <th className="px-4 py-3">Batch ID</th>
                <th className="px-4 py-3">Prize Name</th>
                <th className="px-4 py-3 text-center">Winners</th>
                <th className="px-4 py-3">Draw Date &amp; Time</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-slate-400">
                    Loading draw batches...
                  </td>
                </tr>
              ) : batches.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-slate-400">
                    No draw batches match your filters.
                  </td>
                </tr>
              ) : (
                batches.map((b) => (
                  <tr key={b.batch_id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-semibold text-slate-800 whitespace-nowrap">{b.campaign_name}</td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded-md font-bold bg-[#0B1F3A] text-[#E2C47E] text-[11px]">
                        {levelLabel(b.draw_level)}
                      </span>
                    </td>
                    <td className="px-4 py-3 space-y-1">
                      <div className="font-bold text-slate-900">{b.location_name}</div>
                      <div>{renderTestEvidenceBadge(b)}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-600">{b.batch_id}</td>
                    <td className="px-4 py-3 max-w-[220px]">
                      <div className="truncate text-slate-700" title={b.prize_name}>
                        {b.prize_name}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center font-bold text-slate-900">{b.total_winners_count}</td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                      {b.draw_date ? formatISTDateTime(b.draw_date) : '—'}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">{renderStatusBadge(b.status)}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {b.status === 'REVERTED' ? (
                        <span className="text-[11px] text-slate-400 italic">Already Reverted</span>
                      ) : b.can_revert ? (
                        <button
                          type="button"
                          onClick={() =>
                            openRevertPreview({
                              mode: 'BATCH',
                              batchId: b.batch_id,
                              zsmId: b.campaign_zsm_id,
                              drawLevel: b.draw_level,
                              scopeId: b.scope_id,
                              scopeName: b.location_name,
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold text-xs bg-rose-600 hover:bg-rose-700 text-white shadow-2xs cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          REVERT DRAW
                        </button>
                      ) : (
                        <span
                          title={b.test_evidence_reason}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-500 text-[11px] font-semibold border border-slate-200 cursor-not-allowed"
                        >
                          <Lock className="w-3 h-3" />
                          Protected
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Revert Audit History Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
          <History className="w-4 h-4 text-[#0B1F3A]" />
          <h2 className="text-sm font-extrabold text-[#0B1F3A]">Revert Audit Log History ({auditLogs.length})</h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                <th className="px-4 py-3">Date &amp; Time</th>
                <th className="px-4 py-3">Admin</th>
                <th className="px-4 py-3">Campaign</th>
                <th className="px-4 py-3">Level &amp; Location</th>
                <th className="px-4 py-3">Batch ID</th>
                <th className="px-4 py-3">Affected IDs</th>
                <th className="px-4 py-3">Reason</th>
                <th className="px-4 py-3">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                    No revert audit logs recorded yet.
                  </td>
                </tr>
              ) : (
                auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                      {log.created_at ? formatISTDateTime(log.created_at) : '—'}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-800 whitespace-nowrap">{log.admin_name}</td>
                    <td className="px-4 py-3 text-slate-700 whitespace-nowrap">{log.campaign_name}</td>
                    <td className="px-4 py-3">
                      <span className="font-bold text-[#0B1F3A]">{levelLabel(log.draw_level)}</span> • {log.scope_name}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-600">{log.batch_id}</td>
                    <td className="px-4 py-3 text-[11px] text-slate-600">
                      <div>
                        <strong>Winners ({log.affected_winners_count}):</strong>{' '}
                        {log.affected_winner_ids.slice(0, 5).join(', ')}
                        {log.affected_winner_ids.length > 5 ? ` +${log.affected_winner_ids.length - 5} more` : ''}
                      </div>
                      <div>
                        <strong>Alloc IDs ({log.affected_allocations_count}):</strong>{' '}
                        {log.affected_allocation_ids.slice(0, 5).join(', ')}
                      </div>
                    </td>
                    <td className="px-4 py-3 max-w-[200px] text-slate-700">{log.reason || '—'}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full font-bold text-[11px] ${
                          log.revert_result === 'SUCCESS'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-rose-50 text-rose-700 border border-rose-200'
                        }`}
                      >
                        {log.revert_result}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Confirmation Preview Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 bg-[#0B1F3A] text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="w-5 h-5 text-[#E2C47E]" />
                <h3 className="text-base font-extrabold">
                  {pendingPayload?.mode === 'BATCH'
                    ? 'Confirm Test Draw Revert'
                    : pendingPayload?.mode === 'LOCATION'
                    ? 'Confirm Entire Test Location Revert'
                    : 'Confirm Test Level Reset'}
                </h3>
              </div>
              <button type="button" onClick={() => !executing && setModalOpen(false)} className="text-slate-300 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 text-xs sm:text-sm">
              {previewLoading ? (
                <div className="py-10 text-center text-slate-500">Analyzing batch, winner &amp; allocation records...</div>
              ) : previewData ? (
                <>
                  {/* Totals Summary */}
                  <div className="grid grid-cols-3 gap-3">
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-center">
                      <span className="block text-[11px] text-slate-500 font-bold uppercase">Batches</span>
                      <span className="text-xl font-black text-[#0B1F3A]">{previewData.totalBatchesAffected}</span>
                    </div>
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-center">
                      <span className="block text-[11px] text-rose-700 font-bold uppercase">Winners Affected</span>
                      <span className="text-xl font-black text-rose-800">{previewData.totalWinnersAffected}</span>
                    </div>
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-center">
                      <span className="block text-[11px] text-emerald-700 font-bold uppercase">Allocations Restored</span>
                      <span className="text-xl font-black text-emerald-800">{previewData.totalAllocationsAffected}</span>
                    </div>
                  </div>

                  {/* Eligible Batches Preview List */}
                  {previewData.eligibleBatches.length > 0 ? (
                    <div className="space-y-2">
                      <h4 className="font-bold text-slate-800 text-xs uppercase tracking-wider">
                        Batches Scheduled for Revert ({previewData.eligibleBatches.length})
                      </h4>
                      <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-44 overflow-y-auto">
                        {previewData.eligibleBatches.map((b) => (
                          <div key={b.batch_id} className="p-3 flex items-center justify-between gap-2 text-xs">
                            <div>
                              <div className="font-bold text-slate-900">
                                {b.campaign_name} • {levelLabel(b.draw_level)} • {b.location_name}
                              </div>
                              <div className="font-mono text-[11px] text-slate-500">{b.batch_id}</div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="font-bold text-rose-700">{b.total_winners_count} winners</div>
                              <div className="text-[11px] text-slate-500">{b.allocations_count} prize types</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold">
                      No eligible verified test draws found to revert for this selection.
                    </div>
                  )}

                  {/* Protected / Skipped Batches Explanation */}
                  {previewData.protectedBatches.length > 0 && (
                    <div className="p-3 rounded-xl bg-slate-100 border border-slate-300 space-y-1">
                      <div className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-emerald-700" />
                        Protected / Excluded Batches ({previewData.protectedBatches.length}) — Will NOT be touched:
                      </div>
                      {previewData.protectedBatches.map((p) => (
                        <div key={p.batch_id} className="text-[11px] text-slate-600 pl-5">
                          <strong>{p.location_name}</strong> ({p.batch_id}): {p.test_evidence_reason}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Confirmations */}
                  {previewData.eligibleBatches.length > 0 && (
                    <div className="space-y-3 pt-2 border-t border-slate-200">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Mandatory Revert Reason (recorded in Audit Log) *
                        </label>
                        <input
                          type="text"
                          value={reasonInput}
                          onChange={(e) => setReasonInput(e.target.value)}
                          placeholder="e.g., QA verification cleanup after test draw"
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:border-[#0B1F3A]"
                        />
                      </div>

                      <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={confirmChecked}
                          onChange={(e) => setConfirmChecked(e.target.checked)}
                          className="mt-0.5"
                        />
                        <span>
                          I confirm these are test draws. Original history will be preserved in audit logs while active winner locks and prize drawn counts are restored.
                        </span>
                      </label>

                      {pendingPayload?.mode !== 'BATCH' && (
                        <div>
                          <label className="block text-xs font-bold text-rose-700 mb-1">
                            Second Confirmation: Type <code>REVERT</code> to confirm bulk operation *
                          </label>
                          <input
                            type="text"
                            value={confirmPhrase}
                            onChange={(e) => setConfirmPhrase(e.target.value)}
                            placeholder="REVERT"
                            className="w-full rounded-xl border border-rose-300 px-3 py-2 text-xs font-mono uppercase focus:outline-none focus:border-rose-600"
                          />
                        </div>
                      )}
                    </div>
                  )}
                </>
              ) : null}

              {modalError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                  {modalError}
                </div>
              )}
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={executing}
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              {previewData && previewData.eligibleBatches.length > 0 && (
                <button
                  id="confirm-revert-execute-btn"
                  type="button"
                  disabled={executing}
                  onClick={handleConfirmExecute}
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-50 cursor-pointer flex items-center gap-2"
                >
                  <RotateCcw className={`w-3.5 h-3.5 ${executing ? 'animate-spin' : ''}`} />
                  {executing ? 'Reverting...' : 'CONFIRM REVERT'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
