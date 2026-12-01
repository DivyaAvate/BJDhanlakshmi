import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Crown,
  Gift,
  Trophy,
  Zap,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  Car,
  Bike,
  Sparkles,
  Award,
  Coins,
  Tv,
  WashingMachine,
  Refrigerator,
  Smartphone,
  MonitorSpeaker,
  Flame,
  Shirt,
  Droplet,
  Wind,
  Fan,
  Speaker,
  Utensils,
  Watch,
  BatteryCharging,
  Sprout,
  CheckCircle2,
} from 'lucide-react';

interface BumperPrize {
  id: string | number;
  rankBadge: string;
  rankNumber: string;
  title: string;
  tagline: string;
  subtitle: string;
  qty: string;
  img: string;
  vehicleType: 'car' | 'bike' | 'scooter';
  backdropClass?: string;
}

interface OtherPrize {
  id: string | number;
  title: string;
  qty: string;
  category: string;
  categorySlug: 'all' | 'mobility' | 'electronics' | 'home' | 'lifestyle' | 'agri';
  icon: any;
  imgUrl?: string;
  displayOrder: number;
}

function getVehicleIcon(type: 'car' | 'bike' | 'scooter') {
  if (type === 'car') return Car;
  if (type === 'bike') return Zap;
  return Bike;
}

function getPrizeMetadata(name: string) {
  const n = name.toLowerCase();

  // 1. Agriculture
  if (
    n.includes('fawarni') ||
    n.includes('pump') ||
    n.includes('sheti') ||
    n.includes('krishi') ||
    n.includes('spray') ||
    n.includes('farm') ||
    n.includes('tractor')
  ) {
    return {
      categorySlug: 'agri' as const,
      category: 'Agriculture & Farm',
      icon: Sprout,
    };
  }

  // 2. Mobility & Travel
  if (
    n.includes('bike') ||
    n.includes('cycle') ||
    n.includes('scooter') ||
    n.includes('electric') ||
    n.includes('vehicle') ||
    n.includes('car') ||
    n.includes('bullet') ||
    n.includes('enfield') ||
    n.includes('activa')
  ) {
    return {
      categorySlug: 'mobility' as const,
      category: n.includes('cycle') ? 'Fitness & Travel' : 'Lifestyle & Mobility',
      icon: n.includes('cycle') ? Bike : BatteryCharging,
    };
  }

  // 3. Precious Rewards / Lifestyle
  if (
    n.includes('gold') ||
    n.includes('silver') ||
    n.includes('coin') ||
    n.includes('jewel') ||
    n.includes('cash')
  ) {
    return {
      categorySlug: 'lifestyle' as const,
      category: 'Gold & Lifestyle',
      icon: Coins,
    };
  }

  // 4. Electronics & Smart Living
  if (
    n.includes('tv') ||
    n.includes('mobile') ||
    n.includes('phone') ||
    n.includes('theatre') ||
    n.includes('theater') ||
    n.includes('speaker') ||
    n.includes('audio') ||
    n.includes('sound')
  ) {
    return {
      categorySlug: 'electronics' as const,
      category: 'Electronics & Audio',
      icon: n.includes('tv')
        ? Tv
        : n.includes('mobile') || n.includes('phone')
        ? Smartphone
        : Speaker,
    };
  }

  // 5. Home Appliances
  if (
    n.includes('fridge') ||
    n.includes('refrigerator') ||
    n.includes('washing') ||
    n.includes('machine') ||
    n.includes('cooler') ||
    n.includes('fan') ||
    n.includes('purifier') ||
    n.includes('ro ') ||
    n.includes('water')
  ) {
    return {
      categorySlug: 'home' as const,
      category: 'Home Appliances',
      icon: n.includes('fridge')
        ? Refrigerator
        : n.includes('washing')
        ? WashingMachine
        : n.includes('cooler')
        ? Wind
        : n.includes('fan')
        ? Fan
        : Droplet,
    };
  }

  // Kitchen & Home Care
  if (n.includes('induction') || n.includes('gas') || n.includes('chulha') || n.includes('chullaha') || n.includes('otg')) {
    return {
      categorySlug: 'home' as const,
      category: 'Kitchen Appliance',
      icon: MonitorSpeaker,
    };
  }
  if (n.includes('mixer') || n.includes('grinder')) {
    return {
      categorySlug: 'home' as const,
      category: 'Kitchen Appliance',
      icon: Gift,
    };
  }
  if (n.includes('cooker')) {
    return {
      categorySlug: 'home' as const,
      category: 'Kitchen Essentials',
      icon: Flame,
    };
  }
  if (n.includes('dinner') || n.includes('utensil')) {
    return {
      categorySlug: 'home' as const,
      category: 'Dining & Kitchen',
      icon: Utensils,
    };
  }
  if (n.includes('iron')) {
    return {
      categorySlug: 'home' as const,
      category: 'Home Care',
      icon: Shirt,
    };
  }
  if (n.includes('clock') || n.includes('watch')) {
    return {
      categorySlug: 'home' as const,
      category: 'Home Decor',
      icon: Watch,
    };
  }

  // Default fallback
  return {
    categorySlug: 'home' as const,
    category: 'Home & Living',
    icon: Gift,
  };
}

export default function LuckyDraw() {
  const { t } = useTranslation();
  const [bumperPrizes, setBumperPrizes] = useState<BumperPrize[]>([]);
  const [otherPrizes, setOtherPrizes] = useState<OtherPrize[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [showAllOther, setShowAllOther] = useState<boolean>(false);
  const [bumperImgErrors, setBumperImgErrors] = useState<Record<string | number, boolean>>({});
  const [otherImgErrors, setOtherImgErrors] = useState<Record<string | number, boolean>>({});

  // ─── Dynamic Backend Synchronization (Single Source of Truth) ─────────────
  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    setError(null);

    fetch('/api/public/prizes')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data: any[]) => {
        if (!isMounted) return;
        if (!Array.isArray(data)) {
          throw new Error('Invalid prize response structure');
        }

        // 1. Dynamic matching for the 4 Reference Grand Prizes
        const tharDb = data.find((p) => p.name.toLowerCase().includes('thar'));
        const altoDb = data.find((p) => p.name.toLowerCase().includes('alto'));
        const activaDb = data.find(
          (p) =>
            p.name.toLowerCase().includes('activa') ||
            p.name.toLowerCase().includes('honda') ||
            p.name.toLowerCase().includes('scooter')
        );
        const electricDb = data.find((p) => p.name.toLowerCase().includes('electric'));

        const grandPrizes: BumperPrize[] = [
          {
            id: tharDb?.id ?? 'thar-bumper',
            rankBadge: '1ST BUMPER PRIZE',
            rankNumber: '01',
            title: tharDb?.name || 'Thar',
            tagline: 'Adventure Awaits',
            subtitle: 'Grand Bumper Prize',
            qty: tharDb?.total_quantity
              ? `${tharDb.total_quantity} ${tharDb.total_quantity === 1 ? 'WINNER' : 'WINNERS'}`
              : '1 WINNER',
            img: tharDb?.image_url || '/images/prizes/thar.png',
            vehicleType: 'car',
          },
          {
            id: altoDb?.id ?? 'alto-bumper',
            rankBadge: '2ND BUMPER PRIZE',
            rankNumber: '02',
            title: altoDb?.name || 'Alto',
            tagline: 'Small Car, Big Dreams',
            subtitle: 'Second Bumper Prize',
            qty: altoDb?.total_quantity
              ? `${altoDb.total_quantity} ${altoDb.total_quantity === 1 ? 'WINNER' : 'WINNERS'}`
              : '6 WINNERS',
            img: altoDb?.image_url || '/images/prizes/alto.png',
            vehicleType: 'car',
          },
          {
            id: activaDb?.id ?? 'activa-bumper',
            rankBadge: '3RD BUMPER PRIZE',
            rankNumber: '03',
            title: activaDb?.name || 'Honda Activa',
            tagline: 'Ride the Freedom',
            subtitle: 'Third Bumper Prize',
            qty: activaDb?.total_quantity
              ? `${activaDb.total_quantity} ${activaDb.total_quantity === 1 ? 'WINNER' : 'WINNERS'}`
              : '16 WINNERS',
            img: '/images/prizes/activa.png',
            vehicleType: 'scooter',
          },
          {
            id: electricDb?.id ?? 'electric-bumper',
            rankBadge: 'ADDITIONAL PRIZE',
            rankNumber: '04',
            title: electricDb?.name || 'Electric Bike',
            tagline: 'Go Green, Go Further',
            subtitle: 'Additional Prize',
            qty: electricDb?.total_quantity
              ? `${electricDb.total_quantity} ${electricDb.total_quantity === 1 ? 'WINNER' : 'WINNERS'}`
              : '25 WINNERS',
            img: electricDb?.image_url || '/images/prizes/electric.png',
            vehicleType: 'bike',
          },
        ];

        // 2. Track which DB IDs are covered by the 4 Grand Prizes
        const coveredDbIds = new Set(
          [tharDb?.id, altoDb?.id, activaDb?.id, electricDb?.id].filter(Boolean)
        );

        // 3. Other Premium Prizes: All remaining DB prizes (including Royal Enfield, Kwid, Home Appliances, etc.)
        const others: OtherPrize[] = data
          .filter((p) => !coveredDbIds.has(p.id))
          .map((p) => {
            const meta = getPrizeMetadata(p.name);
            return {
              id: p.id,
              title: p.name,
              qty: `${String(p.total_quantity).padStart(2, '0')} ${p.total_quantity === 1 ? 'Winner' : 'Winners'}`,
              category: meta.category,
              categorySlug: meta.categorySlug,
              icon: meta.icon,
              imgUrl: p.image_url || undefined,
              displayOrder: p.draw_order ?? p.display_order ?? 0,
            };
          });

        setBumperPrizes(grandPrizes);
        setOtherPrizes(others);
        setLoading(false);
      })
      .catch((err) => {
        if (!isMounted) return;
        console.error('Failed to load public prizes:', err);
        setError(err.message || 'Failed to load prizes');
        setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  // ─── Filter & Pagination ───────────────────────────────────────────────────
  const categories = [
    { slug: 'all', label: 'All Rewards' },
    { slug: 'mobility', label: 'Mobility & Travel' },
    { slug: 'electronics', label: 'Electronics & Gadgets' },
    { slug: 'home', label: 'Home Appliances' },
    { slug: 'lifestyle', label: 'Gold & Lifestyle' },
    { slug: 'agri', label: 'Agri & Farming' },
  ];

  const filteredPrizes =
    activeCategory === 'all'
      ? otherPrizes
      : otherPrizes.filter((p) => p.categorySlug === activeCategory);

  const displayedOtherPrizes = showAllOther
    ? filteredPrizes
    : filteredPrizes.slice(0, 8);

  return (
    <section
      id="lucky-draw"
      className="py-16 sm:py-20 lg:py-24 bg-gradient-to-b from-[#050C16] via-[#071324] to-[#0A1A33] border-b border-[#C79A3B]/20 relative overflow-hidden text-white"
    >
      {/* Subtle Background Radial Ambient Glows */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[360px] bg-gradient-to-b from-[#C79A3B]/10 via-[#1557B0]/10 to-transparent blur-[140px] rounded-full pointer-events-none" />
      <div className="absolute bottom-0 right-0 w-[500px] h-[500px] bg-[#C79A3B]/5 blur-[130px] rounded-full pointer-events-none" />

      {/* Elegant Festive Gold Corner Ribbons (Subtle Decorative Flourishes) */}
      <svg
        className="absolute top-0 left-0 w-32 h-32 sm:w-44 sm:h-44 text-[#C79A3B]/20 pointer-events-none"
        viewBox="0 0 200 200"
        fill="none"
      >
        <path
          d="M-20 0 C60 20, 100 80, 70 160 C50 210, 0 180, -20 140"
          stroke="url(#goldGradL)"
          strokeWidth="16"
          strokeLinecap="round"
        />
        <path
          d="M0 -15 C75 35, 130 95, 110 170"
          stroke="url(#goldGradL)"
          strokeWidth="4"
          strokeDasharray="5 7"
        />
        <defs>
          <linearGradient id="goldGradL" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#F5E296" stopOpacity="0.7" />
            <stop offset="50%" stopColor="#C79A3B" stopOpacity="0.3" />
            <stop offset="100%" stopColor="#7A5A1A" stopOpacity="0" />
          </linearGradient>
        </defs>
      </svg>
      <svg
        className="absolute top-0 right-0 w-32 h-32 sm:w-44 sm:h-44 text-[#C79A3B]/20 pointer-events-none scale-x-[-1]"
        viewBox="0 0 200 200"
        fill="none"
      >
        <path
          d="M-20 0 C60 20, 100 80, 70 160 C50 210, 0 180, -20 140"
          stroke="url(#goldGradR)"
          strokeWidth="16"
          strokeLinecap="round"
        />
        <path
          d="M0 -15 C75 35, 130 95, 110 170"
          stroke="url(#goldGradR)"
          strokeWidth="4"
          strokeDasharray="5 7"
        />
        <defs>
          <linearGradient id="goldGradR" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#F5E296" stopOpacity="0.7" />
            <stop offset="50%" stopColor="#C79A3B" stopOpacity="0.3" />
            <stop offset="100%" stopColor="#7A5A1A" stopOpacity="0" />
          </linearGradient>
        </defs>
      </svg>

      <div className="container mx-auto px-4 sm:px-6 lg:px-8 relative z-10 max-w-7xl">
        {/* Loading Skeletons */}
        {loading && (
          <div className="space-y-16 animate-pulse">
            <div className="text-center max-w-md mx-auto space-y-3 mb-10">
              <div className="h-10 w-10 bg-white/10 rounded-xl mx-auto" />
              <div className="h-8 w-64 bg-white/10 rounded-lg mx-auto" />
              <div className="h-4 w-48 bg-white/5 rounded mx-auto" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 lg:gap-6">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="rounded-3xl bg-[#091527] border border-[#C79A3B]/20 p-5 h-84 flex flex-col justify-between"
                >
                  <div className="h-6 w-28 bg-white/10 rounded-md" />
                  <div className="space-y-2 text-center my-auto">
                    <div className="h-5 w-32 bg-white/15 rounded mx-auto" />
                    <div className="h-3 w-24 bg-white/10 rounded mx-auto" />
                  </div>
                  <div className="h-28 w-3/4 bg-white/10 rounded-2xl mx-auto" />
                  <div className="h-7 w-28 bg-white/10 rounded-full mx-auto" />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Error State */}
        {!loading && error && bumperPrizes.length === 0 && otherPrizes.length === 0 && (
          <div className="py-16 text-center">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-red-500/10 text-red-400 border border-red-500/20 mb-3">
              <Gift className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-white mb-1">Prizes Temporarily Unavailable</h3>
            <p className="text-sm text-neutral-400 max-w-md mx-auto">
              Unable to load lucky draw prizes at this moment. Please refresh the page or check back shortly.
            </p>
          </div>
        )}

        {/* Empty State */}
        {!loading && !error && bumperPrizes.length === 0 && otherPrizes.length === 0 && (
          <div className="py-16 text-center">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-[#C79A3B]/15 text-[#F5E296] border border-[#C79A3B]/30 mb-3">
              <Crown className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-white mb-1">No Active Prizes</h3>
            <p className="text-sm text-neutral-400">
              There are currently no active prizes configured for the upcoming draw.
            </p>
          </div>
        )}

        {/* =================================================================== */}
        {/* PART A: BUMPER PRIZES SHOWCASE (4 CARDS MATCHING REFERENCE DESIGN)   */}
        {/* =================================================================== */}
        {!loading && bumperPrizes.length > 0 && (
          <div className="mb-20">
            {/* Section Header */}
            <div className="text-center mb-10 sm:mb-14 relative z-10">
              <div className="inline-flex items-center justify-center w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-gradient-to-b from-[#C79A3B]/25 to-[#0A1628] border border-[#C79A3B]/40 shadow-[0_0_20px_rgba(199,154,59,0.3)] mb-3 text-[#F5E296]">
                <Gift className="w-6 h-6" />
              </div>
              <h2 className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight bg-gradient-to-r from-[#FFF5D0] via-[#E5C158] to-[#C79A3B] bg-clip-text text-transparent uppercase drop-shadow-sm">
                Grand Prizes Await
              </h2>
              <p className="text-xs sm:text-sm font-bold tracking-[0.22em] text-[#D4AF37] uppercase mt-2.5 flex items-center justify-center gap-2">
                <span className="opacity-60">—</span>
                <span>THE BIGGEST DREAMS. REAL REWARDS.</span>
                <span className="opacity-60">—</span>
              </p>
            </div>

            {/* 4 Grand Prize Cards Grid: Desktop 4-col, Tablet 2x2, Mobile 1-col */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 lg:gap-6">
              {bumperPrizes.map((prize) => {
                const PrizeIcon = getVehicleIcon(prize.vehicleType);

                return (
                  <div
                    key={prize.id}
                    className="rounded-3xl bg-gradient-to-b from-[#0A182E] via-[#081324] to-[#050C16] border border-[#C79A3B]/35 shadow-[0_10px_35px_rgba(0,0,0,0.6)] hover:border-[#E5C158]/80 hover:shadow-[0_14px_45px_rgba(199,154,59,0.25)] transition-all duration-300 flex flex-col justify-between p-5 sm:p-5.5 relative group overflow-hidden"
                  >
                    {/* Soft Radial Ambient Lighting inside card */}
                    <div className="absolute inset-0 bg-radial from-[#C79A3B]/10 via-transparent to-transparent pointer-events-none group-hover:from-[#E5C158]/15 transition-all duration-500" />

                    {/* 1. Dedicated Top Badge Area (Pinned Left, in normal flow) */}
                    <div className="relative z-10 flex items-center justify-between">
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-gradient-to-r from-[#F5E296] via-[#E5C158] to-[#C79A3B] text-[#050C16] text-[10px] sm:text-[11px] font-black tracking-wider uppercase shadow-[0_2px_8px_rgba(0,0,0,0.4)] border border-white/40">
                        <Trophy className="w-3 h-3 fill-[#050C16] text-[#050C16] shrink-0" />
                        <span>{prize.rankBadge}</span>
                      </div>
                    </div>

                    {/* 2. Dedicated Title & Tagline Area (Guaranteed Height, Never Overlaps!) */}
                    <div className="relative z-10 text-center pt-3 pb-2 min-h-[66px] flex flex-col justify-center">
                      <h3 className="text-xl sm:text-2xl font-black text-white tracking-tight drop-shadow-sm truncate">
                        {prize.title}
                      </h3>
                      <p className="text-xs sm:text-[13px] font-medium text-[#D4AF37] tracking-wider mt-0.5 flex items-center justify-center gap-1.5">
                        <span className="opacity-60">—</span>
                        <span>{prize.tagline}</span>
                        <span className="opacity-60">—</span>
                      </p>
                    </div>

                    {/* 3. Dedicated Vehicle & 3D Glowing Podium Area */}
                    <div className="relative z-10 w-full h-44 sm:h-48 md:h-52 flex items-center justify-center my-auto px-2">
                      {/* Ambient warm stage glow */}
                      <div className="absolute bottom-2 w-3/4 h-16 bg-[#C79A3B]/30 blur-xl rounded-full pointer-events-none group-hover:bg-[#E5C158]/40 transition-colors duration-500" />

                      {/* Vehicle Cutout Image */}
                      {bumperImgErrors[prize.id] || !prize.img ? (
                        <div className="relative z-10 w-24 h-24 rounded-full bg-white/5 border border-[#C79A3B]/30 flex items-center justify-center text-[#E5C158]">
                          <PrizeIcon className="w-12 h-12" />
                        </div>
                      ) : (
                        <img
                          src={prize.img}
                          alt={`${prize.title} - ${prize.subtitle}`}
                          className="relative z-10 max-h-36 sm:max-h-40 md:max-h-44 w-auto max-w-[92%] object-contain drop-shadow-[0_16px_22px_rgba(0,0,0,0.9)] transition-transform duration-500 group-hover:scale-105"
                          loading="lazy"
                          onError={() => setBumperImgErrors((prev) => ({ ...prev, [prize.id]: true }))}
                        />
                      )}

                      {/* 3D Glowing Elliptical Golden Podium */}
                      <div className="absolute -bottom-1 w-[86%] h-7 rounded-[100%] bg-gradient-to-b from-[#F5E296] via-[#C79A3B] to-[#5C4010] p-[2px] shadow-[0_0_24px_rgba(199,154,59,0.55)]">
                        <div className="w-full h-full rounded-[100%] bg-gradient-to-b from-[#1E170A] via-[#0C1626] to-[#050C16] flex items-center justify-center overflow-hidden">
                          <div className="w-3/4 h-2/3 rounded-[100%] bg-[#E5C158]/25 blur-xs" />
                        </div>
                      </div>
                    </div>

                    {/* 4. Dedicated Bottom Winner Badge */}
                    <div className="relative z-10 pt-4 flex justify-center">
                      <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#050C16]/90 border border-[#C79A3B]/60 text-white shadow-[0_2px_10px_rgba(0,0,0,0.5)] group-hover:border-[#E5C158] transition-colors">
                        <PrizeIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#E5C158]" />
                        <span className="text-[11px] sm:text-xs font-black tracking-widest text-[#F7F8FA] uppercase font-mono">
                          {prize.qty}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* PART B: OTHER PREMIUM PRIZES SHOWCASE                               */}
        {/* =================================================================== */}
        {!loading && otherPrizes.length > 0 && (
          <div id="other-rewards" className="pt-6 border-t border-[#C79A3B]/20">
            {/* Header Bar */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8 pb-3">
              <div>
                <div className="flex items-center gap-2.5 mb-1.5">
                  <div className="w-8 h-8 rounded-lg bg-[#C79A3B]/20 text-[#F5E296] border border-[#C79A3B]/35 flex items-center justify-center">
                    <Gift className="w-5 h-5" />
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight uppercase">
                    Other Premium Prizes
                  </h2>
                </div>
                <p className="text-xs sm:text-sm text-neutral-400 pl-10.5">
                  Thousands of premium home, lifestyle, and electronic rewards
                </p>
                <div className="w-12 h-0.5 bg-[#C79A3B] rounded-full mt-2 ml-10.5" />
              </div>

              {/* Expand / View All Action */}
              <button
                type="button"
                onClick={() => setShowAllOther(!showAllOther)}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full border border-[#C79A3B]/40 bg-[#0A182E] text-[#F5E296] hover:bg-[#C79A3B] hover:text-[#050C16] text-xs font-bold transition-all shadow-xs cursor-pointer self-end sm:self-auto"
              >
                <span>{showAllOther ? 'Show Less' : 'View All Rewards'}</span>
                <ArrowRight className={`w-3.5 h-3.5 transition-transform ${showAllOther ? 'rotate-90' : ''}`} />
              </button>
            </div>

            {/* Category Filter Pills */}
            <div className="flex items-center gap-2 overflow-x-auto pb-4 mb-8 no-scrollbar">
              {categories.map((cat) => (
                <button
                  key={cat.slug}
                  type="button"
                  onClick={() => setActiveCategory(cat.slug)}
                  className={`px-4 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all cursor-pointer border ${
                    activeCategory === cat.slug
                      ? 'bg-gradient-to-r from-[#E5C158] to-[#C79A3B] text-[#050C16] border-transparent shadow-[0_2px_8px_rgba(199,154,59,0.4)]'
                      : 'bg-[#0A182E] text-neutral-300 border-white/10 hover:border-[#C79A3B]/60 hover:text-white'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {/* Reward Catalogue Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
              {displayedOtherPrizes.map((prize) => {
                const Icon = prize.icon;

                return (
                  <div
                    key={prize.id}
                    className="bg-gradient-to-b from-[#0A182E]/90 to-[#071324]/90 rounded-2xl p-4 sm:p-4.5 border border-white/10 shadow-md hover:shadow-xl hover:border-[#C79A3B]/60 transition-all duration-300 flex items-center justify-between gap-3 group"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      {/* Image / Icon Container */}
                      <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-white/5 border border-white/10 p-1.5 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform overflow-hidden">
                        {otherImgErrors[prize.id] || !prize.imgUrl ? (
                          <Icon className="w-7 h-7 text-[#E5C158] group-hover:text-white transition-colors" />
                        ) : (
                          <img
                            src={prize.imgUrl}
                            alt={prize.title}
                            className="w-full h-full object-contain"
                            loading="lazy"
                            onError={() => setOtherImgErrors((prev) => ({ ...prev, [prize.id]: true }))}
                          />
                        )}
                      </div>

                      {/* Prize Details */}
                      <div className="min-w-0 flex-1">
                        <h4
                          className="text-sm sm:text-base font-bold text-white truncate leading-tight group-hover:text-[#F5E296] transition-colors"
                          title={prize.title}
                        >
                          {prize.title}
                        </h4>
                        <p className="text-xs font-semibold text-[#D4AF37] mt-1 font-mono">
                          {prize.qty}
                        </p>
                        <span className="text-[10px] text-neutral-400 block truncate mt-0.5">
                          {prize.category}
                        </span>
                      </div>
                    </div>

                    {/* Circular Gold Arrow Indicator */}
                    <div className="w-7 h-7 rounded-full bg-[#C79A3B]/15 text-[#E5C158] group-hover:bg-[#E5C158] group-hover:text-[#050C16] flex items-center justify-center shrink-0 transition-colors shadow-xs">
                      <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Expand Toggle Button at Bottom */}
            {filteredPrizes.length > 8 && (
              <div className="mt-10 text-center">
                <button
                  type="button"
                  onClick={() => setShowAllOther(!showAllOther)}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#0A182E] border border-[#C79A3B]/40 text-xs font-bold text-[#F5E296] hover:bg-[#C79A3B] hover:text-[#050C16] transition-all shadow-sm cursor-pointer"
                >
                  <span>
                    {showAllOther
                      ? 'Show Less Rewards'
                      : `View All ${filteredPrizes.length} Rewards in Category`}
                  </span>
                  <ArrowRight
                    className={`w-3.5 h-3.5 transition-transform ${showAllOther ? '-rotate-90' : 'rotate-90'}`}
                  />
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}