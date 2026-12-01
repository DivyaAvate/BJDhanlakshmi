import React, { useEffect, useState } from 'react';

// Festive Luxury Colors: Gold, Ivory, Ruby, Emerald, Champagne
const LUXURY_COLORS = [
  '#F5D77F', // Light Gold
  '#D4AF37', // Metallic Gold
  '#FDE047', // Shimmer Gold
  '#FFFDD0', // Cream Ivory
  '#DC2626', // Ruby Red
  '#991B1B', // Deep Crimson
  '#10B981', // Emerald
  '#F59E0B', // Warm Amber
];

interface ConfettiPiece {
  id: number;
  x: number;
  y: number;
  rotation: number;
  scale: number;
  color: string;
  delay: number;
  duration: number;
  shape: 'rect' | 'circle' | 'strip';
}

export default function Confetti() {
  const [pieces, setPieces] = useState<ConfettiPiece[]>([]);

  useEffect(() => {
    // Generate 180 festive pieces
    const shapes: ('rect' | 'circle' | 'strip')[] = ['rect', 'circle', 'strip'];
    const newPieces: ConfettiPiece[] = Array.from({ length: 180 }).map((_, i) => ({
      id: i,
      x: Math.random() * 100, // vw
      y: -10 - Math.random() * 25, // vh
      rotation: Math.random() * 360,
      scale: Math.random() * 0.7 + 0.3,
      color: LUXURY_COLORS[Math.floor(Math.random() * LUXURY_COLORS.length)],
      delay: Math.random() * 1.8,
      duration: Math.random() * 2.5 + 3.2,
      shape: shapes[Math.floor(Math.random() * shapes.length)],
    }));
    setPieces(newPieces);
  }, []);

  return (
    <div
      className="fixed inset-0 pointer-events-none z-[100] overflow-hidden select-none"
      aria-hidden="true"
    >
      {pieces.map((p) => {
        const isStrip = p.shape === 'strip';
        const isCircle = p.shape === 'circle';

        return (
          <div
            key={p.id}
            className={`absolute pointer-events-none ${
              isCircle
                ? 'w-3 h-3 rounded-full'
                : isStrip
                  ? 'w-2 h-7 rounded-sm'
                  : 'w-3.5 h-5 rounded-xs'
            }`}
            style={{
              left: `${p.x}vw`,
              top: `${p.y}vh`,
              backgroundColor: p.color,
              boxShadow: p.color.includes('D4AF37') || p.color.includes('F5D77F')
                ? `0 0 8px ${p.color}`
                : 'none',
              transform: `rotate(${p.rotation}deg) scale(${p.scale})`,
              animation: `fall ${p.duration}s cubic-bezier(0.25, 0.46, 0.45, 0.94) ${p.delay}s forwards`,
            }}
          />
        );
      })}
      <style>{`
        @keyframes fall {
          0% {
            transform: translateY(0) rotate(0deg);
            opacity: 1;
          }
          75% {
            opacity: 0.9;
          }
          100% {
            transform: translateY(120vh) rotate(720deg);
            opacity: 0;
          }
        }
      `}</style>
    </div>
  );
}
