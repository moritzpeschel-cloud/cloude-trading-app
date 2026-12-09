// Billfix Studio – Hauptkomposition. Alles kommt aus den Props (run/props.json, erzeugt von tools/build.py).
import React from "react";
import { AbsoluteFill, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Audio } from "@remotion/media";
import { PALETTES, GradientBG, PlateBG, Grain, Vignette, Flash, clamp, outExpo, rich, OR } from "./kit";
import { SCENES } from "./scenes";

export type SceneSpec = {
  type: string;
  from: number; // Sekunden
  dur: number; // Sekunden
  props?: Record<string, any>;
  bg?: string; // "grad" | "plate:<datei in public>" | "black"
  tr?: "cut" | "whip" | "zoom" | "flash" | "slide" | "blur";
  dim?: number;
};
export type Cap = [number, number, string];
export type SpotProps = { total: number; palette: string; scenes: SceneSpec[]; caps: Cap[]; audio?: string; grain?: number };

const Transition: React.FC<{ tr?: string; children: React.ReactNode }> = ({ tr = "cut", children }) => {
  const f = useCurrentFrame();
  const k = interpolate(f, [0, 8], [0, 1], { ...clamp, easing: outExpo });
  let style: React.CSSProperties = {};
  if (tr === "whip") style = { translate: `${(1 - k) * 420}px 0px`, filter: `blur(${(1 - k) * 22}px)` };
  if (tr === "zoom") style = { scale: String(interpolate(k, [0, 1], [1.25, 1])), filter: `blur(${(1 - k) * 14}px)`, opacity: Math.min(1, k * 2) };
  if (tr === "slide") style = { translate: `0px ${(1 - k) * 380}px`, opacity: Math.min(1, k * 1.6) };
  if (tr === "blur") style = { filter: `blur(${(1 - k) * 30}px)`, opacity: k };
  if (tr === "cut" || tr === "flash") style = { scale: String(interpolate(f, [0, 6], [1.035, 1], { ...clamp, easing: outExpo })) };
  return <AbsoluteFill style={style}>{children}</AbsoluteFill>;
};

const Caption: React.FC<{ text: string; n: number; top?: number }> = ({ text, n, top = 1250 }) => {
  const f = useCurrentFrame();
  const k = interpolate(f, [0, 4], [0, 1], { ...clamp, easing: outExpo });
  const o = interpolate(f, [n - 2, n], [1, 0], clamp);
  return (
    <AbsoluteFill style={{ alignItems: "center", pointerEvents: "none" }}>
      <div
        style={{
          position: "absolute",
          top,
          maxWidth: 880,
          textAlign: "center",
          font: "800 62px/1.12 BF",
          letterSpacing: "-0.02em",
          color: "#fff",
          padding: "14px 30px",
          borderRadius: 22,
          background: "rgba(10,14,22,0.5)",
          backdropFilter: "blur(14px)",
          textShadow: "0 3px 18px rgba(0,0,0,0.55)",
          opacity: k * o,
          scale: String(interpolate(k, [0, 1], [0.9, 1])),
        }}
      >
        {rich(text)}
      </div>
    </AbsoluteFill>
  );
};

export const Spot: React.FC<SpotProps> = ({ palette, scenes, caps, audio, grain = 0.09 }) => {
  const { fps } = useVideoConfig();
  const pal = PALETTES[palette] ?? PALETTES.night;
  const S = (t: number) => Math.round(t * fps);
  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      {scenes.map((s, i) => {
        const Comp = SCENES[s.type];
        const n = Math.max(1, S(s.from + s.dur) - S(s.from));
        const bg = s.bg ?? "grad";
        return (
          <Sequence key={i} name={`${i + 1} ${s.type}`} from={S(s.from)} durationInFrames={n}>
            <Transition tr={s.tr}>
              {bg === "black" ? <AbsoluteFill style={{ background: "#000" }} /> : bg.startsWith("plate:") ? <PlateBG src={bg.slice(6)} n={n} dim={s.dim ?? 0.35} /> : <GradientBG pal={pal} seed={i} />}
              {Comp ? <Comp n={n} {...(s.props ?? {})} /> : null}
            </Transition>
            <Vignette />
            {s.tr === "flash" && <Flash n={8} color={i === scenes.length - 1 ? "#fff" : OR} peak={0.55} />}
          </Sequence>
        );
      })}
      <AbsoluteFill style={{ pointerEvents: "none" }}>
        <Grain o={grain} />
      </AbsoluteFill>
      {caps.map(([a, b, t], i) => {
        // Endkarte: Logo, Pills und CTA liegen um y 1250 → Untertitel darunter in die freie Fläche
        const onEnd = scenes.some((s) => s.type === "endcard" && a >= s.from - 0.05);
        return (
          <Sequence key={`c${i}`} name={`UT ${i + 1}`} from={S(a)} durationInFrames={Math.max(1, S(b) - S(a))}>
            <Caption text={t} n={Math.max(1, S(b) - S(a))} top={onEnd ? 1380 : 1250} />
          </Sequence>
        );
      })}
      {audio && <Audio src={staticFile(audio)} />}
    </AbsoluteFill>
  );
};
