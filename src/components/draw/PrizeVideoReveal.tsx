import React from 'react';

/**
 * Broadcast-style reveal of ONE winner over the prize video (Thar / Alto / Honda Activa).
 *
 * The video itself is the hero: it is rendered underneath by <PrizeVideoBackdrop variant="hero">
 * (full-bleed, only a soft gradient at the top and the bottom third). This layer adds:
 *  - a minimal transparent header: level label + Diamond / scope name on the left, `headerRight` on the right;
 *  - a lower-third anchored bottom-left inside 5% safe margins: gold label, the customer's name (large,
 *    with a light sweep), one detail line (loan no. · coupon · shop · location) and a thin gold rule;
 *  - `action` (NEXT pill) bottom-right, never over the name;
 *  - a subtle gold burst, once.
 * Sequence (CSS, see draw-tokens.css): video plays at once; ~1.5 s later the label, then the name, then
 * the detail line slide in; the gold burst follows. Flow, data, sounds and timings are the caller's.
 */
export interface PrizeVideoRevealProps {
  /** e.g. "DIAMOND · GRAND PRIZE", "GOLD", "PLATINUM" */
  levelText: string;
  /** e.g. "Diamond — Sandip Karale" (or the scope name) */
  scopeText?: string | null;
  /** The winner's own hierarchy, under scopeText: "Platinum: … · Gold: … · Silver: …" */
  hierarchyText?: string | null;
  /** e.g. "GRAND PRIZE WINNER", "WINNER — HONDA ACTIVA" */
  label: string;
  customerName: string;
  loanNumber?: string | null;
  couponCode?: string | null;
  shopName?: string | null;
  /** Where the winning coupon was issued; shown after the shop name */
  locationName?: string | null;
  headerRight?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

const BURST = Array.from({ length: 34 }, (_, i) => {
  const angle = (i / 34) * Math.PI * 2 + (i % 3) * 0.17;
  const dist = 120 + ((i * 37) % 140);
  return {
    x: Math.round(Math.cos(angle) * dist * 1.6),
    y: Math.round(Math.sin(angle) * dist - 40),
    r: (i * 47) % 360,
    s: 0.6 + ((i * 13) % 10) / 14,
    d: ((i * 29) % 30) / 100,
  };
});

/** Smaller type for longer names, so a full three-word name fits (never cut off). */
const nameScale = (name: string): number => {
  const n = name.trim().length;
  return n <= 14 ? 1 : n <= 20 ? 0.86 : n <= 28 ? 0.74 : n <= 38 ? 0.62 : 0.52;
};

/**
 * Keeps the name on ONE line: if it is still wider than the lower-third at the chosen size, shrink it
 * just enough (--dl-reveal-name-fit, re-measured on resize and once the fonts have loaded).
 */
function useNameFit(name: string) {
  const boxRef = React.useRef<HTMLHeadingElement>(null);
  const textRef = React.useRef<HTMLSpanElement>(null);
  React.useLayoutEffect(() => {
    const box = boxRef.current, text = textRef.current;
    if (!box || !text) return;
    let raf = 0;
    const fit = () => {
      box.style.setProperty('--dl-reveal-name-fit', '1');
      const avail = box.clientWidth, need = text.offsetWidth;
      const f = need > avail && avail > 0 ? Math.max(0.3, (avail / need) * 0.98) : 1;
      box.style.setProperty('--dl-reveal-name-fit', String(f));
    };
    const schedule = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(fit); };
    fit();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
    ro?.observe(box.parentElement || box);
    (document as any).fonts?.ready?.then(schedule).catch(() => {});
    return () => { cancelAnimationFrame(raf); ro?.disconnect(); };
  }, [name]);
  return { boxRef, textRef };
}

export default function PrizeVideoReveal(props: PrizeVideoRevealProps) {
  const { boxRef, textRef } = useNameFit(props.customerName);
  const details = [
    props.loanNumber ? `Loan No. ${props.loanNumber}` : '',
    props.couponCode ? `Coupon ${props.couponCode}` : '',
    props.shopName || '',
    props.locationName || '',
  ].filter(Boolean);
  return (
    <div className={`dl-reveal ${props.className || 'absolute inset-0'}`} data-testid="prize-video-reveal">
      <header className="dl-reveal-header">
        <div className="min-w-0">
          <div className="dl-reveal-level">{props.levelText}</div>
          {props.scopeText && <div className="dl-reveal-scope" title={props.scopeText}>{props.scopeText}</div>}
          {props.hierarchyText && (
            <div className="dl-reveal-hier" data-testid="reveal-winner-hierarchy" title={props.hierarchyText}>{props.hierarchyText}</div>
          )}
        </div>
        {props.headerRight && <div className="flex items-center gap-2 shrink-0">{props.headerRight}</div>}
      </header>

      <section className="dl-reveal-lower" aria-live="polite">
        <div className="dl-reveal-label">{props.label}</div>
        <h1
          ref={boxRef}
          className="dl-reveal-name"
          data-testid="reveal-winner-name"
          title={props.customerName}
          style={{ ['--dl-reveal-name-scale' as any]: nameScale(props.customerName) }}
        >
          <span ref={textRef} className="dl-reveal-name-text">{props.customerName}</span>
        </h1>
        {details.length > 0 && (
          <div className="dl-reveal-detail" data-testid="reveal-winner-detail">
            {details.map((d, i) => (
              <React.Fragment key={i}>
                {i > 0 && <span className="dl-reveal-dot" aria-hidden="true">·</span>}
                <span className={i < 2 ? 'dl-mono' : undefined}>{d}</span>
              </React.Fragment>
            ))}
          </div>
        )}
        <div className="dl-reveal-rule" aria-hidden="true" />
      </section>

      {props.action && <div className="dl-reveal-action">{props.action}</div>}

      <div className="dl-reveal-burst" aria-hidden="true">
        {BURST.map((p, i) => (
          <i
            key={i}
            style={{
              ['--bx' as any]: `${p.x}px`,
              ['--by' as any]: `${p.y}px`,
              ['--br' as any]: `${p.r}deg`,
              ['--bs' as any]: p.s,
              animationDelay: `calc(var(--dl-reveal-burst-at) + ${p.d}s)`,
            }}
          />
        ))}
      </div>
    </div>
  );
}
