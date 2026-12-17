"use client";

import { useEffect, useRef } from "react";

interface VisualizerCanvasProps {
  analyser: AnalyserNode | null;
  isPlaying: boolean;
  bpm: number;
}

const BAUHAUS_LIGHT = [
  "#1456c2", // Cobalt blue
  "#0284c7", // Sky cyan
  "#fbca36", // Marigold yellow
  "#dc2f25", // Bauhaus red
  "#c91866", // Pop pink
];

const BAUHAUS_DARK = [
  "#3b82f6", // Electric blue
  "#22d3ee", // Cyan
  "#fde047", // Bright yellow
  "#f25449", // Coral red
  "#f472b6", // Pop pink
];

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

    const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

    const resolveDark = () => {
      const meta = document.querySelector('meta[name="color-scheme"]');
      const content = meta?.getAttribute("content");
      if (content === "dark") return true;
      if (content === "light") return false;
      return darkQuery.matches;
    };

    let isDark = resolveDark();
    let reduceMotion = motionQuery.matches;
    let rafId = 0;

    const onThemeChange = () => {
      isDark = resolveDark();
      if (reduceMotion && !isPlaying) {
        rafId = requestAnimationFrame(render);
      }
    };
    const onMotionChange = (e: MediaQueryListEvent) => {
      reduceMotion = e.matches;
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(render);
    };

    darkQuery.addEventListener("change", onThemeChange);
    motionQuery.addEventListener("change", onMotionChange);

    const meta = document.querySelector('meta[name="color-scheme"]');
    const metaObserver = meta ? new MutationObserver(onThemeChange) : null;
    if (meta && metaObserver) {
      metaObserver.observe(meta, {
        attributes: true,
        attributeFilter: ["content"],
      });
    }

    const dataArray = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;

    const render = (now: number) => {
      const dpr = window.devicePixelRatio || 1;
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (width > 0 && height > 0) {
        const targetW = Math.floor(width * dpr);
        const targetH = Math.floor(height * dpr);
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      const palette = isDark ? BAUHAUS_DARK : BAUHAUS_LIGHT;
      const barCount = 35;
      const gap = 5;
      const horizontalPad = 6;
      const usableW = Math.max(0, width - horizontalPad * 2);
      const barWidth = Math.max(4, (usableW - gap * (barCount - 1)) / barCount);

      if (analyser && dataArray && isPlaying) {
        analyser.getByteFrequencyData(dataArray);
      }

      // Crisp Bauhaus baseline
      ctx.beginPath();
      ctx.strokeStyle = isDark
        ? "rgba(250, 246, 238, 0.3)"
        : "rgba(27, 29, 36, 0.25)";
      ctx.lineWidth = 1.5;
      ctx.moveTo(horizontalPad, height - 6);
      ctx.lineTo(width - horizontalPad, height - 6);
      ctx.stroke();

      for (let i = 0; i < barCount; i++) {
        const t = i / (barCount - 1);
        let ratio = 0.18;

        if (isPlaying && dataArray) {
          const binIdx = Math.min(
            dataArray.length - 1,
            Math.floor(t * (dataArray.length * 0.72)),
          );
          ratio = Math.max(0.14, dataArray[binIdx] / 255);
        } else if (reduceMotion) {
          ratio = 0.22 + 0.12 * Math.sin(i * 0.45);
        } else {
          const speed = (bpm / 120) * 0.0024;
          ratio = 0.2 + 0.12 * Math.sin(now * speed + i * 0.38);
        }

        const barHeight = Math.max(6, ratio * (height - 18));
        const x = horizontalPad + i * (barWidth + gap);
        const y = height - barHeight - 6;

        const blockColor = palette[i % palette.length];
        ctx.globalAlpha = isPlaying ? 0.96 : isDark ? 0.6 : 0.55;
        ctx.fillStyle = blockColor;

        // Sharp Bauhaus geometric bar with rounded top cap
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barHeight, [3, 3, 0, 0]);
        ctx.fill();

        if (isPlaying && ratio > 0.28) {
          ctx.globalAlpha = 0.95;
          ctx.fillStyle = isDark ? "#faf6ee" : "#1b1d24";
          ctx.fillRect(x, Math.max(4, y - 4), barWidth, 2);
        }
      }

      ctx.restore();
      if (!reduceMotion || isPlaying) {
        rafId = requestAnimationFrame(render);
      }
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      darkQuery.removeEventListener("change", onThemeChange);
      motionQuery.removeEventListener("change", onMotionChange);
      metaObserver?.disconnect();
    };
  }, [analyser, isPlaying, bpm]);

  return (
    <canvas
      ref={canvasRef}
      aria-label="Audio frequency spectrum visualizer"
      className="soft-input h-28 w-full rounded-2xl p-2"
    />
  );
}
