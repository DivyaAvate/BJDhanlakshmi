import { useLayoutEffect, useRef, useState, type RefObject } from 'react';

/**
 * Scale factor (<= 1) that makes the content fit its box (layout only). Used for the live-screen
 * announcement panel on very short windows (e.g. 1280x720 at 125% zoom, not full screen): at normal
 * sizes it stays 1, on short screens the panel shrinks a little instead of being cut off.
 * Apply as `transform: scale(s)` on the content; the content keeps its layout size.
 */
export function useFitScale(
  boxRef: RefObject<HTMLElement | null>,
  contentRef: RefObject<HTMLElement | null>,
  { minScale = 0.6, active = true }: { minScale?: number; active?: boolean } = {},
): number {
  const [scale, setScale] = useState(1);
  const scaleRef = useRef(1);
  scaleRef.current = scale;

  useLayoutEffect(() => {
    const box = boxRef.current;
    const content = contentRef.current;
    if (!active || !box || !content || typeof window === 'undefined') return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const cs = window.getComputedStyle(box);
      const H = box.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      const W = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      // offsetHeight/scrollWidth are layout sizes, not affected by the transform
      const h = content.offsetHeight;
      const w = content.scrollWidth;
      if (!h || !w || H <= 0 || W <= 0) return;
      const next = Math.max(minScale, Math.min(1, H / h, W / w));
      if (Math.abs(next - scaleRef.current) > 0.01) setScale(Number(next.toFixed(3)));
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(measure);
    };
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
    ro?.observe(box);
    ro?.observe(content);
    window.addEventListener('resize', schedule);
    schedule();
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      ro?.disconnect();
      window.removeEventListener('resize', schedule);
    };
  }, [boxRef, contentRef, minScale, active]);

  return scale;
}
