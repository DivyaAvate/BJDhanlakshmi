import React, { useState, useEffect, useRef } from 'react';
import {
  Package,
  Plus,
  Edit2,
  CheckCircle2,
  XCircle,
  IndianRupee,
  Ticket,
  Sparkles,
  Percent,
  AlertCircle,
  MapPin,
  Search,
  X,
  RotateCw,
  Layers,
  Filter,
  ChevronLeft,
  ChevronRight,
  Download
} from 'lucide-react';
import { downloadLocationPackagesPdf } from '../../utils/downloadLocationPackagesPdf';
import { exportToExcel, buildExportFilename } from '../../utils/excelExport';
import AdminExcelExportButton from '../../components/admin/AdminExcelExportButton';
import { useAdminDiamondScope } from '../../context/DiamondScopeContext';

export interface LocationPackageSummaryItem {
  location_id: number | null;
  location_name: string;
  display_order: number;
  package_counts: Record<string, number>;
  all_packages: number;
  all_coupons: number;
}

export interface LocationPackageSummaryResponse {
  success: boolean;
  packages: EventPackage[];
  locations: LocationPackageSummaryItem[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    startIndex: number;
    endIndex: number;
  };
  totals: {
    package_counts: Record<string, number>;
    all_packages: number;
    all_coupons: number;
  };
}

export interface EventPackage {
  id: number;
  name: string;
  registration_base_fee: string | number;
  coupon_count: number;
  is_unlimited_coupons: number | boolean;
  single_coupon_price: string | number;
  gst_applicable: number | boolean;
  gst_rate: string | number;
  is_popular: number | boolean;
  display_order: number;
  status: 'Active' | 'Inactive';
  created_at?: string;
  updated_at?: string;
}

interface PackageFormData {
  name: string;
  registration_base_fee: string;
  coupon_count: string;
  is_unlimited_coupons: boolean;
  single_coupon_price: string;
  gst_applicable: boolean;
  gst_rate: string;
  is_popular: boolean;
  display_order: string;
  status: 'Active' | 'Inactive';
}

const initialFormData: PackageFormData = {
  name: '',
  registration_base_fee: '11000',
  coupon_count: '40',
  is_unlimited_coupons: false,
  single_coupon_price: '275',
  gst_applicable: true,
  gst_rate: '18',
  is_popular: false,
  display_order: '1',
  status: 'Active'
};

export function AdminEventPackages() {
  const { selectedDiamond, selectedDiamondId, isAllDiamonds, selectedDiamondUser, scopeHeader } = useAdminDiamondScope();
  const activeRequestRef = useRef(0);

  const [packages, setPackages] = useState<EventPackage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPackageId, setEditingPackageId] = useState<number | null>(null);
  const [formData, setFormData] = useState<PackageFormData>(initialFormData);
  const [modalSubmitting, setModalSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Location-wise Summary states
  const [summaryData, setSummaryData] = useState<LocationPackageSummaryResponse | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [summarySearch, setSummarySearch] = useState<string>('');
  const [summaryOnlyPurchases, setSummaryOnlyPurchases] = useState<boolean>(false);
  const [summaryPage, setSummaryPage] = useState<number>(1);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState<boolean>(false);

  const token = localStorage.getItem('token') || localStorage.getItem('adminToken') || sessionStorage.getItem('admin_token') || '';

  const fetchPackages = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch('/api/admin/event-packages', {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      if (!res.ok) {
        throw new Error('Failed to fetch event packages');
      }
      const data = await res.json();
      setPackages(data);
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Could not load event packages');
    } finally {
      setLoading(false);
    }
  };

  const fetchLocationSummary = async (
    page = summaryPage,
    search = summarySearch,
    onlyPurchases = summaryOnlyPurchases,
    targetDiamondId = selectedDiamondId
  ) => {
    const requestId = ++activeRequestRef.current;
    try {
      setLoadingSummary(true);
      setSummaryError(null);
      const params = new URLSearchParams({
        page: String(page),
        limit: '25',
        search: search.trim(),
        only_purchases: onlyPurchases ? 'true' : 'false'
      });
      if (targetDiamondId && String(targetDiamondId).toUpperCase() !== 'ALL') {
        params.set('zsm_id', String(targetDiamondId));
      }
      const res = await fetch(`/api/admin/event-packages/location-summary?${params.toString()}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          ...scopeHeader
        }
      });
      if (!res.ok) {
        let errMsg = 'Failed to fetch location package summary';
        try {
          const errData = await res.json();
          errMsg = errData.error || errData.message || errMsg;
        } catch (_) {}
        throw new Error(errMsg);
      }
      const data: LocationPackageSummaryResponse = await res.json();
      if (requestId === activeRequestRef.current) {
        setSummaryData(data);
      }
    } catch (err: any) {
      if (requestId === activeRequestRef.current) {
        console.error('Error fetching location package summary:', err);
        setSummaryError(err.message || 'Could not load location package summary');
      }
    } finally {
      if (requestId === activeRequestRef.current) {
        setLoadingSummary(false);
      }
    }
  };

  useEffect(() => {
    fetchPackages();
  }, []);

  useEffect(() => {
    setSummaryPage(1);
    fetchLocationSummary(1, summarySearch, summaryOnlyPurchases, selectedDiamondId);
  }, [selectedDiamondId]);

  const handleSearchChange = (val: string) => {
    setSummarySearch(val);
    setSummaryPage(1);
    fetchLocationSummary(1, val, summaryOnlyPurchases, selectedDiamondId);
  };

  const handleOnlyPurchasesToggle = () => {
    const nextVal = !summaryOnlyPurchases;
    setSummaryOnlyPurchases(nextVal);
    setSummaryPage(1);
    fetchLocationSummary(1, summarySearch, nextVal, selectedDiamondId);
  };

  const handlePageChange = (newPage: number) => {
    setSummaryPage(newPage);
    fetchLocationSummary(newPage, summarySearch, summaryOnlyPurchases, selectedDiamondId);
  };

  const handleDownloadPdf = async () => {
    try {
      setIsDownloadingPdf(true);
      const params = new URLSearchParams();
      params.set('paginate', 'false');
      if (summarySearch.trim()) params.set('search', summarySearch.trim());
      if (summaryOnlyPurchases) params.set('only_purchases', 'true');
      if (selectedDiamondId && String(selectedDiamondId).toUpperCase() !== 'ALL') {
        params.set('zsm_id', String(selectedDiamondId));
      }

      const res = await fetch(`/api/admin/event-packages/location-summary?${params.toString()}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          ...scopeHeader
        }
      });

      if (!res.ok) {
        let errMsg = `Failed to download PDF (${res.status})`;
        try {
          const errData = await res.json();
          errMsg = errData.error || errData.message || errMsg;
        } catch (_) {}
        throw new Error(errMsg);
      }

      const data = await res.json();
      if (!data.success) {
        throw new Error(data.error || 'Failed to download PDF');
      }

      const rowsToExport = (data.locations || []).map((loc: any) => ({
        location: loc.location_name,
        counts: loc.package_counts,
        totalShops: loc.all_packages,
        totalCoupons: loc.all_coupons
      }));

      const packagesToExport = (data.packages || packages).map((pkg: any) => ({
        key: String(pkg.id),
        id: pkg.id,
        name: pkg.name,
        cpn: pkg.coupon_count
      }));

      downloadLocationPackagesPdf({
        packages: packagesToExport,
        rows: rowsToExport,
        fileName: !isAllDiamonds && selectedDiamondId
          ? `location-wise-package-purchases-diamond-${selectedDiamondId}.pdf`
          : 'location-wise-package-purchases.pdf'
      });
    } catch (err: any) {
      console.error('Error downloading event packages PDF:', err);
      alert(err.message || 'Could not download PDF');
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  
  const [exportingPackagesExcel, setExportingPackagesExcel] = useState(false);

  const handleExportPackagesExcel = async () => {
    setExportingPackagesExcel(true);
    try {
      const params = new URLSearchParams();
      if (!isAllDiamonds && selectedDiamondId) {
        params.set('zsm_id', String(selectedDiamondId));
      }
      if (summarySearch) {
        params.set('search', summarySearch);
      }
      if (summaryOnlyPurchases) {
        params.set('purchases_only', 'true');
      }

      const token = sessionStorage.getItem('admin_token') || localStorage.getItem('token') || '';
      const res = await fetch('/api/admin/event-packages/location-summary?' + params.toString(), {
        headers: {
          'Authorization': 'Bearer ' + token,
          ...scopeHeader
        }
      });

      const data = await res.json();
      const locationsList = data.locations || [];
      const packageList = data.packages || packages || [];

      if (locationsList.length === 0) {
        alert('No location package data to export.');
        return;
      }

      const scopeName = !isAllDiamonds && selectedDiamondId ? 'Diamond_' + selectedDiamondId : 'All';
      const filename = buildExportFilename('Event_Packages_Purchases', scopeName);

      const columns = [
        { header: '#', width: 8, align: 'center' },
        { header: 'Location / Territory', width: 28 },
        ...packageList.map((pkg: any) => ({
          header: pkg.name + ' (' + pkg.coupon_count + ' Cpn)',
          width: 18,
          align: 'right' as const
        })),
        { header: 'Total Shops', width: 16, align: 'right' as const },
        { header: 'Total Coupons', width: 16, align: 'right' as const }
      ];

      const rows = locationsList.map((loc: any, idx: number) => {
        const pkgCounts = packageList.map((pkg: any) => Number(loc.package_counts?.[pkg.id] || 0));
        return [
          idx + 1,
          loc.location_name,
          ...pkgCounts,
          Number(loc.all_packages || 0),
          Number(loc.all_coupons || 0)
        ];
      });

      const totalShops = locationsList.reduce((acc: number, loc: any) => acc + Number(loc.all_packages || 0), 0);
      const totalCoupons = locationsList.reduce((acc: number, loc: any) => acc + Number(loc.all_coupons || 0), 0);
      const pkgTotals = packageList.map((pkg: any) =>
        locationsList.reduce((acc: number, loc: any) => acc + Number(loc.package_counts?.[pkg.id] || 0), 0)
      );

      const totalRow = [
        'TOTAL',
        locationsList.length + ' Territories',
        ...pkgTotals,
        totalShops,
        totalCoupons
      ];

      await exportToExcel({
        filename,
        sheetName: 'Package Purchases',
        title: 'B.J. DHANLAKSHMI MAHAEVENTS — LOCATION-WISE PACKAGE PURCHASES',
        subtitle: 'Scope: ' + scopeName + ' | Search: ' + (summarySearch || 'None') + ' | Purchases Only: ' + (summaryOnlyPurchases ? 'Yes' : 'No'),
        columns,
        rows,
        totalRow
      });
    } catch (err: any) {
      console.error('Error exporting packages Excel:', err);
      alert(err.message || 'Could not export packages to Excel');
    } finally {
      setExportingPackagesExcel(false);
    }
  };

  const openAddModal = () => {
    setEditingPackageId(null);
    setFormData({
      ...initialFormData,
      display_order: String(packages.length + 1)
    });
    setModalError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (pkg: EventPackage) => {
    setEditingPackageId(pkg.id);
    setFormData({
      name: pkg.name,
      registration_base_fee: String(pkg.registration_base_fee),
      coupon_count: String(pkg.coupon_count),
      is_unlimited_coupons: Boolean(pkg.is_unlimited_coupons),
      single_coupon_price: String(pkg.single_coupon_price),
      gst_applicable: Boolean(pkg.gst_applicable),
      gst_rate: String(pkg.gst_rate),
      is_popular: Boolean(pkg.is_popular),
      display_order: String(pkg.display_order),
      status: pkg.status
    });
    setModalError(null);
    setIsModalOpen(true);
  };

  const handleToggleStatus = async (pkg: EventPackage) => {
    try {
      const nextStatus = pkg.status === 'Active' ? 'Inactive' : 'Active';
      const res = await fetch(`/api/admin/event-packages/${pkg.id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ status: nextStatus })
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to update status');
      }
      setSuccessMessage(`Package "${pkg.name}" is now ${nextStatus}.`);
      setTimeout(() => setSuccessMessage(null), 4000);
      fetchPackages();
      fetchLocationSummary();
    } catch (err: any) {
      setError(err.message || 'Status update failed');
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);

    // Form validations
    if (!formData.name.trim()) {
      setModalError('Package name is required.');
      return;
    }
    const baseFee = parseFloat(formData.registration_base_fee);
    if (isNaN(baseFee) || baseFee < 0) {
      setModalError('Registration base fee must be a valid non-negative number.');
      return;
    }
    const coupons = parseInt(formData.coupon_count, 10);
    if (isNaN(coupons) || coupons < 0) {
      setModalError('Coupon allocation must be a valid non-negative integer.');
      return;
    }
    const singlePrice = parseFloat(formData.single_coupon_price);
    if (isNaN(singlePrice) || singlePrice < 0) {
      setModalError('Single coupon price must be a valid non-negative number.');
      return;
    }
    const gstRate = parseFloat(formData.gst_rate);
    if (isNaN(gstRate) || gstRate < 0) {
      setModalError('GST rate must be a valid non-negative percentage.');
      return;
    }
    const order = parseInt(formData.display_order, 10);
    if (isNaN(order) || order < 0) {
      setModalError('Display order must be a valid integer.');
      return;
    }

    try {
      setModalSubmitting(true);
      const url = editingPackageId
        ? `/api/admin/event-packages/${editingPackageId}`
        : '/api/admin/event-packages';
      const method = editingPackageId ? 'PUT' : 'POST';

      const payload = {
        name: formData.name.trim(),
        registration_base_fee: baseFee,
        coupon_count: formData.is_unlimited_coupons ? (coupons > 0 ? coupons : 3333) : coupons,
        is_unlimited_coupons: formData.is_unlimited_coupons ? 1 : 0,
        single_coupon_price: singlePrice,
        gst_applicable: formData.gst_applicable ? 1 : 0,
        gst_rate: formData.gst_applicable ? gstRate : 0,
        is_popular: formData.is_popular ? 1 : 0,
        display_order: order,
        status: formData.status
      };

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save event package');
      }

      setIsModalOpen(false);
      setSuccessMessage(editingPackageId ? 'Package updated successfully.' : 'New package created successfully.');
      setTimeout(() => setSuccessMessage(null), 4000);
      fetchPackages();
      fetchLocationSummary();
    } catch (err: any) {
      console.error(err);
      setModalError(err.message || 'Operation failed');
    } finally {
      setModalSubmitting(false);
    }
  };

  // Preview calculations inside modal
  const calcBaseFee = parseFloat(formData.registration_base_fee) || 0;
  const calcGstRate = formData.gst_applicable ? (parseFloat(formData.gst_rate) || 0) : 0;
  const calcGstAmount = (calcBaseFee * calcGstRate) / 100;
  const calcGrandTotal = calcBaseFee + calcGstAmount;

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-gray-900 flex items-center gap-2.5">
            <Package className="w-6 h-6 text-[#1557B0]" />
            Event Packages Management
          </h1>
          <p className="text-xs text-gray-500 mt-1">
            Configure dynamic registration package tiers, coupon allocations, single coupon prices, and GST parameters.
          </p>
        </div>
        <button
          onClick={openAddModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-[#1557B0] hover:bg-[#0d47a1] active:bg-[#0b3c8a] text-white text-xs font-bold rounded-lg shadow-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>Add New Package</span>
        </button>
      </div>

      {/* Notifications */}
      {successMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          {successMessage}
        </div>
      )}

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 text-red-800 rounded-xl text-xs flex items-center gap-2 font-medium">
          <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
          {error}
        </div>
      )}

      {/* Stats Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-xs">
          <p className="text-xs font-semibold text-gray-500">Total Packages</p>
          <p className="text-2xl font-black text-[#0B1F3A] mt-1">{packages.length}</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-xs">
          <p className="text-xs font-semibold text-gray-500">Active Packages</p>
          <p className="text-2xl font-black text-emerald-600 mt-1">
            {packages.filter(p => p.status === 'Active').length}
          </p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-xs">
          <p className="text-xs font-semibold text-gray-500">Inactive Packages</p>
          <p className="text-2xl font-black text-amber-600 mt-1">
            {packages.filter(p => p.status === 'Inactive').length}
          </p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-xs">
          <p className="text-xs font-semibold text-gray-500">Featured Popular</p>
          <p className="text-2xl font-black text-[#1557B0] mt-1">
            {packages.filter(p => p.is_popular).length}
          </p>
        </div>
      </div>

      {/* Decoupling Notice Banner */}
      <div className="p-4 bg-blue-50 border border-blue-200 rounded-2xl flex items-start gap-3 text-xs text-blue-900">
        <AlertCircle className="w-4 h-4 text-[#1557B0] shrink-0 mt-0.5" />
        <div>
          <p className="font-bold">Individual Coupon Pricing Notice</p>
          <p className="text-blue-700 mt-0.5">
            Individual coupon purchases are controlled separately under <strong>Admin → Coupons → Single Coupon Pricing</strong>. Event Packages manage initial registration package fees, coupon allocations, and package GST rates.
          </p>
        </div>
      </div>

      {/* Packages Table / Grid */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-gray-100 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-gray-900">Configured Packages</h2>
            <p className="text-xs text-gray-500">All registered packages ordered by display sequence</p>
          </div>
          <span className="text-xs text-gray-400 font-mono">
            {packages.length} tier{packages.length !== 1 ? 's' : ''} configured
          </span>
        </div>

        {loading ? (
          <div className="p-12 text-center text-xs text-gray-500">Loading package configurations...</div>
        ) : packages.length === 0 ? (
          <div className="p-12 text-center text-xs text-gray-500">
            No event packages configured yet. Click "Add New Package" to create one.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-gray-50/75 border-b border-gray-100 text-gray-500 font-semibold uppercase tracking-wider">
                  <th className="py-3 px-4">Order</th>
                  <th className="py-3 px-4">Package Name</th>
                  <th className="py-3 px-4">Base Fee</th>
                  <th className="py-3 px-4">Coupon Allocation</th>
                  <th className="py-3 px-4">Legacy Package Coupon Price</th>
                  <th className="py-3 px-4">GST Rate</th>
                  <th className="py-3 px-4">Total Payable</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-gray-700">
                {packages.map((pkg) => {
                  const fee = Number(pkg.registration_base_fee);
                  const gst = pkg.gst_applicable ? (fee * Number(pkg.gst_rate)) / 100 : 0;
                  const total = fee + gst;
                  const isUnlimited = Boolean(pkg.is_unlimited_coupons);

                  return (
                    <tr key={pkg.id} className="hover:bg-gray-50/50 transition-colors">
                      <td className="py-3.5 px-4 font-mono font-bold text-gray-400">
                        #{pkg.display_order}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-gray-900">{pkg.name}</span>
                          {pkg.is_popular ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#1557B0]/10 text-[#1557B0]">
                              <Sparkles className="w-2.5 h-2.5" /> Popular
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-bold text-[#0B1F3A]">
                        ₹{fee.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3.5 px-4 font-medium">
                        {isUnlimited ? (
                          <span className="inline-flex items-center gap-1 text-purple-700 font-bold bg-purple-50 px-2 py-0.5 rounded-full text-[11px]">
                            <Ticket className="w-3 h-3" /> Unlimited Coupons
                          </span>
                        ) : (
                          <span className="text-gray-900 font-semibold">
                            {pkg.coupon_count} Verified Coupons
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-gray-600">
                        ₹{Number(pkg.single_coupon_price).toLocaleString('en-IN')}
                      </td>
                      <td className="py-3.5 px-4">
                        {pkg.gst_applicable ? (
                          <span className="text-gray-700 font-medium">{pkg.gst_rate}%</span>
                        ) : (
                          <span className="text-gray-400">Exempt</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-[#1557B0]">
                        ₹{total.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td className="py-3.5 px-4">
                        {pkg.status === 'Active' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3" /> Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                            <XCircle className="w-3 h-3" /> Inactive
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => openEditModal(pkg)}
                            className="p-1.5 text-gray-500 hover:text-[#1557B0] hover:bg-gray-100 rounded-lg transition-colors cursor-pointer"
                            title="Edit Package"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleToggleStatus(pkg)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                              pkg.status === 'Active'
                                ? 'bg-amber-50 text-amber-700 hover:bg-amber-100'
                                : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            }`}
                          >
                            {pkg.status === 'Active' ? 'Deactivate' : 'Activate'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ─────────────────────────────────────────────────────────────
          LOCATION-WISE PACKAGE PURCHASES
      ───────────────────────────────────────────────────────────── */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden space-y-0">
        {/* Header & Controls: Single Line on Desktop */}
        <div className="p-4 sm:p-5 border-b border-gray-100 flex flex-wrap lg:flex-nowrap items-center gap-3 lg:gap-3.5">
          {/* Title with Location Icon & Diamond Scope Badge */}
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <MapPin className="w-5 h-5 text-[#1557B0] shrink-0" />
            <h2 className="text-sm font-bold text-gray-900">
              Location-Wise Package Purchases
            </h2>
            {!isAllDiamonds && selectedDiamondUser ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#1557B0]/10 text-[#1557B0] border border-[#1557B0]/20">
                <span>💎 Scope:</span>
                <strong>{selectedDiamondUser.name} (#{selectedDiamondUser.id})</strong>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-gray-100 text-gray-600 border border-gray-200">
                All Diamonds
              </span>
            )}
          </div>

          {/* Search Box */}
          <div className="relative w-full sm:w-48 lg:w-52 shrink-0">
            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={summarySearch}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Search location..."
              className="w-full pl-8 pr-7 py-1.5 bg-gray-50 border border-gray-200 rounded-lg text-xs font-medium placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#1557B0] focus:bg-white"
            />
            {summarySearch && (
              <button
                type="button"
                onClick={() => handleSearchChange('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
                title="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Filter Toggle: Show Purchases Only */}
          <button
            type="button"
            onClick={handleOnlyPurchasesToggle}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              summaryOnlyPurchases
                ? 'bg-[#1557B0] text-white border-[#1557B0]'
                : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
            }`}
          >
            <Filter className="w-3 h-3 shrink-0" />
            <span>{summaryOnlyPurchases ? 'Showing Purchases Only' : 'Show Purchases Only'}</span>
          </button>

          {/* Download PDF Button */}
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={isDownloadingPdf || loadingSummary}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#1557B0] hover:bg-[#0d47a1] active:bg-[#0b3c8a] text-white shadow-xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
            title="Download Location-wise Event Packages PDF"
          >
            {isDownloadingPdf ? (
              <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin shrink-0" />
            ) : (
              <Download className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{isDownloadingPdf ? 'Generating PDF...' : 'Download PDF'}</span>
          </button>

          {/* Export Excel Button */}
          <AdminExcelExportButton
            onClick={handleExportPackagesExcel}
            loading={exportingPackagesExcel}
            disabled={loadingSummary}
            size="sm"
          />

          {/* Refresh Button */}
          <button
            type="button"
            onClick={() => fetchLocationSummary(summaryPage, summarySearch, summaryOnlyPurchases)}
            disabled={loadingSummary}
            className="p-1.5 text-gray-500 hover:text-[#1557B0] hover:bg-gray-100 rounded-lg border border-gray-200 transition-colors cursor-pointer disabled:opacity-50 shrink-0"
            title="Refresh summary data"
          >
            <RotateCw className={`w-3.5 h-3.5 ${loadingSummary ? 'animate-spin text-[#1557B0]' : ''}`} />
          </button>
        </div>

        {/* Content Body */}
        {loadingSummary && !summaryData ? (
          <div className="py-16 text-center space-y-2">
            <RotateCw className="w-7 h-7 text-[#1557B0] animate-spin mx-auto" />
            <p className="text-xs font-bold text-gray-700">Loading location-wise package summary...</p>
            <p className="text-[11px] text-gray-400">Aggregating retailer registrations and coupon allocations...</p>
          </div>
        ) : summaryError ? (
          <div className="py-12 text-center space-y-2 px-4">
            <AlertCircle className="w-8 h-8 text-red-500 mx-auto" />
            <p className="text-sm font-bold text-gray-900">Failed to load summary</p>
            <p className="text-xs text-red-600 max-w-md mx-auto">{summaryError}</p>
            <button
              type="button"
              onClick={() => fetchLocationSummary(summaryPage, summarySearch, summaryOnlyPurchases)}
              className="px-3 py-1.5 bg-[#1557B0] text-white rounded-lg text-xs font-bold hover:bg-[#0d47a1] transition-colors cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : !summaryData || summaryData.locations.length === 0 ? (
          <div className="py-16 text-center space-y-2 px-4">
            <MapPin className="w-10 h-10 text-gray-300 mx-auto opacity-50" />
            <p className="text-sm font-bold text-gray-800">No locations found</p>
            <p className="text-xs text-gray-400 max-w-md mx-auto">
              {summarySearch || summaryOnlyPurchases
                ? 'No locations matched your filter criteria.'
                : 'No active locations found in the system.'}
            </p>
            {(summarySearch || summaryOnlyPurchases) && (
              <button
                type="button"
                onClick={() => {
                  setSummarySearch('');
                  setSummaryOnlyPurchases(false);
                  setSummaryPage(1);
                  fetchLocationSummary(1, '', false);
                }}
                className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
              >
                Clear Filters
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto relative">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#0B1F3A] text-white border-b border-[#162B4D]">
                  {/* Sticky Location Column */}
                  <th className="py-3 px-4 font-bold text-slate-100 sticky left-0 z-20 bg-[#0B1F3A] shadow-[2px_0_5px_rgba(0,0,0,0.15)] min-w-[180px]">
                    Location Name
                  </th>

                  {/* One column per package */}
                  {summaryData.packages.map((pkg) => (
                    <th key={pkg.id} className="py-3 px-4 text-center font-bold text-slate-200 min-w-[130px] whitespace-nowrap">
                      <div>
                        <span>{pkg.name}</span>
                        <div className="text-[10px] font-normal text-slate-300 mt-0.5">
                          {Boolean(pkg.is_unlimited_coupons) ? 'Unlimited' : `${pkg.coupon_count} cpn/pkg`}
                        </div>
                      </div>
                    </th>
                  ))}

                  {/* All Packages Column */}
                  <th className="py-3 px-4 text-center font-bold text-[#FBBF24] bg-[#0f284a] min-w-[120px] whitespace-nowrap">
                    <div>
                      <span>All Packages</span>
                      <div className="text-[10px] font-normal text-amber-200/80 mt-0.5">
                        Total Shops
                      </div>
                    </div>
                  </th>

                  {/* All Coupons Column */}
                  <th className="py-3 px-4 text-right font-bold text-[#60A5FA] bg-[#0f284a] min-w-[130px] whitespace-nowrap">
                    <div>
                      <span>All Coupons</span>
                      <div className="text-[10px] font-normal text-blue-200/80 mt-0.5">
                        Total Allocation
                      </div>
                    </div>
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-100 text-gray-700">
                {summaryData.locations.map((loc, idx) => {
                  const hasPurchases = loc.all_packages > 0;
                  return (
                    <tr
                      key={loc.location_id ?? `unassigned-${idx}`}
                      className={`hover:bg-blue-50/40 transition-colors ${
                        hasPurchases ? '' : 'text-gray-400 bg-gray-50/30'
                      }`}
                    >
                      {/* Sticky Location Name Column */}
                      <td className="py-3 px-4 font-semibold sticky left-0 z-10 bg-white group-hover:bg-blue-50/40 shadow-[2px_0_5px_rgba(0,0,0,0.05)] whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <MapPin className={`w-3.5 h-3.5 shrink-0 ${hasPurchases ? 'text-[#1557B0]' : 'text-gray-300'}`} />
                          <span className={hasPurchases ? 'text-gray-900 font-bold' : 'text-gray-500'}>
                            {loc.location_name}
                          </span>
                        </div>
                      </td>

                      {/* Package Columns */}
                      {summaryData.packages.map((pkg) => {
                        const count = loc.package_counts[String(pkg.id)] || 0;
                        return (
                          <td
                            key={pkg.id}
                            className={`py-3 px-4 text-center whitespace-nowrap ${
                              count > 0 ? 'font-bold text-[#0B1F3A]' : 'text-gray-300'
                            }`}
                          >
                            {count > 0 ? (
                              <span className="inline-flex items-center justify-center min-w-[24px] px-2 py-0.5 rounded-full bg-blue-50 text-[#1557B0] text-xs font-bold border border-blue-100">
                                {count}
                              </span>
                            ) : (
                              '0'
                            )}
                          </td>
                        );
                      })}

                      {/* All Packages */}
                      <td className="py-3 px-4 text-center font-bold text-gray-900 bg-slate-50/60 whitespace-nowrap">
                        {loc.all_packages > 0 ? (
                          <span className="inline-flex items-center justify-center min-w-[28px] px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 text-xs font-black border border-amber-200">
                            {loc.all_packages}
                          </span>
                        ) : (
                          <span className="text-gray-400 font-normal">0</span>
                        )}
                      </td>

                      {/* All Coupons */}
                      <td className="py-3 px-4 text-right font-black text-[#1557B0] bg-slate-50/60 whitespace-nowrap">
                        {loc.all_coupons > 0 ? (
                          loc.all_coupons.toLocaleString('en-IN')
                        ) : (
                          <span className="text-gray-400 font-normal">0</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>

              {/* TOTAL ROW (Represents entire filtered result set from backend) */}
              {summaryData.totals && (
                <tfoot>
                  <tr className="bg-slate-100 border-t-2 border-slate-300 font-black text-xs text-gray-900">
                    {/* Sticky Total Column */}
                    <td className="py-3.5 px-4 font-black sticky left-0 z-10 bg-slate-100 shadow-[2px_0_5px_rgba(0,0,0,0.08)] uppercase tracking-wider text-[#0B1F3A]">
                      <div className="flex items-center gap-1.5">
                        <Layers className="w-4 h-4 text-[#1557B0]" />
                        <span>TOTAL</span>
                      </div>
                    </td>

                    {/* Each package column total */}
                    {summaryData.packages.map((pkg) => {
                      const totalCount = summaryData.totals.package_counts[String(pkg.id)] || 0;
                      return (
                        <td key={pkg.id} className="py-3.5 px-4 text-center font-black text-[#0B1F3A] whitespace-nowrap">
                          {totalCount > 0 ? (
                            <span className="inline-flex items-center justify-center min-w-[28px] px-2 py-0.5 rounded-full bg-blue-100 text-[#1557B0] font-black">
                              {totalCount}
                            </span>
                          ) : (
                            '0'
                          )}
                        </td>
                      );
                    })}

                    {/* All Packages Total */}
                    <td className="py-3.5 px-4 text-center font-black text-[#0B1F3A] bg-amber-100/60 whitespace-nowrap">
                      <span className="inline-flex items-center justify-center min-w-[32px] px-2.5 py-1 rounded-full bg-amber-200 text-amber-900 text-xs font-black">
                        {summaryData.totals.all_packages}
                      </span>
                    </td>

                    {/* All Coupons Total */}
                    <td className="py-3.5 px-4 text-right font-black text-sm text-[#1557B0] bg-blue-100/40 whitespace-nowrap">
                      {summaryData.totals.all_coupons.toLocaleString('en-IN')}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}

        {/* Server-Side Pagination Bar */}
        {summaryData && summaryData.pagination && (
          <div className="p-3.5 bg-gray-50/90 border-t border-gray-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-gray-600">
            <div>
              {summaryData.pagination.total > 0 ? (
                <span>
                  Showing{' '}
                  <strong className="text-gray-900 font-bold">
                    {summaryData.pagination.startIndex}–{summaryData.pagination.endIndex}
                  </strong>{' '}
                  of{' '}
                  <strong className="text-gray-900 font-bold">
                    {summaryData.pagination.total}
                  </strong>{' '}
                  locations
                </span>
              ) : (
                <span>No matching locations</span>
              )}
            </div>

            {summaryData.pagination.totalPages > 1 && (
              <div className="flex items-center gap-1.5">
                {/* Previous Button */}
                <button
                  type="button"
                  onClick={() => handlePageChange(Math.max(1, summaryPage - 1))}
                  disabled={summaryPage === 1 || loadingSummary}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-gray-200 bg-white hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold text-gray-700 transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Previous</span>
                </button>

                {/* Page Number Pills */}
                {Array.from({ length: summaryData.pagination.totalPages }, (_, i) => i + 1)
                  .filter((p) => {
                    return (
                      p === 1 ||
                      p === summaryData.pagination.totalPages ||
                      Math.abs(p - summaryPage) <= 1
                    );
                  })
                  .map((p, idx, arr) => {
                    const prev = arr[idx - 1];
                    const hasGap = prev && p - prev > 1;
                    return (
                      <React.Fragment key={p}>
                        {hasGap && <span className="px-1 text-gray-400">...</span>}
                        <button
                          type="button"
                          onClick={() => handlePageChange(p)}
                          disabled={loadingSummary}
                          className={`w-7 h-7 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            p === summaryPage
                              ? 'bg-[#1557B0] text-white shadow-xs'
                              : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
                          }`}
                        >
                          {p}
                        </button>
                      </React.Fragment>
                    );
                  })}

                {/* Next Button */}
                <button
                  type="button"
                  onClick={() => handlePageChange(Math.min(summaryData.pagination.totalPages, summaryPage + 1))}
                  disabled={summaryPage === summaryData.pagination.totalPages || loadingSummary}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-gray-200 bg-white hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold text-gray-700 transition-colors cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Legend / Info Bar at bottom of table */}
        <div className="p-3 bg-gray-50/80 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-500">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1 text-gray-600">
              <span className="w-2 h-2 rounded-full bg-[#1557B0]"></span>
              Numbers represent <strong>retailers / shops</strong> that purchased the package
            </span>
            <span className="inline-flex items-center gap-1 text-gray-600">
              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
              All Coupons = total allocated coupons based on package coupon tier
            </span>
          </div>
          <span className="text-gray-400 font-mono">
            {summaryData?.pagination ? `Page ${summaryData.pagination.page} of ${summaryData.pagination.totalPages}` : ''}
          </span>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg border border-gray-100 overflow-hidden my-8">
            <div className="p-4 sm:p-5 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-gray-900">
                  {editingPackageId ? 'Edit Event Package' : 'Create New Event Package'}
                </h3>
                <p className="text-xs text-gray-500">
                  Configure financial and coupon parameters for retailer registrations.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="p-4 sm:p-5 space-y-4">
              {modalError && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                  {modalError}
                </div>
              )}

              {/* Package Name */}
              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                  Package Name *
                </label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g. Gold Tier, Mega Festival Tier"
                  className="w-full h-9 rounded-lg border border-gray-300 px-3 text-xs text-gray-900 focus:ring-2 focus:ring-[#1557B0] focus:outline-none"
                />
              </div>

              {/* Base Fee & Single Coupon Price */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                    Base Fee (₹) *
                  </label>
                  <div className="relative">
                    <IndianRupee className="w-3.5 h-3.5 absolute left-3 top-2.5 text-gray-400" />
                    <input
                      type="number"
                      min="0"
                      step="any"
                      required
                      value={formData.registration_base_fee}
                      onChange={(e) => setFormData({ ...formData, registration_base_fee: e.target.value })}
                      className="w-full h-9 rounded-lg border border-gray-300 pl-8 pr-3 text-xs text-gray-900 focus:ring-2 focus:ring-[#1557B0] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                    Legacy Package Coupon Price (₹) <span className="text-[10px] text-gray-400 font-normal lowercase">(legacy reference)</span> *
                  </label>
                  <div className="relative">
                    <IndianRupee className="w-3.5 h-3.5 absolute left-3 top-2.5 text-gray-400" />
                    <input
                      type="number"
                      min="0"
                      step="any"
                      required
                      value={formData.single_coupon_price}
                      onChange={(e) => setFormData({ ...formData, single_coupon_price: e.target.value })}
                      className="w-full h-9 rounded-lg border border-gray-300 pl-8 pr-3 text-xs text-gray-900 focus:ring-2 focus:ring-[#1557B0] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Unlimited Coupons Toggle */}
              <div className="p-3 bg-purple-50/60 border border-purple-100 rounded-xl flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-purple-900 flex items-center gap-1.5">
                    <Ticket className="w-3.5 h-3.5 text-purple-600" />
                    Unlimited Coupons Tier
                  </p>
                  <p className="text-[11px] text-purple-700">
                    Displays "Unlimited Coupons" to users while allocating safe initial batch (3,333) in DB.
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.is_unlimited_coupons}
                    onChange={(e) => setFormData({ ...formData, is_unlimited_coupons: e.target.checked })}
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-purple-600"></div>
                </label>
              </div>

              {/* Coupon Count (if not unlimited) */}
              {!formData.is_unlimited_coupons ? (
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                    Coupon Allocation Quantity *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={formData.coupon_count}
                    onChange={(e) => setFormData({ ...formData, coupon_count: e.target.value })}
                    placeholder="e.g. 40, 105, 340"
                    className="w-full h-9 rounded-lg border border-gray-300 px-3 text-xs text-gray-900 focus:ring-2 focus:ring-[#1557B0] focus:outline-none"
                  />
                </div>
              ) : null}

              {/* GST Configuration */}
              <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                      <Percent className="w-3.5 h-3.5 text-[#1557B0]" />
                      GST Applicable
                    </p>
                    <p className="text-[11px] text-gray-500">Calculate statutory GST on registration fee</p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.gst_applicable}
                      onChange={(e) => setFormData({ ...formData, gst_applicable: e.target.checked })}
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#1557B0]"></div>
                  </label>
                </div>

                {formData.gst_applicable && (
                  <div>
                    <label className="block text-[11px] font-bold text-gray-600 mb-1">
                      GST Rate (%)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      required
                      value={formData.gst_rate}
                      onChange={(e) => setFormData({ ...formData, gst_rate: e.target.value })}
                      className="w-full h-8 rounded-lg border border-gray-300 px-3 text-xs text-gray-900 bg-white focus:ring-2 focus:ring-[#1557B0] focus:outline-none"
                    />
                  </div>
                )}
              </div>

              {/* Display Order & Popular & Status */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                    Display Sequence
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={formData.display_order}
                    onChange={(e) => setFormData({ ...formData, display_order: e.target.value })}
                    className="w-full h-9 rounded-lg border border-gray-300 px-3 text-xs text-gray-900 focus:ring-2 focus:ring-[#1557B0] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                    Initial Status
                  </label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value as 'Active' | 'Inactive' })}
                    className="w-full h-9 rounded-lg border border-gray-300 px-3 text-xs text-gray-900 focus:ring-2 focus:ring-[#1557B0] focus:outline-none"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="isPopularCheck"
                  checked={formData.is_popular}
                  onChange={(e) => setFormData({ ...formData, is_popular: e.target.checked })}
                  className="rounded border-gray-300 text-[#1557B0] focus:ring-[#1557B0]"
                />
                <label htmlFor="isPopularCheck" className="text-xs font-semibold text-gray-700 select-none cursor-pointer flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  Mark as Popular / Recommended tier in registration UI
                </label>
              </div>

              {/* Live Cost Calculation Preview */}
              <div className="p-3 bg-[#1557B0]/5 border border-[#1557B0]/20 rounded-xl space-y-1.5 text-xs">
                <p className="text-[11px] font-bold text-[#1557B0] uppercase tracking-wider">
                  Live Cost Preview
                </p>
                <div className="flex justify-between text-gray-600 text-[11px]">
                  <span>Base Registration:</span>
                  <span className="font-bold">₹{calcBaseFee.toLocaleString('en-IN')}.00</span>
                </div>
                <div className="flex justify-between text-gray-600 text-[11px]">
                  <span>GST ({calcGstRate}%):</span>
                  <span className="font-bold">₹{calcGstAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                </div>
                <div className="pt-1.5 border-t border-[#1557B0]/20 flex justify-between items-baseline font-bold text-[#0B1F3A]">
                  <span>Total Payable:</span>
                  <span className="text-base text-[#1557B0]">
                    ₹{calcGrandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex justify-end gap-3 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-gray-600 hover:bg-gray-100 rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={modalSubmitting}
                  className="px-4 py-2 text-xs font-bold text-white bg-[#1557B0] hover:bg-[#0d47a1] rounded-lg transition-colors shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {modalSubmitting ? 'Saving...' : editingPackageId ? 'Update Package' : 'Create Package'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminEventPackages;
