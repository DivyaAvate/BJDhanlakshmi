import { useState, useEffect, useTransition } from 'react';
import {
  MessageSquare,
  Search,
  RefreshCw,
  Phone,
  Mail,
  ExternalLink,
  CheckCircle2,
  Clock,
  Archive,
  Eye,
  X,
  ChevronLeft,
  ChevronRight,
  Filter,
  User,
  Calendar,
  Globe
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { formatISTDateTime } from '../../utils/timezone';
import { exportToExcel, buildExportFilename } from '../../utils/excelExport';
import AdminExcelExportButton from '../../components/admin/AdminExcelExportButton';

interface ContactMessage {
  id: number;
  name: string;
  mobile: string;
  email: string | null;
  subject: string;
  message: string;
  status: 'new' | 'read' | 'responded' | 'archived';
  ip_address: string | null;
  created_at: string;
  updated_at: string;
}

interface StatusCounts {
  total: number;
  new: number;
  read: number;
  responded: number;
  archived: number;
}

export default function AdminInquiries() {
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedMessage, setSelectedMessage] = useState<ContactMessage | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [counts, setCounts] = useState<StatusCounts>({
    total: 0,
    new: 0,
    read: 0,
    responded: 0,
    archived: 0
  });
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  // Search debounce
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      setPage(1);
    }, 300);

    return () => clearTimeout(handler);
  }, [searchQuery]);

  const [exportingInquiriesExcel, setExportingInquiriesExcel] = useState(false);

  const handleExportInquiriesExcel = async () => {
    setExportingInquiriesExcel(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (debouncedSearch) params.set('search', debouncedSearch);
      params.set('limit', '5000');

      const token = sessionStorage.getItem('admin_token') || localStorage.getItem('token') || '';
      const headers: Record<string, string> = {};
      if (token) {
        headers['Authorization'] = 'Bearer ' + token;
      }

      const res = await fetch('/api/admin/contact-messages?' + params.toString(), { headers });
      const data = await res.json();
      const exportList = data.messages || [];

      if (exportList.length === 0) {
        alert('No contact inquiries to export with current filters.');
        return;
      }

      const filename = buildExportFilename('Contact_Inquiries');

      const rows = exportList.map((m: any, idx: number) => [
        idx + 1,
        m.id,
        m.created_at ? formatISTDateTime(m.created_at) : '—',
        m.name || '—',
        m.mobile || '—',
        m.email || '—',
        m.subject || '—',
        m.message || '—',
        m.status ? m.status.toUpperCase() : 'NEW'
      ]);

      await exportToExcel({
        filename,
        sheetName: 'Inquiries',
        title: 'B.J. DHANLAKSHMI MAHAEVENTS — CONTACT INQUIRIES & MESSAGES',
        subtitle: 'Status: ' + statusFilter + ' | Search: ' + (debouncedSearch || 'None') + ' | Total: ' + exportList.length,
        columns: [
          { header: '#', width: 8, align: 'center' },
          { header: 'Message ID', width: 14, align: 'center' },
          { header: 'Timestamp (IST)', width: 22, align: 'center' },
          { header: 'Customer Name', width: 22 },
          { header: 'Mobile Number', width: 16, align: 'center' },
          { header: 'Email Address', width: 24 },
          { header: 'Subject', width: 26 },
          { header: 'Message Body', width: 45 },
          { header: 'Status', width: 14, align: 'center' }
        ],
        rows
      });
    } catch (err: any) {
      alert(err.message || 'Failed to export contact inquiries to Excel');
    } finally {
      setExportingInquiriesExcel(false);
    }
  };

  const loadMessages = async () => {
    setLoading(true);
    setStatusError(null);
    try {
      const adminToken = sessionStorage.getItem('admin_token') || localStorage.getItem('token') || localStorage.getItem('adminToken') || sessionStorage.getItem('admin');
      const headers: Record<string, string> = {};
      if (adminToken) {
        headers['Authorization'] = `Bearer ${adminToken}`;
      }

      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('limit', '15');
      if (statusFilter !== 'all') {
        params.set('status', statusFilter);
      }
      if (debouncedSearch.trim()) {
        params.set('search', debouncedSearch.trim());
      }

      const res = await fetch(`/api/admin/contact-messages?${params.toString()}`, {
        headers
      });

      if (!res.ok) {
        throw new Error(`Failed to load messages (status ${res.status})`);
      }

      const json = await res.json();
      if (json.success) {
        startTransition(() => {
          setMessages(json.data || []);
          setTotalPages(json.pagination?.totalPages || 1);
          setTotalCount(json.pagination?.total || 0);
          if (json.counts) {
            setCounts(json.counts);
          }
        });
      }
    } catch (err: any) {
      console.error('Error loading contact messages:', err);
      setStatusError('Failed to fetch contact inquiries. Please verify admin session.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMessages();
  }, [page, statusFilter, debouncedSearch]);

  const updateMessageStatus = async (id: number, newStatus: 'new' | 'read' | 'responded' | 'archived') => {
    setIsUpdatingStatus(true);
    try {
      const adminToken = sessionStorage.getItem('admin_token') || localStorage.getItem('token') || localStorage.getItem('adminToken') || sessionStorage.getItem('admin');
      const res = await fetch(`/api/admin/contact-messages/${id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(adminToken ? { Authorization: `Bearer ${adminToken}` } : {})
        },
        body: JSON.stringify({ status: newStatus })
      });

      const json = await res.json();
      if (json.success && json.data) {
        // Update list locally
        setMessages(prev => prev.map(m => m.id === id ? json.data : m));
        // Update selected message if currently open
        if (selectedMessage && selectedMessage.id === id) {
          setSelectedMessage(json.data);
        }
        // Refresh counts
        loadMessages();
      } else {
        alert(json.message || 'Failed to update status.');
      }
    } catch (err: any) {
      console.error('Error updating status:', err);
      alert('Network error while updating status.');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'new':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-600 animate-pulse" />
            New
          </span>
        );
      case 'read':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-700 border border-gray-200">
            <Clock className="w-3 h-3 text-gray-400" />
            Read
          </span>
        );
      case 'responded':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="w-3 h-3 text-emerald-500" />
            Responded
          </span>
        );
      case 'archived':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-neutral-100 text-neutral-500 border border-neutral-200">
            <Archive className="w-3 h-3 text-neutral-400" />
            Archived
          </span>
        );
      default:
        return null;
    }
  };

  return (
    <div className="space-y-6">
      {/* ── Page Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#1557B0]/10 border border-[#1557B0]/20 flex items-center justify-center text-[#1557B0]">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-gray-900 tracking-tight">
                Contact Messages
              </h1>
              <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
                Manage public enquiries and customer/business contact requests.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <AdminExcelExportButton
            onClick={handleExportInquiriesExcel}
            loading={exportingInquiriesExcel}
            disabled={totalCount === 0}
            size="sm"
          />
          <Button
            variant="outline"
            size="sm"
            onClick={() => loadMessages()}
            className="flex items-center gap-1.5 text-xs text-gray-600 hover:text-gray-900"
            disabled={loading}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* ── Status Metric Cards ── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 sm:gap-4">
        {/* Total Inquiries */}
        <div
          onClick={() => { setStatusFilter('all'); setPage(1); }}
          className={`p-4 rounded-2xl border transition-all cursor-pointer ${
            statusFilter === 'all'
              ? 'bg-white border-[#1557B0] shadow-sm ring-1 ring-[#1557B0]'
              : 'bg-white border-gray-200/80 hover:border-gray-300 shadow-2xs'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">All Inquiries</span>
            <MessageSquare className="w-4 h-4 text-gray-400" />
          </div>
          <div className="mt-2 text-2xl font-black text-gray-900">{counts.total}</div>
          <span className="text-[11px] text-gray-400 mt-0.5 block">Total recorded</span>
        </div>

        {/* New / Unread */}
        <div
          onClick={() => { setStatusFilter('new'); setPage(1); }}
          className={`p-4 rounded-2xl border transition-all cursor-pointer ${
            statusFilter === 'new'
              ? 'bg-blue-50/50 border-blue-500 shadow-sm ring-1 ring-blue-500'
              : 'bg-white border-gray-200/80 hover:border-blue-300 shadow-2xs'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-blue-700 uppercase tracking-wider">New Inquiries</span>
            <span className="w-2 h-2 rounded-full bg-blue-600 animate-pulse" />
          </div>
          <div className="mt-2 text-2xl font-black text-blue-700">{counts.new}</div>
          <span className="text-[11px] text-blue-600/70 mt-0.5 block">Requires attention</span>
        </div>

        {/* Responded */}
        <div
          onClick={() => { setStatusFilter('responded'); setPage(1); }}
          className={`p-4 rounded-2xl border transition-all cursor-pointer ${
            statusFilter === 'responded'
              ? 'bg-emerald-50/50 border-emerald-500 shadow-sm ring-1 ring-emerald-500'
              : 'bg-white border-gray-200/80 hover:border-emerald-300 shadow-2xs'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-700 uppercase tracking-wider">Responded</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-2xl font-black text-emerald-700">{counts.responded}</div>
          <span className="text-[11px] text-emerald-600/70 mt-0.5 block">Completed follow-ups</span>
        </div>

        {/* Archived */}
        <div
          onClick={() => { setStatusFilter('archived'); setPage(1); }}
          className={`p-4 rounded-2xl border transition-all cursor-pointer ${
            statusFilter === 'archived'
              ? 'bg-neutral-50 border-neutral-500 shadow-sm ring-1 ring-neutral-500'
              : 'bg-white border-gray-200/80 hover:border-neutral-300 shadow-2xs'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-neutral-500 uppercase tracking-wider">Archived</span>
            <Archive className="w-4 h-4 text-neutral-400" />
          </div>
          <div className="mt-2 text-2xl font-black text-neutral-700">{counts.archived}</div>
          <span className="text-[11px] text-neutral-400 mt-0.5 block">Past inquiries</span>
        </div>
      </div>

      {/* ── Filters & Search ── */}
      <div className="bg-white rounded-2xl p-4 border border-gray-200/80 shadow-2xs flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        {/* Search Bar */}
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name, mobile, email, subject..."
            className="w-full pl-9 pr-4 py-2 text-xs sm:text-sm rounded-xl border border-gray-200 bg-gray-50/50 focus:bg-white focus:border-[#1557B0] focus:ring-1 focus:ring-[#1557B0] outline-none transition-all"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-xs"
            >
              Clear
            </button>
          )}
        </div>

        {/* Status Filter Buttons */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
          <span className="text-xs text-gray-400 font-medium mr-1 flex items-center gap-1 shrink-0">
            <Filter className="w-3.5 h-3.5" /> Filter:
          </span>
          {(['all', 'new', 'read', 'responded', 'archived'] as const).map((st) => (
            <button
              key={st}
              onClick={() => { setStatusFilter(st); setPage(1); }}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                statusFilter === st
                  ? 'bg-[#1557B0] text-white shadow-xs'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {st === 'all' ? 'All' : st.charAt(0).toUpperCase() + st.slice(1)}
              {st !== 'all' && counts[st] > 0 && (
                <span className={`ml-1.5 px-1.5 py-0.2 rounded-full text-[10px] ${
                  statusFilter === st ? 'bg-white/20 text-white' : 'bg-gray-200 text-gray-700'
                }`}>
                  {counts[st]}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {statusError && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
          {statusError}
        </div>
      )}

      {/* ── Inquiries Table ── */}
      <div className="bg-white rounded-2xl border border-gray-200/80 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50/80 border-b border-gray-200 text-[11px] uppercase tracking-wider text-gray-500 font-bold">
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4">Name</th>
                <th className="py-3.5 px-4">Mobile</th>
                <th className="py-3.5 px-4">Subject</th>
                <th className="py-3.5 px-4">Submitted Date</th>
                <th className="py-3.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs sm:text-sm">
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td className="p-4"><div className="h-4 bg-gray-200 rounded w-16" /></td>
                    <td className="p-4"><div className="h-4 bg-gray-200 rounded w-28" /></td>
                    <td className="p-4"><div className="h-4 bg-gray-200 rounded w-24" /></td>
                    <td className="p-4"><div className="h-4 bg-gray-200 rounded w-36" /></td>
                    <td className="p-4"><div className="h-4 bg-gray-200 rounded w-24" /></td>
                    <td className="p-4 text-right"><div className="h-7 bg-gray-200 rounded w-16 ml-auto" /></td>
                  </tr>
                ))
              ) : messages.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-16 text-center text-gray-400">
                    <MessageSquare className="w-10 h-10 mx-auto text-gray-300 mb-2" />
                    <p className="font-semibold text-gray-600">No contact messages found</p>
                    <p className="text-xs text-gray-400 mt-0.5">
                      {searchQuery || statusFilter !== 'all'
                        ? 'Try clearing filters or search terms.'
                        : 'Inquiries submitted through the public website will appear here.'}
                    </p>
                  </td>
                </tr>
              ) : (
                messages.map((msg) => (
                  <tr
                    key={msg.id}
                    onClick={() => {
                      setSelectedMessage(msg);
                      if (msg.status === 'new') {
                        updateMessageStatus(msg.id, 'read');
                      }
                    }}
                    className={`hover:bg-blue-50/30 transition-colors cursor-pointer ${
                      msg.status === 'new' ? 'bg-blue-50/15 font-medium' : ''
                    }`}
                  >
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {getStatusBadge(msg.status)}
                    </td>
                    <td className="py-3.5 px-4 font-bold text-gray-900 whitespace-nowrap">
                      {msg.name}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-gray-700 whitespace-nowrap">
                      <a
                        href={`tel:${msg.mobile}`}
                        onClick={(e) => e.stopPropagation()}
                        className="text-[#1557B0] hover:underline flex items-center gap-1"
                      >
                        <Phone className="w-3 h-3 opacity-60" />
                        {msg.mobile}
                      </a>
                    </td>
                    <td className="py-3.5 px-4 text-gray-800 max-w-xs truncate">
                      <span className="font-semibold text-gray-900 block truncate">{msg.subject}</span>
                      <span className="text-[11px] text-gray-500 block truncate">{msg.message}</span>
                    </td>
                    <td className="py-3.5 px-4 text-gray-500 whitespace-nowrap text-xs">
                      {formatISTDateTime(msg.created_at)}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedMessage(msg);
                          if (msg.status === 'new') {
                            updateMessageStatus(msg.id, 'read');
                          }
                        }}
                        className="text-xs py-1 px-3 border-gray-200 text-gray-700 hover:bg-gray-100"
                        icon={<Eye className="w-3.5 h-3.5" />}
                        iconPosition="left"
                      >
                        View
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="px-4 py-3 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
          <span>
            Showing <strong className="font-semibold text-gray-800">{messages.length}</strong> of{' '}
            <strong className="font-semibold text-gray-800">{totalCount}</strong> messages
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={page <= 1 || loading}
              className="p-1.5"
            >
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <span className="font-medium text-gray-700 px-2">
              Page {page} of {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages || loading}
              className="p-1.5"
            >
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </div>

      {/* ── Message Detail Modal ── */}
      {selectedMessage && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedMessage(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="p-5 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-100 text-[#1557B0] flex items-center justify-center font-bold">
                  <User className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-base text-gray-900 leading-snug">
                      {selectedMessage.name}
                    </h3>
                    {getStatusBadge(selectedMessage.status)}
                  </div>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Inquiry #{selectedMessage.id} • Received {formatISTDateTime(selectedMessage.created_at)}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedMessage(null)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-5">
              {/* Quick Contact & Action Buttons */}
              <div>
                <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider block mb-2">
                  Manual Response Actions
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {/* Direct Call */}
                  <a
                    href={`tel:${selectedMessage.mobile}`}
                    className="flex items-center justify-center gap-2 p-2.5 rounded-xl border border-blue-200 bg-blue-50/40 text-blue-700 hover:bg-blue-50 font-semibold text-xs transition-colors"
                  >
                    <Phone className="w-3.5 h-3.5 text-blue-600" />
                    <span>Call: {selectedMessage.mobile}</span>
                  </a>

                  {/* Direct WhatsApp */}
                  <a
                    href={`https://wa.me/91${selectedMessage.mobile}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-2 p-2.5 rounded-xl border border-emerald-200 bg-emerald-50/40 text-emerald-700 hover:bg-emerald-50 font-semibold text-xs transition-colors"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
                    <span>WhatsApp Chat</span>
                  </a>

                  {/* Direct Email */}
                  {selectedMessage.email ? (
                    <a
                      href={`mailto:${selectedMessage.email}?subject=Re: ${encodeURIComponent(selectedMessage.subject)}`}
                      className="flex items-center justify-center gap-2 p-2.5 rounded-xl border border-purple-200 bg-purple-50/40 text-purple-700 hover:bg-purple-50 font-semibold text-xs transition-colors"
                    >
                      <Mail className="w-3.5 h-3.5 text-purple-600" />
                      <span className="truncate">Email Reply</span>
                    </a>
                  ) : (
                    <div className="flex items-center justify-center gap-2 p-2.5 rounded-xl border border-gray-100 bg-gray-50 text-gray-400 text-xs">
                      <Mail className="w-3.5 h-3.5" />
                      <span>No Email Provided</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Inquiry Details Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-gray-50/70 p-4 rounded-xl border border-gray-100 text-xs">
                <div>
                  <span className="text-gray-400 block text-[10px] uppercase font-bold">Contact Person</span>
                  <span className="font-semibold text-gray-900 text-sm mt-0.5 block">{selectedMessage.name}</span>
                </div>
                <div>
                  <span className="text-gray-400 block text-[10px] uppercase font-bold">Mobile Number</span>
                  <span className="font-semibold text-gray-900 font-mono text-sm mt-0.5 block">{selectedMessage.mobile}</span>
                </div>
                <div>
                  <span className="text-gray-400 block text-[10px] uppercase font-bold">Email Address</span>
                  <span className="font-semibold text-gray-900 mt-0.5 block">{selectedMessage.email || '—'}</span>
                </div>
                <div>
                  <span className="text-gray-400 block text-[10px] uppercase font-bold">Inquiry Subject</span>
                  <span className="font-semibold text-gray-900 mt-0.5 block">{selectedMessage.subject}</span>
                </div>
              </div>

              {/* Full Message Body */}
              <div>
                <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider block mb-1.5">
                  Message Content
                </span>
                <div className="p-4 rounded-xl bg-white border border-gray-200 text-gray-800 text-sm leading-relaxed whitespace-pre-wrap">
                  {selectedMessage.message}
                </div>
              </div>

              {/* Metadata */}
              <div className="flex flex-wrap items-center justify-between text-[11px] text-gray-400 pt-2 border-t border-gray-100">
                <span className="flex items-center gap-1">
                  <Calendar className="w-3 h-3" /> Submitted: {formatISTDateTime(selectedMessage.created_at)}
                </span>
                {selectedMessage.ip_address && (
                  <span className="flex items-center gap-1">
                    <Globe className="w-3 h-3" /> Client IP: {selectedMessage.ip_address}
                  </span>
                )}
              </div>
            </div>

            {/* Modal Footer: Status Workflow Buttons */}
            <div className="p-4 bg-gray-50 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-gray-500">Update Status:</span>

                {selectedMessage.status !== 'new' && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={isUpdatingStatus}
                    onClick={() => updateMessageStatus(selectedMessage.id, 'new')}
                    className="text-xs py-1"
                  >
                    Mark New
                  </Button>
                )}

                {selectedMessage.status !== 'read' && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={isUpdatingStatus}
                    onClick={() => updateMessageStatus(selectedMessage.id, 'read')}
                    className="text-xs py-1"
                  >
                    Mark Read
                  </Button>
                )}

                {selectedMessage.status !== 'responded' && (
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={isUpdatingStatus}
                    onClick={() => updateMessageStatus(selectedMessage.id, 'responded')}
                    className="text-xs py-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                  >
                    Mark Responded
                  </Button>
                )}

                {selectedMessage.status !== 'archived' && (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={isUpdatingStatus}
                    onClick={() => updateMessageStatus(selectedMessage.id, 'archived')}
                    className="text-xs py-1 text-gray-600"
                  >
                    Archive
                  </Button>
                )}
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={() => setSelectedMessage(null)}
                className="text-xs"
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
