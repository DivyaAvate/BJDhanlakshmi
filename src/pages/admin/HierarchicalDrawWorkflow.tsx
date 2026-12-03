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
  excluded_no_loan_number_count?: number;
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
  customer_assigned_coupons: number;
  excluded_no_loan_number_count?: number;
  is_completed: boolean;
  is_eligible: boolean;
  active_batch?: any | null;
  completed_batch?: any | null;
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

const DEFAULT_SEGMENTS: WheelSegment[] = [
  { id: '1', couponId: 'DM-01', customerName: 'Dhanlakshmi', color: '#b91c1c' },
  { id: '2', couponId: 'DM-02', customerName: 'Dhanlakshmi', color: '#1d4ed8' },
  { id: '3', couponId: 'DM-03', customerName: 'Dhanlakshmi', color: '#b45309' },
  { id: '4', couponId: 'DM-04', customerName: 'Dhanlakshmi', color: '#047857' },
  { id: '5', couponId: 'DM-05', customerName: 'Dhanlakshmi', color: '#6d28d9' },
  { id: '6', couponId: 'DM-06', customerName: 'Dhanlakshmi', color: '#c2410c' },
  { id: '7', couponId: 'DM-07', customerName: 'Dhanlakshmi', color: '#0f766e' },
  { id: '8', couponId: 'DM-08', customerName: 'Dhanlakshmi', color: '#be185d' },
];

const getAuthToken = () => {
  if (typeof window === 'undefined') return '';
  return (
    sessionStorage.getItem('draw_operator_token') ||
    sessionStorage.getItem('admin_token') ||
    localStorage.getItem('admin_token') ||
    localStorage.getItem('token') ||
    ''
  );
};

const getPendingForLevel = (wf: WorkflowStatus | null, level: DrawLevel): any[] => {
  if (!wf) return [];
  if (level === 'BSM') return wf.bsm?.pendingLocations || [];
  if (level === 'ASM') return wf.asm?.pendingScopes || [];
  if (level === 'RSM') return wf.rsm?.pendingScopes || [];
  return wf.zsm?.pendingScopes || [];
};

const getIdForLevelItem = (item: any, level: DrawLevel): number =>
  Number(level === 'BSM' ? item?.location_id : item?.scope_id);

const getNameForLevelItem = (item: any, level: DrawLevel): string =>
  level === 'BSM' ? item?.location_name || 'Location' : item?.scope_name || 'Scope';

export default function HierarchicalDrawWorkflow(_props: HierarchicalDrawWorkflowProps) {
  // --- SIMPLE ACCESS KEY STATE (START123) ---
  const [operator, setOperator] = useState<WorkflowOperator | null>(() => {
    try {
      const saved = sessionStorage.getItem('draw_access_verified');
      const savedOp = sessionStorage.getItem('workflow_operator');
      return saved === 'true' && savedOp ? JSON.parse(savedOp) : null;
    } catch {
      return null;
    }
  });

  const [keyInput, setKeyInput] = useState<string>('');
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
  const fetchStatus = useCallback(
    async (openPopupIfRequested = false, syncLevelToCurrent = false): Promise<WorkflowStatus | null> => {
      try {
        setStatusLoading(true);
        const zsmId = operator?.zsmId || 472;
        const token = getAuthToken();
        const res = await fetch(`/api/draw/workflow/status?zsmId=${zsmId}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        });
        const data: WorkflowStatus = await res.json();

        if (data.success) {
          setStatus(data);

          const isCurrentLocked =
            (activeLevel === 'ASM' && !data.bsm.isCompleted) ||
            (activeLevel === 'RSM' && (!data.bsm.isCompleted || !data.asm.isCompleted)) ||
            (activeLevel === 'ZSM' && (!data.bsm.isCompleted || !data.asm.isCompleted || !data.rsm.isCompleted));

          const shouldSync = syncLevelToCurrent || isCurrentLocked;
          const targetLevel = shouldSync ? data.currentActiveLevel || 'BSM' : activeLevel;
          if (shouldSync) {
            setActiveLevel(targetLevel);
          }

          const targetPending = getPendingForLevel(data, targetLevel);
          if (targetPending.length > 0) {
            setSelectedScopeId(getIdForLevelItem(targetPending[0], targetLevel));
          } else {
            setSelectedScopeId(null);
          }

          if (openPopupIfRequested) {
            setShowLocationPopup(true);
          }
          return data;
        } else {
          setErrorMessage('Failed to load draw workflow status.');
          return null;
        }
      } catch (err: any) {
        setErrorMessage(err.message || 'Network error loading draw status.');
        return null;
      } finally {
        setStatusLoading(false);
      }
    },
    [operator, activeLevel]
  );

  const initialFetchDoneRef = useRef<boolean>(false);
  useEffect(() => {
    if (operator && !initialFetchDoneRef.current) {
      initialFetchDoneRef.current = true;
      fetchStatus(true, true);
    }
  }, [operator, fetchStatus]);

  // Load preview of allocated prizes when selectedScopeId changes inside Popup
  useEffect(() => {
    if (!operator || !showLocationPopup || !selectedScopeId) {
      setPopupPrizesPreview([]);
      return;
    }
    const token = getAuthToken();
    const zsmId = operator.zsmId || 472;
    fetch(`/api/draw/prizes?drawLevel=${activeLevel}&zsmId=${zsmId}&scopeId=${selectedScopeId}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    })
      .then((r) => r.json())
      .then((d) => {
        if (d?.success && Array.isArray(d.prizes)) {
          setPopupPrizesPreview(d.prizes);
        } else {
          setPopupPrizesPreview([]);
        }
      })
      .catch(() => setPopupPrizesPreview([]));
  }, [operator, showLocationPopup, selectedScopeId, activeLevel]);

  // --- HANDLE SIMPLE KEY ACCESS (START123 ONLY) ---
  const handleEnterDraw = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    const trimmed = keyInput.trim();
    if (!trimmed) {
      setAuthError('Please enter the draw access key.');
      return;
    }

    setAuthLoading(true);
    try {
      const res = await fetch('/api/draw/workflow/authenticate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: trimmed })
      });
      const data = await res.json();

      if (!res.ok || !data.success || !data.operator) {
        setAuthError(data.message || 'Invalid draw key. Please enter the authorized passcode.');
        return;
      }

      sessionStorage.setItem('draw_access_verified', 'true');
      sessionStorage.setItem('workflow_operator', JSON.stringify(data.operator));
      if (data.token) {
        sessionStorage.setItem('draw_operator_token', data.token);
      }
      setKeyInput('');
      setStage('SELECTING_LOCATION');
      setShowLocationPopup(false);
      setOperator(data.operator);
    } catch (err: any) {
      setAuthError(err.message || 'Unable to verify draw key.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleExitDraw = () => {
    sessionStorage.removeItem('draw_access_verified');
    sessionStorage.removeItem('workflow_operator');
    sessionStorage.removeItem('draw_operator_token');
    initialFetchDoneRef.current = false;
    drawExecutionLockRef.current = false;
    setOperator(null);
    setStage('SELECTING_LOCATION');
    setActiveScope(null);
    setActiveBatch(null);
    setPrizesList([]);
    setShowLocationPopup(false);
    setShowConfetti(false);
    setIsSpinning(false);
    setIsFinalizingDraw(false);
    setLoadingNext(false);
  };

  // --- SHARED SCOPE/LOCATION INITIALIZER FOR WHEEL-ONLY DRAW ---
  const initializeScopeDraw = async (
    targetLevel: DrawLevel,
    targetScopeId: number,
    workflowSnapshot?: WorkflowStatus | null
  ) => {
    if (!operator || !targetScopeId) return;
    setStartingBatch(true);
    setErrorMessage('');
    drawExecutionLockRef.current = false;

    try {
      // Client-side progression guard (backed up by backend assertLevelUnlocked)
      const wfCheck = workflowSnapshot || status;
      if (wfCheck) {
        if (targetLevel === 'ASM' && !wfCheck.bsm.isCompleted) {
          throw new Error('Progression Blocked: Complete all BSM locations before starting ASM.');
        }
        if (targetLevel === 'RSM' && (!wfCheck.bsm.isCompleted || !wfCheck.asm.isCompleted)) {
          throw new Error('Progression Blocked: Complete all ASM scopes before starting RSM.');
        }
        if (
          targetLevel === 'ZSM' &&
          (!wfCheck.bsm.isCompleted || !wfCheck.asm.isCompleted || !wfCheck.rsm.isCompleted)
        ) {
          throw new Error('Progression Blocked: Complete all RSM scopes before starting ZSM.');
        }
      }

      const token = getAuthToken();
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      };
      const zsmId = operator.zsmId || 472;
      const wf = workflowSnapshot || status;

      // Resolve display metadata for selected scope
      const pendingAtLevel = getPendingForLevel(wf, targetLevel);
      const matchedItem = pendingAtLevel.find((it) => getIdForLevelItem(it, targetLevel) === targetScopeId);
      const scopeName = matchedItem ? getNameForLevelItem(matchedItem, targetLevel) : `Scope #${targetScopeId}`;
      const bsmName = targetLevel === 'BSM' ? matchedItem?.bsm_name || null : null;

      // 1. Fetch allocated prizes for this location/scope (needed to detect Thar exception and prizes)
      const prizesRes = await fetch(
        `/api/draw/prizes?drawLevel=${targetLevel}&zsmId=${zsmId}&scopeId=${targetScopeId}`,
        { headers }
      );
      const prizesData = await prizesRes.json();
      if (prizesData?.success && Array.isArray(prizesData.prizes)) {
        setPrizesList(prizesData.prizes);
      } else {
        setPrizesList([]);
      }

      // 2. Create or Recover IN_PROGRESS preassigned draw batch
      const batchRes = await fetch('/api/draw/batch/create', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          drawLevel: targetLevel,
          zsmId,
          scopeId: targetScopeId
        })
      });
      const batchData = await batchRes.json();
      if (!batchRes.ok || !batchData.success) {
        throw new Error(batchData.message || 'Failed to initialize draw batch for this location.');
      }

      const revealed = Array.isArray(batchData.revealed_winners) ? batchData.revealed_winners : [];
      const totalWinners = Number(batchData.total_winners_count || 0);
      const revealedCount = Number(batchData.revealed_winners_count || revealed.length || 0);
      const isDone = totalWinners > 0 && revealedCount >= totalWinners && !batchData.current_winner;

      setActiveLevel(targetLevel);
      setSelectedScopeId(targetScopeId);
      setActiveScope({
        drawLevel: targetLevel,
        scopeId: targetScopeId,
        scopeName,
        bsmName
      });
      setActiveBatch({
        batchId: batchData.batch_id,
        totalWinnersCount: totalWinners,
        revealedWinnersCount: revealedCount,
        currentWinner: batchData.current_winner || null,
        revealedWinners: revealed,
        isCompleted: isDone
      });
      if (Array.isArray(batchData.wheel_segments) && batchData.wheel_segments.length > 0) {
        setWheelSegments(batchData.wheel_segments);
        setWinningIndex(batchData.winning_index ?? 0);
      } else {
        setWheelSegments(DEFAULT_SEGMENTS);
        setWinningIndex(0);
      }
      setShowConfetti(false);
      setShowLocationPopup(false);
      setStage(isDone ? 'WINNERS_SCREEN' : 'WHEEL_READY');
    } catch (err: any) {
      setErrorMessage(err.message || 'Unable to initialize location draw.');
      if (String(err?.message || '').includes('Progression Blocked')) {
        await fetchStatus(true, true);
      }
    } finally {
      setStartingBatch(false);
    }
  };

  // --- START SELECTED LOCATION / SCOPE FROM POPUP ---
  const handleStartSelectedDraw = async () => {
    if (!selectedScopeId) return;
    await initializeScopeDraw(activeLevel, selectedScopeId);
  };

  // --- ONE-CLICK DRAW: SPIN WHEEL & PREPARE TO DECLARE ALL ALLOCATED GIFTS ---
  const handleClickDraw = async () => {
    if (
      !activeBatch ||
      !activeScope ||
      isSpinning ||
      actionLoading ||
      isFinalizingDraw ||
      activeBatch.isCompleted ||
      drawExecutionLockRef.current
    ) {
      return;
    }

    drawExecutionLockRef.current = true;
    setActionLoading(true);
    setErrorMessage('');
    setShowConfetti(false);

    try {
      const token = getAuthToken();
      const targetWinner = activeBatch.currentWinner;

      await fetch('/api/draw/batch/spin', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          batchId: activeBatch.batchId,
          scopeName: activeScope.scopeName,
          scopeId: activeScope.scopeId,
          totalWinnersCount: activeBatch.totalWinnersCount,
          wheelSegments,
          winningIndex,
          featuredWinner: targetWinner
        })
      });

      setIsSpinning(true);
      playSound('tick');
    } catch (err: any) {
      drawExecutionLockRef.current = false;
      setErrorMessage(err.message || 'Failed to start spin wheel.');
    } finally {
      setActionLoading(false);
    }
  };

  // --- WHEEL STOPPED -> DECLARE ALL REMAINING GIFTS & TRANSITION TO WINNERS SCREEN ---
  const handleSpinEnd = async () => {
    setIsSpinning(false);
    if (!activeBatch || !activeScope) {
      drawExecutionLockRef.current = false;
      return;
    }

    setIsFinalizingDraw(true);
    try {
      const token = getAuthToken();
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      };

      const res = await fetch('/api/draw/batch/complete-all', {
        method: 'POST',
        headers,
        body: JSON.stringify({ batchId: activeBatch.batchId })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Failed to declare all location gifts.');
      }

      const allDeclaredWinners = Array.isArray(data.revealed_winners) ? data.revealed_winners : [];
      const totalCount = Number(data.total_winners_count || allDeclaredWinners.length || activeBatch.totalWinnersCount);
      const featuredWinner = allDeclaredWinners[0] || activeBatch.currentWinner || null;

      setActiveBatch({
        ...activeBatch,
        totalWinnersCount: totalCount,
        revealedWinnersCount: Number(data.revealed_winners_count || allDeclaredWinners.length || totalCount),
        revealedWinners: allDeclaredWinners,
        currentWinner: null,
        isCompleted: true
      });

      // Broadcast batch completion to Socket.IO / live audience channel
      await fetch('/api/draw/batch/completed', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          batchId: activeBatch.batchId,
          scopeName: activeScope.scopeName,
          scopeId: activeScope.scopeId,
          totalWinnersCount: totalCount,
          winners: allDeclaredWinners,
          featuredWinner,
          wheelSegments,
          winningIndex
        })
      });

      await fetchStatus(false);

      setShowConfetti(true);
      playSound('win');
      setStage('WINNERS_SCREEN');
    } catch (err: any) {
      drawExecutionLockRef.current = false;
      setErrorMessage(err.message || 'Error declaring batch winners.');
    } finally {
      setIsFinalizingDraw(false);
    }
  };

  // --- NEXT BUTTON FROM FULL-SCREEN WINNERS PAGE ---
  const handleNextAfterWinners = async () => {
    if (loadingNext) return;

    // 1-4. Immediately hide winners screen, unmount wheel & DRAW button, and clear stale location state
    setLoadingNext(true);
    setErrorMessage('');
    setStage('SELECTING_LOCATION');
    setShowLocationPopup(false);
    setShowConfetti(false);
    setActiveScope(null);
    setActiveBatch(null);
    setPrizesList([]);
    setWheelSegments(DEFAULT_SEGMENTS);
    setWinningIndex(0);
    drawExecutionLockRef.current = false;

    try {
      // 5. Fetch updated location/scope list first, then open location selection popup directly once ready
      await fetchStatus(true);
    } finally {
      setLoadingNext(false);
    }
  };

  // --- RENDER 1: SIMPLE ACCESS SCREEN ONLY (START123) ---
  if (!operator) {
    return (
      <div className="w-screen h-screen overflow-hidden bg-gradient-to-br from-[#060d1a] via-[#0c1829] to-[#040810] text-white flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-gradient-to-b from-[#132238] to-[#0d1726] border border-[#f59e0b]/40 rounded-3xl p-8 shadow-2xl shadow-black/80 relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-[#f59e0b] via-[#fbbf24] to-[#f59e0b]" />

          <div className="text-center mb-6">
            <div className="inline-flex p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 mb-3 shadow-inner">
              <Trophy className="w-8 h-8 text-[#fbbf24] animate-pulse" />
            </div>
            <h1 className="text-2xl font-black tracking-wide text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-amber-400 to-amber-100">
              DHANLAKSHMI MAHAEVENTS
            </h1>
          </div>

          <form onSubmit={handleEnterDraw} className="space-y-4">
            <div>
              <input
                type="password"
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value)}
                placeholder="Enter draw key"
                className="w-full bg-[#0a121e] border border-amber-500/30 focus:border-amber-400 rounded-xl px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500/30 text-center tracking-widest font-mono text-lg transition-all"
                autoFocus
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
              disabled={authLoading}
              className="w-full py-3.5 px-6 rounded-xl font-black text-slate-950 bg-gradient-to-r from-amber-400 via-amber-300 to-amber-500 hover:from-amber-300 hover:to-amber-400 transition-all shadow-lg shadow-amber-500/20 disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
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

          {/* Bottom Prominent NEXT Button */}
          <div className="shrink-0 py-4 px-6 bg-[#071122] border-t border-amber-500/30 flex items-center justify-center">
            <button
              id="winners-next-button"
              type="button"
              onClick={handleNextAfterWinners}
              disabled={loadingNext}
              className="px-14 py-4 rounded-2xl font-black text-slate-950 bg-gradient-to-r from-amber-400 via-amber-300 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-lg sm:text-xl tracking-widest uppercase shadow-2xl shadow-amber-500/30 disabled:opacity-50 cursor-pointer flex items-center justify-center gap-3 transition-transform active:scale-95"
            >
              {loadingNext ? (
                <>
                  <RotateCw className="w-6 h-6 animate-spin text-slate-950" />
                  <span>LOADING NEXT...</span>
                </>
              ) : (
                <>
                  <span>NEXT</span>
                  <ArrowRight className="w-6 h-6" />
                </>
              )}
            </button>
          </div>
        </div>
      ) : stage === 'WHEEL_READY' && activeBatch && !activeBatch.isCompleted ? (
        /* VIEW B: CLEAN WHEEL-ONLY STAGE (CENTERED WHEEL + ONE CLEAR DRAW BUTTON) */
        <main
          id="wheel-only-stage"
          className="flex-1 min-h-0 flex flex-col items-center justify-center px-4 py-2 overflow-hidden"
        >
          <div className="flex flex-col items-center justify-center w-full max-w-4xl">
            <SpinWheel
              segments={wheelSegments}
              winningIndex={winningIndex}
              isSpinning={isSpinning}
              onSpinEnd={handleSpinEnd}
              prizeName={activePrizeName}
              size={wheelSize}
              spinDurationMs={25000}
              variant="broadcast"
              showSlotMachine={isTharPrize}
              winningLoanNumber={
                isTharPrize
                  ? activeBatch?.currentWinner?.loan_number || activeBatch?.currentWinner?.coupon_id || null
                  : null
              }
              winnerCustomerName={isTharPrize ? activeBatch?.currentWinner?.customer_name || null : null}
            />

            {/* Single Centered DRAW Action Button */}
            <div className="mt-5 flex flex-col items-center justify-center shrink-0">
              <button
                id="wheel-draw-button"
                type="button"
                onClick={handleClickDraw}
                disabled={isSpinning || actionLoading || isFinalizingDraw}
                className="px-14 py-3.5 sm:py-4 rounded-2xl font-black text-slate-950 bg-gradient-to-r from-amber-400 via-amber-300 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-lg sm:text-xl tracking-widest uppercase shadow-2xl shadow-amber-500/35 disabled:opacity-70 disabled:cursor-not-allowed cursor-pointer flex items-center justify-center gap-3 transition-transform active:scale-95"
              >
                {isSpinning || actionLoading || isFinalizingDraw ? (
                  <>
                    <RotateCw className="w-6 h-6 animate-spin text-slate-950" />
                    <span>{isFinalizingDraw ? 'DECLARING ALL WINNERS...' : 'DRAWING ALL PRIZES...'}</span>
                  </>
                ) : (
                  <>
                    <Play className="w-6 h-6 fill-slate-950 text-slate-950" />
                    <span>DRAW</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </main>
      ) : (
        /* VIEW C: INTERMEDIATE SELECTING_LOCATION STATE (NO WHEEL, NO DRAW BUTTON, NO STALE DATA) */
        <main
          id="selecting-location-stage"
          className="flex-1 min-h-0 flex flex-col items-center justify-center px-4 py-2 overflow-hidden"
        >
          {(statusLoading || loadingNext) && !showLocationPopup && (
            <div className="flex flex-col items-center gap-3 text-amber-200/80">
              <RotateCw className="w-8 h-8 animate-spin text-amber-400" />
              <span className="text-sm font-bold tracking-wider uppercase">
                Loading Available {activeLevel === 'BSM' ? 'Locations' : `${activeLevel} Scopes`}...
              </span>
            </div>
          )}
        </main>
      )}

      {/* --- LOCATION / LEVEL SELECTION POPUP MODAL --- */}
      {showLocationPopup && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-gradient-to-b from-[#132238] to-[#0d1726] border border-amber-500/50 rounded-3xl p-6 sm:p-7 shadow-2xl relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500" />

            {/* Close button only when switching from an already-loaded active batch */}
            {stage === 'WHEEL_READY' && activeBatch && !activeBatch.isCompleted && (
              <button
                type="button"
                onClick={() => setShowLocationPopup(false)}
                className="absolute right-5 top-5 p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                title="Close popup"
              >
                <X className="w-5 h-5" />
              </button>
            )}

            {/* Unmapped Retailers Warning Banner */}
            {(status?.unmapped_retailers_count || 0) > 0 && (
              <div className="mb-4 p-3 rounded-2xl bg-amber-500/15 border border-amber-400/50 text-amber-200 text-xs flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-amber-100">
                    {status?.unmapped_retailers_count} unmapped paid retailer{status?.unmapped_retailers_count === 1 ? '' : 's'}
                  </span>{' '}
                  ({Number(status?.unmapped_coupons_count || 0).toLocaleString('en-IN')} assigned coupon{status?.unmapped_coupons_count === 1 ? '' : 's'})
                  {' '}excluded from draw eligibility (missing active BSM / bsm_locations mapping).
                </div>
              </div>
            )}

            {/* Case A: ALL 4 LEVELS COMPLETED */}
            {status?.allLevelsCompleted ? (
              <div className="text-center py-4 space-y-4">
                <div className="w-16 h-16 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center mx-auto shadow-lg">
                  <Trophy className="w-8 h-8" />
                </div>
                <h2 className="text-2xl sm:text-3xl font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-amber-400 to-yellow-100">
                  ALL DRAW LEVELS COMPLETED!
                </h2>
                <p className="text-sm text-slate-300">
                  All eligible BSM, ASM, RSM, and ZSM draws have been declared and saved.
                </p>
                <div className="grid grid-cols-4 gap-3 pt-2">
                  <div className="p-3 bg-slate-900/70 rounded-xl border border-slate-800">
                    <span className="block text-xl font-black text-amber-400">{status.bsm.completedCount}</span>
                    <span className="text-[10px] text-slate-400 uppercase font-bold">BSM Locations</span>
                  </div>
                  <div className="p-3 bg-slate-900/70 rounded-xl border border-slate-800">
                    <span className="block text-xl font-black text-amber-400">{status.asm.completedCount}</span>
                    <span className="text-[10px] text-slate-400 uppercase font-bold">ASM Draws</span>
                  </div>
                  <div className="p-3 bg-slate-900/70 rounded-xl border border-slate-800">
                    <span className="block text-xl font-black text-amber-400">{status.rsm.completedCount}</span>
                    <span className="text-[10px] text-slate-400 uppercase font-bold">RSM Draws</span>
                  </div>
                  <div className="p-3 bg-slate-900/70 rounded-xl border border-slate-800">
                    <span className="block text-xl font-black text-amber-400">{status.zsm.completedCount}</span>
                    <span className="text-[10px] text-slate-400 uppercase font-bold">ZSM Draws</span>
                  </div>
                </div>
              </div>
            ) : isCurrentLevelCompleted && nextSequentialLevel ? (
              /* Case B: CURRENT LEVEL COMPLETED -> ADVANCE TO NEXT LEVEL */
              <div className="text-center py-4 space-y-5">
                <div className="w-16 h-16 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <div>
                  <h2 className="text-2xl sm:text-3xl font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-amber-400 to-yellow-100">
                    {activeLevel} LEVEL COMPLETED
                  </h2>
                  <p className="text-sm text-slate-300 mt-1">
                    All eligible {activeLevel} draws and allocated gifts have been declared.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (nextSequentialLevel === 'ASM' && !status?.bsm.isCompleted) return;
                    if (nextSequentialLevel === 'RSM' && (!status?.bsm.isCompleted || !status?.asm.isCompleted)) return;
                    if (
                      nextSequentialLevel === 'ZSM' &&
                      (!status?.bsm.isCompleted || !status?.asm.isCompleted || !status?.rsm.isCompleted)
                    ) {
                      return;
                    }
                    setActiveLevel(nextSequentialLevel);
                    const nextPending = getPendingForLevel(status, nextSequentialLevel);
                    if (nextPending.length > 0) {
                      setSelectedScopeId(getIdForLevelItem(nextPending[0], nextSequentialLevel));
                    } else {
                      setSelectedScopeId(null);
                    }
                  }}
                  className="w-full py-3.5 px-6 rounded-2xl font-black text-slate-950 bg-gradient-to-r from-amber-400 via-amber-300 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-base shadow-xl flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>PROCEED TO {nextSequentialLevel} LEVEL</span>
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            ) : (
              /* Case C: SELECT PENDING LOCATION / SCOPE */
              <div className="space-y-5">
                {/* Sequential Hierarchy Progress Bar: BSM -> ASM -> RSM -> ZSM */}
                <div className="flex items-center justify-between gap-1.5 bg-[#0a121e] px-3 py-2 rounded-2xl border border-slate-800">
                  {(['BSM', 'ASM', 'RSM', 'ZSM'] as DrawLevel[]).map((lvl, idx) => {
                    const lvlDone =
                      (lvl === 'BSM' && status?.bsm.isCompleted) ||
                      (lvl === 'ASM' && status?.asm.isCompleted) ||
                      (lvl === 'RSM' && status?.rsm.isCompleted) ||
                      (lvl === 'ZSM' && status?.zsm.isCompleted);
                    const lvlLocked =
                      (lvl === 'ASM' && !status?.bsm.isCompleted) ||
                      (lvl === 'RSM' && (!status?.bsm.isCompleted || !status?.asm.isCompleted)) ||
                      (lvl === 'ZSM' &&
                        (!status?.bsm.isCompleted || !status?.asm.isCompleted || !status?.rsm.isCompleted));
                    const isCurr = activeLevel === lvl;
                    return (
                      <React.Fragment key={lvl}>
                        {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-slate-600 shrink-0" />}
                        <div
                          className={`flex-1 py-1 px-2 rounded-xl text-[11px] font-black uppercase tracking-wider flex items-center justify-center gap-1 ${isCurr
                            ? 'bg-amber-500 text-slate-950 shadow'
                            : lvlDone
                              ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                              : lvlLocked
                                ? 'text-slate-600 bg-slate-900/50'
                                : 'text-slate-300 bg-slate-800/60'
                            }`}
                        >
                          {lvlLocked && <Lock className="w-3 h-3 shrink-0" />}
                          {lvlDone && <CheckCircle2 className="w-3 h-3 shrink-0" />}
                          <span>{lvl}</span>
                        </div>
                      </React.Fragment>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                  <div>
                    <span className="px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-amber-500 text-slate-950">
                      {activeLevel} LEVEL
                    </span>
                    <h2 className="text-xl font-black text-amber-200 mt-2">
                      {activeLevel === 'BSM' ? 'Select BSM Location for Draw' : `Select Pending ${activeLevel} Scope`}
                    </h2>
                  </div>
                  <div className="text-right text-xs text-slate-400">
                    <span className="block font-bold text-amber-300">{pendingItems.length} Pending</span>
                    {status && (
                      <span>
                        {activeLevel === 'BSM'
                          ? status.bsm.completedCount
                          : activeLevel === 'ASM'
                            ? status.asm.completedCount
                            : activeLevel === 'RSM'
                              ? status.rsm.completedCount
                              : status.zsm.completedCount}{' '}
                        Completed
                      </span>
                    )}
                  </div>
                </div>

                {statusLoading ? (
                  <div className="py-8 text-center text-slate-400 text-sm flex items-center justify-center gap-2">
                    <RotateCw className="w-5 h-5 animate-spin text-amber-400" />
                    <span>Loading eligible {activeLevel} scopes...</span>
                  </div>
                ) : pendingItems.length > 0 ? (
                  <>
                    <div>
                      <label className="block text-xs font-bold text-amber-300 uppercase tracking-wider mb-2">
                        {activeLevel === 'BSM'
                          ? 'Available Locations (Pending Gifts)'
                          : `Available ${activeLevel} Draw Scopes`}
                      </label>
                      <select
                        value={selectedScopeId || getIdForLevelItem(pendingItems[0], activeLevel)}
                        onChange={(e) => setSelectedScopeId(Number(e.target.value))}
                        className="w-full bg-[#0a121e] border-2 border-amber-500/40 focus:border-amber-400 rounded-2xl px-4 py-3 text-white font-bold text-sm sm:text-base focus:outline-none cursor-pointer"
                      >
                        {pendingItems.map((item) => {
                          const id = getIdForLevelItem(item, activeLevel);
                          const name = getNameForLevelItem(item, activeLevel);
                          const bsmTag = activeLevel === 'BSM' && item.bsm_name ? ` — BSM: ${item.bsm_name}` : '';
                          const prog = item.active_batch
                            ? ` [In Progress: ${item.active_batch.revealed_winners_count}/${item.active_batch.total_winners_count} Declared]`
                            : ` — ${item.total_gifts} Gifts`;
                          return (
                            <option key={id} value={id}>
                              {name}
                              {bsmTag} — {item.customer_assigned_coupons} Coupons
                              {prog}
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    {selectedItem && (
                      <div className="p-4 bg-[#0a121e] border border-amber-500/25 rounded-2xl space-y-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-400">
                            Selected:{' '}
                            <strong className="text-white">{getNameForLevelItem(selectedItem, activeLevel)}</strong>
                          </span>
                          <span className="text-emerald-400 font-bold">{selectedItem.total_gifts} Total Gifts</span>
                        </div>

                        {popupPrizesPreview.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-800/80">
                            {popupPrizesPreview.slice(0, 8).map((p: any, i: number) => (
                              <span
                                key={i}
                                className="px-2 py-0.5 rounded-lg bg-slate-900 border border-slate-800 text-[11px] text-amber-200"
                              >
                                {p.name} x{p.quantity || p.total_quantity || 1}
                              </span>
                            ))}
                            {popupPrizesPreview.length > 8 && (
                              <span className="px-2 py-0.5 text-[11px] text-slate-400">
                                +{popupPrizesPreview.length - 8} more prizes
                              </span>
                            )}
                          </div>
                        )}

                        {Number(selectedItem?.excluded_no_loan_number_count || 0) > 0 && (
                          <div className="p-2.5 bg-amber-950/60 border border-amber-500/40 rounded-xl text-amber-200 text-xs flex items-center gap-2">
                            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                            <span>
                              Warning: {selectedItem.excluded_no_loan_number_count} customer(s) in this scope are excluded because their loan number is missing.
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handleStartSelectedDraw}
                      disabled={startingBatch || !selectedItem}
                      className="w-full py-3.5 px-6 rounded-2xl font-black text-slate-950 bg-gradient-to-r from-amber-400 via-amber-300 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-base shadow-xl shadow-amber-500/25 disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
                    >
                      {startingBatch ? (
                        <>
                          <RotateCw className="w-5 h-5 animate-spin text-slate-950" />
                          <span>LOADING LOCATION DRAW...</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-5 h-5 fill-slate-950 text-slate-950" />
                          <span>
                            START DRAW FOR {getNameForLevelItem(selectedItem, activeLevel).toUpperCase()}
                          </span>
                        </>
                      )}
                    </button>
                  </>
                ) : (
                  <div className="p-4 bg-amber-500/10 border border-amber-500/30 rounded-2xl text-amber-200 text-xs text-center">
                    No pending eligible scopes found at {activeLevel} level.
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
