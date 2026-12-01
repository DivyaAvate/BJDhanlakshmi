import { useTranslation } from 'react-i18next';
import { Target, Lightbulb, ShieldCheck, Network, Award } from 'lucide-react';
import { Card } from '../ui/Card';

export default function About() {
  const { t } = useTranslation();

  const pillars = [
    {
      title: 'Transparent',
      subtitle: 'Structured Campaign Integrity',
      description: 'Clear coupon issuance rules, automated digital records, and open event broadcasts ensure absolute campaign clarity.',
      icon: ShieldCheck,
      accent: 'text-primary-600 bg-primary-50',
    },
    {
      title: 'Connected',
      subtitle: 'Unified Retail Network',
      description: 'Regional retailers, distribution partners, and customers interact through one centralized campaign platform.',
      icon: Network,
      accent: 'text-royal-blue bg-blue-50',
    },
    {
      title: 'Rewarding',
      subtitle: 'Customer Engagement Value',
      description: 'Shoppers receive genuine opportunities to win prestigious festival rewards on everyday retail purchases.',
      icon: Award,
      accent: 'text-gold-600 bg-gold-50',
    },
  ];

  return (
    <section id="about" className="py-20 lg:py-28 bg-white border-b border-neutral-200">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Section Header */}
        <div className="max-w-3xl mx-auto text-center mb-16 space-y-3">
          <span className="text-xs font-bold tracking-widest text-primary-600 uppercase">
            {t('about.badge', 'ABOUT BJ DHANLAKSHMI EVENTS')}
          </span>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-[#0B1F3A] tracking-tight leading-tight">
            {t('about.title', 'A Rewarding Retail Experience Built Around Participation')}
          </h2>
          <p className="text-base sm:text-lg text-[#5F6878] leading-relaxed pt-2">
            {t('about.description', 'BJ Dhanlakshmi Events is an organized campaign ecosystem bridging merchants, partners, and customers across Maharashtra with celebration and trust.')}
          </p>
        </div>

        {/* Three Strategic Pillars */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-16">
          {pillars.map((pillar, idx) => {
            const Icon = pillar.icon;
            return (
              <Card
                key={idx}
                variant="prestige"
                className="p-6 sm:p-8 flex flex-col justify-between hover:border-primary-200 transition-all duration-200"
              >
                <div>
                  <div className={`w-12 h-12 rounded-xl flex items-center justify-center mb-5 ${pillar.accent}`}>
                    <Icon className="w-6 h-6" />
                  </div>
                  <h3 className="text-xl font-bold text-[#0B1F3A] mb-1">
                    {pillar.title}
                  </h3>
                  <p className="text-xs font-semibold text-primary-700 uppercase tracking-wider mb-3">
                    {pillar.subtitle}
                  </p>
                  <p className="text-sm text-[#5F6878] leading-relaxed">
                    {pillar.description}
                  </p>
                </div>
              </Card>
            );
          })}
        </div>

        {/* Mission & Vision Row */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-5xl mx-auto">
          {/* Mission */}
          <div className="bg-neutral-50 rounded-2xl p-6 sm:p-8 border border-neutral-200 flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-primary-100/70 text-primary-700 flex items-center justify-center shrink-0">
              <Target className="w-6 h-6" />
            </div>
            <div>
              <h4 className="text-lg font-bold text-[#0B1F3A] mb-2">
                {t('about.missionTitle', 'Our Mission')}
              </h4>
              <p className="text-sm text-[#5F6878] leading-relaxed">
                {t('about.missionText', 'To empower retail businesses with customer engagement programs, bringing festival excitement and genuine rewards to communities.')}
              </p>
            </div>
          </div>

          {/* Vision */}
          <div className="bg-neutral-50 rounded-2xl p-6 sm:p-8 border border-neutral-200 flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-gold-100/70 text-gold-700 flex items-center justify-center shrink-0">
              <Lightbulb className="w-6 h-6" />
            </div>
            <div>
              <h4 className="text-lg font-bold text-[#0B1F3A] mb-2">
                {t('about.visionTitle', 'Our Vision')}
              </h4>
              <p className="text-sm text-[#5F6878] leading-relaxed">
                {t('about.visionText', 'To become the premier corporate festival campaign network, synonymous with transparency, reliability, and business growth.')}
              </p>
            </div>
          </div>
        </div>

      </div>
    </section>
  );
}