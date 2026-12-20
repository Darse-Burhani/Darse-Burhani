"use client";

import React from "react";

interface SplashScreen3DProps {
  className?: string;
}

const STAR_POSITIONS = [
  { x: 14, y: 22, s: 3.5, d: "0s" },
  { x: 24, y: 74, s: 2.5, d: "0.7s" },
  { x: 31, y: 38, s: 2.0, d: "1.4s" },
  { x: 42, y: 16, s: 3.0, d: "0.3s" },
  { x: 58, y: 20, s: 2.2, d: "1.1s" },
  { x: 69, y: 34, s: 3.4, d: "0.5s" },
  { x: 78, y: 72, s: 2.6, d: "1.8s" },
  { x: 86, y: 26, s: 3.0, d: "0.9s" },
  { x: 18, y: 54, s: 2.0, d: "1.6s" },
  { x: 82, y: 52, s: 2.4, d: "0.4s" },
  { x: 36, y: 82, s: 2.8, d: "1.2s" },
  { x: 64, y: 84, s: 2.4, d: "0.8s" },
];

/**
 * Lightweight CSS 3D Fatimi armillary sphere & golden particle field.
 * Zero WebGL / Three.js dependency — keeps login & splash boot instantaneous.
 */
export function SplashScreen3D({ className = "" }: SplashScreen3DProps) {
  return (
    <div
      className={`absolute inset-0 w-full h-full pointer-events-none overflow-hidden flex items-center justify-center ${className}`}
      aria-hidden="true"
      style={{ perspective: "1100px" }}
    >
      <style>{`
        @keyframes db-orbit-1 {
          from { transform: rotateX(68deg) rotateY(14deg) rotateZ(0deg); }
          to   { transform: rotateX(68deg) rotateY(14deg) rotateZ(360deg); }
        }
        @keyframes db-orbit-2 {
          from { transform: rotateX(52deg) rotateY(-46deg) rotateZ(360deg); }
          to   { transform: rotateX(52deg) rotateY(-46deg) rotateZ(0deg); }
        }
        @keyframes db-orbit-3 {
          from { transform: rotateX(28deg) rotateY(64deg) rotateZ(0deg); }
          to   { transform: rotateX(28deg) rotateY(64deg) rotateZ(360deg); }
        }
        @keyframes db-twinkle {
          0%, 100% { opacity: 0.25; transform: scale(0.85); }
          50%      { opacity: 0.9;  transform: scale(1.25); }
        }
      `}</style>

      {/* Concentric GPU-composited 3D gyroscope rings */}
      <div
        className="relative flex items-center justify-center"
        style={{ width: "440px", height: "440px", transformStyle: "preserve-3d" }}
      >
        <div
          className="absolute inset-0 rounded-full"
          style={{
            border: "2.5px solid rgba(243, 184, 51, 0.72)",
            boxShadow: "0 0 24px rgba(243, 184, 51, 0.22), inset 0 0 18px rgba(197, 155, 39, 0.16)",
            animation: "db-orbit-1 18s linear infinite",
            willChange: "transform",
          }}
        />
        <div
          className="absolute rounded-full"
          style={{
            width: "365px",
            height: "365px",
            border: "2px solid rgba(197, 155, 39, 0.68)",
            boxShadow: "inset 0 0 14px rgba(217, 119, 6, 0.2)",
            animation: "db-orbit-2 14s linear infinite",
            willChange: "transform",
          }}
        />
        <div
          className="absolute rounded-full"
          style={{
            width: "290px",
            height: "290px",
            border: "1.75px solid rgba(217, 119, 6, 0.64)",
            animation: "db-orbit-3 11s linear infinite",
            willChange: "transform",
          }}
        />
        {/* Subtle inner Fatimi golden halo */}
        <div
          className="absolute rounded-full"
          style={{
            width: "160px",
            height: "160px",
            background: "radial-gradient(circle, rgba(243,184,51,0.22) 0%, rgba(197,155,39,0.06) 55%, transparent 75%)",
          }}
        />
      </div>

      {/* Subtle golden constellation dots */}
      <svg
        className="absolute inset-0 w-full h-full"
        viewBox="0 0 100 100"
        preserveAspectRatio="xMidYMid slice"
      >
        {STAR_POSITIONS.map((p, idx) => (
          <circle
            key={idx}
            cx={p.x}
            cy={p.y}
            r={p.s / 10}
            fill="#f3b833"
            style={{
              transformOrigin: `${p.x}px ${p.y}px`,
              animation: `db-twinkle 3.8s ease-in-out ${p.d} infinite`,
            }}
          />
        ))}
      </svg>
    </div>
  );
}
