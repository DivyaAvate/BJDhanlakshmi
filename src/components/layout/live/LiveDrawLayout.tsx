import React from 'react';
import { cn } from '../../../lib/utils';
import { Radio, Volume2, VolumeX, Trophy, Sparkles } from 'lucide-react';

interface LiveDrawLayoutProps {
  children: React.ReactNode;
  eventTitle?: string;
  isSocketConnected?: boolean;
  isAudioActive?: boolean;
  className?: string;
  scopeName?: string;
}

export const LiveDrawLayout: React.FC<LiveDrawLayoutProps> = ({
  children,
  eventTitle = 'DHANLAKSHMI GRAND MAHADRAW',
  isSocketConnected = true,
  isAudioActive = true,
  className,
  scopeName,
}) => {
  return (
    <div
      className={cn(
        'h-screen w-screen flex flex-col overflow-hidden bg-[#0a0002] font-sans select-none text-white',
        className
      )}
    >
      {/* Top Event Broadcast Header (Luxury Gold & Deep Maroon) */}
      <header className="w-full bg-gradient-to-r from-[#1c0205] via-[#2d050a] to-[#1c0205] border-b-2 border-[#D4AF37]/40 px-4 sm:px-6 py-2.5 flex items-center justify-between z-30 shrink-0 shadow-[0_4px_25px_rgba(0,0,0,0.8)] backdrop-blur-md">
        {/* Brand & Event Title */}
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full overflow-hidden border-2 border-[#D4AF37] bg-white/10 shrink-0 flex items-center justify-center p-1 shadow-[0_0_12px_rgba(212,175,55,0.4)]">
            <img
              src="/logo2.png"
              alt="Dhanlakshmi Logo"
              className="w-full h-full object-contain"
              referrerPolicy="no-referrer"
            />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs sm:text-sm font-black tracking-widest uppercase text-transparent bg-clip-text bg-gradient-to-r from-[#FFFDD0] via-[#F5D77F] to-[#D4AF37]">
                {eventTitle}
              </span>
            </div>
            {scopeName && (
              <div className="flex items-center gap-1.5">
                <Trophy className="w-3 h-3 text-[#F5D77F]" />
                <span className="text-[10px] sm:text-xs font-bold text-[#F5D77F]">{scopeName}</span>
              </div>
            )}
          </div>
        </div>

        {/* Live Broadcast & Connection Indicators */}
        <div className="flex items-center gap-3 sm:gap-4 text-xs font-semibold">
          {/* Socket Indicator */}
          <div className="flex items-center gap-1.5 text-[#FAF0D7]/80">
            <span
              className={cn(
                'w-2 h-2 rounded-full',
                isSocketConnected ? 'bg-emerald-400 animate-pulse' : 'bg-rose-500'
              )}
            />
            <span className="hidden sm:inline">
              {isSocketConnected ? 'Realtime Connected' : 'Reconnecting...'}
            </span>
          </div>

          {/* Audio Indicator */}
          <div className="flex items-center gap-1 text-[#FAF0D7]/80">
            {isAudioActive ? (
              <Volume2 className="w-3.5 h-3.5 text-[#F5D77F]" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-neutral-500" />
            )}
            <span className="hidden md:inline">
              {isAudioActive ? 'Sound ON' : 'Muted'}
            </span>
          </div>

          {/* LIVE Pill */}
          <div className="flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-gradient-to-r from-red-600 to-red-700 text-white font-black text-[11px] uppercase tracking-widest shadow-md border border-[#F5D77F]/40 animate-pulse">
            <Radio className="w-3 h-3" />
            <span>LIVE</span>
          </div>
        </div>
      </header>

      {/* Main Broadcast Stage Container */}
      <main className="flex-1 relative overflow-hidden flex flex-row">
        {children}
      </main>
    </div>
  );
};
