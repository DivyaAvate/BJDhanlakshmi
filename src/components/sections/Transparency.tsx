import { useTranslation } from 'react-i18next';
import { ShieldCheck, Cpu, Radio, Award } from 'lucide-react';
import { Card } from '../ui/Card';

export default function Transparency() {
  const { t } = useTranslation();

  const standards = [
    {
      title: 'Digital Coupon Allocation',
      description: 'Coupons are uniquely generated and directly assigned to consumer mobile numbers, preventing duplication.',
      icon: ShieldCheck,
      accent: 'text-primary-600 bg-primary-50',
    },
    {
      title: 'Real-Time Draw Engine',
      description: 'The randomized draw execution is displayed live with screen projection and real-time Socket synchronization.',
      icon: Cpu,
      accent: 'text-emerald-600 bg-emerald-50',
    },
    {
      title: 'Direct Winner Notifications',
      description: 'Selected winners are announced on broadcast and notified directly via official SMS and WhatsApp messaging.',
      icon: Radio,
      accent: 'text-royal-blue bg-blue-50',
    },
    {
      title: 'Verified Prize Distribution',
      description: 'Prizes are handed over following verification of customer coupon identity and retailer issuance logs.',
      icon: Award,
      accent: 'text-gold-600 bg-gold-50',
    },
  ];

  return (
    <section id="transparency" className="py-20 lg:py-28 bg-white border-b border-neutral-200">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Section Header */}
        <div className="max-w-3xl mx-auto text-center mb-16 space-y-3">
          <span className="text-xs font-bold tracking-widest text-primary-600 uppercase">
            GOVERNANCE & TRUST
          </span>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-[#0B1F3A] tracking-tight leading-tight">
            Structured Campaign Integrity
          </h2>
          <p className="text-base sm:text-lg text-[#5F6878] leading-relaxed pt-1">
            Our platform operates under clear operational procedures ensuring every retailer transaction and draw ticket is accountable.
          </p>
        </div>

        {/* Standards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {standards.map((s, idx) => {
            const Icon = s.icon;
            return (
              <Card
                key={idx}
                variant="prestige"
                className="p-6 sm:p-7 flex flex-col justify-between hover:border-primary-300 transition-all duration-200"
              >
                <div>
                  <div className={`w-11 h-11 rounded-xl flex items-center justify-center mb-5 ${s.accent}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-bold text-[#0B1F3A] mb-2">
                    {s.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#5F6878] leading-relaxed">
                    {s.description}
                  </p>
                </div>
              </Card>
            );
          })}
        </div>

      </div>
    </section>
  );
}
