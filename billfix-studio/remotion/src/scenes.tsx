// Billfix Studio – Szenenbibliothek. Jede Szene füllt den Inhaltsbereich (y 230–1200);
// Untertitel liegen darunter (y ~1250). Alle Zeiten in Sekunden relativ zum Szenenstart.
import React from "react";
import { AbsoluteFill, Easing, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { OR, OR2, TEAL, NAVY, RED, clamp, outExpo, inOut, pad4, rich, Logo, Wordmark, Glass, Check, Cross, useIn } from "./kit";

type P = Record<string, any> & { n: number };

// Zeitpunkte gleichmäßig über die Szene verteilen
const spread = (i: number, k: number, n: number, fps: number, a = 0.15, b = 0.8) => {
  const dur = n / fps;
  return k <= 1 ? a * dur : (a + ((b - a) * i) / (k - 1)) * dur;
};

// ---------------- kinetic: große Typo, Wort für Wort
export const Kinetic: React.FC<P> = ({ n, lines, size = 104, align = "left", top = 300, stagger }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const words: string[][] = (lines as string[]).map((l) => l.split(" "));
  const total = words.flat().length;
  const st = stagger ?? Math.min(0.32, (n / fps) * 0.55 / Math.max(1, total));
  let idx = 0;
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", left: 80, right: 80, top, font: `800 ${size}px/1.04 BF`, letterSpacing: "-0.035em", color: "#fff", textAlign: align, textShadow: "0 6px 40px rgba(0,0,0,0.5)" }}>
        {words.map((ws, li) => (
          <div key={li}>
            {ws.map((w, wi) => {
              const t = 0.1 + idx++ * st;
              const k = interpolate(f, [t * fps, t * fps + 7], [0, 1], { ...clamp, easing: outExpo });
              const acc = w.startsWith("*");
              return (
                <span key={wi} style={{ display: "inline-block", marginRight: "0.22em", opacity: k, translate: `0px ${(1 - k) * 40}px`, filter: `blur(${(1 - k) * 8}px)`, color: acc ? OR : undefined }}>
                  {w.replace(/\*/g, "")}
                </span>
              );
            })}
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};

// ---------------- counter: Zahl zählt hoch
export const Counter: React.FC<P> = ({ n, pre, from = 0, to, decimals = 0, suffix = "€", post, color = OR, size = 230 }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const k = interpolate(f, [0.35 * fps, Math.min(n - 6, 2.2 * fps)], [0, 1], { ...clamp, easing: Easing.bezier(0.3, 0, 0.2, 1) });
  const v = from + (to - from) * k;
  const txt = v.toLocaleString("de-DE", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  const done = f >= Math.min(n - 6, 2.2 * fps);
  const pop = done ? interpolate(f - Math.min(n - 6, 2.2 * fps), [0, 3, 8], [1, 1.07, 1], clamp) : 1;
  const a = useIn(0.05);
  const b = useIn(Math.min(n / fps - 0.6, 2.3));
  return (
    <AbsoluteFill style={{ alignItems: "center" }}>
      <div style={{ position: "absolute", top: 330, textAlign: "center", width: 960 }}>
        {pre && <div style={{ font: "700 58px/1.15 BF", color: "rgba(255,255,255,0.85)", opacity: a, translate: `0px ${(1 - a) * 20}px` }}>{rich(pre)}</div>}
        <div style={{ font: `900 ${size}px/1 BF`, letterSpacing: "-0.05em", color, marginTop: 20, scale: String(pop), textShadow: `0 10px 60px ${color}55`, fontVariantNumeric: "tabular-nums" }}>
          {txt}
          {suffix && <span style={{ fontSize: size * 0.6, marginLeft: 16 }}>{suffix}</span>}
        </div>
        {post && <div style={{ font: "700 56px/1.15 BF", color: "#fff", marginTop: 26, opacity: b, translate: `0px ${(1 - b) * 20}px` }}>{rich(post)}</div>}
      </div>
    </AbsoluteFill>
  );
};

// ---------------- Handy-Rahmen
const Phone: React.FC<{ children: React.ReactNode; enter: number; tilt?: number }> = ({ children, enter, tilt = 0 }) => (
  <AbsoluteFill style={{ alignItems: "center", perspective: 1800 }}>
    <div
      style={{
        position: "absolute",
        top: 250,
        width: 600,
        height: 940,
        borderRadius: 70,
        background: "#0b0f16",
        padding: 18,
        boxShadow: "0 60px 140px rgba(0,0,0,0.6), inset 0 0 0 3px rgba(255,255,255,0.12)",
        translate: `0px ${(1 - enter) * 160}px`,
        opacity: enter,
        rotate: `x ${tilt}deg`,
      }}
    >
      <div style={{ position: "relative", width: "100%", height: "100%", borderRadius: 54, overflow: "hidden", background: "#f2f3f5" }}>
        <div style={{ position: "absolute", top: 16, left: "50%", marginLeft: -70, width: 140, height: 38, borderRadius: 20, background: "#000", zIndex: 5 }} />
        {children}
      </div>
    </div>
  </AbsoluteFill>
);

// ---------------- chat: Messenger-Verlauf
export const Chat: React.FC<P> = ({ n, title = "Chat", sub = "online", msgs }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = useIn(0, 12);
  const list = msgs as { me?: boolean; text: string }[];
  return (
    <Phone enter={enter}>
      <div style={{ background: "#075E54", height: 150, paddingTop: 70, paddingLeft: 30, display: "flex", alignItems: "center", gap: 18 }}>
        <div style={{ width: 62, height: 62, borderRadius: 31, background: "#cfd8dc", display: "grid", placeItems: "center", font: "800 30px BF", color: "#37474f" }}>{String(title)[0]}</div>
        <div>
          <div style={{ font: "700 32px/1.1 BF", color: "#fff" }}>{title}</div>
          <div style={{ font: "500 22px/1.3 BF", color: "rgba(255,255,255,0.75)" }}>{sub}</div>
        </div>
      </div>
      <div style={{ position: "absolute", top: 150, bottom: 0, left: 0, right: 0, background: "#ECE5DD", padding: "24px 22px", display: "flex", flexDirection: "column", gap: 14, justifyContent: "flex-end" }}>
        {list.map((m, i) => {
          const t = spread(i, list.length, n, fps, 0.12, 0.78);
          const k = interpolate(f, [t * fps, t * fps + 6], [0, 1], { ...clamp, easing: outExpo });
          const typing = !m.me && f > (t - 0.6) * fps && f < t * fps;
          if (k <= 0 && !typing) return null;
          return (
            <div key={i} style={{ alignSelf: m.me ? "flex-end" : "flex-start", maxWidth: "82%", opacity: typing ? 1 : k, scale: String(typing ? 1 : interpolate(k, [0, 1], [0.85, 1])), transformOrigin: m.me ? "right bottom" : "left bottom" }}>
              <div style={{ background: m.me ? "#DCF8C6" : "#fff", borderRadius: 22, padding: "16px 22px", font: "500 30px/1.3 BF", color: "#111", boxShadow: "0 2px 3px rgba(0,0,0,0.12)" }}>
                {typing ? <span style={{ letterSpacing: 6, color: "#888" }}>{"•••".slice(0, 1 + (Math.floor(f / 5) % 3))}</span> : m.text}
              </div>
            </div>
          );
        })}
      </div>
    </Phone>
  );
};

// ---------------- notifs: Sperrbildschirm mit Mitteilungen
export const Notifs: React.FC<P> = ({ n, time = "07:12", date = "Montag, 3. März", items }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = useIn(0, 12);
  const list = items as { app: string; title: string; body: string; when?: string; bad?: boolean }[];
  return (
    <Phone enter={enter}>
      <div style={{ position: "absolute", inset: 0, background: "linear-gradient(160deg, #1d2b4a, #3a1c3f 60%, #120c1c)" }} />
      <div style={{ position: "absolute", top: 90, width: "100%", textAlign: "center", color: "#fff" }}>
        <div style={{ font: "600 26px BF", opacity: 0.85 }}>{date}</div>
        <div style={{ font: "700 150px/1 BF", letterSpacing: "-0.03em", marginTop: 6 }}>{time}</div>
      </div>
      <div style={{ position: "absolute", top: 340, left: 18, right: 18, display: "flex", flexDirection: "column", gap: 12 }}>
        {list.map((it, i) => {
          const t = spread(i, list.length, n, fps, 0.15, 0.75);
          const k = interpolate(f, [t * fps, t * fps + 8], [0, 1], { ...clamp, easing: outExpo });
          return (
            <div key={i} style={{ opacity: k, translate: `0px ${(1 - k) * -40}px`, scale: String(interpolate(k, [0, 1], [0.92, 1])), borderRadius: 26, background: "rgba(245,245,250,0.86)", padding: "16px 20px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, font: "600 20px BF", color: "#555" }}>
                <div style={{ width: 30, height: 30, borderRadius: 8, background: it.bad ? RED : TEAL }} />
                <span style={{ flex: 1 }}>{it.app.toUpperCase()}</span>
                <span>{it.when ?? "jetzt"}</span>
              </div>
              <div style={{ font: "700 26px/1.25 BF", color: "#111", marginTop: 8 }}>{it.title}</div>
              <div style={{ font: "500 24px/1.3 BF", color: it.bad ? "#c0283a" : "#333" }}>{it.body}</div>
            </div>
          );
        })}
      </div>
    </Phone>
  );
};

// ---------------- bank: Kontoauszug mit wiederkehrenden Abbuchungen
export const Bank: React.FC<P> = ({ n, title = "Girokonto", rows, total }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const list = rows as { d: string; t: string; a: string; hl?: boolean }[];
  const enter = useIn(0, 12);
  const tt = useIn(Math.max(0.5, n / fps - 1.3));
  return (
    <AbsoluteFill style={{ alignItems: "center" }}>
      <Glass style={{ position: "absolute", top: 260, width: 900, padding: "36px 40px", opacity: enter, translate: `0px ${(1 - enter) * 80}px`, background: "rgba(250,250,252,0.96)" }}>
        <div style={{ font: "800 44px BF", color: NAVY, marginBottom: 18 }}>{title}</div>
        {list.map((r, i) => {
          const t = spread(i, list.length, n, fps, 0.1, 0.6);
          const k = interpolate(f, [t * fps, t * fps + 6], [0, 1], { ...clamp, easing: outExpo });
          const hk = r.hl ? interpolate(f, [t * fps + 6, t * fps + 12], [0, 1], clamp) : 0;
          return (
            <div key={i} style={{ display: "flex", alignItems: "center", padding: "16px 12px", borderTop: "1px solid #e4e7ec", opacity: k, translate: `${(1 - k) * 40}px 0px`, background: `rgba(255,77,94,${hk * 0.12})`, borderRadius: 10 }}>
              <div style={{ width: 120, font: "600 26px BF", color: "#6b7280" }}>{r.d}</div>
              <div style={{ flex: 1, font: "700 30px BF", color: "#111" }}>{r.t}</div>
              <div style={{ font: "800 32px BF", color: r.a.trim().startsWith("-") ? "#c0283a" : "#0f8a5f", fontVariantNumeric: "tabular-nums" }}>{r.a}</div>
            </div>
          );
        })}
        {total && (
          <div style={{ display: "flex", padding: "22px 12px 4px", borderTop: "3px solid #111", marginTop: 8, opacity: tt }}>
            <div style={{ flex: 1, font: "800 34px BF", color: "#111" }}>{total.label}</div>
            <div style={{ font: "900 40px BF", color: "#c0283a" }}>{total.value}</div>
          </div>
        )}
      </Glass>
    </AbsoluteFill>
  );
};

// ---------------- calendar: Monatskacheln werden abgestempelt
export const Calendar: React.FC<P> = ({ n, months, amount = "-19,90 €", title }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const M: string[] = months ?? ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
  const a = useIn(0);
  return (
    <AbsoluteFill style={{ alignItems: "center" }}>
      {title && <div style={{ position: "absolute", top: 250, font: "800 64px BF", color: "#fff", opacity: a }}>{rich(title)}</div>}
      <div style={{ position: "absolute", top: title ? 380 : 300, width: 920, display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 22 }}>
        {M.map((m, i) => {
          const t = 0.15 + (i / M.length) * (n / fps) * 0.7;
          const k = interpolate(f, [t * fps, t * fps + 5], [0, 1], { ...clamp, easing: Easing.bezier(0.2, 1.5, 0.4, 1) });
          return (
            <div key={i} style={{ position: "relative", height: 170, borderRadius: 24, background: "rgba(255,255,255,0.08)", boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.14)" }}>
              <div style={{ position: "absolute", top: 16, left: 22, font: "800 34px BF", color: "rgba(255,255,255,0.9)" }}>{m}</div>
              <div style={{ position: "absolute", left: 14, right: 14, bottom: 14, height: 70, borderRadius: 14, border: `4px solid ${RED}`, display: "grid", placeItems: "center", font: "900 32px BF", color: RED, background: "rgba(255,77,94,0.16)", opacity: k, scale: String(interpolate(k, [0, 1], [1.8, 1])), rotate: `${(i % 3) * 3 - 3}deg`, whiteSpace: "nowrap" }}>
                {amount}
              </div>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

// ---------------- compare: Abo-Kosten wachsen, Billfix bleibt flach
export const Compare: React.FC<P> = ({ n, monthly = 19.9, once = 149, years = 5, aboLabel = "Typisches Abo", title }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const k = interpolate(f, [0.4 * fps, Math.min(n - 8, 3.2 * fps)], [0, 1], { ...clamp, easing: inOut });
  const yr = k * years;
  const abo = monthly * 12 * yr;
  const max = monthly * 12 * years;
  const H = 620;
  const a = useIn(0);
  const fmt = (v: number) => Math.round(v).toLocaleString("de-DE") + " €";
  const bar = (v: number, col: string, label: string, sub: string) => (
    <div style={{ width: 340, display: "flex", flexDirection: "column", alignItems: "center" }}>
      <div style={{ font: "900 64px BF", color: col, marginBottom: 14, fontVariantNumeric: "tabular-nums" }}>{fmt(v)}</div>
      <div style={{ height: H, width: 220, display: "flex", alignItems: "flex-end", borderRadius: 26, background: "rgba(255,255,255,0.06)" }}>
        <div style={{ width: "100%", height: Math.max(14, (v / max) * H), borderRadius: 26, background: `linear-gradient(180deg, ${col}, ${col}99)`, boxShadow: `0 0 50px ${col}55` }} />
      </div>
      <div style={{ font: "800 40px BF", color: "#fff", marginTop: 22 }}>{label}</div>
      <div style={{ font: "600 28px BF", color: "rgba(255,255,255,0.65)", marginTop: 6 }}>{sub}</div>
    </div>
  );
  return (
    <AbsoluteFill style={{ alignItems: "center" }}>
      <div style={{ position: "absolute", top: 240, font: "800 56px BF", color: "#fff", opacity: a, textAlign: "center", width: 940 }}>
        {title ? rich(title) : <>nach <span style={{ color: OR2, fontVariantNumeric: "tabular-nums" }}>{yr.toFixed(1).replace(".", ",")}</span> Jahren</>}
      </div>
      <div style={{ position: "absolute", top: 340, display: "flex", gap: 60, opacity: a }}>
        {bar(abo, RED, aboLabel, `${monthly.toLocaleString("de-DE", { minimumFractionDigits: 2 })} € / Monat`)}
        {bar(once, TEAL, "Billfix", "einmal, kein Abo")}
      </div>
    </AbsoluteFill>
  );
};

// ---------------- ui: echte Billfix-Oberfläche als schwebende Karte
const UIREG: Record<string, { x0: [number, number]; y0: number; w: number; h: number }> = {
  open: { x0: [560, 560], y0: 200, w: 800, h: 600 },
  overview: { x0: [330, 1000], y0: 60, w: 860, h: 560 },
  invoice: { x0: [330, 560], y0: 80, w: 820, h: 600 },
  qr: { x0: [950, 1010], y0: 320, w: 700, h: 600 },
  zugferd: { x0: [1170, 1190], y0: 60, w: 720, h: 560 },
  dunning: { x0: [360, 1100], y0: 100, w: 760, h: 560 },
  customers: { x0: [330, 980], y0: 110, w: 800, h: 560 },
  taxoffice: { x0: [400, 760], y0: 100, w: 900, h: 700 },
};
export const UI: React.FC<P> = ({ n, seg, dir, frames, label, tilt = -5 }) => {
  const f = useCurrentFrame();
  const r = UIREG[seg] ?? UIREG.invoice;
  const CW = 1000;
  const s = CW / r.w;
  const CH = r.h * s;
  const x = interpolate(f, [0, n], r.x0, { ...clamp, easing: inOut });
  const enter = interpolate(f, [0, 10], [0, 1], { ...clamp, easing: outExpo });
  const i = Math.max(1, Math.min(frames ?? n, Math.round((f / n) * (frames ?? n)) + 1));
  const lk = useIn(0.25);
  return (
    <AbsoluteFill style={{ perspective: 1600, alignItems: "center" }}>
      <div
        style={{
          position: "absolute",
          top: label ? 380 : 300,
          width: CW,
          height: CH,
          borderRadius: 34,
          overflow: "hidden",
          boxShadow: "0 60px 120px rgba(0,0,0,0.55), 0 0 0 1px rgba(255,255,255,0.12)",
          rotate: `y ${interpolate(f, [0, n], [tilt, -tilt * 0.4])}deg`,
          translate: `0px ${interpolate(enter, [0, 1], [90, 0])}px`,
          scale: String(interpolate(enter, [0, 1], [0.92, 1])),
          opacity: enter,
          background: "#fff",
        }}
      >
        <Img src={staticFile(`run/ui/${dir ?? seg}/${pad4(i)}.jpg`)} style={{ position: "absolute", width: 1920 * s, height: 1080 * s, left: -x * s, top: -r.y0 * s, maxWidth: "none" }} />
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(115deg, rgba(255,255,255,0.10), rgba(255,255,255,0) 40%)" }} />
      </div>
      {label && (
        <div style={{ position: "absolute", top: 250, display: "flex", alignItems: "center", gap: 18, opacity: lk, translate: `${(1 - lk) * -40}px 0px` }}>
          <Check size={58} />
          <span style={{ font: "800 52px BF", color: "#fff", letterSpacing: "-0.02em" }}>{label}</span>
        </div>
      )}
    </AbsoluteFill>
  );
};

// ---------------- checklist: Funktionen abhaken
export const Checklist: React.FC<P> = ({ n, title, items, bad }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const list = items as string[];
  const a = useIn(0);
  return (
    <AbsoluteFill>
      {title && <div style={{ position: "absolute", top: 250, left: 80, right: 80, font: "800 70px/1.08 BF", color: "#fff", opacity: a, letterSpacing: "-0.03em" }}>{rich(title)}</div>}
      <div style={{ position: "absolute", top: title ? 440 : 290, left: 80, right: 80, display: "flex", flexDirection: "column", gap: 22 }}>
        {list.map((it, i) => {
          const t = spread(i, list.length, n, fps, 0.12, 0.72);
          const k = interpolate(f, [t * fps, t * fps + 7], [0, 1], { ...clamp, easing: outExpo });
          return (
            <Glass key={i} style={{ display: "flex", alignItems: "center", gap: 26, padding: "22px 30px", opacity: k, translate: `${(1 - k) * -60}px 0px`, borderRadius: 28 }}>
              {bad ? <Cross size={60} /> : <Check size={60} />}
              <span style={{ font: "800 46px/1.15 BF", color: "#fff", letterSpacing: "-0.02em" }}>{rich(it)}</span>
            </Glass>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

// ---------------- price: Preis-Knall
export const Price: React.FC<P> = ({ n, kicker = "EINMALIG", price = "149", unit = "€", sub = "Einmal zahlen. *Fertig.*" }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const slam = interpolate(f, [0, 5], [0, 1], { ...clamp, easing: Easing.bezier(0.2, 1.4, 0.4, 1) });
  const shake = f < 9 ? Math.sin(f * 2.6) * (9 - f) * 2.2 : 0;
  const s2 = useIn(Math.min(0.9, (n / fps) * 0.35));
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", top: 300, left: 0, right: 0, textAlign: "center", translate: `${shake}px 0px` }}>
        <div style={{ font: "800 42px/1 BF", letterSpacing: "0.34em", color: TEAL, opacity: slam }}>{kicker}</div>
        <div style={{ font: "900 340px/0.9 BF", letterSpacing: "-0.06em", color: "#fff", marginTop: 14, scale: String(interpolate(slam, [0, 1], [2.2, 1])), opacity: slam, textShadow: "0 20px 80px rgba(0,0,0,0.5)" }}>
          {price}
          <span style={{ color: OR, fontSize: 210, marginLeft: 20 }}>{unit}</span>
        </div>
        <div style={{ font: "800 68px/1.1 BF", color: "#fff", marginTop: 26, opacity: s2, translate: `0px ${(1 - s2) * 24}px` }}>{rich(sub)}</div>
      </div>
    </AbsoluteFill>
  );
};

// ---------------- stamp: Stempel
export const Stamp: React.FC<P> = ({ n, text = "KEIN ABO", sub, color = OR }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const k = interpolate(f, [4, 10], [0, 1], { ...clamp, easing: Easing.bezier(0.2, 1.5, 0.4, 1) });
  const t2 = useIn(Math.min(0.8, (n / fps) * 0.4));
  const fs = text.length > 10 ? 96 : 130;
  return (
    <AbsoluteFill style={{ alignItems: "center" }}>
      <div style={{ position: "absolute", top: 360, padding: "30px 60px", border: `14px solid ${color}`, borderRadius: 38, font: `900 ${fs}px/1 BF`, color, background: `${color}1a`, boxShadow: `0 0 70px ${color}55`, rotate: "-4deg", opacity: k, scale: String(interpolate(k, [0, 1], [1.9, 1])), whiteSpace: "nowrap" }}>
        {text}
      </div>
      {sub && <div style={{ position: "absolute", top: 650, width: 960, textAlign: "center", font: "800 60px/1.15 BF", color: "#fff", opacity: t2 }}>{rich(sub)}</div>}
    </AbsoluteFill>
  );
};

// ---------------- question: direkte Ansprache mit Umfrage
export const Question: React.FC<P> = ({ n, q, options, pick = 1 }) => {
  const f = useCurrentFrame();
  const a = useIn(0.05);
  const opts = options as string[];
  const pk = interpolate(f, [0.62 * n, 0.62 * n + 8], [0, 1], { ...clamp, easing: outExpo });
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", top: 270, left: 80, right: 80, font: "800 86px/1.06 BF", color: "#fff", letterSpacing: "-0.035em", opacity: a, translate: `0px ${(1 - a) * 30}px` }}>{rich(q)}</div>
      <div style={{ position: "absolute", top: 640, left: 80, right: 80, display: "flex", flexDirection: "column", gap: 24 }}>
        {opts.map((o, i) => {
          const k = useIn(0.3 + i * 0.18);
          const on = i === pick;
          return (
            <div key={i} style={{ position: "relative", overflow: "hidden", borderRadius: 30, padding: "30px 36px", background: "rgba(255,255,255,0.08)", boxShadow: `inset 0 0 0 ${on ? 4 * pk : 2}px ${on ? TEAL : "rgba(255,255,255,0.18)"}`, opacity: k, translate: `${(1 - k) * 50}px 0px`, font: "800 52px BF", color: "#fff" }}>
              <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${on ? 100 * pk : 0}%`, background: on ? "rgba(25,211,197,0.28)" : "rgba(255,255,255,0.06)" }} />
              <span style={{ position: "relative" }}>{o}</span>
              {on && <span style={{ position: "absolute", right: 36, opacity: pk }}><Check size={56} /></span>}
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

// ---------------- split: oben vs unten
export const Split: React.FC<P> = ({ n, top, bottom }) => {
  const a = useIn(0.05);
  const b = useIn(0.6);
  const half = (d: any, k: number, good: boolean, y: number) => (
    <div style={{ position: "absolute", top: y, left: 60, right: 60, height: 440, borderRadius: 40, background: good ? "rgba(25,211,197,0.12)" : "rgba(255,77,94,0.12)", boxShadow: `inset 0 0 0 3px ${good ? TEAL : RED}66`, padding: "40px 46px", opacity: k, translate: `${(1 - k) * (good ? 80 : -80)}px 0px` }}>
      <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
        {good ? <Check size={64} /> : <Cross size={64} />}
        <span style={{ font: "800 40px BF", letterSpacing: "0.12em", color: good ? TEAL : RED }}>{d.label}</span>
      </div>
      <div style={{ font: "800 66px/1.1 BF", color: "#fff", marginTop: 34, letterSpacing: "-0.03em" }}>{rich(d.text)}</div>
    </div>
  );
  return (
    <AbsoluteFill>
      {half(top, a, false, 250)}
      {half(bottom, b, true, 730)}
    </AbsoluteFill>
  );
};

// ---------------- typewriter: Text wird getippt
export const Typewriter: React.FC<P> = ({ n, text, size = 84 }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const k = interpolate(f, [0.1 * fps, n * 0.7], [0, 1], clamp);
  const s = String(text);
  const shown = s.slice(0, Math.round(s.length * k));
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", top: 320, left: 80, right: 80, font: `800 ${size}px/1.12 BF`, color: "#fff", letterSpacing: "-0.03em", whiteSpace: "pre-wrap" }}>
        {rich(shown)}
        <span style={{ display: "inline-block", width: 8, height: size * 0.9, marginLeft: 6, background: OR, verticalAlign: "-0.1em", opacity: Math.floor(f / 8) % 2 ? 0 : 1 }} />
      </div>
    </AbsoluteFill>
  );
};

// ---------------- receipt: Kassenbon-Rolle
export const Receipt: React.FC<P> = ({ n, img = "abo", text }) => {
  const f = useCurrentFrame();
  const src = img === "bon" ? "assets/billfix_bon.png" : "assets/abo_strip.png";
  const H = img === "bon" ? 1240 : 19200;
  const w = 560;
  const sc = w / 640;
  const vis = 900;
  const y = img === "bon" ? interpolate(f, [0, n * 0.7], [vis, 0], { ...clamp, easing: outExpo }) : -interpolate(f, [0, n], [0, Math.min(H * sc - vis, n * 22)], clamp);
  const a = useIn(0.2);
  return (
    <AbsoluteFill style={{ alignItems: "center" }}>
      <div style={{ position: "absolute", top: 260, width: w, height: vis, overflow: "hidden", rotate: "-3deg", filter: "drop-shadow(0 40px 60px rgba(0,0,0,0.5))", maskImage: "linear-gradient(180deg, transparent 0%, black 8%, black 92%, transparent 100%)" }}>
        <Img src={staticFile(src)} style={{ width: w, translate: `0px ${y}px` }} />
      </div>
      {text && <div style={{ position: "absolute", top: 1080, width: 960, textAlign: "center", font: "800 58px BF", color: "#fff", opacity: a, textShadow: "0 4px 30px rgba(0,0,0,0.7)" }}>{rich(text)}</div>}
    </AbsoluteFill>
  );
};

// ---------------- brand: Logo-Enthüllung
export const Brand: React.FC<P> = ({ n, line = "Das Rechnungsprogramm zum Einmalkauf" }) => {
  const a = useIn(0, 12);
  const b = useIn(0.15);
  const c = useIn(0.3);
  return (
    <AbsoluteFill style={{ alignItems: "center" }}>
      <div style={{ position: "absolute", top: 330, opacity: a, scale: String(interpolate(a, [0, 1], [0.6, 1])) }}>
        <Logo size={260} />
      </div>
      <div style={{ position: "absolute", top: 640, opacity: b, translate: `0px ${(1 - b) * 30}px` }}>
        <Wordmark size={190} />
      </div>
      <div style={{ position: "absolute", top: 860, width: 940, textAlign: "center", font: "700 52px/1.2 BF", color: "rgba(255,255,255,0.88)", opacity: c }}>{rich(line)}</div>
    </AbsoluteFill>
  );
};

// ---------------- endcard
export const EndCard: React.FC<P> = ({ n, line = "Einfach Rechnungen schreiben.", cta = "Jetzt Lizenz sichern", pills }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const a = (t: number, d = 10) => interpolate(f, [t * fps, t * fps + d], [0, 1], { ...clamp, easing: outExpo });
  const P: string[] = pills ?? ["Einmal *149 €*", "Kein Abo", "100 % lokal"];
  return (
    <AbsoluteFill style={{ alignItems: "center", paddingTop: 330 }}>
      <div style={{ opacity: a(0, 12), scale: String(interpolate(a(0, 14), [0, 1], [0.7, 1])) }}>
        <Logo size={220} />
      </div>
      <div style={{ marginTop: 36, opacity: a(0.12), translate: `0px ${(1 - a(0.12)) * 30}px` }}>
        <Wordmark size={190} />
      </div>
      <div style={{ font: "700 58px/1.2 BF", color: "#fff", marginTop: 30, opacity: a(0.2), letterSpacing: "-0.02em", textAlign: "center", width: 960 }}>{rich(line)}</div>
      <div style={{ display: "flex", gap: 18, marginTop: 56, flexWrap: "wrap", justifyContent: "center", maxWidth: 960 }}>
        {P.map((p, i) => (
          <div key={i} style={{ padding: "16px 28px", borderRadius: 40, background: "rgba(255,255,255,0.08)", boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.16)", font: "700 34px/1 BF", color: "#fff", opacity: a(0.45 + i * 0.1), translate: `0px ${(1 - a(0.45 + i * 0.1)) * 20}px` }}>
            {rich(p)}
          </div>
        ))}
      </div>
      <div style={{ font: "600 30px/1 BF", color: "rgba(255,255,255,0.7)", marginTop: 28, opacity: a(0.8) }}>E-Rechnung ready · ZUGFeRD · XRechnung</div>
      <div style={{ marginTop: 60, padding: "28px 64px", borderRadius: 60, background: `linear-gradient(180deg, ${OR2}, ${OR})`, font: "800 46px/1 BF", color: "#fff", boxShadow: "0 20px 60px rgba(255,138,30,0.45)", opacity: a(0.95), scale: String(interpolate(a(0.95), [0, 1], [0.85, 1])) }}>
        {cta}
      </div>
    </AbsoluteFill>
  );
};

// ---------------- plate: nur Bild + optionale Zeile
export const PlateText: React.FC<P> = ({ n, text, top = 300, size = 88 }) => {
  const a = useIn(0.15);
  if (!text) return null;
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", top, left: 80, right: 80, font: `800 ${size}px/1.06 BF`, color: "#fff", letterSpacing: "-0.035em", textShadow: "0 6px 40px rgba(0,0,0,0.7)", opacity: a, translate: `0px ${(1 - a) * 30}px` }}>{rich(text)}</div>
    </AbsoluteFill>
  );
};

// ---------------- weather: Wetterbericht-Tafel (Parodie) – Hauptkarte + Vorhersage-Zeilen
const WxIcon: React.FC<{ kind: string; size: number; f: number }> = ({ kind, size, f }) => {
  const sun = (cx: number, cy: number, r: number) => (
    <g>
      <g transform={`rotate(${f * 1.2} ${cx} ${cy})`}>
        {Array.from({ length: 8 }).map((_, i) => (
          <line key={i} x1={cx} y1={cy - r - 6} x2={cx} y2={cy - r - 18} stroke="#FFC53D" strokeWidth={6} strokeLinecap="round" transform={`rotate(${i * 45} ${cx} ${cy})`} />
        ))}
      </g>
      <circle cx={cx} cy={cy} r={r} fill="#FFC53D" />
    </g>
  );
  const cloud = (dx: number, dy: number, fill: string) => (
    <path d={`M${22 + dx} ${70 + dy} a18 18 0 0 1 4-35 a24 24 0 0 1 45-6 a17 17 0 0 1 22 18 a12 12 0 0 1-3 23 z`} fill={fill} />
  );
  const drops = (col: string) =>
    Array.from({ length: 5 }).map((_, i) => {
      const y = ((f * 2.4 + i * 9) % 26) + 72;
      return <line key={i} x1={26 + i * 14} y1={y} x2={22 + i * 14} y2={y + 10} stroke={col} strokeWidth={5} strokeLinecap="round" opacity={1 - (y - 72) / 30} />;
    });
  let body: React.ReactNode = null;
  if (kind === "sun") body = sun(50, 50, 24);
  else if (kind === "rain") body = <g>{cloud(0, 0, "#9fb0c6")}{drops("#5fb4ff")}</g>;
  else if (kind === "fog") body = <g>{cloud(0, -8, "#c3cbd6")}{[74, 86, 98].map((y, i) => <line key={i} x1={14 + ((f + i * 7) % 14)} y1={y} x2={84 + ((f + i * 7) % 14) - 14} y2={y} stroke="#c3cbd6" strokeWidth={6} strokeLinecap="round" opacity={0.75} />)}</g>;
  else if (kind === "storm") body = <g>{cloud(0, 0, "#6c7a90")}<path d="M52 70 l-12 18 h10 l-8 16 l20-22 h-10 l8-12 z" fill="#FFC53D" opacity={Math.floor(f / 4) % 3 ? 1 : 0.3} /></g>;
  else if (kind === "suncloud") body = <g>{sun(36, 38, 18)}{cloud(10, 10, "#e6ebf2")}</g>;
  return <svg width={size} height={size} viewBox="0 0 100 110" style={{ overflow: "visible", flex: "none" }}>{body}</svg>;
};

export const Weather: React.FC<P> = ({ n, title = "RECHNUNGSWETTER", date = "Heute", main, items = [] }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = useIn(0, 10);
  const list = items as { icon: string; label: string; value: string; bad?: boolean }[];
  const good = main && !main.bad;
  return (
    <AbsoluteFill style={{ alignItems: "center" }}>
      <div style={{ position: "absolute", top: 250, width: 940, opacity: enter, translate: `0px ${(1 - enter) * 60}px` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16, background: good ? TEAL : RED, color: good ? NAVY : "#fff", borderRadius: "22px 22px 0 0", padding: "14px 30px", font: "900 38px BF", letterSpacing: "0.12em" }}>
          <span style={{ flex: 1 }}>{title}</span>
          <span style={{ font: "700 28px BF", letterSpacing: "0.02em", opacity: 0.9 }}>{date}</span>
        </div>
        {main && (
          <div style={{ display: "flex", alignItems: "center", gap: 30, background: "rgba(250,250,252,0.96)", padding: "26px 34px", borderRadius: list.length ? 0 : "0 0 22px 22px" }}>
            <WxIcon kind={main.icon} size={210} f={f} />
            <div style={{ flex: 1 }}>
              <div style={{ font: "900 118px/1 BF", letterSpacing: "-0.04em", color: main.bad ? "#c0283a" : "#0f8a5f", fontVariantNumeric: "tabular-nums" }}>{main.value}</div>
              <div style={{ font: "800 44px/1.15 BF", color: NAVY, marginTop: 10 }}>{rich(main.label, OR)}</div>
            </div>
          </div>
        )}
        <div style={{ background: "rgba(12,20,34,0.82)", borderRadius: "0 0 22px 22px", padding: list.length ? "8px 26px 14px" : 0 }}>
          {list.map((it, i) => {
            const t = spread(i, list.length, n, fps, 0.2, 0.7);
            const k = interpolate(f, [t * fps, t * fps + 8], [0, 1], { ...clamp, easing: outExpo });
            return (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 22, padding: "14px 6px", borderTop: i ? "1px solid rgba(255,255,255,0.12)" : "none", opacity: k, translate: `${(1 - k) * 50}px 0px` }}>
                <WxIcon kind={it.icon} size={86} f={f} />
                <div style={{ flex: 1, font: "700 40px/1.15 BF", color: "#fff" }}>{rich(it.label)}</div>
                <div style={{ font: "900 44px BF", color: it.bad ? RED : TEAL, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{it.value}</div>
              </div>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const SCENES: Record<string, React.FC<P>> = {
  kinetic: Kinetic,
  counter: Counter,
  chat: Chat,
  notifs: Notifs,
  bank: Bank,
  calendar: Calendar,
  compare: Compare,
  ui: UI,
  checklist: Checklist,
  price: Price,
  stamp: Stamp,
  question: Question,
  split: Split,
  typewriter: Typewriter,
  receipt: Receipt,
  brand: Brand,
  endcard: EndCard,
  plate: PlateText,
  weather: Weather,
};
