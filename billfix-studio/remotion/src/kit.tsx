// Billfix Studio – gemeinsame Bausteine (Farben, Schrift, Logo, Hintergründe, Effekte)
import React from "react";
import { AbsoluteFill, Easing, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { loadFont } from "@remotion/fonts";

const F = (w: string, f: string) => loadFont({ family: "BF", url: staticFile(`fonts/${f}`), weight: w });
F("500", "Inter-Medium.otf");
F("600", "Inter-SemiBold.otf");
F("700", "InterDisplay-Bold.otf");
F("800", "InterDisplay-ExtraBold.otf");
F("900", "InterDisplay-Black.otf");

export const OR = "#FF8A1E";
export const OR2 = "#FFB04D";
export const TEAL = "#19D3C5";
export const NAVY = "#0A1B33";
export const RED = "#FF4D5E";
export const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
export const outExpo = Easing.bezier(0.16, 1, 0.3, 1);
export const inOut = Easing.bezier(0.45, 0, 0.55, 1);
export const pad4 = (n: number) => String(n).padStart(4, "0");

export type Palette = { a: string; b: string; c: string; glow: string; accent: string };
export const PALETTES: Record<string, Palette> = {
  night: { a: "#123a5c", b: NAVY, c: "#050b16", glow: "rgba(25,211,197,0.22)", accent: OR },
  ember: { a: "#5a2410", b: "#24100a", c: "#0c0605", glow: "rgba(255,138,30,0.25)", accent: OR2 },
  slate: { a: "#2a3340", b: "#141a22", c: "#07090c", glow: "rgba(255,255,255,0.10)", accent: OR },
  mint: { a: "#0f4a44", b: "#082622", c: "#030d0c", glow: "rgba(25,211,197,0.28)", accent: OR2 },
  plum: { a: "#3c1e52", b: "#1a0f2a", c: "#08050d", glow: "rgba(190,120,255,0.20)", accent: OR },
  blood: { a: "#4a0f18", b: "#1f070b", c: "#0a0204", glow: "rgba(255,77,94,0.25)", accent: OR2 },
};

// "*wort*" → Akzentfarbe
export const rich = (s: string, color = OR2) =>
  s.split(/(\*[^*]+\*)/).map((p, i) =>
    p.startsWith("*") && p.endsWith("*") ? (
      <span key={i} style={{ color }}>
        {p.slice(1, -1)}
      </span>
    ) : (
      <span key={i}>{p}</span>
    ),
  );

// Animierter Verlaufshintergrund mit wandernden Lichtflecken und feinem Raster
export const GradientBG: React.FC<{ pal: Palette; seed?: number }> = ({ pal, seed = 0 }) => {
  const f = useCurrentFrame();
  const x1 = 30 + 18 * Math.sin((f + seed * 40) / 70);
  const y1 = 30 + 12 * Math.cos((f + seed * 40) / 90);
  const x2 = 70 + 15 * Math.cos((f + seed * 30) / 80);
  const y2 = 75 + 10 * Math.sin((f + seed * 30) / 60);
  return (
    <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 40%, ${pal.a} 0%, ${pal.b} 50%, ${pal.c} 100%)` }}>
      <AbsoluteFill style={{ background: `radial-gradient(circle at ${x1}% ${y1}%, ${pal.glow}, rgba(0,0,0,0) 45%)` }} />
      <AbsoluteFill style={{ background: `radial-gradient(circle at ${x2}% ${y2}%, ${pal.glow}, rgba(0,0,0,0) 40%)` }} />
      <AbsoluteFill
        style={{
          opacity: 0.07,
          backgroundImage: "linear-gradient(rgba(255,255,255,0.6) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.6) 1px, transparent 1px)",
          backgroundSize: "90px 90px",
          backgroundPosition: `0px ${(f * 0.6) % 90}px`,
          maskImage: "radial-gradient(circle at 50% 45%, black 20%, transparent 75%)",
        }}
      />
    </AbsoluteFill>
  );
};

// Foto/Render als Hintergrund mit Ken-Burns-Fahrt
export const PlateBG: React.FC<{ src: string; n: number; dim?: number; from?: number; to?: number; blur?: number }> = ({ src, n, dim = 0.35, from = 1.0, to = 1.1, blur = 0 }) => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ overflow: "hidden", backgroundColor: "#000" }}>
      <Img
        src={staticFile(src)}
        style={{ width: "100%", height: "100%", objectFit: "cover", scale: String(interpolate(f, [0, n], [from, to], clamp)), filter: blur ? `blur(${blur}px)` : undefined }}
      />
      <AbsoluteFill style={{ background: `linear-gradient(180deg, rgba(0,0,0,${dim + 0.25}) 0%, rgba(0,0,0,${dim}) 45%, rgba(0,0,0,${dim + 0.2}) 100%)` }} />
    </AbsoluteFill>
  );
};

export const Logo: React.FC<{ size: number }> = ({ size }) => (
  <svg width={size} height={size} viewBox="0 0 120 120">
    <defs>
      <linearGradient id="lg1" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#1DE2D2" />
        <stop offset="1" stopColor="#0B5FA5" />
      </linearGradient>
    </defs>
    <rect width="120" height="120" rx="30" fill="url(#lg1)" />
    <path d="M34 24h38l16 16v56a6 6 0 0 1-6 6H34a6 6 0 0 1-6-6V30a6 6 0 0 1 6-6z" fill="#fff" />
    <path d="M72 24v12a4 4 0 0 0 4 4h12" fill="#CFE9F5" />
    <rect x="38" y="48" width="30" height="5" rx="2.5" fill={NAVY} />
    <rect x="38" y="60" width="40" height="5" rx="2.5" fill="#9DB0CC" />
    <rect x="38" y="72" width="24" height="5" rx="2.5" fill="#9DB0CC" />
    <circle cx="86" cy="88" r="20" fill={OR} stroke="#fff" strokeWidth="4" />
    <path d="M77 88l6 6 12-12" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
export const Wordmark: React.FC<{ size: number }> = ({ size }) => (
  <span style={{ font: `900 ${size}px/1 BF`, letterSpacing: "-0.045em", color: "#fff" }}>
    Bill<span style={{ color: OR }}>fix</span>
  </span>
);

export const Grain: React.FC<{ o: number }> = ({ o }) => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ opacity: o, mixBlendMode: "overlay", pointerEvents: "none" }}>
      <svg width="1080" height="1920">
        <filter id="g">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed={f % 37} />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width="1080" height="1920" filter="url(#g)" />
      </svg>
    </AbsoluteFill>
  );
};

export const Vignette: React.FC = () => (
  <AbsoluteFill style={{ pointerEvents: "none", background: "radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.55) 100%)" }} />
);

export const Flash: React.FC<{ n: number; color?: string; peak?: number }> = ({ n, color = "#fff", peak = 0.8 }) => {
  const f = useCurrentFrame();
  return <AbsoluteFill style={{ backgroundColor: color, opacity: interpolate(f, [0, 1, n], [peak, peak, 0], clamp), pointerEvents: "none" }} />;
};

// Ein-Element-Animation: erscheint bei Sekunde t
export const useIn = (t: number, d = 9) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return interpolate(f, [t * fps, t * fps + d], [0, 1], { ...clamp, easing: outExpo });
};

export const Glass: React.FC<{ style?: React.CSSProperties; children: React.ReactNode }> = ({ style, children }) => (
  <div
    style={{
      borderRadius: 34,
      background: "rgba(12,20,34,0.62)",
      backdropFilter: "blur(18px)",
      boxShadow: "0 30px 80px rgba(0,0,0,0.45), inset 0 0 0 1px rgba(255,255,255,0.12)",
      ...style,
    }}
  >
    {children}
  </div>
);

export const Check: React.FC<{ size?: number; bg?: string }> = ({ size = 62, bg = TEAL }) => (
  <div style={{ width: size, height: size, borderRadius: size / 2, background: bg, display: "grid", placeItems: "center", flex: "none" }}>
    <svg width={size * 0.55} height={size * 0.55} viewBox="0 0 24 24">
      <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke={NAVY} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  </div>
);
export const Cross: React.FC<{ size?: number }> = ({ size = 62 }) => (
  <div style={{ width: size, height: size, borderRadius: size / 2, background: RED, display: "grid", placeItems: "center", flex: "none" }}>
    <svg width={size * 0.5} height={size * 0.5} viewBox="0 0 24 24">
      <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" />
    </svg>
  </div>
);
