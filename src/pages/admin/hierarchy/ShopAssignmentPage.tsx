import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader } from '../../../components/layout/PageHeader';
import { HierarchyBreadcrumb } from '../../../components/hierarchy/HierarchyBreadcrumb';
import { HierarchyFilterBar, FilterValues } from '../../../components/hierarchy/HierarchyFilterBar';
import { ShopAssignmentModal } from '../../../components/hierarchy/ShopAssignmentModal';
import { AssignmentHistoryModal } from '../../../components/hierarchy/AssignmentHistoryModal';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../../components/ui/Table';
import { Pagination } from '../../../components/ui/Pagination';
import { Button } from '../../../components/ui/Button';
import { Badge, StatusBadge } from '../../../components/ui/Badge';
import { Alert } from '../../../components/ui/Alert';
import { Skeleton } from '../../../components/ui/Skeleton';
import { EmptyState } from '../../../components/ui/EmptyState';
import { RetailShopItem, hierarchyService } from '../../../services/hierarchyService';
import { exportToExcel, buildExportFilename } from '../../../utils/excelExport';
import { AdminExcelExportButton } from '../../../components/admin/AdminExcelExportButton';
import { levelLabel } from '../../../utils/levelLabels';
import {
  Store,
  UserCheck,
  History,
  Phone,
  MapPin,
} from 'lucide-react';

export const ShopAssignmentPage: React.FC = () => {
  const [shops, setShops] = useState<RetailShopItem[]>([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 15, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [filters, setFilters] = useState<FilterValues>({ search: '', status: 'All' });
  const [activeBsms, setActiveBsms] = useState<{ id: number; name: string; phone: string }[]>([]);

  // Modals
  const [assignmentModalShop, setAssignmentModalShop] = useState<RetailShopItem | null>(null);
  const [historyModalTarget, setHistoryModalTarget] = useState<{ id: number; name: string } | null>(null);

  // Load Active BSMs for Filter dropdown
  useEffect(() => {
    hierarchyService
      .getHierarchyUsers({ role: 'BSM', status: 'Active', limit: 100 })
      .then((res) => {
        if (res.success && res.data?.users) {
          setActiveBsms(
            res.data.users.map((u) => ({ id: u.id, name: u.name, phone: u.phone || '' }))
          );
        }
      })
      .catch(console.error);
  }, []);

  // Fetch Shops
  const fetchShops = useCallback(async (page = 1, currentFilters = filters) => {
    setLoading(true);
    setError(null);
    try {
      const res = await hierarchyService.getShops({
        page,
        limit: 15,
        search: currentFilters.search || undefined,
        status: currentFilters.status !== 'All' ? currentFilters.status : undefined,
        bsm_id: currentFilters.bsm_id || undefined,
        sortBy: 'id',
        sortOrder: 'DESC',
      });

      if (res.success && res.data) {
        setShops(res.data.shops || []);
        if (res.data.pagination) {
          setPagination(res.data.pagination);
        }
      } else {
        setError(res.message || 'Failed to retrieve shops list');
      }
    } catch (err: any) {
      setError(err.message || 'Error communicating with server');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    fetchShops(1, filters);
  }, [filters, fetchShops]);

  const handlePageChange = (newPage: number) => {
    fetchShops(newPage, filters);
  };

  const handleExportShopsExcel = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const res = await hierarchyService.getShops({
        page: 1,
        limit: 2000,
        search: filters.search || undefined,
        status: filters.status !== 'All' ? filters.status : undefined,
        bsm_id: filters.bsm_id || undefined,
        sortBy: 'id',
        sortOrder: 'DESC',
      });

      const list = res.success && res.data?.shops ? res.data.shops : shops;

      const rows = list.map((shop, idx) => ({
        sr_no: idx + 1,
        id: shop.id,
        shop_name: shop.shop_name || '—',
        owner_name: shop.owner_name || '—',
        contact_no: shop.contact_no || '—',
        city: shop.city || '—',
        district: shop.district || '—',
        state: shop.state || '—',
        bsm_name: shop.bsm_name || 'Unassigned',
        status: shop.status || 'Active',
        coupon_count: Number((shop as any).coupon_count ?? 0),
        customer_count: Number((shop as any).customer_count ?? 0),
      }));

      await exportToExcel({
        sheetName: 'Shop Assignments',
        title: 'DHANLAKSHMI MAHA EVENTS - RETAIL SHOP ASSIGNMENTS',
        subtitle: `Generated on ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} | Total Shops: ${rows.length}`,
        filename: buildExportFilename('Shop_Assignments', filters.search ? 'Filtered' : 'All'),
        columns: [
          { header: 'Sr. No', key: 'sr_no', width: 8, align: 'center' },
          { header: 'Shop ID', key: 'id', width: 12, type: 'string' },
          { header: 'Shop Name', key: 'shop_name', width: 24 },
          { header: 'Owner Name', key: 'owner_name', width: 20 },
          { header: 'Contact No', key: 'contact_no', width: 16, type: 'string' },
          { header: 'City', key: 'city', width: 16 },
          { header: 'District', key: 'district', width: 16 },
          { header: 'State', key: 'state', width: 16 },
          { header: `Assigned ${levelLabel('BSM')}`, key: 'bsm_name', width: 22 },
          { header: 'Status', key: 'status', width: 14 },
          { header: 'Coupons Issued', key: 'coupon_count', width: 16, type: 'number' },
          { header: 'Customers', key: 'customer_count', width: 14, type: 'number' },
        ],
        data: rows,
      });
    } catch (err) {
      console.error('Failed to export shop assignments to Excel:', err);
      alert('Failed to export shop assignments to Excel');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      <HierarchyBreadcrumb items={[{ label: 'Shop Assignment' }]} />

      <PageHeader
        title="Shop Assignment to Silvers"
        subtitle="Manage territory retail shop allocations, reassignments, and audit histories across Silver Managers"
        actions={
          <AdminExcelExportButton
            onClick={handleExportShopsExcel}
            loading={exporting}
            disabled={loading || pagination.total === 0}
            totalCount={pagination.total}
            label="Export Excel"
          />
        }
      />

      {error && (
        <Alert type="error" title="Shop Assignment Notice" isDismissible onDismiss={() => setError(null)}>
          {error}
        </Alert>
      )}

      {/* Filter Bar */}
      <HierarchyFilterBar
        onFilterChange={setFilters}
        showBsm={activeBsms.length > 0}
        bsmOptions={activeBsms}
        placeholder="Search shop name, owner, contact, or city..."
      />

      {/* Shops Table */}
      {loading ? (
        <div className="bg-white rounded-xl border border-[#DDE2E8] p-6 space-y-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : shops.length === 0 ? (
        <EmptyState
          icon={<Store className="w-8 h-8 text-[#8E98A8]" />}
          title="No Shops Found"
          description={
            filters.search || filters.status !== 'All' || filters.bsm_id
              ? 'No retail shops match your filter criteria.'
              : 'No retail shops are currently registered in the system.'
          }
        />
      ) : (
        <div className="space-y-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Retail Shop</TableHead>
                <TableHead>Owner & Contact</TableHead>
                <TableHead>Territory Location</TableHead>
                <TableHead>Assigned Silver</TableHead>
                <TableHead>Shop Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shops.map((shop) => {
                const isAssigned = Boolean(shop.bsm_id);

                return (
                  <TableRow key={shop.id}>
                    {/* Shop Name & Ref */}
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-[#1557B0]/10 text-[#1557B0] flex items-center justify-center font-bold text-xs shrink-0">
                          <Store className="w-4 h-4" />
                        </div>
                        <div>
                          <span className="font-bold text-sm text-[#172033] block">
                            {shop.shop_name}
                          </span>
                          <span className="text-[11px] text-[#8E98A8]">ID: #{shop.id}</span>
                        </div>
                      </div>
                    </TableCell>

                    {/* Owner & Contact */}
                    <TableCell>
                      <div className="text-xs text-[#5F6878] space-y-0.5">
                        <span className="font-semibold text-[#172033] block">
                          {shop.owner_name}
                        </span>
                        <div className="flex items-center gap-1">
                          <Phone className="w-3 h-3 text-[#8E98A8]" />
                          <span>{shop.contact_no}</span>
                        </div>
                      </div>
                    </TableCell>

                    {/* Location */}
                    <TableCell className="text-xs text-[#5F6878]">
                      <div className="flex items-start gap-1">
                        <MapPin className="w-3.5 h-3.5 text-[#8E98A8] shrink-0 mt-0.5" />
                        <span>
                          {shop.city || 'N/A'}{shop.district ? `, ${shop.district}` : ''}
                        </span>
                      </div>
                    </TableCell>

                    {/* Assigned BSM */}
                    <TableCell>
                      {isAssigned ? (
                        <div className="text-xs">
                          <div className="flex items-center gap-1.5 font-bold text-[#172033]">
                            <UserCheck className="w-3.5 h-3.5 text-[#218838]" />
                            <span>{shop.bsm_name}</span>
                          </div>
                          {shop.bsm_phone && (
                            <span className="text-[11px] text-[#8E98A8] pl-5 block">
                              {shop.bsm_phone}
                            </span>
                          )}
                        </div>
                      ) : (
                        <Badge variant="neutral" size="sm" hasDot>
                          Unassigned
                        </Badge>
                      )}
                    </TableCell>

                    {/* Status */}
                    <TableCell>
                      <StatusBadge status={shop.status} />
                    </TableCell>

                    {/* Actions */}
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setAssignmentModalShop(shop)}
                          className={
                            isAssigned
                              ? 'text-xs text-[#1557B0] border-[#1557B0]/30 hover:bg-[#1557B0]/10'
                              : 'text-xs text-[#218838] border-[#218838]/30 hover:bg-[#218838]/10'
                          }
                        >
                          {isAssigned ? 'Reassign Silver' : 'Assign Silver'}
                        </Button>

                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            setHistoryModalTarget({ id: shop.id, name: shop.shop_name })
                          }
                          title="View Assignment History"
                          className="text-[#5F6878] hover:bg-[#F1F3F6] p-1.5"
                        >
                          <History className="w-4 h-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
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

      {/* Assignment Modal */}
      {assignmentModalShop && (
        <ShopAssignmentModal
          isOpen={Boolean(assignmentModalShop)}
          onClose={() => setAssignmentModalShop(null)}
          onSuccess={() => fetchShops(pagination.page, filters)}
          shop={assignmentModalShop}
        />
      )}

      {/* History Modal */}
      {historyModalTarget && (
        <AssignmentHistoryModal
          isOpen={Boolean(historyModalTarget)}
          onClose={() => setHistoryModalTarget(null)}
          shopId={historyModalTarget.id}
          shopName={historyModalTarget.name}
        />
      )}
    </div>
  );
};

export default ShopAssignmentPage;
