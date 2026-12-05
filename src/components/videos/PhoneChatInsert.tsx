import React from "react";
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { loadFont } from "@remotion/google-fonts/BarlowCondensed";
import type { PhoneChatDirection } from "../../types/shorts";

const { fontFamily: displayFont } = loadFont();

type PhoneChatInsertProps = {
  direction: PhoneChatDirection;
  onScreenText?: string;
  durationInFrames: number;
};

const SignalBars: React.FC<{ color: string }> = ({ color }) => (
  <div style={{ display: "flex", alignItems: "flex-end", gap: 2, height: 14 }}>
    {[5, 8, 11, 14].map((barHeight, index) => (
      <div
        key={index}
        style={{
          width: 3,
          height: barHeight,
          borderRadius: 1,
          backgroundColor: color,
        }}
      />
    ))}
  </div>
);

const WifiIcon: React.FC<{ color: string }> = ({ color }) => (
  <svg width="18" height="14" viewBox="0 0 24 18" fill="none">
    <path
      d="M2.5 6.2C7.8 1.5 16.2 1.5 21.5 6.2"
      stroke={color}
      strokeWidth="2.4"
      strokeLinecap="round"
    />
    <path
      d="M6.2 10.2C9.4 7.4 14.6 7.4 17.8 10.2"
      stroke={color}
      strokeWidth="2.4"
      strokeLinecap="round"
    />
    <circle cx="12" cy="15" r="1.8" fill={color} />
  </svg>
);

const BatteryIcon: React.FC<{ color: string }> = ({ color }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 2 }}>
    <div
      style={{
        width: 24,
        height: 12,
        border: `2px solid ${color}`,
        borderRadius: 3,
        padding: 1.5,
      }}
    >
      <div
        style={{
          width: "76%",
          height: "100%",
          borderRadius: 1,
          backgroundColor: color,
        }}
      />
    </div>
    <div
      style={{
        width: 2,
        height: 5,
        borderRadius: 1,
        backgroundColor: color,
      }}
    />
  </div>
);

export const PhoneChatInsert: React.FC<PhoneChatInsertProps> = ({
  direction,
  onScreenText,
  durationInFrames,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;
  const progress = durationInFrames > 1 ? frame / (durationInFrames - 1) : 0;
  const time = frame / fps;

  const isDark = (direction.theme ?? "dark") === "dark";
  const bgOuter = isDark ? "#141619" : "#fbf8f0";
  const phoneBg = isDark ? "#1c2026" : "#ffffff";
  const phoneBorder = isDark ? "#2f3540" : "#d8d3c8";
  const headerBg = isDark ? "#171a20" : "#f4f1ea";
  const textPrimary = isDark ? "#fbf8f0" : "#141619";
  const textMuted = isDark ? "#8b94a3" : "#64748b";
  const receivedBg = isDark ? "#2c313c" : "#e9e6de";
  const sentBg = "#3b82f6";

  const punchAt = direction.punchZoomAt ?? direction.typingDots?.endAt;
  const punchFrame = punchAt !== undefined ? Math.round(punchAt * durationInFrames) : -1;
  const punchProgress =
    punchFrame >= 0 && frame >= punchFrame
      ? spring({
          frame: frame - punchFrame,
          fps,
          config: { damping: 12, stiffness: 210, mass: 0.6 },
        })
      : 0;

  const driftZoom = interpolate(progress, [0, 1], [1.0, 1.02], {
    extrapolateRight: "clamp",
  });
  const scale = driftZoom + punchProgress * 0.04;

  const typing = direction.typingDots;
  const typingStartFrame = typing ? Math.round(typing.startAt * durationInFrames) : -1;
  const typingEndFrame = typing ? Math.round(typing.endAt * durationInFrames) : -1;
  const typingActive =
    typing !== undefined && frame >= typingStartFrame && frame < typingEndFrame;
  const typingJustVanished =
    typing !== undefined &&
    typing.vanishFlash !== false &&
    frame >= typingEndFrame &&
    frame < typingEndFrame + Math.round(fps * 0.65);

  const flashOpacity = typingJustVanished
    ? interpolate(
        frame,
        [typingEndFrame, typingEndFrame + 4, typingEndFrame + Math.round(fps * 0.65)],
        [0, 0.24, 0],
        { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
      )
    : 0;

  const typingPop =
    typing && frame >= typingStartFrame
      ? spring({
          frame: frame - typingStartFrame,
          fps,
          config: { damping: 13, stiffness: 260, mass: 0.5 },
        })
      : 0;

  const draftPhases = direction.drafts?.length
    ? direction.drafts
    : direction.draftText
      ? [
          {
            text: direction.draftText,
            at: direction.draftAt ?? 0.25,
            eraseAt: direction.draftEraseAt ?? 0.78,
          },
        ]
      : [];

  let visibleDraft = "";
  let draftActive = false;
  for (const draft of draftPhases) {
    const draftStart = Math.round(draft.at * durationInFrames);
    const draftErase = Math.round(
      (draft.eraseAt ?? Math.min(1, draft.at + 0.28)) * durationInFrames,
    );
    if (frame < draftStart) {
      break;
    }
    if (frame < draftErase) {
      const typeSpan = Math.max(
        1,
        Math.min(draftErase - draftStart, Math.round(fps * 1.15)),
      );
      const chars = Math.floor(
        interpolate(
          frame,
          [draftStart, draftStart + typeSpan],
          [0, draft.text.length],
          {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          },
        ),
      );
      visibleDraft = draft.text.slice(0, chars);
      draftActive = true;
    } else {
      const eraseSpan = Math.max(1, Math.round(fps * 0.32));
      const chars = Math.floor(
        interpolate(
          frame,
          [draftErase, draftErase + eraseSpan],
          [draft.text.length, 0],
          {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          },
        ),
      );
      visibleDraft = draft.text.slice(0, chars);
      draftActive = frame < draftErase + eraseSpan;
    }
  }

  const title = (onScreenText ?? "").trim();
  const timeLabel = direction.timeLabel ?? "11:42 PM";
  const initial = (direction.contactName || "A").trim().charAt(0).toUpperCase();

  return (
    <AbsoluteFill
      style={{
        backgroundColor: bgOuter,
        overflow: "hidden",
        fontFamily:
          '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: isDark
            ? "radial-gradient(circle at 50% 42%, rgba(229,82,61,0.14), rgba(20,22,25,0) 65%)"
            : "radial-gradient(circle at 50% 42%, rgba(230,185,77,0.18), rgba(251,248,240,0) 65%)",
        }}
      />

      {flashOpacity > 0.005 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundColor: "#e5523d",
            opacity: flashOpacity,
            pointerEvents: "none",
            zIndex: 5,
          }}
        />
      )}

      {title && (
        <div
          style={{
            position: "absolute",
            top: isPortrait ? 132 : 34,
            left: "7%",
            width: "86%",
            textAlign: "center",
            zIndex: 4,
          }}
        >
          <span
            style={{
              fontFamily: displayFont,
              fontWeight: 900,
              fontSize: isPortrait ? 66 : 48,
              letterSpacing: "0.02em",
              color: textPrimary,
              textTransform: "uppercase",
              borderBottom: "6px solid #e5523d",
              paddingBottom: 4,
            }}
          >
            {title}
          </span>
        </div>
      )}

      <div
        style={{
          position: "absolute",
          top: isPortrait ? (title ? 280 : 225) : 90,
          left: "50%",
          width: isPortrait ? 650 : 540,
          height: isPortrait ? 1080 : 820,
          transform: `translateX(-50%) scale(${scale})`,
          transformOrigin: "center 50%",
          backgroundColor: phoneBg,
          backgroundImage: isDark
            ? "linear-gradient(180deg, #20252c 0%, #1a1e24 48%, #16191e 100%)"
            : "linear-gradient(180deg, #ffffff 0%, #faf8f3 100%)",
          borderRadius: 58,
          border: `9px solid ${phoneBorder}`,
          boxShadow:
            "0 44px 110px rgba(0, 0, 0, 0.55), inset 0 0 0 2px rgba(255,255,255,0.05)",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          zIndex: 3,
        }}
      >
        <div
          style={{
            position: "relative",
            height: 54,
            backgroundColor: headerBg,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "14px 26px 0 26px",
            color: textPrimary,
          }}
        >
          <span style={{ fontSize: 20, fontWeight: 700, letterSpacing: "0.01em" }}>
            {timeLabel}
          </span>
          <div
            style={{
              position: "absolute",
              top: 9,
              left: "50%",
              transform: "translateX(-50%)",
              width: 118,
              height: 32,
              borderRadius: 20,
              backgroundColor: "#050608",
              display: "flex",
              alignItems: "center",
              justifyContent: "flex-end",
              paddingRight: 10,
            }}
          >
            <div
              style={{
                width: 8,
                height: 8,
                borderRadius: "50%",
                backgroundColor: "#1d222a",
              }}
            />
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <SignalBars color={textPrimary} />
            <WifiIcon color={textPrimary} />
            <BatteryIcon color={textPrimary} />
          </div>
        </div>

        <div
          style={{
            backgroundColor: headerBg,
            padding: "10px 24px 16px 24px",
            borderBottom: `2px solid ${phoneBorder}`,
            display: "flex",
            alignItems: "center",
            gap: 14,
          }}
        >
          <div
            style={{
              width: 54,
              height: 54,
              borderRadius: "50%",
              backgroundColor: "#e5523d",
              color: "#fbf8f0",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 26,
              fontWeight: 800,
            }}
          >
            {initial}
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span
              style={{
                color: textPrimary,
                fontSize: 27,
                fontWeight: 700,
                lineHeight: 1.15,
              }}
            >
              {direction.contactName}
            </span>
            <span
              style={{
                color: typingActive ? "#e6b94d" : textMuted,
                fontSize: 18,
                fontWeight: 500,
              }}
            >
              {typingActive ? "typing..." : (direction.subtitle ?? "iMessage")}
            </span>
          </div>
        </div>

        <div
          style={{
            flex: 1,
            padding: "20px 20px 12px",
            display: "flex",
            flexDirection: "column",
            gap: 16,
            justifyContent: "flex-start",
          }}
        >
          <div
            style={{
              textAlign: "center",
              color: textMuted,
              fontSize: 17,
              fontWeight: 600,
              marginBottom: 2,
            }}
          >
            Today {timeLabel}
          </div>

          {direction.messages.map((msg, idx) => {
            const defaultAt =
              direction.messages.length <= 1
                ? 0
                : (idx / direction.messages.length) * 0.45;
            const msgAt = msg.at ?? defaultAt;
            const revealFrame = Math.round(msgAt * durationInFrames);
            if (frame < revealFrame) return null;
            const isInstant = msgAt <= 0.001;
            const msgSpring = isInstant
              ? 1
              : spring({
                  frame: frame - revealFrame,
                  fps,
                  config: { damping: 15, stiffness: 260, mass: 0.5 },
                });
            const isSent = msg.side === "sent";
            return (
              <div
                key={`msg-${idx}`}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: isSent ? "flex-end" : "flex-start",
                  transform: `translateY(${interpolate(msgSpring, [0, 1], [22, 0])}px) scale(${interpolate(msgSpring, [0, 1], [0.92, 1])})`,
                  opacity: interpolate(msgSpring, [0, 0.35, 1], [0, 1, 1]),
                }}
              >
                <div
                  style={{
                    position: "relative",
                    maxWidth: "82%",
                    backgroundColor: isSent ? sentBg : receivedBg,
                    color: isSent ? "#ffffff" : textPrimary,
                    padding: "14px 20px",
                    borderRadius: isSent
                      ? "22px 22px 6px 22px"
                      : "22px 22px 22px 6px",
                    fontSize: 28,
                    lineHeight: 1.3,
                    fontWeight: 500,
                  }}
                >
                  {msg.text}
                  {msg.reaction && (
                    <div
                      style={{
                        position: "absolute",
                        top: -18,
                        right: isSent ? undefined : -14,
                        left: isSent ? -14 : undefined,
                        backgroundColor: headerBg,
                        border: `3px solid ${phoneBorder}`,
                        borderRadius: 24,
                        padding: "4px 12px",
                        fontSize: 24,
                      }}
                    >
                      {msg.reaction}
                    </div>
                  )}
                </div>
                {msg.status && (
                  <span
                    style={{
                      color: textMuted,
                      fontSize: 17,
                      fontWeight: 600,
                      marginTop: 6,
                      marginRight: isSent ? 8 : 0,
                      marginLeft: isSent ? 0 : 8,
                    }}
                  >
                    {msg.status}
                  </span>
                )}
              </div>
            );
          })}

          {typingActive && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                alignSelf: "flex-start",
                backgroundColor: receivedBg,
                padding: "22px 28px",
                borderRadius: "28px 28px 28px 8px",
                transform: `scale(${interpolate(typingPop, [0, 1], [0.75, 1])})`,
                transformOrigin: "left bottom",
              }}
            >
              {[0, 1, 2].map((dotIdx) => {
                const bounce = Math.sin(time * 9.5 - dotIdx * 1.1);
                const dotY = Math.min(0, -bounce * 9);
                const dotOpacity = 0.45 + 0.55 * ((bounce + 1) / 2);
                return (
                  <div
                    key={`dot-${dotIdx}`}
                    style={{
                      width: 18,
                      height: 18,
                      borderRadius: "50%",
                      backgroundColor: isDark ? "#e6b94d" : "#475569",
                      transform: `translateY(${dotY}px)`,
                      opacity: dotOpacity,
                    }}
                  />
                );
              })}
            </div>
          )}

          {typing && frame >= typingEndFrame && (
            <div
              style={{
                alignSelf: "flex-start",
                color: "#e5523d",
                fontSize: 24,
                fontWeight: 700,
                letterSpacing: "0.04em",
                textTransform: "uppercase",
                opacity: interpolate(
                  frame,
                  [typingEndFrame, typingEndFrame + 8],
                  [0, 0.9],
                  { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
                ),
                paddingLeft: 8,
              }}
            >
              ... stopped typing
            </div>
          )}
        </div>

        <div
          style={{
            padding: "10px 16px 8px",
            backgroundColor: headerBg,
            borderTop: `2px solid ${phoneBorder}`,
            display: "flex",
            alignItems: "center",
            gap: 10,
          }}
        >
          <div
            style={{
              width: 38,
              height: 38,
              borderRadius: "50%",
              border: `2px solid ${phoneBorder}`,
              color: textMuted,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 24,
              fontWeight: 500,
            }}
          >
            +
          </div>
          <div
            style={{
              flex: 1,
              minHeight: 48,
              borderRadius: 24,
              border: `2px solid ${phoneBorder}`,
              backgroundColor: phoneBg,
              padding: "10px 18px",
              fontSize: 23,
              color: visibleDraft ? textPrimary : textMuted,
              display: "flex",
              alignItems: "center",
            }}
          >
            {visibleDraft ? (
              <span>
                {visibleDraft}
                <span
                  style={{
                    opacity:
                      draftActive && Math.floor(time * 3) % 2 === 0 ? 1 : 0,
                    color: "#e6b94d",
                  }}
                >
                  |
                </span>
              </span>
            ) : (
              "iMessage"
            )}
          </div>
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: "50%",
              backgroundColor: visibleDraft ? sentBg : phoneBorder,
              color: "#ffffff",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 22,
              fontWeight: 800,
            }}
          >
            ↑
          </div>
        </div>
        <div
          style={{
            height: 5,
            width: 120,
            borderRadius: 3,
            backgroundColor: isDark
              ? "rgba(251,248,240,0.24)"
              : "rgba(20,22,25,0.24)",
            margin: "0 auto 6px",
          }}
        />
      </div>
    </AbsoluteFill>
  );
};
