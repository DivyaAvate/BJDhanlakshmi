import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { ArrowRight, Trophy, PlayCircle, ShieldCheck } from 'lucide-react';
import { Button } from '../ui/Button';

export default function Hero() {
  const { t } = useTranslation();

  return (
    <section id="hero" className="relative min-h-[92vh] flex items-center justify-center overflow-hidden bg-[#071426] text-white pt-28 pb-16 lg:py-36">
      {/* Background Media & Atmospheric Layers */}
      <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
        {/* Base Solid Deep Navy Layer */}
        <div className="absolute inset-0 bg-[#071426]" />

        {/* Backdrop Image */}
        <div
          className="absolute inset-0 bg-cover bg-center opacity-30 mix-blend-overlay scale-105 transition-transform duration-1000"
          style={{ backgroundImage: "url('/Dhan_BackGround_Image.png')" }}
          aria-hidden="true"
        />

        {/* Deep Navy / Corporate Gradient Overlays */}
        <div className="absolute inset-0 bg-gradient-to-b from-[#071426]/90 via-[#0B1F3A]/85 to-[#071426]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-[#1557B0]/30 via-transparent to-transparent" />

        {/* Subtle Decorative Golden Aura */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[350px] bg-[#C79A3B]/10 blur-[120px] rounded-full pointer-events-none" />
      </div>

      <div className="container mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="max-w-4xl mx-auto text-center space-y-8">

          {/* Campaign Eyebrow Badge */}
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/15 backdrop-blur-md border border-white/25 text-xs sm:text-sm font-semibold text-[#F0D590] tracking-wider uppercase shadow-sm">
            <Trophy className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
            <span>{t('hero.badge', 'DHANLAKSHMI MAHAEVENTS')}</span>
          </div>

          {/* Main Headline */}
          <h1 className="text-4xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight text-white leading-[1.1] drop-shadow-sm">
            {t('hero.headline', 'Celebrate. Participate. Win Big.')}
          </h1>

          {/* Subheading / Campaign Proposition */}
          <p className="text-base sm:text-xl text-neutral-200 max-w-2xl mx-auto font-normal leading-relaxed drop-shadow-xs">
            {t('hero.subhead', 'Connecting retailers and customers through a prestigious corporate festival reward campaign across Maharashtra.')}
          </p>

          {/* Primary Action Buttons */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5 pt-2">
            <Link to="/register" className="w-full sm:w-auto">
              <Button
                variant="accent"
                size="lg"
                fullWidth
                icon={<ArrowRight className="w-4 h-4" />}
                iconPosition="right"
                className="bg-[#C79A3B] text-[#071426] hover:bg-[#B3862B] font-bold shadow-lg shadow-[#C79A3B]/20"
              >
                {t('hero.register', 'Register Now')}
              </Button>
            </Link>

            <a href="#lucky-draw" className="w-full sm:w-auto">
              <Button
                variant="outline"
                size="lg"
                fullWidth
                className="border-white/40 text-white hover:bg-white/15 hover:text-white font-medium"
              >
                {t('hero.explorePrizes', 'Explore Rewards')}
              </Button>
            </a>

            <a
              href="https://www.youtube.com/watch?v=24KOheAXP4c"
              target="_blank"
              rel="noopener noreferrer"
              className="w-full sm:w-auto"
            >
              <Button
                variant="ghost"
                size="lg"
                fullWidth
                icon={<PlayCircle className="w-4 h-4 text-rose-400" />}
                className="text-neutral-200 hover:text-white hover:bg-white/10 font-medium"
              >
                Watch Live Stream
              </Button>
            </a>
          </div>

          {/* Verified Trust Markers */}
          <div className="pt-8 flex flex-wrap items-center justify-center gap-6 sm:gap-10 text-xs sm:text-sm text-neutral-200 border-t border-white/15">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />
              <span className="font-medium text-neutral-200">Official Retailer Network</span>
            </div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />
              <span className="font-medium text-neutral-200">Digital Coupon Verification</span>
            </div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />
              <span className="font-medium text-neutral-200">Transparent Public Draw</span>
            </div>
          </div>

        </div>
      </div>
    </section>
  );
}