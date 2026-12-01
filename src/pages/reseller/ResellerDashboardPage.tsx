import React, { useState, useEffect } from 'react';
import { Routes, Route, Link, useNavigate, useLocation, Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { RESELLER_FEATURE_ENABLED } from '../../config/features';
import { useTransliteration, matchSearch } from '../../hooks/useTransliteration';
import { sanitizeMobileInput, isValidIndianMobile } from '../../utils/mobileValidation';
import { formatISTDate } from '../../utils/timezone';
import { clearAuthStorage } from '../../utils/authSession';
import {
  BarChart3,
  Users,
  Award,
  LogOut,
  Menu,
  X,
  User,
  ShieldAlert,
  ChevronRight,
  TrendingUp,
  Settings,
  Store,
  Network,
  UserPlus,
  Save,
  MapPin,
  Phone,
  FileText,
  HandCoins,
  Search
} from 'lucide-react';

export default function ResellerDashboardPage() {
  const { t } = useTranslation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  if (!RESELLER_FEATURE_ENABLED) {
    return <Navigate to="/login" replace />;
  }

  const retailerData = localStorage.getItem('retailer');
  const retailer = retailerData ? JSON.parse(retailerData) : null;

  const [currentUserLevel, setCurrentUserLevel] = useState<number | null>(null);

  useEffect(() => {
    if (!retailer || retailer.role !== 'Reseller') {
      navigate('/login');
    }
  }, [retailer, navigate]);

  useEffect(() => {
    if (retailer?.retailer_ref_id) {
      fetch(`/api/reseller/network/${retailer.retailer_ref_id}`)
        .then(res => res.json())
        .then(data => {
          if (data.success) {
            const flatNetwork = data.flatNetwork || [];
            const me = flatNetwork.find((n: any) => n.is_current_user);
            if (me) {
              setCurrentUserLevel(me.absolute_level);
            }
          }
        })
        .catch(console.error);
    }
  }, [retailer?.retailer_ref_id]);

  const handleLogout = () => {
    clearAuthStorage('RESELLER');
    navigate('/login');
  };

  const navItems = [
    { name: t('resellerPortal.navDashboard'), path: '/reseller-dashboard', icon: BarChart3 },
    { name: t('resellerPortal.navMyRetailers'), path: '/reseller-dashboard/my-retailers', icon: Users },
    { name: t('resellerPortal.navMyTeam'), path: '/reseller-dashboard/my-team', icon: Network },
    { name: t('resellerPortal.navAddSubReseller'), path: '/reseller-dashboard/add-subreseller', icon: UserPlus },
    { name: t('resellerPortal.navMyEarnings'), path: '/reseller-dashboard/my-earnings', icon: TrendingUp },
    { name: t('resellerPortal.navWithdrawal'), path: '/reseller-dashboard/withdrawal', icon: HandCoins },
    { name: t('resellerPortal.navProfile'), path: '/reseller-dashboard/profile', icon: User }
  ];

  if (!retailer || retailer.role !== 'Reseller') {
    return null;
  }

  return (
    <div className="min-h-screen bg-[#F5F6FA] flex font-sans">
      {/* Sidebar Overlay (Mobile) */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-40 lg:hidden backdrop-blur-sm transition-opacity"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* ── Sidebar ── */}
      <aside className={`
        fixed lg:sticky top-0 left-0 z-50 h-screen w-64
        bg-gradient-to-b from-[#1e1e2f] to-[#141423]
        text-white flex flex-col transition-transform duration-300 shadow-2xl
        ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
      `}>
        {/* Brand */}
        <div className="px-6 py-5 border-b border-white/10 flex justify-between items-center">
          <div>
            <div className="flex items-center gap-2 mb-0.5">
              <div className="w-7 h-7 rounded-lg bg-saffron flex items-center justify-center shadow-lg shadow-saffron/30">
                <Store className="w-4 h-4 text-white" />
              </div>
              <h2 className="text-base font-bold tracking-tight leading-none">
                {t('resellerPortal.portalTitle')}
              </h2>
            </div>
            <p className="text-[11px] text-saffron font-medium pl-9 opacity-90">
              Dhanlakshmi
            </p>
          </div>
          <button
            className="lg:hidden text-white/40 hover:text-white transition-colors"
            onClick={() => setSidebarOpen(false)}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Nav */}
        <nav className="flex-1 py-4 px-3 space-y-0.5 overflow-y-auto scrollbar-none">
          {navItems.map((item) => {
            const isActive = item.path === '/reseller-dashboard'
              ? location.pathname === '/reseller-dashboard'
              : location.pathname.startsWith(item.path);

            return (
              <Link
                key={item.name}
                to={item.path}
                onClick={() => setSidebarOpen(false)}
                className={`
                  flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium
                  transition-all duration-150 group
                  ${isActive
                    ? 'bg-saffron text-white shadow-lg shadow-saffron/25'
                    : 'text-white/55 hover:bg-white/8 hover:text-white'}
                `}
              >
                <item.icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-white/50 group-hover:text-white/80'}`} />
                <span className="truncate">{item.name}</span>
                {isActive && <ChevronRight className="w-3.5 h-3.5 ml-auto opacity-70" />}
              </Link>
            );
          })}
        </nav>

        {/* Logout */}
        <div className="p-3 border-t border-white/10">
          <button
            onClick={handleLogout}
            className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium
              text-red-400 hover:bg-red-500/10 hover:text-red-300 transition-all w-full"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {t('resellerPortal.logout')}
          </button>
        </div>
      </aside>

      {/* ── Main Content ── */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="bg-white border-b border-gray-100 sticky top-0 z-30
          px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between shadow-sm">
          <div className="flex items-center gap-3">
            <button
              className="lg:hidden p-2 rounded-lg text-gray-500 hover:bg-gray-100 transition-colors"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="hidden sm:flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-green-400 shadow-[0_0_6px_rgba(74,222,128,0.6)] animate-pulse" />
              <h1 className="text-sm font-semibold text-gray-700 tracking-wide uppercase">
                {t('resellerPortal.welcome')} {retailer.owner_name}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2.5 pl-2 border-l border-gray-100">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-saffron to-deep-red
                text-white flex items-center justify-center text-xs font-bold shadow-md uppercase">
                {retailer.owner_name.substring(0, 2)}
              </div>
            </div>
          </div>
        </header>

        {/* Page Content Routes Switching Matrix */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto">
          <Routes>
            <Route path="/" element={<ResellerOverview retailer={retailer} />} />
            <Route path="/my-retailers" element={<MyRetailers retailer={retailer} />} />
            <Route path="/my-team" element={<MyTeam retailer={retailer} />} />
            <Route path="/add-subreseller" element={<AddSubReseller retailer={retailer} />} />
            <Route path="/my-earnings" element={<MyEarnings retailer={retailer} />} />
            <Route path="/withdrawal" element={<Withdrawal retailer={retailer} />} />
            <Route path="/profile" element={<ResellerProfile retailer={retailer} />} />
            <Route path="*" element={<ResellerOverview retailer={retailer} />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}

function Card({ children, className = '', ...props }: { children: React.ReactNode; className?: string; [key: string]: any }) {
  return (
    <div className={`bg-white rounded-2xl border border-gray-100 shadow-sm ${className}`} {...props}>
      {children}
    </div>
  );
}

function ResellerOverview({ retailer }: { retailer: any }) {
  const { t } = useTranslation();
  const [resellerCounts, setResellerCounts] = useState<any>({ level1: 0, level2: 0, level3: 0, level4: 0 });
  const [currentRelativeLevel, setCurrentRelativeLevel] = useState<number>(0);

  useEffect(() => {
    if (retailer.retailer_ref_id) {
      fetch(`/api/reseller/network/${retailer.retailer_ref_id}`)
        .then(res => res.json())
        .then(data => {
          if (data.success) {
            const flatNetwork = data.flatNetwork || [];
            const me = flatNetwork.find((n: any) => n.is_current_user);
            const myRel = me && me.relative_level !== undefined ? me.relative_level : 0;
            setCurrentRelativeLevel(myRel);
            
            const futureReferrals = flatNetwork.filter((n: any) => n.role === 'Reseller' && n.relative_level !== undefined && n.relative_level > myRel);
            setResellerCounts({
              level1: 0,
              level2: futureReferrals.filter((n: any) => n.absolute_level === 2).length,
              level3: futureReferrals.filter((n: any) => n.absolute_level === 3).length,
              level4: futureReferrals.filter((n: any) => n.absolute_level === 4).length
            });
          }
        });
    }
  }, [retailer]);

  const visibleLevels = [2, 3, 4].filter(absLevel => (absLevel - 1) > currentRelativeLevel);
  const totalReferrals = (visibleLevels.includes(2) ? resellerCounts.level2 : 0) + 
                         (visibleLevels.includes(3) ? resellerCounts.level3 : 0) + 
                         (visibleLevels.includes(4) ? resellerCounts.level4 : 0);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-gray-900">{t('resellerPortal.dashboardTitle')}</h2>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <Card className="p-5">
          <p className="text-xs font-medium text-gray-400 uppercase tracking-wider mb-1">{t('resellerPortal.totalReferrals')}</p>
          <h3 className="text-3xl font-extrabold text-blue-600">{totalReferrals}</h3>
        </Card>
        {visibleLevels.includes(1) && (
          <Card className="p-5">
            <p className="text-xs font-medium text-gray-400 uppercase tracking-wider mb-1">{t('resellerPortal.level1')}</p>
            <h3 className="text-3xl font-extrabold text-indigo-600">{resellerCounts.level1}</h3>
          </Card>
        )}
        {visibleLevels.includes(2) && (
          <Card className="p-5">
            <p className="text-xs font-medium text-gray-400 uppercase tracking-wider mb-1">{t('resellerPortal.level2')}</p>
            <h3 className="text-3xl font-extrabold text-purple-600">{resellerCounts.level2}</h3>
          </Card>
        )}
        {visibleLevels.includes(3) && (
          <Card className="p-5">
            <p className="text-xs font-medium text-gray-400 uppercase tracking-wider mb-1">{t('resellerPortal.level3')}</p>
            <h3 className="text-3xl font-extrabold text-pink-600">{resellerCounts.level3}</h3>
          </Card>
        )}
        {visibleLevels.includes(4) && (
          <Card className="p-5">
            <p className="text-xs font-medium text-gray-400 uppercase tracking-wider mb-1">{t('resellerPortal.level4')}</p>
            <h3 className="text-3xl font-extrabold text-orange-600">{resellerCounts.level4}</h3>
          </Card>
        )}
      </div>

      <Card className="p-8 text-center border-dashed border-2 bg-saffron/5">
        <div className="p-10 text-center">
          <h3 className="text-lg font-bold text-gray-900 mb-2">{t('resellerPortal.uniqueReferralId')}</h3>
          <div className="inline-block bg-white border-2 border-saffron/30 rounded-xl px-6 py-3 shadow-sm mb-4">
            <span className="text-2xl font-black text-saffron tracking-wider">{retailer.retailer_ref_id || 'PENDING'}</span>
          </div>
          <p className="text-gray-500 max-w-lg mx-auto text-sm">
            {t('resellerPortal.shareReferralDesc')}
          </p>
        </div>
      </Card>
    </div>
  );
}

function MyRetailers({ retailer }: { retailer: any }) {
  const { t } = useTranslation();
  const [retailersList, setRetailersList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const { mrSearchTerm, hiSearchTerm, enSearchTerm } = useTransliteration(searchTerm);

  const filteredRetailers = retailersList.filter((node: any) => {
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    return [node.shop_name, node.owner_name, node.parent_name, node.status, node.payment_status]
      .some(val => matchSearch(val, term, mrSearchTerm, enSearchTerm, hiSearchTerm));
  });

  const fetchNetwork = () => {
    if (retailer.retailer_ref_id) {
      fetch(`/api/reseller/network/${retailer.retailer_ref_id}`)
        .then(res => res.json())
        .then(data => {
          if (data.success) {
            const rawTree = data.network;
            
            // Only show direct retailers (L1) as requested by user
            const directRetailers = rawTree.filter((node: any) => node.role === 'Retailer').map((n: any) => ({
              ...n,
              parent_name: retailer.shop_name,
              isDirect: true
            }));
            
            setRetailersList(directRetailers);
          }
          setLoading(false);
        });
    } else {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNetwork();
  }, [retailer]);

  const updateStatus = async (id: number, status: string) => {
    try {
      const res = await fetch(`/api/retailers/${id}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      });
      if (res.ok) { fetchNetwork(); } else { alert("Failed to update status"); }
    } catch (err) { console.error(err); }
  };

  const updatePaymentStatus = async (id: number, payment_status: string) => {
    try {
      const res = await fetch(`/api/retailers/${id}/payment`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payment_status })
      });
      if (res.ok) { fetchNetwork(); }
    } catch (err) { console.error(err); }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <h2 className="text-xl font-bold text-gray-900">{t('resellerMyRetailers.title', 'My Retailers')}</h2>
        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder={t('resellerMyRetailers.searchPlaceholder', 'Search retailers...')}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9 pr-4 py-2 bg-white border border-gray-200 rounded-xl text-xs font-semibold w-full focus:border-saffron focus:ring-1 focus:ring-saffron outline-none transition-all shadow-sm"
          />
        </div>
      </div>

      <Card className="overflow-hidden min-h-[400px]">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="w-8 h-8 border-2 border-saffron border-t-transparent rounded-full animate-spin"></div>
          </div>
        ) : filteredRetailers.length === 0 ? (
          <div className="text-center py-12">
            <Store className="w-16 h-16 mx-auto text-gray-200 mb-4" />
            <h3 className="text-lg font-bold text-gray-900">{searchTerm ? 'No matching retailers found' : 'No Retailers Yet'}</h3>
            <p className="text-gray-500">{searchTerm ? 'Try a different search term.' : 'Share your Referral ID to onboard your first retailer.'}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50/80 border-b border-gray-100 text-xs uppercase tracking-wider text-gray-500 font-semibold">
                  <th className="px-5 py-3.5 text-center w-12">{t('resellerMyRetailers.tableSrNo', 'Sr No')}</th>
                  <th className="px-5 py-3.5">{t('resellerMyRetailers.tableShopDetails', 'Shop Details')}</th>
                  <th className="px-5 py-3.5">{t('resellerMyRetailers.tableReferredBy', 'Referred By')}</th>
                  <th className="px-5 py-3.5">{t('resellerMyRetailers.tableStatus', 'Status')}</th>
                  <th className="px-5 py-3.5">{t('resellerMyRetailers.tablePaymentStatus', 'Payment Status')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 font-medium text-slate-600 bg-white">
                {filteredRetailers.map((node: any, i) => (
                  <tr key={node.id} className="hover:bg-gray-50/50 transition-colors text-sm">
                    <td className="px-5 py-3.5 text-center text-gray-500 font-semibold">{i + 1}</td>
                    <td className="px-5 py-3.5">
                      <div className="font-bold text-gray-900">{node.shop_name}</div>
                      <div className="text-xs text-gray-500">{node.owner_name}</div>
                    </td>
                    <td className="px-5 py-3.5 text-sm text-gray-600">
                      {node.parent_name}
                    </td>
                    <td className="px-5 py-3.5">
                      <span className={`inline-flex items-center text-[10px] font-bold px-2.5 py-1 rounded-full ${node.status === 'Active' ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`}>
                        {node.status}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className={`inline-flex items-center text-[10px] font-bold px-2.5 py-1 rounded-full ${node.payment_status === 'Paid' ? 'bg-emerald-100 text-emerald-700' : 'bg-orange-100 text-orange-700'}`}>
                        {node.payment_status || 'Pending'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

function MyTeam({ retailer }: { retailer: any }) {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(true);
  const [activeLevel, setActiveLevel] = useState<number>(0);
  
  const [level1List, setLevel1List] = useState<any[]>([]);
  const [level2List, setLevel2List] = useState<any[]>([]);
  const [level3List, setLevel3List] = useState<any[]>([]);
  const [level4List, setLevel4List] = useState<any[]>([]);
  const [currentRelativeLevel, setCurrentRelativeLevel] = useState<number>(0);

  const fetchNetwork = () => {
    if (retailer.retailer_ref_id) {
      fetch(`/api/reseller/network/${retailer.retailer_ref_id}`)
        .then(res => res.json())
        .then(data => {
          if (data.success) {
            const flatNetwork = data.flatNetwork || [];
            const me = flatNetwork.find((n: any) => n.is_current_user);
            const myRel = me && me.relative_level !== undefined ? me.relative_level : 0;
            setCurrentRelativeLevel(myRel);
            
            const firstVisibleAbs = [2, 3, 4].find(abs => (abs - 1) > myRel) || 0;
            setActiveLevel(firstVisibleAbs);
            
            const futureReferrals = flatNetwork.filter((n: any) => n.role === 'Reseller' && n.relative_level !== undefined && n.relative_level > myRel);
            
            setLevel1List([]);
            setLevel2List(futureReferrals.filter((n: any) => n.absolute_level === 2));
            setLevel3List(futureReferrals.filter((n: any) => n.absolute_level === 3));
            setLevel4List(futureReferrals.filter((n: any) => n.absolute_level === 4));
          }
          setLoading(false);
        });
    } else {
      setLoading(false);
    }
  };

  const toggleStatus = async (subresellerId: number, currentStatus: string) => {
    const newStatus = currentStatus === 'Active' ? 'Pending' : 'Active';
    if (!confirm(`Are you sure you want to change status to ${newStatus}?`)) return;
    
    try {
      const res = await fetch('/api/reseller/subreseller/status', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subreseller_id: subresellerId, status: newStatus })
      });
      const data = await res.json();
      if (data.success) {
        fetchNetwork();
      } else {
        alert(data.error || 'Failed to update status');
      }
    } catch (e) {
      alert('Error updating status');
    }
  };

  useEffect(() => {
    fetchNetwork();
  }, [retailer]);


  const activeList = activeLevel === 1 ? level1List : activeLevel === 2 ? level2List : activeLevel === 3 ? level3List : level4List;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-gray-900">{t('resellerMyTeam.title', 'My Team Network')}</h2>
        <Link 
          to="/reseller-dashboard/add-subreseller"
          className="flex items-center gap-2 bg-saffron hover:bg-saffron/90 text-white px-4 py-2 rounded-xl text-sm font-bold shadow-sm transition-colors"
        >
          <UserPlus className="w-4 h-4" />
          Create Reseller
        </Link>
      </div>
      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {[
          { level: 2, count: level2List.length, label: t('resellerMyTeam.level2', 'Level 2 Referrals'), color: "bg-purple-50", border: "border-purple-200", text: "text-purple-700", ring: "ring-purple-500" },
          { level: 3, count: level3List.length, label: t('resellerMyTeam.level3', 'Level 3 Referrals'), color: "bg-fuchsia-50", border: "border-fuchsia-200", text: "text-fuchsia-700", ring: "ring-fuchsia-500" },
          { level: 4, count: level4List.length, label: t('resellerMyTeam.level4', 'Level 4 Referrals'), color: "bg-orange-50", border: "border-orange-200", text: "text-orange-700", ring: "ring-orange-500" },
        ]
        .filter(card => (card.level - 1) > currentRelativeLevel)
        .map((card) => (
          <div 
            key={card.level} 
            onClick={() => setActiveLevel(card.level)}
            className={`cursor-pointer border-2 rounded-xl p-6 transition-all duration-200 ${card.color} ${card.border} ${activeLevel === card.level ? 'shadow-lg ring-2 ring-offset-2 ' + card.ring : 'hover:shadow-md opacity-75 hover:opacity-100'}`}
          >
            <div className="flex justify-between items-center">
              <div>
                <p className={`text-sm font-medium ${card.text}`}>{card.label}</p>
                <p className={`text-3xl font-bold mt-1 ${card.text}`}>{card.count}</p>
              </div>
              <div className={`w-12 h-12 rounded-full flex items-center justify-center font-bold bg-white shadow-sm ${card.text}`}>
                L{card.level}
              </div>
            </div>
          </div>
        ))}
      </div>

      <Card className="p-6 min-h-[400px]">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="w-8 h-8 border-2 border-saffron border-t-transparent rounded-full animate-spin"></div>
          </div>
        ) : activeLevel === 0 ? (
          <div className="text-center py-12">
            <Network className="w-16 h-16 mx-auto text-gray-200 mb-4" />
            <h3 className="text-lg font-bold text-gray-900">Maximum Network Level Reached</h3>
            <p className="text-gray-500">
              You do not have any further referral levels available.
            </p>
          </div>
        ) : activeList.length === 0 ? (
          <div className="text-center py-12">
            <Network className="w-16 h-16 mx-auto text-gray-200 mb-4" />
            <h3 className="text-lg font-bold text-gray-900">No Level {activeLevel} Referrals Yet</h3>
            <p className="text-gray-500">
              Your network will grow as downline sub-resellers add their own referrals.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {activeList.map((node: any) => (
              <div key={node.id} className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm hover:border-saffron transition-colors">
                <div className="flex items-start justify-between">
                  <div>
                    <h4 className="font-bold text-gray-900 flex items-center flex-wrap gap-1">
                      {node.shop_name} 
                      <span className="text-[10px] font-medium text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded-sm">{node.role}</span>
                      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-sm ${activeLevel === 1 ? 'bg-indigo-100 text-indigo-700' : activeLevel === 2 ? 'bg-purple-100 text-purple-700' : activeLevel === 3 ? 'bg-fuchsia-100 text-fuchsia-700' : 'bg-orange-100 text-orange-700'}`}>
                        L{activeLevel}
                      </span>
                      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-sm ${node.status === 'Active' ? 'bg-green-100 text-green-700 border border-green-200' : 'bg-amber-100 text-amber-700 border border-amber-200'}`}>
                        {node.status || 'Pending'}
                      </span>
                    </h4>
                    <div className="flex items-center gap-2 mt-1">
                      <p className="text-sm text-gray-500">{node.owner_name}</p>
                      {node.retailer_ref_id && (
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(node.retailer_ref_id);
                            alert(`Copied Referral ID: ${node.retailer_ref_id}`);
                          }}
                          className="flex items-center gap-1 px-2 py-0.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-[10px] font-bold rounded cursor-pointer transition-colors"
                          title="Click to copy Referral ID"
                        >
                          Ref: {node.retailer_ref_id}
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-1 mt-2 text-xs text-saffron font-medium bg-saffron/10 w-fit px-2 py-0.5 rounded-md border border-saffron/20">
                      <Users className="w-3 h-3" />
                      <span>{t('resellerMyTeam.referredBy', 'Referred by')}: {node.parent_name}</span>
                    </div>
                    {node.referred_by === retailer.retailer_ref_id && (
                      <div className="mt-3">
                        <button
                          onClick={() => toggleStatus(node.id, node.status)}
                          className={`px-3 py-1 rounded text-[10px] font-bold text-white transition-colors shadow-sm ${node.status === 'Active' ? 'bg-red-500 hover:bg-red-600' : 'bg-green-500 hover:bg-green-600'}`}
                        >
                          {node.status === 'Active' ? 'Deactivate Reseller' : 'Approve & Activate'}
                        </button>
                      </div>
                    )}
                  </div>

                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

function MyEarnings({ retailer }: { retailer: any }) {
  const { t } = useTranslation();
  const [earnings, setEarnings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const { mrSearchTerm, hiSearchTerm, enSearchTerm } = useTransliteration(searchTerm);

  useEffect(() => {
    if (retailer.id) {
      fetch(`/api/reseller/${retailer.id}/earnings`)
        .then(res => res.json())
        .then(data => {
          if (data.success) {
            setEarnings(data.earnings);
          }
          setLoading(false);
        });
    } else {
      setLoading(false);
    }
  }, [retailer]);

  const filteredEarnings = earnings.filter((e) => {
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    const mrTerm = mrSearchTerm ? mrSearchTerm.toLowerCase() : term;
    return [
      e.retailer_name,
      e.direct_ref_reseller_name,
      e.status,
      e.level_earned?.toString(),
      formatISTDate(e.created_at)
    ].some(val => matchSearch(val, term, mrSearchTerm, enSearchTerm, hiSearchTerm));
  });

  const totalEarned = earnings.reduce((sum, e) => sum + Number(e.amount), 0);
  const totalPaid = earnings.filter(e => e.status === 'Paid').reduce((sum, e) => sum + Number(e.amount), 0);
  const totalPending = earnings.filter(e => e.status === 'Pending').reduce((sum, e) => sum + Number(e.amount), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <h2 className="text-xl font-bold text-gray-900">{t('resellerDashboard.myEarnings', 'My Earnings')}</h2>
        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder={t('resellerDashboard.searchPlaceholder', 'Search earnings...')}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9 pr-4 py-2 bg-white border border-gray-200 rounded-xl text-xs font-semibold w-full focus:border-saffron focus:ring-1 focus:ring-saffron outline-none transition-all shadow-sm"
          />
        </div>
      </div>
      

      <Card className="p-0 overflow-hidden min-h-[300px]">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="w-8 h-8 border-2 border-saffron border-t-transparent rounded-full animate-spin"></div>
          </div>
        ) : filteredEarnings.length === 0 ? (
          <div className="text-center py-12">
            <TrendingUp className="w-16 h-16 mx-auto text-gray-200 mb-4" />
            <h3 className="text-lg font-bold text-gray-900">{searchTerm ? 'No matching earnings found' : t('resellerDashboard.noEarnings')}</h3>
            <p className="text-gray-500">{searchTerm ? 'Try adjusting your search' : t('resellerDashboard.shareReferral')}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50/80 border-b border-gray-200 text-xs uppercase tracking-wider text-gray-500 font-semibold">
                  <th className="p-4 w-12 text-center">{t('resellerDashboard.tableSrNo')}</th>
                  <th className="p-4">{t('resellerDashboard.tableDate')}</th>
                  <th className="p-4">{t('resellerDashboard.tableRetailerName')}</th>
                  <th className="p-4">{t('resellerDashboard.tableDirectReferrer')}</th>
                  <th className="p-4">{t('resellerDashboard.tableAmount')}</th>
                  <th className="p-4">{t('resellerDashboard.tablePercentage')}</th>
                  <th className="p-4">{t('resellerDashboard.tableLevel')}</th>
                  <th className="p-4 text-center">{t('resellerDashboard.tableStatus')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 text-sm">
                {filteredEarnings.map((e, index) => (
                  <tr key={e.id} className="hover:bg-gray-50/50">
                    <td className="p-4 text-center text-gray-500 font-semibold">
                      {index + 1}
                    </td>
                    <td className="p-4 text-gray-500">
                      {formatISTDate(e.created_at)}
                    </td>
                    <td className="p-4 font-semibold text-gray-900">
                      {e.retailer_name || '-'}
                    </td>
                    <td className="p-4 font-semibold text-gray-900">
                      {e.direct_ref_reseller_name || '-'}
                    </td>
                    <td className="p-4">
                      <div className="font-bold text-gray-900">₹ {Number(e.amount).toFixed(2)}</div>
                    </td>
                    <td className="p-4">
                      <div className="font-medium text-gray-900">{e.percentage}%</div>
                    </td>
                    <td className="p-4">
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-indigo-50 text-indigo-700">
                        {t('resellerDashboard.levelPrefix', 'Level')} {e.level_earned}
                      </span>
                    </td>
                    <td className="p-4 text-center">
                      <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium border ${e.status === 'Paid' ? 'text-green-600 bg-green-50 border-green-100' : 'text-amber-600 bg-amber-50 border-amber-100'}`}>
                        {e.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

function ResellerProfile({ retailer }: { retailer: any }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-gray-900">{t('resellerDashboard.myProfile')}</h2>
      </div>
      
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
        {/* Header Cover */}
        <div className="h-32 bg-gradient-to-r from-saffron to-deep-red relative">
          <div className="absolute -bottom-12 left-8">
            <div className="w-24 h-24 bg-white rounded-full p-1.5 shadow-xl">
              <div className="w-full h-full bg-gradient-to-tr from-saffron to-deep-red rounded-full flex items-center justify-center text-white text-3xl font-black">
                {retailer.owner_name.substring(0, 2).toUpperCase()}
              </div>
            </div>
          </div>
        </div>

        {/* Profile Info */}
        <div className="pt-16 pb-8 px-8">
          <div className="flex justify-between items-start mb-8">
            <div>
              <h3 className="text-2xl font-bold text-gray-900">{retailer.owner_name}</h3>
              <div className="flex items-center gap-2 mt-2">
                <span className="bg-orange-50 text-orange-700 border border-orange-100 text-xs font-bold px-2.5 py-1 rounded-md">
                  Ref ID: {retailer.retailer_ref_id || 'Pending'}
                </span>
                <span className={`px-2.5 py-1 rounded-md text-xs font-bold border ${retailer.status === 'Active' ? 'bg-green-50 text-green-700 border-green-200' : 'bg-amber-50 text-amber-700 border-amber-200'}`}>
                  {retailer.status}
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            <div className="p-4 rounded-2xl bg-gray-50/80 border border-gray-100 hover:border-saffron/30 transition-colors">
              <div className="flex items-center gap-3 mb-2">
                <Store className="w-4 h-4 text-gray-400" />
                <p className="text-xs font-bold text-gray-500 uppercase">{t('resellerProfile.shopName', 'Shop Name')}</p>
              </div>
              <p className="font-bold text-gray-900 pl-7 text-sm">{retailer.shop_name}</p>
            </div>

            <div className="p-4 rounded-2xl bg-gray-50/80 border border-gray-100 hover:border-saffron/30 transition-colors">
              <div className="flex items-center gap-3 mb-2">
                <Phone className="w-4 h-4 text-gray-400" />
                <p className="text-xs font-bold text-gray-500 uppercase">{t('resellerProfile.contactNumber', 'Contact Number')}</p>
              </div>
              <p className="font-bold text-gray-900 pl-7 text-sm">{retailer.contact_no}</p>
            </div>

            <div className="p-4 rounded-2xl bg-gray-50/80 border border-gray-100 hover:border-saffron/30 transition-colors">
              <div className="flex items-center gap-3 mb-2">
                <MapPin className="w-4 h-4 text-gray-400" />
                <p className="text-xs font-bold text-gray-500 uppercase">{t('resellerProfile.location', 'Location')}</p>
              </div>
              <p className="font-bold text-gray-900 pl-7 text-sm">{retailer.city}, {retailer.state}</p>
            </div>
            
            <div className="p-4 rounded-2xl bg-gray-50/80 border border-gray-100 hover:border-saffron/30 transition-colors">
              <div className="flex items-center gap-3 mb-2">
                <FileText className="w-4 h-4 text-gray-400" />
                <p className="text-xs font-bold text-gray-500 uppercase">{t('resellerProfile.emailAddress', 'Email Address')}</p>
              </div>
              <p className="font-bold text-gray-900 pl-7 text-sm">{retailer.email || 'N/A'}</p>
            </div>
            
            <div className="p-4 rounded-2xl bg-gray-50/80 border border-gray-100 hover:border-saffron/30 transition-colors">
              <div className="flex items-center gap-3 mb-2">
                <Network className="w-4 h-4 text-gray-400" />
                <p className="text-xs font-bold text-gray-500 uppercase">{t('resellerMyRetailers.tableReferredBy', 'Referred By')}</p>
              </div>
              <p className="font-bold text-gray-900 pl-7 text-sm">{retailer.referred_by || 'System Admin'}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function AddSubReseller({ retailer }: { retailer: any }) {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(false);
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.contact_no || !isValidIndianMobile(formData.contact_no)) {
      alert('Enter a valid 10-digit mobile number starting with 6, 7, 8, or 9.');
      return;
    }

    setLoading(true);

    const payload: any = {
      ...formData,
      owner_name: formData.shop_name,
      role: 'Reseller',
      country: 'India',
      referred_by: retailer.retailer_ref_id, // Hardcoded to current reseller
      qr_code: ''
    };

    try {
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
        alert('Sub-Reseller added successfully!');
        setFormData({
          shop_name: '', owner_name: '', contact_no: '', pin: '', city: '', state: '', district: '', taluka: '', address: '', email: '', category: '', gst_number: '', aadhar_number: '', pan_number: '', bank_name: '', account_no: '', ifsc_code: '', upi_id: ''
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

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-gray-900">{t('resellerAddSubReseller.title', 'Add Sub-Reseller')}</h2>
      <Card className="p-6">
        <form onSubmit={handleSubmit}>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            
            {/* Basic Info */}
            <div className="space-y-4">
              <h4 className="font-semibold text-gray-900 flex items-center gap-2 border-b pb-2">
                <Store className="w-4 h-4 text-saffron" /> Business Details
              </h4>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{t('resellerAddSubReseller.referredBy', 'Referred By (My Ref ID)')}</label>
                  <input type="text" value={retailer.retailer_ref_id || 'N/A'} disabled className="w-full px-4 py-2.5 bg-gray-100 text-gray-500 border border-gray-200 rounded-xl outline-none cursor-not-allowed font-medium" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{t('resellerAddSubReseller.resellerName', 'Reseller Name')}</label>
                  <input type="text" name="shop_name" value={formData.shop_name} onChange={handleInputChange} required className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-saffron focus:border-saffron outline-none" placeholder="Enter reseller name" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{t('resellerAddSubReseller.mobileNumber', 'Mobile Number')} <span className="text-red-500">*</span></label>
                  <input type="tel" inputMode="numeric" autoComplete="tel" name="contact_no" value={formData.contact_no} onChange={handleInputChange} required maxLength={10} pattern="[0-9]{10}" className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-saffron focus:border-saffron outline-none" placeholder="10-digit" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{t('resellerAddSubReseller.loginPin', 'Login PIN')}</label>
                  <input type="text" name="pin" value={formData.pin} onChange={handleInputChange} required pattern="[0-9]{4,6}" className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-saffron focus:border-saffron outline-none" placeholder="4-6 digit" />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">{t('resellerAddSubReseller.email', 'Email')}</label>
                <input type="email" name="email" value={formData.email} onChange={handleInputChange} className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-saffron focus:border-saffron outline-none" placeholder="Enter email" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{t('resellerAddSubReseller.aadharNumber', 'Aadhar Number')}</label>
                  <input type="text" name="aadhar_number" value={formData.aadhar_number} onChange={handleInputChange} className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-saffron focus:border-saffron outline-none" placeholder="12-digit Aadhar" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{t('resellerAddSubReseller.panNumber', 'PAN Number')}</label>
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
                <label className="block text-sm font-medium text-gray-700 mb-1">{t('resellerAddSubReseller.fullAddress', 'Full Address')}</label>
                <input type="text" name="address" value={formData.address} onChange={handleInputChange} className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-saffron" placeholder="Street Address" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{t('resellerAddSubReseller.cityVillage', 'City/Village')}</label>
                  <input type="text" name="city" value={formData.city} onChange={handleInputChange} required className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-saffron" placeholder="City" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{t('resellerAddSubReseller.taluka', 'Taluka')}</label>
                  <input type="text" name="taluka" value={formData.taluka} onChange={handleInputChange} className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-saffron" placeholder="Taluka" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{t('resellerAddSubReseller.district', 'District')}</label>
                  <input type="text" name="district" value={formData.district} onChange={handleInputChange} className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-saffron" placeholder="District" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{t('resellerAddSubReseller.state', 'State')}</label>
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
                  <label className="block text-sm font-medium text-gray-700 mb-1">{t('resellerAddSubReseller.bankName', 'Bank Name')}</label>
                  <input type="text" name="bank_name" value={formData.bank_name} onChange={handleInputChange} className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-saffron focus:border-saffron outline-none" placeholder="e.g. State Bank of India" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{t('resellerAddSubReseller.accountNumber', 'Account Number')}</label>
                  <input type="text" name="account_no" value={formData.account_no} onChange={handleInputChange} className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-saffron focus:border-saffron outline-none" placeholder="Enter account number" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{t('resellerAddSubReseller.ifscCode', 'IFSC Code')}</label>
                  <input type="text" name="ifsc_code" value={formData.ifsc_code} onChange={handleInputChange} className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-saffron focus:border-saffron outline-none uppercase" placeholder="e.g. SBIN0001234" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{t('resellerAddSubReseller.upiId', 'UPI ID')}</label>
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
                  <label className="block text-sm font-medium text-gray-700 mb-1">{t('resellerAddSubReseller.aadharFront', 'Aadhar (Front)')}</label>
                  <input type="file" onChange={(e) => setFiles({ ...files, aadhar_front: e.target.files?.[0] || null })} className="w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-saffron/10 file:text-saffron hover:file:bg-saffron/20" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{t('resellerAddSubReseller.aadharBack', 'Aadhar (Back)')}</label>
                  <input type="file" onChange={(e) => setFiles({ ...files, aadhar_back: e.target.files?.[0] || null })} className="w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-saffron/10 file:text-saffron hover:file:bg-saffron/20" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{t('resellerAddSubReseller.panCard', 'PAN Card')}</label>
                  <input type="file" onChange={(e) => setFiles({ ...files, pan: e.target.files?.[0] || null })} className="w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-saffron/10 file:text-saffron hover:file:bg-saffron/20" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{t('resellerAddSubReseller.passportPhoto', 'Passport Photo')}</label>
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
            <button type="submit" disabled={loading} className="flex items-center gap-2 px-8 py-2.5 rounded-xl font-bold text-white bg-saffron hover:bg-saffron/90 shadow-md transition-colors disabled:opacity-70">
              <Save className="w-5 h-5" /> {loading ? t('resellerAddSubReseller.saving', 'Saving...') : t('resellerAddSubReseller.btnSave', 'Add Sub-Reseller')}
            </button>
          </div>
        </form>
      </Card>
    </div>
  );
}

function Withdrawal({ retailer }: { retailer: any }) {
  const { t } = useTranslation();
  const [earnings, setEarnings] = useState<any[]>([]);
  const [withdrawals, setWithdrawals] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [requesting, setRequesting] = useState(false);
  const [withdrawalAmount, setWithdrawalAmount] = useState('');

  const fetchEarnings = async () => {
    try {
      const res = await fetch(`/api/reseller/${retailer.id}/earnings`);
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setEarnings(data.earnings);
          setWithdrawals(data.withdrawals || []);
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEarnings();
  }, [retailer.id]);

  const totalEarned = earnings.reduce((sum, e) => sum + Number(e.amount), 0);
  const totalPaid = withdrawals.filter(w => w.status === 'Paid').reduce((sum, w) => sum + Number(w.amount), 0);
  const totalRequested = withdrawals.filter(w => w.status === 'Requested').reduce((sum, w) => sum + Number(w.amount), 0);
  const calculatedPending = totalEarned - totalPaid - totalRequested;
  const totalPending = Math.max(0, calculatedPending);

  const handleWithdrawalRequest = async () => {
    if (totalPending <= 0) {
      alert("You do not have any pending earnings to withdraw at the moment.");
      return;
    }

    const amount = Number(withdrawalAmount);
    if (isNaN(amount) || amount <= 0 || amount > totalPending) {
      alert("Please enter a valid amount within your pending balance.");
      return;
    }

    if (!window.confirm(`Are you sure you want to request a withdrawal of ₹${amount}?`)) return;
    
    setRequesting(true);
    try {
      const res = await fetch(`/api/reseller/${retailer.id}/withdrawal-request`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ amount })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        alert(data.message || "Withdrawal request submitted successfully!");
        setWithdrawalAmount('');
        fetchEarnings(); // refresh
      } else {
        alert(data.error || "Failed to submit request.");
      }
    } catch (err) {
      console.error(err);
      alert("An error occurred.");
    } finally {
      setRequesting(false);
    }
  };

  if (loading) {
    return <div className="flex justify-center py-12"><div className="w-8 h-8 border-4 border-saffron border-t-transparent rounded-full animate-spin"></div></div>;
  }

  return (
    <div className="space-y-6">
      <div className="bg-gradient-to-r from-saffron to-deep-red rounded-2xl p-6 md:p-8 text-white shadow-lg">
        <div className="flex items-center gap-3 mb-2">
          <div className="p-2 bg-white/20 rounded-lg">
            <HandCoins className="w-6 h-6 text-white" />
          </div>
          <h2 className="text-xl md:text-2xl font-bold">{t('resellerWithdrawal.title', 'Withdrawal Request')}</h2>
        </div>
        <p className="text-white/90">{t('resellerWithdrawal.subtitle', 'Request payout for your pending earnings')}</p>
      </div>

      <Card>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-2 mb-6">
          <div className="bg-orange-50 p-6 rounded-xl border border-orange-100">
            <p className="text-orange-600 font-medium mb-1">{t('resellerWithdrawal.totalPending', 'Total Pending Earnings')}</p>
            <div className="text-4xl font-black text-orange-700 flex items-center gap-1">
              ₹ {totalPending.toFixed(2)}
            </div>
          </div>
          <div className="bg-green-50 p-6 rounded-xl border border-green-100">
            <p className="text-green-600 font-medium mb-1">{t('resellerWithdrawal.totalPaid', 'Total Paid')}</p>
            <div className="text-4xl font-black text-green-700 flex items-center gap-1">
              ₹ {totalPaid.toFixed(2)}
            </div>
          </div>
        </div>

        <div className="flex flex-col md:flex-row items-center gap-4">
          <div className="flex-1 w-full relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500 font-bold">₹</span>
            <input 
              type="number"
              value={withdrawalAmount}
              onChange={(e) => setWithdrawalAmount(e.target.value)}
              disabled={totalPending <= 0}
              placeholder={t('resellerWithdrawal.placeholder', 'Enter amount to withdraw')}
              className="w-full pl-8 pr-4 py-3 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-saffron/50 transition-shadow disabled:bg-gray-50 disabled:cursor-not-allowed"
            />
          </div>
          <button
            onClick={handleWithdrawalRequest}
            disabled={requesting}
            className={`flex items-center justify-center gap-2 px-8 py-3 w-full md:w-auto rounded-xl font-bold text-white shadow-md transition-all whitespace-nowrap ${
              (totalPending <= 0 || !withdrawalAmount || Number(withdrawalAmount) > totalPending) 
                ? 'opacity-50 cursor-not-allowed bg-saffron' 
                : 'bg-saffron hover:bg-saffron/90'
            }`}
          >
            <HandCoins className="w-5 h-5" />
            {requesting ? 'Requesting...' : 'Raise Request'}
          </button>
        </div>
        {totalPending <= 0 && (
          <p className="text-sm text-gray-500 mt-4 text-center md:text-left">
            You do not have any pending earnings to withdraw at the moment.
          </p>
        )}
      </Card>

      {/* Withdrawal History Section */}
      <Card className="p-0 overflow-hidden mt-6">
        <div className="p-6 border-b border-gray-100">
          <h3 className="text-lg font-bold text-gray-900">{t('resellerWithdrawal.historyTitle', 'Withdrawal History')}</h3>
        </div>
        
        {withdrawals.length === 0 ? (
          <div className="text-center py-12">
            <HandCoins className="w-16 h-16 mx-auto text-gray-200 mb-4" />
            <p className="text-gray-500">No withdrawal requests found.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50/80 border-b border-gray-200 text-xs uppercase tracking-wider text-gray-500 font-semibold">
                  <th className="p-4 w-12 text-center">Sr No</th>
                  <th className="p-4">Reseller ID</th>
                  <th className="p-4">Date</th>
                  <th className="p-4">Amount</th>
                  <th className="p-4 text-center">Payment Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 text-sm">
                {withdrawals.map((w, index) => (
                  <tr key={w.id} className="hover:bg-gray-50/50">
                    <td className="p-4 text-center text-gray-500 font-semibold">
                      {index + 1}
                    </td>
                    <td className="p-4 font-bold text-gray-900">
                      {retailer.retailer_ref_id || 'N/A'}
                    </td>
                    <td className="p-4 text-gray-500">
                      {formatISTDate(w.created_at)}
                    </td>
                    <td className="p-4 font-bold text-gray-900">
                      ₹ {Number(w.amount).toFixed(2)}
                    </td>
                    <td className="p-4 text-center">
                      <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium border ${w.status === 'Paid' ? 'text-green-600 bg-green-50 border-green-100' : 'text-amber-600 bg-amber-50 border-amber-100'}`}>
                        {w.status || 'Requested'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
