import { useTranslation } from 'react-i18next';
import { Store, Ticket, CheckCircle2, Trophy } from 'lucide-react';
import { Card } from '../ui/Card';
import { cn } from '../../lib/utils';

export default function HowItWorks() {
  const { t } = useTranslation();

  const steps = [
    {
      stepNumber: '01',
      title: t('howItWorks.step1Title', 'Shop at Retailer'),
      description: t('howItWorks.step1Desc', 'Visit any authorized Dhanlakshmi partner store and make an eligible festival purchase.'),
      icon: Store,
    },
    {
      stepNumber: '02',
      title: t('howItWorks.step2Title', 'Receive Official Coupon'),
      description: t('howItWorks.step2Desc', 'The retailer assigns an official numbered campaign coupon directly to your mobile number.'),
      icon: Ticket,
    },
    {
      stepNumber: '03',
      title: t('howItWorks.step3Title', 'Automatic Draw Entry'),
      description: t('howItWorks.step3Desc', 'Your unique coupon ID is logged in the centralized system for the scheduled public draw.'),
      icon: CheckCircle2,
    },
    {
      stepNumber: '04',
      title: t('howItWorks.step4Title', 'Win & Direct Claim'),
      description: t('howItWorks.step4Desc', 'Winners are drawn transparently via live broadcast and verified for official prize handover.'),
      icon: Trophy,
    },
  ];

  return (
    <section id="how-it-works" className="py-20 lg:py-28 bg-white border-b border-neutral-200">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">

        {/* Section Header */}
        <div className="max-w-3xl mx-auto text-center mb-16 space-y-3">
          <span className="text-xs font-bold tracking-widest text-primary-600 uppercase">
            {t('howItWorks.badge', 'CAMPAIGN PROCESS')}
          </span>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-[#0B1F3A] tracking-tight leading-tight">
            {t('howItWorks.title', 'How It Works')}
          </h2>
          <p className="text-base sm:text-lg text-[#5F6878] leading-relaxed pt-1">
            {t('howItWorks.description', 'Four straightforward steps from your local purchase to participating in the state-wide grand draw.')}
          </p>
        </div>

        {/* Steps Container with Continuous Horizontal Rail (Desktop) */}
        <div className="relative">
          {/* Real Continuous Horizontal Rail behind icon circles on desktop */}
          <div
            className="hidden lg:block absolute top-[52px] -translate-y-1/2 left-[calc(12.5%-9px)] right-[calc(12.5%-9px)] h-0.5 bg-[#DDE2E8] z-10 pointer-events-none"
            aria-hidden="true"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 relative">
            {steps.map((step, idx) => {
              const Icon = step.icon;
              const isStep4 = idx === 3;

              return (
                <Card
                  key={idx}
                  variant="prestige"
                  className={cn(
                    'p-6 flex flex-col justify-between relative group transition-all duration-200',
                    isStep4
                      ? 'bg-[#C79A3B]/[0.08] border-[#C79A3B]/30 hover:border-[#C79A3B]/60'
                      : 'bg-[#0B1F3A]/[0.06] border-[#DDE2E8] hover:border-primary-300'
                  )}
                >
                  <div className="flex flex-col items-center text-center">
                    {/* Primary Step Anchor: Icon Circle */}
                    <div
                      className={cn(
                        'w-14 h-14 rounded-full flex items-center justify-center shrink-0 mb-5 relative z-20 shadow-xs ring-4 ring-white',
                        isStep4 ? 'bg-[#C79A3B] text-white' : 'bg-[#0B1F3A] text-white'
                      )}
                    >
                      <Icon className="w-6 h-6" />
                    </div>

                    {/* Secondary Step Caption */}
                    <div className="mb-2">
                      <span
                        className={cn(
                          'text-[11px] font-bold uppercase tracking-wider',
                          isStep4 ? 'text-[#C79A3B]' : 'text-[#5F6878]'
                        )}
                      >
                        STEP {step.stepNumber}
                      </span>
                    </div>

                    {/* Step Title */}
                    <h3 className="text-lg font-bold text-[#0B1F3A] mb-2 leading-snug">
                      {step.title}
                    </h3>

                    {/* Step Description */}
                    <p className="text-xs sm:text-sm text-[#5F6878] leading-relaxed">
                      {step.description}
                    </p>
                  </div>
                </Card>
              );
            })}
          </div>
        </div>

      </div>
    </section>
  );
}