import React from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Closing "Thank You" screen, shown when EVERY draw of the campaign is completed (operator draw screen,
 * /live-screen and every synced device). No numbers on purpose: no prize / winner / coupon counts or amounts.
 *
 * Same premium look as the draw screens (dark navy, gold, local display font): logo, a big "Thank You",
 * a short message, the event name and date. Entrance animation and one gentle gold sparkle burst, then
 * calm. Plays cheer.mp3 once when `soundOn` (never loops). `actions` (operator only) sit small in the
 * bottom-right corner; the live screen passes none.
 */
export interface ThankYouScreenProps {
  soundOn?: boolean;
  actions?: React.ReactNode;
  className?: string;
}

const SPARKS = Array.from({ length: 40 }, (_, i) => {
  const angle = (i / 40) * Math.PI * 2 + (i % 4) * 0.13;
  const dist = 140 + ((i * 53) % 220);
  return {
    x: Math.round(Math.cos(angle) * dist * 1.7),
    y: Math.round(Math.sin(angle) * dist * 0.9 - 30),
    r: (i * 41) % 360,
    s: 0.5 + ((i * 17) % 10) / 12,
    d: ((i * 23) % 40) / 100,
  };
});

const FLAKES = Array.from({ length: 26 }, (_, i) => ({
  left: (i * 37) % 100,
  delay: ((i * 29) % 140) / 100,
  dur: 3.6 + ((i * 13) % 20) / 10,
  size: 4 + ((i * 7) % 6),
  drift: ((i * 31) % 80) - 40,
}));

const LOCALE: Record<string, string> = { en: 'en-IN', hi: 'hi-IN', mr: 'mr-IN' };

/** "2026-12-07" -> "7 December 2026" in the current language (no time). */
function formatEventDate(iso: string, lang: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  if (!m) return '';
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  try {
    return d.toLocaleDateString(LOCALE[lang] || 'en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  } catch {
    return d.toDateString();
  }
}

export default function ThankYouScreen({ soundOn = true, actions, className }: ThankYouScreenProps) {
  const { t, i18n } = useTranslation();
  const [drawDate, setDrawDate] = React.useState('');

  React.useEffect(() => {
    let alive = true;
    fetch('/api/draw-settings')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (alive && d?.draw_date) setDrawDate(String(d.draw_date)); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  // A short celebration, once per showing (never looping). Muting stops it.
  const audioRef = React.useRef<HTMLAudioElement | null>(null);
  const playedRef = React.useRef(false);
  React.useEffect(() => {
    if (!soundOn) {
      audioRef.current?.pause();
      return;
    }
    if (playedRef.current) return;
    playedRef.current = true;
    const a = new Audio('/cheer.mp3');
    a.loop = false;
    a.volume = 0.8;
    audioRef.current = a;
    a.play().catch(() => {});
  }, [soundOn]);
  React.useEffect(() => () => { audioRef.current?.pause(); audioRef.current = null; }, []);

  const lang = (i18n.language || 'en').slice(0, 2);
  const dateText = formatEventDate(drawDate, lang);

  return (
    <div className={`dl-thankyou ${className || 'fixed inset-0'}`} data-lang={lang} data-testid="thank-you-screen" role="region" aria-label={t('thankYou.heading')}>
      <div className="dl-thankyou-glow" aria-hidden="true" />
      <div className="dl-thankyou-flakes" aria-hidden="true">
        {FLAKES.map((f, i) => (
          <i
            key={i}
            style={{
              left: `${f.left}%`,
              width: f.size,
              height: f.size,
              animationDelay: `${0.9 + f.delay}s`,
              animationDuration: `${f.dur}s`,
              ['--drift' as any]: `${f.drift}px`,
            }}
          />
        ))}
      </div>

      <main className="dl-thankyou-body">
        <img className="dl-thankyou-logo" src="/logo_dhanlakshmi_transparent.png" alt="Dhanlakshmi Mahaevents" />
        <div className="dl-thankyou-event">{t('thankYou.eventName')}</div>
        <h1 className="dl-thankyou-heading dl-display" data-testid="thank-you-heading">{t('thankYou.heading')}</h1>
        <div className="dl-thankyou-rule" aria-hidden="true" />
        <p className="dl-thankyou-message">{t('thankYou.message')}</p>
        {dateText && <div className="dl-thankyou-date" data-testid="thank-you-date">{dateText}</div>}
        <p className="dl-thankyou-note">{t('thankYou.contactNote')}</p>
      </main>

      <div className="dl-thankyou-burst" aria-hidden="true">
        {SPARKS.map((p, i) => (
          <i
            key={i}
            style={{
              ['--bx' as any]: `${p.x}px`,
              ['--by' as any]: `${p.y}px`,
              ['--br' as any]: `${p.r}deg`,
              ['--bs' as any]: p.s,
              animationDelay: `${0.7 + p.d}s`,
            }}
          />
        ))}
      </div>

      {actions && <div className="dl-thankyou-actions" data-testid="thank-you-actions">{actions}</div>}
    </div>
  );
}
