"use client";

import { useEffect, useRef } from "react";
import { cn } from "../../lib/utils";

interface MorphingTextProps {
  texts: string[];
  className?: string;
  morphTime?: number;
  cooldownTime?: number;
}

export function MorphingText({
  texts,
  className,
  morphTime = 1.5,
  cooldownTime = 3,
}: MorphingTextProps) {
  const text1Ref = useRef<HTMLSpanElement>(null);
  const text2Ref = useRef<HTMLSpanElement>(null);
  const indexRef = useRef(0);
  const animRef = useRef<number>(0);
  const timeRef = useRef(0);

  useEffect(() => {
    if (texts.length < 2) return;

    const el1 = text1Ref.current;
    const el2 = text2Ref.current;
    if (!el1 || !el2) return;

    const totalCycle = cooldownTime + morphTime;

    // Initialize: el1 shows first text, el2 hidden
    el1.textContent = texts[0];
    el2.textContent = texts[1];
    el1.style.opacity = "100%";
    el1.style.filter = "";
    el2.style.opacity = "0%";
    el2.style.filter = "";
    indexRef.current = 0;
    timeRef.current = 0;

    let lastTime = performance.now();

    const animate = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;
      timeRef.current += dt;

      // Cycle complete: advance to next text pair
      if (timeRef.current >= totalCycle) {
        timeRef.current -= totalCycle;
        indexRef.current = (indexRef.current + 1) % texts.length;
        const nextIdx = (indexRef.current + 1) % texts.length;
        el1.textContent = texts[indexRef.current];
        el2.textContent = texts[nextIdx];
      }

      const t = timeRef.current;

      if (t < cooldownTime) {
        // Cooldown: show el1 (current text) clearly, hide el2
        el1.style.opacity = "100%";
        el1.style.filter = "";
        el2.style.opacity = "0%";
        el2.style.filter = "";
      } else {
        // Morph: fade el1 out, fade el2 in with blur effect
        const fraction = Math.min((t - cooldownTime) / morphTime, 1);

        const blurIn = Math.max(Math.min(8 / (fraction + 0.01) - 8, 100), 0);
        el2.style.filter = `blur(${blurIn}px)`;
        el2.style.opacity = `${Math.pow(fraction, 0.4) * 100}%`;

        const inv = 1 - fraction;
        const blurOut = Math.max(Math.min(8 / (inv + 0.01) - 8, 100), 0);
        el1.style.filter = `blur(${blurOut}px)`;
        el1.style.opacity = `${Math.pow(inv, 0.4) * 100}%`;
      }

      animRef.current = requestAnimationFrame(animate);
    };

    animRef.current = requestAnimationFrame(animate);
    return () => {
      if (animRef.current) cancelAnimationFrame(animRef.current);
    };
  }, [texts, morphTime, cooldownTime]);

  return (
    <div className={cn("relative inline-block", className)}>
      <span
        ref={text1Ref}
        className="absolute inset-0 flex items-center"
      />
      <span
        ref={text2Ref}
        className="absolute inset-0 flex items-center"
      />
      {/* Invisible placeholder for sizing */}
      <span className="invisible">
        {texts.reduce((a, b) => (a.length > b.length ? a : b), "")}
      </span>
    </div>
  );
}
