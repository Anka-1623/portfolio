"use client";

import type { MotionValue } from "framer-motion";
import { useRef } from "react";
import { rampChar, useCharGrid } from "./useCharGrid";

// An icosahedron is the intersection of 20 half-spaces. Their normals point
// at the vertices of a dodecahedron, so a ray-vs-planes test per cell is all
// it takes to shade a solid gem without any 3D library.
const PHI = (1 + Math.sqrt(5)) / 2;
const NORMALS: [number, number, number][] = (() => {
  const out: [number, number, number][] = [];
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) out.push([x, y, z]);
  for (const a of [-1, 1])
    for (const b of [-1, 1]) {
      out.push([0, a / PHI, b * PHI]);
      out.push([a / PHI, b * PHI, 0]);
      out.push([a * PHI, 0, b / PHI]);
    }
  return out.map(([x, y, z]) => {
    const l = Math.hypot(x, y, z);
    return [x / l, y / l, z / l];
  });
})();
const INRADIUS = 0.7947; // for a circumradius of 1

const LIGHT = (() => {
  const v = [-0.45, 0.6, 0.66];
  const l = Math.hypot(v[0], v[1], v[2]);
  return v.map((c) => c / l);
})();

const FACE_RAMP = " .:-=+*#%";
const ACCENT = "#e8632f";

// Screen-space distance from (x, y) to the line where two face planes meet.
// Each plane's depth is linear in x and y, so the gap between two depths
// divided by the length of their gradient difference is that distance.
function edgeDistance(rot: Float32Array, a: number, b: number, gap: number) {
  const gx = rot[a * 3] / rot[a * 3 + 2] - rot[b * 3] / rot[b * 3 + 2];
  const gy = rot[a * 3 + 1] / rot[a * 3 + 2] - rot[b * 3 + 1] / rot[b * 3 + 2];
  return Math.abs(gap) / (Math.hypot(gx, gy) || 1e-6);
}

function edgeChar(dx: number, dy: number) {
  let a = Math.atan2(dy, dx);
  if (a < 0) a += Math.PI;
  const s = a / Math.PI; // 0..1, half turn
  if (s < 0.125 || s >= 0.875) return "-";
  if (s < 0.375) return "/";
  if (s < 0.625) return "|";
  return "\\";
}

export default function AsciiGem({ progress }: { progress: MotionValue<number> }) {
  const tiltRef = useRef({ x: 0, y: 0 });
  const rotRef = useRef(new Float32Array(NORMALS.length * 3));

  const ref = useCharGrid(
    ({ cols, rows, cellW, cellH, time, pointer, put, color }) => {
      const p = progress.get();
      const tilt = tiltRef.current;
      const rot = rotRef.current;

      // The pointer leans the gem a little; it eases so it never snaps.
      const tx = pointer.active ? (pointer.row / rows - 0.5) * 0.9 : 0;
      const ty = pointer.active ? (pointer.col / cols - 0.5) * 0.9 : 0;
      tilt.x += (tx - tilt.x) * 0.06;
      tilt.y += (ty - tilt.y) * 0.06;

      const ax = time * 0.09 + tilt.x;
      const ay = time * 0.16 + tilt.y;
      const az = p * Math.PI * 0.7;
      const [sx, cx] = [Math.sin(ax), Math.cos(ax)];
      const [sy, cy] = [Math.sin(ay), Math.cos(ay)];
      const [sz, cz] = [Math.sin(az), Math.cos(az)];

      for (let i = 0; i < NORMALS.length; i++) {
        let [x, y, z] = NORMALS[i];
        // X, then Y, then Z.
        [y, z] = [y * cx - z * sx, y * sx + z * cx];
        [x, z] = [x * cy + z * sy, -x * sy + z * cy];
        [x, y] = [x * cz - y * sz, x * sz + y * cz];
        rot[i * 3] = x;
        rot[i * 3 + 1] = y;
        rot[i * 3 + 2] = z;
      }

      const scale = 1 + p * 0.4;
      const radiusPx = Math.min(cols * cellW, rows * cellH) * 0.4 * scale;
      const r = INRADIUS;
      const Z0 = 3;
      // Lines are about one cell wide, whatever the gem size.
      const edge = (cellW / radiusPx) * 0.62;

      for (let row = 0; row < rows; row++) {
        const y = -((row + 0.5) * cellH - (rows * cellH) / 2) / radiusPx;
        for (let col = 0; col < cols; col++) {
          const x = ((col + 0.5) * cellW - (cols * cellW) / 2) / radiusPx;
          if (x * x + y * y > 1.05) continue;

          let t1 = -Infinity;
          let t2 = -Infinity;
          let t3 = -Infinity;
          let f1 = -1;
          let f2 = -1;
          let f3 = -1;
          let tOut = Infinity;
          let fOut = -1;
          let miss = false;

          for (let i = 0; i < NORMALS.length; i++) {
            const nx = rot[i * 3];
            const ny = rot[i * 3 + 1];
            const nz = rot[i * 3 + 2];
            const base = nx * x + ny * y + nz * Z0 - r;
            if (Math.abs(nz) < 1e-4) {
              if (nx * x + ny * y > r) miss = true;
              continue;
            }
            const t = base / nz;
            if (nz > 0) {
              if (t > t1) {
                t3 = t2;
                f3 = f2;
                t2 = t1;
                f2 = f1;
                t1 = t;
                f1 = i;
              } else if (t > t2) {
                t3 = t2;
                f3 = f2;
                t2 = t;
                f2 = i;
              } else if (t > t3) {
                t3 = t;
                f3 = i;
              }
            } else if (t < tOut) {
              tOut = t;
              fOut = i;
            }
          }
          if (miss || f1 < 0 || t1 > tOut) continue;

          const nx = rot[f1 * 3];
          const ny = rot[f1 * 3 + 1];
          const nz = rot[f1 * 3 + 2];

          // Corners, then edges between two front faces, then the outline.
          const d12 = f2 >= 0 ? edgeDistance(rot, f1, f2, t1 - t2) : Infinity;
          const d13 = f3 >= 0 ? edgeDistance(rot, f1, f3, t1 - t3) : Infinity;
          const dOut = fOut >= 0 ? edgeDistance(rot, f1, fOut, tOut - t1) : Infinity;
          if ((d12 < edge && d13 < edge) || (d12 < edge * 0.6 && dOut < edge * 0.6)) {
            put(col, row, "o", 1, ACCENT);
            continue;
          }
          if (d12 < edge) {
            const ex = ny * rot[f2 * 3 + 2] - nz * rot[f2 * 3 + 1];
            const ey = nz * rot[f2 * 3] - nx * rot[f2 * 3 + 2];
            put(col, row, edgeChar(ex, ey), 0.95, ACCENT);
            continue;
          }
          if (dOut < edge) {
            const ex = ny * rot[fOut * 3 + 2] - nz * rot[fOut * 3 + 1];
            const ey = nz * rot[fOut * 3] - nx * rot[fOut * 3 + 2];
            put(col, row, edgeChar(ex, ey), 0.8, ACCENT);
            continue;
          }

          const lambert = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);
          // A slow, per-cell flicker keeps the faces alive without moving them.
          const n = Math.sin(col * 12.99 + row * 78.23 + Math.floor(time * 3) * 3.7) * 43758.5;
          const jitter = (n - Math.floor(n) - 0.5) * 0.12;
          const v = 0.08 + lambert * lambert * 0.92 + jitter;
          put(col, row, rampChar(v, FACE_RAMP), 0.18 + lambert * 0.72, color);
        }
      }
    },
    { cellSize: 13, fps: 30 },
  );

  return <canvas ref={ref} aria-hidden className="block size-full font-mono text-fg" />;
}
