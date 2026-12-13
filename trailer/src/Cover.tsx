import React from "react";
import { AbsoluteFill, Img, Interactive, staticFile } from "remotion";
import { Dust, Flare } from "./Optics";
import { Filigree, Metal } from "./Inscription";

export const Cover: React.FC = () => (
  <AbsoluteFill style={{ background: "#08090e", overflow: "hidden" }}>
    <Img
      src={staticFile("art/sky.jpg")}
      style={{
        width: 1920,
        height: 1080,
        position: "absolute",
        top: -16,
        objectFit: "cover",
      }}
    />
    <Img
      name="빛"
      src={staticFile("art/knight.jpg")}
      style={{
        position: "absolute",
        height: 1800,
        left: -370,
        top: -132,
        maskImage: "linear-gradient(90deg,black 25%,transparent 45%)",
      }}
    />
    <Img
      name="그림자"
      src={staticFile("art/eclipse.jpg")}
      style={{
        position: "absolute",
        height: 1260,
        right: -71,
        top: -58,
        maskImage: "linear-gradient(270deg,black 25%,transparent 42%)",
      }}
    />
    <AbsoluteFill
      style={{
        background:
          "radial-gradient(ellipse 33% 69% at 50% 39%,#05060b67,transparent 76%),radial-gradient(ellipse 47% 80% at 50% 102%,#060307e8,transparent),linear-gradient(0deg,#020408 0%,#040614b2 28%,transparent 50%),radial-gradient(ellipse farthest-side,transparent 51%,#05050a7c 118%)",
      }}
    />
    <Dust />
    <Img
      name="태양"
      src={staticFile("art/seal.png")}
      style={{
        position: "absolute",
        top: 158,
        left: 818,
        width: 284,
        height: 284,
        filter: "drop-shadow(0 2px 5px black) drop-shadow(0 0 30px #fd981eb0)",
      }}
    />
    <Flare x={869} y={212} opacity={0.95} span={642} />
    <Interactive.Div
      name="한글 제목"
      style={{
        position: "absolute",
        top: 534,
        width: 1920,
        fontFamily: "Cathedral",
        fontWeight: 600,
        fontSize: 46,
        textAlign: "center",
        letterSpacing: 25,
        textIndent: 25,
        color: "#fff0cc",
        textShadow: "0 4px 10px #000,0 0 16px #000",
      }}
    >
      태양의 기사
    </Interactive.Div>
    <div style={{ position: "absolute", width: 1920, top: 591 }}>
      <Metal text="SUN KNIGHT" size={203} f={102} />
    </div>
    <div
      style={{
        position: "absolute",
        top: 875,
        width: 1920,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 39,
      }}
    >
      <Filigree w={346} />
      <Interactive.Div
        name="성당"
        style={{
          fontFamily: "Cathedral",
          fontWeight: 600,
          fontSize: 55,
          letterSpacing: 22,
          textIndent: 22,
          color: "#ffe7af",
          textShadow: "0 3px 8px black",
        }}
      >
        일식의 성당
      </Interactive.Div>
      <Filigree w={346} />
    </div>
  </AbsoluteFill>
);
