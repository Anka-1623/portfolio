"use client";

import { useEffect, useRef } from "react";

/*
 * A canvas split into a grid of monospace cells. The sizing, off-screen pause
 * and reduced-motion handling follow the approach of ASCII Anything
 * (github.com/Eelvanpsd/ASCII-Anything, MIT), rewritten small for this site.
 */

export const RAMP = " .:-=+*#%@";

export type GridFrame = {
  ctx: CanvasRenderingContext2D;
  cols: number;
  rows: number;
  cellW: number;
  cellH: number;
  width: number;
  height: number;
  /** Seconds since the grid started animating. */
  time: number;
  /** Pointer in grid cells; `active` is false when it is outside. */
  pointer: { col: number; row: number; active: boolean };
  /** The canvas's inherited CSS color. */
  color: string;
  put: (col: number, row: number, char: string, alpha?: number, color?: string) => void;
};

export function rampChar(value: number, ramp = RAMP) {
  const i = Math.floor(value * ramp.length);
  return ramp[i < 0 ? 0 : i >= ramp.length ? ramp.length - 1 : i];
}

export function useCharGrid(
  draw: (frame: GridFrame) => void,
  { cellSize = 12, fps = 30 }: { cellSize?: number; fps?: number } = {},
) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawRef = useRef(draw);

  useEffect(() => {
    drawRef.current = draw;
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let offX = 0;
    let offY = 0;
    let lastFill = "";
    let lastAlpha = 1;

    const frame: GridFrame = {
      ctx,
      cols: 0,
      rows: 0,
      cellW: 1,
      cellH: 1,
      width: 0,
      height: 0,
      time: 0,
      pointer: { col: -1, row: -1, active: false },
      color: "#fff",
      put(col, row, char, alpha = 1, color = frame.color) {
        if (char === " " || alpha <= 0.01) return;
        if (color !== lastFill) {
          ctx.fillStyle = color;
          lastFill = color;
        }
        const a = alpha > 1 ? 1 : alpha;
        if (a !== lastAlpha) {
          ctx.globalAlpha = a;
          lastAlpha = a;
        }
        ctx.fillText(char, offX + col * frame.cellW, offY + row * frame.cellH);
      },
    };

    const render = (delta: number) => {
      if (!frame.cols || !frame.rows) return;
      frame.time += delta;
      ctx.clearRect(0, 0, frame.width, frame.height);
      ctx.globalAlpha = 1;
      lastAlpha = 1;
      ctx.fillStyle = frame.color;
      lastFill = frame.color;
      drawRef.current(frame);
    };

    const resize = () => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const style = getComputedStyle(canvas);
      frame.width = w;
      frame.height = h;
      frame.color = style.color;
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.textBaseline = "top";
      ctx.font = `500 ${cellSize}px ${style.fontFamily}`;
      frame.cellW = ctx.measureText("M").width || cellSize * 0.6;
      frame.cellH = Math.round(cellSize * 1.2);
      frame.cols = Math.floor(w / frame.cellW);
      frame.rows = Math.floor(h / frame.cellH);
      offX = (w - frame.cols * frame.cellW) / 2;
      offY = (h - frame.rows * frame.cellH) / 2;
      if (still) render(0);
    };

    let raf = 0;
    let last = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (!last) last = now;
      const elapsed = now - last;
      if (elapsed < 1000 / fps - 1) return;
      last = now;
      render(Math.min(elapsed, 100) / 1000);
    };
    const start = () => {
      if (still || raf) return;
      last = 0;
      raf = requestAnimationFrame(tick);
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };

    // The pointer is tracked on the window so the canvas can stay
    // pointer-events: none and never block links above it.
    const move = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      const x = ((e.clientX - r.left) * frame.width) / (r.width || 1);
      const y = ((e.clientY - r.top) * frame.height) / (r.height || 1);
      const inside = x >= 0 && y >= 0 && x <= frame.width && y <= frame.height;
      frame.pointer.active = inside;
      frame.pointer.col = (x - offX) / frame.cellW;
      frame.pointer.row = (y - offY) / frame.cellH;
    };
    window.addEventListener("pointermove", move, { passive: true });

    const sizer = new ResizeObserver(resize);
    sizer.observe(canvas);
    const watcher = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) start();
      else stop();
    });
    watcher.observe(canvas);
    document.fonts?.ready.then(resize);
    resize();

    return () => {
      stop();
      sizer.disconnect();
      watcher.disconnect();
      window.removeEventListener("pointermove", move);
    };
  }, [cellSize, fps]);

  return canvasRef;
}
