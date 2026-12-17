"use client";

import { useEffect, useRef } from "react";

interface VisualizerCanvasProps {
  analyser: AnalyserNode | null;
  isPlaying: boolean;
  bpm: number;
}

function resolveCanvasColor(
  ctx: CanvasRenderingContext2D,
  candidate: string,
  fallback: string,
): string {
  // CanvasGradient.addColorStop throws on unresolved CSS functions like light-dark()
  ctx.fillStyle = fallback;
  if (candidate) {
    ctx.fillStyle = candidate;
  }
  return typeof ctx.fillStyle === "string" ? ctx.fillStyle : fallback;
}

export function VisualizerCanvas({
  analyser,
  isPlaying,
  bpm,
}: VisualizerCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    const dataArray = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;

    const render = (now: number) => {
      const dpr = window.devicePixelRatio || 1;
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      const styles = getComputedStyle(canvas);
      const accent = resolveCanvasColor(ctx, styles.color, "#6366f1");
      const accentSoft = resolveCanvasColor(
        ctx,
        styles.textDecorationColor,
        "#38bdf8",
      );
      const muted = resolveCanvasColor(ctx, styles.borderTopColor, "#3f3f46");

      const barCount = 36;
      const gap = 4;
      const barWidth = Math.max(3, (width - gap * (barCount - 1)) / barCount);

      if (analyser && dataArray && isPlaying) {
        analyser.getByteFrequencyData(dataArray);
      }

      for (let i = 0; i < barCount; i++) {
        let ratio = 0.14;
        if (isPlaying && dataArray) {
          const binIdx = Math.min(dataArray.length - 1, Math.floor((i / barCount) * (dataArray.length * 0.75)));
          ratio = Math.max(0.12, dataArray[binIdx] / 255);
        } else {
          const speed = (bpm / 120) * 0.002;
          ratio = 0.14 + 0.12 * Math.sin(now * speed + i * 0.35);
        }

        const barHeight = Math.max(4, ratio * (height - 10));
        const x = i * (barWidth + gap);
        const y = height - barHeight - 2;

        const grad = ctx.createLinearGradient(0, y, 0, height);
        grad.addColorStop(0, isPlaying ? accentSoft : muted);
        grad.addColorStop(1, isPlaying ? accent : muted);
        ctx.fillStyle = grad;

        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barHeight, 3);
        ctx.fill();
      }

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [analyser, isPlaying, bpm]);

  return (
    <canvas
      ref={canvasRef}
      aria-label="Audio frequency spectrum visualizer"
      className="h-24 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] p-2 text-[var(--accent)] decoration-[var(--accent-soft)]"
    />
  );
}
