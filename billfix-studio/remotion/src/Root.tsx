import React from "react";
import { Composition } from "remotion";
import { Spot, SpotProps } from "./Spot";

const demo: SpotProps = {
  total: 6,
  palette: "night",
  scenes: [
    { type: "kinetic", from: 0, dur: 3, props: { lines: ["Dein Rechnungs-Abo", "kostet *wieder* Geld."] } },
    { type: "price", from: 3, dur: 3, tr: "flash" },
  ],
  caps: [[0.2, 2.8, "Dein Rechnungs-Abo kostet *wieder* Geld."]],
};

export const RemotionRoot: React.FC = () => (
  <Composition
    id="Spot"
    component={Spot}
    width={1080}
    height={1920}
    fps={24}
    durationInFrames={144}
    defaultProps={demo}
    calculateMetadata={({ props }) => ({ durationInFrames: Math.round(props.total * 24) })}
  />
);
