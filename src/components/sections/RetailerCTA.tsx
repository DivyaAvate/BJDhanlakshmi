import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Store, TrendingUp, Users, ArrowRight, ShieldCheck } from 'lucide-react';
import { Button } from '../ui/Button';

export default function RetailerCTA() {
  const { t } = useTranslation();

  const benefits = [
    {
      title: 'Drive Festival Footfall',
      description: 'Attract shoppers seeking authorized festival coupon promotions in your local market.',
      icon: TrendingUp,
    },
    {
      title: 'Customer Retention',
      description: 'Reward repeat patrons with official campaign coupons managed through your dedicated portal.',
      icon: Users,
    },
    {
      title: 'Digital & Physical Issuance',
      description: 'Issue coupons seamlessly with instant SMS confirmations sent directly to your customers.',
      icon: ShieldCheck,
    },
  ];

  return (
    <section id="retailer-cta" className="py-20 lg:py-24 bg-[#071426] text-white relative overflow-hidden border-b border-[#162B4D]">
      {/* Subtle Background Elements */}
      <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-[#1557B0]/15 rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute bottom-0 left-0 w-[400px] h-[400px] bg-[#C79A3B]/10 rounded-full blur-[120px] pointer-events-none" />

      <div className="container mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="max-w-5xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            
            {/* Left Content */}
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/20 text-xs font-semibold text-[#D4AF37] uppercase tracking-wider">
                <Store className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>MERCHANT PARTNERSHIP</span>
              </div>

              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-white tracking-tight leading-tight">
                Grow Your Retail Business With Dhanlakshmi
              </h2>

              <p className="text-base sm:text-lg text-neutral-200 leading-relaxed font-normal">
                Join our established network of merchants across Maharashtra. Offer your customers genuine festival campaign rewards and increase seasonal turnover with verified promotional tools.
              </p>

              <div className="pt-2">
                <Link to="/register">
                  <Button
                    variant="accent"
                    size="lg"
                    icon={<ArrowRight className="w-4 h-4" />}
                    iconPosition="right"
                    className="bg-[#C79A3B] text-[#071426] hover:bg-[#B3862B] font-bold shadow-lg shadow-[#C79A3B]/20"
                  >
                    {t('nav.retailerReg', 'Register as Retailer')}
                  </Button>
                </Link>
              </div>
            </div>

            {/* Right Benefits Column */}
            <div className="lg:col-span-5 space-y-4">
              {benefits.map((b, idx) => {
                const Icon = b.icon;
                return (
                  <div
                    key={idx}
                    className="bg-[#0B1F3A] rounded-xl p-5 border border-white/15 backdrop-blur-xs flex items-start gap-4"
                  >
                    <div className="w-10 h-10 rounded-lg bg-white/10 border border-white/15 text-[#D4AF37] flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm sm:text-base font-bold text-white">
                        {b.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-neutral-300 mt-1 leading-relaxed">
                        {b.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

          </div>
        </div>
      </div>
    </section>
  );
}
