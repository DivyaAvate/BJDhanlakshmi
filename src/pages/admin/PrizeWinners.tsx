



import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { formatISTDate, formatISTDateTime } from "../../utils/timezone";
import { exportToExcel, buildExportFilename } from "../../utils/excelExport";
import AdminExcelExportButton from "../../components/admin/AdminExcelExportButton";
import { levelLabel } from "../../utils/levelLabels";

export function PrizeWinners() {
  const { t } = useTranslation();
  const { prizeId } = useParams();
  const navigate = useNavigate();

  const [winners, setWinners] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  useEffect(() => {
    setLoading(true);

    fetch(
      `/api/admin/winners-by-prize/${prizeId}?page=${page}&limit=20`, ...(() => { const t = sessionStorage.getItem('admin_token') || localStorage.getItem('admin_token') || localStorage.getItem('token') || ''; return [t ? { headers: { Authorization: `Bearer ${t}` } } : {}]; })()
    )
      .then((res) => res.json())
      .then((data) => {
        setWinners(data.winners || []);
        setTotalPages(data.totalPages || 1);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [prizeId, page]);

  
  const [exportingPrizeExcel, setExportingPrizeExcel] = useState(false);

  const handleExportPrizeWinnersExcel = async () => {
    setExportingPrizeExcel(true);
    try {
      const token =
        sessionStorage.getItem('admin_token') ||
        localStorage.getItem('admin_token') ||
        localStorage.getItem('token') ||
        '';
      const res = await fetch(`/api/admin/winners-by-prize/${prizeId}?limit=1000`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = await res.json();
      const exportList = data.winners || [];

      if (exportList.length === 0) {
        alert('No winners to export for this prize.');
        return;
      }

      const prizeName = exportList[0]?.prize_name || exportList[0]?.name || 'Prize';
      const filename = buildExportFilename('Winners_' + prizeName);

      const rows = exportList.map((w: any, idx: number) => [
        idx + 1,
        w.customer_name || 'Customer',
        w.customer_mobile || '—',
        w.loan_number || 'N/A',
        w.location_name || 'General Location',
        w.shop_name || '—',
        levelLabel(w.draw_level || 'BSM'),
        prizeName,
        w.won_at ? formatISTDateTime(w.won_at) : '—'
      ]);

      await exportToExcel({
        filename,
        sheetName: 'Prize Winners',
        title: 'B.J. DHANLAKSHMI MAHAEVENTS — ' + prizeName.toUpperCase() + ' WINNERS',
        subtitle: 'Total Winners: ' + exportList.length + ' | Official Prize Winners List',
        columns: [
          { header: '#', width: 8, align: 'center' },
          { header: 'Winner Name', width: 24 },
          { header: 'Mobile Number', width: 16, align: 'center' },
          { header: 'Loan Number', width: 18, align: 'center' },
          { header: 'Location / Territory', width: 22 },
          { header: 'Retailer / Shop', width: 24 },
          { header: 'Draw Level', width: 14, align: 'center' },
          { header: 'Prize Won', width: 22 },
          { header: 'Winning Date (IST)', width: 24, align: 'center' }
        ],
        rows
      });
    } catch (err: any) {
      alert(err.message || 'Failed to export prize winners to Excel');
    } finally {
      setExportingPrizeExcel(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-[400px]">
        <div className="text-xl font-bold text-[#1557B0]">
          {t('prizeWinners.loading')}
        </div>
      </div>
    );
  }

  if (!loading && winners.length === 0) {
    return (
      <div className="space-y-6">
        <button
          onClick={() => navigate("/admin/prizes")}
          className="bg-white border border-neutral-200 text-[#1557B0] font-semibold px-4 py-2 rounded-xl hover:bg-neutral-50 transition"
        >
          {t('prizeWinners.back')}
        </button>

        <div className="bg-[#F7F8FA] border border-neutral-200 rounded-2xl shadow-sm p-10 text-center">
          <div className="text-6xl mb-4">
            🏆
          </div>

          <h2 className="text-2xl font-bold text-[#0B1F3A] mb-3">
            {t('prizeWinners.noWinnersTitle')}
          </h2>

          <p className="text-neutral-600">
            {t('prizeWinners.noWinnersDesc')}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <button
          onClick={() => navigate("/admin/prizes")}
          className="bg-white border border-neutral-200 text-[#1557B0] font-semibold px-4 py-2 rounded-xl hover:bg-neutral-50 transition cursor-pointer"
        >
          {t('prizeWinners.back')}
        </button>
        <AdminExcelExportButton
          onClick={handleExportPrizeWinnersExcel}
          loading={exportingPrizeExcel}
          disabled={winners.length === 0}
        />
      </div>

      {/* Header */}
      <div className="bg-gradient-to-r from-[#0B1F3A] via-[#1557B0] to-[#0B1F3A] text-white p-6 rounded-2xl shadow-xl">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold">
              🏆 {winners[0]?.name || "Prize"} {t('adminWinnersView.title')}
            </h2>

            <p className="mt-2 text-blue-100 text-sm sm:text-base">
              {t('prizeWinners.listTitle')}
            </p>
          </div>

          <div className="text-left sm:text-right">
            <div className="text-sm text-blue-100">
              {t('prizeWinners.currentPage')}
            </div>

            <div className="text-2xl sm:text-3xl font-bold">
              {page}/{totalPages}
            </div>
          </div>
        </div>
      </div>

      {/* Winners Table */}
      <div className="bg-white rounded-2xl border border-[#DDE2E8] shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-[#0B1F3A] text-white text-xs uppercase tracking-wider font-bold">
              <tr>
                <th className="py-4 px-4 text-center w-14">#</th>
                <th className="py-4 px-5">Winner Name</th>
                <th className="py-4 px-5 bg-[#0e2749] text-[#fef08a]">Loan Number</th>
                <th className="py-4 px-5">Location / Scope</th>
                <th className="py-4 px-5">Draw Level</th>
                <th className="py-4 px-5">Prize Won</th>
                <th className="py-4 px-5 text-right">Winning Date</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-[#E2E8F0] text-sm">
              {winners.map((w, index) => (
                <tr
                  key={w.id}
                  className="hover:bg-[#F7F8FA] transition-colors group"
                >
                  <td className="py-4 px-4 text-center">
                    <span className="w-7 h-7 rounded-lg bg-slate-100 group-hover:bg-[#1557B0]/10 group-hover:text-[#1557B0] flex items-center justify-center mx-auto text-xs font-mono font-bold text-slate-500">
                      #{(page - 1) * 20 + index + 1}
                    </span>
                  </td>
                  <td className="py-4 px-5">
                    <div className="font-bold text-[#0B1F3A] text-sm">{w.customer_name || 'Customer'}</div>
                    <div className="text-xs text-slate-500 font-mono">
                      {w.customer_mobile ? `+91 XXXXX X${String(w.customer_mobile).slice(-4)}` : 'Mobile Protected'}
                    </div>
                  </td>
                  <td className="py-4 px-5 bg-[#F7F8FA]/60 group-hover:bg-[#F7F8FA]">
                    {w.loan_number && String(w.loan_number).trim() ? (
                      <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-white text-[#1557B0] border border-[#1557B0]/30 font-mono text-xs font-extrabold tracking-wide">
                        {String(w.loan_number).trim()}
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400 font-mono italic">Not Available</span>
                    )}
                  </td>
                  <td className="py-4 px-5">
                    <div className="font-semibold text-xs text-[#0B1F3A]">{w.location_name || 'General Location'}</div>
                    {w.shop_name && <div className="text-xs text-slate-500 truncate max-w-[160px]">{w.shop_name}</div>}
                  </td>
                  <td className="py-4 px-5">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#1557B0]/10 text-[#1557B0] border border-[#1557B0]/20">
                      {levelLabel(w.draw_level || 'BSM')}
                    </span>
                  </td>
                  <td className="py-4 px-5 font-bold text-[#0B1F3A]">
                    {w.prize_name || w.name}
                  </td>
                  <td className="py-4 px-5 text-slate-500 text-xs text-right whitespace-nowrap">
                    {formatISTDate(w.won_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex justify-center items-center gap-4 bg-[#F7F8FA] p-4 border-t border-neutral-200">
          <button
            onClick={() => setPage(page - 1)}
            disabled={page === 1}
            className="px-4 py-2 bg-white border border-neutral-200 rounded-lg disabled:opacity-50 hover:bg-neutral-100 text-sm font-medium"
          >
            {t('prizeWinners.btnPrev')}
          </button>

          <span className="font-bold text-gray-700 text-sm">
            {t('prizeWinners.pageLabel')} {page} {t('prizeWinners.ofLabel')} {totalPages}
          </span>

          <button
            onClick={() => setPage(page + 1)}
            disabled={page >= totalPages}
            className="px-4 py-2 bg-[#1557B0] hover:bg-[#1557B0]/90 text-white rounded-lg disabled:opacity-50 text-sm font-medium shadow-sm"
          >
            {t('prizeWinners.btnNext')}
          </button>
        </div>
      </div>
    </div>
  );
}