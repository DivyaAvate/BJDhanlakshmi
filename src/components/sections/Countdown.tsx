import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Calendar, Clock, Sparkles } from 'lucide-react';

export default function Countdown() {
  const { t } = useTranslation();
  const defaultDateStr = '2026-11-29';
  const defaultTimestamp = new Date(defaultDateStr + 'T00:00:00').getTime();
  const [targetDate, setTargetDate] = useState<number>(defaultTimestamp);
  const [timeLeft, setTimeLeft] = useState<number>(() => Math.max(0, defaultTimestamp - Date.now()));
  const [drawDateStr, setDrawDateStr] = useState<string>(defaultDateStr);

  useEffect(() => {
    fetch('/api/draw-settings')
      .then(async (res) => {
        if (!res.ok) return;
        const data = await res.json();
        if (!data?.draw_date) return;

        setDrawDateStr(data.draw_date);
        const drawTime = new Date(data.draw_date + 'T00:00:00').getTime();
        setTargetDate(drawTime);
        setTimeLeft(drawTime - Date.now());
      })
      .catch(console.error);
  }, []);

  useEffect(() => {
    if (!targetDate) return;

    const timer = setInterval(() => {
      const remaining = targetDate - Date.now();
      setTimeLeft(remaining);
    }, 1000);

    return () => clearInterval(timer);
  }, [targetDate]);

  if (!targetDate) {
    return null;
  }

  const isCompleted = timeLeft <= 0;

  const days = Math.max(0, Math.floor(timeLeft / (1000 * 60 * 60 * 24)));
  const hours = Math.max(0, Math.floor((timeLeft / (1000 * 60 * 60)) % 24));
  const minutes = Math.max(0, Math.floor((timeLeft / (1000 * 60)) % 60));
  const seconds = Math.max(0, Math.floor((timeLeft / 1000) % 60));

  const timeUnits = [
    { label: t('countdown.days', 'Days'), value: days },
    { label: t('countdown.hours', 'Hours'), value: hours },
    { label: t('countdown.min', 'Minutes'), value: minutes },
    { label: t('countdown.sec', 'Seconds'), value: seconds },
  ];

  return (
    <section id="countdown" className="py-16 lg:py-20 bg-[#071426] text-white relative overflow-hidden border-b border-[#162B4D]">
      {/* Background radial highlight */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[250px] bg-[#1557B0]/20 blur-[100px] rounded-full pointer-events-none" />

      <div className="container mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="max-w-4xl mx-auto text-center space-y-6">
          
          {/* Eyebrow / Event Pill */}
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/20 text-xs font-semibold text-[#D4AF37] uppercase tracking-widest">
            <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>THE BIG DAY</span>
          </div>

          {/* Heading */}
          <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white">
            The Celebration Begins In
          </h2>

          {/* Draw Date Info */}
          {drawDateStr && (
            <div className="inline-flex items-center gap-2 text-xs sm:text-sm text-neutral-300 font-medium">
              <Calendar className="w-4 h-4 text-[#D4AF37]" />
              <span>
                Scheduled Draw Date: <strong className="text-white font-bold">{drawDateStr}</strong>
              </span>
            </div>
          )}

          {/* Countdown Tiles */}
          {isCompleted ? (
            <div className="p-6 rounded-2xl bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 font-bold text-lg sm:text-xl max-w-md mx-auto">
              {t('countdown.started', 'The Grand Lucky Draw Has Commenced!')}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 max-w-2xl mx-auto pt-2">
              {timeUnits.map((unit, idx) => (
                <div
                  key={idx}
                  className="bg-[#0B1F3A] rounded-2xl border border-white/15 p-4 sm:p-5 flex flex-col items-center justify-center shadow-lg"
                >
                  <span className="text-3xl sm:text-5xl font-extrabold text-white font-mono tracking-tight">
                    {String(unit.value).padStart(2, '0')}
                  </span>
                  <span className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-[#D4AF37] mt-1.5">
                    {unit.label}
                  </span>
                </div>
              ))}
            </div>
          )}

        </div>
      </div>
    </section>
  );
}