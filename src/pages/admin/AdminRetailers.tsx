import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
// @ts-ignore
import countryStateDistrict from '@coffeebeanslabs/country_state_district';
// @ts-ignore
import {
  useFetchStates,
  useFetchDistrictsByState,
  useFetchSubDistrictsByDistrict,
  useFetchVillagesBySubDistrict,
} from 'geodata-utils';
import {
  Store,
  Search,
  Calendar,
  Download,
  PlusCircle,
  X,
  CheckCircle2,
  AlertCircle,
  Eye,
  UserCheck,
  History,
  ShieldCheck,
  CreditCard,
  Building,
  Copy,
  Check,
  QrCode,
  Pencil,
  ChevronLeft,
  ChevronRight,
  Receipt,
  FileText
} from 'lucide-react';
import { exportToExcel, buildExportFilename } from '../../utils/excelExport';
import AdminExcelExportButton from '../../components/admin/AdminExcelExportButton';
import EditRetailerModal from '../../components/retailer/EditRetailerModal';
import { useTransliteration, matchSearch } from '../../hooks/useTransliteration';
import { RetailShopItem, hierarchyService } from '../../services/hierarchyService';
import { ShopAssignmentModal } from '../../components/hierarchy/ShopAssignmentModal';
import { AssignmentHistoryModal } from '../../components/hierarchy/AssignmentHistoryModal';
import { sanitizeMobileInput, isValidIndianMobile } from '../../utils/mobileValidation';
import ManualPaymentReviewModal from '../../components/payment/ManualPaymentReviewModal';
import ManualPaymentDetailsModal from '../../components/payment/ManualPaymentDetailsModal';
import PaymentReceiptModal from '../../components/payment/PaymentReceiptModal';
import { useAdminDiamondScope } from '../../context/DiamondScopeContext';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import { formatISTDate } from '../../utils/timezone';
import { useSystemSettings, RevenueTooltip } from '../../context/SystemSettingsContext';

function StatusBadge({ label, variant }: { label: string; variant: 'success' | 'warning' | 'danger' | 'neutral' }) {
  const styles = {
    success: 'bg-emerald-50 text-emerald-700 border border-emerald-200/80',
    warning: 'bg-amber-50 text-amber-700 border border-amber-200/80',
    danger: 'bg-rose-50 text-rose-700 border border-rose-200/80',
    neutral: 'bg-gray-100 text-gray-600 border border-gray-200',
  };
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${styles[variant]}`}>
      {label}
    </span>
  );
}

export function AdminRetailers() {
  const { t } = useTranslation();
  const { selectedDiamond: globalDiamond, isAllDiamonds, setSelectedDiamond: setGlobalDiamond, selectedDiamondUser } = useAdminDiamondScope();
  const { pauseOperations, applyRevenueAdjustment } = useSystemSettings();
  const [retailers, setRetailers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const activeRequestRef = React.useRef(0);
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [selectedBsm, setSelectedBsm] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const [limit, setLimit] = useState<number>(25);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(1);

  // Tab Counts across all matching database records
  const [tabCounts, setTabCounts] = useState<{
    all: number;
    manual_pending: number;
    manual_paid: number;
    manual_rejected: number;
    active: number;
    inactive: number;
  }>({
    all: 0,
    manual_pending: 0,
    manual_paid: 0,
    manual_rejected: 0,
    active: 0,
    inactive: 0,
  });

  // Payment Amount Summaries for active tab & filters
  const [paymentSummary, setPaymentSummary] = useState<{
    total_event_fees: number;
    total_gst_amount: number;
    total_payable_amount: number;
    is_revenue_adjusted?: boolean;
    raw_total_event_fees?: number;
    raw_total_payable_amount?: number;
  }>({
    total_event_fees: 0,
    total_gst_amount: 0,
    total_payable_amount: 0,
    is_revenue_adjusted: false
  });
  const { mrSearchTerm, hiSearchTerm, enSearchTerm } = useTransliteration(searchTerm);
  const [receiptModalShop, setReceiptModalShop] = useState<any | null>(null);
  const [proofModalUrl, setProofModalUrl] = useState<string | null>(null);

  // Debounce search input by 300ms
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(handler);
  }, [searchTerm]);

  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');

  // Payment Method & Status Filter Tabs
  const [paymentFilter, setPaymentFilter] = useState<'ALL' | 'MANUAL_PENDING' | 'MANUAL_PAID' | 'MANUAL_REJECTED' | 'ACTIVE' | 'INACTIVE'>('ALL');
  // Manual Payment Review Modal Target
  const [reviewModalRetailer, setReviewModalRetailer] = useState<any | null>(null);
  const [editingShop, setEditingShop] = useState<any | null>(null);
  // Copy UTR feedback
  const [copiedUtrId, setCopiedUtrId] = useState<number | null>(null);
  // Upload state for Admin manual shop registration
  const [adminUploadingProof, setAdminUploadingProof] = useState(false);
  const [adminProofError, setAdminProofError] = useState('');

  // Modals for BSM Assignment and Audit History
  const [assignmentModalShop, setAssignmentModalShop] = useState<RetailShopItem | null>(null);
  const [historyModalTarget, setHistoryModalTarget] = useState<{ id: number; name: string } | null>(null);
  const [assignmentSuccessMessage, setAssignmentSuccessMessage] = useState<string | null>(null);

  // Active BSMs for Filter & Assignment
  const [activeBsms, setActiveBsms] = useState<{ id: number; name: string; phone?: string; status?: string; path?: string }[]>([]);
  // Active Diamonds for Filter
  const [activeDiamonds, setActiveDiamonds] = useState<{ id: number; name: string; full_name?: string }[]>([]);
  const [selectedDiamond, setSelectedDiamond] = useState<string>('');

  // Razorpay Script Loader Helper
  const loadRazorpayScript = (): Promise<boolean> => {
    return new Promise((resolve) => {
      if ((window as any).Razorpay) {
        return resolve(true);
      }
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  };

  // Admin Register Shop State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [submittingShop, setSubmittingShop] = useState(false);
  const [shopModalError, setShopModalError] = useState('');
  const [adminPaymentStep, setAdminPaymentStep] = useState<'idle' | 'creating_order' | 'checkout' | 'verifying' | 'failed'>('idle');
  const [packages, setPackages] = useState<any[]>([]);
  const [newShopForm, setNewShopForm] = useState({
    shop_name: '',
    owner_name: '',
    contact_no: '',
    pin: '',
    address: '',
    state: '',
    stateId: '',
    district: '',
    districtId: '',
    taluka: '',
    city: '',
    country: 'India',
    category: 'Gold Shop',
    package_id: '' as string | number,
    bsm_id: '',
    location_id: '',
    payment_method: 'RAZORPAY' as 'RAZORPAY' | 'MANUAL',
    transaction_id: '',
    payment_proof: '',
  });
  const [paymentSettings, setPaymentSettings] = useState<any | null>(null);
  const [showAdminPaymentDetailsModal, setShowAdminPaymentDetailsModal] = useState(false);

  const handleAdminApprovePayment = async (retailerId: number) => {
    const adminToken = sessionStorage.getItem('admin_token') || localStorage.getItem('token') || '';
    const res = await fetch(`/api/admin/retailers/${retailerId}/approve-payment`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${adminToken}`,
      },
    });
    const data = await res.json();
    if (res.ok && data.success) {
      fetchRetailers(selectedBsm);
      return { success: true, message: data.message || 'Retailer payment approved and account activated!' };
    }
    return { success: false, error: data.error || data.message || 'Failed to approve payment.' };
  };

  const handleAdminRejectPayment = async (retailerId: number, reason: string) => {
    const adminToken = sessionStorage.getItem('admin_token') || localStorage.getItem('token') || '';
    const res = await fetch(`/api/admin/retailers/${retailerId}/reject-payment`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ rejection_reason: reason }),
    });
    const data = await res.json();
    if (res.ok && data.success) {
      fetchRetailers(selectedBsm);
      return { success: true, message: data.message || 'Retailer payment rejected.' };
    }
    return { success: false, error: data.error || data.message || 'Failed to reject payment.' };
  };

  const handleAdminProofUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setAdminProofError('');
    if (file.size > 5 * 1024 * 1024) {
      setAdminProofError('File size exceeds 5 MB limit.');
      return;
    }

    const validExtensions = ['.jpg', '.jpeg', '.png', '.pdf'];
    const ext = '.' + file.name.split('.').pop()?.toLowerCase();
    if (!validExtensions.includes(ext)) {
      setAdminProofError('Only JPG, PNG, and PDF files are allowed.');
      return;
    }

    setAdminUploadingProof(true);
    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch('/api/retailer/upload-payment-proof', {
        method: 'POST',
        body: formData,
      });

      const data = await res.json();
      if (res.ok && data.success && data.url) {
        setNewShopForm(prev => ({ ...prev, payment_proof: data.url }));
      } else {
        setAdminProofError(data.error || 'Failed to upload proof.');
      }
    } catch (err: any) {
      setAdminProofError(err.message || 'Network error during upload.');
    } finally {
      setAdminUploadingProof(false);
    }
  };

  const [adminBsmLocations, setAdminBsmLocations] = useState<{ id: number; location_name: string; base_name: string }[]>([]);
  const [loadingAdminBsmLocations, setLoadingAdminBsmLocations] = useState(false);

  // Dynamic Territory Location Fetching based on selected Silver
  useEffect(() => {
    if (!newShopForm.bsm_id) {
      setAdminBsmLocations([]);
      setNewShopForm(prev => ({ ...prev, location_id: '' }));
      // Reset payment settings to platform fallback when no BSM is selected
      fetch('/api/payment-settings/active')
        .then(res => res.json())
        .then(data => {
          if (data.success && data.settings) {
            setPaymentSettings(data.settings);
          }
        })
        .catch(() => { });
      return;
    }
    setLoadingAdminBsmLocations(true);
    fetch(`/api/locations?bsm_id=${newShopForm.bsm_id}`)
      .then(res => res.json())
      .then(data => {
        if (data.success && Array.isArray(data.locations)) {
          setAdminBsmLocations(data.locations);
          if (data.locations.length === 1) {
            setNewShopForm(prev => ({ ...prev, location_id: String(data.locations[0].id) }));
          } else {
            setNewShopForm(prev => ({ ...prev, location_id: '' }));
          }
        } else {
          setAdminBsmLocations([]);
          setNewShopForm(prev => ({ ...prev, location_id: '' }));
        }
      })
      .catch(err => {
        console.error("Failed to load locations for Silver in Admin:", err);
        setAdminBsmLocations([]);
        setNewShopForm(prev => ({ ...prev, location_id: '' }));
      })
      .finally(() => setLoadingAdminBsmLocations(false));

    // Fetch the selected Silver Manager's ZSM payment settings so manual payment & modal reflect the correct ZSM
    fetch(`/api/payment-settings/active?bsm_id=${newShopForm.bsm_id}`)
      .then(res => res.json())
      .then(data => {
        if (data.success && data.settings) {
          setPaymentSettings(data.settings);
          const method = (data.settings.registration_payment_method || data.settings.payment_mode || 'BOTH').toUpperCase();
          const manualAvail = data.settings.manual_payment_available ?? (data.settings.status === 'Active');
          if (method === 'MANUAL' && manualAvail) {
            setNewShopForm(prev => ({ ...prev, payment_method: 'MANUAL' }));
          } else if (method === 'RAZORPAY' || !manualAvail) {
            setNewShopForm(prev => ({ ...prev, payment_method: 'RAZORPAY' }));
          }
        }
      })
      .catch(err => console.error("Failed to load ZSM payment settings for Silver in Admin:", err));
  }, [newShopForm.bsm_id]);

  // ── Address Geo-Data Derivations & Dependent Dropdowns ──
  const allStates = useMemo(() => countryStateDistrict.getStatesByCountryId(1) || [], []);

  const districtsList = useMemo(() => {
    if (!newShopForm.stateId) return [];
    return countryStateDistrict.getDistrictsByStateId(Number(newShopForm.stateId)) || [];
  }, [newShopForm.stateId]);

  const normalizeGeoName = (str: string): string => {
    return str
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .replace(/\b(district|dist|tehsil|taluka|village|city)\b/g, '')
      .replace(/w/g, 'v')
      .replace(/oo/g, 'u')
      .replace(/ee/g, 'i')
      .replace(/ya$/g, 'a')
      .replace(/ia$/g, 'a');
  };

  const geodataStates = useFetchStates() || [];

  const matchedGeodataStateName = useMemo(() => {
    if (!newShopForm.stateId || geodataStates.length === 0) return '';
    const selectedStateObj = allStates.find((s: any) => String(s.id) === newShopForm.stateId);
    if (!selectedStateObj) return '';
    const enName = selectedStateObj.en_name || selectedStateObj.name || '';
    const normSelected = normalizeGeoName(enName);
    const matched = geodataStates.find((s: string) => {
      const normS = normalizeGeoName(s);
      return normS === normSelected || normS.includes(normSelected) || normSelected.includes(normS);
    });
    return matched || enName;
  }, [newShopForm.stateId, allStates, geodataStates]);

  const geodataDistricts = useFetchDistrictsByState(matchedGeodataStateName) || [];

  const matchedGeodataDistrictName = useMemo(() => {
    if (!newShopForm.districtId || geodataDistricts.length === 0) return '';
    const selectedDistrictObj = districtsList.find((d: any) => String(d.id) === newShopForm.districtId);
    if (!selectedDistrictObj) return '';
    const enName = selectedDistrictObj.en_name || selectedDistrictObj.name || '';
    const normSelected = normalizeGeoName(enName);
    const matched = geodataDistricts.find((d: string) => {
      const normD = normalizeGeoName(d);
      return normD === normSelected || normD.includes(normSelected) || normSelected.includes(normD);
    });
    return matched || enName;
  }, [newShopForm.districtId, districtsList, geodataDistricts]);

  const talukas = useFetchSubDistrictsByDistrict(matchedGeodataStateName, matchedGeodataDistrictName) || [];
  const villages = useFetchVillagesBySubDistrict(matchedGeodataStateName, matchedGeodataDistrictName, newShopForm.taluka) || [];

  const isGeodataLoading = useMemo(() => {
    if (newShopForm.stateId && geodataStates.length === 0) return true;
    if (newShopForm.districtId && matchedGeodataStateName && geodataDistricts.length === 0) return true;
    return false;
  }, [newShopForm.stateId, newShopForm.districtId, geodataStates, geodataDistricts, matchedGeodataStateName]);

  const handleAdminStateChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    const selectedStateObj = allStates.find((s: any) => (s.name || s.en_name) === val);
    setNewShopForm(prev => ({
      ...prev,
      state: val,
      stateId: selectedStateObj ? String(selectedStateObj.id) : '',
      district: '',
      districtId: '',
      taluka: '',
      city: '',
    }));
  };

  const handleAdminDistrictChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    const selectedDistrictObj = districtsList.find((d: any) => (d.name || d.en_name) === val);
    setNewShopForm(prev => ({
      ...prev,
      district: val,
      districtId: selectedDistrictObj ? String(selectedDistrictObj.id) : '',
      taluka: '',
      city: '',
    }));
  };

  const handleAdminTalukaChange = (val: string) => {
    setNewShopForm(prev => ({
      ...prev,
      taluka: val,
      city: '',
    }));
  };

  const fetchActiveDiamonds = useCallback(async () => {
    try {
      const res = await hierarchyService.getHierarchyUsers({ role: 'ZSM', status: 'Active', limit: 100, zsm_id: 'ALL' });
      if (res.success && res.data?.users) {
        setActiveDiamonds(
          res.data.users.map((u) => ({
            id: u.id,
            name: u.name,
            full_name: u.full_name || '',
          }))
        );
      }
    } catch (err) {
      console.error("Failed to fetch active Diamonds:", err);
    }
  }, []);

  const fetchActiveBsms = useCallback(async (diamondScopeId = globalDiamond) => {
    try {
      const isScoped = diamondScopeId && diamondScopeId !== 'ALL';
      const res = await hierarchyService.getHierarchyUsers({
        role: 'BSM',
        status: 'Active',
        limit: 100,
        zsm_id: isScoped ? diamondScopeId : undefined,
      });
      if (res.success && res.data?.users) {
        setActiveBsms(res.data.users.map(u => ({
          id: u.id,
          name: u.name,
          phone: u.phone || '',
          status: u.status,
          path: u.path,
        })));
      }
    } catch (err) {
      console.error("Failed to fetch active BSMs:", err);
    }
  }, [globalDiamond]);

  const visibleBsms = useMemo(() => {
    const effectiveDiamond = !isAllDiamonds ? globalDiamond : selectedDiamond;
    if (!effectiveDiamond || effectiveDiamond === 'ALL') return activeBsms;
    return activeBsms.filter((b) => b.path?.startsWith(`/${effectiveDiamond}/`));
  }, [activeBsms, globalDiamond, isAllDiamonds, selectedDiamond]);

  const fetchRetailers = useCallback(async (diamondFilter?: string, bsmFilter?: string, targetPage?: number) => {
    const requestId = ++activeRequestRef.current;
    setLoading(true);
    try {
      const effectiveDiamond = diamondFilter !== undefined ? diamondFilter : (!isAllDiamonds ? globalDiamond : selectedDiamond);
      const effectiveBsm = bsmFilter !== undefined ? bsmFilter : selectedBsm;
      const effectivePage = targetPage !== undefined ? targetPage : page;
      const params = new URLSearchParams();
      params.set('page', String(effectivePage));
      params.set('limit', String(limit));
      params.set('role', 'Retailer');
      if (effectiveDiamond && effectiveDiamond !== 'ALL') {
        params.set('zsm_id', String(effectiveDiamond));
      }
      if (effectiveBsm) params.set('bsm_id', effectiveBsm);
      if (selectedCategory) params.set('category', selectedCategory);
      if (debouncedSearch) params.set('search', debouncedSearch);
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);

      if (paymentFilter === 'MANUAL_PENDING') {
        params.set('payment_method', 'MANUAL');
        params.set('payment_status', 'Pending');
      } else if (paymentFilter === 'MANUAL_PAID') {
        params.set('payment_method', 'MANUAL');
        params.set('payment_status', 'Paid');
      } else if (paymentFilter === 'MANUAL_REJECTED') {
        params.set('payment_method', 'MANUAL');
        params.set('payment_status', 'Rejected');
      } else if (paymentFilter === 'ACTIVE') {
        params.set('status', 'Active');
      } else if (paymentFilter === 'INACTIVE') {
        params.set('status', 'Inactive');
      }

      const queryString = `?${params.toString()}`;
      const adminToken = sessionStorage.getItem('admin_token') || localStorage.getItem('token') || localStorage.getItem('adminToken') || '';
      const headers: Record<string, string> = {};
      if (adminToken) {
        headers['Authorization'] = `Bearer ${adminToken}`;
      }
      if (effectiveDiamond && effectiveDiamond !== 'ALL') {
        headers['X-Diamond-Scope'] = String(effectiveDiamond);
      }
      const res = await fetch(`/api/retailers${queryString}`, { headers });
      const data = await res.json();

      if (requestId !== activeRequestRef.current) return;

      if (data && data.success && data.pagination) {
        setRetailers(data.retailers || []);
        setTotalCount(data.pagination.total || 0);
        setTotalPages(data.pagination.totalPages || 1);
        if (data.tabCounts) {
          setTabCounts(data.tabCounts);
        }
        if (data.summary) {
          setPaymentSummary(data.summary);
        }
      } else if (Array.isArray(data)) {
        setRetailers(data);
        setTotalCount(data.length);
        setTotalPages(Math.ceil(data.length / limit) || 1);
      } else {
        setRetailers([]);
        setTotalCount(0);
        setTotalPages(1);
      }
    } catch (err) {
      if (requestId !== activeRequestRef.current) return;
      console.error("Failed to fetch retailers:", err);
    } finally {
      if (requestId === activeRequestRef.current) {
        setLoading(false);
      }
    }
  }, [globalDiamond, isAllDiamonds, selectedDiamond, selectedBsm, page, limit, selectedCategory, debouncedSearch, startDate, endDate, paymentFilter]);

  useEffect(() => {
    if (isAllDiamonds) {
      setSelectedDiamond('');
    } else {
      setSelectedDiamond(String(globalDiamond));
    }
  }, [globalDiamond, isAllDiamonds]);

  useEffect(() => {
    fetchActiveBsms(globalDiamond);
    fetchActiveDiamonds();
  }, [fetchActiveBsms, fetchActiveDiamonds, globalDiamond]);

  useEffect(() => {
    const effectiveDiamond = !isAllDiamonds ? globalDiamond : selectedDiamond;
    fetchRetailers(effectiveDiamond, selectedBsm, page);
  }, [fetchRetailers, globalDiamond, isAllDiamonds, selectedDiamond, selectedBsm, page]);

  useEffect(() => {
    fetch('/api/event-packages')
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          const activeOnly = data.filter((p: any) => p.status === 'Active');
          setPackages(activeOnly.length > 0 ? activeOnly : data);
          if (activeOnly.length > 0) {
            setNewShopForm((prev) => ({
              ...prev,
              package_id: prev.package_id || activeOnly[0].id,
            }));
          }
        }
      })
      .catch((err) => console.error('Failed to load packages in Admin:', err));

    fetch('/api/payment-settings/active')
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.settings) {
          setPaymentSettings(data.settings);
          const method = (data.settings.registration_payment_method || 'BOTH').toUpperCase();
          const manualAvail = data.settings.manual_payment_available ?? (data.settings.status === 'Active');
          if (method === 'MANUAL' && manualAvail) {
            setNewShopForm((prev) => ({ ...prev, payment_method: 'MANUAL' }));
          } else if (method === 'RAZORPAY' || !manualAvail) {
            setNewShopForm((prev) => ({ ...prev, payment_method: 'RAZORPAY' }));
          }
        }
      })
      .catch((err) => console.error('Failed to load payment settings:', err));
  }, []);

  const handleAddShopSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pauseOperations) {
      setShopModalError('Retailer registrations are temporarily paused by administration.');
      return;
    }
    setShopModalError('');

    if (!newShopForm.contact_no || !isValidIndianMobile(newShopForm.contact_no)) {
      setShopModalError('Please enter a valid 10-digit mobile number starting with 6, 7, 8, or 9.');
      return;
    }

    if (!newShopForm.bsm_id) {
      setShopModalError('Mandatory: Please select an active Silver Manager.');
      return;
    }

    if (!newShopForm.location_id) {
      setShopModalError('Mandatory: Please select an authorized Territory Location for this Silver Manager.');
      return;
    }

    if (!newShopForm.pin || newShopForm.pin.length !== 4) {
      setShopModalError('PIN must be exactly 4 digits.');
      return;
    }

    if (!newShopForm.address || !newShopForm.address.trim()) {
      setShopModalError('Street address is required.');
      return;
    }

    if (!newShopForm.state || !newShopForm.state.trim()) {
      setShopModalError('State is required.');
      return;
    }

    if (!newShopForm.district || !newShopForm.district.trim()) {
      setShopModalError('District is required.');
      return;
    }

    if (!newShopForm.taluka || !newShopForm.taluka.trim()) {
      setShopModalError('Taluka/Tehsil is required.');
      return;
    }

    if (!newShopForm.city || !newShopForm.city.trim()) {
      setShopModalError('Village/City is required.');
      return;
    }

    const selectedPkg = packages.find((p) => p.id === Number(newShopForm.package_id)) || packages[0];
    if (!selectedPkg) {
      setShopModalError('Please select a valid event package.');
      return;
    }

    // ── Manual Payment Flow for Admin Registration ──
    if (newShopForm.payment_method === 'MANUAL') {
      const cleanUtr = (newShopForm.transaction_id || '').trim();
      if (!cleanUtr) {
        setShopModalError('Transaction ID / UTR Number is required for manual payment registration.');
        return;
      }
      if (!newShopForm.payment_proof) {
        setShopModalError('Payment proof receipt is required. Please upload the receipt document.');
        return;
      }

      setSubmittingShop(true);
      try {
        const adminToken = sessionStorage.getItem('admin_token') || localStorage.getItem('token');
        if (!adminToken) {
          setShopModalError('Admin session expired. Please log in again.');
          setSubmittingShop(false);
          return;
        }

        const manualPayload = {
          shop_name: newShopForm.shop_name.trim(),
          owner_name: newShopForm.owner_name.trim(),
          contact_no: newShopForm.contact_no.trim(),
          pin: newShopForm.pin.trim(),
          address: newShopForm.address.trim(),
          state: newShopForm.state.trim(),
          district: newShopForm.district.trim(),
          taluka: (newShopForm.taluka || '').trim(),
          city: (newShopForm.city || '').trim(),
          country: (newShopForm.country || 'India').trim(),
          category: newShopForm.category,
          bsm_id: Number(newShopForm.bsm_id),
          package_id: selectedPkg.id,
          role: 'Retailer',
          location_id: Number(newShopForm.location_id),
          transaction_id: cleanUtr,
          payment_proof: newShopForm.payment_proof,
        };

        const res = await fetch('/api/retailer/manual-register', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${adminToken}`,
          },
          body: JSON.stringify(manualPayload),
        });

        const data = await res.json();
        if (res.ok && data.success) {
          setIsAddModalOpen(false);
          setNewShopForm({
            shop_name: '',
            owner_name: '',
            contact_no: '',
            pin: '',
            address: '',
            state: '',
            stateId: '',
            district: '',
            districtId: '',
            taluka: '',
            city: '',
            country: 'India',
            category: 'Gold Shop',
            package_id: packages[0]?.id || 1,
            bsm_id: '',
            location_id: '',
            payment_method: 'RAZORPAY',
            transaction_id: '',
            payment_proof: '',
          });
          fetchRetailers(selectedBsm);
        } else {
          setShopModalError(data.error || data.message || 'Failed to register shop via manual payment.');
        }
      } catch (mErr: any) {
        setShopModalError(mErr.message || 'Network error during manual shop registration.');
      } finally {
        setSubmittingShop(false);
      }
      return;
    }

    // ── Online Razorpay Flow for Admin Registration ──
    setSubmittingShop(true);
    setAdminPaymentStep('creating_order');

    try {
      const scriptLoaded = await loadRazorpayScript();
      if (!scriptLoaded) {
        setShopModalError('Unable to load Razorpay payment gateway SDK. Please check your internet connection.');
        setSubmittingShop(false);
        setAdminPaymentStep('idle');
        return;
      }

      const adminToken = sessionStorage.getItem('admin_token') || localStorage.getItem('token');
      if (!adminToken) {
        setShopModalError('Admin session expired. Please log in again.');
        setSubmittingShop(false);
        setAdminPaymentStep('idle');
        return;
      }

      // Step 1: Create payment order via unified backend endpoint
      const orderPayload = {
        shop_name: newShopForm.shop_name.trim(),
        owner_name: newShopForm.owner_name.trim(),
        contact_no: newShopForm.contact_no.trim(),
        pin: newShopForm.pin.trim(),
        address: newShopForm.address.trim(),
        state: newShopForm.state.trim(),
        district: newShopForm.district.trim(),
        taluka: (newShopForm.taluka || '').trim(),
        city: (newShopForm.city || '').trim(),
        country: (newShopForm.country || 'India').trim(),
        category: newShopForm.category,
        bsm_id: Number(newShopForm.bsm_id),
        package_id: selectedPkg.id,
        role: 'Retailer',
        location_id: Number(newShopForm.location_id),
      };

      const orderRes = await fetch('/api/retailer/create-payment-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${adminToken}`,
        },
        body: JSON.stringify(orderPayload),
      });

      const orderData = await orderRes.json();
      if (!orderRes.ok || !orderData.success) {
        setShopModalError(orderData.message || orderData.error || 'Failed to create payment order.');
        setSubmittingShop(false);
        setAdminPaymentStep('idle');
        return;
      }

      const { order_id, key_id, amount, currency } = orderData;
      const amountInPaise = orderData.amount_in_paise || orderData.amountInPaise || Math.round(Number(amount) * 100);

      setAdminPaymentStep('checkout');

      // Step 2: Open Razorpay Checkout modal
      const options = {
        key: key_id,
        amount: amountInPaise,
        currency: currency || 'INR',
        name: 'BJ Dhanlakshmi Events',
        description: `Admin Shop Registration - ${selectedPkg.name}`,
        order_id: order_id,
        prefill: {
          name: newShopForm.owner_name,
          contact: newShopForm.contact_no,
        },
        theme: { color: '#1557B0' },
        handler: async function (response: any) {
          try {
            setSubmittingShop(true);
            setAdminPaymentStep('verifying');

            const verifyRes = await fetch('/api/retailer/verify-payment', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${adminToken}`,
              },
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              }),
            });

            const verifyData = await verifyRes.json();
            if (verifyRes.ok && verifyData.success) {
              setIsAddModalOpen(false);
              setNewShopForm({
                shop_name: '',
                owner_name: '',
                contact_no: '',
                pin: '',
                address: '',
                state: '',
                stateId: '',
                district: '',
                districtId: '',
                taluka: '',
                city: '',
                country: 'India',
                category: 'Gold Shop',
                package_id: packages[0]?.id || 1,
                bsm_id: '',
                location_id: '',
                payment_method: 'RAZORPAY',
                transaction_id: '',
                payment_proof: '',
              });
              fetchRetailers(selectedBsm);
              setAdminPaymentStep('idle');
            } else {
              setShopModalError(verifyData.message || verifyData.error || 'Payment verification failed.');
              setAdminPaymentStep('failed');
            }
          } catch (vErr: any) {
            console.error('Verification error:', vErr);
            setShopModalError('Network error verifying payment.');
            setAdminPaymentStep('failed');
          } finally {
            setSubmittingShop(false);
          }
        },
        modal: {
          ondismiss: function () {
            console.log('[Admin Razorpay Checkout] Dismissed by user.');
            setSubmittingShop(false);
            setAdminPaymentStep('idle');
            setShopModalError('Payment was not completed. Shop registration has not been activated.');
          },
        },
      };

      const rzp = new (window as any).Razorpay(options);
      rzp.on('payment.failed', function (resp: any) {
        console.error('[Admin Razorpay Failed]:', resp.error);
        setShopModalError(resp.error?.description || 'Payment failed at gateway.');
        setSubmittingShop(false);
        setAdminPaymentStep('failed');
      });
      rzp.open();

    } catch (err: any) {
      setShopModalError(err.message || 'Network error while registering shop.');
      setSubmittingShop(false);
      setAdminPaymentStep('idle');
    }
  };

  const filteredRetailers = retailers;

  const [exportingExcel, setExportingExcel] = useState(false);

  const downloadExcel = async () => {
    try {
      setExportingExcel(true);
      const effectiveDiamond = !isAllDiamonds ? globalDiamond : selectedDiamond;
      const params = new URLSearchParams();
      params.set('role', 'Retailer');
      if (effectiveDiamond && effectiveDiamond !== 'ALL') {
        params.set('zsm_id', String(effectiveDiamond));
      }
      if (selectedBsm) params.set('bsm_id', selectedBsm);
      if (selectedCategory) params.set('category', selectedCategory);
      if (debouncedSearch) params.set('search', debouncedSearch);
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      if (paymentFilter === 'MANUAL_PENDING') {
        params.set('payment_method', 'MANUAL');
        params.set('payment_status', 'Pending');
      } else if (paymentFilter === 'MANUAL_PAID') {
        params.set('payment_method', 'MANUAL');
        params.set('payment_status', 'Paid');
      } else if (paymentFilter === 'MANUAL_REJECTED') {
        params.set('payment_method', 'MANUAL');
        params.set('payment_status', 'Rejected');
      } else if (paymentFilter === 'ACTIVE') {
        params.set('status', 'Active');
      } else if (paymentFilter === 'INACTIVE') {
        params.set('status', 'Inactive');
      }

      const adminToken = sessionStorage.getItem('admin_token') || localStorage.getItem('token') || localStorage.getItem('adminToken') || '';
      const headers: Record<string, string> = {};
      if (adminToken) headers['Authorization'] = 'Bearer ' + adminToken;
      if (effectiveDiamond && effectiveDiamond !== 'ALL') {
        headers['X-Diamond-Scope'] = String(effectiveDiamond);
      }
      const res = await fetch('/api/retailers?' + params.toString(), { headers });
      const exportData = await res.json();
      const exportRows = Array.isArray(exportData) ? exportData : (exportData.retailers || []);
      if (!exportRows || exportRows.length === 0) {
        alert('No retailer records to export with current filters.');
        return;
      }

      const scopeName = effectiveDiamond && effectiveDiamond !== 'ALL' ? 'Diamond_' + effectiveDiamond : 'All';
      const filename = buildExportFilename('Retailers', scopeName);

      const rows = exportRows.map((r: any, idx: number) => [
        idx + 1,
        formatISTDate(r.created_at),
        r.shop_name || '—',
        r.owner_name || '—',
        r.contact_no || '—',
        r.category || 'General',
        (r.city || '') + (r.city && r.district ? ', ' : '') + (r.district || '') || '—',
        r.zsm_name || 'Unassigned',
        r.bsm_name || 'Unassigned',
        r.bsm_phone || '—',
        parseFloat(r.amount ?? r.grand_total ?? (Number(r.total_payable) > 0 ? r.total_payable : r.event_fees) ?? 0),
        r.status || 'Pending',
        r.payment_status || 'Pending'
      ]);

      const totalAmount = exportRows.reduce((acc: number, r: any) =>
        acc + parseFloat(r.amount ?? r.grand_total ?? (Number(r.total_payable) > 0 ? r.total_payable : r.event_fees) ?? 0), 0);

      const totalRow = [
        'TOTAL',
        exportRows.length + ' Retailers',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        'Total Payable:',
        totalAmount,
        '',
        ''
      ];

      await exportToExcel({
        filename,
        sheetName: 'Retailers',
        title: 'B.J. DHANLAKSHMI MAHAEVENTS — RETAILERS & SHOPS REPORT',
        subtitle: 'Scope: ' + scopeName + ' | Category: ' + (selectedCategory || 'All') + ' | Status: ' + (paymentFilter || 'All'),
        columns: [
          { header: '#', width: 8, align: 'center' },
          { header: 'Registration Date', width: 18, align: 'center' },
          { header: 'Shop Name', width: 26 },
          { header: 'Owner Name', width: 22 },
          { header: 'Mobile Number', width: 16, align: 'center' },
          { header: 'Category', width: 16, align: 'center' },
          { header: 'Location / City', width: 22 },
          { header: 'Diamond Zone', width: 20 },
          { header: 'Assigned Silver Manager', width: 24 },
          { header: 'Silver Phone', width: 16, align: 'center' },
          { header: 'Amount (₹)', width: 18, align: 'right', numFmt: '₹#,##0.00' },
          { header: 'Account Status', width: 16, align: 'center' },
          { header: 'Payment Status', width: 16, align: 'center' }
        ],
        rows,
        totalRow
      });
    } catch (e: any) {
      console.error('Export failed:', e);
      alert(e.message || 'Failed to export data');
    } finally {
      setExportingExcel(false);
    }
  };

  const updateStatus = async (id: number, status: string) => {
    try {
      const adminToken = sessionStorage.getItem('admin_token') || localStorage.getItem('token') || '';
      const res = await fetch(`/api/retailers/${id}/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${adminToken}`
        },
        body: JSON.stringify({ status })
      });
      if (res.ok) { fetchRetailers(selectedBsm); } else { alert("Failed to update status"); }
    } catch (err) { console.error(err); }
  };

  const updatePaymentStatus = async (id: number, payment_status: string) => {
    if (pauseOperations && (payment_status === 'Paid' || payment_status === 'PAID')) {
      alert('Retailer registrations and payment approvals are temporarily paused by administration.');
      return;
    }
    try {
      const adminToken = sessionStorage.getItem('admin_token') || localStorage.getItem('token') || '';
      const res = await fetch(`/api/retailers/${id}/payment`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${adminToken}`
        },
        body: JSON.stringify({ payment_status })
      });
      if (res.ok) { fetchRetailers(selectedBsm); }
    } catch (err) { console.error(err); }
  };

  const formatCurrency = (val: any) => {
    if (val === null || val === undefined || val === '') return '₹0.00';
    const num = Number(val);
    if (isNaN(num)) return '₹0.00';
    return `₹${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-10">
      {/* ── 1. CLEAN PAGE HEADER ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0B1F3A] tracking-tight">
            {t('adminRetailers.title', 'Retailer Management')}
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 mt-1">
            {t('adminRetailers.subtitle', 'Approve, manage and assign registered retail shops to Branch Sales Managers.')}
          </p>
        </div>

        {/* Top-Right Header Actions: Scope Badge + Shops Count Badge + Register Shop Button */}
        <div className="flex items-center gap-3 sm:gap-3.5 self-start sm:self-auto shrink-0 flex-wrap sm:flex-nowrap">
          {!isAllDiamonds && selectedDiamondUser ? (
            <div className="inline-flex items-center gap-1.5 px-3.5 h-11 rounded-xl text-xs sm:text-sm font-semibold bg-[#1557B0]/10 text-[#1557B0] border border-[#1557B0]/20 shadow-2xs shrink-0">
              <span>💎 Scope:</span>
              <strong>{selectedDiamondUser.name} (#{selectedDiamondUser.id})</strong>
            </div>
          ) : null}

          <div className="flex items-center gap-2 px-3.5 h-11 bg-blue-50/80 border border-blue-100/90 rounded-xl text-[#1557B0] shadow-2xs shrink-0">
            <Store className="w-4 h-4 shrink-0" />
            <span className="text-xs sm:text-sm font-bold tracking-tight whitespace-nowrap">
              {totalCount} {totalCount === 1 ? 'Shop' : 'Shops'}
            </span>
          </div>

            <AdminExcelExportButton
            onClick={downloadExcel}
            loading={exportingExcel}
            disabled={retailers.length === 0}
            className="h-11"
          />

        <Button
            variant="primary"
            size="md"
            onClick={() => {
              setIsAddModalOpen(true);
              setShopModalError('');
              fetchActiveBsms();
              fetchActiveDiamonds();
            }}
            leftIcon={<PlusCircle className="w-4 h-4 shrink-0" />}
            className="rounded-xl h-11 px-4 text-xs sm:text-sm font-semibold whitespace-nowrap shadow-xs cursor-pointer shrink-0"
          >
            Register Shop
          </Button>
        </div>
      </div>

      {/* ── Operational Lockdown Banner ── */}
      {pauseOperations && (
        <div className="p-3.5 bg-amber-50 border-2 border-amber-400 rounded-xl flex items-start gap-3 shadow-xs">
          <div className="w-5 h-5 rounded-full bg-amber-200 text-amber-900 flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">
            !
          </div>
          <div className="space-y-0.5">
            <h4 className="text-xs font-bold text-amber-900 uppercase tracking-wide">
              Retailer Registrations Paused
            </h4>
            <p className="text-xs text-amber-800 leading-relaxed">
              Administrative lockdown is active. Existing retailer accounts, payment statuses, and shop details remain fully visible, but new shop registration is disabled.
            </p>
          </div>
        </div>
      )}

      {/* ── SUCCESS MESSAGE BANNER ── */}
      {assignmentSuccessMessage && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs sm:text-sm font-semibold text-emerald-800 flex items-center justify-between shadow-2xs animate-in fade-in duration-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{assignmentSuccessMessage}</span>
          </div>
          <button
            onClick={() => setAssignmentSuccessMessage(null)}
            className="text-emerald-700 hover:text-emerald-900 p-1"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ── 2. FILTER & ACTION TOOLBAR ── */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-gray-200/80 shadow-xs space-y-3.5">
        {/* Status & Payment Method Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-gray-100">
          {[
            { key: 'ALL', label: 'All Shops', count: tabCounts.all },
            { key: 'MANUAL_PENDING', label: 'Manual Pending', count: tabCounts.manual_pending, alert: true },
            { key: 'MANUAL_PAID', label: 'Manual Paid', count: tabCounts.manual_paid },
            { key: 'MANUAL_REJECTED', label: 'Manual Rejected', count: tabCounts.manual_rejected },
            { key: 'ACTIVE', label: 'Active', count: tabCounts.active },
            { key: 'INACTIVE', label: 'Inactive / Deactivated', count: tabCounts.inactive },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => {
                setPaymentFilter(tab.key as any);
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${paymentFilter === tab.key
                ? 'bg-[#1557B0] text-white shadow-xs'
                : 'text-gray-600 hover:text-[#0B1F3A] hover:bg-gray-100'
                }`}
            >
              <span>{tab.label}</span>
              <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${paymentFilter === tab.key
                ? 'bg-white/20 text-white'
                : tab.alert && tab.count > 0
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-gray-100 text-gray-500'
                }`}>
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {/* Row 1: Search & Date Range */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 sm:gap-4">
          {/* Search Box */}
          <div className="relative flex-1 min-w-0 sm:min-w-[260px] max-w-xl">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
            <input
              type="text"
              placeholder="Search by shop name, owner, mobile, location, or Silver Manager..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-9 h-11 bg-gray-50/70 border border-gray-200 rounded-xl text-xs sm:text-sm text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20 focus:border-[#1557B0] focus:bg-white transition-all shadow-2xs"
            />
            {searchTerm && (
              <button
                onClick={() => { setSearchTerm(''); setPage(1); }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1 transition-colors"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Date Range: From Date → To Date */}
          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
            <div className="relative flex-1 sm:w-44">
              <Calendar className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
              <input
                type="date"
                value={startDate}
                onChange={(e) => { setStartDate(e.target.value); setPage(1); }}
                onClick={(e) => (e.target as HTMLInputElement).showPicker?.()}
                aria-label="Start Date"
                title="Start Date"
                className="w-full pl-9 pr-3 h-11 border border-gray-200 rounded-xl bg-gray-50/70 hover:bg-white focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20 focus:border-[#1557B0] text-xs sm:text-sm text-gray-700 font-medium transition-all shadow-2xs cursor-pointer"
              />
            </div>
            <span className="text-gray-400 text-xs font-semibold uppercase tracking-wider px-1">
              to
            </span>
            <div className="relative flex-1 sm:w-44">
              <Calendar className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
              <input
                type="date"
                value={endDate}
                onChange={(e) => { setEndDate(e.target.value); setPage(1); }}
                onClick={(e) => (e.target as HTMLInputElement).showPicker?.()}
                aria-label="End Date"
                title="End Date"
                className="w-full pl-9 pr-3 h-11 border border-gray-200 rounded-xl bg-gray-50/70 hover:bg-white focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20 focus:border-[#1557B0] text-xs sm:text-sm text-gray-700 font-medium transition-all shadow-2xs cursor-pointer"
              />
            </div>
            {(startDate || endDate) && (
              <button
                onClick={() => { setStartDate(''); setEndDate(''); setPage(1); }}
                className="text-xs text-gray-500 hover:text-red-600 font-semibold px-2 py-1 transition-colors whitespace-nowrap"
                title="Clear date range"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Row 3: Category Filter, Diamond Filter, Silver Manager Filter & Excel Export Button */}
        <div className="flex flex-wrap items-center gap-3 sm:gap-3.5 pt-2 border-t border-gray-100">
          {/* Category Dropdown */}
          <div className="w-full sm:w-48 lg:w-52">
            <select
              value={selectedCategory}
              onChange={(e) => {
                setSelectedCategory(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by Category"
              className="w-full h-11 px-3.5 bg-gray-50/70 hover:bg-white focus:bg-white border border-gray-200 rounded-xl text-xs sm:text-sm font-medium text-gray-700 focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20 focus:border-[#1557B0] transition-all shadow-2xs cursor-pointer"
            >
              <option value="">All Categories</option>
              <option value="Gold Shop">Gold Shop</option>
              <option value="Mobile Shop">Mobile Shop</option>
              <option value="Clothes & Apparel">Clothes & Apparel</option>
              <option value="Furniture Shop">Furniture Shop</option>
              <option value="Kirana Shop">Kirana Shop</option>
              <option value="Petrol Pump">Petrol Pump</option>
              <option value="Two Wheeler Showroom">Two Wheeler Showroom</option>
              <option value="Restaurant">Restaurant</option>
              <option value="Others">Others</option>
            </select>
          </div>

          {/* Diamond Filter Dropdown */}
          <div className="w-full sm:w-52 lg:w-56">
            <select
              value={selectedDiamond}
              onChange={(e) => {
                const val = e.target.value;
                setSelectedDiamond(val);
                setGlobalDiamond(val ? (Number(val) || val) : 'ALL');
                if (val && selectedBsm && selectedBsm !== 'unassigned') {
                  const isStillValid = activeBsms.some(
                    (b) => String(b.id) === selectedBsm && b.path?.startsWith(`/${val}/`)
                  );
                  if (!isStillValid) {
                    setSelectedBsm('');
                  }
                }
                setPage(1);
              }}
              aria-label="Filter by Diamond Manager"
              className="w-full h-11 px-3.5 bg-gray-50/70 hover:bg-white focus:bg-white border border-gray-200 rounded-xl text-xs sm:text-sm font-medium text-gray-700 focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20 focus:border-[#1557B0] transition-all shadow-2xs cursor-pointer"
            >
              <option value="">All Diamonds</option>
              {activeDiamonds.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}{d.full_name && d.full_name !== d.name ? ` (${d.full_name})` : ''}
                </option>
              ))}
            </select>
          </div>

          {/* BSM Filter Dropdown */}
          <div className="w-full sm:w-52 lg:w-56">
            <select
              value={selectedBsm}
              onChange={(e) => {
                setSelectedBsm(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by Silver Manager"
              className="w-full h-11 px-3.5 bg-gray-50/70 hover:bg-white focus:bg-white border border-gray-200 rounded-xl text-xs sm:text-sm font-medium text-gray-700 focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20 focus:border-[#1557B0] transition-all shadow-2xs cursor-pointer"
            >
              <option value="">All Silver Managers</option>
              <option value="unassigned">Unassigned Shops</option>
              {visibleBsms.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} {b.phone ? `(${b.phone})` : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Excel Export Button: Placed immediately to the right of All Silver Managers */}
          <AdminExcelExportButton
            onClick={downloadExcel}
            loading={exportingExcel}
            disabled={retailers.length === 0}
            className="h-11"
          />
        </div>
      </div>

      {/* ── 2B. PAYMENT AMOUNT SUMMARIES ── */}
      {/* ── 2. SUMMARY CARDS (EVENT FEES, GST, TOTAL PAYABLE) ── */}
      {(() => {
        const rawEventFees = paymentSummary.raw_total_event_fees ?? paymentSummary.total_event_fees;
        const displayedEventFees = applyRevenueAdjustment
          ? (paymentSummary.is_revenue_adjusted
              ? paymentSummary.total_event_fees
              : Math.round(rawEventFees * 0.9 * 100) / 100)
          : rawEventFees;

        const rawPayable = paymentSummary.raw_total_payable_amount ?? paymentSummary.total_payable_amount;
        const displayedPayable = applyRevenueAdjustment
          ? (paymentSummary.is_revenue_adjusted
              ? paymentSummary.total_payable_amount
              : Math.round(rawPayable * 0.9 * 100) / 100)
          : rawPayable;

        return (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 sm:gap-4">
            {/* 1. Event Fees / Amount (Qualifying Base Revenue) */}
            <div className="bg-white p-4 sm:p-4.5 rounded-2xl border border-gray-200/80 shadow-xs flex items-center justify-between gap-3 min-w-0 relative overflow-hidden">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] sm:text-xs font-semibold text-gray-500 uppercase tracking-wider block">
                    Event Fees / Amount
                  </span>
                  {applyRevenueAdjustment && <RevenueTooltip />}
                </div>
                <span className="text-lg sm:text-xl font-bold text-gray-900 mt-1 block tracking-tight truncate">
                  {formatCurrency(displayedEventFees)}
                </span>
                <span className="text-[10px] sm:text-[11px] text-gray-400 mt-0.5 block truncate">
                  Base registration fee
                </span>
              </div>
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#1557B0] flex items-center justify-center shrink-0 border border-blue-100/80 shadow-2xs">
                <CreditCard className="w-5 h-5" />
              </div>
            </div>

            {/* 2. GST Amount (Statutory Government Tax — Preserved per Task 5) */}
            <div className="bg-white p-4 sm:p-4.5 rounded-2xl border border-gray-200/80 shadow-xs flex items-center justify-between gap-3 min-w-0 relative overflow-hidden">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] sm:text-xs font-semibold text-gray-500 uppercase tracking-wider block">
                    GST Amount
                  </span>
                  {applyRevenueAdjustment && (
                    <span className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded font-medium border border-slate-200" title="Statutory tax calculation unaltered by revenue display adjustment">
                      100% Tax
                    </span>
                  )}
                </div>
                <span className="text-lg sm:text-xl font-bold text-gray-900 mt-1 block tracking-tight truncate">
                  {formatCurrency(paymentSummary.total_gst_amount)}
                </span>
                <span className="text-[10px] sm:text-[11px] text-gray-400 mt-0.5 block truncate">
                  {applyRevenueAdjustment ? 'Applicable 18% GST statutory tax (Unaltered)' : 'Applicable 18% GST tax'}
                </span>
              </div>
              <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0 border border-amber-100/80 shadow-2xs">
                <Receipt className="w-5 h-5" />
              </div>
            </div>

            {/* 3. Total Payable Amount (Gross Collections Total) */}
            <div className="bg-white p-4 sm:p-4.5 rounded-2xl border border-emerald-200/90 shadow-xs flex items-center justify-between gap-3 min-w-0 relative overflow-hidden bg-gradient-to-br from-white to-emerald-50/40">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] sm:text-xs font-semibold text-emerald-800 uppercase tracking-wider block">
                    Total Payable Amount
                  </span>
                  {applyRevenueAdjustment && <RevenueTooltip />}
                </div>
                <span className="text-lg sm:text-xl font-bold text-emerald-700 mt-1 block tracking-tight truncate">
                  {formatCurrency(displayedPayable)}
                </span>
                <span className="text-[10px] sm:text-[11px] text-emerald-600/80 mt-0.5 block truncate">
                  Gross collections total
                </span>
              </div>
              <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0 border border-emerald-200 shadow-2xs">
                <ShieldCheck className="w-5 h-5" />
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── 3. ENTERPRISE TABLE CONTAINER ── */}
      <div className="bg-white rounded-2xl border border-gray-200/80 shadow-xs overflow-hidden">
        {/* Table itself scrolls horizontally inside this wrapper */}
        <div className="overflow-x-auto w-full">
          <table className="w-full text-left border-collapse min-w-[1850px]">
            <thead className="bg-[#F7F8FA] border-b border-gray-200">
              <tr className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                <th className="py-3.5 px-4 text-center w-[70px] min-w-[70px]">{t('adminRetailers.tableSrNo', 'SR NO')}</th>
                <th className="py-3.5 px-4 text-left w-[130px] min-w-[130px]">{t('adminRetailers.tableDate', 'DATE')}</th>
                <th className="py-3.5 px-4 text-left min-w-[280px]">{t('adminRetailers.tableShopName', 'SHOP NAME')}</th>
                <th className="py-3.5 px-4 text-left w-[140px] min-w-[130px]">{t('adminRetailers.tableMobileNo', 'MOBILE NO')}</th>
                <th className="py-3.5 px-4 text-left w-[100px] min-w-[90px]">{t('adminRetailers.tablePin', 'PIN')}</th>
                <th className="py-3.5 px-4 text-left w-[140px] min-w-[130px]">{t('adminRetailers.tableCategory', 'CATEGORY')}</th>
                <th className="py-3.5 px-4 text-left w-[150px] min-w-[140px]">{t('adminRetailers.tableLocation', 'LOCATION')}</th>
                <th className="py-3.5 px-4 text-left w-[170px] min-w-[160px]">DIAMOND</th>
                <th className="py-3.5 px-4 text-left w-[170px] min-w-[160px]">ASSIGNED SILVER</th>
                <th className="py-3.5 px-4 text-right w-[140px] min-w-[140px] pr-6">Amount</th>
                <th className="py-3.5 px-4 text-left w-[110px] min-w-[100px]">{t('adminRetailers.tableStatus', 'STATUS')}</th>
                <th className="py-3.5 px-4 text-left w-[150px] min-w-[140px]">{t('adminRetailers.tablePaymentStatus', 'PAYMENT')}</th>
                <th className="py-3.5 px-4 text-right w-[340px] min-w-[320px]">{t('adminRetailers.tableActions', 'ACTIONS')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={13} className="py-20 text-center">
                    <div className="flex flex-col items-center justify-center space-y-2">
                      <div className="w-8 h-8 border-3 border-[#1557B0] border-t-transparent rounded-full animate-spin" />
                      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Loading Retailers...</p>
                    </div>
                  </td>
                </tr>
              ) : filteredRetailers.map((shop, i) => {
                const isPaid = (Number(shop.paid) > 0 && Number(shop.paid) >= Number(shop.grand_total)) || shop.payment_status === 'Paid';
                const hasBsm = Boolean(shop.bsm_id);

                return (
                  <tr key={shop.id || i} className="hover:bg-slate-50/70 transition-colors">
                    {/* SR NO */}
                    <td className="py-3.5 px-4 text-center text-xs font-semibold text-gray-400">
                      {(page - 1) * limit + i + 1}
                    </td>

                    {/* DATE */}
                    <td className="py-3.5 px-4 text-gray-500 text-xs font-medium whitespace-nowrap">
                      {shop.created_at ? formatISTDate(shop.created_at) : 'N/A'}
                    </td>

                    {/* SHOP NAME & OWNER */}
                    <td className="py-3.5 px-4">
                      <div className="min-w-0 max-w-[300px]">
                        <p
                          className="font-semibold text-[#0B1F3A] text-sm truncate"
                          title={shop.shop_name}
                        >
                          {shop.shop_name}
                        </p>
                        <p
                          className="text-xs text-gray-400 mt-0.5 truncate"
                          title={shop.owner_name}
                        >
                          {shop.owner_name || 'Proprietor N/A'}
                        </p>
                      </div>
                    </td>

                    {/* MOBILE NO */}
                    <td className="py-3.5 px-4 text-gray-600 font-mono text-xs whitespace-nowrap">
                      {shop.contact_no || 'N/A'}
                    </td>

                    {/* PIN */}
                    <td className="py-3.5 px-4 text-gray-800 font-mono text-xs font-semibold whitespace-nowrap">
                      {shop.pin !== undefined && shop.pin !== null && String(shop.pin).trim() !== '' ? String(shop.pin) : '—'}
                    </td>

                    {/* CATEGORY */}
                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200/70 whitespace-nowrap">
                        {shop.category || 'General'}
                      </span>
                    </td>

                    {/* LOCATION */}
                    <td className="py-3.5 px-4 text-gray-700 text-xs">
                      {shop.location_name ? (
                        <div className="space-y-0.5">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-blue-50 text-[#1557B0] border border-blue-200/80 whitespace-nowrap">
                            {shop.location_name}
                          </span>
                          <div
                            className="truncate max-w-[180px] text-gray-500 text-[11px]"
                            title={[shop.address, shop.taluka, shop.city, shop.district, shop.state, shop.country || 'India'].filter(Boolean).join(', ')}
                          >
                            {[shop.city || shop.taluka, shop.district, shop.state].filter(Boolean).join(', ') || shop.address || ''}
                          </div>
                        </div>
                      ) : (
                        <div
                          className="truncate max-w-[180px]"
                          title={[shop.address, shop.taluka, shop.city, shop.district, shop.state, shop.country || 'India'].filter(Boolean).join(', ')}
                        >
                          {[shop.city || shop.taluka, shop.district, shop.state].filter(Boolean).join(', ') || shop.address || <span className="text-gray-400 italic">Unassigned</span>}
                        </div>
                      )}
                    </td>

                    {/* DIAMOND COLUMN */}
                    <td className="py-3.5 px-4">
                      {shop.zsm_name ? (
                        <div className="min-w-0 max-w-[170px]">
                          <div className="flex items-center gap-1.5 font-semibold text-[#0B1F3A] text-xs">
                            <ShieldCheck className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                            <span className="truncate" title={shop.zsm_name}>
                              {shop.zsm_name}
                            </span>
                          </div>
                          {shop.zsm_full_name && shop.zsm_full_name !== shop.zsm_name ? (
                            <span className="text-[11px] text-gray-500 pl-5 block truncate" title={shop.zsm_full_name}>
                              {shop.zsm_full_name}
                            </span>
                          ) : shop.zsm_phone ? (
                            <span className="text-[11px] text-gray-400 font-mono pl-5 block truncate" title={shop.zsm_phone}>
                              {shop.zsm_phone}
                            </span>
                          ) : null}
                        </div>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-medium bg-gray-100 text-gray-500 border border-gray-200">
                          Unassigned
                        </span>
                      )}
                    </td>

                    {/* ASSIGNED SILVER COLUMN */}
                    <td className="py-3.5 px-4">
                      {hasBsm ? (
                        <div className="min-w-0 max-w-[170px]">
                          <div className="flex items-center gap-1.5 font-semibold text-[#0B1F3A] text-xs">
                            <UserCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span className="truncate" title={shop.bsm_name || `Silver #${shop.bsm_id}`}>
                              {shop.bsm_name || `Silver #${shop.bsm_id}`}
                            </span>
                          </div>
                          {shop.bsm_phone ? (
                            <span className="text-[11px] text-gray-400 font-mono pl-5 block truncate" title={shop.bsm_phone}>
                              {shop.bsm_phone}
                            </span>
                          ) : null}
                        </div>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-medium bg-gray-100 text-gray-500 border border-gray-200">
                          Unassigned
                        </span>
                      )}
                    </td>

                    {/* AMOUNT (PACKAGE + GST) */}
                    <td className="py-3.5 px-4 text-right pr-6 whitespace-nowrap font-mono text-xs font-bold text-gray-800">
                      {formatCurrency(shop.amount ?? shop.grand_total ?? (Number(shop.total_payable) > 0 ? shop.total_payable : shop.event_fees))}
                    </td>

                    {/* STATUS */}
                    <td className="py-3.5 px-4">
                      <StatusBadge
                        label={shop.status || 'Pending'}
                        variant={shop.status === 'Active' ? 'success' : shop.status === 'Pending' ? 'warning' : 'danger'}
                      />
                    </td>

                    {/* PAYMENT STATUS & METHOD */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5">
                          {isPaid ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                              Paid
                            </span>
                          ) : shop.payment_status === 'Rejected' ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200/80">
                              Rejected
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200/80">
                              Pending
                            </span>
                          )}
                          <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${shop.payment_method === 'MANUAL'
                            ? 'bg-amber-100/70 text-amber-900 border border-amber-300/70'
                            : 'bg-blue-50 text-[#1557B0] border border-blue-200/70'
                            }`}>
                            {shop.payment_method === 'MANUAL' ? 'MANUAL' : 'ONLINE'}
                          </span>
                        </div>
                        {shop.transaction_id && (
                          <div className="flex items-center gap-1 text-[11px] font-mono text-gray-500 font-medium">
                            <span className="truncate max-w-[110px]" title={shop.transaction_id}>
                              {shop.transaction_id}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(shop.transaction_id);
                                setCopiedUtrId(shop.id);
                                setTimeout(() => setCopiedUtrId(null), 2000);
                              }}
                              className="text-gray-400 hover:text-[#1557B0] p-0.5 rounded transition-colors cursor-pointer"
                              title="Copy UTR / Transaction ID"
                            >
                              {copiedUtrId === shop.id ? (
                                <Check className="w-3 h-3 text-emerald-600" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        )}
                      </div>
                    </td>

                    {/* ACTIONS */}
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        {/* Edit Retailer Profile Action */}
                        <button
                          type="button"
                          onClick={() => setEditingShop(shop)}
                          className="text-[#1557B0] bg-blue-50 border border-blue-200 hover:bg-blue-100 active:bg-blue-200/60 h-8 px-2.5 rounded-lg text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap shrink-0 shadow-2xs"
                          title="Edit Retailer Profile"
                        >
                          <Pencil className="w-3.5 h-3.5 shrink-0" />
                          <span>Edit</span>
                        </button>

                        {/* Review Manual Payment (Outlined/Gold) */}
                        {shop.payment_method === 'MANUAL' && (
                          <button
                            type="button"
                            onClick={() => setReviewModalRetailer(shop)}
                            className="text-[#91681B] bg-amber-50/80 border border-[#C79A3B]/60 hover:bg-amber-100/80 active:bg-amber-200/50 h-8 px-2.5 rounded-lg text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 shadow-2xs"
                            title="Review manual payment proof & approve/reject"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#C79A3B] shrink-0" />
                            <span>Review Payment</span>
                          </button>
                        )}

                        {/* Audit History Action (Icon-only secondary with tooltip) */}
                        {/* <button
                          type="button"
                          onClick={() => setHistoryModalTarget({ id: shop.id, name: shop.shop_name })}
                          className="w-8 h-8 rounded-lg text-gray-400 hover:text-[#1557B0] hover:bg-gray-100 active:bg-gray-200/60 border border-transparent hover:border-gray-200 transition-colors inline-flex items-center justify-center cursor-pointer shrink-0"
                          title="View Silver Assignment Audit Trail"
                          aria-label="View Assignment History"
                        >
                          <History className="w-4 h-4 shrink-0" />
                        </button> */}

                        {/* System-Generated Payment Receipt (Authoritative DB document) */}
                        <button
                          type="button"
                          onClick={() => setReceiptModalShop(shop)}
                          className="text-sky-700 bg-sky-50 border border-sky-200/80 hover:bg-sky-100 active:bg-sky-200/60 h-8 px-2.5 rounded-lg text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap shrink-0 shadow-2xs"
                          title="View System-Generated Payment Receipt"
                        >
                          <Receipt className="w-3.5 h-3.5 shrink-0" />
                          <span>{t('adminRetailers.btnReceipt', 'Receipt')}</span>
                        </button>

                        {/* Separate View Payment Proof Action (Original Uploaded File) */}
                        {shop.payment_proof && (
                          <button
                            type="button"
                            onClick={() => setProofModalUrl(shop.payment_proof)}
                            className="text-slate-600 bg-slate-100 hover:bg-slate-200 active:bg-slate-300 border border-slate-300 h-8 px-2.5 rounded-lg text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap shrink-0 shadow-2xs"
                            title="View Uploaded Payment Proof (Original File)"
                          >
                            <FileText className="w-3.5 h-3.5 shrink-0" />
                            <span>Proof</span>
                          </button>
                        )}

                        {/* Payment & Account Status Actions */}
                        {!isPaid ? (
                          /* PENDING PAYMENT */
                          shop.payment_method === 'MANUAL' ? (
                            <button
                              type="button"
                              onClick={() => setReviewModalRetailer(shop)}
                              className="text-white bg-[#C79A3B] hover:bg-[#B58A2E] active:bg-[#9E7724] border border-[#C79A3B] h-8 px-3 rounded-lg text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 shadow-xs"
                              title="Review manual payment proof & approve/reject"
                            >
                              <Eye className="w-3.5 h-3.5 text-amber-100 shrink-0" />
                              <span>Review & Approve</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => updatePaymentStatus(shop.id, "Paid")}
                              className="text-white bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 border border-emerald-600 h-8 px-3 rounded-lg text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 shadow-xs"
                              title="Mark payment as Paid and complete approval"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-100 shrink-0" />
                              <span>{t('adminRetailers.btnMarkPaid', 'Mark Paid')}</span>
                            </button>
                          )
                        ) : (
                          /* PAID / COMPLETED PAYMENT: Show Deactivate / Activate */
                          shop.status === 'Active' ? (
                            <button
                              type="button"
                              onClick={() => updateStatus(shop.id, 'Revoked')}
                              className="text-rose-600 bg-rose-50 border border-rose-200 hover:bg-rose-100 active:bg-rose-200/60 h-8 px-2.5 rounded-lg text-xs font-semibold transition-colors inline-flex items-center justify-center cursor-pointer whitespace-nowrap shrink-0 shadow-2xs"
                              title="Deactivate retailer account"
                            >
                              <span>{t('adminRetailers.btnDeactivate', 'Deactivate')}</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => updateStatus(shop.id, 'Active')}
                              className="text-indigo-700 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 active:bg-indigo-200/60 h-8 px-2.5 rounded-lg text-xs font-semibold transition-colors inline-flex items-center justify-center cursor-pointer whitespace-nowrap shrink-0 shadow-2xs"
                              title="Activate retailer account"
                            >
                              <span>{t('adminRetailers.btnActivate', 'Activate')}</span>
                            </button>
                          )
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {!loading && filteredRetailers.length === 0 && (
                <tr>
                  <td colSpan={12} className="py-16 text-center text-gray-400">
                    <Store className="w-12 h-12 mx-auto mb-3 text-gray-300 stroke-[1.5]" />
                    <p className="text-base font-semibold text-gray-700">No retailers found</p>
                    <p className="text-xs text-gray-400 mt-1">Try adjusting your search terms, date range, category, or Silver filter.</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Table Footer Status / Count & Server-Side Pagination */}
        <div className="px-6 py-4 bg-gray-50/70 border-t border-gray-100 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-gray-600">
          <div className="flex items-center gap-3">
            <span>
              Showing <strong className="text-gray-900 font-semibold">{totalCount === 0 ? 0 : (page - 1) * limit + 1}</strong> to{' '}
              <strong className="text-gray-900 font-semibold">{Math.min(page * limit, totalCount)}</strong> of{' '}
              <strong className="text-gray-900 font-semibold">{totalCount}</strong> shops
            </span>
            <div className="flex items-center gap-1.5 ml-2 border-l border-gray-300 pl-3">
              <span className="text-gray-500 font-medium">Per page:</span>
              <select
                value={limit}
                onChange={(e) => {
                  setLimit(Number(e.target.value));
                  setPage(1);
                }}
                className="h-8 px-2 bg-white border border-gray-200 rounded-lg text-xs font-semibold text-gray-700 focus:outline-none focus:ring-1 focus:ring-[#1557B0] cursor-pointer"
              >
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1 || loading}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-200 bg-white font-semibold text-gray-700 hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Previous</span>
            </button>
            <span className="px-2 py-1 font-medium text-gray-700">
              Page <strong className="font-semibold text-gray-900">{page}</strong> of <strong className="font-semibold text-gray-900">{totalPages}</strong>
            </span>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages || loading}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-200 bg-white font-semibold text-gray-700 hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* ── 4. SILVER ASSIGNMENT MODAL ── */}
      {assignmentModalShop && (
        <ShopAssignmentModal
          isOpen={Boolean(assignmentModalShop)}
          onClose={() => setAssignmentModalShop(null)}
          onSuccess={() => {
            setAssignmentSuccessMessage(`Silver assignment for "${assignmentModalShop.shop_name}" updated successfully.`);
            fetchRetailers(selectedBsm);
            setTimeout(() => setAssignmentSuccessMessage(null), 5000);
          }}
          shop={assignmentModalShop}
        />
      )}

      {/* ── 5. ASSIGNMENT AUDIT HISTORY MODAL ── */}
      {historyModalTarget && (
        <AssignmentHistoryModal
          isOpen={Boolean(historyModalTarget)}
          onClose={() => setHistoryModalTarget(null)}
          shopId={historyModalTarget.id}
          shopName={historyModalTarget.name}
        />
      )}

      {/* ── 6. EDIT RETAILER PROFILE MODAL ── */}
      {editingShop && (
        <EditRetailerModal
          isOpen={Boolean(editingShop)}
          onClose={() => setEditingShop(null)}
          onSuccess={() => {
            fetchRetailers(selectedBsm);
            setEditingShop(null);
          }}
          shop={editingShop}
          mode="admin"
        />
      )}

      {/* ── 6. SYSTEM-GENERATED PAYMENT RECEIPT MODAL ── */}
      <PaymentReceiptModal
        isOpen={Boolean(receiptModalShop)}
        onClose={() => setReceiptModalShop(null)}
        data={receiptModalShop}
      />

      {/* ── 6B. SEPARATE UPLOADED PAYMENT PROOF MODAL ── */}
      {proofModalUrl && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden relative shadow-2xl">
            <div className="flex justify-between items-center p-4 border-b border-gray-100 bg-gray-50">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-slate-700" />
                <h3 className="font-bold text-base text-gray-900">Uploaded Payment Proof</h3>
              </div>
              <button
                type="button"
                onClick={() => setProofModalUrl(null)}
                className="text-gray-400 hover:text-gray-600 p-2 rounded-full hover:bg-gray-200 transition-colors cursor-pointer"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="overflow-y-auto w-full flex flex-col items-center p-4 bg-gray-100 min-h-[50vh]">
              {proofModalUrl.match(/\.(jpeg|jpg|gif|png|webp)$/i) || proofModalUrl.startsWith('data:image/') ? (
                <img src={proofModalUrl} alt="Uploaded Payment Proof Preview" className="max-w-full h-auto max-h-[60vh] object-contain rounded shadow-xs border border-gray-200 bg-white" />
              ) : (
                <iframe src={proofModalUrl} title="Uploaded Payment Proof Preview" className="w-full h-[60vh] rounded shadow-xs border border-gray-200 bg-white" />
              )}
            </div>
            <div className="p-4 border-t border-gray-100 bg-white flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setProofModalUrl(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-colors cursor-pointer"
              >
                Close
              </button>
              <a
                href={proofModalUrl}
                download="Payment_Proof"
                target="_blank"
                rel="noopener noreferrer"
                className="bg-[#1557B0] hover:bg-[#124690] text-white font-bold py-2 px-5 rounded-xl transition-colors flex items-center gap-2 shadow-xs cursor-pointer text-xs sm:text-sm"
              >
                <Download className="w-4 h-4" /> Download Original Proof
              </a>
            </div>
          </div>
        </div>
      )}

      {/* ── 7. REGISTER SHOP MODAL ── */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-xl w-full max-h-[90vh] flex flex-col overflow-hidden relative shadow-2xl">
            <div className="flex justify-between items-center p-5 border-b border-gray-100 bg-gray-50">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#1557B0]/10 text-[#1557B0] flex items-center justify-center">
                  <Store className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-gray-900">Register New Shop</h3>
                  <p className="text-xs text-gray-500">Create a merchant shop under an active Silver Manager</p>
                </div>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="text-gray-400 hover:text-gray-600 p-2 rounded-full hover:bg-gray-200 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddShopSubmit} className="overflow-y-auto p-6 space-y-4">
              {shopModalError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs font-semibold text-red-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{shopModalError}</span>
                </div>
              )}

              {/* Mandatory Silver Selection */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1.5">
                  Silver Manager <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  value={newShopForm.bsm_id}
                  onChange={(e) => setNewShopForm({ ...newShopForm, bsm_id: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-white border border-gray-200 rounded-xl text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20 focus:border-[#1557B0]"
                >
                  <option value="">Select Active Silver ▼ (Mandatory)</option>
                  {activeBsms.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} (ID: {b.id}) — {b.status || 'Active'}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-gray-400 mt-1">
                  Only verified, active Silver accounts can be assigned to new retail shops.
                </p>
              </div>

              {/* Mandatory Territory Location Selection */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1.5">
                  Territory Location <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  disabled={!newShopForm.bsm_id || loadingAdminBsmLocations}
                  value={newShopForm.location_id}
                  onChange={(e) => setNewShopForm({ ...newShopForm, location_id: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-white border border-gray-200 rounded-xl text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20 focus:border-[#1557B0] disabled:bg-gray-100 disabled:text-gray-400"
                >
                  <option value="">
                    {!newShopForm.bsm_id
                      ? 'Select Silver Manager First'
                      : loadingAdminBsmLocations
                        ? 'Loading assigned territory locations...'
                        : adminBsmLocations.length === 0
                          ? 'No territory locations assigned to this Silver'
                          : 'Select Assigned Territory Location ▼ (Mandatory)'}
                  </option>
                  {adminBsmLocations.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.location_name}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-gray-400 mt-1">
                  Territory location must be authorized and assigned to the selected Silver Manager.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Shop Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Enter shop name"
                    value={newShopForm.shop_name}
                    onChange={(e) => setNewShopForm({ ...newShopForm, shop_name: e.target.value })}
                    className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Owner Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Proprietor full name"
                    value={newShopForm.owner_name}
                    onChange={(e) => setNewShopForm({ ...newShopForm, owner_name: e.target.value })}
                    className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Mobile Number <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel"
                    maxLength={10}
                    required
                    placeholder="10-digit mobile"
                    value={newShopForm.contact_no}
                    onChange={(e) => setNewShopForm({ ...newShopForm, contact_no: sanitizeMobileInput(e.target.value) })}
                    className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Security PIN (4-digit) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="password"
                    maxLength={4}
                    required
                    placeholder="e.g. 1234"
                    value={newShopForm.pin}
                    onChange={(e) => setNewShopForm({ ...newShopForm, pin: e.target.value })}
                    className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Category</label>
                <select
                  value={newShopForm.category}
                  onChange={(e) => setNewShopForm({ ...newShopForm, category: e.target.value })}
                  className="w-full px-3.5 py-2 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20"
                >
                  <option value="Gold Shop">Gold Shop</option>
                  <option value="Mobile Shop">Mobile Shop</option>
                  <option value="Clothes & Apparel">Clothes & Apparel</option>
                  <option value="Furniture Shop">Furniture Shop</option>
                  <option value="Kirana Shop">Kirana Shop</option>
                  <option value="Petrol Pump">Petrol Pump</option>
                  <option value="Two Wheeler Showroom">Two Wheeler Showroom</option>
                  <option value="Restaurant">Restaurant</option>
                  <option value="Others">Others</option>
                </select>
              </div>

              {/* ── Complete Address Section (Street Address, State, District, Taluka, Village/City, Country) ── */}
              <div className="space-y-4 pt-1">
                {/* 1. STREET ADDRESS * (Full Width) */}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Street Address <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Shop No, Building, Street"
                    value={newShopForm.address}
                    onChange={(e) => setNewShopForm({ ...newShopForm, address: e.target.value })}
                    className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20"
                  />
                </div>

                {/* 2. STATE * and 3. DISTRICT * (2 Columns) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      State <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Enter State"
                      value={newShopForm.state}
                      onChange={(e) => setNewShopForm({ ...newShopForm, state: e.target.value })}
                      className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      District <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Enter District"
                      value={newShopForm.district}
                      onChange={(e) => setNewShopForm({ ...newShopForm, district: e.target.value })}
                      className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20"
                    />
                  </div>
                </div>

                {/* 4. TALUKA/TEHSIL, 5. VILLAGE/CITY, 6. COUNTRY (3 Columns) */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {/* Taluka/Tehsil */}
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Taluka/Tehsil <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Enter Taluka/Tehsil"
                      value={newShopForm.taluka}
                      onChange={(e) => setNewShopForm({ ...newShopForm, taluka: e.target.value })}
                      className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20"
                    />
                  </div>

                  {/* Village/City */}
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Village/City <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Enter Village/City"
                      value={newShopForm.city}
                      onChange={(e) => setNewShopForm({ ...newShopForm, city: e.target.value })}
                      className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20"
                    />
                  </div>

                  {/* Country */}
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Country
                    </label>
                    <input
                      type="text"
                      readOnly
                      disabled
                      value="India"
                      className="w-full px-3.5 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm text-gray-600 cursor-not-allowed"
                    />
                  </div>
                </div>
              </div>

              {/* Event Package Selection (Authoritative DB Source) */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1.5">
                  Campaign Event Package <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  value={newShopForm.package_id}
                  onChange={(e) => setNewShopForm({ ...newShopForm, package_id: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-white border border-gray-200 rounded-xl text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20 focus:border-[#1557B0]"
                >
                  {packages.map((pkg) => {
                    const base = Number(pkg.registration_base_fee);
                    const gst = pkg.gst_applicable ? Math.round((base * Number(pkg.gst_rate || 18)) / 100) : 0;
                    const tot = base + gst;
                    return (
                      <option key={pkg.id} value={pkg.id}>
                        {pkg.name} — ₹{tot.toLocaleString('en-IN')} ({pkg.is_unlimited_coupons ? 'Unlimited' : `${pkg.coupon_count} coupons`})
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* Payment Method Selection (Enforces Global Admin Payment Settings) */}
              {(() => {
                const configMethod = (paymentSettings?.registration_payment_method || 'BOTH').toUpperCase();
                const manualAvailable = Boolean(paymentSettings?.manual_payment_available ?? (paymentSettings?.status === 'Active'));
                const isRazorpayAllowed = configMethod === 'RAZORPAY' || configMethod === 'BOTH';
                const isManualAllowed = (configMethod === 'MANUAL' || configMethod === 'BOTH') && manualAvailable;
                const isManualDisabled = configMethod === 'MANUAL' && !manualAvailable;

                if (isManualDisabled) {
                  return (
                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800">
                      <strong>Manual Payment Unavailable:</strong> Platform manual payment details are currently inactive.
                    </div>
                  );
                }

                if (isRazorpayAllowed && isManualAllowed) {
                  return (
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1.5">
                        Payment Method <span className="text-red-500">*</span>
                      </label>
                      <div className="grid grid-cols-2 gap-3">
                        <button
                          type="button"
                          onClick={() => setNewShopForm(prev => ({ ...prev, payment_method: 'RAZORPAY' }))}
                          className={`p-3 rounded-xl border text-left flex items-start gap-2.5 transition-all cursor-pointer ${newShopForm.payment_method === 'RAZORPAY'
                            ? 'border-[#1557B0] bg-blue-50/50 text-[#0B1F3A] ring-1 ring-[#1557B0]'
                            : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                            }`}
                        >
                          <CreditCard className={`w-4 h-4 mt-0.5 shrink-0 ${newShopForm.payment_method === 'RAZORPAY' ? 'text-[#1557B0]' : 'text-gray-400'}`} />
                          <div>
                            <p className="text-xs font-bold">Online Gateway</p>
                            <p className="text-[11px] text-gray-500">Instant Razorpay checkout</p>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => setNewShopForm(prev => ({ ...prev, payment_method: 'MANUAL' }))}
                          className={`p-3 rounded-xl border text-left flex items-start gap-2.5 transition-all cursor-pointer ${newShopForm.payment_method === 'MANUAL'
                            ? 'border-[#C79A3B] bg-amber-50/50 text-[#0B1F3A] ring-1 ring-[#C79A3B]'
                            : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                            }`}
                        >
                          <Building className={`w-4 h-4 mt-0.5 shrink-0 ${newShopForm.payment_method === 'MANUAL' ? 'text-[#C79A3B]' : 'text-gray-400'}`} />
                          <div>
                            <p className="text-xs font-bold">Manual / Bank Transfer</p>
                            <p className="text-[11px] text-gray-500">UTR / Receipt verification</p>
                          </div>
                        </button>
                      </div>
                    </div>
                  );
                }

                if (isRazorpayAllowed && !isManualAllowed) {
                  return (
                    <div className="p-3 bg-blue-50/60 border border-blue-200 rounded-xl flex items-center justify-between text-xs">
                      <span className="font-bold text-[#0B1F3A] flex items-center gap-2">
                        <CreditCard className="w-4 h-4 text-[#1557B0]" />
                        <span>Payment Method: Online Razorpay Gateway</span>
                      </span>
                      <Badge variant="primary" size="sm">Online</Badge>
                    </div>
                  );
                }

                if (isManualAllowed && !isRazorpayAllowed) {
                  return (
                    <div className="p-3 bg-amber-50/60 border border-amber-200 rounded-xl flex items-center justify-between text-xs">
                      <span className="font-bold text-[#0B1F3A] flex items-center gap-2">
                        <Building className="w-4 h-4 text-[#C79A3B]" />
                        <span>Payment Method: Manual Bank Transfer</span>
                      </span>
                      <Badge variant="default" size="sm">Manual</Badge>
                    </div>
                  );
                }

                return null;
              })()}

              {/* Manual Payment Details if MANUAL is selected */}
              {newShopForm.payment_method === 'MANUAL' && (
                <div className="bg-amber-50/40 border border-amber-200/80 rounded-xl p-3.5 space-y-3.5">
                  {/* View Payment Details Action Bar */}
                  <div className="p-3 bg-white border border-amber-200 rounded-xl shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[#0B1F3A]">
                        <Building className="w-4 h-4 text-[#C79A3B]" />
                        <span>Payment Method: Manual Bank Transfer</span>
                      </div>
                      <p className="text-[11px] text-gray-500">
                        View official platform bank account & QR code details.
                      </p>
                    </div>
                    <button
                      type="button"
                      id="admin-view-payment-details-btn"
                      onClick={() => setShowAdminPaymentDetailsModal(true)}
                      className="shrink-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 bg-[#0B1F3A] hover:bg-[#1557B0] text-white rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer whitespace-nowrap"
                    >
                      <QrCode className="w-3.5 h-3.5 text-[#C79A3B] shrink-0" />
                      <span>View Payment Details</span>
                    </button>
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                      UTR / Bank Reference / Transaction ID <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required={newShopForm.payment_method === 'MANUAL'}
                      maxLength={100}
                      placeholder="e.g. UTR123456789012 or IMPS Reference"
                      value={newShopForm.transaction_id}
                      onChange={(e) => setNewShopForm(prev => ({ ...prev, transaction_id: e.target.value }))}
                      className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20 bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                      Payment Receipt / Proof <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.pdf"
                      required={newShopForm.payment_method === 'MANUAL' && !newShopForm.payment_proof}
                      onChange={handleAdminProofUpload}
                      disabled={adminUploadingProof}
                      className="w-full text-xs text-gray-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-[#1557B0] file:text-white hover:file:bg-[#124690] cursor-pointer"
                    />
                    {adminUploadingProof && (
                      <p className="text-xs text-blue-600 mt-1 flex items-center gap-1">
                        <span className="w-3 h-3 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                        Uploading proof document...
                      </p>
                    )}
                    {adminProofError && (
                      <p className="text-xs text-red-600 mt-1">{adminProofError}</p>
                    )}
                    {newShopForm.payment_proof && !adminUploadingProof && (
                      <p className="text-xs text-emerald-700 mt-1 flex items-center gap-1 font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Proof uploaded successfully ({newShopForm.payment_proof.split('/').pop()})
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Authoritative Financial Breakdown */}
              {(() => {
                const pkg = packages.find((p) => p.id === Number(newShopForm.package_id)) || packages[0];
                const base = Number(pkg ? pkg.registration_base_fee : 11000);
                const gst = pkg && pkg.gst_applicable ? Math.round((base * Number(pkg.gst_rate || 18)) / 100) : 0;
                const tot = base + gst;
                const coupons = pkg ? (pkg.is_unlimited_coupons ? 'Unlimited' : `${pkg.coupon_count} coupons`) : '40 coupons';

                return (
                  <div className="bg-gray-50 border border-gray-200 rounded-xl p-3.5 space-y-2 text-xs">
                    <div className="flex justify-between items-center text-gray-600">
                      <span>Package Base Fee:</span>
                      <span className="font-semibold text-gray-900">₹{base.toLocaleString('en-IN')}.00</span>
                    </div>
                    <div className="flex justify-between items-center text-gray-600">
                      <span>GST (18%):</span>
                      <span className="font-semibold text-gray-900">₹{gst.toLocaleString('en-IN')}.00</span>
                    </div>
                    <div className="flex justify-between items-center text-gray-600">
                      <span>Coupons Allocated:</span>
                      <span className="font-semibold text-[#1557B0]">{coupons}</span>
                    </div>
                    <div className="pt-2 border-t border-gray-200 flex justify-between items-center font-bold text-sm text-[#0B1F3A]">
                      <span>Total Payable ({newShopForm.payment_method === 'MANUAL' ? 'Manual Transfer' : 'Razorpay'}):</span>
                      <span className="text-[#1557B0] font-mono">₹{tot.toLocaleString('en-IN')}.00</span>
                    </div>
                  </div>
                );
              })()}

              <div className="pt-3 border-t border-gray-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  disabled={submittingShop}
                  className="px-4 py-2 border border-gray-200 rounded-xl text-xs font-semibold text-gray-600 hover:bg-gray-50 disabled:opacity-50 inline-flex items-center justify-center whitespace-nowrap shrink-0"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={pauseOperations || submittingShop || !newShopForm.bsm_id || (newShopForm.payment_method === 'MANUAL' && (!newShopForm.transaction_id || !newShopForm.payment_proof || adminUploadingProof))}
                  className="px-5 py-2.5 bg-[#1557B0] text-white rounded-xl text-xs font-bold hover:bg-[#124690] transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-2 shadow-xs cursor-pointer whitespace-nowrap shrink-0"
                >
                  {pauseOperations ? (
                    <span>Registrations Temporarily Paused</span>
                  ) : submittingShop ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin shrink-0" />
                      <span>
                        {newShopForm.payment_method === 'MANUAL'
                          ? 'Submitting Registration...'
                          : adminPaymentStep === 'creating_order'
                            ? 'Creating Payment Order...'
                            : adminPaymentStep === 'verifying'
                              ? 'Verifying Payment...'
                              : 'Processing...'}
                      </span>
                    </>
                  ) : (
                    <span>
                      {(() => {
                        const pkg = packages.find((p) => p.id === Number(newShopForm.package_id)) || packages[0];
                        const base = Number(pkg ? pkg.registration_base_fee : 11000);
                        const gst = pkg && pkg.gst_applicable ? Math.round((base * Number(pkg.gst_rate || 18)) / 100) : 0;
                        const tot = base + gst;
                        return newShopForm.payment_method === 'MANUAL'
                          ? `Submit Registration (₹${tot.toLocaleString('en-IN')})`
                          : `Proceed to Payment (₹${tot.toLocaleString('en-IN')})`;
                      })()}
                    </span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── 5. MANUAL PAYMENT REVIEW MODAL ── */}
      {reviewModalRetailer && (
        <ManualPaymentReviewModal
          isOpen={Boolean(reviewModalRetailer)}
          onClose={() => setReviewModalRetailer(null)}
          retailer={reviewModalRetailer}
          reviewerRole="ADMIN"
          onApprove={handleAdminApprovePayment}
          onReject={handleAdminRejectPayment}
          onSuccess={() => {
            fetchRetailers(selectedBsm);
            setReviewModalRetailer(null);
          }}
        />
      )}

      {/* Manual Payment Details Modal */}
      <ManualPaymentDetailsModal
        isOpen={showAdminPaymentDetailsModal}
        onClose={() => setShowAdminPaymentDetailsModal(false)}
        settings={paymentSettings}
      />
    </div>
  );
}

export default AdminRetailers;
