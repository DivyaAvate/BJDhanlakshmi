
import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Plus, Edit2, Trash2, Award, Lock, Image as ImageIcon, AlertCircle, Info, CheckCircle2, X } from 'lucide-react';
import { exportToExcel, buildExportFilename } from '../../utils/excelExport';
import { AdminExcelExportButton } from '../../components/admin/AdminExcelExportButton';

export function AdminPrizes() {
  const [prizes, setPrizes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [exportingPrizes, setExportingPrizes] = useState(false);

  const handleExportPrizesExcel = async () => {
    if (prizes.length === 0) {
      alert('No prizes to export.');
      return;
    }
    setExportingPrizes(true);
    try {
      const filename = buildExportFilename('Prize_Inventory');

      const rows = prizes.map((p, idx) => {
        const total = Number(p.total_quantity || 0);
        const drawn = Number(p.drawn_quantity || 0);
        const remaining = Math.max(0, total - drawn);
        return [
          idx + 1,
          p.id,
          p.name,
          p.tier,
          total,
          drawn,
          remaining,
          p.draw_order ?? p.display_order ?? 0,
          p.is_locked ? 'Deactivated' : 'Active'
        ];
      });

      const sumTotal = prizes.reduce((acc, p) => acc + Number(p.total_quantity || 0), 0);
      const sumDrawn = prizes.reduce((acc, p) => acc + Number(p.drawn_quantity || 0), 0);
      const sumRemaining = prizes.reduce((acc, p) => acc + Math.max(0, Number(p.total_quantity || 0) - Number(p.drawn_quantity || 0)), 0);

      const totalRow = [
        'TOTAL',
        prizes.length + ' Prizes',
        '',
        'Totals:',
        sumTotal,
        sumDrawn,
        sumRemaining,
        '',
        ''
      ];

      await exportToExcel({
        filename,
        sheetName: 'Prize Inventory',
        title: 'B.J. DHANLAKSHMI MAHAEVENTS — MASTER PRIZE INVENTORY',
        subtitle: 'Total Prizes: ' + prizes.length + ' | Active Catalog',
        columns: [
          { header: '#', width: 8, align: 'center' },
          { header: 'Prize ID', width: 12, align: 'center' },
          { header: 'Prize Name', width: 26 },
          { header: 'Tier', width: 10, align: 'center' },
          { header: 'Total Quantity', width: 16, align: 'right' },
          { header: 'Drawn Quantity', width: 16, align: 'right' },
          { header: 'Remaining Available', width: 20, align: 'right' },
          { header: 'Draw Order', width: 14, align: 'center' },
          { header: 'Catalog Status', width: 16, align: 'center' }
        ],
        rows,
        totalRow
      });
    } catch (err: any) {
      alert(err.message || 'Failed to export prize inventory');
    } finally {
      setExportingPrizes(false);
    }
  };
  const [formData, setFormData] = useState({
    id: null,
    name: '',
    image_url: '',
    tier: 1,
    total_quantity: 0,
    is_locked: false,
    draw_order: 0
  });
  
  // Custom Alert Modal State
  const [alertModal, setAlertModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    type: 'error' | 'success' | 'warning' | 'info';
  }>({
    isOpen: false,
    title: '',
    message: '',
    type: 'info'
  });

  const showAlert = (title: string, message: string, type: 'error' | 'success' | 'warning' | 'info' = 'info') => {
    setAlertModal({ isOpen: true, title, message, type });
  };

  const getAuthHeaders = () => {
    const token =
      sessionStorage.getItem('admin_token') ||
      localStorage.getItem('admin_token') ||
      localStorage.getItem('token') ||
      localStorage.getItem('adminToken') ||
      '';
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  useEffect(() => {
    fetchPrizes();
  }, []);

  const fetchPrizes = async () => {
    try {
      const response = await axios.get('/api/admin/prizes', { headers: getAuthHeaders() });
      setPrizes(response.data);
    } catch (error) {
      console.error('Failed to fetch prizes:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const file = e.target.files[0];
    const uploadData = new FormData();
    uploadData.append('file', file);
    setIsUploading(true);
    try {
      const response = await axios.post('/api/upload', uploadData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      if (response.data.success) {
        setFormData({ ...formData, image_url: response.data.url });
      }
    } catch (error) {
      console.error('Upload failed', error);
      showAlert('Upload Failed', 'Failed to upload image. Please try again.', 'error');
    } finally {
      setIsUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const headers = getAuthHeaders();
      if (formData.id) {
        await axios.put(`/api/admin/prizes/${formData.id}`, formData, { headers });
      } else {
        await axios.post('/api/admin/prizes', formData, { headers });
      }
      setIsModalOpen(false);
      fetchPrizes();
    } catch (error: any) {
      console.error('Failed to save prize:', error);
      const backendError = error.response?.data?.error || 'Failed to save prize. Please check your inputs.';
      showAlert('Save Error', backendError, 'error');
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('Are you sure you want to delete this prize?')) return;
    try {
      const res = await axios.delete(`/api/admin/prizes/${id}`, { headers: getAuthHeaders() });
      if (res.data.message) {
        showAlert('Information', res.data.message, 'info'); // Notifies if it was locked instead of deleted
      }
      fetchPrizes();
    } catch (error: any) {
      console.error('Failed to delete prize:', error);
      const backendError = error.response?.data?.error || 'Failed to delete prize.';
      showAlert('Delete Error', backendError, 'error');
    }
  };

  const openModal = (prize?: any) => {
    if (prize) {
      setFormData({
        id: prize.id,
        name: prize.name,
        image_url: prize.image_url || '',
        tier: prize.tier,
        total_quantity: prize.total_quantity,
        is_locked: !!prize.is_locked,
        draw_order: prize.draw_order ?? prize.display_order ?? 0
      });
    } else {
      setFormData({
        id: null,
        name: '',
        image_url: '',
        tier: 1,
        total_quantity: 1,
        is_locked: false,
        draw_order: prizes.length > 0 ? Math.max(...prizes.map((p: any) => p.draw_order || 0)) + 1 : 1
      });
    }
    setIsModalOpen(true);
  };

  if (loading) return <div className="p-8 text-center text-gray-500">Loading prizes...</div>;

  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h2 className="text-2xl font-bold text-[#0B1F3A] flex items-center gap-2">
            <Award className="w-6 h-6 text-[#C79A3B]" />
            Prize Inventory Management
          </h2>
          <p className="text-sm text-neutral-500 mt-1">Manage lucky draw prizes, tiers, and quantities.</p>
        </div>
        <div className="flex items-center gap-3">
          <AdminExcelExportButton
            onClick={handleExportPrizesExcel}
            loading={exportingPrizes}
            disabled={prizes.length === 0}
          />
          <button
            onClick={() => openModal()}
            className="bg-[#1557B0] hover:bg-[#0F4591] active:bg-[#0D3B7C] text-white px-4 py-2 rounded-lg font-semibold inline-flex items-center justify-center gap-2 transition shadow-xs whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Add Prize</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
        {prizes.map((prize) => (
          <div key={prize.id} className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden hover:shadow-md transition">
            <div className="h-40 bg-gray-50 relative flex items-center justify-center">
              {prize.image_url ? (
                <img src={prize.image_url} alt={prize.name} className="w-full h-full object-cover" />
              ) : (
                <ImageIcon className="w-12 h-12 text-gray-300" />
              )}
              {prize.is_locked ? (
                <div className="absolute top-2 right-2 bg-red-100 text-red-700 px-2 py-1 rounded-md text-xs font-bold flex items-center gap-1 shadow-sm">
                  <Lock className="w-3 h-3" /> Deactivated
                </div>
              ) : (
                <div className="absolute top-2 right-2 bg-white/90 px-2 py-1 rounded-md text-xs font-bold text-gray-700 shadow-sm backdrop-blur-sm flex items-center gap-1.5">
                  <span className="text-[#1557B0]">Tier {prize.tier}</span>
                  <span className="text-gray-300">•</span>
                  <span>Order #{prize.draw_order ?? prize.display_order ?? 0}</span>
                </div>
              )}
            </div>
            
            <div className="p-4">
              <h3 className="font-bold text-gray-800 text-lg mb-1 truncate">{prize.name}</h3>
              <div className="flex justify-between items-center text-sm text-gray-500 mb-4">
                <span>Total Winners: <strong className="text-gray-900">{prize.total_quantity}</strong></span>
                <span>Drawn: <strong className="text-[#1557B0]">{prize.drawn_quantity}</strong></span>
              </div>
              
              <div className="w-full bg-gray-100 rounded-full h-2 mb-4">
                <div 
                  className="bg-[#1557B0] h-2 rounded-full" 
                  style={{ width: `${prize.total_quantity > 0 ? (prize.drawn_quantity / prize.total_quantity) * 100 : 0}%` }}
                ></div>
              </div>

              <div className="flex justify-between gap-2">
                <button
                  onClick={() => openModal(prize)}
                  className="flex-1 bg-gray-50 hover:bg-gray-100 text-gray-700 py-1.5 rounded-lg text-sm font-medium flex items-center justify-center gap-1 transition"
                >
                  <Edit2 className="w-4 h-4" /> Edit
                </button>
                <button
                  onClick={() => handleDelete(prize.id)}
                  className="bg-red-50 hover:bg-red-100 text-red-600 p-1.5 rounded-lg transition"
                  title="Delete/Lock"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-xl relative">
            <h3 className="text-xl font-bold text-gray-800 mb-4">
              {formData.id ? 'Edit Prize' : 'Add New Prize'}
            </h3>
            
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Prize Name</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({...formData, name: e.target.value})}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:border-[#1557B0] focus:ring-1 focus:ring-[#1557B0]"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Tier Category</label>
                  <select
                    value={formData.tier}
                    onChange={(e) => setFormData({...formData, tier: Number(e.target.value)})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:border-[#1557B0]"
                  >
                    <option value={1}>Tier 1 (Major Bumper)</option>
                    <option value={2}>Tier 2 (Mid)</option>
                    <option value={3}>Tier 3 (Mass)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Total Winners</label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={formData.total_quantity}
                    onChange={(e) => setFormData({...formData, total_quantity: Number(e.target.value)})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:border-[#1557B0]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Display Order</label>
                  <input
                    type="number"
                    min="0"
                    value={formData.draw_order}
                    onChange={(e) => setFormData({...formData, draw_order: Number(e.target.value)})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:border-[#1557B0]"
                  />
                  <span className="text-[11px] text-gray-400">Higher numbers display first</span>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Public Status</label>
                  <select
                    value={formData.is_locked ? 'locked' : 'active'}
                    onChange={(e) => setFormData({...formData, is_locked: e.target.value === 'locked'})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:border-[#1557B0]"
                  >
                    <option value="active">Active (Visible)</option>
                    <option value="locked">Deactivated (Hidden)</option>
                  </select>
                  <span className="text-[11px] text-gray-400">Hidden from public active list</span>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Prize Image</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={formData.image_url}
                    onChange={(e) => setFormData({...formData, image_url: e.target.value})}
                    placeholder="Image URL or Upload"
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:border-[#1557B0] text-sm"
                  />
                  <div className="relative">
                    <input
                      type="file"
                      onChange={handleFileUpload}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      accept="image/*"
                    />
                    <button
                      type="button"
                      disabled={isUploading}
                      className="px-3 py-2 bg-gray-100 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-200 transition whitespace-nowrap"
                    >
                      {isUploading ? '...' : 'Upload'}
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-3 mt-6 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-gray-600 font-medium hover:bg-gray-50 rounded-lg transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#1557B0] hover:bg-[#1557B0]/90 text-white font-medium rounded-lg transition shadow-sm"
                >
                  Save Prize
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Custom Alert Modal */}
      {alertModal.isOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200">
            <div className={`p-6 flex flex-col items-center text-center ${
              alertModal.type === 'error' ? 'bg-red-50' : 
              alertModal.type === 'success' ? 'bg-green-50' : 
              alertModal.type === 'warning' ? 'bg-yellow-50' : 'bg-blue-50'
            }`}>
              <div className={`w-16 h-16 rounded-full flex items-center justify-center mb-4 shadow-sm ${
                alertModal.type === 'error' ? 'bg-red-100 text-red-600' : 
                alertModal.type === 'success' ? 'bg-green-100 text-green-600' : 
                alertModal.type === 'warning' ? 'bg-yellow-100 text-yellow-600' : 'bg-blue-100 text-blue-600'
              }`}>
                {alertModal.type === 'error' && <AlertCircle className="w-8 h-8" />}
                {alertModal.type === 'success' && <CheckCircle2 className="w-8 h-8" />}
                {alertModal.type === 'info' && <Info className="w-8 h-8" />}
                {alertModal.type === 'warning' && <AlertCircle className="w-8 h-8" />}
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-2">{alertModal.title}</h3>
              <p className="text-gray-600 text-sm font-medium">{alertModal.message}</p>
            </div>
            <div className="p-4 bg-white border-t border-gray-100 flex justify-center">
              <button
                onClick={() => setAlertModal({ ...alertModal, isOpen: false })}
                className="px-8 py-2.5 bg-gray-900 hover:bg-gray-800 text-white font-semibold rounded-xl shadow-md transition-colors w-full focus:outline-none focus:ring-2 focus:ring-gray-900 focus:ring-offset-2"
              >
                Okay
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
