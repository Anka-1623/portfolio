"use client";

import { useEffect, useRef, useState } from "react";

const CHARS = "!<>-_\\/[]{}=+*^?#01";

/**
 * Text that decodes itself the first time it scrolls into view: each letter
 * cycles through symbols, then locks, left to right. The server renders the
 * final text, so there is nothing to hydrate and nothing for readers to miss.
 */
export default function ScrambleText({
  text,
  className,
  duration = 0.7,
}: {
  text: string;
  className?: string;
  duration?: number;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(text);

  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let raf = 0;
    const run = () => {
      const start = performance.now();
      const step = (now: number) => {
        const t = (now - start) / 1000 / duration;
        let out = "";
        for (let i = 0; i < text.length; i++) {
          const lockAt = (i + 1) / text.length;
          out +=
            text[i] === " " || t >= lockAt
              ? text[i]
              : CHARS[Math.floor(Math.random() * CHARS.length)];
        }
        setShown(out);
        if (t < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    };

    const watcher = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        watcher.disconnect();
        run();
      },
      { threshold: 0.6 },
    );
    watcher.observe(el);
    return () => {
      watcher.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [text, duration]);

  return (
    <span ref={ref} className={className}>
      <span className="sr-only">{text}</span>
      <span aria-hidden>{shown}</span>
    </span>
  );
}
