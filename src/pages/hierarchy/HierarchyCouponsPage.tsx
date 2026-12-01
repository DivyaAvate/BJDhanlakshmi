import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { MapPin, Layers } from 'lucide-react';

import HierarchyDashboardLayout from '../../components/hierarchy/dashboard/HierarchyDashboardLayout';
import HierarchyCouponDistributionView from '../../components/hierarchy/coupons/HierarchyCouponDistributionView';
import HierarchyAllCouponsView from '../../components/hierarchy/coupons/HierarchyAllCouponsView';

import {
  HierarchyCurrentUser,
  getHierarchyMe
} from '../../services/hierarchyPortalService';
import { getOperatorLoginRoute } from '../../utils/authSession';

interface HierarchyCouponsPageProps {
  initialUser?: HierarchyCurrentUser | null;
}

export default function HierarchyCouponsPage({ initialUser }: HierarchyCouponsPageProps = {}) {
  const navigate = useNavigate();
  const location = useLocation();

  const [user, setUser] = useState<HierarchyCurrentUser | null>(initialUser || null);
  const [error, setError] = useState('');

  const searchParams = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const urlStatus = searchParams.get('status') || '';

  const isAllCouponsPath = location.pathname.startsWith('/hierarchy/coupons/all');
  const isDistributionPath = location.pathname.startsWith('/hierarchy/coupons/distribution');
  const isInventoryPath = location.pathname.startsWith('/hierarchy/coupons/inventory');

  const [activeTab, setActiveTab] = useState<'all' | 'distribution'>(() => {
    if (typeof window !== 'undefined') {
      if (window.location.pathname.startsWith('/hierarchy/coupons/distribution')) {
        return 'distribution';
      }
      if (window.location.pathname.startsWith('/hierarchy/coupons/all')) {
        return 'all';
      }
    }
    return 'all';
  });

  useEffect(() => {
    if (isDistributionPath) {
      setActiveTab('distribution');
    } else if (isAllCouponsPath) {
      setActiveTab('all');
    } else if (isInventoryPath) {
      // Seamlessly redirect any legacy /hierarchy/coupons/inventory URLs to All Coupons, preserving status or other query params
      navigate(`/hierarchy/coupons/all${location.search}`, { replace: true });
    }
  }, [isAllCouponsPath, isDistributionPath, isInventoryPath, location.search, navigate]);

  useEffect(() => {
    if (!initialUser) {
      initUser();
    }
  }, [initialUser]);

  const initUser = async () => {
    try {
      const res = await getHierarchyMe();
      if (!res.success || !res.data?.user) {
        navigate(getOperatorLoginRoute());
        return;
      }
      setUser(res.data.user);
    } catch {
      setError('Failed to authenticate');
    }
  };

  return (
    <HierarchyDashboardLayout user={user}>
      <div className="space-y-6">
        {/* Top Segmented Subtab Navigation */}
        <div className="bg-slate-100/80 p-1.5 rounded-xl border border-slate-200/80 inline-flex items-center gap-1.5 flex-wrap shadow-2xs">
          <button
            type="button"
            id="tab-all-coupons"
            onClick={() => {
              setActiveTab('all');
              if (!location.pathname.startsWith('/hierarchy/coupons/all')) {
                navigate('/hierarchy/coupons/all');
              }
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'all'
                ? 'bg-[#0B1F3A] text-white shadow-xs font-bold'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
            }`}
          >
            <Layers className={`w-4 h-4 ${activeTab === 'all' ? 'text-[#C79A3B]' : 'text-slate-400'}`} />
            <span>All Coupons</span>
          </button>

          <button
            type="button"
            id="tab-coupon-distribution"
            onClick={() => {
              setActiveTab('distribution');
              if (!location.pathname.startsWith('/hierarchy/coupons/distribution')) {
                navigate('/hierarchy/coupons/distribution');
              }
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'distribution'
                ? 'bg-[#0B1F3A] text-white shadow-xs font-bold'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
            }`}
          >
            <MapPin className={`w-4 h-4 ${activeTab === 'distribution' ? 'text-[#C79A3B]' : 'text-slate-400'}`} />
            <span>Coupon Distribution</span>
          </button>
        </div>

        {activeTab === 'all' ? (
          <HierarchyAllCouponsView user={user} />
        ) : (
          <HierarchyCouponDistributionView />
        )}
      </div>
    </HierarchyDashboardLayout>
  );
}

