import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Award, ArrowLeft, Users, Loader2, PlayCircle, CheckCircle2, AlertCircle } from 'lucide-react';

export function AdminBatchDraw() {
  const { prizeId } = useParams();
  const navigate = useNavigate();
  
  const [prize, setPrize] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [drawCount, setDrawCount] = useState<number>(0);
  
  const [winners, setWinners] = useState<any[]>([]);
  const [phase, setPhase] = useState<'idle' | 'drawing' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    const fetchPrize = async () => {
      try {
        const token = sessionStorage.getItem("admin_token") || localStorage.getItem("admin_token") || "";
        const res = await fetch('/api/admin/prizes', {
          headers: token ? { 'Authorization': `Bearer ${token}` } : {}
        });
        const prizes = await res.json();
        const p = prizes.find((x: any) => x.id === Number(prizeId));
        if (p) {
          setPrize(p);
          setDrawCount(p.remaining_quantity ?? 0);
        } else {
          setErrorMessage("Prize not found");
        }
      } catch (err) {
        setErrorMessage("Failed to load prize details");
      } finally {
        setLoading(false);
      }
    };
    fetchPrize();
  }, [prizeId]);

  const handleDraw = async () => {
    if (drawCount <= 0 || drawCount > prize.remaining_quantity) {
      setErrorMessage(`Please enter a valid amount between 1 and ${prize.remaining_quantity}`);
      return;
    }
    
    setPhase('drawing');
    setErrorMessage("");
    setWinners([]);
    
    try {
      const token = sessionStorage.getItem("admin_token") || localStorage.getItem("admin_token") || "";
      const res = await fetch('/api/draw/batch', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          prizeId: prize.id,
          count: drawCount
        })
      });

      const data = await res.json();
      
      if (res.ok && data.success) {
        setWinners(data.winners);
        setPhase('success');
        
        // Update remaining qty locally for display
        setPrize((prev: any) => ({ 
          ...prev, 
          remaining_quantity: prev.remaining_quantity - data.winners.length, 
          drawn_quantity: prev.drawn_quantity + data.winners.length 
        }));
        
        setDrawCount(Math.max(0, prize.remaining_quantity - data.winners.length));
      } else {
        setErrorMessage(data.message || "Failed to generate winners");
        setPhase('error');
      }
    } catch (err) {
      setErrorMessage("Server error during draw execution");
      setPhase('error');
    }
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
    setWinners([]);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="w-8 h-8 animate-spin text-[#1557B0]" />
      </div>
    );
  }

  if (errorMessage && !prize) {
    return (
      <div className="p-8 text-center text-red-600 bg-red-50 rounded-xl">
        <h2 className="text-xl font-bold">{errorMessage}</h2>
        <button onClick={() => navigate('/admin/draws')} className="mt-4 text-blue-600 hover:underline">Go Back</button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 font-sans p-8">
      <button 
        onClick={() => navigate('/admin/draws')}
        className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 font-medium text-gray-700 shadow-sm transition-colors mb-8"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Dashboard
      </button>

      <div className="max-w-6xl mx-auto">
        <div className="bg-white rounded-2xl shadow-xl overflow-hidden border border-gray-100">
          <div className="bg-gradient-to-r from-[#0B1F3A] to-[#1557B0] p-8 text-white flex justify-between items-center">
            <div>
              <h1 className="text-3xl font-black mb-2">Remote Control: Batch Draw</h1>
              <p className="text-blue-100 font-medium">Control the live screen from here</p>
            </div>
            <div className="bg-white/20 px-4 py-2 rounded-lg backdrop-blur-sm">
               <span className="font-bold text-lg text-white">Tier {prize?.tier}</span>
            </div>
          </div>

          <div className="p-8">
            <div className="flex flex-col lg:flex-row gap-8">
              
              {/* Left Column: Prize & Draw Config */}
              <div className="w-full lg:w-1/3">
                <div className="bg-[#F7F8FA] rounded-2xl p-6 border border-gray-200 mb-6 flex flex-col items-center">
                  <h2 className="text-2xl font-black text-[#0B1F3A] mb-6 text-center">{prize?.name}</h2>
                  {prize?.image_url ? (
                    <img src={prize.image_url} alt={prize.name} className="w-48 h-48 object-contain mb-6 drop-shadow-md" />
                  ) : (
                    <div className="w-32 h-32 bg-gray-200 rounded-full flex items-center justify-center mb-6">
                      <Award className="w-16 h-16 text-gray-400" />
                    </div>
                  )}
                  
                  <div className="w-full bg-white p-4 rounded-xl shadow-sm border border-gray-100 flex justify-between items-center mb-2">
                    <span className="text-gray-500 font-bold uppercase text-xs tracking-wider">Total Winners</span>
                    <span className="text-xl font-black text-[#0B1F3A]">{prize?.total_quantity}</span>
                  </div>
                  
                  <div className="w-full bg-white p-4 rounded-xl shadow-sm border border-gray-100 flex justify-between items-center">
                    <span className="text-gray-500 font-bold uppercase text-xs tracking-wider">Remaining</span>
                    <span className="text-2xl font-black text-emerald-600">{prize?.remaining_quantity}</span>
                  </div>
                </div>
              </div>

              {/* Right Column: Actions & Results */}
              <div className="flex-1">
                <div className="bg-[#F7F8FA] rounded-2xl p-8 border border-gray-200 min-h-[400px] flex flex-col justify-center">
                  
                  {phase === 'idle' && (
                    <div className="max-w-md mx-auto w-full">
                      <h3 className="text-2xl font-black text-[#0B1F3A] mb-2 text-center">Execute Batch Draw</h3>
                      <p className="text-gray-500 mb-8 text-center font-medium">Enter the number of winners you want to draw in this batch.</p>
                      
                      {errorMessage && (
                        <div className="mb-6 p-4 bg-red-50 text-red-600 rounded-xl text-sm border border-red-100 font-medium">
                          {errorMessage}
                        </div>
                      )}

                      <div className="mb-8">
                        <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                          Number of Winners
                        </label>
                        <div className="relative">
                          <Users className="absolute left-4 top-1/2 -translate-y-1/2 w-6 h-6 text-gray-400" />
                          <input 
                            type="number" 
                            min="1"
                            max={prize?.remaining_quantity}
                            value={drawCount}
                            onChange={(e) => setDrawCount(Number(e.target.value))}
                            className="w-full pl-12 pr-4 py-4 border-2 border-gray-200 rounded-xl text-2xl font-black focus:ring-4 focus:ring-[#1557B0]/20 focus:border-[#1557B0] transition-all outline-none"
                          />
                        </div>
                      </div>

                      <button 
                        onClick={handleDraw}
                        disabled={prize?.remaining_quantity <= 0}
                        className="w-full flex items-center justify-center gap-3 bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 text-white font-black py-4 rounded-xl shadow-lg transition-transform hover:scale-[1.02] disabled:opacity-50 disabled:cursor-not-allowed text-xl uppercase tracking-wider"
                      >
                        <PlayCircle className="w-6 h-6" />
                        Trigger Live Draw
                      </button>
                    </div>
                  )}

                  {phase === 'drawing' && (
                    <div className="flex flex-col items-center justify-center py-12">
                      <Loader2 className="w-16 h-16 text-emerald-500 animate-spin mb-6" />
                      <h3 className="text-2xl font-bold text-gray-900">Selecting {drawCount} Winners & Sending Signal...</h3>
                    </div>
                  )}

                  {phase === 'error' && (
                    <div className="flex flex-col items-center justify-center py-12">
                      <div className="w-20 h-20 bg-red-100 text-red-500 rounded-full flex items-center justify-center mb-6">
                        <AlertCircle className="w-10 h-10" />
                      </div>
                      <h3 className="text-3xl font-bold text-gray-900 mb-2">Draw Failed</h3>
                      <p className="text-red-600 font-medium mb-8 text-lg">{errorMessage}</p>
                      <button
                        onClick={() => setPhase('idle')}
                        className="px-8 py-3 bg-gray-900 text-white font-bold rounded-lg hover:bg-gray-800"
                      >
                        Try Again
                      </button>
                    </div>
                  )}

                  {phase === 'success' && (
                    <div className="flex flex-col items-center justify-center py-12 w-full">
                      <div className="w-20 h-20 bg-emerald-100 text-emerald-500 rounded-full flex items-center justify-center mb-6 shadow-sm">
                        <CheckCircle2 className="w-10 h-10" />
                      </div>
                      <h3 className="text-3xl font-black text-gray-900 mb-2">Batch Draw Triggered!</h3>
                      <p className="text-gray-600 font-medium text-lg mb-8 text-center max-w-sm">The live screen is now revealing {winners.length} winners.</p>
                      
                      <button
                        onClick={handleClearAndNext}
                        className="px-10 py-4 bg-gray-900 text-white text-lg font-black tracking-wide uppercase rounded-xl hover:bg-gray-800 transition-all shadow-lg hover:shadow-xl hover:-translate-y-1 cursor-pointer"
                      >
                        Clear Screen & Prepare Next Draw
                      </button>
                    </div>
                  )}
                  
                </div>
              </div>

            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
