import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Store, Users, Ticket, Award, ShieldCheck, Network, Gift } from 'lucide-react';

interface PublicStats {
  retailers?: number;
  customers?: number;
  coupons?: number;
  winners?: number;
}

export default function TrustHighlights() {
  const { t } = useTranslation();
  const [stats, setStats] = useState<PublicStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    const controller = new AbortController();

    const fetchStats = async () => {
      try {
        const res = await fetch('/api/public/stats', {
          signal: controller.signal,
          headers: {
            'Accept': 'application/json',
          },
        });

        if (!res.ok) {
          throw new Error(`HTTP error ${res.status}`);
        }

        const data = await res.json();
        if (!isMounted) return;

        // Support direct { retailers, customers, ... } or nested { data: { ... } } / { stats: { ... } }
        const payload = data?.data || data?.stats || data;

        if (
          payload &&
          !payload.error &&
          !data.error &&
          (typeof payload.retailers === 'number' ||
            typeof payload.customers === 'number' ||
            typeof payload.coupons === 'number' ||
            typeof payload.winners === 'number' ||
            payload.retailers || payload.customers || payload.coupons || payload.winners)
        ) {
          const retailers = Number(payload.retailers) || 0;
          const customers = Number(payload.customers) || 0;
          const coupons = Number(payload.coupons) || 0;
          const winners = Number(payload.winners) || 0;

          if (retailers > 0 || customers > 0 || coupons > 0 || winners > 0) {
            setStats({ retailers, customers, coupons, winners });
          } else {
            setStats(null);
          }
        } else {
          setStats(null);
        }
      } catch (err: any) {
        if (err?.name === 'AbortError') {
          return;
        }
        if (isMounted) {
          setStats(null);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchStats();

    return () => {
      isMounted = false;
      controller.abort();
    };
  }, []);

  // If verified numeric data is returned from the API, render verified statistics
  if (stats && (stats.retailers || stats.customers || stats.coupons || stats.winners)) {
    const statCards = [
      {
        label: t('about.statRetailers', 'Participating Retailers'),
        value: Number(stats.retailers || 0).toLocaleString(),
        icon: Store,
        accent: 'text-primary-600 bg-primary-50',
      },
      {
        label: t('about.statCustomers', 'Active Customers'),
        value: Number(stats.customers || 0).toLocaleString(),
        icon: Users,
        accent: 'text-emerald-600 bg-emerald-50',
      },
      {
        label: t('about.statCoupons', 'Issued Coupons'),
        value: Number(stats.coupons || 0).toLocaleString(),
        icon: Ticket,
        accent: 'text-gold-600 bg-gold-50',
      },
      {
        label: t('about.statWinners', 'Declared Winners'),
        value: Number(stats.winners || 0).toLocaleString(),
        icon: Award,
        accent: 'text-rose-600 bg-rose-50',
      },
    ];

    return (
      <section id="trust-highlights" className="relative z-20 -mt-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white rounded-2xl border border-neutral-200 shadow-xl p-6 sm:p-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 divide-y sm:divide-y-0 sm:divide-x divide-neutral-100">
            {statCards.map((card, idx) => {
              const Icon = card.icon;
              return (
                <div
                  key={idx}
                  className={`flex flex-col items-center text-center ${idx > 0 ? 'pt-4 sm:pt-0 sm:pl-6' : ''}`}
                >
                  <div className={`w-11 h-11 rounded-xl flex items-center justify-center mb-3 ${card.accent}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <p className="text-2xl sm:text-3xl font-extrabold text-[#0B1F3A] tracking-tight">
                    {card.value}
                  </p>
                  <p className="text-xs sm:text-sm font-medium text-[#5F6878] mt-0.5">
                    {card.label}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    );
  }

  // Fallback: When stats are 0 or API fails, display qualitative trust pillars (no invented numbers)
  const pillars = [
    {
      title: 'Transparent Governance',
      description: 'Structured coupon issuance and centralized draw validation across all participating outlets.',
      icon: ShieldCheck,
      accent: 'text-primary-600 bg-primary-50',
    },
    {
      title: 'Connected Ecosystem',
      description: 'Bringing merchants, regional partners, and retail shoppers together through a verified reward network.',
      icon: Network,
      accent: 'text-gold-600 bg-gold-50',
    },
    {
      title: 'Guaranteed Reward Delivery',
      description: 'Official prize fulfillment and direct winner verification managed under corporate standards.',
      icon: Gift,
      accent: 'text-emerald-600 bg-emerald-50',
    },
  ];

  return (
    <section id="trust-highlights" className="relative z-20 -mt-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
      <div className="bg-white rounded-2xl border border-[#DDE2E8] shadow-xl p-6 sm:p-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {pillars.map((p, idx) => {
            const Icon = p.icon;
            return (
              <div key={idx} className="flex items-start gap-4">
                <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 shadow-2xs ${p.accent}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm sm:text-base font-bold text-[#0B1F3A]">
                    {p.title}
                  </h4>
                  <p className="text-xs sm:text-sm text-[#5F6878] mt-1 leading-relaxed">
                    {p.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
