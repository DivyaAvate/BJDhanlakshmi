import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { PageHeader } from '../../../components/layout/PageHeader';
import { HierarchyBreadcrumb } from '../../../components/hierarchy/HierarchyBreadcrumb';
import { Card, StatCard } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { Badge, StatusBadge } from '../../../components/ui/Badge';
import { Alert } from '../../../components/ui/Alert';
import { Modal } from '../../../components/ui/Modal';
import { Skeleton } from '../../../components/ui/Skeleton';
import { EmptyState } from '../../../components/ui/EmptyState';
import {
  HierarchyUserItem,
  ReportShopItem,
  ReportCustomerItem,
  ReportOverviewData,
  hierarchyService,
} from '../../../services/hierarchyService';
import {
  getHierarchyRoleLabel,
  getHierarchyShortLabel,
  getHierarchyRolePlural,
  getHierarchyDetailTabs,
  getHierarchyManagementRoute,
  HierarchyTabCounts,
} from '../../../config/hierarchyRoles';
import { formatISTDate, formatISTDateTime } from '../../../utils/timezone';
import { exportToExcel, buildExportFilename } from '../../../utils/excelExport';
import { AdminExcelExportButton } from '../../../components/admin/AdminExcelExportButton';
import { levelLabel } from '../../../utils/levelLabels';
import {
  Phone,
  Mail,
  MapPin,
  Calendar,
  Power,
  GitFork,
  Users,
  ChevronRight,
  AlertTriangle,
  BarChart3,
  Store,
  Ticket,
  IndianRupee,
  UserPlus,
  KeyRound,
} from 'lucide-react';
import AddChildUserModal from '../../../components/hierarchy/dashboard/AddChildUserModal';
import ChangePasswordModal from '../../../components/hierarchy/ChangePasswordModal';

interface HierarchyManagerDetailPageProps {
  role: 'RSM' | 'ASM' | 'BSM';
}

const ROLE_BADGE_STYLES: Record<'RSM' | 'ASM' | 'BSM', { bg: string; text: string }> = {
  RSM: { bg: 'bg-purple-600/20', text: 'text-purple-700' },
  ASM: { bg: 'bg-emerald-600/20', text: 'text-emerald-700' },
  BSM: { bg: 'bg-amber-600/20', text: 'text-amber-700' },
};

export const HierarchyManagerDetailPage: React.FC<HierarchyManagerDetailPageProps> = ({ role }) => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const roleLabel = getHierarchyRoleLabel(role);
  const rolePlural = getHierarchyRolePlural(role);
  const roleInitial = getHierarchyShortLabel(role);
  const badgeStyle = ROLE_BADGE_STYLES[role] || { bg: 'bg-blue-600/20', text: 'text-blue-700' };
  const listRoute = getHierarchyManagementRoute(role);

  const [manager, setManager] = useState<(HierarchyUserItem & { locations?: any[]; full_name?: string | null }) | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Territory subordinates data
  const [allSubordinates, setAllSubordinates] = useState<HierarchyUserItem[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);

  // Overview report summary
  const [overviewData, setOverviewData] = useState<ReportOverviewData | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);

  // Scoped Shops & Customers data
  const [shopsList, setShopsList] = useState<ReportShopItem[]>([]);
  const [loadingShops, setLoadingShops] = useState(false);

  const [customersList, setCustomersList] = useState<ReportCustomerItem[]>([]);
  const [loadingCustomers, setLoadingCustomers] = useState(false);

  // Active tab state
  const [activeTab, setActiveTab] = useState<string>('overview');

  // Status Confirmation Modal
  const [statusConfirmOpen, setStatusConfirmOpen] = useState(false);
  const [statusUpdating, setStatusUpdating] = useState(false);

  // Add BSM Modal (when viewing ASM)
  const [addBsmModalOpen, setAddBsmModalOpen] = useState(false);

  // Change Password Modal
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [exportingSubTab, setExportingSubTab] = useState<string | null>(null);

  const loadManagerData = async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await hierarchyService.getHierarchyUserById(id);
      if (res.success && res.data?.user) {
        setManager(res.data.user);
      } else {
        setError(res.message || `${roleLabel} account not found`);
      }
    } catch (err: any) {
      setError(err.message || `Error fetching ${roleLabel} details`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadManagerData();
  }, [id]);

  // Load subtree users and overview report when manager is available
  useEffect(() => {
    if (!manager) return;

    // 1. Fetch subtree users
    setLoadingUsers(true);
    hierarchyService
      .getHierarchyUsers({ limit: 500 })
      .then((res) => {
        if (res.success && res.data?.users) {
          const users = res.data.users;
          const scoped = users.filter(
            (u) => u.path && manager.path && u.path.startsWith(manager.path) && u.id !== manager.id
          );
          setAllSubordinates(scoped);
        }
      })
      .catch(console.error)
      .finally(() => {
        setLoadingUsers(false);
      });

    // 2. Fetch overview report
    setLoadingOverview(true);
    hierarchyService
      .getOverviewReport({ user_id: manager.id })
      .then((res) => {
        if (res.success && res.data?.overview) {
          setOverviewData(res.data.overview);
        }
      })
      .catch(console.error)
      .finally(() => {
        setLoadingOverview(false);
      });
  }, [manager]);

  // Subordinate manager breakdown
  const asmUsers = useMemo(
    () => allSubordinates.filter((u) => u.role === 'ASM'),
    [allSubordinates]
  );
  const bsmUsers = useMemo(
    () => allSubordinates.filter((u) => u.role === 'BSM'),
    [allSubordinates]
  );

  // Load scoped shops on demand when tab is active
  useEffect(() => {
    if (!manager || activeTab !== 'shops') return;
    setLoadingShops(true);
    hierarchyService
      .getShopsReport({ user_id: manager.id, limit: 100 })
      .then((res) => {
        if (res.success && res.data) {
          setShopsList(res.data.data || []);
        }
      })
      .catch(console.error)
      .finally(() => {
        setLoadingShops(false);
      });
  }, [manager, activeTab]);

  // Load scoped customers on demand when tab is active
  useEffect(() => {
    if (!manager || activeTab !== 'customers') return;
    setLoadingCustomers(true);
    hierarchyService
      .getCustomersReport({ user_id: manager.id, limit: 100 })
      .then((res) => {
        if (res.success && res.data) {
          setCustomersList(res.data.data || []);
        }
      })
      .catch(console.error)
      .finally(() => {
        setLoadingCustomers(false);
      });
  }, [manager, activeTab]);

  // Dynamic tab definitions
  const detailTabCounts: HierarchyTabCounts = useMemo(
    () => ({
      asm: asmUsers.length,
      bsm: bsmUsers.length,
      shops: overviewData?.shops?.total ?? 0,
      customers: overviewData?.customers?.total ?? 0,
    }),
    [asmUsers.length, bsmUsers.length, overviewData]
  );

  const detailTabs = useMemo(() => {
    return getHierarchyDetailTabs(role, detailTabCounts);
  }, [role, detailTabCounts]);

  const handleStatusChange = async () => {
    if (!manager) return;
    setStatusUpdating(true);
    try {
      const nextStatus = manager.status === 'Active' ? 'Inactive' : 'Active';
      const res = await hierarchyService.updateHierarchyUserStatus(manager.id, nextStatus);
      if (res.success) {
        setManager({ ...manager, status: nextStatus });
        setStatusConfirmOpen(false);
      } else {
        setError(res.message || `Failed to update ${roleLabel} status`);
      }
    } catch (err: any) {
      setError(err.message || 'Network error updating status');
    } finally {
      setStatusUpdating(false);
    }
  };

  const handleExportSubordinatesExcel = async (list: HierarchyUserItem[], subRoleLabel: string) => {
    if (exportingSubTab) return;
    setExportingSubTab(subRoleLabel);
    try {
      const rows = list.map((child, idx) => ({
        sr_no: idx + 1,
        id: child.id,
        name: (child as any).full_name || child.name,
        username: child.name,
        role: getHierarchyRoleLabel(child.role),
        email: child.email || '—',
        phone: child.phone || '—',
        location: child.address || (child.pin_code ? ('PIN: ' + child.pin_code) : '—'),
        status: child.status || 'Active',
      }));

      const mgrName = manager?.full_name || manager?.name || '';
      await exportToExcel({
        sheetName: subRoleLabel,
        title: 'DHANLAKSHMI MAHA EVENTS - ' + subRoleLabel.toUpperCase(),
        subtitle: roleLabel + ': ' + mgrName + ' (#' + (manager?.id || '') + ') | Generated on ' + new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
        filename: buildExportFilename(role + '_' + (manager?.id || '') + '_' + subRoleLabel.replace(/\s+/g, '_'), 'Subordinates'),
        columns: [
          { header: 'Sr. No', key: 'sr_no', width: 8, align: 'center' },
          { header: 'Officer ID', key: 'id', width: 14, type: 'string' },
          { header: 'Officer Name', key: 'name', width: 22 },
          { header: 'Username', key: 'username', width: 18 },
          { header: 'Role', key: 'role', width: 14 },
          { header: 'Email', key: 'email', width: 24 },
          { header: 'Phone / Mobile', key: 'phone', width: 16, type: 'string' },
          { header: 'Location', key: 'location', width: 24 },
          { header: 'Status', key: 'status', width: 14 },
        ],
        data: rows,
      });
    } catch (err: any) {
      console.error('Failed to export ' + subRoleLabel + ':', err);
      alert('Failed to export ' + subRoleLabel + ' to Excel');
    } finally {
      setExportingSubTab(null);
    }
  };

  const handleExportShopsExcel = async () => {
    if (exportingSubTab) return;
    setExportingSubTab('shops');
    try {
      const rows = shopsList.map((shop, idx) => ({
        sr_no: idx + 1,
        id: shop.id,
        shop_name: shop.shop_name || '—',
        owner_name: shop.owner_name || '—',
        contact_no: shop.contact_no || '—',
        city: shop.city || '—',
        bsm_name: shop.bsm_name || 'Unassigned',
        status: shop.status || 'Active',
        invoices: Number(shop.invoice_count || 0),
      }));

      const totalInvoices = rows.reduce((acc, r) => acc + r.invoices, 0);
      const mgrName = manager?.full_name || manager?.name || '';

      await exportToExcel({
        sheetName: 'Retail Shops',
        title: 'DHANLAKSHMI MAHA EVENTS - TERRITORY SHOPS',
        subtitle: roleLabel + ': ' + mgrName + ' (#' + (manager?.id || '') + ') | Generated on ' + new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
        filename: buildExportFilename(role + '_' + (manager?.id || '') + '_Shops', 'All'),
        columns: [
          { header: 'Sr. No', key: 'sr_no', width: 8, align: 'center' },
          { header: 'Shop ID', key: 'id', width: 12, type: 'string' },
          { header: 'Shop Name', key: 'shop_name', width: 24 },
          { header: 'Owner Name', key: 'owner_name', width: 20 },
          { header: 'Contact No', key: 'contact_no', width: 16, type: 'string' },
          { header: 'Location', key: 'city', width: 18 },
          { header: 'Assigned Silver', key: 'bsm_name', width: 22 },
          { header: 'Status', key: 'status', width: 14 },
          { header: 'Invoices', key: 'invoices', width: 14, type: 'number' },
        ],
        data: rows,
        summaryRows: [
          {
            labelColumn: 'status',
            label: 'Total Invoices:',
            values: {
              invoices: totalInvoices,
            },
          },
        ],
      });
    } catch (err: any) {
      console.error('Failed to export shops:', err);
      alert('Failed to export shops to Excel');
    } finally {
      setExportingSubTab(null);
    }
  };

  const handleExportCustomersExcel = async () => {
    if (exportingSubTab) return;
    setExportingSubTab('customers');
    try {
      const rows = customersList.map((cust, idx) => ({
        sr_no: idx + 1,
        id: cust.id,
        name: cust.name || '—',
        mobile: cust.mobile || '—',
        loan_numbers: cust.loan_numbers || '—',
        shops: cust.shop_names || (cust as any).shops || '—',
        coupon_count: Number(cust.coupon_count || 0),
        created_at: formatISTDate(cust.created_at),
      }));

      const totalCoupons = rows.reduce((acc, r) => acc + r.coupon_count, 0);
      const mgrName = manager?.full_name || manager?.name || '';

      await exportToExcel({
        sheetName: 'Customers',
        title: 'DHANLAKSHMI MAHA EVENTS - TERRITORY CUSTOMERS',
        subtitle: roleLabel + ': ' + mgrName + ' (#' + (manager?.id || '') + ') | Generated on ' + new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
        filename: buildExportFilename(role + '_' + (manager?.id || '') + '_Customers', 'All'),
        columns: [
          { header: 'Sr. No', key: 'sr_no', width: 8, align: 'center' },
          { header: 'Customer ID', key: 'id', width: 12, type: 'string' },
          { header: 'Customer Name', key: 'name', width: 22 },
          { header: 'Mobile Number', key: 'mobile', width: 16, type: 'string' },
          { header: 'Loan Numbers', key: 'loan_numbers', width: 20, type: 'string' },
          { header: 'Associated Shops', key: 'shops', width: 24 },
          { header: 'Coupons', key: 'coupon_count', width: 14, type: 'number' },
          { header: 'Registered Date', key: 'created_at', width: 16 },
        ],
        data: rows,
        summaryRows: [
          {
            labelColumn: 'shops',
            label: 'Total Coupons:',
            values: {
              coupon_count: totalCoupons,
            },
          },
        ],
      });
    } catch (err: any) {
      console.error('Failed to export customers:', err);
      alert('Failed to export customers to Excel');
    } finally {
      setExportingSubTab(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-10 w-full" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Skeleton className="h-64 w-full" />
          <Skeleton className="h-64 lg:col-span-2 w-full" />
        </div>
      </div>
    );
  }

  if (error || !manager) {
    return (
      <div className="space-y-4">
        <HierarchyBreadcrumb
          items={[
            { label: `${roleLabel} Management`, href: listRoute },
            { label: `${roleLabel} Details` },
          ]}
        />
        <Alert type="error" title={`${roleLabel} Error`}>
          {error || `${roleLabel} account could not be found.`}
        </Alert>
        <Button variant="outline" onClick={() => navigate(listRoute)}>
          Back to {rolePlural}
        </Button>
      </div>
    );
  }

  const displayName = manager.full_name ? `${manager.full_name} (${manager.name})` : manager.name;

  return (
    <div className="space-y-6">
      <HierarchyBreadcrumb
        items={[
          { label: `${roleLabel} Management`, href: listRoute },
          { label: displayName },
        ]}
      />

      {successMessage && (
        <Alert type="success" title="Success" isDismissible onDismiss={() => setSuccessMessage(null)}>
          {successMessage}
        </Alert>
      )}

      <PageHeader
        title={displayName}
        subtitle={`${roleLabel} Manager Profile & Operational Territory Summary`}
        backTo={listRoute}
        badge={<StatusBadge status={manager.status} />}
        actions={
          <div className="flex items-center gap-2.5">
            {role === 'ASM' && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => setAddBsmModalOpen(true)}
                className="flex items-center gap-1.5"
              >
                <UserPlus className="w-4 h-4" />
                <span>Create {levelLabel('BSM')}</span>
              </Button>
            )}

            <Button
              variant="outline"
              size="sm"
              onClick={() => setPasswordModalOpen(true)}
              className="flex items-center gap-1.5 text-amber-700 border-amber-300 hover:bg-amber-50"
              title={`Change ${roleLabel} PIN`}
            >
              <KeyRound className="w-4 h-4" />
              <span>Change PIN</span>
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate(`/admin/hierarchy/tree?zsm=${manager.id}`)}
              className="flex items-center gap-1.5 text-[#0B1F3A]"
            >
              <GitFork className="w-4 h-4" />
              <span>View in Tree</span>
            </Button>

            <Button
              variant={manager.status === 'Active' ? 'outline' : 'primary'}
              size="sm"
              onClick={() => setStatusConfirmOpen(true)}
              className={
                manager.status === 'Active'
                  ? 'text-amber-600 border-amber-300 hover:bg-amber-50'
                  : ''
              }
            >
              <Power className="w-4 h-4 mr-1.5" />
              <span>{manager.status === 'Active' ? 'Deactivate' : 'Activate'}</span>
            </Button>
          </div>
        }
      />

      {/* Main Details Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Profile Card */}
        <Card className="p-6 space-y-5">
          <div className="flex items-center gap-3 pb-4 border-b border-[#EEF1F4]">
            <div className={`w-12 h-12 rounded-xl ${badgeStyle.bg} ${badgeStyle.text} font-bold text-lg flex items-center justify-center shadow-xs select-none`}>
              {roleInitial}
            </div>
            <div>
              <h3 className="font-bold text-base text-[#172033]">{manager.full_name || manager.name}</h3>
              <p className="text-xs text-[#5F6878]">
                System Name: <span className="font-semibold text-[#172033]">{manager.name}</span> • ID: #{manager.id}
              </p>
            </div>
          </div>

          <div className="space-y-3.5 text-xs text-[#5F6878]">
            <div className="flex items-center gap-2.5">
              <Phone className="w-4 h-4 text-[#8E98A8] shrink-0" />
              <div>
                <span className="text-[#8E98A8] block text-[10px] uppercase">Mobile Number (Login Identifier)</span>
                <span className="font-semibold text-[#172033] text-sm">{manager.phone || <span className="italic text-[#8E98A8]">Not set</span>}</span>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <Mail className="w-4 h-4 text-[#8E98A8] shrink-0" />
              <div>
                <span className="text-[#8E98A8] block text-[10px] uppercase">Email</span>
                <span className="font-medium text-[#172033]">{manager.email || 'Not provided'}</span>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-[#8E98A8] shrink-0 mt-0.5" />
              <div>
                <span className="text-[#8E98A8] block text-[10px] uppercase">Territory Office</span>
                <span className="font-medium text-[#172033] leading-relaxed">
                  {manager.address?.trim() ? (
                    <>
                      {manager.address.trim()}
                      {manager.pin_code?.trim() ? ` • PIN: ${manager.pin_code.trim()}` : null}
                    </>
                  ) : (
                    manager.pin_code?.trim() ? `PIN: ${manager.pin_code.trim()}` : null
                  )}
                </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Calendar className="w-4 h-4 text-[#8E98A8] shrink-0" />
            <div>
              <span className="text-[#8E98A8] block text-[10px] uppercase">Joined Date</span>
              <span className="font-medium text-[#172033]">
                {formatISTDateTime(manager.created_at)}
              </span>
            </div>
          </div>

          {/* BSM Assigned Locations */}
          {role === 'BSM' && manager.locations && manager.locations.length > 0 && (
            <div className="pt-2 border-t border-[#EEF1F4]">
              <span className="text-[#8E98A8] block text-[10px] uppercase mb-1.5 font-bold">Assigned Locations</span>
              <div className="flex flex-wrap gap-1.5">
                {manager.locations.map((loc: any) => (
                  <span
                    key={loc.id}
                    className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-medium"
                  >
                    {loc.location_name}
                  </span>
                ))}
              </div>
            </div>
          )}
      </div>

      <div className="pt-4 border-t border-[#EEF1F4]">
        <div className="bg-[#F7F8FA] p-3 rounded-lg border border-[#EEF1F4] text-[11px] text-[#5F6878] space-y-1">
          <p className="font-semibold text-[#172033]">Operational Authority</p>
          <p>Tier Level: <span className="font-medium text-[#172033]">{roleLabel} ({role})</span></p>
          <p>
            Path identifier:{' '}
            <code className="text-[#0B1F3A] bg-white px-1 py-0.5 rounded border border-[#DDE2E8]">
              {manager.path}
            </code>
          </p>
        </div>
      </div>
    </Card>

        {/* Right Column: Territory Statistics Breakdown */ }
  <div className="lg:col-span-2 space-y-5">
    <div>
      <h3 className="text-sm font-bold text-[#172033] uppercase tracking-wider mb-3 flex items-center gap-2">
        <Users className="w-4 h-4 text-[#1557B0]" />
        <span>Territory Operational Breakdown</span>
      </h3>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {loadingUsers ? (
          Array.from({ length: 3 }).map((_, i) => (
            <Card key={i} className="p-4 space-y-2">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-8 w-16" />
            </Card>
          ))
        ) : role === 'RSM' ? (
          <>
            <StatCard
              title="Gold Managers"
              value={asmUsers.length}
              subValue="Direct Subordinates"
              icon={<Users className="w-5 h-5 text-[#1557B0]" />}
              iconBg="bg-[#1557B0]/10"
              onClick={() => setActiveTab('asm')}
            />
            <StatCard
              title="Silver Managers"
              value={bsmUsers.length}
              subValue="Branch Direct Assignees"
              icon={<Users className="w-5 h-5 text-[#218838]" />}
              iconBg="bg-[#EAF5ED]"
              onClick={() => setActiveTab('bsm')}
            />
            <StatCard
              title="Total Retail Shops"
              value={overviewData?.shops?.total ?? 0}
              subValue="Assigned in Territory"
              icon={<Store className="w-5 h-5 text-[#0B1F3A]" />}
              iconBg="bg-[#0B1F3A]/10"
              onClick={() => setActiveTab('shops')}
            />
          </>
        ) : role === 'ASM' ? (
          <>
            <StatCard
              title="Silver Managers"
              value={bsmUsers.length}
              subValue="Direct Subordinates"
              icon={<Users className="w-5 h-5 text-[#218838]" />}
              iconBg="bg-[#EAF5ED]"
              onClick={() => setActiveTab('bsm')}
            />
            <StatCard
              title="Total Retail Shops"
              value={overviewData?.shops?.total ?? 0}
              subValue="Branch Network"
              icon={<Store className="w-5 h-5 text-[#1557B0]" />}
              iconBg="bg-[#1557B0]/10"
              onClick={() => setActiveTab('shops')}
            />
            <StatCard
              title="Total Customers"
              value={overviewData?.customers?.total ?? 0}
              subValue="Registered in Area"
              icon={<Users className="w-5 h-5 text-[#C79A3B]" />}
              iconBg="bg-[#C79A3B]/10"
              onClick={() => setActiveTab('customers')}
            />
          </>
        ) : (
          <>
            <StatCard
              title="Assigned Locations"
              value={manager.locations?.length || 0}
              subValue="Authorized Direct Zones"
              icon={<MapPin className="w-5 h-5 text-[#D97706]" />}
              iconBg="bg-amber-50"
            />
            <StatCard
              title="Total Retail Shops"
              value={overviewData?.shops?.total ?? 0}
              subValue="Direct Retail Merchants"
              icon={<Store className="w-5 h-5 text-[#1557B0]" />}
              iconBg="bg-[#1557B0]/10"
              onClick={() => setActiveTab('shops')}
            />
            <StatCard
              title="Total Customers"
              value={overviewData?.customers?.total ?? 0}
              subValue="Customer Base"
              icon={<Users className="w-5 h-5 text-[#218838]" />}
              iconBg="bg-[#EAF5ED]"
              onClick={() => setActiveTab('customers')}
            />
          </>
        )}
      </div>
    </div>

    {/* Quick Metrics */}
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
      <Card className="p-4">
        <span className="text-xs text-[#5F6878] block">Total Invoices</span>
        <span className="text-lg font-bold text-[#172033]">
          {overviewData?.invoices?.total_invoices ?? 0}
        </span>
      </Card>
      <Card className="p-4">
        <span className="text-xs text-[#5F6878] block">Total Coupons</span>
        <span className="text-lg font-bold text-[#172033]">
          {overviewData?.coupons?.total ?? 0}
        </span>
      </Card>
      <Card className="p-4">
        <span className="text-xs text-[#5F6878] block">Active Retailers</span>
        <span className="text-lg font-bold text-[#218838]">
          {overviewData?.shops?.active ?? 0}
        </span>
      </Card>
      <Card className="p-4">
        <span className="text-xs text-[#5F6878] block">Invoice Revenue</span>
        <span className="text-lg font-bold text-[#1557B0]">
          ₹{overviewData?.invoices?.total_revenue || '0.00'}
        </span>
      </Card>
    </div>

    {/* Navigational Action Cards */}
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <Card
        isHoverable
        onClick={() => navigate(`/admin/hierarchy/tree?zsm=${manager.id}`)}
        className="p-4 flex items-center justify-between group"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#1557B0]/10 flex items-center justify-center text-[#1557B0] group-hover:bg-[#1557B0] group-hover:text-white transition-colors">
            <GitFork className="w-5 h-5" />
          </div>
          <div>
            <h4 className="font-bold text-sm text-[#172033]">Explore Hierarchy Tree</h4>
            <p className="text-xs text-[#5F6878]">Visual drill-down for this manager</p>
          </div>
        </div>
        <ChevronRight className="w-4 h-4 text-[#8E98A8] group-hover:text-[#1557B0] transition-colors" />
      </Card>

      <Card
        isHoverable
        onClick={() => navigate('/admin/hierarchy/reports')}
        className="p-4 flex items-center justify-between group"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#C79A3B]/10 flex items-center justify-center text-[#C79A3B] group-hover:bg-[#C79A3B] group-hover:text-white transition-colors">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div>
            <h4 className="font-bold text-sm text-[#172033]">Operational Reports</h4>
            <p className="text-xs text-[#5F6878]">Cross-tier performance analytics</p>
          </div>
        </div>
        <ChevronRight className="w-4 h-4 text-[#8E98A8] group-hover:text-[#C79A3B] transition-colors" />
      </Card>
    </div>
  </div>
      </div >

  {/* Subordinate Tabs Section */ }
  < div className = "bg-white rounded-xl border border-[#DDE2E8] shadow-xs overflow-hidden" >
    {/* Tab Headers */ }
    < div className = "flex items-center border-b border-[#EEF1F4] overflow-x-auto bg-[#F7F8FA]/60 px-4 pt-2" >
    {
      detailTabs.map((tab) => (
        <button
          key={tab.id}
          onClick={() => setActiveTab(tab.id)}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${activeTab === tab.id
              ? 'border-[#1557B0] text-[#1557B0] bg-white rounded-t-lg'
              : 'border-transparent text-[#5F6878] hover:text-[#172033]'
            }`}
        >
          {tab.label}
        </button>
      ))
    }
        </div >

  {/* Tab Content Panels */ }
  < div className = "p-6" >
    { activeTab === 'overview' && (
      <div className="space-y-4">
        <h4 className="font-bold text-sm text-[#172033]">Operational Overview & Performance</h4>
        <p className="text-xs text-[#5F6878] leading-relaxed">
          This territory dashboard aggregates live data across all direct and indirect branches under {displayName}.
          All figures represent verified records within the authorized territory path.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
          <div className="p-4 rounded-xl bg-gray-50 border border-gray-100">
            <span className="text-xs text-gray-500 font-medium">Direct Subordinates</span>
            <span className="text-2xl font-bold text-gray-900 block mt-1">
              {role === 'RSM' ? asmUsers.length : role === 'ASM' ? bsmUsers.length : (manager.locations?.length || 0)}
            </span>
            <span className="text-[11px] text-gray-400">
              {role === 'RSM' ? 'Gold Managers' : role === 'ASM' ? 'Silver Managers' : 'Assigned Locations'}
            </span>
          </div>
          <div className="p-4 rounded-xl bg-gray-50 border border-gray-100">
            <span className="text-xs text-gray-500 font-medium">Subtree Retail Shops</span>
            <span className="text-2xl font-bold text-gray-900 block mt-1">
              {overviewData?.shops?.total ?? 0}
            </span>
            <span className="text-[11px] text-gray-400">
              {overviewData?.shops?.active ?? 0} Active Status
            </span>
          </div>
          <div className="p-4 rounded-xl bg-gray-50 border border-gray-100">
            <span className="text-xs text-gray-500 font-medium">Subtree Invoices</span>
            <span className="text-2xl font-bold text-gray-900 block mt-1">
              {overviewData?.invoices?.total_invoices ?? 0}
            </span>
            <span className="text-[11px] text-gray-400">
              ₹{overviewData?.invoices?.total_revenue || '0.00'} Volume
            </span>
          </div>
        </div>
      </div>
    )}

{/* Subordinate Manager Tabs (ASM / BSM) */ }
{
  (activeTab === 'asm' || activeTab === 'bsm') && (
    <div>
      {(() => {
        const currentList = activeTab === 'asm' ? asmUsers : bsmUsers;
        const tabRole = activeTab.toUpperCase() as 'ASM' | 'BSM';
        const tabRoleLabel = getHierarchyRoleLabel(tabRole);

        if (loadingUsers) {
          return (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          );
        }

        if (currentList.length === 0) {
          return (
            <EmptyState
              icon={<Users className="w-8 h-8 text-[#8E98A8]" />}
              title={`No ${tabRoleLabel} Managers Found`}
              description={`No ${tabRoleLabel} Managers have been assigned under this ${roleLabel}.`}
              actionLabel={role === 'ASM' && tabRole === 'BSM' ? `Create ${levelLabel('BSM')}` : undefined}
              onAction={role === 'ASM' && tabRole === 'BSM' ? () => setAddBsmModalOpen(true) : undefined}
            />
          );
        }

        return (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-[#5F6878] font-medium">{currentList.length} {tabRoleLabel} Managers</span>
              <div className="flex items-center gap-2.5">
                <AdminExcelExportButton
                  onClick={() => handleExportSubordinatesExcel(currentList, tabRoleLabel)}
                  loading={exportingSubTab === tabRoleLabel}
                  disabled={loadingUsers || currentList.length === 0}
                  totalCount={currentList.length}
                  label="Export Excel"
                />
                {role === 'ASM' && tabRole === 'BSM' && (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setAddBsmModalOpen(true)}
                    className="flex items-center gap-1.5"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>Create {levelLabel('BSM')}</span>
                  </Button>
                )}
              </div>
            </div>
            <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#EEF1F4] text-[#5F6878] font-bold uppercase tracking-wider">
                  <th className="py-3 px-4">{tabRoleLabel} Manager</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Mobile</th>
                  <th className="py-3 px-4">Territory</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF1F4]">
                {currentList.map((child) => (
                  <tr
                    key={child.id}
                    className="hover:bg-[#F7F8FA]/80 transition-colors group cursor-pointer"
                    onClick={() => {
                      navigate(getHierarchyManagementRoute(child.role, child.id));
                    }}
                  >
                    <td className="py-3.5 px-4 font-bold text-[#0B1F3A]">
                      <div className="hover:text-[#1557B0] transition-colors">{child.name}</div>
                      <span className="text-[10px] text-[#8E98A8] block font-normal">
                        ID: #{child.id}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <Badge variant="primary" size="sm" className="font-bold">
                        {getHierarchyShortLabel(child.role)}
                      </Badge>
                    </td>
                    <td className="py-3.5 px-4 text-[#5F6878]">{child.email || '—'}</td>
                    <td className="py-3.5 px-4 text-[#5F6878]">{child.phone || '—'}</td>
                    <td className="py-3.5 px-4 text-[#5F6878]">
                      {child.address || (child.pin_code ? `PIN: ${child.pin_code}` : '—')}
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <StatusBadge status={child.status} />
                    </td>
                    <td className="py-3.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() => navigate(getHierarchyManagementRoute(child.role, child.id))}
                          icon={<ChevronRight className="w-3.5 h-3.5" />}
                          iconPosition="right"
                        >
                          View Details
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      );
      })()}
    </div>
  )
}

{/* Shops Tab */ }
{
  activeTab === 'shops' && (
    <div>
      {loadingShops ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-[#5F6878] font-medium">{shopsList.length} Retail Shops</span>
            <AdminExcelExportButton
              onClick={handleExportShopsExcel}
              loading={exportingSubTab === 'shops'}
              disabled={loadingShops || shopsList.length === 0}
              totalCount={shopsList.length}
              label="Export Excel"
            />
          </div>
          {shopsList.length === 0 ? (
            <EmptyState
              icon={<Store className="w-8 h-8 text-[#8E98A8]" />}
              title="No Retail Shops Assigned"
              description={`No retail merchants are currently registered under this ${roleLabel}'s territory.`}
            />
          ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#EEF1F4] text-[#5F6878] font-bold uppercase tracking-wider">
                  <th className="py-3 px-4">Shop Name</th>
                <th className="py-3 px-4">Owner & Contact</th>
                <th className="py-3 px-4">Location</th>
                <th className="py-3 px-4">Assigned Silver</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-right">Invoices</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF1F4]">
              {shopsList.map((shop) => (
                <tr key={shop.id} className="hover:bg-[#F7F8FA]/80 transition-colors">
                  <td className="py-3.5 px-4 font-bold text-[#0B1F3A]">
                    <div>{shop.shop_name}</div>
                    <span className="text-[10px] text-[#8E98A8] block font-normal">
                      Ref: {shop.retailer_ref_id || `#${shop.id}`}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-[#5F6878]">
                    <div className="font-medium text-[#172033]">{shop.owner_name}</div>
                    <div className="text-[11px]">{shop.contact_no}</div>
                  </td>
                  <td className="py-3.5 px-4 text-[#5F6878]">
                    {shop.city ? `${shop.city}, ${shop.district || ''}` : '—'}
                  </td>
                  <td className="py-3.5 px-4 text-[#5F6878]">
                    {shop.bsm_id ? (
                      <button
                        type="button"
                        onClick={() => navigate(getHierarchyManagementRoute('BSM', shop.bsm_id!))}
                        className="text-[#1557B0] hover:underline font-medium cursor-pointer"
                      >
                        {shop.bsm_name || `Silver #${shop.bsm_id}`}
                      </button>
                    ) : (
                      <span className="italic text-gray-400">Unassigned</span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-center">
                    <StatusBadge status={shop.status} />
                  </td>
                  <td className="py-3.5 px-4 text-right font-medium text-[#172033]">
                    {shop.invoice_count || 0}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
          )}
        </div>
      )}
    </div>
  )
}

{/* Customers Tab */ }
{
  activeTab === 'customers' && (
    <div>
      {loadingCustomers ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-[#5F6878] font-medium">{customersList.length} Customers</span>
            <AdminExcelExportButton
              onClick={handleExportCustomersExcel}
              loading={exportingSubTab === 'customers'}
              disabled={loadingCustomers || customersList.length === 0}
              totalCount={customersList.length}
              label="Export Excel"
            />
          </div>
          {customersList.length === 0 ? (
            <EmptyState
              icon={<Users className="w-8 h-8 text-[#8E98A8]" />}
              title="No Customers Registered"
              description={`No customer sales have been registered under this ${roleLabel}'s territory.`}
            />
          ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#EEF1F4] text-[#5F6878] font-bold uppercase tracking-wider">
                  <th className="py-3 px-4">Customer Name</th>
                <th className="py-3 px-4">Mobile</th>
                <th className="py-3 px-4">Registered Shops</th>
                <th className="py-3 px-4">Branch / Silver</th>
                <th className="py-3 px-4 text-center">Coupons</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF1F4]">
              {customersList.map((cust) => (
                <tr key={cust.id} className="hover:bg-[#F7F8FA]/80 transition-colors">
                  <td className="py-3.5 px-4 font-bold text-[#0B1F3A]">
                    <div>{cust.name}</div>
                    <span className="text-[10px] text-[#8E98A8] block font-normal">
                      ID: #{cust.id}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-[#5F6878]">{cust.mobile}</td>
                  <td className="py-3.5 px-4 text-[#5F6878]">{cust.shop_names || '—'}</td>
                  <td className="py-3.5 px-4 text-[#5F6878]">{cust.bsm_names || '—'}</td>
                  <td className="py-3.5 px-4 text-center font-bold text-[#1557B0]">
                    {cust.coupon_count || 0}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
          )}
        </div>
      )}
    </div>
  )
}
        </div >
      </div >

  {/* Status Toggle Confirmation Modal */ }
{
  statusConfirmOpen && (
    <Modal
      isOpen={statusConfirmOpen}
      onClose={() => setStatusConfirmOpen(false)}
      title={`Confirm Status Change: ${displayName}`}
      size="sm"
      footer={
        <div className="flex items-center justify-end gap-3 w-full">
          <Button
            variant="outline"
            type="button"
            onClick={() => setStatusConfirmOpen(false)}
            disabled={statusUpdating}
          >
            Cancel
          </Button>
          <Button
            variant={manager.status === 'Active' ? 'danger' : 'primary'}
            type="button"
            onClick={handleStatusChange}
            disabled={statusUpdating}
          >
            {statusUpdating
              ? 'Updating...'
              : manager.status === 'Active'
                ? 'Deactivate'
                : 'Activate'}
          </Button>
        </div>
      }
    >
      <div className="flex items-start gap-3 py-2">
        <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
        <p className="text-xs text-[#172033] leading-relaxed">
          Are you sure you want to change the status of <strong>{displayName}</strong> from{' '}
          <span className="font-semibold">{manager.status}</span> to{' '}
          <span className="font-semibold">
            {manager.status === 'Active' ? 'Inactive' : 'Active'}
          </span>
          ?
          {manager.status === 'Active' && (
            <span className="block text-red-600 mt-1 font-medium">
              Notice: Inactive managers cannot log into the field portal or manage subordinates until reactivated.
            </span>
          )}
        </p>
      </div>
    </Modal>
  )
}

      {/* Create BSM Modal */}
      {manager && manager.role === 'ASM' && (
        <AddChildUserModal
          isOpen={addBsmModalOpen}
          onClose={() => setAddBsmModalOpen(false)}
          onSuccess={() => {
            setAddBsmModalOpen(false);
            if (manager) {
              setLoadingUsers(true);
              hierarchyService
                .getHierarchyUsers({ limit: 200 })
                .then((res) => {
                  if (res.success && res.data?.users) {
                    const users = res.data.users;
                    const scoped = users.filter(
                      (u) => u.path && manager.path && u.path.startsWith(manager.path) && u.id !== manager.id
                    );
                    setAllSubordinates(scoped);
                  }
                })
                .finally(() => setLoadingUsers(false));
            }
          }}
          parentRole="ASM"
          parentName={manager.name}
          parentUserId={manager.id}
          zsmId={manager.path ? Number(manager.path.split('/').filter(Boolean)[0]) : undefined}
        />
      )}

      {/* Change Password Modal */}
      {manager && (
        <ChangePasswordModal
          isOpen={passwordModalOpen}
          onClose={() => setPasswordModalOpen(false)}
          target={{
            id: manager.id,
            name: manager.name,
            role: manager.role,
            phone: manager.phone,
            full_name: manager.full_name || manager.name,
          }}
          onSuccess={(msg) => {
            setSuccessMessage(msg);
            loadManagerData();
          }}
        />
      )}
    </div>
  );
};

export default HierarchyManagerDetailPage;
