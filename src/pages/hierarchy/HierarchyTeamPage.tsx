import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Users, GitFork, Search, UserPlus, CheckCircle2, MapPin, Key, Download, RotateCcw, X } from 'lucide-react';

import { PageHeader } from '../../components/layout/PageHeader';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Badge, { StatusBadge } from '../../components/ui/Badge';
import Input from '../../components/ui/Input';
import { Table, TableHeader, TableBody, TableHead, TableRow, TableCell } from '../../components/ui/Table';
import Pagination from '../../components/ui/Pagination';
import Skeleton from '../../components/ui/Skeleton';
import Alert from '../../components/ui/Alert';
import EmptyState from '../../components/ui/EmptyState';

import HierarchyDashboardLayout from '../../components/hierarchy/dashboard/HierarchyDashboardLayout';
import HierarchyTreeNodeComponent from '../../components/hierarchy/HierarchyTreeNode';
import AddChildUserModal, { getChildRole } from '../../components/hierarchy/dashboard/AddChildUserModal';
import EditBsmLocationsModal from '../../components/hierarchy/dashboard/EditBsmLocationsModal';
import ResetPinModal, { ResetPinTarget } from '../../components/hierarchy/dashboard/ResetPinModal';
import { getHierarchyRoleLabel, getHierarchyShortLabel } from '../../config/hierarchyRoles';
import { formatISTDate } from '../../utils/timezone';

import {
  HierarchyCurrentUser,
  getHierarchyMe,
  getHierarchyChildren,
  getHierarchyTree,
  exportHierarchyTeamExcel,
  HierarchyUserItem,
  HierarchyTreeNode,
  Pagination as IPagination
} from '../../services/hierarchyPortalService';
import { getOperatorLoginRoute } from '../../utils/authSession';

export default function HierarchyTeamPage() {
  const navigate = useNavigate();

  const [user, setUser] = useState<HierarchyCurrentUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exportError, setExportError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [exporting, setExporting] = useState(false);
  const [activeTab, setActiveTab] = useState<'list' | 'tree'>('list');

  // Modal state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [selectedBsmForLocations, setSelectedBsmForLocations] = useState<HierarchyUserItem | null>(null);
  const [resetPinTarget, setResetPinTarget] = useState<ResetPinTarget | null>(null);

  // Children view state
  const [children, setChildren] = useState<HierarchyUserItem[]>([]);
  const [pagination, setPagination] = useState<IPagination>({ total: 0, page: 1, limit: 10, totalPages: 0 });
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Tree view state
  const [treeData, setTreeData] = useState<HierarchyTreeNode[]>([]);
  const [treeLoading, setTreeLoading] = useState(false);
  const [treeSearch, setTreeSearch] = useState('');

  const targetRole = user ? getChildRole(user.role) : null;

  useEffect(() => {
    initUser();
  }, []);

  const initUser = async () => {
    try {
      const res = await getHierarchyMe();
      if (!res.success || !res.data?.user) {
        navigate(getOperatorLoginRoute());
        return;
      }
      setUser(res.data.user);
      loadChildren(1, '', '');
      loadTree();
    } catch {
      setError('Failed to authenticate');
    }
  };

  const loadChildren = async (page = 1, search = searchTerm, status = statusFilter) => {
    setLoading(true);
    setError('');
    try {
      const res = await getHierarchyChildren({ page, limit: 10, search, status });
      if (res.success && res.data) {
        setChildren(res.data.children || []);
        setPagination(res.data.pagination);
      } else {
        setError(res.message || 'Error loading subordinates');
      }
    } catch (err: any) {
      setError(err.message || 'Network error');
    } finally {
      setLoading(false);
    }
  };

  const loadTree = async () => {
    setTreeLoading(true);
    try {
      const res = await getHierarchyTree();
      if (res.success && res.data) {
        const t = res.data.tree;
        setTreeData(Array.isArray(t) ? t : t ? [t] : []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setTreeLoading(false);
    }
  };

  const [appliedSearch, setAppliedSearch] = useState('');
  const isInitialMount = useRef(true);
  const skipNextDebounce = useRef(false);

  // 400ms debounced search
  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }
    if (skipNextDebounce.current) {
      skipNextDebounce.current = false;
      return;
    }
    const timer = setTimeout(() => {
      if (searchTerm.trim() !== appliedSearch) {
        setAppliedSearch(searchTerm.trim());
        loadChildren(1, searchTerm.trim(), statusFilter);
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [searchTerm]);

  const handleSearchSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setAppliedSearch(searchTerm.trim());
    loadChildren(1, searchTerm.trim(), statusFilter);
  };

  const handleClearFilters = () => {
    skipNextDebounce.current = true;
    setSearchTerm('');
    setAppliedSearch('');
    setStatusFilter('');
    loadChildren(1, '', '');
  };

  const handleExportExcel = async () => {
    if (exporting) return;
    setExporting(true);
    setExportError('');
    setError('');
    try {
      await exportHierarchyTeamExcel({
        search: searchTerm.trim() || undefined,
        status: statusFilter || undefined
      });
      setSuccessMessage('Downline team exported to Excel successfully!');
      setTimeout(() => setSuccessMessage(''), 5000);
    } catch (err: any) {
      setExportError(err.message || 'Failed to export downline team to Excel');
    } finally {
      setExporting(false);
    }
  };

  const handleChildCreated = (name: string, role: string) => {
    setSuccessMessage(`${getHierarchyRoleLabel(role) || role} "${name}" was successfully registered and activated in your downline.`);
    loadChildren(1, searchTerm, statusFilter);
    loadTree();
    setTimeout(() => {
      setSuccessMessage('');
    }, 6000);
  };

  const getRoleBadgeVariant = (role: string) => {
    switch (role) {
      case 'RSM':
        return 'accent';
      case 'ASM':
        return 'primary';
      case 'BSM':
        return 'success';
      default:
        return 'default';
    }
  };

  return (
    <HierarchyDashboardLayout user={user}>
      <div className="space-y-6">
        <PageHeader
          title="My Downline Team"
          subtitle="Manage and inspect immediate subordinates and your full operational downline tree"
          actions={
            <div className="flex flex-wrap items-center gap-2.5">

              {targetRole && (
                <Button
                  variant="primary"
                  onClick={() => setIsAddModalOpen(true)}
                  className="flex items-center gap-1.5 text-xs font-semibold shadow-xs"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Add {getHierarchyRoleLabel(targetRole)}</span>
                </Button>
              )}
              <Button
                variant="outline"
                onClick={() => { loadChildren(pagination.page); loadTree(); }}
                className="text-xs"
              >
                Refresh Team
              </Button>
            </div>
          }
        />

        {successMessage && (
          <Alert type="success" title="Success">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{successMessage}</span>
            </div>
          </Alert>
        )}

        {exportError && (
          <Alert type="error" title="Export Error">
            {exportError}
          </Alert>
        )}

        {error && (
          <Alert type="error" title="Error">
            {error}
          </Alert>
        )}

        {/* ── Sub-navigation Pills ── */}
        <div className="flex items-center gap-2 p-1 bg-neutral-200/60 rounded-xl w-fit">
          <button
            type="button"
            onClick={() => setActiveTab('list')}
            className={`inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'list'
                ? 'bg-white text-neutral-900 shadow-xs'
                : 'text-neutral-600 hover:text-neutral-900'
            }`}
          >
            <Users className="w-3.5 h-3.5 shrink-0" />
            <span>Direct Subordinates</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('tree')}
            className={`inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'tree'
                ? 'bg-white text-neutral-900 shadow-xs'
                : 'text-neutral-600 hover:text-neutral-900'
            }`}
          >
            <GitFork className="w-3.5 h-3.5 shrink-0" />
            <span>Downline Tree Explorer</span>
          </button>
        </div>

        {/* ── TAB 1: Direct Subordinates Table ── */}
        {activeTab === 'list' ? (
          <Card>
            <CardHeader className="pb-3 border-b border-neutral-100">
              <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-2.5 items-center w-full">
                <div className="relative flex-1 w-full">
                  <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    placeholder="Search subordinates by name, phone, or email..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-9 pr-8 h-9 text-xs w-full"
                  />
                  {searchTerm && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchTerm('');
                        setAppliedSearch('');
                        loadChildren(1, '', statusFilter);
                      }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 p-0.5 cursor-pointer"
                      title="Clear search input"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    const val = e.target.value;
                    setStatusFilter(val);
                    loadChildren(1, searchTerm.trim(), val);
                  }}
                  className="h-9 px-3 text-xs border border-neutral-300 rounded-md bg-white focus:ring-2 focus:ring-[#1557B0] w-full sm:w-auto min-w-[130px] cursor-pointer"
                >
                  <option value="">All Statuses</option>
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                  <option value="Suspended">Suspended</option>
                </select>
                {(searchTerm || statusFilter) && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleClearFilters}
                    disabled={loading}
                    className="text-xs h-9 px-2.5 text-slate-600 hover:text-slate-900 border-neutral-300 shadow-xs flex items-center justify-center gap-1 cursor-pointer shrink-0"
                    title="Clear filters"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset</span>
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleExportExcel}
                  disabled={exporting || loading}
                  className="flex items-center gap-1.5 text-xs font-semibold border-emerald-600/40 text-emerald-800 bg-emerald-50/50 hover:bg-emerald-100/60 shadow-xs cursor-pointer transition-colors h-9 shrink-0 w-full sm:w-auto justify-center"
                  title="Export subordinates to Excel"
                >
                  <Download className={`w-3.5 h-3.5 text-emerald-700 ${exporting ? 'animate-bounce' : ''}`} />
                  <span>{exporting ? 'Exporting...' : 'Export Excel'}</span>
                </Button>
              </form>
            </CardHeader>
            <CardContent className="p-0">
              {loading ? (
                <div className="p-6 space-y-3">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Skeleton key={i} className="h-10 w-full" />
                  ))}
                </div>
              ) : children.length === 0 ? (
                <EmptyState
                  icon={<Users className="w-7 h-7 text-[#8E98A8]" />}
                  title={targetRole ? `No ${getHierarchyRoleLabel(targetRole)} Subordinates Registered` : 'No Subordinates Assigned'}
                  description={
                    targetRole
                      ? `You do not have any ${getHierarchyRoleLabel(targetRole)} team members registered under your supervision yet. Click below to add your first ${getHierarchyRoleLabel(targetRole)}.`
                      : 'As a Silver Manager, you directly manage retail shops and do not supervise subordinate managers.'
                  }
                  actionLabel={targetRole ? `+ Add ${getHierarchyRoleLabel(targetRole)}` : undefined}
                  onAction={targetRole ? () => setIsAddModalOpen(true) : undefined}
                  className="py-12"
                />
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-xs">Role</TableHead>
                        <TableHead className="text-xs">Name</TableHead>
                        <TableHead className="text-xs">Mobile Number</TableHead>
                        <TableHead className="text-xs">Email</TableHead>
                        <TableHead className="text-xs">Assigned Territory Locations</TableHead>
                        <TableHead className="text-xs">Status</TableHead>
                        <TableHead className="text-xs">Joined Date</TableHead>
                        <TableHead className="text-xs text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {children.map((child) => (
                        <TableRow key={child.id}>
                          <TableCell>
                            <Badge variant={getRoleBadgeVariant(child.role)} size="sm" className="font-bold">
                              {getHierarchyShortLabel(child.role)}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs">
                            <span className="font-bold text-neutral-900 block">
                              {child.full_name || child.name}
                            </span>
                            <span className="text-[11px] text-neutral-500 font-normal">
                              System: {child.name}
                            </span>
                          </TableCell>
                          <TableCell className="text-xs font-mono text-neutral-700">
                            {child.phone || child.mobile || '—'}
                          </TableCell>
                          <TableCell className="text-xs text-neutral-600">
                            {child.email || '—'}
                          </TableCell>
                          <TableCell className="text-xs">
                            {child.role === 'BSM' ? (
                              child.locations && child.locations.length > 0 ? (
                                <div className="flex flex-wrap gap-1 max-w-xs">
                                  {child.locations.slice(0, 3).map((l: any) => (
                                    <span
                                      key={l.id}
                                      className="inline-flex items-center px-1.5 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200 text-[10.5px] font-medium"
                                    >
                                      {l.location_name}
                                    </span>
                                  ))}
                                  {child.locations.length > 3 && (
                                    <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-neutral-100 text-neutral-600 text-[10px] font-bold">
                                      +{child.locations.length - 3} more
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span className="text-neutral-400 italic text-[11px]">None assigned</span>
                              )
                            ) : (
                              <span className="text-neutral-400 text-[11px]">—</span>
                            )}
                          </TableCell>
                          <TableCell>
                            <StatusBadge status={child.status} />
                          </TableCell>
                          <TableCell className="text-xs text-neutral-500">
                            {formatISTDate(child.created_at)}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {((user?.role === 'ZSM' && child.role === 'RSM') ||
                                (user?.role === 'RSM' && child.role === 'ASM') ||
                                (user?.role === 'ASM' && child.role === 'BSM')) && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setResetPinTarget({
                                    id: child.id,
                                    name: child.full_name || child.name,
                                    role: child.role,
                                    subtitle: (child.phone || child.mobile) || undefined,
                                    type: 'user'
                                  })}
                                  className="h-7 text-[11px] px-2 flex items-center gap-1 text-amber-700 border-amber-200 hover:bg-amber-50 cursor-pointer"
                                  title={`Reset PIN for ${child.full_name || child.name}`}
                                >
                                  <Key className="w-3 h-3 text-amber-600" />
                                  <span>Reset PIN</span>
                                </Button>
                              )}
                              {child.role === 'BSM' && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setSelectedBsmForLocations(child)}
                                  className="h-7 text-[11px] px-2.5 flex items-center gap-1 text-[#1557B0] border-blue-200 hover:bg-blue-50"
                                >
                                  <MapPin className="w-3 h-3 text-[#1557B0]" />
                                  <span>Manage Locations</span>
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}

              {pagination.totalPages > 1 && (
                <div className="p-4 border-t border-neutral-100">
                  <Pagination
                    currentPage={pagination.page}
                    totalPages={pagination.totalPages}
                    onPageChange={(p) => loadChildren(p)}
                  />
                </div>
              )}
            </CardContent>
          </Card>
        ) : (
          /* ── TAB 2: Downline Tree Explorer ── */
          <Card>
            <CardHeader className="pb-3 border-b border-neutral-100">
              <CardTitle className="text-base font-bold text-neutral-900">
                Territory Downline Tree
              </CardTitle>
              <div className="relative max-w-sm mt-2">
                <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  placeholder="Search manager, shop, customer, or loan number..."
                  value={treeSearch}
                  onChange={(e) => setTreeSearch(e.target.value)}
                  className="pl-8 h-8 text-xs"
                />
              </div>
            </CardHeader>
            <CardContent className="p-6">
              {treeLoading ? (
                <div className="space-y-4">
                  <Skeleton className="h-12 w-3/4" />
                  <Skeleton className="h-12 w-2/3 ml-6" />
                  <Skeleton className="h-12 w-1/2 ml-12" />
                </div>
              ) : treeData.length === 0 ? (
                <EmptyState
                  icon={<GitFork className="w-7 h-7 text-[#8E98A8]" />}
                  title="No Downline Tree Available"
                  description="No downline branch records exist for your operational territory."
                  className="py-12"
                />
              ) : (
                <div className="w-full overflow-x-auto">
                  <div className="min-w-[600px] space-y-2">
                    {treeData.map((rootNode) => (
                      <HierarchyTreeNodeComponent
                        key={`node-${rootNode.role}-${rootNode.id}`}
                        node={rootNode as any}
                        level={0}
                        searchTerm={treeSearch}
                      />
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* ── Subordinate Creation Modal ── */}
        {user && targetRole && (
          <AddChildUserModal
            isOpen={isAddModalOpen}
            onClose={() => setIsAddModalOpen(false)}
            onSuccess={handleChildCreated}
            parentRole={user.role}
            parentName={user.name}
            parentUserId={user.id}
            zsmId={user.path ? Number(user.path.split('/').filter(Boolean)[0]) : undefined}
          />
        )}

        {/* ── BSM Location Management Modal ── */}
        {selectedBsmForLocations && (
          <EditBsmLocationsModal
            isOpen={Boolean(selectedBsmForLocations)}
            onClose={() => setSelectedBsmForLocations(null)}
            bsm={selectedBsmForLocations}
            onSuccess={(name) => {
              setSuccessMessage(`Territory location assignments updated for Silver "${name}".`);
              loadChildren(pagination.page);
              setTimeout(() => setSuccessMessage(''), 6000);
            }}
          />
        )}

        {/* ── Reset PIN Modal ── */}
        <ResetPinModal
          isOpen={resetPinTarget !== null}
          onClose={() => setResetPinTarget(null)}
          target={resetPinTarget}
          onSuccess={(msg) => {
            setSuccessMessage(msg);
            setTimeout(() => setSuccessMessage(''), 6000);
          }}
        />
      </div>
    </HierarchyDashboardLayout>
  );
}
