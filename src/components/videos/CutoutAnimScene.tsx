import React from "react";
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { loadFont } from "@remotion/google-fonts/BarlowCondensed";
import type { Caption, CutoutDirection } from "../../types/shorts";
import { getSpeechActingState } from "./actingMotion";

const { fontFamily } = loadFont();

type CutoutAnimSceneProps = {
  direction?: CutoutDirection;
  captions?: Caption[];
  onScreenText?: string;
  sceneIndex: number;
  durationInFrames: number;
};

export const CutoutAnimScene: React.FC<CutoutAnimSceneProps> = ({
  direction,
  captions,
  onScreenText,
  sceneIndex,
  durationInFrames,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;
  const progress = Math.min(1, frame / Math.max(1, durationInFrames - 1));

  let expr = direction?.expr ?? "talking";
  let pose = direction?.pose ?? "explain";
  let prop = direction?.prop ?? "none";
  const bg = direction?.bgColor ?? "#ffffff";
  let accent = direction?.accentColor ?? "#facc15";

  if (direction?.beats && direction.beats.length > 0) {
    const sorted = [...direction.beats].sort((a, b) => a.at - b.at);
    for (const beat of sorted) {
      if (progress >= beat.at) {
        if (beat.expr) expr = beat.expr;
        if (beat.pose) pose = beat.pose;
        if (beat.prop) prop = beat.prop;
        if (beat.accentColor) accent = beat.accentColor;
      }
    }
  }

  const pop = spring({
    frame,
    fps,
    config: { damping: 11, stiffness: 240, mass: 0.55 },
  });
  const scaleX = interpolate(pop, [0, 0.6, 1], [0.88, 1.04, 1]);
  const scaleY = interpolate(pop, [0, 0.6, 1], [1.1, 0.97, 1]);

  const time = frame / fps;
  const speech = getSpeechActingState(captions, time, sceneIndex);
  const isSpeakingNow = speech.isSpeaking;
  const step = Math.floor(frame / 4);
  const boilX = ((step * 17 + sceneIndex * 7) % 3) - 1;
  const boilY = ((step * 23 + sceneIndex * 11) % 3) - 1;
  const blink = (time + sceneIndex * 0.7) % 2.9 > 2.78;
  const breathY = Math.sin(time * 2.2 + sceneIndex) * 2.5;
  const speechBounce = isSpeakingNow ? speech.wordPop * 14 : 0;
  const bodyLean = speech.bodyLeanOffset * 0.85;
  const squashX = 1 + (isSpeakingNow ? speech.wordPop * 0.032 : 0);
  const squashY = 1 - (isSpeakingNow ? speech.wordPop * 0.028 : 0);
  const isPhonePose = pose === "phone" || pose === "phone_lookup";
  const lookingDownAtPhone =
    (pose === "phone" && progress >= 0.14) ||
    (pose === "phone_lookup" && progress >= 0.14 && progress < 0.54);
  const headBob =
    (lookingDownAtPhone ? 24 : 0) +
    speech.headNodOffset * 1.4 -
    speechBounce * 0.45;
  const headTilt =
    (lookingDownAtPhone ? 10 : pose === "think" ? -8 : 0) +
    speech.headTiltOffset * (expr === "panic" ? 1.15 : 0.85);
  const leftArmDX = speech.leftArmX * 1.4;
  const leftArmDY = speech.leftArmY * 1.4;
  const rightArmDX = speech.rightArmX * 1.4;
  const rightArmDY = speech.rightArmY * 1.4;
  const eyeLookX = lookingDownAtPhone ? 0 : speech.eyeShiftX * 1.1;
  const eyeLookY = lookingDownAtPhone ? 16 : 0;
  const zoom = interpolate(
    frame,
    [0, Math.max(1, durationInFrames - 1)],
    [1, 1.1],
    { extrapolateRight: "clamp" },
  ) + (isSpeakingNow ? speech.wordPop * 0.018 : 0);
  const stagePanX = interpolate(
    frame,
    [0, Math.max(1, durationInFrames - 1)],
    sceneIndex % 2 === 0 ? [-14, 14] : [14, -14],
    { extrapolateRight: "clamp" },
  );

  const title = (onScreenText ?? "").trim();

  return (
    <AbsoluteFill style={{ backgroundColor: bg }}>
      {title && (
        <div
          style={{
            position: "absolute",
            top: isPortrait ? 145 : 44,
            left: "7%",
            width: "86%",
            textAlign: "center",
            zIndex: 2,
          }}
        >
          <span
            style={{
              fontFamily,
              fontWeight: 900,
              fontSize: isPortrait ? 78 : 58,
              color: "#111111",
              textTransform: "uppercase",
              borderBottom: `7px solid ${accent}`,
              paddingBottom: 6,
            }}
          >
            {title}
          </span>
        </div>
      )}

      <svg
        viewBox="0 0 800 900"
        style={{
          position: "absolute",
          top: isPortrait ? 260 : 90,
          left: isPortrait ? "5%" : "22%",
          width: isPortrait ? "90%" : "56%",
          height: isPortrait ? 1120 : 780,
          transform: `translate(${stagePanX + boilX}px, ${boilY}px) scale(${scaleX * zoom}, ${scaleY * zoom})`,
        }}
      >
        {isSpeakingNow && speech.wordPop > 0.45 && (
          <g stroke={accent} strokeWidth="9" strokeLinecap="round" opacity={speech.wordPop * 0.65}>
            <line x1="120" y1="220" x2="175" y2="250" />
            <line x1="680" y1="220" x2="625" y2="250" />
            <line x1="100" y1="360" x2="165" y2="365" />
            <line x1="700" y1="360" x2="635" y2="365" />
          </g>
        )}
        <ellipse cx="400" cy="790" rx="190" ry="26" fill="rgba(0,0,0,0.12)" />

        <g
          transform={`translate(400, ${760 + breathY - speechBounce}) rotate(${bodyLean}) scale(${squashX}, ${squashY}) translate(-400, -760)`}
        >
        <path
          d="M 310 470 Q 400 440 490 470 L 520 755 Q 400 775 280 755 Z"
          fill={accent}
          stroke="#111111"
          strokeWidth="12"
          strokeLinejoin="round"
        />

        <path
          d={
            pose === "panic"
              ? `M 310 510 Q ${210 + leftArmDX * 0.4} ${420 + leftArmDY * 0.6} ${230 + leftArmDX} ${310 + leftArmDY}`
              : isPhonePose
                ? `M 310 525 Q 290 615 352 ${572 - speech.wordPop * 12}`
                : pose === "shrug"
                  ? `M 310 515 Q 225 ${560 + leftArmDY * 0.4} ${205 + leftArmDX * 0.5} ${475 + leftArmDY * 0.6}`
              : pose === "crossed"
                ? "M 310 520 Q 340 610 445 590"
                : `M 310 515 Q ${235 + leftArmDX * 0.4} ${585 + leftArmDY * 0.5} ${270 + leftArmDX * 0.8} ${640 + leftArmDY}`
          }
          fill="none"
          stroke="#111111"
          strokeWidth="14"
          strokeLinecap="round"
        />

        <path
          d={
            pose === "point"
              ? `M 490 510 Q ${595 + rightArmDX * 0.4} ${465 + rightArmDY * 0.5} ${675 + rightArmDX * 0.8} ${430 + rightArmDY * 0.8}`
              : pose === "panic"
                ? `M 490 510 Q ${590 + rightArmDX * 0.4} ${420 + rightArmDY * 0.6} ${570 + rightArmDX} ${310 + rightArmDY}`
                : isPhonePose
                  ? "M 490 525 Q 515 615 446 575"
                  : pose === "think"
                    ? "M 490 520 Q 555 495 456 420"
                    : pose === "facepalm"
                      ? "M 490 510 Q 555 410 432 308"
                      : pose === "shrug"
                        ? `M 490 515 Q 575 ${560 + rightArmDY * 0.4} ${595 + rightArmDX * 0.5} ${475 + rightArmDY * 0.6}`
                : pose === "crossed"
                  ? "M 490 520 Q 460 610 355 590"
                  : `M 490 515 Q ${570 + rightArmDX * 0.4} ${545 + rightArmDY * 0.5} ${615 + rightArmDX * 0.8} ${480 + rightArmDY}`
          }
          fill="none"
          stroke="#111111"
          strokeWidth="14"
          strokeLinecap="round"
        />

        {isPhonePose && (
          <g transform={`translate(400, ${558 + Math.sin(time * 5) * 4})`}>
            <ellipse
              cx="0"
              cy="0"
              rx="86"
              ry="104"
              fill="#38bdf8"
              opacity={0.18 + Math.sin(time * 6) * 0.05}
            />
            <rect
              x="-44"
              y="-72"
              width="88"
              height="144"
              rx="16"
              fill="#0f172a"
              stroke="#111111"
              strokeWidth="8"
            />
            <rect x="-35" y="-58" width="70" height="108" rx="8" fill="#1e293b" />
            <rect
              x="-28"
              y={-46 + ((time * 22) % 16)}
              width="38"
              height="13"
              rx="6"
              fill="#38bdf8"
            />
            <rect
              x="-10"
              y={-22 + ((time * 22) % 16)}
              width="38"
              height="13"
              rx="6"
              fill="#ef4444"
            />
            <rect
              x="-28"
              y={2 + ((time * 22) % 16)}
              width="28"
              height="11"
              rx="5"
              fill="#94a3b8"
            />
            <circle
              cx="26"
              cy="-60"
              r="10"
              fill="#ef4444"
              opacity={0.7 + Math.sin(time * 9) * 0.3}
            />
          </g>
        )}

        <g transform={`translate(400, ${320 + headBob}) rotate(${headTilt})`}>
          <ellipse
            cx="0"
            cy="0"
            rx="125"
            ry="132"
            fill="#ffffff"
            stroke="#111111"
            strokeWidth="12"
          />

          {blink ? (
            <>
              <line
                x1="-58"
                y1="-15"
                x2="-22"
                y2="-15"
                stroke="#111"
                strokeWidth="9"
                strokeLinecap="round"
              />
              <line
                x1="22"
                y1="-15"
                x2="58"
                y2="-15"
                stroke="#111"
                strokeWidth="9"
                strokeLinecap="round"
              />
            </>
          ) : expr === "panic" || expr === "shocked" ? (
            <>
              <circle
                cx="-40"
                cy="-16"
                r="24"
                fill="#fff"
                stroke="#111"
                strokeWidth="8"
              />
              <circle cx={-40 + eyeLookX} cy={-16 + eyeLookY * 0.4} r="7" fill="#111" />
              <circle
                cx="40"
                cy="-16"
                r="24"
                fill="#fff"
                stroke="#111"
                strokeWidth="8"
              />
              <circle cx={40 + eyeLookX} cy={-16 + eyeLookY * 0.4} r="7" fill="#111" />
            </>
          ) : (
            <>
              <circle cx={-40 + eyeLookX} cy={-16 + eyeLookY} r="13" fill="#111" />
              <circle cx={40 + eyeLookX} cy={-16 + eyeLookY} r="13" fill="#111" />
            </>
          )}

          {expr === "angry" ? (
            <>
              <line
                x1="-68"
                y1="-55"
                x2="-18"
                y2="-38"
                stroke="#111"
                strokeWidth="10"
                strokeLinecap="round"
              />
              <line
                x1="68"
                y1="-55"
                x2="18"
                y2="-38"
                stroke="#111"
                strokeWidth="10"
                strokeLinecap="round"
              />
            </>
          ) : expr === "smug" ? (
            <>
              <line
                x1="-65"
                y1="-48"
                x2="-20"
                y2="-48"
                stroke="#111"
                strokeWidth="9"
                strokeLinecap="round"
              />
              <path
                d="M 18 -44 Q 42 -66 66 -46"
                fill="none"
                stroke="#111"
                strokeWidth="9"
                strokeLinecap="round"
              />
            </>
          ) : (
            <>
              <path
                d="M -62 -52 Q -40 -64 -18 -52"
                fill="none"
                stroke="#111"
                strokeWidth="8"
                strokeLinecap="round"
              />
              <path
                d="M 18 -52 Q 40 -64 62 -52"
                fill="none"
                stroke="#111"
                strokeWidth="8"
                strokeLinecap="round"
              />
            </>
          )}

          {isSpeakingNow ? (
            speech.viseme === "closed" ? (
              <path
                d="M -30 48 Q 0 56 30 48"
                fill="none"
                stroke="#111"
                strokeWidth="10"
                strokeLinecap="round"
              />
            ) : speech.viseme === "narrow" ? (
              <ellipse
                cx="0"
                cy="52"
                rx={28}
                ry={9 + speech.mouthOpen * 12}
                fill="#111"
              />
            ) : speech.viseme === "wide" ? (
              <path
                d={`M -36 40 Q 0 ${78 + speech.mouthOpen * 20} 36 40 Z`}
                fill="#111"
              />
            ) : speech.viseme === "round" ? (
              <ellipse
                cx="0"
                cy="52"
                rx={16 + speech.mouthOpen * 5}
                ry={20 + speech.mouthOpen * 14}
                fill="#111"
              />
            ) : (
              <ellipse
                cx="0"
                cy="52"
                rx={22}
                ry={13 + speech.mouthOpen * 11}
                fill="#111"
              />
            )
          ) : expr === "panic" || expr === "shocked" ? (
            <ellipse cx="0" cy="52" rx="28" ry="38" fill="#111" />
          ) : expr === "smug" ? (
            <path
              d="M -32 48 Q 8 64 42 36"
              fill="none"
              stroke="#111"
              strokeWidth="10"
              strokeLinecap="round"
            />
          ) : (
            <line
              x1="-30"
              y1="50"
              x2="30"
              y2="50"
              stroke="#111"
              strokeWidth="10"
              strokeLinecap="round"
            />
          )}

          {expr === "panic" && (
            <path
              d="M 105 -55 Q 130 -18 105 -5 Q 80 -18 105 -55 Z"
              fill="#38bdf8"
              stroke="#111"
              strokeWidth="6"
            />
          )}
        </g>
        </g>

        {prop === "clock" && (
          <g transform={`translate(630, ${220 + Math.sin(time * 18) * 6})`}>
            <circle
              cx="0"
              cy="0"
              r="68"
              fill="#ef4444"
              stroke="#111"
              strokeWidth="10"
            />
            <circle
              cx="0"
              cy="0"
              r="50"
              fill="#fff"
              stroke="#111"
              strokeWidth="6"
            />
            <line
              x1="0"
              y1="0"
              x2="0"
              y2="-30"
              stroke="#111"
              strokeWidth="8"
              strokeLinecap="round"
            />
            <line
              x1="0"
              y1="0"
              x2="24"
              y2="12"
              stroke="#111"
              strokeWidth="8"
              strokeLinecap="round"
            />
          </g>
        )}
        {prop === "trophy" && (
          <g transform={`translate(640, ${320 + Math.sin(time * 6) * 8})`}>
            <path
              d="M -45 -45 L 45 -45 L 30 15 Q 0 35 -30 15 Z"
              fill="#facc15"
              stroke="#111"
              strokeWidth="9"
            />
            <rect
              x="-12"
              y="20"
              width="24"
              height="32"
              fill="#facc15"
              stroke="#111"
              strokeWidth="8"
            />
            <rect x="-36" y="52" width="72" height="18" fill="#111" />
          </g>
        )}
        {prop === "phone" && !isPhonePose && (
          <g transform={`translate(645, ${270 + Math.sin(time * 9) * 8}) rotate(${Math.sin(time * 5) * 6})`}>
            <rect x="-38" y="-64" width="76" height="128" rx="14" fill="#0f172a" stroke="#111" strokeWidth="8" />
            <rect x="-30" y="-52" width="60" height="94" rx="6" fill="#38bdf8" />
            <circle cx="26" cy="-54" r="11" fill="#ef4444" />
          </g>
        )}
        {prop === "brain" && (
          <g transform={`translate(635, ${240 + Math.sin(time * 7) * 8}) scale(${1 + Math.sin(time * 8) * 0.05})`}>
            <circle cx="-18" cy="-8" r="36" fill="#f472b6" stroke="#111" strokeWidth="8" />
            <circle cx="18" cy="-8" r="36" fill="#f472b6" stroke="#111" strokeWidth="8" />
            <circle cx="-14" cy="20" r="28" fill="#f472b6" stroke="#111" strokeWidth="8" />
            <circle cx="14" cy="20" r="28" fill="#f472b6" stroke="#111" strokeWidth="8" />
          </g>
        )}
        {prop === "heart" && (
          <g transform={`translate(640, ${250 + Math.sin(time * 6) * 8}) scale(${1 + Math.sin(time * 10) * 0.07})`}>
            <path
              d="M 0 38 C -56 2, -52 -52, -16 -46 C 0 -43, 0 -28, 0 -22 C 0 -28, 0 -43, 16 -46 C 52 -52, 56 2, 0 38 Z"
              fill="#ef4444"
              stroke="#111"
              strokeWidth="8"
            />
          </g>
        )}
        {prop === "speech" && (
          <g transform={`translate(635, ${235 + Math.sin(time * 7) * 7})`}>
            <rect x="-56" y="-42" width="112" height="72" rx="18" fill="#fff" stroke="#111" strokeWidth="8" />
            <circle cx="-24" cy="-6" r="8" fill="#111" opacity={0.4 + Math.abs(Math.sin(time * 8)) * 0.6} />
            <circle cx="0" cy="-6" r="8" fill="#111" opacity={0.4 + Math.abs(Math.sin(time * 8 + 1.2)) * 0.6} />
            <circle cx="24" cy="-6" r="8" fill="#111" opacity={0.4 + Math.abs(Math.sin(time * 8 + 2.4)) * 0.6} />
          </g>
        )}
      </svg>
    </AbsoluteFill>
  );
};
