import React, { useEffect, useRef } from 'react';
import { sharedAnimationClock, type AnimationTickFrame } from '../../utils/animationClock';

interface WinampAnalyzerCanvasProps {
  mode: 'spectrum' | 'oscilloscope';
  isPlaying: boolean;
  isStandby?: boolean;
  width?: number;
  height?: number;
  barCount?: number;
  className?: string;
}

export const WinampAnalyzerCanvas: React.FC<WinampAnalyzerCanvasProps> = React.memo(
  ({
    mode,
    isPlaying,
    isStandby = false,
    width = 80,
    height = 22,
    barCount = 19,
    className = 'w-full h-full block',
  }) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const peaksRef = useRef<Float32Array>(new Float32Array(barCount));

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const drawFrame = (frame: AnimationTickFrame | null) => {
        ctx.clearRect(0, 0, width, height);

        if (mode === 'spectrum') {
          const bands = frame && !frame.isIdleReset && isPlaying && !isStandby ? frame.spectrum : null;
          const totalGap = Math.max(0, barCount - 1);
          const barW = Math.max(2, Math.floor((width - totalGap) / barCount));
          const peaks = peaksRef.current;

          for (let i = 0; i < barCount; i++) {
            const rawVal = bands ? (bands[i % bands.length] ?? 0.08) : 0.08;
            const norm = Math.max(0.08, Math.min(1, rawVal));
            if (isPlaying && !isStandby && frame && !frame.isIdleReset) {
              peaks[i] = Math.max(norm, (peaks[i] ?? 0) - 0.035);
            } else {
              peaks[i] = 0.08;
            }
            const barH = Math.max(2, Math.round(norm * (height - 2)));
            const x = i * (barW + 1);
            const y = height - barH;

            const grad = ctx.createLinearGradient(0, height, 0, 0);
            grad.addColorStop(0, '#00FF00');
            grad.addColorStop(0.55, '#FFFF00');
            grad.addColorStop(0.8, '#FF8000');
            grad.addColorStop(1, '#FF0000');
            ctx.fillStyle = grad;
            ctx.fillRect(x, y, barW, barH);

            const peakY = Math.max(0, height - Math.round((peaks[i] ?? 0.08) * (height - 2)) - 1);
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(x, peakY, barW, 1);
          }
        } else {
          const samples =
            frame && !frame.isIdleReset && isPlaying && !isStandby ? frame.waveform : null;
          const midY = height / 2;
          ctx.beginPath();
          ctx.strokeStyle = '#00FF00';
          ctx.lineWidth = 1.25;
          const count = 38;
          for (let i = 0; i < count; i++) {
            const x = (i / (count - 1)) * width;
            const s = samples ? (samples[i % samples.length] ?? 0) : 0;
            const y = midY - s * (height * 0.42);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      };

      drawFrame(null);

      if (!isPlaying || isStandby) {
        return () => {
          canvas.width = 0;
          canvas.height = 0;
        };
      }

      const unsubscribe = sharedAnimationClock.subscribe((frame) => {
        drawFrame(frame);
      });

      return () => {
        unsubscribe();
        canvas.width = 0;
        canvas.height = 0;
      };
    }, [mode, isPlaying, isStandby, width, height, barCount]);

    return (
      <canvas
        ref={canvasRef}
        width={width}
        height={height}
        aria-hidden="true"
        style={{ imageRendering: 'pixelated' }}
        className={className}
      />
    );
  }
);

WinampAnalyzerCanvas.displayName = 'WinampAnalyzerCanvas';
