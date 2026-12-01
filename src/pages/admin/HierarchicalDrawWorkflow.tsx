import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Award,
  Trophy,
  ShieldCheck,
  CheckCircle2,
  Lock,
  Play,
  RotateCw,
  LogOut,
  ChevronRight,
  ArrowRight,
  Sparkles,
  MapPin,
  Gift,
  Ticket,
  Users,
  AlertCircle,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  RefreshCw
} from 'lucide-react';
import SpinWheel, { WheelSegment } from '../../components/draw/SpinWheel';
import Confetti from '../../components/draw/Confetti';
import { resolvePrizeImage } from '../LiveScreen';

export type DrawLevel = 'BSM' | 'ASM' | 'RSM' | 'ZSM';

export interface WorkflowOperator {
  id: number;
  role: 'BSM' | 'ASM' | 'RSM' | 'ZSM' | 'ADMIN';
  name: string;
  fullName: string;
  phone: string;
  zsmId: number;
  allowedLevels: DrawLevel[];
  assignedLocationIds: number[];
}

export interface LocationItem {
  location_id: number;
  location_name: string;
  bsm_id: number | null;
  bsm_name: string | null;
  customer_assigned_coupons: number;
  min_coupons_required: number;
  meets_threshold: boolean;
  condition_name: string;
  total_gifts: number;
  is_completed: boolean;
  is_eligible: boolean;
  completed_at?: string | null;
  batch_id?: string | null;
  winners_count?: number;
}

export interface ScopeItem {
  scope_id: number;
  scope_name: string;
  total_gifts: number;
  prize_name: string;
  is_completed: boolean;
  completed_at?: string | null;
  batch_id?: string | null;
}

export interface WorkflowStatus {
  success: boolean;
  zsmId: number;
  currentActiveLevel: DrawLevel;
  allLevelsCompleted: boolean;
  bsm: {
    isCompleted: boolean;
    totalEligible: number;
    completedCount: number;
    pendingLocations: LocationItem[];
    completedLocations: LocationItem[];
    allLocations: LocationItem[];
  };
  asm: {
    isCompleted: boolean;
    canAdvance: boolean;
    lockReason: string | null;
    scopes: ScopeItem[];
    pendingScopes: ScopeItem[];
  };
  rsm: {
    isCompleted: boolean;
    canAdvance: boolean;
    lockReason: string | null;
    scopes: ScopeItem[];
    pendingScopes: ScopeItem[];
  };
  zsm: {
    isCompleted: boolean;
    canAdvance: boolean;
    lockReason: string | null;
    completedBatch: any | null;
  };
}

export interface HierarchicalDrawWorkflowProps {
  onSwitchToLegacy?: () => void;
}

export default function HierarchicalDrawWorkflow({ onSwitchToLegacy }: HierarchicalDrawWorkflowProps) {
  // --- AUTHENTICATION STATE ---
  const [operator, setOperator] = useState<WorkflowOperator | null>(() => {
    try {
      const saved = sessionStorage.getItem('workflow_operator') || localStorage.getItem('workflow_operator');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [passcodeInput, setPasscodeInput] = useState<string>('');
  const [mobileInput, setMobileInput] = useState<string>('');
  const [authError, setAuthError] = useState<string>('');
  const [authLoading, setAuthLoading] = useState<boolean>(false);

  // --- WORKFLOW DATA STATE ---
  const [activeLevel, setActiveLevel] = useState<DrawLevel>('BSM');
  const [status, setStatus] = useState<WorkflowStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string>('');

  // --- SELECTION STATE ---
  const [selectedLocationId, setSelectedLocationId] = useState<number | null>(null);
  const [selectedScopeId, setSelectedScopeId] = useState<number | null>(null);

  // --- LIVE DRAW VIEW STATE ---
  const [isLivePresentation, setIsLivePresentation] = useState<boolean>(false);
  const [isExecutingDraw, setIsExecutingDraw] = useState<boolean>(false);
  const [drawResult, setDrawResult] = useState<any | null>(null);

  // --- WHEEL STATE ---
  const [wheelSegments, setWheelSegments] = useState<WheelSegment[]>([]);
  const [winningIndex, setWinningIndex] = useState<number>(0);
  const [isSpinning, setIsSpinning] = useState<boolean>(false);
  const [hasLanded, setHasLanded] = useState<boolean>(false);
  const [showConfetti, setShowConfetti] = useState<boolean>(false);

  // Audio & Fullscreen
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const tickAudioRef = useRef<HTMLAudioElement | null>(null);
  const winAudioRef = useRef<HTMLAudioElement | null>(null);

  // Sound effects helper
  const playSound = useCallback((type: 'tick' | 'win') => {
    if (isMuted) return;
    try {
      if (type === 'win') {
        if (!winAudioRef.current) winAudioRef.current = new Audio('/sounds/win.mp3');
        winAudioRef.current.currentTime = 0;
        winAudioRef.current.play().catch(() => {});
      } else if (type === 'tick') {
        if (!tickAudioRef.current) tickAudioRef.current = new Audio('/sounds/tick.mp3');
        tickAudioRef.current.currentTime = 0;
        tickAudioRef.current.play().catch(() => {});
      }
    } catch {
      // Audio autoplay policy fallback
    }
  }, [isMuted]);

  // Fullscreen toggle
  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else if (document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  // --- FETCH WORKFLOW STATUS ---
  const fetchStatus = useCallback(async (currentOp = operator) => {
    try {
      setStatusLoading(true);
      const zsmId = currentOp?.zsmId || 472;
      const opId = currentOp?.id;
      const opRole = currentOp?.role;

      let url = `/api/draw/workflow/status?zsmId=${zsmId}`;
      if (opId) url += `&operatorId=${opId}`;
      if (opRole) url += `&role=${opRole}`;

      const res = await fetch(url);
      const data: WorkflowStatus = await res.json();
      if (data.success) {
        setStatus(data);

        // Auto-synchronize active level if current level is complete
        if (currentOp?.role === 'ADMIN') {
          setActiveLevel(data.currentActiveLevel);
        } else if (currentOp?.role && ['BSM', 'ASM', 'RSM', 'ZSM'].includes(currentOp.role)) {
          setActiveLevel(currentOp.role as DrawLevel);
        }

        // Auto-select first pending location/scope if none selected
        if (data.bsm?.pendingLocations?.length > 0 && !selectedLocationId) {
          setSelectedLocationId(data.bsm.pendingLocations[0].location_id);
        }
      } else {
        setErrorMessage('Failed to load hierarchical workflow status.');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Network error fetching workflow status.');
    } finally {
      setStatusLoading(false);
    }
  }, [operator, selectedLocationId]);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  // --- HANDLE OPERATOR AUTHENTICATION ---
  const handleAuthenticate = async (e?: React.FormEvent, directPasscode?: string, directMobile?: string) => {
    if (e) e.preventDefault();
    setAuthLoading(true);
    setAuthError('');

    const code = directPasscode || passcodeInput;
    const mob = directMobile || mobileInput;

    try {
      const res = await fetch('/api/draw/workflow/authenticate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: code, mobile: mob })
      });
      const data = await res.json();

      if (data.success && data.operator) {
        setOperator(data.operator);
        sessionStorage.setItem('workflow_operator', JSON.stringify(data.operator));
        localStorage.setItem('workflow_operator', JSON.stringify(data.operator));
        if (data.token) {
          sessionStorage.setItem('admin_token', data.token);
          localStorage.setItem('admin_token', data.token);
        }
        setPasscodeInput('');
        setMobileInput('');
        fetchStatus(data.operator);
      } else {
        setAuthError(data.message || 'Invalid passcode or hierarchy credentials.');
      }
    } catch (err: any) {
      setAuthError(err.message || 'Network error during authentication.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    setOperator(null);
    sessionStorage.removeItem('workflow_operator');
    localStorage.removeItem('workflow_operator');
    sessionStorage.removeItem('admin_token');
    setIsLivePresentation(false);
    setDrawResult(null);
  };

  // --- START LOCATION DRAW (BSM LEVEL) ---
  const handleStartBsmDraw = async () => {
    if (!selectedLocationId || !operator) return;

    setIsExecutingDraw(true);
    setErrorMessage('');

    try {
      const res = await fetch('/api/draw/workflow/execute-draw', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          operator,
          drawLevel: 'BSM',
          scopeId: selectedLocationId,
          zsmId: operator.zsmId || 472
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Failed to execute draw batch.');
      }

      setDrawResult(data);
      if (data.wheel_segments && data.wheel_segments.length > 0) {
        setWheelSegments(data.wheel_segments);
      }
      setWinningIndex(data.winning_index || 0);

      // Open live presentation view
      setIsLivePresentation(true);
      setHasLanded(false);
      setShowConfetti(false);

      // Auto-trigger 25s wheel spin
      setTimeout(() => {
        setIsSpinning(true);
        playSound('tick');
      }, 500);

    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to execute draw.');
    } finally {
      setIsExecutingDraw(false);
    }
  };

  // --- START ASM / RSM / ZSM DRAW ---
  const handleStartUpperDraw = async (level: DrawLevel, scopeId: number) => {
    if (!operator) return;

    setIsExecutingDraw(true);
    setErrorMessage('');

    try {
      const res = await fetch('/api/draw/workflow/execute-draw', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          operator,
          drawLevel: level,
          scopeId,
          zsmId: operator.zsmId || 472
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || `Failed to execute ${level} draw.`);
      }

      setDrawResult(data);
      if (data.wheel_segments && data.wheel_segments.length > 0) {
        setWheelSegments(data.wheel_segments);
      }
      setWinningIndex(data.winning_index || 0);

      setIsLivePresentation(true);
      setHasLanded(false);
      setShowConfetti(false);

      setTimeout(() => {
        setIsSpinning(true);
        playSound('tick');
      }, 500);

    } catch (err: any) {
      setErrorMessage(err.message || `Failed to execute ${level} draw.`);
    } finally {
      setIsExecutingDraw(false);
    }
  };

  // --- WHEEL SPIN END HANDLER ---
  const handleSpinEnd = () => {
    setIsSpinning(false);
    setHasLanded(true);
    setShowConfetti(true);
    playSound('win');
  };

  // --- NEXT DRAW HANDLER ---
  const handleNextDraw = () => {
    setIsLivePresentation(false);
    setHasLanded(false);
    setShowConfetti(false);
    setDrawResult(null);

    // Refresh workflow status so the completed location is excluded from dropdown
    fetchStatus();
  };

  // --- RENDER 1: PASSCODE AUTHENTICATION MODAL ---
  if (!operator) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#060d1a] via-[#0c1829] to-[#040810] text-white flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-gradient-to-b from-[#132238] to-[#0d1726] border border-[#f59e0b]/40 rounded-3xl p-8 shadow-2xl shadow-black/80 relative overflow-hidden backdrop-blur-md">
          {/* Decorative Gold Header Aura */}
          <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-[#f59e0b] via-[#fbbf24] to-[#f59e0b]" />

          <div className="text-center mb-6">
            <div className="inline-flex p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 mb-3 shadow-inner">
              <Trophy className="w-8 h-8 text-[#fbbf24] animate-pulse" />
            </div>
            <h1 className="text-2xl font-black tracking-wide text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-amber-400 to-amber-100">
              DHANLAKSHMI MAHAEVENTS
            </h1>
            <p className="text-xs uppercase tracking-widest text-amber-300/80 font-bold mt-1">
              Hierarchical Lucky Draw Portal
            </p>
          </div>

          <form onSubmit={(e) => handleAuthenticate(e)} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                Passcode / 4-Digit Hierarchy PIN
              </label>
              <div className="relative">
                <input
                  type="password"
                  value={passcodeInput}
                  onChange={(e) => setPasscodeInput(e.target.value)}
                  placeholder="Enter authorized PIN or Passcode"
                  className="w-full bg-[#0a121e] border border-amber-500/30 focus:border-amber-400 rounded-xl px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500/30 text-center tracking-widest font-mono text-lg transition-all"
                  autoFocus
                />
                <Lock className="w-4 h-4 text-amber-400/60 absolute right-4 top-3.5" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
                Operator Mobile Number (Optional for 2FA)
              </label>
              <input
                type="text"
                value={mobileInput}
                onChange={(e) => setMobileInput(e.target.value)}
                placeholder="10-digit mobile (optional)"
                className="w-full bg-[#0a121e] border border-slate-700 focus:border-amber-400 rounded-xl px-4 py-2.5 text-white placeholder-slate-600 focus:outline-none text-center font-mono text-sm transition-all"
              />
            </div>

            {authError && (
              <div className="p-3 bg-red-950/60 border border-red-500/40 rounded-xl text-red-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
                <span>{authError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={authLoading || !passcodeInput.trim()}
              className="w-full py-3.5 px-6 rounded-xl font-bold text-slate-900 bg-gradient-to-r from-amber-400 via-amber-300 to-amber-500 hover:from-amber-300 hover:to-amber-400 transition-all transform active:scale-[0.98] shadow-lg shadow-amber-500/20 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {authLoading ? (
                <>
                  <RotateCw className="w-4 h-4 animate-spin text-slate-900" />
                  <span>Verifying Credentials...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-5 h-5 text-slate-900" />
                  <span>AUTHENTICATE & ENTER DRAW</span>
                </>
              )}
            </button>
          </form>

          {/* Quick Demo Access Badges */}
          <div className="mt-6 pt-4 border-t border-slate-800 text-center">
            <span className="text-[11px] text-slate-400 block mb-2 font-medium">
              Authorized Test Operators (Click for Instant Access):
            </span>
            <div className="flex flex-wrap gap-2 justify-center">
              <button
                type="button"
                onClick={() => handleAuthenticate(undefined, '413401', '8888787242')}
                className="text-[11px] px-2.5 py-1 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 rounded-lg transition-colors"
              >
                BSM Vaijnath (Barshi 1)
              </button>
              <button
                type="button"
                onClick={() => handleAuthenticate(undefined, '415110', '9545038010')}
                className="text-[11px] px-2.5 py-1 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 rounded-lg transition-colors"
              >
                BSM Pankaj (Karad 2)
              </button>
              <button
                type="button"
                onClick={() => handleAuthenticate(undefined, 'START123')}
                className="text-[11px] px-2.5 py-1 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 rounded-lg transition-colors"
              >
                Super Admin (START123)
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Selected Location Record (BSM)
  const selectedLocation = status?.bsm?.pendingLocations?.find(
    (l) => l.location_id === selectedLocationId
  ) || status?.bsm?.pendingLocations?.[0] || null;

  // Selected Scope Record (ASM / RSM)
  const currentPendingScopes =
    activeLevel === 'ASM'
      ? status?.asm?.pendingScopes || []
      : activeLevel === 'RSM'
      ? status?.rsm?.pendingScopes || []
      : [];

  const selectedUpperScope = currentPendingScopes.find((s) => s.scope_id === selectedScopeId) || currentPendingScopes[0] || null;

  // --- RENDER 3: FULL-SCREEN LIVE DRAW PRESENTATION ---
  if (isLivePresentation && drawResult) {
    const featuredWinner = drawResult.featured_winner || drawResult.winners?.[0] || null;
    const allWinners = drawResult.winners || [];
    const prizeGroup = drawResult.grouped_by_prize?.[0] || null;
    const prizeName = prizeGroup?.prize_name || drawResult.prize_name || 'Official Prize';
    const prizeImage = resolvePrizeImage(prizeName);

    return (
      <div className="fixed inset-0 z-50 bg-[#040810] text-white flex flex-col overflow-hidden select-none">
        {/* Confetti Explosion upon Landing */}
        {showConfetti && <Confetti />}

        {/* Top Broadcast Status Bar */}
        <header className="h-16 px-6 bg-gradient-to-r from-[#0a1424] via-[#102038] to-[#0a1424] border-b border-amber-500/30 flex items-center justify-between shadow-lg">
          <div className="flex items-center gap-3">
            <span className="px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-amber-500 text-slate-950 shadow-md">
              {drawResult.draw_level} LEVEL DRAW
            </span>
            <div className="flex items-center gap-2 text-amber-200">
              <MapPin className="w-4 h-4 text-amber-400" />
              <span className="font-extrabold text-base tracking-wide">
                {drawResult.scope_name}
              </span>
            </div>
            <span className="text-xs text-slate-400 font-mono">
              (Batch: {drawResult.batch_id})
            </span>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsMuted(!isMuted)}
              className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 border border-slate-700"
              title={isMuted ? 'Unmute Sound' : 'Mute Sound'}
            >
              {isMuted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4 text-amber-400" />}
            </button>
            <button
              onClick={toggleFullscreen}
              className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 border border-slate-700"
              title="Toggle Fullscreen"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Central Stage: 3-Column Layout (Prize Showcase | Spin Wheel | Winner Showcase) */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 p-6 items-center overflow-y-auto">
          {/* Left Column: Prize Showcase */}
          <div className="lg:col-span-3 flex flex-col items-center justify-center p-6 bg-gradient-to-b from-[#0f1d33] to-[#0a1322] border border-amber-500/30 rounded-3xl shadow-xl">
            <span className="text-xs font-black uppercase tracking-widest text-amber-400 mb-2">
              APPLICABLE PRIZE
            </span>
            <div className="w-36 h-36 rounded-2xl bg-slate-900/80 border border-amber-500/40 p-2 flex items-center justify-center overflow-hidden shadow-inner my-2">
              <img
                src={prizeImage}
                alt={prizeName}
                className="w-full h-full object-contain filter drop-shadow-lg"
                onError={(e) => {
                  (e.target as any).src = '/images/prizes/gift.png';
                }}
              />
            </div>
            <h3 className="text-xl font-black text-center text-amber-200 mt-2">
              {prizeName}
            </h3>
            <div className="mt-2 px-3 py-1 bg-amber-500/10 border border-amber-500/30 rounded-full text-xs font-bold text-amber-300">
              Total Winners in Batch: {drawResult.total_winners_count}
            </div>
          </div>

          {/* Center Column: The Authoritative Spin Wheel */}
          <div className="lg:col-span-5 flex flex-col items-center justify-center py-2">
            <div className="relative">
              <SpinWheel
                segments={wheelSegments}
                winningIndex={winningIndex}
                isSpinning={isSpinning}
                onSpinEnd={handleSpinEnd}
                prizeName={prizeName}
                size={440}
                spinDurationMs={25000}
                variant="broadcast"
                showSlotMachine={true}
                winningLoanNumber={featuredWinner?.loan_number || featuredWinner?.coupon_id}
                winnerCustomerName={featuredWinner?.customer_name}
              />
            </div>
            <div className="mt-4 text-center">
              {isSpinning ? (
                <span className="text-sm font-bold text-amber-300 animate-pulse flex items-center justify-center gap-2">
                  <RotateCw className="w-4 h-4 animate-spin text-amber-400" />
                  DETERMINING LUCKY WINNER (25s Spin)...
                </span>
              ) : hasLanded ? (
                <span className="text-sm font-black text-emerald-400 flex items-center justify-center gap-1.5">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                  WINNER CONFIRMED & RECORDED ON DATABASE
                </span>
              ) : (
                <span className="text-sm text-slate-400">
                  Preparing Draw Wheel...
                </span>
              )}
            </div>
          </div>

          {/* Right Column: Revealed Winner Showcase */}
          <div className="lg:col-span-4 flex flex-col justify-center h-full">
            {hasLanded && featuredWinner ? (
              <div className="p-6 bg-gradient-to-b from-[#142640] via-[#0d1a2d] to-[#09111e] border-2 border-amber-400 rounded-3xl shadow-2xl relative overflow-hidden animate-fadeIn">
                <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500" />
                <div className="text-center mb-4">
                  <span className="inline-block px-3 py-1 bg-amber-400 text-slate-950 font-black text-xs uppercase tracking-widest rounded-full shadow mb-2">
                    WINNER DECLARED
                  </span>
                  <h2 className="text-2xl font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-amber-400 to-yellow-100">
                    {featuredWinner.customer_name || 'Dhanlakshmi Lucky Customer'}
                  </h2>
                </div>

                <div className="space-y-3 bg-slate-950/60 p-4 rounded-2xl border border-amber-500/20 font-mono text-sm">
                  <div className="flex justify-between items-center pb-2 border-b border-slate-800">
                    <span className="text-slate-400 text-xs uppercase tracking-wider">Coupon ID:</span>
                    <span className="font-bold text-amber-300 text-base">{featuredWinner.coupon_id}</span>
                  </div>
                  <div className="flex justify-between items-center pb-2 border-b border-slate-800">
                    <span className="text-slate-400 text-xs uppercase tracking-wider">Loan / App No:</span>
                    <span className="font-bold text-white text-base">{featuredWinner.loan_number || 'N/A'}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-400 text-xs uppercase tracking-wider">Retailer / Shop:</span>
                    <span className="font-semibold text-slate-300 text-xs truncate max-w-[180px]">{featuredWinner.shop_name || 'Dhanlakshmi Retailer'}</span>
                  </div>
                </div>

                {/* Multi-winner list if total winners > 1 */}
                {allWinners.length > 1 && (
                  <div className="mt-4 pt-3 border-t border-slate-800">
                    <div className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
                      All Declared Winners ({allWinners.length}):
                    </div>
                    <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                      {allWinners.map((w: any, idx: number) => (
                        <div key={idx} className="p-2 bg-slate-900/80 rounded-xl text-xs flex justify-between items-center border border-slate-800">
                          <span className="font-medium text-amber-200">#{idx + 1} {w.customer_name}</span>
                          <span className="font-mono text-slate-400">{w.coupon_id}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-8 bg-slate-900/40 border border-slate-800 rounded-3xl text-center text-slate-500">
                <Trophy className="w-12 h-12 text-slate-700 mx-auto mb-3 animate-pulse" />
                <h4 className="text-base font-bold text-slate-400">Awaiting Wheel Deceleration</h4>
                <p className="text-xs text-slate-500 mt-1">
                  The verified winner details will reveal immediately upon landing.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Bottom Action Footer with NEXT DRAW Button */}
        <footer className="h-20 px-8 bg-gradient-to-r from-[#0a1424] via-[#0d1c33] to-[#0a1424] border-t border-amber-500/30 flex items-center justify-between">
          <div className="text-xs text-slate-400 font-medium">
            Operator: <span className="font-bold text-amber-300">{operator.fullName} ({operator.role})</span>
          </div>

          <div>
            {hasLanded ? (
              <button
                onClick={handleNextDraw}
                className="px-8 py-3.5 rounded-2xl font-black text-slate-950 bg-gradient-to-r from-amber-400 via-amber-300 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-base shadow-xl shadow-amber-500/30 flex items-center gap-2 transform hover:scale-105 active:scale-95 transition-all"
              >
                <span>NEXT DRAW</span>
                <ArrowRight className="w-5 h-5" />
              </button>
            ) : (
              <div className="px-6 py-3 rounded-xl bg-slate-800/80 border border-slate-700 text-xs font-bold text-slate-400">
                Draw in progress... Please wait for wheel to complete
              </div>
            )}
          </div>
        </footer>
      </div>
    );
  }

  // --- RENDER 4: LEVEL COMPLETION SCREENS ---
  if (status?.allLevelsCompleted) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#060d1a] via-[#0c1829] to-[#040810] text-white flex items-center justify-center p-6">
        <div className="w-full max-w-2xl bg-gradient-to-b from-[#132238] to-[#0d1726] border-2 border-amber-400/60 rounded-3xl p-10 shadow-2xl text-center relative overflow-hidden">
          <div className="w-20 h-20 rounded-full bg-gradient-to-tr from-amber-500 to-yellow-300 text-slate-950 flex items-center justify-center mx-auto mb-6 shadow-xl shadow-amber-500/30">
            <Trophy className="w-10 h-10" />
          </div>
          <span className="px-4 py-1.5 bg-emerald-500/20 border border-emerald-500/40 rounded-full text-emerald-300 font-black text-xs uppercase tracking-widest">
            ALL LEVELS EXECUTED
          </span>
          <h1 className="text-3xl font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-amber-400 to-yellow-100 mt-4 mb-2">
            ALL DRAW LEVELS COMPLETED!
          </h1>
          <p className="text-slate-300 text-sm max-w-md mx-auto mb-8">
            All BSM locations, ASM Gold draws, RSM Platinum draws, and ZSM Diamond draws have been officially declared and recorded in the database.
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
            <div className="p-4 bg-slate-900/60 rounded-2xl border border-slate-800">
              <span className="block text-2xl font-black text-amber-400">{status.bsm.completedCount}</span>
              <span className="text-[11px] text-slate-400 uppercase font-bold">BSM Locations</span>
            </div>
            <div className="p-4 bg-slate-900/60 rounded-2xl border border-slate-800">
              <span className="block text-2xl font-black text-amber-400">{status.asm.scopes.length}</span>
              <span className="text-[11px] text-slate-400 uppercase font-bold">ASM Draws</span>
            </div>
            <div className="p-4 bg-slate-900/60 rounded-2xl border border-slate-800">
              <span className="block text-2xl font-black text-amber-400">{status.rsm.scopes.length}</span>
              <span className="text-[11px] text-slate-400 uppercase font-bold">RSM Draws</span>
            </div>
            <div className="p-4 bg-slate-900/60 rounded-2xl border border-slate-800">
              <span className="block text-2xl font-black text-amber-400">1</span>
              <span className="text-[11px] text-slate-400 uppercase font-bold">ZSM Draw</span>
            </div>
          </div>

          <div className="flex gap-4 justify-center">
            <button
              onClick={handleLogout}
              className="px-6 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-sm transition-all"
            >
              Log Out Operator
            </button>
            {onSwitchToLegacy && (
              <button
                onClick={onSwitchToLegacy}
                className="px-6 py-3 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 font-bold text-sm transition-all"
              >
                View Complete Batches History
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Check if BSM Level Completed and Operator is on BSM level
  if (activeLevel === 'BSM' && status?.bsm?.isCompleted) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#060d1a] via-[#0c1829] to-[#040810] text-white flex items-center justify-center p-6">
        <div className="w-full max-w-xl bg-gradient-to-b from-[#132238] to-[#0d1726] border-2 border-amber-400/60 rounded-3xl p-8 shadow-2xl text-center relative">
          <div className="w-16 h-16 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <h1 className="text-3xl font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-amber-400 to-yellow-100 mb-2">
            BSM LEVEL COMPLETED
          </h1>
          <p className="text-slate-300 text-sm max-w-md mx-auto mb-6">
            All eligible locations assigned for BSM scope have completed their draws and declared their allocated gifts.
          </p>

          <div className="p-4 bg-slate-900/60 rounded-2xl border border-slate-800 mb-6 flex justify-around">
            <div>
              <span className="block text-2xl font-black text-amber-400">{status.bsm.completedCount}</span>
              <span className="text-xs text-slate-400 uppercase font-bold">Locations Completed</span>
            </div>
            <div>
              <span className="block text-2xl font-black text-emerald-400">100%</span>
              <span className="text-xs text-slate-400 uppercase font-bold">BSM Completion</span>
            </div>
          </div>

          <div className="flex gap-4 justify-center">
            {operator.role === 'ADMIN' ? (
              <button
                onClick={() => setActiveLevel('ASM')}
                className="px-8 py-3.5 rounded-2xl font-black text-slate-950 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-sm shadow-lg shadow-amber-500/20 flex items-center gap-2"
              >
                <span>PROCEED TO ASM LEVEL</span>
                <ChevronRight className="w-5 h-5" />
              </button>
            ) : (
              <button
                onClick={handleLogout}
                className="px-6 py-3 rounded-xl bg-amber-500 text-slate-950 font-bold text-sm"
              >
                LOG OUT (NEXT LEVEL OPERATOR LOGIN)
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Check if ASM Level Completed and Operator is on ASM level
  if (activeLevel === 'ASM' && status?.asm?.isCompleted) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#060d1a] via-[#0c1829] to-[#040810] text-white flex items-center justify-center p-6">
        <div className="w-full max-w-xl bg-gradient-to-b from-[#132238] to-[#0d1726] border-2 border-amber-400/60 rounded-3xl p-8 shadow-2xl text-center">
          <div className="w-16 h-16 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <h1 className="text-3xl font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-amber-400 to-yellow-100 mb-2">
            ASM LEVEL COMPLETED
          </h1>
          <p className="text-slate-300 text-sm max-w-md mx-auto mb-6">
            All ASM Gold draws (Honda Activa) have been officially declared.
          </p>

          <div className="flex gap-4 justify-center">
            {operator.role === 'ADMIN' ? (
              <button
                onClick={() => setActiveLevel('RSM')}
                className="px-8 py-3.5 rounded-2xl font-black text-slate-950 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-sm shadow-lg shadow-amber-500/20 flex items-center gap-2"
              >
                <span>PROCEED TO RSM LEVEL</span>
                <ChevronRight className="w-5 h-5" />
              </button>
            ) : (
              <button
                onClick={handleLogout}
                className="px-6 py-3 rounded-xl bg-amber-500 text-slate-950 font-bold text-sm"
              >
                LOG OUT (NEXT LEVEL OPERATOR LOGIN)
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Check if RSM Level Completed and Operator is on RSM level
  if (activeLevel === 'RSM' && status?.rsm?.isCompleted) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#060d1a] via-[#0c1829] to-[#040810] text-white flex items-center justify-center p-6">
        <div className="w-full max-w-xl bg-gradient-to-b from-[#132238] to-[#0d1726] border-2 border-amber-400/60 rounded-3xl p-8 shadow-2xl text-center">
          <div className="w-16 h-16 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <h1 className="text-3xl font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-amber-400 to-yellow-100 mb-2">
            RSM LEVEL COMPLETED
          </h1>
          <p className="text-slate-300 text-sm max-w-md mx-auto mb-6">
            All RSM Platinum draws (Maruti Alto Car) have been officially declared.
          </p>

          <div className="flex gap-4 justify-center">
            {operator.role === 'ADMIN' ? (
              <button
                onClick={() => setActiveLevel('ZSM')}
                className="px-8 py-3.5 rounded-2xl font-black text-slate-950 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-sm shadow-lg shadow-amber-500/20 flex items-center gap-2"
              >
                <span>PROCEED TO ZSM LEVEL</span>
                <ChevronRight className="w-5 h-5" />
              </button>
            ) : (
              <button
                onClick={handleLogout}
                className="px-6 py-3 rounded-xl bg-amber-500 text-slate-950 font-bold text-sm"
              >
                LOG OUT (NEXT LEVEL OPERATOR LOGIN)
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // --- RENDER 2: STEP 2 LOCATION SELECTION POPUP / SCREEN ---
  return (
    <div className="min-h-screen bg-gradient-to-br from-[#060d1a] via-[#0c1829] to-[#040810] text-white p-6 flex flex-col items-center justify-center">
      <div className="w-full max-w-3xl bg-gradient-to-b from-[#132238] to-[#0d1726] border border-amber-500/40 rounded-3xl p-8 shadow-2xl relative overflow-hidden backdrop-blur-md">
        {/* Top Gold Accent Strip */}
        <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500" />

        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-6 border-b border-slate-800 gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-amber-500 text-slate-950 shadow">
                LEVEL: {activeLevel}
              </span>
              <span className="text-xs text-amber-300 font-bold">
                {activeLevel === 'BSM' && 'Location-Wise Gifts Draw'}
                {activeLevel === 'ASM' && 'Gold Draw (Honda Activa)'}
                {activeLevel === 'RSM' && 'Platinum Draw (Alto Car)'}
                {activeLevel === 'ZSM' && 'Diamond Draw (117 Prizes)'}
              </span>
            </div>
            <h1 className="text-2xl font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-amber-400 to-yellow-100 mt-1">
              DHANLAKSHMI LUCKY DRAW WORKFLOW
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right">
              <span className="block text-xs font-bold text-amber-200">{operator.fullName}</span>
              <span className="block text-[11px] text-slate-400 font-mono">Role: {operator.role}</span>
            </div>
            <button
              onClick={handleLogout}
              className="p-2.5 rounded-xl bg-slate-800 hover:bg-red-950/60 hover:text-red-300 border border-slate-700 transition-colors"
              title="Log out operator"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Level Progression Tabs (Available for Admin) */}
        {operator.role === 'ADMIN' && (
          <div className="flex gap-2 my-6 p-1.5 bg-slate-950/60 rounded-2xl border border-slate-800">
            {(['BSM', 'ASM', 'RSM', 'ZSM'] as DrawLevel[]).map((lvl) => {
              const isActive = activeLevel === lvl;
              const isLocked =
                (lvl === 'ASM' && !status?.bsm?.isCompleted) ||
                (lvl === 'RSM' && !status?.asm?.isCompleted) ||
                (lvl === 'ZSM' && !status?.rsm?.isCompleted);

              return (
                <button
                  key={lvl}
                  onClick={() => !isLocked && setActiveLevel(lvl)}
                  disabled={isLocked}
                  className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 ${
                    isActive
                      ? 'bg-amber-500 text-slate-950 shadow-md'
                      : isLocked
                      ? 'text-slate-600 cursor-not-allowed'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                  }`}
                >
                  {isLocked && <Lock className="w-3 h-3 text-slate-600" />}
                  <span>{lvl} LEVEL</span>
                </button>
              );
            })}
          </div>
        )}

        {/* MAIN SELECTION BODY */}
        <div className="my-6">
          {activeLevel === 'BSM' && (
            <div className="space-y-6">
              {/* Location Dropdown */}
              <div>
                <label className="block text-xs font-bold text-amber-300 uppercase tracking-wider mb-2">
                  Select Eligible Location (Assigned to {operator.fullName})
                </label>
                {status?.bsm?.pendingLocations && status.bsm.pendingLocations.length > 0 ? (
                  <select
                    value={selectedLocationId || ''}
                    onChange={(e) => setSelectedLocationId(Number(e.target.value))}
                    className="w-full bg-[#0a121e] border-2 border-amber-500/40 focus:border-amber-400 rounded-2xl px-4 py-3.5 text-white font-bold text-base focus:outline-none focus:ring-2 focus:ring-amber-500/30 transition-all cursor-pointer"
                  >
                    {status.bsm.pendingLocations.map((loc) => (
                      <option key={loc.location_id} value={loc.location_id}>
                        {loc.location_name} — {loc.customer_assigned_coupons} Coupons — {loc.total_gifts} Gifts Pending
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="p-4 bg-amber-500/10 border border-amber-500/30 rounded-2xl text-amber-300 text-xs">
                    No pending eligible locations found for this operator. All assigned locations have completed their draws!
                  </div>
                )}
              </div>

              {/* Location Details Card */}
              {selectedLocation && (
                <div className="p-6 bg-gradient-to-b from-[#0f1d33] to-[#091220] border border-amber-500/30 rounded-2xl shadow-inner space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                    <div className="flex items-center gap-2">
                      <MapPin className="w-5 h-5 text-amber-400" />
                      <span className="text-lg font-black text-white">{selectedLocation.location_name}</span>
                    </div>
                    <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                      Location #{selectedLocation.location_id}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="p-3 bg-slate-900/60 rounded-xl border border-slate-800">
                      <span className="text-[11px] text-slate-400 uppercase font-semibold block">Customer Coupons</span>
                      <span className="text-xl font-black text-amber-300 font-mono">
                        {selectedLocation.customer_assigned_coupons.toLocaleString()}
                      </span>
                    </div>
                    <div className="p-3 bg-slate-900/60 rounded-xl border border-slate-800">
                      <span className="text-[11px] text-slate-400 uppercase font-semibold block">Applicable Tier</span>
                      <span className="text-xs font-bold text-slate-200 mt-1 block">
                        {selectedLocation.condition_name}
                      </span>
                    </div>
                    <div className="p-3 bg-slate-900/60 rounded-xl border border-slate-800">
                      <span className="text-[11px] text-slate-400 uppercase font-semibold block">Pending Gifts</span>
                      <span className="text-xl font-black text-emerald-400 font-mono">
                        {selectedLocation.total_gifts} Gifts
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Prominent START DRAW Button */}
              <button
                type="button"
                onClick={handleStartBsmDraw}
                disabled={isExecutingDraw || !selectedLocation}
                className="w-full py-4 px-6 rounded-2xl font-black text-slate-950 bg-gradient-to-r from-amber-400 via-amber-300 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-lg shadow-xl shadow-amber-500/30 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-3 transform active:scale-[0.99] transition-all"
              >
                {isExecutingDraw ? (
                  <>
                    <RotateCw className="w-5 h-5 animate-spin text-slate-950" />
                    <span>INITIALIZING LOCATION DRAW...</span>
                  </>
                ) : (
                  <>
                    <Play className="w-6 h-6 fill-slate-950 text-slate-950" />
                    <span>START DRAW FOR {selectedLocation?.location_name.toUpperCase()}</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* ASM LEVEL SCOPE SELECTION */}
          {activeLevel === 'ASM' && (
            <div className="space-y-6">
              <div>
                <label className="block text-xs font-bold text-amber-300 uppercase tracking-wider mb-2">
                  Select Pending ASM Scope (Gold Draw: Honda Activa)
                </label>
                {status?.asm?.pendingScopes && status.asm.pendingScopes.length > 0 ? (
                  <select
                    value={selectedScopeId || status.asm.pendingScopes[0].scope_id}
                    onChange={(e) => setSelectedScopeId(Number(e.target.value))}
                    className="w-full bg-[#0a121e] border-2 border-amber-500/40 focus:border-amber-400 rounded-2xl px-4 py-3.5 text-white font-bold text-base focus:outline-none"
                  >
                    {status.asm.pendingScopes.map((scope) => (
                      <option key={scope.scope_id} value={scope.scope_id}>
                        {scope.scope_name} — 1 Honda Activa
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl text-emerald-300 text-xs">
                    All ASM level draws completed!
                  </div>
                )}
              </div>

              {selectedUpperScope && (
                <button
                  type="button"
                  onClick={() => handleStartUpperDraw('ASM', selectedUpperScope.scope_id)}
                  disabled={isExecutingDraw}
                  className="w-full py-4 px-6 rounded-2xl font-black text-slate-950 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-lg shadow-xl shadow-amber-500/30 flex items-center justify-center gap-3"
                >
                  <Play className="w-6 h-6 fill-slate-950 text-slate-950" />
                  <span>START ASM DRAW FOR {selectedUpperScope.scope_name}</span>
                </button>
              )}
            </div>
          )}

          {/* RSM LEVEL SCOPE SELECTION */}
          {activeLevel === 'RSM' && (
            <div className="space-y-6">
              <div>
                <label className="block text-xs font-bold text-amber-300 uppercase tracking-wider mb-2">
                  Select Pending RSM Scope (Platinum Draw: Maruti Alto Car)
                </label>
                {status?.rsm?.pendingScopes && status.rsm.pendingScopes.length > 0 ? (
                  <select
                    value={selectedScopeId || status.rsm.pendingScopes[0].scope_id}
                    onChange={(e) => setSelectedScopeId(Number(e.target.value))}
                    className="w-full bg-[#0a121e] border-2 border-amber-500/40 focus:border-amber-400 rounded-2xl px-4 py-3.5 text-white font-bold text-base focus:outline-none"
                  >
                    {status.rsm.pendingScopes.map((scope) => (
                      <option key={scope.scope_id} value={scope.scope_id}>
                        {scope.scope_name} — 1 Maruti Alto Car
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl text-emerald-300 text-xs">
                    All RSM level draws completed!
                  </div>
                )}
              </div>

              {selectedUpperScope && (
                <button
                  type="button"
                  onClick={() => handleStartUpperDraw('RSM', selectedUpperScope.scope_id)}
                  disabled={isExecutingDraw}
                  className="w-full py-4 px-6 rounded-2xl font-black text-slate-950 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-lg shadow-xl shadow-amber-500/30 flex items-center justify-center gap-3"
                >
                  <Play className="w-6 h-6 fill-slate-950 text-slate-950" />
                  <span>START RSM DRAW FOR {selectedUpperScope.scope_name}</span>
                </button>
              )}
            </div>
          )}

          {/* ZSM LEVEL SELECTION */}
          {activeLevel === 'ZSM' && (
            <div className="space-y-6">
              <div className="p-6 bg-slate-900/60 rounded-2xl border border-amber-500/30 text-center">
                <Trophy className="w-12 h-12 text-amber-400 mx-auto mb-2" />
                <h3 className="text-xl font-black text-amber-200">ZSM Diamond Draw (117 Prizes)</h3>
                <p className="text-xs text-slate-400 mt-1">
                  Grand Finale Draw including Mahindra Thar, Bikes, Appliances, and Mega Prizes.
                </p>
              </div>

              <button
                type="button"
                onClick={() => handleStartUpperDraw('ZSM', operator.zsmId || 472)}
                disabled={isExecutingDraw}
                className="w-full py-4 px-6 rounded-2xl font-black text-slate-950 bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 hover:from-yellow-300 hover:to-amber-400 text-lg shadow-xl shadow-amber-500/30 flex items-center justify-center gap-3"
              >
                <Play className="w-6 h-6 fill-slate-950 text-slate-950" />
                <span>START ZSM DIAMOND MEGA DRAW</span>
              </button>
            </div>
          )}
        </div>

        {errorMessage && (
          <div className="mt-4 p-3 bg-red-950/60 border border-red-500/40 rounded-xl text-red-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Footer info & Optional Switch to Legacy Dashboard */}
        <div className="mt-6 pt-4 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-400 gap-2">
          <span>Dhanlakshmi Mahaevents Production Lucky Draw Engine</span>
          {onSwitchToLegacy && (
            <button
              onClick={onSwitchToLegacy}
              className="text-amber-400/80 hover:text-amber-300 underline font-medium"
            >
              Switch to Legacy Draw Admin Dashboard
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
