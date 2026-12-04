import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  Trophy,
  CheckCircle2,
  Lock,
  Play,
  RotateCw,
  LogOut,
  ChevronRight,
  ArrowRight,
  MapPin,
  FileText,
  AlertCircle,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  Store,
  Ticket,
  Gift,
  X
} from 'lucide-react';
import SpinWheel, { WheelSegment } from '../../components/draw/SpinWheel';
import { getSpinDurationMs } from '../../utils/spinDuration';
import '../../styles/draw-tokens.css';
import Confetti from '../../components/draw/Confetti';
import { levelLabel, levelPluralLabel } from '../../utils/levelLabels';

export type DrawLevel = 'BSM' | 'ASM' | 'RSM' | 'ZSM';

export interface WorkflowOperator {
  id: number;
  role: 'BSM' | 'ASM' | 'RSM' | 'ZSM' | 'ADMIN' | 'draw_operator';
  name: string;
  fullName: string;
  phone: string;
  /** null: campaign-wide operator (every ZSM). */
  zsmId: number | null;
  allowedLevels: DrawLevel[];
  assignedLocationIds: number[];
}

export interface LocationItem {
  location_id: number;
  location_name: string;
  zsm_id?: number;
  zsm_name?: string;
  allocation_missing?: boolean;
  allocation_missing_prizes?: string[];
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
  active_batch?: any | null;
  completed_batch?: any | null;
}

export interface ScopeItem {
  scope_id: number;
  scope_name: string;
  zsm_id?: number;
  zsm_name?: string;
  allocation_missing?: boolean;
  allocation_missing_prizes?: string[];
  total_gifts: number;
  prize_name: string;
  customer_assigned_coupons: number;
  excluded_no_loan_number_count?: number;
  is_completed: boolean;
  is_eligible: boolean;
  active_batch?: any | null;
  completed_batch?: any | null;
}

export interface CampaignLevelProgress {
  level: DrawLevel;
  total: number;
  completed: number;
  pending: number;
  allocation_missing: number;
  by_zsm: { zsm_id: number; zsm_name: string; total: number; completed: number; pending: number; allocation_missing: number }[];
  label: string;
}

export interface WorkflowStatus {
  success: boolean;
  /** Campaign-wide status: null (every active ZSM). */
  zsmId: number | null;
  zsms?: { zsm_id: number; zsm_name: string }[];
  progress?: Record<DrawLevel, CampaignLevelProgress>;
  currentActiveLevel: DrawLevel;
  allLevelsCompleted: boolean;
  unmapped_retailers_count?: number;
  unmapped_coupons_count?: number;
  unmapped_retailers?: any[];
  bsm: {
    isCompleted: boolean;
    totalEligible: number;
    completedCount: number;
    progressLabel?: string;
    pendingLocations: LocationItem[];
    completedLocations: LocationItem[];
    eligibleLocations?: LocationItem[];
    allLocations: LocationItem[];
  };
  asm: {
    isCompleted: boolean;
    canAdvance: boolean;
    lockReason: string | null;
    completedCount: number;
    progressLabel?: string;
    scopes: ScopeItem[];
    pendingScopes: ScopeItem[];
  };
  rsm: {
    isCompleted: boolean;
    canAdvance: boolean;
    lockReason: string | null;
    completedCount: number;
    progressLabel?: string;
    scopes: ScopeItem[];
    pendingScopes: ScopeItem[];
  };
  zsm: {
    isCompleted: boolean;
    canAdvance: boolean;
    lockReason: string | null;
    completedCount: number;
    progressLabel?: string;
    scopes: ScopeItem[];
    pendingScopes: ScopeItem[];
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

/** The winner's drawn loan number (winners.loan_number), trimmed; '' when absent. */
const getWinnerLoanNumber = (w: any): string => {
  const v = w?.loan_number ?? w?.loanNumber;
  return v === null || v === undefined ? '' : String(v).trim();
};

/** The ZSM a list item belongs to (campaign-wide lists hold every ZSM's scopes). */
const getZsmIdForLevelItem = (item: any): number | null =>
  item?.zsm_id !== undefined && item?.zsm_id !== null ? Number(item.zsm_id) : null;

const getNameForLevelItem = (item: any, level: DrawLevel): string =>
  level === 'BSM' ? item?.location_name || 'Location' : item?.scope_name || 'Scope';

/**
 * Local copy of the status with the just-drawn scope marked Completed, shown right after NEXT while
 * the server copy is refreshed in the background (the server copy replaces it as soon as it arrives).
 */
const markScopeCompletedLocally = (wf: WorkflowStatus, level: DrawLevel, scopeId: number): WorkflowStatus => {
  const done = <T extends { is_completed: boolean; is_eligible: boolean }>(item: T): T => ({
    ...item,
    is_completed: true,
    is_eligible: false,
    active_batch: null
  });
  if (level === 'BSM') {
    const match = (l: LocationItem) => Number(l.location_id) === scopeId;
    const drawn = wf.bsm.allLocations.find(match);
    if (!drawn) return wf;
    const alreadyCompleted = wf.bsm.completedLocations.some(match);
    return {
      ...wf,
      bsm: {
        ...wf.bsm,
        pendingLocations: wf.bsm.pendingLocations.filter((l) => !match(l)),
        completedLocations: alreadyCompleted
          ? wf.bsm.completedLocations.map((l) => (match(l) ? done(l) : l))
          : [...wf.bsm.completedLocations, done(drawn)],
        eligibleLocations: wf.bsm.eligibleLocations?.map((l) => (match(l) ? done(l) : l)),
        allLocations: wf.bsm.allLocations.map((l) => (match(l) ? done(l) : l)),
        completedCount: wf.bsm.completedCount + (alreadyCompleted ? 0 : 1)
      }
    };
  }
  const key = level === 'ASM' ? 'asm' : level === 'RSM' ? 'rsm' : 'zsm';
  const lvl = wf[key];
  const match = (s: ScopeItem) => Number(s.scope_id) === scopeId;
  const drawn = lvl.scopes.find(match);
  if (!drawn) return wf;
  return {
    ...wf,
    [key]: {
      ...lvl,
      scopes: lvl.scopes.map((s) => (match(s) ? done(s) : s)),
      pendingScopes: lvl.pendingScopes.filter((s) => !match(s)),
      completedCount: lvl.completedCount + (drawn.is_completed ? 0 : 1)
    }
  };
};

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

  // --- SEQUENTIAL WORKFLOW DATA ---
  const [activeLevel, setActiveLevel] = useState<DrawLevel>('BSM');
  const [status, setStatus] = useState<WorkflowStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState<boolean>(false);
  // Background refresh of a list that is already on screen (small spinner, no blocking loader)
  const [statusRefreshing, setStatusRefreshing] = useState<boolean>(false);
  const statusRequestSeqRef = useRef<number>(0);
  const [errorMessage, setErrorMessage] = useState<string>('');

  // --- POPUP & SELECTION STATE ---
  const [showLocationPopup, setShowLocationPopup] = useState<boolean>(false);
  const [selectedScopeId, setSelectedScopeId] = useState<number | null>(null);
  const [popupPrizesPreview, setPopupPrizesPreview] = useState<any[]>([]);
  const [startingBatch, setStartingBatch] = useState<boolean>(false);

  // --- ACTIVE LOCATION / BATCH DRAW STATE ---
  const [activeScope, setActiveScope] = useState<{
    drawLevel: DrawLevel;
    scopeId: number;
    scopeName: string;
    bsmName?: string | null;
  } | null>(null);
  const [prizesList, setPrizesList] = useState<any[]>([]);
  const [activeBatch, setActiveBatch] = useState<{
    batchId: string;
    totalWinnersCount: number;
    revealedWinnersCount: number;
    currentWinner: any | null;
    revealedWinners: any[];
    isCompleted: boolean;
  } | null>(null);

  // --- PRESENTATION SCREENS: SELECTING_LOCATION vs WHEEL_READY vs WINNERS_SCREEN ---
  type PresentationStage = 'SELECTING_LOCATION' | 'WHEEL_READY' | 'WINNERS_SCREEN';
  const [stage, setStage] = useState<PresentationStage>('SELECTING_LOCATION');
  const [wheelSegments, setWheelSegments] = useState<WheelSegment[]>(DEFAULT_SEGMENTS);
  const [winningIndex, setWinningIndex] = useState<number>(0);
  const [isSpinning, setIsSpinning] = useState<boolean>(false);
  const [isFinalizingDraw, setIsFinalizingDraw] = useState<boolean>(false);
  const [loadingNext, setLoadingNext] = useState<boolean>(false);
  const [showConfetti, setShowConfetti] = useState<boolean>(false);
  const [actionLoading, setActionLoading] = useState<boolean>(false);

  // Duplicate-execution / double-click mutexes
  const drawExecutionLockRef = useRef<boolean>(false);
  const startBatchLockRef = useRef<boolean>(false);

  // Audio & Fullscreen
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const tickAudioRef = useRef<HTMLAudioElement | null>(null);
  const winAudioRef = useRef<HTMLAudioElement | null>(null);
  // Wheel spin phase (spin request in flight or wheel turning): the DRAW button is hidden, not replaced.
  const isWheelSpinPhase = (isSpinning || actionLoading) && !isFinalizingDraw;
  // Batches whose winner-reveal cheer already played (no replay on re-render / re-entry)
  const cheeredBatchIdsRef = useRef<Set<string>>(new Set());

  // Determine active prize and Thar special exception
  const activePrizeName =
    activeBatch?.currentWinner?.prize_name ||
    activeBatch?.revealedWinners?.[0]?.prize_name ||
    prizesList[0]?.name ||
    (activeLevel === 'ASM' ? 'Honda Activa' : activeLevel === 'RSM' ? 'Maruti Alto Car' : 'Lucky Draw Prize');

  const isTharPrize = [
    activePrizeName,
    activeBatch?.currentWinner?.prize_name,
    prizesList[0]?.name
  ]
    .filter(Boolean)
    .some((name) => String(name).toLowerCase().includes('thar'));

  // Responsive large TV/projector wheel sizing centered in viewport
  const [wheelSize, setWheelSize] = useState<number>(480);
  useEffect(() => {
    const updateSize = () => {
      if (typeof window === 'undefined') return;
      const w = window.innerWidth;
      const h = window.innerHeight;
      // Reserve extra vertical space ONLY when Thar slot-machine is displayed
      const reservedVertical = isTharPrize ? 420 : 300;
      const availableHeight = Math.max(220, h - reservedVertical);

      if (w < 640) {
        setWheelSize(Math.max(220, Math.min(w - 40, availableHeight, 340)));
      } else if (w < 1024) {
        setWheelSize(Math.max(260, Math.min(w * 0.55, availableHeight, 440)));
      } else {
        const maxFromWidth = Math.min(w * 0.44, 620);
        setWheelSize(Math.max(260, Math.min(maxFromWidth, availableHeight)));
      }
    };
    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, [isTharPrize]);

  // Preload the winner-reveal cheer so it starts exactly when the winners grid appears
  useEffect(() => {
    if (typeof Audio === 'undefined') return;
    if (!winAudioRef.current) {
      const audio = new Audio('/cheer.mp3');
      audio.preload = 'auto';
      audio.load();
      winAudioRef.current = audio;
    }
  }, []);

  // Muting also silences a cheer that is already playing
  useEffect(() => {
    if (isMuted && winAudioRef.current) {
      winAudioRef.current.pause();
      winAudioRef.current.currentTime = 0;
    }
  }, [isMuted]);

  const playSound = useCallback(
    (type: 'tick' | 'win') => {
      if (isMuted) return;
      try {
        if (type === 'win') {
          if (!winAudioRef.current) winAudioRef.current = new Audio('/cheer.mp3');
          winAudioRef.current.currentTime = 0;
          winAudioRef.current.play().catch(() => { });
        } else if (type === 'tick') {
          if (!tickAudioRef.current) tickAudioRef.current = new Audio('/sounds/tick.mp3');
          tickAudioRef.current.currentTime = 0;
          tickAudioRef.current.play().catch(() => { });
        }
      } catch {
        // Ignore audio autoplay fallback
      }
    },
    [isMuted]
  );

  /** Winner-reveal cheer: once per batch, respecting the mute button. */
  const playWinnerCheer = useCallback(
    (batchId: string | null | undefined) => {
      const key = String(batchId || '');
      if (key && cheeredBatchIdsRef.current.has(key)) return;
      if (key) cheeredBatchIdsRef.current.add(key);
      playSound('win');
    },
    [playSound]
  );

  // Full screen on the whole page; the icon follows the real state (Esc / F11 exits included)
  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => { });
    } else if (document.exitFullscreen) {
      document.exitFullscreen().catch(() => { });
    }
  };

  useEffect(() => {
    const onFullscreenChange = () => setIsFullscreen(!!document.fullscreenElement);
    onFullscreenChange();
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  // --- FETCH WORKFLOW STATUS ---
  const fetchStatus = useCallback(
    async (
      openPopupIfRequested = false,
      syncLevelToCurrent = false,
      background = false
    ): Promise<WorkflowStatus | null> => {
      // Only the latest request may update the screen
      const seq = ++statusRequestSeqRef.current;
      const isLatest = () => seq === statusRequestSeqRef.current;
      try {
        if (background) setStatusRefreshing(true);
        else setStatusLoading(true);
        const token = getAuthToken();
        // Campaign-wide status: every active ZSM in one list
        const res = await fetch('/api/draw/workflow/status', {
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        });
        const data: WorkflowStatus = await res.json();
        if (!isLatest()) return null;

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
          const firstId = targetPending.length > 0 ? getIdForLevelItem(targetPending[0], targetLevel) : null;
          if (background && !shouldSync) {
            // Keep the operator's current choice if it is still pending
            setSelectedScopeId((prev) =>
              prev !== null && targetPending.some((it) => getIdForLevelItem(it, targetLevel) === prev) ? prev : firstId
            );
          } else {
            setSelectedScopeId(firstId);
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
        if (isLatest()) setErrorMessage(err.message || 'Network error loading draw status.');
        return null;
      } finally {
        if (isLatest()) {
          setStatusLoading(false);
          setStatusRefreshing(false);
        }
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
    const previewItem = getPendingForLevel(status, activeLevel).find(
      (it) => getIdForLevelItem(it, activeLevel) === selectedScopeId
    );
    const previewZsmId = getZsmIdForLevelItem(previewItem);
    const zsmParam = previewZsmId ? `&zsmId=${previewZsmId}` : '';
    fetch(`/api/draw/prizes?drawLevel=${activeLevel}${zsmParam}&scopeId=${selectedScopeId}`, {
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
  }, [operator, showLocationPopup, selectedScopeId, activeLevel, status]);

  // Missing/insufficient ZSM allocation for the selected scope. The server refuses to start such a
  // draw anyway; this keeps START DRAW disabled while the error is on screen.
  const allocationError = useMemo(() => {
    const short = popupPrizesPreview.filter(
      (p: any) =>
        Boolean(p.missing_allocation) ||
        Number(p.remaining_quantity ?? p.available_quantity ?? 0) < Number(p.quantity || 1)
    );
    if (short.length === 0) return '';
    const list = short
      .map(
        (p: any) =>
          `${p.name} (need ${Number(p.quantity || 1)}, allocated ${Number(p.remaining_quantity ?? p.available_quantity ?? 0)})`
      )
      .join(', ');
    return `Missing/insufficient ${levelLabel('ZSM')} prize allocation for ${list}. Import approved allocations before starting.`;
  }, [popupPrizesPreview]);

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
    statusRequestSeqRef.current++; // drop any status response still in flight
    setStatusRefreshing(false);
  };

  // --- SHARED SCOPE/LOCATION INITIALIZER FOR WHEEL-ONLY DRAW ---
  const initializeScopeDraw = async (
    targetLevel: DrawLevel,
    targetScopeId: number,
    workflowSnapshot?: WorkflowStatus | null
  ) => {
    if (!operator || !targetScopeId) {
      setErrorMessage('Please select an eligible location or scope before starting the draw.');
      return;
    }
    if (startBatchLockRef.current || startingBatch) return;
    startBatchLockRef.current = true;
    setStartingBatch(true);
    setErrorMessage('');
    drawExecutionLockRef.current = false;

    try {
      // Client-side progression guard (backed up by backend assertLevelUnlocked)
      const wfCheck = workflowSnapshot || status;
      if (wfCheck) {
        // Campaign-wide rule (every ZSM); the reason text comes from the server
        if (targetLevel === 'ASM' && !wfCheck.bsm.isCompleted) {
          throw new Error(`Progression Blocked: ${wfCheck.asm.lockReason || `complete every ${levelLabel('BSM')} location of all ${levelPluralLabel('ZSM')} first.`}`);
        }
        if (targetLevel === 'RSM' && (!wfCheck.bsm.isCompleted || !wfCheck.asm.isCompleted)) {
          throw new Error(`Progression Blocked: ${wfCheck.rsm.lockReason || `complete every ${levelLabel('ASM')} scope of all ${levelPluralLabel('ZSM')} first.`}`);
        }
        if (
          targetLevel === 'ZSM' &&
          (!wfCheck.bsm.isCompleted || !wfCheck.asm.isCompleted || !wfCheck.rsm.isCompleted)
        ) {
          throw new Error(`Progression Blocked: ${wfCheck.zsm.lockReason || `complete every ${levelLabel('RSM')} scope of all ${levelPluralLabel('ZSM')} first.`}`);
        }
      }

      const token = getAuthToken();
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      };
      const wf = workflowSnapshot || status;

      // Resolve display metadata for selected scope
      const pendingAtLevel = getPendingForLevel(wf, targetLevel);
      const matchedItem = pendingAtLevel.find((it) => getIdForLevelItem(it, targetLevel) === targetScopeId);
      // The scope's own ZSM (campaign-wide list); the server resolves it from the scope when absent
      const zsmId = getZsmIdForLevelItem(matchedItem);
      const zsmParam = zsmId ? `&zsmId=${zsmId}` : '';
      const scopeName = matchedItem ? getNameForLevelItem(matchedItem, targetLevel) : `Scope #${targetScopeId}`;
      const bsmName = targetLevel === 'BSM' ? matchedItem?.bsm_name || null : null;

      // 1. Fetch allocated prizes for this location/scope (needed to detect Thar exception and prizes)
      const prizesRes = await fetch(
        `/api/draw/prizes?drawLevel=${targetLevel}${zsmParam}&scopeId=${targetScopeId}`,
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
          ...(zsmId ? { zsmId } : {}),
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
      setErrorMessage(err?.message || 'Unable to initialize location draw.');
      if (String(err?.message || '').includes('Progression Blocked')) {
        await fetchStatus(true, true);
      }
    } finally {
      startBatchLockRef.current = false;
      setStartingBatch(false);
    }
  };

  // --- START SELECTED LOCATION / SCOPE FROM POPUP ---
  const handleStartSelectedDraw = async () => {
    const targetId = selectedScopeId || (selectedItem ? getIdForLevelItem(selectedItem, activeLevel) : null);
    if (!targetId) {
      setErrorMessage('Please select an eligible pending location or scope to start the draw.');
      return;
    }
    await initializeScopeDraw(activeLevel, targetId);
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
          featuredWinner: targetWinner,
          drawLevel: activeScope.drawLevel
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
      playWinnerCheer(activeBatch.batchId);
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
    const drawnLevel = activeLevel;
    const drawnScopeId = activeScope?.scopeId ? Number(activeScope.scopeId) : null;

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

    // 5. Show the list the screen already has straight away, with the just-drawn scope marked Completed,
    //    and refresh it from the server in the background (START DRAW waits for the refreshed list).
    if (status && drawnScopeId) {
      const local = markScopeCompletedLocally(status, drawnLevel, drawnScopeId);
      setStatus(local);
      const pending = getPendingForLevel(local, drawnLevel);
      setSelectedScopeId(pending.length > 0 ? getIdForLevelItem(pending[0], drawnLevel) : null);
      setStatusRefreshing(true);
      setShowLocationPopup(true);
      setLoadingNext(false);
      void fetchStatus(true, false, true);
      return;
    }

    try {
      // No list on screen yet: fetch it first, then open the location selection popup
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
            <div className="inline-flex p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 mb-3">
              <Trophy className="w-8 h-8 text-[#fbbf24]" />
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
                  <RotateCw className="w-4 h-4 animate-spin text-slate-950" />
                  <span>VERIFYING...</span>
                </>
              ) : (
                <span>ENTER DRAW</span>
              )}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Pending & dropdown items for active level (BSM shows all eligible locations including completed)
  const pendingItems: any[] = getPendingForLevel(status, activeLevel);
  const dropdownItems: any[] =
    activeLevel === 'BSM'
      ? (status?.bsm?.eligibleLocations && status.bsm.eligibleLocations.length > 0
          ? status.bsm.eligibleLocations
          : [...(status?.bsm?.pendingLocations || []), ...(status?.bsm?.completedLocations || [])])
      : pendingItems;
  const selectedItem =
    pendingItems.find((item) => getIdForLevelItem(item, activeLevel) === selectedScopeId) || pendingItems[0] || null;

  const isCurrentLevelCompleted =
    (activeLevel === 'BSM' && status?.bsm.isCompleted) ||
    (activeLevel === 'ASM' && status?.asm.isCompleted) ||
    (activeLevel === 'RSM' && status?.rsm.isCompleted) ||
    (activeLevel === 'ZSM' && status?.zsm.isCompleted);

  const nextSequentialLevel: DrawLevel | null =
    activeLevel === 'BSM' ? 'ASM' : activeLevel === 'ASM' ? 'RSM' : activeLevel === 'RSM' ? 'ZSM' : null;

  const winnersList: any[] = activeBatch?.revealedWinners || [];
  const totalDeclared = activeBatch?.revealedWinnersCount || winnersList.length;
  const totalAllocated = activeBatch?.totalWinnersCount || winnersList.length;

  // Deterministic responsive grid modifier class (1 col mobile, 2 cols @768px+, 3 cols @1280px+)
  const winnerGridClass =
    winnersList.length <= 1
      ? 'winners-card-grid winners-card-grid--single'
      : winnersList.length === 2
        ? 'winners-card-grid winners-card-grid--two'
        : winnersList.length === 3
          ? 'winners-card-grid winners-card-grid--three'
          : 'winners-card-grid';

  // --- RENDER 2: DEDICATED FULL-SCREEN DRAW INTERFACE (WHEEL-ONLY OR FULL-SCREEN WINNERS) ---
  return (
    <div
      className="dl-stage dl-stage-bg fixed inset-0 w-screen h-screen text-white flex flex-col overflow-hidden select-none"
      data-level={activeScope?.drawLevel || activeLevel}
    >
      {showConfetti && <Confetti />}

      {/* Minimal Uncluttered Top Bar */}
      <header className="dl-topbar h-16 shrink-0 px-5 lg:px-10 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <span className="dl-badge dl-badge-accent shrink-0">
            {levelLabel(activeLevel, 'upper')} LEVEL
          </span>

          {stage === 'WHEEL_READY' && activeScope && (
            <div className="flex items-center gap-2 min-w-0" style={{ color: 'var(--dl-text-hi)' }}>
              <MapPin className="w-5 h-5 shrink-0" style={{ color: 'var(--dl-gold-300)' }} />
              <span className="dl-display truncate" style={{ fontSize: 'var(--dl-fs-md)', fontWeight: 800 }}>
                {activeScope.scopeName}
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!isSpinning && !isFinalizingDraw && stage === 'WHEEL_READY' && (
            <button
              type="button"
              onClick={() => {
                setErrorMessage('');
                setShowLocationPopup(true);
              }}
              className="dl-badge dl-badge-outline cursor-pointer h-10"
            >
              <MapPin className="w-4 h-4" />
              <span>{activeLevel === 'BSM' ? 'Locations' : `${levelLabel(activeLevel)} Scopes`}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsMuted(!isMuted)}
            className="dl-icon-btn cursor-pointer"
            title={isMuted ? 'Unmute Sound' : 'Mute Sound'}
          >
            {isMuted ? <VolumeX className="w-5 h-5" style={{ color: 'var(--dl-danger)' }} /> : <Volume2 className="w-5 h-5" style={{ color: 'var(--dl-gold-300)' }} />}
          </button>
          <button
            type="button"
            id="draw-fullscreen-toggle"
            onClick={toggleFullscreen}
            className="dl-icon-btn cursor-pointer"
            title={isFullscreen ? 'Exit full screen' : 'Full screen'}
            aria-label={isFullscreen ? 'Exit full screen' : 'Full screen'}
          >
            {isFullscreen ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
          </button>
          <button
            type="button"
            onClick={handleExitDraw}
            className="dl-icon-btn cursor-pointer"
            title="Lock Draw Screen"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Error Bar if any */}
      {errorMessage && (
        <div className="mx-6 mt-3 p-3 bg-red-950/85 border border-red-500/50 rounded-xl text-red-200 text-xs sm:text-sm flex items-center justify-between shrink-0 z-30">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button type="button" onClick={() => setErrorMessage('')} className="text-red-300 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* VIEW A: SEPARATE FULL-SCREEN WINNERS DECLARED PAGE (WHEEL HIDDEN) */}
      {stage === 'WINNERS_SCREEN' && activeBatch?.isCompleted ? (
        <div
          id="fullscreen-winners-page"
          className="flex-1 min-h-0 flex flex-col"
        >
          {/* Celebration Header */}
          <div className="shrink-0 px-6 lg:px-12 pt-5 pb-4 flex flex-col sm:flex-row items-center justify-between gap-5 border-b" style={{ borderColor: 'var(--dl-line)' }}>
            <div className="flex items-center gap-5 text-center sm:text-left min-w-0">
              <div className="dl-medallion w-16 h-16 lg:w-20 lg:h-20 shrink-0">
                <Trophy className="w-8 h-8 lg:w-10 lg:h-10" />
              </div>
              <div className="min-w-0">
                <span className="dl-eyebrow" style={{ color: 'var(--dl-accent)' }}>
                  {levelLabel(activeScope?.drawLevel || activeLevel)} Level &middot; Lucky Draw
                </span>
                <h1 className="dl-display dl-gold-text uppercase mt-1" style={{ fontSize: 'clamp(32px, 3.4vw, 56px)' }}>
                  WINNERS DECLARED
                </h1>
                <p className="mt-1.5 font-semibold truncate" style={{ fontSize: 'var(--dl-fs-md)', color: 'var(--dl-text-md)' }}>
                  {activeScope?.scopeName}
                  {activeScope?.bsmName ? ` • ${levelLabel('BSM')}: ${activeScope.bsmName}` : ''}
                </p>
              </div>
            </div>

            <div className="dl-panel px-7 py-4 text-center shrink-0" style={{ boxShadow: 'var(--dl-shadow-accent)' }}>
              <span className="dl-eyebrow block">Total Gifts Declared</span>
              <span className="dl-num block mt-1" style={{ fontSize: 'clamp(32px, 3vw, 48px)', color: 'var(--dl-text-hi)' }}>
                <span style={{ color: 'var(--dl-accent)' }}>{totalDeclared}</span>
                <span style={{ color: 'var(--dl-text-lo)' }}> / </span>
                {totalAllocated}
              </span>
            </div>
          </div>

          {/* Complete Winners List Grid — Readable from a Distance */}
          <div className="flex-1 min-h-0 w-full overflow-y-auto overflow-x-hidden px-4 sm:px-8 lg:px-12 py-5">
            <div className={winnerGridClass}>
              {winnersList.map((w: any, idx: number) => (
                <div
                  key={w.id || `${w.coupon_id}-${idx}`}
                  className="winner-card dl-card dl-winner-card dl-enter w-full min-w-0 h-full px-5 py-4 lg:px-6 flex flex-col gap-2.5"
                  style={{ ['--dl-delay' as any]: `${Math.min(idx, 24) * 40}ms` }}
                >
                  {/* Winner # */}
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <span className="dl-badge dl-badge-accent shrink-0">
                      WINNER #{w.reveal_order || idx + 1}
                    </span>
                  </div>

                  {/* Customer Name (largest text on the card) + Loan No */}
                  <div className="min-w-0 w-full space-y-1.5">
                    <h2
                      className="dl-winner-name whitespace-normal"
                      style={{ wordBreak: 'normal', overflowWrap: 'anywhere' }}
                      title={w.customer_name || undefined}
                    >
                      {w.customer_name || 'Dhanlakshmi Customer'}
                    </h2>

                    <div
                      className="flex items-center gap-2 font-semibold min-w-0"
                      style={{ fontSize: 'var(--dl-fs-sm)', color: 'var(--dl-text-md)' }}
                      data-testid="winner-card-loan"
                    >
                      <FileText className="w-4 h-4 shrink-0" style={{ color: 'var(--dl-gold-400)' }} />
                      <span className="truncate dl-mono" title={getWinnerLoanNumber(w) || undefined}>
                        Loan No: {getWinnerLoanNumber(w) || 'Not Available'}
                      </span>
                    </div>
                  </div>

                  {/* Prize */}
                  <div
                    className="flex items-center gap-2.5 px-3.5 py-2 min-w-0"
                    style={{ borderRadius: 'var(--dl-radius-md)', background: 'var(--dl-accent-soft)', border: '1px solid var(--dl-line)' }}
                  >
                    <Gift className="w-5 h-5 shrink-0" style={{ color: 'var(--dl-gold-300)' }} />
                    <span className="dl-display truncate" style={{ fontSize: 'var(--dl-fs-md)', fontWeight: 800, color: 'var(--dl-gold-200)' }}>
                      {w.prize_name || activePrizeName}
                    </span>
                  </div>

                  {/* Retailer + Coupon */}
                  <div
                    className="mt-auto pt-2.5 border-t dl-divider flex items-center justify-between gap-3 min-w-0"
                    style={{ fontSize: 'var(--dl-fs-xs)', color: 'var(--dl-text-lo)' }}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Store className="w-4 h-4 shrink-0" />
                      <span className="truncate" title={w.shop_name || undefined}>{w.shop_name || '—'}</span>
                    </div>
                    <div className="flex items-center gap-1.5 min-w-0 shrink-0 max-w-[50%]" title={w.coupon_id}>
                      <Ticket className="w-4 h-4 shrink-0" style={{ color: 'var(--dl-gold-400)' }} />
                      <span className="truncate dl-mono font-semibold" style={{ color: 'var(--dl-text-md)' }}>{w.coupon_id}</span>
                    </div>
                  </div>

                  {isTharPrize && w.loan_number && (
                    <div className="pt-2 border-t dl-divider dl-mono" style={{ fontSize: 'var(--dl-fs-xs)', color: 'var(--dl-gold-200)' }}>
                      Official Loan No: <strong style={{ color: 'var(--dl-text-hi)' }}>{w.loan_number}</strong>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Bottom Prominent NEXT Button */}
          <div className="dl-topbar shrink-0 py-4 px-6 flex items-center justify-center" style={{ borderTop: '1px solid var(--dl-line)', borderBottom: 'none' }}>
            <button
              id="winners-next-button"
              type="button"
              onClick={handleNextAfterWinners}
              disabled={loadingNext}
              className="dl-btn-gold px-16 py-4 cursor-pointer flex items-center justify-center gap-3"
              style={{ fontSize: 'var(--dl-fs-lg)', minWidth: 280 }}
            >
              {loadingNext ? (
                <>
                  <RotateCw className="w-6 h-6 animate-spin" />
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
            {/* Scope title (same height in every phase, so the wheel never moves) */}
            <div className="text-center mb-4 shrink-0">
              <span className="dl-eyebrow" style={{ color: 'var(--dl-accent)' }}>
                {levelLabel(activeScope?.drawLevel || activeLevel)} Level &middot; Lucky Draw &middot; {activeBatch.totalWinnersCount} Gifts
              </span>
              <h2 className="dl-display dl-gold-text mt-1.5 truncate max-w-[80vw]" style={{ fontSize: 'clamp(26px, 2.6vw, 44px)' }}>
                {activeScope?.scopeName}
              </h2>
            </div>
            <SpinWheel
              segments={wheelSegments}
              winningIndex={winningIndex}
              isSpinning={isSpinning}
              onSpinEnd={handleSpinEnd}
              prizeName={activePrizeName}
              size={wheelSize}
              spinDurationMs={getSpinDurationMs(activeScope?.drawLevel || activeLevel)}
              variant="broadcast"
              showSlotMachine={isTharPrize}
              winningLoanNumber={
                isTharPrize
                  ? activeBatch?.currentWinner?.loan_number || activeBatch?.currentWinner?.coupon_id || null
                  : null
              }
              winnerCustomerName={isTharPrize ? activeBatch?.currentWinner?.customer_name || null : null}
            />

            {/* Single Centered DRAW Action Button.
                While the wheel spins the button is hidden (no "drawing" label, no replacement) but keeps
                its space, so the wheel and countdown stay centred. handleClickDraw keeps its own guards. */}
            <div className="mt-6 flex flex-col items-center justify-center shrink-0">
              <button
                id="wheel-draw-button"
                type="button"
                onClick={handleClickDraw}
                disabled={isSpinning || actionLoading || isFinalizingDraw}
                aria-hidden={isWheelSpinPhase}
                tabIndex={isWheelSpinPhase ? -1 : undefined}
                style={{ fontSize: 'var(--dl-fs-xl)', minWidth: 300 }}
                className={`dl-btn-gold px-16 py-4 cursor-pointer flex items-center justify-center gap-3${isWheelSpinPhase ? ' invisible pointer-events-none' : ''}`}
              >
                {isFinalizingDraw ? (
                  <>
                    <RotateCw className="w-7 h-7 animate-spin" />
                    <span>DECLARING ALL WINNERS...</span>
                  </>
                ) : (
                  <>
                    <Play className="w-7 h-7" style={{ fill: 'currentColor' }} />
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
                Loading Available {activeLevel === 'BSM' ? 'Locations' : `${levelLabel(activeLevel)} Scopes`}...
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
                  {' '}excluded from draw eligibility (missing active {levelLabel('BSM')} / location mapping).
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
                  All eligible {levelLabel('BSM')}, {levelLabel('ASM')}, {levelLabel('RSM')}, and {levelLabel('ZSM')} draws have been declared and saved.
                </p>
                <div className="grid grid-cols-4 gap-3 pt-2">
                  <div className="p-3 bg-slate-900/70 rounded-xl border border-slate-800">
                    <span className="block text-xl font-black text-amber-400">{status.bsm.completedCount}</span>
                    <span className="text-[10px] text-slate-400 uppercase font-bold">{levelLabel('BSM')} Locations</span>
                  </div>
                  <div className="p-3 bg-slate-900/70 rounded-xl border border-slate-800">
                    <span className="block text-xl font-black text-amber-400">{status.asm.completedCount}</span>
                    <span className="text-[10px] text-slate-400 uppercase font-bold">{levelLabel('ASM')} Draws</span>
                  </div>
                  <div className="p-3 bg-slate-900/70 rounded-xl border border-slate-800">
                    <span className="block text-xl font-black text-amber-400">{status.rsm.completedCount}</span>
                    <span className="text-[10px] text-slate-400 uppercase font-bold">{levelLabel('RSM')} Draws</span>
                  </div>
                  <div className="p-3 bg-slate-900/70 rounded-xl border border-slate-800">
                    <span className="block text-xl font-black text-amber-400">{status.zsm.completedCount}</span>
                    <span className="text-[10px] text-slate-400 uppercase font-bold">{levelLabel('ZSM')} Draws</span>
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
                    {levelLabel(activeLevel, 'upper')} LEVEL COMPLETED
                  </h2>
                  <p className="text-sm text-slate-300 mt-1">
                    All eligible {levelLabel(activeLevel)} draws and allocated gifts have been declared.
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
                  <span>PROCEED TO {levelLabel(nextSequentialLevel, 'upper')} LEVEL</span>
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
                    const lvlLockReason =
                      lvl === 'ASM' ? status?.asm.lockReason : lvl === 'RSM' ? status?.rsm.lockReason : lvl === 'ZSM' ? status?.zsm.lockReason : null;
                    return (
                      <React.Fragment key={lvl}>
                        {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-slate-600 shrink-0" />}
                        <div
                          title={lvlLocked ? lvlLockReason || `${levelLabel(lvl)} locked` : status?.progress?.[lvl]?.label || levelLabel(lvl)}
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
                          <span>{levelLabel(lvl)}</span>
                        </div>
                      </React.Fragment>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                  <div>
                    <span className="px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-amber-500 text-slate-950">
                      {levelLabel(activeLevel, 'upper')} LEVEL
                    </span>
                    <h2 className="text-xl font-black text-amber-200 mt-2">
                      {activeLevel === 'BSM' ? `Select ${levelLabel('BSM')} Location for Draw` : `Select Pending ${levelLabel(activeLevel)} Scope`}
                    </h2>
                    {status?.progress?.[activeLevel]?.label && (
                      <p
                        className="text-[11px] font-bold text-slate-400 mt-1"
                        data-testid="campaign-level-progress"
                        title={`All ${levelPluralLabel('ZSM')}: completed / eligible (per ${levelLabel('ZSM')})`}
                      >
                        {status.progress[activeLevel].label}
                      </p>
                    )}
                  </div>
                  <div className="text-right text-xs text-slate-400">
                    <span className="flex items-center justify-end gap-1.5 font-bold text-amber-300">
                      {statusRefreshing && (
                        <RotateCw
                          className="w-3.5 h-3.5 animate-spin text-amber-400"
                          aria-label="Refreshing list"
                          data-testid="status-refreshing"
                        />
                      )}
                      {pendingItems.length} Pending
                    </span>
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
                      <span>Loading eligible {levelLabel(activeLevel)} scopes...</span>
                    </div>
                  ) : pendingItems.length > 0 ? (
                    <>
                      <div>
                        <label className="block text-xs font-bold text-amber-300 uppercase tracking-wider mb-2">
                          {activeLevel === 'BSM'
                            ? 'Available Locations (Pending Gifts)'
                            : `Available ${levelLabel(activeLevel)} Draw Scopes`}
                        </label>
                      <select
                        value={selectedScopeId || getIdForLevelItem(pendingItems[0], activeLevel)}
                        onChange={(e) => {
                          setSelectedScopeId(Number(e.target.value));
                          setErrorMessage('');
                        }}
                        className="w-full bg-[#0a121e] border-2 border-amber-500/40 focus:border-amber-400 rounded-2xl px-4 py-3 text-white font-bold text-sm sm:text-base focus:outline-none cursor-pointer"
                      >
                        {dropdownItems.map((item) => {
                          const id = getIdForLevelItem(item, activeLevel);
                          const name = getNameForLevelItem(item, activeLevel);
                          const zsmTag = item.zsm_name ? ` — ${levelLabel('ZSM')}: ${item.zsm_name}` : '';
                          const bsmTag = activeLevel === 'BSM' && item.bsm_name ? ` — ${levelLabel('BSM')}: ${item.bsm_name}` : '';
                          const allocTag = !item.is_completed && item.allocation_missing ? ' — allocation missing' : '';
                          const prog = item.is_completed
                            ? ` — Completed (${item.total_gifts} Gifts)`
                            : item.active_batch
                              ? ` [In Progress: ${item.active_batch.revealed_winners_count}/${item.active_batch.total_winners_count} Declared]`
                              : ` — ${item.total_gifts} Gifts`;
                          return (
                            <option key={id} value={id} disabled={Boolean(item.is_completed)}>
                              {name}
                              {zsmTag}
                              {bsmTag} — {item.customer_assigned_coupons} Coupons
                              {prog}
                              {allocTag}
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    {selectedItem && (
                      <div className="dl-card p-5 space-y-4" style={{ boxShadow: 'var(--dl-shadow-accent)' }}>
                        <div className="flex items-center justify-between gap-4">
                          <div className="min-w-0">
                            <span className="dl-eyebrow block">Selected</span>
                            <strong className="dl-display block truncate mt-1" style={{ fontSize: 'var(--dl-fs-lg)', fontWeight: 800 }}>
                              {getNameForLevelItem(selectedItem, activeLevel)}
                            </strong>
                          </div>
                          <div className="text-right shrink-0">
                            <span className="dl-num block" style={{ fontSize: 'var(--dl-fs-2xl)', color: 'var(--dl-accent)', lineHeight: 1 }}>
                              {selectedItem.total_gifts}
                            </span>
                            <span className="dl-eyebrow">Total Gifts</span>
                          </div>
                        </div>

                        {popupPrizesPreview.length > 0 && (
                          <div className="space-y-3 pt-4 border-t dl-divider">
                            <div className="flex flex-wrap gap-2">
                              {popupPrizesPreview.slice(0, 8).map((p: any, i: number) => {
                                const rem = Number(p.remaining_quantity ?? p.available_quantity ?? 0);
                                const needQty = Number(p.quantity || 1);
                                const isShort = Boolean(p.missing_allocation) || rem < needQty;
                                return (
                                  <span
                                    key={i}
                                    className="inline-flex items-center gap-2 pl-3 pr-1.5 py-1 font-semibold"
                                    style={{
                                      fontSize: 'var(--dl-fs-xs)',
                                      borderRadius: 'var(--dl-radius-pill)',
                                      background: isShort ? 'var(--dl-danger-soft)' : 'rgba(255,255,255,0.04)',
                                      border: `1px solid ${isShort ? 'rgba(243,145,145,0.45)' : 'var(--dl-line)'}`,
                                      color: isShort ? 'var(--dl-danger)' : 'var(--dl-gold-200)',
                                    }}
                                  >
                                    <Gift className="w-4 h-4 shrink-0" />
                                    {p.name}
                                    <span
                                      className="dl-num px-2 py-0.5"
                                      style={{ fontSize: 'var(--dl-fs-2xs)', borderRadius: 'var(--dl-radius-pill)', background: isShort ? 'rgba(243,145,145,0.18)' : 'var(--dl-accent-soft)', color: isShort ? 'var(--dl-danger)' : 'var(--dl-text-hi)' }}
                                    >
                                      x{needQty}
                                      {isShort ? ` (${rem} left)` : ''}
                                    </span>
                                  </span>
                                );
                              })}
                              {popupPrizesPreview.length > 8 && (
                                <span className="px-2 py-1 font-semibold" style={{ fontSize: 'var(--dl-fs-xs)', color: 'var(--dl-text-lo)' }}>
                                  +{popupPrizesPreview.length - 8} more prizes
                                </span>
                              )}
                            </div>
                            {allocationError && (
                              <div className="p-3 flex items-start gap-2.5" style={{ fontSize: 'var(--dl-fs-xs)', borderRadius: 'var(--dl-radius-md)', background: 'var(--dl-danger-soft)', border: '1px solid rgba(243,145,145,0.45)', color: 'var(--dl-danger)' }}>
                                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                                <span>{allocationError}</span>
                              </div>
                            )}
                          </div>
                        )}

                        {Number(selectedItem?.excluded_no_loan_number_count || 0) > 0 && (
                          <div className="p-3 flex items-center gap-2.5" style={{ fontSize: 'var(--dl-fs-xs)', borderRadius: 'var(--dl-radius-md)', background: 'rgba(242,194,107,0.1)', border: '1px solid rgba(242,194,107,0.4)', color: 'var(--dl-warning)' }}>
                            <AlertCircle className="w-5 h-5 shrink-0" />
                            <span>
                              Warning: {selectedItem.excluded_no_loan_number_count} customer(s) in this scope are excluded because their loan number is missing.
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    {errorMessage && (
                      <div
                        role="alert"
                        className="p-3 flex items-start justify-between gap-2"
                        style={{ fontSize: 'var(--dl-fs-xs)', borderRadius: 'var(--dl-radius-md)', background: 'var(--dl-danger-soft)', border: '1px solid rgba(243,145,145,0.5)', color: 'var(--dl-danger)' }}
                      >
                        <div className="flex items-start gap-2">
                          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                          <span>{errorMessage}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setErrorMessage('')}
                          className="text-red-300 hover:text-white cursor-pointer shrink-0"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handleStartSelectedDraw}
                      disabled={startingBatch || statusRefreshing || !selectedItem || Boolean(allocationError)}
                      title={allocationError || (statusRefreshing ? 'Refreshing the list…' : undefined)}
                      className="dl-btn-gold w-full py-4 px-6 cursor-pointer flex items-center justify-center gap-3"
                      style={{ fontSize: 'var(--dl-fs-md)' }}
                    >
                      {startingBatch ? (
                        <>
                          <RotateCw className="w-6 h-6 animate-spin" />
                          <span>LOADING LOCATION DRAW...</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-6 h-6" style={{ fill: 'currentColor' }} />
                          <span>
                            START DRAW FOR {getNameForLevelItem(selectedItem, activeLevel).toUpperCase()}
                          </span>
                        </>
                      )}
                    </button>
                  </>
                ) : (
                  <div className="p-4 bg-amber-500/10 border border-amber-500/30 rounded-2xl text-amber-200 text-xs text-center">
                    {statusRefreshing ? (
                      <span className="inline-flex items-center gap-2">
                        <RotateCw className="w-4 h-4 animate-spin text-amber-400" />
                        Updating {levelLabel(activeLevel)} list...
                      </span>
                    ) : (
                      <>No pending eligible scopes found at {levelLabel(activeLevel)} level.</>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
