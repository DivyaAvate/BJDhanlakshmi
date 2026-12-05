import React, { useEffect, useRef, useState } from 'react';

/**
 * Featured prize video behind the winner (Thar / Alto / Honda Activa, see src/utils/prizeVideos.ts).
 *
 * Mount it as soon as the spin starts (`active` false): the video loads hidden, so it is ready at the
 * reveal. When `active` turns true it fades in and plays: muted, looped, inline. A dark overlay keeps
 * the winner's name / loan number / prize readable on top. If the file cannot load, nothing is shown
 * (the normal winner card stays), no error.
 */
export interface PrizeVideoBackdropProps {
  src: string | null;
  active: boolean;
  /** positioning classes of the layer (e.g. "absolute inset-0 -z-10") */
  className?: string;
  /** overlay strength 0..1 (default 0.55) */
  dim?: number;
}

export default function PrizeVideoBackdrop({ src, active, className = 'absolute inset-0', dim = 0.55 }: PrizeVideoBackdropProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (active) {
      const p = v.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } else {
      v.pause();
    }
  }, [active, src, failed]);

  if (!src || failed) return null;

  return (
    <div
      className={`${className} overflow-hidden pointer-events-none`}
      data-testid="prize-video-layer"
      data-active={active ? 'true' : 'false'}
      aria-hidden="true"
      style={{ opacity: active ? 1 : 0, transition: 'opacity 600ms ease' }}
    >
      <video
        ref={videoRef}
        data-testid="prize-video"
        src={src}
        muted
        loop
        playsInline
        autoPlay={active}
        preload="auto"
        className="w-full h-full object-cover"
        onError={() => setFailed(true)}
        onCanPlay={(e) => {
          // slow network: the reveal came before enough data; start as soon as it can play
          if (active && e.currentTarget.paused) e.currentTarget.play().catch(() => {});
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background: `linear-gradient(180deg, rgba(4,6,12,${Math.min(0.9, dim + 0.15)}) 0%, rgba(4,6,12,${dim}) 35%, rgba(4,6,12,${dim}) 65%, rgba(4,6,12,${Math.min(0.92, dim + 0.25)}) 100%)`,
        }}
      />
    </div>
  );
}
