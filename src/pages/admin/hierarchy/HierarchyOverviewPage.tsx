import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PageHeader } from '../../../components/layout/PageHeader';
import { Card, StatCard } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { Alert } from '../../../components/ui/Alert';
import { Skeleton } from '../../../components/ui/Skeleton';
import { Select } from '../../../components/ui/Select';
import { ReportOverviewData, hierarchyService } from '../../../services/hierarchyService';
import { useSystemSettings, RevenueTooltip } from '../../../context/SystemSettingsContext';
import {
  Users,
  Store,
  Ticket,
  IndianRupee,
  GitFork,
  BarChart3,
  ShieldCheck,
  CreditCard,
  Building2,
} from 'lucide-react';

export const HierarchyOverviewPage: React.FC = () => {
  const navigate = useNavigate();
  const { applyRevenueAdjustment } = useSystemSettings();
  const [data, setData] = useState<ReportOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [range, setRange] = useState<string>('');

  const loadOverview = async (selectedRange = range) => {
    setLoading(true);
    setError(null);
    try {
      const res = await hierarchyService.getOverviewReport({
        range: selectedRange || undefined,
      });

      if (res.success && res.data?.overview) {
        setData(res.data.overview);
      } else {
        setError(res.message || 'Failed to retrieve hierarchy overview metrics.');
      }
    } catch (err: any) {
      setError(err.message || 'Error connecting to server.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview(range);
  }, [range]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Hierarchy Overview"
        subtitle="Executive operational overview and multi-tier corporate performance summary"
        actions={
          <div className="flex items-center gap-3">
            <div className="w-44">
              <Select
                value={range}
                onChange={(e) => setRange(e.target.value)}
                className="text-xs sm:text-sm bg-white"
              >
                <option value="">All Time</option>
                <option value="today">Today</option>
                <option value="yesterday">Yesterday</option>
                <option value="last_7_days">Last 7 Days</option>
                <option value="last_30_days">Last 30 Days</option>
                <option value="this_month">This Month</option>
                <option value="previous_month">Previous Month</option>
              </Select>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => loadOverview(range)}
              disabled={loading}
            >
              Refresh
            </Button>
          </div>
        }
      />

      {error && (
        <Alert type="error" title="Data Load Error" isDismissible onDismiss={() => setError(null)}>
          {error}
        </Alert>
      )}

      {/* ── SECTION 1: CORPORATE HIERARCHY LEADERSHIP ── */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold text-[#172033] uppercase tracking-wider flex items-center gap-2">
            <Building2 className="w-4 h-4 text-[#1557B0]" />
            <span>Corporate Field Leadership</span>
          </h2>
          <Link
            to="/admin/hierarchy/zsms"
            className="text-xs font-semibold text-[#1557B0] hover:underline"
          >
            Manage Diamonds →
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
          {loading ? (
            Array.from({ length: 4 }).map((_, i) => (
              <Card key={i} className="p-4 space-y-2">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-8 w-16" />
              </Card>
            ))
          ) : (
            <>
              <StatCard
                title="Total Diamond Managers"
                value={data?.hierarchy.zsm ?? 0}
                subValue="Root Managers"
                icon={<ShieldCheck className="w-5 h-5 text-[#C79A3B]" />}
                iconBg="bg-[#FBF6E9]"
                onClick={() => navigate('/admin/hierarchy/zsms')}
              />
              <StatCard
                title="Total Platinum Managers"
                value={data?.hierarchy.rsm ?? 0}
                subValue="Regional Heads"
                icon={<Users className="w-5 h-5 text-[#0B1F3A]" />}
                iconBg="bg-[#0B1F3A]/10"
                onClick={() => navigate('/admin/hierarchy/rsms')}
              />
              <StatCard
                title="Total Gold Managers"
                value={data?.hierarchy.asm ?? 0}
                subValue="Area Managers"
                icon={<Users className="w-5 h-5 text-[#1557B0]" />}
                iconBg="bg-[#1557B0]/10"
                onClick={() => navigate('/admin/hierarchy/asms')}
              />
              <StatCard
                title="Total Silver Managers"
                value={data?.hierarchy.bsm ?? 0}
                subValue="Branch Heads"
                icon={<Users className="w-5 h-5 text-[#218838]" />}
                iconBg="bg-[#EAF5ED]"
                onClick={() => navigate('/admin/hierarchy/bsms')}
              />
            </>
          )}
        </div>
      </div>

      {/* ── SECTION 2: RETAIL SHOPS & CUSTOMER NETWORK ── */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold text-[#172033] uppercase tracking-wider flex items-center gap-2">
            <Store className="w-4 h-4 text-[#1557B0]" />
            <span>Retail & Customer Distribution</span>
          </h2>
          <Link
            to="/admin/hierarchy/shop-assignment"
            className="text-xs font-semibold text-[#1557B0] hover:underline"
          >
            Assign Shops →
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
          {loading ? (
            Array.from({ length: 4 }).map((_, i) => (
              <Card key={i} className="p-4 space-y-2">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-8 w-16" />
              </Card>
            ))
          ) : (
            <>
              <StatCard
                title="Total Shops"
                value={data?.shops.total ?? 0}
                subValue="Registered Retailers"
                icon={<Store className="w-5 h-5 text-[#1557B0]" />}
                iconBg="bg-[#1557B0]/10"
                onClick={() => navigate('/admin/hierarchy/shop-assignment')}
              />
              <StatCard
                title="Active Shops"
                value={data?.shops.active ?? 0}
                subValue="Approved Status"
                icon={<Store className="w-5 h-5 text-[#218838]" />}
                iconBg="bg-[#EAF5ED]"
                onClick={() => navigate('/admin/hierarchy/reports')}
              />
              <StatCard
                title="Inactive / Pending"
                value={(data?.shops.inactive ?? 0) + (data?.shops.pending ?? 0)}
                subValue={`${data?.shops.pending ?? 0} Pending`}
                icon={<Store className="w-5 h-5 text-[#D97706]" />}
                iconBg="bg-[#FEF3C7]"
                onClick={() => navigate('/admin/hierarchy/reports')}
              />
              <StatCard
                title="Total Customers"
                value={data?.customers.total ?? 0}
                subValue={`${data?.coupons.total ?? 0} Coupons`}
                icon={<Ticket className="w-5 h-5 text-[#8E98A8]" />}
                iconBg="bg-[#F1F3F6]"
                onClick={() => navigate('/admin/hierarchy/reports')}
              />
            </>
          )}
        </div>
      </div>

      {/* ── SECTION 3: INVOICE REVENUE SUMMARY (EXACT BACKEND DATA) ── */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold text-[#172033] uppercase tracking-wider flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-[#1557B0]" />
            <span>Invoice Financial Metrics</span>
          </h2>
          <span className="text-xs text-[#8E98A8]">Source: H4.3 Reporting Engine</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 sm:gap-4">
          {loading ? (
            Array.from({ length: 3 }).map((_, i) => (
              <Card key={i} className="p-4 space-y-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-8 w-20" />
              </Card>
            ))
          ) : (
            <>
              <StatCard
                title={
                  <span className="inline-flex items-center gap-1.5">
                    Total Invoice Revenue
                    {applyRevenueAdjustment && <RevenueTooltip />}
                  </span>
                }
                value={`₹${data?.invoices.total_revenue || '0.00'}`}
                subValue={`${data?.invoices.total_invoices || 0} Invoices`}
                icon={<IndianRupee className="w-5 h-5 text-[#1557B0]" />}
                iconBg="bg-[#1557B0]/10"
              />
              <StatCard
                title={
                  <span className="inline-flex items-center gap-1.5">
                    Paid Invoice Revenue
                    {applyRevenueAdjustment && <RevenueTooltip />}
                  </span>
                }
                value={`₹${data?.invoices.paid_revenue || '0.00'}`}
                subValue="Collected Funds"
                icon={<IndianRupee className="w-5 h-5 text-[#218838]" />}
                iconBg="bg-[#EAF5ED]"
              />
              <StatCard
                title={
                  <span className="inline-flex items-center gap-1.5">
                    Outstanding Invoice Balance
                    {applyRevenueAdjustment && <RevenueTooltip />}
                  </span>
                }
                value={`₹${data?.invoices.balance_revenue || '0.00'}`}
                subValue="Receivable Balance"
                icon={<IndianRupee className="w-5 h-5 text-[#C62828]" />}
                iconBg="bg-[#FDE8E8]"
              />
            </>
          )}
        </div>
      </div>

      {/* ── SECTION 4: HIERARCHY NAVIGATION SHORTCUTS ── */}
      <div className="pt-2">
        <h2 className="text-sm font-bold text-[#172033] uppercase tracking-wider mb-3">
          Hierarchy Management Modules
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
          <Card
            isHoverable
            onClick={() => navigate('/admin/hierarchy/zsms')}
            className="p-5 flex flex-col justify-between group"
          >
            <div>
              <div className="w-10 h-10 rounded-xl bg-[#C79A3B]/10 flex items-center justify-center text-[#C79A3B] mb-3 group-hover:bg-[#C79A3B] group-hover:text-white transition-colors">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-sm text-[#172033]">Diamond Management</h3>
              <p className="text-xs text-[#5F6878] mt-1">
                Provision, edit, and monitor Diamond Managers across state territories.
              </p>
            </div>
            <span className="text-xs font-semibold text-[#1557B0] mt-4 block">
              Manage Diamonds →
            </span>
          </Card>

          <Card
            isHoverable
            onClick={() => navigate('/admin/hierarchy/tree')}
            className="p-5 flex flex-col justify-between group"
          >
            <div>
              <div className="w-10 h-10 rounded-xl bg-[#0B1F3A]/10 flex items-center justify-center text-[#0B1F3A] mb-3 group-hover:bg-[#0B1F3A] group-hover:text-white transition-colors">
                <GitFork className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-sm text-[#172033]">Hierarchy Tree</h3>
              <p className="text-xs text-[#5F6878] mt-1">
                Explore the complete multi-tier organizational tree with recursive drill-down.
              </p>
            </div>
            <span className="text-xs font-semibold text-[#1557B0] mt-4 block">
              Explore Tree →
            </span>
          </Card>

          <Card
            isHoverable
            onClick={() => navigate('/admin/hierarchy/shop-assignment')}
            className="p-5 flex flex-col justify-between group"
          >
            <div>
              <div className="w-10 h-10 rounded-xl bg-[#1557B0]/10 flex items-center justify-center text-[#1557B0] mb-3 group-hover:bg-[#1557B0] group-hover:text-white transition-colors">
                <Store className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-sm text-[#172033]">Shop Assignment</h3>
              <p className="text-xs text-[#5F6878] mt-1">
                Assign, reassign, or unassign retail shops to Branch Sales Managers.
              </p>
            </div>
            <span className="text-xs font-semibold text-[#1557B0] mt-4 block">
              Manage Shops →
            </span>
          </Card>

          <Card
            isHoverable
            onClick={() => navigate('/admin/hierarchy/reports')}
            className="p-5 flex flex-col justify-between group"
          >
            <div>
              <div className="w-10 h-10 rounded-xl bg-[#218838]/10 flex items-center justify-center text-[#218838] mb-3 group-hover:bg-[#218838] group-hover:text-white transition-colors">
                <BarChart3 className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-sm text-[#172033]">Hierarchy Reports</h3>
              <p className="text-xs text-[#5F6878] mt-1">
                Deep analytical reporting for Performance, Shops, Customers, Coupons, and Invoices.
              </p>
            </div>
            <span className="text-xs font-semibold text-[#1557B0] mt-4 block">
              View Analytics →
            </span>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default HierarchyOverviewPage;
