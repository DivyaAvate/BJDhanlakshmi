import React, { useState, useEffect } from 'react';
import { Users, UserPlus, Save, Trash2, Search, MapPin, Phone, Store, FileText, Network, X, LayoutDashboard } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { sanitizeMobileInput, isValidIndianMobile } from '../../utils/mobileValidation';
import { exportToExcel, buildExportFilename } from '../../utils/excelExport';
import { AdminExcelExportButton } from '../../components/admin/AdminExcelExportButton';

export function AdminResellers() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [resellers, setResellers] = useState<any[]>([]);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [activeLevel, setActiveLevel] = useState<1 | 2 | 3 | 4>(1);
  const [viewNetworkReseller, setViewNetworkReseller] = useState<any>(null);
  const [viewPlatformNetwork, setViewPlatformNetwork] = useState(false);
  const [formData, setFormData] = useState({
    shop_name: '',
    owner_name: '',
    contact_no: '',
    pin: '',
    city: '',
    state: '',
    district: '',
    taluka: '',
    address: '',
    referred_by: '',
    email: '',
    category: '',
    gst_number: '',
    aadhar_number: '',
    pan_number: '',
    bank_name: '',
    account_no: '',
    ifsc_code: '',
    upi_id: ''
  });

  const [files, setFiles] = useState<{ aadhar_front: File | null, aadhar_back: File | null, pan: File | null, photo: File | null, qr_code: File | null }>({
    aadhar_front: null,
    aadhar_back: null,
    pan: null,
    photo: null,
    qr_code: null
  });

  const fetchResellers = async () => {
    try {
      const res = await fetch('/api/retailers');
      if (res.ok) {
        const data = await res.json();
        const onlyResellers = data.filter((r: any) => r.role === 'Reseller');
        setResellers(onlyResellers);
      }
    } catch (err) {
      console.error('Failed to fetch resellers:', err);
    }
  };

  useEffect(() => {
    fetchResellers();
  }, []);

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
      if (res.ok) { fetchResellers(); } else { alert("Failed to update status"); }
    } catch (err) { console.error(err); }
  };

  const updatePaymentStatus = async (id: number, payment_status: string) => {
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
      if (res.ok) { fetchResellers(); }
    } catch (err) { console.error(err); }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.contact_no || !isValidIndianMobile(formData.contact_no)) {
      alert('Enter a valid 10-digit mobile number starting with 6, 7, 8, or 9.');
      return;
    }

    setLoading(true);

    const payload: any = {
      ...formData,
      owner_name: formData.shop_name, // Map Reseller Name to both fields
      role: 'Reseller',
      country: 'India',
      referred_by: null, // Admin only creates Root Resellers
      qr_code: '' // We will need to handle file upload for qr_code
    };

    try {
      // First, handle QR code upload if exists
      if (files.qr_code) {
        const qrFormData = new FormData();
        qrFormData.append('file', files.qr_code);
        const uploadRes = await fetch('/api/upload', {
          method: 'POST',
          body: qrFormData
        });
        if (uploadRes.ok) {
          const uploadData = await uploadRes.json();
          if (uploadData.success) {
            payload.qr_code = uploadData.url;
          }
        }
      }

      if (files.aadhar_front) {
        const frontData = new FormData();
        frontData.append('file', files.aadhar_front);
        const uploadRes = await fetch('/api/upload', { method: 'POST', body: frontData });
        if (uploadRes.ok) {
          const uploadData = await uploadRes.json();
          if (uploadData.success) payload.aadhar_front_url = uploadData.url;
        }
      }

      if (files.aadhar_back) {
        const backData = new FormData();
        backData.append('file', files.aadhar_back);
        const uploadRes = await fetch('/api/upload', { method: 'POST', body: backData });
        if (uploadRes.ok) {
          const uploadData = await uploadRes.json();
          if (uploadData.success) payload.aadhar_back_url = uploadData.url;
        }
      }

      const res = await fetch('/api/retailer/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (res.ok) {
        await fetchResellers();
        setIsFormOpen(false);
        setFormData({
          shop_name: '',
          owner_name: '',
          contact_no: '',
          pin: '',
          city: '',
          state: '',
          district: '',
          taluka: '',
          address: '',
          referred_by: '',
          email: '',
          category: '',
          gst_number: '',
          aadhar_number: '',
          pan_number: '',
          bank_name: '',
          account_no: '',
          ifsc_code: '',
          upi_id: ''
        });
        setFiles({ aadhar_front: null, aadhar_back: null, pan: null, photo: null, qr_code: null });
      } else {
        const errData = await res.json();
        alert(errData.message || 'Failed to register reseller');
      }
    } catch (err) {
      console.error(err);
      alert('An error occurred during registration');
    } finally {
      setLoading(false);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: name === 'contact_no' ? sanitizeMobileInput(value) : value }));
  };

  const getAbsLevel = (id: number) => {
    const r = resellers.find((x: any) => x.id === id);
    if (!r) return 1;
    let depth = 1;
    let curr = r;
    while (curr && curr.referred_by) {
      depth++;
      curr = resellers.find((x: any) => x.retailer_ref_id === curr.referred_by);
    }
    if (depth === 1) return 1;
    return ((depth - 2) % 3) + 2;
  };

  const l1 = resellers.filter(r => getAbsLevel(r.id) === 1);
  const l2 = resellers.filter(r => getAbsLevel(r.id) === 2);
  const l3 = resellers.filter(r => getAbsLevel(r.id) === 3);
  const l4 = resellers.filter(r => getAbsLevel(r.id) === 4);

  const displayList = activeLevel === 1 ? l1 : activeLevel === 2 ? l2 : activeLevel === 3 ? l3 : l4;

  const handleImpersonate = (reseller: any) => {
    localStorage.setItem('retailer', JSON.stringify(reseller));
    navigate('/reseller-dashboard');
  };

  const handleExportResellersExcel = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const rows = resellers.map((r, idx) => ({
        sr_no: idx + 1,
        level: `Level ${getAbsLevel(r.id)}`,
        shop_name: r.shop_name || '—',
        owner_name: r.owner_name || '—',
        contact_no: r.contact_no || '—',
        ref_id: r.retailer_ref_id || '—',
        referred_by: r.referred_by || '—',
        city: r.city || '—',
        district: r.district || '—',
        state: r.state || '—',
        status: r.status || 'Active',
        payment_status: r.payment_status || 'Pending',
        bank_name: r.bank_name || '—',
        account_no: r.account_no || '—',
        ifsc_code: r.ifsc_code || '—',
        upi_id: r.upi_id || '—',
      }));

      await exportToExcel({
        sheetName: 'Reseller Network',
        title: 'DHANLAKSHMI MAHA EVENTS - RESELLER NETWORK ROSTER',
        subtitle: `Generated on ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} | Total Resellers: ${rows.length}`,
        filename: buildExportFilename('Reseller_Network', 'All_Levels'),
        columns: [
          { header: 'Sr. No', key: 'sr_no', width: 8, align: 'center' },
          { header: 'Level', key: 'level', width: 12 },
          { header: 'Reseller / Shop Name', key: 'shop_name', width: 24 },
          { header: 'Owner Name', key: 'owner_name', width: 20 },
          { header: 'Contact No', key: 'contact_no', width: 16, type: 'string' },
          { header: 'Ref ID', key: 'ref_id', width: 16, type: 'string' },
          { header: 'Sponsor ID', key: 'referred_by', width: 16, type: 'string' },
          { header: 'City', key: 'city', width: 16 },
          { header: 'District', key: 'district', width: 16 },
          { header: 'State', key: 'state', width: 16 },
          { header: 'Account Status', key: 'status', width: 16 },
          { header: 'Payment Status', key: 'payment_status', width: 16 },
          { header: 'Bank Name', key: 'bank_name', width: 18 },
          { header: 'Account No', key: 'account_no', width: 20, type: 'string' },
          { header: 'IFSC Code', key: 'ifsc_code', width: 16, type: 'string' },
          { header: 'UPI ID', key: 'upi_id', width: 20, type: 'string' },
        ],
        data: rows,
      });
    } catch (err) {
      console.error('Failed to export resellers to Excel:', err);
      alert('Failed to export resellers to Excel');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
        <div className="flex items-center gap-4">
          <div className="p-3 bg-saffron/10 rounded-xl">
            <Users className="w-8 h-8 text-saffron" />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-gray-900">{t('adminResellerNetwork.title')}</h2>
            <p className="text-gray-500 text-sm mt-1">{t('adminResellerNetwork.subtitle')}</p>
          </div>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <AdminExcelExportButton
            onClick={handleExportResellersExcel}
            loading={exporting}
            disabled={loading || resellers.length === 0}
            totalCount={resellers.length}
            label="Export Excel"
          />
          <button
            onClick={() => setViewPlatformNetwork(true)}
            className="inline-flex items-center justify-center gap-2 bg-indigo-50 text-indigo-700 border border-indigo-100 px-5 py-2.5 rounded-xl font-semibold hover:bg-indigo-100 shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Network className="w-5 h-5 shrink-0" />
            <span>{t('adminResellerNetwork.viewFullNetwork')}</span>
          </button>
          <button
            onClick={() => setIsFormOpen(!isFormOpen)}
            className="inline-flex items-center justify-center gap-2 bg-saffron text-white px-5 py-2.5 rounded-xl font-semibold hover:bg-saffron/90 shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isFormOpen ? <Users className="w-5 h-5 shrink-0" /> : <UserPlus className="w-5 h-5 shrink-0" />}
            <span>{isFormOpen ? 'View Resellers' : t('adminResellerNetwork.addNewReseller')}</span>
          </button>
        </div>
      </div>

      {isFormOpen ? (
        /* Registration Form */
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="border-b border-gray-100 bg-gray-50/50 p-6">
            <h3 className="text-lg font-bold text-gray-900">New Reseller Registration</h3>
            <p className="text-sm text-gray-500 mt-1">Create a new Master Reseller or Sub-Reseller.</p>
          </div>

          <form onSubmit={handleSubmit} className="p-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              
              {/* Basic Info */}
              <div className="space-y-4">
                <h4 className="font-semibold text-gray-900 flex items-center gap-2 border-b pb-2">
                  <Store className="w-4 h-4 text-saffron" /> Business Details
                </h4>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Reseller Name</label>
                  <input type="text" name="shop_name" value={formData.shop_name} onChange={handleInputChange} required className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-saffron focus:border-saffron outline-none" placeholder="Enter reseller name" />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Mobile Number <span className="text-red-500">*</span></label>
                    <input type="tel" inputMode="numeric" autoComplete="tel" name="contact_no" value={formData.contact_no} onChange={handleInputChange} required maxLength={10} pattern="[0-9]{10}" className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-saffron focus:border-saffron outline-none" placeholder="10-digit" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Login PIN</label>
                    <input type="text" name="pin" value={formData.pin} onChange={handleInputChange} required pattern="[0-9]{4,6}" className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-saffron focus:border-saffron outline-none" placeholder="4-6 digit" />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                  <input type="email" name="email" value={formData.email} onChange={handleInputChange} className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-saffron focus:border-saffron outline-none" placeholder="Enter email" />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Aadhar Number</label>
                    <input type="text" name="aadhar_number" value={formData.aadhar_number} onChange={handleInputChange} className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-saffron focus:border-saffron outline-none" placeholder="12-digit Aadhar" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">PAN Number</label>
                    <input type="text" name="pan_number" value={formData.pan_number} onChange={handleInputChange} className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-saffron focus:border-saffron outline-none" placeholder="10-digit PAN" />
                  </div>
                </div>
              </div>

              {/* Location */}
              <div className="space-y-4">
                <h4 className="font-semibold text-gray-900 flex items-center gap-2 border-b pb-2">
                  <MapPin className="w-4 h-4 text-saffron" /> Location
                </h4>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Full Address</label>
                  <input type="text" name="address" value={formData.address} onChange={handleInputChange} className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-saffron" placeholder="Street Address" />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">City/Village</label>
                    <input type="text" name="city" value={formData.city} onChange={handleInputChange} required className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-saffron" placeholder="City" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Taluka</label>
                    <input type="text" name="taluka" value={formData.taluka} onChange={handleInputChange} className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-saffron" placeholder="Taluka" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">District</label>
                    <input type="text" name="district" value={formData.district} onChange={handleInputChange} className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-saffron" placeholder="District" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">State</label>
                    <input type="text" name="state" value={formData.state} onChange={handleInputChange} required className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-saffron" placeholder="State" />
                  </div>
                </div>
              </div>

              {/* Bank Details */}
              <div className="space-y-4 md:col-span-2">
                <h4 className="font-semibold text-gray-900 flex items-center gap-2 border-b pb-2">
                  <FileText className="w-4 h-4 text-saffron" /> Bank & Payment Details
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Bank Name</label>
                    <input type="text" name="bank_name" value={formData.bank_name} onChange={handleInputChange} className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-saffron focus:border-saffron outline-none" placeholder="e.g. State Bank of India" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Account Number</label>
                    <input type="text" name="account_no" value={formData.account_no} onChange={handleInputChange} className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-saffron focus:border-saffron outline-none" placeholder="Enter account number" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">IFSC Code</label>
                    <input type="text" name="ifsc_code" value={formData.ifsc_code} onChange={handleInputChange} className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-saffron focus:border-saffron outline-none uppercase" placeholder="e.g. SBIN0001234" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">UPI ID</label>
                    <input type="text" name="upi_id" value={formData.upi_id} onChange={handleInputChange} className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-saffron focus:border-saffron outline-none" placeholder="e.g. name@bank" />
                  </div>
                </div>
              </div>

              {/* Document Uploads */}
              <div className="md:col-span-2 space-y-4">
                <h4 className="font-semibold text-gray-900 flex items-center gap-2 border-b pb-2">
                  <FileText className="w-4 h-4 text-saffron" /> Document Uploads
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Aadhar (Front)</label>
                    <input type="file" onChange={(e) => setFiles({ ...files, aadhar_front: e.target.files?.[0] || null })} className="w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-saffron/10 file:text-saffron hover:file:bg-saffron/20" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Aadhar (Back)</label>
                    <input type="file" onChange={(e) => setFiles({ ...files, aadhar_back: e.target.files?.[0] || null })} className="w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-saffron/10 file:text-saffron hover:file:bg-saffron/20" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">PAN Card</label>
                    <input type="file" onChange={(e) => setFiles({ ...files, pan: e.target.files?.[0] || null })} className="w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-saffron/10 file:text-saffron hover:file:bg-saffron/20" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Passport Photo</label>
                    <input type="file" onChange={(e) => setFiles({ ...files, photo: e.target.files?.[0] || null })} className="w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-saffron/10 file:text-saffron hover:file:bg-saffron/20" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Payment QR Code</label>
                    <input type="file" accept="image/*" onChange={(e) => setFiles({ ...files, qr_code: e.target.files?.[0] || null })} className="w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-saffron/10 file:text-saffron hover:file:bg-saffron/20" />
                  </div>
                </div>
              </div>

            </div>

            <div className="mt-8 pt-6 border-t border-gray-100 flex justify-end gap-4">
              <button type="button" onClick={() => setIsFormOpen(false)} className="px-6 py-2.5 rounded-xl font-bold text-gray-700 bg-gray-100 hover:bg-gray-200 transition-colors">
                Cancel
              </button>
              <button type="submit" disabled={loading} className="flex items-center gap-2 px-8 py-2.5 rounded-xl font-bold text-white bg-saffron hover:bg-saffron/90 shadow-md transition-colors disabled:opacity-70">
                <Save className="w-5 h-5" /> {loading ? 'Saving...' : 'Create Reseller'}
              </button>
            </div>
          </form>
        </div>
      ) : (
        /* Resellers List */
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
          {/* Level Tabs */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
            {[
              { level: 1, title: t('adminResellerNetwork.level1'), count: l1.length, color: 'text-blue-600', bg: 'bg-blue-50', border: 'border-blue-200', ring: 'ring-blue-500' },
              { level: 2, title: t('adminResellerNetwork.level2'), count: l2.length, color: 'text-purple-600', bg: 'bg-purple-50', border: 'border-purple-200', ring: 'ring-purple-500' },
              { level: 3, title: t('adminResellerNetwork.level3'), count: l3.length, color: 'text-pink-600', bg: 'bg-pink-50', border: 'border-pink-200', ring: 'ring-pink-500' },
              { level: 4, title: t('adminResellerNetwork.level4'), count: l4.length, color: 'text-orange-600', bg: 'bg-orange-50', border: 'border-orange-200', ring: 'ring-orange-500' }
            ].map(card => (
              <div 
                key={card.level} 
                onClick={() => setActiveLevel(card.level as 1 | 2 | 3 | 4)}
                className={`cursor-pointer border-2 rounded-xl p-6 transition-all duration-200 ${card.bg} ${card.border} ${activeLevel === card.level ? 'shadow-lg ring-2 ring-offset-2 ' + card.ring : 'hover:shadow-md opacity-75 hover:opacity-100'}`}
              >
                <div className="flex justify-between items-center">
                  <div>
                    <p className={`text-xs font-bold uppercase tracking-wider mb-1 ${card.color}`}>{card.title}</p>
                    <h3 className={`text-3xl font-black ${card.color}`}>
                      {card.count}
                    </h3>
                  </div>
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm bg-white shadow-sm ${card.color}`}>
                    L{card.level}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {displayList.map((r) => (
              <div key={r.id} className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm hover:border-saffron transition-colors">
                <div className="flex items-start justify-between">
                  <div>
                    <h4 className="font-bold text-gray-900">{r.shop_name}</h4>
                    <p className="text-sm text-gray-500">{r.owner_name}</p>
                    
                    <div className="flex items-center gap-2 mt-3 text-sm text-gray-600">
                      <Phone className="w-4 h-4" />
                      <span>{r.contact_no}</span>
                    </div>
                    
                    <div className="flex items-center gap-2 mt-1 text-sm text-gray-600">
                      <MapPin className="w-4 h-4" />
                      <span>{r.city}, {r.state}</span>
                    </div>

                    <div className="flex gap-2 mt-4">
                      <button 
                        onClick={() => handleImpersonate(r)}
                        title="Click to view Reseller Dashboard"
                        className="px-2 py-1 bg-saffron/10 text-saffron rounded text-[10px] font-bold border border-saffron/20 hover:bg-saffron hover:text-white transition-colors cursor-pointer"
                      >
                        {r.retailer_ref_id}
                      </button>
                      <button 
                        onClick={() => setViewNetworkReseller(r)}
                        title="View Full Network"
                        className="px-2.5 py-1 inline-flex items-center justify-center gap-1 bg-indigo-50 text-indigo-700 rounded text-[10px] font-bold border border-indigo-200 hover:bg-indigo-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Network className="w-3 h-3 shrink-0" />
                        <span>{t('adminResellerNetwork.btnNetwork')}</span>
                      </button>
                      {r.referred_by && (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 text-indigo-700 rounded-lg text-xs font-semibold tracking-wide border border-indigo-100">
                          Sponsor: {r.referred_by}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <div className="flex items-center gap-1">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${r.status === 'Active' ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`}>
                        {r.status === 'Pending' ? t('adminResellerNetwork.statusPending') : t('adminResellerNetwork.statusActive')}
                      </span>
                    </div>
                    
                    {activeLevel === 1 && (
                      <div className="flex flex-col gap-1 mt-2">
                        {r.status === 'Pending' && (
                          <button onClick={() => updateStatus(r.id, 'Active')} className="text-emerald-700 bg-emerald-50 border border-emerald-100 px-2 py-1 rounded text-[10px] font-bold hover:bg-emerald-100">{t('adminResellerNetwork.btnApprove')}</button>
                        )}
                        {r.status === 'Active' ? (
                          <button onClick={() => updateStatus(r.id, 'Revoked')} className="text-red-600 bg-red-50 border border-red-100 px-2 py-1 rounded text-[10px] font-bold hover:bg-red-100">{t('adminRetailers.btnDeactivate', 'Deactivate')}</button>
                        ) : (
                          <button onClick={() => updateStatus(r.id, 'Active')} className="text-indigo-700 bg-indigo-50 border border-indigo-100 px-2 py-1 rounded text-[10px] font-bold hover:bg-indigo-100">{t('adminResellerNetwork.btnActivate')}</button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {displayList.length === 0 && (
            <div className="text-center py-12">
              <Users className="w-16 h-16 mx-auto text-gray-200 mb-4" />
              <h3 className="text-lg font-bold text-gray-900">No Resellers at Level {activeLevel}</h3>
              <p className="text-gray-500">There are no resellers currently in this level.</p>
            </div>
          )}
        </div>
      )}
      
      {viewNetworkReseller && (
        <NetworkViewModal 
          reseller={viewNetworkReseller} 
          onClose={() => setViewNetworkReseller(null)} 
        />
      )}

      {viewPlatformNetwork && (
        <PlatformNetworkModal
          resellers={resellers}
          onClose={() => setViewPlatformNetwork(false)}
        />
      )}
    </div>
  );
}

function NetworkViewModal({ reseller, onClose }: { reseller: any, onClose: () => void }) {
  const [loading, setLoading] = useState(true);
  const [network, setNetwork] = useState<any[]>([]);
  const [treeNetwork, setTreeNetwork] = useState<any[]>([]);
  const navigate = useNavigate();

  const handleImpersonate = (node: any) => {
    localStorage.setItem('retailer', JSON.stringify(node));
    navigate('/reseller-dashboard');
  };

  useEffect(() => {
    fetch(`/api/reseller/network/${reseller.retailer_ref_id}`)
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          setNetwork(data.flatNetwork || []);
          setTreeNetwork(data.network || []);
        }
        setLoading(false);
      });
  }, [reseller]);

  const uplines = network.filter(n => !n.relative_level && !n.is_current_user).sort((a,b) => b.absolute_level - a.absolute_level);
  const currentUserNode = network.find(n => n.is_current_user) || reseller;
  
  // Attach children to currentUserNode for the tree renderer
  const fullTargetNode = {
    ...currentUserNode,
    children: treeNetwork
  };

  const TreeNode = ({ node, level = 0, isUpline = false }: { node: any, level?: number, isUpline?: boolean }) => {
    return (
      <div className="relative">
        <div className={`flex items-center gap-3 p-3 rounded-lg border bg-white ${level === 0 && !isUpline ? 'border-indigo-400 ring-2 ring-indigo-100 shadow-md' : 'border-gray-200 shadow-sm'} mb-3`} style={{ marginLeft: `${level * 2}rem` }}>
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <h5 className="font-bold text-gray-900">{node.shop_name}</h5>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-sm bg-gray-100 text-gray-700 border border-gray-200">
                {node.retailer_ref_id}
              </span>
              <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-sm ${isUpline ? 'bg-orange-100 text-orange-700' : 'bg-indigo-50 text-indigo-700'}`}>
                Level {node.absolute_level || getAbsLevelFallback(node)}
              </span>
              {level === 0 && !isUpline && <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-600 text-white">Target</span>}
              {isUpline && <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-orange-100 text-orange-700">Upline</span>}
            </div>
            <p className="text-sm text-gray-500 mt-0.5">{node.owner_name}</p>
          </div>
          <div className="flex items-center gap-2">
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${node.status === 'Active' ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`}>
              {node.status || 'Active'}
            </span>
            <button
              onClick={() => handleImpersonate(node)}
              className="text-indigo-600 bg-indigo-50 hover:bg-indigo-100 p-1.5 rounded-md transition-colors"
              title="View Dashboard"
            >
              <LayoutDashboard className="w-4 h-4" />
            </button>
          </div>
        </div>
        {node.children && node.children.filter((c: any) => c.role === 'Reseller').length > 0 && (
          <div className="relative border-l-2 border-gray-200 ml-[1.5rem] mt-[-10px] pt-4 pl-4">
            {node.children.filter((c: any) => c.role === 'Reseller').map((child: any) => (
              <div key={child.id} className="relative before:absolute before:top-[22px] before:-left-[17px] before:w-4 before:h-[2px] before:bg-gray-200">
                <TreeNode node={child} level={level + 1} />
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  const getAbsLevelFallback = (node: any) => {
      // Just a fallback in case absolute_level is missing
      return node.absolute_level || "?";
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex justify-between items-center p-6 border-b border-gray-100 bg-gray-50/50">
          <div>
            <h3 className="text-xl font-bold text-gray-900 flex items-center gap-2">
              <Network className="w-5 h-5 text-indigo-600" /> 
              {reseller.shop_name}'s Network Tree
            </h3>
            <p className="text-sm text-gray-500 mt-1">Ref ID: {reseller.retailer_ref_id}</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 transition-colors p-2 rounded-full hover:bg-gray-100">
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 bg-[#F5F6FA]">
          {loading ? (
            <div className="flex justify-center items-center py-20">
              <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
            </div>
          ) : (
            <div className="max-w-3xl mx-auto py-4">
              
              {/* Render Uplines (Linear Tree) */}
              {uplines.map((upline, idx) => (
                 <div key={upline.id} className="relative">
                   <TreeNode node={upline} level={idx} isUpline={true} />
                   <div className="absolute left-0 top-[60px] bottom-[-20px] w-0.5 bg-gray-200" style={{ marginLeft: `${(idx * 2) + 1.5}rem` }}></div>
                 </div>
              ))}

              {/* Render Target and Downlines (Recursive Tree) */}
              <div className="relative mt-2" style={{ marginLeft: `${uplines.length > 0 ? uplines.length * 2 : 0}rem` }}>
                <TreeNode node={fullTargetNode} level={0} />
              </div>

            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function PlatformNetworkModal({ resellers, onClose }: { resellers: any[], onClose: () => void }) {
  const navigate = useNavigate();

  const getAbsLevel = (id: number) => {
    const r = resellers.find((x: any) => x.id === id);
    if (!r) return 1;
    let depth = 1;
    let curr = r;
    while (curr && curr.referred_by) {
      depth++;
      curr = resellers.find((x: any) => x.retailer_ref_id === curr.referred_by);
    }
    if (depth === 1) return 1;
    return ((depth - 2) % 3) + 2;
  };

  const buildTree = (parentId: string | null): any[] => {
    const children = resellers.filter(r => (parentId ? r.referred_by === parentId : (!r.referred_by || !resellers.find(x => x.retailer_ref_id === r.referred_by))));
    return children.map(child => ({
      ...child,
      absolute_level: getAbsLevel(child.id),
      children: buildTree(child.retailer_ref_id)
    }));
  };

  const fullTree = buildTree(null);

  const handleImpersonate = (node: any) => {
    localStorage.setItem('retailer', JSON.stringify(node));
    navigate('/reseller-dashboard');
  };

  const TreeNode = ({ node, level = 0 }: { node: any, level?: number }) => {
    return (
      <div className="relative">
        <div className={`flex items-center gap-3 p-3 rounded-lg border bg-white ${level === 0 ? 'border-indigo-400 ring-2 ring-indigo-100 shadow-md' : 'border-gray-200 shadow-sm'} mb-3`} style={{ marginLeft: `${level * 2}rem` }}>
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <h5 className="font-bold text-gray-900">{node.shop_name}</h5>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-sm bg-gray-100 text-gray-700 border border-gray-200">
                {node.retailer_ref_id}
              </span>
              <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-sm bg-indigo-50 text-indigo-700`}>
                Level {node.absolute_level}
              </span>
              {level === 0 && <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-600 text-white">Root</span>}
            </div>
            <p className="text-sm text-gray-500 mt-0.5">{node.owner_name} • {node.contact_no}</p>
          </div>
          <div className="flex items-center gap-2">
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${node.status === 'Active' ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`}>
              {node.status || 'Active'}
            </span>
            <button
              onClick={() => handleImpersonate(node)}
              className="text-indigo-600 bg-indigo-50 hover:bg-indigo-100 p-1.5 rounded-md transition-colors"
              title="View Dashboard"
            >
              <LayoutDashboard className="w-4 h-4" />
            </button>
          </div>
        </div>
        {node.children && node.children.length > 0 && (
          <div className="relative border-l-2 border-gray-200 ml-[1.5rem] mt-[-10px] pt-4 pl-4">
            {node.children.map((child: any) => (
              <div key={child.id} className="relative before:absolute before:top-[22px] before:-left-[17px] before:w-4 before:h-[2px] before:bg-gray-200">
                <TreeNode node={child} level={level + 1} />
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex justify-between items-center p-6 border-b border-gray-100 bg-gray-50/50">
          <div>
            <h3 className="text-xl font-bold text-gray-900 flex items-center gap-2">
              <Network className="w-5 h-5 text-indigo-600" /> 
              Platform Network Tree
            </h3>
            <p className="text-sm text-gray-500 mt-1">Complete hierarchy (L1 to L4) of all resellers in the platform</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 transition-colors p-2 rounded-full hover:bg-gray-100">
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 bg-[#F5F6FA]">
          <div className="max-w-4xl mx-auto py-4">
            {fullTree.length > 0 ? fullTree.map((rootNode: any) => (
              <div key={rootNode.id} className="mb-10 relative">
                <TreeNode node={rootNode} level={0} />
              </div>
            )) : (
              <div className="text-center py-12 text-gray-500 flex flex-col items-center">
                <Network className="w-12 h-12 text-gray-300 mb-3" />
                <p>No network data available.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
