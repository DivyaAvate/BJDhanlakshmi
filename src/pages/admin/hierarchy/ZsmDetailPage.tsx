import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { PageHeader } from '../../../components/layout/PageHeader';
import { HierarchyBreadcrumb } from '../../../components/hierarchy/HierarchyBreadcrumb';
import { ZsmFormModal } from '../../../components/hierarchy/ZsmFormModal';
import ResetPinModal, { ResetPinTarget } from '../../../components/hierarchy/dashboard/ResetPinModal';
import { Card, StatCard } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { Badge, StatusBadge } from '../../../components/ui/Badge';
import { Alert } from '../../../components/ui/Alert';
import { Modal } from '../../../components/ui/Modal';
import { Skeleton } from '../../../components/ui/Skeleton';
import { EmptyState } from '../../../components/ui/EmptyState';
import {
  ZsmUser,
  HierarchyUserItem,
  ReportShopItem,
  ReportCustomerItem,
  ReportOverviewData,
  hierarchyService,
} from '../../../services/hierarchyService';
import {
  getHierarchyRoleLabel,
  getHierarchyShortLabel,
  getHierarchyDetailTabs,
  HierarchyTabCounts,
} from '../../../config/hierarchyRoles';
import { formatISTDate, formatISTDateTime } from '../../../utils/timezone';
import { exportToExcel, buildExportFilename } from '../../../utils/excelExport';
import { AdminExcelExportButton } from '../../../components/admin/AdminExcelExportButton';
import {
  Phone,
  Mail,
  MapPin,
  Calendar,
  Edit2,
  Power,
  GitFork,
  Users,
  ChevronRight,
  AlertTriangle,
  BarChart3,
  KeyRound,
} from 'lucide-react';

export const ZsmDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [zsm, setZsm] = useState<ZsmUser | null>(null);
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

  // Edit Modal & Status Confirmation
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [statusConfirmOpen, setStatusConfirmOpen] = useState(false);
  const [statusUpdating, setStatusUpdating] = useState(false);

  // Reset PIN Modal
  const [resetPinTarget, setResetPinTarget] = useState<ResetPinTarget | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [exportingSubTab, setExportingSubTab] = useState<string | null>(null);

  const loadZsmData = async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await hierarchyService.getZsmById(id);
      if (res.success && res.data?.zsm) {
        setZsm(res.data.zsm);
      } else {
        setError(res.message || 'Diamond account not found');
      }
    } catch (err: any) {
      setError(err.message || 'Error fetching Diamond details');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadZsmData();
  }, [id]);

  // Load subtree users and overview report when ZSM is available
  useEffect(() => {
    if (!zsm) return;

    // 1. Fetch subtree users
    setLoadingUsers(true);
    hierarchyService
      .getHierarchyUsers({ limit: 500 })
      .then((res) => {
        if (res.success && res.data?.users) {
          const users = res.data.users;
          const scoped = users.filter(
            (u) => u.path && zsm.path && u.path.startsWith(zsm.path) && u.id !== zsm.id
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
      .getOverviewReport({ user_id: zsm.id })
      .then((res) => {
        if (res.success && res.data?.overview) {
          setOverviewData(res.data.overview);
        }
      })
      .catch(console.error)
      .finally(() => {
        setLoadingOverview(false);
      });
  }, [zsm]);

  // Subordinate manager breakdown
  const zsmUsers = useMemo(
    () => (zsm && zsm.role === 'ZSM' ? [zsm] : []),
    [zsm]
  );
  const rsmUsers = useMemo(
    () => allSubordinates.filter((u) => u.role === 'RSM'),
    [allSubordinates]
  );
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
    if (!zsm || activeTab !== 'shops') return;
    setLoadingShops(true);
    hierarchyService
      .getShopsReport({ user_id: zsm.id, limit: 100 })
      .then((res) => {
        if (res.success && res.data) {
          setShopsList(res.data.data || []);
        }
      })
      .catch(console.error)
      .finally(() => {
        setLoadingShops(false);
      });
  }, [zsm, activeTab]);

  // Load scoped customers on demand when tab is active
  useEffect(() => {
    if (!zsm || activeTab !== 'customers') return;
    setLoadingCustomers(true);
    hierarchyService
      .getCustomersReport({ user_id: zsm.id, limit: 100 })
      .then((res) => {
        if (res.success && res.data) {
          setCustomersList(res.data.data || []);
        }
      })
      .catch(console.error)
      .finally(() => {
        setLoadingCustomers(false);
      });
  }, [zsm, activeTab]);

  // Authoritative dynamic tab definitions
  const detailTabCounts: HierarchyTabCounts = useMemo(
    () => ({
      zsm: zsmUsers.length,
      rsm: rsmUsers.length,
      asm: asmUsers.length,
      bsm: bsmUsers.length,
      shops: overviewData?.shops?.total ?? 0,
      customers: overviewData?.customers?.total ?? 0,
    }),
    [zsmUsers.length, rsmUsers.length, asmUsers.length, bsmUsers.length, overviewData]
  );

  const detailTabs = useMemo(() => {
    return getHierarchyDetailTabs('ZSM', detailTabCounts);
  }, [detailTabCounts]);

  
  const handleExportSubordinatesExcel = async (list: HierarchyUserItem[], roleName: string) => {
    if (exportingSubTab) return;
    setExportingSubTab(roleName);
    try {
      const rows = list.map((child, idx) => ({
        sr_no: idx + 1,
        id: child.id,
        name: child.name,
        role: getHierarchyShortLabel(child.role),
        email: child.email || '—',
        phone: child.phone || '—',
        location: child.address || (child.pin_code ? ('PIN: ' + child.pin_code) : '—'),
        status: child.status || 'Active',
      }));

      await exportToExcel({
        sheetName: roleName,
        title: 'DHANLAKSHMI MAHA EVENTS - ' + roleName.toUpperCase(),
        subtitle: 'Diamond: ' + (zsm?.full_name || zsm?.name) + ' (#' + (zsm?.id || '') + ') | Generated on ' + new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
        filename: buildExportFilename('Diamond_' + (zsm?.id || '') + '_' + roleName.replace(/\s+/g, '_'), 'Subordinates'),
        columns: [
          { header: 'Sr. No', key: 'sr_no', width: 8, align: 'center' },
          { header: 'Officer ID', key: 'id', width: 14, type: 'string' },
          { header: 'Officer Name', key: 'name', width: 22 },
          { header: 'Role', key: 'role', width: 12 },
          { header: 'Email', key: 'email', width: 24 },
          { header: 'Phone / Mobile', key: 'phone', width: 16, type: 'string' },
          { header: 'Location', key: 'location', width: 24 },
          { header: 'Status', key: 'status', width: 14 },
        ],
        data: rows,
      });
    } catch (err) {
      console.error('Failed to export ' + roleName + ':', err);
      alert('Failed to export ' + roleName + ' to Excel');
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
        coupon_count: Number(shop.coupon_count ?? 0),
        customer_count: Number(shop.customer_count ?? 0),
      }));

      const totalCoupons = rows.reduce((acc, r) => acc + r.coupon_count, 0);
      const totalCustomers = rows.reduce((acc, r) => acc + r.customer_count, 0);

      await exportToExcel({
        sheetName: 'Retail Shops',
        title: 'DHANLAKSHMI MAHA EVENTS - TERRITORY SHOPS',
        subtitle: 'Diamond: ' + (zsm?.full_name || zsm?.name) + ' (#' + (zsm?.id || '') + ') | Generated on ' + new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
        filename: buildExportFilename('Diamond_' + (zsm?.id || '') + '_Shops', 'All'),
        columns: [
          { header: 'Sr. No', key: 'sr_no', width: 8, align: 'center' },
          { header: 'Shop ID', key: 'id', width: 12, type: 'string' },
          { header: 'Shop Name', key: 'shop_name', width: 24 },
          { header: 'Owner Name', key: 'owner_name', width: 20 },
          { header: 'Contact No', key: 'contact_no', width: 16, type: 'string' },
          { header: 'City / Location', key: 'city', width: 16 },
          { header: 'Assigned Silver', key: 'bsm_name', width: 22 },
          { header: 'Status', key: 'status', width: 14 },
          { header: 'Coupons', key: 'coupon_count', width: 14, type: 'number' },
          { header: 'Customers', key: 'customer_count', width: 14, type: 'number' },
        ],
        data: rows,
        summaryRows: [
          {
            labelColumn: 'status',
            label: 'Total Summary:',
            values: {
              coupon_count: totalCoupons,
              customer_count: totalCustomers,
            },
          },
        ],
      });
    } catch (err) {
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

      await exportToExcel({
        sheetName: 'Customers',
        title: 'DHANLAKSHMI MAHA EVENTS - TERRITORY CUSTOMERS',
        subtitle: 'Diamond: ' + (zsm?.full_name || zsm?.name) + ' (#' + (zsm?.id || '') + ') | Generated on ' + new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
        filename: buildExportFilename('Diamond_' + (zsm?.id || '') + '_Customers', 'All'),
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
    } catch (err) {
      console.error('Failed to export customers:', err);
      alert('Failed to export customers to Excel');
    } finally {
      setExportingSubTab(null);
    }
  };

  const handleStatusChange = async () => {
    if (!zsm) return;
    setStatusUpdating(true);
    try {
      const nextStatus = zsm.status === 'Active' ? 'Inactive' : 'Active';
      const res = await hierarchyService.updateZsmStatus(zsm.id, nextStatus);
      if (res.success) {
        setZsm({ ...zsm, status: nextStatus });
        setStatusConfirmOpen(false);
      } else {
        setError(res.message || 'Failed to update Diamond status');
      }
    } catch (err: any) {
      setError(err.message || 'Network error updating status');
    } finally {
      setStatusUpdating(false);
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

  if (error || !zsm) {
    return (
      <div className="space-y-4">
        <HierarchyBreadcrumb
          items={[
            { label: 'Diamond Management', href: '/admin/hierarchy/zsms' },
            { label: 'Diamond Details' },
          ]}
        />
        <Alert type="error" title="Diamond Error">
          {error || 'Diamond account could not be found.'}
        </Alert>
        <Button variant="outline" onClick={() => navigate('/admin/hierarchy/zsms')}>
          Back to Diamond List
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <HierarchyBreadcrumb
        items={[
          { label: 'Diamond Management', href: '/admin/hierarchy/zsms' },
          { label: zsm.full_name ? `${zsm.full_name} (${zsm.name})` : zsm.name },
        ]}
      />

      <PageHeader
        title={zsm.full_name ? `${zsm.full_name} (${zsm.name})` : zsm.name}
        subtitle="Diamond Manager Profile & Territory Leadership Summary"
        backTo="/admin/hierarchy/zsms"
        badge={<StatusBadge status={zsm.status} />}
        actions={
          <div className="flex items-center gap-2.5">
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate(`/admin/hierarchy/tree?zsm=${zsm.id}`)}
              className="flex items-center gap-1.5 text-[#0B1F3A]"
            >
              <GitFork className="w-4 h-4" />
              <span>View in Tree</span>
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={() => setEditModalOpen(true)}
              className="flex items-center gap-1.5"
            >
              <Edit2 className="w-4 h-4" />
              <span>Edit Profile</span>
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={() => setResetPinTarget({
                id: zsm.id,
                name: zsm.full_name || zsm.name,
                role: 'ZSM',
                subtitle: zsm.phone || zsm.mobile,
                type: 'user'
              })}
              className="flex items-center gap-1.5 text-amber-700 border-amber-200 hover:bg-amber-50"
            >
              <KeyRound className="w-4 h-4 text-amber-600" />
              <span>Reset PIN</span>
            </Button>

            <Button
              variant={zsm.status === 'Active' ? 'outline' : 'primary'}
              size="sm"
              onClick={() => setStatusConfirmOpen(true)}
              className={
                zsm.status === 'Active'
                  ? 'text-amber-600 border-amber-300 hover:bg-amber-50'
                  : ''
              }
            >
              <Power className="w-4 h-4 mr-1.5" />
              <span>{zsm.status === 'Active' ? 'Deactivate' : 'Activate'}</span>
            </Button>
          </div>
        }
      />

      {successMessage && (
        <Alert type="success" title="Success" isDismissible onDismiss={() => setSuccessMessage(null)}>
          {successMessage}
        </Alert>
      )}

      {/* Main Details Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Profile Card */}
        <Card className="p-6 space-y-5">
          <div className="flex items-center gap-3 pb-4 border-b border-[#EEF1F4]">
            <div className="w-12 h-12 rounded-xl bg-[#C79A3B]/20 text-[#A67C24] font-bold text-lg flex items-center justify-center shadow-xs select-none">
              {getHierarchyShortLabel(zsm.role || 'ZSM')}
            </div>
            <div>
              <h3 className="font-bold text-base text-[#172033]">{zsm.full_name || zsm.name}</h3>
              <p className="text-xs text-[#5F6878]">
                System Name: <span className="font-semibold text-[#172033]">{zsm.name}</span> • ID: #{zsm.id}
              </p>
            </div>
          </div>

          <div className="space-y-3.5 text-xs text-[#5F6878]">
            <div className="flex items-center gap-2.5">
              <Phone className="w-4 h-4 text-[#8E98A8] shrink-0" />
              <div>
                <span className="text-[#8E98A8] block text-[10px] uppercase">Mobile Number (Login Identifier)</span>
                <span className="font-semibold text-[#172033] text-sm">{zsm.phone || zsm.mobile || <span className="italic text-[#8E98A8]">Not set</span>}</span>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <Mail className="w-4 h-4 text-[#8E98A8] shrink-0" />
              <div>
                <span className="text-[#8E98A8] block text-[10px] uppercase">Email</span>
                <span className="font-medium text-[#172033]">{zsm.email || 'Not provided'}</span>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-[#8E98A8] shrink-0 mt-0.5" />
              <div>
                <span className="text-[#8E98A8] block text-[10px] uppercase">Territory Office</span>
                <span className="font-medium text-[#172033] leading-relaxed">
                  {zsm.address?.trim() ? (
                    <>
                      {zsm.address.trim()}
                      {zsm.pin_code?.trim() ? ` • PIN: ${zsm.pin_code.trim()}` : null}
                    </>
                  ) : (
                    zsm.pin_code?.trim() ? `PIN: ${zsm.pin_code.trim()}` : null
                  )}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <Calendar className="w-4 h-4 text-[#8E98A8] shrink-0" />
              <div>
                <span className="text-[#8E98A8] block text-[10px] uppercase">Joined Date</span>
                <span className="font-medium text-[#172033]">
                  {formatISTDateTime(zsm.created_at)}
                </span>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-[#EEF1F4]">
            <div className="bg-[#F7F8FA] p-3 rounded-lg border border-[#EEF1F4] text-[11px] text-[#5F6878] space-y-1">
              <p className="font-semibold text-[#172033]">Operational Authority</p>
              <p>Direct reports: Platinum Managers.</p>
              <p>
                Path identifier:{' '}
                <code className="text-[#0B1F3A] bg-white px-1 py-0.5 rounded border border-[#DDE2E8]">
                  {zsm.path}
                </code>
              </p>
            </div>
          </div>
        </Card>

        {/* Right Column: Territory Statistics Breakdown */}
        <div className="lg:col-span-2 space-y-5">
          <div>
            <h3 className="text-sm font-bold text-[#172033] uppercase tracking-wider mb-3 flex items-center gap-2">
              <Users className="w-4 h-4 text-[#1557B0]" />
              <span>Territory Subordinate Breakdown</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {loadingUsers ? (
                Array.from({ length: 3 }).map((_, i) => (
                  <Card key={i} className="p-4 space-y-2">
                    <Skeleton className="h-4 w-20" />
                    <Skeleton className="h-8 w-16" />
                  </Card>
                ))
              ) : (
                <>
                  <StatCard
                    title="Platinum Managers"
                    value={rsmUsers.length}
                    subValue="Direct Subordinates"
                    icon={<Users className="w-5 h-5 text-[#0B1F3A]" />}
                    iconBg="bg-[#0B1F3A]/10"
                  />
                  <StatCard
                    title="Gold Managers"
                    value={asmUsers.length}
                    subValue="Tier-2 Field Staff"
                    icon={<Users className="w-5 h-5 text-[#1557B0]" />}
                    iconBg="bg-[#1557B0]/10"
                  />
                  <StatCard
                    title="Silver Managers"
                    value={bsmUsers.length}
                    subValue="Tier-3 Branch Heads"
                    icon={<Users className="w-5 h-5 text-[#218838]" />}
                    iconBg="bg-[#EAF5ED]"
                  />
                </>
              )}
            </div>
          </div>

          {/* Quick Shortcuts */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Card
              isHoverable
              onClick={() => navigate(`/admin/hierarchy/tree?zsm=${zsm.id}`)}
              className="p-5 flex items-start gap-3.5 group cursor-pointer"
            >
              <div className="w-10 h-10 rounded-xl bg-[#1557B0]/10 text-[#1557B0] flex items-center justify-center shrink-0 group-hover:bg-[#1557B0] group-hover:text-white transition-colors">
                <GitFork className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-bold text-sm text-[#172033]">Navigate Hierarchy Tree</h4>
                <p className="text-xs text-[#5F6878] mt-0.5">
                  Inspect the complete organizational branch originating from this Diamond Manager.
                </p>
                <span className="text-xs font-semibold text-[#1557B0] mt-2 block">
                  Open Tree View →
                </span>
              </div>
            </Card>

            <Card
              isHoverable
              onClick={() => navigate('/admin/hierarchy/reports')}
              className="p-5 flex items-start gap-3.5 group cursor-pointer"
            >
              <div className="w-10 h-10 rounded-xl bg-[#218838]/10 text-[#218838] flex items-center justify-center shrink-0 group-hover:bg-[#218838] group-hover:text-white transition-colors">
                <BarChart3 className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-bold text-sm text-[#172033]">Territory Reports</h4>
                <p className="text-xs text-[#5F6878] mt-0.5">
                  View aggregated operations, retail shops, and coupon distribution analytics.
                </p>
                <span className="text-xs font-semibold text-[#218838] mt-2 block">
                  Open Reports →
                </span>
              </div>
            </Card>
          </div>
        </div>
      </div>

      {/* Dynamic Hierarchy-Scoped Navigation Tabs */}
      <div className="space-y-4 pt-2">
        <div className="border-b border-[#DDE2E8] flex gap-2 overflow-x-auto">
          {detailTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`py-2.5 px-4 font-bold text-xs sm:text-sm border-b-2 whitespace-nowrap transition-all cursor-pointer ${
                activeTab === tab.id
                  ? 'border-[#1557B0] text-[#1557B0] bg-white'
                  : 'border-transparent text-[#5F6878] hover:text-[#0B1F3A]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* TAB CONTENT: OVERVIEW */}
        {activeTab === 'overview' && (
          <Card className="p-6 bg-white border-[#DDE2E8] shadow-xs space-y-4">
            <h3 className="font-bold text-base text-[#0B1F3A]">
              Operational Territory Summary
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-xl border border-[#DDE2E8] bg-[#F7F8FA] space-y-2">
                <span className="font-bold text-[#0B1F3A] uppercase tracking-wider block">
                  Shop Breakdown
                </span>
                <div className="flex justify-between">
                  <span className="text-[#5F6878]">Approved / Active:</span>
                  <strong className="text-green-700">{overviewData?.shops?.active ?? 0}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5F6878]">Pending Onboarding:</span>
                  <strong className="text-amber-700">{overviewData?.shops?.pending ?? 0}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5F6878]">Inactive / Suspended:</span>
                  <strong className="text-red-700">{overviewData?.shops?.inactive ?? 0}</strong>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-[#DDE2E8] bg-[#F7F8FA] space-y-2">
                <span className="font-bold text-[#0B1F3A] uppercase tracking-wider block">
                  Coupon Distribution
                </span>
                <div className="flex justify-between">
                  <span className="text-[#5F6878]">Assigned to Consumers:</span>
                  <strong className="text-[#1557B0]">{overviewData?.coupons?.assigned ?? 0}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5F6878]">Available at Shops:</span>
                  <strong className="text-[#172033]">{overviewData?.coupons?.available ?? 0}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5F6878]">Prize Winners:</span>
                  <strong className="text-[#C79A3B]">{overviewData?.coupons?.winners ?? 0}</strong>
                </div>
              </div>
            </div>
          </Card>
        )}

        {/* TAB CONTENT: SUBORDINATE MANAGERS TABLE (DIAMOND, PLATINUM, GOLD, OR SILVER) */}
        {['zsm', 'rsm', 'asm', 'bsm'].includes(activeTab) && (
          <Card className="overflow-hidden border-[#DDE2E8] shadow-xs">
            {(() => {
              const currentList =
                activeTab === 'zsm'
                  ? zsmUsers
                  : activeTab === 'rsm'
                  ? rsmUsers
                  : activeTab === 'asm'
                  ? asmUsers
                  : bsmUsers;

              const targetRoleLabel =
                activeTab === 'zsm'
                  ? 'Diamond Managers'
                  : activeTab === 'rsm'
                  ? 'Platinum Managers'
                  : activeTab === 'asm'
                  ? 'Gold Managers'
                  : 'Silver Managers';

              return (
                <>
                  <div className="p-4 border-b border-[#EEF1F4] bg-[#F7F8FA] flex items-center justify-between">
                    <span className="font-bold text-sm text-[#0B1F3A]">
                      {targetRoleLabel} in {zsm.name}'s Hierarchy
                    </span>
                    <span className="text-xs text-[#5F6878]">
                      {currentList.length} {targetRoleLabel}
                    </span>
                    <AdminExcelExportButton
                      onClick={() => handleExportSubordinatesExcel(currentList, targetRoleLabel)}
                      loading={exportingSubTab === activeTab}
                      disabled={loadingUsers || currentList.length === 0}
                      totalCount={currentList.length}
                      label="Export Excel"
                    />
                  </div>

                  {loadingUsers ? (
                    <div className="p-8 space-y-3">
                      <Skeleton className="h-10 w-full rounded-lg" />
                      <Skeleton className="h-10 w-full rounded-lg" />
                    </div>
                  ) : currentList.length === 0 ? (
                    <div className="p-12 text-center">
                      <EmptyState
                        title={`No ${targetRoleLabel} Found`}
                        description={`There are currently no ${targetRoleLabel.toLowerCase()} assigned under this Diamond territory.`}
                      />
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#F7F8FA] text-[#5F6878] uppercase text-[11px] font-bold tracking-wider border-b border-[#DDE2E8]">
                          <tr>
                            <th className="py-3 px-4">Officer Name</th>
                            <th className="py-3 px-4">Role</th>
                            <th className="py-3 px-4">Email</th>
                            <th className="py-3 px-4">Phone</th>
                            <th className="py-3 px-4">Location</th>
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
                                if (child.role === 'ZSM') {
                                  navigate(`/admin/hierarchy/tree?zsm=${child.id}`);
                                } else {
                                  navigate(
                                    `/admin/hierarchy/tree?zsm=${zsm.id}&${activeTab}=${child.id}`
                                  );
                                }
                              }}
                            >
                              <td className="py-3.5 px-4 font-bold text-[#0B1F3A]">
                                <div>{child.name}</div>
                                <span className="text-[10px] text-[#8E98A8] block">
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
                              <td className="py-3.5 px-4 text-right">
                                <Button
                                  size="sm"
                                  variant="primary"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    navigate(
                                      `/admin/hierarchy/tree?zsm=${zsm.id}&${activeTab}=${child.id}`
                                    );
                                  }}
                                  icon={<ChevronRight className="w-3.5 h-3.5" />}
                                  iconPosition="right"
                                >
                                  View in Tree
                                </Button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              );
            })()}
          </Card>
        )}

        {/* TAB CONTENT: SHOPS TABLE */}
        {activeTab === 'shops' && (
          <Card className="overflow-hidden border-[#DDE2E8] shadow-xs">
            <div className="p-4 border-b border-[#EEF1F4] bg-[#F7F8FA] flex items-center justify-between">
              <span className="font-bold text-sm text-[#0B1F3A]">
                Retail Shops in {zsm.name}'s Hierarchy
              </span>
              <div className="flex items-center gap-3">
              <span className="text-xs text-[#5F6878]">{shopsList.length} Shops Loaded</span>
              <AdminExcelExportButton
                onClick={handleExportShopsExcel}
                loading={exportingSubTab === 'shops'}
                disabled={loadingShops || shopsList.length === 0}
                totalCount={shopsList.length}
                label="Export Excel"
              />
            </div>
            </div>

            {loadingShops ? (
              <div className="p-8 space-y-3">
                <Skeleton className="h-10 w-full rounded-lg" />
                <Skeleton className="h-10 w-full rounded-lg" />
              </div>
            ) : shopsList.length === 0 ? (
              <div className="p-12 text-center">
                <EmptyState
                  title="No Shops Found"
                  description="No retail shops have been assigned or registered under this operational territory."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F7F8FA] text-[#5F6878] uppercase text-[11px] font-bold tracking-wider border-b border-[#DDE2E8]">
                    <tr>
                      <th className="py-3 px-4">Shop Name</th>
                      <th className="py-3 px-4">Owner / Contact</th>
                      <th className="py-3 px-4">City / Location</th>
                      <th className="py-3 px-4">Assigned Silver</th>
                      <th className="py-3 px-4 text-center">Status</th>
                      <th className="py-3 px-4 text-center">Coupons</th>
                      <th className="py-3 px-4 text-center">Customers</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF1F4]">
                    {shopsList.map((shop) => (
                      <tr
                        key={shop.id}
                        className="hover:bg-[#F7F8FA]/80 transition-colors group cursor-pointer"
                        onClick={() =>
                          navigate(`/admin/hierarchy/tree?zsm=${zsm.id}&shop=${shop.id}`)
                        }
                      >
                        <td className="py-3.5 px-4 font-bold text-[#0B1F3A]">{shop.shop_name}</td>
                        <td className="py-3.5 px-4 text-[#5F6878]">
                          <div className="font-semibold text-[#172033]">{shop.owner_name}</div>
                          <div className="text-[11px]">{shop.contact_no}</div>
                        </td>
                        <td className="py-3.5 px-4 text-[#5F6878]">{shop.city || '—'}</td>
                        <td className="py-3.5 px-4 font-medium text-[#1557B0]">
                          {shop.bsm_name || 'Unassigned'}
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <StatusBadge status={shop.status} />
                        </td>
                        <td className="py-3.5 px-4 text-center font-bold text-[#172033]">
                          {shop.coupon_count ?? 0}
                        </td>
                        <td className="py-3.5 px-4 text-center font-bold text-[#C79A3B]">
                          {shop.customer_count ?? 0}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/admin/hierarchy/tree?zsm=${zsm.id}&shop=${shop.id}`);
                            }}
                            icon={<ChevronRight className="w-3.5 h-3.5" />}
                            iconPosition="right"
                          >
                            View Shop
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        )}

        {/* TAB CONTENT: CUSTOMERS TABLE */}
        {activeTab === 'customers' && (
          <Card className="overflow-hidden border-[#DDE2E8] shadow-xs">
            <div className="p-4 border-b border-[#EEF1F4] bg-[#F7F8FA] flex items-center justify-between">
              <span className="font-bold text-sm text-[#0B1F3A]">
                Registered Consumers in {zsm.name}'s Territory
              </span>
              <span className="text-xs text-[#5F6878]">
                {customersList.length} Customers Loaded
              </span>
              <AdminExcelExportButton
                  onClick={handleExportCustomersExcel}
                  loading={exportingSubTab === 'customers'}
                  disabled={loadingCustomers || customersList.length === 0}
                  totalCount={customersList.length}
                  label="Export Excel"
                />
            </div>

            {loadingCustomers ? (
              <div className="p-8 space-y-3">
                <Skeleton className="h-10 w-full rounded-lg" />
                <Skeleton className="h-10 w-full rounded-lg" />
              </div>
            ) : customersList.length === 0 ? (
              <div className="p-12 text-center">
                <EmptyState
                  title="No Customers Found"
                  description="No customer coupon assignments exist under this manager's assigned shops."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F7F8FA] text-[#5F6878] uppercase text-[11px] font-bold tracking-wider border-b border-[#DDE2E8]">
                    <tr>
                      <th className="py-3 px-4">Customer Name</th>
                      <th className="py-3 px-4">Mobile Number</th>
                      <th className="py-3 px-4">Loan Number(s)</th>
                      <th className="py-3 px-4">Associated Shops</th>
                      <th className="py-3 px-4">Assigned Silver</th>
                      <th className="py-3 px-4 text-center">Assigned to Customer</th>
                      <th className="py-3 px-4">Registered Date</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF1F4]">
                    {customersList.map((cust) => (
                      <tr
                        key={cust.id}
                        className="hover:bg-[#F7F8FA]/80 transition-colors group cursor-pointer"
                        onClick={() =>
                          navigate(
                            `/admin/hierarchy/tree?zsm=${zsm.id}&customer=${cust.id}`
                          )
                        }
                      >
                        <td className="py-3.5 px-4 font-bold text-[#0B1F3A]">{cust.name}</td>
                        <td className="py-3.5 px-4 text-[#5F6878] font-mono">{cust.mobile}</td>
                        <td className="py-3.5 px-4 text-[#172033] font-mono">
                          {cust.loan_numbers || '—'}
                        </td>
                        <td className="py-3.5 px-4 text-[#172033] font-medium">
                          {cust.shop_names || '—'}
                        </td>
                        <td className="py-3.5 px-4 text-[#1557B0] font-medium">
                          {cust.bsm_names || '—'}
                        </td>
                        <td className="py-3.5 px-4 text-center font-bold text-[#1557B0]">
                          {cust.coupon_count ?? 0}
                        </td>
                        <td className="py-3.5 px-4 text-[#5F6878]">
                          {formatISTDate(cust.created_at)}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(
                                `/admin/hierarchy/tree?zsm=${zsm.id}&customer=${cust.id}`
                              );
                            }}
                            icon={<ChevronRight className="w-3.5 h-3.5" />}
                            iconPosition="right"
                          >
                            View Details
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        )}
      </div>

      {/* Edit Modal */}
      <ZsmFormModal
        isOpen={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        onSuccess={loadZsmData}
        zsmToEdit={zsm}
      />

      {/* Reset PIN Modal */}
      <ResetPinModal
        isOpen={Boolean(resetPinTarget)}
        onClose={() => setResetPinTarget(null)}
        target={resetPinTarget}
        onSuccess={(msg) => setSuccessMessage(msg)}
      />

      {/* Status Confirmation Modal */}
      <Modal
        isOpen={statusConfirmOpen}
        onClose={() => setStatusConfirmOpen(false)}
        title={`Confirm Status Update: ${zsm.name}`}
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
              variant={zsm.status === 'Active' ? 'danger' : 'primary'}
              type="button"
              onClick={handleStatusChange}
              disabled={statusUpdating}
            >
              {statusUpdating
                ? 'Saving...'
                : zsm.status === 'Active'
                ? 'Deactivate Diamond'
                : 'Activate Diamond'}
            </Button>
          </div>
        }
      >
        <div className="flex items-start gap-3 py-2">
          <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
          <p className="text-xs text-[#172033] leading-relaxed">
            Are you sure you want to change the status of <strong>{zsm.name}</strong> from{' '}
            <span className="font-semibold">{zsm.status}</span> to{' '}
            <span className="font-semibold">
              {zsm.status === 'Active' ? 'Inactive' : 'Active'}
            </span>
            ?
          </p>
        </div>
      </Modal>
    </div>
  );
};

export default ZsmDetailPage;
