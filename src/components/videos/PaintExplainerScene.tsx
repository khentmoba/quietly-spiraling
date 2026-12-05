import {
  AbsoluteFill,
  Img,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { loadFont } from "@remotion/google-fonts/BarlowCondensed";
import type { Caption } from "../../types/shorts";
import { getSpeechActingState } from "./actingMotion";

const { fontFamily } = loadFont();

type PaintExplainerSceneProps = {
  imageUrl?: string;
  captions?: Caption[];
  onScreenText?: string;
  sceneIndex: number;
  durationInFrames: number;
};

export const PaintExplainerScene: React.FC<PaintExplainerSceneProps> = ({
  imageUrl,
  captions,
  onScreenText,
  sceneIndex,
  durationInFrames,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;
  const time = frame / fps;
  const speech = getSpeechActingState(captions, time, sceneIndex);
  const isSpeakingNow = speech.isSpeaking;
  const blink = (time + sceneIndex * 0.9) % 3.1 > 2.96;

  const pop = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 220, mass: 0.6 },
  });
  const popScale = interpolate(pop, [0, 1], [0.91, 1]);
  const popTilt = interpolate(
    pop,
    [0, 1],
    [sceneIndex % 2 === 0 ? -1.8 : 1.8, 0],
  );

  const progress = Math.min(1, frame / Math.max(1, durationInFrames - 1));
  const speechPunch = isSpeakingNow ? speech.wordPop * 0.032 : 0;
  const driftScale = interpolate(progress, [0, 1], [1.0, 1.14]) + speechPunch;
  const driftX = interpolate(
    progress,
    [0, 1],
    sceneIndex % 2 === 0 ? [-28, 22] : [28, -22],
  );
  const driftY = interpolate(progress, [0, 1], [10, -14]);
  const calloutDraw = Math.min(1, Math.max(0, (progress - 0.18) / 0.25));

  const boilStep = Math.floor(frame / 4);
  const boilX = ((boilStep * 17 + sceneIndex * 7) % 5) - 2;
  const boilY = ((boilStep * 29 + sceneIndex * 11) % 5) - 2;
  const boilRot = (((boilStep * 13 + sceneIndex * 5) % 3) - 1) * 0.55;

  const hostBounce = isSpeakingNow ? speech.wordPop * 13 : 0;
  const hostTilt = speech.headTiltOffset * 0.9;
  const hostArmDX = speech.leftArmX * 0.65;
  const hostArmDY = speech.leftArmY * 0.75;

  const title = (onScreenText ?? "").trim();
  const isPhoneCue = /phone|text|read|reply|typing|screen|chat|dm|message|ghost|seen|screenshot/i.test(
    `${title} ${(captions ?? []).map((c) => c.text).join(" ")}`,
  );
  const hostLookingDown = isPhoneCue && progress >= 0.12 && progress < 0.55;

  return (
    <AbsoluteFill style={{ backgroundColor: "#ffffff" }}>
      {title && (
        <div
          style={{
            position: "absolute",
            top: isPortrait ? 155 : 54,
            left: "7%",
            width: "86%",
            textAlign: "center",
            zIndex: 2,
            transform: `scale(${interpolate(pop, [0, 1], [0.94, 1])})`,
          }}
        >
          <span
            style={{
              fontFamily,
              fontWeight: 900,
              fontSize: isPortrait ? 78 : 62,
              letterSpacing: "0.02em",
              color: "#111111",
              textTransform: "uppercase",
              lineHeight: 1.02,
              display: "inline-block",
              borderBottom: "7px solid #facc15",
              paddingBottom: 6,
            }}
          >
            {title}
          </span>
        </div>
      )}

      {imageUrl && (
        <div
          style={{
            position: "absolute",
            top: isPortrait ? (title ? 275 : 185) : 130,
            left: isPortrait ? "5%" : "18%",
            width: isPortrait ? "90%" : "64%",
            height: isPortrait ? (title ? 1140 : 1240) : 760,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            overflow: "hidden",
          }}
        >
          <Img
            src={imageUrl}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "contain",
              transform: `translate(${driftX + boilX}px, ${driftY + boilY}px) scale(${popScale * driftScale}) rotate(${popTilt + boilRot}deg)`,
            }}
          />
          <svg
            viewBox="0 0 1000 1000"
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              pointerEvents: "none",
            }}
          >
            <ellipse
              cx={sceneIndex % 2 === 0 ? 480 : 520}
              cy="470"
              rx="240"
              ry="200"
              fill="none"
              stroke="#e5523d"
              strokeWidth="10"
              strokeLinecap="round"
              pathLength={1}
              strokeDasharray="1"
              strokeDashoffset={1 - calloutDraw}
              opacity={calloutDraw > 0 ? 0.55 : 0}
            />
            {progress > 0.45 && (
              <path
                d={sceneIndex % 2 === 0 ? "M 140 240 Q 250 280 320 350 M 292 346 L 324 352 L 312 318" : "M 860 240 Q 750 280 680 350 M 708 346 L 676 352 L 688 318"}
                fill="none"
                stroke="#facc15"
                strokeWidth="12"
                strokeLinecap="round"
                strokeLinejoin="round"
                pathLength={1}
                strokeDasharray="1"
                strokeDashoffset={1 - Math.min(1, (progress - 0.45) / 0.22)}
              />
            )}
          </svg>
        </div>
      )}

      <svg
        viewBox="0 0 260 280"
        style={{
          position: "absolute",
          right: isPortrait ? 36 : 48,
          bottom: isPortrait ? 450 : 96,
          width: isPortrait ? 250 : 210,
          height: isPortrait ? 270 : 226,
          zIndex: 3,
          transform: `translate(${boilX}px, ${-hostBounce + boilY}px) scale(${popScale})`,
          filter: "drop-shadow(0px 6px 0px rgba(0,0,0,0.12))",
        }}
      >
        <ellipse cx="130" cy="258" rx="68" ry="12" fill="rgba(0,0,0,0.12)" />
        <g transform={`translate(130, 240) rotate(${hostTilt * 0.45}) translate(-130, -240)`}>
          <path
            d="M 88 158 Q 130 142 172 158 L 184 248 Q 130 258 76 248 Z"
            fill="#facc15"
            stroke="#111111"
            strokeWidth="8"
            strokeLinejoin="round"
          />
          <path
            d={
              isPhoneCue
                ? `M 90 178 Q 62 184 52 ${148 - speech.wordPop * 10}`
                : `M 90 178 Q ${48 + hostArmDX * 0.5} ${146 + hostArmDY * 0.6} ${30 + hostArmDX} ${98 + hostArmDY}`
            }
            fill="none"
            stroke="#111111"
            strokeWidth="9"
            strokeLinecap="round"
          />
          {isPhoneCue && (
            <g transform={`translate(42, ${142 - speech.wordPop * 4}) rotate(-10)`}>
              <rect x="-18" y="-30" width="36" height="58" rx="7" fill="#0f172a" stroke="#111111" strokeWidth="5" />
              <rect x="-13" y="-23" width="26" height="42" rx="3" fill="#38bdf8" />
              <circle cx="11" cy="-24" r="5" fill="#e5523d" />
            </g>
          )}
          <path
            d={`M 170 178 Q ${204 + speech.rightArmX * 0.35} ${196 + speech.rightArmY * 0.4} ${214 + speech.rightArmX * 0.5} ${224 + speech.rightArmY * 0.5}`}
            fill="none"
            stroke="#111111"
            strokeWidth="9"
            strokeLinecap="round"
          />
          <g transform={`translate(130, ${92 + (hostLookingDown ? 8 : 0)}) rotate(${hostTilt + (hostLookingDown ? -12 : 0)})`}>
            <circle
              cx="0"
              cy="0"
              r="54"
              fill="#ffffff"
              stroke="#111111"
              strokeWidth="8"
            />
            {blink ? (
              <>
                <line x1="-26" y1="-8" x2="-10" y2="-8" stroke="#111" strokeWidth="6" strokeLinecap="round" />
                <line x1="10" y1="-8" x2="26" y2="-8" stroke="#111" strokeWidth="6" strokeLinecap="round" />
              </>
            ) : (
              <>
                <circle cx={hostLookingDown ? -24 : -18} cy={hostLookingDown ? 2 : -8} r="6" fill="#111111" />
                <circle cx={hostLookingDown ? 12 : 18} cy={hostLookingDown ? 2 : -8} r="6" fill="#111111" />
              </>
            )}
            <path
              d="M -28 -24 Q -18 -30 -8 -24"
              fill="none"
              stroke="#111111"
              strokeWidth="5"
              strokeLinecap="round"
              transform={`translate(0 ${isSpeakingNow ? -speech.browLift : 0})`}
            />
            <path
              d="M 8 -24 Q 18 -30 28 -24"
              fill="none"
              stroke="#111111"
              strokeWidth="5"
              strokeLinecap="round"
              transform={`translate(0 ${isSpeakingNow ? -speech.browLift : 0})`}
            />
            {isSpeakingNow ? (
              speech.viseme === "closed" ? (
                <path d="M -16 18 Q 0 24 16 18" fill="none" stroke="#111111" strokeWidth="6" strokeLinecap="round" />
              ) : speech.viseme === "narrow" ? (
                <ellipse cx="0" cy="20" rx={15} ry={5 + speech.mouthOpen * 5} fill="#111111" />
              ) : speech.viseme === "wide" ? (
                <path d={`M -18 14 Q 0 ${34 + speech.mouthOpen * 10} 18 14 Z`} fill="#111111" />
              ) : speech.viseme === "round" ? (
                <ellipse cx="0" cy="20" rx={8 + speech.mouthOpen * 3} ry={11 + speech.mouthOpen * 5} fill="#111111" />
              ) : (
                <ellipse cx="0" cy="20" rx={11} ry={7 + speech.mouthOpen * 5} fill="#111111" />
              )
            ) : (
              <path d="M -16 18 Q 0 26 16 18" fill="none" stroke="#111111" strokeWidth="6" strokeLinecap="round" />
            )}
          </g>
          {isSpeakingNow && speech.wordPop > 0.45 && (
            <g stroke="#e5523d" strokeWidth="5" strokeLinecap="round" opacity={speech.wordPop * 0.9}>
              <line x1="204" y1="54" x2="224" y2="42" />
              <line x1="210" y1="74" x2="234" y2="74" />
              <line x1="204" y1="94" x2="224" y2="106" />
            </g>
          )}
        </g>
      </svg>
    </AbsoluteFill>
  );
};
