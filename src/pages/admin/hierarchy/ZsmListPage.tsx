import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '../../../components/layout/PageHeader';
import { HierarchyBreadcrumb } from '../../../components/hierarchy/HierarchyBreadcrumb';
import { HierarchyFilterBar, FilterValues } from '../../../components/hierarchy/HierarchyFilterBar';
import { ZsmFormModal } from '../../../components/hierarchy/ZsmFormModal';
import ResetPinModal, { ResetPinTarget } from '../../../components/hierarchy/dashboard/ResetPinModal';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../../components/ui/Table';
import { Pagination } from '../../../components/ui/Pagination';
import { Button } from '../../../components/ui/Button';
import { StatusBadge, Badge } from '../../../components/ui/Badge';
import { Alert } from '../../../components/ui/Alert';
import { Modal } from '../../../components/ui/Modal';
import { Skeleton } from '../../../components/ui/Skeleton';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ZsmUser, hierarchyService } from '../../../services/hierarchyService';
import { getHierarchyShortLabel } from '../../../config/hierarchyRoles';
import { useAdminDiamondScope } from '../../../context/DiamondScopeContext';
import { formatISTDate } from '../../../utils/timezone';
import { exportToExcel, buildExportFilename } from '../../../utils/excelExport';
import { AdminExcelExportButton } from '../../../components/admin/AdminExcelExportButton';
import { levelLabel } from '../../../utils/levelLabels';
import {
  UserPlus,
  Eye,
  Edit2,
  Power,
  ShieldCheck,
  Phone,
  Mail,
  AlertTriangle,
  KeyRound,
  CreditCard,
} from 'lucide-react';

export const ZsmListPage: React.FC = () => {
  const navigate = useNavigate();
  const { selectedDiamond, isAllDiamonds, selectedDiamondUser } = useAdminDiamondScope();
  const [zsms, setZsms] = useState<ZsmUser[]>([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const activeRequestRef = React.useRef(0);

  // Filters
  const [filters, setFilters] = useState<FilterValues>({ search: '', status: 'All' });

  // Modals
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editZsm, setEditZsm] = useState<ZsmUser | null>(null);

  // Reset PIN Modal
  const [resetPinTarget, setResetPinTarget] = useState<ResetPinTarget | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Status Change Confirmation Modal
  const [statusModalTarget, setStatusModalTarget] = useState<ZsmUser | null>(null);
  const [statusSubmitting, setStatusSubmitting] = useState(false);

  const fetchZsms = useCallback(async (page = 1, currentFilters = filters) => {
    const requestId = ++activeRequestRef.current;
    setLoading(true);
    setError(null);
    try {
      const res = await hierarchyService.getZsms({
        page,
        limit: 10,
        search: currentFilters.search || undefined,
        status: currentFilters.status !== 'All' ? currentFilters.status : undefined,
        sortBy: 'id',
        sortOrder: 'DESC',
        zsm_id: isAllDiamonds ? undefined : selectedDiamond,
      });

      if (requestId !== activeRequestRef.current) return;

      if (res.success && res.data) {
        setZsms(res.data.zsms || []);
        if (res.data.pagination) {
          setPagination(res.data.pagination);
        }
      } else {
        setError(res.message || 'Failed to retrieve Diamond accounts');
      }
    } catch (err: any) {
      if (requestId !== activeRequestRef.current) return;
      setError(err.message || 'Network error fetching Diamond accounts');
    } finally {
      if (requestId === activeRequestRef.current) {
        setLoading(false);
      }
    }
  }, [filters, isAllDiamonds, selectedDiamond]);

  useEffect(() => {
    fetchZsms(1, filters);
  }, [filters, selectedDiamond, fetchZsms]);

  const handlePageChange = (page: number) => {
    fetchZsms(page, filters);
  };

  const handleStatusToggle = async () => {
    if (!statusModalTarget) return;
    setStatusSubmitting(true);
    try {
      const nextStatus = statusModalTarget.status === 'Active' ? 'Inactive' : 'Active';
      const res = await hierarchyService.updateZsmStatus(statusModalTarget.id, nextStatus);
      if (res.success) {
        setStatusModalTarget(null);
        fetchZsms(pagination.page, filters);
      } else {
        setError(res.message || 'Failed to update Diamond status');
      }
    } catch (err: any) {
      setError(err.message || 'Network error updating status');
    } finally {
      setStatusSubmitting(false);
    }
  };

  const handleExportZsmsExcel = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const res = await hierarchyService.getZsms({
        page: 1,
        limit: 1000,
        search: filters.search || undefined,
        status: filters.status !== 'All' ? filters.status : undefined,
        sortBy: 'id',
        sortOrder: 'DESC',
        zsm_id: isAllDiamonds ? undefined : selectedDiamond,
      });

      const list = res.success && res.data?.zsms ? res.data.zsms : zsms;

      const rows = list.map((z, idx) => ({
        sr_no: idx + 1,
        id: z.id,
        name: z.full_name || z.name,
        username: z.name,
        phone: z.phone || z.mobile || '—',
        email: z.email || '—',
        address: z.address || '—',
        pin_code: z.pin_code || '—',
        payment_status: z.payment_settings_status || 'Not Configured',
        status: z.status || 'Active',
        created_at: formatISTDate(z.created_at),
      }));

      await exportToExcel({
        sheetName: `${levelLabel('ZSM')} Managers`,
        title: `DHANLAKSHMI MAHA EVENTS - ${levelLabel('ZSM', 'upper')} MANAGERS`,
        subtitle: `Generated on ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} | Total Accounts: ${rows.length}`,
        filename: buildExportFilename('Diamond_Managers', filters.search ? 'Filtered' : 'All'),
        columns: [
          { header: 'Sr. No', key: 'sr_no', width: 8, align: 'center' },
          { header: 'Diamond ID', key: 'id', width: 14, type: 'string' },
          { header: 'Full Name', key: 'name', width: 22 },
          { header: 'System Username', key: 'username', width: 18 },
          { header: 'Phone / Mobile', key: 'phone', width: 16, type: 'string' },
          { header: 'Email', key: 'email', width: 24 },
          { header: 'Location / Address', key: 'address', width: 24 },
          { header: 'PIN Code', key: 'pin_code', width: 12, type: 'string' },
          { header: 'Payment Config', key: 'payment_status', width: 18 },
          { header: 'Account Status', key: 'status', width: 16 },
          { header: 'Joined Date', key: 'created_at', width: 14 },
        ],
        data: rows,
      });
    } catch (err) {
      console.error('Failed to export Diamond managers to Excel:', err);
      alert('Failed to export Diamond managers to Excel');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      <HierarchyBreadcrumb items={[{ label: 'Diamond Management' }]} />

      <PageHeader
        title="Diamond Managers"
        subtitle={
          <div className="flex items-center gap-2 flex-wrap">
            <span>Manage root field leadership responsible for multi-region corporate sales operations</span>
            {!isAllDiamonds && selectedDiamondUser ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#1557B0]/10 text-[#1557B0] border border-[#1557B0]/20">
                <span>💎 Scope:</span>
                <strong>{selectedDiamondUser.name} (#{selectedDiamondUser.id})</strong>
              </span>
            ) : null}
          </div>
        }
        actions={
          <div className="flex items-center gap-3">
            <AdminExcelExportButton
              onClick={handleExportZsmsExcel}
              loading={exporting}
              disabled={loading || pagination.total === 0}
              totalCount={pagination.total}
              label="Export Excel"
            />
            <Button
              variant="primary"
              onClick={() => setCreateModalOpen(true)}
              className="flex items-center gap-2"
            >
              <UserPlus className="w-4 h-4" />
              <span>Create Diamond</span>
            </Button>
          </div>
        }
      />

      {error && (
        <Alert type="error" title="Diamond Management Notice" isDismissible onDismiss={() => setError(null)}>
          {error}
        </Alert>
      )}

      {successMessage && (
        <Alert type="success" title="Success" isDismissible onDismiss={() => setSuccessMessage(null)}>
          {successMessage}
        </Alert>
      )}

      {/* Filter Bar */}
      <HierarchyFilterBar
        onFilterChange={setFilters}
        placeholder="Search Diamond Manager by name, phone, or email..."
      />

      {/* ZSM List Table */}
      {loading ? (
        <div className="bg-white rounded-xl border border-[#DDE2E8] p-6 space-y-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : zsms.length === 0 ? (
        <EmptyState
          icon={<ShieldCheck className="w-8 h-8 text-[#8E98A8]" />}
          title="No Diamond Managers Found"
          description={
            filters.search || filters.status !== 'All'
              ? 'No Diamond Managers match your filter criteria.'
              : 'No Diamond Managers have been created yet. Click "Create Diamond" to add the first root executive.'
          }
          actionLabel="Create Diamond"
          onAction={() => setCreateModalOpen(true)}
        />
      ) : (
        <div className="space-y-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Diamond Manager</TableHead>
                <TableHead>Contact Info</TableHead>
                <TableHead>Location</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Payment Config</TableHead>
                <TableHead>Joined Date</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {zsms.map((zsm) => (
                <TableRow key={zsm.id}>
                  {/* Name & Role */}
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-[#C79A3B]/15 text-[#A67C24] font-bold flex items-center justify-center text-xs shrink-0 select-none">
                        {getHierarchyShortLabel(zsm.role || 'ZSM')}
                      </div>
                      <div>
                        <span className="font-bold text-sm text-[#172033] block">
                          {zsm.full_name || zsm.name}
                        </span>
                        <span className="text-[11px] text-[#5F6878] font-medium">
                          System: {zsm.name} • ID: #{zsm.id}
                        </span>
                      </div>
                    </div>
                  </TableCell>

                  {/* Contact Info */}
                  <TableCell>
                    <div className="space-y-0.5 text-xs text-[#5F6878]">
                      <div className="flex items-center gap-1.5 font-medium text-[#172033]">
                        <Phone className="w-3.5 h-3.5 text-[#8E98A8]" />
                        <span>{zsm.phone || zsm.mobile || <span className="italic text-[#8E98A8]">No mobile set</span>}</span>
                      </div>
                      {zsm.email && (
                        <div className="flex items-center gap-1.5">
                          <Mail className="w-3.5 h-3.5 text-[#8E98A8]" />
                          <span>{zsm.email}</span>
                        </div>
                      )}
                    </div>
                  </TableCell>

                  {/* Location */}
                  <TableCell className="text-xs text-[#5F6878]">
                    {zsm.address || zsm.pin_code ? (
                      <div>
                        <span className="truncate block max-w-xs">{zsm.address || ''}</span>
                        {zsm.pin_code && <span className="text-[11px] text-[#8E98A8]">PIN: {zsm.pin_code}</span>}
                      </div>
                    ) : (
                      <span className="text-[#8E98A8] italic">Not specified</span>
                    )}
                  </TableCell>

                  {/* Status */}
                  <TableCell>
                    <StatusBadge status={zsm.status} />
                  </TableCell>

                  {/* Payment Config Status */}
                  <TableCell>
                    <Badge
                      variant={
                        zsm.payment_settings_status === 'Configured'
                          ? 'success'
                          : zsm.payment_settings_status === 'Partially Configured'
                          ? 'warning'
                          : 'error'
                      }
                      size="sm"
                      hasDot
                    >
                      {zsm.payment_settings_status || 'Not Configured'}
                    </Badge>
                  </TableCell>

                  {/* Created At */}
                  <TableCell className="text-xs text-[#5F6878] whitespace-nowrap">
                    {formatISTDate(zsm.created_at)}
                  </TableCell>

                  {/* Actions */}
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => navigate(`/admin/settings?tab=payment&zsm_id=${zsm.id}`)}
                        title="Configure Diamond Payment Settings"
                        className="text-[#C79A3B] hover:bg-[#C79A3B]/10 p-1.5"
                      >
                        <CreditCard className="w-4 h-4" />
                      </Button>

                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => navigate(`/admin/hierarchy/zsms/${zsm.id}`)}
                        title="View Diamond Profile & Territory"
                        className="text-[#1557B0] hover:bg-[#1557B0]/10 p-1.5"
                      >
                        <Eye className="w-4 h-4" />
                      </Button>

                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setEditZsm(zsm)}
                        title="Edit Diamond Details"
                        className="text-[#5F6878] hover:bg-[#F1F3F6] p-1.5"
                      >
                        <Edit2 className="w-4 h-4" />
                      </Button>

                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setResetPinTarget({
                          id: zsm.id,
                          name: zsm.full_name || zsm.name,
                          role: 'ZSM',
                          subtitle: zsm.phone || zsm.mobile,
                          type: 'user'
                        })}
                        title="Reset Diamond Security PIN"
                        className="text-amber-600 hover:bg-amber-50 p-1.5"
                      >
                        <KeyRound className="w-4 h-4" />
                      </Button>

                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setStatusModalTarget(zsm)}
                        title={zsm.status === 'Active' ? 'Deactivate Diamond' : 'Activate Diamond'}
                        className={
                          zsm.status === 'Active'
                            ? 'text-amber-600 hover:bg-amber-50 p-1.5'
                            : 'text-green-600 hover:bg-green-50 p-1.5'
                        }
                      >
                        <Power className="w-4 h-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          {/* Pagination */}
          <Pagination
            currentPage={pagination.page}
            totalPages={pagination.totalPages}
            totalItems={pagination.total}
            pageSize={pagination.limit}
            onPageChange={handlePageChange}
          />
        </div>
      )}

      {/* Create Modal */}
      <ZsmFormModal
        isOpen={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        onSuccess={() => fetchZsms(1, filters)}
      />

      {/* Edit Modal */}
      <ZsmFormModal
        isOpen={Boolean(editZsm)}
        onClose={() => setEditZsm(null)}
        onSuccess={() => fetchZsms(pagination.page, filters)}
        zsmToEdit={editZsm}
      />

      {/* Reset PIN Modal */}
      <ResetPinModal
        isOpen={Boolean(resetPinTarget)}
        onClose={() => setResetPinTarget(null)}
        target={resetPinTarget}
        onSuccess={(msg) => {
          setSuccessMessage(msg);
          fetchZsms(pagination.page, filters);
        }}
      />

      {/* Status Toggle Confirmation Modal */}
      {statusModalTarget && (
        <Modal
          isOpen={Boolean(statusModalTarget)}
          onClose={() => setStatusModalTarget(null)}
          title={`Confirm Status Change: ${statusModalTarget.name}`}
          size="sm"
          footer={
            <div className="flex items-center justify-end gap-3 w-full">
              <Button
                variant="outline"
                type="button"
                onClick={() => setStatusModalTarget(null)}
                disabled={statusSubmitting}
              >
                Cancel
              </Button>
              <Button
                variant={statusModalTarget.status === 'Active' ? 'danger' : 'primary'}
                type="button"
                onClick={handleStatusToggle}
                disabled={statusSubmitting}
              >
                {statusSubmitting ? 'Updating...' : statusModalTarget.status === 'Active' ? 'Deactivate' : 'Activate'}
              </Button>
            </div>
          }
        >
          <div className="flex items-start gap-3 py-2">
            <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
            <p className="text-xs text-[#172033] leading-relaxed">
              Are you sure you want to change the status of <strong>{statusModalTarget.name}</strong> from{' '}
              <span className="font-semibold">{statusModalTarget.status}</span> to{' '}
              <span className="font-semibold">
                {statusModalTarget.status === 'Active' ? 'Inactive' : 'Active'}
              </span>
              ?
              {statusModalTarget.status === 'Active' && (
                <span className="block text-red-600 mt-1 font-medium">
                  Notice: Inactive managers cannot log in or manage subordinates until reactivated.
                </span>
              )}
            </p>
          </div>
        </Modal>
      )}
    </div>
  );
};

export default ZsmListPage;
