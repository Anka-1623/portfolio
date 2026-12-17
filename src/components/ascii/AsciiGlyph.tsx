"use client";

import { useEffect, useRef } from "react";
import type { IconType } from "react-icons";
import { rampChar, useCharGrid } from "./useCharGrid";

const RAMP = " .:-=+*#%@";
const NOISE = "01#%*+=-:/\\|";
const ACCENT = "#e8632f";

/**
 * Draws an icon as characters. The icon's coverage per cell picks the
 * character, and the area around the pointer wakes up: it brightens, scrambles
 * and takes the accent color.
 */
export default function AsciiGlyph({
  Icon,
  className = "",
  cellSize = 11,
  hot = ACCENT,
}: {
  Icon: IconType;
  className?: string;
  cellSize?: number;
  /** Color of the cells around the pointer. */
  hot?: string;
}) {
  const holder = useRef<HTMLSpanElement>(null);
  const image = useRef<HTMLImageElement | null>(null);
  const mask = useRef<{ key: string; data: Float32Array | null }>({ key: "", data: null });
  const wake = useRef(0);

  // Serialize the rendered icon so it can be sampled like an image.
  useEffect(() => {
    const svg = holder.current?.querySelector("svg");
    if (!svg) return;
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    clone.setAttribute("width", "512");
    clone.setAttribute("height", "512");
    clone.setAttribute("color", "#000");
    const img = new Image();
    img.onload = () => {
      image.current = img;
      mask.current.key = "";
    };
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
      new XMLSerializer().serializeToString(clone),
    )}`;
  }, [Icon]);

  const ref = useCharGrid(
    ({ cols, rows, cellW, cellH, time, pointer, put, color }) => {
      const img = image.current;
      if (!img) return;

      // Rebuild the coverage grid when the grid size changes.
      const key = `${cols}x${rows}`;
      if (mask.current.key !== key) {
        const side = Math.min(cols * cellW, rows * cellH);
        const off = document.createElement("canvas");
        off.width = cols;
        off.height = rows;
        const octx = off.getContext("2d", { willReadFrequently: true });
        if (!octx) return;
        const w = side / cellW;
        const h = side / cellH;
        octx.drawImage(img, (cols - w) / 2, (rows - h) / 2, w, h);
        const px = octx.getImageData(0, 0, cols, rows).data;
        const data = new Float32Array(cols * rows);
        for (let i = 0; i < data.length; i++) data[i] = px[i * 4 + 3] / 255;
        mask.current = { key, data };
      }
      const data = mask.current.data;
      if (!data) return;

      wake.current += ((pointer.active ? 1 : 0) - wake.current) * 0.08;
      const radius = 9 * cellH;

      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const m = data[row * cols + col];
          if (m < 0.04) continue;

          let boost = 0;
          if (wake.current > 0.01) {
            const dx = (col - pointer.col) * cellW;
            const dy = (row - pointer.row) * cellH;
            boost = Math.exp(-(dx * dx + dy * dy) / (radius * radius)) * wake.current;
          }

          const n = Math.sin(col * 12.99 + row * 78.23 + Math.floor(time * (2 + boost * 14)) * 3.7) * 43758.5;
          const rnd = n - Math.floor(n);
          const char =
            boost > 0.25 && rnd < boost * 0.7
              ? NOISE[Math.floor(rnd * 97) % NOISE.length]
              : rampChar(0.25 + m * 0.7 + (rnd - 0.5) * 0.1, RAMP);
          put(col, row, char, 0.55 + m * 0.45 + boost, boost > 0.35 ? hot : color);
        }
      }
    },
    { cellSize, fps: 24 },
  );

  return (
    <>
      <span ref={holder} hidden aria-hidden>
        <Icon />
      </span>
      <canvas ref={ref} aria-hidden className={`block font-mono ${className}`} />
    </>
  );
}
