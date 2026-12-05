import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { loadFont } from "@remotion/google-fonts/BarlowCondensed";
import type { Caption, StickmanAnimation } from "../../types/shorts";
import { getSpeechActingState, type Viseme } from "./actingMotion";

const { fontFamily } = loadFont();

const PAPER = "#fbf8f0";
const INK = "#171717";
const RED = "#e5523d";
const BLUE = "#2f6f9d";
const GREEN = "#3c8b5a";
const YELLOW = "#e6b94d";

type Point = [number, number];
type Mouth = "flat" | "smile" | "frown" | "o";
type Eyes = "normal" | "wide" | "happy" | "closed";
type Facing = -1 | 1;
type Beat = NonNullable<StickmanAnimation["beats"]>[number];

type StickmanSceneProps = {
  animation?: StickmanAnimation;
  captions?: Caption[];
  onScreenText?: string;
  sceneIndex: number;
  sceneCount: number;
  durationInFrames: number;
};

type Rig = {
  headTilt: number;
  headX: number;
  headY: number;
  bodyLean: number;
  leftElbow: Point;
  leftHand: Point;
  rightElbow: Point;
  rightHand: Point;
  leftKnee: Point;
  leftFoot: Point;
  rightKnee: Point;
  rightFoot: Point;
  mouth: Mouth;
  eyes: Eyes;
  brow: number;
};

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const smoothstep = (value: number) => value * value * (3 - 2 * value);

const pick = <T,>(a: T, b: T, t: number): T => (t >= 0.5 ? b : a);

const path = (points: Point[]) =>
  points
    .map(([x, y], index) => `${index === 0 ? "M" : "L"} ${x} ${y}`)
    .join(" ");

const mixPoint = (a: Point, b: Point, t: number): Point => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
];

const mixRig = (a: Rig, b: Rig, t: number): Rig => ({
  headTilt: a.headTilt + (b.headTilt - a.headTilt) * t,
  headX: a.headX + (b.headX - a.headX) * t,
  headY: a.headY + (b.headY - a.headY) * t,
  bodyLean: a.bodyLean + (b.bodyLean - a.bodyLean) * t,
  leftElbow: mixPoint(a.leftElbow, b.leftElbow, t),
  leftHand: mixPoint(a.leftHand, b.leftHand, t),
  rightElbow: mixPoint(a.rightElbow, b.rightElbow, t),
  rightHand: mixPoint(a.rightHand, b.rightHand, t),
  leftKnee: mixPoint(a.leftKnee, b.leftKnee, t),
  leftFoot: mixPoint(a.leftFoot, b.leftFoot, t),
  rightKnee: mixPoint(a.rightKnee, b.rightKnee, t),
  rightFoot: mixPoint(a.rightFoot, b.rightFoot, t),
  mouth: pick(a.mouth, b.mouth, t),
  eyes: pick(a.eyes, b.eyes, t),
  brow: a.brow + (b.brow - a.brow) * t,
});

const withPace = (
  rig: Rig,
  time: number,
  phase: number,
  speed: number,
): Rig => {
  const stride = Math.sin(time * speed + phase);
  return {
    ...rig,
    leftKnee: [-24, -58 + Math.max(0, stride) * 24],
    leftFoot: [-42 + stride * 36, -2],
    rightKnee: [24, -58 + Math.max(0, -stride) * 24],
    rightFoot: [42 - stride * 36, -2],
    bodyLean: rig.bodyLean + 2,
  };
};

const rigFor = (
  pose: string,
  time: number,
  action: string,
  phase = 0,
  progress = 0,
): Rig => {
  const walkSwing = Math.sin(time * 6 + phase) * 30;
  const runSwing = Math.sin(time * 10 + phase) * 46;
  const bounce = Math.abs(Math.sin(time * 5 + phase)) * 16;
  const breathe = Math.sin(time * 2.6 + phase) * 3;

  let rig: Rig = {
    headTilt: 0,
    headX: 0,
    headY: breathe,
    bodyLean: 0,
    leftElbow: [-54, -202],
    leftHand: [-62, -144],
    rightElbow: [54, -202],
    rightHand: [62, -144],
    leftKnee: [-20, -55],
    leftFoot: [-32, -2],
    rightKnee: [20, -55],
    rightFoot: [32, -2],
    mouth: "flat",
    eyes: "normal",
    brow: 0,
  };

  if (pose === "think") {
    rig = {
      ...rig,
      headTilt: -4,
      rightElbow: [56, -222],
      rightHand: [13, -300],
    };
  } else if (pose === "panic") {
    rig = {
      ...rig,
      headTilt: 4,
      leftElbow: [-68, -300],
      leftHand: [-96, -382],
      rightElbow: [68, -300],
      rightHand: [96, -382],
      leftKnee: [-30, -55],
      leftFoot: [-44, -2],
      rightKnee: [30, -55],
      rightFoot: [44, -2],
      mouth: "o",
      eyes: "wide",
      brow: -6,
    };
  } else if (pose === "point") {
    const talk = Math.sin(time * 14);
    rig = {
      ...rig,
      headTilt: 2,
      rightElbow: [78, -260],
      rightHand: [158, -270],
      mouth: talk > 0.3 ? "o" : "flat",
    };
  } else if (pose === "walk") {
    rig = {
      ...rig,
      leftElbow: [-54, -202 + walkSwing * 0.3],
      leftHand: [-64, -144 + walkSwing],
      rightElbow: [54, -202 - walkSwing * 0.3],
      rightHand: [64, -144 - walkSwing],
      leftKnee: [-22, -58 + Math.max(0, walkSwing) * 0.35],
      leftFoot: [-38 + walkSwing, -2],
      rightKnee: [22, -58 + Math.max(0, -walkSwing) * 0.35],
      rightFoot: [38 - walkSwing, -2],
      mouth: "smile",
    };
  } else if (pose === "run") {
    rig = {
      ...rig,
      headTilt: -3,
      leftElbow: [-52, -230],
      leftHand: [-24, -300 - runSwing * 0.25],
      rightElbow: [54, -230],
      rightHand: [82, -300 + runSwing * 0.25],
      leftKnee: [-26, -60 + Math.max(0, runSwing) * 0.35],
      leftFoot: [-46 + runSwing, -2],
      rightKnee: [26, -60 + Math.max(0, -runSwing) * 0.35],
      rightFoot: [46 - runSwing, -2],
      mouth: "o",
      eyes: "wide",
      brow: -4,
    };
  } else if (pose === "shrug") {
    rig = {
      ...rig,
      headTilt: -2,
      leftElbow: [-82, -245],
      leftHand: [-118, -262],
      rightElbow: [82, -245],
      rightHand: [118, -262],
      mouth: "flat",
    };
  } else if (pose === "celebrate") {
    rig = {
      ...rig,
      headTilt: -3,
      leftElbow: [-62, -302 - bounce],
      leftHand: [-86, -398 - bounce],
      rightElbow: [62, -302 - bounce],
      rightHand: [86, -398 - bounce],
      leftKnee: [-30, -55],
      leftFoot: [-46, -2],
      rightKnee: [30, -55],
      rightFoot: [46, -2],
      mouth: "smile",
      eyes: "happy",
    };
  } else if (pose === "facepalm") {
    rig = {
      ...rig,
      headTilt: 7,
      rightElbow: [48, -300],
      rightHand: [5, -350],
      mouth: "frown",
      eyes: "closed",
      brow: 4,
    };
  } else if (pose === "explain") {
    const talk = Math.sin(time * 14);
    rig = {
      ...rig,
      headTilt: -2,
      leftElbow: [-55, -195],
      leftHand: [-42, -150],
      rightElbow: [68, -240],
      rightHand: [118, -220],
      mouth: talk > 0.3 ? "o" : "flat",
    };
  }

  if (action === "argue") {
    const jab = Math.sin(time * 4.8 + phase);
    rig = {
      ...rig,
      headTilt: rig.headTilt + jab * 5,
      bodyLean: rig.bodyLean + jab * 2,
      leftElbow: [-58 - jab * 10, -225 + jab * 14],
      leftHand: [-118 - jab * 35, -280 + jab * 30],
      rightElbow: [58 + jab * 10, -225 - jab * 14],
      rightHand: [128 + jab * 40, -275 - jab * 24],
      mouth: jab > 0.25 ? "o" : jab < -0.25 ? "frown" : "flat",
      eyes: Math.abs(jab) > 0.72 ? "wide" : "normal",
      brow: jab > 0 ? -3 : 2,
    };
  } else if (action === "scroll") {
    const thumb = Math.sin(time * 8.5 + phase);
    rig = {
      ...rig,
      headTilt: 22 + Math.sin(time * 2.5 + phase) * 2.5,
      headX: 16,
      headY: 12,
      bodyLean: 8,
      leftElbow: [18, -206],
      leftHand: [68, -224 + thumb * 10],
      rightElbow: [54, -214],
      rightHand: [96, -242],
      mouth: "flat",
      eyes: "normal",
      brow: 3,
    };
  } else if (action === "check_phone") {
    const thumb = Math.sin(time * 9 + phase);
    if (progress < 0.22) {
      const lift = smoothstep(progress / 0.22);
      rig = {
        ...rig,
        headTilt: 4 + lift * 16,
        headX: lift * 14,
        headY: lift * 10,
        bodyLean: lift * 7,
        leftElbow: [-35 + lift * 52, -200],
        leftHand: [-40 + lift * 108, -150 - lift * 74],
        rightElbow: [52, -204 - lift * 10],
        rightHand: [60 + lift * 36, -152 - lift * 90],
        mouth: "flat",
        eyes: "normal",
        brow: 2,
      };
    } else if (progress < 0.58) {
      rig = {
        ...rig,
        headTilt: 23,
        headX: 18,
        headY: 14,
        bodyLean: 9,
        leftElbow: [20, -208],
        leftHand: [72, -226 + thumb * 9],
        rightElbow: [56, -216],
        rightHand: [98, -244],
        mouth: "flat",
        eyes: "normal",
        brow: 4,
      };
    } else if (progress < 0.82) {
      const snap = smoothstep((progress - 0.58) / 0.14);
      rig = {
        ...rig,
        headTilt: 23 - snap * 30,
        headX: 18 - snap * 16,
        headY: 14 - snap * 18,
        bodyLean: 9 - snap * 13,
        leftElbow: [20 - snap * 76, -208 - snap * 14],
        leftHand: [72 - snap * 158, -226 - snap * 44],
        rightElbow: [56 + snap * 10, -216],
        rightHand: [98 + snap * 14, -244],
        mouth: "o",
        eyes: "wide",
        brow: -6,
      };
    } else {
      const settle = smoothstep((progress - 0.82) / 0.16);
      rig = {
        ...rig,
        headTilt: -7 + settle * 5,
        headX: 2,
        headY: -2,
        bodyLean: -4 + settle * 3,
        leftElbow: [-56 - settle * 20, -222 - settle * 18],
        leftHand: [-86 - settle * 36, -270 - settle * 16],
        rightElbow: [66, -218],
        rightHand: [112, -246],
        mouth: "frown",
        eyes: "normal",
        brow: 3,
      };
    }
  } else if (action === "ruminate") {
    rig = withPace(rig, time, phase, 6.2);
    rig = {
      ...rig,
      headTilt: -5 + Math.sin(time * 2.2 + phase) * 2,
      leftElbow: [-56, -210],
      leftHand: [-38, -160],
      rightElbow: [56, -230],
      rightHand: [14, -302],
      mouth: "frown",
      eyes: "normal",
      brow: 3,
    };
  } else if (action === "explain") {
    const sweep = Math.sin(time * 2.8 + phase);
    rig = {
      ...rig,
      headTilt: 2,
      rightElbow: [68, -250 + sweep * 10],
      rightHand: [152 + sweep * 18, -282 + sweep * 12],
      mouth: "smile",
      brow: -1,
    };
  } else if (action === "drop") {
    const drop = smoothstep(clamp((time - 0.8) / 1.4, 0, 1));
    rig = {
      ...rig,
      headTilt: 4 * drop,
      rightElbow: [64, -260 + drop * 40],
      rightHand: [142 - 50 * drop, -300 + drop * 150],
      leftElbow: [-58, -220],
      leftHand: [-44, -160],
      mouth: drop > 0.68 ? "smile" : "frown",
      eyes: drop > 0.68 ? "normal" : "wide",
      brow: drop > 0.68 ? -2 : 5,
    };
  } else if (action === "panic") {
    const wave = Math.sin(time * 8 + phase);
    rig = {
      ...rig,
      leftElbow: [-72, -300],
      leftHand: [-104 - wave * 20, -390 - wave * 12],
      rightElbow: [72, -300],
      rightHand: [104 + wave * 20, -390 + wave * 12],
      mouth: "o",
      eyes: "wide",
      brow: -7,
    };
  } else if (action === "celebrate") {
    rig = {
      ...rig,
      leftElbow: [-62, -302 - bounce],
      leftHand: [-86 - bounce * 0.6, -398 - bounce],
      rightElbow: [62, -302 - bounce],
      rightHand: [86 + bounce * 0.6, -398 - bounce],
      mouth: "smile",
      eyes: "happy",
    };
  } else if (action === "facepalm") {
    const rub = Math.sin(time * 5 + phase) * 4;
    rig = {
      ...rig,
      headTilt: 8 + rub,
      rightElbow: [48, -300],
      rightHand: [5 + rub, -350],
      mouth: "frown",
      eyes: "closed",
      brow: 5,
    };
  } else if (action === "shrug") {
    const lift = Math.sin(time * 2.6 + phase) * 4;
    rig = {
      ...rig,
      leftElbow: [-82, -245 - lift],
      leftHand: [-118, -262 - lift],
      rightElbow: [82, -245 - lift],
      rightHand: [118, -262 - lift],
      mouth: "flat",
      brow: 4,
    };
  } else if (action === "pace") {
    rig = withPace(rig, time, phase, 6.8);
    const arm = Math.sin(time * 6.8 + phase) * 22;
    rig = {
      ...rig,
      leftHand: [-62 + arm, -144],
      rightHand: [62 - arm, -144],
      mouth: "flat",
    };
  } else if (action === "loop") {
    rig = withPace(rig, time, phase, 5.8);
    const close = smoothstep(clamp((time - 1.4) / 1.2, 0, 1));
    rig = {
      ...rig,
      headTilt: -3 + close * 3,
      leftElbow: [-70, -240],
      leftHand: [-105, -255],
      rightElbow: [70, -240],
      rightHand: [105, -255],
      mouth: close > 0.65 ? "smile" : "frown",
      eyes: close > 0.65 ? "happy" : "normal",
      brow: 2,
    };
  }

  return rig;
};

const inferAction = (pose: string, prop: string) => {
  if (pose === "panic") return "panic";
  if (pose === "think") return "ruminate";
  if (pose === "explain" || pose === "point") {
    return prop === "loop" ? "drop" : "explain";
  }
  if (pose === "shrug") return "shrug";
  if (pose === "celebrate") return "celebrate";
  if (pose === "facepalm") return "facepalm";
  if (pose === "walk" || pose === "run") return "pace";
  return "idle";
};

const facingFor = (value: "left" | "right" | undefined, fallback: Facing) => {
  if (value === "left") return -1;
  if (value === "right") return 1;
  return fallback;
};

type BeatState = {
  current: Beat;
  next?: Beat;
  transition: number;
  pose: string;
  prop: string;
  x: number;
  facing: Facing;
  nextPose: string;
  nextProp: string;
  nextX: number;
  nextFacing: Facing;
};

const resolveBeat = (
  beats: Beat[],
  fallback: Beat,
  progress: number,
  time: number,
  sceneSeconds: number,
  fallbackFacing: Facing,
): BeatState => {
  const list = [...beats].sort((a, b) => a.at - b.at);
  if (list.length === 0) list.push(fallback);
  let index = 0;
  for (let i = 0; i < list.length; i++) {
    if (progress >= list[i].at) index = i;
  }
  const current = list[index];
  const next = list[index + 1];
  let transition = 0;
  if (next) {
    const start = Math.max(current.at, next.at - 0.09) * sceneSeconds;
    const end = next.at * sceneSeconds + 0.18;
    transition = smoothstep(
      clamp((time - start) / Math.max(0.01, end - start), 0, 1),
    );
  }
  const currentPose = current.pose ?? fallback.pose ?? "idle";
  const nextPose = next?.pose ?? currentPose;
  const currentProp = current.prop ?? fallback.prop ?? "none";
  const nextProp = next?.prop ?? currentProp;
  const currentX = current.characterX ?? fallback.characterX ?? 0.5;
  const nextX = next?.characterX ?? currentX;
  const currentFacing = facingFor(current.facing, fallbackFacing);
  const nextFacing = facingFor(next?.facing, currentFacing);
  return {
    current,
    next,
    transition,
    pose: transition >= 0.5 ? nextPose : currentPose,
    prop: transition >= 0.5 ? nextProp : currentProp,
    x: currentX + (nextX - currentX) * transition,
    facing: transition >= 0.5 ? nextFacing : currentFacing,
    nextPose,
    nextProp,
    nextX,
    nextFacing,
  };
};

const pointOnActor = (
  actorX: number,
  groundY: number,
  scale: number,
  facing: Facing,
  point: Point,
  bob: number,
): Point => [
  actorX + point[0] * scale * facing,
  groundY - bob * scale + point[1] * scale,
];

const propColor = (prop: string) => {
  if (prop === "brain" || prop === "heart") return RED;
  if (prop === "phone" || prop === "social") return BLUE;
  if (prop === "money" || prop === "check") return GREEN;
  if (prop === "question" || prop === "calendar") return YELLOW;
  return INK;
};

const Prop: React.FC<{
  prop: string;
  accent: string;
  x: number;
  y: number;
  scale: number;
  drawProgress: number;
  rotation: number;
  opacity: number;
  time: number;
}> = ({ prop, accent, x, y, scale, drawProgress, rotation, opacity, time }) => {
  if (prop === "none") return null;

  const stroke = propColor(prop);
  const common = {
    fill: "none",
    stroke,
    strokeWidth: 8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    pathLength: 1,
    strokeDasharray: 1,
    strokeDashoffset: 1 - drawProgress,
  };

  return (
    <g
      transform={`translate(${x} ${y}) rotate(${rotation}) scale(${scale})`}
      opacity={opacity}
    >
      <circle cx={0} cy={-28} r={74} fill={accent} opacity={0.08} />
      {prop === "brain" && (
        <g {...common} transform={`scale(${1 + Math.sin(time * 3) * 0.04})`}>
          <path d="M -44 -18 C -58 -50, -30 -78, -4 -60 C 10 -88, 50 -74, 48 -42 C 76 -26, 60 14, 32 16 C 18 42, -22 40, -28 12 C -56 10, -62 -4, -44 -18" />
          <path d="M -4 -60 C -2 -34, -4 -6, -28 12" />
          <path d="M 32 16 C 18 -8, 12 -34, 8 -60" />
          <path d="M 48 -42 C 26 -34, 8 -24, -4 -60" />
        </g>
      )}
      {prop === "phone" && (
        <g>
          <ellipse
            cx={0}
            cy={-20}
            rx={68}
            ry={88}
            fill="#38bdf8"
            opacity={0.14 + Math.sin(time * 5) * 0.04}
          />
          <rect
            x={-40}
            y={-82}
            width={80}
            height={136}
            rx={14}
            fill="#111827"
            stroke={INK}
            strokeWidth={7}
          />
          <rect
            x={-32}
            y={-70}
            width={64}
            height={102}
            rx={6}
            fill="#1e293b"
            stroke="none"
          />
          <rect
            x={-26}
            y={-58 + ((time * 18) % 14)}
            width={34}
            height={12}
            rx={6}
            fill="#38bdf8"
          />
          <rect
            x={-8}
            y={-36 + ((time * 18) % 14)}
            width={34}
            height={12}
            rx={6}
            fill="#e5523d"
          />
          <rect
            x={-26}
            y={-14 + ((time * 18) % 14)}
            width={26}
            height={10}
            rx={5}
            fill="#94a3b8"
          />
          <circle
            cx={24}
            cy={-72}
            r={9}
            fill="#e5523d"
            opacity={0.7 + Math.sin(time * 9) * 0.3}
          />
          <circle cx={0} cy={42} r={5} fill="#94a3b8" />
        </g>
      )}
      {prop === "clock" && (
        <g {...common}>
          <circle cx={0} cy={-28} r={58} />
          <g transform={`rotate(${time * 12})`}>
            <path d="M 0 -28 V -62" />
          </g>
          <g transform={`rotate(${time * 72})`}>
            <path d="M 0 -28 L 30 -12" />
          </g>
          <path d="M -14 -92 L -8 -80" />
          <path d="M 14 -92 L 8 -80" />
        </g>
      )}
      {prop === "speech" && (
        <g {...common}>
          <path d="M -58 -72 H 58 Q 72 -72 72 -58 V 8 Q 72 22 58 22 H 10 L -22 48 L -16 22 H -58 Q -72 22 -72 8 V -58 Q -72 -72 -58 -72" />
          <path d="M -42 -36 H 42" />
          <path d="M -42 -14 H 18" />
          <circle cx={-24} cy={40} r={4} fill={stroke} stroke="none" />
          <circle cx={-8} cy={48} r={3} fill={stroke} stroke="none" />
          <circle cx={4} cy={54} r={2} fill={stroke} stroke="none" />
        </g>
      )}
      {prop === "heart" && (
        <path
          {...common}
          d="M 0 26 C -70 -18, -56 -82, -14 -76 C 4 -73, 0 -58, 0 -52 C 0 -58, 4 -73, 22 -76 C 64 -82, 76 -18, 0 26"
        />
      )}
      {prop === "question" && (
        <g>
          <text
            x={0}
            y={10}
            textAnchor="middle"
            fontFamily={fontFamily}
            fontWeight={900}
            fontSize={138}
            fill={YELLOW}
            stroke={INK}
            strokeWidth={2}
          >
            ?
          </text>
        </g>
      )}
      {prop === "check" && <path {...common} d="M -62 0 L -18 44 L 72 -62" />}
      {prop === "arrow" && (
        <g {...common}>
          <path d="M -70 28 C -20 -40, 28 -40, 72 20" />
          <path d="M 48 10 L 72 20 L 66 -8" />
        </g>
      )}
      {prop === "calendar" && (
        <g {...common}>
          <rect x={-58} y={-70} width={116} height={108} rx={8} />
          <path d="M -58 -38 H 58" />
          <path d="M -28 -86 V -58" />
          <path d="M 28 -86 V -58" />
          <path d="M -36 -12 H -18 M -8 -12 H 10 M 20 -12 H 38" />
          <path d="M -36 16 H -18 M -8 16 H 10" />
        </g>
      )}
      {prop === "coffee" && (
        <g {...common}>
          <path d="M -42 -48 H 34 V 22 Q 34 42 14 42 H -22 Q -42 42 -42 22 Z" />
          <path d="M 34 -28 H 56 Q 72 -28 72 -10 Q 72 8 56 8 H 34" />
          <path d="M -28 -70 C -40 -88, -18 -92, -26 -110" />
          <path d="M -2 -70 C -14 -88, 8 -92, 0 -110" />
        </g>
      )}
      {prop === "bed" && (
        <g {...common}>
          <path d="M -78 0 V -30 H 58 Q 78 -30 78 -10 V 0" />
          <path d="M -78 0 H 78" />
          <path d="M -78 -30 V -58" />
          <path d="M -58 -30 V -48 H -6 V -30" />
          <circle cx={-32} cy={-58} r={14} />
        </g>
      )}
      {prop === "mirror" && (
        <g {...common}>
          <ellipse cx={0} cy={-28} rx={52} ry={70} />
          <path d="M 0 42 V 82" />
          <path d="M -30 82 H 30" />
          <path d="M -20 -48 C -8 -62, 10 -62, 22 -48" />
        </g>
      )}
      {prop === "money" && (
        <g {...common}>
          <rect x={-62} y={-70} width={124} height={92} rx={8} />
          <circle cx={0} cy={-24} r={24} />
          <path d="M 0 -40 V -8" />
          <path d="M -8 -32 C -4 -40, 8 -40, 10 -30 C 12 -18, -10 -16, -8 -4 C -6 6, 8 4, 10 -4" />
        </g>
      )}
      {prop === "social" && (
        <g {...common}>
          <circle cx={-48} cy={-20} r={22} />
          <circle cx={0} cy={-58} r={22} />
          <circle cx={48} cy={-20} r={22} />
          <path d="M -28 -34 L -14 -48" />
          <path d="M 14 -48 L 28 -34" />
        </g>
      )}
      {prop === "loop" && (
        <g {...common} transform={`rotate(${time * 70})`}>
          <path d="M -54 -18 C -54 -64, 54 -64, 54 -18 C 54 26, -22 40, -38 8" />
          <path d="M -52 22 L -38 8 L -22 24" />
        </g>
      )}
    </g>
  );
};

const StickActor: React.FC<{
  x: number;
  groundY: number;
  scale: number;
  facing: Facing;
  rig: Rig;
  pose: string;
  action: string;
  drawProgress: number;
  opacity: number;
  variant: "solid" | "ghost";
  time: number;
  bob: number;
  speaking?: boolean;
  viseme?: Viseme;
  mouthOpen?: number;
  browLift?: number;
  eyeShiftX?: number;
}> = ({
  x,
  groundY,
  scale,
  facing,
  rig,
  pose,
  action,
  drawProgress,
  opacity,
  variant,
  time,
  bob,
  speaking = false,
  viseme = "closed",
  mouthOpen = 0,
  browLift = 0,
  eyeShiftX = 0,
}) => {
  const actorY = groundY - bob * scale;
  const stroke = variant === "ghost" ? "rgba(23,23,23,0.45)" : INK;
  const blink = time % 3.6 > 3.42 && time % 3.6 < 3.54;
  const bodyDash = variant === "ghost" ? "12 10" : undefined;
  const drawDash = variant === "ghost" ? undefined : 1 - drawProgress;

  return (
    <g opacity={opacity}>
      <ellipse
        cx={x}
        cy={groundY + 4}
        rx={92 * scale}
        ry={14 * scale}
        fill="rgba(23,23,23,0.12)"
        opacity={variant === "ghost" ? 0.4 : 1}
      />
      <g
        transform={`translate(${x} ${actorY}) scale(${scale * facing} ${scale})`}
      >
        <g
          transform={`rotate(${rig.bodyLean} 0 -105)`}
          fill="none"
          stroke={stroke}
          strokeWidth={variant === "ghost" ? 8 : 12}
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength={1}
          strokeDasharray={bodyDash ?? 1}
          strokeDashoffset={drawDash ?? 0}
        >
          <path d={path([[-14, -105], rig.leftKnee, rig.leftFoot])} />
          <path d={path([[14, -105], rig.rightKnee, rig.rightFoot])} />
          <path d={path([[-24, -255], rig.leftElbow, rig.leftHand])} />
          <path d={path([[24, -255], rig.rightElbow, rig.rightHand])} />
          <path
            d={path([
              [0, -105],
              [0, -280],
            ])}
          />

          <g
            transform={`translate(${rig.headTilt * 1.4 + rig.headX} ${-345 + rig.headY}) rotate(${rig.headTilt})`}
          >
            <circle cx={0} cy={0} r={55} fill={PAPER} />
            <path d="M -34 -44 Q -18 -58 0 -56" />
            <path d="M 12 -57 Q 30 -54 39 -42" />

            <g
              fill={INK}
              stroke="none"
              transform={`translate(0 ${rig.eyes === "wide" ? -2 : 0})`}
            >
              {rig.eyes === "closed" || blink ? (
                <>
                  <path d="M -25 -4 Q -17 3 -9 -4" />
                  <path d="M 9 -4 Q 17 3 25 -4" />
                </>
              ) : rig.eyes === "happy" ? (
                <>
                  <path d="M -25 -2 Q -17 -11 -9 -2" />
                  <path d="M 9 -2 Q 17 -11 25 -2" />
                </>
              ) : (
                <>
                  <circle
                    cx={-17 + (rig.headTilt > 14 ? 5 : eyeShiftX * 0.5)}
                    cy={rig.headTilt > 14 ? 7 : -2}
                    r={rig.eyes === "wide" ? 7 : 5}
                  />
                  <circle
                    cx={17 + (rig.headTilt > 14 ? 5 : eyeShiftX * 0.5)}
                    cy={rig.headTilt > 14 ? 7 : -2}
                    r={rig.eyes === "wide" ? 7 : 5}
                  />
                </>
              )}
            </g>

            <path
              d="M -24 -18 Q -16 -23 -8 -18"
              stroke={INK}
              strokeWidth={4}
              fill="none"
              transform={`translate(0 ${rig.brow - (speaking ? browLift : 0)})`}
            />
            <path
              d="M 8 -18 Q 16 -23 24 -18"
              stroke={INK}
              strokeWidth={4}
              fill="none"
              transform={`translate(0 ${rig.brow - (speaking ? browLift : 0)})`}
            />

            {speaking && variant === "solid" ? (
              viseme === "closed" ? (
                <path
                  d="M -17 26 Q 0 32 17 26"
                  stroke={INK}
                  strokeWidth={5}
                  fill="none"
                />
              ) : viseme === "narrow" ? (
                <ellipse
                  cx={0}
                  cy={29}
                  rx={15}
                  ry={5 + mouthOpen * 5}
                  fill={INK}
                  stroke="none"
                />
              ) : viseme === "wide" ? (
                <path
                  d={`M -19 22 Q 0 ${44 + mouthOpen * 10} 19 22 Z`}
                  fill={INK}
                  stroke="none"
                />
              ) : viseme === "round" ? (
                <ellipse
                  cx={0}
                  cy={29}
                  rx={9 + mouthOpen * 2}
                  ry={12 + mouthOpen * 4}
                  fill={INK}
                  stroke="none"
                />
              ) : (
                <ellipse
                  cx={0}
                  cy={29}
                  rx={12}
                  ry={7 + mouthOpen * 4}
                  fill={INK}
                  stroke="none"
                />
              )
            ) : (
              <>
            {rig.mouth === "smile" && (
              <path
                d="M -19 23 Q 0 42 19 23"
                stroke={INK}
                strokeWidth={5}
                fill="none"
              />
            )}
            {rig.mouth === "flat" && (
              <path
                d="M -15 27 H 15"
                stroke={INK}
                strokeWidth={5}
                fill="none"
              />
            )}
            {rig.mouth === "frown" && (
              <path
                d="M -19 34 Q 0 18 19 34"
                stroke={INK}
                strokeWidth={5}
                fill="none"
              />
            )}
            {rig.mouth === "o" && (
              <ellipse cx={0} cy={30} rx={9} ry={12} fill={INK} stroke="none" />
            )}
              </>
            )}

            {(pose === "panic" || action === "panic") && (
              <path
                d="M 42 -12 Q 58 0 50 18 Q 42 34 30 22"
                stroke={BLUE}
                strokeWidth={5}
                fill="none"
              />
            )}
          </g>
        </g>

        {pose === "think" && (
          <g
            fill="none"
            stroke={stroke}
            strokeWidth={4}
            opacity={0.5}
            transform="translate(62 -438)"
          >
            <circle cx={0} cy={0} r={4} />
            <circle cx={16} cy={-18} r={6} />
            <circle cx={36} cy={-42} r={9} />
          </g>
        )}

        {pose === "run" && (
          <g stroke={accentColor(variant)} strokeWidth={4} opacity={0.5}>
            <path d="M -92 -50 H -132" />
            <path d="M -84 -24 H -118" />
            <path d="M -76 2 H -104" />
          </g>
        )}
      </g>
    </g>
  );
};

const accentColor = (variant: "solid" | "ghost") =>
  variant === "ghost" ? "rgba(23,23,23,0.35)" : RED;

const Backdrop: React.FC<{
  setting: string;
  width: number;
  height: number;
  groundY: number;
  accent: string;
  time: number;
}> = ({ setting, width, height, groundY, accent, time }) => {
  if (setting === "bedroom") {
    const winX = width * 0.1;
    const winY = height * 0.29;
    const winW = width * 0.26;
    const winH = height * 0.19;
    const moonX = winX + winW * 0.68;
    const moonY = winY + winH * 0.38;
    return (
      <g>
        <line
          x1={0}
          y1={groundY}
          x2={width}
          y2={groundY}
          stroke="rgba(23,23,23,0.25)"
          strokeWidth={4}
        />
        <rect
          x={winX}
          y={winY}
          width={winW}
          height={winH}
          rx={10}
          fill="#f7f1df"
          stroke={INK}
          strokeWidth={5}
        />
        <line
          x1={winX + winW / 2}
          y1={winY}
          x2={winX + winW / 2}
          y2={winY + winH}
          stroke={INK}
          strokeWidth={4}
        />
        <line
          x1={winX}
          y1={winY + winH * 0.5}
          x2={winX + winW}
          y2={winY + winH * 0.5}
          stroke={INK}
          strokeWidth={4}
        />
        <circle
          cx={moonX}
          cy={moonY}
          r={winW * 0.12}
          fill="#f4df9b"
          stroke={INK}
          strokeWidth={3}
        />
        <circle
          cx={moonX + winW * 0.06}
          cy={moonY - winH * 0.05}
          r={winW * 0.1}
          fill="#f7f1df"
        />
        <g fill={YELLOW}>
          <circle cx={winX + winW * 0.2} cy={winY + winH * 0.24} r={3} />
          <circle cx={winX + winW * 0.84} cy={winY + winH * 0.7} r={3} />
          <circle cx={winX + winW * 0.33} cy={winY + winH * 0.78} r={2} />
        </g>
        <g stroke={INK} fill="none" strokeWidth={4}>
          <rect
            x={width * 0.03}
            y={groundY - 132}
            width={width * 0.3}
            height={100}
            rx={14}
            fill="#f5eee0"
          />
          <path d={`M ${width * 0.05} ${groundY - 132} V ${groundY - 190}`} />
          <path d={`M ${width * 0.05} ${groundY - 170} H ${width * 0.32}`} />
          <rect
            x={width * 0.08}
            y={groundY - 132}
            width={width * 0.11}
            height={34}
            rx={12}
            fill={PAPER}
          />
          <rect
            x={width * 0.76}
            y={groundY - 124}
            width={width * 0.14}
            height={92}
            rx={8}
            fill="#f5eee0"
          />
          <path d={`M ${width * 0.83} ${groundY - 124} V ${groundY - 176}`} />
          <path d={`M ${width * 0.78} ${groundY - 176} H ${width * 0.88}`} />
        </g>
        <g stroke="rgba(23,23,23,0.12)" strokeWidth={2}>
          <path d={`M 0 ${groundY + 28} H ${width}`} />
          <path d={`M 0 ${groundY + 58} H ${width}`} />
        </g>
      </g>
    );
  }

  if (setting === "room") {
    return (
      <g>
        <line
          x1={0}
          y1={groundY}
          x2={width}
          y2={groundY}
          stroke="rgba(23,23,23,0.25)"
          strokeWidth={4}
        />
        <g stroke={INK} fill="none" strokeWidth={4}>
          <rect
            x={width * 0.04}
            y={groundY - 130}
            width={width * 0.22}
            height={130}
            fill="#f5eee0"
          />
          <path d={`M ${width * 0.04} ${groundY - 92} H ${width * 0.26}`} />
          <rect
            x={width * 0.07}
            y={groundY - 168}
            width={width * 0.08}
            height={38}
            rx={5}
            fill={PAPER}
          />
          <path d={`M ${width * 0.75} ${groundY - 150} V ${groundY - 330}`} />
          <path
            d={`M ${width * 0.7} ${groundY - 330} H ${width * 0.8} L ${width * 0.77} ${groundY - 372} H ${width * 0.73} Z`}
            fill="#f4df9b"
          />
          <rect
            x={width * 0.1}
            y={height * 0.34}
            width={width * 0.14}
            height={height * 0.12}
            rx={4}
          />
          <path
            d={`M ${width * 0.11} ${height * 0.37} L ${width * 0.16} ${height * 0.41} L ${width * 0.23} ${height * 0.35}`}
            stroke={accent}
            opacity={0.45}
          />
        </g>
        <g stroke="rgba(23,23,23,0.12)" strokeWidth={2}>
          <path d={`M 0 ${groundY + 28} H ${width}`} />
          <path d={`M 0 ${groundY + 58} H ${width}`} />
        </g>
      </g>
    );
  }

  if (setting === "mind") {
    const cx = width * 0.5;
    const cy = groundY - height * 0.18;
    return (
      <g>
        <ellipse
          cx={cx}
          cy={cy}
          rx={width * 0.42}
          ry={height * 0.28}
          fill="none"
          stroke={accent}
          strokeWidth={3}
          opacity={0.08}
        />
        <ellipse
          cx={cx}
          cy={cy}
          rx={width * 0.32}
          ry={height * 0.2}
          fill="none"
          stroke={accent}
          strokeWidth={3}
          opacity={0.1}
        />
        <ellipse
          cx={cx}
          cy={cy}
          rx={width * 0.22}
          ry={height * 0.12}
          fill={accent}
          opacity={0.045}
        />
        <g fill={accent} opacity={0.2}>
          <circle cx={width * 0.14} cy={height * 0.35} r={5} />
          <circle cx={width * 0.86} cy={height * 0.42} r={7} />
          <circle cx={width * 0.2} cy={height * 0.56} r={3} />
          <circle cx={width * 0.78} cy={height * 0.62} r={4} />
        </g>
        <g
          fill="none"
          stroke={accent}
          strokeWidth={4}
          opacity={0.2}
          strokeLinecap="round"
        >
          <path
            d={`M ${width * 0.12} ${height * 0.45} C ${width * 0.2} ${height * 0.38}, ${width * 0.24} ${height * 0.38}, ${width * 0.3} ${height * 0.42}`}
          />
          <path
            d={`M ${width * 0.86} ${height * 0.55} C ${width * 0.78} ${height * 0.62}, ${width * 0.72} ${height * 0.62}, ${width * 0.66} ${height * 0.58}`}
          />
        </g>
        <g
          transform={`translate(${width * 0.5} ${groundY + 2}) scale(${1 + Math.sin(time * 1.5) * 0.02})`}
        >
          <line
            x1={-width * 0.48}
            y1={0}
            x2={width * 0.48}
            y2={0}
            stroke="rgba(23,23,23,0.14)"
            strokeWidth={3}
          />
        </g>
      </g>
    );
  }

  if (setting === "street") {
    return (
      <g>
        <circle
          cx={width * 0.78}
          cy={height * 0.28}
          r={width * 0.08}
          fill="#f4df9b"
          opacity={0.7}
        />
        <g fill="rgba(23,23,23,0.08)" stroke={INK} strokeWidth={3}>
          <rect
            x={width * 0.03}
            y={groundY - height * 0.22}
            width={width * 0.14}
            height={height * 0.22}
          />
          <rect
            x={width * 0.19}
            y={groundY - height * 0.3}
            width={width * 0.12}
            height={height * 0.3}
          />
          <rect
            x={width * 0.68}
            y={groundY - height * 0.25}
            width={width * 0.15}
            height={height * 0.25}
          />
          <rect
            x={width * 0.85}
            y={groundY - height * 0.18}
            width={width * 0.12}
            height={height * 0.18}
          />
        </g>
        <g stroke={INK} strokeWidth={5} fill="none">
          <path
            d={`M ${width * 0.48} ${groundY} V ${groundY - height * 0.3}`}
          />
          <path
            d={`M ${width * 0.43} ${groundY - height * 0.3} H ${width * 0.53}`}
          />
          <circle
            cx={width * 0.48}
            cy={groundY - height * 0.3}
            r={width * 0.02}
            fill="#f4df9b"
          />
        </g>
        <line
          x1={0}
          y1={groundY}
          x2={width}
          y2={groundY}
          stroke="rgba(23,23,23,0.25)"
          strokeWidth={4}
        />
      </g>
    );
  }

  return (
    <g>
      <circle
        cx={width * 0.5}
        cy={groundY - 210}
        r={250}
        fill={accent}
        opacity={0.06}
      />
    </g>
  );
};

export const StickmanScene: React.FC<StickmanSceneProps> = ({
  animation,
  captions,
  onScreenText,
  sceneIndex,
  sceneCount,
  durationInFrames,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;
  const pose = animation?.pose ?? "idle";
  const prop = animation?.prop ?? "none";
  const accent = animation?.accent ?? RED;
  const motion = animation?.motion ?? "draw";
  const setting = animation?.setting ?? "none";
  const action = animation?.action ?? inferAction(pose, prop);
  const partner = animation?.partner;
  const sceneSeconds = Math.max(0.1, durationInFrames / fps);
  const time = frame / fps;
  const progress = clamp(frame / Math.max(1, durationInFrames - 1), 0, 1);
  const entrance = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 120, mass: 0.7 },
  });
  const sceneOpacity = 1;
  const drawProgress =
    motion === "draw" && sceneIndex === 0
      ? interpolate(frame, [0, 14], [0, 1], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        })
      : 1;
  const partnerDrawProgress =
    motion === "draw" && sceneIndex === 0
      ? interpolate(frame, [8, 22], [0, 1], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        })
      : 1;
  const pop = motion === "pop" ? interpolate(entrance, [0, 1], [0.82, 1]) : 1;
  const slide = motion === "slide" ? interpolate(entrance, [0, 1], [80, 0]) : 0;
  const shake =
    action === "panic"
      ? Math.sin(time * 42) * 7
      : action === "argue"
        ? Math.sin(time * 4.8) * 3
        : 0;
  const fallbackFacing = facingFor(animation?.facing, 1);
  const fallbackBeat: Beat = {
    at: 0,
    pose,
    prop,
    characterX: animation?.characterX ?? (isPortrait ? 0.46 : 0.7),
    facing: animation?.facing,
  };
  const beat = resolveBeat(
    animation?.beats ?? [],
    fallbackBeat,
    progress,
    time,
    sceneSeconds,
    fallbackFacing,
  );
  const speech = getSpeechActingState(captions, time, sceneIndex);
  const isSpeakingNow = speech.isSpeaking;
  const isTraveling =
    Math.abs(beat.nextX - beat.x) > 0.04 &&
    beat.transition > 0.02 &&
    beat.transition < 0.98;
  let baseHeroRig = mixRig(
    rigFor(beat.pose, time, action, 0, progress),
    rigFor(beat.nextPose, time, action, 0, progress),
    beat.transition,
  );
  if (isTraveling) {
    baseHeroRig = withPace(baseHeroRig, time, 0, 8.2);
  }
  const holdingPhone = action === "scroll" || action === "check_phone";
  const heroRig: Rig = isSpeakingNow
    ? {
        ...baseHeroRig,
        headTilt:
          baseHeroRig.headTilt +
          (holdingPhone ? speech.headTiltOffset * 0.25 : speech.headTiltOffset),
        headY: baseHeroRig.headY + speech.wordPop * 4.5,
        bodyLean:
          baseHeroRig.bodyLean +
          (holdingPhone ? speech.bodyLeanOffset * 0.3 : speech.bodyLeanOffset),
        leftHand: holdingPhone
          ? baseHeroRig.leftHand
          : [
              baseHeroRig.leftHand[0] + speech.leftArmX,
              baseHeroRig.leftHand[1] + speech.leftArmY,
            ],
        rightHand: holdingPhone
          ? baseHeroRig.rightHand
          : [
              baseHeroRig.rightHand[0] + speech.rightArmX,
              baseHeroRig.rightHand[1] + speech.rightArmY,
            ],
      }
    : baseHeroRig;
  const partnerPose = partner?.pose ?? (action === "argue" ? "point" : "idle");
  const partnerAction = action === "argue" ? "argue" : "idle";
  const partnerFacing = facingFor(partner?.facing, beat.x < 0.5 ? -1 : 1);
  const partnerRig = rigFor(partnerPose, time, partnerAction, Math.PI);
  const groundY = height * (isPortrait ? 0.73 : 0.84);
  const baseScale = isPortrait ? width / 700 : height / 650;
  const heroScale = baseScale * (partner ? 0.88 : 1);
  const partnerScale = baseScale * 0.84;
  const paceShift =
    action === "pace" || action === "ruminate" || action === "loop"
      ? (progress - 0.5) * 0.1
      : 0;
  const heroX = width * clamp(beat.x + paceShift, 0.18, 0.82) + shake + slide;
  const partnerX =
    width *
    clamp(partner?.characterX ?? (beat.x < 0.5 ? 0.74 : 0.26), 0.18, 0.82);
  const heroBob =
    action === "pace" || action === "ruminate" || action === "loop"
      ? Math.abs(Math.sin(time * 6.2)) * 7
      : Math.sin(time * 3.2) * 4;
  const partnerBob = Math.sin(time * 3.2 + 1.1) * 3;
  const dropT =
    action === "drop" ? smoothstep(clamp((time - 0.8) / 1.4, 0, 1)) : 0;
  const heroHand = pointOnActor(
    heroX,
    groundY,
    heroScale,
    beat.facing,
    heroRig.rightHand,
    heroBob,
  );
  const heroHead = pointOnActor(
    heroX,
    groundY,
    heroScale,
    beat.facing,
    [0, -345],
    heroBob,
  );
  const partnerHand = pointOnActor(
    partnerX,
    groundY,
    partnerScale,
    partnerFacing,
    partnerRig.rightHand,
    partnerBob,
  );
  const partnerHead = pointOnActor(
    partnerX,
    groundY,
    partnerScale,
    partnerFacing,
    [0, -345],
    partnerBob,
  );
  const propScale = heroScale * (isPortrait ? 0.9 : 0.8);
  let propX = heroX + 190 * heroScale * beat.facing;
  let propY = groundY - 330 * heroScale;
  let propRotation = 0;
  let propOpacity = 1;

  if (prop === "phone" || prop === "money" || prop === "coffee") {
    propX = heroHand[0];
    propY = heroHand[1] - 50 * propScale;
  } else if (prop === "speech") {
    propX = partner
      ? (heroHead[0] + partnerHead[0]) / 2
      : heroX + 180 * heroScale * beat.facing;
    propY = Math.min(heroHead[1], partnerHead[1]) - 75 * propScale;
  } else if (prop === "brain") {
    propX = heroX + 180 * heroScale * beat.facing;
    propY = groundY - 390 * heroScale;
  } else if (prop === "loop") {
    propX =
      action === "drop" ? heroHand[0] : heroX + 210 * heroScale * beat.facing;
    propY =
      action === "drop"
        ? heroHand[1] - 20 * propScale
        : groundY - 335 * heroScale;
    propRotation = time * 55;
  } else if (prop === "clock") {
    propX = heroX - 210 * heroScale * beat.facing;
    propY = groundY - 480 * heroScale;
  } else if (prop === "bed") {
    propX = heroX - 180 * heroScale;
    propY = groundY - 135 * heroScale;
  } else if (prop === "mirror") {
    propX = heroX + 210 * heroScale * beat.facing;
    propY = groundY - 300 * heroScale;
  } else if (prop === "social" || prop === "heart") {
    propX = heroX;
    propY = groundY - 470 * heroScale;
  } else if (prop === "calendar") {
    propX = heroX - 200 * heroScale * beat.facing;
    propY = groundY - 300 * heroScale;
  } else if (prop === "question" || prop === "arrow") {
    propX = heroX + 190 * heroScale * beat.facing;
    propY = groundY - 430 * heroScale;
  } else if (prop === "check") {
    propX =
      action === "drop" && dropT > 0.55
        ? heroX + 175 * heroScale * beat.facing
        : heroHand[0];
    propY =
      action === "drop" && dropT > 0.55
        ? groundY - 95 * heroScale
        : heroHand[1] - 40 * propScale;
  }

  if (action === "drop") {
    propY += dropT * 300 * propScale;
    propRotation += dropT * 90;
    propOpacity = 1 - dropT * 0.92;
  }

  const partnerProp =
    partner?.prop && partner.prop !== "none" ? partner.prop : "none";
  const partnerPropScale = partnerScale * 0.7;
  const partnerPropX =
    partnerProp === "phone"
      ? partnerHand[0]
      : partnerX + 120 * partnerScale * partnerFacing;
  const partnerPropY =
    partnerProp === "phone"
      ? partnerHand[1] - 35 * partnerPropScale
      : groundY - 300 * partnerScale;
  const partnerOpacity =
    (partner?.variant === "ghost" ? 0.64 : 0.95) *
    (action === "loop"
      ? 1 - smoothstep(clamp((progress - 0.55) / 0.35, 0, 1))
      : 1);

  const text = (onScreenText || "").trim();
  const words = text.split(/\s+/).filter(Boolean);
  const fontSize = isPortrait
    ? Math.min(112, (width * 0.84) / Math.max(10, text.length * 0.44))
    : Math.min(92, (width * 0.48) / Math.max(10, text.length * 0.44));
  const titleTop = isPortrait ? 190 : 80;
  const titleWidth = isPortrait ? "86%" : "52%";
  const titleAlign = isPortrait ? "center" : "left";
  const titleLeft = isPortrait ? "6%" : "6%";
  const activeCamera = beat.current.camera ?? animation?.camera ?? "wide";
  const beatPop =
    beat.transition > 0 && beat.transition < 1
      ? Math.sin(beat.transition * Math.PI) * 0.032
      : 0;
  let camera = 1 + Math.sin(time * 0.7) * 0.012 + beatPop;
  let cameraX = Math.sin(time * 0.36) * 7;
  let cameraY = 0;
  if (activeCamera === "push_in") {
    camera = 1.0 + progress * 0.14 + beatPop;
    cameraX = Math.sin(time * 0.6) * 5;
  } else if (activeCamera === "punch_in") {
    const punchEase = smoothstep(clamp(progress / 0.18, 0, 1));
    camera = 1.0 + punchEase * 0.18 + beatPop;
    cameraX = (0.5 - beat.x) * width * 0.14 * punchEase;
    cameraY = 26 * punchEase;
  } else if (activeCamera === "close_up") {
    camera = 1.2 + Math.sin(time * 0.9) * 0.015 + beatPop;
    cameraX = (0.5 - beat.x) * width * 0.18;
    cameraY = 42;
  } else if (activeCamera === "shake") {
    camera = 1.08 + progress * 0.08 + beatPop;
    cameraX = Math.sin(time * 34) * 7 + Math.cos(time * 21) * 3;
    cameraY = Math.cos(time * 29) * 4;
  }
  const gridId = `stickman-grid-${sceneIndex}`;
  const cameraTransform = `translate(${width / 2 + cameraX} ${height * 0.54 + cameraY}) scale(${camera}) translate(${-width / 2} ${-height * 0.54})`;

  return (
    <AbsoluteFill style={{ backgroundColor: PAPER }}>
      <svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${width} ${height}`}
        style={{ position: "absolute", inset: 0 }}
      >
        <defs>
          <pattern
            id={gridId}
            width={64}
            height={64}
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 64 0 L 0 0 0 64"
              fill="none"
              stroke="rgba(76,90,105,0.08)"
              strokeWidth={1}
            />
          </pattern>
        </defs>

        <rect width={width} height={height} fill={PAPER} />
        <rect width={width} height={height} fill={`url(#${gridId})`} />

        <g opacity={sceneOpacity} transform={cameraTransform}>
          <Backdrop
            setting={setting}
            width={width}
            height={height}
            groundY={groundY}
            accent={accent}
            time={time}
          />

          {action === "argue" && partner && (
            <g
              stroke={accent}
              strokeWidth={5}
              strokeLinecap="round"
              fill="none"
              opacity={0.55}
            >
              <path
                d={`M ${(heroX + partnerX) / 2 - 16} ${groundY - 330 * heroScale} l 28 -18 l -22 -12 l 28 -18`}
              />
            </g>
          )}

          <StickActor
            x={heroX}
            groundY={groundY}
            scale={heroScale * pop}
            facing={beat.facing}
            rig={heroRig}
            pose={beat.pose}
            action={action}
            drawProgress={drawProgress}
            opacity={1}
            variant="solid"
            time={time}
            bob={heroBob + (isSpeakingNow ? speech.wordPop * 8 : 0) + (isTraveling ? Math.abs(Math.sin(time * 8.2)) * 9 : 0)}
            speaking={isSpeakingNow}
            viseme={speech.viseme}
            mouthOpen={speech.mouthOpen}
            browLift={speech.browLift}
            eyeShiftX={speech.eyeShiftX}
          />

          {holdingPhone && progress >= 0.18 && progress < 0.62 && (
            <polygon
              points={`${propX},${propY} ${heroX - 45 * heroScale},${groundY - 410 * heroScale} ${heroX + 65 * heroScale},${groundY - 300 * heroScale}`}
              fill="#38bdf8"
              opacity={0.13 + speech.wordPop * 0.05}
            />
          )}

          {isSpeakingNow && speech.wordPop > 0.55 && (
            <g
              stroke={accent}
              strokeWidth={5}
              strokeLinecap="round"
              opacity={speech.wordPop * 0.8}
              transform={`translate(${heroX + 90 * heroScale * beat.facing} ${groundY - 400 * heroScale})`}
            >
              <line x1={0} y1={-16} x2={20 * beat.facing} y2={-28} />
              <line x1={6 * beat.facing} y1={2} x2={30 * beat.facing} y2={2} />
              <line x1={0} y1={20} x2={20 * beat.facing} y2={32} />
            </g>
          )}

          {partner && (
            <StickActor
              x={partnerX}
              groundY={groundY}
              scale={partnerScale * pop}
              facing={partnerFacing}
              rig={partnerRig}
              pose={partnerPose}
              action={partnerAction}
              drawProgress={partnerDrawProgress}
              opacity={partnerOpacity}
              variant={partner.variant ?? "ghost"}
              time={time}
              bob={partnerBob}
            />
          )}

          {partner?.label && (
            <text
              x={partnerX}
              y={groundY - 575 * partnerScale}
              textAnchor="middle"
              fontFamily={fontFamily}
              fontSize={26}
              fontWeight={700}
              letterSpacing={4}
              fill="rgba(23,23,23,0.42)"
              opacity={partnerOpacity}
            >
              {partner.label}
            </text>
          )}

          <Prop
            prop={prop}
            accent={accent}
            x={propX}
            y={propY}
            scale={propScale * pop}
            drawProgress={drawProgress}
            rotation={propRotation}
            opacity={propOpacity}
            time={time}
          />

          {partnerProp !== "none" && (
            <Prop
              prop={partnerProp}
              accent={partner?.accent ?? accent}
              x={partnerPropX}
              y={partnerPropY}
              scale={partnerPropScale * pop}
              drawProgress={partnerDrawProgress}
              rotation={0}
              opacity={partnerOpacity}
              time={time}
            />
          )}

          {action === "drop" && dropT > 0.58 && (
            <g
              opacity={smoothstep(clamp((dropT - 0.58) / 0.3, 0, 1))}
              transform={`translate(${heroX + 180 * heroScale * beat.facing} ${groundY - 95 * heroScale}) scale(${heroScale * 0.85})`}
            >
              <circle cx={0} cy={0} r={62} fill={GREEN} opacity={0.08} />
              <path
                d="M -50 0 L -14 36 L 58 -52"
                fill="none"
                stroke={GREEN}
                strokeWidth={12}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          )}

          {action === "celebrate" && (
            <g fill={accent} opacity={0.8}>
              <rect
                x={heroX - 190 * heroScale}
                y={groundY - 480 * heroScale}
                width={10}
                height={18}
                transform={`rotate(-24 ${heroX} ${groundY})`}
              />
              <rect
                x={heroX + 170 * heroScale}
                y={groundY - 510 * heroScale}
                width={10}
                height={18}
                transform={`rotate(32 ${heroX} ${groundY})`}
              />
              <rect
                x={heroX - 70 * heroScale}
                y={groundY - 560 * heroScale}
                width={8}
                height={14}
                transform={`rotate(12 ${heroX} ${groundY})`}
              />
            </g>
          )}
        </g>
      </svg>

      <div
        style={{
          position: "absolute",
          top: titleTop,
          left: titleLeft,
          width: titleWidth,
          textAlign: titleAlign as "left" | "center",
          opacity: sceneOpacity,
          transform: `translateY(${(1 - entrance) * 24}px)`,
        }}
      >
        <div
          style={{
            fontFamily,
            fontSize: isPortrait ? 28 : 22,
            fontWeight: 700,
            letterSpacing: 5,
            color: accent,
            textTransform: "uppercase",
            marginBottom: 10,
          }}
        >
          {`PSYCHOLOGY / ${String(sceneIndex + 1).padStart(2, "0")}${sceneIndex === sceneCount - 1 ? "  ↻" : ""}`}
        </div>
        <div
          style={{
            fontFamily,
            fontSize,
            lineHeight: 0.88,
            fontWeight: 900,
            color: INK,
            textTransform: "uppercase",
            letterSpacing: -1,
          }}
        >
          {words.map((word, index) => {
            const wordEntrance = spring({
              frame: Math.max(0, frame - index * 2),
              fps,
              config: { damping: 16, stiffness: 150, mass: 0.55 },
            });
            return (
              <span
                key={`${word}-${index}`}
                style={{
                  display: "inline-block",
                  marginRight: "0.22em",
                  color:
                    index === words.length - 1 && words.length > 1
                      ? accent
                      : INK,
                  opacity: clamp(0.25 + wordEntrance * 0.75, 0, 1),
                  transform: `translateY(${(1 - wordEntrance) * 18}px)`,
                }}
              >
                {word}
              </span>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};
