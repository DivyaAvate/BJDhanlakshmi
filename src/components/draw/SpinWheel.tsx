import React, { useState, useEffect, useRef } from 'react';
import { PlayCircle, RotateCw } from 'lucide-react';
import LoanNumberSlotMachine from './LoanNumberSlotMachine';
import { maskLoanNumber } from '../../utils/maskLoanNumber';

export interface WheelSegment {
  id: string;
  couponId: string;
  customerName: string;
  shopName?: string;
  loanNumber?: string | null;
  color: string;
  label?: string;
}

export interface SpinWheelProps {
  segments?: WheelSegment[];
  winningIndex?: number;
  isSpinning?: boolean;
  onSpinEnd?: (winner: WheelSegment) => void;
  prizeName?: string;
  size?: number;
  spinDurationMs?: number;
  // Backward compatibility props:
  prizes?: any[];

  // Manual Trigger & Button Props:
  showSpinButton?: boolean;
  onSpinClick?: () => void | Promise<void>;
  disabled?: boolean;
  spinButtonLabel?: string;
  spinningButtonLabel?: string;
  isPreparing?: boolean;
  preparingText?: string;
  hideWinnerCallout?: boolean;

  // Slot-Machine Loan Number Display Props:
  showSlotMachine?: boolean;
  winningLoanNumber?: string | null;
  candidateLoanNumbers?: string[];
  winnerCustomerName?: string | null;
  slotMachineIdleMessage?: string;

  // Visual Styling Variant
  variant?: 'broadcast' | 'controlRoom' | 'default';
}

const DEFAULT_SEGMENTS: WheelSegment[] = [
  { id: '1', couponId: 'LUCKY-01', customerName: 'Dhanlakshmi', color: '#b91c1c' },
  { id: '2', couponId: 'LUCKY-02', customerName: 'Dhanlakshmi', color: '#1d4ed8' },
  { id: '3', couponId: 'LUCKY-03', customerName: 'Dhanlakshmi', color: '#b45309' },
  { id: '4', couponId: 'LUCKY-04', customerName: 'Dhanlakshmi', color: '#047857' },
  { id: '5', couponId: 'LUCKY-05', customerName: 'Dhanlakshmi', color: '#6d28d9' },
  { id: '6', couponId: 'LUCKY-06', customerName: 'Dhanlakshmi', color: '#c2410c' },
  { id: '7', couponId: 'LUCKY-07', customerName: 'Dhanlakshmi', color: '#0f766e' },
  { id: '8', couponId: 'LUCKY-08', customerName: 'Dhanlakshmi', color: '#be185d' },
];

export default function SpinWheel({
  segments: propSegments,
  winningIndex = 0,
  isSpinning = false,
  onSpinEnd,
  prizeName,
  size = 500,
  spinDurationMs = 25000,
  prizes,
  showSpinButton = false,
  onSpinClick,
  disabled = false,
  spinButtonLabel = 'SPIN TO REVEAL WINNER',
  spinningButtonLabel = 'REVEALING WINNER...',
  isPreparing = false,
  preparingText = 'PREPARING DRAW...',
  hideWinnerCallout = false,
  showSlotMachine = true,
  winningLoanNumber: propWinningLoanNumber,
  candidateLoanNumbers: propCandidateLoanNumbers,
  winnerCustomerName: propWinnerCustomerName,
  slotMachineIdleMessage = 'READY FOR THE REVEAL',
  variant = 'default',
}: SpinWheelProps) {
  // Normalize segments (supports new WheelSegment[] or legacy prizes prop)
  const segments: WheelSegment[] = (propSegments && propSegments.length > 0)
    ? propSegments
    : (prizes && prizes.length > 0)
      ? prizes.map((p, i) => ({
          id: p.id || String(i),
          couponId: p.id || `P-${i + 1}`,
          customerName: p.name || 'Prize',
          color: p.color || (i % 2 === 0 ? '#b91c1c' : '#1d4ed8')
        }))
      : DEFAULT_SEGMENTS;

  const [rotationAngle, setRotationAngle] = useState(0);
  const [internalSpinning, setInternalSpinning] = useState(false);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [hasLanded, setHasLanded] = useState(false);

  const durationMs = typeof spinDurationMs === 'number' && spinDurationMs > 0 ? spinDurationMs : 25000;
  const durationSec = (durationMs / 1000).toFixed(1);

  const [countdownSeconds, setCountdownSeconds] = useState<number>(Math.ceil(durationMs / 1000));

  const rotationRef = useRef<number>(0);
  const spinTimerRef = useRef<any>(null);
  const countdownIntervalRef = useRef<any>(null);
  const rafRef = useRef<any>(null);
  const prevSpinningRef = useRef<boolean>(false);
  const onSpinEndRef = useRef(onSpinEnd);
  const segmentsRef = useRef(segments);

  onSpinEndRef.current = onSpinEnd;
  segmentsRef.current = segments;

  const numSlices = segments.length;
  const sliceAngle = 360 / numSlices;

  // Reset landed state when changing target winner or prize before spinning
  useEffect(() => {
    if (!isSpinning) {
      setHasLanded(false);
      setInternalSpinning(false);
      setIsTransitioning(false);
      setCountdownSeconds(Math.ceil(durationMs / 1000));
    }
  }, [winningIndex, prizeName, propSegments, isSpinning, durationMs]);

  // Trigger spin when isSpinning switches to true
  useEffect(() => {
    if (isSpinning && !prevSpinningRef.current) {
      setHasLanded(false);
      setInternalSpinning(true);

      const targetIdx = Math.max(0, Math.min(winningIndex ?? 0, segments.length - 1));
      
      // Top pointer is at 12 o'clock (0 degrees).
      // Center of winning slice is at: targetIdx * sliceAngle + sliceAngle / 2.
      // Rotating clockwise by (360 - winningSliceCenter) brings it to 0 degrees.
      const winningSliceCenter = targetIdx * sliceAngle + sliceAngle / 2;
      const targetOffset = 360 - winningSliceCenter;
      
      // For a professional 25-second spin, use high revolution count (~40 full turns)
      // to create an exciting fast start and a prolonged dramatic deceleration that
      // naturally settles directly onto the winning slice.
      const fullRevolutions = Math.max(10, Math.round((durationMs / 1000) * 1.6));
      const extraSpins = 360 * fullRevolutions;
      const currentRot = rotationRef.current;
      const delta = ((targetOffset - (currentRot % 360)) + 360) % 360;
      const finalRotation = currentRot + extraSpins + delta;

      rotationRef.current = finalRotation;

      if (spinTimerRef.current) {
        clearTimeout(spinTimerRef.current);
        spinTimerRef.current = null;
      }
      if (countdownIntervalRef.current) {
        clearInterval(countdownIntervalRef.current);
        countdownIntervalRef.current = null;
      }
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }

      // Initialize real-time countdown timer
      const startTime = Date.now();
      const initialSec = Math.ceil(durationMs / 1000);
      setCountdownSeconds(initialSec);

      countdownIntervalRef.current = setInterval(() => {
        const elapsed = Date.now() - startTime;
        const remaining = Math.max(0, Math.ceil((durationMs - elapsed) / 1000));
        setCountdownSeconds(remaining);
      }, 250);

      // Use requestAnimationFrame so the browser paints the starting frame before starting transition
      rafRef.current = requestAnimationFrame(() => {
        setIsTransitioning(true);
        setRotationAngle(finalRotation);
      });

      // Duration matches exactly the CSS transition (e.g. 25,000 ms)
      spinTimerRef.current = setTimeout(() => {
        if (countdownIntervalRef.current) {
          clearInterval(countdownIntervalRef.current);
          countdownIntervalRef.current = null;
        }
        setCountdownSeconds(0);
        setIsTransitioning(false);
        setInternalSpinning(false);
        setHasLanded(true);
        const winningSeg = segmentsRef.current[targetIdx];
        if (winningSeg && onSpinEndRef.current) {
          onSpinEndRef.current(winningSeg);
        }
        spinTimerRef.current = null;
      }, durationMs);
    } else if (!isSpinning && prevSpinningRef.current) {
      if (spinTimerRef.current) {
        clearTimeout(spinTimerRef.current);
        spinTimerRef.current = null;
      }
      if (countdownIntervalRef.current) {
        clearInterval(countdownIntervalRef.current);
        countdownIntervalRef.current = null;
      }
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      setInternalSpinning(false);
      setIsTransitioning(false);
      setCountdownSeconds(Math.ceil(durationMs / 1000));
    }

    prevSpinningRef.current = isSpinning;

    return () => {
      if (spinTimerRef.current) {
        clearTimeout(spinTimerRef.current);
        spinTimerRef.current = null;
      }
      if (countdownIntervalRef.current) {
        clearInterval(countdownIntervalRef.current);
        countdownIntervalRef.current = null;
      }
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [isSpinning, winningIndex, sliceAngle, segments.length, durationMs]);

  // Clean up timers on component unmount
  useEffect(() => {
    return () => {
      if (spinTimerRef.current) {
        clearTimeout(spinTimerRef.current);
        spinTimerRef.current = null;
      }
      if (countdownIntervalRef.current) {
        clearInterval(countdownIntervalRef.current);
        countdownIntervalRef.current = null;
      }
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, []);

  // SVG dimensions
  const center = 250;
  const radius = 226;

  // Generate SVG path for a circular pie sector
  const getSectorPath = (index: number) => {
    // 0 deg is at 12 o'clock (-90 in Cartesian)
    const startDeg = index * sliceAngle;
    const endDeg = (index + 1) * sliceAngle;
    const startRad = (startDeg - 90) * (Math.PI / 180);
    const endRad = (endDeg - 90) * (Math.PI / 180);

    const x1 = center + radius * Math.cos(startRad);
    const y1 = center + radius * Math.sin(startRad);
    const x2 = center + radius * Math.cos(endRad);
    const y2 = center + radius * Math.sin(endRad);

    const largeArc = sliceAngle > 180 ? 1 : 0;
    return `M ${center} ${center} L ${x1.toFixed(3)} ${y1.toFixed(3)} A ${radius} ${radius} 0 ${largeArc} 1 ${x2.toFixed(3)} ${y2.toFixed(3)} Z`;
  };

  const targetIdx = Math.max(0, Math.min(winningIndex ?? 0, segments.length - 1));
  const activeWinner = hasLanded ? segments[targetIdx] : null;

  const effectiveWinningLoanNumber = propWinningLoanNumber !== undefined
    ? propWinningLoanNumber
    : (segments[targetIdx]?.loanNumber || null);

  const effectiveCandidateLoanNumbers = propCandidateLoanNumbers && propCandidateLoanNumbers.length > 0
    ? propCandidateLoanNumbers
    : segments.map(s => s.loanNumber).filter((num): num is string => Boolean(num));

  const effectiveWinnerCustomerName = propWinnerCustomerName !== undefined
    ? propWinnerCustomerName
    : (segments[targetIdx]?.customerName || null);

  const handleSpinButtonClick = async () => {
    if (disabled || internalSpinning || isPreparing) return;
    if (onSpinClick) {
      try {
        await onSpinClick();
      } catch (err) {
        console.error('Error in onSpinClick:', err);
      }
    }
  };

  return (
    <div className="flex flex-col items-center select-none pt-7 sm:pt-8 relative w-full overflow-visible">
      {/* Main Container */}
      <div 
        className="relative"
        style={{ width: `${size}px`, height: `${size}px`, maxWidth: '85vw', maxHeight: '85vw' }}
      >
        {/* Outer Circular Frame */}
        {variant === 'broadcast' ? (
          <div className="absolute inset-[-14px] rounded-full border-2 border-[#D4AF37]/80 bg-gradient-to-b from-[#220307] via-[#100103] to-[#080002] shadow-[0_0_40px_rgba(212,175,55,0.35)] flex items-center justify-center">
            {/* 24 Sleek Faceted Champagne Studs with Gentle Golden Luminescence */}
            {Array.from({ length: 24 }).map((_, i) => (
              <div
                key={i}
                className="absolute w-2.5 h-2.5 rounded-full transition-all"
                style={{
                  backgroundColor: internalSpinning ? (i % 2 === 0 ? '#FFE082' : '#F5D77F') : '#F5D77F',
                  boxShadow: internalSpinning
                    ? '0 0 8px rgba(255,224,130,0.9)'
                    : '0 0 5px rgba(212,175,55,0.4)',
                  transform: `rotate(${i * 15}deg) translateY(-${size / 2 + 6}px)`,
                  opacity: internalSpinning ? (i % 3 === 0 ? 1 : 0.8) : 0.9,
                }}
              />
            ))}
          </div>
        ) : (
          <div className="absolute inset-[-14px] rounded-full border-4 border-[#3a200a] bg-[#140802] shadow-[0_0_50px_rgba(212,175,55,0.4)] flex items-center justify-center">
            {Array.from({ length: 24 }).map((_, i) => (
              <div
                key={i}
                className={`absolute w-3.5 h-3.5 rounded-full shadow-md transition-all ${
                  internalSpinning ? 'animate-ping' : ''
                }`}
                style={{
                  backgroundColor: i % 2 === 0 ? '#fde047' : '#ef4444',
                  boxShadow: i % 2 === 0 ? '0 0 10px #fde047' : '0 0 10px #ef4444',
                  transform: `rotate(${i * 15}deg) translateY(-${size / 2 + 5}px)`,
                  animationDuration: '0.6s',
                  animationDelay: `${i * 0.04}s`,
                }}
              />
            ))}
          </div>
        )}

        {/* Top Pointer (Arrow at 12 o'clock) */}
        {variant === 'broadcast' ? (
          <div className="absolute -top-6 sm:-top-7 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center pointer-events-none">
            {/* Sculpted Metallic Gold Arrow Needle */}
            <div
              className={`w-0 h-0 border-l-[13px] border-l-transparent border-r-[13px] border-r-transparent border-t-[28px] border-t-[#F5D77F] drop-shadow-[0_4px_8px_rgba(0,0,0,0.85)] filter transition-transform ${
                internalSpinning ? 'animate-[bounce_0.25s_infinite]' : ''
              }`}
            />
            {/* Polished Ruby & Gold Pivot Stud */}
            <div className="w-3.5 h-3.5 rounded-full bg-gradient-to-br from-[#FFE082] via-[#C79A3B] to-[#785412] border-2 border-white shadow-lg -mt-5" />
          </div>
        ) : (
          <div className="absolute -top-7 sm:-top-8 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center pointer-events-none">
            <div className="px-2 py-0.5 rounded-full bg-neutral-900/90 border border-amber-400/60 text-[9px] font-black uppercase tracking-wider text-amber-300 shadow-md mb-0.5 flex items-center gap-1">
              <span>↷</span>
              <span>Spin</span>
            </div>
            <div
              className={`w-0 h-0 border-l-[14px] border-l-transparent border-r-[14px] border-r-transparent border-t-[26px] drop-shadow-[0_4px_6px_rgba(0,0,0,0.6)] filter transition-transform ${
                internalSpinning ? 'animate-[bounce_0.25s_infinite]' : ''
              }`}
              style={{
                borderTopColor: '#dc2626',
              }}
            />
            <div className="w-3.5 h-3.5 rounded-full bg-amber-400 border-2 border-white shadow-md -mt-5"></div>
          </div>
        )}

        {/* The Rotating Wheel */}
        <div 
          className="w-full h-full rounded-full overflow-hidden relative border-4 border-[#C79A3B] shadow-[inset_0_0_50px_rgba(0,0,0,0.7)]"
          style={{
            transform: `rotate(${rotationAngle}deg)`,
            transition: isTransitioning ? `transform ${durationSec}s cubic-bezier(0.12, 0.8, 0.2, 1)` : 'none',
            filter: internalSpinning ? 'blur(0.8px)' : 'none',
          }}
        >
          <svg viewBox="0 0 500 500" className="w-full h-full">
            <defs>
              <radialGradient id="wheelCenterShine" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="rgba(255,255,255,0.4)" />
                <stop offset="60%" stopColor="rgba(255,255,255,0)" />
                <stop offset="100%" stopColor="rgba(0,0,0,0.5)" />
              </radialGradient>
              <linearGradient id="goldRim" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#fae084" />
                <stop offset="50%" stopColor="#c79a3b" />
                <stop offset="100%" stopColor="#8c6014" />
              </linearGradient>
            </defs>

            {/* Slices */}
            {segments.map((segment, i) => {
              const isWinnerSegment = hasLanded && i === winningIndex;
              const midAngle = i * sliceAngle + sliceAngle / 2;

              // Abbreviate name to fit comfortably on slice
              const rawName = segment.customerName || '';
              // Segments show the MASKED loan number (server already masks; masking again is a no-op).
              // Placeholder segments without a loan number fall back to their label.
              const segmentLabel = segment.loanNumber && String(segment.loanNumber).trim()
                ? maskLoanNumber(segment.loanNumber)
                : segment.couponId;
              const displayName = rawName.length > 14 ? rawName.slice(0, 12) + '..' : rawName;

              return (
                <g key={segment.id || i}>
                  <path 
                    d={getSectorPath(i)}
                    fill={segment.color}
                    stroke={isWinnerSegment ? '#fde047' : 'rgba(255,255,255,0.3)'}
                    strokeWidth={isWinnerSegment ? '4' : '1.5'}
                    className={isWinnerSegment ? 'filter drop-shadow-[0_0_15px_#fde047]' : ''}
                  />

                  {/* Slice Text Content - radiating outward */}
                  <g transform={`rotate(${midAngle}, ${center}, ${center})`}>
                    <g transform={`translate(${center}, 115) rotate(-90)`}>
                      <text 
                        x="0" 
                        y="-4" 
                        textAnchor="middle" 
                        fill="#ffffff" 
                        fontWeight="900" 
                        fontSize="13"
                        letterSpacing="0.05em"
                        style={{ textShadow: '0 2px 4px rgba(0,0,0,0.9)' }}
                      >
                        {segmentLabel}
                      </text>
                      <text 
                        x="0" 
                        y="13" 
                        textAnchor="middle" 
                        fill="#fef08a" 
                        fontWeight="700" 
                        fontSize="10"
                        letterSpacing="0.02em"
                        style={{ textShadow: '0 1px 3px rgba(0,0,0,0.9)' }}
                      >
                        {displayName}
                      </text>
                    </g>
                  </g>
                </g>
              );
            })}

            {/* 3D Lighting and Shadow Overlay */}
            <circle cx={center} cy={center} r={radius} fill="url(#wheelCenterShine)" pointerEvents="none" />
          </svg>

          {/* Center Medallion (Official BJ Dhanlakshmi Logo) */}
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-gradient-to-br from-[#ffec99] via-[#C79A3B] to-[#7c5415] border-4 border-white shadow-[0_0_25px_rgba(0,0,0,0.85)] z-20 flex items-center justify-center pointer-events-none select-none">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-white border-2 border-[#C79A3B] flex items-center justify-center p-1.5 shadow-[inset_0_2px_4px_rgba(0,0,0,0.2)] overflow-hidden">
              <img
                src="/logo_dhanlakshmi_transparent.png"
                alt="BJ Dhanlakshmi Mahaevents"
                className="w-full h-full object-contain filter drop-shadow-xs"
                referrerPolicy="no-referrer"
              />
            </div>
          </div>
        </div>
      </div>

      {/* 25-Second Countdown Status Badge during animation */}
      {internalSpinning && (
        <div 
          id="wheel-countdown-badge"
          className="mt-8 sm:mt-9 px-4 py-1.5 bg-black/85 border border-[#C79A3B] rounded-full text-amber-300 font-black text-xs sm:text-sm tracking-widest shadow-[0_0_15px_rgba(212,175,55,0.4)] animate-pulse flex items-center gap-2 z-20"
        >
          <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
          <span>Revealing winner in {countdownSeconds}s</span>
        </div>
      )}

      {/* Compact Gold Action Button Centered Directly Below the Wheel */}
      {showSpinButton && (
        <div className={`${internalSpinning ? 'mt-3 sm:mt-4' : 'mt-10 sm:mt-11'} flex flex-col items-center justify-center z-20 w-full px-4`}>
          <button
            id="wheel-spin-button"
            type="button"
            onClick={handleSpinButtonClick}
            disabled={disabled || internalSpinning || isPreparing}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 sm:gap-2.5 bg-gradient-to-r from-[#C79A3B] via-[#E5B54F] to-[#C79A3B] hover:brightness-110 active:scale-95 text-[#071426] font-extrabold px-5 sm:px-7 py-2.5 sm:py-3 rounded-full text-xs sm:text-sm shadow-[0_4px_18px_rgba(199,154,59,0.35)] transition-all hover:scale-[1.03] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer uppercase tracking-wider border border-[#fff3cd] whitespace-nowrap"
          >
            {internalSpinning ? (
              <>
                <RotateCw className="w-4 h-4 sm:w-4.5 sm:h-4.5 text-[#071426] animate-spin shrink-0" />
                <span className="leading-none">{spinningButtonLabel || 'REVEALING WINNER...'}</span>
              </>
            ) : isPreparing ? (
              <>
                <RotateCw className="w-4 h-4 sm:w-4.5 sm:h-4.5 text-[#071426] animate-spin shrink-0" />
                <span className="leading-none">{preparingText || 'PREPARING DRAW...'}</span>
              </>
            ) : (
              <>
                <PlayCircle className="w-4 h-4 sm:w-4.5 sm:h-4.5 text-[#071426] shrink-0" />
                <span className="leading-none">{spinButtonLabel || 'SPIN TO REVEAL WINNER'}</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* 3. Slot-Machine Loan Number Display - Positioned Strictly Below Wheel and Spin Button */}
      {showSlotMachine && (
        <div className="w-full max-w-lg mt-4 sm:mt-5 px-2 sm:px-4 z-20">
          <LoanNumberSlotMachine
            winningLoanNumber={effectiveWinningLoanNumber}
            candidateLoanNumbers={effectiveCandidateLoanNumbers}
            isSpinning={internalSpinning || isSpinning}
            spinDurationMs={durationMs}
            hasLanded={hasLanded}
            winnerCustomerName={effectiveWinnerCustomerName}
            idleMessage={slotMachineIdleMessage}
            variant={variant === 'broadcast' ? 'broadcast' : 'default'}
          />
        </div>
      )}

      {/* Real-time Status or Winner Callout (only in default/controlRoom mode) */}
      {hasLanded && activeWinner && !hideWinnerCallout && variant !== 'broadcast' && (
        <div className="mt-6 px-6 py-3 bg-gradient-to-r from-emerald-600 to-emerald-700 border-2 border-emerald-300 rounded-2xl text-white font-black shadow-[0_0_25px_rgba(16,185,129,0.5)] animate-in zoom-in duration-500 flex flex-col items-center text-center max-w-md w-full">
          <span className="text-xs uppercase tracking-widest text-emerald-200">Winner Selected!</span>
          <span className="text-xl tracking-wide text-yellow-300 mt-0.5">{activeWinner.customerName}</span>
          <div className="flex flex-wrap items-center justify-center gap-2 mt-1.5 text-xs font-mono font-bold">
            <span className="bg-black/30 px-2.5 py-0.5 rounded border border-white/20 text-white">
              Coupon: {activeWinner.couponId}
            </span>
            <span className="bg-amber-400/20 px-2.5 py-0.5 rounded border border-amber-300/40 text-amber-200">
              {activeWinner.loanNumber && String(activeWinner.loanNumber).trim()
                ? `Loan No: ${String(activeWinner.loanNumber).trim()}`
                : 'Loan No: Not Available'}
            </span>
          </div>
          {prizeName && (
            <span className="text-xs text-emerald-100 font-semibold mt-1">
              Won: {prizeName}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
