import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Loader2, PlayCircle, CheckCircle2, RefreshCw, Sparkles, ExternalLink } from 'lucide-react';
import SpinWheel, { WheelSegment } from '../../components/draw/SpinWheel';
import LoanNumberSlotMachine from '../../components/draw/LoanNumberSlotMachine';
import Confetti from '../../components/draw/Confetti';

export function AdminSpinWheel() {
  const { prizeId } = useParams();
  const navigate = useNavigate();
  
  const [prize, setPrize] = useState<any>(null);
  const [winner, setWinner] = useState<any>(null);
  const [initialSegments, setInitialSegments] = useState<WheelSegment[]>([]);
  const [wheelData, setWheelData] = useState<{ segments: WheelSegment[]; winningIndex: number } | null>(null);
  
  const [phase, setPhase] = useState<'idle' | 'drawing' | 'spinning' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    // Fetch prize details and preview segments
    const fetchPrizeAndPreview = async () => {
      try {
        const token = sessionStorage.getItem("admin_token") || localStorage.getItem("admin_token") || "";
        const [prizeRes, previewRes] = await Promise.all([
          fetch('/api/admin/prizes', {
            headers: token ? { 'Authorization': `Bearer ${token}` } : {}
          }),
          fetch(`/api/draw/preview/${prizeId}`, {
            headers: { 'Authorization': `Bearer ${token}` }
          }).catch(() => null)
        ]);

        const prizes = await prizeRes.json();
        const p = Array.isArray(prizes) ? prizes.find((x: any) => x.id === Number(prizeId)) : null;
        if (p) {
          setPrize(p);
        } else {
          setErrorMessage("Prize not found");
          setPhase('error');
        }

        if (previewRes && previewRes.ok) {
          const previewData = await previewRes.json();
          if (previewData.success && Array.isArray(previewData.segments) && previewData.segments.length > 0) {
            setInitialSegments(previewData.segments);
          }
        }
      } catch (err) {
        setErrorMessage("Failed to load prize details");
        setPhase('error');
      } finally {
        setLoading(false);
      }
    };
    fetchPrizeAndPreview();
  }, [prizeId]);

  const startDraw = async () => {
    if (isSubmitting || prize?.remaining_quantity <= 0) return;
    setIsSubmitting(true);
    setPhase('drawing');
    setErrorMessage("");
    
    try {
      const token = sessionStorage.getItem("admin_token") || localStorage.getItem("admin_token") || "";
      const res = await fetch('/api/draw/execute', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ prizeId: prize.id })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setWinner(data.winners[0]);
        setWheelData({
          segments: data.wheelSegments || [],
          winningIndex: typeof data.winningIndex === 'number' ? data.winningIndex : 0
        });
        setPrize((prev: any) => ({ 
          ...prev, 
          remaining_quantity: prev.remaining_quantity - 1, 
          drawn_quantity: prev.drawn_quantity + 1 
        }));
        // Transition to live spinning wheel animation
        setPhase('spinning');
      } else {
        setErrorMessage(data.message || "Failed to generate winner");
        setPhase('error');
      }
    } catch (err) {
      setErrorMessage("Server connection error");
      setPhase('error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAdminWheelSpinEnd = (winningSegment: WheelSegment) => {
    setPhase('success');
  };

  const handleClearAndNext = async () => {
    try {
      const token = sessionStorage.getItem("admin_token") || localStorage.getItem("admin_token") || "";
      await fetch('/api/draw/clear', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` }
      });
    } catch (err) {
      console.error("Failed to clear live screen", err);
    }
    setPhase('idle');
    setWinner(null);
    setWheelData(null);
  };

  const maskMobile = (mobile: string) => {
    if (!mobile) return 'N/A';
    const clean = mobile.replace(/\D/g, '');
    if (clean.length < 4) return '******';
    return `+91 ******${clean.slice(-4)}`;
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <Loader2 className="w-12 h-12 animate-spin text-[#1557B0]" />
      </div>
    );
  }

  const activeSegments = wheelData?.segments || (initialSegments.length > 0 ? initialSegments : undefined);
  const activeWinningIndex = wheelData?.winningIndex ?? 0;

  return (
    <div className="min-h-screen bg-[#F7F8FA] font-sans p-4 sm:p-8">
      {/* Top Header Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6 max-w-4xl mx-auto">
        <button 
          onClick={() => navigate('/admin/draws')}
          className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 font-medium text-gray-700 shadow-sm transition-colors cursor-pointer w-fit"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Dashboard
        </button>
        {/* Temporarily hidden per user request; easily restored by uncommenting:
        <div className="flex items-center gap-3">
          <a
            href="/admin/live-screen"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-[#0B1F3A] to-[#1557B0] hover:from-[#1557B0] hover:to-[#0B1F3A] text-white rounded-lg font-bold text-xs shadow-sm transition-all uppercase tracking-wider"
          >
            <PlayCircle className="w-4 h-4 text-[#C79A3B]" />
            <span>Open Broadcast Screen</span>
            <ExternalLink className="w-3.5 h-3.5 opacity-70" />
          </a>
        </div>
        */}
      </div>

      <div className="max-w-4xl mx-auto">
        <div className="bg-white rounded-2xl shadow-xl overflow-hidden border border-gray-100">
          {/* Header Title */}
          <div className="bg-gradient-to-r from-[#0B1F3A] to-[#1557B0] p-6 sm:p-8 text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-black mb-1">Remote Control: Tier 1 Spin Draw</h1>
              <p className="text-blue-100 font-medium text-sm">Conduct the live lucky draw with synchronized real-time wheel animation</p>
            </div>
            <div className="px-3.5 py-1.5 rounded-full bg-white/10 border border-white/20 text-xs font-bold uppercase tracking-wider text-yellow-300 w-fit">
              Tier 1 Live Draw
            </div>
          </div>

          <div className="p-6 sm:p-8">
            {/* Prize Overview Card */}
            <div className="flex flex-col sm:flex-row gap-6 mb-8 bg-gray-50/70 p-6 rounded-2xl border border-gray-200/80 items-center sm:items-stretch">
              <div className="flex-1 text-center sm:text-left">
                <h2 className="text-2xl font-black text-[#0B1F3A] mb-1">{prize?.name}</h2>
                <div className="inline-block bg-[#C79A3B]/10 text-[#C79A3B] border border-[#C79A3B]/20 px-3 py-0.5 rounded-full text-xs font-bold mb-4">
                  Tier 1 Mega Prize (Single Winner Draw)
                </div>
                <div className="grid grid-cols-2 gap-4 mt-2">
                  <div className="bg-white p-3.5 rounded-xl border border-gray-200 shadow-xs">
                    <p className="text-xs text-gray-500 font-medium">Total Quantity</p>
                    <p className="text-xl font-black text-gray-900">{prize?.total_quantity}</p>
                  </div>
                  <div className="bg-white p-3.5 rounded-xl border border-gray-200 shadow-xs">
                    <p className="text-xs text-gray-500 font-medium">Remaining</p>
                    <p className="text-xl font-black text-emerald-600">{prize?.remaining_quantity}</p>
                  </div>
                </div>
              </div>
              
              {prize?.image_url && (
                <div className="w-36 h-36 sm:w-44 sm:h-44 rounded-xl overflow-hidden shadow-sm border-2 border-white bg-white shrink-0 flex items-center justify-center p-2">
                  <img src={prize.image_url} alt={prize.name} className="w-full h-full object-contain" />
                </div>
              )}
            </div>

            {/* ACTION AREA: WHEEL + CONTROLS */}
            <div className="bg-gradient-to-b from-[#140802] to-[#071426] rounded-3xl p-6 sm:p-10 border-2 border-[#C79A3B]/40 text-center relative overflow-hidden flex flex-col items-center shadow-2xl">
              {phase === 'success' && <Confetti />}

              {/* Status Pill */}
              <div className="mb-4 z-20">
                {phase === 'idle' && (
                  <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-black/60 border border-emerald-400/50 rounded-full text-emerald-300 text-xs font-bold uppercase tracking-widest shadow-md">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                    Wheel Ready • Live Broadcast Synchronized
                  </div>
                )}
                {phase === 'drawing' && (
                  <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-black/60 border border-amber-400/50 rounded-full text-amber-300 text-xs font-bold uppercase tracking-widest shadow-md animate-pulse">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
                    Selecting Authoritative Winner & Locking Result...
                  </div>
                )}
                {phase === 'spinning' && (
                  <div className="inline-flex items-center gap-2 px-5 py-2 bg-black/60 border border-blue-400/50 rounded-full text-blue-300 text-xs font-extrabold uppercase tracking-widest shadow-lg animate-pulse">
                    <span className="w-2.5 h-2.5 rounded-full bg-blue-400 animate-ping"></span>
                    Live Wheel Spinning • Decelerating to Selected Winner
                  </div>
                )}
                {phase === 'success' && (
                  <div className="inline-flex items-center gap-2 px-5 py-2 bg-emerald-950/80 border border-emerald-400 rounded-full text-emerald-200 text-xs font-black uppercase tracking-widest shadow-lg">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    Draw Complete • Winner Officially Landed & Recorded
                  </div>
                )}
              </div>

              {/* THE WHEEL IS ALWAYS PROMINENTLY VISIBLE BEFORE & DURING DRAW */}
              <div className="flex flex-col items-center justify-center z-10 w-full">
                <SpinWheel 
                  segments={activeSegments}
                  winningIndex={activeWinningIndex}
                  isSpinning={phase === 'spinning'}
                  onSpinEnd={handleAdminWheelSpinEnd}
                  prizeName={prize?.name}
                  size={400}
                  spinDurationMs={25000}
                  showSpinButton={phase !== 'success'}
                  onSpinClick={startDraw}
                  disabled={prize?.remaining_quantity <= 0 || isSubmitting}
                  isPreparing={phase === 'drawing'}
                  spinButtonLabel={prize?.remaining_quantity <= 0 ? "ALL DRAWS COMPLETED" : "SPIN TO REVEAL WINNER"}
                  spinningButtonLabel="REVEALING WINNER..."
                  preparingText="SELECTING VERIFIED WINNER..."
                  hideWinnerCallout={true}
                  showSlotMachine={true}
                  winningLoanNumber={activeSegments?.[activeWinningIndex]?.loanNumber || winner?.loan_number || null}
                  candidateLoanNumbers={activeSegments?.map(s => s.loanNumber).filter((num): num is string => Boolean(num)) || []}
                  winnerCustomerName={activeSegments?.[activeWinningIndex]?.customerName || winner?.customer_name || null}
                />
              </div>

              {phase === 'success' && winner && (
                <div className="mt-6 flex flex-col items-center w-full max-w-lg z-20 animate-in zoom-in-95 duration-500">
                  {/* Confirmed Winner Details Box */}
                  <div className="w-full bg-white text-gray-900 border-4 border-[#C79A3B] rounded-2xl p-6 shadow-2xl text-left">
                    <div className="text-xs font-black uppercase tracking-wider text-emerald-700 mb-4 flex items-center justify-between border-b pb-2">
                      <span className="flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4 text-emerald-600" />
                        Official Authoritative Winner
                      </span>
                      <span className="bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full font-bold text-[10px] border border-emerald-300">
                        DB Verified
                      </span>
                    </div>
                    <div className="space-y-3 text-sm">
                      <div className="flex justify-between items-center">
                        <span className="text-gray-500 font-medium">Winner Name:</span>
                        <span className="font-extrabold text-gray-900 text-lg">{winner.customer_name}</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-gray-500 font-medium">Coupon ID:</span>
                        <span className="font-mono font-black text-[#1557B0] text-lg bg-blue-50 px-2.5 py-1 rounded border border-blue-200">{winner.coupon_id}</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-gray-500 font-medium">Retailer Shop:</span>
                        <span className="font-semibold text-gray-800 text-base">{winner.shop_name}</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-gray-500 font-medium">Contact:</span>
                        <span className="font-mono font-bold text-gray-700">{maskMobile(winner.customer_mobile)}</span>
                      </div>
                      <div className="flex justify-between items-center pt-2 border-t border-gray-100">
                        <span className="text-gray-500 font-medium">Prize Awarded:</span>
                        <span className="font-black text-[#C79A3B] text-base">{prize?.name}</span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-6 flex flex-wrap justify-center gap-4">
                    <button
                      onClick={handleClearAndNext}
                      className="px-8 py-3.5 bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 text-white text-sm font-black tracking-wide uppercase rounded-xl transition-all shadow-lg hover:shadow-xl hover:-translate-y-0.5 cursor-pointer flex items-center gap-2"
                    >
                      <RefreshCw className="w-4 h-4" />
                      Clear Screen & Prepare Next Draw
                    </button>
                  </div>
                </div>
              )}

              {phase === 'error' && (
                <div className="mt-6 flex flex-col items-center z-20">
                  <div className="p-4 bg-red-950/80 border border-red-500 text-red-200 rounded-xl max-w-md text-sm font-medium mb-4">
                    {errorMessage}
                  </div>
                  <button
                    onClick={() => setPhase('idle')}
                    className="px-6 py-2.5 bg-white text-gray-900 font-bold rounded-lg hover:bg-gray-100 transition cursor-pointer text-sm"
                  >
                    Try Again
                  </button>
                </div>
              )}
            </div>

          </div>
        </div>
      </div>
    </div>
  );
}
