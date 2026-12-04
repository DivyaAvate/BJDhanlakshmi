import React, { useState, useEffect, useCallback } from 'react';
import { exportToExcel, buildExportFilename } from '../../utils/excelExport';
import { AdminExcelExportButton } from '../../components/admin/AdminExcelExportButton';
import { levelLabel } from '../../utils/levelLabels';
import {
  CreditCard,
  Building,
  AlertCircle,
  Upload,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Save,
  Check,
  Sliders,
  Eye,
  EyeOff,
  Info,
  Lock,
  Trash2,
  ArrowLeft,
  AlertTriangle,
  Key,
  FileText,
  ChevronRight,
  User,
  Phone,
  Layers,
  Settings,
  Plus,
  Search
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell
} from '../../components/ui/Table';
import {
  hierarchyService,
  ZsmPaymentSettingsItem,
  ZsmPaymentMode,
  ZsmPaymentConfigStatus
} from '../../services/hierarchyService';

export function PaymentSettingsTab() {
  // Navigation / Tab State
  // 'all': All ZSMs overview table
  // 'platform': Global system fallback settings
  const [activeViewTab, setActiveViewTab] = useState<'all' | 'platform'>(() => {
    const params = new URLSearchParams(window.location.search);
    const zsmParam = params.get('zsm_id');
    if (zsmParam === 'platform') return 'platform';
    return 'all';
  });

  // ZSM List State
  const [zsmList, setZsmList] = useState<ZsmPaymentSettingsItem[]>([]);
  const [loadingZsms, setLoadingZsms] = useState<boolean>(true);
  const [zsmListError, setZsmListError] = useState<string | null>(null);

  // Redesigned Diamond Payment Settings Modal States
  const [showConfigurePickerModal, setShowConfigurePickerModal] = useState<boolean>(false);
  const [diamondSearchQuery, setDiamondSearchQuery] = useState<string>('');
  const [modalEditingZsm, setModalEditingZsm] = useState<ZsmPaymentSettingsItem | null>(null);
  const [modalLoadingDetails, setModalLoadingDetails] = useState<boolean>(false);
  const [modalSaving, setModalSaving] = useState<boolean>(false);
  const [modalSuccessMsg, setModalSuccessMsg] = useState<string | null>(null);
  const [modalErrorMsg, setModalErrorMsg] = useState<string | null>(null);
  const [modalUploadingQr, setModalUploadingQr] = useState<boolean>(false);
  const [modalQrError, setModalQrError] = useState<string | null>(null);
  const [modalShowRemoveQrConfirm, setModalShowRemoveQrConfirm] = useState<boolean>(false);

  const [modalForm, setModalForm] = useState({
    payment_mode: 'BOTH' as ZsmPaymentMode,
    manual_payment_enabled: true,
    qr_display_enabled: true,
    show_upi_id: true,
    qr_image_path: null as string | null,
    upi_id: '',
    upi_uri: '',
    account_holder_name: '',
    bank_name: '',
    account_number: '',
    ifsc_code: '',
    branch_name: '',
    account_type: 'Current' as string,
    manual_payment_instructions: '',
    razorpay_enabled: true
  });
  const [showRemoveQrModal, setShowRemoveQrModal] = useState<boolean>(false);
  const [confirmDisableModal, setConfirmDisableModal] = useState<{
    isOpen: boolean;
    mode: 'MANUAL' | 'RAZORPAY' | 'ALL' | null;
    action: () => void;
  }>({
    isOpen: false,
    mode: null,
    action: () => { }
  });

  // ══════════════════════════════════════════════════════════════════════════
  // GLOBAL PLATFORM FALLBACK SETTINGS STATE (PRESERVED)
  // ══════════════════════════════════════════════════════════════════════════
  const [loadingPlatform, setLoadingPlatform] = useState(false);
  const [platformError, setPlatformError] = useState<string | null>(null);
  const [activePlatformMethod, setActivePlatformMethod] = useState<'RAZORPAY' | 'MANUAL' | 'BOTH'>('BOTH');
  const [selectedPlatformMethod, setSelectedPlatformMethod] = useState<'RAZORPAY' | 'MANUAL' | 'BOTH'>('BOTH');
  const [savingPlatformMethod, setSavingPlatformMethod] = useState(false);
  const [platformMethodSuccessMsg, setPlatformMethodSuccessMsg] = useState<string | null>(null);

  const [showPlatformQrCode, setShowPlatformQrCode] = useState(true);
  const [showPlatformUpiId, setShowPlatformUpiId] = useState(true);
  const [savedPlatformShowQrCode, setSavedPlatformShowQrCode] = useState(true);
  const [savedPlatformShowUpiId, setSavedPlatformShowUpiId] = useState(true);
  const [savingPlatformVisibility, setSavingPlatformVisibility] = useState(false);
  const [platformVisibilitySuccessMsg, setPlatformVisibilitySuccessMsg] = useState<string | null>(null);
  const [platformVisibilityErrorMsg, setPlatformVisibilityErrorMsg] = useState<string | null>(null);

  const [platformManualForm, setPlatformManualForm] = useState({
    beneficiary_name: '',
    bank_name: '',
    branch_name: '',
    account_number: '',
    ifsc_code: '',
    upi_id: '',
    upi_uri: '',
    qr_code_path: '' as string | null,
    status: 'Active' as 'Active' | 'Inactive'
  });
  const [savingPlatformManual, setSavingPlatformManual] = useState(false);
  const [platformManualSuccessMsg, setPlatformManualSuccessMsg] = useState<string | null>(null);
  const [platformManualErrorMsg, setPlatformManualErrorMsg] = useState<string | null>(null);
  const [uploadingPlatformQr, setUploadingPlatformQr] = useState(false);
  const [platformQrUploadError, setPlatformQrUploadError] = useState<string | null>(null);

  const getAdminToken = () => {
    return (
      sessionStorage.getItem('admin_token') ||
      localStorage.getItem('token') ||
      localStorage.getItem('adminToken') ||
      sessionStorage.getItem('admin')
    );
  };

  const [exportingPaymentExcel, setExportingPaymentExcel] = useState(false);

  const handleExportPaymentSettingsExcel = async () => {
    if (zsmList.length === 0) {
      alert('No Diamond payment settings to export.');
      return;
    }
    setExportingPaymentExcel(true);
    try {
      const filename = buildExportFilename('Diamond_Payment_Settings');

      const rows = zsmList.map((z, idx) => [
        idx + 1,
        z.zsm_id,
        z.zsm_name || '—',
        z.zsm_phone || '—',
        z.zsm_email || '—',
        z.payment_mode || 'MANUAL',
        z.manual_payment_enabled ? 'Enabled' : 'Disabled',
        z.bank_name || '—',
        z.account_number ? String(z.account_number) : '—',
        z.ifsc_code || '—',
        z.upi_id || '—',
        z.qr_display_enabled ? 'Active' : 'Inactive',
        z.razorpay_enabled ? 'Active' : 'Inactive',
        (z as any).config_status || 'CONFIGURED'
      ]);

      await exportToExcel({
        filename,
        sheetName: 'Payment Settings',
        title: 'B.J. DHANLAKSHMI MAHAEVENTS — DIAMOND PAYMENT CONFIGURATIONS',
        subtitle: 'Total Diamond Territories: ' + zsmList.length + ' | Authoritative Channel Status',
        columns: [
          { header: '#', width: 8, align: 'center' },
          { header: 'Diamond ID', width: 14, align: 'center' },
          { header: 'Diamond Name', width: 24 },
          { header: 'Mobile Number', width: 16, align: 'center' },
          { header: 'Email Address', width: 26 },
          { header: 'Payment Mode', width: 16, align: 'center' },
          { header: 'Manual Payment', width: 16, align: 'center' },
          { header: 'Bank Name', width: 22 },
          { header: 'Account Number', width: 22, align: 'center' },
          { header: 'IFSC Code', width: 16, align: 'center' },
          { header: 'UPI ID', width: 24 },
          { header: 'QR Code', width: 14, align: 'center' },
          { header: 'Razorpay Gateway', width: 18, align: 'center' },
          { header: 'Configuration Status', width: 20, align: 'center' }
        ],
        rows
      });
    } catch (err: any) {
      alert(err.message || 'Failed to export payment settings to Excel');
    } finally {
      setExportingPaymentExcel(false);
    }
  };

  const parseJsonResponse = async (res: Response, context: string) => {
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      const text = await res.text();
      if (text.includes('<!doctype') || text.includes('<html')) {
        throw new Error(
          `Configuration API (${context}) returned HTML instead of JSON (HTTP ${res.status}). Ensure the backend server is restarted and route is registered.`
        );
      }
      throw new Error(
        `Unexpected non-JSON response from ${context} (HTTP ${res.status}): ${text.slice(0, 150)}`
      );
    }
    const data = await res.json();
    if (!res.ok) {
      if (res.status === 401) {
        throw new Error('Unauthorized: Admin session expired or missing token. Please log in again.');
      }
      if (res.status === 403) {
        throw new Error('Forbidden: Admin authorization required to access payment settings.');
      }
      throw new Error(data.error || data.message || `Request failed with HTTP ${res.status}`);
    }
    return data;
  };

  // ──────────────────────────────────────────────────────────────────────────
  // ZSM LIST FETCH
  // ──────────────────────────────────────────────────────────────────────────
  const fetchZsmList = useCallback(async () => {
    setLoadingZsms(true);
    setZsmListError(null);
    try {
      const res = await hierarchyService.getZsmPaymentSettingsList();
      const rawList = res.data?.settings || (res.data as any)?.zsms || (res.data as any)?.items || [];
      if (res.success && Array.isArray(rawList)) {
        setZsmList(rawList);
      } else {
        throw new Error(res.message || `Failed to fetch ${levelLabel('ZSM')} payment configurations`);
      }
    } catch (err: any) {
      console.error('Failed to load ZSM payment list:', err);
      setZsmListError(err.message || `Error loading ${levelLabel('ZSM')} payment list`);
    } finally {
      setLoadingZsms(false);
    }
  }, []);


  // ──────────────────────────────────────────────────────────────────────────
  // PLATFORM FALLBACK SETTINGS FETCH
  // ──────────────────────────────────────────────────────────────────────────
  const fetchPlatformSettings = useCallback(async () => {
    setLoadingPlatform(true);
    setPlatformError(null);
    try {
      const token = getAdminToken();
      const res = await fetch('/api/admin/payment-settings', {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });

      const data = await parseJsonResponse(res, 'GET /api/admin/payment-settings');
      if (data.success) {
        const s = data.settings || data;
        const method = (s.registration_payment_method || 'BOTH').toUpperCase() as 'RAZORPAY' | 'MANUAL' | 'BOTH';
        setActivePlatformMethod(method);
        setSelectedPlatformMethod(method);

        const qrVis = s.show_qr_code !== false;
        const upiVis = s.show_upi_id !== false;
        setShowPlatformQrCode(qrVis);
        setSavedPlatformShowQrCode(qrVis);
        setShowPlatformUpiId(upiVis);
        setSavedPlatformShowUpiId(upiVis);

        setPlatformManualForm({
          beneficiary_name: s.beneficiary_name || '',
          bank_name: s.bank_name || '',
          branch_name: s.branch_name || s.branch || '',
          account_number: s.account_number || '',
          ifsc_code: s.ifsc_code || '',
          upi_id: s.upi_id || '',
          upi_uri: s.upi_uri || s.qr_code_string || '',
          qr_code_path: s.qr_code_path || s.qr_code_url || null,
          status: s.status === 'Inactive' ? 'Inactive' : 'Active'
        });
      }
    } catch (err: any) {
      console.error('Error fetching admin platform settings:', err);
      setPlatformError(err.message || 'Network error fetching platform fallback settings');
    } finally {
      setLoadingPlatform(false);
    }
  }, []);

  // Initialize and respond to query param changes
  useEffect(() => {
    fetchZsmList();
  }, [fetchZsmList]);

  // When accessed with a specific Diamond ID in query parameters (e.g. from ZSM/Diamond management page),
  // automatically open the Configure Diamond Payment Settings modal for that Diamond
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const zsmParam = params.get('zsm_id');
    if (zsmParam && zsmParam !== 'all' && zsmParam !== 'platform' && zsmList.length > 0) {
      const match = zsmList.find((z) => String(z.zsm_id) === String(zsmParam));
      if (match) {
        handleOpenConfigureDiamond(match);
      }
    } else if (zsmParam === 'platform') {
      setActiveViewTab('platform');
      fetchPlatformSettings();
    }
  }, [zsmList, fetchPlatformSettings]);

  // Handle Switching View Tabs
  const handleSelectTab = (tab: 'all' | 'platform') => {
    setActiveViewTab(tab);
    const newParams = new URLSearchParams(window.location.search);
    if (tab === 'platform') {
      newParams.set('zsm_id', 'platform');
      fetchPlatformSettings();
    } else {
      newParams.delete('zsm_id');
    }
    const qs = newParams.toString() ? `?${newParams.toString()}` : window.location.pathname;
    window.history.replaceState({}, '', qs);
  };

  // Total count for overview tab header
  const totalZsms = zsmList.length;

  // Helpers for Redesigned Diamond Payment Settings
  const getDiamondDisplayName = (z: { zsm_id: number | string; zsm_name?: string }) => {
    const idStr = String(z.zsm_id);
    const name = (z.zsm_name || '').trim();
    if (!name || name === idStr) return `Diamond #${idStr}`;
    if (name.toLowerCase().includes(`#${idStr}`)) {
      return name;
    }
    return `${name} (#${idStr})`;
  };

  const getPaymentMethodDisplay = (mode?: string | null) => {
    const m = (mode || '').toUpperCase();
    if (m === 'MANUAL') return 'Manual';
    if (m === 'RAZORPAY') return 'Razorpay';
    if (m === 'BOTH') return 'Both';
    return 'None';
  };

  const isDiamondConfigured = (z: { configuration_status?: string }) => {
    return z.configuration_status === 'Configured';
  };

  const filteredZsms = zsmList.filter((z) => {
    if (!diamondSearchQuery.trim()) return true;
    const q = diamondSearchQuery.toLowerCase().trim();
    return (
      String(z.zsm_id).includes(q) ||
      (z.zsm_name && z.zsm_name.toLowerCase().includes(q)) ||
      (z.zsm_full_name && z.zsm_full_name.toLowerCase().includes(q)) ||
      (z.zsm_phone && z.zsm_phone.includes(q)) ||
      (z.configuration_status && z.configuration_status.toLowerCase().includes(q))
    );
  });

  const handleOpenConfigureDiamond = async (diamond: ZsmPaymentSettingsItem) => {
    setModalEditingZsm(diamond);
    setModalSuccessMsg(null);
    setModalErrorMsg(null);
    setModalQrError(null);
    setModalShowRemoveQrConfirm(false);
    setShowConfigurePickerModal(true);

    const initialMode = diamond.payment_mode || 'NONE';
    setModalForm({
      payment_mode: initialMode,
      manual_payment_enabled: diamond.manual_payment_enabled !== undefined ? Boolean(diamond.manual_payment_enabled) : (initialMode === 'MANUAL' || initialMode === 'BOTH'),
      qr_display_enabled: diamond.qr_display_enabled !== undefined ? Boolean(diamond.qr_display_enabled) : true,
      show_upi_id: diamond.show_upi_id !== false,
      qr_image_path: diamond.qr_image_path || (diamond as any).qr_code_path || null,
      upi_id: diamond.upi_id || '',
      upi_uri: diamond.upi_uri || '',
      account_holder_name: diamond.account_holder_name || diamond.beneficiary_name || '',
      bank_name: diamond.bank_name || '',
      account_number: diamond.account_number || '',
      ifsc_code: diamond.ifsc_code || '',
      branch_name: diamond.branch_name || '',
      account_type: diamond.account_type || 'Current',
      manual_payment_instructions: diamond.manual_payment_instructions || (diamond as any).payment_instructions || '',
      razorpay_enabled: diamond.razorpay_enabled !== undefined ? Boolean(diamond.razorpay_enabled) : (initialMode === 'RAZORPAY' || initialMode === 'BOTH')
    });

    setModalLoadingDetails(true);
    try {
      const res = await hierarchyService.getZsmPaymentSettings(diamond.zsm_id);
      const s = res.data?.settings || (res.data as any)?.zsm;
      if (res.success && s) {
        setModalEditingZsm(s);
        const sMode = s.payment_mode || 'NONE';
        setModalForm({
          payment_mode: sMode,
          manual_payment_enabled: s.manual_payment_enabled !== undefined ? Boolean(s.manual_payment_enabled) : (sMode === 'MANUAL' || sMode === 'BOTH'),
          qr_display_enabled: s.qr_display_enabled !== undefined ? Boolean(s.qr_display_enabled) : true,
          show_upi_id: s.show_upi_id !== false,
          qr_image_path: s.qr_image_path || s.qr_code_path || null,
          upi_id: s.upi_id || '',
          upi_uri: s.upi_uri || '',
          account_holder_name: s.account_holder_name || s.beneficiary_name || '',
          bank_name: s.bank_name || '',
          account_number: s.account_number || '',
          ifsc_code: s.ifsc_code || '',
          branch_name: s.branch_name || '',
          account_type: s.account_type || 'Current',
          manual_payment_instructions: s.manual_payment_instructions || (s as any).payment_instructions || '',
          razorpay_enabled: s.razorpay_enabled !== undefined ? Boolean(s.razorpay_enabled) : (sMode === 'RAZORPAY' || sMode === 'BOTH')
        });
      }
    } catch (err: any) {
      console.warn('Could not fetch detailed ZSM settings, using list data:', err);
    } finally {
      setModalLoadingDetails(false);
    }
  };

  const handleCloseConfigureModal = () => {
    setShowConfigurePickerModal(false);
    setModalEditingZsm(null);
    setModalSuccessMsg(null);
    setModalErrorMsg(null);
    setModalQrError(null);
    setModalShowRemoveQrConfirm(false);
    setDiamondSearchQuery('');
    const newParams = new URLSearchParams(window.location.search);
    if (activeViewTab === 'all') {
      newParams.delete('zsm_id');
    } else {
      newParams.set('zsm_id', 'platform');
    }
    const qs = newParams.toString() ? `?${newParams.toString()}` : window.location.pathname;
    window.history.replaceState({}, '', qs);
  };

  const handleCancelModalEdit = () => {
    setModalEditingZsm(null);
    setModalSuccessMsg(null);
    setModalErrorMsg(null);
    setModalQrError(null);
    setModalShowRemoveQrConfirm(false);
  };

  const handleModalQrUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !modalEditingZsm) return;

    setModalQrError(null);
    if (file.size > 5 * 1024 * 1024) {
      setModalQrError('QR image size exceeds 5MB limit.');
      return;
    }

    const validExts = ['.png', '.jpg', '.jpeg', '.webp'];
    const ext = '.' + file.name.split('.').pop()?.toLowerCase();
    if (!validExts.includes(ext)) {
      setModalQrError('Invalid format. Please upload a PNG, JPG, or WEBP image.');
      return;
    }

    setModalUploadingQr(true);
    try {
      const res = await hierarchyService.uploadZsmQrCode(modalEditingZsm.zsm_id, file);
      if (!res.success || !res.data?.url) {
        throw new Error(res.message || 'Failed to upload QR image');
      }

      setModalForm(prev => ({ ...prev, qr_image_path: res.data.url }));
      fetchZsmList();
    } catch (err: any) {
      setModalQrError(err.message || 'Upload failed');
    } finally {
      setModalUploadingQr(false);
    }
  };

  const handleModalConfirmRemoveQr = async () => {
    if (!modalEditingZsm) return;
    try {
      const res = await hierarchyService.removeZsmQrCode(modalEditingZsm.zsm_id);
      if (!res.success) {
        throw new Error(res.message || 'Failed to remove QR code');
      }
      setModalForm(prev => ({ ...prev, qr_image_path: null }));
      setModalShowRemoveQrConfirm(false);
      fetchZsmList();
    } catch (err: any) {
      setModalQrError(err.message || 'Failed to remove QR image');
      setModalShowRemoveQrConfirm(false);
    }
  };

  const handleModalSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!modalEditingZsm) return;

    setModalErrorMsg(null);
    setModalSuccessMsg(null);

    const mode = modalForm.payment_mode;
    const manualActive = (mode === 'MANUAL' || mode === 'BOTH') && modalForm.manual_payment_enabled;

    if (mode === 'MANUAL' && !modalForm.manual_payment_enabled) {
      setModalErrorMsg('Payment method is set to "Manual", but manual payment is toggled off.');
      return;
    }

    if (manualActive) {
      if (!modalForm.account_holder_name.trim()) {
        setModalErrorMsg('Beneficiary / Account Holder Name is required for Manual Payment.');
        return;
      }
      if (!modalForm.bank_name.trim()) {
        setModalErrorMsg('Bank Name is required for Manual Payment.');
        return;
      }
      if (!modalForm.account_number.trim() || !/^[A-Za-z0-9]+$/.test(modalForm.account_number.trim())) {
        setModalErrorMsg('Valid Account Number is required.');
        return;
      }
      const cleanIfsc = modalForm.ifsc_code.trim().toUpperCase();
      if (!cleanIfsc || !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(cleanIfsc)) {
        setModalErrorMsg('Valid 11-character Indian IFSC code is required (e.g., IOBA0001986).');
        return;
      }
      if (!modalForm.upi_id.trim() || !/^[\w.\-_]{2,256}@[a-zA-Z]{2,64}$/.test(modalForm.upi_id.trim())) {
        setModalErrorMsg('Valid UPI ID is required (e.g., merchant@bank).');
        return;
      }
    }

    setModalSaving(true);
    try {
      const payload: any = {
        payment_mode: modalForm.payment_mode,
        manual_payment_enabled: modalForm.manual_payment_enabled,
        qr_display_enabled: modalForm.qr_display_enabled,
        show_upi_id: modalForm.show_upi_id,
        upi_id: modalForm.upi_id.trim(),
        upi_uri: modalForm.upi_uri.trim() || null,
        account_holder_name: modalForm.account_holder_name.trim(),
        beneficiary_name: modalForm.account_holder_name.trim(),
        bank_name: modalForm.bank_name.trim(),
        account_number: modalForm.account_number.trim(),
        ifsc_code: modalForm.ifsc_code.trim().toUpperCase(),
        branch_name: modalForm.branch_name.trim(),
        account_type: modalForm.account_type,
        manual_payment_instructions: modalForm.manual_payment_instructions.trim(),
        razorpay_enabled: modalForm.payment_mode === 'RAZORPAY' || modalForm.payment_mode === 'BOTH',
        qr_image_path: modalForm.qr_image_path
      };

      const res = await hierarchyService.updateZsmPaymentSettings(modalEditingZsm.zsm_id, payload);
      if (!res.success) {
        throw new Error(res.message || 'Failed to save Diamond payment settings');
      }

      setModalSuccessMsg(`Payment settings for Diamond #${modalEditingZsm.zsm_id} saved successfully!`);

      // Refresh list to update status badges
      await fetchZsmList();
      const updatedItem = (res as any).settings || (res as any).data?.settings;
      if (updatedItem) {
        setModalEditingZsm(prev => prev ? ({ ...prev, ...updatedItem }) : null);
      }
    } catch (err: any) {
      setModalErrorMsg(err.message || 'Failed to save Diamond payment settings');
    } finally {
      setModalSaving(false);
    }
  };

  // ──────────────────────────────────────────────────────────────────────────
  // PLATFORM ACTIONS (PRESERVED)
  // ──────────────────────────────────────────────────────────────────────────
  const handleSavePlatformMethod = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPlatformMethod(true);
    setPlatformMethodSuccessMsg(null);
    setPlatformError(null);
    try {
      const token = getAdminToken();
      const res = await fetch('/api/admin/payment-settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ registration_payment_method: selectedPlatformMethod })
      });
      const data = await parseJsonResponse(res, 'PUT /api/admin/payment-settings');
      if (!data.success) throw new Error(data.error || 'Failed to update platform method');
      setActivePlatformMethod(selectedPlatformMethod);
      setPlatformMethodSuccessMsg(`Platform fallback method updated to: ${selectedPlatformMethod}`);
      setTimeout(() => setPlatformMethodSuccessMsg(null), 4000);
    } catch (err: any) {
      setPlatformError(err.message || 'Error updating platform payment method');
    } finally {
      setSavingPlatformMethod(false);
    }
  };

  const handleSavePlatformVisibility = async (newQr: boolean, newUpi: boolean) => {
    setSavingPlatformVisibility(true);
    setPlatformVisibilitySuccessMsg(null);
    setPlatformVisibilityErrorMsg(null);
    try {
      const token = getAdminToken();
      const res = await fetch('/api/admin/payment-settings/visibility', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ show_qr_code: newQr, show_upi_id: newUpi })
      });
      const data = await parseJsonResponse(res, 'PUT /api/admin/payment-settings/visibility');
      if (!data.success) throw new Error(data.error || 'Failed to update visibility settings');
      setShowPlatformQrCode(newQr);
      setSavedPlatformShowQrCode(newQr);
      setShowPlatformUpiId(newUpi);
      setSavedPlatformShowUpiId(newUpi);
      setPlatformVisibilitySuccessMsg('Platform fallback visibility settings updated successfully!');
      setTimeout(() => setPlatformVisibilitySuccessMsg(null), 4000);
    } catch (err: any) {
      setPlatformVisibilityErrorMsg(err.message || 'Error updating visibility');
    } finally {
      setSavingPlatformVisibility(false);
    }
  };

  const handleSavePlatformManual = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPlatformManual(true);
    setPlatformManualSuccessMsg(null);
    setPlatformManualErrorMsg(null);
    try {
      const token = getAdminToken();
      const res = await fetch('/api/admin/payment-settings/manual', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          beneficiary_name: platformManualForm.beneficiary_name.trim(),
          bank_name: platformManualForm.bank_name.trim(),
          branch_name: platformManualForm.branch_name.trim(),
          account_number: platformManualForm.account_number.trim(),
          ifsc_code: platformManualForm.ifsc_code.trim().toUpperCase(),
          upi_id: platformManualForm.upi_id.trim(),
          upi_uri: platformManualForm.upi_uri.trim() || null,
          qr_code_path: platformManualForm.qr_code_path,
          show_qr_code: showPlatformQrCode,
          show_upi_id: showPlatformUpiId,
          status: platformManualForm.status
        })
      });
      const data = await parseJsonResponse(res, 'PUT /api/admin/payment-settings/manual');
      if (!data.success) throw new Error(data.error || 'Failed to update platform manual details');
      setPlatformManualSuccessMsg('Platform fallback manual details saved successfully!');
      setTimeout(() => setPlatformManualSuccessMsg(null), 4000);
    } catch (err: any) {
      setPlatformManualErrorMsg(err.message || 'Error saving platform details');
    } finally {
      setSavingPlatformManual(false);
    }
  };

  const handlePlatformQrUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPlatformQrUploadError(null);
    if (file.size > 5 * 1024 * 1024) {
      setPlatformQrUploadError('QR image size exceeds 5MB limit.');
      return;
    }
    setUploadingPlatformQr(true);
    try {
      const token = getAdminToken();
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/admin/payment-settings/upload-qr', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData
      });
      const data = await parseJsonResponse(res, 'POST /api/admin/payment-settings/upload-qr');
      if (!data.success || !data.url) throw new Error(data.error || 'Failed to upload QR code');
      setPlatformManualForm(prev => ({ ...prev, qr_code_path: data.url }));
    } catch (err: any) {
      setPlatformQrUploadError(err.message || 'Failed to upload QR image');
    } finally {
      setUploadingPlatformQr(false);
    }
  };

  // ══════════════════════════════════════════════════════════════════════════
  // RENDER
  // ══════════════════════════════════════════════════════════════════════════
  return (
    <div className="space-y-6 max-w-6xl">
      {/* ── TOP HEADER & ACTIONS BAR ── */}
      <div className="bg-[#0B1F3A] text-white p-4 sm:p-5 md:px-6 md:py-5 rounded-2xl border border-[#162B4D] shadow-sm flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 md:gap-6">
        {/* Left: Settings Icon, Title & Description */}
        <div className="flex items-start gap-3 sm:gap-3.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#12305A] border border-[#234273] flex items-center justify-center text-[#C79A3B] shrink-0 mt-0.5">
            <Sliders className="w-5 h-5" />
          </div>
          <div className="space-y-1 min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-white tracking-tight leading-snug">
              {levelLabel('ZSM')} Payment Settings
            </h2>
            <p className="text-xs text-neutral-300 leading-relaxed max-w-xl">
              Configure independent payment modes, UPI/bank accounts, QR codes, and Razorpay credentials for each Diamond territory.
            </p>
          </div>
        </div>

        {/* Right: Action Buttons (Add Configuration + Reload) */}
        <div className="flex items-center gap-2.5 sm:gap-3 w-full md:w-auto shrink-0 justify-stretch md:justify-end">
          <button
            type="button"
            onClick={() => {
              setDiamondSearchQuery('');
              setModalEditingZsm(null);
              setModalSuccessMsg(null);
              setModalErrorMsg(null);
              setShowConfigurePickerModal(true);
            }}
            className="flex-1 md:flex-initial h-10 px-3 sm:px-5 bg-gradient-to-r from-[#C79A3B] to-[#E5B558] hover:from-[#B88A2F] hover:to-[#D4A548] text-[#0B1F3A] font-bold text-[10.5px] sm:text-xs rounded-xl shadow-sm hover:shadow transition-all inline-flex items-center justify-center gap-1.5 cursor-pointer leading-tight whitespace-normal sm:whitespace-nowrap active:scale-[0.98] shrink-0"
            title="Configure Payment Settings for an Authorized Diamond"
          >
            <Plus className="w-4 h-4 text-[#0B1F3A] stroke-[2.5]" />
            <span>Add Configuration / Payment Settings</span>
          </button>

          <button
            type="button"
            onClick={() => {
              fetchZsmList();
              if (activeViewTab === 'platform') {
                fetchPlatformSettings();
              }
            }}
            title="Reload settings"
            className="w-10 h-10 rounded-xl bg-[#12305A] hover:bg-[#183E73] active:bg-[#0E2445] border border-[#234273] text-white transition-all flex items-center justify-center cursor-pointer shrink-0 shadow-xs"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Directory Fetch Error Banner */}
      {zsmListError && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl flex items-start justify-between gap-3 text-xs text-rose-900 animate-fade-in">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Error Loading Diamond Payment Directory</p>
              <p className="mt-0.5 text-rose-700">{zsmListError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => fetchZsmList()}
            className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold text-xs transition-colors cursor-pointer shrink-0 shadow-xs"
          >
            Retry
          </button>
        </div>
      )}

      {/* ── TAB NAVIGATION BUTTONS ── */}
      <div className="flex items-center gap-2 border-b border-[#DDE2E8] pb-3 flex-wrap">
        <button
          type="button"
          onClick={() => handleSelectTab('all')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-2 ${activeViewTab === 'all'
            ? 'bg-[#0B1F3A] text-white shadow-xs'
            : 'bg-white text-gray-700 hover:bg-gray-100 border border-gray-200'
            }`}
        >
          <Layers className="w-3.5 h-3.5 text-[#C79A3B]" />
          <span>All Diamonds Overview ({totalZsms})</span>
        </button>

        <button
          type="button"
          onClick={() => handleSelectTab('platform')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-2 ${activeViewTab === 'platform'
            ? 'bg-[#0B1F3A] text-white shadow-xs'
            : 'bg-white text-gray-700 hover:bg-gray-100 border border-gray-200'
            }`}
        >
          <Settings className="w-3.5 h-3.5 text-gray-500" />
          <span>Platform Fallback Defaults</span>
        </button>
      </div>

      {/* ══════════════════════════════════════════════════════════════════════ */}
      {/* VIEW 1: ALL ZSMs OVERVIEW TABLE */}
      {/* ══════════════════════════════════════════════════════════════════════ */}
      {activeViewTab === 'all' && (
        <div className="space-y-6 animate-fade-in">
          {/* Table Card */}
          <Card className="overflow-hidden border border-[#DDE2E8]">
            <CardHeader className="bg-[#F7F8FA] border-b border-[#EEF1F4] flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-4">
              <div>
                <CardTitle>Diamond Payment Configuration Directory</CardTitle>
                <CardDescription>
                  Live configuration status and independent payment channels across all Diamond territories.
                </CardDescription>
              </div>
              <AdminExcelExportButton
                onClick={handleExportPaymentSettingsExcel}
                loading={exportingPaymentExcel}
                disabled={zsmList.length === 0}
                size="sm"
              />
              {/* <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setDiamondSearchQuery('');
                    setModalSelectedZsmId(zsmList.length > 0 ? String(zsmList[0].zsm_id) : '');
                    setShowConfigurePickerModal(true);
                  }}
                  className="px-3.5 py-1.5 bg-[#1557B0] hover:bg-[#0F4591] text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap active:scale-[0.98]"
                >
                  <Plus className="w-3.5 h-3.5 text-[#C79A3B] stroke-[3]" />
                  <span>+ Configure Payment Settings</span>
                </button>
                <Badge variant="neutral" size="sm">
                  {totalZsms} Registered Diamond{totalZsms === 1 ? '' : 's'}
                </Badge>
              </div> */}
            </CardHeader>

            <CardContent className="p-0">
              {loadingZsms ? (
                <div className="p-12 text-center space-y-3">
                  <div className="w-8 h-8 border-3 border-[#1557B0] border-t-transparent rounded-full animate-spin mx-auto" />
                  <p className="text-xs font-semibold text-gray-500">Loading Diamond payment directory...</p>
                </div>
              ) : zsmList.length === 0 ? (
                <div className="p-12 text-center space-y-4">
                  <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto text-xl font-bold">
                    💎
                  </div>
                  <div className="max-w-md mx-auto space-y-1">
                    <h4 className="text-sm font-bold text-[#0B1F3A]">No Diamond Territories Found</h4>
                    <p className="text-xs text-gray-500 leading-relaxed">
                      Payment settings are configured independently for each authorized {levelLabel('ZSM')} territory. Currently no {levelLabel('ZSM')} accounts are registered in the hierarchy database.
                    </p>
                  </div>
                  <div>
                    <a
                      href="/admin/hierarchy/zsms"
                      className="inline-flex items-center gap-2 px-4 py-2 bg-[#1557B0] hover:bg-[#0F4591] text-white rounded-xl text-xs font-bold transition-colors shadow-xs"
                    >
                      <span>Navigate to Diamond Management</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-1/2 min-w-[260px]">Diamond Territory</TableHead>
                      {/* Temporarily hidden columns:
                      <TableHead>Configuration Status</TableHead>
                      */}
                      <TableHead className="w-1/3 min-w-[180px]">Payment Mode</TableHead>
                      {/* Temporarily hidden columns:
                      <TableHead>Manual Details</TableHead>
                      <TableHead>QR Scanner</TableHead>
                      <TableHead>Razorpay Gateway</TableHead>
                      */}
                      <TableHead className="text-right w-36 pr-6">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {zsmList.map((z) => {
                      /* Temporarily unused status badge calculation:
                      const badgeVariant =
                        z.configuration_status === 'Configured'
                          ? 'success'
                          : z.configuration_status === 'Partially Configured'
                            ? 'warning'
                            : 'error';
                      */

                      return (
                        <TableRow key={z.zsm_id} className="hover:bg-blue-50/20">
                          {/* Diamond Info */}
                          <TableCell>
                            <div className="flex items-center gap-2.5">
                              <div className="w-7 h-7 rounded-lg bg-[#1557B0]/10 text-[#1557B0] font-black text-xs flex items-center justify-center shrink-0">
                                💎
                              </div>
                              <div>
                                <span className="font-bold text-xs text-[#0B1F3A] block">
                                  {z.zsm_name}
                                </span>
                                <span className="text-[11px] text-gray-500 font-medium">
                                  ID: #{z.zsm_id} {z.zsm_full_name ? `• ${z.zsm_full_name}` : ''}
                                </span>
                              </div>
                            </div>
                          </TableCell>

                          {/* Temporarily hidden: Configuration Status
                          <TableCell>
                            <Badge variant={badgeVariant} size="sm" hasDot>
                              {z.configuration_status}
                            </Badge>
                          </TableCell>
                          */}

                          {/* Payment Mode */}
                          <TableCell>
                            <span className="font-semibold text-xs text-gray-800">
                              {z.payment_mode === 'BOTH'
                                ? 'Both (Manual & Razorpay)'
                                : z.payment_mode === 'MANUAL'
                                  ? 'Manual Only'
                                  : z.payment_mode === 'RAZORPAY'
                                    ? 'Razorpay Only'
                                    : 'Disabled / None'}
                            </span>
                          </TableCell>

                          {/* Temporarily hidden: Manual Details, QR Scanner, Razorpay Gateway
                          <TableCell>
                            {z.manual_payment_enabled && z.upi_id ? (
                              <div className="text-xs">
                                <span className="font-mono font-bold text-gray-900 block truncate max-w-[150px]">
                                  {z.upi_id}
                                </span>
                                <span className="text-[10px] text-gray-500">
                                  {z.bank_name || 'Bank'} •••••{z.account_number?.slice(-4) || ''}
                                </span>
                              </div>
                            ) : (
                              <span className="text-xs text-gray-400 italic">
                                {z.manual_payment_enabled ? 'Incomplete' : 'Disabled'}
                              </span>
                            )}
                          </TableCell>

                          <TableCell>
                            <div className="flex items-center gap-1.5 text-xs">
                              {z.qr_display_enabled ? (
                                <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                                  <Check className="w-3 h-3 text-emerald-600" />
                                  <span>{z.qr_image_path ? 'Custom' : 'Dynamic UPI'}</span>
                                </span>
                              ) : (
                                <span className="text-gray-400">Hidden</span>
                              )}
                            </div>
                          </TableCell>

                          <TableCell>
                            {z.razorpay_enabled && z.razorpay_key_id ? (
                              <div className="text-xs">
                                <span className="font-mono text-gray-800 font-semibold block truncate max-w-[120px]">
                                  {z.razorpay_key_id}
                                </span>
                                <span className="text-[10px] text-emerald-700 font-medium">
                                  {z.has_razorpay_secret ? 'Secret Encrypted' : 'Missing Secret'}
                                </span>
                              </div>
                            ) : (
                              <span className="text-xs text-gray-400 italic">
                                {z.razorpay_enabled ? 'Key Missing' : 'Disabled'}
                              </span>
                            )}
                          </TableCell>
                          */}

                          {/* Actions */}
                          <TableCell className="text-right pr-6">
                            <button
                              type="button"
                              onClick={() => handleOpenConfigureDiamond(z)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#1557B0] hover:bg-[#0F4591] text-white rounded-lg text-xs font-bold transition-colors cursor-pointer shadow-xs whitespace-nowrap"
                            >
                              <span>{isDiamondConfigured(z) ? 'Edit settings' : 'Configure'}</span>
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════ */}
      {/* VIEW 2: GLOBAL PLATFORM FALLBACK DEFAULTS (PRESERVED) */}
      {/* ══════════════════════════════════════════════════════════════════════ */}
      {activeViewTab === 'platform' && (
        <div className="space-y-6 animate-fade-in">
          <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-900 leading-relaxed">
              <p className="font-bold">Global System Fallback Settings</p>
              <p className="mt-0.5">
                These settings serve as the platform fallback when a retailer or shop registers without an associated {levelLabel('ZSM')}. Once a {levelLabel('ZSM')} is assigned or resolved, the {levelLabel('ZSM')}-specific payment settings take full authoritative precedence.
              </p>
            </div>
          </div>

          {platformError && (
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 font-semibold">
              {platformError}
            </div>
          )}

          {/* Section 1: Fallback Payment Method */}
          <Card className="overflow-hidden border border-[#DDE2E8]">
            <CardHeader className="bg-[#F7F8FA] border-b border-[#EEF1F4] flex flex-row items-center justify-between py-4">
              <div>
                <CardTitle>Platform Fallback Payment Method</CardTitle>
                <CardDescription>Default method when no Diamond scope is available.</CardDescription>
              </div>
              <Badge variant="primary" size="sm">
                Active: {activePlatformMethod}
              </Badge>
            </CardHeader>
            <CardContent className="p-6">
              <form onSubmit={handleSavePlatformMethod} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {(['RAZORPAY', 'MANUAL', 'BOTH'] as const).map((method) => (
                    <label
                      key={method}
                      className={`p-4 rounded-xl border-2 cursor-pointer flex items-center justify-between ${selectedPlatformMethod === method ? 'border-[#1557B0] bg-blue-50/20' : 'border-gray-200'
                        }`}
                    >
                      <span className="font-bold text-xs text-gray-800">{method}</span>
                      <input
                        type="radio"
                        name="platform_method"
                        value={method}
                        checked={selectedPlatformMethod === method}
                        onChange={() => setSelectedPlatformMethod(method)}
                        className="accent-[#1557B0]"
                      />
                    </label>
                  ))}
                </div>

                {platformMethodSuccessMsg && (
                  <p className="text-xs text-emerald-700 font-bold">{platformMethodSuccessMsg}</p>
                )}

                <div className="pt-3 border-t border-gray-100 flex justify-end">
                  <button
                    type="submit"
                    disabled={savingPlatformMethod || selectedPlatformMethod === activePlatformMethod}
                    className="px-5 py-2 bg-[#1557B0] hover:bg-[#0F4591] text-white rounded-xl text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {savingPlatformMethod ? 'Saving...' : 'Save Fallback Method'}
                  </button>
                </div>
              </form>
            </CardContent>
          </Card>

          {/* Section 2: Fallback Manual Details */}
          <Card className="overflow-hidden border border-[#DDE2E8]">
            <CardHeader className="bg-[#F7F8FA] border-b border-[#EEF1F4] flex flex-row items-center justify-between py-4">
              <CardTitle>Platform Fallback Bank Details</CardTitle>
              <Badge variant={platformManualForm.status === 'Active' ? 'success' : 'danger'} size="sm">
                {platformManualForm.status}
              </Badge>
            </CardHeader>
            <CardContent className="p-6">
              <form onSubmit={handleSavePlatformManual} className="space-y-4">
                {platformManualSuccessMsg && (
                  <p className="text-xs text-emerald-700 font-bold">{platformManualSuccessMsg}</p>
                )}
                {platformManualErrorMsg && (
                  <p className="text-xs text-rose-700 font-bold">{platformManualErrorMsg}</p>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-600">Beneficiary Name</label>
                    <input
                      type="text"
                      value={platformManualForm.beneficiary_name}
                      onChange={(e) => setPlatformManualForm(p => ({ ...p, beneficiary_name: e.target.value }))}
                      className="w-full px-3 py-2 border rounded-xl text-xs font-semibold"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-600">Bank Name</label>
                    <input
                      type="text"
                      value={platformManualForm.bank_name}
                      onChange={(e) => setPlatformManualForm(p => ({ ...p, bank_name: e.target.value }))}
                      className="w-full px-3 py-2 border rounded-xl text-xs font-semibold"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-600">Account Number</label>
                    <input
                      type="text"
                      value={platformManualForm.account_number}
                      onChange={(e) => setPlatformManualForm(p => ({ ...p, account_number: e.target.value }))}
                      className="w-full px-3 py-2 border rounded-xl text-xs font-mono font-bold"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-600">IFSC Code</label>
                    <input
                      type="text"
                      value={platformManualForm.ifsc_code}
                      onChange={(e) => setPlatformManualForm(p => ({ ...p, ifsc_code: e.target.value.toUpperCase() }))}
                      className="w-full px-3 py-2 border rounded-xl text-xs font-mono font-bold uppercase text-[#1557B0]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-600">UPI ID</label>
                    <input
                      type="text"
                      value={platformManualForm.upi_id}
                      onChange={(e) => setPlatformManualForm(p => ({ ...p, upi_id: e.target.value }))}
                      className="w-full px-3 py-2 border rounded-xl text-xs font-mono font-bold text-[#C79A3B]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-600">Branch Name</label>
                    <input
                      type="text"
                      value={platformManualForm.branch_name}
                      onChange={(e) => setPlatformManualForm(p => ({ ...p, branch_name: e.target.value }))}
                      className="w-full px-3 py-2 border rounded-xl text-xs font-semibold"
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-gray-100 flex justify-end">
                  <button
                    type="submit"
                    disabled={savingPlatformManual}
                    className="px-5 py-2 bg-[#0B1F3A] hover:bg-[#162B4D] text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
                  >
                    {savingPlatformManual ? 'Saving Details...' : 'Save Fallback Bank Details'}
                  </button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {/* ── REDESIGNED DIAMOND PAYMENT SETTINGS POPUP MODAL ── */}
      <Modal
        isOpen={showConfigurePickerModal}
        onClose={handleCloseConfigureModal}
        title={
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#1557B0]/10 text-[#1557B0] flex items-center justify-center font-bold text-sm shrink-0">
              💎
            </div>
            <div>
              <span className="text-base font-bold text-[#0B1F3A]">Diamond Payment Settings</span>
              <p className="text-xs text-gray-500 font-normal">
                {modalEditingZsm
                  ? `Choose payment method and configure details for ${getDiamondDisplayName(modalEditingZsm)}.`
                  : 'Choose a Diamond to manage its payment settings.'}
              </p>
            </div>
          </div>
        }
        size="lg"
      >
        {/* VIEW 1: SEARCH & DIAMOND CARDS LIST */}
        {!modalEditingZsm ? (
          <div className="space-y-4 pt-1">
            {/* Search Box */}
            <div className="relative">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={diamondSearchQuery}
                onChange={(e) => setDiamondSearchQuery(e.target.value)}
                placeholder="Search by Diamond name or ID"
                className="w-full pl-9 pr-4 py-2.5 bg-white border border-gray-200 rounded-xl text-xs font-medium outline-none focus:border-[#1557B0] focus:ring-1 focus:ring-[#1557B0] transition-colors"
              />
            </div>

            {/* Scrollable Diamond Cards */}
            <div className="max-h-[60vh] overflow-y-auto space-y-2.5 pr-1">
              {loadingZsms ? (
                <div className="p-8 text-center space-y-2">
                  <div className="w-6 h-6 border-2 border-[#1557B0] border-t-transparent rounded-full animate-spin mx-auto" />
                  <p className="text-xs text-gray-500 font-semibold">Loading Diamonds...</p>
                </div>
              ) : zsmList.length === 0 ? (
                <div className="p-8 text-center space-y-3 bg-gray-50 rounded-xl border border-gray-200">
                  <p className="text-xs text-gray-500 font-semibold">No Diamond accounts found in hierarchy.</p>
                  <a
                    href="/admin/hierarchy/zsms"
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#1557B0] text-white rounded-lg text-xs font-bold"
                  >
                    Go to Diamond Management
                    <ChevronRight className="w-3.5 h-3.5" />
                  </a>
                </div>
              ) : filteredZsms.length === 0 ? (
                <div className="p-8 text-center text-xs text-gray-500 bg-gray-50 rounded-xl border border-gray-200">
                  No Diamonds matching &quot;{diamondSearchQuery}&quot;
                </div>
              ) : (
                filteredZsms.map((z) => {
                  const configured = isDiamondConfigured(z);
                  return (
                    <div
                      key={z.zsm_id}
                      className="p-3.5 bg-white border border-gray-200 rounded-xl hover:border-[#1557B0] transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-base shrink-0">💎</span>
                          <span className="text-sm font-bold text-[#0B1F3A]">
                            {getDiamondDisplayName(z)}
                          </span>
                        </div>
                        <p className="text-xs text-gray-600">
                          <span className="text-gray-500">Payment method: </span>
                          <span className="font-semibold text-gray-800">
                            {getPaymentMethodDisplay(z.payment_mode)}
                          </span>
                        </p>
                        <p className="text-xs text-gray-600 flex items-center gap-1.5">
                          <span className="text-gray-500">Status: </span>
                          <span
                            className={`inline-flex items-center gap-1 font-semibold ${
                              configured ? 'text-emerald-700' : 'text-gray-600'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                configured ? 'bg-emerald-500' : 'bg-gray-400'
                              }`}
                            />
                            {configured ? 'Configured' : 'Not configured'}
                          </span>
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleOpenConfigureDiamond(z)}
                        className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer shrink-0 self-start sm:self-center ${
                          configured
                            ? 'bg-gray-100 hover:bg-[#1557B0] text-gray-800 hover:text-white border border-gray-300 hover:border-[#1557B0]'
                            : 'bg-[#1557B0] hover:bg-[#0F4591] text-white shadow-xs'
                        }`}
                      >
                        {configured ? 'Edit settings' : 'Configure'}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        ) : (
          /* VIEW 2: INDIVIDUAL CONFIGURATION FORM FOR SELECTED DIAMOND */
          <div className="space-y-5 pt-1">
            {/* Top Back Navigation & Diamond Info */}
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 flex-wrap gap-2">
              <button
                type="button"
                onClick={handleCancelModalEdit}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1557B0] hover:text-[#0F4591] transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Diamonds list</span>
              </button>

              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-[#0B1F3A]">
                  💎 {getDiamondDisplayName(modalEditingZsm)}
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold ${
                    isDiamondConfigured(modalEditingZsm)
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-gray-100 text-gray-600'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isDiamondConfigured(modalEditingZsm) ? 'bg-emerald-500' : 'bg-gray-400'
                    }`}
                  />
                  {isDiamondConfigured(modalEditingZsm) ? 'Configured' : 'Not configured'}
                </span>
              </div>
            </div>

            {/* Notification Messages */}
            {modalSuccessMsg && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 font-bold flex items-center gap-2 animate-fade-in">
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{modalSuccessMsg}</span>
              </div>
            )}
            {modalErrorMsg && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 font-bold flex items-center gap-2 animate-fade-in">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{modalErrorMsg}</span>
              </div>
            )}

            {modalLoadingDetails ? (
              <div className="p-8 text-center space-y-2">
                <div className="w-6 h-6 border-2 border-[#1557B0] border-t-transparent rounded-full animate-spin mx-auto" />
                <p className="text-xs text-gray-500 font-semibold">Loading settings...</p>
              </div>
            ) : (
              <form onSubmit={handleModalSave} className="space-y-5">
                {/* ── PAYMENT METHOD SELECTOR ── */}
                <div className="space-y-2">
                  <label className="text-xs font-bold text-gray-800 block">
                    Choose Payment Method
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {[
                      { mode: 'MANUAL', label: 'Manual', desc: 'UPI & Bank transfer' },
                      { mode: 'RAZORPAY', label: 'Razorpay', desc: 'Online checkout' },
                      { mode: 'BOTH', label: 'Both', desc: 'Manual + Razorpay' },
                      { mode: 'NONE', label: 'None', desc: 'Payments disabled' }
                    ].map((item) => {
                      const isSelected = modalForm.payment_mode === item.mode;
                      return (
                        <button
                          key={item.mode}
                          type="button"
                          onClick={() => {
                            const newMode = item.mode as ZsmPaymentMode;
                            setModalForm((prev) => ({
                              ...prev,
                              payment_mode: newMode,
                              manual_payment_enabled: newMode === 'MANUAL' || newMode === 'BOTH',
                              razorpay_enabled: newMode === 'RAZORPAY' || newMode === 'BOTH'
                            }));
                          }}
                          className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                            isSelected
                              ? 'border-[#1557B0] bg-blue-50/40 ring-1 ring-[#1557B0]'
                              : 'border-gray-200 bg-white hover:border-gray-300'
                          }`}
                        >
                          <div className="flex items-center justify-between w-full">
                            <span className="font-bold text-xs text-[#0B1F3A]">{item.label}</span>
                            <div
                              className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                                isSelected ? 'border-[#1557B0]' : 'border-gray-300'
                              }`}
                            >
                              {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-[#1557B0]" />}
                            </div>
                          </div>
                          <p className="text-[10px] text-gray-500 mt-1 leading-tight">{item.desc}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* ── SECTION 1: MANUAL PAYMENT DETAILS ── */}
                {(modalForm.payment_mode === 'MANUAL' || modalForm.payment_mode === 'BOTH') && (
                  <div className="p-4 sm:p-5 bg-gray-50/70 rounded-2xl border border-gray-200 space-y-4">
                    <div className="flex items-center justify-between pb-2 border-b border-gray-200/80">
                      <div className="flex items-center gap-2">
                        <Building className="w-4 h-4 text-[#C79A3B]" />
                        <h4 className="text-xs font-bold text-[#0B1F3A] uppercase tracking-wider">
                          Manual Payment Details
                        </h4>
                      </div>
                      <span className="text-[11px] text-gray-500">Retailer UPI & Bank Transfers</span>
                    </div>

                    {/* Visibility Controls */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <label className="flex items-center gap-2.5 p-2.5 bg-white border border-gray-200 rounded-xl cursor-pointer hover:border-gray-300 transition-colors">
                        <input
                          type="checkbox"
                          checked={modalForm.qr_display_enabled}
                          onChange={(e) =>
                            setModalForm((prev) => ({ ...prev, qr_display_enabled: e.target.checked }))
                          }
                          className="w-4 h-4 text-[#1557B0] rounded border-gray-300 focus:ring-[#1557B0]"
                        />
                        <div>
                          <span className="text-xs font-bold text-gray-800 block">
                            Show QR Code to Retailers
                          </span>
                          <span className="text-[10px] text-gray-500">
                            Display QR image on checkout pages
                          </span>
                        </div>
                      </label>

                      <label className="flex items-center gap-2.5 p-2.5 bg-white border border-gray-200 rounded-xl cursor-pointer hover:border-gray-300 transition-colors">
                        <input
                          type="checkbox"
                          checked={modalForm.show_upi_id}
                          onChange={(e) =>
                            setModalForm((prev) => ({ ...prev, show_upi_id: e.target.checked }))
                          }
                          className="w-4 h-4 text-[#1557B0] rounded border-gray-300 focus:ring-[#1557B0]"
                        />
                        <div>
                          <span className="text-xs font-bold text-gray-800 block">
                            Show UPI ID to Retailers
                          </span>
                          <span className="text-[10px] text-gray-500">
                            Display text UPI ID on checkout pages
                          </span>
                        </div>
                      </label>
                    </div>

                    {/* QR Code Upload & Preview */}
                    <div className="p-3.5 bg-white border border-gray-200 rounded-xl flex flex-col sm:flex-row items-center sm:items-start gap-4">
                      {/* QR Preview Box */}
                      <div className="flex flex-col items-center justify-center p-2.5 bg-gray-50 border border-gray-100 rounded-xl text-center shrink-0 w-32">
                        <div className="w-24 h-24 flex items-center justify-center bg-white rounded-lg p-1 border border-gray-200 mb-2 overflow-hidden">
                          {modalForm.qr_image_path ? (
                            <img
                              src={modalForm.qr_image_path}
                              alt="Configured QR Code"
                              className="max-h-full max-w-full object-contain"
                            />
                          ) : modalForm.upi_id ? (
                            <QRCodeSVG
                              value={
                                modalForm.upi_uri ||
                                `upi://pay?pa=${modalForm.upi_id}&pn=${encodeURIComponent(
                                  modalForm.account_holder_name || 'DHANLAKSHMI MAHAEVENTS'
                                )}`
                              }
                              size={88}
                              level="M"
                            />
                          ) : (
                            <QrCode className="w-10 h-10 text-gray-300" />
                          )}
                        </div>
                        <span className="px-2 py-0.5 bg-gray-200 text-gray-700 rounded text-[9px] font-bold uppercase tracking-wider">
                          {modalForm.qr_image_path ? 'Custom QR Image' : 'Dynamic UPI QR'}
                        </span>
                      </div>

                      {/* Upload / Remove Actions */}
                      <div className="space-y-2 flex-1 text-center sm:text-left">
                        <h5 className="text-xs font-bold text-[#0B1F3A]">QR Code Image</h5>
                        <p className="text-[11px] text-gray-500 leading-relaxed">
                          Upload an official merchant QR image (PNG, JPG, or WEBP, max 5MB). If no custom image is uploaded, a dynamic QR code will be generated from the UPI ID.
                        </p>

                        <div className="flex items-center gap-3 pt-1 flex-wrap justify-center sm:justify-start">
                          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-gray-50 border border-gray-300 rounded-lg text-xs font-bold text-gray-700 shadow-xs cursor-pointer transition-colors">
                            <Upload className="w-3.5 h-3.5 text-[#1557B0]" />
                            <span>
                              {modalUploadingQr
                                ? 'Uploading...'
                                : modalForm.qr_image_path
                                ? 'Replace QR Code'
                                : 'Upload QR Code'}
                            </span>
                            <input
                              type="file"
                              accept="image/png, image/jpeg, image/webp"
                              className="hidden"
                              onChange={handleModalQrUpload}
                              disabled={modalUploadingQr}
                            />
                          </label>

                          {modalForm.qr_image_path && !modalShowRemoveQrConfirm && (
                            <button
                              type="button"
                              onClick={() => setModalShowRemoveQrConfirm(true)}
                              className="text-xs font-bold text-rose-600 hover:text-rose-800 transition-colors cursor-pointer"
                            >
                              Remove Image
                            </button>
                          )}
                        </div>

                        {modalShowRemoveQrConfirm && (
                          <div className="p-2 bg-rose-50 border border-rose-200 rounded-lg text-xs flex items-center justify-between gap-2">
                            <span className="text-rose-800 font-medium text-[11px]">Remove custom image and use dynamic QR?</span>
                            <div className="flex gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={handleModalConfirmRemoveQr}
                                className="px-2 py-1 bg-rose-600 text-white rounded font-bold text-[11px] cursor-pointer"
                              >
                                Yes
                              </button>
                              <button
                                type="button"
                                onClick={() => setModalShowRemoveQrConfirm(false)}
                                className="px-2 py-1 bg-gray-200 text-gray-700 rounded font-bold text-[11px] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}

                        {modalQrError && (
                          <p className="text-xs text-rose-600 font-semibold">{modalQrError}</p>
                        )}
                      </div>
                    </div>

                    {/* Bank & UPI Input Fields */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      {/* Beneficiary Name */}
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-gray-700 block">
                          Account Holder / Beneficiary Name <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={modalForm.account_holder_name}
                          onChange={(e) =>
                            setModalForm((prev) => ({ ...prev, account_holder_name: e.target.value }))
                          }
                          placeholder="e.g. Dhanlakshmi Mahaevents"
                          className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-semibold outline-none focus:border-[#1557B0]"
                        />
                      </div>

                      {/* Bank Name */}
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-gray-700 block">
                          Bank Name <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={modalForm.bank_name}
                          onChange={(e) =>
                            setModalForm((prev) => ({ ...prev, bank_name: e.target.value }))
                          }
                          placeholder="e.g. State Bank of India"
                          className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-semibold outline-none focus:border-[#1557B0]"
                        />
                      </div>

                      {/* Account Number */}
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-gray-700 block">
                          Account Number <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={modalForm.account_number}
                          onChange={(e) =>
                            setModalForm((prev) => ({
                              ...prev,
                              account_number: e.target.value.replace(/\s+/g, '')
                            }))
                          }
                          placeholder="e.g. 198602000006060"
                          className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-mono font-bold outline-none focus:border-[#1557B0]"
                        />
                      </div>

                      {/* IFSC Code */}
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-gray-700 block">
                          IFSC Code <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          maxLength={11}
                          value={modalForm.ifsc_code}
                          onChange={(e) =>
                            setModalForm((prev) => ({
                              ...prev,
                              ifsc_code: e.target.value.toUpperCase().replace(/\s+/g, '')
                            }))
                          }
                          placeholder="e.g. IOBA0001986"
                          className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-mono font-bold uppercase text-[#1557B0] outline-none focus:border-[#1557B0]"
                        />
                      </div>

                      {/* UPI ID */}
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-gray-700 block">
                          UPI ID <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={modalForm.upi_id}
                          onChange={(e) =>
                            setModalForm((prev) => ({
                              ...prev,
                              upi_id: e.target.value.replace(/\s+/g, '')
                            }))
                          }
                          placeholder="e.g. merchant@bank"
                          className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-mono font-bold text-[#C79A3B] outline-none focus:border-[#1557B0]"
                        />
                      </div>

                      {/* Branch Name */}
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-gray-700 block">
                          Branch Name (Optional)
                        </label>
                        <input
                          type="text"
                          value={modalForm.branch_name}
                          onChange={(e) =>
                            setModalForm((prev) => ({ ...prev, branch_name: e.target.value }))
                          }
                          placeholder="e.g. Main Branch"
                          className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs outline-none focus:border-[#1557B0]"
                        />
                      </div>

                      {/* Account Type */}
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-gray-700 block">
                          Account Type
                        </label>
                        <select
                          value={modalForm.account_type}
                          onChange={(e) =>
                            setModalForm((prev) => ({ ...prev, account_type: e.target.value }))
                          }
                          className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-medium outline-none focus:border-[#1557B0]"
                        >
                          <option value="Current">Current Account</option>
                          <option value="Savings">Savings Account</option>
                        </select>
                      </div>

                      {/* Payment Instructions */}
                      <div className="space-y-1 sm:col-span-2">
                        <label className="text-[11px] font-bold text-gray-700 block">
                          Payment Instructions for Retailers (Optional)
                        </label>
                        <input
                          type="text"
                          value={modalForm.manual_payment_instructions}
                          onChange={(e) =>
                            setModalForm((prev) => ({
                              ...prev,
                              manual_payment_instructions: e.target.value
                            }))
                          }
                          placeholder="e.g. Please enter 12-digit UTR reference after payment."
                          className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs outline-none focus:border-[#1557B0]"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* ── SECTION 2: RAZORPAY SETTINGS ── */}
                {(modalForm.payment_mode === 'RAZORPAY' || modalForm.payment_mode === 'BOTH') && (
                  <div className="p-4 sm:p-5 bg-blue-50/50 rounded-2xl border border-blue-200/80 space-y-3">
                    <div className="flex items-center justify-between pb-2 border-b border-blue-200/60">
                      <div className="flex items-center gap-2">
                        <CreditCard className="w-4 h-4 text-[#1557B0]" />
                        <h4 className="text-xs font-bold text-[#0B1F3A] uppercase tracking-wider">
                          Razorpay Settings
                        </h4>
                      </div>
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        <Check className="w-3 h-3 text-emerald-600" />
                        Domain Gateway Active
                      </span>
                    </div>

                    <p className="text-xs text-gray-600 leading-relaxed">
                      Online payments are processed automatically using the platform's central Razorpay merchant gateway. Retailers onboarding or buying coupons under this Diamond can pay instantly using UPI, cards, and net banking without needing separate per-Diamond API keys.
                    </p>

                    <div className="p-3 bg-white border border-blue-100 rounded-xl flex items-center justify-between text-xs text-gray-600 flex-wrap gap-2">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-[#1557B0] shrink-0" />
                        <span>Instant automated coupon activation is enabled for this Diamond.</span>
                      </div>
                      <span className="font-semibold text-[11px] text-[#1557B0]">
                        Mode: {modalForm.payment_mode}
                      </span>
                    </div>
                  </div>
                )}

                {/* Notice when mode is NONE */}
                {modalForm.payment_mode === 'NONE' && (
                  <div className="p-4 bg-gray-50 border border-gray-200 rounded-2xl text-center space-y-1">
                    <p className="text-xs font-bold text-gray-700">Payments Disabled for this Diamond</p>
                    <p className="text-[11px] text-gray-500">
                      Select Manual, Razorpay, or Both above to enable payment methods for retailers in this territory.
                    </p>
                  </div>
                )}

                {/* ── FOOTER ACTIONS ── */}
                <div className="pt-3 border-t border-gray-200 flex items-center justify-end gap-3 flex-wrap">
                  <button
                    type="button"
                    onClick={handleCancelModalEdit}
                    className="px-4 py-2 bg-white hover:bg-gray-100 border border-gray-300 text-gray-700 rounded-xl font-bold text-xs transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={modalSaving}
                    className="inline-flex items-center gap-1.5 px-5 py-2 bg-[#1557B0] hover:bg-[#0F4591] text-white rounded-xl font-bold text-xs transition-colors disabled:opacity-50 cursor-pointer shadow-xs"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{modalSaving ? 'Saving Changes...' : 'Save Changes'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

export default PaymentSettingsTab;
