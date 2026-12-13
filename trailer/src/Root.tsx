import React from "react";
import { Composition, Still } from "remotion";
import { MainFilm, Teaser } from "./Film";
import { Cover } from "./Cover";

export const RemotionRoot: React.FC = () => (
  <>
    <Composition
      id="SunKnight"
      component={MainFilm}
      durationInFrames={3000}
      fps={60}
      width={1920}
      height={1080}
    />
    <Composition
      id="EclipseShort"
      component={Teaser}
      durationInFrames={900}
      fps={60}
      width={1080}
      height={1920}
    />
    <Still id="Poster" component={Cover} width={1920} height={1080} />
  </>
);
