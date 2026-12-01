import { useTranslation } from 'react-i18next';
import { Network, Handshake, BarChart3, CheckCircle2 } from 'lucide-react';
import { Card } from '../ui/Card';

export default function PartnerEcosystem() {
  const { t } = useTranslation();

  const capabilities = [
    {
      title: 'Regional Merchant Onboarding',
      description: 'Facilitate store enrollments across designated districts with standardized verification procedures.',
      icon: Handshake,
    },
    {
      title: 'Network Overview & Performance',
      description: 'Track active merchant distribution volumes and participation milestones through a specialized partner interface.',
      icon: Network,
    },
    {
      title: 'Organized Distribution',
      description: 'Manage allocated merchant coupon distribution transparently with centralized invoice tracking.',
      icon: BarChart3,
    },
  ];

  return (
    <section id="partner-ecosystem" className="py-20 lg:py-28 bg-neutral-50 border-b border-neutral-200">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Section Header */}
        <div className="max-w-3xl mx-auto text-center mb-16 space-y-3">
          <span className="text-xs font-bold tracking-widest text-primary-600 uppercase">
            DISTRIBUTION PARTNERSHIPS
          </span>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-[#0B1F3A] tracking-tight leading-tight">
            Build Your Partner Network
          </h2>
          <p className="text-base sm:text-lg text-[#5F6878] leading-relaxed pt-1">
            Dhanlakshmi collaborates with regional channel partners to coordinate merchant onboarding and support local retail ecosystems.
          </p>
        </div>

        {/* Capability Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-5xl mx-auto">
          {capabilities.map((cap, idx) => {
            const Icon = cap.icon;
            return (
              <Card
                key={idx}
                variant="prestige"
                className="p-6 sm:p-8 flex flex-col justify-between hover:border-primary-300 transition-all duration-200"
              >
                <div>
                  <div className="w-12 h-12 rounded-xl bg-primary-50 text-primary-700 flex items-center justify-center mb-5">
                    <Icon className="w-6 h-6" />
                  </div>
                  <h3 className="text-lg font-bold text-[#0B1F3A] mb-2">
                    {cap.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#5F6878] leading-relaxed">
                    {cap.description}
                  </p>
                </div>
                <div className="mt-6 pt-4 border-t border-neutral-100 flex items-center gap-2 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Platform Enabled</span>
                </div>
              </Card>
            );
          })}
        </div>

      </div>
    </section>
  );
}
