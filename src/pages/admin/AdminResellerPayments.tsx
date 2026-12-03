import React, { useState, useEffect } from 'react';
import { IndianRupee, RefreshCw, CheckCircle, Landmark, AlertCircle, Search } from 'lucide-react';
import { useTransliteration, matchSearch } from '../../hooks/useTransliteration';
import { useTranslation } from 'react-i18next';
import { exportToExcel, buildExportFilename } from '../../utils/excelExport';
import { AdminExcelExportButton } from '../../components/admin/AdminExcelExportButton';

export function AdminResellerPayments() {
  const { t } = useTranslation();
  const [payments, setPayments] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const { mrSearchTerm, hiSearchTerm, enSearchTerm } = useTransliteration(searchTerm);

  const getAuthHeaders = (): Record<string, string> => {
    const token = sessionStorage.getItem('admin_token') || localStorage.getItem('admin_token') || localStorage.getItem('token') || '';
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  const fetchPayments = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/reseller-payments', {
        headers: getAuthHeaders()
      });
      if (res.ok) {
        const data = await res.json();
        setPayments(data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPayments();
  }, []);

  const handlePay = async (id: number, currentStatus: string) => {
    const newStatus = currentStatus === 'Paid' ? 'Pending' : 'Paid';
    if (!window.confirm(`Mark this reseller as ${newStatus}?`)) return;
    try {
      const res = await fetch(`/api/admin/reseller-payments/${id}/pay`, { 
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders()
        },
        body: JSON.stringify({ status: newStatus })
      });
      if (res.ok) {
        fetchPayments();
      }
    } catch (err) {
      console.error(err);
      alert("Failed to update status");
    }
  };

  const filteredPayments = payments.filter((p) => {
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    const mrTerm = mrSearchTerm ? mrSearchTerm.toLowerCase() : term;
    return [
      p.shop_name,
      p.owner_name,
      p.contact_no,
      p.bank_name,
      p.account_no,
      p.ifsc_code,
      p.upi_id,
      p.payment_status
    ].some(val => matchSearch(val, term, mrSearchTerm, enSearchTerm, hiSearchTerm));
  });

  const handleExportPaymentsExcel = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const rows = filteredPayments.map((p, idx) => {
        const totalEarned = Number(p.total_earned || 0);
        const totalPaid = Number(p.total_paid || 0);
        const totalRequested = Number(p.total_requested || 0);
        const pendingBalance = totalEarned - totalPaid - totalRequested;

        return {
          sr_no: idx + 1,
          shop_name: p.shop_name || '—',
          owner_name: p.owner_name || '—',
          contact_no: p.contact_no || '—',
          bank_name: p.bank_name || '—',
          account_no: p.account_no || '—',
          ifsc_code: p.ifsc_code || '—',
          upi_id: p.upi_id || '—',
          total_earned: totalEarned,
          total_paid: totalPaid,
          total_requested: totalRequested,
          pending_balance: pendingBalance,
          payment_status: p.payment_status || 'Pending',
        };
      });

      const totalEarnedSum = rows.reduce((acc, r) => acc + r.total_earned, 0);
      const totalPaidSum = rows.reduce((acc, r) => acc + r.total_paid, 0);
      const totalRequestedSum = rows.reduce((acc, r) => acc + r.total_requested, 0);
      const pendingBalanceSum = rows.reduce((acc, r) => acc + r.pending_balance, 0);

      await exportToExcel({
        sheetName: 'Reseller Payments',
        title: 'DHANLAKSHMI MAHA EVENTS - RESELLER PAYMENTS ROSTER',
        subtitle: `Generated on ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} | Total Resellers: ${rows.length}`,
        filename: buildExportFilename('Reseller_Payments', searchTerm ? 'Filtered' : 'All'),
        columns: [
          { header: 'Sr. No', key: 'sr_no', width: 8, align: 'center' },
          { header: 'Shop / Reseller Name', key: 'shop_name', width: 24 },
          { header: 'Owner Name', key: 'owner_name', width: 20 },
          { header: 'Contact No', key: 'contact_no', width: 16, type: 'string' },
          { header: 'Bank Name', key: 'bank_name', width: 18 },
          { header: 'Account No', key: 'account_no', width: 20, type: 'string' },
          { header: 'IFSC Code', key: 'ifsc_code', width: 16, type: 'string' },
          { header: 'UPI ID', key: 'upi_id', width: 20, type: 'string' },
          { header: 'Total Earned', key: 'total_earned', width: 16, type: 'currency' },
          { header: 'Total Paid', key: 'total_paid', width: 16, type: 'currency' },
          { header: 'Requested', key: 'total_requested', width: 16, type: 'currency' },
          { header: 'Pending Balance', key: 'pending_balance', width: 16, type: 'currency' },
          { header: 'Status', key: 'payment_status', width: 14 },
        ],
        data: rows,
        summaryRows: [
          {
            labelColumn: 'upi_id',
            label: 'Grand Totals:',
            values: {
              total_earned: totalEarnedSum,
              total_paid: totalPaidSum,
              total_requested: totalRequestedSum,
              pending_balance: pendingBalanceSum,
            },
          },
        ],
      });
    } catch (err) {
      console.error('Failed to export reseller payments:', err);
      alert('Failed to export reseller payments to Excel');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
        <div className="flex items-center gap-4">
          <div className="p-3 bg-indigo-50 rounded-xl">
            <Landmark className="w-8 h-8 text-indigo-600" />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-gray-900">{t('adminResellerPayments.title')}</h2>
            <p className="text-gray-500 text-sm mt-1">{t('adminResellerPayments.subtitle')}</p>
          </div>
        </div>
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search reseller payments..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm w-full focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition-all"
            />
          </div>
          <button 
            onClick={fetchPayments}
            disabled={loading}
            className="flex items-center justify-center gap-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg font-medium transition-colors shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{t('adminResellerPayments.refresh')}</span>
          </button>
          <AdminExcelExportButton
            onClick={handleExportPaymentsExcel}
            loading={exporting}
            disabled={loading || filteredPayments.length === 0}
            totalCount={filteredPayments.length}
            label="Export Excel"
          />
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50/80 border-b border-gray-200 text-xs uppercase tracking-wider text-gray-500 font-semibold">
                <th className="p-4 w-12 text-center">{t('adminResellerPayments.tableSrNo')}</th>
                <th className="p-4">{t('adminResellerPayments.tableReseller')}</th>
                <th className="p-4">{t('adminResellerPayments.tableBankDetails')}</th>
                <th className="p-4">{t('adminResellerPayments.tableBalances')}</th>
                <th className="p-4">{t('adminResellerPayments.tableStatus')}</th>
                <th className="p-4 text-right">{t('adminResellerPayments.tableAction')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50 text-sm">
              {filteredPayments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-12 text-center text-gray-400">
                    <CheckCircle className="w-12 h-12 mx-auto text-green-400 mb-3" />
                    <p className="font-semibold text-gray-600">{searchTerm ? 'No matching reseller payments found' : t('adminResellerPayments.noResellers')}</p>
                    <p className="text-xs">{searchTerm ? 'Try a different search term' : t('adminResellerPayments.noResellersDesc')}</p>
                  </td>
                </tr>
              ) : (
                filteredPayments.map((p, i) => (
                  <tr key={i} className="hover:bg-gray-50/50">
                    <td className="p-4 text-center text-gray-500 font-semibold">{i + 1}</td>
                    <td className="p-4">
                      <div className="font-bold text-gray-900">{p.shop_name}</div>
                      <div className="text-xs text-gray-500">{p.owner_name} | {p.contact_no}</div>
                    </td>
                    <td className="p-4">
                      {p.bank_name || p.account_no || p.ifsc_code || p.upi_id ? (
                        <div className="space-y-1">
                          {p.bank_name && <div className="text-xs"><span className="text-gray-400 font-medium">{t('adminResellerPayments.bank')}</span> {p.bank_name}</div>}
                          {p.account_no && <div className="text-xs"><span className="text-gray-400 font-medium">{t('adminResellerPayments.acc')}</span> {p.account_no}</div>}
                          {p.ifsc_code && <div className="text-xs"><span className="text-gray-400 font-medium">{t('adminResellerPayments.ifsc')}</span> {p.ifsc_code}</div>}
                          {p.upi_id && <div className="text-xs"><span className="text-gray-400 font-medium">{t('adminResellerPayments.upi')}</span> {p.upi_id}</div>}
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 text-orange-500 text-xs">
                          <AlertCircle className="w-4 h-4" />
                          <span>{t('adminResellerPayments.noPaymentDetails')}</span>
                        </div>
                      )}
                    </td>
                    <td className="p-4">
                      <div className="space-y-1">
                        <div className="text-xs"><span className="text-gray-400 font-medium">{t('adminResellerPayments.pending')}:</span> <span className="font-bold text-orange-600">₹{((p.total_earned || 0) - (p.total_paid || 0) - (p.total_requested || 0)).toFixed(2)}</span></div>
                        <div className="text-xs"><span className="text-gray-400 font-medium">{t('adminResellerPayments.paid')}:</span> <span className="font-bold text-green-600">₹{Number(p.total_paid || 0).toFixed(2)}</span></div>
                        {Number(p.total_requested || 0) > 0 && <div className="text-xs"><span className="text-gray-400 font-medium">{t('adminResellerPayments.requested')}:</span> <span className="font-bold text-yellow-600">₹{Number(p.total_requested || 0).toFixed(2)}</span></div>}
                      </div>
                    </td>
                    <td className="p-4">
                      <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold ${p.payment_status === 'Paid' ? 'bg-green-100 text-green-700' : p.payment_status === 'Requested' ? 'bg-yellow-100 text-yellow-700 shadow-sm animate-pulse' : 'bg-orange-100 text-orange-700'}`}>
                        {p.payment_status === 'Requested' ? t('adminResellerPayments.withdrawalRequested') : (p.payment_status === 'Paid' ? t('adminResellerPayments.paid') : t('adminResellerPayments.pending'))}
                      </span>
                    </td>
                    <td className="p-4 text-right">
                      <button
                        onClick={() => handlePay(p.reseller_id, p.payment_status || 'Pending')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-bold border transition-colors ${
                          p.payment_status === 'Paid' 
                            ? 'bg-orange-50 text-orange-700 hover:bg-orange-100 border-orange-200' 
                            : 'bg-green-50 text-green-700 hover:bg-green-100 border-green-200'
                        }`}
                      >
                        <CheckCircle className="w-4 h-4" />
                        {p.payment_status === 'Paid' ? t('adminResellerPayments.markPending') : t('adminResellerPayments.markPaid')}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
