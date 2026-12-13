import React from "react";
import {
  AbsoluteFill,
  Easing,
  Img,
  Interactive,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { loadFont } from "@remotion/fonts";

const roman = 'Cinzel, "Times New Roman", serif';
const hangul = "Cathedral, Batang, serif";
void loadFont({
  family: "Cinzel",
  url: staticFile("type/cinzel.woff2"),
  weight: "500",
});
void loadFont({
  family: "Cathedral",
  url: staticFile("type/serif.woff2"),
  weight: "600",
});

const ease = Easing.bezier(0.18, 0.72, 0.18, 1);
const stop = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const enter = (f: number, d: number) =>
  interpolate(f, [0, d], [0, 1], { ...stop, easing: ease });
const centered: React.CSSProperties = {
  position: "absolute",
  left: "50%",
  transform: "translate(-50%,-50%)",
  whiteSpace: "nowrap",
};
const gold =
  "linear-gradient(180deg,#b07938 3%,#f0cd85 17%,#fff7d1 37%,#ffefbf 49%,#dca955 67%,#f5daa2 77%,#9c6529 90%)";
const cold =
  "linear-gradient(180deg,#437aa7 3%,#abdfff 23%,#f3fcff 42%,#c8e5ff 62%,#71addc 84%)";
const sweep = (progress: number) =>
  "linear-gradient(110deg,transparent " +
  (progress - 13) +
  "%,#fffceb9a " +
  (progress - 2) +
  "%,#fff " +
  progress +
  "%,transparent " +
  (progress + 11) +
  "%)";

// Specular pass travels across the entire letterpress, with a dark recessed edge.
export function Metal({
  text,
  size,
  f,
  tracking = 0.06,
  cool = false,
}: {
  text: string;
  size: number;
  f: number;
  tracking?: number;
  cool?: boolean;
}) {
  const shine = interpolate(f, [21, 97, 135, 222], [-24, 132, 132, -26], stop);
  const ink = cool ? cold : gold;
  const trackingNow =
    tracking + 0.17 * (1 - enter(f, 53)) + 0.011 * enter(f - 53, 202);
  return (
    <div
      style={{
        position: "relative",
        lineHeight: 1.22,
        whiteSpace: "pre",
        fontSize: size,
        fontFamily: roman,
        fontWeight: 500,
        letterSpacing: trackingNow + "em",
        textIndent: trackingNow + "em",
        textAlign: "center",
        padding: "0 .18em",
        filter:
          "drop-shadow(0 3px 1px #130a01) drop-shadow(0 0 21px #f8a13345)",
      }}
    >
      <span
        style={{
          color: "#75401c",
          WebkitTextStroke: "1.1px #3f220b",
          textShadow: "0px 4px 1px #351c0d,0px 5px 13px #030208",
        }}
      >
        {text}
      </span>
      <span
        style={{
          position: "absolute",
          inset: 0,
          padding: "0 .18em",
          translate: "0 -2px",
          backgroundImage: sweep(shine) + "," + ink,
          WebkitBackgroundClip: "text",
          backgroundClip: "text",
          color: "transparent",
          WebkitTextStroke: ".72px #fff0b5a8",
        }}
      >
        {text}
      </span>
    </div>
  );
}
export function Filigree({ w, cool = false }: { w: number; cool?: boolean }) {
  return (
    <Img
      src={staticFile("art/ornament.png")}
      style={{
        width: w,
        height: w * 0.069,
        display: "block",
        filter: cool
          ? "hue-rotate(163deg) saturate(.62) brightness(1.32)"
          : "brightness(1.34)",
        objectFit: "contain",
      }}
    />
  );
}
const LockupInner: React.FC<{
  title: string;
  korean: string;
  chapter: string;
  call: string;
}> = ({ title, korean, chapter, call }) => {
  const f = useCurrentFrame();
  const { height, width } = useVideoConfig();
  const tall = height > width;
  const base = tall ? 109 : 164;
  const k = enter(f - 3, 44);
  const size = tall ? 291 : 240;
  return (
    <>
      <div
        style={{
          ...centered,
          top: tall ? 571 : 254,
          opacity: enter(f, 21),
          scale: String(0.81 + 0.19 * enter(f, 48)),
          transformOrigin: "top left",
          filter:
            "brightness(" +
            (1.02 + 1.69 * (1 - enter(f, 43))) +
            ") drop-shadow(0 0 35px #e6993987)",
        }}
      >
        <Img
          src={staticFile("art/seal.png")}
          style={{ width: size, height: size, display: "block" }}
        />
      </div>
      <div
        style={{
          ...centered,
          top: tall ? 803 : 433,
          color: "#f6d694",
          fontFamily: hangul,
          fontWeight: 600,
          fontSize: tall ? 42 : 34,
          textShadow: "0 3px 10px black, 0 0 21px #a06533",
          letterSpacing: ".46em",
          textIndent: ".46em",
          opacity: enter(f - 10, 26),
          translate: "0 " + 15 * (1 - enter(f - 10, 40)) + "px",
        }}
      >
        {korean}
      </div>
      <div
        style={{
          ...centered,
          top: tall ? 943 : 577,
          opacity: enter(f - 2, 31),
          filter: f < 37 ? "blur(" + 10 * (1 - k) + "px)" : "none",
          translate: "0 " + 35 * (1 - k) + "px",
        }}
      >
        <Metal text={title} f={f} size={base} tracking={tall ? 0.035 : 0.056} />
      </div>
      <div
        style={{
          ...centered,
          top: tall ? 1086 : 734,
          display: "flex",
          alignItems: "center",
          gap: tall ? 30 : 42,
          fontFamily: hangul,
          fontWeight: 600,
          fontSize: tall ? 49 : 43,
          color: "#fbe4b2",
          textShadow: "0 2px 9px #000,0 0 16px #96632e92",
          opacity: enter(f - 20, 32),
        }}
      >
        <span
          style={{
            width: (tall ? 128 : 223) * enter(f - 22, 63),
            height: 2,
            background: "linear-gradient(90deg,transparent,#eeca80)",
          }}
        />
        <span style={{ letterSpacing: ".32em", textIndent: ".32em" }}>
          {chapter}
        </span>
        <span
          style={{
            width: (tall ? 128 : 223) * enter(f - 22, 63),
            height: 2,
            background: "linear-gradient(-90deg,transparent,#eeca80)",
          }}
        />
      </div>
      <div
        style={{
          ...centered,
          top: tall ? 1292 : 900,
          opacity: enter(f - 48, 38),
          textAlign: "center",
          translate: "0 " + 19 * (1 - enter(f - 46, 45)) + "px",
        }}
      >
        <div style={{ margin: "0 auto 18px", width: tall ? 402 : 348 }}>
          <Filigree w={tall ? 402 : 348} />
        </div>
        <div
          style={{
            fontFamily: hangul,
            fontSize: tall ? 37 : 30,
            fontWeight: 600,
            letterSpacing: ".18em",
            textIndent: ".18em",
            color: "#f6e3c2",
            textShadow: "0 1px 4px #000,0 1px 14px #000",
          }}
        >
          {call}
        </div>
      </div>
    </>
  );
};
export const Lockup = Interactive.create({
  Component: LockupInner,
  layout: "absolute-fill",
  schema: {
    title: { type: "string", default: "SUN KNIGHT", description: "메인 제목" },
    korean: {
      type: "string",
      default: "태양의 기사",
      description: "한글 제목",
    },
    chapter: { type: "string", default: "일식의 성당", description: "부제" },
    call: {
      type: "string",
      default: "지금 브라우저에서 플레이",
      description: "마지막 문구",
    },
  },
});

const InscriptionInner: React.FC<{
  heading: string;
  first: string;
  second: string;
  right: boolean;
  ice: boolean;
}> = ({ heading, first, second, right, ice }) => {
  const f = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const dir = right ? 1 : -1;
  const x = right ? 1348 : 538;
  const out = interpolate(
    f,
    [durationInFrames - 18, durationInFrames - 1],
    [1, 0],
    stop,
  );
  const a = enter(f, 23);
  const line = (text: string, i: number) => {
    const u = enter(f - (i ? 24 : 9), 38),
      reveal = interpolate(f, [i ? 24 : 10, i ? 63 : 48], [-30, 125], stop);
    return (
      <div
        style={{
          ...centered,
          top: i ? 617 : 503,
          opacity: u,
          translate: dir * (1 - u) * 34 + "px " + (1 - u) * 14 + "px",
          fontFamily: hangul,
          fontWeight: 600,
          fontSize: i ? 80 : 66,
          letterSpacing: i ? ".068em" : ".11em",
          textIndent: i ? ".068em" : ".11em",
          lineHeight: 1.58,
          backgroundImage:
            sweep(reveal) +
            "," +
            (i ? (ice ? cold : gold) : "linear-gradient(#fffae9,#eee5dc)"),
          backgroundClip: "text",
          WebkitBackgroundClip: "text",
          color: "transparent",
          filter: "drop-shadow(0px 3px 4px #000) blur(" + 8 * (1 - u) + "px)",
          maskImage:
            "linear-gradient(115deg,#000 " +
            (reveal + 2) +
            "%,transparent " +
            (reveal + 30) +
            "%)",
        }}
      >
        {text}
      </div>
    );
  };
  return (
    <>
      <AbsoluteFill
        style={{
          opacity: a * out,
          background:
            "linear-gradient(" +
            (right ? -90 : 90) +
            "deg,#020409f7 1%,#040813e3 24%,#060813cf 43%,#0000 65%)",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: x,
          top: 0,
          width: 0,
          opacity: out,
        }}
      >
        <div
          style={{
            ...centered,
            top: 538,
            width: 975,
            height: 975,
            opacity: 0.102 * a,
            maskImage:
              "radial-gradient(farthest-side,transparent 59%,#000 75%,#000 94%,transparent 99%)",
          }}
        >
          <Img
            src={staticFile("art/dial.webp")}
            style={{
              width: 975,
              height: 975,
              transform: "rotate(" + f * 0.045 * dir + "deg)",
              filter: ice ? "hue-rotate(166deg) saturate(.74)" : "none",
            }}
          />
        </div>
        <div
          style={{
            ...centered,
            top: 373,
            display: "flex",
            gap: 23,
            alignItems: "center",
            opacity: a,
            color: ice ? "#96dcff" : "#ffda91",
            fontSize: 30,
            fontFamily: hangul,
            fontWeight: 600,
            textShadow: "0 1px 8px #000",
            letterSpacing: ".28em",
            textIndent: ".28em",
          }}
        >
          <span
            style={{
              width: 104 * enter(f, 46),
              height: 1,
              background: "linear-gradient(90deg,transparent,currentColor)",
            }}
          />
          {heading}
          <span
            style={{
              width: 104 * enter(f, 46),
              height: 1,
              background: "linear-gradient(-90deg,transparent,currentColor)",
            }}
          />
        </div>
        {line(first, 0)}
        {line(second, 1)}
        <div
          style={{
            ...centered,
            top: 740,
            opacity: enter(f - 24, 39),
            clipPath: "inset(0 " + 50 * (1 - enter(f - 28, 52)) + "%)",
          }}
        >
          <Filigree w={424} cool={ice} />
        </div>
      </div>
    </>
  );
};
export const Inscription = Interactive.create({
  Component: InscriptionInner,
  layout: "absolute-fill",
  schema: {
    heading: { type: "string", default: "", description: "인물 / 장면" },
    first: { type: "string", default: "", description: "첫 줄" },
    second: { type: "string", default: "", description: "둘째 줄" },
    right: { type: "boolean", default: false, description: "오른쪽 배치" },
    ice: { type: "boolean", default: false, description: "푸른 빛" },
  },
});
