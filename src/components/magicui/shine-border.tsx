"use client";

import { cn } from "../../lib/utils";

interface ShineBorderProps {
  borderRadius?: number;
  borderWidth?: number;
  duration?: number;
  color?: string | string[];
  className?: string;
  children: React.ReactNode;
}

export function ShineBorder({
  borderRadius = 8,
  borderWidth = 1,
  duration = 14,
  color = "#10B981",
  className,
  children,
}: ShineBorderProps) {
  const colors = Array.isArray(color) ? color : [color];
  const conicStops = colors.length === 1
    ? `${colors[0]}, transparent 40%, transparent 60%, ${colors[0]}`
    : colors.length === 2
      ? `${colors[0]}, ${colors[1]}, transparent 40%, transparent 60%, ${colors[0]}`
      : `${colors[0]}, ${colors[1]}, ${colors[2] ?? colors[0]}, transparent 40%, transparent 60%, ${colors[0]}`;

  return (
    <div
      className={cn("group relative w-full", className)}
      style={{ borderRadius: `${borderRadius}px` }}
    >
      {/* Animated spinning gradient border */}
      <div
        className="absolute inset-0 overflow-hidden"
        style={{ borderRadius: `${borderRadius}px` }}
      >
        <div
          className="absolute"
          style={{
            inset: `-${200}%`,
            background: `conic-gradient(from 0deg, ${conicStops})`,
            animation: `shine-spin ${duration}s linear infinite`,
          }}
        />
      </div>

      {/* Inner content - overlaps the gradient, leaving only borderWidth visible */}
      <div
        className="relative bg-card"
        style={{
          margin: `${borderWidth}px`,
          borderRadius: `${Math.max(borderRadius - borderWidth, 0)}px`,
        }}
      >
        {children}
      </div>
    </div>
  );
}
