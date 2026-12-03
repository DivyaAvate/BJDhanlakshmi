import React, { useState, useEffect } from 'react';
import { IndianRupee, RefreshCw, CheckCircle, Clock, Search } from 'lucide-react';
import { useTransliteration, matchSearch } from '../../hooks/useTransliteration';
import { useTranslation } from 'react-i18next';
import { formatISTDate } from '../../utils/timezone';
import { exportToExcel, buildExportFilename } from '../../utils/excelExport';
import { AdminExcelExportButton } from '../../components/admin/AdminExcelExportButton';

export function AdminCommissionGeneration() {
  const { t } = useTranslation();
  const [commissions, setCommissions] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const { mrSearchTerm, hiSearchTerm, enSearchTerm } = useTransliteration(searchTerm);

  const getAuthHeaders = (): Record<string, string> => {
    const token = sessionStorage.getItem('admin_token') || localStorage.getItem('admin_token') || localStorage.getItem('token') || '';
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  const fetchCommissions = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/commissions', {
        headers: getAuthHeaders()
      });
      if (res.ok) {
        const data = await res.json();
        setCommissions(data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCommissions();
  }, []);

  const handlePay = async (id: number) => {
    if (!window.confirm("Mark this commission as paid?")) return;
    try {
      const res = await fetch(`/api/admin/commissions/${id}/pay`, {
        method: 'POST',
        headers: getAuthHeaders()
      });
      if (res.ok) {
        fetchCommissions();
      }
    } catch (err) {
      console.error(err);
      alert("Failed to update status");
    }
  };

  const filteredCommissions = commissions.filter((comm) => {
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    const mrTerm = mrSearchTerm ? mrSearchTerm.toLowerCase() : term;
    return [
      comm.earner_name,
      comm.earner_mobile,
      comm.retailer_name,
      comm.invoice_no,
      formatISTDate(comm.created_at),
      comm.amount?.toString(),
      comm.percentage?.toString(),
      `Level ${comm.level_earned}`,
      `${comm.level_earned}`
    ].some(val => matchSearch(val, term, mrSearchTerm, enSearchTerm, hiSearchTerm));
  });

  const handleExportCommissionsExcel = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const rows = filteredCommissions.map((comm) => ({
        created_at: formatISTDate(comm.created_at),
        earner_name: comm.earner_name || '—',
        earner_mobile: comm.earner_mobile || '—',
        retailer_name: comm.retailer_name || '—',
        invoice_no: comm.invoice_no || '—',
        level_earned: comm.level_earned ? `Level ${comm.level_earned}` : 'Direct',
        percentage: comm.percentage ? `${comm.percentage}%` : '—',
        amount: Number(comm.amount) || 0,
        status: comm.status || 'Generated',
      }));

      const totalAmount = rows.reduce((acc, r) => acc + (r.amount || 0), 0);

      await exportToExcel({
        sheetName: 'Commissions',
        title: 'DHANLAKSHMI MAHA EVENTS - COMMISSIONS REPORT',
        subtitle: `Generated on ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} | Total Records: ${rows.length}`,
        filename: buildExportFilename('Commissions', searchTerm ? 'Filtered' : 'All'),
        columns: [
          { header: 'Date', key: 'created_at', width: 14 },
          { header: 'Earner Name', key: 'earner_name', width: 22 },
          { header: 'Earner Mobile', key: 'earner_mobile', width: 16, type: 'string' },
          { header: 'From Retailer', key: 'retailer_name', width: 24 },
          { header: 'Invoice No', key: 'invoice_no', width: 18, type: 'string' },
          { header: 'Level', key: 'level_earned', width: 14 },
          { header: 'Percentage', key: 'percentage', width: 14 },
          { header: 'Amount', key: 'amount', width: 16, type: 'currency' },
          { header: 'Status', key: 'status', width: 14 },
        ],
        data: rows,
        summaryRows: [
          {
            labelColumn: 'percentage',
            label: 'Total Commissions:',
            values: {
              amount: totalAmount,
            },
          },
        ],
      });
    } catch (err) {
      console.error('Failed to export commissions:', err);
      alert('Failed to export commissions to Excel');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
        <div className="flex items-center gap-4">
          <div className="p-3 bg-green-50 rounded-xl">
            <IndianRupee className="w-8 h-8 text-green-600" />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-gray-900">{t('adminCommissions.title')}</h2>
            <p className="text-gray-500 text-sm mt-1">{t('adminCommissions.subtitle')}</p>
          </div>
        </div>
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search commissions..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm w-full focus:border-green-500 focus:ring-1 focus:ring-green-500 outline-none transition-all"
            />
          </div>
          <button 
            onClick={fetchCommissions}
            disabled={loading}
            className="flex items-center justify-center gap-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg font-medium transition-colors shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{t('adminCommissions.btnRefresh')}</span>
          </button>
          <AdminExcelExportButton
            onClick={handleExportCommissionsExcel}
            loading={exporting}
            disabled={loading || filteredCommissions.length === 0}
            totalCount={filteredCommissions.length}
            label="Export Excel"
          />
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50/80 border-b border-gray-200 text-xs uppercase tracking-wider text-gray-500 font-semibold">
                <th className="p-4">{t('adminCommissions.tableDate')}</th>
                <th className="p-4">{t('adminCommissions.tableEarnedBy')}</th>
                <th className="p-4">{t('adminCommissions.tableFromRetailer')}</th>
                <th className="p-4">{t('adminCommissions.tableLevel')}</th>
                <th className="p-4 text-right">{t('adminCommissions.tableAmount')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50 text-sm">
              {filteredCommissions.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-12 text-center text-gray-400">
                    <IndianRupee className="w-12 h-12 mx-auto text-gray-200 mb-3" />
                    <p className="font-semibold text-gray-600">{searchTerm ? 'No matching commissions found' : 'No commissions generated yet'}</p>
                    <p className="text-xs">{searchTerm ? 'Try a different search term' : 'When a retailer package is paid, automated commissions will appear here.'}</p>
                  </td>
                </tr>
              ) : (
                filteredCommissions.map((comm, i) => (
                  <tr key={i} className="hover:bg-gray-50/50">
                    <td className="p-4 text-gray-500">
                      {formatISTDate(comm.created_at)}
                    </td>
                    <td className="p-4">
                      <div className="font-medium text-gray-900">{comm.earner_name}</div>
                      <div className="text-xs text-gray-500">{comm.earner_mobile}</div>
                    </td>
                    <td className="p-4 text-gray-600">
                      {comm.retailer_name}
                      <div className="text-xs text-gray-400">{comm.invoice_no}</div>
                    </td>
                    <td className="p-4">
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-50 text-blue-700 border border-blue-100">
                        {comm.level_earned === 1 ? t('adminCommissions.directSponsor') : 
                         comm.level_earned === 2 ? `2nd ${t('adminCommissions.level')}` : 
                         comm.level_earned === 3 ? `3rd ${t('adminCommissions.level')}` : 
                         `4th ${t('adminCommissions.level')}`}
                      </span>
                      <div className="text-xs text-gray-500 mt-1">{comm.percentage}%</div>
                    </td>
                    <td className="p-4 text-right">
                      <span className="font-bold text-green-600 bg-green-50 px-3 py-1.5 rounded-lg border border-green-100">
                        ₹{comm.amount}
                      </span>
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
