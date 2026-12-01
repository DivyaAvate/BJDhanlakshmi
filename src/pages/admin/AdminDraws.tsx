import React, { useState, useRef } from 'react';
import Confetti from '../../components/draw/Confetti';
import { Flower2, Volume2, VolumeX } from 'lucide-react';

const DUMMY_WINNER = {
  name: 'Rahul Sharma',
  coupon: '8339849',
  win: 'Royal Enfield Bullet',
  dealer: 'सना मोबाईल श्रीपूर',
  prizeImage: 'https://images.unsplash.com/photo-1558981403-c5f9899a28bc?auto=format&fit=crop&q=80&w=800' // Placeholder bike image
};

export function AdminDraws() {
  const [countdown, setCountdown] = useState(10);
  const [phase, setPhase] = useState<'idle' | 'countdown' | 'reveal'>('idle');
  const [isMuted, setIsMuted] = useState(false);
  const [showWinner, setShowWinner] = useState(false);
  
  const tickAudioRef = useRef<HTMLAudioElement | null>(null);
  const winAudioRef = useRef<HTMLAudioElement | null>(null);

  const startDraw = () => {
    setPhase('countdown');
    setCountdown(10);
    setShowWinner(false);
    
    const tickAudio = tickAudioRef.current;
    const winAudio = winAudioRef.current;
    
    if (tickAudio && !isMuted) {
      tickAudio.currentTime = 0;
      tickAudio.volume = 0.8;
      tickAudio.play().catch(e => console.log('Audio play blocked:', e));
    }
    
    let count = 10;
    const countInterval = setInterval(() => {
      count -= 1;
      setCountdown(count);
      
      if (count <= 0) {
        clearInterval(countInterval);
        
        if (tickAudio) {
          tickAudio.pause();
        }
        
        if (winAudio && !isMuted) {
          winAudio.currentTime = 0;
          winAudio.volume = 1.0;
          winAudio.play().catch(e => console.log('Audio play blocked:', e));
        }
        
        setPhase('reveal');
        setTimeout(() => {
          setShowWinner(true);
        }, 500); // Small delay before card appears
      }
    }, 1000);
  };

  return (
    <div className="fixed inset-0 z-50 flex h-screen w-screen overflow-hidden bg-[#704812] text-white font-sans">
      
      {/* Hidden Local Audio Elements */}
      <audio ref={tickAudioRef} id="tick-audio" src="/tick.mp3" preload="auto" loop />
      <audio ref={winAudioRef} id="win-audio" src="/cheer.mp3" preload="auto" />

      {/* Sound Toggle */}
      <button 
        onClick={() => setIsMuted(!isMuted)}
        className="absolute top-6 right-[440px] z-50 bg-black/30 p-3 rounded-full hover:bg-black/50 transition cursor-pointer"
      >
        {isMuted ? <VolumeX className="w-6 h-6 text-yellow-500" /> : <Volume2 className="w-6 h-6 text-yellow-500" />}
      </button>

      {/* LEFT SIDE - GOLDEN DRAW AREA */}
      <div className="flex-1 relative bg-gradient-to-br from-[#fde6b1] via-[#c69a47] to-[#5c3704] overflow-hidden flex flex-col items-center">

        {/* Warm stage spotlight + vignette (matches reference contrast) */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(ellipse 65% 55% at 50% 34%, rgba(255,248,215,0.75) 0%, rgba(255,248,215,0) 58%), ' +
              'radial-gradient(ellipse 130% 95% at 50% 105%, rgba(20,10,0,0.55) 0%, rgba(20,10,0,0) 55%), ' +
              'radial-gradient(ellipse 85% 85% at 50% 45%, rgba(0,0,0,0) 45%, rgba(20,10,0,0.5) 100%)'
          }}
        />

        {/* Top String Lights */}
        <div className="absolute top-0 w-full flex justify-around opacity-80 pointer-events-none z-10">
          <svg width="100%" height="60" viewBox="0 0 1000 60" preserveAspectRatio="none">
             <path d="M0,10 Q250,50 500,10 T1000,10" fill="none" stroke="#d97706" strokeWidth="2" opacity="0.3" />
             {/* Lights */}
             {[...Array(15)].map((_, i) => (
               <circle key={i} cx={(i * 1000) / 14} cy={30 + Math.sin(i) * 10} r="4" fill="#fef08a" className="animate-pulse" style={{ animationDelay: `${i * 0.2}s`, filter: 'drop-shadow(0 0 8px #facc15)' }} />
             ))}
          </svg>
        </div>

        {/* Logo Top Left */}
        <div className="absolute top-8 left-8 flex flex-col items-center z-20">
          <Flower2 className="w-14 h-14 text-[#eab308] drop-shadow-md" />
          <div className="text-center mt-1">
            <h1 className="text-xl font-serif font-black text-[#5a1c1c] tracking-widest leading-none drop-shadow-sm">BJ DHANLAKSHMI</h1>
            <h2 className="text-xs font-serif font-bold text-[#803120] tracking-[0.25em]">EVENTS</h2>
          </div>
        </div>

        {/* Floating Background Coins */}
        <div className="absolute inset-0 pointer-events-none z-0">
           {/* Coin 1 */}
           <div className="absolute top-20 right-1/4 w-12 h-12 rounded-full bg-gradient-to-br from-yellow-100 via-yellow-400 to-yellow-700 shadow-[0_10px_15px_rgba(0,0,0,0.3)] border-2 border-yellow-200 transform rotate-12 animate-bounce" style={{ animationDuration: '4s' }}>
             <div className="absolute inset-1 rounded-full border border-yellow-500/50 flex items-center justify-center text-yellow-800 font-bold text-xs opacity-50">₹</div>
           </div>
           {/* Coin 2 */}
           <div className="absolute top-1/3 left-32 w-10 h-10 rounded-full bg-gradient-to-br from-yellow-100 via-yellow-400 to-yellow-700 shadow-[0_10px_15px_rgba(0,0,0,0.3)] border-2 border-yellow-200 transform -rotate-45 animate-bounce" style={{ animationDuration: '5s', animationDelay: '1s' }}></div>
           {/* Coin 3 */}
           <div className="absolute bottom-1/3 right-32 w-14 h-14 rounded-full bg-gradient-to-br from-yellow-100 via-yellow-400 to-yellow-700 shadow-[0_10px_15px_rgba(0,0,0,0.3)] border-2 border-yellow-200 transform rotate-45 animate-bounce" style={{ animationDuration: '6s', animationDelay: '2s' }}></div>
           {/* Red Diamonds */}
           <div className="absolute top-1/2 right-1/4 w-4 h-4 bg-red-600 rotate-45 shadow-[0_0_10px_rgba(220,38,38,0.8)]"></div>
           <div className="absolute bottom-1/4 left-1/4 w-3 h-3 bg-red-600 rotate-45 shadow-[0_0_10px_rgba(220,38,38,0.8)]"></div>
        </div>

        {/*
          MAIN CENTER PIECE (THE CIRCLE + PODIUM)
          FIX: this whole composite now lives in normal document flow inside
          a flex-1 justify-center wrapper. Nothing inside it is absolutely
          positioned relative to a shrink-wrapped ancestor anymore, so its
          real height (including the podium) is what gets centered — the
          podium can no longer be silently clipped by overflow-hidden.
        */}
        <div className="relative z-10 flex-1 flex flex-col items-center justify-center w-full py-6">
          <div className="relative flex flex-col items-center">

          <div className="relative w-[440px] h-[440px] flex items-center justify-center shrink-0">
            
            {/* The Golden Outer Circle */}
            <div className={`absolute inset-0 rounded-full border-[15px] border-solid border-[#d7a044] shadow-[0_0_60px_rgba(250,204,21,0.5),inset_0_0_40px_rgba(250,204,21,0.4)] bg-gradient-to-br from-[#ebd39d] to-[#c79139] flex items-center justify-center overflow-hidden transition-all duration-1000 ${phase === 'reveal' ? 'opacity-30 scale-95' : 'opacity-100 scale-100'}`}>

              {/* Extra inner bezel ring for a richer, layered gold-medallion look */}
              <div className="absolute inset-[10px] rounded-full border-2 border-[#fff3cd]/50 pointer-events-none"></div>
              <div className="absolute inset-[22px] rounded-full border border-[#8c6014]/40 pointer-events-none"></div>

              {/* Spinning Sparkle around the border */}
              {phase === 'countdown' && (
                <div className="absolute inset-[-20px] rounded-full border-4 border-transparent border-t-white animate-spin" style={{ animationDuration: '1.5s', filter: 'drop-shadow(0 0 10px white)' }}></div>
              )}

              {/* Inner Circle Content */}
              <div className="w-full h-full rounded-full border-4 border-yellow-300/30 flex flex-col items-center justify-center relative bg-gradient-to-b from-white/20 to-transparent">
                
                {/* Faint Background Lotus */}
                <Flower2 className="absolute w-[350px] h-[350px] text-yellow-100 opacity-30" strokeWidth={1} />

                {/* Countdown / Start Content — mutually exclusive, never overlapping */}
                {phase !== 'reveal' && (
                  <div className="z-10 text-center flex flex-col items-center justify-center pt-6">
                    <h3 className="text-xl font-black text-[#5a1c1c] tracking-[0.2em] mb-2 drop-shadow-sm">NEXT DRAW IN</h3>

                    {phase === 'idle' ? (
                      <button
                        onClick={startDraw}
                        className="mt-2 bg-gradient-to-b from-[#5a1c1c] to-[#3a0a0a] text-white font-black px-10 py-5 rounded-full text-2xl shadow-[0_15px_30px_rgba(0,0,0,0.6)] border-4 border-[#d7a044] hover:scale-105 transition-transform z-40 uppercase tracking-[0.2em]"
                      >
                        Start Draw
                      </button>
                    ) : (
                      <div className="text-[10rem] font-black text-[#5a1c1c] drop-shadow-lg leading-none mt-[-16px] mb-[-8px]">
                        {countdown.toString().padStart(2, '0')}
                      </div>
                    )}

                    <h3 className="text-xl font-black text-[#5a1c1c] tracking-[0.2em] mt-4 drop-shadow-sm">GET READY</h3>
                  </div>
                )}
              </div>
            </div>

            {/* PRIZE POP-UP — anchored so its base lands on the carpet below,
                instead of floating over the circle */}
            <div
              className={`absolute left-1/2 bottom-0 flex flex-col items-center transition-all duration-1000 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
                phase === 'reveal'
                  ? 'scale-100 opacity-100 z-30 -translate-x-1/2 translate-y-[46%]'
                  : 'scale-0 opacity-0 -z-10 -translate-x-1/2 translate-y-[70%]'
              }`}
            >
              <h2 className="text-4xl font-black text-[#4a1c1c] drop-shadow-[0_2px_4px_rgba(255,255,255,0.8)] mb-2 text-center w-[560px]">
                {DUMMY_WINNER.win}
              </h2>
              <p className="text-2xl font-bold text-yellow-100 drop-shadow-md mb-6">No Winner: 1</p>

              <img
                src={DUMMY_WINNER.prizeImage}
                alt="Prize"
                className="w-[400px] object-contain drop-shadow-[0_20px_30px_rgba(0,0,0,0.6)] filter contrast-125 bg-transparent"
              />
            </div>

          </div>

          {/*
            THE PEDESTAL (3D Platform - Advanced CSS)
            FIX: was `absolute -bottom-[60px]`, which pulled it out of
            document flow entirely — it contributed zero height to its
            parent, so the parent got vertically centered as if the podium
            didn't exist, and the podium itself landed below the visible
            viewport where overflow-hidden clipped it. Now it's a normal
            flow element with a negative margin to recreate the intended
            overlap with the circle, so it's always measured and rendered.
          */}
          <div className="relative -mt-[64px] flex flex-col items-center z-10 w-full pointer-events-none shrink-0">
            
            {/* Stage Light Glow */}
            <div className="absolute top-[-50px] w-[600px] h-[100px] bg-yellow-400 opacity-20 blur-3xl rounded-[50%]"></div>

            {/* TOP TIER */}
            <div className="relative w-[650px] h-[120px] rounded-[50%] bg-gradient-to-b from-[#ffeaa7] via-[#fdcb6e] to-[#b3832c] border-[3px] border-t-[#fff3cd] border-b-[#8c6014] shadow-[0_25px_50px_rgba(0,0,0,0.8),inset_0_-10px_20px_rgba(139,90,12,0.8)] z-20">
              {/* Inner highlight */}
              <div className="absolute inset-[2px] rounded-[50%] bg-gradient-to-br from-white/30 to-transparent"></div>
            </div>

            {/* BOTTOM TIER & CARPET */}
            <div className="relative w-[850px] h-[160px] rounded-[50%] bg-gradient-to-b from-[#e1b12c] via-[#a37015] to-[#452702] -mt-[85px] border-t-2 border-[#f5cd79] shadow-[0_40px_80px_rgba(0,0,0,0.9),inset_0_-20px_40px_rgba(0,0,0,0.5)] z-10 flex justify-center overflow-hidden">
               
               {/* Realistic Red Carpet */}
               <div className="absolute bottom-0 w-[260px] h-[120px] bg-gradient-to-b from-[#e84118] via-[#c23616] to-[#7f1d1d] shadow-[0_0_30px_rgba(194,54,22,0.6)] border-x-4 border-[#ffb142]">
                 {/* Carpet Pattern/Texture */}
                 <div className="w-full h-full opacity-30 bg-[repeating-linear-gradient(45deg,transparent,transparent_5px,#000_5px,#000_10px)]"></div>
               </div>
            </div>

            {/* Floor Reflection / Shadow */}
            <div className="absolute bottom-[-20px] w-[900px] h-[40px] bg-black opacity-60 blur-xl rounded-[50%] z-0"></div>
          </div>
          </div>
        </div>

        {phase === 'reveal' && <Confetti />}
      </div>

      {/* RIGHT SIDE - WINNER'S ANNOUNCE */}
      <div className="w-[420px] bg-[#e6dbcf] shadow-[-15px_0_30px_rgba(0,0,0,0.4)] flex flex-col z-50 overflow-hidden relative border-l-4 border-[#5a1c1c]">
        
        {/* Header */}
        <div className="bg-[#5a1c1c] text-white py-5 px-6 shadow-lg z-20 flex justify-between items-center">
          <h2 className="text-2xl font-sans font-bold tracking-wide">Winner's Announce</h2>
          <div className="w-5 h-4 border-2 border-white/50 rounded-sm"></div>
        </div>

        {/* Content Body */}
        <div className="flex-1 relative flex flex-col items-center py-10 px-8 bg-gradient-to-b from-[#e6dbcf] to-[#d8cabb]">
          
          {/* Faint Lotus Watermark */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-[0.03]">
            <Flower2 className="w-[400px] h-[400px] text-black" strokeWidth={0.5} />
          </div>

          {/* Golden Divider Ornament (Top) */}
          <div className="w-full flex items-center justify-center mb-8 opacity-80 z-10">
            <div className="h-px w-24 bg-gradient-to-r from-transparent to-[#8a6b32]"></div>
            <div className="mx-4 text-[#8a6b32] text-2xl font-serif">❦</div>
            <div className="h-px w-24 bg-gradient-to-l from-transparent to-[#8a6b32]"></div>
          </div>

          {/* WINNER CARD */}
          <div className="w-full relative z-20 transition-all duration-700 ease-out flex flex-col items-center">
            
            {showWinner ? (
              <div className="w-full bg-[#eee5da] rounded-2xl p-8 pb-10 shadow-[0_15px_30px_rgba(0,0,0,0.15)] border-2 border-[#b59e7e] relative transform animate-in slide-in-from-bottom-10 fade-in duration-700 mt-10">
                
                {/* Floating Lotus Icon on top of card */}
                <div className="absolute -top-10 left-1/2 transform -translate-x-1/2 w-20 h-20 bg-gradient-to-br from-yellow-200 to-yellow-600 rounded-full flex items-center justify-center shadow-lg border-2 border-white">
                  <Flower2 className="w-10 h-10 text-yellow-900" />
                </div>

                <div className="text-center mt-6 space-y-4">
                  {/* Name */}
                  <div>
                    <h4 className="text-sm font-bold text-[#8a6b32] mb-1">Winner Name:</h4>
                    <p className="text-3xl font-black text-[#5a1c1c] drop-shadow-sm">{DUMMY_WINNER.name}</p>
                  </div>
                  
                  <div className="border-t border-dashed border-[#b59e7e]/60 w-3/4 mx-auto my-3"></div>
                  
                  {/* Coupon */}
                  <div>
                    <h4 className="text-sm font-bold text-[#8a6b32] mb-1">Coupon No:</h4>
                    <p className="text-2xl font-black text-[#5a1c1c] tracking-widest">{DUMMY_WINNER.coupon}</p>
                  </div>

                  <div className="border-t border-dashed border-[#b59e7e]/60 w-3/4 mx-auto my-3"></div>
                  
                  {/* Win */}
                  <div>
                    <h4 className="text-sm font-bold text-[#8a6b32] mb-1">Win:</h4>
                    <p className="text-2xl font-black text-[#5a1c1c]">{DUMMY_WINNER.win}</p>
                  </div>

                  <div className="border-t border-dashed border-[#b59e7e]/60 w-3/4 mx-auto my-3"></div>
                  
                  {/* Dealer */}
                  <div>
                    <h4 className="text-sm font-bold text-[#8a6b32] mb-1">Dealer Name:</h4>
                    <p className="text-xl font-bold text-[#5a1c1c]">{DUMMY_WINNER.dealer}</p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-center mt-20 opacity-50">
                <Flower2 className="w-32 h-32 text-[#8a6b32] mx-auto opacity-20 mb-4" />
                <p className="text-[#5a1c1c] font-bold text-lg">Awaiting next winner...</p>
              </div>
            )}
            
          </div>

          {/* Golden Divider Ornament (Bottom) */}
          <div className="w-full flex items-center justify-center absolute bottom-10 opacity-80">
            <div className="h-px w-24 bg-gradient-to-r from-transparent to-[#8a6b32]"></div>
            <div className="mx-4 text-[#8a6b32] text-2xl font-serif">❦</div>
            <div className="h-px w-24 bg-gradient-to-l from-transparent to-[#8a6b32]"></div>
          </div>
        </div>
      </div>
    </div>
  );
}