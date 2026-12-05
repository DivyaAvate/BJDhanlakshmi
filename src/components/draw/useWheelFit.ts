import { useLayoutEffect, useRef, useState, type RefObject } from 'react';

/**
 * Sizes the draw wheel from the space it actually has (layout only).
 *
 * The stage element is the box the wheel screen must fit in (no scrolling); the content element is
 * everything inside it (title, wheel, countdown, slot machine, buttons). The wheel box carries
 * `data-wheel-box` (SpinWheel sets it). Everything that is not the wheel keeps its own height, so
 *   wheel = stage height - (content height - wheel height)
 * fits in one step; it is also kept within the width.
 *
 * On short, wide screens (allowSide) the wheel moves left of the countdown / slot machine / button
 * ('side' layout) when that gives a clearly bigger wheel than stacking everything under it.
 */
export type WheelLayout = 'stack' | 'side';

export interface WheelFitOptions {
  /** Re-attach when the wheel screen mounts (the stage element may not exist at first). */
  active?: boolean;
  /** Allow the side-by-side layout on short wide screens. */
  allowSide?: boolean;
  /** Extra width the wheel needs beyond its box (outer ring + glow), per side. */
  ringPx?: number;
  min?: number;
  max?: number;
  /** Initial size before the first measurement. */
  initial?: number;
  /** Gap between wheel and side column in 'side' layout (approximate, for the width limit). */
  sideGap?: number;
}

const SIDE_MIN_WIDTH = 760;
/** Use 'side' when stacking would leave the wheel smaller than this share of the stage height. */
const SIDE_RATIO = 0.62;

export function useWheelFit(
  stageRef: RefObject<HTMLElement | null>,
  contentRef: RefObject<HTMLElement | null>,
  { active = true, allowSide = false, ringPx = 24, min = 140, max = 900, initial = 420, sideGap = 72 }: WheelFitOptions = {},
): { size: number; layout: WheelLayout } {
  const [size, setSize] = useState(initial);
  const [layout, setLayout] = useState<WheelLayout>('stack');
  const sizeRef = useRef(size);
  const layoutRef = useRef<WheelLayout>(layout);
  const stackOverheadRef = useRef<number | null>(null);
  sizeRef.current = size;
  layoutRef.current = layout;

  useLayoutEffect(() => {
    const stage = stageRef.current;
    const content = contentRef.current;
    if (!active || !stage || !content || typeof window === 'undefined') return;
    let frame = 0;

    const measure = () => {
      frame = 0;
      const wheelBox = content.querySelector<HTMLElement>('[data-wheel-box]');
      if (!wheelBox) return;
      const cs = window.getComputedStyle(stage);
      const H = stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      const W = stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      if (H <= 0 || W <= 0) return;

      const wheelH = wheelBox.offsetHeight;
      const overheadV = content.offsetHeight - wheelH;
      const current = layoutRef.current;
      let widthLimit = W - ringPx * 2;
      if (current === 'side') {
        const side = content.querySelector<HTMLElement>('[data-wheel-side]');
        widthLimit = W - (side?.offsetWidth || 0) - sideGap - ringPx * 2;
      }
      // Side layout: nothing sits under the wheel, so keep room for the outer ring that hangs below it.
      const heightLimit = H - overheadV - (current === 'side' ? ringPx : 0);
      const target = Math.round(Math.max(min, Math.min(max, heightLimit, widthLimit)));

      if (current === 'stack') {
        stackOverheadRef.current = overheadV;
        if (allowSide && W >= SIDE_MIN_WIDTH && target < SIDE_RATIO * H) {
          setLayout('side');
          return; // re-measured once the side layout is on screen
        }
      } else {
        const stackOverhead = stackOverheadRef.current;
        const stackSize = stackOverhead == null ? 0 : Math.min(H - stackOverhead, W - ringPx * 2);
        // Back to stacking when it fits well again (with a margin so it does not flip back and forth).
        if (!allowSide || W < SIDE_MIN_WIDTH || stackSize >= SIDE_RATIO * H + 40) {
          setLayout('stack');
          return;
        }
      }
      if (Math.abs(target - sizeRef.current) >= 2) setSize(target);
    };

    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(measure);
    };
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
    ro?.observe(stage);
    ro?.observe(content);
    window.addEventListener('resize', schedule);
    schedule();
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      ro?.disconnect();
      window.removeEventListener('resize', schedule);
    };
  }, [stageRef, contentRef, active, allowSide, ringPx, min, max, sideGap, layout]);

  return { size, layout };
}
