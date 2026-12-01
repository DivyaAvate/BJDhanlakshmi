import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '../../../components/layout/PageHeader';
import { HierarchyBreadcrumb } from '../../../components/hierarchy/HierarchyBreadcrumb';
import { HierarchyFilterBar, FilterValues } from '../../../components/hierarchy/HierarchyFilterBar';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../../components/ui/Table';
import { Pagination } from '../../../components/ui/Pagination';
import { Button } from '../../../components/ui/Button';
import { StatusBadge } from '../../../components/ui/Badge';
import { Alert } from '../../../components/ui/Alert';
import { Modal } from '../../../components/ui/Modal';
import { Skeleton } from '../../../components/ui/Skeleton';
import { EmptyState } from '../../../components/ui/EmptyState';
import { HierarchyUserItem, hierarchyService } from '../../../services/hierarchyService';
import { useAdminDiamondScope } from '../../../context/DiamondScopeContext';
import ChangePasswordModal from '../../../components/hierarchy/ChangePasswordModal';
import {
  getHierarchyRoleLabel,
  getHierarchyShortLabel,
  getHierarchyManagementRoute,
  InternalHierarchyRole,
} from '../../../config/hierarchyRoles';
import { formatISTDate } from '../../../utils/timezone';
import { exportToExcel, buildExportFilename } from '../../../utils/excelExport';
import { AdminExcelExportButton } from '../../../components/admin/AdminExcelExportButton';
import {
  Eye,
  Power,
  ShieldCheck,
  Phone,
  Mail,
  AlertTriangle,
  Users,
  MapPin,
  KeyRound,
} from 'lucide-react';

interface HierarchyManagerListPageProps {
  role: 'RSM' | 'ASM' | 'BSM';
}

const ROLE_BADGE_STYLES: Record<'RSM' | 'ASM' | 'BSM', { bg: string; text: string }> = {
  RSM: { bg: 'bg-purple-600/15', text: 'text-purple-700' },
  ASM: { bg: 'bg-emerald-600/15', text: 'text-emerald-700' },
  BSM: { bg: 'bg-amber-600/15', text: 'text-amber-700' },
};

const ROLE_DESCRIPTIONS: Record<'RSM' | 'ASM' | 'BSM', string> = {
  RSM: 'Manage regional operations leadership overseeing multiple area territories',
  ASM: 'Manage area sales leadership supervising branch-level merchant networks',
  BSM: 'Manage branch-level direct assignees responsible for merchant onboarding and support',
};

export const HierarchyManagerListPage: React.FC<HierarchyManagerListPageProps> = ({ role }) => {
  const navigate = useNavigate();
  const { selectedDiamond, isAllDiamonds, selectedDiamondUser } = useAdminDiamondScope();
  const roleLabel = getHierarchyRoleLabel(role);
  const roleInitial = getHierarchyShortLabel(role);
  const badgeStyle = ROLE_BADGE_STYLES[role] || { bg: 'bg-blue-600/15', text: 'text-blue-700' };
  const subtitle = ROLE_DESCRIPTIONS[role];

  const [users, setUsers] = useState<HierarchyUserItem[]>([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const activeRequestRef = React.useRef(0);

  // Filters
  const [filters, setFilters] = useState<FilterValues>({ search: '', status: 'All' });

  // Status Change Confirmation Modal
  const [statusModalTarget, setStatusModalTarget] = useState<HierarchyUserItem | null>(null);
  const [statusSubmitting, setStatusSubmitting] = useState(false);

  // Change Password Modal
  const [passwordModalTarget, setPasswordModalTarget] = useState<HierarchyUserItem | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const fetchUsers = useCallback(async (page = 1, currentFilters = filters) => {
    const requestId = ++activeRequestRef.current;
    setLoading(true);
    setError(null);
    try {
      const res = await hierarchyService.getHierarchyUsers({
        role,
        page,
        limit: 10,
        search: currentFilters.search || undefined,
        status: currentFilters.status !== 'All' ? currentFilters.status : undefined,
        zsm_id: isAllDiamonds ? undefined : selectedDiamond,
      });

      if (requestId !== activeRequestRef.current) return;

      if (res.success && res.data) {
        setUsers(res.data.users || []);
        if (res.data.pagination) {
          setPagination(res.data.pagination);
        }
      } else {
        setError(res.message || `Failed to retrieve ${roleLabel} accounts`);
      }
    } catch (err: any) {
      if (requestId !== activeRequestRef.current) return;
      setError(err.message || `Network error fetching ${roleLabel} accounts`);
    } finally {
      if (requestId === activeRequestRef.current) {
        setLoading(false);
      }
    }
  }, [role, roleLabel, filters, isAllDiamonds, selectedDiamond]);

  useEffect(() => {
    fetchUsers(1, filters);
  }, [filters, selectedDiamond, fetchUsers]);

  const handlePageChange = (page: number) => {
    fetchUsers(page, filters);
  };

  const handleStatusToggle = async () => {
    if (!statusModalTarget) return;
    setStatusSubmitting(true);
    try {
      const nextStatus = statusModalTarget.status === 'Active' ? 'Inactive' : 'Active';
      const res = await hierarchyService.updateHierarchyUserStatus(statusModalTarget.id, nextStatus);
      if (res.success) {
        setStatusModalTarget(null);
        fetchUsers(pagination.page, filters);
      } else {
        setError(res.message || `Failed to update ${roleLabel} status`);
      }
    } catch (err: any) {
      setError(err.message || 'Network error updating status');
    } finally {
      setStatusSubmitting(false);
    }
  };

  const handleExportManagersExcel = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const res = await hierarchyService.getHierarchyUsers({
        role,
        page: 1,
        limit: 1000,
        search: filters.search || undefined,
        status: filters.status !== 'All' ? filters.status : undefined,
        zsm_id: isAllDiamonds ? undefined : selectedDiamond,
      });

      const list = res.success && res.data?.users ? res.data.users : users;

      const rows = list.map((user, idx) => ({
        sr_no: idx + 1,
        id: user.id,
        name: (user as any).full_name || user.name,
        username: user.name,
        role: roleLabel,
        phone: user.phone || '—',
        email: user.email || '—',
        location: role === 'BSM' && user.locations && user.locations.length > 0
          ? user.locations.map((loc) => loc.location_name).join(', ')
          : user.address || (user.pin_code ? `PIN: ${user.pin_code}` : '—'),
        status: user.status || 'Active',
        created_at: formatISTDate(user.created_at),
      }));

      await exportToExcel({
        sheetName: `${roleLabel} Managers`,
        title: `DHANLAKSHMI MAHA EVENTS - ${roleLabel.toUpperCase()} MANAGERS`,
        subtitle: `Generated on ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} | Total Accounts: ${rows.length}`,
        filename: buildExportFilename(`${roleLabel}_Managers`, filters.search ? 'Filtered' : 'All'),
        columns: [
          { header: 'Sr. No', key: 'sr_no', width: 8, align: 'center' },
          { header: 'Manager ID', key: 'id', width: 14, type: 'string' },
          { header: 'Full Name', key: 'name', width: 22 },
          { header: 'System Username', key: 'username', width: 18 },
          { header: 'Tier Role', key: 'role', width: 16 },
          { header: 'Phone / Mobile', key: 'phone', width: 16, type: 'string' },
          { header: 'Email', key: 'email', width: 24 },
          { header: 'Location / Territory', key: 'location', width: 26 },
          { header: 'Account Status', key: 'status', width: 16 },
          { header: 'Joined Date', key: 'created_at', width: 14 },
        ],
        data: rows,
      });
    } catch (err) {
      console.error(`Failed to export ${roleLabel} managers to Excel:`, err);
      alert(`Failed to export ${roleLabel} managers to Excel`);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      <HierarchyBreadcrumb items={[{ label: `${roleLabel} Management` }]} />

      <PageHeader
        title={`${roleLabel} Managers`}
        subtitle={
          <div className="flex items-center gap-2 flex-wrap">
            <span>{subtitle}</span>
            {!isAllDiamonds && selectedDiamondUser ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#1557B0]/10 text-[#1557B0] border border-[#1557B0]/20">
                <span>💎 Scope:</span>
                <strong>{selectedDiamondUser.name} (#{selectedDiamondUser.id})</strong>
              </span>
            ) : null}
          </div>
        }
        actions={
          <AdminExcelExportButton
            onClick={handleExportManagersExcel}
            loading={exporting}
            disabled={loading || pagination.total === 0}
            totalCount={pagination.total}
            label="Export Excel"
          />
        }
      />

      {error && (
        <Alert type="error" title={`${roleLabel} Management Notice`} isDismissible onDismiss={() => setError(null)}>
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
        placeholder={`Search ${roleLabel} Manager by name, phone, or email...`}
      />

      {/* Users List Table */}
      {loading ? (
        <div className="bg-white rounded-xl border border-[#DDE2E8] p-6 space-y-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : users.length === 0 ? (
        <EmptyState
          icon={<Users className="w-8 h-8 text-[#8E98A8]" />}
          title={`No ${roleLabel} Managers Found`}
          description={
            filters.search || filters.status !== 'All'
              ? `No ${roleLabel} Managers match your filter criteria.`
              : `No ${roleLabel} Managers have been created yet in the hierarchy.`
          }
        />
      ) : (
        <div className="space-y-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{roleLabel} Manager</TableHead>
                <TableHead>Contact Info</TableHead>
                <TableHead>Location</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Joined Date</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((user) => (
                <TableRow
                  key={user.id}
                  className="hover:bg-[#F7F8FA]/80 transition-colors cursor-pointer"
                  onClick={() => navigate(getHierarchyManagementRoute(role, user.id))}
                >
                  {/* Name & Role */}
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <div className={`w-8 h-8 rounded-lg ${badgeStyle.bg} ${badgeStyle.text} font-bold flex items-center justify-center text-xs shrink-0 select-none`}>
                        {roleInitial}
                      </div>
                      <div>
                        <span className="font-bold text-sm text-[#172033] block hover:text-[#1557B0] transition-colors">
                          {(user as any).full_name || user.name}
                        </span>
                        <span className="text-[11px] text-[#5F6878] font-medium">
                          System: {user.name} • ID: #{user.id}
                        </span>
                      </div>
                    </div>
                  </TableCell>

                  {/* Contact Info */}
                  <TableCell>
                    <div className="space-y-0.5 text-xs text-[#5F6878]">
                      <div className="flex items-center gap-1.5 font-medium text-[#172033]">
                        <Phone className="w-3.5 h-3.5 text-[#8E98A8]" />
                        <span>{user.phone || <span className="italic text-[#8E98A8]">No mobile set</span>}</span>
                      </div>
                      {user.email && (
                        <div className="flex items-center gap-1.5">
                          <Mail className="w-3.5 h-3.5 text-[#8E98A8]" />
                          <span>{user.email}</span>
                        </div>
                      )}
                    </div>
                  </TableCell>

                  {/* Location */}
                  <TableCell className="text-xs text-[#5F6878]">
                    {role === 'BSM' ? (
                      user.locations && user.locations.length > 0 ? (
                        <div className="flex flex-wrap gap-1 max-w-xs">
                          {user.locations.map((loc) => (
                            <span
                              key={loc.id}
                              className="inline-flex items-center px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-medium"
                            >
                              {loc.location_name}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="truncate block max-w-xs">{user.address || ''}</span>
                      )
                    ) : user.address || user.pin_code ? (
                      <div>
                        <span className="truncate block max-w-xs">{user.address || ''}</span>
                        {user.pin_code && <span className="text-[11px] text-[#8E98A8]">PIN: {user.pin_code}</span>}
                      </div>
                    ) : (
                      <span className="text-[#8E98A8] italic">Not specified</span>
                    )}
                  </TableCell>

                  {/* Status */}
                  <TableCell>
                    <StatusBadge status={user.status} />
                  </TableCell>

                  {/* Created At */}
                  <TableCell className="text-xs text-[#5F6878] whitespace-nowrap">
                    {formatISTDate(user.created_at)}
                  </TableCell>

                  {/* Actions */}
                  <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center justify-end gap-1.5">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => navigate(getHierarchyManagementRoute(role, user.id))}
                        title={`View ${roleLabel} Profile & Territory`}
                        className="text-[#1557B0] hover:bg-[#1557B0]/10 p-1.5"
                      >
                        <Eye className="w-4 h-4" />
                      </Button>

                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setPasswordModalTarget(user)}
                        title={`Change ${roleLabel} PIN`}
                        className="text-amber-600 hover:bg-amber-50 p-1.5"
                      >
                        <KeyRound className="w-4 h-4" />
                      </Button>

                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setStatusModalTarget(user)}
                        title={user.status === 'Active' ? `Deactivate ${roleLabel}` : `Activate ${roleLabel}`}
                        className={
                          user.status === 'Active'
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

      {/* Change Password Modal */}
      <ChangePasswordModal
        isOpen={Boolean(passwordModalTarget)}
        onClose={() => setPasswordModalTarget(null)}
        target={passwordModalTarget ? {
          id: passwordModalTarget.id,
          name: passwordModalTarget.name,
          role: passwordModalTarget.role,
          phone: passwordModalTarget.phone,
          full_name: (passwordModalTarget as any).full_name || passwordModalTarget.name,
        } : null}
        onSuccess={(msg) => {
          setSuccessMessage(msg);
          fetchUsers(pagination.page, filters);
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

export default HierarchyManagerListPage;
