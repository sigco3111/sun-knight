import React from "react";
import {
  AbsoluteFill,
  Easing,
  Img,
  Interactive,
  interpolate,
  random,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

const stop = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const fade = (x: number, a: number, b: number) =>
  interpolate(x, [a, b], [0, 1], stop);
const smooth = (x: number, a: number, b: number) =>
  interpolate(x, [a, b], [0, 1], {
    ...stop,
    easing: Easing.inOut(Easing.cubic),
  });
const lit = "#ffd584",
  ice = "#91deff";

// Foreground out-of-focus cinders, dust and heavier fragments have separate speeds.
const motes = Array.from({ length: 126 }, (_, i) => {
  const n = (k: number) => random("lamp" + (13 * i + k));
  const size = (0.9 + 4.7 * n(0) ** 3) * (i % 13 === 0 ? 2.6 : 1);
  return {
    size,
    x: n(1),
    y: n(2),
    drift: n(3),
    angle: n(4) * 6.28,
    blip: n(5),
    speed: n(6),
    layer: n(7),
  };
});
export const Dust: React.FC<{
  cold?: boolean;
  density?: number;
  kick?: number;
}> = ({ cold = false, density = 1, kick = -1000 }) => {
  const f = useCurrentFrame(),
    { width: w, height: h } = useVideoConfig();
  const punch = f < kick ? 0 : 1 - Math.exp((kick - f) * 0.044);
  return (
    <AbsoluteFill style={{ pointerEvents: "none", overflow: "hidden" }}>
      {motes.slice(0, Math.round(motes.length * density)).map((m, i) => {
        const z = m.size / 5,
          phase = m.angle + f * 0.013;
        const X = (m.x - 0.5) * (1 + 0.67 * punch * m.speed);
        const x =
          (X + 0.5) * w +
          (m.drift - 0.39) * f * z * 0.98 +
          Math.sin(phase) * 19;
        const y =
          ((m.y * 1.17 * h - f * (0.31 + m.speed * 0.73) * z + 2 * h * 1.17) %
            (h * 1.17)) -
          0.075 * h;
        const alpha =
          (0.33 +
            0.66 *
              Math.abs(Math.sin(f * (0.025 + 0.018 * m.blip) + m.angle)) ** 3) *
          (z > 1.4 ? 0.15 : 0.7);
        const hue = cold
          ? m.blip > 0.41
            ? "#bbfaff"
            : "#63aeff"
          : m.blip > 0.36
            ? "#ffdb80"
            : "#ff9c39";
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              width: m.size,
              height: m.size * (0.52 + 1.22 * m.layer),
              opacity: alpha,
              transform:
                "translate(" +
                x +
                "px," +
                (y + (y - h * 0.5) * punch * 0.45 * m.speed) +
                "px) rotate(" +
                m.angle +
                "rad)",
              borderRadius: "55%",
              backgroundColor: hue,
              boxShadow:
                "0 0 " + m.size * 1.4 + "px " + m.size * 0.15 + "px " + hue,
              filter: z > 1.4 ? "blur(4px)" : undefined,
            }}
          />
        );
      })}
    </AbsoluteFill>
  );
};
export function Flare({
  x,
  y,
  color = lit,
  opacity = 1,
  span = 660,
}: {
  x: number;
  y: number;
  color?: string;
  opacity?: number;
  span?: number;
}) {
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        opacity,
        mixBlendMode: "screen",
      }}
    >
      <div
        style={{
          position: "absolute",
          left: -span / 2,
          top: -5,
          width: span,
          height: 10,
          background:
            "radial-gradient(ellipse closest-side,#fff8df," +
            color +
            "8a 25%,transparent)",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: -span / 2,
          top: -1,
          width: span,
          height: 2,
          background: "linear-gradient(90deg,transparent,#fff7de,transparent)",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: -span * 0.21,
          top: -span * 0.21,
          width: span * 0.42,
          height: span * 0.42,
          background:
            "radial-gradient(circle closest-side,#fffbea 0%, " +
            color +
            "b5 6%," +
            color +
            "36 23%,transparent 80%)",
        }}
      />
    </div>
  );
}

// Circular bloom travels along the engraved solar dial, then closes like an eclipse.
const TransitInner: React.FC<{
  blue: boolean;
  centerX: number;
  centerY: number;
  radius: number;
}> = ({ blue, centerX, centerY, radius }) => {
  const f = useCurrentFrame(),
    { width, height, durationInFrames: d } = useVideoConfig();
  const u = f / (d - 1),
    a = smooth(u, 0, 0.48),
    b = smooth(u, 0.48, 1);
  const hue = blue ? ice : lit;
  const r = radius * (0.15 + 0.91 * a + 3.62 * b);
  const x = centerX * width,
    y = centerY * height;
  const theta = -2.1 + u * 3.95;
  const shade = fade(u, 0, 0.41) * (1 - fade(u, 0.51, 0.98));
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <AbsoluteFill
        style={{
          background:
            "radial-gradient(circle at " +
            x +
            "px " +
            y +
            "px,transparent " +
            Math.max(0, r - 84) +
            "px,#020308ed " +
            (r + 15) +
            "px)",
          opacity: shade,
        }}
      />
      <div style={{ position: "absolute", left: x, top: y, opacity: shade }}>
        <div
          style={{
            position: "absolute",
            left: -r,
            top: -r,
            width: 2 * r,
            height: 2 * r,
            borderRadius: "50%",
            background: blue
              ? "radial-gradient(#03050b,#040713 55%,#132539)"
              : "radial-gradient(#070506,#100908 55%,#362015)",
            border: "3px solid " + hue,
            boxShadow:
              "inset 0 0 40px " +
              hue +
              "88,0 0 12px " +
              hue +
              ",0 0 116px " +
              hue +
              "6f",
            opacity: 1 - b,
          }}
        />
        <Img
          src={staticFile("art/dial.webp")}
          style={{
            position: "absolute",
            width: 2 * r,
            height: 2 * r,
            left: -r,
            top: -r + 0.055 * r,
            opacity: (1 - b) * 0.31,
            transform: "rotate(" + (u - 0.5) * (blue ? -23 : 23) + "deg)",
            maskImage:
              "radial-gradient(closest-side,transparent 18%,#000 81%,#000 92%,transparent 98%)",
            mixBlendMode: "screen",
            filter: blue
              ? "hue-rotate(165deg) saturate(.68) brightness(1.16)"
              : "none",
          }}
        />
        <Flare
          x={r * Math.cos(theta)}
          y={r * Math.sin(theta)}
          color={hue}
          span={830}
          opacity={1}
        />
      </div>
    </AbsoluteFill>
  );
};
export const Transit = Interactive.create({
  Component: TransitInner,
  layout: "absolute-fill",
  schema: {
    blue: { type: "boolean", default: false, description: "푸른 일식" },
    centerX: {
      type: "number",
      default: 0.5,
      hiddenFromList: false,
      min: 0,
      max: 1,
      step: 0.01,
      description: "가로 위치",
    },
    centerY: {
      type: "number",
      default: 0.5,
      hiddenFromList: false,
      min: 0,
      max: 1,
      step: 0.01,
      description: "세로 위치",
    },
    radius: {
      type: "number",
      default: 370,
      hiddenFromList: false,
      min: 1,
      max: 1600,
      description: "반지름",
    },
  },
});

// A short, tapered light stroke, with two secondary threads. The centre of
// the large moving arc traces a diagonal across the frame at the cut.
const StrokeInner: React.FC<{ blue: boolean; reverse: boolean }> = ({
  blue,
  reverse,
}) => {
  const f = useCurrentFrame(),
    { width: w, height: h, durationInFrames: d } = useVideoConfig();
  const u = f / (d - 1),
    k = interpolate(u, [0, 1], [-0.01, 1.01], {
      easing: Easing.inOut(Easing.quad),
    });
  const opacity = Math.sin(Math.PI * u) ** 1.6;
  const x = (1.46 * k - 0.24) * w;
  const hue = blue ? ice : lit;
  const R = Math.hypot(w, h) * 1.55;
  const y = h * (0.68 - 0.43 * k);
  return (
    <AbsoluteFill
      style={{
        overflow: "hidden",
        transform: reverse ? "scaleX(-1)" : "none",
        opacity,
      }}
    >
      <div
        style={{
          position: "absolute",
          left: x - R * Math.cos(0.36),
          top: y - R * Math.sin(0.36),
        }}
      >
        {[0, -18, -48].map((offset, i) => (
          <div
            key={i}
            style={{
              position: "absolute",
              left: -R + offset,
              top: -R,
              width: 2 * R,
              height: 2 * R,
              borderRadius: "50%",
              border:
                (i === 0 ? 4 : 1) + "px solid " + (i ? "#ffe9bd88" : "#fff9ea"),
              boxShadow: i
                ? undefined
                : "inset 0 0 40px 7px " +
                  hue +
                  "c5, 0 0 9px 2px " +
                  hue +
                  ",0 0 95px 17px " +
                  hue +
                  "80",
              background: i
                ? undefined
                : "radial-gradient(closest-side,transparent 85%," +
                  hue +
                  "08 92%," +
                  hue +
                  "90)",
            }}
          />
        ))}
      </div>
      <AbsoluteFill
        style={{
          background:
            "linear-gradient(110deg, transparent " +
            (100 * k - 36) +
            "%," +
            hue +
            "4d " +
            (100 * k + 2) +
            "%, transparent " +
            (100 * k + 8) +
            "%)",
        }}
      />
      <Flare x={x} y={h * (0.68 - 0.43 * k)} color={hue} span={w * 0.46} />
    </AbsoluteFill>
  );
};
export const Stroke = Interactive.create({
  Component: StrokeInner,
  layout: "absolute-fill",
  schema: {
    blue: { type: "boolean", default: false, description: "푸른 섬광" },
    reverse: { type: "boolean", default: false, description: "역방향" },
  },
});

export const Prologue: React.FC = () => {
  const f = useCurrentFrame();
  const glow = fade(f, 0, 9) * (1 - fade(f, 25, 64));
  const cold = fade(f, 126, 140) * (1 - fade(f, 190, 214));
  const dial = fade(f, 214, 226) * (1 - fade(f, 245, 268));
  return (
    <>
      <Dust density={0.54} cold={f > 123 && f < 214} />
      {glow > 0 && (
        <Flare
          x={760 + f * 0.6}
          y={465 + f * 4.03}
          span={800}
          opacity={0.78 * glow}
        />
      )}
      {cold > 0 && (
        <Flare
          x={965}
          y={447 + (f - 131) * 1.28}
          color={ice}
          span={1160}
          opacity={cold * 0.47}
        />
      )}
      {dial > 0 && (
        <div
          style={{ position: "absolute", left: 960, top: 540, opacity: dial }}
        >
          <div
            style={{
              position: "absolute",
              width: 1450,
              height: 1450,
              left: -725,
              top: -725,
              transform:
                "scale(" +
                (1 - (f - 214) * 0.00455) +
                ") rotate(" +
                -f * 0.29 +
                "deg)",
            }}
          >
            <svg
              viewBox="0 0 1450 1450"
              width="1450"
              height="1450"
              fill="none"
              stroke="#ffdd9a"
              style={{ filter: "drop-shadow(0px 0px 8px #ffb64c)" }}
            >
              <circle cx="725" cy="725" r="685" strokeWidth="2" />
              <circle
                cx="725"
                cy="725"
                r="696"
                strokeWidth="15"
                strokeDasharray="1.4 16.82"
              />
              <circle
                cx="725"
                cy="725"
                r="708"
                strokeWidth="28"
                strokeDasharray="2 90.68"
              />
              <circle cx="725" cy="725" r="288" strokeWidth="2" />
            </svg>
          </div>
        </div>
      )}
      <AbsoluteFill
        style={{
          background: "#04040a",
          opacity: interpolate(f, [0, 14], [0.46, 0], stop),
        }}
      />
    </>
  );
};

export const Lens: React.FC<{ short?: boolean }> = ({ short = false }) => {
  const f = useCurrentFrame(),
    { height: h } = useVideoConfig();
  const wide = short
    ? 0
    : interpolate(
        f,
        [
          0, 668, 698, 842, 859, 879, 890, 1099, 1114, 1778, 1806, 2250, 2270,
          2320, 2342, 2503, 2526, 2632, 2649,
        ],
        [1, 1, 0, 0, 0.75, 0.75, 0, 0, 1, 1, 0, 0, 0.84, 0.84, 0, 0, 1, 1, 0],
        stop,
      );
  const fadeOut = smooth(f, short ? 875 : 2966, short ? 899 : 2999);
  return (
    <>
      <AbsoluteFill
        style={{
          pointerEvents: "none",
          opacity: 0.28 + 0.64 * wide,
          background:
            "radial-gradient(ellipse 75% 78%,transparent 47%,rgba(1,3,13,.24) 75%,rgba(0,0,8,.74) 100%)",
        }}
      />
      {wide > 0 && (
        <AbsoluteFill
          style={{
            borderTop: h * 0.046 * wide + "px solid #030409",
            borderBottom: h * 0.046 * wide + "px solid #030409",
            boxSizing: "border-box",
          }}
        />
      )}
      {fadeOut > 0 && (
        <AbsoluteFill style={{ background: "#020205", opacity: fadeOut }} />
      )}
    </>
  );
};
