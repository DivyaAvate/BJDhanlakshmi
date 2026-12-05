/**
 * Hierarchy portal: declared winners from shops under the logged-in user
 * (Silver = own shops, Gold / Platinum / Diamond = whole subtree). Scope is decided by the server
 * from the token; mobile numbers come back masked.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Trophy } from 'lucide-react';
import HierarchyDashboardLayout from '../../components/hierarchy/dashboard/HierarchyDashboardLayout';
import WinnersExplorer from '../../components/winners/WinnersExplorer';
import { HierarchyCurrentUser, getHierarchyMe, getHierarchyToken } from '../../services/hierarchyPortalService';
import { getOperatorLoginRoute } from '../../utils/authSession';
import { levelLabel } from '../../utils/levelLabels';

export default function HierarchyWinnersPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [user, setUser] = useState<HierarchyCurrentUser | null>(null);

  useEffect(() => {
    getHierarchyMe()
      .then((res) => {
        if (!res.success || !res.data?.user) navigate(getOperatorLoginRoute());
        else setUser(res.data.user);
      })
      .catch(() => navigate(getOperatorLoginRoute()));
  }, [navigate]);

  const getToken = useCallback(() => getHierarchyToken() || '', []);
  const onUnauthorized = useCallback(() => navigate(getOperatorLoginRoute()), [navigate]);

  return (
    <HierarchyDashboardLayout user={user}>
      <div className="space-y-4 max-w-7xl mx-auto">
        <div className="bg-gradient-to-r from-[#0B1F3A] to-[#1557B0] text-white rounded-2xl p-5 sm:p-6 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#C79A3B]/20 border border-[#C79A3B]/40 flex items-center justify-center shrink-0">
              <Trophy className="w-6 h-6 text-[#E7C873]" />
            </div>
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-extrabold">{t('winnersExplorer.title')}</h1>
              <p className="text-xs sm:text-sm text-blue-100 mt-0.5">
                {t('winnersExplorer.subtitleHierarchy', { level: user ? levelLabel(user.role) : '' })}
              </p>
            </div>
          </div>
        </div>
        {user && (
          <WinnersExplorer apiBase="/api/hierarchy/winners" getToken={getToken} allowShopView onUnauthorized={onUnauthorized} />
        )}
      </div>
    </HierarchyDashboardLayout>
  );
}
